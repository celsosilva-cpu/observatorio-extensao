const test = require('node:test');
const assert = require('node:assert');
const { MUN_RI, MUN_CANON, CAMPUS_SEDE } = require('../site/observatorio/regioes.js');

test('144 municípios do Pará mapeados', () => {
  assert.strictEqual(Object.keys(MUN_RI).length, 144);
});

test('exatamente 12 Regiões de Integração', () => {
  assert.strictEqual(new Set(Object.values(MUN_RI)).size, 12);
});

test('nomes das RIs batem com a geometria do mapa', () => {
  const esperadas = ['Araguaia','Baixo Amazonas','Carajás','Guajará','Guamá',
    'Lago de Tucuruí','Marajó','Rio Caeté','Rio Capim','Tapajós','Tocantins','Xingu'];
  assert.deepStrictEqual([...new Set(Object.values(MUN_RI))].sort((a,b)=>a.localeCompare(b,'pt-BR')), esperadas);
});

test('municípios do dados.json resolvem (exceto fora do Pará)', () => {
  const d = require('../site/observatorio/dados.json');
  // Municípios de OUTROS estados já vistos na base. Um nome novo aqui significa
  // ou ação fora do PA (acrescentar) ou grafia errada de município paraense
  // (corrigir em MUN_CANON, não aqui — senão o município some da contagem).
  const FORA = new Set([
    'RECIFE', 'RIO BRANCO', 'MACAPÁ', 'MAZAGÃO', 'AMAPÁ', 'ALTA FLORESTA', 'NOVA MONTE VERDE',
    // Vistos no HEAD de 05/11/2026, com o teste já vermelho antes da entrada de
    // programas e projetos: AP, SP, GO e TO.
    'FERREIRA GOMES', 'SÃO PAULO', 'TEREZÓPOLIS DE GOIÁS', 'PALMAS',
    // Chegaram com programas e projetos (05/11/2026): RJ, AM e MT.
    'RIO DE JANEIRO', 'MANICORÉ', 'CUIABÁ',
    // PJ093-2026, na RESEX do Rio Cautário (29/11/2026): RO.
    'GUAJARÁ-MIRIM',
  ]);
  const naoResolvidos = [...new Set(d.acoes.flatMap(a => a.mun))]
    .filter(m => !FORA.has(m) && !MUN_RI[MUN_CANON[m] || m]);
  assert.deepStrictEqual(naoResolvidos, []);
});

test('CAMPUS_SEDE: 6 campi, cada sede é município do Pará', () => {
  assert.strictEqual(Object.keys(CAMPUS_SEDE).length, 6);
  for (const [campus, sede] of Object.entries(CAMPUS_SEDE)) {
    assert.ok(MUN_RI[sede], `${campus}: sede ${sede} não está em MUN_RI`);
  }
});

test('distrito Mirasselvas resolve para Capanema', () => {
  assert.strictEqual(MUN_CANON['MIRASSELVAS'], 'CAPANEMA');
});
