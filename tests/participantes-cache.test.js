const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// A chave entra antes do require: o módulo a exige no carregamento, e um teste
// não pode depender do segredo de produção estar no ambiente de quem o roda.
// Qualquer chave serve aqui — os testes só checam forma e round-trip, não o valor.
process.env.CPF_HASH_KEY = process.env.CPF_HASH_KEY || 'chave-de-teste-nao-usar-em-producao';

const { hashCpf, carregarCache, salvarCache } = require('../src/historico/participantes/cache-classificacao');

describe('cache-classificacao', () => {
  // CPF sintético (000.000.001-91): o teste só checa forma e determinismo,
  // não há razão para um número de pessoa real viver no repositório.
  test('hashCpf é determinístico e não expõe o CPF (64 hex)', () => {
    const h1 = hashCpf('00000000191');
    const h2 = hashCpf('00000000191');
    assert.equal(h1, h2);
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.notEqual(h1, '00000000191');
  });
  test('carregarCache em arquivo inexistente → {}', () => {
    const p = path.join(os.tmpdir(), 'cache-inexistente-' + Date.now() + '.json');
    assert.deepEqual(carregarCache(p), {});
  });
  test('salvar + carregar faz round-trip', () => {
    const p = path.join(os.tmpdir(), 'cache-' + Date.now() + '.json');
    salvarCache(p, { abc: 'Discente' });
    assert.deepEqual(carregarCache(p), { abc: 'Discente' });
    fs.unlinkSync(p);
  });
});
