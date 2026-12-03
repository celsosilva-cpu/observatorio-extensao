// A oficina das capas (scripts/gerar-capas.js) — sem rede e sem gastar nada.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gerar, oQueFalta } = require('../scripts/gerar-capas');
const { FAMILIAS } = require('../src/historico/familias-capa');

// Teste nenhum escreve na pasta de capas de verdade: cada um ganha a sua.
const pastaDeTeste = () => fs.mkdtempSync(path.join(os.tmpdir(), 'capas-'));

// Um serviço de mentira: devolve sempre a mesma "imagem" e anota o que pediram.
function servicoFalso({ falharEm = [] } = {}) {
  const pedidos = [];
  const buscar = async (url, opcoes) => {
    const corpo = JSON.parse(opcoes.body);
    pedidos.push({ url, prompt: corpo.prompt, modelo: corpo.model, cabecalho: opcoes.headers });
    if (falharEm.includes(pedidos.length)) return { ok: false, status: 429, text: async () => 'devagar' };
    return { ok: true, json: async () => ({ output_format: 'webp', data: [{ b64_json: Buffer.from('imagem').toString('base64') }] }) };
  };
  return { buscar, pedidos };
}

const semSaida = { log: { log: () => {} } };

test('listar não chama o serviço nem pede chave', async () => {
  const { buscar, pedidos } = servicoFalso();
  const r = await gerar({ listar: true, quantas: 2, chave: null, buscar, pasta: pastaDeTeste(), ...semSaida });
  assert.strictEqual(pedidos.length, 0, 'nada foi pedido');
  assert.strictEqual(r.familias, FAMILIAS.length);
  assert.strictEqual(r.faltavam, FAMILIAS.length * 2, 'duas por família, e a pasta está vazia');
  assert.strictEqual(r.lista.length, r.faltavam);
});

test('sem chave, gerar para antes de tentar', async () => {
  await assert.rejects(() => gerar({ chave: '', limite: 1, pasta: pastaDeTeste(), ...semSaida }), /CAPAS_API_KEY/);
});

test('o limite é respeitado, e a chave só viaja no cabeçalho', async () => {
  const { buscar, pedidos } = servicoFalso();
  const pasta = pastaDeTeste();
  const r = await gerar({
    chave: 'chave-de-teste', buscar, pausaMs: 0, limite: 3, pasta,
    familias: ['caes-gatos'], quantas: 3, ...semSaida,
  });
  assert.strictEqual(pedidos.length, 3);
  assert.strictEqual(r.geradas, 3);
  assert.deepStrictEqual(fs.readdirSync(pasta).sort(),
    ['caes-gatos-1.webp', 'caes-gatos-2.webp', 'caes-gatos-3.webp'], 'o nome segue o molde do indexador');
  for (const p of pedidos) {
    assert.match(p.prompt, /dog|cat|veterinary/i, 'o pedido leva a cena da família');
    assert.strictEqual(p.cabecalho.Authorization, 'Bearer chave-de-teste');
    assert.ok(!p.prompt.includes('chave-de-teste'), 'a chave não vai no texto do pedido');
  }
});

test('uma imagem que falha não derruba a fila', async () => {
  const { buscar } = servicoFalso({ falharEm: [1] });
  const pasta = pastaDeTeste();
  const r = await gerar({
    chave: 'x', buscar, pausaMs: 0, familias: ['apicultura'], quantas: 2, pasta, ...semSaida,
  });
  assert.deepStrictEqual(fs.readdirSync(pasta), ['apicultura-2.webp'], 'a que falhou não deixou arquivo pela metade');
  assert.strictEqual(r.geradas, 1);
  assert.strictEqual(r.erros.length, 1);
  assert.match(r.erros[0], /429/);
});

test('família inventada não gera pedido', () => {
  assert.throws(() => oQueFalta({ familias: ['familia-que-nao-existe'] }), /família desconhecida/);
});

test('o que já está na pasta não é refeito', () => {
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'caes-gatos-1.webp'), 'já existe');
  fs.writeFileSync(path.join(pasta, 'README.md'), 'isto não é capa');
  const faltam = oQueFalta({ quantas: 2, familias: ['caes-gatos', 'apicultura'], pasta });
  assert.deepStrictEqual(faltam.map((f) => `${f.slug}-${f.n}`), ['caes-gatos-2', 'apicultura-1', 'apicultura-2']);
});
