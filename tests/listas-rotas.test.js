// As rotas das listas nominais, de ponta a ponta: um Express de verdade, numa
// porta sorteada, com o banco da área e o Supabase trocados por dublês.
//
// O que estes testes guardam, e por que cada um importa:
//   · a prévia não leva nome (é o que a tela mostra antes de puxar a lista);
//   · quem não tem a permissão não baixa, mesmo estando logado;
//   · nada sai sem ficar registrado — e se o registro falhar, o arquivo não sai;
//   · o registro não guarda nome de ninguém;
//   · a coluna Nível diz graduação, pós, "fora do cadastro" e "não verificado"
//     sem misturar as duas últimas — e desaparece inteira quando não há como
//     preenchê-la, em vez de sair em branco.
//
// Nomes, senhas e ações aqui são de mentira e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const senha = require('../src/api/area/senha');
const { criarSessaoArea } = require('../src/api/area/sessao');
const { criarArea } = require('../src/api/area');
const listas = require('../src/api/rotas/listas');

const SENHA = 'frase-de-teste-das-listas';
const quieto = { log() {}, warn() {}, error() {} };

// ── Supabase de mentira: só o bastante para `from(...).select(...)` encadear ──
// Guarda as linhas por tabela e aplica os filtros que a rota usa (eq, in, range).
function bancoFalso({ acoes, pessoas, perfil }) {
  const tabelas = { bi_acoes: acoes, acao_pessoa: pessoas, perfil_discente: perfil || [] };
  return {
    from(tabela) {
      let linhas = [...(tabelas[tabela] || [])];
      const api = {
        select() { return api; },
        eq(col, v) { linhas = linhas.filter((l) => String(l[col]) === String(v)); return api; },
        in(col, vs) { const s = new Set(vs.map(String)); linhas = linhas.filter((l) => s.has(String(l[col]))); return api; },
        order(col) { linhas.sort((a, b) => String(a[col]).localeCompare(String(b[col]))); return api; },
        range(de, ate) { return Promise.resolve({ data: linhas.slice(de, ate + 1), error: null }); },
      };
      return api;
    },
  };
}

// O embaralhador de verdade exige CPF_HASH_KEY e faz HMAC; aqui basta uma função
// injetiva, porque o que se testa é o CRUZAMENTO (nome → chave → nível), não a
// criptografia — essa tem os seus testes em perfil-discente-tabela.
const embaralharFalso = (nomeNormalizado) => 'k-' + nomeNormalizado;

// A tabela de perfil cobre os quatro casos de uma vez:
//   Ana  → graduação      Duda → pós-graduação
//   Caio → tem ficha e não é de nenhum dos dois ("fora do cadastro")
//   Elis → NÃO está aqui, logo "não verificado"
const PERFIL = [
  { chave: 'k-ANA DE TESTE', nivel: 'graduacao', estado: 'ok' },
  { chave: 'k-DUDA DE TESTE', nivel: 'pos-graduacao', estado: 'ok' },
  { chave: 'k-CAIO DE TESTE', nivel: '', estado: 'fora-da-graduacao' },
];

const ACOES = [
  { codigo: 'EV001-2025', titulo: 'Semana da Extensão', ano: 2025, tipo: 'EVENTO', tipo_especifico: 'SEMINÁRIO',
    unidade: 'CAMPUS DE CAPANEMA /', situacao: 'CONCLUÍDA', coordenacao: 'Carla de Teste' },
  { codigo: 'PJ002-2024', titulo: 'Projeto de Teste', ano: 2024, tipo: 'PROJETO', tipo_especifico: null,
    unidade: 'INSTITUTO ICIBE /', situacao: 'EM EXECUÇÃO', coordenacao: 'Davi de Teste' },
];

const PESSOAS = [
  { codigo: 'EV001-2025', lista: 'membros', nome: 'Ana de Teste', categoria: 'discente', funcao: 'ALUNO MEMBRO' },
  { codigo: 'EV001-2025', lista: 'membros', nome: 'Bia de Teste', categoria: 'docente', funcao: 'COORDENADOR(A)' },
  { codigo: 'EV001-2025', lista: 'publico', nome: 'Caio de Teste', categoria: 'discente', funcao: 'OUVINTE' },
  { codigo: 'PJ002-2024', lista: 'membros', nome: 'Duda de Teste', categoria: 'discente', funcao: 'ALUNO MEMBRO' },
  { codigo: 'EV001-2025', lista: 'membros', nome: 'Elis de Teste', categoria: 'discente', funcao: 'ALUNO MEMBRO' },
];

