// As rotas de publicação da área restrita, com tudo o que age trocado por
// dublês: não fala com o GitHub nem roda gerador.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const rotas = require('../src/api/rotas/publicacao');

async function montar({ ligada = true, coletaRodando = false, publicando = false, registroFora = false } = {}) {
  const estado = { linhas: [], pedidosDePublicacao: [] };
  const ana = { id: 1, login: 'ana.teste', nome: 'Ana de Teste' };
  const area = {
    exigirUsuario: (req, res, next) => {
      if ((req.headers.cookie || '') !== 'area_sessao=ana') return res.status(401).json({ ok: false });
      req.usuario = ana; next();
    },
    registrarOuFalhar: async (l) => { if (registroFora) throw new Error('banco fora'); estado.linhas.push(l); },
  };
  const publicador = {
    situacao: () => ({ ligada, faltando: ligada ? [] : ['GITHUB_TOKEN_SITE'], emAndamento: null, ultima: null }),
    estaPublicando: () => publicando,
  };
  const automatica = { aPedido: async (o) => { estado.pedidosDePublicacao.push(o); return { publicado: true }; } };
  const orquestrador = { estaRodando: () => coletaRodando };

  const app = express();
  app.use(express.json());
  rotas.registrar(app, { area, publicador, automatica, orquestrador });
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const pedir = async (metodo, caminho, logado = true) => {
    const r = await fetch(base + caminho, { method: metodo, headers: logado ? { Cookie: 'area_sessao=ana' } : {} });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
  return { pedir, estado, fechar: () => new Promise((r) => servidor.close(r)) };
}

test('sem login não se vê nem se dispara publicação', async () => {
  const t = await montar();
  try {
    assert.equal((await t.pedir('GET', '/api/area/publicacao', false)).status, 401);
    assert.equal((await t.pedir('POST', '/api/area/publicar', false)).status, 401);
    assert.deepEqual(t.estado.pedidosDePublicacao, []);
  } finally { await t.fechar(); }
});

test('logado: vê a situação; e publicar registra o pedido ANTES de agir', async () => {
  const t = await montar();
  try {
    assert.equal((await t.pedir('GET', '/api/area/publicacao')).corpo.ligada, true);
    const r = await t.pedir('POST', '/api/area/publicar');
    assert.equal(r.status, 202);
    assert.equal(t.estado.linhas[0].acao, 'publicacao.pedido');
    assert.equal(t.estado.linhas[0].usuario.login, 'ana.teste');
    assert.equal(t.estado.pedidosDePublicacao[0].usuario.login, 'ana.teste');
  } finally { await t.fechar(); }
});

test('desligada, com coleta rodando ou já publicando: recusa sem agir', async () => {
  for (const cenario of [{ ligada: false }, { coletaRodando: true }, { publicando: true }]) {
    const t = await montar(cenario);
    try {
      const r = await t.pedir('POST', '/api/area/publicar');
      assert.equal(r.status, 409, JSON.stringify(cenario));
      assert.deepEqual(t.estado.pedidosDePublicacao, []);
      assert.deepEqual(t.estado.linhas, [], 'recusa de pré-condição não vira pedido no registro');
    } finally { await t.fechar(); }
  }
});

test('se o pedido não puder ser registrado, não publica', async () => {
  const t = await montar({ registroFora: true });
  try {
    assert.equal((await t.pedir('POST', '/api/area/publicar')).status, 503);
    assert.deepEqual(t.estado.pedidosDePublicacao, []);
  } finally { await t.fechar(); }
});
