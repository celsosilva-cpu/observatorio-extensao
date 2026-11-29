const test = require('node:test');
const assert = require('node:assert');
const { CURSOS, MINIMO, pctExtensao, divergenciaCH, resumoCreditacao } = require('../src/historico/creditacao-curricular');

/* O quadro da PROEX sobre os PPCs 2023 (13/11/2026). Estes testes guardam
   DUAS coisas: a fidelidade ao documento recebido — se alguém reescrever o
   módulo, os totais têm de continuar batendo — e as regras de leitura que a
   página aplica em cima dele. */

test('o quadro tem os 44 cursos de graduação, cada um com situação válida', () => {
  assert.strictEqual(CURSOS.length, 44);
  const situacoes = new Set(['sim', 'abaixo', 'inconsistente', 'nao']);
  CURSOS.forEach((c) => {
    assert.ok(situacoes.has(c.situacao), `${c.curso}: situação inesperada ${c.situacao}`);
    assert.ok(c.curso && c.campus, 'curso e campus são obrigatórios');
  });
});

test('as quatro situações, como a PROEX classificou', () => {
  const r = resumoCreditacao();
  assert.deepStrictEqual(r.porSituacao, { sim: 35, abaixo: 7, inconsistente: 1, nao: 1 });
});

test('o mínimo é o do art. 4º da Res. CNE/CES nº 7/2018', () => {
  assert.strictEqual(MINIMO, 0.10);
});

test('percentual: CH de extensão ÷ CH total do curso', () => {
  const bio = CURSOS.find((c) => c.curso.includes('BACHARELADO') && c.campus === 'Capitão Poço');
  assert.strictEqual(bio.chExtensao, 365);
  assert.strictEqual(bio.chTotal, 3635);
  assert.ok(Math.abs(pctExtensao(bio) - 365 / 3635) < 1e-12);
});

test('curso sem curricularização não tem percentual — e não vira zero', () => {
  const libras = CURSOS.find((c) => c.curso.startsWith('Letras - Libras'));
  assert.strictEqual(libras.situacao, 'nao');
  assert.strictEqual(libras.chExtensao, null);
  assert.strictEqual(pctExtensao(libras), null);
});

/* A UFRA somada fica ABAIXO do piso embora 35 dos 44 cursos o atinjam: cursos
   grandes e muito abaixo (Engenharia Florestal/Belém, 45h em 4.125h) puxam o
   agregado. O número existe para descrever o conjunto — a norma é por curso. */
test('agregado institucional: abaixo do piso, apesar dos 35 cursos no piso', () => {
  const r = resumoCreditacao();
  assert.strictEqual(r.chTotal, 158056);
  assert.strictEqual(r.chExtensao, 15492);
  assert.ok(r.pctAgregado < MINIMO, 'o agregado deve ficar abaixo de 10%');
  assert.strictEqual(Math.round(r.pctAgregado * 1000) / 10, 9.8);
});

test('DCE responde pela maior parte da creditação', () => {
  const r = resumoCreditacao();
  assert.strictEqual(r.dce, 12432);
  assert.ok(r.dce / (r.dce + r.ace) > 0.8, 'mais de 80% da CH creditada é DCE');
});

test('a situação oficial manda, mesmo quando a aritmética discorda', () => {
  // 433h de 4.332h dão 9,995%: a PROEX classificou como SIM por arredondamento.
  const zoo = CURSOS.find((c) => c.curso === 'Zootecnia' && c.campus === 'Paragominas');
  assert.strictEqual(zoo.situacao, 'sim');
  assert.ok(pctExtensao(zoo) < MINIMO);
});

test('a ressalva do PPC inconsistente viaja junto do curso', () => {
  const comRessalva = CURSOS.filter((c) => c.ressalva);
  assert.strictEqual(comRessalva.length, 1);
  assert.strictEqual(comRessalva[0].curso, 'Engenharia Agrícola');
  assert.strictEqual(comRessalva[0].situacao, 'inconsistente');
  assert.match(comRessalva[0].ressalva, /427/);
});

test('nenhum curso credita mais extensão do que a própria carga total', () => {
  CURSOS.forEach((c) => {
    if (c.chTotal && c.chExtensao != null) {
      assert.ok(c.chExtensao <= c.chTotal, `${c.curso}/${c.campus}: extensão maior que o total`);
    }
  });
});

test('DCE + ACE contra a CH declarada: as duas divergências conhecidas, e só elas', () => {
  const divergem = CURSOS.filter((c) => divergenciaCH(c) !== 0)
    .map((c) => [c.curso, c.campus, divergenciaCH(c)]);
  assert.deepStrictEqual(divergem, [
    ['Engenharia Agrícola', 'Tomé-Açu', 180],   // a PROEX marcou com ** e descreveu
    ['Letras - Português', 'Belém', 10],        // não marcada — achado do teste
    ['Zootecnia', 'Paragominas', -0.2],         // arredondamento: ACE 71,2h
  ]);
});

test('recorte vazio não divide por zero', () => {
  const r = resumoCreditacao([]);
  assert.strictEqual(r.cursos, 0);
  assert.strictEqual(r.pctAgregado, null);
  assert.strictEqual(r.mediana, null);
});
