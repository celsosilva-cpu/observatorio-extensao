// ============================================================================
// Creditação curricular da extensão, curso a curso — a fonte OFICIAL.
//
// ORIGEM: "Quadro — Levantamento da carga horária da creditação curricular da
// extensão, cursos regulares de graduação da Ufra, PPCs 2023", levantamento da
// PROEX sobre os PPCs aprovados no CONSEPE em 2023. Recebido em 13/11/2026.
//
// POR QUE ISTO EXISTE
// Até aqui o painel media a curricularização por fora: contava ações marcadas
// como "atividade complementar" no SIGAA e trazia TRÊS cursos com a matriz lida
// à mão (src/historico/matrizes-extensao.js). Mas o que a Res. CNE/CES nº 7/2018
// exige não está nas ações: está na MATRIZ — CH de extensão ÷ CH total do curso
// ≥ 10%. Este quadro traz essa conta para os 44 cursos de graduação.
//
// AS QUATRO SITUAÇÕES, como a própria PROEX classificou:
//   'sim'           curricularizou e a CH do PPC atinge os 10%
//   'abaixo'        curricularizou, mas a CH informada no PPC fica abaixo do
//                   mínimo de 10% do MEC (o "*" do quadro)
//   'inconsistente' o PPC apresenta inconsistências (o "**" do quadro)
//   'nao'           não realizou a curricularização no PPC
//
// DCE e ACE são as duas formas de creditar: Disciplina Curricular de Extensão
// (extensão diluída em componente regular) e Atividade Curricular de Extensão
// (componente próprio). A soma das duas é a CH creditada.
//
// O PERCENTUAL é CALCULADO aqui (chExtensao ÷ chTotal), não copiado do quadro.
// Onde a aritmética discorda da classificação oficial, vale a classificação e a
// diferença aparece declarada — é o caso de Zootecnia/Paragominas, 433h de
// 4.332h = 9,995%, marcada SIM no quadro por arredondamento.
//
// Ver memória [[project_curricularizacao_10pct_matriz]].
// ============================================================================

