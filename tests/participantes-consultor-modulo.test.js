// ============================================================================
// A busca de discente por CPF em DOIS MÓDULOS (ehDiscentePorCpf + modulo).
//
// POR QUE ESTE TESTE EXISTE
// A classificação de participantes decide por eliminação: quem não é docente,
// não é técnico e não é aluno NA BUSCA CONSULTADA vira "Externo". Até
// 01/12/2026 a busca era só a da Graduação, então aluno de mestrado ou
// doutorado da própria UFRA entrava nas contagens como comunidade externa.
//
// O risco de errar aqui é pior do que um erro que quebra: consultar o módulo
// errado devolve "não é aluno" com toda a cara de resposta certa. E há um
// detalhe que faz isso acontecer em silêncio — o formulário do SIGAA é
// REUTILIZADO entre consultas para ganhar tempo. Reusar o formulário da
// Graduação para uma pergunta sobre a pós responderia pelo módulo anterior.
//
// Então o que se guarda aqui é: (1) o padrão continua Graduação, para nada
// mudar em quem já chamava sem a opção; (2) `stricto` vai ao menu do Stricto;
// (3) trocar de módulo SEMPRE renavega, nunca reaproveita o formulário do
// módulo anterior.
//
// Rodar: node --test tests/participantes-consultor-modulo.test.js
// ============================================================================
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ehDiscentePorCpf, MENUS } = require('../src/historico/participantes/consultor-discente');

const CABECALHO = 'SIGAA  Módulos  Caixa Postal  Alterar vínculo  Sair ';

/**
 * Página de mentira: anota por onde o robô passou e devolve o resultado
 * combinado. `evaluate` recebe duas perguntas diferentes no código real (o
 * detector de vínculos e o leitor de estado), e são distinguidas pelo texto da
 * função — é dublê, não navegador.
 */
function paginaFalsa({ estado = 'nao', temFormulario = false } = {}) {
  const visitou = [];
  const p = {
    visitou,
    cliques: [],
    preenchido: null,
    url: () => 'https://sigaa.ufra.edu.br/sigaa/geral/menu_consulta.jsf',
    goto: async (url) => { visitou.push(url); p._form = true; },
    waitForTimeout: async () => {},
    waitForLoadState: async () => {},
    evaluate: async (fn) => {
      const fonte = String(fn);
      if (/hrefs/.test(fonte)) return { texto: CABECALHO + 'Buscar Discente CPF', hrefs: [] };
      return estado;
    },
    locator: (sel) => ({
      count: async () => (/cpfDiscente/.test(sel) && p._form ? 1 : 0),
      first: () => ({ click: async () => {}, fill: async () => {} }),
    }),
    getByRole: () => ({ first: () => ({ click: async () => { p.cliques.push('Alunos'); } }) }),
    uncheck: async () => {},
    check: async () => {},
    fill: async (sel, valor) => { p.preenchido = valor; },
    click: async () => {},
    _form: temFormulario,
  };
  return p;
}

test('sem opção, continua consultando a Graduação (nada muda para quem já chamava)', async () => {
  const p = paginaFalsa({ estado: 'nao' });
  const achou = await ehDiscentePorCpf(p, '12345678901');
  assert.equal(achou, false);
  assert.deepEqual(p.visitou, [MENUS.graduacao]);
  assert.equal(p.preenchido, '123.456.789-01', 'o CPF vai formatado, como o SIGAA espera');
});

test('com modulo stricto, consulta o menu da pós', async () => {
  const p = paginaFalsa({ estado: 'achou' });
  const achou = await ehDiscentePorCpf(p, '12345678901', { modulo: 'stricto' });
  assert.equal(achou, true);
  assert.deepEqual(p.visitou, [MENUS.stricto]);
  assert.ok(p.visitou.every((u) => !u.includes('Graduacao')), 'não pode encostar na Graduação');
});

test('trocar de módulo renavega: o formulário de um módulo não responde pelo outro', async () => {
  const p = paginaFalsa({ estado: 'nao' });

  await ehDiscentePorCpf(p, '12345678901');                            // Graduação
  await ehDiscentePorCpf(p, '98765432100');                            // Graduação de novo
  assert.deepEqual(p.visitou, [MENUS.graduacao], 'duas na Graduação: reaproveita o formulário');

  await ehDiscentePorCpf(p, '11122233344', { modulo: 'stricto' });     // agora a pós
  assert.deepEqual(p.visitou, [MENUS.graduacao, MENUS.stricto], 'mudou de módulo: tem de renavegar');

  await ehDiscentePorCpf(p, '55566677788', { modulo: 'stricto' });     // pós de novo
  assert.deepEqual(p.visitou, [MENUS.graduacao, MENUS.stricto], 'duas na pós: reaproveita');

  await ehDiscentePorCpf(p, '99988877766');                            // volta à Graduação
  assert.deepEqual(p.visitou, [MENUS.graduacao, MENUS.stricto, MENUS.graduacao], 'voltou: renavega');
});

test('depois de ACHAR, a próxima consulta renavega (reusar a tela de resultado quebra o SIGAA)', async () => {
  const p = paginaFalsa({ estado: 'achou' });
  await ehDiscentePorCpf(p, '12345678901');
  await ehDiscentePorCpf(p, '98765432100');
  // O reuso só é seguro depois de um "não encontrado": a tela com a tabela de
  // discentes, reenviada, dispara o NullPointerException do SIGAA.
  assert.deepEqual(p.visitou, [MENUS.graduacao, MENUS.graduacao]);
});

test('módulo desconhecido cai na Graduação em vez de montar uma URL inventada', async () => {
  const p = paginaFalsa({ estado: 'nao' });
  await ehDiscentePorCpf(p, '12345678901', { modulo: 'lato' });
  assert.deepEqual(p.visitou, [MENUS.graduacao],
    'especialização é um terceiro módulo e não está mapeada: melhor o padrão do que uma URL torta');
});
