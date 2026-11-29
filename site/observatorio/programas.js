// Cálculo da página Programas de Extensão (site/observatorio/programas.html).
// Testado em tests/programas.test.js.
//
// A página segue a organização de Eventos e Cursos (docs/proposta-pagina-programas.md),
// mas o programa é outra coisa: raro, longo (mediana de 60 meses) e sem público
// registrado no SIGAA. O miolo reaproveita `calcularEventos` (eventos.js) para
// equipe, coordenação, públicos, ODS, áreas e território; o que este arquivo
// acrescenta é o que só o programa tem:
//
//   contagem          = ano do CADASTRO (o do código: PG003-2025 é de 2025). No ANO
//                       CORRENTE, também os programas EM EXECUÇÃO: vigência cruza o ano,
//                       cadastrados em qualquer ano (decisão de 15/11/2026).
//   vigência          = [início, fim] do período de realização (dados.json, `vig`).
//   duração           = meses entre início e fim, em faixas: até 2 anos · 2 a 3 ·
//                       3 a 5 · mais de 5.
//   ações vinculadas  = as que o programa reúne no SIGAA (`vinc`). null = não coletado,
//                       NUNCA zero.
//   comunidade na equipe = programa com ao menos um membro externo. O programa não tem
//                       lista de participantes: é a única presença da comunidade que o
//                       registro mostra.