const CURSOS = [
  { curso: 'Agronomia', campus: 'Belém', chTotal: 3920, chExtensao: 450, dce: 450, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Agronomia', campus: 'Capanema', chTotal: 4010, chExtensao: 442, dce: 318, ace: 124, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Agronomia', campus: 'Capitão Poço', chTotal: 3930, chExtensao: 440, dce: 440, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Agronomia', campus: 'Paragominas', chTotal: 3900, chExtensao: 332, dce: 272, ace: 60, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Agronomia', campus: 'Parauapebas', chTotal: 4277, chExtensao: 457, dce: 142, ace: 315, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Administração', campus: 'Capanema', chTotal: 3060, chExtensao: 380, dce: 380, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Administração', campus: 'Paragominas', chTotal: 3045, chExtensao: 120, dce: 0, ace: 120, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Administração', campus: 'Parauapebas', chTotal: 3000, chExtensao: 300, dce: 300, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Administração', campus: 'Tomé-Açu', chTotal: 3090, chExtensao: 205, dce: 185, ace: 20, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Biológicas/Biologia (BACHARELADO)', campus: 'Belém', chTotal: 3575, chExtensao: 370, dce: 270, ace: 100, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Biológicas/Biologia (BACHARELADO)', campus: 'Capanema', chTotal: 3590, chExtensao: 365, dce: 365, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Biológicas/Biologia (BACHARELADO)', campus: 'Capitão Poço', chTotal: 3635, chExtensao: 365, dce: 365, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Biológicas/Biologia (LICENCIATURA)', campus: 'UAB', chTotal: 3780, chExtensao: 405, dce: 405, ace: 0, situacao: 'sim', periodo: null, publicado: true },
  { curso: 'Ciências Biológicas/Biologia (LICENCIATURA)', campus: 'Capanema', chTotal: 3705, chExtensao: 485, dce: 485, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Biológicas/Biologia (LICENCIATURA)', campus: 'Tomé-Açu', chTotal: 3945, chExtensao: 505, dce: 505, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Contábeis', campus: 'Capanema', chTotal: 3050, chExtensao: 315, dce: 315, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Contábeis', campus: 'Paragominas', chTotal: 3020, chExtensao: 300, dce: 180, ace: 120, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Ciências Contábeis', campus: 'Tomé-Açu', chTotal: 3020, chExtensao: 315, dce: 315, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Ciência e Tecnologia de Alimentos', campus: 'Belém', chTotal: 3615, chExtensao: 362, dce: 362, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Computação (LICENCIATURA)', campus: 'Belém', chTotal: 3385, chExtensao: 340, dce: 340, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Computação (LICENCIATURA)', campus: 'Capitão Poço', chTotal: 3245, chExtensao: 325, dce: 325, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Enfermagem', campus: 'Parauapebas', chTotal: 4105, chExtensao: 420, dce: 420, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Agrícola', campus: 'Tomé-Açu', chTotal: 4446, chExtensao: 427, dce: 100, ace: 147, situacao: 'inconsistente', periodo: '2023.2', publicado: true, ressalva: 'PPC informa 427 h; estrutura discrimina 247 h. Diferença: 180 h.' },
  { curso: 'Engenharia Ambiental e Enérgias Renováveis', campus: 'Belém', chTotal: 3835, chExtensao: 90, dce: 90, ace: 0, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Ambiental e Sanitária', campus: 'Capanema', chTotal: 3852, chExtensao: 471, dce: 420, ace: 51, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Cartográfica e de Agrimensura', campus: 'Belém', chTotal: 3695, chExtensao: 375, dce: 375, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Florestal', campus: 'Belém', chTotal: 4125, chExtensao: 45, dce: 45, ace: 0, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Florestal', campus: 'Capitão Poço', chTotal: 4167, chExtensao: 428, dce: 328, ace: 100, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Florestal', campus: 'Paragominas', chTotal: 3915, chExtensao: 392, dce: 244, ace: 148, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia Florestal', campus: 'Parauapebas', chTotal: 3880, chExtensao: 390, dce: 310, ace: 80, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia de Pesca', campus: 'Belém', chTotal: 4140, chExtensao: 420, dce: 420, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Engenharia de Produção', campus: 'Parauapebas', chTotal: 3935, chExtensao: 405, dce: 405, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Letras - Libras', campus: 'Belém', chTotal: null, chExtensao: null, dce: 0, ace: 0, situacao: 'nao', periodo: null, publicado: false },
  { curso: 'Letras - Português', campus: 'Belém', chTotal: 3225, chExtensao: 415, dce: 345, ace: 60, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Letras - Português', campus: 'Tomé-Açu', chTotal: 3225, chExtensao: 330, dce: 330, ace: 0, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Medicina Veterinária', campus: 'Belém', chTotal: 5562, chExtensao: 557, dce: 145, ace: 412, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Pedagogia', campus: 'Belém', chTotal: 3330, chExtensao: 265, dce: 115, ace: 150, situacao: 'abaixo', periodo: '2023.2', publicado: true },
  { curso: 'Sistemas da Informação', campus: 'UAB', chTotal: 3000, chExtensao: 300, dce: 248, ace: 52, situacao: 'sim', periodo: null, publicado: true },
  { curso: 'Sistemas da Informação', campus: 'Belém', chTotal: 3000, chExtensao: 300, dce: 248, ace: 52, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Sistemas da Informação', campus: 'Capitão Poço', chTotal: 3000, chExtensao: 300, dce: 275, ace: 25, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Sistemas da Informação', campus: 'Paragominas', chTotal: 3000, chExtensao: 300, dce: 180, ace: 120, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Zootecnia', campus: 'Belém', chTotal: 4155, chExtensao: 416, dce: 293, ace: 123, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Zootecnia', campus: 'Paragominas', chTotal: 4332, chExtensao: 433, dce: 362, ace: 71.2, situacao: 'sim', periodo: '2023.2', publicado: true },
  { curso: 'Zootecnia', campus: 'Parauapebas', chTotal: 4335, chExtensao: 435, dce: 15, ace: 420, situacao: 'sim', periodo: '2023.2', publicado: true },
];

const MINIMO = 0.10; // Res. CNE/CES nº 7/2018, art. 4º

/**
 * Diferença entre a CH de extensão declarada e a soma dos componentes
 * (DCE + ACE), em horas. Zero quando fecham.
 *
 * Duas divergem no quadro de 2023:
 *   Engenharia Agrícola / Tomé-Açu ... 180h — a PROEX marcou com ** e descreveu
 *   Letras - Português / Belém ....... 10h — NÃO marcada; achado nosso em
 *     13/11/2026, quando o teste passou a somar as duas colunas. Não
 *     "corrigimos" o número: não sabemos qual dos dois está certo, e inventar
 *     um valor seria pior do que mostrar a diferença.
 *   Zootecnia / Paragominas ........ -0,2h — arredondamento: a ACE do quadro
 *     é 71,2h e a soma dá 433,2h contra 433h declaradas. É o mesmo curso
 *     que aparece no piso por arredondamento (9,995%).
 */
function divergenciaCH(c) {
  if (!c || c.chExtensao == null) return 0;
  return Math.round((c.chExtensao - (c.dce || 0) - (c.ace || 0)) * 10) / 10;
}

// Percentual da matriz destinado à extensão. null quando falta uma das pontas.
function pctExtensao(c) {
  if (!c || !c.chTotal || c.chExtensao == null) return null;
  return c.chExtensao / c.chTotal;
}

// Retrato do conjunto: contagem por situação, CH somada e os que ficam abaixo.
function resumoCreditacao(cursos = CURSOS) {
  const porSituacao = { sim: 0, abaixo: 0, inconsistente: 0, nao: 0 };
  let chTotal = 0, chExtensao = 0, dce = 0, ace = 0;
  cursos.forEach((c) => {
    porSituacao[c.situacao] = (porSituacao[c.situacao] || 0) + 1;
    if (c.chTotal) chTotal += c.chTotal;
    if (c.chExtensao) { chExtensao += c.chExtensao; dce += c.dce; ace += c.ace; }
  });
  const comConta = cursos.filter((c) => pctExtensao(c) !== null);
  const pcts = comConta.map(pctExtensao).sort((a, b) => a - b);
  return {
    cursos: cursos.length,
    porSituacao,
    chTotal, chExtensao, dce, ace,
    pctAgregado: chTotal ? chExtensao / chTotal : null,
    mediana: pcts.length ? pcts[Math.floor(pcts.length / 2)] : null,
    menor: pcts.length ? pcts[0] : null,
    maior: pcts.length ? pcts[pcts.length - 1] : null,
    semConta: cursos.length - comConta.length,
  };
}

module.exports = { CURSOS, MINIMO, pctExtensao, divergenciaCH, resumoCreditacao };
