// Cálculo de perfil e alcance da página "Perfil e Alcance da Extensão"
// (site/observatorio/publicos.html). Função PURA: recebe as ações já filtradas
// (formato do dados.json) e a legenda de públicos, devolve números. Não toca no
// DOM — testável em Node (tests/publico.test.js).
//
// Os três registros de pessoas do SIGAA, que esta função mantém SEPARADOS
// (docs/conceitos-observatorio.md e docs/analise-publicos-alcance.md):
//   part*  = lista de participantes (certificação), verificada por CPF   → part
//   mem*   = equipe cadastrada na ação, rótulo do próprio SIGAA   → mem
//   pubs   = público-alvo DECLARADO no cadastro (texto livre)     → publicos
//
// Definições:
//   ação com lista de participantes = partTotal > 0
//   ação efetiva                    = ação com lista de participantes e ≥ 1 externo
//   ano classificado                = ≥ 1 ação do conjunto tem lista de participantes.
//                                     Ano NÃO classificado não significa zero
//                                     participantes: significa que a classificação
//                                     por CPF ainda não rodou.
// Mediana padrão: com quantidade par de valores, média dos dois centrais.
// Conjunto vazio → 0 (e não NaN, que quebraria a formatação da página).
function mediana(valores) {
  if (!valores.length) return 0;
  const s = [...valores].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// { TODAS:[…], CURSO:[…] } → { TODAS: mediana, CURSO: mediana, … }
function medianas(listas) {
  const out = {};
  Object.keys(listas).forEach((k) => { out[k] = mediana(listas[k]); });
  return out;
}

// As CINCO modalidades de ação de extensão. Produto saiu em 07/11/2026: não é
// ação (FORPROEX 2007; art. 8º da Res. CNE/CES 7/2018) e o gerador já o separa
// em `DADOS.producao`, então nem chega aqui. Ver src/historico/tipos-acao.js.
const MODALIDADES_ACAO = ['PROGRAMA', 'PROJETO', 'EVENTO', 'CURSO', 'PRESTAÇÃO DE SERVIÇOS'];

function calcularPublico(acoes, publicos) {
  const LEGENDA = publicos || [];
  const num = (v) => Number(v) || 0;
  const zero = () => ({ ext: 0, doc: 0, dis: 0, serv: 0, total: 0 });
  const somar = (alvo, v) => {
    alvo.ext += v.ext; alvo.doc += v.doc; alvo.dis += v.dis;
    alvo.serv += v.serv; alvo.total += v.total;
  };

  const part = zero(), mem = zero();
  const porTipo = {};
  MODALIDADES_ACAO.forEach((t) => { porTipo[t] = { n: 0, part: zero(), mem: zero(), comLista: 0 }; });
  let comLista = 0, efetivas = 0;
  // Baldes derivados de MODALIDADES_ACAO: acrescentar uma modalidade na lista acima basta.
  const listasPart = { TODAS: [] };
  const listasMem = { TODAS: [] };
  MODALIDADES_ACAO.forEach((t) => { listasPart[t] = []; listasMem[t] = []; });
  const porPublico = {};
  const etiquetas = {};
  let acoesComPublico = 0;
  // COMUNIDADE EXTERNA (16/11/2026, docs/proposta-pagina-publicos.md): o art. 7º
  // da Res. CNE/CES 7/2018 define extensão como intervenção que "envolva
  // diretamente as comunidades externas". Três degraus, que não se somam:
  //   pretendido  = declara ao menos um público do eixo Social
  //   comprovado  = alguém de fora na lista de participantes OU na equipe
  //   declarado   = "Público Real Atingido" informado na tela da ação
  // "Sem sinal" = pretende atender gente de fora e o registro não mostra nada.
  // Não prova ausência (feira e campanha não têm lista): mede o registro.
  const com = {
    declaram: 0, comprovada: 0, soDeclarada: 0, semSinal: 0,
    acoesExtLista: 0, acoesExtEquipe: 0,
    real: { soma: 0, n: 0, valores: [] },
    porTipo: Object.fromEntries(MODALIDADES_ACAO.map((k) => [k, { declaram: 0, sinal: 0 }])),
    porPublico: {},
  };

  acoes.forEach((a) => {
    const t = porTipo[a.tipo] ? a.tipo : null;
    if (t) porTipo[t].n++;

    const p = { ext: num(a.partExt), doc: num(a.partDoc), dis: num(a.partDis), serv: num(a.partServ) };
    p.total = p.ext + p.doc + p.dis + p.serv;
    const m = { ext: num(a.memExt), doc: num(a.memDoc), dis: num(a.memDis), serv: num(a.memServ) };
    m.total = m.ext + m.doc + m.dis + m.serv;

    somar(part, p); somar(mem, m);
    if (t) { somar(porTipo[t].part, p); somar(porTipo[t].mem, m); }

    if (p.total > 0) {
      comLista++;
      if (t) porTipo[t].comLista++;
      if (p.ext > 0) efetivas++;
      listasPart.TODAS.push(p.total);
      if (t) listasPart[t].push(p.total);
    }
    if (m.total > 0) {
      listasMem.TODAS.push(m.total);
      if (t) listasMem[t].push(m.total);
    }

    // Público-alvo DECLARADO: conta AÇÕES, não pessoas. Uma ação pode declarar
    // vários públicos (multi-rótulo), por isso a soma das etiquetas > nº de ações.
    const declarados = (a.pubs || []).map((i) => LEGENDA[i]).filter(Boolean);
    if (declarados.length) acoesComPublico++;
    declarados.forEach((def) => {
      etiquetas[def.eixo] = (etiquetas[def.eixo] || 0) + 1;
      const pp = porPublico[def.nome] || (porPublico[def.nome] = Object.assign(
        { nome: def.nome, eixo: def.eixo, acoes: 0 },
        Object.fromEntries(MODALIDADES_ACAO.map((k) => [k, 0])),
      ));
      pp.acoes++;
      if (t) pp[t]++;
    });

    // comunidade externa
    const extLista = p.ext > 0, extEquipe = m.ext > 0;
    const real = a.tela && Number(a.tela.real) > 0 ? Number(a.tela.real) : 0;
    if (extLista) com.acoesExtLista++;
    if (extEquipe) com.acoesExtEquipe++;
    if (real) { com.real.soma += real; com.real.n++; com.real.valores.push(real); }
    const sociais = declarados.filter((def) => def.eixo === 'Social');
    if (sociais.length) {
      const comprovada = extLista || extEquipe, sinal = comprovada || real > 0;
      com.declaram++;
      if (comprovada) com.comprovada++;
      else if (real) com.soDeclarada++;
      else com.semSinal++;
      if (t) { com.porTipo[t].declaram++; if (sinal) com.porTipo[t].sinal++; }
      sociais.forEach((def) => {
        const q = com.porPublico[def.nome] || (com.porPublico[def.nome] = { nome: def.nome, declaram: 0, sinal: 0 });
        q.declaram++; if (sinal) q.sinal++;
      });
    }
  });
  com.real.mediana = mediana(com.real.valores);
  delete com.real.valores;
  com.sinal = com.comprovada + com.soDeclarada;
  com.porPublico = Object.values(com.porPublico).sort((x, y) => y.declaram - x.declaram || x.nome.localeCompare(y.nome, 'pt-BR'));

  return {
    total: acoes.length,
    porTipo,
    part,
    mem,
    comLista,
    anoClassificado: comLista > 0,
    efetivas: { n: efetivas, de: comLista },
    medPart: medianas(listasPart),
    medMem: medianas(listasMem),
    publicos: Object.values(porPublico)
      .sort((x, y) => y.acoes - x.acoes || x.nome.localeCompare(y.nome, 'pt-BR')),
    acoesComPublico,
    etiquetas,
    comunidade: com,
  };
}

if (typeof module !== 'undefined') module.exports = { calcularPublico, MODALIDADES_ACAO };
