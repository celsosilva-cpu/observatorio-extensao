const test = require('node:test');
const assert = require('node:assert');
const L = require('../src/listas-nominais');

// ── o pedido ────────────────────────────────────────────────────────────────

test('pedido sem lista é recusado, e a recusa é mostrável a quem pediu', () => {
  let e = null;
  try { L.validarPedido({ ano: '2025' }); } catch (erro) { e = erro; }
  assert.ok(e, 'tinha de recusar');
  assert.match(e.message, /membros de equipe ou p[úu]blico-alvo/i);
  assert.ok(e.paraQuemPediu, 'a mensagem precisa poder ir para a tela');
  assert.strictEqual(e.status, 400);
});

test('pedido sem nenhum recorte é recusado — campo vazio não vira o acervo inteiro', () => {
  assert.throws(() => L.validarPedido({ lista: 'membros' }), /Informe o ano/i);
});

test('lista inteira sai, mas só quando é pedida de propósito', () => {
  const p = L.validarPedido({ lista: 'membros', tudo: true });
  assert.strictEqual(p.tudo, true);
  assert.strictEqual(p.ano, '');
});

test('ano tem de ter quatro algarismos', () => {
  assert.throws(() => L.validarPedido({ lista: 'publico', ano: '25' }), /quatro algarismos/i);
  assert.strictEqual(L.validarPedido({ lista: 'publico', ano: '2025' }).ano, '2025');
});

test('categoria desconhecida é recusada; as quatro do SIGAA passam', () => {
  assert.throws(() => L.validarPedido({ lista: 'membros', ano: '2025', categoria: 'bolsista' }), /externo, docente, discente ou servidor/i);
  for (const c of L.CATEGORIAS) {
    assert.strictEqual(L.validarPedido({ lista: 'membros', ano: '2025', categoria: c }).categoria, c);
  }
});

test('códigos aceitam vírgula, espaço e quebra de linha, e sobem para maiúscula', () => {
  const p = L.validarPedido({ lista: 'membros', codigo: 'ev001-2025, pj112-2025\nPG003-2024' });
  assert.deepStrictEqual(p.codigos, ['EV001-2025', 'PJ112-2025', 'PG003-2024']);
});

// ── o resumo (sem nome) ─────────────────────────────────────────────────────

test('resumo separa participações de pessoas: cinco linhas de uma pessoa são uma pessoa', () => {
  const pessoas = [
    { codigo: 'EV001-2025', nome: 'Ana Souza', categoria: 'discente' },
    { codigo: 'EV002-2025', nome: 'ANA SOUZA', categoria: 'discente' },
    { codigo: 'EV002-2025', nome: 'Bruno Lima', categoria: 'docente' },
  ];
  const r = L.resumir(pessoas);
  assert.strictEqual(r.linhas, 3);
  assert.strictEqual(r.acoes, 2);
  assert.strictEqual(r.pessoas, 2, 'o mesmo nome em duas ações é uma pessoa');
  assert.strictEqual(r.porCategoria.discente, 2);
  assert.strictEqual(r.porCategoria.docente, 1);
});

test('resumo não devolve nome nenhum — é o que a tela mostra antes de puxar a lista', () => {
  const r = L.resumir([{ codigo: 'EV001-2025', nome: 'Ana Souza', categoria: 'discente' }]);
  assert.ok(!JSON.stringify(r).includes('Ana'), 'o resumo não pode carregar nome');
});

// ── as linhas ───────────────────────────────────────────────────────────────

const ACOES = {
  'EV001-2025': { titulo: 'Semana da Extensão', ano: 2025, tipo: 'EVENTO', tipo_especifico: 'SEMINÁRIO',
    unidade: 'CAMPUS DE CAPANEMA /', situacao: 'CONCLUÍDA', coordenacao: 'Carla Nunes' },
};

test('a coluna do papel muda de nome conforme a tabela de origem', () => {
  assert.ok(L.colunasDe('membros').includes('Função na ação'));
  assert.ok(L.colunasDe('publico').includes('Participação'));
});

