const test = require('node:test');
const assert = require('node:assert');
const { calcularEventos, calcularCoordenacao, chaveNome, serieAnual, leituraEvolucao, FAIXAS } = require('../site/observatorio/eventos.js');
const tabelas = require('../site/observatorio/regioes.js'); // { MUN_RI, MUN_CANON, CAMPUS_SEDE }
const { FORMATOS_CIRCULANTES } = require('../src/historico/formato-evento');

const PUBLICOS = [
  { nome: 'Comunidade em Geral', eixo: 'Social' },
  { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' },
  { nome: 'Professores e Docentes', eixo: 'Acadêmico' },
];
// `formatosCirculantes` chega pelo dados.json na página; aqui vem direto da
// regra, para que o teste quebre se as duas listas se separarem.
const CTX = { publicos: PUBLICOS, ...tabelas, formatosCirculantes: FORMATOS_CIRCULANTES };

// Fixture: 6 eventos de 2025 cobrindo lista/sem lista, sede/fora da sede, públicos, áreas, ODS.
const EVENTOS = [
  { cod: 'EV001-2025', tit: 'Feira em Castanhal', tipoEsp: 'FEIRA', ano: '2025', tipo: 'EVENTO', area: 'Educação', campus: 'Belém', mes: 3, ch: 8,
    partExt: 8, partDoc: 2, partDis: 20, partServ: 0, partTotal: 30, memExt: 1, memDoc: 2, memDis: 5, memServ: 0,
    ods: ['4 - Educação de Qualidade'], mun: ['CASTANHAL'], pubs: [0, 2] },                       // 1 com lista, além das sedes, 2 públicos
  { cod: 'EV002-2025', tit: 'Palestra sem lista', tipoEsp: 'PALESTRA', ano: '2025', tipo: 'EVENTO', area: 'Saúde', campus: 'Belém', mes: 4, ch: 4,
    partExt: 0, partDoc: 0, partDis: 0, partServ: 0, partTotal: 0, memExt: 0, memDoc: 1, memDis: 3, memServ: 1,
    ods: ['3 - Saúde e Bem-Estar'], mun: ['BELÉM'], pubs: [] },                                   // 2 sem lista, na sede, sem público
  { cod: 'EV003-2025', tit: 'Semana em dois municípios', tipoEsp: 'SEMANA DE ESTUDOS', ano: '2025', tipo: 'EVENTO', area: 'Educação', campus: 'Capanema', mes: 5, ch: 20,
    partExt: 0, partDoc: 0, partDis: 10, partServ: 0, partTotal: 10, memExt: 0, memDoc: 1, memDis: 0, memServ: 0,
    ods: ['4 - Educação de Qualidade', '10 - Redução das Desigualdades'], mun: ['CAPANEMA', 'BELÉM'], pubs: [1] }, // 3 com lista 100% interna, sede de OUTRO campus
  { cod: 'EV004-2025', tit: 'Encontro sem município', tipoEsp: 'ENCONTRO', ano: '2025', tipo: 'EVENTO', area: 'Cultura', campus: 'Tomé-Açu', mes: 6, ch: 6,
    partExt: 50, partDoc: 0, partDis: 70, partServ: 0, partTotal: 120, memExt: 0, memDoc: 0, memDis: 2, memServ: 0,
    ods: [], mun: [], pubs: [0] },                                                                 // 4 com lista, sem município
  { cod: 'EV005-2025', tit: 'Mostra no distrito', tipoEsp: 'MOSTRA', ano: '2025', tipo: 'EVENTO', area: 'Cultura', campus: 'Belém', mes: 9, ch: 12,
    partExt: 1, partDoc: 0, partDis: 50, partServ: 0, partTotal: 51, memExt: 0, memDoc: 0, memDis: 0, memServ: 0,
    ods: ['4 - Educação de Qualidade'], mun: ['MOSQUEIRO'], pubs: [1] },                          // 5 distrito → BELÉM, faixa 51–100
  { cod: 'EV006-2025', tit: 'Feira gigante', coord: 'Maria Souza', tipoEsp: 'FEIRA', ano: '2025', tipo: 'EVENTO', area: 'Educação', campus: 'Belém', mes: 10, ch: 10,
    partExt: 400, partDoc: 0, partDis: 200, partServ: 1, partTotal: 601, memExt: 0, memDoc: 0, memDis: 0, memServ: 0,
    ods: ['4 - Educação de Qualidade'], mun: ['CASTANHAL'], pubs: [0] },                          // 6 faixa +500, 2ª em Castanhal
];
const r = calcularEventos(EVENTOS, CTX);

test('volume: total, com lista, ano classificado, CH', () => {
  assert.strictEqual(r.total, 6);
  assert.strictEqual(r.comLista, 5);
  assert.strictEqual(r.semLista, 1);
  assert.strictEqual(r.anoClassificado, true);
  assert.strictEqual(r.ch, 60);
  assert.strictEqual(r.chMediana, 9, 'mediana de [4,6,8,10,12,20] = (8+10)/2');
});

test('participações e equipe por categoria', () => {
  assert.deepStrictEqual(r.part, { ext: 459, doc: 2, dis: 350, serv: 1, total: 812 });
  assert.deepStrictEqual(r.mem, { ext: 1, doc: 4, dis: 10, serv: 1, total: 16 });
  assert.strictEqual(r.efetivos, 4, 'eventos com lista e ≥ 1 externo: 1, 4, 5, 6');
});

test('média e mediana de participações por evento (só eventos com lista)', () => {
  assert.strictEqual(r.media, 812 / 5);
  assert.strictEqual(r.mediana, 51, 'mediana de [10,30,51,120,601]');
});

test('faixas de público na ordem fixa, com limites inclusivos', () => {
  assert.deepStrictEqual(FAIXAS.map(f => f.label), ['Até 20', '21–50', '51–100', '101–500', 'Mais de 500']);
  assert.deepStrictEqual(r.faixas.map(f => f.n), [1, 1, 1, 1, 1]);
  const f = calcularEventos([
    { partTotal: 20, mun: [], ods: [], pubs: [] }, { partTotal: 21, mun: [], ods: [], pubs: [] },
    { partTotal: 50, mun: [], ods: [], pubs: [] }, { partTotal: 51, mun: [], ods: [], pubs: [] },
    { partTotal: 100, mun: [], ods: [], pubs: [] }, { partTotal: 101, mun: [], ods: [], pubs: [] },
    { partTotal: 500, mun: [], ods: [], pubs: [] }, { partTotal: 501, mun: [], ods: [], pubs: [] },
  ], CTX).faixas.map(x => x.n);
  assert.deepStrictEqual(f, [1, 2, 2, 2, 1]);
});

test('território: municípios canônicos, sede × fora da sede, além das sedes', () => {
  assert.strictEqual(r.municipios, 3, 'CASTANHAL, BELÉM, CAPANEMA (Mosqueiro → Belém)');
  assert.strictEqual(r.munPara, 3);
  assert.strictEqual(r.munAlemSedes, 1, 'só CASTANHAL');
  assert.strictEqual(r.foraSede, 3, 'eventos 1, 3 (Belém ≠ Capanema) e 6');
  assert.deepStrictEqual(r.porMunicipio.map(m => m.municipio), ['BELÉM', 'CASTANHAL', 'CAPANEMA']);
  const cast = r.porMunicipio.find(m => m.municipio === 'CASTANHAL');
  assert.deepStrictEqual({ eventos: cast.eventos, part: cast.part, ext: cast.ext, sede: cast.sede, ri: cast.ri, pubTop: cast.pubTop },
    { eventos: 2, part: 631, ext: 408, sede: false, ri: 'Guamá', pubTop: 'Comunidade em Geral' });
  const belem = r.porMunicipio.find(m => m.municipio === 'BELÉM');
  assert.strictEqual(belem.sede, true);
  assert.strictEqual(belem.eventos, 3, 'eventos 2, 3 e 5');
});

test('público-alvo declarado: conta eventos, ordena desc., eixo, eventos com público', () => {
  assert.deepStrictEqual(r.publicos.map(p => [p.nome, p.n, p.eixo]), [
    ['Comunidade em Geral', 3, 'Social'],
    ['Estudantes (Ensino Superior)', 2, 'Acadêmico'],
    ['Professores e Docentes', 1, 'Acadêmico'],
  ]);
  assert.strictEqual(r.acoesComPublico, 5);
});

test('áreas (eventos + participações) e ODS (top, com número e nome)', () => {
  assert.deepStrictEqual(r.porArea, [
    { area: 'Educação', eventos: 3, part: 641 },
    { area: 'Cultura', eventos: 2, part: 171 },
    { area: 'Saúde', eventos: 1, part: 0 },
  ]);
  assert.deepStrictEqual(r.porOds.map(o => [o.num, o.name, o.n]), [
    [4, 'Educação de Qualidade', 4], [3, 'Saúde e Bem-Estar', 1], [10, 'Redução das Desigualdades', 1],
  ]);
});

test('destaques: maiores por participações e por externos, com taxa e município', () => {
  assert.deepStrictEqual(r.maiores.slice(0, 2).map(e => [e.cod, e.part, e.ext, e.mun]),
    [['EV006-2025', 601, 400, 'CASTANHAL'], ['EV004-2025', 120, 50, null]]);
  assert.strictEqual(r.maiores[0].taxa, 400 / 601);
  assert.strictEqual(r.maiores[0].tipoEsp, 'FEIRA');
  assert.strictEqual(r.maiores[0].coord, 'Maria Souza');
  assert.strictEqual(r.maiores[0].campus, 'Belém', 'campus da unidade proponente (do coordenador)');
  assert.strictEqual(r.maiores[1].coord, '', 'sem coordenação informada → vazio, nunca undefined');
  assert.ok(r.maiores.length <= 5 && r.maisExternos.length <= 5, 'destaques mostram até 5');
  assert.deepStrictEqual(r.maisExternos.map(e => e.cod), ['EV006-2025', 'EV004-2025', 'EV001-2025', 'EV005-2025'],
    'só eventos com ≥ 1 externo');
});

test('ano não classificado: participações zero → "—" na página (anoClassificado false, sem NaN)', () => {
  const s = calcularEventos([
    { partTotal: 0, ch: 5, memDis: 3, mun: ['BELÉM'], ods: [], pubs: [] },
    { partTotal: 0, ch: 7, memDoc: 1, mun: ['BELÉM'], ods: [], pubs: [] },
  ], CTX);
  assert.strictEqual(s.anoClassificado, false);
  assert.strictEqual(s.media, 0);
  assert.strictEqual(s.mediana, 0);
  assert.strictEqual(s.mem.total, 4);
  assert.strictEqual(s.chMediana, 6);
  assert.strictEqual(s.maiores.length, 0);
});

test('conjunto vazio: zeros, listas vazias, sem NaN', () => {
  const v = calcularEventos([], CTX);
  assert.strictEqual(v.total, 0);
  assert.strictEqual(v.media, 0);
  assert.strictEqual(v.chMediana, 0);
  assert.strictEqual(v.municipios, 0);
  assert.deepStrictEqual(v.faixas.map(f => f.n), [0, 0, 0, 0, 0]);
  assert.deepStrictEqual(v.porMunicipio, []);
  assert.deepStrictEqual(v.publicos, []);
  assert.ok(!Object.values(v).some(x => typeof x === 'number' && Number.isNaN(x)));
});

test('serieAnual: um ponto por ano publicado, só eventos, ano não classificado marcado', () => {
  const acoes = [
    ...EVENTOS,
    { ano: '2025', tipo: 'CURSO', area: 'Educação', partTotal: 99, partExt: 9, mun: [], ods: [], pubs: [] },   // não é evento
    { ano: '2024', tipo: 'EVENTO', area: 'Educação', partTotal: 40, partExt: 4, mun: [], ods: [], pubs: [] },
    { ano: '2024', tipo: 'EVENTO', area: 'Saúde', partTotal: 60, partExt: 30, mun: [], ods: [], pubs: [] },
    { ano: '2026', tipo: 'EVENTO', area: 'Educação', partTotal: 0, partExt: 0, mun: [], ods: [], pubs: [] },
  ];
  const s = serieAnual(acoes, ['2024', '2025', '2026'], () => true);
  assert.deepStrictEqual(s.map(p => [p.ano, p.eventos, p.part, p.ext, p.classificado]), [
    ['2024', 2, 100, 34, true], ['2025', 6, 812, 459, true], ['2026', 1, 0, 0, false],
  ]);
  assert.strictEqual(s[0].taxa, 0.34);
  const soEdu = serieAnual(acoes, ['2024', '2025'], a => a.area === 'Educação');
  assert.deepStrictEqual(soEdu.map(p => p.eventos), [1, 3]);
});

test('leituraEvolucao: as quatro combinações e ausência de base', () => {
  const A = leituraEvolucao({ eventos: 120, part: 5000, classificado: true }, { eventos: 100, part: 4000, classificado: true });
  assert.strictEqual(A.eventosPct, 0.2);
  assert.strictEqual(A.partPct, 0.25);
  assert.match(A.texto, /expansão/i);
  assert.match(leituraEvolucao({ eventos: 120, part: 3000, classificado: true }, { eventos: 100, part: 4000, classificado: true }).texto, /menor mobilização/i);
  assert.match(leituraEvolucao({ eventos: 80, part: 5000, classificado: true }, { eventos: 100, part: 4000, classificado: true }).texto, /maior escala/i);
  assert.match(leituraEvolucao({ eventos: 80, part: 3000, classificado: true }, { eventos: 100, part: 4000, classificado: true }).texto, /retração/i);
  assert.strictEqual(leituraEvolucao({ eventos: 80, part: 0, classificado: false }, { eventos: 100, part: 4000, classificado: true }), null, 'ano não classificado → sem leitura');
  assert.strictEqual(leituraEvolucao({ eventos: 80, part: 10, classificado: true }, null), null, 'sem ano anterior → sem leitura');
});

test('porTipo conta eventos por tipo específico, do maior para o menor', () => {
  const r = calcularEventos(EVENTOS, CTX);
  // A fixture tem 2 FEIRA e um de cada: PALESTRA, SEMANA DE ESTUDOS, ENCONTRO, MOSTRA.
  assert.deepStrictEqual(r.porTipo[0], { tipo: 'FEIRA', n: 2 });
  assert.strictEqual(r.porTipo.reduce((s, t) => s + t.n, 0), EVENTOS.length,
    'a soma dos tipos tem que fechar com o total de eventos');
  const nomes = r.porTipo.map(t => t.tipo);
  assert.strictEqual(new Set(nomes).size, nomes.length, 'nenhum tipo repetido');
  // Empates saem em ordem alfabética, para a rosca não trocar de cor a cada carga.
  const empatados = r.porTipo.filter(t => t.n === 1).map(t => t.tipo);
  assert.deepStrictEqual(empatados, [...empatados].sort((a, b) => a.localeCompare(b, 'pt-BR')));
});

test('porTipo não perde evento sem tipo declarado', () => {
  const r = calcularEventos([{ cod: 'EV9-2025', ano: '2025', tipo: 'EVENTO', partTotal: 0 }], CTX);
  assert.deepStrictEqual(r.porTipo, [{ tipo: 'Não informado', n: 1 }]);
});

// ── sexo da equipe (cartão "Mulheres e homens na equipe") ────────────────────
// A fixture acima não tem memF/memM/memNC — é de propósito: ações antigas, ou
// ainda sem lista coletada, não têm esses campos, e o agregado precisa devolver
// zeros em vez de NaN.
test('gen: sem os campos de sexo, devolve zeros e não NaN', () => {
  const r = calcularEventos(EVENTOS, CTX);
  assert.deepStrictEqual(r.gen, { f: 0, m: 0, semNome: 0, naoResolvido: 0, nc: 0, lidos: 0, classificados: 0 });
});

test('gen: soma por ação, e lidos inclui o não classificado', () => {
  const comSexo = EVENTOS.map((e, i) => Object.assign({}, e, {
    memF: i === 0 ? 4 : 1,
    memM: i === 0 ? 2 : 1,
    memSN: i === 0 ? 1 : 0,
    memNR: 0,
  }));
  const r = calcularEventos(comSexo, CTX);
  assert.strictEqual(r.gen.f, 4 + 5);          // 4 na primeira, 1 em cada uma das outras 5
  assert.strictEqual(r.gen.m, 2 + 5);
  assert.strictEqual(r.gen.nc, 1);
  assert.strictEqual(r.gen.classificados, r.gen.f + r.gen.m);
  assert.strictEqual(r.gen.lidos, r.gen.classificados + r.gen.nc);
});

test('gen: o não classificado NÃO entra no denominador do percentual', () => {
  const um = [Object.assign({}, EVENTOS[0], { memF: 6, memM: 4, memSN: 60, memNR: 30 })];
  const r = calcularEventos(um, CTX);
  // 6 de 10 classificados = 60%, e não 6 de 100 = 6%. O não classificado
  // aparece à parte; diluí-lo no total seria fingir que ele é "nenhum dos dois".
  assert.strictEqual(r.gen.f / r.gen.classificados, 0.6);
  assert.strictEqual(r.gen.lidos, 100);
});

test('gen: sem nome e nome não resolvido são somados em nc, mas seguem separados', () => {
  const um = [Object.assign({}, EVENTOS[0], { memF: 6, memM: 4, memSN: 7, memNR: 3 })];
  const r = calcularEventos(um, CTX);
  assert.strictEqual(r.gen.semNome, 7);
  assert.strictEqual(r.gen.naoResolvido, 3);
  assert.strictEqual(r.gen.nc, 10);
  assert.strictEqual(r.gen.lidos, 20);
});

/* Eventos sem externo identificado (12/11/2026). A fixture tem, de propósito,
   os quatro casos da regra de apuração: feira e mostra (formato circulante,
   fora), palestra sem lista (pendência de registro, fora), semana de estudos
   com lista e nenhum externo (numerador) e encontro com externos (só
   denominador). */
test('sem externo: só formato reunido com lista entra na conta', () => {
  assert.strictEqual(r.semExterno.den, 2);          // EV003 e EV004
  assert.strictEqual(r.semExterno.num, 1);          // EV003
  assert.strictEqual(r.semExterno.pct, 0.5);
  assert.strictEqual(r.semExterno.circulantes, 3);  // EV001, EV005, EV006
  assert.strictEqual(r.semExterno.semLista, 1);     // EV002
  assert.strictEqual(r.semExterno.formatoEmBranco, 0);
});

test('sem externo: denominador zero devolve pct nulo, nunca 0%', () => {
  const sos = calcularEventos([EVENTOS[0], EVENTOS[4]], CTX); // só circulantes
  assert.strictEqual(sos.semExterno.den, 0);
  assert.strictEqual(sos.semExterno.pct, null);
});

test('sem externo: formato em branco conta como reunido, e se declara', () => {
  const branco = [Object.assign({}, EVENTOS[2], { tipoEsp: null })];
  const rb = calcularEventos(branco, CTX);
  assert.strictEqual(rb.semExterno.den, 1);
  assert.strictEqual(rb.semExterno.num, 1);
  assert.strictEqual(rb.semExterno.formatoEmBranco, 1);
});

test('sem externo: a descrição colada no rótulo não escapa da regra', () => {
  const sujo = [Object.assign({}, EVENTOS[2], { tipoEsp: 'FEIRA DO LIVRO DE PARAGOMINAS' })];
  assert.strictEqual(calcularEventos(sujo, CTX).semExterno.circulantes, 1);
});

/* Coordenação (13/11/2026). A chave é o NOME normalizado — mesma regra de
   src/historico/coordenacao.js. A mediana real é 1 em todos os ciclos, então o
   que interessa é a distribuição em faixas, não a média sozinha. */
const comCoord = (nomes) => nomes.map((c, i) => ({ cod: 'EV' + i, coord: c, partTotal: 0, partExt: 0 }));

test('coordenação: pessoas distintas, faixas e sem coordenação', () => {
  const c = calcularCoordenacao(comCoord(['Ana Lima', 'ANA LIMA', 'Ana Líma', 'ana lima',
    'Bruno Sá', 'Bruno Sa', 'Carla', 'Dida', '', null]));
  assert.strictEqual(c.pessoas, 4);          // Ana, Bruno, Carla, Dida
  assert.strictEqual(c.eventos, 8);          // os dois sem nome ficam fora
  assert.strictEqual(c.semCoord, 2);
  assert.strictEqual(c.media, 2);
  assert.strictEqual(c.maior, 4);
  assert.deepStrictEqual(c.faixas.map((f) => [f.label, f.n]),
    [['1 evento', 2], ['2 a 3', 1], ['4 ou mais', 1]]);
});

test('coordenação: acento e caixa não criam uma segunda pessoa', () => {
  assert.strictEqual(chaveNome("José de Ávila"), chaveNome("JOSE DE AVILA"));
  assert.strictEqual(calcularCoordenacao(comCoord(['João', 'JOAO', 'joao'])).pessoas, 1);
});

test('coordenação: os 10% que mais coordenam só aparecem com 10 pessoas ou mais', () => {
  const poucos = calcularCoordenacao(comCoord(['A', 'B', 'C', 'D', 'E']));
  assert.strictEqual(poucos.top, null);
  // 10 pessoas: a primeira coordena 5, as outras 9 um cada → 10% = 1 pessoa, 5 de 14
  const nomes = ['A', 'A', 'A', 'A', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const muitos = calcularCoordenacao(comCoord(nomes));
  assert.strictEqual(muitos.pessoas, 10);
  assert.strictEqual(muitos.top.pessoas, 1);
  assert.strictEqual(muitos.top.eventos, 5);
  assert.strictEqual(Math.round(muitos.top.pct * 100), 36);
});

test('coordenação: recorte vazio não divide por zero', () => {
  const c = calcularCoordenacao([]);
  assert.strictEqual(c.pessoas, 0);
  assert.strictEqual(c.media, 0);
  assert.strictEqual(c.top, null);
  assert.deepStrictEqual(c.faixas.map((f) => f.pct), [0, 0, 0]);
});
