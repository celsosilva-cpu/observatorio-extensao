// Os dados institucionais: as regras de uma alteração e as rotas que a gravam.
// O "repositório" é de mentira; nada sai da máquina. Números e nomes inventados.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const express = require('express');

const inst = require('../src/institucional');
const rotas = require('../src/api/rotas/institucional');

// Um instante, e não "a meia-noite de onde o teste roda": meio-dia de 30 nov 2026 em Belém.
const AGORA = new Date('2026-11-30T15:00:00Z');
const arquivo = () => ({
  _leia_primeiro: 'explicação do arquivo',
  fonte: 'Relatórios de Gestão',
  atualizado: '08 nov 2026',
  matriculados: {
    2024: { valor: 7019, referencia: '2024.1', status: 'a-confirmar', fonte: 'RG 2024, p. 54', nota: 'ressalva', porCampus: { Belém: 3000 } },
    2025: { valor: 12220, referencia: 'ativos', status: 'ilustrativo', fonte: 'RG 2025' },
  },
  estudantesAtivos: { 2025: { valor: 12220, status: 'confirmado', fonte: 'RG 2025, p. 10' } },
  cursosGraduacao: { 2025: { presenciais: 40, ead: 1, licenciaturas: null, bacharelados: null, status: 'confirmado', fonte: 'RG 2025' } },
  pibex: { 2025: { bolsas: 60, valorMensal: 700, distribuicao: { ampla: 33 }, status: 'confirmado', fonte: 'Relatório PROEX' }, _leia: 'nota da série' },
  ibeuRespostas: { PG1: { resposta: true } },
  pendencias: ['Confirmar 2025'],
});

// ── as regras ───────────────────────────────────────────────────────────────
test('descreve as séries com os campos que elas têm, e deixa de fora o que não é editável', () => {
  const d = inst.descrever(arquivo());
  assert.deepEqual(d.series.map((s) => s.chave), ['matriculados', 'estudantesAtivos', 'cursosGraduacao', 'pibex']);
  const mat = d.series[0];
  assert.deepEqual(mat.campos.map((c) => `${c.chave}:${c.tipo}`), ['valor:numero', 'referencia:texto', 'status:situacao', 'fonte:texto', 'nota:texto']);
  assert.deepEqual(mat.anos['2024'].detalhes, ['porCampus'], 'o detalhamento por campus é avisado, não editado');
  assert.equal(mat.anos['2024'].valores.porCampus, undefined);
  assert.deepEqual(d.series[2].campos.filter((c) => c.tipo === 'numero').map((c) => c.chave), ['presenciais', 'ead', 'licenciaturas', 'bacharelados'],
    'campo que só tem "sem valor" continua sendo número');
  assert.deepEqual(d.pendencias, ['Confirmar 2025']);
  assert.equal(JSON.stringify(d).includes('ibeuRespostas'), false);
});

test('alterar um número: muda só aquilo, guarda o antes e o depois, e carimba a data', () => {
  const antes = arquivo();
  const r = inst.aplicar(antes, { serie: 'matriculados', ano: '2025', campos: { valor: 8100, status: 'confirmado', fonte: 'PROEN, ofício 12/2026' } }, { agora: AGORA });
  assert.deepEqual(r.antes, { valor: 12220, status: 'ilustrativo', fonte: 'RG 2025' });
  assert.deepEqual(r.depois, { valor: 8100, status: 'confirmado', fonte: 'PROEN, ofício 12/2026' });
  assert.equal(r.novo.matriculados['2025'].referencia, 'ativos', 'o que não foi enviado fica como estava');
  assert.equal(r.novo.atualizado, '30 nov 2026');
  assert.deepEqual(r.novo.matriculados['2024'], antes.matriculados['2024'], 'os outros anos não mudam');
  assert.deepEqual(r.novo.ibeuRespostas, antes.ibeuRespostas);
  assert.equal(antes.matriculados['2025'].valor, 12220, 'o arquivo recebido não é alterado');
  assert.equal(r.entraNoDados, false);
  assert.equal(inst.aplicar(antes, { serie: 'estudantesAtivos', ano: 2025, campos: { valor: 12300 } }, { agora: AGORA }).entraNoDados, true);
});

