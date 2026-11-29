const test = require('node:test');
const assert = require('node:assert');
const { classificarCategoria, limparNome, tratarLinhas } = require('../src/historico/participantes/linhas-equipe');

/* A classificação saiu de dentro do page.evaluate() em 09/11/2026 justamente
   para caber aqui. Estes testes guardam o comportamento que já existia (os
   quatro baldes do SIGAA) e o que passou a existir (a lista nominal, e a
   contagem derivada dela). */

test('categoria — os quatro baldes do SIGAA, do jeito que a tela escreve', () => {
  assert.strictEqual(classificarCategoria('DOCENTE'), 'docente');
  assert.strictEqual(classificarCategoria('Discente'), 'discente');
  assert.strictEqual(classificarCategoria('MEMBRO EXTERNO'), 'externo');
  // "Servidor" e "Técnico Administrativo" são a mesma coisa para o indicador
  assert.strictEqual(classificarCategoria('SERVIDOR'), 'servidor');
  assert.strictEqual(classificarCategoria('Técnico Administrativo'), 'servidor');
  assert.strictEqual(classificarCategoria('TECNICO ADMINISTRATIVO'), 'servidor');
});

test('categoria — texto que não é categoria devolve null, e a linha não conta', () => {
  assert.strictEqual(classificarCategoria(''), null);
  assert.strictEqual(classificarCategoria(null), null);
  assert.strictEqual(classificarCategoria(undefined), null);
  assert.strictEqual(classificarCategoria('Categoria'), null);   // cabeçalho
  assert.strictEqual(classificarCategoria('2 Registro(s)'), null); // rodapé
});

test('nome — espaço dobrado e quebra de linha viram um espaço só', () => {
  assert.strictEqual(limparNome('  MARIA   DAS   GRAÇAS \n SILVA '), 'MARIA DAS GRAÇAS SILVA');
  assert.strictEqual(limparNome(null), '');
});

test('a contagem é DERIVADA das linhas — não pode divergir da lista', () => {
  const r = tratarLinhas([
    { lista: 'membros', nome: 'ANA LIMA', categoria: 'DOCENTE' },
    { lista: 'membros', nome: 'BRUNO SÁ', categoria: 'DOCENTE' },
    { lista: 'membros', nome: 'CARLA DIAS', categoria: 'Discente' },
    { lista: 'membros', nome: '', categoria: 'Categoria' },        // cabeçalho: fora
    { lista: 'publico', nome: 'DORA REIS', categoria: 'MEMBRO EXTERNO' },
  ]);
  assert.strictEqual(r.linhas.length, 4);
  assert.deepStrictEqual(r.membros, { externo: 0, docente: 2, discente: 1, servidor: 0 });
  assert.deepStrictEqual(r.publico, { externo: 1, docente: 0, discente: 0, servidor: 0 });
  // a soma das linhas de cada lista bate com a contagem daquela lista
  const soma = (o) => o.externo + o.docente + o.discente + o.servidor;
  assert.strictEqual(r.linhas.filter((l) => l.lista === 'membros').length, soma(r.membros));
  assert.strictEqual(r.linhas.filter((l) => l.lista === 'publico').length, soma(r.publico));
});

test('a equipe sai NOMINAL — é isso que permite contar pessoa distinta', () => {
  const r = tratarLinhas([
    { lista: 'membros', nome: 'ANA  LIMA', categoria: 'DOCENTE' },
    { lista: 'membros', nome: 'TÉRCIO MOTA', categoria: 'Técnico Administrativo' },
  ]);
  assert.deepStrictEqual(r.linhas, [
    { lista: 'membros', nome: 'ANA LIMA', categoria: 'docente', funcao: '' },
    { lista: 'membros', nome: 'TÉRCIO MOTA', categoria: 'servidor', funcao: '' },
  ]);
});

