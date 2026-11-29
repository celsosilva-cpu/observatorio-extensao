const test = require('node:test');
const assert = require('node:assert');
const { MAPA_RI } = require('../site/observatorio/mapa-ri.js');
const { MUN_RI } = require('../site/observatorio/regioes.js');

test('viewBox no formato "0 0 W H" com dimensões positivas', () => {
  assert.match(MAPA_RI.viewBox, /^0 0 \d+(\.\d+)? \d+(\.\d+)?$/);
  const [, , w, h] = MAPA_RI.viewBox.split(' ').map(Number);
  assert.ok(w > 0 && h > 0, 'largura e altura > 0');
});

test('12 regiões, com os mesmos nomes da tabela município→RI', () => {
  const nomesMapa = Object.keys(MAPA_RI.paths).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const nomesTabela = [...new Set(Object.values(MUN_RI))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  assert.deepStrictEqual(nomesMapa, nomesTabela);
});

test('cada região tem um path SVG válido (começa em M, fecha em Z)', () => {
  for (const [nome, d] of Object.entries(MAPA_RI.paths)) {
    assert.ok(typeof d === 'string' && d.length > 20, `${nome}: path não vazio`);
    assert.ok(d.trimStart().startsWith('M'), `${nome}: começa com M`);
    assert.ok(d.trimEnd().endsWith('Z'), `${nome}: fecha com Z`);
    assert.ok(!/NaN|undefined/.test(d), `${nome}: sem NaN/undefined`);
  }
});

test('centroides: um por município do Pará, inteiros, dentro do viewBox', () => {
  const [, , w, h] = MAPA_RI.viewBox.split(' ').map(Number);
  const ordena = (a, b) => a.localeCompare(b, 'pt-BR');
  assert.deepStrictEqual(Object.keys(MAPA_RI.centroides).sort(ordena), Object.keys(MUN_RI).sort(ordena));
  for (const [nome, [x, y]] of Object.entries(MAPA_RI.centroides)) {
    assert.ok(Number.isInteger(x) && Number.isInteger(y), `${nome}: coordenadas inteiras`);
    assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `${nome}: dentro do viewBox`);
  }
});

test('geografia básica: Belém a leste de Santarém; Marabá ao sul de Belém (y cresce para baixo)', () => {
  const c = MAPA_RI.centroides;
  assert.ok(c['BELÉM'][0] > c['SANTARÉM'][0], 'Belém mais a leste');
  assert.ok(c['MARABÁ'][1] > c['BELÉM'][1], 'Marabá mais ao sul');
});
