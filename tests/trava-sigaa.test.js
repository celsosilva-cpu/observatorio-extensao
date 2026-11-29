// Trava compartilhada do SIGAA (src/automation/trava-sigaa.js).
//
// O banco é trocado por um dublê: aqui se testa a LÓGICA do lado do robô —
// contagem de reentradas, espera, falha aberta e ordem das chamadas. A parte
// atômica (dois processos disputando a mesma linha) é do Postgres e fica em
// sql/migration-006-trava-sigaa.sql.

const test = require('node:test');
const assert = require('node:assert');
const { criarTrava } = require('../src/automation/trava-sigaa');

// Banco de mentira com a mesma regra da função SQL: a chave é de quem pegou
// primeiro; o mesmo dono pode renovar; os outros ficam de fora.
function bancoFalso() {
  const estado = { dono: null, descricao: null };
  const chamadas = [];
  async function rpc(funcao, corpo) {
    chamadas.push(`${funcao}:${corpo?.p_dono ?? ''}`);
    if (funcao === 'adquirir_trava_sigaa') {
      if (estado.dono === null || estado.dono === corpo.p_dono) {
        estado.dono = corpo.p_dono;
        estado.descricao = corpo.p_descricao;
      }
      return {
        adquirida: estado.dono === corpo.p_dono,
        dono: estado.dono,
        descricao: estado.descricao,
        adquirida_em: '2026-11-28T12:00:00Z',
      };
    }
    if (funcao === 'liberar_trava_sigaa') {
      if (estado.dono !== corpo.p_dono) return false;
      estado.dono = null;
      estado.descricao = null;
      return true;
    }
    throw new Error(`função inesperada: ${funcao}`);
  }
  return { rpc, estado, chamadas };
}

// Relógio de mentira: "dormir" só adianta o ponteiro, o teste não espera nada.
function relogioFalso() {
  let t = 0;
  return { agora: () => t, dormir: async (ms) => { t += ms; } };
}

const silencio = { log() {}, warn() {}, error() {} };

function novaTrava(banco, dono, extras = {}) {
  return criarTrava({ rpc: banco.rpc, dono, log: silencio, ...relogioFalso(), ...extras });
}

test('pega a chave quando o SIGAA está livre', async () => {
  const banco = bancoFalso();
  const trava = novaTrava(banco, 'robo-a');

  const r = await trava.adquirir('coleta de teste');

  assert.strictEqual(r.ok, true);
  assert.strictEqual(banco.estado.dono, 'robo-a');
  await trava.liberar();
  assert.strictEqual(banco.estado.dono, null);
});

test('quem já tem a chave pode pedir de novo, e só devolve na última saída', async () => {
  // É o caso da coleta longa: o orquestrador pega a chave no começo e o login,
  // lá dentro, pede outra vez a cada renovação de sessão.
  const banco = bancoFalso();
  const trava = novaTrava(banco, 'robo-a');

  await trava.adquirir('coleta');
  await trava.adquirir('login dentro da coleta');
  await trava.liberar();
  assert.strictEqual(banco.estado.dono, 'robo-a', 'a primeira devolução não pode soltar a chave');

  await trava.liberar();
  assert.strictEqual(banco.estado.dono, null);
});

test('devolver sem ter pegado não faz nada', async () => {
  const banco = bancoFalso();
  const trava = novaTrava(banco, 'robo-a');

  await trava.liberar();

  assert.deepStrictEqual(banco.chamadas, []);
});

test('com o SIGAA ocupado e sem tempo de espera, recusa e diz quem está lá', async () => {
  const banco = bancoFalso();
  await novaTrava(banco, 'robo-a').adquirir('coleta do Observatório');

  const r = await novaTrava(banco, 'robo-b').adquirir('robo de propostas', { esperarMs: 0 });

  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.ocupadaPor, 'coleta do Observatório');
  assert.strictEqual(banco.estado.dono, 'robo-a', 'quem estava continua com a chave');
});

test('com o SIGAA ocupado, espera — e entra assim que o outro sai', async () => {
  const banco = bancoFalso();
  const a = novaTrava(banco, 'robo-a');
  await a.adquirir('robo de propostas');

  // O robô A sai durante a segunda espera do robô B.
  const relogio = relogioFalso();
  let esperas = 0;
  const dormir = async (ms) => {
    await relogio.dormir(ms);
    if (++esperas === 2) await a.liberar();
  };
  const b = criarTrava({ rpc: banco.rpc, dono: 'robo-b', log: silencio, agora: relogio.agora, dormir });

  const r = await b.adquirir('coleta do Observatório', { esperarMs: 10 * 60 * 1000 });

  assert.strictEqual(r.ok, true);
  assert.strictEqual(banco.estado.dono, 'robo-b');
  await b.liberar();
});

test('desiste quando o tempo de espera acaba', async () => {
  const banco = bancoFalso();
  await novaTrava(banco, 'robo-a').adquirir('coleta longa');

  const r = await novaTrava(banco, 'robo-b').adquirir('robo de propostas', { esperarMs: 60 * 1000 });

  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.ocupadaPor, 'coleta longa');
});

test('se o Supabase estiver fora do ar, o robô segue — mas avisa que foi sem garantia', async () => {
  // O Supabase hiberna. A aprovação de propostas não usa o Supabase para mais
  // nada e não pode parar por causa disso.
  const avisos = [];
  const trava = criarTrava({
    rpc: async () => { throw new Error('fetch failed'); },
    dono: 'robo-a',
    log: { ...silencio, warn: (m) => avisos.push(m) },
    ...relogioFalso(),
  });

  const r = await trava.adquirir('robo de propostas');

  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.semGarantia, true);
  assert.match(avisos.join('\n'), /sem garantia/i);
  await trava.liberar(); // não pode estourar erro
});

test('devolver e pedir em seguida, sem esperar, chega ao banco na ordem certa', async () => {
  // Renovação de sessão: o navegador fecha (devolve a chave, sem ninguém
  // esperar o fim) e o login seguinte já pede de novo. Se o pedido chegasse
  // antes da devolução, a devolução atrasada soltaria a chave recém-pega.
  const banco = bancoFalso();
  const lento = async (funcao, corpo) => {
    // A devolução demora mais que o pedido, para provocar a inversão.
    await new Promise((r) => setTimeout(r, funcao === 'liberar_trava_sigaa' ? 30 : 1));
    return banco.rpc(funcao, corpo);
  };
  const trava = criarTrava({ rpc: lento, dono: 'robo-a', log: silencio, ...relogioFalso() });
  await trava.adquirir('sessão 1');

  const devolvendo = trava.liberar();   // de propósito sem await
  const r = await trava.adquirir('sessão 2');
  await devolvendo;

  assert.strictEqual(r.ok, true);
  assert.strictEqual(banco.estado.dono, 'robo-a', 'a chave tem que terminar com o robô');
  assert.deepStrictEqual(banco.chamadas.slice(-2), [
    'liberar_trava_sigaa:robo-a',
    'adquirir_trava_sigaa:robo-a',
  ]);
  await trava.liberar();
});