(function (raiz) {
  const calcEv = (typeof module !== 'undefined' && module.exports)
    ? require('./eventos.js').calcularEventos
    : raiz.calcularEventos;

  const num = (v) => Number(v) || 0;

  const FAIXAS_DURACAO = [
    { label: 'Até 2 anos', min: 0, max: 24 },
    { label: '2 a 3 anos', min: 25, max: 36 },
    { label: '3 a 5 anos', min: 37, max: 60 },
    { label: 'Mais de 5 anos', min: 61, max: Infinity },
  ];
  // Projeto dura menos que programa (mediana de 26 meses contra 60): as
  // faixas descem um degrau.
  const FAIXAS_DURACAO_PROJETO = [
    { label: 'Até 1 ano', min: 0, max: 12 },
    { label: '1 a 2 anos', min: 13, max: 24 },
    { label: '2 a 3 anos', min: 25, max: 36 },
    { label: 'Mais de 3 anos', min: 37, max: Infinity },
  ];
  const FAIXAS_EQUIPE = [
    { label: '1 a 5 pessoas', min: 1, max: 5 },
    { label: '6 a 10', min: 6, max: 10 },
    { label: '11 a 20', min: 11, max: 20 },
    { label: 'Mais de 20', min: 21, max: Infinity },
  ];

  const data = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };
  // Meses inteiros entre início e fim (arredondados), ou null sem vigência.
  function mesesDeVigencia(vig) {
    if (!vig || !vig[0] || !vig[1]) return null;
    return Math.round((data(vig[1]) - data(vig[0])) / (30.44 * 864e5));
  }
  function cruzaAno(vig, ano) {
    if (!vig || !vig[0] || !vig[1]) return false;
    return vig[0] <= `${ano}-12-31` && vig[1] >= `${ano}-01-01`;
  }
  const ehExecucao = (sit) => /EXECU/i.test(String(sit || ''));
  const equipeDe = (a) => num(a.memDis) + num(a.memDoc) + num(a.memServ) + num(a.memExt);

  // Os programas do ano, pela regra de contagem. `modo`: 'cad' (cadastro) ou
  // 'exec' (em execução — vale para qualquer ano, mas a página só oferece no
  // corrente).
  function programasDoAno(acoes, ano, modo, passa, tipo = 'PROGRAMA') {
    const ok = typeof passa === 'function' ? passa : () => true;
    return acoes.filter((a) => a.tipo === tipo && ok(a)
      && (modo === 'exec' ? cruzaAno(a.vig, ano) : a.ano === ano));
  }

  function mediana(v) {
    const s = v.slice().sort((x, y) => x - y);
    if (!s.length) return 0;
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function calcularProgramas(progs, ctx, opcoes) {
    const { tiposDe = {}, faixasDuracao = FAIXAS_DURACAO } = opcoes || {};
    const base = calcEv(progs, ctx);
    const total = progs.length;

    const duracao = faixasDuracao.map((f) => ({ label: f.label, n: 0 }));
    // Campos da tela do SIGAA (projetos-tela.json, via dados.json). null = não
    // lido ou não informado — nunca vira zero.
    // comReal conta todo projeto com público informado (há relatório parcial em
    // projeto ainda em execução); comRealConcl só os concluídos — é ele que se
    // compara com `concluidos`, senão a fração passa de 100%.
    // estimadoExt / estimadoInt (16/11/2026): o previsto na proposta, separado
    // em comunidade externa e interna — a página de Programas mostra os dois.
    // realMaior: a maior ação sozinha, para a soma dizer quanto vem de uma só.
    const publico = { estimado: 0, estimadoExt: 0, estimadoInt: 0, comEstimado: 0, real: 0, comReal: 0, comRealConcl: 0, concluidos: 0, realPorAcao: [], lidos: 0 };
    const bolsas = { solicitadas: 0, concedidas: 0, comBolsa: 0 };
    const planos = { total: 0, comPlano: 0, porVinculo: {} };
    const meses = [];
    let semVig = 0, longos = 0;
    const situacao = { execucao: 0, concluida: 0 };
    const tamanhos = [];
    const equipeFaixas = FAIXAS_EQUIPE.map((f) => ({ label: f.label, n: 0 }));
    let semEquipe = 0, comExterno = 0, comDiscente = 0;
    const fin = { A: 0, I: 0, E: 0, IE: 0, ni: 0 };
    const ace = { sim: 0, nao: 0, sem: 0 };
    const vinc = { total: 0, porTipo: {}, comVinculo: 0, semVinculo: 0, naoColetado: 0, porPrograma: [] };

    progs.forEach((a) => {
      const m = mesesDeVigencia(a.vig);
      if (m === null) semVig++;
      else {
        meses.push(m);
        if (m >= 24) longos++;
        const i = faixasDuracao.findIndex((f) => m >= f.min && m <= f.max);
        if (i >= 0) duracao[i].n++;
      }
      if (ehExecucao(a.sit)) situacao.execucao++; else situacao.concluida++;
      if (a.tela) {
        publico.lidos++;
        const est = num(a.tela.estExt) + num(a.tela.estInt);
        if (a.tela.estExt != null || a.tela.estInt != null) {
          publico.estimado += est; publico.comEstimado++;
          publico.estimadoExt += num(a.tela.estExt); publico.estimadoInt += num(a.tela.estInt);
        }
        if (!ehExecucao(a.sit)) publico.concluidos++;
        if (a.tela.real != null) {
          publico.real += num(a.tela.real); publico.comReal++; publico.realPorAcao.push(num(a.tela.real));
          if (!ehExecucao(a.sit)) publico.comRealConcl++;
        }
        bolsas.solicitadas += num(a.tela.bolsasSol); bolsas.concedidas += num(a.tela.bolsasCon);
        if (num(a.tela.bolsasCon) > 0) bolsas.comBolsa++;
        planos.total += num(a.tela.planos);
        if (num(a.tela.planos) > 0) planos.comPlano++;
        Object.entries(a.tela.planosV || {}).forEach(([k, v]) => { planos.porVinculo[k] = (planos.porVinculo[k] || 0) + v; });
      }
      const eq = equipeDe(a);
      tamanhos.push(eq);
      const j = FAIXAS_EQUIPE.findIndex((f) => eq >= f.min && eq <= f.max);
      if (j >= 0) equipeFaixas[j].n++; else semEquipe++;
      if (num(a.memExt) > 0) comExterno++;
      if (num(a.memDis) > 0) comDiscente++;
      const f = a.fin && Object.prototype.hasOwnProperty.call(fin, a.fin) ? a.fin : 'ni';
      fin[f]++;
      if (a.ace === true) ace.sim++; else if (a.ace === false) ace.nao++; else ace.sem++;
      if (!Array.isArray(a.vinc)) vinc.naoColetado++;
      else {
        vinc.total += a.vinc.length;
        vinc.porPrograma.push(a.vinc.length);
        if (a.vinc.length) vinc.comVinculo++; else vinc.semVinculo++;
        a.vinc.forEach((c) => {
          const t = tiposDe[c] || tipoDoCodigo(c);
          vinc.porTipo[t] = (vinc.porTipo[t] || 0) + 1;
        });
      }
    });
    publico.realMediana = mediana(publico.realPorAcao);
    publico.realMedio = publico.comReal ? publico.real / publico.comReal : null;
    publico.realMaior = publico.realPorAcao.length ? Math.max(...publico.realPorAcao) : null;
    delete publico.realPorAcao;
    vinc.mediana = mediana(vinc.porPrograma);
    vinc.maior = vinc.porPrograma.length ? Math.max(...vinc.porPrograma) : 0;
    delete vinc.porPrograma;

    return Object.assign({}, base, {
      total,
      duracao, mesesMediana: mediana(meses), semVig, longos,
      situacao, publico, bolsas, planos,
      equipe: { faixas: equipeFaixas, mediana: mediana(tamanhos), maior: tamanhos.length ? Math.max(...tamanhos) : 0, semEquipe },
      comExterno, comDiscente,
      fin, ace, vinc,
      criterios: { total, longos, comVinculo: vinc.comVinculo, coletados: total - vinc.naoColetado, comExterno, comDiscente },
    });
  }

  // O tipo da ação pelo prefixo do código, para vínculos que não estão no painel.
  const PREFIXO = { EV: 'EVENTO', CR: 'CURSO', PJ: 'PROJETO', PG: 'PROGRAMA', PS: 'PRESTAÇÃO DE SERVIÇOS', PD: 'PRODUTO' };
  function tipoDoCodigo(cod) { return PREFIXO[String(cod || '').slice(0, 2).toUpperCase()] || 'OUTRO'; }

  // Série: programas cadastrados por ano; no ano corrente, também os em execução.
  // `execTodos`: a página de Projetos mostra os em execução em TODOS os anos
  // (o estoque de projetos vivos), não só no corrente.
  function serieProgramas(acoes, anos, passa, anoParcial, tipo = 'PROGRAMA', execTodos = false) {
    return anos.map((ano) => {
      const cad = programasDoAno(acoes, ano, 'cad', passa, tipo).length;
      const exec = (execTodos || ano === anoParcial) ? programasDoAno(acoes, ano, 'exec', passa, tipo).length : null;
      return { ano, cadastrados: cad, exec };
    });
  }

  // Que fração das ações (não programa) do ano faz parte de algum programa.
  function acoesEmProgramas(acoes, ano, passa) {
    const ok = typeof passa === 'function' ? passa : () => true;
    const dentro = new Set();
    acoes.forEach((a) => { if (a.tipo === 'PROGRAMA' && Array.isArray(a.vinc)) a.vinc.forEach((c) => dentro.add(c)); });
    const doAno = acoes.filter((a) => a.ano === ano && a.tipo !== 'PROGRAMA' && ok(a));
    const n = doAno.filter((a) => dentro.has(a.cod)).length;
    return { n, de: doAno.length, pct: doAno.length ? n / doAno.length : null };
  }

  // Os dois indicadores do IBEU que a base sustenta para a dupla "programas e
  // projetos" — e é assim que o IBEU os define, por isso entram os PROJETOS.
  //   PG3 = estudantes de graduação ATIVOS ÷ programas e projetos (decisão de
  //         15/11/2026: "matriculados" = ativos). Sem contagem de ativos, null.
  //   pa3 = programas e projetos ligados a turma de graduação ÷ total × 100. O
  //         vínculo é o campo do SIGAA "parte integrante da Carga Horária de
  //         turma(s)" (`tur` = nº de turmas). A chave guarda o nome antigo, mas
  //         desde 16/11/2026 isto NÃO é apresentado como o PA3 do IBEU: mede
  //         curricularização (a ação conta carga horária), não integração com
  //         o ensino. O PA3 o Observatório não mede.
  // `modo` segue a página: 'cad' (cadastrados no ano) ou 'exec' (em execução).
  function indicadoresIBEU(acoes, ano, modo, passa, ativos) {
    const ok = typeof passa === 'function' ? passa : () => true;
    const pp = acoes.filter((a) => (a.tipo === 'PROGRAMA' || a.tipo === 'PROJETO') && ok(a)
      && (modo === 'exec' ? cruzaAno(a.vig, ano) : a.ano === ano));
    const programas = pp.filter((a) => a.tipo === 'PROGRAMA').length;
    const comTurma = pp.filter((a) => num(a.tur) > 0);
    return {
      pp: pp.length, programas, projetos: pp.length - programas,
      pg3: (ativos && pp.length) ? ativos / pp.length : null,
      pa3: {
        num: comTurma.length, den: pp.length,
        pct: pp.length ? comTurma.length / pp.length : null,
        programas: comTurma.filter((a) => a.tipo === 'PROGRAMA').length,
        turmas: comTurma.reduce((s, a) => s + num(a.tur), 0),
      },
    };
  }

  const api = { FAIXAS_DURACAO_PROJETO, indicadoresIBEU, calcularProgramas, serieProgramas, programasDoAno, acoesEmProgramas, mesesDeVigencia, cruzaAno, tipoDoCodigo, FAIXAS_DURACAO, FAIXAS_EQUIPE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(raiz, api);
})(typeof window !== 'undefined' ? window : globalThis);
