// Quem coordena, e de quem é o retrato que pode ir ao ar (src/agenda/retrato.js).

const test = require('node:test');
const assert = require('node:assert');
const { quemCoordena, idDaFoto, arquivoDoRetrato, retratoDaAcao, retratosDaEquipe } = require('../src/agenda/retrato');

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

test('o retrato DA COORDENAÇÃO é o de quem coordena, e de mais ninguém', () => {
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

// Desde 06/12/2026 a equipe inteira tem rosto (autorização da PROEX).
test('os retratos da equipe: coordenação primeiro e marcada, ninguém repetido, sem foto fica de fora', () => {
  const equipe = [
    { nome: 'BOLSISTA FULANA', funcao: 'BOLSISTA PIBEX', categoria: 'DISCENTE', foto: FOTO('111') },
    { nome: 'JOAO DA MATA', funcao: 'COORDENADOR(A)', categoria: 'DOCENTE', foto: FOTO('222') },
    { nome: 'SEM FOTO', funcao: 'COLABORADOR', categoria: 'EXTERNO', foto: null },
    { nome: 'BOLSISTA FULANA', funcao: 'VOLUNTARIO', categoria: 'DISCENTE', foto: FOTO('111') },
  ];
  const r = retratosDaEquipe({ equipe, responsavel: 'JOAO DA MATA' });
  assert.deepStrictEqual(r.map((x) => [x.id, x.coordena]), [['222', true], ['111', false]]);
  assert.strictEqual(r[1].arquivo, 'retratos/111.png');
  assert.deepStrictEqual(retratosDaEquipe({ equipe: null }), []);
});

test('o robô copia a coordenação grande e a equipe pequena, e cada pessoa uma vez só', () => {
  const { retratosNecessarios, LARGURA_ALVO, LARGURA_EQUIPE, EQUIPE_POR_RODADA } = require('../scripts/baixar-retratos');
  const agenda = [
    { detalhe_em: 'x', responsavel: 'ANA', equipe: [
      { nome: 'ANA', funcao: 'COORDENADOR(A)', foto: FOTO('1') },
      { nome: 'PEDRO', funcao: 'MEMBRO', foto: FOTO('2') }] },
    // Pedro coordena outra ação: ganha o retrato grande.
    { detalhe_em: 'x', responsavel: 'PEDRO', equipe: [
      { nome: 'PEDRO', funcao: 'COORDENADOR(A)', foto: FOTO('2') },
      { nome: 'LIA', funcao: 'BOLSISTA', foto: FOTO('3') }] },
    // Ação que saiu do ar não conta.
    { detalhe_em: 'x', saiu_do_ar_em: 'ontem', equipe: [{ nome: 'ZE', funcao: 'MEMBRO', foto: FOTO('9') }] },
  ];
  const r = retratosNecessarios(agenda);
  assert.deepStrictEqual(r.map((x) => [x.id, x.coordena]), [['1', true], ['2', true], ['3', false]]);
  assert.ok(LARGURA_EQUIPE < LARGURA_ALVO, 'o círculo da equipe é menor');
  assert.ok(EQUIPE_POR_RODADA > 0 && EQUIPE_POR_RODADA <= 300, 'a publicação não fica presa horas');
});
