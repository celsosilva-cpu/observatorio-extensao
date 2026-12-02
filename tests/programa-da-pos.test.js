// O SIGAA devolve o programa da pós numa linha só, no formato
//   "MESTRADO EM CIÊNCIAS BIOLÓGICAS/PPGBOT - BELÉM"
// e dela saem três coisas que a página mostra separadas: o nível, a sigla e o
// campus. Quem lê essa linha errado publica número errado com cara de certo —
// por isso ela tem teste antes de ter uso.

const test = require('node:test');
const assert = require('node:assert/strict');

const { decompoePrograma } = require('../src/historico/participantes/programa-da-pos');

test('a linha completa se abre em nível, nome, sigla e campus', () => {
  assert.deepEqual(decompoePrograma('MESTRADO EM CIÊNCIAS BIOLÓGICAS/PPGBOT - BELÉM'), {
    nivel: 'Mestrado', nome: 'CIÊNCIAS BIOLÓGICAS', sigla: 'PPGBOT', campus: 'BELÉM',
  });
});

test('doutorado é reconhecido como doutorado', () => {
  const r = decompoePrograma('DOUTORADO EM AGRONOMIA/PPGAGRO - BELÉM');
  assert.equal(r.nivel, 'Doutorado');
  assert.equal(r.sigla, 'PPGAGRO');
});

test('o campus não é sempre Belém', () => {
  assert.equal(decompoePrograma('MESTRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS').campus, 'PARAUAPEBAS');
  assert.equal(decompoePrograma('MESTRADO EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU').campus, 'TOMÉ-AÇU');
});

// O caso de cima é o que quebra um parser ingênuo: o NOME já tem " - " dentro
// ("ADMINISTRAÇÃO PÚBLICA - PROFIAP"), então separar a linha pelo primeiro " - "
// devolveria campus errado. Quem manda é a ÚLTIMA BARRA: tudo antes dela é
// nível + nome, e o que vem depois é "SIGLA - CAMPUS".
test('nome com hífen dentro não rouba o campus', () => {
  const r = decompoePrograma('MESTRADO EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU');
  assert.equal(r.nome, 'ADMINISTRAÇÃO PÚBLICA - PROFIAP');
  assert.equal(r.sigla, 'PROFIAP');
});

test('ficha sem curso não vira programa inventado', () => {
  for (const vazio of ['(a ficha não trouxe o curso)', '', null, undefined]) {
    const r = decompoePrograma(vazio);
    assert.equal(r.sigla, null, 'sigla de ' + JSON.stringify(vazio));
    assert.equal(r.nivel, null);
    assert.equal(r.campus, null);
  }
});

test('nível que não é mestrado nem doutorado fica em branco, não vira mestrado', () => {
  const r = decompoePrograma('ESPECIALIZAÇÃO EM ALGUMA COISA/ESP - BELÉM');
  assert.equal(r.nivel, null);
  assert.equal(r.sigla, 'ESP');
});

// Encontrados na varredura de 01/12/2026: o nível vem com um qualificador no
// meio ("MESTRADO INTEGRADO EM", "MESTRADO PROFISSIONAL EM"). Uma regex que
// exige o nível colado ao "EM" jogava essas 9 pessoas em "sem informação" —
// mestrado profissional é mestrado, e integrado também.
test('qualificador entre o nível e o "EM" não apaga o nível', () => {
  assert.equal(decompoePrograma('MESTRADO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS').nivel, 'Mestrado');
  assert.equal(decompoePrograma('DOUTORADO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS').nivel, 'Doutorado');
  assert.equal(decompoePrograma('MESTRADO PROFISSIONAL EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU').nivel, 'Mestrado');
});

test('o qualificador fica fora do nome do programa', () => {
  assert.equal(decompoePrograma('MESTRADO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS').nome, 'ZOOTECNIA NOS TRÓPICOS');
});
