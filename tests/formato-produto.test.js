'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { familiaProduto } = require('../src/historico/formato-produto');

const f = (tipoEsp, tit = 'Um produto') => familiaProduto({ tipoEsp, tit });

test('famílias pelo tipo do SIGAA (lista do FORPROEX)', () => {
  assert.strictEqual(f('CARTILHA'), 'material');
  assert.strictEqual(f('FACÍCULO'), 'material');
  assert.strictEqual(f('JOGO EDUCATIVO'), 'material');
  assert.strictEqual(f('LIVRO'), 'publicacao');
  assert.strictEqual(f('eBook'), 'publicacao');
  assert.strictEqual(f('JORNAL'), 'publicacao');
  assert.strictEqual(f('PRODUTO AUDIOVISUAL - VÍDEO'), 'midia');
  assert.strictEqual(f('PROGRAMA DE RÁDIO'), 'midia');
  assert.strictEqual(f('PROGRAMA DE TV'), 'midia');
  assert.strictEqual(f('OUTROS'), 'outros');
});

test('visita registrada como produto parece outra modalidade', () => {
  assert.strictEqual(f('OUTROS', 'Visita da Escola Céu Azul ao Projeto Planeta Animalia'), 'outra_modalidade');
  assert.strictEqual(f('OUTROS', 'Visita Guiada da Centro Educacional Santa Rita de Cássia ao Projeto'), 'outra_modalidade');
});

test('guia de visita não é visita', () => {
  assert.strictEqual(f('OUTROS', 'Guia Interativo Sobre a Coleção da Fauna Silvestre de Carajás'), 'outros');
});

test('sem produto não quebra', () => {
  assert.strictEqual(familiaProduto(null), null);
});
