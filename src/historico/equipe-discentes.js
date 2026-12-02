/**
 * Quem são os DISCENTES nas equipes executoras de eventos, por ano.
 *
 * POR QUE EXISTE SEPARADO
 * Esta contagem alimenta o indicador "estudantes de graduação envolvidos em
 * extensão" (gerar-dados-observatorio.js) e também o script que mede quanta
 * pós-graduação existe dentro dela (nivel-perfil-discente.js --exportar). Se
 * cada um aplicasse os filtros por conta, um dia eles discordariam e ninguém
 * notaria: a correção da pós deixaria de casar com o número que ela corrige.
 *
 * DUAS CHAVES DE NOME, DE PROPÓSITO
 * O painel conta pessoa pela chave de coordenacao.js (`normalizarNome`), que é a
 * chave histórica do Observatório. O arquivo de perfil é indexado pela chave de
 * perfil-discente.js (`norm`). As duas quase sempre coincidem, mas divergem em
 * nome com hífen ou apóstrofo — "Silva-Junior" vira "SILVA JUNIOR" numa e
 * "SILVAJUNIOR" na outra (2 casos em 10.719 nomes). Por isso cada chave do
 * painel guarda o CONJUNTO de chaves de perfil que caíram nela: quem cruzar com
 * o perfil usa essas, e a contagem de pessoas segue sendo a do painel.
 */

const { normalizarNome } = require('./coordenacao');
const { norm } = require('./perfil-discente');

// OUVINTE fica FORA: a tela "Membros da Equipe" do SIGAA mistura plateia com
// execução, e o indicador fala em equipe EXECUTORA. Em 2025 eram 425 ouvintes
// entre os registros de discente.
//
// EXPOSITOR CONTA (decisão do Celso em 02/12/2026). Até então os dois estavam
// no mesmo balde, o que era um atalho: ouvinte ASSISTE, expositor É ASSISTIDO.
// Numa mostra ou feira é o expositor quem entrega o conteúdo a quem visita —
// apresenta, explica, responde —, e portanto está do lado de quem faz a ação
// acontecer, não do lado de quem a recebe. Ele não organiza o evento, mas
// executa a parte dele.
//
// Peso medido ANTES de mudar: 273 estudantes de 2025 apareciam só como
// expositores e sumiam da conta (5,9% a mais); entre 2021 e 2026, de 45 a 273
// por ano. A decisão está registrada em docs/conceitos-observatorio.md.
const FUNCAO_PLATEIA = new Set(['OUVINTE']);

/**
 * Devolve { ano: Map<chaveDoPainel, Set<chaveDePerfil>> }.
 * O número de pessoas do ano é o `.size` do Map — uma pessoa que entrou em cinco
 * equipes conta uma vez.
 */
function nomesDiscentesPorAno(equipe, dataset, tipo = 'EVENTO') {
  // `tipo` desde 15/11/2026: a página de Cursos usa a MESMA peneira, só que
  // sobre as equipes de cursos. O padrão segue EVENTO para nada mudar em quem
  // já chamava sem ele.
  const anoDoCodigo = {};
  const ehEvento = {};
  dataset.forEach((a) => { anoDoCodigo[a.cod] = a.ano; ehEvento[a.cod] = a.tipo === tipo; });

  const porAno = {};
  equipe.forEach((l) => {
    if (l.lista !== 'membros' || l.categoria !== 'discente') return;
    if (!ehEvento[l.codigo]) return;
    if (FUNCAO_PLATEIA.has(String(l.funcao || '').trim().toUpperCase())) return;
    const chave = normalizarNome(l.nome);
    if (!chave) return;
    const ano = anoDoCodigo[l.codigo];
    if (!ano) return;
    const mapa = porAno[ano] || (porAno[ano] = new Map());
    if (!mapa.has(chave)) mapa.set(chave, new Set());
    mapa.get(chave).add(norm(l.nome));
  });
  return porAno;
}

/**
 * A mesma peneira, sobre um CONJUNTO de códigos em vez de um ano de cadastro.
 * Existe para os programas EM EXECUÇÃO no ano corrente (página de Programas,
 * 15/11/2026): o conjunto é quem tem a vigência cruzando o ano, cadastrado em
 * qualquer ano. Devolve um Map só (chave do painel → chaves de perfil).
 */
function nomesDiscentesDeCodigos(equipe, codigos) {
  const alvo = codigos instanceof Set ? codigos : new Set(codigos);
  const mapa = new Map();
  equipe.forEach((l) => {
    if (l.lista !== 'membros' || l.categoria !== 'discente') return;
    if (!alvo.has(l.codigo)) return;
    if (FUNCAO_PLATEIA.has(String(l.funcao || '').trim().toUpperCase())) return;
    const chave = normalizarNome(l.nome);
    if (!chave) return;
    if (!mapa.has(chave)) mapa.set(chave, new Set());
    mapa.get(chave).add(norm(l.nome));
  });
  return mapa;
}

// "dd/mm/aaaa a dd/mm/aaaa" (SIGAA) → ['aaaa-mm-dd', 'aaaa-mm-dd'], ou null.
function lerVigencia(periodo) {
  const m = String(periodo || '').match(/(\d{2})\/(\d{2})\/(\d{4}).*?(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? [`${m[3]}-${m[2]}-${m[1]}`, `${m[6]}-${m[5]}-${m[4]}`] : null;
}

// A vigência cruza o ano? (início até 31/12 e fim a partir de 01/01)
function vigenciaCruzaAno(vig, ano) {
  if (!vig || !vig[0] || !vig[1]) return false;
  return vig[0] <= `${ano}-12-31` && vig[1] >= `${ano}-01-01`;
}

module.exports = { FUNCAO_PLATEIA, nomesDiscentesPorAno, nomesDiscentesDeCodigos, lerVigencia, vigenciaCruzaAno };
