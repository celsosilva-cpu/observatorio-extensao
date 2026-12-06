// A publicação do site pelo servidor, de ponta a ponta — com um GitHub de
// mentira e geradores de mentira, numa pasta temporária. Nada sai da máquina.
//
// O token e a chave aqui são inventados e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { criarPublicador, shaDeBlob, mesmoConteudo, ehSaida, PASTA, GERADORES } = require('../src/publicacao');
const { depoisDaColeta, aPedido } = require('../src/publicacao/automatica');

const quieto = { log() {}, warn() {}, error() {} };
const json = (o) => Buffer.from(JSON.stringify(o) + '\n', 'utf8');
const dados = (n, anos = ['2025'], extra = {}) => ({ geradoEm: 'ontem', anos, acoes: Array.from({ length: n }, (_, i) => ({ cod: `EV${i}` })), ...extra });

// Um repositório de mentira: guarda arquivos, entende as chamadas que o
// publicador faz e anota o que foi gravado.
function repositorioFalso(arquivos) {
  const blobs = new Map();
  const guardar = (conteudo) => { const sha = shaDeBlob(conteudo); blobs.set(sha, conteudo); return sha; };
  const estado = { arvore: new Map(Object.entries(arquivos).map(([k, v]) => [k, guardar(v)])), cabeca: 'c0', commits: [], pedidos: [], recusarProximoPush: false };

  const buscar = async (url, opcoes) => {
    const caminho = url.replace('https://api.github.com/repos/dono/repo/', '');
    const metodo = opcoes.method;
    estado.pedidos.push(`${metodo} ${caminho.split('?')[0]}`);
    assert.equal(opcoes.headers.Authorization, 'Bearer token-de-teste');
    const corpo = opcoes.body ? JSON.parse(opcoes.body) : null;
    const ok = (o) => ({ ok: true, status: 200, json: async () => o });
    if (metodo === 'GET' && caminho === 'git/ref/heads/main') return ok({ object: { sha: estado.cabeca } });
    if (metodo === 'GET' && caminho.startsWith('git/commits/')) return ok({ tree: { sha: 'arvore-' + estado.cabeca } });
    if (metodo === 'GET' && caminho.startsWith('git/trees/')) {
      return ok({ truncated: false, tree: [...estado.arvore].map(([p, sha]) => ({ path: p, type: 'blob', sha })) });
    }
    if (metodo === 'GET' && caminho.startsWith('git/blobs/')) {
      return ok({ content: blobs.get(caminho.slice('git/blobs/'.length)).toString('base64'), encoding: 'base64' });
    }
    if (metodo === 'POST' && caminho === 'git/blobs') return ok({ sha: guardar(Buffer.from(corpo.content, 'base64')) });
    if (metodo === 'POST' && caminho === 'git/trees') { estado.novaArvore = corpo.tree; return ok({ sha: 'arvore-nova' }); }
    if (metodo === 'POST' && caminho === 'git/commits') { estado.novoCommit = corpo; return ok({ sha: 'abcdef1234567890' }); }
    if (metodo === 'PATCH' && caminho === 'git/refs/heads/main') {
      if (estado.recusarProximoPush) { estado.recusarProximoPush = false; return { ok: false, status: 422, json: async () => ({}) }; }
      assert.equal(corpo.force, false, 'nunca força a gravação');
      for (const e of estado.novaArvore) estado.arvore.set(e.path, e.sha);
      estado.cabeca = corpo.sha;
      estado.commits.push({ mensagem: estado.novoCommit.message, autor: estado.novoCommit.author.name, arquivos: estado.novaArvore.map((e) => e.path) });
      return ok({});
    }
    throw new Error(`chamada não prevista: ${metodo} ${caminho}`);
  };
  return { estado, buscar, conteudo: (p) => blobs.get(estado.arvore.get(p)) };
}

