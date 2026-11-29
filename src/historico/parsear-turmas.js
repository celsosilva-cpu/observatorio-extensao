// Parser puro da seção "Curricularização da Atividade de Extensão" da lupa do SIGAA.
//
// Só ações marcadas como ACE (Atividade Curricular de Extensão) têm essa seção, que
// lista as TURMAS/COMPONENTES vinculados. Cada turma aparece como uma linha do tipo:
//   "2024.2 - EXTENSÃO RURAL - Turma 01 - Horário 3M45 (06/01/2025 - 26/04/2025)"
//
// Extrai { semestre, componente, turma, horario, periodo }. O componente é a ponte
// para o curso: cruzando com a matriz curricular (que lista os componentes do curso),
// dá para inferir a que curso a ACE pertence.
//
// Isolado e sem dependências pesadas, de propósito — testável sem abrir o navegador.

const RE_TURMA = /^(\d{4}\.\d)\s*-\s*(.+?)\s*-\s*Turma\s+(\S+)\s*-\s*Hor[aá]rio\s+(\S+)\s*(?:\(([^)]+)\))?/i;

function parsearTurmasCurricularizacao(texto) {
  if (!texto) return [];
  const linhas = String(texto).split('\n').map((s) => s.trim()).filter(Boolean);
  const out = [];
  const vistos = new Set();
  for (const linha of linhas) {
    const m = linha.match(RE_TURMA);
    if (!m) continue;
    const turma = {
      semestre:   m[1],
      componente: m[2].trim(),
      turma:      'Turma ' + m[3],
      horario:    m[4],
      periodo:    (m[5] || '').trim() || null,
    };
    // Dedup por semestre+componente+turma+horário (uma mesma turma pode repetir).
    const chave = [turma.semestre, turma.componente.toUpperCase(), turma.turma, turma.horario].join('|');
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    out.push(turma);
  }
  return out;
}

module.exports = { parsearTurmasCurricularizacao };
