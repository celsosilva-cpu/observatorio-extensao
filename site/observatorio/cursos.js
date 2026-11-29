// Cálculo da página Cursos de Extensão (site/observatorio/cursos.html).
// Testado em tests/cursos.test.js.
//
// A página de Cursos é a de Eventos com outra unidade (docs/proposta-pagina-cursos.md).
// Por isso o miolo reaproveita `calcularEventos` (eventos.js) sem tocar nele —
// participantes, equipe, coordenação, públicos, ODS, áreas, território e os
// rankings são a mesma conta sobre outro conjunto de ações. O que este arquivo
// acrescenta é o que só o curso tem:
//
//   concluinte          = quem está na lista de participantes do curso. No curso
//                         essa lista é a de CERTIFICAÇÃO: quem a cumpriu.
//   hora de formação    = carga horária × concluintes. Piso: curso sem lista entra com 0.
//   faixa de carga      = até 12h · 13 a 30h · 31 a 60h · mais de 60h (cortes pela
//                         distribuição real, mediana de 12h; NÃO há piso de horas)
//   formato             = os três da definição. O SIGAA grava quatro valores:
//                         Presencial → presencial; Remoto e A Distância → a distância;
//                         Semi-Presencial → híbrido. Vazio → não informado.
//   critérios           = cada elemento da definição contra o que o SIGAA registra.

