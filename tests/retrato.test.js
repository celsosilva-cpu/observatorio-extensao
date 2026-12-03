// Quem coordena, e de quem é o retrato que pode ir ao ar (src/agenda/retrato.js).

const test = require('node:test');
const assert = require('node:assert');
const { quemCoordena, idDaFoto, arquivoDoRetrato, retratoDaAcao } = require('../src/agenda/retrato');

const FOTO = (id) => `https://sigaa.ufra.edu.br/shared/verFoto?idFoto=${id}&key=24ee5ae9046c2e71e0be6b558c0a3f08`;

test('adjunto(a) não é a coordenação', () => {
  const equipe = [
    { nome: 'MARIA DE SOUSA', funcao: 'COORDENADOR(A) ADJUNTO(A)', categoria: 'DOCENTE' },
    { nome: 'JOAO DA MATA', funcao: 'COORDENADOR(A)', categoria: 'DOCENTE' },
  ];
  assert.strictEqual(quemCoordena(equipe, null).nome, 'JOAO DA MATA');
});

test('com duas pessoas na função exata, desempata o responsável da página', () => {
  const equipe = [
    { nome: 'ANA LIMA', funcao: 'COORDENADOR(A)' },
    { nome: 'PEDRO ALVES', funcao: 'COORDENADOR(A)' },
  ];
  assert.strictEqual(quemCoordena(equipe, 'PEDRO ALVES').nome, 'PEDRO ALVES');
  assert.strictEqual(quemCoordena(equipe, 'QUEM NÃO ESTÁ NA LISTA').nome, 'ANA LIMA', 'sem desempate, a primeira');
});

test('ficha sem função cai no responsável declarado', () => {
  const equipe = [{ nome: 'ANA LIMA', funcao: null }, { nome: 'PEDRO ALVES', funcao: null }];
  assert.strictEqual(quemCoordena(equipe, 'pedro alves').nome, 'PEDRO ALVES', 'compara sem depender de caixa');
  assert.strictEqual(quemCoordena(equipe, null), null);
  assert.strictEqual(quemCoordena(null, 'ALGUÉM'), null);
});

test('só vale endereço de retrato do SIGAA', () => {
  assert.strictEqual(idDaFoto(FOTO('559720')), '559720');
  assert.strictEqual(idDaFoto('https://outrolugar.com/shared/verFoto?idFoto=1&key=abcdabcd'), null);
  assert.strictEqual(idDaFoto('https://sigaa.ufra.edu.br/sigaa/verArquivo?idArquivo=9'), null, 'arquivo da ação não é retrato');
  assert.strictEqual(idDaFoto(null), null);
  assert.strictEqual(arquivoDoRetrato('559720'), 'retratos/559720.png');
  assert.strictEqual(arquivoDoRetrato(null), null);
});

test('o retrato publicável é o de quem coordena, e de mais ninguém', () => {
  const equipe = [
    { nome: 'BOLSISTA FULANA', funcao: 'BOLSISTA PIBEX', categoria: 'DISCENTE', foto: FOTO('111') },
    { nome: 'JOAO DA MATA', funcao: 'COORDENADOR(A)', categoria: 'DOCENTE', foto: FOTO('222') },
  ];
  const r = retratoDaAcao({ equipe, responsavel: 'JOAO DA MATA' });
  assert.strictEqual(r.id, '222');
  assert.strictEqual(r.arquivo, 'retratos/222.png');
  assert.strictEqual(r.nome, 'JOAO DA MATA');
});

test('coordenação sem foto na ficha não vira retrato', () => {
  const equipe = [
    { nome: 'JOAO DA MATA', funcao: 'COORDENADOR(A)', foto: null },
    { nome: 'BOLSISTA FULANA', funcao: 'BOLSISTA PIBEX', foto: FOTO('111') },
  ];
  assert.strictEqual(retratoDaAcao({ equipe, responsavel: 'JOAO DA MATA' }), null, 'não se pega a foto do lado');
  assert.strictEqual(retratoDaAcao({ equipe: [], responsavel: null }), null);
});
