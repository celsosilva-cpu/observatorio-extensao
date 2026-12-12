// Validação por amostra — o sorteio e a conta.
//
// O que estes testes guardam: (1) o sorteio pode ser refeito por qualquer
// pessoa e dá as mesmas ações; (2) nenhum ano nem modalidade fica de fora;
// (3) a conta só chama de "certo" o que as DUAS avaliadoras marcaram certo;
// (4) o que vai a público não leva código de ação nem valor de campo.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  sortear, CAMPOS, linhasDaPlanilha, lerJulgamento, wilson, kappa, calcular, resultadoPublico,
} = require('../src/historico/validacao-amostra');

function base() {
  const acoes = [];
  const add = (ano, tipo, prefixo, quantas) => {
    for (let i = 1; i <= quantas; i++) {
      acoes.push({ cod: `${prefixo}${String(i).padStart(3, '0')}-${ano}`, ano: String(ano), tipo, tit: `Ação ${i}`, mun: ['BELÉM'], ods: [] });
    }
  };
  add(2024, 'EVENTO', 'EV', 400);
  add(2024, 'CURSO', 'CR', 100);
  add(2025, 'EVENTO', 'EV', 480);
  add(2025, 'PROGRAMA', 'PG', 20);
  return acoes;
}

test('a mesma semente sorteia as mesmas ações, em qualquer ordem de entrada', () => {
  const a = sortear(base(), { n: 100, semente: 7 }).amostra.map((x) => x.cod);
  const b = sortear(base().reverse(), { n: 100, semente: 7 }).amostra.map((x) => x.cod);
  assert.deepEqual(a, b);
  const outra = sortear(base(), { n: 100, semente: 8 }).amostra.map((x) => x.cod);
  assert.notDeepEqual(a, outra);
});

test('o sorteio entrega exatamente n ações, sem repetir', () => {
  const { amostra, total } = sortear(base(), { n: 300, semente: 1 });
  assert.equal(total, 1000);
  assert.equal(amostra.length, 300);
  assert.equal(new Set(amostra.map((a) => a.cod)).size, 300);
});

test('cada ano e modalidade entra com o peso que tem na base', () => {
  const { estratos } = sortear(base(), { n: 100, semente: 1 });
  const q = Object.fromEntries(estratos.map((e) => [e.estrato, e.sorteadas]));
  assert.deepEqual(q, { '2024|CURSO': 10, '2024|EVENTO': 40, '2025|EVENTO': 48, '2025|PROGRAMA': 2 });
});

test('estrato pequeno não some: entra com pelo menos uma ação', () => {
  const acoes = base().filter((a) => a.tipo !== 'PROGRAMA');
  acoes.push({ cod: 'PS001-2025', ano: '2025', tipo: 'PRESTAÇÃO DE SERVIÇOS' });
  const { amostra, estratos } = sortear(acoes, { n: 50, semente: 3 });
  assert.equal(amostra.length, 50);
  assert.equal(estratos.find((e) => e.estrato === '2025|PRESTAÇÃO DE SERVIÇOS').sorteadas, 1);
});

test('pedir mais do que existe devolve a base inteira', () => {
  const poucas = base().slice(0, 12);
  assert.equal(sortear(poucas, { n: 300 }).amostra.length, 12);
  assert.deepEqual(sortear([], { n: 300 }).amostra, []);
});

test('a planilha tem uma linha por ação e campo, com o critério escrito', () => {
  const linhas = linhasDaPlanilha([{ cod: 'EV001-2025', tit: 'Feira', mun: ['BELÉM', 'CASTANHAL'], ods: [], memDoc: 2, memDis: 5 }]);
  assert.equal(linhas.length, CAMPOS.length);
  assert.ok(linhas.every((l) => l.codigo === 'EV001-2025' && l.criterio));
  const por = Object.fromEntries(linhas.map((l) => [l.campoId, l.valorPublicado]));
  assert.equal(por.municipios, 'BELÉM; CASTANHAL');
  assert.equal(por.ods, '(vazio)');
  assert.equal(por.cargaHoraria, '(vazio)');
  assert.equal(por.equipe, 'docentes 2 · discentes 5 · técnicos 0 · externos 0');
});

