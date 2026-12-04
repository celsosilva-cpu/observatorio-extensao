// O que pode sair da linha de resultado da busca de discente.
//
// O risco aqui não é quebrar: é VAZAR. A linha tem nome e matrícula ao lado do
// curso, e a função existe para devolver o curso sem levar o resto. O segundo
// risco é ler pela POSIÇÃO da coluna — o SIGAA já mudou ordem de coluna antes,
// e aí a função devolveria o nome da pessoa no lugar do programa, calada.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/historico/linha-busca-discente');

const LINHA = {
  cabecalho: ['Matrícula', 'Nome', 'Curso', 'Nível', 'Situação'],
  valores: ['2024100001', 'MARIA DE TESTE', 'AGRONOMIA', 'MESTRADO', 'ATIVO'],
};

test('nome e matrícula não saem da linha', () => {
  const cols = L.colunasPublicaveis(LINHA);
  assert.deepEqual(Object.keys(cols), ['Curso', 'Nível', 'Situação']);
  const texto = JSON.stringify(cols);
  assert.ok(!texto.includes('MARIA'), 'o nome não pode sair');
  assert.ok(!texto.includes('2024100001'), 'a matrícula não pode sair');
});

test('CPF, e-mail, documento e passaporte também são recusados', () => {
  const linha = {
    cabecalho: ['CPF', 'E-mail', 'Documento', 'Passaporte', 'Identidade', 'Curso'],
    valores: ['000.000.000-00', 'a@b.c', 'RG 1', 'XX1', 'ID', 'ZOOTECNIA - DOUTORADO'],
  };
  assert.deepEqual(L.colunasPublicaveis(linha), { Curso: 'ZOOTECNIA - DOUTORADO' });
});

test('o programa é achado pelo rótulo, não pela posição da coluna', () => {
  assert.equal(L.programaDaLinha(LINHA), 'AGRONOMIA');
  // Mesma linha com as colunas em outra ordem: tem de dar o mesmo resultado.
  const trocada = {
    cabecalho: ['Curso', 'Matrícula', 'Nome', 'Situação'],
    valores: ['AGRONOMIA', '2024100001', 'MARIA DE TESTE', 'ATIVO'],
  };
  assert.equal(L.programaDaLinha(trocada), 'AGRONOMIA');
  // E "Programa" vale como rótulo alternativo.
  assert.equal(L.programaDaLinha({ cabecalho: ['Programa'], valores: ['SAÚDE ANIMAL'] }), 'SAÚDE ANIMAL');
});

test('sem rótulo conhecido devolve null em vez de chutar a primeira coluna', () => {
  const sem = { cabecalho: ['Algo', 'Outra coisa'], valores: ['X', 'Y'] };
  assert.equal(L.programaDaLinha(sem), null);
});

test('mestrado e doutorado são lidos do texto; o que não diz fica null', () => {
  assert.equal(L.nivelDoTexto('AGRONOMIA - MESTRADO'), 'MESTRADO');
  assert.equal(L.nivelDoTexto('Mestrado Profissional em Rede'), 'MESTRADO');
  assert.equal(L.nivelDoTexto('DOUTORADO EM SAÚDE ANIMAL'), 'DOUTORADO');
  assert.equal(L.nivelDoTexto('Doutorado'), 'DOUTORADO');
  // Sigla de programa não diz o nível — e inventar "mestrado" porque é o mais
  // comum seria publicar palpite como medida.
  assert.equal(L.nivelDoTexto('PPGAD'), null);
  assert.equal(L.nivelDoTexto(''), null);
  assert.equal(L.nivelDoTexto(null), null);
});

test('o nível pode vir de outra coluna quando o nome do curso não diz', () => {
  const linha = { cabecalho: ['Curso', 'Nível'], valores: ['PPGAD', 'DOUTORADO'] };
  assert.equal(L.programaDaLinha(linha), 'PPGAD');
  assert.equal(L.nivelDaLinha(linha), 'DOUTORADO');
});

