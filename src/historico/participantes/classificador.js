const { normalizarCpf } = require('./normalizar-cpf');

// Classifica um participante em Externo/Docente/Discente/Servidor.
// `ehAluno(cpf)` é injetado (no piloto, consulta o SIGAA com cache).
// Prioridade em multi-vínculo: Aluno > Docente > Servidor > Externo.
// Retorna { categoria, vinculos } — `vinculos` guarda TODAS as detecções
// (para o registro de multi-vínculo).
//
// SEM CPF não há como conferir vínculo, e a pessoa é contada como Externo. São
// dois casos de naturezas diferentes, e `motivo` diz qual:
//   'passaporte'    — a lista traz passaporte: é estrangeiro, e contá-lo como
//                     externo tem fundamento;
//   'sem-documento' — nem CPF nem passaporte: cai em Externo por falta de
//                     alternativa. "Externo" é o indicador que distingue
//                     extensão de ensino; enquanto esse resto não for medido,
//                     não se sabe quanto do indicador é medida e quanto é sobra.
// Quem tem CPF sai sem `motivo`. A categoria gravada NÃO mudou — isto só
// permite contar (ver scripts/classificar-participantes.js).
function classificarParticipante(participante, bases, ehAluno) {
  const cpf = normalizarCpf(participante.cpf);
  if (!cpf) {
    const temPassaporte = Boolean(String(participante.passaporte == null ? '' : participante.passaporte).trim());
    return { categoria: 'Externo', vinculos: [], motivo: temPassaporte ? 'passaporte' : 'sem-documento' };
  }

  const vinculos = [];
  if (bases.docentesCPF.has(cpf)) vinculos.push('Docente');
  if (bases.taesCPF.has(cpf)) vinculos.push('Servidor');
  if (ehAluno(cpf)) vinculos.push('Aluno');

  let categoria;
  if (vinculos.includes('Aluno')) categoria = 'Discente';
  else if (vinculos.includes('Docente')) categoria = 'Docente';
  else if (vinculos.includes('Servidor')) categoria = 'Servidor';
  else categoria = 'Externo';

  return { categoria, vinculos };
}

module.exports = { classificarParticipante };
