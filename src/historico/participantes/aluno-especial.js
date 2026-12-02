// ALUNO ESPECIAL: a terceira categoria da pós-graduação.
//
// Quem é: a pessoa matriculada numa DISCIPLINA da pós, não no programa. Entra
// com "Forma de Ingresso: ALUNO ESPECIAL POS-GRADUACAO" e, por não estar
// matriculada no curso, tem o campo "Curso" da ficha EM BRANCO.
//
// Era isso que estava por trás das 22 pessoas marcadas como "da pós, sem curso
// na ficha" (achado de 02/12/2026, conferindo a tela). Não era falha do robô
// nem erro de cadastro: é outra categoria, e ela merece nome próprio em vez de
// virar "sem informação".
//
// O PROGRAMA EXISTE, em outro lugar: na linha de resultado da busca, entre
// parênteses depois do nome —
//   FULANO DE TAL (MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AQUICULTURA...)
// Por extenso, sem sigla e sem campus, ao contrário da ficha.
//
// CUIDADO AO LER ISSO: o nome da pessoa está na MESMA célula. Estas funções
// extraem só o conteúdo do parêntese, e `tests/aluno-especial.test.js` guarda
// essa fronteira com um teste que falha se o nome vazar.

const normalizar = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ').trim().toUpperCase();

const RX_ALUNO = /nome|aluno|discente/i;
// Só vale como programa o parêntese que fala de pós: "(NOME SOCIAL)" e outros
// não entram.
const RX_PROGRAMA = /MESTRAD|DOUTORAD|P[OÓ]S-?GRADUA/i;

/** O que está entre parênteses na coluna do nome — nunca o nome. */
function programaEntreParenteses(linha) {
  if (!linha || !Array.isArray(linha.cabecalho) || !Array.isArray(linha.valores)) return null;
  let texto = null;
  linha.cabecalho.forEach((rot, i) => {
    if (texto === null && RX_ALUNO.test(String(rot || ''))) texto = linha.valores[i];
  });
  // Sem cabeçalho reconhecível, tenta a célula que TEM parêntese de pós.
  if (!texto) texto = linha.valores.find((v) => /\(/.test(String(v || '')) && RX_PROGRAMA.test(String(v || '')));
  if (!texto) return null;

  const m = String(texto).match(/\(([^()]*)\)\s*$/);
  if (!m) return null;
  const dentro = m[1].trim();
  return RX_PROGRAMA.test(dentro) ? dentro : null;
}

/** A forma de ingresso diz que é aluno especial? */
function ehAlunoEspecial(formaDeIngresso) {
  return /ALUNO ESPECIAL/.test(normalizar(formaDeIngresso));
}

/**
 * A sigla do programa, casando o nome por extenso com os programas já
 * conhecidos (que vieram da ficha, com sigla). Sem casamento, devolve null —
 * nunca a sigla mais parecida, que seria um palpite com cara de dado.
 */
function siglaPeloNome(textoDoParenteses, conhecidos) {
  const alvo = normalizar(textoDoParenteses);
  if (!alvo || !Array.isArray(conhecidos)) return null;
  for (const p of conhecidos) {
    const nome = normalizar(p && p.nome);
    if (nome && nome.length > 3 && alvo.includes(nome)) return p.sigla;
  }
  return null;
}

module.exports = { programaEntreParenteses, ehAlunoEspecial, siglaPeloNome };
