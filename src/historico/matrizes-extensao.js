// ============================================================================
// Curricularização — o 10% do MEC (Res. CNE/CES nº 7/2018, Art. 4º) POR CURSO.
//
//   %  =  CH de extensão na matriz  ÷  CH total do currículo do curso   ≥ 10%
//
// Denominador (chTotal): SIGAA "Estrutura Curricular" VIGENTE — público, sem login:
//   https://sigaa.ufra.edu.br/sigaa/public/curso/curriculo.jsf  (Relatório da Estrutura)
// Numerador (chExtensao): PPC do curso (coluna "Extensão" DCE/ACE da matriz).
//   ATENÇÃO: o SIGAA NÃO expõe a CH de extensão por componente — só o PPC tem.
//
// status: 'ok'         numerador confirmado no PPC vigente
//         'provisorio' numerador estimado (conferir soma no PPC)
//         'aguardando' falta o PPC vigente (ou a matriz recebida é antiga)
//
// Ver memória [[project_curricularizacao_10pct_matriz]].
// ============================================================================

const MATRIZES = {
  'Biologia|Capitão Poço': {
    matrizVigente: 'CBCCP23 (2023)',
    chTotal: 3635,      // SIGAA CBCCP23 — Total Mínima
    chExtensao: 365,    // PPC 2023 — coluna Extensão (DCE): CFG 61 + CFE 180 + CFP 124
    status: 'ok',
    componentes: [
      { nome: 'Oficinas de Extensão I', ch: 56 },
      { nome: 'Oficina de Extensão II', ch: 56 },
      { nome: 'Seminário de Integração', ch: 40 },
      { nome: 'Extensão diluída em disciplinas (DCE)', ch: 213 },
    ],
    fonte: 'Denominador: SIGAA CBCCP23 (3.635h). Numerador: PPC Biologia 2023 (365h — coluna Extensão/DCE).',
  },

  'Engenharia Florestal|Capitão Poço': {
    matrizVigente: 'EFCPP23 (2023)',
    chTotal: 4167,      // SIGAA EFCPP23 — Total Mínima
    chExtensao: 400,    // PPC EFCPP23 — DCE diluído (~300h) + bloco "Ações Curriculares de Extensão" (~100h). CONFERIR.
    status: 'provisorio',
    fonte: 'Denominador: SIGAA EFCPP23 (4.167h). Numerador provisório: coluna DCE + bloco ACE do PPC EFCPP23 — conferir soma.',
  },

  'Agronomia|Capitão Poço': {
    matrizVigente: 'AGCPP23 (2023)',
    chTotal: 3870,      // SIGAA AGCPP23 — Total Mínima
    chExtensao: null,   // PPC AGCPP23 ainda não codificado — a matriz AGCPP15 recebida é de 2010.
    status: 'aguardando',
    fonte: 'Denominador: SIGAA AGCPP23 (3.870h). Numerador: aguardando PPC vigente AGCPP23 (a AGCPP15 recebida é de 2010).',
  },
};

const META = 10; // % mínimo da CH curricular em extensão (Art. 4º)

// Produz a lista pronta pro painel (um objeto por curso vinculado a uma matriz).
function curriculo10() {
  return Object.entries(MATRIZES).map(([chave, v]) => {
    const [curso, campus] = chave.split('|');
    const pct = (v.chExtensao != null && v.chTotal)
      ? +(v.chExtensao / v.chTotal * 100).toFixed(1)
      : null;
    return {
      curso,
      campus,
      matriz: v.matrizVigente,
      chTotal: v.chTotal ?? null,
      chExtensao: v.chExtensao ?? null,
      pct,
      meta: META,
      cumpre: pct != null ? pct >= META : null,
      status: v.status,
      componentes: v.componentes || null,
      fonte: v.fonte,
    };
  });
}

module.exports = { MATRIZES, META, curriculo10 };
