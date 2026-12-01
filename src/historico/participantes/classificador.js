const { normalizarCpf } = require('./normalizar-cpf');

// Classifica um participante em Externo/Docente/Discente/Servidor.
// `ehAluno(cpf)` é injetado (no piloto, consulta o SIGAA com cache).
// Prioridade em multi-vínculo: Aluno > Docente > Servidor > Externo.
// Retorna { categoria, vinculos } — `vinculos` guarda TODAS as detecções
// (para o registro de multi-vínculo).
//
// DOIS CAMINHOS LEVAM A "Externo", e os dois estão certos: quem traz CPF e não é
// achado em nenhuma base, e quem entra na lista sem CPF nenhum. Nos dois não há
// vínculo detectado, que é o que a categoria diz — ela se define por EXCLUSÃO.
// Participante da comunidade não tem por que ter matrícula ou registro funcional,
// e é dele que a extensão fala. Decisão de 01/12/2026, depois de se considerar (e
// descartar) uma categoria "Não identificado" para quem entra sem CPF: ela
// separaria por qualidade do registro o que a definição une por vínculo.
// Ver docs/conceitos-observatorio.md, no repositório interno.
//
// `motivo` fica, só para o resumo da rodada saber de onde veio cada Externo:
//   'passaporte'    — a lista traz passaporte (estrangeiro);
//   'sem-documento' — nem CPF nem passaporte.
// Quem tem CPF sai sem `motivo`. Nenhum dos dois muda a categoria.
//
// A ressalva que CONTINUA de pé é outra: toda lacuna nas bases infla a categoria,
// e por isso a cobertura delas é o que determina a qualidade da medida. A lacuna
// da PÓS-GRADUAÇÃO foi fechada em 01/12/2026: a classificação pergunta à
// graduação e, se não achar, ao Stricto (ver aluno-em-modulos.js). Lato sensu e
// técnico seguem fora.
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
