const test = require('node:test');
const assert = require('node:assert');
const { calcularTerritorio } = require('../site/observatorio/territorio.js');
const regioes = require('../site/observatorio/regioes.js'); // { MUN_RI, MUN_CANON, CAMPUS_SEDE }
// dicionário de públicos (mesmo formato do dados.json: índice → {nome, eixo})
const PUBLICOS = [
  { nome: 'Agricultores e Agric. Familiar', eixo: 'Social' },
  { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' },
];
const tabelas = { ...regioes, PUBLICOS };

// 8 ações que cobrem todos os casos do eixo "sede × fora da sede"
const ACOES = [
  { tipo: 'EVENTO',  campus: 'Belém',       mun: ['BELÉM'] },              // 1 só na sede
  { tipo: 'CURSO',   campus: 'Belém',       mun: ['MOSQUEIRO'] },          // 2 distrito → sede
  { tipo: 'EVENTO',  campus: 'Capanema',    mun: ['BELÉM'], pubs: [1] },   // 3 na sede de OUTRO campus (público acadêmico)
  { tipo: 'PROJETO', campus: 'Tomé-Açu',    mun: ['CASTANHAL'], pubs: [0] }, // 4 além das sedes (público social)
  { tipo: 'EVENTO',  campus: 'Belém',       mun: ['CASTANHAL', 'BELÉM'], pubs: [0, 1] }, // 5 vários municípios (social + acadêmico)
  { tipo: 'EVENTO',  campus: 'Parauapebas', mun: ['CASTANHAL'] },          // 6 3ª ação em Castanhal → recorrente
  { tipo: 'EVENTO',  campus: 'Capanema',    mun: ['RECIFE'] },             // 7 fora do Pará
  { tipo: 'CURSO',   campus: 'Paragominas', mun: [] },                     // 8 sem município
];
const r = calcularTerritorio(ACOES, tabelas);

test('contagens gerais', () => {
  assert.strictEqual(r.total, 8);
  assert.strictEqual(r.municipios, 3, 'BELÉM, CASTANHAL, RECIFE (distrito conta como Belém)');
  assert.strictEqual(r.munPara, 2);
  assert.strictEqual(r.ris, 2, 'Guajará e Guamá');
  assert.strictEqual(r.semMunicipio, 1);
  assert.strictEqual(r.foraPara, 1);
});

test('ação fora da sede = município ≠ sede do próprio campus (inclui sede de outro campus e fora do PA)', () => {
  assert.strictEqual(r.foraSede, 5, 'ações 3, 4, 5, 6 e 7');
});

test('municípios além das sedes e presença recorrente', () => {
  assert.strictEqual(r.munAlemSedes, 1, 'só CASTANHAL (Recife não é do Pará)');
  assert.strictEqual(r.recorrentes, 1, 'CASTANHAL tem 3 ações');
});

test('porMunicipio ordenado por ações, com tipos, RI, sede e campi de origem', () => {
  assert.deepStrictEqual(r.porMunicipio.map(m => m.municipio), ['BELÉM', 'CASTANHAL', 'RECIFE']);
  const belem = r.porMunicipio[0];
  assert.strictEqual(belem.total, 4);
  assert.strictEqual(belem.cursos, 1);
  assert.strictEqual(belem.eventos, 3);
  assert.strictEqual(belem.progProj, 0);
  assert.strictEqual(belem.prestacao, 0);
  // a tabela de municípios só fecha se as colunas somarem o total da linha
  assert.strictEqual(belem.cursos + belem.eventos + belem.progProj + belem.prestacao, belem.total);
  assert.strictEqual(belem.sede, true);
  assert.strictEqual(belem.ri, 'Guajará');
  assert.deepStrictEqual(belem.campi, [{ campus: 'Belém', n: 3 }, { campus: 'Capanema', n: 1 }]);
  const cast = r.porMunicipio[1];
  assert.strictEqual(cast.sede, false);
  assert.strictEqual(cast.ri, 'Guamá');
  assert.deepStrictEqual(cast.campi, [{ campus: 'Belém', n: 1 }, { campus: 'Parauapebas', n: 1 }, { campus: 'Tomé-Açu', n: 1 }]);
  assert.strictEqual(r.porMunicipio[2].ri, null, 'fora do Pará não tem RI');
});

test('porCampus: % fora da sede, nº de municípios além da sede, 6 campi sempre presentes', () => {
  assert.strictEqual(r.porCampus.length, 6);
  const por = Object.fromEntries(r.porCampus.map(p => [p.campus, p]));
  assert.deepStrictEqual(
    { total: por['Belém'].total, foraSede: por['Belém'].foraSede, municipios: por['Belém'].municipios },
    { total: 3, foraSede: 1, municipios: 1 });
  assert.deepStrictEqual(
    { total: por['Capanema'].total, foraSede: por['Capanema'].foraSede, municipios: por['Capanema'].municipios },
    { total: 2, foraSede: 2, municipios: 2 });
  assert.strictEqual(por['Paragominas'].foraSede, 0, 'sem município não conta como fora da sede');
  assert.strictEqual(por['Capitão Poço'].total, 0);
  assert.strictEqual(r.campusMaisSai.campus, 'Capanema', 'entre os 100%, mais ações desempata');
});

test('sem ações → zeros e listas vazias', () => {
  const v = calcularTerritorio([], tabelas);
  assert.strictEqual(v.municipios, 0);
  assert.strictEqual(v.foraSede, 0);
  assert.deepStrictEqual(v.porMunicipio, []);
  assert.strictEqual(v.campusMaisSai, null);
});

test('fora da sede COM público social: ação fora da sede com ≥ 1 etiqueta de eixo Social', () => {
  assert.strictEqual(r.foraSedeSocial, 2, 'ações 4 e 5 (a 3 só tem público acadêmico; as demais não têm etiqueta)');
  const por = Object.fromEntries(r.porCampus.map(p => [p.campus, p]));
  assert.strictEqual(por['Tomé-Açu'].foraSedeSocial, 1);
  assert.strictEqual(por['Belém'].foraSedeSocial, 1);
  assert.strictEqual(por['Capanema'].foraSedeSocial, 0);
  assert.strictEqual(por['Parauapebas'].foraSedeSocial, 0);
});

test('sem dicionário de públicos nas tabelas → foraSedeSocial = 0 (página com dados.json antigo)', () => {
  const v = calcularTerritorio(ACOES, regioes);
  assert.strictEqual(v.foraSede, 5);
  assert.strictEqual(v.foraSedeSocial, 0);
});

test('dados.json real: índices de pubs apontam para o dicionário publicos', () => {
  const d = require('../site/observatorio/dados.json');
  if (!d.publicos) return; // dados.json anterior à v2
  assert.ok(d.publicos.length >= 10, 'dicionário com as categorias do classificador');
  const invalidos = d.acoes.flatMap(a => a.pubs || []).filter(i => !Number.isInteger(i) || i < 0 || i >= d.publicos.length);
  assert.deepStrictEqual(invalidos, []);
});