test('linha ausente ou vazia não explode', () => {
  assert.deepEqual(L.colunasPublicaveis(null), {});
  assert.deepEqual(L.colunasPublicaveis({}), {});
  assert.equal(L.programaDaLinha(null), null);
  assert.equal(L.nivelDaLinha(null), null);
});

test('coluna com rótulo mas sem valor não entra', () => {
  const linha = { cabecalho: ['Curso', 'Nível', 'Situação'], valores: ['AGRONOMIA', '', undefined] };
  assert.deepEqual(L.colunasPublicaveis(linha), { Curso: 'AGRONOMIA' });
});

// ── o cabeçalho real da pós, visto em 01/12/2026 ────────────────────────────
// A busca no módulo Stricto devolve isto (duas colunas sem rótulo incluídas):
//     | Matrícula | | Aluno | Nome Social | Status |
// Dois aprendizados ficaram guardados aqui: a coluna do nome NÃO se chama
// "Nome", e o programa NÃO está na linha de resultado — está na ficha.

const CABECALHO_REAL_DA_POS = ['', 'Matrícula', '', 'Aluno', 'Nome Social', 'Status'];

test('a coluna "Aluno" é o nome e não sai — foi o defeito achado rodando', () => {
  const linha = {
    cabecalho: CABECALHO_REAL_DA_POS,
    valores: ['', '2024200002', '', 'JOÃO DE TESTE', 'JOANA DE TESTE', 'ATIVO'],
  };
  const cols = L.colunasPublicaveis(linha);
  const texto = JSON.stringify(cols);
  assert.ok(!texto.includes('JOÃO'), 'o nome vem sob o rótulo "Aluno" e não pode sair');
  assert.ok(!texto.includes('JOANA'), 'nome social também é nome');
  assert.ok(!texto.includes('2024200002'));
  assert.deepEqual(Object.keys(cols), ['Status']);
});

test('na busca da pós não há programa: a função diz null em vez de pegar outra coluna', () => {
  const linha = {
    cabecalho: CABECALHO_REAL_DA_POS,
    valores: ['', '2024200002', '', 'JOÃO DE TESTE', '', 'ATIVO'],
  };
  assert.equal(L.programaDaLinha(linha), null, 'sem coluna de curso, nada a devolver');
  assert.equal(L.nivelDaLinha(linha), null, 'e nada de deduzir nível do nome da pessoa');
});

test('rótulo que ninguém autorizou não sai, mesmo sem parecer identificador', () => {
  const linha = {
    cabecalho: ['Curso', 'Coluna Nova do SIGAA', 'Observação'],
    valores: ['AGRONOMIA - MESTRADO', 'qualquer coisa', 'outra coisa'],
  };
  assert.deepEqual(L.colunasPublicaveis(linha), { Curso: 'AGRONOMIA - MESTRADO' },
    'o que não está na lista de permitidas fica de fora por padrão');
});

// ── o campo "Curso" carrega quatro informações ──────────────────────────────
// Os dois formatos abaixo são reais, vistos na tela em 01/12/2026.

test('separa nível, programa, sigla e campus do campo Curso', () => {
  assert.deepEqual(L.partesDoCurso('MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM'), {
    nivel: 'MESTRADO', nome: 'AGRONOMIA', sigla: 'PPGAGRO', campus: 'BELÉM',
    texto: 'MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM',
  });
});

test('o campus com hífen no nome não se parte ao meio', () => {
  // Tomé-Açu foi o caso que mostrou que separar por hífen simples quebraria:
  // o corte é no " - " com espaços, e o hífen de TOMÉ-AÇU não tem espaço.
  const p = L.partesDoCurso('MESTRADO PROFISSIONAL EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU');
  assert.equal(p.campus, 'TOMÉ-AÇU');
  assert.equal(p.sigla, 'PROFIAP');
  assert.equal(p.nivel, 'MESTRADO');
  assert.equal(p.nome, 'ADMINISTRAÇÃO PÚBLICA - PROFIAP');
});

