'use strict';
// Guarda a régua de dado pessoal dos arquivos da página de Relatórios
// (docs/proposta-pagina-relatorios.md, seção 2). Esses arquivos vão para um
// site aberto: o teste existe para que uma mudança no gerador não publique,
// sem querer, o que nunca pode sair.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'site', 'observatorio', 'relatorios');
const ler = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8'));
const ARQUIVOS = ['acoes.json', 'produtos.json', 'equipe.json'];

// O que nunca pode aparecer como COLUNA, em qualquer arquivo.
const PROIBIDAS = /cpf|raç|rac[ae]|cor\b|g[êe]nero|sexo|defici|cota|renda|quilombol|ind[íi]gen|matr[íi]cula|e-?mail|telefone|endere|nascimento|siape/i;

test('os três arquivos existem e têm o formato colunar', () => {
  for (const nome of ARQUIVOS) {
    const a = ler(nome);
    assert.ok(Array.isArray(a.colunas) && a.colunas.length, `${nome}: sem colunas`);
    assert.ok(Array.isArray(a.linhas) && a.linhas.length, `${nome}: sem linhas`);
    assert.ok(a.linhas.every((l) => l.length === a.colunas.length), `${nome}: linha com tamanho diferente do cabeçalho`);
    assert.ok(a.oQueE && a.gerado, `${nome}: sem o cabeçalho que explica o arquivo`);
  }
});

test('nenhuma coluna de dado pessoal sensível', () => {
  for (const nome of ARQUIVOS) {
    for (const c of ler(nome).colunas) {
      assert.ok(!PROIBIDAS.test(c), `${nome}: coluna proibida "${c}"`);
    }
  }
});

test('nenhum CPF em nenhum valor', () => {
  const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
  for (const nome of ARQUIVOS) {
    const a = ler(nome);
    a.linhas.forEach((l, i) => l.forEach((v, j) => {
      if (typeof v === 'string' && CPF.test(v)) {
        assert.fail(`${nome}: possível CPF na linha ${i + 1}, coluna "${a.colunas[j]}"`);
      }
    }));
  }
});

test('equipe: só docente e técnico, que exercem função pública na ação', () => {
  const a = ler('equipe.json');
  const iv = a.colunas.indexOf('Vínculo');
  assert.ok(iv >= 0, 'sem a coluna Vínculo');
  const vinculos = new Set(a.linhas.map((l) => l[iv]));
  assert.deepStrictEqual([...vinculos].sort(), ['Docente', 'Técnico'],
    'entrou alguém que não é servidor: estudante, externo e participante não podem sair com nome');
});

test('equipe: só nome, vínculo, função e o código da ação', () => {
  assert.deepStrictEqual(ler('equipe.json').colunas, ['Nome', 'Vínculo', 'Função na ação', 'Código']);
});

test('equipe: todo código aponta para uma ação ou produto publicado', () => {
  const codigos = new Set(ler('acoes.json').linhas.map((l) => l[0]).concat(ler('produtos.json').linhas.map((l) => l[0])));
  const ic = ler('equipe.json').colunas.indexOf('Código');
  for (const l of ler('equipe.json').linhas) {
    assert.ok(codigos.has(l[ic]), `código fora do painel: ${l[ic]}`);
  }
});

test('ações: as colunas que a página precisa estão lá', () => {
  const c = ler('acoes.json').colunas;
  for (const esperada of ['Código', 'Título', 'Ano', 'Modalidade', 'Situação', 'Coordenação',
    'Unidade proponente', 'Curso de graduação', 'Campus', 'Área temática', 'ODS', 'Municípios']) {
    assert.ok(c.includes(esperada), `falta a coluna "${esperada}"`);
  }
});
