// ---------------------------------------------------------------------------
// Formato do evento: público circulante × público reunido
// ---------------------------------------------------------------------------
// Decisão de 12/11/2026.
//
// O PROBLEMA QUE ISTO RESOLVE
// A "taxa de externos" de uma ação é medida pela Lista de Participantes: quem
// assinou, nome a nome. Em 2025, 44% dos eventos com lista não registraram um
// único participante externo. Lido sem ressalva, isso diria que quase metade
// dos eventos não alcançou ninguém de fora — e parte desse número não é
// alcance nenhum: é o FORMATO.
//
// Numa feira agropecuária, numa exposição ou numa campanha de vacinação as
// pessoas entram, circulam e saem. Ninguém assina nada porque não há momento
// de inscrição: o público é ESTIMADO, não individuado. Cobrar lista desses
// formatos é cobrar do registro algo que o evento não produz.
//
// O CRITÉRIO — e por que não é "aberto ao público"
// A fronteira NÃO é o tamanho da plateia nem a abertura do convite. Uma
// palestra pode ser aberta a qualquer pessoa e ainda assim circular a lista;
// um festival pode ser para convidados e não individuar ninguém. O que separa
// os dois grupos é se o formato tem um MOMENTO DE INSCRIÇÃO — um ponto em que
// cada pessoa é identificada uma a uma (inscrição, assinatura, certificação).
//
//   público CIRCULANTE → não há esse momento; o número vem de estimativa
//   público REUNIDO    → há; a lista é praticável e esperada
//
// Esse critério também explica por que competição esportiva fica em REUNIDO,
// embora tenha arquibancada: torneio, campeonato e olimpíada INSCREVEM atletas
// e equipes. A arquibancada não é individuada, mas quem participa é — e um
// campeonato interno sem atleta externo é interno de verdade, não artefato de
// formato.
//
// O QUE A REGRA FAZ, E O QUE NÃO FAZ
// Formato circulante NÃO é excluído de nada que conte eventos: entra na
// contagem de ações, de carga horária, de municípios, de área e de ODS. O que
// a regra suspende é UMA leitura — a taxa de externos e a faixa "interna (0%)"
// da intensidade de extensão. Ali a ausência de nome externo é propriedade do
// formato, não do alcance, e somar as duas coisas inventa um problema.
//
// Em 2025 isso tira 19 dos 102 eventos "sem externo na lista". Os 83 que ficam
// são palestra, encontro, seminário e oficina — exatamente os formatos em que
// a lista circula na sala. Ou seja: a correção é honesta e NÃO salva o número.
//
// FRONTEIRAS DECLARADAS (ficam em REUNIDO, e podem ser revistas)
//   DIA DE CAMPO   — grupo convidado a uma propriedade; lista de presença é
//                    prática corrente na extensão rural
//   VISITA GUIADA  — a escola traz a turma e entrega os nomes
//   TORNEIO · CAMPEONATO · OLIMPÍADA — inscrevem competidores (ver acima)
//
// Os rótulos são exatamente os do campo "Tipo Específico" do SIGAA, como
// chegam em bi_acoes.tipo_especifico (conferidos em 12/11/2026 nos 1.798
// eventos da base). Não podem ser embelezados.

// 11 formatos. Reúnem 410 dos 1.798 eventos da base (22,8%).
const FORMATOS_CIRCULANTES = [
  'CAMPANHAS EM GERAL',
  'CIRCUITO',
  'CONCERTO',
  'ESPETÁCULO',
  'EXPOSIÇÃO',
  'FEIRA',
  'FEIRA DE EXPOSIÇÃO',
  'FESTIVAL',
  'LANÇAMENTO PRODUTO',
  'MOSTRA',
  'RECITAL',
];

// 19 formatos. Lista praticável e esperada.
const FORMATOS_REUNIDOS = [
  'CAMPEONATO',
  'CICLO DE ESTUDOS',
  'COLÓQUIO',
  'CONFERÊNCIA',
  'CONGRESSO',
  'DEBATE',
  'DIA DE CAMPO',
  'ENCONTRO',
  'FÓRUM',
  'JORNADA',
  'MESA REDONDA',
  'OFICINA',
  'OLIMPÍADA',
  'PALESTRA',
  'SEMANA DE ESTUDOS',
  'SEMINÁRIO',
  'SIMPÓSIO',
  'TORNEIO',
  'VISITA GUIADA',
];

// Formatos cuja classificação está declarada como fronteira — ficam em
// REUNIDO, mas a decisão é revisável e deve ser citada quando o número for
// publicado.
const FORMATOS_FRONTEIRA = ['DIA DE CAMPO', 'VISITA GUIADA', 'TORNEIO', 'CAMPEONATO', 'OLIMPÍADA'];

const CIRC = new Set(FORMATOS_CIRCULANTES);

// O campo vem digitado por quem cadastrou e às vezes traz a descrição colada
// no rótulo ("VISITA GUIADA NA UFRA Escola ..."), por isso o prefixo também
// vale. Espaços repetidos e caixa são normalizados; acento NÃO, porque o
// rótulo do SIGAA tem acento e é ele que manda.
function normalizaFormato(tipoEsp) {
  if (!tipoEsp) return null;
  const t = String(tipoEsp).replace(/\s+/g, ' ').trim().toUpperCase();
  return t || null;
}

/**
 * O formato individua quem participa?
 * Formato em branco ou desconhecido devolve FALSE — conta como reunido, para
 * errar do lado de medir em vez de sumir com o registro. Mesma escolha de
 * `ehAcaoDeExtensao` em tipos-acao.js.
 */
function ehPublicoCirculante(tipoEsp) {
  const t = normalizaFormato(tipoEsp);
  if (!t) return false;
  if (CIRC.has(t)) return true;
  return FORMATOS_CIRCULANTES.some((f) => t.startsWith(f + ' '));
}

// Açúcar de leitura: a taxa de externos e a faixa "interna (0%)" só se aplicam
// onde isto é verdadeiro.
function listaEsperada(tipoEsp) {
  return !ehPublicoCirculante(tipoEsp);
}

function ehFormatoFronteira(tipoEsp) {
  const t = normalizaFormato(tipoEsp);
  return !!t && FORMATOS_FRONTEIRA.some((f) => t === f || t.startsWith(f + ' '));
}

module.exports = {
  FORMATOS_CIRCULANTES,
  FORMATOS_REUNIDOS,
  FORMATOS_FRONTEIRA,
  normalizaFormato,
  ehPublicoCirculante,
  listaEsperada,
  ehFormatoFronteira,
};
