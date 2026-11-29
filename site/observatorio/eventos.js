// Cálculo da página Eventos de Extensão (site/observatorio/eventos.html).
// Funções PURAS: recebem ações já filtradas (formato do dados.json) e as tabelas de
// regioes.js + a legenda de públicos. Não tocam no DOM — testáveis em Node
// (tests/eventos.test.js).
//
// Definições (docs/conceitos-observatorio.md):
//   participações           = Σ partTotal (pares pessoa-ação das listas de certificação, CPF)
//   evento com lista        = partTotal > 0 (só esses têm participantes registrados)
//   participações por evento (média) = Σ partTotal ÷ eventos com lista; mediana no mesmo conjunto
//   escala do evento        = faixa de partTotal (FAIXAS) — conta eventos com lista
//   taxa de externos        = partExt ÷ partTotal (sobre pessoas, não sobre eventos)
//   evento efetivo          = com lista e ≥ 1 externo
//   formato circulante      = tipoEsp em ctx.formatosCirculantes (dados.json) — feira,
//                             exposição, mostra, campanha...: o público não é individuado
//   evento sem externo      = evento de público REUNIDO, com lista, e nenhum participante
//                             externo identificado (ver docs/conceitos-observatorio.md)
//   coordenador             = valor de `coord` normalizado (a chave é o NOME)
//   concentração da coordenação = quanto dos eventos cabe aos 10% que mais coordenam
//   equipe cadastrada       = Σ mem* (tela "Membros da Ação", rótulo do SIGAA, não verificado)
//   público-alvo declarado  = pubs[] (índices na legenda publicos[]) — conta eventos
//   município / sede        = mesmos conceitos da Territorialização (MUN_CANON, CAMPUS_SEDE)
const FAIXAS = [
  { label: 'Até 20', min: 1, max: 20 },
  { label: '21–50', min: 21, max: 50 },
  { label: '51–100', min: 51, max: 100 },
  { label: '101–500', min: 101, max: 500 },
  { label: 'Mais de 500', min: 501, max: Infinity },
];

const num = (v) => Number(v) || 0;

