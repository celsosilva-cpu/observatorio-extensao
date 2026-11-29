const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { gravarContagens } = require('../src/historico/participantes/gravar-classificacao');

function mockClient({ onUpdate } = {}) {
  return {
    from() {
      return {
        update(payload) {
          return {
            eq(col, val) {
              if (onUpdate) onUpdate({ payload, col, val });
              return Promise.resolve({ error: null });
            },
          };
        },
      };
    },
  };
}

describe('gravarContagens', () => {
  test('atualiza bi_acoes por codigo com part_* e total = soma', async () => {
    let cap = null;
    await gravarContagens(mockClient({ onUpdate: (x) => (cap = x) }), 'CR090-2025', {
      Externo: 14, Docente: 0, Discente: 7, Servidor: 0,
    });
    assert.equal(cap.col, 'codigo');
    assert.equal(cap.val, 'CR090-2025');
    assert.equal(cap.payload.part_externo, 14);
    assert.equal(cap.payload.part_discente, 7);
    assert.equal(cap.payload.part_total, 21);
    assert.ok(cap.payload.part_atualizado_em);
  });
});
