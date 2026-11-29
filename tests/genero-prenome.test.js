const test = require('node:test');
const assert = require('node:assert');
const { estimarSexo, prenomeDe, carregar, PISO } = require('../src/historico/genero-prenome');

// Um dicionário de brinquedo, para os testes não dependerem do arquivo real
// nem de quais nomes o Censo tem. O arquivo real é exercitado no último teste.
const FALSO = new Map([
  ['MARIA', { sexo: 'F', dominancia: 0.999 }],
  ['JOAO', { sexo: 'M', dominancia: 0.998 }],
  ['DARCI', { sexo: 'F', dominancia: 0.54 }],    // ambíguo de verdade no Censo
]);
const com = (n, o) => estimarSexo(n, Object.assign({ dicionario: FALSO }, o || {}));

test('o prenome é o primeiro nome, sem acento e em maiúsculas', () => {
  assert.strictEqual(prenomeDe('Letícia de Abreu Faria'), 'LETICIA');
  assert.strictEqual(prenomeDe('  joão  carlos  '), 'JOAO');
  assert.strictEqual(prenomeDe("D'Ávila Souza"), 'D');
  assert.strictEqual(prenomeDe(''), '');
  assert.strictEqual(prenomeDe(null), '');
});

test('nome conhecido devolve o sexo dominante', () => {
  assert.strictEqual(com('Maria da Silva').sexo, 'F');
  assert.strictEqual(com('JOAO PEREIRA').sexo, 'M');
});

test('prenome fora do Censo não vira chute', () => {
  const r = com('Xandrelimerick Souza');
  assert.strictEqual(r.sexo, null);
  assert.strictEqual(r.motivo, 'ausente');
});

test('prenome ambíguo não vira chute', () => {
  const r = com('Darci Oliveira');
  assert.strictEqual(r.sexo, null);
  assert.strictEqual(r.motivo, 'ambiguo');
});

test('o piso de confiança é ajustável, e frouxo demais aceita o ambíguo', () => {
  assert.strictEqual(com('Darci Oliveira', { piso: 0.5 }).sexo, 'F');
  assert.strictEqual(com('Maria', { piso: 0.9999 }).sexo, null);
});

test('nome vazio tem motivo próprio — não se confunde com ausente', () => {
  assert.strictEqual(com('   ').motivo, 'vazio');
  assert.strictEqual(com(undefined).motivo, 'vazio');
});

test('o piso padrão é 0,90 — o calibrado contra a base do RH', () => {
  assert.strictEqual(PISO, 0.9);
});

test('o arquivo do Censo carrega e responde o básico', () => {
  const dic = carregar();
  assert.ok(dic.size > 90000, 'dicionário pequeno demais: ' + dic.size);
  assert.strictEqual(estimarSexo('Maria Aparecida').sexo, 'F');
  assert.strictEqual(estimarSexo('José Carlos').sexo, 'M');
  // Nenhuma entrada pode ter dominância fora de 0..1.
  let fora = 0;
  for (const v of dic.values()) if (!(v.dominancia >= 0 && v.dominancia <= 1)) fora++;
  assert.strictEqual(fora, 0);
});

// ── complemento local ───────────────────────────────────────────────────────
test('o complemento local sobrescreve o Censo e ignora comentários', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { carregar, ARQUIVO } = require('../src/historico/genero-prenome');
  const arq = path.join(os.tmpdir(), 'prenomes-ufra-teste-' + process.pid + '.csv');
  fs.writeFileSync(arq, [
    'prenome,sexo,conferido_em',
    '# comentário que não pode virar entrada',
    '',
    'MARIA,M,2026-11-11',            // o Censo diz F; aqui mandamos M de propósito
    'XANDRELIMERICK,F,2026-11-11',   // nome que o Censo não tem
    'LIXO,X,2026-11-11',             // sexo inválido: ignorado
  ].join('\n'));
  const dic = carregar(ARQUIVO, arq);
  assert.strictEqual(dic.get('MARIA').sexo, 'M', 'o complemento tem de vencer o Censo');
  assert.strictEqual(dic.get('MARIA').dominancia, 1);
  assert.strictEqual(dic.get('XANDRELIMERICK').sexo, 'F');
  assert.ok(!dic.has('LIXO'), 'sexo inválido não pode entrar');
  assert.ok(!dic.has('#'), 'comentário não pode virar entrada');
  fs.unlinkSync(arq);
});

test('os prenomes conferidos na UFRA respondem, e o Censo continua inteiro', () => {
  const { carregar, estimarSexo } = require('../src/historico/genero-prenome');
  const dic = carregar();
  // Conferidos por Celso em 11/11/2026 — dois que o Censo não tinha e um que
  // ele classificava com dominância abaixo do piso.
  assert.strictEqual(estimarSexo('Jannaylton de Souza').sexo, 'M');
  assert.strictEqual(estimarSexo('Waldjanio Lima').sexo, 'M');
  assert.strictEqual(estimarSexo('Heli Pereira').sexo, 'M');
  assert.strictEqual(dic.get('JANNAYLTON').origem, 'ufra');
  // LAIS e LAYS CORRIGEM o Censo, que os dá como masculinos (dominância 0,57).
  // É o caso que justifica o complemento ter precedência sobre a fonte nacional.
  assert.strictEqual(estimarSexo('Lais Moreira').sexo, 'F');
  assert.strictEqual(estimarSexo('Lays Oliveira').sexo, 'F');
  // E nada do Censo se perdeu.
  assert.ok(dic.size > 100000);
  assert.strictEqual(estimarSexo('Maria Aparecida').sexo, 'F');
});