test('S e N são lidos do jeito que gente escreve', () => {
  ['S', 's', 'Sim', ' ok '].forEach((v) => assert.equal(lerJulgamento(v), 'S'));
  ['N', 'não', 'NAO', 'x'].forEach((v) => assert.equal(lerJulgamento(v), 'N'));
  ['', null, undefined, 'talvez'].forEach((v) => assert.equal(lerJulgamento(v), null));
});

test('intervalo de Wilson: 300 de 300 garante pelo menos 98,7%', () => {
  const ic = wilson(300, 300);
  assert.ok(ic.de > 0.987 && ic.de < 0.988);
  assert.equal(ic.ate, 1);
  assert.equal(wilson(0, 0), null);
  const meio = wilson(50, 100);
  assert.ok(meio.de > 0.40 && meio.ate < 0.60);
});

test('kappa: 1 quando concordam em tudo, 0 quando é só acaso', () => {
  assert.equal(kappa([['S', 'S'], ['N', 'N'], ['S', 'S']]), 1);
  assert.equal(kappa([['S', 'S'], ['S', 'N'], ['N', 'S'], ['N', 'N']]), 0);
  assert.equal(kappa([['S', 'S'], ['S', 'S']]), null);
  assert.equal(kappa([]), null);
});

function planilhas() {
  const amostra = [
    { cod: 'EV001-2025', tit: 'Feira' },
    { cod: 'EV002-2025', tit: 'Mostra' },
  ];
  const A = linhasDaPlanilha(amostra).map((l) => ({ ...l, confere: 'S' }));
  const B = linhasDaPlanilha(amostra).map((l) => ({ ...l, confere: 'S' }));
  return { A, B };
}
const acha = (linhas, cod, campo) => linhas.find((l) => l.codigo === cod && l.campoId === campo);

test('só é certo o que as duas marcaram certo; erro das duas é erro', () => {
  const { A, B } = planilhas();
  acha(A, 'EV002-2025', 'titulo').confere = 'N';
  acha(B, 'EV002-2025', 'titulo').confere = 'N';
  acha(B, 'EV002-2025', 'titulo').valorCorreto = 'Mostra de Ciências';
  const r = calcular({ avaliadoraA: A, avaliadoraB: B });
  assert.equal(r.geral.conferidos, 20);
  assert.equal(r.geral.certos, 19);
  assert.equal(r.geral.erros, 1);
  assert.equal(r.erros[0].valorCorreto, 'Mostra de Ciências');
  assert.equal(r.porCampo.find((c) => c.campoId === 'titulo').certos, 1);
  assert.deepEqual([r.acoes.conferidasPorInteiro, r.acoes.semNenhumErro], [2, 1]);
  assert.equal(r.concordancia.taxa, 1);
});

test('divergência fica pendente e fora da taxa até o desempate', () => {
  const { A, B } = planilhas();
  acha(A, 'EV001-2025', 'campus').confere = 'N';
  const r = calcular({ avaliadoraA: A, avaliadoraB: B });
  assert.equal(r.geral.pendentes, 1);
  assert.equal(r.geral.conferidos, 19);
  assert.equal(r.geral.taxa, 1);
  assert.equal(r.acoes.conferidasPorInteiro, 1);
  assert.equal(r.divergentes[0].campoId, 'campus');

  const desempate = [{ codigo: 'EV001-2025', campoId: 'campus', confere: 'N', valorCorreto: 'Castanhal' }];
  const r2 = calcular({ avaliadoraA: A, avaliadoraB: B, desempate });
  assert.equal(r2.geral.pendentes, 0);
  assert.equal(r2.geral.erros, 1);
  assert.equal(r2.erros[0].valorCorreto, 'Castanhal');
});

test('linha sem resposta de uma das duas não entra na conta', () => {
  const { A, B } = planilhas();
  acha(B, 'EV001-2025', 'ods').confere = '';
  const r = calcular({ avaliadoraA: A, avaliadoraB: B });
  assert.equal(r.geral.semResposta, 1);
  assert.equal(r.geral.conferidos, 19);
  assert.equal(r.concordancia.comparados, 19);
});

