// Quantas pessoas há na equipe de uma ação — e qual das duas leituras vale.
//
// O tamanho da equipe chega ao banco por dois caminhos, que leem A MESMA tela do
// SIGAA ("Selecionar Membros da Ação") com a mesma função, em momentos diferentes:
//
//   · a FICHA — o detalhamento conta as linhas e grava quatro números em
//     bi_acoes (membros_externo/docente/discente/servidor);
//   · a LISTA — a coleta de membros grava as mesmas linhas, com nome, em
//     acao_pessoa.
//
// Nada reconciliava as duas. Em 30/11/2026 elas discordavam em 44 ações — 42 no
// total de pessoas e mais 2 só na repartição por categoria —, e o site usava
// uma em cada lugar: a ficha no cartão de certificados, a lista no recorte por
// sexo. A EV106-2024 saía com 0 pessoas num e 176 no outro.
//
// Em todas, a lista era a leitura mais nova. Nas 42 que diferem no total:
//   · em 8 a ficha tinha ZERO — e equipe vazia não existe: toda ação tem ao
//     menos quem a coordena; zero é leitura que falhou;
//   · em 33 a lista tinha mais gente que a ficha. Quinze delas são programas,
//     projetos e prestações com a ficha lida em 05/11 e a lista dias depois; o
//     motivo de a ficha ter vindo menor não foi apurado;
//   · em 1 a lista tinha menos (a equipe encolheu de agosto a novembro).
//
// Mas a lista não vence sempre: a coleta de membros pula quem já tem lista, e a
// ficha é relida a cada coleta de ações. Daqui para a frente é a ficha que
// tende a ser a mais nova. Por isso a regra é a do relógio, não a da fonte:
//
//   1. sem lista de membros                    → a ficha (é o que se tem);
//   2. ficha desconhecida (nula ou zerada)     → a lista;
//   3. as duas conhecidas                      → a LIDA POR ÚLTIMO; na falta de
//      data de um dos lados, a lista (é conferível nome a nome).
//
// Funções puras: recebem linhas e números, devolvem números.

const CATEGORIAS = ['externo', 'docente', 'discente', 'servidor'];

const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const instante = (v) => { const t = v ? Date.parse(v) : NaN; return Number.isNaN(t) ? null : t; };

// Linhas de acao_pessoa → Map(codigo → { externo, docente, discente, servidor, total, lidaEm }).
// Só a lista "membros" conta: o público alvo é outro registro.
function resumirListasDeEquipe(linhas) {
  const porCodigo = new Map();
  (linhas || []).forEach((l) => {
    if (!l || l.lista !== 'membros' || !CATEGORIAS.includes(l.categoria)) return;
    let r = porCodigo.get(l.codigo);
    if (!r) { r = { externo: 0, docente: 0, discente: 0, servidor: 0, total: 0, lidaEm: null }; porCodigo.set(l.codigo, r); }
    r[l.categoria]++;
    r.total++;
    const t = instante(l.coletado_em);
    if (t !== null && (r.lidaEm === null || t > instante(r.lidaEm))) r.lidaEm = l.coletado_em;
  });
  return porCodigo;
}

// ficha:   { externo, docente, discente, servidor } como estão em bi_acoes (número ou null)
// fichaEm: quando a ficha foi lida (acoes_historicas.detalhes_coletados_em)
// lista:   uma entrada de resumirListasDeEquipe, ou null
// Devolve { externo, docente, discente, servidor, total, fonte, divergente }.
function escolherContagemDeEquipe({ ficha, fichaEm, lista } = {}) {
  const daFicha = { total: 0 };
  CATEGORIAS.forEach((c) => { daFicha[c] = numero(ficha && ficha[c]); daFicha.total += daFicha[c]; });
  const fichaConhecida = daFicha.total > 0;
  const temLista = Boolean(lista && lista.total > 0);

  const com = (origem, fonte, divergente) => {
    const saida = { fonte, divergente };
    CATEGORIAS.forEach((c) => { saida[c] = numero(origem[c]); });
    saida.total = CATEGORIAS.reduce((s, c) => s + saida[c], 0);
    return saida;
  };

  if (!temLista) return com(daFicha, 'ficha', false);
  if (!fichaConhecida) return com(lista, 'lista', false);

  const iguais = CATEGORIAS.every((c) => daFicha[c] === numero(lista[c]));
  if (iguais) return com(lista, 'lista', false);

  const tFicha = instante(fichaEm);
  const tLista = instante(lista.lidaEm);
  if (tFicha !== null && tLista !== null && tFicha > tLista) return com(daFicha, 'ficha', true);
  return com(lista, 'lista', true);
}

module.exports = { CATEGORIAS, resumirListasDeEquipe, escolherContagemDeEquipe };