test('monta a linha com os dados da ação e traduz a categoria e o campus', () => {
  const { colunas, linhas } = L.montarLinhas(
    [{ codigo: 'EV001-2025', nome: 'Ana Souza', categoria: 'servidor', funcao: 'AUXILIAR TÉCNICO' }],
    ACOES,
    { lista: 'membros', campusDe: (u) => (/CAPANEMA/.test(u) ? 'Capanema' : 'Belém') },
  );
  assert.strictEqual(linhas.length, 1);
  const l = linhas[0];
  assert.strictEqual(l.length, colunas.length, 'linha e cabeçalho precisam ter o mesmo tamanho');
  assert.strictEqual(l[colunas.indexOf('Nome')], 'Ana Souza');
  assert.strictEqual(l[colunas.indexOf('Categoria')], 'Técnico', 'servidor aparece como Técnico, como no resto do site');
  assert.strictEqual(l[colunas.indexOf('Função na ação')], 'AUXILIAR TÉCNICO');
  assert.strictEqual(l[colunas.indexOf('Título')], 'Semana da Extensão');
  assert.strictEqual(l[colunas.indexOf('Campus')], 'Capanema');
  assert.strictEqual(l[colunas.indexOf('Coordenação')], 'Carla Nunes');
});

test('pessoa de ação que não está no mapa continua saindo, só sem os dados da ação', () => {
  const { colunas, linhas } = L.montarLinhas(
    [{ codigo: 'PS999-2024', nome: 'Ana Souza', categoria: 'discente', funcao: '' }],
    ACOES, { lista: 'publico' },
  );
  assert.strictEqual(linhas.length, 1, 'não se perde gente por falta do título da ação');
  assert.strictEqual(linhas[0][colunas.indexOf('Nome')], 'Ana Souza');
  assert.strictEqual(linhas[0][colunas.indexOf('Título')], '');
});

test('nome e função vazios não viram "null" nem "undefined" na planilha', () => {
  const { colunas, linhas } = L.montarLinhas(
    [{ codigo: 'EV001-2025', nome: null, categoria: 'externo', funcao: undefined }],
    ACOES, { lista: 'membros' },
  );
  assert.strictEqual(linhas[0][colunas.indexOf('Nome')], '');
  assert.strictEqual(linhas[0][colunas.indexOf('Função na ação')], '');
});

// ── o CSV ───────────────────────────────────────────────────────────────────

test('CSV sai com BOM e ponto e vírgula, como o do site', () => {
  const csv = L.paraCsv({ colunas: ['Nome', 'Categoria'], linhas: [['Ana Souza', 'Discente']] });
  assert.ok(csv.startsWith('﻿'), 'sem BOM o Excel em português perde o acento');
  assert.ok(csv.includes('Nome;Categoria'));
  assert.ok(csv.includes('\r\n'));
});

test('CSV protege campo com ponto e vírgula, aspas ou quebra de linha', () => {
  const csv = L.paraCsv({ colunas: ['Nome'], linhas: [['Souza; Ana'], ['Ana "Aninha" Souza'], ['Ana\nSouza']] });
  assert.ok(csv.includes('"Souza; Ana"'), 'o ponto e vírgula do nome não pode virar outra coluna');
  assert.ok(csv.includes('"Ana ""Aninha"" Souza"'));
  assert.ok(csv.includes('"Ana\nSouza"'));
});

// ── nome do arquivo e registro ──────────────────────────────────────────────

test('nome do arquivo diz o recorte e a data, sem acento', () => {
  const n = L.nomeDoArquivo(L.validarPedido({ lista: 'publico', ano: '2025', tipo: 'EVENTO' }), new Date('2026-11-30T12:00:00Z'));
  assert.strictEqual(n, 'lista-publico-alvo-2025-evento-2026-11-30.csv');
  assert.ok(!/[^\x20-\x7e]/.test(n), 'o nome do arquivo não leva acento');
});

