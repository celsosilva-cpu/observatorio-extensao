// A pós-graduação nos cartões (site/observatorio/nivel-pos.js).
//
// O que estes testes guardam:
//   · zero é diferente de "não sei" — zero quer dizer que procuramos;
//   · a pós nunca é somada de volta ao indicador de graduação;
//   · os três números (equipe, pós, graduação) sempre fecham;
//   · o cartão não escreve a pós quando não há ninguém da pós, mas a ficha do
//     indicador diz que a conferência foi feita.

const test = require('node:test');
const assert = require('node:assert/strict');
const { posDaModalidade, fraseCurta, fraseDaFicha } = require('../site/observatorio/nivel-pos.js');

const DADOS = {
  posEmEquipes: {
    aplicado: true,
    porModalidade: {
      eventos: { pos: { 2025: 25, 2024: 15 }, total: { 2025: 3426, 2024: 3066 } },
      programas: { pos: { 2025: 0 }, total: { 2025: 51 } },
      cursos: { pos: {}, total: {} },
    },
  },
};

test('o par vem com a equipe inteira, a pós e a graduação — e os três fecham', () => {
  const p = posDaModalidade(DADOS, 'eventos', '2025');
  assert.deepEqual(p, { pos: 25, total: 3426, graduacao: 3401 });
  assert.equal(p.pos + p.graduacao, p.total, 'a soma das duas partes é a equipe');
});

test('zero da pós é um resultado, não falta de dado', () => {
  const p = posDaModalidade(DADOS, 'programas', '2025');
  assert.deepEqual(p, { pos: 0, total: 51, graduacao: 51 });
  // E o cartão fica quieto: zero não acrescenta nada à manchete.
  assert.equal(fraseCurta(p), '');
  // Mas a ficha diz que foi procurado — é o que torna a conta auditável.
  assert.match(fraseDaFicha(p), /Nenhum estudante de pós-graduação/);
  assert.match(fraseDaFicha(p), /51/);
});

test('ano, modalidade ou arquivo sem dado devolvem null, nunca zero', () => {
  assert.equal(posDaModalidade(DADOS, 'eventos', '2019'), null, 'ano que não existe');
  assert.equal(posDaModalidade(DADOS, 'cursos', '2025'), null, 'modalidade sem contagem');
  assert.equal(posDaModalidade(DADOS, 'inventada', '2025'), null, 'modalidade desconhecida');
  assert.equal(posDaModalidade({ posEmEquipes: { aplicado: false } }, 'eventos', '2025'), null);
  assert.equal(posDaModalidade({}, 'eventos', '2025'), null);
  assert.equal(posDaModalidade(null, 'eventos', '2025'), null);
  // Sem dado, cartão e ficha ficam vazios — nada de "0" inventado na tela.
  assert.equal(fraseCurta(null), '');
  assert.equal(fraseDaFicha(null), '');
});

test('a frase do cartão concorda em número e traz o milhar em português', () => {
  assert.equal(fraseCurta({ pos: 1, total: 10, graduacao: 9 }), '1 da pós fica fora desta conta');
  assert.equal(fraseCurta({ pos: 25, total: 3426, graduacao: 3401 }), '25 da pós ficam fora desta conta');
  assert.match(fraseCurta({ pos: 1234, total: 5000, graduacao: 3766 }), /1\.234/);
});

test('a ficha mostra a equipe inteira ao lado da pós, para a subtração ficar visível', () => {
  const ficha = fraseDaFicha(posDaModalidade(DADOS, 'eventos', '2025'));
  assert.match(ficha, /25 de pós-graduação/);
  assert.match(ficha, /3\.426/, 'a equipe inteira');
  assert.match(ficha, /3\.401/, 'a graduação, que é o indicador');
  assert.match(ficha, /denominador é a população de graduação/, 'o porquê de não somar');
});

test('mais pós do que gente na equipe não passa (arquivo desencontrado)', () => {
  const torto = { posEmEquipes: { aplicado: true, porModalidade: { eventos: { pos: { 2025: 99 }, total: { 2025: 10 } } } } };
  const p = posDaModalidade(torto, 'eventos', '2025');
  // O gerador já apara isso na origem; aqui a garantia é a mesma de lá: a
  // graduação nunca fica negativa.
  assert.ok(p.graduacao >= 0, 'nunca uma graduação negativa na tela');
});
