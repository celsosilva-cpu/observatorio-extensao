// O formato da ação (src/historico/formato-acao.js): o que ela É, e não de que
// trata. Quem decide a capa das feiras e das oficinas.

const test = require('node:test');
const assert = require('node:assert');
const {
  FORMATOS, SLUGS_FORMATO, formatoDaAcao, ehFormato, rotuloDoFormato,
} = require('../src/historico/formato-acao');
const { CENAS_FORMATO } = require('../src/historico/prompt-capa');

test('a palavra do título vale mais que o campo do SIGAA', () => {
  // Os dois cartões que o Celso mostrou em 04/12/2026. O primeiro está
  // cadastrado como MINICURSO e todo mundo chama de oficina.
  assert.strictEqual(formatoDaAcao({ tit: 'Oficina de Redação Científica - Pro-Semeia', tipoEsp: 'MINICURSO' }), 'oficina');
  assert.strictEqual(formatoDaAcao({ tit: 'V Feira Vocacional da UFRA Campus Capanema', tipoEsp: 'FEIRA' }), 'feira');
  assert.strictEqual(formatoDaAcao({ tit: 'III Oficina de TCC - Módulo Resumo', tipoEsp: 'MINICURSO' }), 'oficina');
});

test('sem a palavra no título, vale o cadastro', () => {
  assert.strictEqual(formatoDaAcao({ tit: 'Dia Mundial do Solo', tipoEsp: 'FEIRA' }), 'feira');
  assert.strictEqual(formatoDaAcao({ tit: '5 Mostra de Ecologia', tipoEsp: 'MOSTRA' }), 'feira');
  assert.strictEqual(formatoDaAcao({ tit: 'Solo é Vida e Arte', tipoEsp: 'EXPOSIÇÃO' }), 'feira');
  assert.strictEqual(formatoDaAcao({ tit: 'IV Exposição de produtos apícolas', tipoEsp: 'FEIRA DE EXPOSIÇÃO' }), 'feira');
  assert.strictEqual(formatoDaAcao({ tit: 'Injetáveis na Prática Veterinária', tipoEsp: 'OFICINA' }), 'oficina');
});

test('o que NÃO é feira nem oficina fica com a capa do assunto', () => {
  // Palestra, encontro, minicurso e capacitação continuam ilustrados pelo
  // assunto: ali a cena do assunto é tão boa quanto uma plateia genérica.
  for (const tipoEsp of ['PALESTRA', 'ENCONTRO', 'MINICURSO', 'CAPACITAÇÃO', 'SEMINÁRIO', 'DIA DE CAMPO']) {
    assert.strictEqual(formatoDaAcao({ tit: 'Manejo de pastagens', tipoEsp }), null, tipoEsp);
  }
  assert.strictEqual(formatoDaAcao({ tit: null, tipoEsp: null }), null);
  assert.strictEqual(formatoDaAcao(null), null);
});

test('"workshop" não conta como oficina, de propósito', () => {
  // Na universidade brasileira a palavra virou sinônimo de encontro com
  // palestras: dos cinco títulos com "workshop" no feed, quatro são mesa de
  // debate. Uma mesa de trabalho seria errar na direção oposta.
  assert.strictEqual(formatoDaAcao({ tit: 'IV WORKSHOP AMAZONTECH: COCO', tipoEsp: 'SEMINÁRIO' }), null);
  // Mas quando o cadastro diz OFICINA, o cadastro ganha.
  assert.strictEqual(formatoDaAcao({ tit: 'Workshop: Injetáveis na Prática Veterinária', tipoEsp: 'OFICINA' }), 'oficina');
});

test('pedaço de palavra não pega palavra errada', () => {
  // A armadilha que já pegou "artesanal" em arte e "eLEITORAl" em literatura.
  assert.strictEqual(formatoDaAcao({ tit: 'Amostra de solo: como coletar', tipoEsp: 'MINICURSO' }), null, '"amostra" não é "mostra"');
  assert.strictEqual(formatoDaAcao({ tit: 'Exposição ocupacional a agrotóxicos', tipoEsp: 'PALESTRA' }), null, 'exposição a risco não é mostra de estande');
  assert.strictEqual(formatoDaAcao({ tit: 'Oficinalidade e trabalho', tipoEsp: 'PALESTRA' }), null, '"oficina" tem que ser palavra inteira');
});

test('todo formato tem rótulo, cena escrita e nome único', () => {
  // Formato sem cena em prompt-capa.js geraria pedido com cena vazia — e, pior,
  // uma gaveta de capa que nunca enche.
  assert.deepStrictEqual(SLUGS_FORMATO, FORMATOS.map((f) => f[0]));
  assert.strictEqual(new Set(SLUGS_FORMATO).size, SLUGS_FORMATO.length);
  for (const slug of SLUGS_FORMATO) {
    assert.ok(ehFormato(slug));
    assert.ok(rotuloDoFormato(slug), `${slug} sem rótulo legível`);
    assert.ok(CENAS_FORMATO[slug], `${slug} sem cena escrita em prompt-capa.js`);
  }
  assert.ok(!ehFormato('palestra'));
  assert.strictEqual(rotuloDoFormato('palestra'), null);
});
