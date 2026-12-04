// O FORMATO DA AÇÃO: não de que ela trata, mas O QUE ELA É.
//
// POR QUE ISTO EXISTE
// 04/12/2026. O Celso mostrou quatro cartões do feed, um atrás do outro:
//   "Oficina de Redação Científica"            → uma mesa de estudo vazia
//   "V Feira Vocacional da UFRA Capanema"      → um currículo em cima da mesa
//   "OFICINA DE COLETA DE DADOS..."            → sala de aula de quadro vazio
//   "FEIRA DE CIÊNCIA E EXTENSÃO - Entomologia"→ uma lupa sobre uma folha
// O ASSUNTO estava certo nas quatro. O que faltava era a ação acontecendo. E
// ele tinha mandado, dias antes, as fotos do Instagram da UFRA: feira é barraca
// branca, mesa comprida, cartaz, muda em vaso e gente andando entre os
// estandes; oficina é gente debruçada em volta de uma mesa, material espalhado,
// mão na massa.
//
// Então a capa passou a ter DUAS perguntas, e não uma:
//   DE QUE TRATA → a família do título      (familias-capa.js)
//   O QUE É      → o formato                (este arquivo)
// Quando a ação é feira ou oficina, o formato manda na imagem e o assunto entra
// como o que está em exposição nos estandes ou em cima da mesa de trabalho.
//
// O TÍTULO VALE MAIS QUE O CAMPO DO SIGAA. "Oficina de Redação Científica" está
// cadastrada como CURSO · MINICURSO; quem a anuncia chama de oficina, e é
// oficina. Lemos primeiro o título e só depois o tipo específico.
//
// E O QUE NÃO ENTRA AQUI, de propósito: MINICURSO, CAPACITAÇÃO, PALESTRA,
// ENCONTRO, SEMINÁRIO. Nessas a imagem do assunto é tão boa quanto — às vezes
// melhor — do que uma plateia genérica. Formato só entra onde a cena da ação é
// visualmente mais forte que a do assunto, e onde a palavra do cadastro é
// confiável. Acrescentar um formato novo é acrescentar uma linha aqui e uma
// cena em prompt-capa.js.
//
// "WORKSHOP" TAMBÉM FICOU DE FORA, e não por esquecimento: na universidade
// brasileira a palavra virou sinônimo de encontro com palestras. Dos cinco
// títulos com "workshop" no feed, só um é mão na massa ("Preparação de Amostras
// para Análises Proteômicas"); os outros quatro são mesa de debate. Mandar uma
// mesa de trabalho para eles seria errar na direção oposta.

const { normalizar } = require('./familias-capa');

// slug · rótulo · o que o TÍTULO precisa dizer · o que o TIPO ESPECÍFICO precisa dizer
//
// "exposição" não está na regra do título de propósito: todas as 15 ações cujo
// título traz a palavra já estão cadastradas como EXPOSIÇÃO ou FEIRA DE
// EXPOSIÇÃO, e no título ela também aparece em "exposição a agrotóxicos", que é
// palestra de risco, não mostra de estande.
const FORMATOS = [
  ['feira', 'Feira, mostra ou exposição', / feira | feiras /, /^ (feira|exposicao|mostra)/],
  ['oficina', 'Oficina de mão na massa', / oficina | oficinas /, /^ oficina/],
];

const SLUGS_FORMATO = FORMATOS.map((f) => f[0]);

// O formato de uma ação do feed; null quando ela não é nem feira nem oficina.
function formatoDaAcao(acao) {
  const tit = normalizar(acao && acao.tit);
  for (const [slug, , noTitulo] of FORMATOS) if (noTitulo.test(tit)) return slug;
  const tipo = normalizar(acao && acao.tipoEsp);
  for (const [slug, , , noTipo] of FORMATOS) if (noTipo.test(tipo)) return slug;
  return null;
}

const ehFormato = (slug) => SLUGS_FORMATO.includes(slug);

const rotuloDoFormato = (slug) => {
  const f = FORMATOS.find((x) => x[0] === slug);
  return f ? f[1] : null;
};

module.exports = { FORMATOS, SLUGS_FORMATO, formatoDaAcao, ehFormato, rotuloDoFormato };
