// As rotas de LEITURA do histórico: abertas, mas a ficha completa da ação só sai
// para quem se identifica. Robô, banco e área são dublês; o token é de mentira.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const express = require('express');

const TOKEN = 'token-de-teste-da-leitura';
process.env.API_TOKEN = TOKEN;

const raiz = path.join(__dirname, '..', 'src');
function trocar(caminhoRelativo, exportado) {
  const id = require.resolve(path.join(raiz, caminhoRelativo));
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado };
}

const chamadas = [];
let falhar = null;
const PUBLICA = { codigo: 'EV001-2025', titulo: 'Feira de Ciências', coordenacao: 'Fulana de Tal', ano: 2025 };
const COMPLETA = { ...PUBLICA, detalhes: { resumo: 'Texto livre da ficha.', emailCoordenacao: 'fulana@exemplo.invalid' } };

trocar('historico/orquestrador.js', { estaRodando: () => false, estadoAtual: () => null });
trocar('publicacao/index.js', { estaPublicando: () => false });
trocar('historico/storage.js', {
  contarFila: async () => { if (falhar) throw new Error(falhar); return { pendente: 0, processando: 0, concluido: 1, erro: 0 }; },
  listarAcoes: async (filtros) => { chamadas.push(['listarAcoes', filtros]); if (falhar) throw new Error(falhar); return { acoes: [PUBLICA], total: 1 }; },
  buscarAcaoPublica: async (codigo) => { chamadas.push(['publica', codigo]); return codigo === PUBLICA.codigo ? PUBLICA : null; },
  buscarAcaoPorCodigo: async (codigo) => { chamadas.push(['completa', codigo]); return codigo === COMPLETA.codigo ? COMPLETA : null; },
  listarExecucoes: async (limite) => { chamadas.push(['execucoes', limite]); return []; },
});
trocar('api/area/index.js', {
  usuarioDoPedido: async (req) => {
    if (req.headers.cookie === 'area_sessao=banco-fora') throw new Error('banco fora do ar');
    return req.headers.cookie === 'area_sessao=ana' ? { id: 1, login: 'ana.teste', permissoes: [] } : null;
  },
  temPermissao: () => false,
  registrarOuFalhar: async () => {},
  registrar: async () => {},
});

const historico = require('../src/api/rotas/historico');

async function montar() {
  chamadas.length = 0;
  falhar = null;
  const app = express();
  app.use(express.json());
  historico.registrar(app);
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const ler = async (caminho, cabecalhos = {}) => {
    const r = await fetch(base + caminho, { headers: cabecalhos });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
  return { ler, fechar: () => new Promise((r) => servidor.close(r)) };
}

test('anônimo recebe a ação pelas colunas públicas, sem o JSONB cru', async () => {
  const t = await montar();
  try {
    const r = await t.ler('/api/historico/acoes/EV001-2025');
    assert.equal(r.status, 200);
    assert.deepEqual(chamadas, [['publica', 'EV001-2025']]);
    assert.equal(r.corpo.acao.titulo, 'Feira de Ciências');
    assert.ok(!('detalhes' in r.corpo.acao));
    assert.ok(!JSON.stringify(r.corpo).includes('@'));
  } finally { await t.fechar(); }
});

test('com o token (o painel da DEC, pela ponte) recebe a ficha completa', async () => {
  const t = await montar();
  try {
    const r = await t.ler('/api/historico/acoes/EV001-2025', { Authorization: `Bearer ${TOKEN}` });
    assert.equal(r.status, 200);
    assert.deepEqual(chamadas, [['completa', 'EV001-2025']]);
    assert.equal(r.corpo.acao.detalhes.resumo, 'Texto livre da ficha.');
  } finally { await t.fechar(); }
});

test('logado na área restrita também recebe a ficha completa', async () => {
  const t = await montar();
  try {
    const r = await t.ler('/api/historico/acoes/EV001-2025', { Cookie: 'area_sessao=ana' });
    assert.deepEqual(chamadas, [['completa', 'EV001-2025']]);
    assert.ok('detalhes' in r.corpo.acao);
  } finally { await t.fechar(); }
});

test('token errado, cookie de ninguém ou login que não dá para conferir: tratamento de anônimo', async () => {
  const t = await montar();
  try {
    for (const cabecalhos of [
      { Authorization: 'Bearer token-errado' },
      { Cookie: 'area_sessao=ninguem' },
      { Cookie: 'area_sessao=banco-fora' },
    ]) {
      chamadas.length = 0;
      const r = await t.ler('/api/historico/acoes/EV001-2025', cabecalhos);
      assert.equal(r.status, 200);
      assert.deepEqual(chamadas, [['publica', 'EV001-2025']], JSON.stringify(cabecalhos));
      assert.ok(!('detalhes' in r.corpo.acao));
    }
  } finally { await t.fechar(); }
});

test('ação que não existe responde 404 para os dois', async () => {
  const t = await montar();
  try {
    assert.equal((await t.ler('/api/historico/acoes/EV999-2025')).status, 404);
    assert.equal((await t.ler('/api/historico/acoes/EV999-2025', { Authorization: `Bearer ${TOKEN}` })).status, 404);
  } finally { await t.fechar(); }
});

test('a lista tem teto de 200 por página, e piso de 1', async () => {
  const t = await montar();
  try {
    await t.ler('/api/historico/acoes?porPagina=99999&pagina=3');
    await t.ler('/api/historico/acoes?porPagina=0&pagina=-4');
    await t.ler('/api/historico/acoes');
    assert.deepEqual(chamadas.map((c) => [c[1].pagina, c[1].porPagina]), [[3, 200], [1, 50], [1, 50]]);
    await t.ler('/api/historico/execucoes?limite=99999');
    assert.deepEqual(chamadas[chamadas.length - 1], ['execucoes', 200]);
  } finally { await t.fechar(); }
});

test('erro do banco não vai para quem perguntou', async () => {
  const t = await montar();
  try {
    falhar = 'relation "acoes_historicas" does not exist (coluna secreta_x)';
    for (const caminho of ['/api/historico/acoes', '/api/historico/status', '/api/historico/fila']) {
      const r = await t.ler(caminho);
      assert.equal(r.status, 500, caminho);
      assert.ok(!/relation|secreta_x|does not exist/.test(JSON.stringify(r.corpo)), caminho);
      assert.equal(r.corpo.ok, false);
    }
  } finally { await t.fechar(); }
});
