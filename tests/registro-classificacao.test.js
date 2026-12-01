// A classificação de participantes passa a deixar rastro.
//
// Achado OBS-001 da auditoria de 30/11/2026: a tabela execucoes_coleta registra
// coleta, detalhamento, BI e equipe — tudo que passa pelo servidor. A
// classificação por CPF é script, e não registrava nada. Em 01/12/2026 ela
// rodou cinco vezes, reclassificou 36 ações e recuperou 6.607 pessoas, e não
// ficou uma linha dizendo que aconteceu.
//
// Aqui estão as funções puras que montam o que será gravado. O banco é
// assunto do script; o que se testa é o CONTEÚDO do registro.

const test = require('node:test');
const assert = require('node:assert/strict');

const { inicioDaRodada, fimDaRodada } = require('../src/historico/participantes/registro-execucao');

test('o início diz o que se vai fazer, sem prometer resultado', () => {
  const r = inicioDaRodada({ ano: 2025, codigos: ['EV001-2025', 'EV002-2025'], modulos: ['graduacao', 'stricto'], acoes: 2 });
  assert.equal(r.tipo, 'participantes');
  assert.equal(r.status, 'executando');
  assert.equal(r.total_descobertos, 2);
  assert.equal(r.total_detalhados, 0);
  assert.equal(r.total_erros, 0);
  assert.deepEqual(r.filtros, { ano: 2025, codigos: 2, modulos: ['graduacao', 'stricto'] });
});

test('rodada do ano inteiro: filtros dizem que não houve lista de códigos', () => {
  const r = inicioDaRodada({ ano: 2024, codigos: [], modulos: ['graduacao'], acoes: 801 });
  assert.deepEqual(r.filtros, { ano: 2024, codigos: null, modulos: ['graduacao'] });
  assert.equal(r.total_descobertos, 801);
});

test('o fim conta o que aconteceu, inclusive o que a mudança de hoje recupera', () => {
  const r = fimDaRodada({ feitas: 34, puladas: 2, participantes: 6607, externos: 1706, naPos: 120, porNome: 3, semDocumento: 1 });
  assert.equal(r.status, 'concluido');
  assert.equal(r.total_detalhados, 34);
  assert.equal(r.total_erros, 2);
  assert.deepEqual(r.ultimo_checkpoint, {
    participantes: 6607, externos: 1706, achadosNaPos: 120, vinculoPeloNome: 3, semDocumento: 1,
  });
});

test('rodada que morreu no meio fica marcada como erro, com o que deu tempo de fazer', () => {
  const r = fimDaRodada({ feitas: 5, puladas: 0, participantes: 300, externos: 40, erro: 'sessão caiu' });
  assert.equal(r.status, 'erro');
  assert.equal(r.total_detalhados, 5);
  assert.equal(r.ultimo_checkpoint.erro, 'sessão caiu');
});

test('números ausentes viram zero, nunca nulo: a linha tem que ser somável', () => {
  const r = fimDaRodada({});
  assert.equal(r.total_detalhados, 0);
  assert.equal(r.total_erros, 0);
  assert.equal(r.ultimo_checkpoint.participantes, 0);
});
