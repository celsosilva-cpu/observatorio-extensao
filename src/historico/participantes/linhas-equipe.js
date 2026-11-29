// Tratamento das LINHAS das tabelas "Membro de equipe organizadora" e
// "Público alvo" da tela Selecionar Membros da Ação (CCEP).
//
// Por que este arquivo existe: até 09/11/2026 a leitura dessas tabelas
// acontecia inteira dentro de page.evaluate() — o navegador contava as linhas
// por categoria e devolvia só quatro números. Isso tinha dois custos:
//
//  1. O NOME de cada pessoa era descartado na hora. Sem nome não dá para
//     contar PESSOA DISTINTA entre ações, e sem isso os indicadores PA8 e PA9
//     do IBEU ("docentes/técnicos envolvidos em extensão") só podiam ser
//     calculados sobre quem COORDENA — um piso, não a medida.
//  2. A classificação rodava dentro do navegador, onde teste automatizado não
//     alcança. Agora o scraper devolve o TEXTO CRU e a decisão acontece aqui,
//     em Node, coberta por teste.
//
// A contagem passa a ser DERIVADA das linhas. Assim contagem e lista nunca
// podem divergir: são a mesma coisa, lida uma vez.

// Categoria do SIGAA → o rótulo curto que o banco usa.
// ATENÇÃO: este rótulo é o que o SIGAA DECLARA, não verificação por CPF nem
// cruzamento com o registro funcional. Um "DOCENTE" aqui é alguém que foi
// cadastrado como docente naquela ação. A verificação é outro passo.
function classificarCategoria(texto) {
  const c = String(texto == null ? '' : texto).trim().toUpperCase();
  if (!c) return null;
  if (c.includes('EXTERNO')) return 'externo';
  if (c.includes('DOCENTE')) return 'docente';
  if (c.includes('DISCENTE')) return 'discente';
  // "SERVIDOR" e "TÉCNICO ADMINISTRATIVO" caem no mesmo balde
  if (c.includes('SERVIDOR') || c.includes('TECNICO') || c.includes('TÉCNICO') || c.includes('ADMINISTRATIVO')) return 'servidor';
  return null;
}

// Limpa o nome como ele vem da célula: espaços dobrados, quebras de linha e
// um eventual sufixo entre parênteses que o SIGAA usa em algumas telas.
function limparNome(texto) {
  return String(texto == null ? '' : texto)
    .replace(/\s+/g, ' ')
    .trim();
}

const zerado = () => ({ externo: 0, docente: 0, discente: 0, servidor: 0 });

// Linhas cruas do scraper -> { linhas, membros, publico }.
//
// `cruas` é [{ lista, nome, categoria, funcao }] com `categoria` ainda no texto do
// SIGAA. Linha sem categoria reconhecida NÃO entra: é cabeçalho, rodapé de
// paginação ou linha-título com colspan — o mesmo critério que a contagem
// antiga usava, agora explícito.
function tratarLinhas(cruas) {
  const linhas = [];
  const membros = zerado();
  const publico = zerado();

  (cruas || []).forEach((bruta) => {
    const categoria = classificarCategoria(bruta && bruta.categoria);
    if (!categoria) return;
    const nome = limparNome(bruta && bruta.nome);
    const lista = bruta && bruta.lista === 'publico' ? 'publico' : 'membros';
    // `funcao` é o papel na ação (coordenação, aluno membro, ministrante).
    // Vem da coluna "Função" da equipe ou "Participação" do público, e pode
    // vir vazia — nem toda tela traz a coluna.
    const funcao = limparNome(bruta && bruta.funcao);
    linhas.push({ lista, nome, categoria, funcao });
    (lista === 'publico' ? publico : membros)[categoria]++;
  });

  return { linhas, membros, publico };
}

// ════════════════════════════════════════════════════════════════════════════
// NOME DE MEMBRO EXTERNO — por que precisa de uma segunda tela
//
// A tela "Selecionar Membros da Ação" (CCEP) NÃO traz o nome de quem é
// EXTERNO: a célula vem literalmente vazia no HTML (<td></td>). Verificado no
// HTML real em 11/11/2026, na EV221-2025 — 120 das 157 linhas assim, e a única
// externa COM nome ali tinha registro próprio no SIGAA.
//
// A "Visualização da Ação de Extensão" (o ícone view.gif, ao lado da seta que
// leva à tela acima) traz o nome de TODOS, externos inclusive: 119 de 119
// preenchidos na mesma ação. As duas telas listam a equipe na MESMA ORDEM,
// com as mesmas categorias e funções — conferido linha a linha nas capturas.
//
// Esta função junta as duas: usa a segunda só para preencher o que falta na
// primeira. E ela se RECUSA a fazer isso se as listas não baterem em tamanho e
// em sequência de categoria — casar nome errado com pessoa errada é pior do
// que deixar em branco.
function completarNomes(linhas, daVisualizacao) {
  const lista = linhas || [];
  const viz = daVisualizacao || [];
  const membros = lista.filter((l) => l.lista === 'membros');
  if (!membros.length) return { linhas: lista, preenchidos: 0, motivo: 'sem equipe' };
  if (membros.length !== viz.length) {
    return { linhas: lista, preenchidos: 0, motivo: 'contagem diferente (' + membros.length + ' x ' + viz.length + ')' };
  }
  for (let i = 0; i < membros.length; i++) {
    if (classificarCategoria(viz[i] && viz[i].categoria) !== membros[i].categoria) {
      return { linhas: lista, preenchidos: 0, motivo: 'ordem diferente na posição ' + i };
    }
  }
  let preenchidos = 0;
  let i = 0;
  const novas = lista.map((l) => {
    if (l.lista !== 'membros') return l;
    const nome = limparNome(viz[i++].nome);
    if (l.nome && l.nome.trim()) return l;          // o que já veio não se toca
    if (!nome) return l;
    preenchidos++;
    return Object.assign({}, l, { nome });
  });
  return { linhas: novas, preenchidos, motivo: null };
}

module.exports = { classificarCategoria, limparNome, tratarLinhas, completarNomes, zerado };