// Visto na varredura de 01/12/2026, em 9 pessoas: o nível vem com um
// qualificador no meio. Mestrado profissional é mestrado, e integrado também —
// um leitor que exija o nível colado ao "EM" joga essa gente em "sem nível".
test('qualificador entre o nível e o "EM" não apaga o nível', () => {
  const i = L.partesDoCurso('MESTRADO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS');
  assert.equal(i.nivel, 'MESTRADO');
  assert.equal(i.nome, 'ZOOTECNIA NOS TRÓPICOS');
  assert.equal(L.partesDoCurso('DOUTORADO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS/PPGIZT - PARAUAPEBAS').nivel, 'DOUTORADO');
});

// Quando a ficha vem sem o campo, o coletor grava esta frase. Ela não pode
// virar um programa com nome esquisito: sem sigla, quem agrupa a ignora.
test('a frase de ficha sem curso não vira programa', () => {
  assert.equal(L.partesDoCurso('(a ficha não trouxe o curso)').sigla, null);
  assert.equal(L.partesDoCurso('(a ficha não trouxe o curso)').nivel, null);
});

test('mestrado e doutorado do mesmo programa passam a somar', () => {
  const m = L.partesDoCurso('MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM');
  const d = L.partesDoCurso('DOUTORADO EM AGRONOMIA/PPGAGRO - BELÉM');
  assert.equal(m.sigla, d.sigla, 'é o mesmo programa');
  assert.notEqual(m.nivel, d.nivel, 'em níveis diferentes');
  assert.equal(d.campus, 'BELÉM');
});

test('curso sem sigla, sem campus ou vazio não inventa campo', () => {
  assert.deepEqual(L.partesDoCurso('MESTRADO EM CIÊNCIAS FLORESTAIS'),
    { nivel: 'MESTRADO', nome: 'CIÊNCIAS FLORESTAIS', sigla: null, campus: null, texto: 'MESTRADO EM CIÊNCIAS FLORESTAIS' });
  const so = L.partesDoCurso('PPGAD');
  assert.equal(so.nivel, null, 'sigla sozinha não diz o nível');
  assert.equal(so.nome, 'PPGAD');
  assert.equal(L.partesDoCurso(''), null);
  assert.equal(L.partesDoCurso(null), null);
});

// ── o SEGUNDO formato do campo Curso ────────────────────────────────────────
// Visto em 04/12/2026, ao varrer as ações que entraram na base depois da
// primeira passada. O SIGAA escreve o mesmo dado de dois jeitos.

test('o formato sem sigla não inventa campus com o nome do programa', () => {
  const p = L.partesDoCurso('MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA');
  assert.equal(p.nivel, 'MESTRADO');
  assert.equal(p.nome, 'AGRONOMIA');
  assert.equal(p.sigla, null, 'este formato não traz sigla');
  // O defeito que isto guarda: cortar no último " - " fazia o relatório listar
  // "Programa de Pós-Graduação em Agronomia" na lista de CAMPI, em 12 pessoas.
  assert.equal(p.campus, null, 'nome de programa não é lugar');
});

test('os dois formatos descrevem o mesmo programa', () => {
  const comSigla = L.partesDoCurso('MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM');
  const semSigla = L.partesDoCurso('MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA');
  assert.equal(comSigla.nome, semSigla.nome, 'é por aqui que um se liga ao outro');
  assert.equal(comSigla.nivel, semSigla.nivel);
});

test('"INTEGRADO EM" não atrapalha o nome', () => {
  const p = L.partesDoCurso('MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO INTEGRADO EM ZOOTECNIA NOS TRÓPICOS');
  assert.equal(p.nome, 'ZOOTECNIA NOS TRÓPICOS');
  assert.equal(p.campus, null);
});

test('campus de verdade continua saindo', () => {
  // A guarda nova não pode engolir o caso normal.
  assert.equal(L.partesDoCurso('MESTRADO EM CIÊNCIAS FLORESTAIS/PPGCF - BELÉM').campus, 'BELÉM');
  assert.equal(L.partesDoCurso('MESTRADO PROFISSIONAL EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU').campus, 'TOMÉ-AÇU');
});
