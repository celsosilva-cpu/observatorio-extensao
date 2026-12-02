// Gravar a lista nominal de uma ação em acao_pessoa.
//
// A gravação é idempotente: apaga as linhas daquele código e grava as novas,
// para que a recoleta substitua em vez de duplicar. Isso está certo quando há
// o que gravar.
//
// O perigo está no vazio. Até 01/12/2026, lista vazia apagava a lista anterior
// e não inseria nada — a ação ficava sem ninguém. E lista vazia quase nunca
// significa "a equipe foi dissolvida": significa que o robô não achou a tela,
// ou que a página veio incompleta. Toda ação tem ao menos quem a coordena.
//
// É o mesmo padrão que zerou 36 ações no coletor de participantes: resultado
// vazio aceito como se fosse resposta.

const test = require('node:test');
const assert = require('node:assert/strict');

const { gravarEquipe } = require('../src/historico/participantes/gravar-equipe');

// Banco de mentira: guarda as linhas por código e anota o que foi chamado.
function bancoFalso(inicial = {}) {
  const tabela = { ...inicial };
  const chamadas = [];
  return {
    tabela,
    chamadas,
    from() {
      return {
        delete() {
          return { eq(_, codigo) { chamadas.push('delete:' + codigo); delete tabela[codigo]; return Promise.resolve({ error: null }); } };
        },
        insert(linhas) {
          chamadas.push('insert:' + linhas.length);
          const cod = linhas[0].codigo;
          tabela[cod] = (tabela[cod] || []).concat(linhas);
          return Promise.resolve({ error: null });
        },
      };
    },
  };
}

const pessoa = (nome, lista = 'membros') => ({ nome, lista, categoria: 'docente' });

test('com gente na lista: apaga o que havia e grava o novo', async () => {
  const b = bancoFalso({ 'EV001-2025': [{ nome: 'antigo' }] });
  const r = await gravarEquipe(b, 'EV001-2025', [pessoa('Fulana'), pessoa('Beltrano', 'publico')]);
  assert.equal(r.gravadas, 2);
  assert.deepEqual(b.chamadas, ['delete:EV001-2025', 'insert:2']);
  assert.equal(b.tabela['EV001-2025'].length, 2);
});

test('lista vazia NÃO apaga o que já estava gravado', async () => {
  const b = bancoFalso({ 'EV002-2025': [{ nome: 'coletado antes' }] });
  const r = await gravarEquipe(b, 'EV002-2025', []);
  assert.equal(r.gravadas, 0);
  assert.equal(r.preservado, true, 'precisa dizer que não mexeu');
  assert.deepEqual(b.chamadas, [], 'nem delete, nem insert');
  assert.equal(b.tabela['EV002-2025'].length, 1, 'a lista anterior continua lá');
});

test('lista vazia em ação que nunca teve lista: não quebra e não inventa', async () => {
  const b = bancoFalso();
  const r = await gravarEquipe(b, 'EV003-2025', []);
  assert.equal(r.gravadas, 0);
  assert.deepEqual(b.chamadas, []);
});

test('a ordem é por lista, para duas pessoas de mesmo nome continuarem duas', async () => {
  const b = bancoFalso();
  await gravarEquipe(b, 'EV004-2025', [pessoa('Maria'), pessoa('Maria'), pessoa('João', 'publico')]);
  const linhas = b.tabela['EV004-2025'];
  assert.deepEqual(linhas.filter((l) => l.lista === 'membros').map((l) => l.ordem), [0, 1]);
  assert.deepEqual(linhas.filter((l) => l.lista === 'publico').map((l) => l.ordem), [0]);
});

test('código vazio é erro, não gravação silenciosa', async () => {
  await assert.rejects(() => gravarEquipe(bancoFalso(), '', [pessoa('X')]), /código vazio/);
});
