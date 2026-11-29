// ============================================================================
// Parser da seção "Curricularização da Atividade de Extensão" (lupa do SIGAA).
// Extrai as turmas/componentes vinculados a uma ACE — a ponte para o curso.
// Rodar: node --test tests/parsear-turmas.test.js
// ============================================================================

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { parsearTurmasCurricularizacao } = require('../src/historico/parsear-turmas');

// Texto como o body.innerText da lupa entrega a seção (uma turma por linha).
const SECAO = [
  'Curricularização da Atividade de Extensão',
  'Turma',
  '2024.2 - EXTENSÃO RURAL - Turma 01 - Horário 3M45 (06/01/2025 - 26/04/2025)',
  '2024.2 - EXTENSÃO RURAL - Turma 01 - Horário 2M345 (06/01/2025 - 26/04/2025)',
].join('\n');

describe('parsearTurmasCurricularizacao', () => {
  test('extrai componente, semestre, turma, horário e período', () => {
    const t = parsearTurmasCurricularizacao(SECAO);
    assert.equal(t.length, 2);
    assert.deepEqual(t[0], {
      semestre: '2024.2',
      componente: 'EXTENSÃO RURAL',
      turma: 'Turma 01',
      horario: '3M45',
      periodo: '06/01/2025 - 26/04/2025',
    });
    assert.equal(t[1].horario, '2M345');
  });

  test('ignora cabeçalhos e linhas fora do padrão', () => {
    const texto = 'Contato do Coordenador\nJOSE\nCurricularização da Atividade de Extensão\nTurma\n'
      + '2024.2 - EXTENSÃO RURAL - Turma 01 - Horário 3M45 (06/01/2025 - 26/04/2025)';
    const t = parsearTurmasCurricularizacao(texto);
    assert.equal(t.length, 1);
    assert.equal(t[0].componente, 'EXTENSÃO RURAL');
  });

  test('período é opcional (turma sem parênteses)', () => {
    const t = parsearTurmasCurricularizacao('2025.1 - MANEJO DE SOLOS - Turma 02 - Horário 24T12');
    assert.equal(t.length, 1);
    assert.equal(t[0].componente, 'MANEJO DE SOLOS');
    assert.equal(t[0].periodo, null);
  });

  test('deduplica turmas idênticas repetidas', () => {
    const linha = '2024.2 - EXTENSÃO RURAL - Turma 01 - Horário 3M45 (06/01/2025 - 26/04/2025)';
    const t = parsearTurmasCurricularizacao(linha + '\n' + linha);
    assert.equal(t.length, 1);
  });

  test('entrada vazia/nula não quebra', () => {
    assert.deepEqual(parsearTurmasCurricularizacao(''), []);
    assert.deepEqual(parsearTurmasCurricularizacao(null), []);
    assert.deepEqual(parsearTurmasCurricularizacao(undefined), []);
  });

  test('componente com espaços é preservado inteiro (não corta no primeiro traço)', () => {
    const t = parsearTurmasCurricularizacao('2024.1 - TÓPICOS EM EXTENSÃO - Turma A - Horário 6M12 (01/02/2024 - 30/06/2024)');
    assert.equal(t[0].componente, 'TÓPICOS EM EXTENSÃO');
    assert.equal(t[0].turma, 'Turma A');
  });
});
