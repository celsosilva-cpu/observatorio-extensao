const { normalizarCpf } = require('./normalizar-cpf');

// Classifica um participante em Externo/Docente/Discente/Servidor.
// `ehAluno(cpf)` é injetado (no piloto, consulta o SIGAA com cache).
// Prioridade em multi-vínculo: Aluno > Docente > Servidor > Externo.
// Retorna { categoria, vinculos } — `vinculos` guarda TODAS as detecções
// (para o registro de multi-vínculo).
function classificarParticipante(participante, bases, ehAluno) {
  const cpf = normalizarCpf(participante.cpf);
  if (!cpf) return { categoria: 'Externo', vinculos: [] }; // passaporte / sem CPF válido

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
