const test = require('node:test');
const assert = require('node:assert');
const { calcularCursos, serieCursos, formatoDe } = require('../site/observatorio/cursos.js');
const { nomesDiscentesPorAno } = require('../src/historico/equipe-discentes');

const curso = (o) => Object.assign({ tipo: 'CURSO', ano: '2025', ch: 0, partTotal: 0, partExt: 0, memDis: 0, mun: [], ods: [], pubs: [] }, o);

test('formatoDe lê os quatro valores do SIGAA pelos três formatos da definição', () => {
  assert.strictEqual(formatoDe('Presencial'), 'presencial');
  assert.strictEqual(formatoDe('Remoto'), 'distancia');
  assert.strictEqual(formatoDe('A Distância'), 'distancia');
  assert.strictEqual(formatoDe('Semi-Presencial'), 'hibrido');
  assert.strictEqual(formatoDe(null), 'ni');
});

test('hora de formação é carga horária × concluintes; curso sem lista entra com zero', () => {
  const r = calcularCursos([
    curso({ cod: 'A', ch: 10, partTotal: 20, partExt: 5 }),
    curso({ cod: 'B', ch: 40, partTotal: 0 }),
  ], {});
  assert.strictEqual(r.horas, 200);
  assert.strictEqual(r.horasExt, 50);
  assert.strictEqual(r.maisHoras.length, 1);
  assert.strictEqual(r.concentracaoHoras, 1);
});

test('faixas de carga horária: 12h fica em "até 12h", 13h na seguinte, e não há piso', () => {
  const r = calcularCursos([curso({ ch: 4 }), curso({ ch: 12 }), curso({ ch: 13 }), curso({ ch: 61 }), curso({ ch: 0 })], {});
  assert.deepStrictEqual(r.faixasCH.map((f) => f.n), [2, 1, 0, 1]);
  assert.strictEqual(r.semCH, 1);
  assert.strictEqual(r.criterios.chDefinida, 4);
});

test('critérios da definição: externo entre os que têm lista, estudante na equipe entre todos', () => {
  const r = calcularCursos([
    curso({ partTotal: 10, partExt: 2, memDis: 1 }),
    curso({ partTotal: 10, partExt: 0, memDis: 0 }),
    curso({ partTotal: 0, memDis: 3 }),
  ], {});
  assert.deepStrictEqual(r.criterios, { total: 3, chDefinida: 0, comLista: 2, comExterno: 1, comDiscente: 2 });
  // público de curso é fechado: o denominador é o total, e quem não tem lista
  // também não tem externo identificado
  assert.strictEqual(r.semExterno.num, 2);
  assert.strictEqual(r.semExterno.den, 3);
  assert.strictEqual(r.semExterno.comListaSemExt, 1);
  assert.strictEqual(r.semExterno.semLista, 1);
});

test('ACE e financiamento separam o vazio do "não"', () => {
  const r = calcularCursos([curso({ ace: true, fin: 'A' }), curso({ ace: false, fin: 'E' }), curso({ ace: null })], {});
  assert.deepStrictEqual(r.ace, { sim: 1, nao: 1, sem: 1 });
  assert.deepStrictEqual(r.fin, { A: 1, I: 0, E: 1, IE: 0, ni: 1 });
});

test('a série conta só cursos e abre as horas por formato', () => {
  const s = serieCursos([
    curso({ ch: 10, partTotal: 3, mod: 'Remoto' }),
    curso({ ch: 2, partTotal: 5, mod: 'Presencial' }),
    { tipo: 'EVENTO', ano: '2025', ch: 100, partTotal: 100 },
  ], ['2025']);
  assert.strictEqual(s[0].cursos, 2);
  assert.strictEqual(s[0].horas, 40);
  assert.deepStrictEqual(s[0].horasFormato, { presencial: 10, distancia: 30, hibrido: 0, ni: 0 });
});

test('a peneira de discentes aceita o tipo, e sem ele continua em EVENTO', () => {
  const dataset = [{ cod: 'CR1', ano: '2025', tipo: 'CURSO' }, { cod: 'EV1', ano: '2025', tipo: 'EVENTO' }];
  const equipe = [
    { codigo: 'CR1', nome: 'Ana Souza', lista: 'membros', categoria: 'discente', funcao: 'MINISTRANTE' },
    { codigo: 'EV1', nome: 'Bia Lima', lista: 'membros', categoria: 'discente', funcao: 'ORGANIZADOR' },
    { codigo: 'CR1', nome: 'Caio Reis', lista: 'membros', categoria: 'discente', funcao: 'OUVINTE' },
  ];
  assert.strictEqual(nomesDiscentesPorAno(equipe, dataset)['2025'].size, 1);
  const c = nomesDiscentesPorAno(equipe, dataset, 'CURSO')['2025'];
  assert.strictEqual(c.size, 1);
  assert.ok(c.has('ANA SOUZA'));
});
