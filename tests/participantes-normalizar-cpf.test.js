const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { normalizarCpf } = require('../src/historico/participantes/normalizar-cpf');

describe('normalizarCpf', () => {
  test('remove pontuação e mantém 11 dígitos', () => {
    assert.equal(normalizarCpf('000.000.001-91'), '00000000191');
  });
  test('completa zero à esquerda quando o Excel comeu o zero (número de 10 dígitos)', () => {
    assert.equal(normalizarCpf(191), '00000000191');
  });
  test('vazio/nulo → null', () => {
    assert.equal(normalizarCpf(''), null);
    assert.equal(normalizarCpf(null), null);
    assert.equal(normalizarCpf(undefined), null);
  });
  test('mais de 11 dígitos → null', () => {
    assert.equal(normalizarCpf('123456789012'), null);
  });
});
