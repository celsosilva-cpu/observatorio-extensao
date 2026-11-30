// O mês de início de uma ação não pode depender do fuso horário de quem gera.

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const { mesDoInicio } = require('../src/historico/mes-do-inicio');

test('o dia 1º fica no próprio mês, e não no anterior', () => {
  assert.equal(mesDoInicio('2025-09-01', 2025), 8);   // setembro
  assert.equal(mesDoInicio('2025-01-01', 2025), 0);   // janeiro, não dezembro
  assert.equal(mesDoInicio('2025-12-31', 2025), 11);
  assert.equal(mesDoInicio('2024-10-15', 2024), 9);
});

test('início fora do ano de cadastro não entra na curva mensal', () => {
  assert.equal(mesDoInicio('2024-12-15', 2025), null);
  assert.equal(mesDoInicio('2026-01-01', 2025), null);
});

test('sem data, ou com data que não se entende, não há mês', () => {
  for (const ruim of [null, undefined, '', '01/09/2025', '2025-13-01', '2025-00-10', 'ontem']) {
    assert.equal(mesDoInicio(ruim, 2025), null, String(ruim));
  }
  assert.equal(mesDoInicio('2025-09-01T00:00:00+00:00', 2025), 8, 'data com hora também é lida pelo texto');
});

test('dá o mesmo resultado em Belém, no horário universal e no Japão', () => {
  const modulo = path.join(__dirname, '..', 'src', 'historico', 'mes-do-inicio.js');
  const codigo = `const {mesDoInicio}=require(${JSON.stringify(modulo)});process.stdout.write([mesDoInicio('2025-09-01',2025),mesDoInicio('2025-01-01',2025),mesDoInicio('2025-12-31',2025)].join(','))`;
  for (const TZ of ['America/Belem', 'UTC', 'Asia/Tokyo']) {
    const saida = execFileSync(process.execPath, ['-e', codigo], { env: { ...process.env, TZ } }).toString();
    assert.equal(saida, '8,0,11', TZ);
  }
});
