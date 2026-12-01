// Listas nominais na área restrita.
//
//   GET /api/area/listas         o que dá para pedir (listas, anos, modalidades)
//   GET /api/area/listas/previa  quantas linhas, ações e pessoas — SEM NOME
//   GET /api/area/listas/csv     a lista COM NOME, em CSV
//
// Ver: qualquer conta logada (a prévia não tem nome de ninguém).
// Baixar: só quem tem a permissão "listas.nominais".
//
// A régua do site público não mudou — nome de estudante, de membro externo e de
// público continua fora de lá. O que esta rota faz é dar a mesma lista a quem
// tem login, permissão e nome registrado. Por que a prévia existe: ver o
// tamanho antes de puxar os nomes evita pedir 130 mil linhas por engano.
//
// Toda emissão vira uma linha no registro de atividades ANTES de o arquivo sair,
// com o recorte e o tamanho — nunca com nome. Se o registro falhar, o arquivo
// não sai: o mesmo critério do resto da área (registro que falha calado não é
// registro).
//
// A coluna NÍVEL (graduação ou pós) sai do cruzamento com perfil_discente, onde
// o nome está embaralhado: embaralhamos o nome da lista com a mesma chave e
// procuramos. Sem CPF_HASH_KEY no servidor a coluna não sai — e a resposta diz
// isso, em vez de entregar uma coluna em branco que pareceria "ninguém achado".

const L = require('../../listas-nominais');
const { norm } = require('../../historico/perfil-discente');
const { TABELA: TABELA_PERFIL, criarEmbaralhador } = require('../../historico/perfil-discente-tabela');

// Teto de segurança. Hoje a tabela inteira tem ~188 mil linhas, então nenhum
// pedido legítimo bate nisto; existe para um filtro errado não derrubar o
// servidor montando um arquivo sem fim.
const TETO_LINHAS = 250000;

// Quantos códigos cabem num filtro `in` sem estourar o tamanho da URL.
const LOTE_CODIGOS = 150;
const PAGINA = 1000;

// A tabela de perfil tem ~11 mil linhas e muda só quando alguém roda a carga.
// Guardá-la por alguns minutos evita reler 11 páginas a cada tecla digitada no
// filtro da prévia.
const VALIDADE_PERFIL = 5 * 60 * 1000;

