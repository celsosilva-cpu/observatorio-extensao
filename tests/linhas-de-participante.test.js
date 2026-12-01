// Quais linhas da tabela do SIGAA são PESSOA.
//
// O coletor jogava fora toda linha sem CPF e sem passaporte, com o comentário
// "linha sem identificador". A intenção era pular cabeçalho e rodapé; o efeito
// era descartar quem está na lista só com o nome — e essa pessoa sumia da
// contagem, em vez de virar externo.
//
// A regra agora é: é pessoa quem tem qualquer um dos três (CPF, passaporte ou
// nome), menos a própria linha de títulos.

const test = require('node:test');
const assert = require('node:assert/strict');

const { filtrarPessoas } = require('../src/historico/participantes/linhas-de-participante');

const COLUNAS = ['', '', 'CPF', 'Passaporte', 'Nome', 'Participação'];

test('linha com CPF é pessoa, como sempre foi', () => {
  const r = filtrarPessoas([{ cpf: '123.456.789-00', passaporte: '', nome: 'Fulana' }], COLUNAS);
  assert.equal(r.pessoas.length, 1);
  assert.equal(r.semDocumento, 0);
});

test('linha só com nome também é pessoa, e é contada à parte', () => {
  const r = filtrarPessoas([{ cpf: '', passaporte: '', nome: 'Beltrano de Tal' }], COLUNAS);
  assert.deepEqual(r.pessoas, [{ cpf: '', passaporte: '', nome: 'Beltrano de Tal' }]);
  assert.equal(r.semDocumento, 1, 'o resumo precisa saber quantas vieram assim');
});

test('linha só com passaporte é pessoa, e não conta como sem documento', () => {
  const r = filtrarPessoas([{ cpf: '', passaporte: 'AB123456', nome: 'Visitante' }], COLUNAS);
  assert.equal(r.pessoas.length, 1);
  assert.equal(r.semDocumento, 0);
});

test('linha vazia não é pessoa', () => {
  const r = filtrarPessoas([{ cpf: '', passaporte: '', nome: '' }, { cpf: ' ', passaporte: '', nome: '  ' }], COLUNAS);
  assert.deepEqual(r.pessoas, []);
  assert.equal(r.semDocumento, 0);
});

test('a linha de títulos não vira pessoa, mesmo vindo como dado', () => {
  const r = filtrarPessoas([
    { cpf: 'CPF', passaporte: 'Passaporte', nome: 'Nome' },
    { cpf: '', passaporte: '', nome: 'Nome' },
    { cpf: '', passaporte: '', nome: 'Fulana de Tal' },
  ], COLUNAS);
  assert.deepEqual(r.pessoas.map((p) => p.nome), ['Fulana de Tal']);
});

test('rodapé de paginação não vira pessoa', () => {
  const r = filtrarPessoas([
    { cpf: '', passaporte: '', nome: '200 Registro(s) Encontrado(s)' },
    { cpf: '', passaporte: '', nome: 'Página 1 de 4' },
    { cpf: '', passaporte: '', nome: 'Sicrana da Silva' },
  ], COLUNAS);
  assert.deepEqual(r.pessoas.map((p) => p.nome), ['Sicrana da Silva']);
  assert.equal(r.semDocumento, 1);
});
