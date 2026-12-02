// ALUNO ESPECIAL: a terceira categoria da pós.
//
// Descoberto em 02/12/2026, conferindo na tela uma das 22 pessoas que a
// varredura marcou como "da pós, sem curso na ficha". A ficha dela tem
// "Forma de Ingresso: ALUNO ESPECIAL POS-GRADUACAO" e o campo "Curso" EM
// BRANCO — porque aluno especial não é matriculado no programa, e sim numa
// disciplina. Não era falha do robô nem erro de cadastro: é outra categoria.
//
// E o programa existe: aparece na LINHA DE BUSCA, entre parênteses depois do
// nome. Daí estas funções — e o cuidado de extrair só o parêntese, nunca o
// nome que vem antes dele.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  programaEntreParenteses, ehAlunoEspecial, siglaPeloNome,
} = require('../src/historico/participantes/aluno-especial');

const LINHA = {
  cabecalho: ['Matrícula', '', 'Aluno', 'Nome Social', 'Status'],
  valores: ['2015101219', '', 'MARCELO ANTONIO JOSE DE MESQUITA (MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS)', 'Não', 'ATIVO'],
};

test('tira o programa do parêntese', () => {
  assert.equal(programaEntreParenteses(LINHA),
    'MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS');
});

// O teste que mais importa: o nome está na MESMA célula e não pode sair junto.
test('o nome NÃO sai junto', () => {
  const r = programaEntreParenteses(LINHA);
  assert.ok(!/MARCELO|MESQUITA/i.test(r), 'vazou nome: ' + r);
});

test('sem parêntese, não inventa programa', () => {
  assert.equal(programaEntreParenteses({ cabecalho: ['Aluno'], valores: ['FULANO DE TAL'] }), null);
  assert.equal(programaEntreParenteses(null), null);
  assert.equal(programaEntreParenteses({ cabecalho: [], valores: [] }), null);
});

// Um "(Nome Social)" ou outro parêntese qualquer não é programa.
test('parêntese que não fala de pós é ignorado', () => {
  const l = { cabecalho: ['Aluno'], valores: ['FULANO DE TAL (NOME SOCIAL)'] };
  assert.equal(programaEntreParenteses(l), null);
});

test('reconhece aluno especial pela forma de ingresso', () => {
  assert.equal(ehAlunoEspecial('ALUNO ESPECIAL POS-GRADUACAO'), true);
  assert.equal(ehAlunoEspecial('aluno especial pós-graduação'), true);
  assert.equal(ehAlunoEspecial('ALUNO REGULAR'), false);
  assert.equal(ehAlunoEspecial(''), false);
  assert.equal(ehAlunoEspecial(null), false);
});

// Na linha de busca o programa vem por EXTENSO, sem sigla nem campus — ao
// contrário da ficha, que traz "/PPGAQRAT - BELÉM". Para o aluno especial cair
// no mesmo balde dos outros, é preciso casar o nome com a sigla já conhecida.
test('casa o nome por extenso com a sigla já conhecida', () => {
  const conhecidos = [
    { sigla: 'PPGAQRAT', nome: 'AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS' },
    { sigla: 'PPGAGRO', nome: 'AGRONOMIA' },
  ];
  assert.equal(siglaPeloNome('MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA E RECURSOS AQUÁTICOS TROPICAIS', conhecidos), 'PPGAQRAT');
  assert.equal(siglaPeloNome('DOUTORADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA', conhecidos), 'PPGAGRO');
});

test('acento e caixa não atrapalham o casamento', () => {
  const conhecidos = [{ sigla: 'PPGCF', nome: 'CIÊNCIAS FLORESTAIS' }];
  assert.equal(siglaPeloNome('mestrado - programa de pos-graduacao em ciencias florestais', conhecidos), 'PPGCF');
});

test('programa que ninguém conhece não vira sigla errada', () => {
  const conhecidos = [{ sigla: 'PPGAGRO', nome: 'AGRONOMIA' }];
  assert.equal(siglaPeloNome('MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM DIREITO', conhecidos), null);
  assert.equal(siglaPeloNome('', conhecidos), null);
  assert.equal(siglaPeloNome('MESTRADO EM AGRONOMIA', null), null);
});