function mediana(valores) {
  if (!valores.length) return 0;
  const s = [...valores].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Mesma regra de src/historico/coordenacao.js: sem acento, maiúscula, só
// letras e espaço. A chave é o NOME — homônimos viram uma pessoa só e grafias
// diferentes viram duas. É o limite declarado deste recorte.
function chaveNome(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Coordenação dos eventos do recorte: quantas PESSOAS, como os eventos se
 * repartem entre elas e quanto cabe às que mais coordenam.
 * A mediana é 1 em todos os ciclos: a maioria coordena um evento só e um punhado
 * sustenta o resto — por isso a distribuição em faixas, e não só a média.
 */
function calcularCoordenacao(eventos) {
  const porPessoa = {}, vincPorPessoa = {}, sigaaPorPessoa = {};
  let semCoord = 0;
  eventos.forEach((a) => {
    const k = chaveNome(a.coord);
    if (!k) { semCoord++; return; }
    porPessoa[k] = (porPessoa[k] || 0) + 1;
    // O vínculo vem do dados.json ('D' docente, 'T' técnico, null não
    // identificado) e é da PESSOA, não da ação: basta uma ação trazer.
    if (!vincPorPessoa[k] && a.coordVinc) { vincPorPessoa[k] = a.coordVinc; if (a.coordVincSigaa) sigaaPorPessoa[k] = true; }
  });
  const vals = Object.values(porPessoa).sort((x, y) => y - x);
  const pessoas = vals.length, total = vals.reduce((s, v) => s + v, 0);
  const conta = (f) => vals.filter(f).length;
  const faixas = [
    { label: '1 evento', n: conta((v) => v === 1) },
    { label: '2 a 3', n: conta((v) => v >= 2 && v <= 3) },
    { label: '4 ou mais', n: conta((v) => v >= 4) },
  ].map((f) => Object.assign(f, { pct: pessoas ? f.n / pessoas : 0 }));
  // Os 10% que mais coordenam. Abaixo de 10 pessoas o recorte não comporta a
  // leitura (1 pessoa já seria "os 10%"), e a tela esconde o bloco.
  // Docente × técnico, contando PESSOAS. "Não identificado" é categoria visível:
  // nome que não casou com nenhuma das duas bases do RH — nunca redistribuída.
  const vinculo = { docente: 0, tecnico: 0, naoIdent: 0, porSigaa: 0 };
  Object.keys(porPessoa).forEach((k) => {
    const v = vincPorPessoa[k];
    if (v === 'D') vinculo.docente++;
    else if (v === 'T') vinculo.tecnico++;
    else vinculo.naoIdent++;
    if (sigaaPorPessoa[k]) vinculo.porSigaa++;
  });
  // Nenhum casamento em recorte com gente = a base de RH não entrou na geração
  // do dados.json. A tela diz isso em vez de desenhar 100% "não identificado".
  vinculo.apurado = pessoas === 0 || (vinculo.docente + vinculo.tecnico) > 0;
  const quantos = pessoas >= 10 ? Math.round(pessoas * 0.1) : 0;
  const eventosTop = vals.slice(0, quantos).reduce((s, v) => s + v, 0);
  return {
    pessoas, eventos: total, semCoord,
    media: pessoas ? total / pessoas : 0,
    maior: vals[0] || 0,
    vinculo,
    faixas,
    top: quantos ? { pessoas: quantos, eventos: eventosTop, pct: total ? eventosTop / total : 0 } : null,
  };
}

function calcularEventos(eventos, ctx) {
  const { publicos = [], MUN_RI = {}, MUN_CANON = {}, CAMPUS_SEDE = {}, formatosCirculantes = [] } = ctx || {};
  // A LISTA vem do dados.json (chave `formatosCirculantes`, escrita por
  // src/historico/formato-evento.js) para que página e relatório não divirjam.
  // Só o casamento mora aqui: rótulo exato, ou rótulo com a descrição colada
  // ("FEIRA DO LIVRO DE..."), que acontece no cadastro.
  const CIRC = formatosCirculantes.map((f) => String(f).toUpperCase());
  const ehCirculante = (tipoEsp) => {
    const t = String(tipoEsp || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!t) return false;
    return CIRC.includes(t) || CIRC.some((f) => t.indexOf(f + ' ') === 0);
  };
  const SEDES = new Set(Object.values(CAMPUS_SEDE));
  const canon = (m) => MUN_CANON[m] || m;

  const part = { ext: 0, doc: 0, dis: 0, serv: 0, total: 0 };
  const mem = { ext: 0, doc: 0, dis: 0, serv: 0, total: 0 };
  // Sexo de quem está na equipe. `nc` é quem o prenome não resolveu — fica
  // visível, nunca redistribuído. `lidos` é o tamanho da lista nominal
  // coletada, que pode ser menor que mem.total quando a ação ainda não teve a
  // lista puxada do SIGAA: sem isso o percentual mentiria sobre a cobertura.
  const gen = { f: 0, m: 0, semNome: 0, naoResolvido: 0, nc: 0, lidos: 0, classificados: 0 };
  const faixas = FAIXAS.map((f) => ({ label: f.label, n: 0 }));
  const municipios = new Set(), munPara = new Set();
  const porMun = {}, porArea = {}, porOds = {}, pubCount = {}, porTipoEsp = {};
  const chs = [], partsComLista = [];
  let comLista = 0, efetivos = 0, ch = 0, foraSede = 0, acoesComPublico = 0;
  let circulantes = 0, semExtDen = 0, semExtNum = 0, reunidosSemLista = 0, formatoEmBranco = 0;

  eventos.forEach((a) => {
    const pt = num(a.partTotal), ext = num(a.partExt);
    part.ext += ext; part.doc += num(a.partDoc); part.dis += num(a.partDis); part.serv += num(a.partServ); part.total += pt;
    mem.ext += num(a.memExt); mem.doc += num(a.memDoc); mem.dis += num(a.memDis); mem.serv += num(a.memServ);
    gen.f += num(a.memF); gen.m += num(a.memM); gen.semNome += num(a.memSN); gen.naoResolvido += num(a.memNR);
    ch += num(a.ch); chs.push(num(a.ch));

    if (pt > 0) {
      comLista++;
      partsComLista.push(pt);
      if (ext > 0) efetivos++;
      const fi = FAIXAS.findIndex((f) => pt >= f.min && pt <= f.max);
      if (fi >= 0) faixas[fi].n++;
    }

    // Indicador "eventos sem externo identificado". Só formato de público
    // REUNIDO entra: em feira ou exposição ninguém assina nada, e 0% ali seria
    // propriedade do formato, não medida de alcance. Evento sem lista fica fora
    // do cálculo e aparece como pendência de registro.
    if (ehCirculante(a.tipoEsp)) {
      circulantes++;
    } else {
      if (!a.tipoEsp) formatoEmBranco++;
      if (pt > 0) { semExtDen++; if (!ext) semExtNum++; } else reunidosSemLista++;
    }

    const pubs = Array.isArray(a.pubs) ? a.pubs : [];
    if (pubs.length) acoesComPublico++;
    pubs.forEach((i) => { pubCount[i] = (pubCount[i] || 0) + 1; });

    // Tipo específico do SIGAA (Encontro, Palestra, Feira...). São 27 valores
    // na base de 2025, com cauda longa: quem desenha decide onde cortar.
    const tipoEsp = a.tipoEsp || 'Não informado';
    porTipoEsp[tipoEsp] = (porTipoEsp[tipoEsp] || 0) + 1;

    const area = a.area || 'Não informada';
    const pa = porArea[area] || (porArea[area] = { area, eventos: 0, part: 0 });
    pa.eventos++; pa.part += pt;

    (a.ods || []).forEach((o) => {
      const n = parseInt(o, 10);
      if (!(n >= 1 && n <= 17)) return;
      const po = porOds[o] || (porOds[o] = { num: n, name: String(o).replace(/^\d+\s*-\s*/, ''), n: 0 });
      po.n++;
    });

    const lista = [...new Set((a.mun || []).map(canon))];
    const campus = CAMPUS_SEDE[a.campus] ? a.campus : 'Belém';
    const sede = CAMPUS_SEDE[campus];
    let saiu = false;
    lista.forEach((m) => {
      municipios.add(m);
      const ri = MUN_RI[m] || null;
      if (ri) munPara.add(m);
      if (m !== sede) saiu = true;
      const pm = porMun[m] || (porMun[m] = { municipio: m, ri, sede: SEDES.has(m), eventos: 0, part: 0, ext: 0, pubs: {} });
      pm.eventos++; pm.part += pt; pm.ext += ext;
      pubs.forEach((i) => { pm.pubs[i] = (pm.pubs[i] || 0) + 1; });
    });
    if (lista.length && saiu) foraSede++;
  });
  mem.total = mem.ext + mem.doc + mem.dis + mem.serv;
  gen.classificados = gen.f + gen.m;
  gen.nc = gen.semNome + gen.naoResolvido;
  gen.lidos = gen.classificados + gen.nc;

  const nomePub = (i) => (publicos[i] && publicos[i].nome) || null;
  const topPub = (cont) => {
    const e = Object.entries(cont).sort((x, y) => y[1] - x[1] || Number(x[0]) - Number(y[0]));
    return e.length ? nomePub(Number(e[0][0])) : null;
  };

  const porMunicipio = Object.values(porMun)
    .map((m) => ({ municipio: m.municipio, ri: m.ri, sede: m.sede, eventos: m.eventos, part: m.part, ext: m.ext, pubTop: topPub(m.pubs) }))
    .sort((x, y) => y.eventos - x.eventos || y.part - x.part || x.municipio.localeCompare(y.municipio, 'pt-BR'));

  // ---------------------------------------------------------------------------
  // Territorialização: a sede do campus e o que está além dela
  // ---------------------------------------------------------------------------
  // A pergunta da seção não é "onde a UFRA tem campus" — isso já se sabe —, é
  // quanto da extensão sai dele. Por isso os pares município×evento vêm
  // separados em três baldes, e as Regiões de Integração (unidade de
  // planejamento territorial do Pará) viram contagem, não só contorno de mapa.
  const paresSede = porMunicipio.filter((m) => m.sede).reduce((t, m) => t + m.eventos, 0);
  const paresAlem = porMunicipio.filter((m) => m.ri && !m.sede).reduce((t, m) => t + m.eventos, 0);
  const paresForaPA = porMunicipio.filter((m) => !m.ri).reduce((t, m) => t + m.eventos, 0);
  const riMapa = {};
  porMunicipio.filter((m) => m.ri).forEach((m) => {
    const r = riMapa[m.ri] || (riMapa[m.ri] = { ri: m.ri, eventos: 0, part: 0, ext: 0, municipios: 0 });
    r.eventos += m.eventos; r.part += m.part; r.ext += m.ext; r.municipios++;
  });
  const porRI = Object.values(riMapa).sort((x, y) => y.eventos - x.eventos || x.ri.localeCompare(y.ri, 'pt-BR'));
  const territorio = {
    paresSede, paresAlem, paresForaPA,
    pares: paresSede + paresAlem + paresForaPA,
    pctSede: (paresSede + paresAlem + paresForaPA) ? paresSede / (paresSede + paresAlem + paresForaPA) : 0,
    porRI,
    riComEvento: porRI.length,
    riTotal: new Set(Object.values(MUN_RI)).size,
    sedes: porMunicipio.filter((m) => m.sede),
    alem: porMunicipio.filter((m) => m.ri && !m.sede),
  };

  const publicosLista = Object.entries(pubCount)
    .map(([i, n]) => ({ nome: nomePub(Number(i)), eixo: (publicos[Number(i)] && publicos[Number(i)].eixo) || null, n }))
    .filter((p) => p.nome)
    .sort((x, y) => y.n - x.n || x.nome.localeCompare(y.nome, 'pt-BR'));

  const porAreaLista = Object.values(porArea)
    .sort((x, y) => y.eventos - x.eventos || y.part - x.part || x.area.localeCompare(y.area, 'pt-BR'));
  const porOdsLista = Object.values(porOds).sort((x, y) => y.n - x.n || x.num - y.num);
  const porTipo = Object.entries(porTipoEsp)
    .map(([tipo, n]) => ({ tipo, n }))
    .sort((x, y) => y.n - x.n || x.tipo.localeCompare(y.tipo, 'pt-BR'));

  const destaque = (a) => ({
    cod: a.cod || '', tit: a.tit || '', coord: a.coord || '', campus: a.campus || '', tipoEsp: a.tipoEsp || null,
    mun: (a.mun && a.mun.length) ? canon(a.mun[0]) : null,
    part: num(a.partTotal), ext: num(a.partExt),
    taxa: num(a.partTotal) ? num(a.partExt) / num(a.partTotal) : 0,
  });
  // Cinco linhas: é o que a tela mostra. A busca por coordenador varre a base
  // inteira do recorte, montada na própria página — não depende deste corte.
  const TOPO = 5;
  const maiores = eventos.filter((a) => num(a.partTotal) > 0)
    .sort((x, y) => num(y.partTotal) - num(x.partTotal) || num(y.partExt) - num(x.partExt))
    .slice(0, TOPO).map(destaque);
  const maisExternos = eventos.filter((a) => num(a.partExt) > 0)
    .sort((x, y) => num(x.partExt) === num(y.partExt) ? num(y.partTotal) - num(x.partTotal) : num(y.partExt) - num(x.partExt))
    .slice(0, TOPO).map(destaque);

  return {
    total: eventos.length,
    comLista,
    semLista: eventos.length - comLista,
    anoClassificado: comLista > 0,
    part, mem, gen, efetivos,
    coordenacao: calcularCoordenacao(eventos),
    semExterno: {
      num: semExtNum,
      den: semExtDen,
      pct: semExtDen ? semExtNum / semExtDen : null,
      circulantes,
      semLista: reunidosSemLista,
      formatoEmBranco,
    },
    media: comLista ? part.total / comLista : 0,
    mediana: mediana(partsComLista),
    ch, chMediana: mediana(chs),
    municipios: municipios.size,
    munPara: munPara.size,
    munAlemSedes: porMunicipio.filter((m) => m.ri && !m.sede).length,
    foraSede,
    faixas,
    publicos: publicosLista,
    acoesComPublico,
    porMunicipio,
    territorio,
    porArea: porAreaLista,
    porTipo,
    porOds: porOdsLista,
    maiores,
    maisExternos,
  };
}

// Um ponto por ano publicado — só eventos, filtros não-ano aplicados por `passaFiltros`.
//
// `comLista` e `registro` existem porque a série anual NÃO é homogênea: a proporção de
// eventos com lista de participantes caiu de 87% (2021) para ~50% (2024-2026). Sem essa variável
// à vista, a queda de participações é lida como queda de extensão, quando metade dela é
// queda de medição (docs/conceitos-observatorio.md § Comparabilidade entre exercícios).
function serieAnual(acoes, anos, passaFiltros) {
  const ok = typeof passaFiltros === 'function' ? passaFiltros : () => true;
  return anos.map((ano) => {
    const ev = acoes.filter((a) => a.ano === ano && a.tipo === 'EVENTO' && ok(a));
    const part = ev.reduce((s, a) => s + num(a.partTotal), 0);
    const ext = ev.reduce((s, a) => s + num(a.partExt), 0);
    const comLista = ev.filter((a) => num(a.partTotal) > 0).length;
    return {
      ano, eventos: ev.length, comLista,
      registro: ev.length ? comLista / ev.length : 0,
      part, ext, taxa: part ? ext / part : 0,
      classificado: comLista > 0,
    };
  });
}

// Leitura A/B/C/D da evolução (eventos × participações) — só com dois anos classificados.
function leituraEvolucao(atual, anterior) {
  if (!atual || !anterior || !atual.classificado || !anterior.classificado) return null;
  if (!anterior.eventos || !anterior.part) return null;
  const eventosPct = (atual.eventos - anterior.eventos) / anterior.eventos;
  const partPct = (atual.part - anterior.part) / anterior.part;
  let texto;
  if (eventosPct >= 0 && partPct >= 0) texto = 'Expansão com aumento de alcance';
  else if (eventosPct >= 0) texto = 'Mais eventos, porém menor mobilização média';
  else if (partPct >= 0) texto = 'Menos eventos, porém maior escala';
  else texto = 'Retração de eventos e de participações';
  return { eventosPct, partPct, texto };
}

if (typeof module !== 'undefined') module.exports = { calcularEventos, calcularCoordenacao, chaveNome, serieAnual, leituraEvolucao, FAIXAS };
