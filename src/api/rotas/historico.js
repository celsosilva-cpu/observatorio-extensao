const orquestrador = require('../../historico/orquestrador');
const storage      = require('../../historico/storage');
const { exigirToken, identificarPedido } = require('../auth');
const area = require('../area');
const publicador = require('../../publicacao');

// De onde veio o pedido. Pela área restrita há uma pessoa com nome; pelo painel
// da DEC há só o token compartilhado — o registro diz isso com todas as letras,
// em vez de inventar um autor.
function origemDoPedido(req) {
  if (req.autor?.tipo === 'usuario') return 'área restrita';
  if (req.autor?.tipo === 'token') return 'token compartilhado (painel da DEC)';
  return 'sem autenticação (servidor local)';
}

// Toda ação que mexe na coleta passa por aqui, para ter autoria registrada:
//   <acao>.pedido    antes de agir — e, se não der para registrar, NÃO age;
//   <acao>.iniciada  quando deu certo, com o número da execução;
//   <acao>.recusada  quando não deu, com o motivo.
async function dispararComRegistro(req, res, { acao, detalhes = {}, statusDeErro, executar, responder }) {
  if (orquestrador.estaRodando()) {
    return res.status(409).json({ ok: false, mensagem: 'Já há uma coleta em andamento' });
  }
  // Uma coleta que terminasse no meio de uma publicação ficaria sem a sua.
  if (publicador.estaPublicando()) {
    return res.status(409).json({ ok: false, mensagem: 'O site está sendo atualizado agora. Tente de novo em alguns minutos.' });
  }
  const quem = { req, usuario: req.usuario || null };
  const origem = origemDoPedido(req);
  // Acompanha a execução até o fim: a publicação automática que vem depois sai
  // no nome de quem pediu a coleta.
  const pedidaPor = { usuario: req.usuario || null, origem };
  try {
    await area.registrarOuFalhar({ ...quem, acao: `${acao}.pedido`, detalhes: { ...detalhes, origem } });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      mensagem: 'Não foi possível registrar a ação, então ela não foi executada. Tente de novo.',
    });
  }
  try {
    const resultado = await executar({ pedidaPor });
    await area.registrar({ ...quem, acao: `${acao}.iniciada`,
      detalhes: { execucao_id: resultado?.execucaoId ?? null, origem } });
    res.json(responder(resultado));
  } catch (err) {
    await area.registrar({ ...quem, acao: `${acao}.recusada`, detalhes: { motivo: err.message, origem } });
    res.status(statusDeErro).json({ ok: false, mensagem: err.message });
  }
}

