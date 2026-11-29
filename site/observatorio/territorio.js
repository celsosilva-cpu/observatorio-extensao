// Cálculo territorial da página Territorialização (site/observatorio/territorios.html).
// Função PURA: recebe as ações já filtradas (formato do dados.json: {tipo, campus, mun:[...]})
// e as tabelas de regioes.js. Não toca no DOM — testável em Node (tests/territorio.test.js).
//
// Definições (docs/conceitos-observatorio.md, "Ação na sede × ação fora da sede"):
//   sede do campus           = CAMPUS_SEDE[campus]
//   ação fora da sede        = tem ≥ 1 município (canônico) ≠ sede do SEU campus
//   município além das sedes = município do Pará alcançado que não é sede de campus algum
//   presença recorrente      = município além das sedes com ≥ 3 ações
//   fora do mapa             = ações sem município + ações com município fora do Pará
//   fora da sede c/ público social = ação fora da sede com ≥ 1 etiqueta de público de eixo
//                              'Social' (dicionário tabelas.PUBLICOS = dados.json.publicos;
//                              opcional — sem ele o indicador é 0)
function calcularTerritorio(acoes, tabelas) {
  const { MUN_RI, MUN_CANON, CAMPUS_SEDE } = tabelas;
  const SEDES = new Set(Object.values(CAMPUS_SEDE));
  const canon = (m) => MUN_CANON[m] || m;
  const PUBLICOS = tabelas.PUBLICOS || [];
  const temSocial = (a) => (a.pubs || []).some((i) => PUBLICOS[i] && PUBLICOS[i].eixo === 'Social');

  const municipios = new Set(); // inclui fora do Pará
  const munPara = new Set();
  const ris = new Set();
  const porMun = {};
  const porCampus = {};
  Object.keys(CAMPUS_SEDE).forEach((c) => {
    porCampus[c] = { campus: c, total: 0, foraSede: 0, foraSedeSocial: 0, municipios: new Set() };
  });
  let foraSede = 0, foraSedeSocial = 0, foraPara = 0, semMunicipio = 0;

  acoes.forEach((a) => {
    const campus = CAMPUS_SEDE[a.campus] ? a.campus : 'Belém';
    const pc = porCampus[campus];
    pc.total++;
    const lista = [...new Set((a.mun || []).map(canon))];
    if (!lista.length) { semMunicipio++; return; }
    const sede = CAMPUS_SEDE[campus];
    let saiu = false, algumForaPara = false;
    lista.forEach((m) => {
      municipios.add(m);
      const ri = MUN_RI[m] || null;
      if (ri) { munPara.add(m); ris.add(ri); } else algumForaPara = true;
      if (m !== sede) { saiu = true; pc.municipios.add(m); }
      const pm = porMun[m] || (porMun[m] = {
        municipio: m, ri, sede: SEDES.has(m), total: 0, cursos: 0, eventos: 0,
        progProj: 0, prestacao: 0, campi: {},
      });
      pm.total++;
      if (a.tipo === 'CURSO') pm.cursos++;
      else if (a.tipo === 'EVENTO') pm.eventos++;
      // Produto não tem mais balde aqui: desde 07/11/2026 não é ação de
      // extensão e nem chega nesta função — o gerador já o separa em
      // `DADOS.producao`. Ver src/historico/tipos-acao.js.
      // As três modalidades que entraram na publicação em 05/11/2026 precisam
      // de balde próprio: sem isso `total` fica maior que a soma das colunas e
      // a tabela de municípios deixa de fechar.
      // Programa e projeto dividem uma coluna aqui (a capa é que os separa):
      // nesta tabela os 27 programas dariam uma coluna quase toda de zeros.
      else if (a.tipo === 'PROGRAMA' || a.tipo === 'PROJETO') pm.progProj++;
      else if (a.tipo === 'PRESTAÇÃO DE SERVIÇOS') pm.prestacao++;
      pm.campi[campus] = (pm.campi[campus] || 0) + 1;
    });
    if (saiu) {
      foraSede++; pc.foraSede++;
      if (temSocial(a)) { foraSedeSocial++; pc.foraSedeSocial++; }
    }
    if (algumForaPara) foraPara++;
  });

  const porMunicipio = Object.values(porMun)
    .map((m) => ({
      ...m,
      campi: Object.entries(m.campi).map(([campus, n]) => ({ campus, n }))
        .sort((x, y) => y.n - x.n || x.campus.localeCompare(y.campus, 'pt-BR')),
    }))
    .sort((x, y) => y.total - x.total || x.municipio.localeCompare(y.municipio, 'pt-BR'));

  const porCampusLista = Object.values(porCampus)
    .map((p) => ({
      campus: p.campus, total: p.total, foraSede: p.foraSede, foraSedeSocial: p.foraSedeSocial,
      pct: p.total ? p.foraSede / p.total : 0, municipios: p.municipios.size,
    }))
    .sort((x, y) => y.pct - x.pct || y.total - x.total || x.campus.localeCompare(y.campus, 'pt-BR'));

  const alem = porMunicipio.filter((m) => m.ri && !m.sede);
  return {
    total: acoes.length,
    municipios: municipios.size,
    munPara: munPara.size,
    ris: ris.size,
    foraSede,
    foraSedeSocial,
    munAlemSedes: alem.length,
    recorrentes: alem.filter((m) => m.total >= 3).length,
    foraPara,
    semMunicipio,
    porMunicipio,
    porCampus: porCampusLista,
    campusMaisSai: porCampusLista.find((p) => p.total > 0) || null,
  };
}

if (typeof module !== 'undefined') module.exports = { calcularTerritorio };
