// Validação por amostra: conferir, com gente, se o que o Observatório publica
// é o que está na tela do SIGAA.
//
// POR QUE: os testes automáticos e o rodapé do SIGAA são VERIFICAÇÃO — o
// sistema conferindo a si mesmo com o que tem dentro de casa. Falta a
// VALIDAÇÃO: comparar com uma referência de fora, que aqui só pode ser uma
// pessoa lendo a tela (o SIGAA não exporta a ficha). A distinção é de Kahn et
// al. (2016); as três coisas que este módulo obriga a declarar — se o gabarito
// é completo, que a estrutura foi conferida e qual é o critério de "bateu" —
// são de Jiménez e Corchuelo (2022). A conta é a razão simples de Pipino, Lee
// e Wang (2002): certos ÷ conferidos, um número por campo, sem nota única.
//
// O QUE É CONFERIDO: dez campos da ficha de cada ação sorteada, como estão em
// dados.json (o que o público vê). Duas pessoas conferem em separado; o que
// as duas marcam igual vale, o que marcam diferente fica PENDENTE até alguém
// desempatar. Classificação de pessoas (discente, servidor, externo) NÃO está
// aqui: é dedução sobre CPF, pede outro desenho e fica para a segunda etapa.
//
// Tudo neste arquivo é função pura: recebe linhas, devolve linhas ou contas.

// ── Sorteio ────────────────────────────────────────────────────────────────

