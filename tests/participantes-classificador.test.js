const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { classificarParticipante } = require('../src/historico/participantes/classificador');

const bases = () => ({
  docentesCPF: new Set(['00000000001']),
  taesCPF: new Set(['00000000002']),
});
const alunoSet = new Set(['00000000003']);
const ehAluno = (cpf) => alunoSet.has(cpf);

describe('classificarParticipante', () => {
  test('só docente → Docente', () => {
    const r = classificarParticipante({ cpf: '00000000001' }, bases(), () => false);
    assert.equal(r.categoria, 'Docente');
  });
  test('só TAE → Servidor', () => {
    const r = classificarParticipante({ cpf: '00000000002' }, bases(), () => false);
    assert.equal(r.categoria, 'Servidor');
  });
  test('só aluno → Discente', () => {
    const r = classificarParticipante({ cpf: '00000000003' }, bases(), ehAluno);
    assert.equal(r.categoria, 'Discente');
  });
  test('multi-vínculo TAE+Aluno → Discente (aluno ganha) e registra 2 vínculos', () => {
    const b = bases(); b.taesCPF.add('00000000003');
    const r = classificarParticipante({ cpf: '00000000003' }, b, ehAluno);
    assert.equal(r.categoria, 'Discente');
    assert.deepEqual(r.vinculos.sort(), ['Aluno', 'Servidor']);
  });
  test('docente+TAE (sem aluno) → Docente', () => {
    const b = bases(); b.taesCPF.add('00000000001');
    const r = classificarParticipante({ cpf: '00000000001' }, b, () => false);
    assert.equal(r.categoria, 'Docente');
    assert.equal(r.vinculos.length, 2);
  });
  test('sem CPF (passaporte) → Externo', () => {
    const r = classificarParticipante({ cpf: '', passaporte: 'A1234' }, bases(), ehAluno);
    assert.equal(r.categoria, 'Externo');
    assert.equal(r.vinculos.length, 0);
  });
  test('CPF desconhecido → Externo', () => {
    const r = classificarParticipante({ cpf: '99999999999' }, bases(), ehAluno);
    assert.equal(r.categoria, 'Externo');
    // externo CONFERIDO: tinha CPF e não casou com nenhuma base — sem motivo
    assert.equal(r.motivo, undefined);
  });
  test('sem CPF: o motivo separa passaporte de quem não tem documento nenhum', () => {
    const comPassaporte = classificarParticipante({ cpf: '', passaporte: 'A1234' }, bases(), ehAluno);
    assert.equal(comPassaporte.motivo, 'passaporte');
    for (const p of [{ cpf: '' }, { cpf: null, passaporte: '   ' }, { passaporte: null }, { cpf: '---' }]) {
      const r = classificarParticipante(p, bases(), ehAluno);
      assert.equal(r.categoria, 'Externo');
      assert.equal(r.motivo, 'sem-documento');
    }
  });
  test('quem tem CPF e vínculo sai sem motivo', () => {
    assert.equal(classificarParticipante({ cpf: '00000000001' }, bases(), () => false).motivo, undefined);
  });
});