function registrar(app, deps = {}) {
  const area = deps.area || require('../area');
  const storage = deps.storage || require('../../historico/storage');
  const campusDe = deps.campusDe || require('../../historico/campus').campusDeUnidade;
  const semCache = (res) => res.set('Cache-Control', 'no-store');

  // ── leitura do banco ──────────────────────────────────────────────────────

  // Lê uma tabela em páginas, com a MESMA consulta montada de novo a cada
  // página (o cliente do Supabase corta em 1.000 linhas por chamada).
  async function emPaginas(montarConsulta) {
    const fora = [];
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await montarConsulta().range(de, de + PAGINA - 1);
      if (error) throw new Error(error.message);
      fora.push(...(data || []));
      if (!data || data.length < PAGINA) break;
      if (fora.length > TETO_LINHAS) {
        throw Object.assign(new Error('O recorte pedido é grande demais. Filtre por ano, modalidade ou código.'), { paraQuemPediu: true, status: 413 });
      }
    }
    return fora;
  }

  /** Os códigos de ação que casam com ano e modalidade. null = sem recorte por ação. */
  async function codigosDoRecorte(pedido) {
    if (pedido.codigos.length) return pedido.codigos;
    if (!pedido.ano && !pedido.tipo) return null;
    const linhas = await emPaginas(() => {
      let q = storage.cliente().from('bi_acoes').select('codigo');
      if (pedido.ano) q = q.eq('ano', Number(pedido.ano));
      if (pedido.tipo) q = q.eq('tipo', pedido.tipo);
      return q;
    });
    return linhas.map((l) => l.codigo);
  }

  /** As pessoas da lista pedida, já filtradas. */
  async function pessoasDo(pedido) {
    const codigos = await codigosDoRecorte(pedido);
    // Recorte que não casou com ação nenhuma: devolver vazio é a resposta certa,
    // e sem ela um `in` vazio traria a lista toda.
    if (codigos && !codigos.length) return [];

    const base = () => {
      let q = storage.cliente().from('acao_pessoa').select('codigo, nome, categoria, funcao').eq('lista', pedido.lista);
      if (pedido.categoria) q = q.eq('categoria', pedido.categoria);
      return q;
    };

    if (!codigos) return emPaginas(base);

    // Em lotes: um `in` com 3.500 códigos não cabe na URL.
    const fora = [];
    for (let i = 0; i < codigos.length; i += LOTE_CODIGOS) {
      const lote = codigos.slice(i, i + LOTE_CODIGOS);
      fora.push(...await emPaginas(() => base().in('codigo', lote)));
    }
    return fora;
  }

  /** Os dados das ações que aparecem na lista, para as colunas de contexto. */
  async function acoesDe(pessoas) {
    const precisa = [...new Set(pessoas.map((p) => p.codigo))];
    const mapa = {};
    for (let i = 0; i < precisa.length; i += LOTE_CODIGOS) {
      const lote = precisa.slice(i, i + LOTE_CODIGOS);
      const linhas = await emPaginas(() => storage.cliente().from('bi_acoes')
        .select('codigo, titulo, ano, tipo, tipo_especifico, unidade, situacao, coordenacao').in('codigo', lote));
      linhas.forEach((a) => { mapa[a.codigo] = a; });
    }
    return mapa;
  }

  // ── nível: graduação ou pós ───────────────────────────────────────────────

  let perfilEmCache = null;   // { quando, porChave, embaralhar }

  // `deps.embaralhar` só existe para teste: uma função substitui o HMAC, e
  // `false` finge um servidor SEM a chave, que é o caso em que a coluna não sai.
  const comoEmbaralhar = () => {
    if (deps.embaralhar === undefined) return criarEmbaralhador();
    if (!deps.embaralhar) throw new Error('CPF_HASH_KEY ausente (dublê de teste)');
    return deps.embaralhar;
  };

  /** Mapa nome embaralhado → { nivel, estado }. null quando não há como montar. */
  async function perfilPorChave() {
    if (perfilEmCache && Date.now() - perfilEmCache.quando < VALIDADE_PERFIL) return perfilEmCache.porChave;
    let embaralhar;
    try {
      embaralhar = comoEmbaralhar();
    } catch (e) {
      // Falta de chave não é erro do pedido: a coluna simplesmente não sai.
      console.warn(`[listas] sem coluna Nível: ${e.message}`);
      return null;
    }
    // A lista é o que foi pedido; o nível é acréscimo. Se a tabela de perfil
    // não responder, a lista sai sem a coluna em vez de não sair.
    let linhas;
    try {
      linhas = await emPaginas(() => storage.cliente().from(TABELA_PERFIL).select('chave, nivel, estado').order('chave'));
    } catch (e) {
      console.warn(`[listas] sem coluna Nível: ${TABELA_PERFIL} não respondeu (${e.message})`);
      return null;
    }
    const porChave = new Map(linhas.map((l) => [l.chave, l]));
    perfilEmCache = { quando: Date.now(), porChave, embaralhar };
    return porChave;
  }

  /**
   * `nivelDe(nome)` para esta lista, ou null se não houver discente no recorte
   * (nada a dizer) ou não houver como consultar o perfil.
   */
  async function nivelParaLista(pessoas) {
    if (!(pessoas || []).some((p) => p.categoria === 'discente')) return null;
    const porChave = await perfilPorChave();
    if (!porChave) return null;
    const { embaralhar } = perfilEmCache;
    return (nome) => {
      const k = norm(nome);
      if (!k) return null;
      const l = porChave.get(embaralhar(k));
      if (!l) return null;                         // nunca foi procurado
      if (l.nivel) return l.nivel;                 // graduacao | pos-graduacao
      return 'fora-do-cadastro';                   // tem ficha, não é de nenhum dos dois
    };
  }

  // ── rotas ─────────────────────────────────────────────────────────────────

  app.get('/api/area/listas', area.exigirUsuario, async (req, res) => {
    semCache(res);
    try {
      const acoes = await emPaginas(() => storage.cliente().from('bi_acoes').select('ano, tipo'));
      const anos = [...new Set(acoes.map((a) => String(a.ano)).filter((a) => /^\d{4}$/.test(a)))].sort().reverse();
      const modalidades = [...new Set(acoes.map((a) => a.tipo).filter(Boolean))].sort();
      res.json({
        ok: true,
        podeBaixar: area.temPermissao(req.usuario, 'listas.nominais'),
        listas: Object.keys(L.LISTAS).map((k) => ({ chave: k, rotulo: L.LISTAS[k].rotulo, oQueE: L.LISTAS[k].oQueE })),
        categorias: L.CATEGORIAS.map((c) => ({ chave: c, rotulo: L.CATEGORIA_ROTULO[c] })),
        anos,
        modalidades,
        // A coluna Nível depende da chave do perfil estar neste servidor.
        nivelDisponivel: (() => { try { return Boolean(comoEmbaralhar()); } catch (_) { return false; } })(),
        niveis: L.NIVEL_ROTULO,
        // Dito na resposta, e não só no comentário: a terceira tela do SIGAA não
        // tem nome guardado, e quem usa a API precisa saber disso.
        semNomeGuardado: 'A "Lista de Participantes" (a tela com CPF) não tem o nome guardado em lugar nenhum do projeto — dela só existem contagens.',
      });
    } catch (e) {
      console.error(`[listas] opções: ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível ler as opções agora. Tente de novo.' });
    }
  });

  app.get('/api/area/listas/previa', area.exigirUsuario, async (req, res) => {
    semCache(res);
    try {
      const pedido = L.validarPedido(req.query);
      const pessoas = await pessoasDo(pedido);
      const nivelDe = await nivelParaLista(pessoas);
      const resumo = L.resumir(pessoas, { nivelDe });
      res.json({ ok: true, ...resumo, comNivel: Boolean(nivelDe), rotulo: L.LISTAS[pedido.lista].rotulo });
    } catch (e) {
      if (e.paraQuemPediu) return res.status(e.status || 400).json({ ok: false, mensagem: e.message });
      console.error(`[listas] prévia: ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível contar agora. Tente de novo.' });
    }
  });

  app.get('/api/area/listas/csv', area.exigirUsuario, async (req, res) => {
    semCache(res);
    if (!area.temPermissao(req.usuario, 'listas.nominais')) {
      return res.status(403).json({ ok: false, mensagem: 'Só quem recebeu essa permissão pode emitir lista com o nome das pessoas.' });
    }
    try {
      const pedido = L.validarPedido(req.query);
      const pessoas = await pessoasDo(pedido);
      const nivelDe = await nivelParaLista(pessoas);
      const resumo = L.resumir(pessoas, { nivelDe });

      // Registra ANTES de entregar: o arquivo com nome não sai sem ficar
      // escrito quem o pediu, com que recorte e de que tamanho.
      try {
        await area.registrarOuFalhar({ req, usuario: req.usuario, acao: 'listas.emitiu', detalhes: L.paraAuditoria(pedido, resumo) });
      } catch (e) {
        return res.status(503).json({ ok: false, mensagem: 'Não foi possível registrar a emissão, então a lista não foi gerada. Tente de novo.' });
      }

      const csv = L.paraCsv(L.montarLinhas(pessoas, await acoesDe(pessoas), { lista: pedido.lista, campusDe, nivelDe }));
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="${L.nomeDoArquivo(pedido)}"`);
      res.send(csv);
    } catch (e) {
      if (e.paraQuemPediu) return res.status(e.status || 400).json({ ok: false, mensagem: e.message });
      console.error(`[listas] csv: ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível gerar a lista agora. Tente de novo.' });
    }
  });
}

module.exports = { registrar };
