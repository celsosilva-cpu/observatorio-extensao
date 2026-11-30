// A trava de escopo no caminho para o BI: o que estiver na lista de
// escopo-publicavel.js é contado e deixado de fora — e o resumo da rodada não
// dá nome de modalidade ao que foi segurado. Até 30/11/2026 o resumo dizia
// "(prestação de serviços)", embora a lista esteja vazia desde 05/11/2026 e
// prestação de serviços seja publicada como as outras.
//
// O banco é de mentira; nada sai da máquina. Códigos e títulos inventados.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const raiz = path.join(__dirname, '..', 'src');
function trocar(caminhoRelativo, exportado) {
  const id = require.resolve(path.join(raiz, caminhoRelativo));
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado };
}

let gravadas = [];
trocar('historico/storage.js', {
  buscarAcoesParaBI: async () => [
    { codigo: 'EV001-2025', tipo: 'EVENTO', titulo: 'Feira de Ciências', ano: 2025, detalhes: {} },
    { codigo: 'XX001-2025', tipo: 'MODALIDADE NOVA', titulo: 'Outra coisa', ano: 2025, detalhes: {} },
  ],
  buscarListasDeEquipe: async () => [],
  upsertBiAcao: async (linha) => { gravadas.push(linha.codigo); },
  salvarBiAcoesAuxiliares: async () => {},
});

const { PADROES_FORA } = require('../src/historico/escopo-publicavel');
const biTransform = require('../src/historico/bi-transform');

// Roda a transformação calada e devolve o resultado com a última linha do resumo.
async function rodar() {
  gravadas = [];
  const mensagens = [];
  const original = console.log;
  console.log = () => {};
  try {
    const resultado = await biTransform.executar({ onProgresso: (p) => { if (p.mensagem) mensagens.push(p.mensagem); } });
    return { resultado, resumo: mensagens[mensagens.length - 1] };
  } finally { console.log = original; }
}

test('com a lista de escopo vazia, tudo vai para o BI e o resumo não fala em escopo', async () => {
  assert.deepEqual(PADROES_FORA, [], 'hoje nenhuma modalidade está segurada');
  const { resultado, resumo } = await rodar();
  assert.deepEqual(resultado, { total: 2, erros: 0, foraDeEscopo: 0 });
  assert.deepEqual(gravadas, ['EV001-2025', 'XX001-2025']);
  assert.match(resumo, /2 sucesso, 0 erros$/);
});

test('modalidade segurada fica fora do BI, é contada, e o resumo não lhe dá outro nome', async () => {
  PADROES_FORA.push(/MODALIDADE NOVA/);
  try {
    const { resultado, resumo } = await rodar();
    assert.deepEqual(resultado, { total: 1, erros: 0, foraDeEscopo: 1 });
    assert.deepEqual(gravadas, ['EV001-2025']);
    assert.match(resumo, /1 fora do escopo publicável/);
    assert.doesNotMatch(resumo, /presta[çc][ãa]o/i, 'o que foi segurado não era prestação de serviços');
  } finally { PADROES_FORA.length = 0; }
});
