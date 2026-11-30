// Quando a transformação para o BI falha, o motivo precisa ficar escrito no
// registro do servidor. Até 30/11/2026 a falha era engolida: a execução ficava
// marcada "erro" e não sobrava uma linha dizendo por quê.
//
// Robô, banco, trava e publicação são dublês: nada sai da máquina.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const raiz = path.join(__dirname, '..', 'src');
function trocar(caminhoRelativo, exportado) {
  const id = require.resolve(path.join(raiz, caminhoRelativo));
  require.cache[id] = { id, filename: id, loaded: true, exports: exportado };
}

const cena = { falha: null, finalizadas: [], publicacoes: [] };

trocar('historico/descoberta.js', {});
trocar('historico/detalhamento.js', {});
trocar('historico/bi-transform.js', {
  executar: async () => { if (cena.falha) throw new Error(cena.falha); return { total: 7 }; },
});
trocar('historico/storage.js', {
  criarExecucao: async () => 42,
  finalizarExecucao: async (id, status, totais) => { cena.finalizadas.push([id, status, totais]); },
});
trocar('automation/trava-sigaa.js', { adquirir: async () => ({ ok: true }), liberar: async () => {} });
trocar('publicacao/automatica.js', { depoisDaColeta: async ({ motivo }) => { cena.publicacoes.push(motivo); } });

const orquestrador = require('../src/historico/orquestrador');

// O pedido responde na hora e o trabalho segue por conta própria: espera acabar,
// guardando o que for escrito no registro de erros enquanto isso.
async function rodar(falha) {
  cena.falha = falha; cena.finalizadas = []; cena.publicacoes = [];
  const erros = [];
  const original = console.error;
  console.error = (...partes) => { erros.push(partes.join(' ')); };
  try {
    await orquestrador.executarBITransform();
    for (let i = 0; i < 200 && orquestrador.estaRodando(); i++) await new Promise((r) => setImmediate(r));
  } finally { console.error = original; }
  assert.equal(orquestrador.estaRodando(), false, 'a execução precisa terminar');
  return erros;
}

test('transformação que falha: o motivo fica no registro do servidor', async () => {
  const erros = await rodar('conexão com o banco recusada');
  assert.deepEqual(cena.finalizadas, [[42, 'erro', {}]]);
  assert.deepEqual(cena.publicacoes, [], 'com falha, o site não é publicado');
  assert.equal(erros.length, 1, 'esperava uma linha de erro no registro');
  assert.match(erros[0], /BI transform/);
  assert.match(erros[0], /conexão com o banco recusada/);
});

test('transformação que dá certo: conclui, publica e não registra erro', async () => {
  const erros = await rodar(null);
  assert.deepEqual(cena.finalizadas, [[42, 'concluido', { total_detalhados: 7 }]]);
  assert.deepEqual(cena.publicacoes, ['bi transform']);
  assert.deepEqual(erros, []);
});
