// A busca pelas pessoas sem curso precisa ser RETOMÁVEL: são ~1.000 listas, e
// uma corrida de horas que recomeça do zero a cada vez nunca chega ao fim.
//
// O risco de acumular é perder o que já se tinha: reescrever o arquivo com só
// os achados da rodada nova apaga os da rodada anterior. Por isso a junção é
// uma função com teste.

const test = require('node:test');
const assert = require('node:assert/strict');

const { juntarAchados, listasJaLidas, ordemDeBusca, ehSessaoMorta, deveSalvar } = require('../src/historico/participantes/achados-sem-curso');

const a1 = { acao: 'EV055-2021', cpf: '11111111111', nome: 'A' };
const a2 = { acao: 'CR008-2023', cpf: '22222222222', nome: 'B' };
const a3 = { acao: 'CR003-2021', cpf: '33333333333', nome: 'C' };

test('junta sem perder o que já havia', () => {
  const r = juntarAchados([a1, a2], [a3]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.cpf).sort(), ['11111111111', '22222222222', '33333333333']);
});

test('a mesma pessoa não entra duas vezes', () => {
  const r = juntarAchados([a1, a2], [a1, a3]);
  assert.equal(r.length, 3, 'a1 estava nos dois lados');
});

test('sem achados novos, nada se perde', () => {
  assert.equal(juntarAchados([a1, a2], []).length, 2);
  assert.equal(juntarAchados([a1, a2], null).length, 2);
});

test('primeira rodada: não havia nada antes', () => {
  assert.equal(juntarAchados(null, [a1]).length, 1);
  assert.equal(juntarAchados([], []).length, 0);
});

// As listas já lidas também precisam ser lembradas, senão a retomada relê as
// mesmas 80 e nunca alcança as menores, onde estão os que faltam.
test('as listas lidas se somam, sem repetir', () => {
  assert.deepEqual(listasJaLidas(['EV1-2021', 'CR2-2022'], ['CR2-2022', 'EV3-2023']).sort(),
    ['CR2-2022', 'EV1-2021', 'EV3-2023']);
});

test('retomada sem histórico começa do zero', () => {
  assert.deepEqual(listasJaLidas(null, ['EV1-2021']), ['EV1-2021']);
  assert.deepEqual(listasJaLidas(undefined, undefined), []);
});

// A ORDEM MUDA O TEMPO. Medido em 02/12/2026, sobre os 12 primeiros achados:
// curso rendeu 19,4 por mil listas e evento 3,4 — curso é 5,6x mais denso.
// Faz sentido: aluno especial cursa uma DISCIPLINA, e curso de extensão se
// parece com disciplina (inscrição, carga horária) muito mais que evento.
// Varrer os 412 cursos leva ~55 min; varrer as 1.572 leva ~3h30.
test('curso vem antes de evento', () => {
  const fila = ordemDeBusca([
    { codigo: 'EV100-2024', part_total: 900 },
    { codigo: 'CR001-2024', part_total: 10 },
  ]);
  assert.deepEqual(fila.map((a) => a.codigo), ['CR001-2024', 'EV100-2024'],
    'o curso pequeno ainda assim vem antes do evento grande');
});

test('dentro do mesmo tipo, a lista maior vem antes', () => {
  const fila = ordemDeBusca([
    { codigo: 'CR001-2024', part_total: 10 },
    { codigo: 'CR002-2024', part_total: 500 },
  ]);
  assert.deepEqual(fila.map((a) => a.codigo), ['CR002-2024', 'CR001-2024']);
});

test('tipo desconhecido vai para o fim, sem quebrar', () => {
  const fila = ordemDeBusca([
    { codigo: 'XX001-2024', part_total: 999 },
    { codigo: 'EV001-2024', part_total: 1 },
    { codigo: 'CR001-2024', part_total: 1 },
  ]);
  assert.deepEqual(fila.map((a) => a.codigo), ['CR001-2024', 'EV001-2024', 'XX001-2024']);
});

test('lista vazia ou ausente não quebra', () => {
  assert.deepEqual(ordemDeBusca([]), []);
  assert.deepEqual(ordemDeBusca(null), []);
});

test('a ordem não perde nem duplica ação', () => {
  const entrada = [
    { codigo: 'EV1-2021', part_total: 5 }, { codigo: 'CR1-2021', part_total: 7 },
    { codigo: 'EV2-2022', part_total: 3 }, { codigo: 'CR2-2022', part_total: 9 },
  ];
  const fila = ordemDeBusca(entrada);
  assert.equal(fila.length, entrada.length);
  assert.deepEqual(fila.map((a) => a.codigo).sort(), entrada.map((a) => a.codigo).sort());
});

// DUAS FALHAS REAIS, de 02/12/2026. A busca rodou 5h10 e não entregou nada:
//   · o navegador morreu no meio e o programa ficou pendurado esperando uma
//     resposta que nunca vinha, segurando a trava do SIGAA à toa;
//   · como só gravava no fim, interromper significava perder tudo.
// As duas viraram regra testada, porque repetir a corrida sem consertá-las
// seria repetir o mesmo erro por mais cinco horas.

test('reconhece a queda do navegador pelo texto do erro', () => {
  for (const m of [
    'Target page, context or browser has been closed',
    'Protocol error (Runtime.callFunctionOn): Target closed',
    'browserContext.newPage: Browser closed',
    'Execution context was destroyed',
  ]) assert.equal(ehSessaoMorta(m), true, m);
});

test('erro comum de página não é queda de navegador', () => {
  for (const m of ['Timeout 15000ms exceeded', 'locator.click: element not visible', '']) {
    assert.equal(ehSessaoMorta(m), false, m);
  }
  assert.equal(ehSessaoMorta(null), false);
});

test('grava sempre que acha alguém', () => {
  assert.equal(deveSalvar(7, true, 25), true, 'achou: grava na hora, qualquer que seja a contagem');
});

test('sem achar, grava de tempos em tempos', () => {
  assert.equal(deveSalvar(25, false, 25), true);
  assert.equal(deveSalvar(50, false, 25), true);
  assert.equal(deveSalvar(24, false, 25), false);
  assert.equal(deveSalvar(0, false, 25), false, 'no começo não há o que gravar');
});