// Monta: pasta temporária (o "servidor"), repositório de mentira e um gerador
// de mentira que escreve o que o teste mandar.
function montar({ noRepositorio, noServidor = {}, gera, token = 'token-de-teste', chaveDePerfil = 'chave-de-teste' }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-teste-'));
  const escrever = (relativo, conteudo) => {
    const p = path.join(raiz, PASTA, relativo);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, conteudo);
  };
  for (const [k, v] of Object.entries(noServidor)) escrever(k, v);
  const repo = repositorioFalso(Object.fromEntries(Object.entries(noRepositorio).map(([k, v]) => [`${PASTA}/${k}`, v])));
  const rodadas = [];
  const rodar = async (_raiz, args, ambiente) => {
    rodadas.push({ args: args.join(' '), ambiente });
    if (args[0] === 'scripts/gerar-dados-observatorio.js') await gera({ escrever, ler: (r) => fs.readFileSync(path.join(raiz, PASTA, r)) });
  };
  const publicador = criarPublicador({ token, chaveDePerfil, repo: 'dono/repo', ramo: 'main', raiz, buscar: repo.buscar, rodar, log: quieto,
    agora: () => new Date('2026-11-29T12:00:00Z') });
  return { publicador, repo, rodadas, raiz, limpar: () => fs.rmSync(raiz, { recursive: true, force: true }) };
}

test('sem o token ou sem a chave, fica desligada e diz o que falta — sem tocar em nada', async () => {
  const t = montar({ noRepositorio: {}, gera: async () => {}, token: '', chaveDePerfil: '' });
  try {
    assert.deepEqual(t.publicador.situacao().faltando, ['GITHUB_TOKEN_SITE', 'CPF_HASH_KEY']);
    assert.equal(t.publicador.situacao().chave, null, 'sem chave não há impressão a mostrar');
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, false);
    assert.equal(r.desligada, true);
    assert.match(r.motivoDaRecusa, /GITHUB_TOKEN_SITE e CPF_HASH_KEY/);
    assert.deepEqual(t.repo.estado.pedidos, [], 'nem falou com o GitHub');
    assert.deepEqual(t.rodadas, [], 'nem rodou gerador');
  } finally { t.limpar(); }
});

test('coleta nova: gera, grava UM commit só com o que mudou, e o site passa a ter o dado novo', async () => {
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(100)), 'envolvidos.json': json({ gerado: 'ontem', n: 1 }) },
    noServidor: { 'dados.json': json(dados(100)), 'envolvidos.json': json({ gerado: 'ontem', n: 1 }) },
    gera: async ({ escrever }) => {
      escrever('dados.json', json(dados(103, ['2025'], { geradoEm: 'hoje' })));
      escrever('envolvidos.json', json({ gerado: 'hoje', n: 1 }));   // só o carimbo mudou
    },
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'coleta completa', mensagem: 'mensagem de teste' });
    assert.equal(r.publicado, true);
    assert.deepEqual(r.arquivos, ['dados.json'], 'arquivo que só trocou de hora não é publicado');
    assert.equal(t.repo.estado.commits.length, 1);
    assert.deepEqual(t.repo.estado.commits[0].arquivos, [`${PASTA}/dados.json`]);
    assert.equal(t.repo.estado.commits[0].mensagem, 'mensagem de teste');
    assert.equal(JSON.parse(t.repo.conteudo(`${PASTA}/dados.json`)).acoes.length, 103);
    // Os geradores, na ordem, lendo das tabelas e exigindo o RH. Os retratos
    // vêm antes do feed porque o feed só aponta para o que já está gravado, e a
    // ficha do feed vem depois porque lê o dados.json recém-escrito, e as
    // páginas de cada ação fecham a fila porque leem o feed e a ficha prontos.
    assert.deepEqual(t.rodadas.map((x) => x.args), ['scripts/nivel-perfil-discente.js --exportar',
      'scripts/gerar-dados-observatorio.js', 'scripts/gerar-envolvidos.js', 'scripts/gerar-coordenacao.js',
      'scripts/baixar-retratos.js', 'scripts/gerar-feed.js', 'scripts/gerar-feed-detalhes.js', 'scripts/gerar-feed-equipes.js',
      'scripts/gerar-paginas-acao.js --sem-imagens']);
    assert.deepEqual(t.rodadas[1].ambiente, { RH_FONTE: 'tabela', PERFIL_FONTE: 'tabela', OBSERVATORIO_EXIGIR_RH: '1', TZ: 'America/Belem' });
    assert.equal(t.publicador.situacao().ultima.publicado, true);
    // A situação mostra a impressão da chave — e nunca a chave.
    const s = t.publicador.situacao();
    assert.match(s.chave.impressao, /^[0-9a-f]{6}$/);
    assert.equal(s.chave.tamanho, 'chave-de-teste'.length);
    assert.equal(JSON.stringify(s).includes('chave-de-teste'), false);
    assert.equal(JSON.stringify(s).includes('token-de-teste'), false);
  } finally { t.limpar(); }
});

