const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { extrairCpfsDeMatriz } = require('../src/historico/participantes/leitor-bases');

describe('extrairCpfsDeMatriz', () => {
  test('acha o cabeçalho abaixo do título/metadados e lê a coluna CPF', () => {
    // Espelha o formato real do "RELATÓRIO DE CONSULTA POR SERVIDORES":
    // título + metadados nas primeiras linhas, depois o cabeçalho real.
    const matriz = [
      ['RELATÓRIO DE CONSULTA POR SERVIDORES'],
      [],
      ['Situação do Servidor: Ativo Permanente'],
      ['Categoria do Servidor: Docente'],
      ['SIAPE', 'NOME', 'CPF', 'ENDEREÇO'],
      ['123', 'ANA', '000.000.001-91', 'rua x'],
      ['456', 'BIA', 11122233344, 'rua y'],
    ];
    const set = extrairCpfsDeMatriz(matriz);
    assert.equal(set.size, 2);
    assert.ok(set.has('00000000191'));
    assert.ok(set.has('11122233344'));
  });
  test('sem coluna CPF → set vazio', () => {
    const set = extrairCpfsDeMatriz([['SIAPE', 'NOME'], ['1', 'X']]);
    assert.equal(set.size, 0);
  });
  test('ignora CPF vazio/inválido', () => {
    const set = extrairCpfsDeMatriz([['CPF'], [''], ['123456789012']]);
    assert.equal(set.size, 0);
  });
});