test('lista desconhecida cai em membros, nunca some', () => {
  const r = tratarLinhas([{ lista: 'outra', nome: 'ELI SOUZA', categoria: 'DOCENTE' }]);
  assert.strictEqual(r.linhas[0].lista, 'membros');
  assert.strictEqual(r.membros.docente, 1);
});

test('tabela vazia ou ausente devolve zero em tudo, sem quebrar', () => {
  const r = tratarLinhas([]);
  assert.deepStrictEqual(r.linhas, []);
  assert.deepStrictEqual(r.membros, { externo: 0, docente: 0, discente: 0, servidor: 0 });
  const v = tratarLinhas(null);
  assert.deepStrictEqual(v.linhas, []);
});

test('a função vem junto quando a tela traz a coluna', () => {
  const r = tratarLinhas([
    { lista: 'membros', nome: 'ANA LIMA', categoria: 'DOCENTE', funcao: 'COORDENADOR(A)' },
    { lista: 'membros', nome: 'ELI SOUZA', categoria: 'Discente', funcao: 'ALUNO(A)  MEMBRO' },
  ]);
  assert.strictEqual(r.linhas[0].funcao, 'COORDENADOR(A)');
  assert.strictEqual(r.linhas[1].funcao, 'ALUNO(A) MEMBRO');
});

// ── completarNomes: a segunda tela preenche o nome do membro externo ─────────
const { completarNomes } = require('../src/historico/participantes/linhas-equipe');

const CCEP = [
  { lista: 'membros', nome: 'FELIPE DE JESUS BARROS', categoria: 'docente', funcao: 'PALESTRANTE' },
  { lista: 'membros', nome: '',                        categoria: 'externo', funcao: 'OUVINTE' },
  { lista: 'membros', nome: '',                        categoria: 'externo', funcao: 'OUVINTE' },
  { lista: 'publico', nome: 'MARCOS ROCHA',            categoria: 'discente', funcao: 'PALESTRANTE' },
];
const VIZ = [
  { nome: 'FELIPE DE JESUS BARROS',  categoria: 'DOCENTE' },
  { nome: 'PAULA NUNES DA COSTA', categoria: 'EXTERNO' },
  { nome: 'GILSON CASTRO RAMOS', categoria: 'EXTERNO' },
];

test('completarNomes preenche só o que estava em branco, e só na equipe', () => {
  const r = completarNomes(CCEP, VIZ);
  assert.strictEqual(r.preenchidos, 2);
  assert.strictEqual(r.motivo, null);
  assert.strictEqual(r.linhas[1].nome, 'PAULA NUNES DA COSTA');
  assert.strictEqual(r.linhas[2].nome, 'GILSON CASTRO RAMOS');
  // o que já tinha nome não se toca, e o público alvo não entra na conta
  assert.strictEqual(r.linhas[0].nome, 'FELIPE DE JESUS BARROS');
  assert.strictEqual(r.linhas[3].nome, 'MARCOS ROCHA');
});

test('completarNomes se recusa quando as listas têm tamanhos diferentes', () => {
  const r = completarNomes(CCEP, VIZ.slice(0, 2));
  assert.strictEqual(r.preenchidos, 0);
  assert.match(r.motivo, /contagem diferente/);
  assert.strictEqual(r.linhas[1].nome, '', 'nada pode ter sido preenchido');
});

test('completarNomes se recusa quando a ORDEM das categorias não bate', () => {
  const trocado = [VIZ[1], VIZ[0], VIZ[2]];   // externo antes do docente
  const r = completarNomes(CCEP, trocado);
  assert.strictEqual(r.preenchidos, 0);
  assert.match(r.motivo, /ordem diferente/);
});

test('completarNomes aguenta lista vazia e segunda tela vazia', () => {
  assert.strictEqual(completarNomes([], []).motivo, 'sem equipe');
  assert.strictEqual(completarNomes(CCEP, []).preenchidos, 0);
  assert.strictEqual(completarNomes(null, null).motivo, 'sem equipe');
});