test('o resultado público não leva código de ação nem valor de campo', () => {
  const { A, B } = planilhas();
  acha(A, 'EV002-2025', 'titulo').confere = 'N';
  acha(B, 'EV002-2025', 'titulo').confere = 'N';
  const pub = resultadoPublico(calcular({ avaliadoraA: A, avaliadoraB: B }), { rodada: '2026-12', conferidoEm: '2026-12-20', semente: 2026 });
  const txt = JSON.stringify(pub);
  assert.ok(!/EV00\d-2025/.test(txt));
  assert.ok(!txt.includes('Feira') && !txt.includes('Mostra'));
  assert.equal(pub.declaracoes.gabaritoCompleto, true);
  assert.equal(pub.declaracoes.criterios.length, CAMPOS.length);
  assert.equal(pub.geral.erros, 1);
  assert.equal(pub.porCampo.length, CAMPOS.length);
});

test('alfa de Krippendorff: 1 quando concordam em tudo, menor quando discordam, nulo sem variação', () => {
  const { alfa } = require('../src/historico/validacao-amostra');
  assert.equal(alfa([['S', 'S'], ['N', 'N'], ['S', 'S']]), 1);
  // 4 campos, 1 discordância, 5 "S" e 3 "N" em 8 marcações: 1 − 0,25 ÷ (30/56).
  assert.ok(Math.abs(alfa([['S', 'S'], ['S', 'S'], ['N', 'N'], ['S', 'N']]) - (1 - 0.25 / (30 / 56))) < 1e-12);
  assert.equal(alfa([['S', 'S'], ['S', 'S']]), null);
  assert.equal(alfa([]), null);
});

test('F1: valor trocado pesa na precisão e na revocação; vazio dos dois lados não entra', () => {
  const { desempenho } = require('../src/historico/validacao-amostra');
  const d = desempenho([
    { final: 'S', valorPublicado: 'Belém' },                               // certo
    { final: 'S', valorPublicado: 'Belém' },                               // certo
    { final: 'S', valorPublicado: '(vazio)' },                             // vazio dos dois lados: fora
    { final: 'N', valorPublicado: 'Belém', valorCorreto: 'Castanhal' },    // trocado: sobra e falta
    { final: 'N', valorPublicado: 'Belém', valorCorreto: '(vazio)' },      // sobra
    { final: 'N', valorPublicado: '(vazio)', valorCorreto: 'Castanhal' },  // falta
    { final: null, valorPublicado: 'Belém' },                              // sem decisão: fora
  ]);
  assert.deepEqual([d.certos, d.sobras, d.faltas], [2, 2, 2]);
  assert.equal(d.precisao, 0.5);
  assert.equal(d.revocacao, 0.5);
  assert.equal(d.f1, 0.5);
  assert.equal(desempenho([{ final: 'S', valorPublicado: 'x' }]).f1, 1);
});

test('a conta devolve alfa, F1 e o número de campos desempatados, e isso vai a público', () => {
  const { calcular, resultadoPublico } = require('../src/historico/validacao-amostra');
  const l = (cod, confere, valorCorreto = '') => ({ codigo: cod, campoId: 'titulo', campo: 'Título', valorPublicado: 'x', confere, valorCorreto });
  const r = calcular({
    avaliadoraA: [l('EV001-2025', 'S'), l('EV002-2025', 'S'), l('EV003-2025', 'N', 'y')],
    avaliadoraB: [l('EV001-2025', 'S'), l('EV002-2025', 'N', 'y'), l('EV003-2025', 'N', 'y')],
    desempate: [l('EV002-2025', 'S')],
  });
  assert.equal(r.geral.desempatados, 1);
  assert.ok(r.concordancia.alfa < 1);
  assert.deepEqual([r.desempenho.certos, r.desempenho.sobras, r.desempenho.faltas], [2, 1, 1]);
  const pub = resultadoPublico(r, { rodada: 'teste' });
  assert.equal(pub.geral.desempatados, 1);
  assert.equal(pub.desempenho.f1, r.desempenho.f1);
});
