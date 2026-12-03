// A folha de pedidos: as capas que mais vestem o feed, para gerar à mão.
//
// A oficina (scripts/gerar-capas.js) pede as imagens ao serviço e cobra por
// isso. Esta folha faz a mesma escolha SEM gastar nada: escreve os pedidos num
// papel para alguém colar no ChatGPT, baixar a imagem e guardar na pasta.
//
// A ORDEM NÃO É A DA OFICINA. Lá a fila é por urgência, porque quem tem
// inscrição aberta precisa de capa hoje. Aqui a ordem é por COBERTURA: a
// família com mais ações na agenda vem primeiro, porque uma imagem só veste
// dezenas de cartões. Dentro de cada família, porém, o título escolhido é o
// mais urgente — é a oficina que decide isso, e esta folha só aproveita.

const { FAMILIAS, rotuloDaFamilia } = require('./familias-capa');
const { promptDaCapa } = require('./prompt-capa');

const SLUGS = new Set(FAMILIAS.map((f) => f[0]));

// Quantas ações da agenda cada família veste.
function contarPorFamilia(acoes) {
  const conta = {};
  for (const a of acoes || []) if (a.fam && SLUGS.has(a.fam)) conta[a.fam] = (conta[a.fam] || 0) + 1;
  return conta;
}

// `fila` vem da oficina (montarFila), já na ordem de urgência e já sem as
// famílias cheias e os títulos que viraram imagem. Aqui só reordenamos.
function folhaDePedidos({ acoes, fila, quantas = 20, estilo = 'foto' }) {
  const conta = contarPorFamilia(acoes);
  const primeiraDaFamilia = new Map();
  for (const item of fila || []) if (!primeiraDaFamilia.has(item.fam)) primeiraDaFamilia.set(item.fam, item);

  const totalComFamilia = Object.values(conta).reduce((s, n) => s + n, 0);

  const escolhidas = [...primeiraDaFamilia.values()]
    .sort((a, b) => (conta[b.fam] || 0) - (conta[a.fam] || 0) || a.fam.localeCompare(b.fam))
    .slice(0, quantas)
    .map((item) => ({
      arquivo: `${item.fam}-${item.n}.png`,
      fam: item.fam,
      rotulo: rotuloDaFamilia(item.fam),
      cobre: conta[item.fam] || 0,
      titulo: item.titulo,
      prompt: promptDaCapa(item.fam, { estilo, titulo: item.titulo }),
    }));

  return {
    pedidos: escolhidas,
    cobertura: escolhidas.reduce((s, p) => s + p.cobre, 0),
    totalComFamilia,
  };
}

module.exports = { folhaDePedidos, contarPorFamilia };
