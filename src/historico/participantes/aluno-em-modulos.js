// A pessoa é aluna da UFRA — em QUALQUER módulo?
//
// A classificação é residual: quem não é achado em nenhuma base cai em
// "Externo". Até 01/12/2026 ela perguntava só ao módulo de Graduação, então
// aluno de mestrado ou doutorado respondia "não é aluno" e engrossava a
// categoria de fora. A consulta já sabia abrir o Stricto; faltava usar.
//
// A ordem importa pelo custo: pergunta primeiro à graduação, que é onde está a
// maioria, e só vai à pós quando a primeira diz não. Quem é da graduação custa
// uma consulta, como antes; quem não é custa duas.
//
// MODULOS pode ser reduzido (por exemplo a ['graduacao']) para medir o custo da
// mudança ou voltar ao comportamento antigo sem mexer no código.
const MODULOS_PADRAO = ['graduacao', 'stricto'];

// `consultar(cpf, { modulo })` é injetado — no uso real, ehDiscentePorCpf.
// Devolve { aluno, modulo }: o módulo em que foi achada, ou null.
// Erro de consulta SOBE: um CPF que não deu para conferir não pode virar
// "externo" em silêncio.
async function alunoEmQualquerModulo(cpf, consultar, { modulos = MODULOS_PADRAO } = {}) {
  for (const modulo of modulos) {
    if (await consultar(cpf, { modulo })) return { aluno: true, modulo };
  }
  return { aluno: false, modulo: null };
}

module.exports = { alunoEmQualquerModulo, MODULOS_PADRAO };