test('o dia do carimbo e o ano-limite são os de Belém, seja qual for o relógio do servidor', () => {
  // O servidor vive no horário universal, três horas adiante de Belém. Às 22h30
  // de 30 de novembro daqui, o relógio dele já marca 1º de dezembro; às 22h30 de
  // 31 de dezembro, já marca o ano seguinte.
  const modulo = path.join(__dirname, '..', 'src', 'institucional', 'index.js');
  const codigo = [
    `const inst = require(${JSON.stringify(modulo)});`,
    `const arquivo = ${JSON.stringify(arquivo())};`,
    "const pedir = (ano, agora) => inst.aplicar(arquivo, { serie: 'matriculados', ano, campos: { valor: 8100, status: 'confirmado', fonte: 'PROEN' } }, { agora: new Date(agora) });",
    "let recusa = '';",
    "try { pedir(2099, '2027-01-01T01:30:00Z'); } catch (e) { recusa = e.message; }",
    "process.stdout.write(pedir(2025, '2026-12-01T01:30:00Z').novo.atualizado + ' | ' + recusa);",
  ].join(' ');
  for (const TZ of ['America/Belem', 'UTC', 'Asia/Tokyo']) {
    const saida = execFileSync(process.execPath, ['-e', codigo], { env: { ...process.env, TZ } }).toString();
    assert.equal(saida, '30 nov 2026 | Ano inválido: use um ano entre 2000 e 2027.', TZ);
  }
});

test('ano novo entra em ordem, e as notas da série continuam no fim', () => {
  const r = inst.aplicar(arquivo(), { serie: 'pibex', ano: 2026, campos: { bolsas: 70, valorMensal: 700, status: 'a-confirmar', fonte: 'Edital 01/2026' } }, { agora: AGORA });
  assert.equal(r.anoNovo, true);
  assert.deepEqual(Object.keys(r.novo.pibex), ['2025', '2026', '_leia']);
  const antigo = inst.aplicar(arquivo(), { serie: 'matriculados', ano: 2023, campos: { valor: 6900, status: 'confirmado', fonte: 'RG 2023' } }, { agora: AGORA });
  assert.deepEqual(Object.keys(antigo.novo.matriculados), ['2023', '2024', '2025']);
});

test('detalhamento não é tocado nem apagado por uma alteração do ano', () => {
  const r = inst.aplicar(arquivo(), { serie: 'matriculados', ano: 2024, campos: { status: 'confirmado' } }, { agora: AGORA });
  assert.deepEqual(r.novo.matriculados['2024'].porCampus, { Belém: 3000 });
  assert.throws(() => inst.aplicar(arquivo(), { serie: 'matriculados', ano: 2024, campos: { porCampus: 5 } }), /detalhamento próprio/);
});

test('campo em branco: texto é retirado; número que já existia fica "sem valor"', () => {
  const r = inst.aplicar(arquivo(), { serie: 'matriculados', ano: 2024, campos: { nota: '' } }, { agora: AGORA });
  assert.equal('nota' in r.novo.matriculados['2024'], false);
  assert.deepEqual(r.antes, { nota: 'ressalva' });
  const c = inst.aplicar(arquivo(), { serie: 'cursosGraduacao', ano: 2025, campos: { ead: '', licenciaturas: 12 } }, { agora: AGORA });
  assert.equal(c.novo.cursosGraduacao['2025'].ead, null);
  assert.equal(c.novo.cursosGraduacao['2025'].licenciaturas, 12);
});

