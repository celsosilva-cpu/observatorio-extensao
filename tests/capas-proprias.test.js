// Guarda das capas próprias (src/historico/capas-proprias.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DIRECOES, promptDaCapaPropria } = require('../src/historico/capas-proprias');
const { montarFila } = require('../scripts/gerar-capas-proprias');

test('cada direção tem título, tratamento conhecido e vira pedido', () => {
  for (const [sid, d] of Object.entries(DIRECOES)) {
    assert.match(sid, /^\d+$/);
    assert.ok(d.titulo && d.cena && d.universo, `direção incompleta: ${sid}`);
    const p = promptDaCapaPropria(sid);
    assert.ok(p.includes(d.cena), `a cena de ${sid} não entrou no pedido`);
    assert.match(p, /no text/i, `o pedido de ${sid} não proíbe texto`);
  }
});

test('natureza-morta não chama gente; reportagem segue as regras do banco', () => {
  const semGente = Object.keys(DIRECOES).find((s) => !DIRECOES[s].gente);
  const comGente = Object.keys(DIRECOES).find((s) => DIRECOES[s].gente);
  assert.match(promptDaCapaPropria(semGente), /There are no people in this picture/);
  assert.doesNotMatch(promptDaCapaPropria(semGente), /People are shown as real, ordinary people/);
  assert.match(promptDaCapaPropria(comGente), /People are shown as real, ordinary people/);
});

test('obra de ficção vira clima, nunca personagem', () => {
  const hp = Object.values(DIRECOES).find((d) => /Harry Potter/.test(d.titulo));
  assert.ok(hp, 'a direção do LiterUFRA sumiu');
  assert.match(hp.cena, /NO fictional characters/);
  assert.doesNotMatch(hp.cena, /Harry|Hogwarts|Potter/);
});

test('a fila pula quem já tem imagem e respeita --sid', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'capas-proprias-'));
  const [primeiro] = Object.keys(DIRECOES);
  fs.writeFileSync(path.join(pasta, `${primeiro}.webp`), 'x');
  assert.ok(!montarFila({ pasta }).includes(primeiro));
  assert.deepStrictEqual(montarFila({ pasta, sid: primeiro }), [primeiro]);
  assert.throws(() => montarFila({ pasta, sid: '1' }), /sem direção/);
});

test('o título da direção é o do feed, letra por letra', () => {
  // Se o SIGAA mudar o título, a direção pode não servir mais: este teste avisa.
  const feed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'feed.json'), 'utf8'));
  const porSid = new Map(feed.acoes.map((a) => [String(a.sid), a.tit]));
  for (const [sid, d] of Object.entries(DIRECOES)) {
    if (!porSid.has(sid)) continue;   // a ação saiu da agenda: a imagem fica, sem uso
    assert.strictEqual(porSid.get(sid), d.titulo, `título mudou no SIGAA: ${sid}`);
  }
});
