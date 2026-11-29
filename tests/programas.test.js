const test = require('node:test');
const assert = require('node:assert');
const P = require('../site/observatorio/programas.js');
const { nomesDiscentesDeCodigos, lerVigencia, vigenciaCruzaAno } = require('../src/historico/equipe-discentes');

const prog = (o) => Object.assign({ tipo: 'PROGRAMA', ano: '2025', sit: 'EM EXECUÇÃO', memDis: 0, memDoc: 0, memServ: 0, memExt: 0, mun: [], ods: [], pubs: [] }, o);

test('vigência: meses, e se cruza o ano', () => {
  assert.strictEqual(P.mesesDeVigencia(['2025-01-01', '2029-12-31']), 60);
  assert.strictEqual(P.mesesDeVigencia(null), null);
  assert.strictEqual(P.cruzaAno(['2020-01-30', '2025-12-30'], '2025'), true);
  assert.strictEqual(P.cruzaAno(['2020-01-30', '2025-12-30'], '2026'), false);
  assert.strictEqual(P.cruzaAno(['2026-12-31', '2028-01-01'], '2026'), true);
});

test('contagem: cadastro no ano; em execução cruza a vigência, cadastrado em qualquer ano', () => {
  const acoes = [
    prog({ cod: 'PG001-2021', ano: '2021', vig: ['2021-03-01', '2027-12-20'] }),
    prog({ cod: 'PG001-2026', ano: '2026', vig: ['2026-03-02', '2031-03-02'] }),
    prog({ cod: 'PG002-2021', ano: '2021', vig: ['2021-01-01', '2021-12-22'] }),
    { tipo: 'EVENTO', ano: '2026', cod: 'EV001-2026' },
  ];
  assert.strictEqual(P.programasDoAno(acoes, '2026', 'cad').length, 1);
  assert.strictEqual(P.programasDoAno(acoes, '2026', 'exec').length, 2);
  const s = P.serieProgramas(acoes, ['2021', '2026'], null, '2026');
  assert.deepStrictEqual(s, [{ ano: '2021', cadastrados: 2, exec: null }, { ano: '2026', cadastrados: 1, exec: 2 }]);
});

test('duração em faixas, equipe, comunidade e formação', () => {
  const r = P.calcularProgramas([
    prog({ vig: ['2025-01-01', '2026-01-01'], memDis: 3, memDoc: 1 }),             // 12m
    prog({ vig: ['2025-01-01', '2030-01-01'], memExt: 2, memDoc: 10, sit: 'CONCLUÍDA' }), // 60m
    prog({ vig: ['2019-01-01', '2030-12-31'], memDis: 25 }),                         // 144m
  ], {});
  assert.deepStrictEqual(r.duracao.map((f) => f.n), [1, 0, 1, 1]);
  assert.strictEqual(r.longos, 2);
  assert.deepStrictEqual(r.situacao, { execucao: 2, concluida: 1 });
  // equipes de 4, 12 e 25 pessoas
  assert.deepStrictEqual(r.equipe.faixas.map((f) => f.n), [1, 0, 1, 1]);
  assert.strictEqual(r.comExterno, 1);
  assert.strictEqual(r.comDiscente, 2);
});

test('ações vinculadas: null é "não coletado", nunca zero', () => {
  const r = P.calcularProgramas([
    prog({ vinc: ['EV001-2025', 'PJ002-2024', 'EV009-2025'] }),
    prog({ vinc: [] }),
    prog({ vinc: null }),
  ], {});
  assert.strictEqual(r.vinc.total, 3);
  assert.strictEqual(r.vinc.comVinculo, 1);
  assert.strictEqual(r.vinc.semVinculo, 1);
  assert.strictEqual(r.vinc.naoColetado, 1);
  assert.deepStrictEqual(r.vinc.porTipo, { EVENTO: 2, PROJETO: 1 });
  assert.strictEqual(r.criterios.coletados, 2);
});

test('fração das ações do ano que fazem parte de algum programa', () => {
  const acoes = [prog({ cod: 'PG1', vinc: ['EV1', 'EV9'] }), { tipo: 'EVENTO', ano: '2025', cod: 'EV1' }, { tipo: 'EVENTO', ano: '2025', cod: 'EV2' }];
  assert.deepStrictEqual(P.acoesEmProgramas(acoes, '2025'), { n: 1, de: 2, pct: 0.5 });
});

test('PG3 e PA3: programas E projetos, estudantes ativos e vínculo com turma', () => {
  const acoes = [
    prog({ cod: 'PG1', ano: '2025', tur: 0, vig: ['2025-01-01', '2027-01-01'] }),
    { tipo: 'PROJETO', cod: 'PJ1', ano: '2025', tur: 2, vig: ['2025-03-01', '2025-12-01'] },
    { tipo: 'PROJETO', cod: 'PJ2', ano: '2024', tur: 1, vig: ['2024-03-01', '2026-12-01'] },
    { tipo: 'EVENTO', cod: 'EV1', ano: '2025' },
  ];
  const cad = P.indicadoresIBEU(acoes, '2025', 'cad', null, 1000);
  assert.strictEqual(cad.pp, 2);
  assert.strictEqual(cad.pg3, 500);
  assert.deepStrictEqual(cad.pa3, { num: 1, den: 2, pct: 0.5, programas: 0, turmas: 2 });
  const exec = P.indicadoresIBEU(acoes, '2025', 'exec', null, null);
  assert.strictEqual(exec.pp, 3);
  assert.strictEqual(exec.pg3, null);              // sem contagem de ativos, não há PG3
  assert.strictEqual(exec.pa3.num, 2);
});

