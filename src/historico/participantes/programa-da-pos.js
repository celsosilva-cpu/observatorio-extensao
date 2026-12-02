// O programa da pós, como o SIGAA o escreve numa linha só.
//
// A ficha devolve, no campo Curso, algo como
//   "MESTRADO EM CIÊNCIAS BIOLÓGICAS/PPGBOT - BELÉM"
// e a página mostra três coisas separadas: nível, sigla e campus.
//
// A armadilha: o NOME pode ter " - " dentro ("ADMINISTRAÇÃO PÚBLICA - PROFIAP"),
// então quebrar a linha pelo primeiro hífen devolve campus errado. Quem manda é
// a ÚLTIMA BARRA: antes dela vem nível + nome, depois dela vem "SIGLA - CAMPUS".
//
// Agrupar pela SIGLA, nunca pelo nome: o SIGAA escreve o mesmo programa de
// jeitos diferentes conforme o nível — PPGSPAA é "SAÚDE E PRODUÇÃO ANIMAL NA
// AMAZÔNIA" no mestrado e "DA AMAZÔNIA" no doutorado —, e agrupar pelo nome
// parte um programa em dois.
//
// Nada aqui é adivinhado: o que a linha não diz sai como null, nunca como um
// palpite. "(a ficha não trouxe o curso)" é a resposta do próprio coletor
// quando a ficha veio sem o campo, e vale o mesmo que vazio.

const NIVEIS = { MESTRADO: 'Mestrado', DOUTORADO: 'Doutorado' };
const VAZIO = { nivel: null, nome: null, sigla: null, campus: null };

function decompoePrograma(linha) {
  const s = String(linha == null ? '' : linha).trim();
  if (!s || s.startsWith('(')) return { ...VAZIO };

  const barra = s.lastIndexOf('/');
  if (barra < 0) return { ...VAZIO };

  const cabeca = s.slice(0, barra).trim();
  const cauda = s.slice(barra + 1).trim();

  // "SIGLA - CAMPUS": o primeiro " - " da cauda, porque a sigla não o contém.
  // "TOMÉ-AÇU" tem hífen, mas sem espaços em volta, e por isso não confunde.
  const m = cauda.match(/^(.+?)\s+-\s+(.+)$/);
  const sigla = m ? m[1].trim().toUpperCase() : (cauda ? cauda.toUpperCase() : null);
  const campus = m ? m[2].trim().toUpperCase() : null;
  if (!sigla) return { ...VAZIO };

  // "MESTRADO EM <nome>" / "DOUTORADO EM <nome>", com ou sem qualificador no
  // meio: "MESTRADO INTEGRADO EM", "MESTRADO PROFISSIONAL EM". Exigir o nível
  // colado ao "EM" jogava essas pessoas em "sem informação" — mestrado
  // profissional é mestrado. Qualquer outro nível fica em branco em vez de
  // virar mestrado por omissão.
  const n = cabeca.match(/^(MESTRADO|DOUTORADO)(?:\s+[A-ZÇÃÁÉÍÓÚÂÊÔÕÀ]+)*?\s+EM\s+(.+)$/i);
  const nivel = n ? (NIVEIS[n[1].toUpperCase()] || null) : null;
  const nome = n ? n[2].trim() : (cabeca || null);

  return { nivel, nome, sigla, campus };
}

module.exports = { decompoePrograma };