function registrar(app) {

  // GET /api/historico/status
  // Estado da execução atual + contadores da fila
  app.get('/api/historico/status', async (_req, res) => {
    try {
      const executando = orquestrador.estaRodando();
      const estado     = orquestrador.estadoAtual();
      const fila       = await storage.contarFila();

      res.json({
        ok: true,
        executando,
        execucao_ativa: estado
          ? {
              execucao_id:  estado.execucaoId,
              fase:         estado.fase,
              filtros:      estado.filtros,
              progresso:    estado.progresso,
              iniciado_em:  estado.iniciadoEm,
              retomada:     estado.retomada ?? false,
            }
          : null,
        fila,
      });
    } catch (err) {
      // Rota aberta: o motivo fica no log do servidor (ver as rotas de leitura, abaixo).
      console.error('[historico] status:', err.message);
      res.status(500).json({ ok: false, mensagem: 'Não foi possível consultar o estado da coleta agora.' });
    }
  });

  // POST /api/historico/executar
  // Inicia coleta completa (descoberta → detalhamento → BI)
  // Body: { filtros: { ano, situacao, tipo } }
  app.post('/api/historico/executar', exigirToken, async (req, res) => {
    const filtros = req.body?.filtros ?? {};
    await dispararComRegistro(req, res, {
      acao: 'coleta.iniciar',
      detalhes: { filtros },
      statusDeErro: 500,
      executar: (opcoes) => orquestrador.executar(filtros, opcoes),
      responder: (r) => ({ ok: true, execucao_id: r.execucaoId, mensagem: 'Coleta iniciada' }),
    });
  });

  // POST /api/historico/equipe
  // Coleta de MEMBROS: a lista nominal de equipe das ações que ainda não têm.
  // Body: { filtros: { ano? } } — sem ano, todos os anos.
  app.post('/api/historico/equipe', exigirToken, async (req, res) => {
    const bruto = req.body?.filtros ?? {};
    const ano = bruto.ano === undefined || bruto.ano === null || bruto.ano === '' ? null : Number(bruto.ano);
    if (ano !== null && (!Number.isInteger(ano) || ano < 2000 || ano > 2100)) {
      return res.status(400).json({ ok: false, mensagem: 'Ano inválido.' });
    }
    const filtros = { ano };
    // Liberada por enquanto só para quem recebeu a permissão — e só para PESSOA:
    // o token compartilhado do painel da DEC não dispara esta coleta. A
    // tentativa de quem não pode fica no registro.
    if (!area.temPermissao(req.usuario, 'coleta.equipe')) {
      await area.registrar({ req, usuario: req.usuario || null, acao: 'coleta.equipe.recusada',
        detalhes: { motivo: 'sem permissão para esta coleta', origem: origemDoPedido(req) } });
      return res.status(403).json({ ok: false, mensagem: 'A coleta de membros está liberada, por enquanto, só para quem administra o sistema.' });
    }
    await dispararComRegistro(req, res, {
      acao: 'coleta.equipe',
      detalhes: { filtros },
      statusDeErro: 500,
      executar: (opcoes) => orquestrador.executarEquipe(filtros, opcoes),
      responder: (r) => ({
        ok: true,
        execucao_id: r.execucaoId,
        pendentes: r.pendentes,
        mensagem: r.pendentes ? `Coleta de membros iniciada: ${r.pendentes} ação(ões) sem lista` : 'Todas as ações do recorte já têm lista de equipe.',
      }),
    });
  });

  // POST /api/historico/retomar
  // Retoma o detalhamento de uma execução pausada/com erro
  app.post('/api/historico/retomar', exigirToken, async (req, res) => {
    await dispararComRegistro(req, res, {
      acao: 'coleta.retomar',
      statusDeErro: 400,
      executar: (opcoes) => orquestrador.retomar(opcoes),
      responder: (r) => ({ ok: true, ...r }),
    });
  });

  // POST /api/historico/bi/exportar
  // Força re-transformação BI sem coletar do SIGAA
  app.post('/api/historico/bi/exportar', exigirToken, async (req, res) => {
    await dispararComRegistro(req, res, {
      acao: 'bi.reexportar',
      statusDeErro: 500,
      executar: (opcoes) => orquestrador.executarBITransform(opcoes),
      responder: (r) => ({ ok: true, execucao_id: r.execucaoId, mensagem: 'BI transform iniciado' }),
    });
  });

  // GET /api/historico/acoes
  // Lista ações históricas (paginada)
  // Query: ?pagina=1&porPagina=50&ano=2025&situacao=EM+EXECUÇÃO&tipo=EVENTO
  app.get('/api/historico/acoes', async (req, res) => {
    try {
      const pagina    = Math.max(1, parseInt(req.query.pagina) || 1);
      // Teto de página: sem ele, "?porPagina=99999" baixava a base inteira numa
      // tacada. 200 é o mesmo teto que a leitura do registro de atividades já usa.
      const porPagina = Math.min(200, Math.max(1, parseInt(req.query.porPagina) || 50));
      const { ano, situacao, tipo } = req.query;

      const { acoes, total } = await storage.listarAcoes({
        pagina, porPagina,
        ano:      ano      ? parseInt(ano) : undefined,
        situacao: situacao || undefined,
        tipo:     tipo     || undefined,
      });

      res.json({ ok: true, acoes, total, pagina, porPagina });
    } catch (err) {
      // Rota aberta: o motivo vai para o log do servidor, não para quem perguntou.
      // O texto do PostgREST descreve colunas e restrições do banco.
      console.error('[historico] listarAcoes:', err.message);
      res.status(500).json({ ok: false, mensagem: 'Não foi possível consultar as ações agora.' });
    }
  });

  // GET /api/historico/acoes/:codigo
  // Uma ação. A rota é aberta, mas o que ela entrega depende de quem pede:
  //   · quem se identifica (o painel da DEC, que chega pela ponte com o token,
  //     ou alguém logado na área restrita) recebe a ficha inteira, com o JSONB
  //     `detalhes` — é a tela de detalhes da ação, ferramenta de trabalho;
  //   · quem não se identifica recebe só as colunas públicas (COLUNAS_PUBLICAS),
  //     sem o JSONB cru, que traz contato da coordenação e texto livre.
  app.get('/api/historico/acoes/:codigo', async (req, res) => {
    try {
      const identificado = Boolean(await identificarPedido(req));
      const acao = identificado
        ? await storage.buscarAcaoPorCodigo(req.params.codigo)
        : await storage.buscarAcaoPublica(req.params.codigo);
      if (!acao) return res.status(404).json({ ok: false, mensagem: 'Ação não encontrada' });
      res.json({ ok: true, acao });
    } catch (err) {
      console.error('[historico] buscarAcaoPublica:', err.message);
      res.status(500).json({ ok: false, mensagem: 'Não foi possível consultar a ação agora.' });
    }
  });

  // GET /api/historico/execucoes
  // Histórico das execuções de coleta
  app.get('/api/historico/execucoes', async (req, res) => {
    try {
      const limite = Math.min(200, Math.max(1, parseInt(req.query.limite) || 20));
      const execucoes = await storage.listarExecucoes(limite);
      res.json({ ok: true, execucoes });
    } catch (err) {
      console.error('[historico] listarExecucoes:', err.message);
      res.status(500).json({ ok: false, mensagem: 'Não foi possível consultar as execuções agora.' });
    }
  });

  // GET /api/historico/fila
  // Estado atual da fila de detalhamento
  app.get('/api/historico/fila', async (_req, res) => {
    try {
      const contagem = await storage.contarFila();
      res.json({ ok: true, fila: contagem });
    } catch (err) {
      console.error('[historico] contarFila:', err.message);
      res.status(500).json({ ok: false, mensagem: 'Não foi possível consultar a fila agora.' });
    }
  });
}

module.exports = { registrar };
