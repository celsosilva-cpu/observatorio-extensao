// O que detalhamento.js oferece a quem o usa.
//
// O arquivo tinha mais de mil linhas e está sendo dividido aos poucos, movendo
// blocos idênticos para módulos ao lado. Doze scripts e três módulos importam
// dele, então a divisão não pode mudar o que ele exporta — nem as funções que
// os scripts pegam direto. Este teste é o contrato: se uma porta fechar sem
// querer, ele acusa.

const test = require('node:test');
const assert = require('node:assert/strict');

const detalhamento = require('../src/historico/detalhamento');
const lupa = require('../src/historico/detalhamento-lupa');
const navegacao = require('../src/historico/detalhamento-navegacao');
const membros = require('../src/historico/detalhamento-membros');

test('detalhamento continua oferecendo o que os scripts e módulos pedem', () => {
  for (const nome of ['executar', 'coletarDetalhesAcao', 'extrairContagensMembros',
    'montarCamposParticipantes', 'calcularHash', 'abrirVisualizacaoDaAcao']) {
    assert.equal(typeof detalhamento[nome], 'function', `${nome} precisa continuar exportada`);
  }
});

test('a lupa é um módulo com as três funções da sua viagem ao SIGAA', () => {
  for (const nome of ['abrirLupaUnica', 'abrirLupaDaLinha', 'extrairCamposLupa']) {
    assert.equal(typeof lupa[nome], 'function', nome);
  }
});

test('a navegação é um módulo com os dois caminhos até a ação', () => {
  for (const nome of ['abrirBuscarAcoes', 'aplicarFiltroCodigo', 'marcarFiltro', 'aplicarFiltroAnoTipo',
    'abrirListagemComAcao', 'listagemTemResultado', 'marcarLinkDaLinha', 'clicarAlvoMarcado', 'clicarImpressoraDaLinha']) {
    assert.equal(typeof navegacao[nome], 'function', nome);
  }
});

test('os membros são um módulo com a contagem e a busca do nome de externo', () => {
  for (const nome of ['buscarNaTelaDeMembros', 'clicarSetaDeSelecao', 'lerEquipeNaVisualizacao',
    'abrirVisualizacaoDaAcao', 'extrairContagensMembros', 'montarCamposParticipantes']) {
    assert.equal(typeof membros[nome], 'function', nome);
  }
});

test('o arquivo grande está encolhendo, e o que saiu não ficou duplicado', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ler = (n) => fs.readFileSync(path.join(__dirname, '..', 'src', 'historico', n), 'utf8');
  const original = ler('detalhamento.js');
  assert.ok(original.split('\n').length < 1000, 'detalhamento.js deve ficar abaixo de mil linhas');
  for (const nome of ['abrirLupaUnica', 'abrirLupaDaLinha', 'extrairCamposLupa',
    'abrirBuscarAcoes', 'aplicarFiltroCodigo', 'marcarLinkDaLinha', 'clicarAlvoMarcado',
    'buscarNaTelaDeMembros', 'extrairContagensMembros', 'montarCamposParticipantes']) {
    assert.ok(!original.includes(`function ${nome}`), `${nome} saiu daqui: não pode ter ficado uma cópia`);
  }
});

// Em 01/12/2026 a lupa saiu de detalhamento.js para um arquivo próprio e a
// função que lê as turmas ficou para trás: toda ficha passou a falhar na
// leitura da lupa. O arquivo que usa a função tem de ser o que a traz.
test('cada arquivo da coleta traz as funções de fora que ele mesmo usa', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'src', 'historico');
  const usos = [
    ['detalhamento-lupa.js', 'parsearTurmasCurricularizacao', './parsear-turmas'],
    ['detalhamento-lupa.js', 'parsearPlanoCurso', './parsear-plano-curso'],
    ['detalhamento-lupa.js', 'cursoPorCodigoComponente', './parsear-plano-curso'],
    ['detalhamento-membros.js', 'anoDoCodigo', './tipos-acao'],
    ['detalhamento-membros.js', 'tipoDoCodigo', './tipos-acao'],
    ['detalhamento-navegacao.js', 'anoDoCodigo', './tipos-acao'],
    ['detalhamento-navegacao.js', 'tipoDoCodigo', './tipos-acao'],
  ];
  for (const [arquivo, nome, modulo] of usos) {
    const texto = fs.readFileSync(path.join(dir, arquivo), 'utf8');
    assert.ok(texto.includes(nome + '('), `${arquivo} usa ${nome}`);
    const traz = texto.split(String.fromCharCode(10)).some((l) => l.includes(nome) && l.includes("require('" + modulo + "')"));
    assert.ok(traz, `${arquivo} precisa trazer ${nome} de ${modulo}`);
  }
});
