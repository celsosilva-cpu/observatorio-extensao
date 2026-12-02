// Quando o robô deve perguntar DE NOVO por alguém que já tem decisão.
//
// Errar aqui custa caro dos dois lados: de menos, e as pessoas sem curso ficam
// paradas para sempre; de mais, e uma corrida de horas recomeça do zero sem
// precisar. Por isso a regra é um módulo com teste, e não um `if` no meio do
// script.

const test = require('node:test');
const assert = require('node:assert/strict');

const { semCurso, devePerguntar, deveLerAcao, marcarFeita } = require('../src/historico/participantes/repescar-sem-curso');

test('"é da pós mas a ficha não trouxe o curso" é resposta pela metade', () => {
  assert.equal(semCurso({ pos: true, programa: '(a ficha não trouxe o curso)' }), true);
  assert.equal(semCurso({ pos: true, programa: '(ficha não aberta)' }), true);
});

test('quem tem programa de verdade está resolvido', () => {
  assert.equal(semCurso({ pos: true, programa: 'MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM' }), false);
});

test('quem NÃO é da pós está resolvido, mesmo sem programa', () => {
  // não ser da pós é uma resposta inteira: não há curso a procurar
  assert.equal(semCurso({ pos: false }), false);
});

test('sem decisão nenhuma não é "sem curso" — é "ainda não perguntado"', () => {
  assert.equal(semCurso(undefined), false);
  assert.equal(semCurso(null), false);
});

test('sem decisão, pergunta sempre', () => {
  assert.equal(devePerguntar(undefined, false), true);
  assert.equal(devePerguntar(undefined, true), true);
});

test('com decisão inteira, nunca repergunta — nem na repescagem', () => {
  const d = { pos: true, programa: 'DOUTORADO EM AGRONOMIA/PPGAGRO - BELÉM' };
  assert.equal(devePerguntar(d, false), false);
  assert.equal(devePerguntar(d, true), false);
});

test('com resposta pela metade, só repergunta quando a repescagem está ligada', () => {
  const d = { pos: true, programa: '(a ficha não trouxe o curso)' };
  assert.equal(devePerguntar(d, false), false, 'corrida normal não repergunta');
  assert.equal(devePerguntar(d, true), true, 'repescagem repergunta');
});

test('a repescagem NÃO refaz quem já respondeu: senão a corrida recomeça do zero', () => {
  const resolvidos = [
    { pos: false },
    { pos: true, programa: 'MESTRADO EM CIÊNCIAS FLORESTAIS/PPGCF - BELÉM' },
  ];
  for (const d of resolvidos) assert.equal(devePerguntar(d, true), false);
});

// Sem isto a repescagem não serve para nada: as pessoas sem curso estão em
// ações que JÁ foram lidas, e a corrida normal pula ação já feita. Ligada a
// repescagem, as listas precisam ser lidas de novo — mas só as listas; quem já
// tem decisão inteira continua sendo pulado pessoa a pessoa, que é o que torna
// a releitura barata.
test('na corrida normal, ação já feita é pulada', () => {
  assert.equal(deveLerAcao(true, false), false);
  assert.equal(deveLerAcao(false, false), true);
});

test('na repescagem, a ação já feita é lida de novo', () => {
  assert.equal(deveLerAcao(true, true), true);
  assert.equal(deveLerAcao(false, true), true);
});

// A repescagem relê ações JÁ marcadas como feitas. Se cada releitura empurrar
// o código de novo, a lista cresce além do número de ações que existem — e a
// cobertura publicada ("X de 1.052") passa de 100%, afirmando o impossível.
test('reler uma ação não a marca duas vezes', () => {
  const feitas = ['EV001-2025', 'CR002-2024'];
  marcarFeita(feitas, 'EV001-2025');
  assert.deepEqual(feitas, ['EV001-2025', 'CR002-2024'], 'já estava lá: a lista não muda');
});

test('ação nova entra na lista', () => {
  const feitas = ['EV001-2025'];
  marcarFeita(feitas, 'PJ009-2023');
  assert.deepEqual(feitas, ['EV001-2025', 'PJ009-2023']);
});

test('o código é comparado como veio, sem truques de caixa', () => {
  const feitas = ['EV001-2025'];
  marcarFeita(feitas, 'ev001-2025');
  assert.equal(feitas.length, 2, 'caixa diferente é outro código: quem normaliza é quem monta a lista');
});
