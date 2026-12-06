// O despertador da agenda (src/agenda/diaria.js).
//
// Nada aqui espera de verdade: os testes mandam um instante fixo e leem a
// conta. O que está sendo protegido é a hora de BELÉM — o servidor vive no
// horário universal, e já houve neste projeto 334 ações no mês errado por
// causa disso.

const test = require('node:test');
const assert = require('node:assert');
const { emBelem, msAteAHora, perdeuOHorario, ligar } = require('../src/agenda/diaria');

const H = 3600 * 1000;

test('a hora de Belém é a universal menos três', () => {
  assert.deepStrictEqual(emBelem(new Date('2026-12-03T11:00:00Z')), { dia: '2026-12-03', hora: 8, minuto: 0 });
  // 1h universal de 4 de dezembro ainda é 22h de 3 de dezembro em Belém: o dia
  // precisa voltar, senão a agenda do dia 3 seria carimbada como do dia 4.
  assert.deepStrictEqual(emBelem(new Date('2026-12-04T01:30:00Z')), { dia: '2026-12-03', hora: 22, minuto: 30 });
  assert.deepStrictEqual(emBelem(new Date('2027-01-01T02:00:00Z')), { dia: '2026-12-31', hora: 23, minuto: 0 });
});

test('o despertador aponta para as 8h de Belém, não para as 8h do servidor', () => {
  // 11h universais SÃO as 8h de Belém: falta um dia inteiro.
  assert.strictEqual(msAteAHora(8, new Date('2026-12-03T11:00:00Z')), 24 * H);
  // 9h universais: faltam duas horas.
  assert.strictEqual(msAteAHora(8, new Date('2026-12-03T09:00:00Z')), 2 * H);
  // 8h universais (5h de Belém): faltam três horas — e não zero, que é o erro
  // que apareceria se alguém usasse a hora da máquina.
  assert.strictEqual(msAteAHora(8, new Date('2026-12-03T08:00:00Z')), 3 * H);
  // 23h universais (20h de Belém): faltam doze.
  assert.strictEqual(msAteAHora(8, new Date('2026-12-03T23:00:00Z')), 12 * H);
});

test('subiu depois da hora: recupera o dia perdido, e só uma vez', () => {
  const agora = new Date('2026-12-03T14:00:00Z');   // 11h de Belém
  assert.strictEqual(perdeuOHorario({ ultimoDia: '2026-12-02', agora }), true);
  assert.strictEqual(perdeuOHorario({ ultimoDia: null, agora }), true, 'nunca varrida também é horário perdido');
  assert.strictEqual(perdeuOHorario({ ultimoDia: '2026-12-03', agora }), false, 'já varreu hoje');
  // Antes das 8h de Belém não há horário perdido: o do dia ainda vai chegar.
  assert.strictEqual(perdeuOHorario({ ultimoDia: '2026-12-02', agora: new Date('2026-12-03T09:00:00Z') }), false);
});

