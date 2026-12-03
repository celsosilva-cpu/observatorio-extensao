// Guarda do classificador de capas (src/historico/familias-capa.js).
//
// Quase todo caso aqui é um erro que ACONTECEU de verdade em 03/12/2026, na
// primeira medição sobre as 2.333 ações. São armadilhas de palavra dentro de
// palavra: o padrão certo para o assunto errado. Se alguém tirar os espaços de
// " racao " de novo, este arquivo acusa.

const test = require('node:test');
const assert = require('node:assert');
const { familiaDoTitulo, rotuloDaFamilia, FAMILIAS } = require('../src/historico/familias-capa');

test('palavra dentro de palavra não decide a família', () => {
  // "duRAÇÃO" fazia um curso de gênero virar ração de boi (159 ações erradas).
  assert.notStrictEqual(
    familiaDoTitulo('II Curso de Curta Duração em Gênero, Raça, Diversidade'),
    'nutricao-animal',
  );
  // "bioMASSA" não é panificação.
  assert.notStrictEqual(familiaDoTitulo('Aproveitamento de biomassa florestal'), 'panificacao');
  // "CONSERVAção" do solo não é conserva de alimento.
  assert.notStrictEqual(familiaDoTitulo('Conservação do solo em áreas declivosas'), 'tecnologia-alimentos');
  // "MUDAnças climáticas" não é produção de mudas.
  assert.strictEqual(familiaDoTitulo('Mudanças climáticas na Amazônia'), 'mudancas-climaticas');
  // "apiCULTURA" não é cultura e arte.
  assert.strictEqual(familiaDoTitulo('I Workshop de Apicultura'), 'apicultura');
});

test('acerta o assunto quando o título é claro', () => {
  assert.strictEqual(familiaDoTitulo('Produção de Mudas de Açaizeiro'), 'sementes-mudas');
  assert.strictEqual(familiaDoTitulo('Cirurgia de Castração Minimamente Invasiva em Cadelas'), 'caes-gatos');
  assert.strictEqual(familiaDoTitulo('IMPOSTO DE RENDA 2024 NA PRÁTICA'), 'contabilidade-financas');
  assert.strictEqual(familiaDoTitulo('Setembro amarelo: fatores de risco e proteção'), 'saude-mental');
  assert.strictEqual(familiaDoTitulo('Noções Básicas para Levantamentos Geodésicos'), 'geoprocessamento');
});

test('o assunto vence a peneira fina dos eventos', () => {
  // O título tem "Seminário", mas o assunto é surdez: inclusiva, não
  // eventos-academicos nem formação docente.
  assert.strictEqual(
    familiaDoTitulo('III Seminário de Educação de Surdos: perspectivas pedagógicas'),
    'educacao-inclusiva',
  );
  // Tem "Encontro", mas é economia solidária.
  assert.strictEqual(
    familiaDoTitulo('Encontro de Economia Solidária e Desenvolvimento Local'),
    'cooperativismo',
  );
});

test('título sem assunto reconhecível devolve null', () => {
  assert.strictEqual(familiaDoTitulo('III ExpoISPA'), null);
  assert.strictEqual(familiaDoTitulo(''), null);
  assert.strictEqual(familiaDoTitulo(null), null);
});

test('cada família tem slug único e rótulo', () => {
  const slugs = FAMILIAS.map((f) => f[0]);
  assert.strictEqual(new Set(slugs).size, slugs.length, 'slug repetido');
  for (const [slug, rotulo] of FAMILIAS) {
    assert.match(slug, /^[a-z0-9-]+$/, `slug inválido: ${slug}`);
    assert.ok(rotulo && rotulo.length > 2, `rótulo vazio em ${slug}`);
    assert.strictEqual(rotuloDaFamilia(slug), rotulo);
  }
});

test('a peneira fina fica por último', () => {
  const slugs = FAMILIAS.map((f) => f[0]);
  assert.strictEqual(slugs[slugs.length - 1], 'eventos-academicos');
  assert.strictEqual(slugs[slugs.length - 2], 'vida-universitaria');
});