test('recusa o que estragaria o site, dizendo por quê', () => {
  const a = arquivo();
  const erra = (pedido, padrao) => assert.throws(() => inst.aplicar(a, pedido, { agora: AGORA }), (e) => e.paraQuemPediu && padrao.test(e.message), JSON.stringify(pedido));
  erra({ serie: 'ibeuRespostas', ano: 2025, campos: { valor: 1 } }, /Série desconhecida/);
  erra({ serie: '__proto__', ano: 2025, campos: { valor: 1 } }, /Série desconhecida/);
  erra({ serie: 'constructor', ano: 2025, campos: { valor: 1 } }, /Série desconhecida/);
  erra({ serie: 'matriculados', ano: 2025, campos: { status: 'constructor' } }, /Escolha a situação/);
  erra({ serie: 'matriculados', ano: '25', campos: { valor: 1 } }, /Ano inválido/);
  erra({ serie: 'matriculados', ano: 2031, campos: { valor: 1 } }, /Ano inválido/);
  erra({ serie: 'matriculados', ano: 2025, campos: { valor: -5 } }, /número, zero ou maior/);
  erra({ serie: 'matriculados', ano: 2025, campos: { valor: 'muitos' } }, /sem ponto de milhar/);
  erra({ serie: 'matriculados', ano: 2025, campos: { valor: '12.220' } }, /sem ponto de milhar/);
  erra({ serie: 'matriculados', ano: 2025, campos: { inventado: 3 } }, /não tem o campo/);
  erra({ serie: 'matriculados', ano: 2025, campos: { status: 'certeza' } }, /Escolha a situação/);
  erra({ serie: 'matriculados', ano: 2025, campos: { fonte: '' } }, /Informe a fonte/);
  erra({ serie: 'matriculados', ano: 2026, campos: { valor: 9000, status: 'confirmado' } }, /Informe a fonte/);
  erra({ serie: 'matriculados', ano: 2026, campos: { status: 'confirmado', fonte: 'RG 2026' } }, /ao menos um número/);
  erra({ serie: 'matriculados', ano: 2025, campos: { valor: 12220 } }, /Nada mudou/);
  erra({ serie: 'matriculados', ano: 2025, campos: { nota: 'x'.repeat(1501) } }, /longo demais/);
  assert.equal(inst.aplicar(a, { serie: 'matriculados', ano: 2025, campos: { valor: '8100,5' } }, { agora: AGORA }).depois.valor, 8100.5, 'vírgula decimal é aceita');
});

test('o arquivo é gravado sempre no mesmo formato', () => {
  const t = inst.serializar(arquivo());
  assert.equal(t.endsWith('}\n'), true);
  assert.equal(inst.serializar(JSON.parse(t)), t);
});