// Gerador com semente (mulberry32): a mesma semente sorteia as mesmas ações,
// hoje e daqui a um ano. Sem isso o sorteio não poderia ser refeito por quem
// quisesse conferir que ninguém escolheu as ações à mão.
function geradorComSemente(semente) {
  let a = (Number(semente) >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ESTRATO_PADRAO = (a) => `${a.ano}|${a.tipo}`;

// Sorteio estratificado proporcional: cada combinação de ano e modalidade
// entra na amostra com o peso que tem na base, e nenhuma fica de fora.
function sortear(acoes, { n = 300, semente = 2026, estrato = ESTRATO_PADRAO } = {}) {
  const grupos = new Map();
  (acoes || []).forEach((a) => {
    if (!a || !a.cod) return;
    const k = estrato(a);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(a);
  });
  const chaves = [...grupos.keys()].sort();
  const total = chaves.reduce((s, k) => s + grupos.get(k).length, 0);
  if (!total) return { amostra: [], estratos: [], total: 0 };
  const alvo = Math.min(n, total);

  // Quota de cada estrato: a parte proporcional, com pelo menos 1 (enquanto
  // houver vaga), e as sobras entregues a quem ficou com o maior resto.
  const quotas = chaves.map((k) => {
    const tam = grupos.get(k).length;
    const exato = (alvo * tam) / total;
    return { k, tam, q: Math.min(tam, Math.floor(exato)), resto: exato - Math.floor(exato) };
  });
  if (alvo >= chaves.length) quotas.forEach((x) => { if (x.q === 0) x.q = 1; });
  let soma = quotas.reduce((s, x) => s + x.q, 0);
  const porResto = [...quotas].sort((x, y) => y.resto - x.resto || (x.k < y.k ? -1 : 1));
  for (let i = 0; soma < alvo && i < porResto.length * 4; i++) {
    const x = porResto[i % porResto.length];
    if (x.q < x.tam) { x.q++; soma++; }
  }
  const porTamanho = [...quotas].sort((x, y) => y.q - x.q || (x.k < y.k ? -1 : 1));
  for (let i = 0; soma > alvo && i < porTamanho.length * 4; i++) {
    const x = porTamanho[i % porTamanho.length];
    if (x.q > 1) { x.q--; soma--; }
  }

  const sorteio = geradorComSemente(semente);
  const amostra = [];
  quotas.forEach((x) => {
    // Ordena pelo código antes de embaralhar: o resultado não pode depender
    // da ordem em que o arquivo veio.
    const lista = [...grupos.get(x.k)].sort((p, q) => (p.cod < q.cod ? -1 : p.cod > q.cod ? 1 : 0));
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(sorteio() * (i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    lista.slice(0, x.q).forEach((a) => amostra.push(a));
  });
  amostra.sort((p, q) => (p.cod < q.cod ? -1 : p.cod > q.cod ? 1 : 0));
  return {
    amostra,
    total,
    estratos: quotas.map((x) => ({ estrato: x.k, naBase: x.tam, sorteadas: x.q })),
  };
}

// ── Os campos conferidos ───────────────────────────────────────────────────

const texto = (v) => (v == null || v === '' ? '(vazio)' : String(v));
const lista = (v) => (Array.isArray(v) && v.length ? v.join('; ') : '(vazio)');
const numero = (v) => (v == null ? 0 : v);

// `criterio` é o que Jiménez e Corchuelo mandam declarar: como se decide que o
// valor "bateu". Vai escrito na planilha, ao lado de cada campo.
const CAMPOS = [
  { id: 'titulo', rotulo: 'Título', criterio: 'mesmo texto (ignorar maiúsculas e espaços)', valor: (a) => texto(a.tit) },
  { id: 'coordenacao', rotulo: 'Coordenação', criterio: 'mesma pessoa', valor: (a) => texto(a.coord) },
  { id: 'modalidade', rotulo: 'Modalidade', criterio: 'igual', valor: (a) => texto(a.tipo) },
  { id: 'situacao', rotulo: 'Situação', criterio: 'igual à situação na data da captura', valor: (a) => texto(a.sit) },
  { id: 'area', rotulo: 'Área temática principal', criterio: 'igual', valor: (a) => texto(a.area) },
  { id: 'campus', rotulo: 'Campus', criterio: 'campus da unidade proponente', valor: (a) => texto(a.campus) },
  { id: 'cargaHoraria', rotulo: 'Carga horária (h)', criterio: 'mesmo número', valor: (a) => texto(a.ch) },
  { id: 'municipios', rotulo: 'Municípios de realização', criterio: 'mesma lista, em qualquer ordem', valor: (a) => lista(a.mun) },
  { id: 'ods', rotulo: 'ODS', criterio: 'mesma lista, em qualquer ordem', valor: (a) => lista(a.ods) },
  {
    id: 'equipe',
    rotulo: 'Equipe por categoria',
    criterio: 'os quatro números iguais aos da tela de membros',
    valor: (a) => `docentes ${numero(a.memDoc)} · discentes ${numero(a.memDis)} · técnicos ${numero(a.memServ)} · externos ${numero(a.memExt)}`,
  },
];

// Uma linha por (ação, campo). É a estrutura que a avaliadora preenche.
function linhasDaPlanilha(amostra) {
  const linhas = [];
  (amostra || []).forEach((a) => {
    CAMPOS.forEach((c) => {
      linhas.push({ codigo: a.cod, campoId: c.id, campo: c.rotulo, valorPublicado: c.valor(a), criterio: c.criterio });
    });
  });
  return linhas;
}

// ── Leitura do que foi preenchido ──────────────────────────────────────────

// A avaliadora escreve S ou N. Aceita as variações que gente escreve.
function lerJulgamento(v) {
  const t = String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!t) return null;
  if (['s', 'sim', 'ok', 'confere', 'certo', '1'].includes(t)) return 'S';
  if (['n', 'nao', 'erro', 'errado', 'x', '0'].includes(t)) return 'N';
  return null;
}

// ── A conta ────────────────────────────────────────────────────────────────

// Intervalo de Wilson a 95%: a margem de erro de uma proporção. Funciona bem
// perto de 100%, que é onde estas taxas vivem (o intervalo comum, ali, passa
// de 100% ou encolhe a zero).
function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / d;
  const meia = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  // Nas pontas a conta dá 0 ou 1 exatos; o arredondamento do computador não.
  return { de: k === 0 ? 0 : Math.max(0, centro - meia), ate: k === n ? 1 : Math.min(1, centro + meia) };
}

// Kappa de Cohen: quanto as duas avaliadoras concordam ALÉM do que
// concordariam por acaso. Quando quase tudo é "S", a concordância bruta é alta
// de qualquer jeito; o kappa é o que mostra se ela quer dizer alguma coisa.
function kappa(pares) {
  const n = pares.length;
  if (!n) return null;
  let ss = 0, nn = 0, aS = 0, bS = 0;
  pares.forEach(([a, b]) => {
    if (a === 'S' && b === 'S') ss++;
    if (a === 'N' && b === 'N') nn++;
    if (a === 'S') aS++;
    if (b === 'S') bS++;
  });
  const po = (ss + nn) / n;
  const pe = (aS / n) * (bS / n) + ((n - aS) / n) * ((n - bS) / n);
  if (pe === 1) return null; // as duas marcaram tudo igual e de um tipo só: não há o que medir
  return (po - pe) / (1 - pe);
}

// Alfa de Krippendorff (dados nominais, dois avaliadores, sem resposta em
// falta). É a medida que Krippendorff (2004) e Hayes e Krippendorff (2007)
// recomendam no lugar do kappa de Cohen: trata os avaliadores como
// intercambiáveis e conta a mania de cada um como discordância, em vez de
// descontá-la. alfa = 1 − discordância observada ÷ discordância esperada.
function alfa(pares) {
  const n = pares.length;
  if (!n) return null;
  let discordam = 0, nS = 0;
  pares.forEach(([a, b]) => {
    if (a !== b) discordam++;
    if (a === 'S') nS++;
    if (b === 'S') nS++;
  });
  const N = 2 * n, nN = N - nS;
  const esperada = (2 * nS * nN) / (N * (N - 1));
  if (!esperada) return null; // tudo de um tipo só: não há o que medir
  return 1 - (discordam / n) / esperada;
}

// Precisão, revocação e F1 (Jiménez e Corchuelo, 2022), sobre os campos já
// decididos. O erro tem dois tipos, e a coluna "valor correto no SIGAA" diz
// qual: o Observatório trouxe um valor que o SIGAA não tem (sobra), ou deixou
// de trazer um valor que o SIGAA tem (falta). Valor trocado é as duas coisas.
const EM_BRANCO = ['(vazio)', 'vazio', 'em branco', 'sem valor', 'nao tem', '-'];
const ehVazio = (v) => EM_BRANCO.includes(String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
function desempenho(itens) {
  let certos = 0, sobras = 0, faltas = 0;
  itens.forEach((i) => {
    if (!i.final) return;
    const publicouVazio = ehVazio(i.valorPublicado);
    if (i.final === 'S') { if (!publicouVazio) certos++; return; } // vazio dos dois lados não entra na conta
    if (publicouVazio) { faltas++; return; }
    sobras++;
    if (!ehVazio(i.valorCorreto)) faltas++; // valor trocado: sobrou o errado e faltou o certo
  });
  const precisao = certos + sobras ? certos / (certos + sobras) : null;
  const revocacao = certos + faltas ? certos / (certos + faltas) : null;
  const f1 = precisao != null && revocacao != null && precisao + revocacao > 0 ? (2 * precisao * revocacao) / (precisao + revocacao) : null;
  return { certos, sobras, faltas, precisao, revocacao, f1 };
}

function resumo(itens) {
  const conferidos = itens.filter((i) => i.final);
  const certos = conferidos.filter((i) => i.final === 'S').length;
  const n = conferidos.length;
  return {
    sorteados: itens.length,
    conferidos: n,
    certos,
    erros: n - certos,
    pendentes: itens.filter((i) => i.estado === 'divergente').length,
    desempatados: itens.filter((i) => i.estado === 'desempatado').length,
    semResposta: itens.filter((i) => i.estado === 'incompleto').length,
    taxa: n ? certos / n : null,
    intervalo: wilson(certos, n),
  };
}

// Junta as duas planilhas. `desempate` é opcional: as linhas em que uma
// terceira leitura resolveu a divergência (mesmo formato, coluna `confere`).
function calcular({ avaliadoraA, avaliadoraB, desempate = [] }) {
  const chave = (l) => `${l.codigo}|${l.campoId}`;
  const mapa = (linhas) => new Map((linhas || []).map((l) => [chave(l), l]));
  const A = mapa(avaliadoraA), B = mapa(avaliadoraB), D = mapa(desempate);

  const itens = [];
  const pares = [];
  [...new Set([...A.keys(), ...B.keys()])].sort().forEach((k) => {
    const a = A.get(k), b = B.get(k), d = D.get(k);
    const ja = lerJulgamento(a && a.confere), jb = lerJulgamento(b && b.confere), jd = lerJulgamento(d && d.confere);
    const base = a || b;
    let estado, final = null;
    if (ja && jb) {
      pares.push([ja, jb]);
      if (ja === jb) { estado = 'concordam'; final = ja; }
      else if (jd) { estado = 'desempatado'; final = jd; }
      else estado = 'divergente';
    } else estado = 'incompleto';
    itens.push({
      codigo: base.codigo, campoId: base.campoId, campo: base.campo, valorPublicado: base.valorPublicado,
      a: ja, b: jb, estado, final,
      valorCorreto: (d && d.valorCorreto) || (a && a.valorCorreto) || (b && b.valorCorreto) || '',
    });
  });

  const porCampo = CAMPOS.map((c) => ({ campoId: c.id, campo: c.rotulo, ...resumo(itens.filter((i) => i.campoId === c.id)) }));

  // A ação inteira: certa só se os dez campos conferidos estiverem certos.
  const porAcao = new Map();
  itens.forEach((i) => { if (!porAcao.has(i.codigo)) porAcao.set(i.codigo, []); porAcao.get(i.codigo).push(i); });
  let acoesFechadas = 0, acoesSemErro = 0;
  porAcao.forEach((lst) => {
    if (lst.every((i) => i.final)) { acoesFechadas++; if (lst.every((i) => i.final === 'S')) acoesSemErro++; }
  });

  const iguais = pares.filter(([a, b]) => a === b).length;
  return {
    itens,
    geral: resumo(itens),
    porCampo,
    acoes: {
      sorteadas: porAcao.size,
      conferidasPorInteiro: acoesFechadas,
      semNenhumErro: acoesSemErro,
      taxa: acoesFechadas ? acoesSemErro / acoesFechadas : null,
      intervalo: wilson(acoesSemErro, acoesFechadas),
    },
    concordancia: {
      comparados: pares.length,
      iguais,
      taxa: pares.length ? iguais / pares.length : null,
      kappa: kappa(pares),
      alfa: alfa(pares),
    },
    desempenho: desempenho(itens),
    erros: itens.filter((i) => i.final === 'N'),
    divergentes: itens.filter((i) => i.estado === 'divergente'),
  };
}

// O que pode ir a público: só contas. Nenhum código de ação, nenhum valor.
function resultadoPublico(r, { rodada, conferidoEm, semente, capturadoEm = null } = {}) {
  const enxuto = (x) => ({
    sorteados: x.sorteados, conferidos: x.conferidos, certos: x.certos, erros: x.erros,
    pendentes: x.pendentes, desempatados: x.desempatados, semResposta: x.semResposta, taxa: x.taxa, intervalo: x.intervalo,
  });
  return {
    rodada, conferidoEm, capturadoEm, semente,
    // As três declarações de Jiménez e Corchuelo (2022).
    declaracoes: {
      gabaritoCompleto: r.geral.pendentes === 0 && r.geral.semResposta === 0,
      estrutura: 'cada valor é conferido dentro da ação a que pertence (linha = ação + campo)',
      criterios: CAMPOS.map((c) => ({ campo: c.rotulo, criterio: c.criterio })),
    },
    acoes: r.acoes,
    geral: enxuto(r.geral),
    porCampo: r.porCampo.map((c) => ({ campo: c.campo, ...enxuto(c) })),
    concordancia: r.concordancia,
    desempenho: r.desempenho,
  };
}

module.exports = { geradorComSemente, sortear, CAMPOS, linhasDaPlanilha, lerJulgamento, wilson, kappa, alfa, desempenho, calcular, resultadoPublico };
