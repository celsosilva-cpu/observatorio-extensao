// A busca pelas pessoas sem curso precisa ser RETOMÁVEL: são ~1.000 listas, e
// uma corrida de horas que recomeça do zero a cada vez nunca chega ao fim.
//
// O risco de acumular é perder o que já se tinha: reescrever o arquivo com só
// os achados da rodada nova apaga os da rodada anterior. Por isso a junção é
// uma função com teste.

const test = require('node:test');
const assert = require('node:assert/strict');

const { juntarAchados, listasJaLidas } = require('../src/historico/participantes/achados-sem-curso');

const a1 = { acao: 'EV055-2021', cpf: '11111111111', nome: 'A' };
const a2 = { acao: 'CR008-2023', cpf: '22222222222', nome: 'B' };
const a3 = { acao: 'CR003-2021', cpf: '33333333333', nome: 'C' };

test('junta sem perder o que já havia', () => {
  const r = juntarAchados([a1, a2], [a3]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.cpf).sort(), ['11111111111', '22222222222', '33333333333']);
});

test('a mesma pessoa não entra duas vezes', () => {
  const r = juntarAchados([a1, a2], [a1, a3]);
  assert.equal(r.length, 3, 'a1 estava nos dois lados');
});

test('sem achados novos, nada se perde', () => {
  assert.equal(juntarAchados([a1, a2], []).length, 2);
  assert.equal(juntarAchados([a1, a2], null).length, 2);
});

test('primeira rodada: não havia nada antes', () => {
  assert.equal(juntarAchados(null, [a1]).length, 1);
  assert.equal(juntarAchados([], []).length, 0);
});

// As listas já lidas também precisam ser lembradas, senão a retomada relê as
// mesmas 80 e nunca alcança as menores, onde estão os que faltam.
test('as listas lidas se somam, sem repetir', () => {
  assert.deepEqual(listasJaLidas(['EV1-2021', 'CR2-2022'], ['CR2-2022', 'EV3-2023']).sort(),
    ['CR2-2022', 'EV1-2021', 'EV3-2023']);
});

test('retomada sem histórico começa do zero', () => {
  assert.deepEqual(listasJaLidas(null, ['EV1-2021']), ['EV1-2021']);
  assert.deepEqual(listasJaLidas(undefined, undefined), []);
});
