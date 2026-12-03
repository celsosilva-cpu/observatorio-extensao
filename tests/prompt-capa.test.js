// A receita das capas (src/historico/prompt-capa.js).

const test = require('node:test');
const assert = require('node:assert');
const { promptDaCapa, CENAS, familiasSemCena, cenasOrfas } = require('../src/historico/prompt-capa');
const { FAMILIAS } = require('../src/historico/familias-capa');

test('toda família tem cena escrita, e nenhuma cena sobrou de família extinta', () => {
  // Se este teste cair, alguém acrescentou família em familias-capa.js e
  // esqueceu a cena — e essa família ficaria com capa desenhada para sempre,
  // sem ninguém perceber.
  assert.deepStrictEqual(familiasSemCena(), [], 'famílias sem cena em prompt-capa.js');
  assert.deepStrictEqual(cenasOrfas(), [], 'cenas de famílias que não existem mais');
  assert.strictEqual(Object.keys(CENAS).length, FAMILIAS.length);
});

test('o pedido junta estilo, cena e regras', () => {
  const p = promptDaCapa('solos-fertilidade', { estilo: 'foto' });
  assert.match(p, /documentary photograph/i, 'o estilo entra');
  assert.match(p, /soil/i, 'a cena entra');
  assert.match(p, /UPPER HALF/, 'o enquadramento entra');
  assert.match(p, /no recognizable faces/i, 'a regra do rosto entra');
  assert.match(p, /no text, letters, numbers/i, 'a regra do texto entra');
});

test('os dois estilos mudam a imagem, não o assunto nem as regras', () => {
  const foto = promptDaCapa('caes-gatos', { estilo: 'foto' });
  const ilustra = promptDaCapa('caes-gatos', { estilo: 'ilustracao' });
  assert.notStrictEqual(foto, ilustra);
  assert.match(ilustra, /flat editorial illustration/i);
  assert.match(ilustra, /no facial features/i, 'figura estilizada não ganha rosto');
  for (const p of [foto, ilustra]) assert.match(p, /veterinary|dog|cat/i, 'a cena é a mesma');
});

test('o padrão é fotografia, e estilo inventado não passa calado', () => {
  assert.strictEqual(promptDaCapa('apicultura'), promptDaCapa('apicultura', { estilo: 'foto' }));
  assert.throws(() => promptDaCapa('apicultura', { estilo: 'aquarela' }), /estilo desconhecido/);
});

test('família que não existe não gera pedido genérico', () => {
  // Pior que não ter capa é ter uma capa de assunto errado: se o slug não for
  // conhecido, isto para em vez de inventar uma cena.
  assert.throws(() => promptDaCapa('familia-que-nao-existe'), /sem cena escrita/);
});

test('nenhuma cena pede rosto, nome ou marca', () => {
  const proibido = /\b(face|portrait|logo|brand|UFRA|text)\b/i;
  for (const [slug, cena] of Object.entries(CENAS)) {
    assert.ok(!proibido.test(cena), `a cena de ${slug} pede algo que a capa não pode ter: ${cena}`);
    assert.ok(cena.length > 20, `a cena de ${slug} está curta demais para virar imagem`);
  }
});
