// A contagem de equipe que vai para o BI (bi_acoes.membros_*) é a mesma que o
// site usa: entre a ficha e a lista nominal, vale a lida por último; ficha
// vazia cede à lista. Até 30/11/2026 só o gerador do site fazia essa escolha, e
// o Power BI lia os quatro números da ficha como estavam — em 44 ações,
// diferentes do site.
//
// O banco é de mentira; nada sai da máquina. Códigos e datas inventados.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const raiz = path.join(__dirname, '..', 'src');
function trocar(caminhoRelativo, exportado) {
  const id = require.resolve(path.join(raiz, caminhoRelativo));
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado };
}

const cena = { acoes: [], listas: [], falhaNasListas: null, gravadas: {} };
trocar('historico/storage.js', {
  buscarAcoesParaBI: async () => cena.acoes,
  buscarListasDeEquipe: async () => { if (cena.falhaNasListas) throw new Error(cena.falhaNasListas); return cena.listas; },
  upsertBiAcao: async (linha) => { cena.gravadas[linha.codigo] = linha; },
  salvarBiAcoesAuxiliares: async () => {},
});
const biTransform = require('../src/historico/bi-transform');

const acao = (codigo, membros, lidaEm) => ({
  codigo, tipo: 'EVENTO', titulo: 'Ação ' + codigo, ano: 2025, detalhes_coletados_em: lidaEm,
  detalhes: membros ? { membrosExterno: membros[0], membrosDocente: membros[1], membrosDiscente: membros[2], membrosServidor: membros[3] } : {},
});
const pessoas = (codigo, categoria, n, coletadoEm) =>
  Array.from({ length: n }, () => ({ codigo, lista: 'membros', categoria, coletado_em: coletadoEm }));
const equipeDe = (codigo) => {
  const l = cena.gravadas[codigo];
  return [l.membros_externo, l.membros_docente, l.membros_discente, l.membros_servidor];
};

async function rodar({ acoes, listas = [], falhaNasListas = null }) {
  Object.assign(cena, { acoes, listas, falhaNasListas, gravadas: {} });
  const mensagens = [];
  const original = console.log;
  console.log = () => {};
  try {
    const resultado = await biTransform.executar({ onProgresso: (p) => { if (p.mensagem) mensagens.push(p.mensagem); } });
    return { resultado, mensagens };
  } finally { console.log = original; }
}

test('sem lista nominal, vale a ficha — inclusive o "não sei"', async () => {
  await rodar({ acoes: [acao('EV001-2025', [1, 2, 3, 0], '2026-11-05T10:00:00Z'), acao('PJ001-2025', null, '2026-11-05T10:00:00Z')] });
  assert.deepEqual(equipeDe('EV001-2025'), [1, 2, 3, 0]);
  assert.deepEqual(equipeDe('PJ001-2025'), [null, null, null, null], 'sem número e sem lista continua desconhecido, não vira zero');
});

test('ficha zerada cede à lista: equipe vazia não existe', async () => {
  await rodar({
    acoes: [acao('EV106-2024', [0, 0, 0, 0], '2026-11-20T10:00:00Z')],
    listas: [...pessoas('EV106-2024', 'docente', 4, '2026-11-10T10:00:00Z'), ...pessoas('EV106-2024', 'discente', 172, '2026-11-10T10:00:00Z')],
  });
  assert.deepEqual(equipeDe('EV106-2024'), [0, 4, 172, 0]);
});

test('as duas conhecidas e diferentes: vale a lida por último', async () => {
  const lista = [...pessoas('A', 'docente', 5, '2026-11-15T10:00:00Z'), ...pessoas('B', 'docente', 5, '2026-11-15T10:00:00Z')];
  await rodar({
    acoes: [acao('A', [0, 3, 0, 0], '2026-11-05T10:00:00Z'), acao('B', [0, 3, 0, 0], '2026-11-25T10:00:00Z')],
    listas: lista,
  });
  assert.deepEqual(equipeDe('A'), [0, 5, 0, 0], 'lista mais nova que a ficha');
  assert.deepEqual(equipeDe('B'), [0, 3, 0, 0], 'ficha relida depois da lista');
});

test('lista de público alvo não é equipe', async () => {
  await rodar({
    acoes: [acao('EV002-2025', [0, 2, 0, 0], '2026-11-05T10:00:00Z')],
    listas: Array.from({ length: 30 }, () => ({ codigo: 'EV002-2025', lista: 'publico', categoria: 'discente', coletado_em: '2026-11-15T10:00:00Z' })),
  });
  assert.deepEqual(equipeDe('EV002-2025'), [0, 2, 0, 0]);
});

test('se a leitura das listas falhar, o BI segue com a ficha e avisa', async () => {
  const { resultado, mensagens } = await rodar({ acoes: [acao('EV001-2025', [1, 2, 3, 0], '2026-11-05T10:00:00Z')], falhaNasListas: 'banco fora do ar' });
  assert.deepEqual(resultado, { total: 1, erros: 0, foraDeEscopo: 0 });
  assert.deepEqual(equipeDe('EV001-2025'), [1, 2, 3, 0]);
  assert.ok(mensagens.some((m) => /listas de equipe/.test(m) && /banco fora do ar/.test(m)), 'esperava o aviso no registro');
});

test('o resumo diz em quantas ações a lista prevaleceu', async () => {
  const { mensagens } = await rodar({
    acoes: [acao('EV106-2024', [0, 0, 0, 0], '2026-11-20T10:00:00Z'), acao('EV001-2025', [1, 2, 3, 0], '2026-11-05T10:00:00Z')],
    listas: pessoas('EV106-2024', 'docente', 4, '2026-11-10T10:00:00Z'),
  });
  assert.match(mensagens[mensagens.length - 1], /equipe pela lista nominal em 1/);
});