test('nada mudou além da hora: não grava commit nenhum', async () => {
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(100)) },
    noServidor: { 'dados.json': json(dados(100)) },
    gera: async ({ escrever }) => escrever('dados.json', json(dados(100, ['2025'], { geradoEm: 'hoje' }))),
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, false);
    assert.equal(r.semMudanca, true);
    assert.equal(t.repo.estado.commits.length, 0);
  } finally { t.limpar(); }
});

test('a cópia do servidor estava velha: traz a do repositório ANTES de gerar', async () => {
  let entradaVistaPeloGerador = null;
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(100)), 'projetos-tela.json': json({ versao: 'nova' }) },
    noServidor: { 'dados.json': json(dados(90)), 'projetos-tela.json': json({ versao: 'velha' }) },
    gera: async ({ escrever, ler }) => {
      entradaVistaPeloGerador = JSON.parse(ler('projetos-tela.json')).versao;
      escrever('dados.json', json(dados(101)));
    },
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(entradaVistaPeloGerador, 'nova', 'o gerador leu a entrada atual, não a que envelheceu no servidor');
    assert.deepEqual(r.arquivos, ['dados.json'], 'entrada não é republicada: só as saídas da lista');
  } finally { t.limpar(); }
});

test('RECUSA publicar se o site encolher mais do que uma coleta explica', async () => {
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(1000)) },
    noServidor: { 'dados.json': json(dados(1000)) },
    gera: async ({ escrever }) => escrever('dados.json', json(dados(400))),
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, false);
    assert.match(r.motivoDaRecusa, /de 1000 para 400 ações/);
    assert.equal(t.repo.estado.commits.length, 0);
    assert.equal(JSON.parse(t.repo.conteudo(`${PASTA}/dados.json`)).acoes.length, 1000, 'o publicado ficou intacto');
  } finally { t.limpar(); }
});

test('RECUSA publicar se um ano inteiro sumir do site', async () => {
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(1000, ['2024', '2025'])) },
    noServidor: { 'dados.json': json(dados(1000, ['2024', '2025'])) },
    gera: async ({ escrever }) => escrever('dados.json', json(dados(990, ['2025']))),
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, false);
    assert.match(r.motivoDaRecusa, /ano 2024 sairia do site/);
  } finally { t.limpar(); }
});

test('gerador que falha interrompe tudo: nada é gravado', async () => {
  const t = montar({ noRepositorio: { 'dados.json': json(dados(100)) }, noServidor: { 'dados.json': json(dados(100)) },
    gera: async () => { throw new Error('parou com código 1: registro funcional (RH) indisponível'); } });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, false);
    assert.match(r.motivoDaRecusa, /gerador "dados do site" parou com código 1: registro funcional/);
    assert.equal(t.repo.estado.commits.length, 0);
    assert.equal(t.publicador.estaPublicando(), false, 'a trava de publicação foi solta');
  } finally { t.limpar(); }
});

test('só entra no commit o que está na lista de saídas, mesmo que um gerador escreva outra coisa', async () => {
  const t = montar({
    noRepositorio: { 'dados.json': json(dados(100)) },
    noServidor: { 'dados.json': json(dados(100)) },
    gera: async ({ escrever }) => {
      escrever('dados.json', json(dados(101)));
      escrever('resumos/2025.json', json({ EV1: 'resumo' }));
      escrever('segredo.json', json({ nomes: ['não deveria sair'] }));
      escrever('resumos/lista-de-nomes.json', json({ x: 1 }));
    },
  });
  try {
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.deepEqual(r.arquivos.sort(), ['dados.json', 'resumos/2025.json']);
    assert.deepEqual(t.repo.estado.commits[0].arquivos.sort(), [`${PASTA}/dados.json`, `${PASTA}/resumos/2025.json`]);
    assert.equal(ehSaida('segredo.json'), false);
    assert.equal(ehSaida('../.env'), false);
    assert.equal(ehSaida('resumos/2025.json'), true);
    // Os retratos são a única coisa publicada que não é .json, e o molde é
    // estreito: pasta fixa, nome só de algarismos, extensão .png.
    assert.equal(ehSaida('retratos/559720.png'), true);
    assert.equal(ehSaida('retratos/qualquer-coisa.png'), false);
    assert.equal(ehSaida('retratos/559720.html'), false);
    assert.equal(ehSaida('retratos/../.env'), false);
    assert.equal(ehSaida('outra/559720.png'), false);
    // As páginas das ações (05/12/2026): duas pastas fixas, nome só de
    // algarismos, extensão .html — nada além disso.
    assert.equal(ehSaida('a/5845.html'), true);
    assert.equal(ehSaida('acao/5845.html'), true);
    assert.equal(ehSaida('acao/pagina.css'), false);
    assert.equal(ehSaida('acao/x.html'), false);
    assert.equal(ehSaida('a/5845.js'), false);
    assert.equal(ehSaida('acao/../.env'), false);
    assert.equal(ehSaida('acoes/5845.html'), false);
  } finally { t.limpar(); }
});