test('o registro de atividades guarda o recorte e o tamanho, e nome nenhum', () => {
  const pedido = L.validarPedido({ lista: 'membros', ano: '2025' });
  const d = L.paraAuditoria(pedido, L.resumir([{ codigo: 'EV001-2025', nome: 'Ana Souza', categoria: 'discente' }]));
  assert.strictEqual(d.lista, 'membros');
  assert.strictEqual(d.ano, '2025');
  assert.strictEqual(d.linhas, 1);
  assert.strictEqual(d.pessoas, 1);
  assert.ok(!JSON.stringify(d).includes('Ana'), 'o registro é lido por todos que têm acesso: não leva nome');
});

test('o registro marca quando a lista inteira foi pedida', () => {
  const d = L.paraAuditoria(L.validarPedido({ lista: 'membros', tudo: true }), L.resumir([]));
  assert.strictEqual(d.lista_inteira, true);
});

// ── as três telas do SIGAA ──────────────────────────────────────────────────

test('só existem duas listas: a de Participantes (a do CPF) não tem nome guardado', () => {
  assert.deepStrictEqual(Object.keys(L.LISTAS).sort(), ['membros', 'publico']);
  assert.throws(() => L.validarPedido({ lista: 'participantes', ano: '2025' }));
});

// ── a coluna Nível ──────────────────────────────────────────────────────────

test('a coluna Nível só entra quando há como preenchê-la', () => {
  const sem = L.colunasDe('membros');
  const com = L.colunasDe('membros', { comNivel: true });
  assert.deepEqual(sem.slice(0, 3), ['Nome', 'Categoria', 'Função na ação']);
  assert.deepEqual(com.slice(0, 4), ['Nome', 'Categoria', 'Nível', 'Função na ação']);
  assert.equal(com.length, sem.length + 1, 'uma coluna a mais, nenhuma a menos');
});

test('o rótulo do nível distingue "não achado" de "não procurado"', () => {
  assert.equal(L.rotuloDeNivel('discente', 'graduacao'), 'Graduação');
  assert.equal(L.rotuloDeNivel('discente', 'pos-graduacao'), 'Pós-graduação');
  // Procurado nos dois módulos do SIGAA e inexistente nos dois.
  assert.equal(L.rotuloDeNivel('discente', 'fora-do-cadastro'), 'Fora do cadastro');
  // Nunca procurado: é lacuna da coleta, não característica da pessoa. É o caso
  // de quase todo o público-alvo, e confundir os dois faria o SIGAA parecer
  // certo ao chamar de discente quem não é.
  assert.equal(L.rotuloDeNivel('discente', null), 'Não verificado');
  assert.equal(L.rotuloDeNivel('discente', 'coisa-que-nao-existe'), 'Não verificado');
  // Quem não é discente não tem nível acadêmico a declarar.
  ['docente', 'servidor', 'externo'].forEach((c) => assert.equal(L.rotuloDeNivel(c, 'graduacao'), ''));
});

test('o nível na prévia conta PESSOAS, não participações', () => {
  const pessoas = [
    { codigo: 'EV001-2025', nome: 'Pós Repetida', categoria: 'discente' },
    { codigo: 'EV002-2025', nome: 'Pós Repetida', categoria: 'discente' },
    { codigo: 'EV003-2025', nome: 'Pós Repetida', categoria: 'discente' },
    { codigo: 'EV001-2025', nome: 'Da Graduação', categoria: 'discente' },
    { codigo: 'EV001-2025', nome: 'Quem Coordena', categoria: 'docente' },
  ];
  const nivelDe = (n) => (n === 'Pós Repetida' ? 'pos-graduacao' : 'graduacao');
  const r = L.resumir(pessoas, { nivelDe });
  assert.equal(r.linhas, 5, 'cinco participações');
  assert.equal(r.pessoas, 3, 'três pessoas');
  assert.deepEqual(r.pessoasPorNivel, { graduacao: 1, pos: 1, foraDoCadastro: 0, naoVerificado: 0 },
    'quem está em três ações é um da pós, não três');
});

test('sem nivelDe a prévia não inventa a contagem por nível', () => {
  const r = L.resumir([{ codigo: 'EV001-2025', nome: 'Alguém', categoria: 'discente' }]);
  assert.equal(r.pessoasPorNivel, undefined);
});
