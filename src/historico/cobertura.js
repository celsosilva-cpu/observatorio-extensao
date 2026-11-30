// Selo de cobertura do site: "N / M ações detalhadas no SIGAA".
//
// O selo fica colado ao número grande do painel, então os dois têm de falar da
// MESMA coisa. Até 30/11/2026 não falavam: o painel filtrava as ações pela
// situação gravada em `bi_acoes` (lida da ficha da ação) e o selo filtrava pela
// coluna `situacao` de `acoes_historicas` — que a descoberta preenche com o
// FILTRO usado na busca, não com algo lido da ação. Bastava a busca devolver
// uma ação de outra situação para as duas discordarem: em 2024 o selo dizia
// "536 / 540" ao lado de um painel com 535 ações.
//
// Regras, agora num lugar só e com teste:
//
// 1. A situação (e o ano, e o tipo) de uma ação já detalhada é a de `bi_acoes`,
//    a mesma que o painel usa. Só a ação ainda não detalhada cai na coluna da
//    descoberta — é o que se tem.
// 2. Código provisório ("PSxxx-2024") não é ação detalhável: é um grupo de ações
//    que o SIGAA ainda não numerou. Não entra no denominador — nenhuma coleta
//    resolve isso — e é contado à parte, em `aguardandoNumero`.
// 3. Ação fora do painel por situação (cancelada, removida, devolvida, não
//    aprovada) é contada em `retiradas`, por ano e por situação, para o site
//    poder DIZER quantas ficaram de fora em vez de só omiti-las.
//
// Função pura: recebe as linhas e as regras, devolve contagens.

function calcularCobertura({ historicas, bi, valida, foraDoEscopo, ehAcao, ehProvisorio }) {
  const biPorCodigo = new Map();
  (bi || []).forEach((b) => { if (b && b.codigo) biPorCodigo.set(b.codigo, b); });

  const cobertura = {};          // as cinco modalidades de ação
  const coberturaProducao = {};  // produtos (produção acadêmica decorrente)
  const retiradas = {};          // ações fora do painel por situação
  const retiradasProducao = {};
  const aguardandoNumero = {};   // códigos provisórios, por ano

  (historicas || []).forEach((h) => {
    const b = biPorCodigo.get(h.codigo);
    const ano = String((b && b.ano) || h.ano || '');
    if (!ano) return;
    const tipo = b ? b.tipo : h.tipo;
    if (foraDoEscopo(tipo)) return;

    if (ehProvisorio(h.codigo)) {
      aguardandoNumero[ano] = (aguardandoNumero[ano] || 0) + 1;
      return;
    }

    const acao = ehAcao(tipo);
    const situacao = b ? b.situacao : h.situacao;
    if (!valida(situacao)) {
      const alvo = acao ? retiradas : retiradasProducao;
      if (!alvo[ano]) alvo[ano] = { total: 0, porSituacao: {} };
      const rotulo = String(situacao).trim().toUpperCase();
      alvo[ano].total++;
      alvo[ano].porSituacao[rotulo] = (alvo[ano].porSituacao[rotulo] || 0) + 1;
      return;
    }

    const alvo = acao ? cobertura : coberturaProducao;
    if (!alvo[ano]) alvo[ano] = { coletadas: 0, descoberto: 0 };
    alvo[ano].descoberto++;
    if (h.detalhes_coletados === true) alvo[ano].coletadas++;
  });

  return { cobertura, coberturaProducao, retiradas, retiradasProducao, aguardandoNumero };
}

module.exports = { calcularCobertura };
