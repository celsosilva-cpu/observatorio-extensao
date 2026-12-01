// Último recurso: quem entra na lista SEM CPF é procurado pelo NOME.
//
// A régua, definida pelo Celso em 01/12/2026: a busca é por CPF; só quando ele
// não existe é que se procura pelo nome. E com cuidado, porque nome não
// identifica ninguém — duas pessoas podem ter o mesmo.
//
// O que medi antes de escrever isto (01/12/2026): a base de servidores tem
// 1.060 pessoas e NENHUM homônimo interno. Dos 3.383 nomes que hoje aparecem
// como externos, 25 batem com algum servidor — quase todos com nome de 4 ou 5
// partes. Mas 171 desses nomes têm só uma ou duas palavras: aí casar é chute.
// Daí a régua de partes mínimas.

const test = require('node:test');
const assert = require('node:assert/strict');

const { vinculoPorNome, PARTES_MINIMAS } = require('../src/historico/participantes/vinculo-por-nome');

// base: Map(nome normalizado → vínculo), como vem de rh_servidores.
const BASE = new Map([
  ['MARIA DA SILVA SANTOS', 'Docente'],
  ['JOAO PEREIRA', 'TAE'],
  ['ANA LUCIA COSTA PEREIRA LIMA', 'TAE'],
]);

test('nome completo que bate com a base devolve o vínculo', () => {
  assert.deepEqual(vinculoPorNome('Maria da Silva Santos', BASE), { vinculo: 'Docente', nomeChave: 'MARIA DA SILVA SANTOS' });
  assert.equal(vinculoPorNome('ana lúcia costa pereira lima', BASE).vinculo, 'TAE');
});

test('acento e caixa não atrapalham: é a mesma chave do RH', () => {
  assert.equal(vinculoPorNome('MARIA DA SILVA SANTOS', BASE).vinculo, 'Docente');
  assert.equal(vinculoPorNome('  Maria   da Silva  Santos ', BASE).vinculo, 'Docente');
});

test('nome curto demais NÃO casa, mesmo estando na base', () => {
  assert.equal(PARTES_MINIMAS >= 3, true, 'a régua precisa exigir ao menos três partes');
  assert.deepEqual(vinculoPorNome('João Pereira', BASE), { vinculo: null, motivo: 'nome-curto' });
});

test('quem não está na base continua sem vínculo', () => {
  assert.deepEqual(vinculoPorNome('Fulana de Tal Qualquer', BASE), { vinculo: null, motivo: 'nao-encontrado' });
});

test('nome vazio ou lixo não casa com nada', () => {
  for (const ruim of ['', '   ', null, undefined, '123456', '---']) {
    assert.equal(vinculoPorNome(ruim, BASE).vinculo, null, String(ruim));
  }
});

test('partículas não contam como parte do nome', () => {
  // "Ana de Sá" tem três palavras, mas só duas são nome de verdade.
  assert.deepEqual(vinculoPorNome('Ana de Sá', BASE), { vinculo: null, motivo: 'nome-curto' });
});

test('base vazia ou ausente não quebra', () => {
  assert.equal(vinculoPorNome('Maria da Silva Santos', new Map()).vinculo, null);
  assert.equal(vinculoPorNome('Maria da Silva Santos', null).vinculo, null);
});
