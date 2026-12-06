// Cálculo do feed "Feed da Extensão" (site/observatorio/feed.html).
//
// Funções PURAS: recebem ações no formato do feed.json e devolvem o que a tela
// desenha. Não tocam no DOM — testáveis em Node (tests/feed.test.js).
//
// O QUE ESTE FEED MOSTRA
// A AGENDA, não o acervo. O Observatório tem nove páginas sobre 2.333 cursos e
// eventos já realizados: aquilo é para medir a extensão. Este feed é para quem
// quer PARTICIPAR, e por isso só mostra o que o portal público do SIGAA está
// anunciando agora — o que dá para se inscrever, o que está acontecendo e o que
// acabou de acontecer. Quem alimenta é scripts/coletar-agenda.js, todo dia às
// 8h da manhã.
//
// AS TRÊS ABAS
//   abertas — inscrição aberta: o prazo ainda não passou. Dá para entrar.
//   cartaz  — em cartaz: já começou e não terminou, ou vai começar. Não há
//             inscrição aberta (ou nunca houve: muita ação não usa o SIGAA
//             para inscrever).
//   passou  — já aconteceu. Fica no feed por um tempo, porque "o que rolou
//             semana passada" também é informação.
//
// DATA É TEXTO, NÃO RELÓGIO. Toda data aqui é lida do texto "AAAA-MM-DD" e
// comparada como texto. Nada de `new Date(...)`. O motivo está escrito em
// src/historico/mes-do-inicio.js: `new Date('2025-09-01')` é meia-noite em
// Londres, que em Belém (3 horas atrás) é 31 de agosto às 21h — e 334 das
// 3.196 ações caíram no mês errado quando o servidor gerou o site. Comparar
// "2026-12-03" < "2026-12-04" como texto funciona sempre, porque o formato é
// de tamanho fixo e já vem do maior para o menor.

const DIAS_BREVE = 3;

