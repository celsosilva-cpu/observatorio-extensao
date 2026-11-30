// A fila de detalhamento: o contador de tentativas tem de ser o do banco.

const test = require('node:test');
const assert = require('node:assert/strict');

const storage = require('../src/historico/storage');
const { bancoDeMentira } = require('./_banco-de-mentira');

function comBanco(linhas) {
  const banco = bancoDeMentira({ fila_detalhamento: linhas });
  storage.usarCliente(banco);
  return banco;
}
test.afterEach(() => storage.usarCliente(null));

const item = (codigo, extra = {}) => ({ codigo, status: 'pendente', tentativas: 0, ultimo_erro: null, criado_em: '2026-11-01T00:00:00Z', atualizado_em: '2026-11-01T00:00:00Z', ...extra });

test('marcarErro soma ao contador que está no banco, não ao que o chamador acha', async () => {
  // O defeito: a coleta pelo filtro não sabia quantas tentativas a ação tinha e
  // mandava zero — toda falha gravava "1" por cima do que houvesse.
  const banco = comBanco([item('EV001-2025', { status: 'erro', tentativas: 2 })]);

  await storage.marcarErro('EV001-2025', 'não carregou');

  const [linha] = banco.tabela('fila_detalhamento');
  assert.strictEqual(linha.tentativas, 3);
  assert.strictEqual(linha.status, 'erro');
  assert.strictEqual(linha.ultimo_erro, 'não carregou');
});

test('marcarErro ignora um contador passado por quem chama', async () => {
  const banco = comBanco([item('EV001-2025', { tentativas: 2 })]);
  await storage.marcarErro('EV001-2025', 'falhou', 0);
  assert.strictEqual(banco.tabela('fila_detalhamento')[0].tentativas, 3);
});

test('três falhas seguidas tiram a ação da fila de pendentes', async () => {
  const banco = comBanco([item('EV001-2025'), item('EV002-2025')]);

  for (let i = 0; i < 3; i++) await storage.marcarErro('EV001-2025', `falha ${i + 1}`);

  assert.strictEqual(banco.tabela('fila_detalhamento')[0].tentativas, 3);
  const pendentes = await storage.buscarPendentes(100);
  assert.deepStrictEqual(pendentes.map((p) => p.codigo), ['EV002-2025']);
});

test('marcarConcluido encerra o histórico de falhas', async () => {
  const banco = comBanco([item('EV001-2025', { status: 'erro', tentativas: 2, ultimo_erro: 'Timeout' })]);

  await storage.marcarConcluido('EV001-2025');

  const [linha] = banco.tabela('fila_detalhamento');
  assert.strictEqual(linha.status, 'concluido');
  assert.strictEqual(linha.tentativas, 0);
});

test('marcarErro em código que não está na fila não inventa linha', async () => {
  const banco = comBanco([item('EV001-2025')]);
  await storage.marcarErro('EV999-2025', 'não está na fila');
  assert.strictEqual(banco.tabela('fila_detalhamento').length, 1);
  assert.strictEqual(banco.tabela('fila_detalhamento')[0].tentativas, 0);
});
