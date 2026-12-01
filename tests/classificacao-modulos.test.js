// A consulta de aluno pergunta aos DOIS módulos: graduação e, se não achar, pós.
//
// Até 01/12/2026 a classificação perguntava só à graduação. Quem é de mestrado
// ou doutorado respondia "não é aluno" e caía em Externo — a categoria é
// residual, então toda lacuna nas bases a infla. A ferramenta já sabia abrir o
// módulo Stricto; faltava usar.
//
// `alunoEmQualquerModulo` é a função pura dessa decisão: recebe o consultor e
// devolve a resposta combinada, contando quantas perguntas fez.

const test = require('node:test');
const assert = require('node:assert/strict');

const { alunoEmQualquerModulo } = require('../src/historico/participantes/aluno-em-modulos');

// Consultor de mentira: diz em que módulos cada CPF é aluno.
function consultorDe(mapa, registro = []) {
  return async (cpf, { modulo }) => {
    registro.push(`${cpf}:${modulo}`);
    if (mapa[cpf] === 'erro') throw new Error('SIGAA respondeu "Comportamento Inesperado"');
    return (mapa[cpf] || []).includes(modulo);
  };
}

test('aluno da graduação: responde sim na primeira pergunta, sem ir à pós', async () => {
  const feitas = [];
  const r = await alunoEmQualquerModulo('111', consultorDe({ '111': ['graduacao'] }, feitas));
  assert.deepEqual(r, { aluno: true, modulo: 'graduacao' });
  assert.deepEqual(feitas, ['111:graduacao'], 'não gasta uma consulta à toa');
});

test('aluno da pós: a graduação diz não, a pós diz sim', async () => {
  const feitas = [];
  const r = await alunoEmQualquerModulo('222', consultorDe({ '222': ['stricto'] }, feitas));
  assert.deepEqual(r, { aluno: true, modulo: 'stricto' });
  assert.deepEqual(feitas, ['222:graduacao', '222:stricto']);
});

test('quem não é aluno em nenhum dos dois: pergunta os dois e devolve não', async () => {
  const feitas = [];
  const r = await alunoEmQualquerModulo('333', consultorDe({}, feitas));
  assert.deepEqual(r, { aluno: false, modulo: null });
  assert.deepEqual(feitas, ['333:graduacao', '333:stricto']);
});

test('erro na consulta sobe: um CPF indefinido não pode virar "externo" calado', async () => {
  await assert.rejects(
    () => alunoEmQualquerModulo('444', consultorDe({ '444': 'erro' })),
    /Comportamento Inesperado/);
});

test('dá para desligar a pós, para medir o custo ou voltar atrás sem mexer no código', async () => {
  const feitas = [];
  const r = await alunoEmQualquerModulo('222', consultorDe({ '222': ['stricto'] }, feitas), { modulos: ['graduacao'] });
  assert.deepEqual(r, { aluno: false, modulo: null });
  assert.deepEqual(feitas, ['222:graduacao']);
});
