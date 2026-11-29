const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { carregarCacheSupabase, salvarCategoria } = require('../src/historico/participantes/cache-supabase');

function mockClient({ rows = [], onUpsert } = {}) {
  return {
    from() {
      return {
        select() {
          return {
            range(de, ate) {
              return Promise.resolve({ data: rows.slice(de, ate + 1), error: null });
            },
          };
        },
        upsert(obj) {
          if (onUpsert) onUpsert(obj);
          return Promise.resolve({ error: null });
        },
      };
    },
  };
}

describe('cache-supabase', () => {
  test('carrega tudo em memória { hash: categoria }', async () => {
    const rows = [
      { cpf_hash: 'aaa', categoria: 'Externo' },
      { cpf_hash: 'bbb', categoria: 'Discente' },
    ];
    const cache = await carregarCacheSupabase(mockClient({ rows }));
    assert.deepEqual(cache, { aaa: 'Externo', bbb: 'Discente' });
  });
  test('salvarCategoria faz upsert com cpf_hash + categoria', async () => {
    let capturado = null;
    await salvarCategoria(mockClient({ onUpsert: (o) => (capturado = o) }), 'ccc', 'Docente');
    assert.equal(capturado.cpf_hash, 'ccc');
    assert.equal(capturado.categoria, 'Docente');
  });
});
