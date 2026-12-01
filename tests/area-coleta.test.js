// As rotas que disparam a coleta, com o que este serviço promete sobre autoria:
// antes de agir fica registrado quem pediu; se não der para registrar, não age.
//
// O robô, o banco e a área são trocados por dublês (via cache do require): este
// teste não abre o SIGAA nem escreve em lugar nenhum. O token é de mentira.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const express = require('express');

const TOKEN = 'token-de-teste-da-coleta';
process.env.API_TOKEN = TOKEN;

const raiz = path.join(__dirname, '..', 'src');
const dubles = {
  orquestrador: { rodando: false, erro: null, chamadas: [] },
  area: { linhas: [], fora: false },
};

function trocar(caminhoRelativo, exportado) {
  const id = require.resolve(path.join(raiz, caminhoRelativo));
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado };
}

trocar('historico/orquestrador.js', {
  estaRodando: () => dubles.orquestrador.rodando,
  estadoAtual: () => null,
  executar: async (filtros) => {
    dubles.orquestrador.chamadas.push(['executar', filtros]);
    if (dubles.orquestrador.erro) throw new Error(dubles.orquestrador.erro);
    return { execucaoId: 77 };
  },
  retomar: async () => {
    dubles.orquestrador.chamadas.push(['retomar']);
    throw new Error('Nenhuma execução para retomar');
  },
  executarBITransform: async (opcoes) => {
    dubles.orquestrador.chamadas.push(['bi', opcoes?.pedidaPor?.usuario?.login ?? null]);
    return { execucaoId: 78 };
  },
  executarEquipe: async (filtros, opcoes) => {
    dubles.orquestrador.chamadas.push(['equipe', filtros, opcoes?.pedidaPor?.usuario?.login ?? null]);
    return { execucaoId: 79, pendentes: 15, noRecorte: 600 };
  },
});
trocar('historico/storage.js', { contarFila: async () => ({ pendente: 0, processando: 0, concluido: 0, erro: 0 }) });
trocar('api/area/index.js', {
  // Quem manda o cookie "ana" é a Ana (que pode coletar membros); "bia" é a
  // Bia (que não pode); qualquer outro pedido não é ninguém.
  usuarioDoPedido: async (req) => ({
    'area_sessao=ana': { id: 1, login: 'ana.teste', nome: 'Ana de Teste', permissoes: ['coleta.equipe'] },
    'area_sessao=bia': { id: 2, login: 'bia.teste', nome: 'Bia de Teste', permissoes: [] },
  }[req.headers.cookie || ''] || null),
  temPermissao: (u, p) => Array.isArray(u?.permissoes) && u.permissoes.includes(p),
  registrarOuFalhar: async (e) => {
    if (dubles.area.fora) throw new Error('banco fora do ar');
    dubles.area.linhas.push(e);
  },
  registrar: async (e) => { dubles.area.linhas.push(e); },
});

const historico = require('../src/api/rotas/historico');

async function montar() {
  dubles.orquestrador.rodando = false;
  dubles.orquestrador.erro = null;
  dubles.orquestrador.chamadas = [];
  dubles.area.linhas = [];
  dubles.area.fora = false;
  const app = express();
  app.use(express.json());
  historico.registrar(app);
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const pedir = async (caminho, { corpo, cabecalhos } = {}) => {
    const r = await fetch(base + caminho, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cabecalhos },
      body: JSON.stringify(corpo ?? {}),
    });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
  return { pedir, fechar: () => new Promise((r) => servidor.close(r)) };
}

const comoAna = { Cookie: 'area_sessao=ana' };
const comToken = { Authorization: `Bearer ${TOKEN}` };
const resumo = () => dubles.area.linhas.map((l) => `${l.acao}:${l.usuario?.login ?? '-'}`);

test('sem login e sem token, a coleta não é disparada nem registrada', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('/api/historico/executar', { corpo: { filtros: { ano: 2025 } } });
    assert.equal(r.status, 401);
    assert.deepEqual(dubles.orquestrador.chamadas, []);
    assert.deepEqual(dubles.area.linhas, []);
  } finally { await t.fechar(); }
});

test('pela área restrita: o pedido e o início ficam no nome de quem pediu', async () => {
  const t = await montar();
  try {
    const filtros = { ano: 2025, situacao: 'CONCLUÍDA', tipos: ['CURSO'] };
    const r = await t.pedir('/api/historico/executar', { corpo: { filtros }, cabecalhos: comoAna });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.execucao_id, 77);
    assert.deepEqual(resumo(), ['coleta.iniciar.pedido:ana.teste', 'coleta.iniciar.iniciada:ana.teste']);
    assert.deepEqual(dubles.area.linhas[0].detalhes, { filtros, origem: 'área restrita' });
    assert.equal(dubles.area.linhas[1].detalhes.execucao_id, 77);
    assert.deepEqual(dubles.orquestrador.chamadas, [['executar', filtros]]);
  } finally { await t.fechar(); }
});

// Até 01/12/2026 o token compartilhado (o do painel da DEC) também disparava
// coleta, sem nome no registro. O painel deixou de chamar este serviço; agora só
// age quem tem conta — e toda ação tem autor.
test('o token compartilhado não dispara mais nada: só pessoa com login', async () => {
  const t = await montar();
  try {
    for (const caminho of ['/api/historico/executar', '/api/historico/retomar', '/api/historico/bi/exportar', '/api/historico/equipe']) {
      const r = await t.pedir(caminho, { corpo: { filtros: { ano: 2024 } }, cabecalhos: comToken });
      assert.equal(r.status, 401, caminho);
    }
    assert.deepEqual(dubles.orquestrador.chamadas, [], 'o robô não foi chamado');
    assert.deepEqual(resumo(), [], 'pedido de quem não é ninguém não vira linha no registro');
  } finally { await t.fechar(); }
});