async function montar({ comPerfil = true } = {}) {
  const usuarios = [
    { id: 1, login: 'com.permissao', nome: 'Quem Pode', ativo: true, senha_hash: await senha.gerarResumo(SENHA),
      convite_hash: null, convite_expira_em: null, permissoes: ['listas.nominais'] },
    { id: 2, login: 'sem.permissao', nome: 'Quem Não Pode', ativo: true, senha_hash: await senha.gerarResumo(SENHA),
      convite_hash: null, convite_expira_em: null, permissoes: [] },
  ];
  const auditoria = [];
  let registroFora = false;
  const banco = {
    usuarioPorLogin: async (l) => usuarios.find((u) => u.login === l) || null,
    usuarioPorId: async (id) => usuarios.find((u) => u.id === id) || null,
    atualizarUsuario: async () => {},
    gravarAuditoria: async (linha) => { if (registroFora) throw new Error('registro fora do ar'); auditoria.push(linha); },
    listarAuditoria: async () => [...auditoria].reverse(),
  };
  const sessao = criarSessaoArea({ segredo: 'segredo-de-teste-das-listas' });
  const area = criarArea({ banco, senha, sessao, log: quieto });

  const app = express();
  app.use(express.json());
  area.registrarRotas(app);
  listas.registrar(app, {
    area,
    storage: { cliente: () => bancoFalso({ acoes: ACOES, pessoas: PESSOAS, perfil: comPerfil ? PERFIL : [] }) },
    // `false` = servidor sem a chave: é o caso em que a coluna Nível não sai.
    embaralhar: comPerfil ? embaralharFalso : false,
  });

  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;

  async function entrar(login) {
    const r = await fetch(base + '/api/area/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, senha: SENHA }),
    });
    assert.equal(r.status, 200, 'o login do teste tinha de funcionar');
    return (r.headers.get('set-cookie') || '').split(';')[0];
  }

  async function pedir(caminho, cookie) {
    const r = await fetch(base + caminho, { headers: cookie ? { Cookie: cookie } : {} });
    const tipo = r.headers.get('content-type') || '';
    const cabeca = {
      status: r.status,
      tipo,
      nomeDoArquivo: (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || null,
    };
    if (tipo.includes('json')) return { ...cabeca, corpo: await r.json() };
    // Os BYTES, não o texto: `response.text()` come o BOM do começo por
    // especificação, e o BOM é justamente o que precisa ser conferido.
    const bytes = Buffer.from(await r.arrayBuffer());
    return { ...cabeca, bytes, corpo: bytes.toString('utf8') };
  }

  return { pedir, entrar, auditoria, derrubarRegistro: (v) => { registroFora = v; }, fechar: () => new Promise((r) => servidor.close(r)) };
}

// ── acesso ──────────────────────────────────────────────────────────────────

test('sem login não se vê nem a prévia nem a lista', async () => {
  const s = await montar();
  try {
    for (const caminho of ['/api/area/listas', '/api/area/listas/previa?lista=membros&ano=2025', '/api/area/listas/csv?lista=membros&ano=2025']) {
      assert.equal((await s.pedir(caminho)).status, 401, caminho);
    }
    assert.equal(s.auditoria.filter((l) => l.acao === 'listas.emitiu').length, 0);
  } finally { await s.fechar(); }
});

test('logado sem a permissão: vê a prévia, não baixa a lista', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('sem.permissao');

    const opcoes = await s.pedir('/api/area/listas', cookie);
    assert.equal(opcoes.status, 200);
    assert.equal(opcoes.corpo.podeBaixar, false, 'a tela precisa saber que esta conta não baixa');

    const previa = await s.pedir('/api/area/listas/previa?lista=membros&ano=2025', cookie);
    assert.equal(previa.status, 200);
    assert.equal(previa.corpo.linhas, 3);

    const csv = await s.pedir('/api/area/listas/csv?lista=membros&ano=2025', cookie);
    assert.equal(csv.status, 403);
    assert.match(csv.corpo.mensagem, /permiss[ãa]o/i);
    assert.equal(s.auditoria.filter((l) => l.acao === 'listas.emitiu').length, 0, 'recusa não é emissão');
  } finally { await s.fechar(); }
});

// ── a prévia ────────────────────────────────────────────────────────────────

