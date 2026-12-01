// As modalidades oferecidas na tela da área restrita têm que ser as SEIS que o
// SIGAA registra — nem menos (uma modalidade que não se pode pedir fica sem
// coleta), nem com outro nome (a busca seleciona a opção do SIGAA pelo rótulo,
// então "Prestação de Serviços" precisa chegar escrito exatamente assim).
//
// Em 01/12/2026 faltava prestação de serviços: a lista tinha cinco.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { PREFIXO_PARA_TIPO } = require('../src/historico/tipos-acao');

const html = fs.readFileSync(path.join(__dirname, '..', 'area', 'index.html'), 'utf8');
// Lê a lista declarada na tela sem montar expressão: acha "const NOME = [" e
// corta até o primeiro "]".
const listaDaTela = (nome) => {
  const marca = `const ${nome} = [`;
  const i = html.indexOf(marca);
  assert.ok(i >= 0, `a tela precisa declarar ${nome}`);
  const fim = html.indexOf(']', i);
  return html.slice(i + marca.length, fim)
    .split(',')
    .map((s) => s.trim().replace(/^'|'$/g, ''))
    .filter(Boolean);
};

test('a tela oferece todas as modalidades que o SIGAA registra, escritas como lá', () => {
  const doSigaa = [...new Set(Object.values(PREFIXO_PARA_TIPO))].sort();
  assert.deepEqual(listaDaTela('TIPOS').sort(), doSigaa);
});

test('vêm marcadas as três modalidades do dia a dia; as outras ficam à escolha', () => {
  const marcadas = listaDaTela('TIPOS_MARCADOS');
  assert.deepEqual(marcadas, ['CURSO', 'EVENTO', 'PRODUTO']);
  for (const t of marcadas) assert.ok(listaDaTela('TIPOS').includes(t), `${t} precisa estar na lista oferecida`);
});
