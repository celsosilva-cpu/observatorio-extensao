// ============================================================================
// Escopo do que é PUBLICÁVEL no Observatório.
//
// Em 04/11/2026 a coleta foi ampliada para PROGRAMA, PROJETO e PRESTAÇÃO DE
// SERVIÇOS. Em 05/11/2026 as três passaram a ser publicadas, conforme cada
// coleta fechava: programa e projeto primeiro, prestação algumas horas depois
// (86 de 86 detalhadas). A lista de exclusão ficou vazia.
//
// O teste continua existindo para o caso inverso: se alguém voltar a segurar
// uma modalidade, é aqui que se declara qual e por quê. E o último caso garante
// que uma modalidade NOVA do SIGAA não seja barrada por engano.
//
// Rodar: node --test tests/escopo-publicavel.test.js
// ============================================================================

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { foraDoEscopoPublico } = require('../src/historico/escopo-publicavel');

describe('foraDoEscopoPublico', () => {
  test('deixa passar as modalidades publicáveis do Observatório', () => {
    assert.equal(foraDoEscopoPublico('CURSO'), false);
    assert.equal(foraDoEscopoPublico('EVENTO'), false);
    assert.equal(foraDoEscopoPublico('PRODUTO'), false);
  });

  test('programa, projeto e prestação passaram a ser publicados em 05/11/2026', () => {
    assert.equal(foraDoEscopoPublico('PROGRAMA'), false);
    assert.equal(foraDoEscopoPublico('PROJETO'), false);
    assert.equal(foraDoEscopoPublico('Projeto de Extensão'), false);
    assert.equal(foraDoEscopoPublico('PRESTAÇÃO DE SERVIÇOS'), false);
    assert.equal(foraDoEscopoPublico('prestação de serviços'), false);
  });

  test('nenhuma das seis modalidades do SIGAA está barrada hoje', () => {
    const { PREFIXO_PARA_TIPO } = require('../src/historico/tipos-acao');
    for (const tipo of new Set(Object.values(PREFIXO_PARA_TIPO))) {
      assert.equal(foraDoEscopoPublico(tipo), false, `${tipo} não deveria estar barrada`);
    }
  });

  test('tipo desconhecido ou vazio continua passando (não muda a base atual)', () => {
    // Há 4 ações antigas com tipo nulo que já estão no bi_acoes. A trava não
    // pode excluí-las, senão a publicação mudaria sem ninguém pedir.
    assert.equal(foraDoEscopoPublico(null), false);
    assert.equal(foraDoEscopoPublico(''), false);
    assert.equal(foraDoEscopoPublico('ALGO NOVO'), false);
  });
});