test('projetos: o tipo vira parâmetro, faixas próprias e público da tela do SIGAA', () => {
  const pj = (o) => Object.assign({ tipo: 'PROJETO', ano: '2025', sit: 'CONCLUÍDA', memDis: 1, mun: [], ods: [], pubs: [] }, o);
  const acoes = [
    pj({ cod: 'PJ1', vig: ['2025-01-01', '2025-10-01'], tela: { estExt: 100, estInt: 20, real: 80, bolsasSol: 2, bolsasCon: 1, planos: 2, planosV: { BOLSISTA: 1, 'VOLUNTÁRIO': 1 } } }),
    pj({ cod: 'PJ2', sit: 'EM EXECUÇÃO', vig: ['2025-01-01', '2028-01-01'], tela: { estExt: 50, estInt: null, real: null, bolsasSol: 0, bolsasCon: 0, planos: 0, planosV: {} } }),
    pj({ cod: 'PJ3', ano: '2024', vig: ['2024-01-01', '2026-01-01'] }),
    prog({ cod: 'PG1', ano: '2025', vig: ['2025-01-01', '2026-01-01'] }),
  ];
  assert.strictEqual(P.programasDoAno(acoes, '2025', 'cad', null, 'PROJETO').length, 2);
  assert.strictEqual(P.programasDoAno(acoes, '2025', 'exec', null, 'PROJETO').length, 3);
  const r = P.calcularProgramas(acoes.filter((a) => a.tipo === 'PROJETO' && a.ano === '2025'), {}, { faixasDuracao: P.FAIXAS_DURACAO_PROJETO });
  assert.deepStrictEqual(r.duracao.map((f) => f.n), [1, 0, 1, 0]);   // 9 meses e 36 meses
  assert.strictEqual(r.publico.estimado, 170);
  assert.strictEqual(r.publico.real, 80);
  assert.strictEqual(r.publico.comReal, 1);          // real null não vira zero
  assert.strictEqual(r.publico.concluidos, 1);
  assert.deepStrictEqual(r.bolsas, { solicitadas: 2, concedidas: 1, comBolsa: 1 });
  assert.deepStrictEqual(r.planos, { total: 2, comPlano: 1, porVinculo: { BOLSISTA: 1, 'VOLUNTÁRIO': 1 } });
  const s = P.serieProgramas(acoes, ['2024', '2025'], null, '2026', 'PROJETO', true);
  assert.deepStrictEqual(s.map((p) => [p.cadastrados, p.exec]), [[1, 1], [2, 3]]);
});

test('peneira por conjunto de códigos e leitura da vigência do SIGAA', () => {
  const equipe = [
    { codigo: 'PG1', nome: 'Ana Souza', lista: 'membros', categoria: 'discente', funcao: 'BOLSISTA' },
    { codigo: 'PG2', nome: 'Ana Souza', lista: 'membros', categoria: 'discente', funcao: 'VOLUNTÁRIO' },
    { codigo: 'PG3', nome: 'Bia Lima', lista: 'membros', categoria: 'discente', funcao: 'BOLSISTA' },
  ];
  assert.strictEqual(nomesDiscentesDeCodigos(equipe, ['PG1', 'PG2']).size, 1);
  assert.deepStrictEqual(lerVigencia('30/01/2020 a 30/12/2025'), ['2020-01-30', '2025-12-30']);
  assert.strictEqual(vigenciaCruzaAno(['2020-01-30', '2025-12-30'], '2025'), true);
});

/* Público dos PROGRAMAS (16/11/2026). O programa não tem lista de
   participantes, mas a tela do SIGAA traz o público previsto na proposta
   (externo e interno, separados) e o Público Real Atingido do relatório. A
   página mostra os dois lado a lado, e a soma do real precisa dizer quanto
   dela vem de um programa só. */
test('público dos programas: previsto externo e interno separados, e o peso do maior', () => {
  const r = P.calcularProgramas([
    prog({ cod: 'PG1', sit: 'CONCLUÍDA',   tela: { estExt: 1000, estInt: 50,  real: 20000 } }),
    prog({ cod: 'PG2', sit: 'CONCLUÍDA',   tela: { estExt: 10,   estInt: 10,  real: 50 } }),
    prog({ cod: 'PG3', sit: 'EM EXECUÇÃO', tela: { estExt: 200,  estInt: 30,  real: null } }),
    prog({ cod: 'PG4', sit: 'EM EXECUÇÃO' }),                                   // tela não lida
  ], { publicos: [] });
  const p = r.publico;
  assert.strictEqual(p.estimadoExt, 1210);
  assert.strictEqual(p.estimadoInt, 90);
  assert.strictEqual(p.estimado, 1300);           // a soma segue igual à de antes
  assert.strictEqual(p.comEstimado, 3);
  assert.strictEqual(p.real, 20050);
  assert.strictEqual(p.comReal, 2);               // real null não vira zero
  assert.strictEqual(p.realMaior, 20000);
  assert.strictEqual(p.lidos, 3);
});

test('público dos programas: ninguém informou o real — maior é null, não zero', () => {
  const r = P.calcularProgramas([prog({ cod: 'PG1', tela: { estExt: 5, estInt: 5, real: null } })], { publicos: [] });
  assert.strictEqual(r.publico.realMaior, null);
  assert.strictEqual(r.publico.comReal, 0);
});
