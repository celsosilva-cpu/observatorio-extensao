// Qualidade dos dados — as medidas que a página qualidade.html mostra.
//
// Tudo aqui é VERIFICAÇÃO (Kahn et al., 2016): contas feitas sobre o próprio
// dados.json, sem referência de fora. A VALIDAÇÃO — gente conferindo contra a
// tela do SIGAA — vem de qualidade.json, que só existe depois de uma rodada
// da conferência por amostra (scripts/validacao-*.js).
//
// Cada medida é uma razão simples, certos ÷ avaliados (Pipino, Lee e Wang,
// 2002), e fica separada das outras. Não há nota única, de propósito.
//
// Função pura: serve à página e ao teste (tests/qualidade.test.js).
(function (raiz) {
  var PREFIXO = { 'PROGRAMA': 'PG', 'PROJETO': 'PJ', 'CURSO': 'CR', 'EVENTO': 'EV', 'PRESTAÇÃO DE SERVIÇOS': 'PS' };
  var FORMATO = /^[A-Z]{2}\d{3,4}-\d{4}$/;

  function razao(certos, avaliados) {
    return { certos: certos, avaliados: avaliados, taxa: avaliados ? certos / avaliados : null };
  }
  function contar(lista, f) { var n = 0; lista.forEach(function (a) { if (f(a)) n++; }); return n; }

  function calcularQualidade(dados) {
    var acoes = (dados && dados.acoes) || [];
    var n = acoes.length;

    // 01 · Completude da população: todas as ações do SIGAA estão aqui?
    var anos = (dados.anos || []).map(function (ano) {
      var c = (dados.cobertura || {})[ano] || { coletadas: 0, descoberto: 0 };
      var p = (dados.coberturaProducao || {})[ano] || { coletadas: 0, descoberto: 0 };
      var r = (dados.retiradas || {})[ano] || { total: 0, porSituacao: {} };
      return {
        ano: ano,
        parcial: ano === dados.anoParcial,
        acoes: razao(c.coletadas, c.descoberto),
        producao: razao(p.coletadas, p.descoberto),
        retiradas: r.total || 0,
        retiradasPorSituacao: r.porSituacao || {},
        aguardandoNumero: (dados.aguardandoNumero || {})[ano] || 0
      };
    });

    // 02 · Preenchimento: cada campo tem valor?
    var comCarga = acoes.filter(function (a) { return a.tipo === 'CURSO' || a.tipo === 'EVENTO'; });
    var campos = [
      { campo: 'Título', m: razao(contar(acoes, function (a) { return !!a.tit; }), n) },
      { campo: 'Coordenação', m: razao(contar(acoes, function (a) { return !!a.coord; }), n) },
      { campo: 'Área temática', m: razao(contar(acoes, function (a) { return !!a.area; }), n) },
      { campo: 'Campus', m: razao(contar(acoes, function (a) { return !!a.campus; }), n) },
      { campo: 'ODS', m: razao(contar(acoes, function (a) { return a.ods && a.ods.length > 0; }), n) },
      { campo: 'Município de realização', m: razao(contar(acoes, function (a) { return a.mun && a.mun.length > 0; }), n) },
      { campo: 'Mês de início', m: razao(contar(acoes, function (a) { return a.mes != null; }), n) },
      { campo: 'Carga horária', nota: 'só cursos e eventos: as outras modalidades não têm o campo no SIGAA',
        m: razao(contar(comCarga, function (a) { return a.ch > 0; }), comCarga.length) }
    ];

    // 03 · Conformidade e plausibilidade: o valor faz sentido?
    // As categorias são as de Kahn et al. (2016): conformidade (de valor,
    // relacional, computacional) e plausibilidade (de unicidade, atemporal,
    // temporal). Nenhuma regra daqui é temporal: o painel não guarda datas.
    var vistos = {}, repetidos = 0;
    acoes.forEach(function (a) { if (vistos[a.cod]) repetidos++; vistos[a.cod] = true; });
    var regras = [
      { categoria: 'conformidade de valor', regra: 'O código tem o formato do SIGAA', exemplo: 'duas letras, número, hífen e ano: EV231-2024',
        m: razao(contar(acoes, function (a) { return FORMATO.test(a.cod || ''); }), n) },
      { categoria: 'plausibilidade de unicidade', regra: 'Nenhum código aparece duas vezes', exemplo: 'cada ação é contada uma vez só',
        m: razao(n - repetidos, n) },
      { categoria: 'plausibilidade atemporal', regra: 'O ano do código é o ano em que a ação está contada', exemplo: 'EV231-2024 está em 2024',
        m: razao(contar(acoes, function (a) { return String(a.cod || '').slice(-4) === String(a.ano); }), n) },
      { categoria: 'plausibilidade atemporal', regra: 'As letras do código batem com a modalidade', exemplo: 'EV é evento, CR é curso, PJ é projeto',
        m: razao(contar(acoes, function (a) { return PREFIXO[a.tipo] && String(a.cod || '').indexOf(PREFIXO[a.tipo]) === 0; }), n) },
      { categoria: 'conformidade computacional', regra: 'A soma dos participantes por categoria dá o total', exemplo: 'externos + docentes + discentes + técnicos = total',
        m: (function () {
          var com = acoes.filter(function (a) { return a.partTotal != null; });
          return razao(contar(com, function (a) { return (a.partExt || 0) + (a.partDoc || 0) + (a.partDis || 0) + (a.partServ || 0) === a.partTotal; }), com.length);
        })() },
      { categoria: 'plausibilidade atemporal', regra: 'Nenhuma carga horária é negativa', exemplo: 'número de horas é zero ou mais',
        m: razao(contar(acoes, function (a) { return a.ch == null || a.ch >= 0; }), n) }
    ];

    // 04 · Integridade referencial (conformidade relacional, em Kahn et al.):
    // todo vínculo entre registros aponta para um registro que existe aqui?
    var nPublicos = (dados.publicos || []).length;
    var existentes = {};
    acoes.concat(dados.producao || []).forEach(function (a) { existentes[a.cod] = true; });
    var pubTot = 0, pubOk = 0, vincTot = 0, vincOk = 0;
    acoes.forEach(function (a) {
      (a.pubs || []).forEach(function (i) { pubTot++; if (typeof i === 'number' && i >= 0 && i < nPublicos) pubOk++; });
      (a.vinc || []).forEach(function (c) { vincTot++; if (existentes[c]) vincOk++; });
    });
    var integridade = {
      m: razao(pubOk + vincOk, pubTot + vincTot),
      partes: [
        { vinculo: 'Ação → público-alvo', m: razao(pubOk, pubTot) },
        { vinculo: 'Programa → ação vinculada', nota: 'o que falta aponta para ação fora do recorte publicado', m: razao(vincOk, vincTot) }
      ]
    };

    return { total: n, atualizado: dados.atualizado, anos: anos, campos: campos, regras: regras, integridade: integridade };
  }

  var api = { calcularQualidade: calcularQualidade };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Qualidade = api;
})(typeof window !== 'undefined' ? window : this);
