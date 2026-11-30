// As contas da área restrita pela tela: quem pode gerir, o que fica registrado
// e o que nunca sai do servidor. Servidor Express de verdade, banco de mentira.
//
// Pessoas, senhas e convites aqui são inventados e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const { criarContas, resumoDoConvite } = require('../src/api/area/contas');
const rotas = require('../src/api/rotas/contas');

const PERMISSOES = { 'coleta.equipe': 'coletar os membros das equipes', 'contas.gerir': 'criar contas, gerar convites e dar permissões' };
const temPermissao = (u, p) => Array.isArray(u?.permissoes) && u.permissoes.includes(p);

async function montar({ registroFora = false } = {}) {
  const usuarios = [
    { id: 1, login: 'ana.teste', nome: 'Ana de Teste', ativo: true, senha_hash: 'resumo-de-mentira-da-ana', convite_hash: null, convite_expira_em: null, ultimo_acesso_em: null, permissoes: ['contas.gerir'] },
    { id: 2, login: 'bia.teste', nome: 'Bia de Teste', ativo: true, senha_hash: 'resumo-de-mentira-da-bia', convite_hash: null, convite_expira_em: null, ultimo_acesso_em: null, permissoes: [] },
  ];
  const linhas = [];
  const banco = {
    usuarioPorLogin: async (l) => usuarios.find((u) => u.login === l) || null,
    listarUsuarios: async () => usuarios.map((u) => ({ ...u })),
    criarUsuario: async ({ login, nome }) => { const u = { id: usuarios.length + 1, login, nome, ativo: true, senha_hash: null, convite_hash: null, convite_expira_em: null, permissoes: [] }; usuarios.push(u); return u; },
    atualizarUsuario: async (id, m) => { Object.assign(usuarios.find((u) => u.id === id), m); },
  };
  const area = {
    PERMISSOES,
    temPermissao,
    exigirUsuario: (req, res, next) => {
      const quem = { 'area_sessao=ana': usuarios[0], 'area_sessao=bia': usuarios[1] }[req.headers.cookie || ''];
      if (!quem) return res.status(401).json({ ok: false });
      req.usuario = { id: quem.id, login: quem.login, nome: quem.nome, permissoes: quem.permissoes };
      next();
    },
    registrarOuFalhar: async (l) => { if (registroFora) throw new Error('banco fora do ar'); linhas.push(l); },
  };
  const contas = criarContas({ banco, permissoesValidas: PERMISSOES, endereco: 'https://exemplo.teste/' });

  const app = express();
  app.use(express.json());
  rotas.registrar(app, { area, contas });
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const pedir = async (metodo, caminho, { corpo, como = 'ana' } = {}) => {
    const r = await fetch(base + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(como ? { Cookie: `area_sessao=${como}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    return { status: r.status, corpo: await r.json().catch(() => null), cache: r.headers.get('cache-control') };
  };
  return { pedir, usuarios, linhas, fechar: () => new Promise((r) => servidor.close(r)) };
}

test('só quem tem "contas.gerir" vê ou mexe nas contas', async () => {
  const t = await montar();
  try {
    assert.equal((await t.pedir('GET', '/api/area/contas', { como: null })).status, 401);
    assert.equal((await t.pedir('GET', '/api/area/contas', { como: 'bia' })).status, 403);
    for (const [caminho, corpo] of [['/api/area/contas', { login: 'x.teste', nome: 'Xis de Teste' }], ['/api/area/contas/ana.teste/convite', {}],
      ['/api/area/contas/bia.teste/permissao', { permissao: 'contas.gerir', conceder: true }], ['/api/area/contas/ana.teste/ativa', { ativa: false }]]) {
      assert.equal((await t.pedir('POST', caminho, { corpo, como: 'bia' })).status, 403, caminho);
    }
    assert.equal(t.usuarios.length, 2);
    assert.deepEqual(t.usuarios[1].permissoes, [], 'a Bia não conseguiu se dar permissão');
    assert.deepEqual(t.linhas, []);
  } finally { await t.fechar(); }
});

test('a lista não entrega resumo de senha nem de convite', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('GET', '/api/area/contas');
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.contas.map((c) => `${c.login}:${c.situacao}`), ['ana.teste:ativa', 'bia.teste:ativa']);
    const texto = JSON.stringify(r.corpo);
    assert.equal(texto.includes('resumo-de-mentira'), false);
    assert.equal(/senha_hash|convite_hash/.test(texto), false);
    assert.equal(r.cache, 'no-store');
  } finally { await t.fechar(); }
});

test('criar conta e convidar: registra no nome de quem fez, e o link aparece uma vez só', async () => {
  const t = await montar();
  try {
    const criada = await t.pedir('POST', '/api/area/contas', { corpo: { login: '  Caio.Teste ', nome: ' Caio   de Teste ' } });
    assert.equal(criada.status, 200);
    assert.deepEqual(criada.corpo.conta, { login: 'caio.teste', nome: 'Caio de Teste' });
    assert.equal(t.usuarios[2].senha_hash, null, 'nasce sem senha');
    assert.deepEqual(t.usuarios[2].permissoes, [], 'e sem permissão nenhuma');

    const convite = await t.pedir('POST', '/api/area/contas/caio.teste/convite');
    assert.equal(convite.status, 200);
    const { link } = convite.corpo.convite;
    assert.match(link, /^https:\/\/exemplo\.teste\/area\/#convite=[\w-]{32}&login=caio\.teste$/);
    const codigo = link.match(/convite=([\w-]+)/)[1];
    assert.equal(t.usuarios[2].convite_hash, resumoDoConvite(codigo), 'no banco fica só o resumo');
    assert.equal(JSON.stringify(t.usuarios).includes(codigo), false);
    assert.equal(JSON.stringify(t.linhas.map((l) => [l.acao, l.detalhes])).includes(codigo), false, 'o registro não guarda o convite');
    assert.equal(convite.cache, 'no-store');

    assert.deepEqual(t.linhas.map((l) => `${l.acao}:${l.usuario.login}:${l.detalhes.conta}`),
      ['usuario.criado:ana.teste:caio.teste', 'usuario.convite:ana.teste:caio.teste']);
    assert.equal((await t.pedir('GET', '/api/area/contas')).corpo.contas[2].situacao, 'convidada');
  } finally { await t.fechar(); }
});

test('entradas ruins são recusadas com explicação, sem registrar nada', async () => {
  const t = await montar();
  try {
    const casos = [
      ['/api/area/contas', { login: 'A B', nome: 'Nome de Teste' }, 400],
      ['/api/area/contas', { login: 'dedo.teste', nome: 'x' }, 400],
      ['/api/area/contas', { login: 'bia.teste', nome: 'Outra Bia de Teste' }, 409],
      ['/api/area/contas/ninguem.teste/convite', {}, 404],
      ['/api/area/contas/bia.teste/permissao', { permissao: 'virar.dono', conceder: true }, 400],
      ['/api/area/contas/bia.teste/permissao', { permissao: 'constructor', conceder: true }, 400],
      ['/api/area/contas/bia.teste/permissao', { permissao: '__proto__', conceder: true }, 400],
      ['/api/area/contas/bia.teste/permissao', { permissao: 'coleta.equipe' }, 400],
      ['/api/area/contas/bia.teste/ativa', { ativa: 'sim' }, 400],
    ];
    for (const [caminho, corpo, status] of casos) {
      const r = await t.pedir('POST', caminho, { corpo });
      assert.equal(r.status, status, `${caminho} ${JSON.stringify(corpo)}`);
      assert.ok(r.corpo.mensagem.length > 10);
    }
    assert.deepEqual(t.linhas, []);
  } finally { await t.fechar(); }
});

test('permissões e desativação valem e ficam registradas; ninguém se tranca para fora', async () => {
  const t = await montar();
  try {
    const dar = await t.pedir('POST', '/api/area/contas/bia.teste/permissao', { corpo: { permissao: 'coleta.equipe', conceder: true } });
    assert.deepEqual(dar.corpo.conta.permissoes, ['coleta.equipe']);
    const tirar = await t.pedir('POST', '/api/area/contas/bia.teste/permissao', { corpo: { permissao: 'coleta.equipe', conceder: false } });
    assert.deepEqual(tirar.corpo.conta.permissoes, []);
    const desativar = await t.pedir('POST', '/api/area/contas/bia.teste/ativa', { corpo: { ativa: false } });
    assert.equal(desativar.status, 200);
    assert.equal(t.usuarios[1].ativo, false);
    assert.deepEqual(t.linhas.map((l) => l.acao), ['usuario.permissao-concedida', 'usuario.permissao-retirada', 'usuario.desativado']);

    // A Ana não se desativa nem tira de si o direito de gerir contas.
    assert.equal((await t.pedir('POST', '/api/area/contas/ana.teste/ativa', { corpo: { ativa: false } })).status, 409);
    assert.equal((await t.pedir('POST', '/api/area/contas/ana.teste/permissao', { corpo: { permissao: 'contas.gerir', conceder: false } })).status, 409);
    assert.equal(t.usuarios[0].ativo, true);
    assert.deepEqual(t.usuarios[0].permissoes, ['contas.gerir']);
    assert.equal(t.linhas.length, 3, 'tentativa barrada não vira linha de "feito"');

    // Conta desativada não recebe convite.
    assert.equal((await t.pedir('POST', '/api/area/contas/bia.teste/convite')).status, 409);
  } finally { await t.fechar(); }
});

test('se não der para registrar, a conta não muda', async () => {
  const t = await montar({ registroFora: true });
  try {
    assert.equal((await t.pedir('POST', '/api/area/contas', { corpo: { login: 'caio.teste', nome: 'Caio de Teste' } })).status, 503);
    assert.equal((await t.pedir('POST', '/api/area/contas/bia.teste/permissao', { corpo: { permissao: 'coleta.equipe', conceder: true } })).status, 503);
    assert.equal((await t.pedir('POST', '/api/area/contas/bia.teste/convite')).status, 503);
    assert.equal(t.usuarios.length, 2);
    assert.deepEqual(t.usuarios[1].permissoes, []);
    assert.equal(t.usuarios[1].convite_hash, null);
  } finally { await t.fechar(); }
});
