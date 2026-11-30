// O motor da coleta de membros, com robô e banco de mentira: não abre o SIGAA
// nem grava em lugar nenhum. Códigos e pessoas são inventados.

const test = require('node:test');
const assert = require('node:assert/strict');

const { planejar, coletar, escolherAcoes, LIMITE_SEGUIDAS, MAX_RELIGADAS } = require('../src/historico/coleta-equipe');

// Dublê do cliente do Supabase: guarda os filtros pedidos e devolve em páginas.
function clienteCom({ bi = [], pessoas = [] }) {
  const pedidos = [];
  return {
    pedidos,
    from(tabela) {
      const filtros = { tabela, tipos: null, ano: null };
      pedidos.push(filtros);
      const q = {
        select() { return q; },
        order() { return q; },
        in(_col, valores) { filtros.tipos = valores; return q; },
        eq(_col, valor) { filtros.ano = valor; return q; },
        range(de, ate) {
          let linhas = tabela === 'bi_acoes' ? bi : pessoas;
          if (filtros.tipos) linhas = linhas.filter((l) => filtros.tipos.includes(l.tipo));
          if (filtros.ano) linhas = linhas.filter((l) => l.ano === filtros.ano);
          return Promise.resolve({ data: linhas.slice(de, ate + 1), error: null });
        },
      };
      return q;
    },
  };
}

const BI = [
  { codigo: 'EV001-2025', tipo: 'EVENTO', ano: 2025 },
  { codigo: 'EV002-2025', tipo: 'EVENTO', ano: 2025 },
  { codigo: 'PJ001-2025', tipo: 'PROJETO', ano: 2025 },
  { codigo: 'PJ001-2024', tipo: 'PROJETO', ano: 2024 },
];

function robo({ respostas = {}, falhaNoLogin = [] } = {}) {
  const estado = { logins: 0, fechados: 0, visitadas: [], gravadas: [], esperas: [] };
  return {
    estado,
    deps: {
      login: async () => {
        estado.logins++;
        if (falhaNoLogin.includes(estado.logins)) throw new Error('login recusado');
        return { page: {}, browser: { close: async () => { estado.fechados++; } } };
      },
      extrair: async (_page, codigo) => {
        estado.visitadas.push(codigo);
        const r = respostas[codigo];
        if (r instanceof Error) throw r;
        return r || { linhas: [{ nome: 'Pessoa de Teste', lista: 'membros' }] };
      },
      gravar: async (_client, codigo, linhas) => {
        estado.gravadas.push(codigo);
        return { codigo, gravadas: linhas.length, membros: linhas.length, publico: 0 };
      },
      dormir: async (ms) => { estado.esperas.push(ms); },
      pausaMs: 0,
      esperaMs: 5,
    },
  };
}

test('sem dizer a modalidade, o botão pega TODAS; e só entra na fila o que ainda não tem lista', async () => {
  const client = clienteCom({ bi: BI, pessoas: [{ codigo: 'EV001-2025' }, { codigo: 'PJ001-2024' }] });
  const plano = await planejar(client, { tipos: ['TODOS'] });
  assert.equal(plano.todas.length, 4);
  assert.deepEqual(plano.fila, ['EV002-2025', 'PJ001-2025']);
  assert.equal(plano.pendentes, 2);
});

test('o recorte por ano e por modalidade chega ao banco', async () => {
  const client = clienteCom({ bi: BI });
  assert.deepEqual(await escolherAcoes(client, { tipos: ['TODOS'], ano: 2024 }), ['PJ001-2024']);
  assert.deepEqual(await escolherAcoes(client, { ano: '2025' }), ['PJ001-2025'], 'padrão da linha de comando: programa e projeto');
  assert.deepEqual(await escolherAcoes(client, { codigos: [' EV009-2025 ', ''] }), ['EV009-2025'], 'lista de códigos dispensa a consulta');
});

test('fila vazia não abre o SIGAA', async () => {
  const r = robo();
  const resumo = await coletar({ client: {}, fila: [], deps: r.deps });
  assert.equal(r.estado.logins, 0);
  assert.equal(resumo.total, 0);
});

test('percorre a fila, grava cada equipe, avisa o progresso e fecha o navegador', async () => {
  const r = robo({ respostas: { 'EV002-2025': { linhas: [] } } });
  const progresso = [];
  const resumo = await coletar({ client: {}, fila: ['EV001-2025', 'EV002-2025', 'PJ001-2025'], deps: r.deps, onProgresso: (p) => progresso.push(p.feitos) });
  assert.deepEqual(r.estado.gravadas, ['EV001-2025', 'EV002-2025', 'PJ001-2025']);
  assert.equal(resumo.ok, 2);
  assert.equal(resumo.semLista, 1);
  assert.equal(resumo.pessoas, 2);
  assert.deepEqual(progresso, [0, 1, 2, 3]);
  assert.equal(r.estado.fechados, 1);
});

test('ação que o robô não conseguiu abrir NÃO é gravada como equipe vazia', async () => {
  const r = robo({ respostas: { 'EV002-2025': { naoLocalizada: true } } });
  const resumo = await coletar({ client: {}, fila: ['EV001-2025', 'EV002-2025'], deps: r.deps });
  assert.deepEqual(r.estado.gravadas, ['EV001-2025']);
  assert.equal(resumo.naoLocalizada, 1);
});

test('um erro numa ação não derruba as seguintes', async () => {
  const r = robo({ respostas: { 'EV001-2025': new Error('tela demorou') } });
  const resumo = await coletar({ client: {}, fila: ['EV001-2025', 'EV002-2025'], deps: r.deps });
  assert.equal(resumo.erro, 1);
  assert.deepEqual(r.estado.gravadas, ['EV002-2025']);
});

test('doze falhas seguidas é pane: espera, religa e refaz a ação em que parou', async () => {
  const fila = Array.from({ length: LIMITE_SEGUIDAS + 2 }, (_, i) => `EV${String(i).padStart(3, '0')}-2025`);
  let chamadas = 0;
  const r = robo();
  // As 12 primeiras tentativas falham (sessão caída); depois de religar, tudo abre.
  r.deps.extrair = async (_p, codigo) => {
    chamadas++;
    r.estado.visitadas.push(codigo);
    if (chamadas <= LIMITE_SEGUIDAS) throw new Error('sessão caiu');
    return { linhas: [{ nome: 'Pessoa de Teste', lista: 'membros' }] };
  };
  const resumo = await coletar({ client: {}, fila, deps: r.deps });
  assert.equal(r.estado.logins, 2, 'religou uma vez');
  assert.deepEqual(r.estado.esperas.filter((ms) => ms === 5), [5], 'esperou antes de religar');
  assert.equal(resumo.religadas, 1);
  // A 12ª ação (onde a pane foi percebida) foi tentada de novo e gravada.
  assert.equal(r.estado.gravadas.includes(fila[LIMITE_SEGUIDAS - 1]), true);
  assert.equal(resumo.ok, 3);
  assert.equal(resumo.erro, LIMITE_SEGUIDAS - 1);
});

test('se nem religando resolve, desiste em vez de ficar num laço', async () => {
  const fila = Array.from({ length: 200 }, (_, i) => `EV${String(i).padStart(3, '0')}-2025`);
  const r = robo();
  r.deps.extrair = async () => { throw new Error('conta bloqueada'); };
  const resumo = await coletar({ client: {}, fila, deps: r.deps });
  assert.equal(resumo.religadas, MAX_RELIGADAS);
  assert.equal(r.estado.gravadas.length, 0);
  assert.equal(r.estado.logins, MAX_RELIGADAS + 1);
});