test('alguém gravou no repositório no meio do caminho: refaz uma vez e publica, sem forçar', async () => {
  const t = montar({ noRepositorio: { 'dados.json': json(dados(100)) }, noServidor: { 'dados.json': json(dados(100)) },
    gera: async ({ escrever }) => escrever('dados.json', json(dados(105))) });
  try {
    t.repo.estado.recusarProximoPush = true;
    const r = await t.publicador.publicar({ motivo: 'teste' });
    assert.equal(r.publicado, true);
    assert.equal(t.repo.estado.commits.length, 1);
    assert.equal(t.rodadas.length, GERADORES.length * 2, 'gerou de novo, do começo');
  } finally { t.limpar(); }
});

test('a mensagem de erro do GitHub não carrega o token', async () => {
  const t = montar({ noRepositorio: {}, gera: async () => {} });
  try {
    const sem = criarPublicador({ token: 'token-de-teste', chaveDePerfil: 'x', repo: 'dono/repo', raiz: t.raiz, log: quieto,
      buscar: async () => ({ ok: false, status: 401, json: async () => ({}) }), rodar: async () => {} });
    const r = await sem.publicar({ motivo: 'teste' });
    assert.match(r.motivoDaRecusa, /GitHub respondeu 401/);
    assert.equal(JSON.stringify(r).includes('token-de-teste'), false);
  } finally { t.limpar(); }
});

test('mesmoConteudo ignora só o carimbo de hora', () => {
  assert.equal(mesmoConteudo(json({ geradoEm: 'a', n: 1 }), json({ geradoEm: 'b', n: 1 })), true);
  assert.equal(mesmoConteudo(json({ geradoEm: 'a', n: 1 }), json({ geradoEm: 'a', n: 2 })), false);
  assert.equal(mesmoConteudo(null, json({ n: 1 })), false, 'arquivo novo conta como mudança');
});

// ── o rastro no registro de atividades ──────────────────────────────────────
test('ao fim da coleta, a publicação fica registrada no nome de quem pediu a coleta', async () => {
  const linhas = [];
  const ana = { id: 1, login: 'ana.teste', nome: 'Ana de Teste' };
  const deps = (resultado) => ({ publicador: { publicar: async (o) => { deps.ultimoPedido = o; return resultado; } }, registrar: async (l) => linhas.push(l) });

  await depoisDaColeta({ motivo: 'coleta completa', execucaoId: 77, pedidaPor: { usuario: ana, origem: 'área restrita' } },
    deps({ publicado: true, commit: 'abcdef1234567890', arquivos: ['dados.json'] }));
  assert.equal(linhas[0].acao, 'publicacao.automatica.feita');
  assert.equal(linhas[0].usuario.login, 'ana.teste');
  assert.deepEqual(linhas[0].detalhes, { depois_de: 'coleta completa', execucao_id: 77, origem: 'área restrita', arquivos: ['dados.json'], commit: 'abcdef1' });
  assert.match(deps.ultimoPedido.mensagem, /coleta nº 77/);
  assert.match(deps.ultimoPedido.mensagem, /Pedida por Ana de Teste/);

  await depoisDaColeta({ motivo: 'coleta completa', execucaoId: 78, pedidaPor: { usuario: null, origem: 'token compartilhado (painel da DEC)' } },
    deps({ publicado: false, desligada: true, motivoDaRecusa: 'publicação desligada: falta GITHUB_TOKEN_SITE no servidor' }));
  assert.equal(linhas[1].acao, 'publicacao.automatica.desligada');
  assert.equal(linhas[1].usuario, null);

  await aPedido({ usuario: ana }, deps({ publicado: false, motivoDaRecusa: 'o ano 2024 sairia do site' }));
  assert.equal(linhas[2].acao, 'publicacao.recusada');
  assert.equal(linhas[2].detalhes.motivo, 'o ano 2024 sairia do site');

  await aPedido({ usuario: ana }, deps({ publicado: false, semMudanca: true, arquivos: [] }));
  assert.equal(linhas[3].acao, 'publicacao.sem-mudanca');
});
