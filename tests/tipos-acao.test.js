// ============================================================================
// Código da ação → modalidade e ano.
//
// Serve ao caminho alternativo do detalhamento: a busca por CÓDIGO do SIGAA não
// encontra PRESTAÇÃO DE SERVIÇOS (testado em 04/11/2026 com PS001-2025 e
// PS033-2025, que a listagem exibe mas a busca não acha). Sem código não há
// como localizar a ação, então o robô cai para a listagem por ano + tipo — e
// tira os dois do próprio código.
//
// Rodar: node --test tests/tipos-acao.test.js
// ============================================================================

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { tipoDoCodigo, anoDoCodigo, decompoCodigo, ehCodigoProvisorio,
  MODALIDADES_ACAO, ehAcaoDeExtensao, ehProducaoAcademica, temCargaHoraria, TIPOS_COM_CARGA_HORARIA } = require('../src/historico/tipos-acao');

describe('tipoDoCodigo', () => {
  test('reconhece as seis modalidades do SIGAA', () => {
    assert.equal(tipoDoCodigo('CR001-2025'), 'CURSO');
    assert.equal(tipoDoCodigo('EV136-2026'), 'EVENTO');
    assert.equal(tipoDoCodigo('PD010-2026'), 'PRODUTO');
    assert.equal(tipoDoCodigo('PG001-2025'), 'PROGRAMA');
    assert.equal(tipoDoCodigo('PJ001-2025'), 'PROJETO');
    assert.equal(tipoDoCodigo('PS033-2025'), 'PRESTAÇÃO DE SERVIÇOS');
  });

  test('"PR" dos registros antigos também é projeto', () => {
    assert.equal(tipoDoCodigo('PR012-2021'), 'PROJETO');
  });

  test('prefixo desconhecido devolve null em vez de inventar modalidade', () => {
    assert.equal(tipoDoCodigo('ZZ001-2025'), null);
    assert.equal(tipoDoCodigo(''), null);
  });
});

describe('anoDoCodigo', () => {
  test('tira o ano do sufixo', () => {
    assert.equal(anoDoCodigo('PS033-2025'), 2025);
    assert.equal(anoDoCodigo('EV136-2026'), 2026);
  });

  test('código sem ano devolve null (não chuta o ano corrente)', () => {
    assert.equal(anoDoCodigo('PS033'), null);
  });
});

describe('decompoCodigo', () => {
  test('separa prefixo, número e ano', () => {
    assert.deepEqual(decompoCodigo('PD010-2026'), { prefixo: 'PD', numero: '010', ano: 2026 });
  });

  test('aceita o código dos placeholders antigos sem explodir', () => {
    assert.deepEqual(decompoCodigo('xxx'), { prefixo: null, numero: null, ano: null });
  });
});

// Ação que o SIGAA ainda não numerou aparece como "PSxxx-2024". TODAS as
// prestações sem número de 2024 aparecem assim: o código não identifica uma
// ação, identifica um grupo. O detalhamento usa isto para recusar esses códigos.
describe('ehCodigoProvisorio', () => {
  test('reconhece o xxx no lugar do número, em qualquer modalidade', () => {
    assert.equal(ehCodigoProvisorio('PSxxx-2024'), true);
    assert.equal(ehCodigoProvisorio('EVxxx-2024'), true);
    assert.equal(ehCodigoProvisorio('CRXXX-2024'), true);
    assert.equal(ehCodigoProvisorio('PDxxx-2021'), true);
  });

  test('código numerado não é provisório', () => {
    assert.equal(ehCodigoProvisorio('PS033-2025'), false);
    assert.equal(ehCodigoProvisorio('EV136-2026'), false);
    assert.equal(ehCodigoProvisorio('PR012-2021'), false);
  });

  test('vazio ou sem forma de código não é provisório', () => {
    assert.equal(ehCodigoProvisorio(''), false);
    assert.equal(ehCodigoProvisorio(null), false);
    assert.equal(ehCodigoProvisorio('xxx'), false);
  });
});

