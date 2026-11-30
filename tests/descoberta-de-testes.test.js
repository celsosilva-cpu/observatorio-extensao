// Nenhum robô pode ser aberto por engano por quem roda os testes.
//
// O `node --test` SEM caminho procura sozinho, no projeto inteiro, arquivos com
// cara de teste — e importar o arquivo já o executa. Até 30/11/2026 cinco
// scripts que abrem o SIGAA de verdade (dois deles gravando no banco de
// produção) chamavam-se `scripts/test-*.js`, exatamente um dos nomes que ele
// procura. Bastava alguém definir `"test": "node --test"` para a armadilha
// armar. Estes testes mantêm a porta fechada:
//
//   1. fora de `tests/`, nenhum arquivo tem nome que o executor reconheça;
//   2. `npm test` aponta para `tests/`;
//   3. sonda que grava no banco exige a intenção dita em voz alta.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');

// Os padrões que o `node --test` procura quando não recebe caminho
// (documentação do Node 22, "Running tests from the command line").
function pareceTesteParaONode(relativo) {
  const partes = relativo.split('/');
  const nome = partes[partes.length - 1];
  if (!/\.(c|m)?js$/.test(nome)) return false;
  if (/\.test\.(c|m)?js$/.test(nome)) return true;
  if (/[-_]test\.(c|m)?js$/.test(nome)) return true;
  if (/^test-/.test(nome)) return true;
  if (/^test\.(c|m)?js$/.test(nome)) return true;
  return partes.slice(0, -1).includes('test');
}

// Anda pelo projeto como o executor anda: não entra em node_modules nem em
// pasta oculta (as que começam com ponto).
function arquivosDoProjeto(dir = RAIZ, relativo = '') {
  const saida = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === 'node_modules' || item.name.startsWith('.')) continue;
    const rel = relativo ? `${relativo}/${item.name}` : item.name;
    if (item.isDirectory()) saida.push(...arquivosDoProjeto(path.join(dir, item.name), rel));
    else saida.push(rel);
  }
  return saida;
}

test('a régua reconhece os nomes que o node --test procura', () => {
  for (const sim of ['scripts/test-relogin.js', 'src/x.test.js', 'a/b-test.mjs', 'a/b_test.cjs', 'test.js', 'lib/test/ajuda.js']) {
    assert.equal(pareceTesteParaONode(sim), true, sim);
  }
  for (const nao of ['scripts/sonda-relogin.js', 'src/contest.js', 'tests/_banco-de-mentira.js', 'scripts/testar.md', 'src/latest-coleta.js']) {
    assert.equal(pareceTesteParaONode(nao), false, nao);
  }
});

test('fora de tests/, nenhum arquivo tem nome de teste', () => {
  const intrusos = arquivosDoProjeto()
    .filter((rel) => !rel.startsWith('tests/'))
    .filter(pareceTesteParaONode);
  assert.deepEqual(intrusos, [],
    'estes arquivos seriam executados por um `node --test` sem caminho — renomeie (sonda-*.js) ou mova para tests/');
});

test('npm test roda só a pasta tests/', () => {
  const pacote = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
  const comando = (pacote.scripts || {}).test || '';
  assert.match(comando, /node --test\s+\S*tests\//, 'o script "test" precisa dizer a pasta');
});

test('sonda que grava no banco só roda com a intenção declarada', () => {
  const pasta = path.join(RAIZ, 'scripts');
  const escreve = /\.(insert|upsert|update|delete)\(|\b(atualizarDetalhes|upsertAcao|upsertAcoes|upsertBiAcao|marcarErro|marcarConcluido|gravarEquipe|gravarContagens)\(/;
  const sondas = fs.readdirSync(pasta).filter((n) => /^sonda-.*\.js$/.test(n));
  assert.ok(sondas.length > 0, 'esperava encontrar sondas em scripts/');
  for (const nome of sondas) {
    const texto = fs.readFileSync(path.join(pasta, nome), 'utf8');
    if (!escreve.test(texto)) continue;
    const trava = texto.indexOf('EU_SEI_QUE_ESCREVE_EM_PRODUCAO');
    const primeiroRequire = texto.search(/^\s*(const|let|var)?[^\n/]*\brequire\(/m);
    assert.ok(trava >= 0, `${nome} grava no banco e não tem a trava`);
    assert.ok(primeiroRequire < 0 || trava < primeiroRequire, `${nome}: a trava precisa vir antes de qualquer require`);
  }
});
