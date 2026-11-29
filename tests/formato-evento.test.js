const test = require('node:test');
const assert = require('node:assert');
const {
  FORMATOS_CIRCULANTES, FORMATOS_REUNIDOS, FORMATOS_FRONTEIRA,
  ehPublicoCirculante, listaEsperada, ehFormatoFronteira, normalizaFormato,
} = require('../src/historico/formato-evento');

/* A regra de 12/11/2026: a taxa de externos só se aplica a formato que
   INSCREVE as pessoas uma a uma. Estes testes guardam o critério — não o
   tamanho da plateia — e as fronteiras declaradas. */

test('circulante — onde o público entra, circula e sai', () => {
  for (const f of ['FEIRA', 'FEIRA DE EXPOSIÇÃO', 'EXPOSIÇÃO', 'MOSTRA',
    'CAMPANHAS EM GERAL', 'CIRCUITO', 'ESPETÁCULO', 'FESTIVAL', 'RECITAL',
    'CONCERTO', 'LANÇAMENTO PRODUTO']) {
    assert.strictEqual(ehPublicoCirculante(f), true, f + ' deveria ser circulante');
    assert.strictEqual(listaEsperada(f), false, f + ' não deveria cobrar lista');
  }
});

test('reunido — onde a lista circula na sala', () => {
  for (const f of ['PALESTRA', 'ENCONTRO', 'OFICINA', 'SEMINÁRIO', 'MESA REDONDA',
    'DEBATE', 'SIMPÓSIO', 'JORNADA', 'CICLO DE ESTUDOS', 'COLÓQUIO',
    'SEMANA DE ESTUDOS', 'CONFERÊNCIA', 'FÓRUM', 'CONGRESSO']) {
    assert.strictEqual(ehPublicoCirculante(f), false, f + ' deveria ser reunido');
    assert.strictEqual(listaEsperada(f), true, f + ' deveria cobrar lista');
  }
});

test('competição esportiva é reunido: inscreve atleta, mesmo tendo arquibancada', () => {
  for (const f of ['TORNEIO', 'CAMPEONATO', 'OLIMPÍADA']) {
    assert.strictEqual(ehPublicoCirculante(f), false);
    assert.strictEqual(ehFormatoFronteira(f), true);
  }
});

test('as fronteiras declaradas ficam em reunido, mas se identificam', () => {
  assert.strictEqual(listaEsperada('DIA DE CAMPO'), true);
  assert.strictEqual(ehFormatoFronteira('DIA DE CAMPO'), true);
  assert.strictEqual(ehFormatoFronteira('VISITA GUIADA'), true);
  assert.strictEqual(ehFormatoFronteira('PALESTRA'), false);
  assert.deepStrictEqual([...FORMATOS_FRONTEIRA].sort(),
    ['CAMPEONATO', 'DIA DE CAMPO', 'OLIMPÍADA', 'TORNEIO', 'VISITA GUIADA']);
});

test('formato em branco ou desconhecido conta como reunido — erra do lado de medir', () => {
  for (const f of [null, undefined, '', '   ', 'FORMATO QUE NINGUÉM VIU']) {
    assert.strictEqual(ehPublicoCirculante(f), false);
    assert.strictEqual(listaEsperada(f), true);
  }
});

test('caixa, espaço repetido e descrição colada no rótulo', () => {
  assert.strictEqual(ehPublicoCirculante('feira'), true);
  assert.strictEqual(ehPublicoCirculante('  Feira   de   Exposição '), true);
  // valor real da base: a descrição foi digitada dentro do campo do tipo
  assert.strictEqual(ehPublicoCirculante('VISITA GUIADA NA UFRA Escola Erotildes'), false);
  assert.strictEqual(ehPublicoCirculante('FEIRA DO LIVRO DE PARAGOMINAS'), true);
  assert.strictEqual(normalizaFormato('  feira  '), 'FEIRA');
});

test('as duas listas não se cruzam e cobrem o vocabulário conhecido', () => {
  const dupla = FORMATOS_CIRCULANTES.filter((f) => FORMATOS_REUNIDOS.includes(f));
  assert.deepStrictEqual(dupla, []);
  assert.strictEqual(FORMATOS_CIRCULANTES.length, 11);
  assert.strictEqual(FORMATOS_REUNIDOS.length, 19);
  // a lista está ordenada — facilita conferir contra a tela do SIGAA
  assert.deepStrictEqual(FORMATOS_CIRCULANTES, [...FORMATOS_CIRCULANTES].sort());
});
