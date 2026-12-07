// A página "Forma Pará e Pós-Graduação" (forma-para-pos.html) lista as modalidades
// da pós na constante
// POS_MODALIDADES, escrita à mão dentro do HTML. Quem é a dona da lista de
// verdade é nivel-pos.js, que sabe quais chaves o gerador publica.
//
// Se as duas se afastarem — alguém acrescenta uma modalidade no gerador e no
// nivel-pos.js, e esquece a página — o cartão simplesmente não mostra aquela
// linha. Nada quebra, nada avisa: o número some da tela e continua certo no
// arquivo. É a mesma falha silenciosa que custou caro em 2026 (resultado vazio
// aceito como resposta), e este teste existe para que ela faça barulho.
//
// Até 07/12/2026 o cartão morava em publicos.html ("Quem Faz e Para Quem");
// foi para a página própria junto com o Forma Pará, e o teste veio atrás.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { MODALIDADES } = require('../site/observatorio/nivel-pos.js');

const html = fs.readFileSync(
  path.join(__dirname, '..', 'site', 'observatorio', 'forma-para-pos.html'),
  'utf8'
);

// Lê a lista declarada na página sem montar expressão: acha "var
// POS_MODALIDADES = [" e corta até o "];" que fecha.
function listaDaPagina() {
  const marca = 'var POS_MODALIDADES = [';
  const i = html.indexOf(marca);
  assert.ok(i > 0, 'POS_MODALIDADES não foi encontrada em forma-para-pos.html');
  const fim = html.indexOf('];', i);
  assert.ok(fim > i, 'a lista POS_MODALIDADES não está fechada');
  const trecho = html.slice(i + marca.length, fim);
  // cada item é ['chave', 'Rótulo']; só a chave interessa aqui
  const chaves = [];
  const re = /\[\s*'([a-zA-Z]+)'\s*,/g;
  let m;
  while ((m = re.exec(trecho))) chaves.push(m[1]);
  return chaves;
}

test('a página mostra TODAS as modalidades que o nivel-pos.js conhece', () => {
  const naPagina = listaDaPagina();
  const faltando = MODALIDADES.filter((m) => !naPagina.includes(m));
  assert.deepEqual(
    faltando,
    [],
    'modalidade(s) sem linha no cartão da pós: ' + faltando.join(', ')
  );
});

test('a página não inventa modalidade que o nivel-pos.js não reconhece', () => {
  const naPagina = listaDaPagina();
  const sobrando = naPagina.filter((m) => !MODALIDADES.includes(m));
  assert.deepEqual(
    sobrando,
    [],
    'a página pede modalidade(s) que posDaModalidade sempre recusa: ' + sobrando.join(', ')
  );
});