test('ligar() não roda nada na hora de ligar, e diz quando é a próxima', () => {
  let rodou = 0;
  const d = ligar({ rodar: async () => { rodou += 1; }, log: { log() {}, error() {} }, carenciaMs: 10 ** 9 });
  try {
    assert.strictEqual(rodou, 0, 'ligar o despertador não dispara a passada');
    assert.match(d.proxima, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(Date.parse(d.proxima) > Date.now());
  } finally { d.parar(); }
});

test('uma passada que explode não derruba o serviço nem o dia seguinte', async () => {
  const erros = [];
  const d = ligar({
    rodar: async () => { throw new Error('o SIGAA caiu'); },
    ultimoDia: async () => '2000-01-01',
    // hora 0: a meia-noite de Belém já passou a qualquer hora do dia, então a
    // recuperação dispara aqui sem o teste depender do relógio de quem roda.
    hora: 0,
    log: { log() {}, error: (m) => erros.push(m) },
    carenciaMs: 1,
  });
  try {
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(erros.some((m) => /o SIGAA caiu/.test(m)), `o erro foi para o log: ${erros.join(' | ')}`);
    assert.ok(d.proxima, 'o despertador de amanhã continua armado');
  } finally { d.parar(); }
});

// 04 e 05/12/2026: dois dias sem agenda nova e nenhuma linha na área restrita.
// Dia não cumprido tem que virar aviso, com a etapa em que parou.
test('a passada que falha é anotada, com a etapa', async () => {
  const falhas = [];
  const erro = new Error('o portal não respondeu');
  erro.etapa = 'leitura do SIGAA';
  const d = ligar({
    rodar: async () => { throw erro; },
    ultimoDia: async () => '2000-01-01',
    hora: 0,
    log: { log() {}, error() {} },
    carenciaMs: 1,
    aoFalhar: async (f) => { falhas.push(f); },
  });
  try {
    await new Promise((r) => setTimeout(r, 40));
    assert.strictEqual(falhas.length, 1);
    assert.strictEqual(falhas[0].etapa, 'leitura do SIGAA');
    assert.match(falhas[0].erro, /não respondeu/);
    assert.match(falhas[0].motivo, /recuperando/);
  } finally { d.parar(); }
});

test('não saber da última passada também é anotado, e um aviso que falha não derruba nada', async () => {
  const falhas = [];
  const erros = [];
  const d = ligar({
    rodar: async () => {},
    ultimoDia: async () => { throw new Error('fetch failed'); },
    log: { log() {}, error: (m) => erros.push(m) },
    carenciaMs: 1,
    aoFalhar: async (f) => { falhas.push(f); throw new Error('banco fora'); },
  });
  try {
    await new Promise((r) => setTimeout(r, 40));
    assert.deepStrictEqual(falhas.map((f) => f.etapa), ['consulta ao banco']);
    assert.ok(erros.some((m) => /não deu para anotar a falha: banco fora/.test(m)));
    assert.ok(d.proxima, 'o despertador continua armado');
  } finally { d.parar(); }
});

test('passada que passa do tempo é anotada, e continua dona da vez', async () => {
  const falhas = [];
  let solta;
  const d = ligar({
    rodar: () => new Promise((r) => { solta = r; }),
    ultimoDia: async () => '2000-01-01',
    hora: 0,
    log: { log() {}, error() {} },
    carenciaMs: 1,
    limiteMs: 10,
    aoFalhar: async (f) => { falhas.push(f); },
  });
  try {
    await new Promise((r) => setTimeout(r, 50));
    assert.deepStrictEqual(falhas.map((f) => f.etapa), ['tempo']);
    assert.ok(d.rodando, 'a passada lenta continua dona da vez');
  } finally { if (solta) solta(); d.parar(); }
});

test('a passada marca a etapa: leitura ou publicação', async () => {
  const { passar, anotarFalha } = require('../src/agenda/passada');
  const registros = [];
  const registrar = async (r) => { registros.push(r); };
  const log = { log() {}, error() {} };

  await assert.rejects(
    passar('teste', { coletar: async () => { throw new Error('caiu'); }, registrar, log, publicador: {} }),
    (e) => e.etapa === 'leitura do SIGAA',
  );
  const resumo = { hoje: '2026-12-06', abertas: 3 };
  await assert.rejects(
    passar('teste', { coletar: async () => resumo, registrar, log, publicador: { publicar: async () => { throw new Error('git'); } } }),
    (e) => e.etapa === 'publicação do site',
  );

  await anotarFalha({ motivo: 'm', etapa: 'tempo', erro: 'x'.repeat(500) }, { registrar });
  const ultima = registros[registros.length - 1];
  assert.strictEqual(ultima.acao, 'agenda.falhou');
  assert.strictEqual(ultima.usuario, null, 'foi o servidor, não uma pessoa');
  assert.strictEqual(ultima.detalhes.erro.length, 300, 'o erro vai cortado');
});

test('ligar() exige a passada', () => {
  assert.throws(() => ligar({}), /precisa de/);
});
