// Código provisório ("PSxxx-2024") não é trabalho por fazer nem erro de coleta:
// sai dos contadores da fila e fica fora da coleta, sem virar "erro".
//
// O robô é trocado por um que estoura: se algum caso daqui tentar logar no
// SIGAA, o teste falha em vez de abrir um navegador. O banco é um dublê.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const loginId = require.resolve(path.join(__dirname, '..', 'src', 'automation', 'login.js'));
require.cache[loginId] = {
  id: loginId, filename: loginId, loaded: true,
  exports: { login: async () => { throw new Error('o teste tentou logar no SIGAA'); } },
};

const storage = require('../src/historico/storage');
const detalhamento = require('../src/historico/detalhamento');
const { separarProvisorios } = require('../src/historico/fila-resumo');
const { bancoDeMentira } = require('./_banco-de-mentira');

test.afterEach(() => storage.usarCliente(null));

const item = (codigo, status, extra = {}) => ({
  codigo, status, tentativas: 0, ultimo_erro: null,
  criado_em: '2026-11-01T00:00:00Z', atualizado_em: '2026-11-01T00:00:00Z', ...extra,
});

test('separarProvisorios tira os provisórios de "pendente" e "erro"', () => {
  const r = separarProvisorios(
    { pendente: 1, processando: 0, concluido: 3711, erro: 4 },
    [
      { codigo: 'PSxxx-2024', status: 'pendente' },
      { codigo: 'CRxxx-2024', status: 'erro' }, { codigo: 'EVxxx-2024', status: 'erro' },
      { codigo: 'PDxxx-2021', status: 'erro' }, { codigo: 'PDxxx-2024', status: 'erro' },
    ],
  );
  // o retrato de 30/11/2026: os cinco fora de "concluído" eram todos provisórios
  assert.deepStrictEqual(r, { pendente: 0, processando: 0, concluido: 3711, erro: 0, aguardandoNumero: 5 });
});

test('separarProvisorios só mexe em quem a regra reconhece como provisório', () => {
  const r = separarProvisorios(
    { pendente: 2, processando: 0, concluido: 0, erro: 1 },
    [
      { codigo: 'EV0xx1-2025', status: 'pendente' },     // tem "xx", mas não é provisório
      { codigo: 'PSxxx-2024', status: 'concluido' },      // concluído não conta
      { codigo: 'EVxxx-2024', status: 'erro' },
    ],
  );
  assert.deepStrictEqual(r, { pendente: 2, processando: 0, concluido: 0, erro: 0, aguardandoNumero: 1 });
});

test('contarFila separa provisórios e diz desde quando a fila de verdade espera', async () => {
  storage.usarCliente(bancoDeMentira({
    fila_detalhamento: [
      item('EV001-2025', 'concluido'), item('EV002-2025', 'concluido'), item('EV003-2025', 'concluido'),
      item('EV010-2025', 'pendente', { atualizado_em: '2026-11-20T10:00:00Z' }),
      item('EV011-2025', 'erro', { tentativas: 1, atualizado_em: '2026-11-10T10:00:00Z' }),
      item('PSxxx-2024', 'pendente', { atualizado_em: '2026-11-04T10:00:00Z' }),
      item('EVxxx-2024', 'erro', { tentativas: 3 }),
      item('CRxxx-2024', 'erro', { tentativas: 3 }),
    ],
  }));

  const fila = await storage.contarFila();

  assert.deepStrictEqual(fila, {
    pendente: 1, processando: 0, concluido: 3, erro: 1,
    aguardandoNumero: 3,
    // a mais antiga das que esperam de verdade — o provisório de 04/11 não conta
    paradaDesde: '2026-11-10T10:00:00Z',
  });
});

test('contarFila com tudo concluído não acusa nada parado', async () => {
  storage.usarCliente(bancoDeMentira({ fila_detalhamento: [item('EV001-2025', 'concluido')] }));
  const fila = await storage.contarFila();
  assert.deepStrictEqual(fila, { pendente: 0, processando: 0, concluido: 1, erro: 0, aguardandoNumero: 0, paradaDesde: null });
});

test('a coleta pela fila deixa o provisório de fora, sem logar e sem marcar erro', async () => {
  const banco = bancoDeMentira({ fila_detalhamento: [item('PSxxx-2024', 'pendente')] });
  storage.usarCliente(banco);

  const r = await detalhamento.executar({});

  assert.deepStrictEqual(r, { total: 0, erros: 0 });
  const [linha] = banco.tabela('fila_detalhamento');
  assert.strictEqual(linha.status, 'pendente');
  assert.strictEqual(linha.tentativas, 0);
});

test('a coleta pelo filtro também deixa os provisórios de fora', async () => {
  storage.usarCliente(bancoDeMentira({ fila_detalhamento: [] }));
  const r = await detalhamento.executar({ codigos: ['EVxxx-2024', 'CRxxx-2024'] });
  assert.deepStrictEqual(r, { total: 0, erros: 0 });
});