// ── as rotas ────────────────────────────────────────────────────────────────
async function montar({ token = true, coletaRodando = false, registroFora = false } = {}) {
  const estado = { conteudo: Buffer.from(inst.serializar(arquivo())), versao: 'v1', commits: [], linhas: [], publicacoes: [], recusarGravacao: false };
  const usuarios = {
    'area_sessao=ana': { id: 1, login: 'ana.teste', nome: 'Ana de Teste', permissoes: ['institucional.editar'] },
    'area_sessao=bia': { id: 2, login: 'bia.teste', nome: 'Bia de Teste', permissoes: [] },
  };
  const area = {
    temPermissao: (u, p) => Array.isArray(u?.permissoes) && u.permissoes.includes(p),
    exigirUsuario: (req, res, next) => { const u = usuarios[req.headers.cookie || '']; if (!u) return res.status(401).json({ ok: false }); req.usuario = u; next(); },
    registrarOuFalhar: async (l) => { if (registroFora) throw new Error('banco fora'); estado.linhas.push(l); },
    registrar: async (l) => { estado.linhas.push(l); },
  };
  const publicador = {
    podeEditar: () => token,
    estaPublicando: () => false,
    lerEditavel: async () => ({ conteudo: estado.conteudo, versao: estado.versao }),
    gravarEditavel: async (_arq, conteudo, { versao, mensagem }) => {
      if (estado.recusarGravacao || versao !== estado.versao) throw Object.assign(new Error('GitHub respondeu 409'), { status: 409, mudouNoMeio: true });
      estado.conteudo = Buffer.from(conteudo); estado.versao = `v${estado.commits.length + 2}`;
      estado.commits.push(mensagem);
      return { commit: 'abcdef1234567', versao: estado.versao };
    },
  };
  const automatica = { depoisDaColeta: async (o) => { estado.publicacoes.push(o); return { publicado: true }; } };
  const orquestrador = { estaRodando: () => coletaRodando };

  const app = express();
  app.use(express.json());
  rotas.registrar(app, { area, publicador, automatica, orquestrador });
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const pedir = async (metodo, corpo, como = 'ana') => {
    const r = await fetch(`${base}/api/area/institucional`, { method: metodo,
      headers: { 'Content-Type': 'application/json', ...(como ? { Cookie: `area_sessao=${como}` } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };
  return { pedir, estado, fechar: () => new Promise((r) => servidor.close(r)) };
}

test('ler: qualquer conta lê; só quem tem a permissão vê que pode editar', async () => {
  const t = await montar();
  try {
    assert.equal((await t.pedir('GET', null, null)).status, 401);
    const ana = await t.pedir('GET');
    assert.equal(ana.corpo.podeEditar, true);
    assert.equal(ana.corpo.versao, 'v1');
    assert.equal(ana.corpo.series[0].anos['2025'].valores.valor, 12220);
    assert.equal((await t.pedir('GET', null, 'bia')).corpo.podeEditar, false);
  } finally { await t.fechar(); }
});

test('gravar: só com permissão; commit no nome de quem fez; antes e depois no registro', async () => {
  const t = await montar();
  try {
    const pedido = { serie: 'matriculados', ano: 2025, campos: { valor: 8100, status: 'confirmado', fonte: 'PROEN, ofício 12/2026' }, versao: 'v1' };
    assert.equal((await t.pedir('POST', pedido, 'bia')).status, 403);
    assert.deepEqual(t.estado.commits, []);

    const r = await t.pedir('POST', pedido);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.publicacao, 'nao-precisa', 'matriculados é lido direto pelas páginas');
    assert.equal(JSON.parse(t.estado.conteudo).matriculados['2025'].valor, 8100);
    assert.match(t.estado.commits[0], /Matriculados na graduação 2025/);
    assert.match(t.estado.commits[0], /Alterado por Ana de Teste/);
    assert.deepEqual(t.estado.linhas.map((l) => `${l.acao}:${l.usuario.login}`), ['institucional.pedido:ana.teste', 'institucional.gravado:ana.teste']);
    assert.deepEqual(t.estado.linhas[0].detalhes.antes, { valor: 12220, status: 'ilustrativo', fonte: 'RG 2025' });
    assert.deepEqual(t.estado.linhas[0].detalhes.depois, { valor: 8100, status: 'confirmado', fonte: 'PROEN, ofício 12/2026' });
  } finally { await t.fechar(); }
});

test('série que entra nos dados do site dispara a publicação; com coleta rodando, fica para o fim dela', async () => {
  const t = await montar();
  try {
    const r = await t.pedir('POST', { serie: 'estudantesAtivos', ano: 2025, campos: { valor: 12300 }, versao: 'v1' });
    assert.equal(r.corpo.publicacao, 'iniciada');
    assert.equal(t.estado.publicacoes[0].pedidaPor.usuario.login, 'ana.teste');
  } finally { await t.fechar(); }
  const ocupado = await montar({ coletaRodando: true });
  try {
    const r = await ocupado.pedir('POST', { serie: 'estudantesAtivos', ano: 2025, campos: { valor: 12300 }, versao: 'v1' });
    assert.equal(r.corpo.publicacao, 'depois');
    assert.deepEqual(ocupado.estado.publicacoes, []);
  } finally { await ocupado.fechar(); }
});

test('outra pessoa gravou no meio: recusa em vez de passar por cima', async () => {
  const t = await montar();
  try {
    const velho = await t.pedir('POST', { serie: 'matriculados', ano: 2025, campos: { valor: 8100 }, versao: 'versao-antiga' });
    assert.equal(velho.status, 409);
    assert.match(velho.corpo.mensagem, /alterados por outra pessoa/);
    t.estado.recusarGravacao = true;   // a versão batia ao ler, mas mudou antes de gravar
    const corrida = await t.pedir('POST', { serie: 'matriculados', ano: 2025, campos: { valor: 8100 }, versao: 'v1' });
    assert.equal(corrida.status, 409);
    assert.deepEqual(t.estado.commits, []);
    assert.equal(t.estado.linhas.at(-1).acao, 'institucional.nao-gravado', 'o pedido registrado ganha o desfecho');
  } finally { await t.fechar(); }
});

test('entrada ruim, registro fora do ar ou servidor sem a chave: nada é gravado', async () => {
  const t = await montar();
  try {
    const ruim = await t.pedir('POST', { serie: 'matriculados', ano: 2025, campos: { valor: -1 }, versao: 'v1' });
    assert.equal(ruim.status, 400);
    assert.deepEqual(t.estado.linhas, [], 'pedido inválido não vai para o registro');
  } finally { await t.fechar(); }
  const semRegistro = await montar({ registroFora: true });
  try {
    assert.equal((await semRegistro.pedir('POST', { serie: 'matriculados', ano: 2025, campos: { valor: 8100 }, versao: 'v1' })).status, 503);
    assert.deepEqual(semRegistro.estado.commits, []);
  } finally { await semRegistro.fechar(); }
  const semChave = await montar({ token: false });
  try {
    const r = await semChave.pedir('GET');
    assert.equal(r.corpo.disponivel, false);
  } finally { await semChave.fechar(); }
});