test('a prévia conta linhas, ações e pessoas — e não leva nome nenhum', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/previa?lista=membros&tudo=1', cookie);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.linhas, 4);
    assert.equal(r.corpo.acoes, 2);
    assert.equal(r.corpo.pessoas, 4);
    const texto = JSON.stringify(r.corpo);
    for (const nome of ['Ana', 'Bia', 'Caio', 'Duda', 'Elis']) {
      assert.ok(!texto.includes(nome), `a prévia não pode trazer "${nome}"`);
    }
  } finally { await s.fechar(); }
});

test('prévia sem recorte nenhum é recusada, com mensagem de gente', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/previa?lista=membros', cookie);
    assert.equal(r.status, 400);
    assert.match(r.corpo.mensagem, /Informe o ano/i);
  } finally { await s.fechar(); }
});

test('recorte que não casa com ação nenhuma devolve zero, não a lista toda', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/previa?lista=membros&ano=1999', cookie);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.linhas, 0);
  } finally { await s.fechar(); }
});

// ── a lista ─────────────────────────────────────────────────────────────────

test('com permissão sai o CSV, com nome, contexto da ação e nome de arquivo', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/csv?lista=membros&ano=2025', cookie);
    assert.equal(r.status, 200);
    assert.match(r.tipo, /text\/csv/);
    assert.equal(r.nomeDoArquivo, `lista-membros-equipe-2025-${new Date().toISOString().slice(0, 10)}.csv`);
    assert.deepEqual(r.bytes.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]), 'sem BOM o Excel em português perde o acento');
    assert.match(r.corpo, /Nome;Categoria;Nível;Função na ação/);
    assert.match(r.corpo, /Ana de Teste;Discente;Graduação;ALUNO MEMBRO;EV001-2025;Semana da Extensão;2025;EVENTO;SEMINÁRIO;Capanema/);
    assert.ok(!r.corpo.includes('Caio'), 'público-alvo não entra na lista de membros');
    assert.ok(!r.corpo.includes('Duda'), 'ação de outro ano não entra');
  } finally { await s.fechar(); }
});

test('a lista de público-alvo usa a coluna "Participação"', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/csv?lista=publico&tudo=1', cookie);
    assert.equal(r.status, 200);
    assert.match(r.corpo, /Nome;Categoria;Nível;Participação/);
    assert.match(r.corpo, /Caio de Teste;Discente;Fora do cadastro;OUVINTE/);
    assert.ok(!r.corpo.includes('Ana de Teste'), 'equipe não entra na lista de público');
  } finally { await s.fechar(); }
});

test('filtro por categoria e por código recortam a lista', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const porCategoria = await s.pedir('/api/area/listas/csv?lista=membros&tudo=1&categoria=docente', cookie);
    assert.ok(porCategoria.corpo.includes('Bia de Teste'));
    assert.ok(!porCategoria.corpo.includes('Ana de Teste'));

    const porCodigo = await s.pedir('/api/area/listas/csv?lista=membros&codigo=PJ002-2024', cookie);
    assert.ok(porCodigo.corpo.includes('Duda de Teste'));
    assert.ok(!porCodigo.corpo.includes('Ana de Teste'));
  } finally { await s.fechar(); }
});

// ── o registro ──────────────────────────────────────────────────────────────

test('toda emissão fica registrada com quem, o recorte e o tamanho — sem nome', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    await s.pedir('/api/area/listas/csv?lista=membros&ano=2025', cookie);
    const linha = s.auditoria.find((l) => l.acao === 'listas.emitiu');
    assert.ok(linha, 'a emissão tinha de estar no registro');
    assert.equal(linha.usuario_login, 'com.permissao');
    assert.equal(linha.usuario_nome, 'Quem Pode');
    assert.equal(linha.detalhes.lista, 'membros');
    assert.equal(linha.detalhes.ano, '2025');
    assert.equal(linha.detalhes.linhas, 3);
    assert.equal(linha.detalhes.pessoas, 3);
    const texto = JSON.stringify(linha.detalhes);
    for (const nome of ['Ana', 'Bia', 'Caio', 'Duda', 'Elis']) {
      assert.ok(!texto.includes(nome), `o registro é lido por todos com acesso: não pode trazer "${nome}"`);
    }
  } finally { await s.fechar(); }
});

test('se o registro não grava, a lista não sai', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    s.derrubarRegistro(true);
    const r = await s.pedir('/api/area/listas/csv?lista=membros&ano=2025', cookie);
    assert.equal(r.status, 503);
    assert.match(r.corpo.mensagem, /não foi gerada|registrar/i);
    assert.ok(!String(r.corpo).includes('Ana de Teste'), 'nenhum nome pode escapar quando o registro falha');
  } finally { await s.fechar(); }
});

