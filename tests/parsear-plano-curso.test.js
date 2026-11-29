// ============================================================================
// Parser do "Plano de Curso" da turma (drill da curricularização por curso).
// O código do componente (ex.: AGCPP166) identifica o curso pelo prefixo.
// Rodar: node --test tests/parsear-plano-curso.test.js
// ============================================================================

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { parsearPlanoCurso, cursoPorCodigoComponente, prefixoDe, PREFIXO_5 } = require('../src/historico/parsear-plano-curso');

describe('parsearPlanoCurso', () => {
  test('extrai código, componente, CH, turma e semestre da linha "Dados da Turma"', () => {
    const txt = 'Dados da Turma\nTurma:\tAGCPP166 - EXTENSÃO RURAL (30h) - Turma: 01 (2024.2)\nCarga Horária Total:\t30';
    assert.deepEqual(parsearPlanoCurso(txt), {
      codigoComponente: 'AGCPP166', componente: 'EXTENSÃO RURAL', ch: 30, turma: '01', semestre: '2024.2',
    });
  });

  test('componente com espaços é preservado (não corta no traço)', () => {
    const p = parsearPlanoCurso('EFCPP264 - TÓPICOS DE EXTENSÃO RURAL (45h) - Turma: 02 (2025.1)');
    assert.equal(p.codigoComponente, 'EFCPP264');
    assert.equal(p.componente, 'TÓPICOS DE EXTENSÃO RURAL');
    assert.equal(p.ch, 45);
    assert.equal(p.semestre, '2025.1');
  });

  test('texto sem a linha da turma retorna null', () => {
    assert.equal(parsearPlanoCurso('nada aqui'), null);
    assert.equal(parsearPlanoCurso(''), null);
    assert.equal(parsearPlanoCurso(null), null);
  });
});

describe('cursoPorCodigoComponente (prefixo → curso)', () => {
  test('AGCPP → Agronomia (Capitão Poço)', () => {
    assert.deepEqual(cursoPorCodigoComponente('AGCPP166'), { curso: 'Agronomia', campus: 'Capitão Poço', prefixo: 'AGCPP' });
  });
  test('EFCPP → Engenharia Florestal (Capitão Poço)', () => {
    assert.deepEqual(cursoPorCodigoComponente('EFCPP264'), { curso: 'Engenharia Florestal', campus: 'Capitão Poço', prefixo: 'EFCPP' });
  });
  test('prefixo desconhecido → null', () => {
    assert.equal(cursoPorCodigoComponente('XYZ999'), null);
    assert.equal(cursoPorCodigoComponente(''), null);
  });
  test('prefixoDe extrai as letras iniciais', () => {
    assert.equal(prefixoDe('AGCPP166'), 'AGCPP');
    assert.equal(prefixoDe('EFCPP264'), 'EFCPP');
  });
});

describe('a tabela de prefixo inteiro, e por que ela existe', () => {
  /* As duas primeiras letras NÃO identificam o curso sozinhas: "EA" é
     Engenharia Ambiental em Belém e em Capanema, mas Engenharia Agrícola em
     Tomé-Açu. São cursos diferentes, com PPCs diferentes — adivinhar pelo par
     de letras colocaria a atividade no curso errado. */
  test('EA muda de curso conforme o campus', () => {
    assert.equal(cursoPorCodigoComponente('EABEL100').curso, 'Engenharia Ambiental e Enérgias Renováveis');
    assert.equal(cursoPorCodigoComponente('EACAP100').curso, 'Engenharia Ambiental e Sanitária');
    assert.equal(cursoPorCodigoComponente('EATMA412').curso, 'Engenharia Agrícola');
  });

  /* Entraram em 14/11/2026, com o nome do componente confirmando cada um. */
  test('os três prefixos da recoleta de 14/11/2026', () => {
    assert.deepEqual(cursoPorCodigoComponente('LLBEL132'), { curso: 'Letras - Libras', campus: 'Belém' });
    assert.deepEqual(cursoPorCodigoComponente('CCPGM139'), { curso: 'Ciências Contábeis', campus: 'Paragominas' });
    assert.deepEqual(cursoPorCodigoComponente('LPBEL094'), { curso: 'Letras - Português', campus: 'Belém' });
  });

  /* Ficam sem curso de propósito, e cada um por uma razão conferida na consulta
     pública do SIGAA em 13/11/2026: PBAA e SPA são PÓS-GRADUAÇÃO (a Res. 7/2018
     é de graduação) e AGFPR é do PROJETO FORMA PARÁ, cujos cursos não estão
     entre os 44 PPCs do quadro da PROEX. Atribuir a atividade a uma das cinco
     Agronomias de campus seria inventá-la em curso que não a recebeu. */
  test('pós-graduação e Forma Pará seguem sem curso, de propósito', () => {
    assert.equal(cursoPorCodigoComponente('PBAA0048'), null);
    assert.equal(cursoPorCodigoComponente('SPA0393'), null);
    assert.equal(cursoPorCodigoComponente('AGFPR565'), null);
  });

  /* Recuperados pela consulta pública quando o "Plano de Curso" da turma não
     abriu: estes três códigos vieram de lá e precisam cair no curso certo. */
  test('os códigos recuperados à mão caem no curso certo', () => {
    assert.deepEqual(cursoPorCodigoComponente('MVBEL328'), { curso: 'Medicina Veterinária', campus: 'Belém' });
    assert.deepEqual(cursoPorCodigoComponente('MVBEL228'), { curso: 'Medicina Veterinária', campus: 'Belém' });
    // AGCAP não precisa estar na tabela: AG + CAP já resolvem pela regra de
    // 2+3 letras, que devolve também o prefixo usado.
    assert.deepEqual(cursoPorCodigoComponente('AGCAP269'), { curso: 'Agronomia', campus: 'Capanema', prefixo: 'AGCAP' });
  });

  test('todo curso da tabela existe no quadro de PPCs da PROEX', () => {
    const { CURSOS } = require('../src/historico/creditacao-curricular');
    const oficiais = new Set(CURSOS.map((c) => c.curso + '|' + c.campus));
    Object.entries(PREFIXO_5 || {}).forEach(([pref, par]) => {
      assert.ok(oficiais.has(par[0] + '|' + par[1]), pref + ' aponta para curso fora do quadro: ' + par.join(' / '));
    });
  });
});
