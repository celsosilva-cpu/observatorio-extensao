'use strict';

// Família de formato do PRODUTO de extensão (página Produtos, 15/11/2026 —
// docs/proposta-pagina-produtos.md).
//
// O SIGAA registra o tipo do produto com a lista do FORPROEX (2007, Quadro 9):
// livro, artigo, cartilha, manual, vídeo, jogo educativo… São 16 tipos em uso e
// alguns com 1 ou 2 casos; a página agrupa em quatro famílias, mais uma:
//
//   material          material educativo: cartilha, manual, fascículo, jogo
//   publicacao        livro, eBook, capítulo, artigo, anais, revista, jornal,
//                     relatório técnico, comunicação
//   midia             audiovisual (vídeo, outros), programa de rádio, de TV,
//                     aplicativo
//   outros            "OUTROS" e o que não casa acima
//   outra_modalidade  visita registrada como produto (13 casos até 2026): não é
//                     produto. Fica na conta, fora das listas — como em Serviços.

const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

const FAMILIAS = [
  { id: 'material', rotulo: 'Materiais educativos' },
  { id: 'publicacao', rotulo: 'Publicações' },
  { id: 'midia', rotulo: 'Audiovisual e mídia' },
  { id: 'outros', rotulo: 'Outros produtos' },
  { id: 'outra_modalidade', rotulo: 'Parece outra modalidade' },
];

function familiaProduto(p) {
  if (!p) return null;
  const t = sem(p.tipoEsp), tit = sem(p.tit);
  // visita a um projeto ou espaço, registrada como produto
  if (/^VISITA|\bVISITA (GUIADA|MONITORADA|DA|DO|DE)\b/.test(tit) && !/CARTILHA|VIDEO|GUIA INTERATIVO/.test(tit)) return 'outra_modalidade';
  if (/CARTILHA|MANUAL|FA?CICULO|FASCICULO|JOGO/.test(t)) return 'material';
  if (/LIVRO|EBOOK|CAPITULO|ARTIGO|ANAIS|REVISTA|JORNAL|RELATORIO|COMUNICACAO/.test(t)) return 'publicacao';
  if (/AUDIOVISUAL|RADIO|\bTV\b|APLICATIVO|SOFTWARE/.test(t)) return 'midia';
  return 'outros';
}

module.exports = { FAMILIAS, familiaProduto };
