// ============================================================================
// "Não localizada" não é "sem participantes".
//
// A tela de Certificação/Declaração (membros) também localiza a ação pelo
// código — e a busca por código do SIGAA não encontra PRESTAÇÃO DE SERVIÇOS
// (04/11/2026). Antes, quando o ícone de seleção não aparecia, a coleta
// gravava ZERO em todas as categorias: 86 prestações apareceriam como ações
// sem ninguém, indistinguíveis de uma ação realmente vazia.
//
// Rodar: node --test tests/participantes-nao-localizada.test.js
// ============================================================================

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { montarCamposParticipantes } = require('../src/historico/detalhamento');

const zero = () => ({ externo: 0, docente: 0, discente: 0, servidor: 0 });

describe('montarCamposParticipantes', () => {
  test('ação não localizada vira null, não zero', () => {
    const r = montarCamposParticipantes({ membros: zero(), publico: zero(), naoLocalizada: true });
    assert.equal(r.totalParticipantes, null);
    assert.equal(r.membrosDocente, null);
    assert.equal(r.publicoDiscente, null);
  });

  test('ação localizada e realmente vazia continua zero', () => {
    const r = montarCamposParticipantes({ membros: zero(), publico: zero() });
    assert.equal(r.totalParticipantes, 0);
    assert.equal(r.membrosDocente, 0);
  });

  test('soma equipe e público no total', () => {
    const r = montarCamposParticipantes({
      membros: { externo: 7, docente: 1, discente: 22, servidor: 0 },
      publico: { externo: 0, docente: 0, discente: 25, servidor: 0 },
    });
    assert.equal(r.membrosDiscente, 22);
    assert.equal(r.publicoDiscente, 25);
    assert.equal(r.totalParticipantes, 55);
  });
});