// Nome e ordem das abas, para a tela não precisar saber disso.
const ABAS = [
  ['abertas', 'Inscrições abertas'],
  ['cartaz', 'Acontecendo agora'],
  ['passou', 'Nossa trajetória'],
];

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// "2026-12-03" → true; qualquer outra coisa → false.
function dataValida(d) {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

// Quantos dias de `de` até `ate`, as duas no formato AAAA-MM-DD.
// Usa Date.UTC só para a aritmética, com os números já separados do texto:
// nunca entrega uma string crua ao Date, que é onde mora a armadilha do fuso.
function diasEntre(de, ate) {
  if (!dataValida(de) || !dataValida(ate)) return null;
  const [a1, m1, d1] = de.split('-').map(Number);
  const [a2, m2, d2] = ate.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

// Em que aba a ação cai.
// A ordem das perguntas é a ordem do que importa para quem lê: primeiro "posso
// entrar?", depois "está acontecendo?", por último "já foi".
// Ação sem data de fim conhecida fica em cartaz, não em "já aconteceu": o que
// não se sabe não vira passado por omissão.
function abaDaAcao(acao, hoje) {
  const prazo = acao && acao.inscAte;
  if (dataValida(prazo) && dataValida(hoje) && prazo >= hoje) return 'abertas';
  const fim = acao && acao.fim;
  if (!dataValida(fim) || !dataValida(hoje) || fim >= hoje) return 'cartaz';
  return 'passou';
}

// As três abas, cada uma já na ordem em que a tela mostra.
//   abertas — o prazo que vence antes vem primeiro: é o que mais urge.
//   cartaz  — o que começa antes vem primeiro, que é como se lê uma agenda.
//   passou  — o mais recente primeiro.
// Ação sem a data que ordena a aba vai para o fim dela.
function separarAbas(acoes, hoje) {
  const abas = { abertas: [], cartaz: [], passou: [] };
  for (const a of acoes || []) abas[abaDaAcao(a, hoje)].push(a);

  const por = (campo, crescente) => (x, y) => {
    const vx = x[campo];
    const vy = y[campo];
    if (!dataValida(vx) && !dataValida(vy)) return 0;
    if (!dataValida(vx)) return 1;
    if (!dataValida(vy)) return -1;
    return crescente ? vx.localeCompare(vy) : vy.localeCompare(vx);
  };

  abas.abertas.sort(por('inscAte', true));
  abas.cartaz.sort(por('ini', true));
  abas.passou.sort(por('fim', false));
  return abas;
}

// "17 a 21 de agosto de 2023", "4 de dezembro de 2026", ou null.
function rotuloDeData(ini, fim) {
  if (!dataValida(ini)) return null;
  const [ai, mi, di] = ini.split('-').map(Number);
  const inicio = `${di} de ${MESES[mi - 1]}`;
  if (!dataValida(fim) || fim === ini) return `${inicio} de ${ai}`;
  const [af, mf, df] = fim.split('-').map(Number);
  if (ai === af && mi === mf) return `${di} a ${df} de ${MESES[mi - 1]} de ${ai}`;
  if (ai === af) return `${inicio} a ${df} de ${MESES[mf - 1]} de ${ai}`;
  return `${inicio} de ${ai} a ${df} de ${MESES[mf - 1]} de ${af}`;
}

// A data do cartão, curta, para caber na mesma linha que lugar e horas:
// "4 dez. 2026", "27–30 nov. 2026", "27 nov. – 15 dez. 2026",
// "28 dez. 2026 – 5 jan. 2027". "maio" é curto demais para levar ponto.
const MES_ABREV = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
function dataCurta(ini, fim) {
  if (!dataValida(ini)) return null;
  const [ai, mi, di] = ini.split('-').map(Number);
  if (!dataValida(fim) || fim === ini) return `${di} ${MES_ABREV[mi - 1]} ${ai}`;
  const [af, mf, df] = fim.split('-').map(Number);
  if (ai === af && mi === mf) return `${di}–${df} ${MES_ABREV[mi - 1]} ${ai}`;
  if (ai === af) return `${di} ${MES_ABREV[mi - 1]} – ${df} ${MES_ABREV[mf - 1]} ${ai}`;
  return `${di} ${MES_ABREV[mi - 1]} ${ai} – ${df} ${MES_ABREV[mf - 1]} ${af}`;
}

// "SANTA IZABEL DO PARÁ - PA" → "Santa Izabel do Pará – PA". O SIGAA grava o
// município em maiúsculas, que no cartão grita e ocupa o dobro. A sigla do
// estado continua em maiúsculas; o nome não muda, só a caixa das letras.
// Ação em vários municípios chega com todos emendados ("BELÉM - PA BELÉM - PA
// MOJU - PA"): cada um vira um item, sem repetir.
const MIUDAS_LUGAR = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function caixaDeLugar(nome) {
  return nome.toLowerCase().split(/\s+/).filter(Boolean).map((p, i) =>
    (i > 0 && MIUDAS_LUGAR.has(p)) ? p
      : p.split('-').map((q) => q.charAt(0).toUpperCase() + q.slice(1)).join('-')).join(' ');
}
function lugaresLegiveis(lugar) {
  const texto = String(lugar ?? '').trim();
  if (!texto) return [];
  const achados = [];
  const re = /(.+?)\s+-\s+([A-Za-z]{2})(?=\s|$)/g;
  let m;
  let fim = 0;
  while ((m = re.exec(texto))) {
    achados.push(`${caixaDeLugar(m[1])} – ${m[2].toUpperCase()}`);
    fim = re.lastIndex;
  }
  const sobra = texto.slice(fim).trim();
  if (sobra) achados.push(caixaDeLugar(sobra));
  return [...new Set(achados)];
}
function lugarLegivel(lugar) {
  const l = lugaresLegiveis(lugar);
  return l.length ? l.join(' · ') : lugar;
}

// "4 de dezembro", e o aviso de quanto falta quando falta pouco.
function rotuloDePrazo(inscAte, hoje) {
  if (!dataValida(inscAte)) return null;
  const [, m, d] = inscAte.split('-').map(Number);
  const data = `${d} de ${MESES[m - 1]}`;
  const faltam = diasEntre(hoje, inscAte);
  if (faltam === null || faltam > DIAS_BREVE || faltam < 0) return { data, urgencia: null };
  if (faltam === 0) return { data, urgencia: 'Inscrições encerram hoje' };
  if (faltam === 1) return { data, urgencia: 'Inscrições encerram amanhã' };
  return { data, urgencia: `Inscrições encerram em ${faltam} dias` };
}

// Onde a ação está no tempo, para o selo do cartão em cartaz.
function situacaoNoTempo(acao, hoje) {
  const ini = acao && acao.ini;
  const fim = acao && acao.fim;
  if (!dataValida(hoje) || (!dataValida(ini) && !dataValida(fim))) return null;
  if (dataValida(ini) && ini > hoje) {
    const faltam = diasEntre(hoje, ini);
    if (faltam === 1) return 'começa amanhã';
    if (faltam <= 7) return `começa em ${faltam} dias`;
    return 'vai acontecer';
  }
  if (dataValida(fim) && fim < hoje) return 'já aconteceu';
  return 'acontecendo agora';
}

// Número estável a partir de um texto. Serve para escolher sempre a mesma
// variação de capa para a mesma ação: a escolha não pode mudar a cada visita,
// senão a pessoa que volta ao feed vê outra foto na mesma ação e desconfia.
function semente(texto) {
  let n = 0;
  for (const ch of String(texto ?? '')) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  return n;
}

// A FOTO DO CAMPUS É EXCEÇÃO, NÃO REGRA. Ela entra só quando a ação fala da
// PRÓPRIA universidade: aniversário de campus, semana do calouro, colação de
// grau, aula inaugural. Nesses casos o retrato certo não é um desenho de IA
// sobre o tema — é a foto do lugar, e nós a temos.
//
// Na primeira versão (04/12/2026) a lista incluía 'eventos-academicos' e
// 'ensino-superior', e isso pegava 47 ações: um workshop de proteômica ganhava
// a foto do Prédio Central só por ser "evento acadêmico". O Celso cortou no
// mesmo dia — "essas fotos institucionais têm que ser exceção, não regra, só em
// caso de algo muito institucional" — e a regra encolheu para o que está
// abaixo. Se voltar a crescer, lembre do workshop de proteômica.
// A CHAVE ESTÁ DESLIGADA (04/12/2026). As fotos dos campi continuam guardadas
// em capas/campus/ e toda a regra abaixo continua de pé e testada, mas nenhum
// cartão usa foto de campus hoje: o Celso pediu para guardar e olhar com calma
// noutro momento — "vamos guardar ela nas pastas e deixar para outro momento
// que eu analise melhor". Para religar, basta trocar false por true aqui; nada
// mais precisa mudar.
const USAR_FOTO_DE_CAMPUS = false;

const FAMILIAS_INSTITUCIONAIS = [
  'vida-universitaria',
  'vestibular-enem',
];

// A família vem do título e às vezes erra o alvo: "Semana de Boas Vindas aos
// Calouros de Enfermagem" cai em 'enfermagem', mas é tão institucional quanto
// um aniversário de campus. Estas expressões no título resgatam esses casos.
// "Aula inaugural" ficou de FORA de propósito: no SIGAA ela quase sempre abre
// um curso qualquer ("Aula inaugural do curso de Educação Bilíngue de Surdos"),
// e aí a foto do campus não tem nada a ver com o assunto.
const TITULOS_INSTITUCIONAIS = [
  'calouro', 'boas vindas', 'boas-vindas', 'colacao de grau',
  'aniversario da ufra', 'aniversario do campus', 'aniversario de campus',
];

// Sem acento e em minúsculas, para casar com título gravado de qualquer jeito.
function semAcento(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function ehInstitucional(acao) {
  if (!acao) return false;
  if (acao.fam && FAMILIAS_INSTITUCIONAIS.indexOf(acao.fam) >= 0) return true;
  const t = semAcento(acao.tit);
  return TITULOS_INSTITUCIONAIS.some((m) => t.includes(m));
}

// "Capitão Poço" → "capitao-poco". O feed.json grava o campus com acento e
// espaço; o arquivo da foto não pode ter nenhum dos dois.
function slugDoCampus(nome) {
  return semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Qual capa usar. Ordem de preferência (docs/feed-explore-extensao.md §6.1):
//   1. foto real da ação, cadastrada no SIGAA
//   2. imagem feita PARA esta ação, contando a história do título
//      (capas/acao/<sid>, desde 06/12/2026 — scripts/gerar-capas-proprias.js)
//   3. foto do campus, quando a ação é institucional e a foto existe
//      (DESLIGADO hoje: veja USAR_FOTO_DE_CAMPUS logo acima)
//   4. imagem do formato (feira, oficina) e, depois, da família do título
//   5. capa desenhada por código
//
// Por que a foto do campus vem ANTES da imagem da família: numa ação
// institucional a imagem de IA desenharia uma universidade genérica, e nós
// temos a nossa. Foto real ganha de desenho sempre que as duas servem.
function escolherCapa(acao, indice) {
  if (acao && acao.foto) return { tipo: 'foto', arquivo: acao.foto, selo: null };

  // A CAPA PRÓPRIA. Uma imagem que nasceu do título desta ação diz mais do que
  // qualquer imagem do banco, que serve a várias ações parecidas.
  const propria = acao && indice && indice.porAcao && indice.porAcao[acao.sid];
  if (propria) return { tipo: 'imagem', arquivo: propria, selo: 'imagem ilustrativa · IA' };

  const familia = acao && acao.fam;

  if (USAR_FOTO_DE_CAMPUS && ehInstitucional(acao)) {
    const slug = slugDoCampus(acao.campus);
    const fotos = slug && indice && indice.campi && indice.campi[slug];
    if (fotos && fotos.length) {
      const arquivo = fotos[semente(acao.sid || acao.cod) % fotos.length];
      return {
        tipo: 'campus',
        arquivo: 'campus/' + arquivo,
        selo: 'Campus ' + acao.campus,
      };
    }
  }

  // O FORMATO VEM ANTES DO ASSUNTO. Numa feira, o que a imagem tem que mostrar
  // é a feira: barraca, mesa, cartaz, gente andando. O assunto da feira de
  // ciências é entomologia, mas a lupa sobre a folha — capa de entomologia,
  // perfeita no lugar dela — não diz a ninguém que ali tem uma feira.
  // Mesma coisa com oficina: mão na massa em volta da mesa ganha da mesa vazia.
  // Vale só para feira e oficina; nas outras 419 ações o assunto continua
  // mandando (ver src/historico/formato-acao.js).
  const porFormato = acao && acao.fo && indice && indice.formatos && indice.formatos[acao.fo];
  if (porFormato && porFormato.length) {
    // Entre as capas do formato, a que nasceu do MESMO assunto vem primeiro:
    // a oficina de tinta do solo ilustrando uma oficina de solos é melhor do
    // que a mesma imagem caindo numa oficina de currículo Lattes. Quando
    // nenhuma casa — o caso mais comum —, o código da ação sorteia entre todas.
    const deAssunto = indice.assuntoDaCapa || {};
    const iguais = familia ? porFormato.filter(function (a) { return deAssunto[a] === familia; }) : [];
    const lista = iguais.length ? iguais : porFormato;
    const arquivo = lista[semente(acao.sid || acao.cod) % lista.length];
    return { tipo: 'imagem', arquivo, selo: 'imagem ilustrativa · IA' };
  }

  const lista = familia && indice && indice.familias && indice.familias[familia];
  if (lista && lista.length) {
    const arquivo = lista[semente(acao.sid || acao.cod) % lista.length];
    return { tipo: 'imagem', arquivo, selo: 'imagem ilustrativa · IA' };
  }

  return { tipo: 'desenho', arquivo: null, selo: 'capa desenhada' };
}

// O MOVIMENTO DA CAPA. A capa é uma imagem parada, mas quando ela cresce bem
// devagar o olho lê como vídeo — é o truque que a Apple usa no protetor de tela.
// Sai de graça: nenhum byte a mais, e vale também para as capas desenhadas.
//
// Quatro movimentos, sorteados pelo código da ação: sempre o mesmo para a mesma
// ação, diferente entre vizinhas. Sem isso, dez cartões seguidos crescendo do
// mesmo jeito viram um tique nervoso em vez de vida.
//
// Os três primeiros crescem a partir de pontos diferentes do terço de cima — que
// é onde o assunto mora — e o quarto recua. Quem crescesse a partir da borda de
// baixo empurraria o assunto para fora da faixa visível.
const MOVIMENTOS = ['mov-a', 'mov-b', 'mov-c', 'mov-d'];

function movimentoDaCapa(acao) {
  const chave = (acao && (acao.sid || acao.cod)) || '';
  return MOVIMENTOS[semente(chave) % MOVIMENTOS.length];
}

// Aspas e travessões que o SIGAA grava no padrão antigo do Windows chegam
// trocados por caracteres de controle invisíveis (U+0080 a U+009F), e a tela
// desenha um quadradinho no lugar. Aqui eles voltam a ser o que eram: “ ” – —.
// Não é reescrever o título oficial: é ler direito o que o SIGAA gravou.
const CP1252 = { 0x80: '€', 0x82: '‚', 0x84: '„', 0x85: '…', 0x91: '‘', 0x92: '’',
  0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x99: '™' };
function textoDoSigaa(t) {
  if (t == null) return t;
  return String(t).replace(/[\u0080-\u009f]/g, (c) => CP1252[c.charCodeAt(0)] || '');
}

// "Gilson Sergio Bastos de Matos" → "GM". Nome de uma palavra só → "GI".
function iniciais(nome) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

// "GILSON SERGIO BASTOS DE MATOS" → "Gilson Matos": primeiro e último nome, em
// caixa de gente. O SIGAA grava tudo em maiúscula, e maiúscula num cartão de
// celular ocupa espaço demais e grita.
function nomeCurto(nome) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '';
  const cap = (p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  if (partes.length === 1) return cap(partes[0]);
  return `${cap(partes[0])} ${cap(partes[partes.length - 1])}`;
}

// O link público da ação no SIGAA. Sem id interno não há link — e aí o botão
// de detalhes não aparece, em vez de levar a lugar nenhum.
function linkDoSigaa(sid) {
  if (!sid) return null;
  return `https://sigaa.ufra.edu.br/sigaa/link/public/extensao/visualizacaoAcaoExtensao/${sid}`;
}

// Filtro da barra de cima. Campo vazio ou "todos" não filtra nada.
function filtrar(acoes, { campus, tipo, busca } = {}) {
  const alvo = String(busca ?? '').trim().toLowerCase();
  return (acoes || []).filter((a) => {
    if (campus && campus !== 'todos' && a.campus !== campus) return false;
    if (tipo && tipo !== 'todos' && a.tipo !== tipo) return false;
    if (alvo && !String(a.tit ?? '').toLowerCase().includes(alvo)) return false;
    return true;
  });
}

if (typeof module !== 'undefined') {
  module.exports = {
    DIAS_BREVE, ABAS, abaDaAcao, separarAbas, rotuloDeData, rotuloDePrazo,
    situacaoNoTempo, escolherCapa, slugDoCampus, ehInstitucional,
    FAMILIAS_INSTITUCIONAIS, TITULOS_INSTITUCIONAIS, USAR_FOTO_DE_CAMPUS,
    movimentoDaCapa, MOVIMENTOS, iniciais,
    nomeCurto, linkDoSigaa, filtrar, diasEntre, semente, textoDoSigaa,
    dataCurta, lugarLegivel, lugaresLegiveis,
  };
}
