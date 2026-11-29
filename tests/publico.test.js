const test = require('node:test');
const assert = require('node:assert');
const { calcularPublico } = require('../site/observatorio/publico.js');

// Fábrica de ação no formato do dados.json — só o que a página lê.
const A = (o) => Object.assign({
  ano: '2025', tipo: 'EVENTO', area: 'Educação', campus: 'Belém', mes: 0,
  partExt: 0, partDoc: 0, partDis: 0, partServ: 0, partTotal: 0,
  memExt: 0, memDoc: 0, memDis: 0, memServ: 0,
  pubs: [], ods: [], mun: [],
}, o);

test('conjunto vazio: tudo zero, sem NaN, ano não classificado', () => {
  const t = calcularPublico([], []);
  assert.strictEqual(t.total, 0);
  assert.deepStrictEqual(t.part, { ext: 0, doc: 0, dis: 0, serv: 0, total: 0 });
  assert.deepStrictEqual(t.mem, { ext: 0, doc: 0, dis: 0, serv: 0, total: 0 });
  assert.strictEqual(t.comLista, 0);
  assert.strictEqual(t.anoClassificado, false);
  assert.deepStrictEqual(t.efetivas, { n: 0, de: 0 });
  assert.strictEqual(t.porTipo.CURSO.n, 0);
});

test('soma participações e equipe, no total e por modalidade', () => {
  const t = calcularPublico([
    A({ tipo: 'CURSO',   partExt: 3, partDoc: 1, partDis: 6, memDoc: 2, memDis: 4 }),
    A({ tipo: 'EVENTO',  partDis: 5, memExt: 1, memDoc: 1, memDis: 9 }),
    A({ tipo: 'PROJETO', memDoc: 3, memDis: 6 }),
  ], []);

  assert.strictEqual(t.total, 3);
  assert.deepStrictEqual(t.part, { ext: 3, doc: 1, dis: 11, serv: 0, total: 15 });
  assert.deepStrictEqual(t.mem, { ext: 1, doc: 6, dis: 19, serv: 0, total: 26 });
  assert.strictEqual(t.porTipo.CURSO.n, 1);
  assert.strictEqual(t.porTipo.CURSO.part.total, 10);
  assert.strictEqual(t.porTipo.CURSO.mem.total, 6);
  assert.strictEqual(t.porTipo.EVENTO.part.total, 5);
  assert.strictEqual(t.porTipo.PROJETO.part.total, 0);
  assert.strictEqual(t.porTipo.PROJETO.mem.total, 9);
});

// Produto deixou de ser ação de extensão em 07/11/2026 (FORPROEX 2007; art. 8º
// da Res. CNE/CES 7/2018). O gerador já o separa em `DADOS.producao`, mas se
// um registro escapar, ele não pode criar um balde nem inflar o total aqui.
test('produto não é ação: não ganha balde por modalidade', () => {
  const t = calcularPublico([
    A({ tipo: 'CURSO',   partDis: 4 }),
    A({ tipo: 'PRODUTO', memDoc: 3 }),
  ], []);

  assert.strictEqual(t.porTipo.PRODUTO, undefined);
  assert.deepStrictEqual(Object.keys(t.porTipo),
    ['PROGRAMA', 'PROJETO', 'EVENTO', 'CURSO', 'PRESTAÇÃO DE SERVIÇOS']);
  assert.strictEqual(t.medPart.PRODUTO, undefined);
});

test('ação com lista nominal, ação efetiva e ano classificado', () => {
  const t = calcularPublico([
    A({ tipo: 'CURSO',   partExt: 2, partDis: 8 }),  // com lista E com externo → efetiva
    A({ tipo: 'EVENTO',  partDis: 5 }),              // com lista, 100% interna → não efetiva
    A({ tipo: 'PROJETO', memDis: 4 }),               // sem lista → não conta
  ], []);

  assert.strictEqual(t.comLista, 2);
  assert.strictEqual(t.porTipo.CURSO.comLista, 1);
  assert.strictEqual(t.porTipo.PROJETO.comLista, 0);
  assert.deepStrictEqual(t.efetivas, { n: 1, de: 2 });
  assert.strictEqual(t.anoClassificado, true);
});

test('ano sem classificação por CPF: equipe conta, participações não', () => {
  const t = calcularPublico([
    A({ ano: '2026', tipo: 'EVENTO', memDoc: 2, memDis: 7 }),
  ], []);

  assert.strictEqual(t.anoClassificado, false);
  assert.strictEqual(t.part.total, 0);
  assert.strictEqual(t.mem.total, 9);
  assert.deepStrictEqual(t.efetivas, { n: 0, de: 0 });
});

test('mediana de participações e de membros por ação, por modalidade', () => {
  const t = calcularPublico([
    A({ tipo: 'CURSO',  partDis: 10, memDis: 4 }),
    A({ tipo: 'CURSO',  partDis: 20 }),
    A({ tipo: 'CURSO',  partDis: 30 }),
    A({ tipo: 'EVENTO', partDis: 10, memDis: 6 }),
    A({ tipo: 'EVENTO', partDis: 20, memDis: 8 }),
  ], []);

  // participações: só ações COM lista entram
  assert.strictEqual(t.medPart.CURSO, 20);    // [10,20,30] → ímpar, o do meio
  assert.strictEqual(t.medPart.EVENTO, 15);   // [10,20] → par, média dos dois centrais
  assert.strictEqual(t.medPart.TODAS, 20);    // [10,10,20,20,30]
  assert.strictEqual(t.medPart.PROGRAMA, 0);  // nenhuma ação → 0, nunca NaN

  // equipe: só ações com ≥ 1 membro entram
  assert.strictEqual(t.medMem.CURSO, 4);      // [4] — os outros dois cursos têm 0 membros
  assert.strictEqual(t.medMem.EVENTO, 7);     // [6,8]
  assert.strictEqual(t.medMem.TODAS, 6);      // [4,6,8]
  assert.strictEqual(t.medMem.PROGRAMA, 0);
});

