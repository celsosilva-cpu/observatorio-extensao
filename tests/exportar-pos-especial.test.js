// O aluno especial chega com o programa POR EXTENSO, vindo da linha de busca
// ("MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA..."), enquanto todos os
// outros chegam da ficha, com sigla e campus ("MESTRADO EM AQUICULTURA.../
// PPGAQRAT - BELÉM"). Se o agregador não casar os dois, o mesmo programa vira
// duas linhas no cartão — uma com sigla e outra com o nome inteiro — e o
// ranking fica errado.

const test = require('node:test');
const assert = require('node:assert/strict');

const { agregar } = require('../scripts/exportar-pos-na-extensao');

const varredura = (decisoes) => ({ decisoes });

test('o aluno especial entra no MESMO programa de quem veio da ficha', () => {
  const r = agregar(varredura({
    a: { pos: true, programa: 'MESTRADO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS/PPGAQRAT - BELÉM' },
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS', especial: true },
  }));
  assert.equal(r.programas.length, 1, 'tinha de ser um programa só: ' + JSON.stringify(r.programas.map((p) => p.sigla)));
  assert.equal(r.programas[0].sigla, 'PPGAQRAT');
  assert.equal(r.programas[0].pessoas, 2);
});

test('conta os alunos especiais à parte', () => {
  const r = agregar(varredura({
    a: { pos: true, programa: 'MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM' },
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
    c: { pos: true, programa: 'DOUTORADO EM AGRONOMIA/PPGAGRO - BELÉM' },
  }));
  assert.equal(r.pessoas.especiais, 1);
  assert.equal(r.pessoas.daPos, 3);
});

test('o nível do aluno especial é contado como o dos outros', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
    c: { pos: true, programa: 'DOUTORADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', especial: true },
  }));
  assert.equal(r.porNivel.Mestrado, 1);
  assert.equal(r.porNivel.Doutorado, 1);
});

// O programa do aluno especial não traz campus. Inventar "BELÉM" porque o
// programa costuma ser de Belém seria afirmar o que ninguém disse.
test('sem campus na linha, o campus não é chutado', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM DIREITO DIGITAL', especial: true },
  }));
  assert.deepEqual(r.campi, [], 'não havia campus a declarar');
});

test('programa só de aluno especial, sem par na ficha, ainda assim aparece', () => {
  const r = agregar(varredura({
    b: { pos: true, programa: 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM DIREITO DIGITAL', especial: true },
  }));
  assert.equal(r.programas.length, 1);
  assert.equal(r.programas[0].pessoas, 1);
  assert.ok(/DIREITO DIGITAL/i.test(r.programas[0].nome), 'o nome tem de sobreviver: ' + r.programas[0].nome);
});

// AS DUAS PORTAS DE ENTRADA TÊM DE DAR NO MESMO LUGAR.
//
// O texto por extenso ("MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA")
// chega por dois caminhos: da LINHA DE BUSCA, no caso do aluno especial, e da
// FICHA, quando ela não traz sigla nem campus. Em 02/12/2026 eu escrevi um
// leitor só para o primeiro caminho, porque partesDoCurso ainda lia o segundo
// errado; em 04/12 ele foi consertado e os dois passaram a concordar — virou
// duplicata, e duplicata de regra diverge com o tempo. Foi assim que ela
// nasceu das duas vezes.
//
// Este teste é a trava: o mesmo texto, entrando pelas duas portas, tem de
// produzir o mesmo nível, o mesmo programa e a mesma contagem. Se um dia os
// dois formatos divergirem de verdade, o lugar de tratar é partesDoCurso —
// e é este teste que vai falhar para dizer isso.
test('o mesmo texto por extenso dá no mesmo, venha da busca ou da ficha', () => {
  const texto = 'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA';
  const pelaBusca = agregar(varredura({ a: { pos: true, programa: texto, especial: true } }));
  const pelaFicha = agregar(varredura({ a: { pos: true, programa: texto } }));

  assert.deepEqual(pelaBusca.porNivel, pelaFicha.porNivel, 'o nível tem de ser lido igual');
  assert.equal(pelaBusca.programas.length, pelaFicha.programas.length);
  assert.equal(pelaBusca.programas[0].nome, pelaFicha.programas[0].nome, 'o nome do programa tem de ser o mesmo');
  assert.equal(pelaBusca.programas[0].pessoas, pelaFicha.programas[0].pessoas);
});

// O campus é o ponto em que o formato por extenso enganava o leitor: ele corta
// no último " - " e chamava "Programa de Pós-Graduação em Agronomia" de campus,
// listando um programa entre os lugares (12 pessoas, achado em 04/12/2026).
test('texto por extenso não inventa campus, por nenhuma das portas', () => {
  const texto = 'DOUTORADO - PROGRAMA DE PÓS-GRADUAÇÃO EM CIÊNCIAS FLORESTAIS';
  for (const pessoa of [{ pos: true, programa: texto, especial: true }, { pos: true, programa: texto }]) {
    const r = agregar(varredura({ a: pessoa }));
    assert.deepEqual(r.campi, [], 'não havia campus a declarar: ' + JSON.stringify(r.campi));
  }
});

// "(a ficha não trouxe o curso)" NÃO é um programa.
//
// Ao unificar as duas passadas eu quase criei isto: quem está sem curso também
// chega sem sigla, e a segunda passada passou a aceitá-lo, criando um
// "programa" chamado "(a ficha não trouxe o curso)" com 10 pessoas dentro. O
// relatório ganharia uma linha inventada e semPrograma cairia a zero,
// escondendo a lacuna em vez de mostrá-la.
test('quem está sem curso não vira um programa', () => {
  const r = agregar(varredura({
    a: { pos: true, programa: 'MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM' },
    b: { pos: true, programa: '(a ficha não trouxe o curso)' },
    c: { pos: true, programa: '(a ficha não abriu)' },
    d: { pos: true, programa: '(nenhum dos 2 vínculos trouxe o curso)' },
  }));
  assert.equal(r.programas.length, 1, 'só o PPGAGRO: ' + r.programas.map((p) => p.sigla).join(', '));
  assert.equal(r.pessoas.semPrograma, 3, 'os três entre parênteses contam como lacuna');
});
