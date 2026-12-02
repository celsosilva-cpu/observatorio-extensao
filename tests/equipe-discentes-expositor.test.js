// EXPOSITOR CONTA; OUVINTE NÃO.
//
// Decisão do Celso em 02/12/2026, depois de perguntar por que expositor estava
// fora. Até então os dois ficavam no mesmo balde, numa lista chamada
// FUNCAO_PLATEIA — um atalho: ouvinte ASSISTE, expositor É ASSISTIDO. Numa
// mostra ou feira, é o expositor que entrega o conteúdo a quem visita, e
// portanto está do lado de quem faz a ação acontecer.
//
// Peso da mudança, medido antes de fazê-la: em 2025, 273 estudantes apareciam
// só como expositores e sumiam da conta (5,9% a mais). Entre 2021 e 2026, de
// 45 a 273 por ano.

const test = require('node:test');
const assert = require('node:assert/strict');

const { nomesDiscentesPorAno, FUNCAO_PLATEIA } = require('../src/historico/equipe-discentes');

const dataset = [{ cod: 'EV1-2025', ano: '2025', tipo: 'EVENTO' }];
const linha = (nome, funcao) => ({ codigo: 'EV1-2025', nome, lista: 'membros', categoria: 'discente', funcao });
const pessoas = (equipe) => {
  const r = nomesDiscentesPorAno(equipe, dataset, 'EVENTO');
  return r['2025'] ? [...r['2025'].keys()].length : 0;
};

test('expositor conta como quem faz extensão', () => {
  assert.equal(pessoas([linha('Ana Expositora', 'EXPOSITOR')]), 1);
  assert.equal(pessoas([linha('Ana Expositora', 'EXPOSITOR (A)')]), 1, 'a forma feminina também');
});

test('ouvinte continua fora: assistir não é executar', () => {
  assert.equal(pessoas([linha('Beto Ouvinte', 'OUVINTE')]), 0);
});

test('quem é ouvinte numa ação e expositor noutra conta uma vez', () => {
  assert.equal(pessoas([linha('Carla', 'OUVINTE'), linha('Carla', 'EXPOSITOR')]), 1);
});

test('a lista de plateia ficou só com ouvinte', () => {
  assert.ok(FUNCAO_PLATEIA.has('OUVINTE'));
  assert.ok(!FUNCAO_PLATEIA.has('EXPOSITOR'), 'expositor saiu da plateia');
  assert.ok(!FUNCAO_PLATEIA.has('EXPOSITOR (A)'));
});

test('as outras funções seguem contando', () => {
  assert.equal(pessoas([linha('Dora', 'COLABORADOR'), linha('Edu', 'MINISTRANTE')]), 2);
});

test('público nunca entra, qualquer que seja a função', () => {
  const doPublico = { codigo: 'EV1-2025', nome: 'Fabio', lista: 'publico', categoria: 'discente', funcao: 'EXPOSITOR' };
  assert.equal(pessoas([doPublico]), 0, 'lista "publico" é quem recebe, não quem faz');
});
