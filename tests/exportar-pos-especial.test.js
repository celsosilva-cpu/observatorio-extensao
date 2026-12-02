// O aluno especial chega com o programa POR EXTENSO, vindo da linha de busca
// ("MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA..."), enquanto todos os
// outros chegam da ficha, com sigla e campus ("MESTRADO EM AQUICULTURA.../
// PPGAQRAT - BELÉM"). Se o agregador não casar os dois, o mesmo programa vira
// duas linhas no cartão — uma com sigla e outra com o nome inteiro — e o
// ranking fica errado.

const test = require('node:test');
const assert = require('node:assert/strict');

const { agregar } = require('../scripts/exportar-pos-na-extensao');

const varredura = (decisoes) => ({ decisoes });

test('o aluno especial entra no MESMO programa de quem veio da ficha', () => {
  const r = agregar(varredura({
    a: { pos: true, programa: 'MESTRADO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS/PPGAQRAT - BELÉM' },
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS', especial: true },
  }));
  assert.equal(r.programas.length, 1, 'tinha de ser um programa só: ' + JSON.stringify(r.programas.map((p) => p.sigla)));
  assert.equal(r.programas[0].sigla, 'PPGAQRAT');
  assert.equal(r.programas[0].pessoas, 2);
});

test('conta os alunos especiais à parte', () => {
  const r = agregar(varredura({
    a: { pos: true, programa: 'MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM' },
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
    c: { pos: true, programa: 'DOUTORADO EM AGRONOMIA/PPGAGRO - BELÉM' },
  }));
  assert.equal(r.pessoas.especiais, 1);
  assert.equal(r.pessoas.daPos, 3);
});

test('o nível do aluno especial é contado como o dos outros', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
    c: { pos: true, programa: 'DOUTORADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
  }));
  assert.equal(r.porNivel.Mestrado, 1);
  assert.equal(r.porNivel.Doutorado, 1);
});

// O programa do aluno especial não traz campus. Inventar "BELÉM" porque o
// programa costuma ser de Belém seria afirmar o que ninguém disse.
test('sem campus na linha, o campus não é chutado', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM DIREITO DIGITAL', especial: true },
  }));
  assert.deepEqual(r.campi, [], 'não havia campus a declarar');
});

test('programa só de aluno especial, sem par na ficha, ainda assim aparece', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM DIREITO DIGITAL', especial: true },
  }));
  assert.equal(r.programas.length, 1);
  assert.equal(r.programas[0].pessoas, 1);
  assert.ok(/DIREITO DIGITAL/i.test(r.programas[0].nome), 'o nome tem de sobreviver: ' + r.programas[0].nome);
});
