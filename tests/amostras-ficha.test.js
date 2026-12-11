// Guardar amostras do texto que o leitor da ficha recebe.
//
// Os 17 testes de parsear-impressao.js usam textos que eu escrevi imitando o
// SIGAA. Eles travam as regras contra regressão, mas não provam que a tela do
// SIGAA continua igual — se ela mudar, todos passam e a coleta vem vazia.
//
// Para ter amostras de verdade é preciso guardá-las durante uma coleta. Este
// módulo faz isso, e só quando alguém pede: sem a variável de ambiente, nada é
// gravado. O texto sai como o leitor o recebe, com nome e e-mail de gente de
// verdade — por isso só pode ser gravado dentro de data-privado, que não vai
// para o git. A anonimização é feita depois, na curadoria, ao virar teste.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { guardarAmostra, LIMITE_PADRAO } = require('../src/historico/amostras-ficha');

function pasta() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'amostras-'));
  const dir = path.join(base, 'data-privado', 'amostras-ficha');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const arquivos = (dir) => fs.readdirSync(dir).sort();

test('sem a variável ligada, nada é gravado', () => {
  const dir = pasta();
  const r = guardarAmostra('EV001-2025', 'Título\tFeira', { destino: '' });
  assert.deepEqual(r, { gravou: false, motivo: 'desligado' });
  assert.deepEqual(arquivos(dir), []);
});

test('ligada, grava o texto como veio, num arquivo por ação', () => {
  const dir = pasta();
  const texto = 'Código\tEV001-2025\nTítulo\tFeira de Ciências';
  const r = guardarAmostra('EV001-2025', texto, { destino: dir });
  assert.equal(r.gravou, true);
  assert.deepEqual(arquivos(dir), ['EV001-2025.txt']);
  assert.equal(fs.readFileSync(path.join(dir, 'EV001-2025.txt'), 'utf8'), texto);
});

test('para de gravar ao chegar no limite: amostra é punhado, não cópia da base', () => {
  const dir = pasta();
  for (let i = 1; i <= LIMITE_PADRAO + 5; i++) guardarAmostra(`EV${String(i).padStart(3, '0')}-2025`, 'x', { destino: dir });
  assert.equal(arquivos(dir).length, LIMITE_PADRAO);
  const r = guardarAmostra('EV999-2025', 'x', { destino: dir });
  assert.deepEqual(r, { gravou: false, motivo: 'limite' });
});

test('a mesma ação não é gravada duas vezes', () => {
  const dir = pasta();
  guardarAmostra('EV001-2025', 'primeiro', { destino: dir });
  const r = guardarAmostra('EV001-2025', 'segundo', { destino: dir });
  assert.deepEqual(r, { gravou: false, motivo: 'ja-tem' });
  assert.equal(fs.readFileSync(path.join(dir, 'EV001-2025.txt'), 'utf8'), 'primeiro');
});

test('recusa gravar fora de data-privado: o texto tem nome e e-mail de gente', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'amostras-'));
  const fora = path.join(base, 'site', 'observatorio');
  fs.mkdirSync(fora, { recursive: true });
  const r = guardarAmostra('EV001-2025', 'x', { destino: fora });
  assert.deepEqual(r, { gravou: false, motivo: 'fora-de-data-privado' });
  assert.deepEqual(arquivos(fora), []);
});

test('código esquisito não vira caminho de arquivo', () => {
  const dir = pasta();
  for (const ruim of ['../fuga', 'a/b', 'C:\\x', '']) {
    const r = guardarAmostra(ruim, 'x', { destino: dir });
    assert.equal(r.gravou, false, ruim);
    assert.equal(r.motivo, 'codigo-invalido', ruim);
  }
  assert.deepEqual(arquivos(dir), []);
});

test('falha ao gravar não derruba a coleta', () => {
  const r = guardarAmostra('EV001-2025', 'x', { destino: path.join(os.tmpdir(), 'data-privado', 'nao-existe-' + Date.now(), 'sub') });
  assert.equal(r.gravou, false);
  assert.equal(r.motivo, 'erro');
});

test('com o índice ligado, cada página guardada leva a hora da captura', () => {
  const dir = pasta();
  const relogio = () => new Date('2026-12-11T15:00:00.000Z');
  guardarAmostra('EV001-2025', 'a', { destino: dir, indice: true, agora: relogio });
  guardarAmostra('CR002-2025', 'b', { destino: dir, indice: true, agora: relogio });
  // Repetida não regrava — e por isso também não ganha segunda linha.
  guardarAmostra('EV001-2025', 'c', { destino: dir, indice: true, agora: relogio });
  const linhas = fs.readFileSync(path.join(dir, '_indice.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(linhas, [
    { codigo: 'EV001-2025', capturadoEm: '2026-12-11T15:00:00.000Z' },
    { codigo: 'CR002-2025', capturadoEm: '2026-12-11T15:00:00.000Z' },
  ]);
});

test('o índice não conta para o limite, e sem pedir ele não existe', () => {
  const dir = pasta();
  guardarAmostra('EV001-2025', 'a', { destino: dir, limite: 2, indice: true });
  const r = guardarAmostra('EV002-2025', 'b', { destino: dir, limite: 2, indice: true });
  assert.equal(r.gravou, true);
  assert.equal(guardarAmostra('EV003-2025', 'c', { destino: dir, limite: 2, indice: true }).motivo, 'limite');

  const outro = pasta();
  guardarAmostra('EV001-2025', 'a', { destino: outro });
  assert.deepEqual(arquivos(outro), ['EV001-2025.txt']);
});