// ============================================================================
// O que é ação de extensão (decisão de 07/11/2026).
//
// O SIGAA oferece SEIS tipos no mesmo menu, mas o FORPROEX (2007) enumera cinco
// tipos de ação e põe "publicações e outros produtos acadêmicos" em capítulo
// separado — "embora não sejam consideradas como ações de extensão", a
// registrar e relatar. O art. 8º da Res. CNE/CES 7/2018 enumera as mesmas cinco.
// Esta é a regra que faz o painel inteiro contar certo, então tem teste.
// ============================================================================
describe('ehAcaoDeExtensao', () => {
  test('as cinco modalidades do art. 8º são ação', () => {
    assert.deepEqual(MODALIDADES_ACAO,
      ['PROGRAMA', 'PROJETO', 'CURSO', 'EVENTO', 'PRESTAÇÃO DE SERVIÇOS']);
    for (const t of MODALIDADES_ACAO) {
      assert.equal(ehAcaoDeExtensao(t), true, t + ' deveria ser ação');
      assert.equal(ehProducaoAcademica(t), false, t + ' não é produção acadêmica');
    }
  });

  test('produto é produção acadêmica, não ação', () => {
    assert.equal(ehAcaoDeExtensao('PRODUTO'), false);
    assert.equal(ehProducaoAcademica('PRODUTO'), true);
    // como o SIEX/Brasil nomeia a mesma categoria
    assert.equal(ehProducaoAcademica('PUBLICAÇÕES E OUTROS PRODUTOS ACADÊMICOS'), true);
  });

  test('tipo em branco conta como ação — errar para o lado de incluir', () => {
    // São 5 linhas sem tipo em acoes_historicas (07/11/2026). Sumir com elas
    // mentiria sobre o que foi coletado; incluí-las só não as classifica.
    for (const v of [null, undefined, '']) {
      assert.equal(ehAcaoDeExtensao(v), true);
      assert.equal(ehProducaoAcademica(v), false);
    }
  });

  test('o código da ação e a regra de contagem concordam', () => {
    assert.equal(ehAcaoDeExtensao(tipoDoCodigo('PD010-2026')), false, 'PD = produto');
    assert.equal(ehAcaoDeExtensao(tipoDoCodigo('PG001-2025')), true);
    assert.equal(ehAcaoDeExtensao(tipoDoCodigo('PS033-2025')), true);
  });
});

describe('carga horária: quem tem campo para informar', () => {
  /* 13/11/2026. O painel acusava 36 ações ACE de "sem carga horária" e 34
     delas eram projeto, programa ou prestação — modalidades que NÃO TÊM esse
     campo no SIGAA, porque se definem por período de execução. Cobrar delas
     uma hora que não existe é erro de categoria, e aparece para a comunidade
     como pendência de cadastro de uma coisa que o sistema nem pergunta. */

  test('curso e evento têm carga horária; projeto, programa e prestação não', () => {
    assert.equal(temCargaHoraria('CURSO'), true);
    assert.equal(temCargaHoraria('EVENTO'), true);
    assert.equal(temCargaHoraria('PROJETO'), false);
    assert.equal(temCargaHoraria('PROGRAMA'), false);
    assert.equal(temCargaHoraria('PRESTAÇÃO DE SERVIÇOS'), false);
  });

  test('aceita o rótulo em qualquer caixa, e não quebra com vazio', () => {
    assert.equal(temCargaHoraria('curso'), true);
    assert.equal(temCargaHoraria('Evento'), true);
    for (const v of [null, undefined, '']) assert.equal(temCargaHoraria(v), false);
  });

  test('produto fica de fora: não é ação, nem tem hora a cobrar', () => {
    assert.equal(temCargaHoraria('PRODUTO'), false);
  });

  test('a lista são duas modalidades, e as duas são ação de extensão', () => {
    assert.deepEqual(TIPOS_COM_CARGA_HORARIA, ['CURSO', 'EVENTO']);
    TIPOS_COM_CARGA_HORARIA.forEach((t) => assert.ok(MODALIDADES_ACAO.includes(t)));
  });
});