(function (raiz) {
  const calcEv = (typeof module !== 'undefined' && module.exports)
    ? require('./eventos.js').calcularEventos
    : raiz.calcularEventos;

  const num = (v) => Number(v) || 0;

  const FAIXAS_CH = [
    { label: 'Até 12h', min: 0.0001, max: 12 },
    { label: '13 a 30h', min: 12.0001, max: 30 },
    { label: '31 a 60h', min: 30.0001, max: 60 },
    { label: 'Mais de 60h', min: 60.0001, max: Infinity },
  ];

  const FORMATOS = [
    { chave: 'presencial', label: 'Presencial' },
    { chave: 'distancia', label: 'A distância' },
    { chave: 'hibrido', label: 'Híbrido' },
  ];

  function formatoDe(mod) {
    const m = String(mod || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    if (!m) return 'ni';
    if (/SEMI/.test(m)) return 'hibrido';
    if (/REMOTO|DISTANCIA/.test(m)) return 'distancia';
    if (/PRESENCIAL/.test(m)) return 'presencial';
    return 'ni';
  }

  const horasDe = (a) => num(a.ch) * num(a.partTotal);

  function calcularCursos(cursos, ctx) {
    const base = calcEv(cursos, ctx);

    const faixasCH = FAIXAS_CH.map((f) => ({ label: f.label, n: 0, conc: 0, horas: 0 }));
    let semCH = 0;
    const formato = { presencial: 0, distancia: 0, hibrido: 0, ni: 0 };
    const horasFormato = { presencial: 0, distancia: 0, hibrido: 0, ni: 0 };
    const fin = { A: 0, I: 0, E: 0, IE: 0, ni: 0 };
    const ace = { sim: 0, nao: 0, sem: 0 };
    const horasArea = {};
    let horas = 0, horasExt = 0, comDiscente = 0, chDefinida = 0;

    cursos.forEach((a) => {
      const h = horasDe(a);
      horas += h;
      horasExt += num(a.ch) * num(a.partExt);
      const ch = num(a.ch);
      if (ch > 0) chDefinida++;
      const fi = FAIXAS_CH.findIndex((f) => ch >= f.min && ch <= f.max);
      if (fi >= 0) { faixasCH[fi].n++; faixasCH[fi].conc += num(a.partTotal); faixasCH[fi].horas += h; } else semCH++;
      const fo = formatoDe(a.mod);
      formato[fo]++; horasFormato[fo] += h;
      const f = a.fin && Object.prototype.hasOwnProperty.call(fin, a.fin) ? a.fin : 'ni';
      fin[f]++;
      if (a.ace === true) ace.sim++; else if (a.ace === false) ace.nao++; else ace.sem++;
      if (num(a.memDis) > 0) comDiscente++;
      const area = a.area || 'Não informada';
      horasArea[area] = (horasArea[area] || 0) + h;
    });

    // Áreas: as mesmas linhas de Eventos, com as horas de formação ao lado.
    const porArea = base.porArea.map((x) => Object.assign({}, x, { horas: horasArea[x.area] || 0 }));

    // Ranking próprio do curso. Só entra quem tem lista: sem concluinte não há hora medida.
    const destaque = (a) => ({
      cod: a.cod || '', tit: a.tit || '', coord: a.coord || '', campus: a.campus || '', tipoEsp: a.tipoEsp || null,
      mun: (a.mun && a.mun.length) ? a.mun[0] : null,
      part: num(a.partTotal), ext: num(a.partExt), ch: num(a.ch), horas: horasDe(a),
      taxa: num(a.partTotal) ? num(a.partExt) / num(a.partTotal) : 0,
    });
    const rankHoras = cursos.filter((a) => horasDe(a) > 0)
      .sort((x, y) => horasDe(y) - horasDe(x) || num(y.partTotal) - num(x.partTotal))
      .map(destaque);

    const total = cursos.length;
    // CURSO SEM EXTERNO IDENTIFICADO — conta diferente da de Eventos (decisão
    // de 15/11/2026). Em Eventos o denominador são só os eventos de público
    // reunido COM lista, porque feira e exposição têm público aberto e ninguém
    // assina nada. Curso não tem isso: o público do curso é sempre FECHADO —
    // tem inscrição e conclusão —, então todo curso tem de ter concluintes
    // registrados. O denominador é o TOTAL de cursos, e curso sem lista entra no
    // numerador: sem lista, nenhum externo foi identificado.
    const semListaN = total - base.comLista;
    const comListaSemExt = base.comLista - base.efetivos;
    const semExterno = {
      num: comListaSemExt + semListaN,
      den: total,
      pct: total ? (comListaSemExt + semListaN) / total : null,
      comListaSemExt,
      semLista: semListaN,
    };
    return Object.assign({}, base, {
      semExterno,
      porArea,
      horas, horasExt,
      // Quanto das horas do ano um curso sozinho responde: é o que o ranking
      // de horas deixa ver, e a página diz.
      concentracaoHoras: (horas && rankHoras.length) ? rankHoras[0].horas / horas : 0,
      faixasCH, semCH,
      formato, horasFormato,
      fin, ace,
      maisHoras: rankHoras.slice(0, 5),
      rankHoras,
      criterios: {
        total,
        chDefinida,
        comLista: base.comLista,
        comExterno: base.efetivos,
        comDiscente,
      },
    });
  }

  // Um ponto por ano, como a série de Eventos, mais as horas por formato.
  function serieCursos(acoes, anos, passaFiltros) {
    const ok = typeof passaFiltros === 'function' ? passaFiltros : () => true;
    return anos.map((ano) => {
      const cs = acoes.filter((a) => a.ano === ano && a.tipo === 'CURSO' && ok(a));
      const part = cs.reduce((s, a) => s + num(a.partTotal), 0);
      const ext = cs.reduce((s, a) => s + num(a.partExt), 0);
      const comLista = cs.filter((a) => num(a.partTotal) > 0).length;
      const horasFormato = { presencial: 0, distancia: 0, hibrido: 0, ni: 0 };
      const cursosFormato = { presencial: 0, distancia: 0, hibrido: 0, ni: 0 };
      cs.forEach((a) => { const f = formatoDe(a.mod); horasFormato[f] += horasDe(a); cursosFormato[f]++; });
      const horas = Object.values(horasFormato).reduce((s, v) => s + v, 0);
      return {
        ano, eventos: cs.length, cursos: cs.length, comLista,
        registro: cs.length ? comLista / cs.length : 0,
        part, ext, taxa: part ? ext / part : 0,
        horas, horasFormato, cursosFormato,
        classificado: comLista > 0,
      };
    });
  }

  const api = { calcularCursos, serieCursos, formatoDe, FAIXAS_CH, FORMATOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(raiz, api);
})(typeof window !== 'undefined' ? window : globalThis);