test('a prévia não entra no registro: contar não é emitir', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    await s.pedir('/api/area/listas/previa?lista=membros&ano=2025', cookie);
    assert.equal(s.auditoria.filter((l) => l.acao === 'listas.emitiu').length, 0);
  } finally { await s.fechar(); }
});

// ── as opções ───────────────────────────────────────────────────────────────

test('as opções trazem anos, modalidades e o aviso sobre a lista que não tem nome', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas', cookie);
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.anos, ['2025', '2024'], 'do mais novo para o mais velho');
    assert.deepEqual(r.corpo.modalidades, ['EVENTO', 'PROJETO']);
    assert.deepEqual(r.corpo.listas.map((l) => l.chave), ['membros', 'publico']);
    assert.match(r.corpo.semNomeGuardado, /Lista de Participantes/);
  } finally { await s.fechar(); }
});

// ── a coluna Nível ──────────────────────────────────────────────────────────

test('a coluna Nível separa graduação, pós, fora do cadastro e não verificado', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/csv?lista=membros&tudo=1', cookie);
    assert.equal(r.status, 200);
    const linhas = r.corpo.split('\r\n');
    assert.match(linhas[0], /^﻿?Nome;Categoria;Nível;/);
    const nivelDe = (quem) => (linhas.find((l) => l.startsWith(quem)) || '').split(';')[2];

    assert.equal(nivelDe('Ana de Teste'), 'Graduação');
    assert.equal(nivelDe('Duda de Teste'), 'Pós-graduação');
    // "Não verificado" é o que distingue ausência de trabalho nosso de
    // característica da pessoa: Elis não tem ficha, não está "fora" de nada.
    assert.equal(nivelDe('Elis de Teste'), 'Não verificado');
    // Docente não recebe rótulo: não há nível acadêmico a dizer de quem ensina.
    assert.equal(nivelDe('Bia de Teste'), '');
  } finally { await s.fechar(); }
});

test('sem a chave do perfil a coluna Nível não sai — e não sai em branco', async () => {
  const s = await montar({ comPerfil: false });
  try {
    const cookie = await s.entrar('com.permissao');

    const opcoes = await s.pedir('/api/area/listas', cookie);
    assert.equal(opcoes.corpo.nivelDisponivel, false, 'a tela precisa saber que a coluna não vem');

    const r = await s.pedir('/api/area/listas/csv?lista=membros&tudo=1', cookie);
    assert.equal(r.status, 200, 'a lista é o que foi pedido: sem nível ela ainda sai');
    assert.match(r.corpo.split('\r\n')[0], /^﻿?Nome;Categoria;Função na ação;/);
    assert.ok(!r.corpo.includes('Não verificado'), 'uma coluna de "não verificado" para todos seria mentira');
    assert.ok(r.corpo.includes('Ana de Teste'), 'os nomes continuam saindo');
  } finally { await s.fechar(); }
});

test('a prévia conta a pós sem dizer de quem — e conta pessoas, não participações', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    const r = await s.pedir('/api/area/listas/previa?lista=membros&tudo=1', cookie);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.comNivel, true);
    assert.deepEqual(r.corpo.pessoasPorNivel, { graduacao: 1, pos: 1, foraDoCadastro: 0, naoVerificado: 1 });
    const texto = JSON.stringify(r.corpo);
    for (const nome of ['Ana', 'Bia', 'Caio', 'Duda', 'Elis']) {
      assert.ok(!texto.includes(nome), `a contagem por nível não pode trazer "${nome}"`);
    }
  } finally { await s.fechar(); }
});

test('o registro da emissão não ganha nível de ninguém', async () => {
  const s = await montar();
  try {
    const cookie = await s.entrar('com.permissao');
    await s.pedir('/api/area/listas/csv?lista=membros&tudo=1', cookie);
    const linha = s.auditoria.find((l) => l.acao === 'listas.emitiu');
    assert.ok(linha);
    // O registro é lido por qualquer conta com acesso à área: ali vale o
    // recorte e o tamanho, nunca um traço de pessoa.
    assert.deepEqual(Object.keys(linha.detalhes).sort(),
      ['acoes', 'ano', 'categoria', 'codigos', 'linhas', 'lista', 'lista_inteira', 'modalidade', 'pessoas'].sort());
  } finally { await s.fechar(); }
});
