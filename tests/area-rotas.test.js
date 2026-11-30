// Rotas da área restrita, de ponta a ponta: um servidor Express de verdade, numa
// porta sorteada, com o banco trocado por um de mentira.
//
// O banco de mentira não é capricho: auditoria_area é só de acréscimo, então
// qualquer teste contra a base real deixaria linhas permanentes na trilha.
//
// Senhas, convites e segredos aqui são de mentira e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const senha = require('../src/api/area/senha');
const { criarSessaoArea } = require('../src/api/area/sessao');
const { criarArea, resumoDoConvite } = require('../src/api/area');

const SENHA_ANA = 'frase-de-teste-da-ana-um';
const quieto = { log() {}, warn() {}, error() {} };

async function montar() {
  const usuarios = [
    { id: 1, login: 'ana.teste', nome: 'Ana de Teste', ativo: true, senha_hash: await senha.gerarResumo(SENHA_ANA), convite_hash: null, convite_expira_em: null,
      permissoes: ['coleta.equipe'] },
    { id: 2, login: 'bia.teste', nome: 'Bia de Teste', ativo: true, senha_hash: null,
      convite_hash: resumoDoConvite('convite-de-teste-da-bia'), convite_expira_em: new Date(Date.now() + 3600e3).toISOString() },
    { id: 3, login: 'caio.teste', nome: 'Caio de Teste', ativo: false, senha_hash: await senha.gerarResumo('frase-de-teste-do-caio'), convite_hash: null, convite_expira_em: null },
    { id: 4, login: 'duda.teste', nome: 'Duda de Teste', ativo: true, senha_hash: null,
      convite_hash: resumoDoConvite('convite-vencido-da-duda'), convite_expira_em: new Date(Date.now() - 1000).toISOString() },
  ];
  const auditoria = [];
  let bancoFora = false;
  const banco = {
    usuarioPorLogin: async (l) => usuarios.find((u) => u.login === l) || null,
    usuarioPorId: async (id) => usuarios.find((u) => u.id === id) || null,
    atualizarUsuario: async (id, m) => { Object.assign(usuarios.find((u) => u.id === id), m); },
    gravarAuditoria: async (linha) => { if (bancoFora) throw new Error('banco fora do ar'); auditoria.push(linha); },
    listarAuditoria: async () => [...auditoria].reverse(),
  };
  const sessao = criarSessaoArea({ segredo: 'segredo-de-teste' });
  const area = criarArea({ banco, senha, sessao, log: quieto });

  const app = express();
  app.use(express.json());
  area.registrarRotas(app);
  // Uma ação protegida, como as de coleta: registra antes de agir.
  app.post('/acao-de-teste', area.exigirUsuario, async (req, res) => {
    try { await area.registrarOuFalhar({ req, usuario: req.usuario, acao: 'teste.acao' }); }
    catch (e) { return res.status(503).json({ ok: false }); }
    res.json({ ok: true, quem: req.usuario.login });
  });

  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;

  async function pedir(metodo, caminho, { corpo, cookie, ip } = {}) {
    const r = await fetch(base + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(ip ? { 'X-Forwarded-For': ip } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const setCookie = r.headers.get('set-cookie') || '';
    return { status: r.status, corpo: await r.json().catch(() => null), setCookie, cookie: setCookie.split(';')[0] };
  }

  return { pedir, usuarios, auditoria, fechar: () => new Promise((r) => servidor.close(r)), derrubarBanco: (v) => { bancoFora = v; } };
}

test('sem login: a sessão diz que não, e a ação protegida é recusada', async () => {
  const t = await montar();
  try {
    const s = await t.pedir('GET', '/api/area/sessao');
    assert.equal(s.corpo.autenticado, false);
    assert.equal((await t.pedir('POST', '/acao-de-teste')).status, 401);
  } finally { await t.fechar(); }
});

test('login certo entra, diz o nome, e a ação fica registrada no nome da pessoa', async () => {
  const t = await montar();
  try {
    const entrada = await t.pedir('POST', '/api/area/login', { corpo: { login: '  Ana.Teste ', senha: SENHA_ANA } });
    assert.equal(entrada.status, 200);
    assert.equal(entrada.corpo.usuario.nome, 'Ana de Teste');
    assert.match(entrada.setCookie, /HttpOnly/);
    assert.match(entrada.setCookie, /SameSite=Lax/);

    const s = await t.pedir('GET', '/api/area/sessao', { cookie: entrada.cookie });
    assert.deepEqual(s.corpo.usuario, { login: 'ana.teste', nome: 'Ana de Teste', permissoes: ['coleta.equipe'] });
    assert.deepEqual(entrada.corpo.usuario.permissoes, ['coleta.equipe'], 'a tela recebe as permissões já no login');

    const acao = await t.pedir('POST', '/acao-de-teste', { cookie: entrada.cookie });
    assert.equal(acao.corpo.quem, 'ana.teste');

    const acoes = t.auditoria.map((l) => `${l.acao}:${l.usuario_login}`);
    assert.deepEqual(acoes, ['login.entrou:ana.teste', 'teste.acao:ana.teste']);
    assert.equal(t.auditoria[1].usuario_nome, 'Ana de Teste');
  } finally { await t.fechar(); }
});

test('senha errada, login inexistente e conta desativada recebem a MESMA resposta', async () => {
  const t = await montar();
  try {
    const casos = [
      { login: 'ana.teste', senha: 'senha-errada-de-teste' },
      { login: 'ninguem.teste', senha: 'qualquer-senha-de-teste' },
      { login: 'caio.teste', senha: 'frase-de-teste-do-caio' },   // senha certa, conta desativada
      { login: 'bia.teste', senha: 'qualquer-senha-de-teste' },   // conta ainda sem senha
    ];
    for (const [i, corpo] of casos.entries()) {
      const r = await t.pedir('POST', '/api/area/login', { corpo, ip: `10.0.0.${i + 1}` });
      assert.equal(r.status, 401, corpo.login);
      assert.equal(r.corpo.mensagem, 'Login ou senha incorretos.', corpo.login);
      assert.equal(r.setCookie, '', `${corpo.login}: recusa não entrega crachá`);
    }
    // A trilha guarda a conta alvo quando ela existe — e nunca o que foi
    // digitado: nem a senha tentada, nem um login que não existe (que pode ser
    // uma senha digitada no campo errado).
    assert.equal(t.auditoria.every((l) => l.acao === 'login.falhou'), true);
    assert.deepEqual(t.auditoria.map((l) => l.detalhes.conta), ['ana.teste', null, 'caio.teste', 'bia.teste']);
    assert.equal(t.auditoria.every((l) => l.usuario_login === null), true, 'quem tentou é desconhecido');
    const tudo = JSON.stringify(t.auditoria);
    assert.equal(tudo.includes('senha-errada-de-teste'), false);
    assert.equal(tudo.includes('ninguem.teste'), false);
  } finally { await t.fechar(); }
});

test('desativar a conta derruba o acesso na hora, mesmo com crachá válido', async () => {
  const t = await montar();
  try {
    const entrada = await t.pedir('POST', '/api/area/login', { corpo: { login: 'ana.teste', senha: SENHA_ANA } });
    assert.equal((await t.pedir('POST', '/acao-de-teste', { cookie: entrada.cookie })).status, 200);
    t.usuarios[0].ativo = false;
    assert.equal((await t.pedir('POST', '/acao-de-teste', { cookie: entrada.cookie })).status, 401);
  } finally { await t.fechar(); }
});

test('se não der para registrar, a ação não acontece', async () => {
  const t = await montar();
  try {
    const entrada = await t.pedir('POST', '/api/area/login', { corpo: { login: 'ana.teste', senha: SENHA_ANA } });
    t.derrubarBanco(true);
    assert.equal((await t.pedir('POST', '/acao-de-teste', { cookie: entrada.cookie })).status, 503);
  } finally { await t.fechar(); }
});

test('primeiro acesso: o convite define a senha, entra, e não serve duas vezes', async () => {
  const t = await montar();
  try {
    const curta = await t.pedir('POST', '/api/area/primeiro-acesso', { corpo: { login: 'bia.teste', convite: 'convite-de-teste-da-bia', senha: 'curta' } });
    assert.equal(curta.status, 400);

    const ok = await t.pedir('POST', '/api/area/primeiro-acesso', { corpo: { login: 'bia.teste', convite: 'convite-de-teste-da-bia', senha: 'frase-de-teste-da-bia-dois' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.corpo.usuario.nome, 'Bia de Teste');
    assert.deepEqual(ok.corpo.usuario.permissoes, [], 'conta nova não nasce com permissão nenhuma');
    assert.equal((await t.pedir('POST', '/acao-de-teste', { cookie: ok.cookie })).corpo.quem, 'bia.teste');
    assert.equal(t.usuarios[1].convite_hash, null, 'o convite foi consumido');

    const deNovo = await t.pedir('POST', '/api/area/primeiro-acesso', { corpo: { login: 'bia.teste', convite: 'convite-de-teste-da-bia', senha: 'outra-frase-de-teste-aqui' } });
    assert.equal(deNovo.status, 401);

    const login = await t.pedir('POST', '/api/area/login', { corpo: { login: 'bia.teste', senha: 'frase-de-teste-da-bia-dois' } });
    assert.equal(login.status, 200, 'a senha definida no primeiro acesso passa a valer no login');
  } finally { await t.fechar(); }
});

test('convite errado, vencido ou de outra pessoa é recusado', async () => {
  const t = await montar();
  try {
    const casos = [
      { login: 'bia.teste', convite: 'convite-inventado' },
      { login: 'duda.teste', convite: 'convite-vencido-da-duda' },
      { login: 'ana.teste', convite: 'convite-de-teste-da-bia' },   // convite da Bia na conta da Ana
      { login: 'ninguem.teste', convite: 'convite-de-teste-da-bia' },
    ];
    for (const [i, c] of casos.entries()) {
      const r = await t.pedir('POST', '/api/area/primeiro-acesso', { corpo: { ...c, senha: 'frase-de-teste-qualquer-ok' }, ip: `10.0.1.${i + 1}` });
      assert.equal(r.status, 401, `${c.login}/${c.convite}`);
      assert.equal(r.setCookie, '');
    }
    assert.equal(await senha.confere(SENHA_ANA, t.usuarios[0].senha_hash), true, 'a senha da Ana não foi trocada');
  } finally { await t.fechar(); }
});

test('sair encerra a sessão e fica registrado; o registro só é lido por quem está logado', async () => {
  const t = await montar();
  try {
    assert.equal((await t.pedir('GET', '/api/area/auditoria')).status, 401);
    const entrada = await t.pedir('POST', '/api/area/login', { corpo: { login: 'ana.teste', senha: SENHA_ANA } });
    const lista = await t.pedir('GET', '/api/area/auditoria', { cookie: entrada.cookie });
    assert.equal(lista.status, 200);
    assert.equal(lista.corpo.registros[0].acao, 'login.entrou');
    const saida = await t.pedir('POST', '/api/area/logout', { cookie: entrada.cookie });
    assert.match(saida.setCookie, /Max-Age=0/);
    assert.equal(t.auditoria.at(-1).acao, 'login.saiu');
  } finally { await t.fechar(); }
});

test('oito erros seguidos no mesmo login travam aquele login por um tempo', async () => {
  const t = await montar();
  try {
    const codigos = [];
    for (let i = 0; i < 10; i++) {
      // endereços diferentes a cada tentativa: o freio é por login também
      codigos.push((await t.pedir('POST', '/api/area/login', { corpo: { login: 'ana.teste', senha: 'chute-de-teste' }, ip: `10.0.2.${i + 1}` })).status);
    }
    assert.deepEqual(codigos, [401, 401, 401, 401, 401, 401, 401, 401, 429, 429]);
    // Nem a senha certa entra enquanto o login está travado.
    assert.equal((await t.pedir('POST', '/api/area/login', { corpo: { login: 'ana.teste', senha: SENHA_ANA }, ip: '10.0.2.99' })).status, 429);
  } finally { await t.fechar(); }
});
