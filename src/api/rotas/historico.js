const orquestrador = require('../../historico/orquestrador');
const storage      = require('../../historico/storage');
const { exigirToken } = require('../auth');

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
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // POST /api/historico/executar
  // Inicia coleta completa (descoberta → detalhamento → BI)
  // Body: { filtros: { ano, situacao, tipo } }
  app.post('/api/historico/executar', exigirToken, async (req, res) => {
    try {
      if (orquestrador.estaRodando()) {
        return res.status(409).json({ ok: false, mensagem: 'Já há uma coleta em andamento' });
      }
      const filtros = req.body?.filtros ?? {};
      const { execucaoId } = await orquestrador.executar(filtros);
      res.json({ ok: true, execucao_id: execucaoId, mensagem: 'Coleta iniciada' });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // POST /api/historico/retomar
  // Retoma o detalhamento de uma execução pausada/com erro
  app.post('/api/historico/retomar', exigirToken, async (_req, res) => {
    try {
      if (orquestrador.estaRodando()) {
        return res.status(409).json({ ok: false, mensagem: 'Já há uma coleta em andamento' });
      }
      const resultado = await orquestrador.retomar();
      res.json({ ok: true, ...resultado });
    } catch (err) {
      res.status(400).json({ ok: false, mensagem: err.message });
    }
  });

  // POST /api/historico/bi/exportar
  // Força re-transformação BI sem coletar do SIGAA
  app.post('/api/historico/bi/exportar', exigirToken, async (_req, res) => {
    try {
      if (orquestrador.estaRodando()) {
        return res.status(409).json({ ok: false, mensagem: 'Já há uma coleta em andamento' });
      }
      const { execucaoId } = await orquestrador.executarBITransform();
      res.json({ ok: true, execucao_id: execucaoId, mensagem: 'BI transform iniciado' });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // GET /api/historico/acoes
  // Lista ações históricas (paginada)
  // Query: ?pagina=1&porPagina=50&ano=2025&situacao=EM+EXECUÇÃO&tipo=EVENTO
  app.get('/api/historico/acoes', async (req, res) => {
    try {
      const pagina    = parseInt(req.query.pagina)    || 1;
      const porPagina = parseInt(req.query.porPagina) || 50;
      const { ano, situacao, tipo } = req.query;

      const { acoes, total } = await storage.listarAcoes({
        pagina, porPagina,
        ano:      ano      ? parseInt(ano) : undefined,
        situacao: situacao || undefined,
        tipo:     tipo     || undefined,
      });

      res.json({ ok: true, acoes, total, pagina, porPagina });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // GET /api/historico/acoes/:codigo
  // Detalhe completo de uma ação histórica (chave = código institucional)
  app.get('/api/historico/acoes/:codigo', async (req, res) => {
    try {
      const acao = await storage.buscarAcaoPorCodigo(req.params.codigo);
      if (!acao) return res.status(404).json({ ok: false, mensagem: 'Ação não encontrada' });
      res.json({ ok: true, acao });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // GET /api/historico/execucoes
  // Histórico das execuções de coleta
  app.get('/api/historico/execucoes', async (req, res) => {
    try {
      const limite = parseInt(req.query.limite) || 20;
      const execucoes = await storage.listarExecucoes(limite);
      res.json({ ok: true, execucoes });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });

  // GET /api/historico/fila
  // Estado atual da fila de detalhamento
  app.get('/api/historico/fila', async (_req, res) => {
    try {
      const contagem = await storage.contarFila();
      res.json({ ok: true, fila: contagem });
    } catch (err) {
      res.status(500).json({ ok: false, mensagem: err.message });
    }
  });
}

module.exports = { registrar };