// Legenda no mesmo formato do dados.json: índice → { nome, eixo }
const LEG = [
  { nome: 'Comunidade em Geral', eixo: 'Social' },
  { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' },
  { nome: 'Escolas e Educação Básica', eixo: 'Social' },
];

test('público-alvo declarado: ranking, eixos e matriz por modalidade', () => {
  const t = calcularPublico([
    A({ tipo: 'CURSO',   pubs: [0, 1] }),
    A({ tipo: 'EVENTO',  pubs: [1] }),
    A({ tipo: 'EVENTO',  pubs: [1, 2] }),
    A({ tipo: 'PRESTAÇÃO DE SERVIÇOS', pubs: [] }),
  ], LEG);

  assert.strictEqual(t.acoesComPublico, 3);
  assert.deepStrictEqual(t.etiquetas, { Social: 2, 'Acadêmico': 3 });

  // ordenado por nº de ações desc.; empate desempata pelo nome (pt-BR)
  assert.deepStrictEqual(t.publicos.map((p) => p.nome), [
    'Estudantes (Ensino Superior)',
    'Comunidade em Geral',
    'Escolas e Educação Básica',
  ]);
  assert.deepStrictEqual(t.publicos[0], {
    nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico',
    acoes: 3, PROGRAMA: 0, PROJETO: 0, EVENTO: 2, CURSO: 1, 'PRESTAÇÃO DE SERVIÇOS': 0,
  });
});

test('índice de público fora da legenda é ignorado', () => {
  const t = calcularPublico([
    A({ tipo: 'EVENTO', pubs: [99] }),
    A({ tipo: 'EVENTO', pubs: [0] }),
  ], LEG);

  assert.strictEqual(t.publicos.length, 1);
  assert.strictEqual(t.acoesComPublico, 1); // a ação com índice inválido não conta
});

// ── Invariantes do dados.json real ──────────────────────────────────────────
// Asserções de ESTRUTURA, não de totais: os números mudam a cada coleta, o
// formato não. Os totais conferem-se com scripts/conferir-observatorio.js.
const DADOS = require('../site/observatorio/dados.json');

test('dados.json: toda ação tem as quatro contagens de equipe', () => {
  const ruins = DADOS.acoes.filter((a) => ['memExt', 'memDoc', 'memDis', 'memServ']
    .some((k) => typeof a[k] !== 'number'));
  assert.strictEqual(ruins.length, 0);
});

test('dados.json: as quatro categorias de participação somam partTotal', () => {
  const ruins = DADOS.acoes.filter((a) =>
    a.partExt + a.partDoc + a.partDis + a.partServ !== a.partTotal);
  assert.deepStrictEqual(ruins, []);
});

test('dados.json: legenda de públicos completa e todo índice pubs resolve', () => {
  assert.ok(Array.isArray(DADOS.publicos) && DADOS.publicos.length > 0);
  DADOS.publicos.forEach((p) => {
    assert.ok(p.nome, 'público sem nome');
    assert.ok(p.eixo === 'Social' || p.eixo === 'Acadêmico', `eixo inesperado: ${p.eixo}`);
  });
  const invalidos = DADOS.acoes.flatMap((a) => a.pubs).filter((i) => !DADOS.publicos[i]);
  assert.deepStrictEqual(invalidos, []);
});

// O teste "o ano parcial ainda não tem classificação por CPF" viveu aqui de
// 25/08 a 29/09/2026 e foi removido quando cumpriu seu papel: a classificação de
// 2026 rodou (149 das 317 ações com lista nominal). Ele existia para garantir que
// a página mostrasse "—" e não "0" enquanto o ano não estivesse processado — e a
// página trata os dois casos, então não há o que substituir.

// ── comunidade externa (16/11/2026): pretendido × comprovado × declarado ──
const LEG_COM = [{ nome: 'Produtores Rurais', eixo: 'Social' }, { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' }];
test('comunidade: separa comprovado, só declarado e sem sinal, só entre quem declara público de fora', () => {
  const t = calcularPublico([
    A({ pubs: [0], partExt: 2, partDis: 3 }),              // comprovada pela lista
    A({ pubs: [0], memExt: 1, memDoc: 1 }),                 // comprovada pela equipe
    A({ tipo: 'PROJETO', pubs: [0], tela: { real: 300 } }), // só declarada
    A({ pubs: [0], partDis: 10 }),                          // declara e não tem sinal
    A({ pubs: [1], partExt: 5 }),                           // público acadêmico: fora da conta de quem declara
  ], LEG_COM);
  const c = t.comunidade;
  assert.strictEqual(c.declaram, 4);
  assert.strictEqual(c.comprovada, 2);
  assert.strictEqual(c.soDeclarada, 1);
  assert.strictEqual(c.semSinal, 1);
  assert.strictEqual(c.sinal, 3);
  assert.strictEqual(c.acoesExtLista, 2);
  assert.deepStrictEqual(c.real, { soma: 300, n: 1, mediana: 300 });
  assert.deepStrictEqual(c.porPublico, [{ nome: 'Produtores Rurais', declaram: 4, sinal: 3 }]);
  assert.deepStrictEqual(c.porTipo.PROJETO, { declaram: 1, sinal: 1 });
});