test('token errado não vale como token', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('/api/historico/executar', { cabecalhos: { Authorization: 'Bearer token-errado-de-teste' } });
    assert.equal(r.status, 401);
    assert.deepEqual(dubles.orquestrador.chamadas, []);
  } finally { await t.fechar(); }
});

test('se o registro não puder ser gravado, a coleta NÃO começa', async () => {
  const t = await montar();
  try {
    dubles.area.fora = true;
    const r = await t.pedir('/api/historico/executar', { corpo: { filtros: { ano: 2025 } }, cabecalhos: comoAna });
    assert.equal(r.status, 503);
    assert.deepEqual(dubles.orquestrador.chamadas, [], 'o robô não foi chamado');
  } finally { await t.fechar(); }
});

test('coleta recusada fica registrada com o motivo', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('/api/historico/retomar', { cabecalhos: comoAna });
    assert.equal(r.status, 400);
    assert.deepEqual(resumo(), ['coleta.retomar.pedido:ana.teste', 'coleta.retomar.recusada:ana.teste']);
    assert.equal(dubles.area.linhas[1].detalhes.motivo, 'Nenhuma execução para retomar');
  } finally { await t.fechar(); }
});

test('coleta de membros: registra, leva o ano e diz quantas ações faltam', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('/api/historico/equipe', { corpo: { filtros: { ano: 2025 } }, cabecalhos: comoAna });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.pendentes, 15);
    assert.match(r.corpo.mensagem, /15 a/);
    assert.deepEqual(resumo(), ['coleta.equipe.pedido:ana.teste', 'coleta.equipe.iniciada:ana.teste']);
    // Quem pediu acompanha a execução: a publicação do fim sai no nome dela.
    assert.deepEqual(dubles.orquestrador.chamadas, [['equipe', { ano: 2025 }, 'ana.teste']]);

    dubles.orquestrador.chamadas = [];
    const todos = await t.pedir('/api/historico/equipe', { corpo: {}, cabecalhos: comoAna });
    assert.equal(todos.status, 200);
    assert.deepEqual(dubles.orquestrador.chamadas[0][1], { ano: null }, 'sem ano = todos os anos');

    const ruim = await t.pedir('/api/historico/equipe', { corpo: { filtros: { ano: 'dois mil' } }, cabecalhos: comoAna });
    assert.equal(ruim.status, 400);
  } finally { await t.fechar(); }
});

test('coleta de membros é só para quem tem a permissão — outra conta não dispara', async () => {
  const t = await montar();
  try {
    const bia = await t.pedir('/api/historico/equipe', { corpo: { filtros: { ano: 2025 } }, cabecalhos: { Cookie: 'area_sessao=bia' } });
    assert.equal(bia.status, 403);
    assert.match(bia.corpo.mensagem, /só para quem administra/);
    assert.deepEqual(dubles.orquestrador.chamadas, [], 'o robô não foi chamado');
    // A tentativa fica no registro, no nome dela.
    assert.deepEqual(resumo(), ['coleta.equipe.recusada:bia.teste']);
    assert.equal(dubles.area.linhas[0].detalhes.motivo, 'sem permissão para esta coleta');

    // A Bia continua podendo o básico: coletar ações.
    const acoes = await t.pedir('/api/historico/executar', { corpo: { filtros: { ano: 2025 } }, cabecalhos: { Cookie: 'area_sessao=bia' } });
    assert.equal(acoes.status, 200);
  } finally { await t.fechar(); }
});

test('com uma coleta já rodando, o segundo pedido é barrado antes de tudo', async () => {
  const t = await montar();
  try {
    dubles.orquestrador.rodando = true;
    const r = await t.pedir('/api/historico/executar', { corpo: { filtros: { ano: 2025 } }, cabecalhos: comoAna });
    assert.equal(r.status, 409);
    assert.deepEqual(dubles.orquestrador.chamadas, []);
    assert.deepEqual(dubles.area.linhas, []);
  } finally { await t.fechar(); }
});

test('refazer os dados do BI pela área restrita: fica no nome de quem pediu', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('/api/historico/bi/exportar', { cabecalhos: comoAna });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.execucao_id, 78);
    assert.deepEqual(resumo(), ['bi.reexportar.pedido:ana.teste', 'bi.reexportar.iniciada:ana.teste']);
    assert.deepEqual(dubles.orquestrador.chamadas, [['bi', 'ana.teste']]);
    assert.equal((await t.pedir('/api/historico/bi/exportar')).status, 401, 'sem login nem token, não');
  } finally { await t.fechar(); }
});

// O botão existe na tela da área restrita — até 30/11/2026 só o painel da DEC,
// que é outro sistema, tinha como pedir isto.
test('a tela da área restrita tem o botão de refazer o BI, com confirmação', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'area', 'index.html'), 'utf8');
  assert.match(html, /<button[^>]*id="btn-refazer-bi"[^>]*data-acao/);
  const trecho = html.slice(html.indexOf("$('btn-refazer-bi').addEventListener"));
  assert.ok(trecho.length > 50, 'o botão precisa de um tratador de clique');
  const ateOFim = trecho.slice(0, 700);
  assert.match(ateOFim, /pedirConfirmacao\(/);
  assert.match(ateOFim, /'\/api\/historico\/bi\/exportar'/);
});
