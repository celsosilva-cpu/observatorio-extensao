// O encolhedor de retrato (src/agenda/foto-png.js).

const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const { encolher, abrir, encolherPixels, fechar, crc32 } = require('../src/agenda/foto-png');

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pedaco(tipo, dados) {
  const t = Buffer.alloc(4); t.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(corpo));
  return Buffer.concat([t, corpo, c]);
}

// Monta um PNG à mão, para poder escolher o filtro de cada linha e os formatos
// que o SIGAA não usa (e que o módulo tem que recusar).
function montarPng({ largura, altura, canais = 4, cor = 6, bits = 8, entrelacado = 0, linhas, filtro = 0 }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0); ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = bits; ihdr[9] = cor; ihdr[12] = entrelacado;
  const passo = largura * canais;
  const cru = Buffer.alloc(altura * (passo + 1));
  for (let y = 0; y < altura; y++) {
    cru[y * (passo + 1)] = filtro;
    const linha = Buffer.from(linhas[y]);
    if (filtro === 1) for (let i = passo - 1; i >= canais; i--) linha[i] = (linha[i] - linha[i - canais]) & 0xff;
    if (filtro === 2) for (let i = 0; i < passo; i++) linha[i] = (linha[i] - (y ? linhas[y - 1][i] : 0)) & 0xff;
    linha.copy(cru, y * (passo + 1) + 1);
  }
  return Buffer.concat([ASSINATURA, pedaco('IHDR', ihdr), pedaco('IDAT', zlib.deflateSync(cru)), pedaco('IEND', Buffer.alloc(0))]);
}

// Dois pixels por linha, RGBA: vermelho/verde em cima, azul/branco embaixo.
const LINHAS = [
  [255, 0, 0, 255, 0, 255, 0, 255],
  [0, 0, 255, 255, 255, 255, 255, 255],
];

test('abre o PNG e devolve os pixels em quatro canais', () => {
  const img = abrir(montarPng({ largura: 2, altura: 2, linhas: LINHAS }));
  assert.strictEqual(img.largura, 2);
  assert.strictEqual(img.altura, 2);
  assert.deepStrictEqual([...img.pixels.slice(0, 4)], [255, 0, 0, 255]);
  assert.deepStrictEqual([...img.pixels.slice(8, 12)], [0, 0, 255, 255]);
});

test('os filtros de linha são desfeitos, e todos chegam na mesma imagem', () => {
  const semFiltro = abrir(montarPng({ largura: 2, altura: 2, linhas: LINHAS, filtro: 0 })).pixels;
  for (const filtro of [1, 2]) {
    const comFiltro = abrir(montarPng({ largura: 2, altura: 2, linhas: LINHAS, filtro })).pixels;
    assert.deepStrictEqual([...comFiltro], [...semFiltro], `o filtro ${filtro} mudou a imagem`);
  }
});

test('o que é escrito volta a ser lido igual', () => {
  const pixels = Buffer.from([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
  const png = fechar({ largura: 2, altura: 2, pixels: Buffer.concat([pixels, pixels.slice(0, 6)]) });
  const volta = abrir(png);
  assert.strictEqual(volta.largura, 2);
  assert.deepStrictEqual([...volta.pixels.slice(0, 4)], [10, 20, 30, 255], 'sem transparência, o alfa volta cheio');
});

test('encolher é média do quadrado, não "pega um e joga o resto fora"', () => {
  // 2x2 todo preto menos um branco: a média tem que dar o cinza de um quarto.
  const pixels = Buffer.alloc(2 * 2 * 4);
  for (let i = 0; i < 4; i++) pixels[i * 4 + 3] = 255;
  pixels[0] = pixels[1] = pixels[2] = 255;
  const r = encolherPixels({ largura: 2, altura: 2, pixels }, 2);
  assert.strictEqual(r.largura, 1);
  assert.strictEqual(r.altura, 1);
  assert.deepStrictEqual([...r.pixels], [64, 64, 64], 'um branco em quatro pretos = 255/4');
});

test('pixel transparente não puxa a cor para o preto', () => {
  const pixels = Buffer.alloc(2 * 2 * 4);
  pixels[0] = 200; pixels[1] = 100; pixels[2] = 50; pixels[3] = 255;   // um pixel vermelho opaco
  // os outros três ficam transparentes (alfa 0)
  const r = encolherPixels({ largura: 2, altura: 2, pixels }, 2);
  assert.deepStrictEqual([...r.pixels], [200, 100, 50], 'só o pixel visível conta');
});

test('o formato do SIGAA encolhe no fator inteiro mais próximo', () => {
  const linhas = Array.from({ length: 20 }, () => Buffer.alloc(16 * 4, 128));
  const png = montarPng({ largura: 16, altura: 20, linhas });
  const r = encolher(png, { larguraAlvo: 4 });
  assert.strictEqual(r.fator, 4);
  assert.strictEqual(r.largura, 4);
  assert.strictEqual(r.altura, 5);
  assert.deepStrictEqual(r.deOndeVeio, { largura: 16, altura: 20 });
  assert.ok(r.png.length < png.length);
});

test('recusa em voz alta o que não sabe ler', () => {
  assert.throws(() => abrir(Buffer.from('isto é um JPEG, juro')), /não é um PNG/);
  const linhas = [Buffer.alloc(8)];
  assert.throws(() => abrir(montarPng({ largura: 2, altura: 1, linhas, bits: 16 })), /8 bits/);
  assert.throws(() => abrir(montarPng({ largura: 2, altura: 1, linhas, cor: 3, canais: 1 })), /paleta/);
  assert.throws(() => abrir(montarPng({ largura: 2, altura: 1, linhas, entrelacado: 1 })), /entrelaçado/);
});
