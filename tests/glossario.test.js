// O glossário "em miúdos": a tradução da palavra técnica do título.
const test = require('node:test');
const assert = require('node:assert');
const { GLOSSARIO, emMiudos } = require('../site/observatorio/glossario');

test('acha o termo técnico mesmo com acento, caixa-alta e flexão', () => {
  assert.strictEqual(emMiudos('Análises Proteômicas').termo, 'Proteômica');
  assert.strictEqual(emMiudos('ABORDAGEM METAPROTEÔMICA do Queijo do Marajó').termo, 'Proteômica');
  assert.strictEqual(emMiudos('BACIAS DE EVAPOTRANSPIRAÇÃO NA AMAZÔNIA').termo, 'Bacia de evapotranspiração');
  assert.strictEqual(emMiudos('Oficina: Diafanização de folhas').termo, 'Diafanização');
});

test('título sem palavra difícil não ganha linha nenhuma', () => {
  assert.strictEqual(emMiudos('Semana do Calouro 2026'), null);
  assert.strictEqual(emMiudos('Curso de panificação artesanal'), null);
  assert.strictEqual(emMiudos(''), null);
  assert.strictEqual(emMiudos(null), null);
});

test('todo verbete está escrito para quem não é da área', () => {
  for (const v of GLOSSARIO) {
    // O que se procura no título tem que estar sem acento e em minúsculas,
    // senão nunca casa — é esse o formato que emMiudos() compara.
    assert.strictEqual(v.acha, v.acha.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
      `o "acha" de ${v.termo} tem acento ou maiúscula`);
    assert.ok(v.termo && v.termo.length <= 40, `termo longo demais: ${v.termo}`);
    // Explicação de cartão: tem que caber em três linhas de celular.
    assert.ok(v.texto.length >= 30 && v.texto.length <= 170,
      `${v.termo}: a explicação tem ${v.texto.length} letras (o certo é entre 30 e 170)`);
  }
  // Dois verbetes com o mesmo "acha" fariam o segundo nunca aparecer.
  const achas = GLOSSARIO.map((v) => v.acha);
  assert.strictEqual(new Set(achas).size, achas.length, 'há "acha" repetido no glossário');
});
