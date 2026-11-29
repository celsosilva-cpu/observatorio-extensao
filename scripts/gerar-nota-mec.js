#!/usr/bin/env node
/**
 * Relatório Técnico ao Pró-Reitor de Extensão — Chamada Institucional SESu/MEC
 * de Inserção Curricular da Extensão.
 *
 * Gera uma página HTML AUTOCONTIDA (sem CDN, sem JavaScript no navegador) e,
 * opcionalmente, o PDF correspondente. É um documento formal endereçado, em
 * resposta à solicitação da Pró-Reitoria, com a posição da nossa divisão
 * (Cursos, Eventos e Produtos) sobre o Plano de Trabalho institucional.
 *
 * Diferença para scripts/gerar-relatorio-periodo.js: aquele é um relatório de
 * atividade por intervalo de meses e lê o Supabase; este recorta o
 * ANO-CALENDÁRIO 2025 e lê apenas os JSONs estáticos do Observatório — roda com
 * o banco hibernando, e só precisa do banco para as linhas de pessoas.
 *
 * Uso:
 *   node scripts/gerar-nota-mec.js                      # só dados offline
 *   node scripts/gerar-nota-mec.js --com-banco          # consulta o Supabase
 *   node scripts/gerar-nota-mec.js --com-banco --pdf    # + gera o PDF
 */
const fs = require('fs');
const path = require('path');
const { curriculo10 } = require('../src/historico/matrizes-extensao');
const { ODS_NOME, fmt, pct, esc } = require('./gerar-relatorio-periodo');
// Mesma tabela município→Região de Integração usada pelo Observatório.
const { MUN_RI, MUN_CANON } = require('../site/observatorio/regioes');

// ── Parâmetros da Chamada (Ofício Circular nº 44/2026 e Anexo III) ────────────
const ANO = 2025;
const VALOR_UFRA = 690041.30;
const NOSSOS_TIPOS = ['CURSO', 'EVENTO', 'PRODUTO'];

const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ROTULO_TIPO = { CURSO: 'Cursos', EVENTO: 'Eventos', PRODUTO: 'Produtos' };

const DESTINATARIO = {
  nome: 'Prof. Dr. Marílio Salgado Nogueira',
  cargo: 'Pró-Reitor de Extensão — UFRA',
};
const SIGNATARIO = {
  nome: 'Celso Cardoso Silva',
  unidade: 'Divisão de Esporte, Evento e Cultura — DEC/PROEX/UFRA',
  local: 'Belém (PA)',
};
const SOLICITACAO = '24 de julho de 2026';

// A fonte declarada é o SIGAA. O Observatório de Extensão ainda está em
// construção e não foi publicado, então não pode ser citado como fonte oficial
// — é apenas a ferramenta interna que extrai e consolida os dados do SIGAA.
const FONTE = 'Módulo de Extensão do SIGAA';

function moeda(n) {
  const [i, d] = Number(n).toFixed(2).split('.');
  return `R$ ${fmt(i)},${d}`;
}
function ordenarDesc(mapa) {
  return Object.entries(mapa).sort((a, b) => b[1] - a[1]);
}
function contar(lista, chave) {
  const m = {};
  for (const x of lista) { const k = chave(x); if (k != null && k !== '') m[k] = (m[k] || 0) + 1; }
  return m;
}
// Em dados.json o ODS vem como rótulo completo ("4 - Educação de Qualidade").
// Mesmo tratamento de gerar-relatorio-periodo.js: pega o número e valida a faixa.
function odsNum(rotulo) {
  const n = parseInt(rotulo, 10);
  return n >= 1 && n <= 17 ? n : null;
}

// ── Agregação: só o ano-calendário 2025, só a partir dos JSONs estáticos ──────
function agregar() {
  const base = path.join(__dirname, '..', 'site', 'observatorio');
  const dados = JSON.parse(fs.readFileSync(path.join(base, 'dados.json'), 'utf8'));
  const curr = JSON.parse(fs.readFileSync(path.join(base, 'curricularizacao.json'), 'utf8'));

  const acoes = dados.acoes.filter(a => Number(a.ano) === ANO);
  const acoesCurr = curr.acoes.filter(a => Number(a.ano) === ANO);
  if (!acoes.length) throw new Error(`dados.json não tem ações de ${ANO}.`);

  const porTipo = contar(acoes, a => a.tipo);
  const porArea = ordenarDesc(contar(acoes, a => a.area || 'Não informada'));
  const porCampus = ordenarDesc(contar(acoes, a => a.campus || 'Não informado'));

  const municipios = new Set();
  const ods = new Set();
  const meses = Array(12).fill(0);
  let publico = 0, discentes = 0;
  for (const a of acoes) {
    (a.mun || []).forEach(m => municipios.add(m));
    (a.ods || []).forEach(o => { const n = odsNum(o); if (n) ods.add(n); });
    if (Number.isInteger(a.mes) && a.mes >= 0 && a.mes < 12) meses[a.mes]++;
    publico += Number(a.pub) || 0;
    discentes += Number(a.disc) || 0;
  }

  // Ações por Região de Integração (SEPLAN-PA, 12 RIs) — mesma regra do Observatório:
  // distritos de Belém contam como a capital e cada ação conta uma vez por RI que toca.
  // Municípios de fora do Pará (erros de cadastro) não entram.
  const porRI = {};
  const munParaSet = new Set();
  for (const a of acoes) {
    const ris = new Set();
    (a.mun || []).forEach(m => {
      const c = MUN_CANON[m] || m;
      const ri = MUN_RI[c];
      if (ri) { munParaSet.add(c); ris.add(ri); }
    });
    ris.forEach(ri => { porRI[ri] = (porRI[ri] || 0) + 1; });
  }
  const municipiosPara = munParaSet.size;

  // Território de 2026 (ano em curso — recorte parcial) como referência para a meta
  // de "comunidades/territórios atendidos" do Quadro 5.1.
  const munPara2026 = new Set();
  const ri2026 = new Set();
  for (const a of dados.acoes.filter(x => Number(x.ano) === 2026)) {
    (a.mun || []).forEach(m => {
      const c = MUN_CANON[m] || m;
      const ri = MUN_RI[c];
      if (ri) { munPara2026.add(c); ri2026.add(ri); }
    });
  }

  // Carga horária e curricularização vêm do curricularizacao.json (tem `ch` e `ac`).
  const chPorTipo = {};
  let ch = 0, ace = 0, chAce = 0, semCampoAc = 0;
  for (const a of acoesCurr) {
    const h = Number(a.ch) || 0;
    ch += h;
    chPorTipo[a.tipo] = (chPorTipo[a.tipo] || 0) + h;
    if (a.ac === true) { ace++; chAce += h; }
    if (a.ac == null) semCampoAc++;
  }

  const cob = dados.cobertura && dados.cobertura[ANO];
  const odsRank = acoes
    .reduce((m, a) => { (a.ods || []).forEach(o => { const n = odsNum(o); if (n) m[n] = (m[n] || 0) + 1; }); return m; }, {});
  const odsOrdenado = Object.entries(odsRank)
    .map(([n, v]) => [Number(n), v])
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  return {
    total: acoes.length,
    porTipo, chPorTipo, porArea, porCampus, odsRank: odsOrdenado, meses,
    cursos: porTipo.CURSO || 0,
    eventos: porTipo.EVENTO || 0,
    produtos: porTipo.PRODUTO || 0,
    publico, discentes,
    municipios: municipios.size,
    municipiosPara,
    municipiosPara2026: munPara2026.size,
    riAtivas2026: ri2026.size,
    porRI,
    riAtivas: Object.keys(porRI).length,
    odsCount: ods.size,
    campi: new Set(acoes.map(a => a.campus).filter(Boolean)).size,
    ch, ace, chAce, semCampoAc,
    acePct: pct(ace, acoesCurr.length),
    cobertura: cob || null,
    vinculosCurso: (curr.cursos || []).filter(c => Number(c.ano) === ANO),
    matrizes: curriculo10(),
    atualizado: dados.atualizado || dados.geradoEm,
  };
}

// ── Complemento opcional: as linhas de "pessoas" exigem o banco ──────────────
// bi_acoes guarda CONTAGENS por ação, então somar equipe/público dá PARTICIPAÇÕES,
// com repetição. A única exceção é a coordenação, que traz o NOME: dá para contar
// pessoas distintas e, cruzando com as bases de servidores, separar docente de TAE.
function normNome(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Mesma lógica de cabeçalho de src/historico/participantes/leitor-bases.js, mas
// lendo a coluna NOME (aquele módulo só extrai CPF).
function lerNomesPlanilha(caminho) {
  const XLSX = require('xlsx');
  const wb = XLSX.readFile(caminho);
  const matriz = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const set = new Set();
  let col = -1, inicio = -1;
  for (let i = 0; i < matriz.length; i++) {
    const idx = (matriz[i] || []).findIndex(c => /^nome$/i.test(String(c).trim()));
    if (idx >= 0) { col = idx; inicio = i + 1; break; }
  }
  if (col < 0) return set;
  for (let i = inicio; i < matriz.length; i++) {
    const v = normNome((matriz[i] || [])[col]);
    if (v) set.add(v);
  }
  return set;
}

// As bases de servidores ficam em data-privado/ (git-ignored) com os nomes que o
// SIGAA exporta. Ausentes, a classificação é pulada — o total de coordenadores
// distintos continua valendo.
function lerBasesServidores() {
  const dir = path.join(__dirname, '..', 'data-privado');
  if (!fs.existsSync(dir)) return null;
  const achar = re => {
    const f = fs.readdirSync(dir).find(x => /\.(xlsx|xls|csv)$/i.test(x) && re.test(x));
    return f ? path.join(dir, f) : null;
  };
  const d = achar(/docente/i), t = achar(/tae|tecnico|técnico/i);
  if (!d || !t) return null;
  return { docentes: lerNomesPlanilha(d), taes: lerNomesPlanilha(t) };
}

async function agregarPessoas() {
  require('dotenv').config();
  const { supa, buscarTudo } = require('./gerar-dados-observatorio');
  const linhas = await buscarTudo(
    supa(),
    'bi_acoes',
    'tipo, ano, coordenacao, membros_docente, membros_discente, membros_servidor, membros_externo, publico_docente, publico_discente, publico_servidor, publico_externo'
  );
  const n = v => Number(v) || 0;
  const alvo = linhas.filter(l => Number(l.ano) === ANO && NOSSOS_TIPOS.includes(l.tipo));
  const soma = k => alvo.reduce((s, l) => s + n(l[k]), 0);

  // Coordenação: nome por ação → pessoas distintas.
  const porCoord = {};
  for (const l of alvo) {
    const k = normNome(l.coordenacao);
    if (k) porCoord[k] = (porCoord[k] || 0) + 1;
  }
  const nomes = Object.keys(porCoord);

  let classif = null;
  const bases = lerBasesServidores();
  if (bases) {
    classif = { docentes: 0, taes: 0, naoEncontrados: 0, acoesDocentes: 0, acoesTaes: 0, acoesNao: 0 };
    for (const nome of nomes) {
      if (bases.docentes.has(nome)) { classif.docentes++; classif.acoesDocentes += porCoord[nome]; }
      else if (bases.taes.has(nome)) { classif.taes++; classif.acoesTaes += porCoord[nome]; }
      else { classif.naoEncontrados++; classif.acoesNao += porCoord[nome]; }
    }
    classif.baseDocentes = bases.docentes.size;
    classif.baseTaes = bases.taes.size;
  }

  return {
    acoes: alvo.length,
    acoesComCoord: alvo.filter(l => normNome(l.coordenacao)).length,
    coordenadores: nomes.length,
    classif,
    equipeDocente: soma('membros_docente'),
    equipeDiscente: soma('membros_discente'),
    equipeServidor: soma('membros_servidor'),
    equipeExterno: soma('membros_externo'),
    publicoDocente: soma('publico_docente'),
    publicoDiscente: soma('publico_discente'),
    publicoServidor: soma('publico_servidor'),
    publicoExterno: soma('publico_externo'),
  };
}

// ── Render ───────────────────────────────────────────────────────────────────
function barras(rows, total) {
  if (!rows.length) return '<p class="vazio">Sem dados.</p>';
  const max = Math.max(...rows.map(r => r.valor)) || 1;
  const ref = total || rows.reduce((s, r) => s + r.valor, 0);
  return '<div class="bars">' + rows.map(r => {
    const w = Math.max(2, Math.round((r.valor / max) * 100));
    return `<div class="lab">${esc(r.label)}</div>` +
      `<div class="track"><div class="fill" style="width:${w}%"></div></div>` +
      `<div class="val">${fmt(r.valor)}<span class="bp">${pct(r.valor, ref)}%</span></div>`;
  }).join('') + '</div>';
}
function tile(v, l, sub, hero) {
  return `<div class="tile${hero ? ' hero' : ''}"><div class="tv">${v}</div><div class="tl">${esc(l)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;
}
const PILL = {
  ok:   '<span class="pill ok">Nosso · pronto</span>',
  out:  '<span class="pill out">Outra área</span>',
  warn: '<span class="pill warn">Pendente</span>',
};

// Mapa por Região de Integração — reproduz o choropleth do Observatório: mesma
// geometria das 12 RIs (site/observatorio/mapa-ri.js, dissolvida do IBGE) e a mesma
// escala LOGARÍTMICA de verde (a capital concentra volume; o log dá cor às RIs de
// menor volume). Recebe o `porRI` do recorte. Sem o arquivo, o bloco é omitido.
function geoColorRI(v, max) {
  if (!v || !max) return '#EAF1ED';
  const r = Math.log(v + 1) / Math.log(max + 1);
  if (r >= .92) return '#0F4E2F';
  if (r >= .78) return '#1C7346';
  if (r >= .62) return '#2A8A5C';
  if (r >= .46) return '#46A472';
  if (r >= .28) return '#74BE96';
  return '#A9D4BC';
}
function renderMapaRI(porRI) {
  let MAPA;
  try { ({ MAPA_RI: MAPA } = require('../site/observatorio/mapa-ri')); } catch { return null; }
  if (!MAPA || !porRI) return null;
  const valores = Object.values(porRI);
  const max = valores.length ? Math.max(...valores) : 0;
  const paths = Object.entries(MAPA.paths)
    .map(([nome, d]) => `<path d="${d}" fill="${geoColorRI(porRI[nome] || 0, max)}" fill-rule="evenodd"/>`)
    .join('');
  const svg = `<svg viewBox="${MAPA.viewBox}" role="img" aria-label="Ações de extensão por Região de Integração do Pará em ${ANO}" preserveAspectRatio="xMidYMid meet" class="paramap">${paths}</svg>`;
  const ranking = Object.entries(porRI).sort((a, b) => b[1] - a[1]);
  return { svg, ranking };
}

function linhaQuadro21(r) {
  return `<tr><td>${r.ind}</td><td class="v">${r.valor}</td><td class="f">${r.fonte}</td><td class="s">${PILL[r.status]}</td></tr>`;
}

function gerarHTML(m, pessoas, meta) {
  // Quadro 2.1 — as 13 linhas do formulário, inclusive as que não são nossas.
  const c = pessoas && pessoas.classif;
  // Docentes: o Anexo III define a linha como "docentes que coordenam ou orientam
  // ações registradas" — ou seja, exatamente os coordenadores distintos.
  const docentesValor = c
    ? `<b>${fmt(c.docentes)}</b> <span class="hint">docentes distintos</span>`
    : (pessoas ? `<b>${fmt(pessoas.coordenadores)}</b> <span class="hint">coordenadores distintos</span>` : '<em>a confirmar</em>');
  const docentesFonte = c
    ? `Coordenadores distintos das ${fmt(pessoas.acoes)} ações de ${ANO} — campo preenchido em ${fmt(pessoas.acoesComCoord)} delas (${pct(pessoas.acoesComCoord, pessoas.acoes)}%) —, cruzados nome a nome com a base de servidores ativos da UFRA: <b>${fmt(c.docentes)} docentes</b> (${fmt(c.acoesDocentes)} ações) e ${fmt(c.taes)} técnicos administrativos (${fmt(c.acoesTaes)} ações); ${fmt(c.naoEncontrados)} nomes não bateram (${fmt(c.acoesNao)} ações), provavelmente servidores desligados desde a extração da base. O Anexo III define esta linha como “docentes que <b>coordenam ou orientam</b> ações registradas” — é este número, e são pessoas distintas, não participações. Trata-se de um <b>piso auditável</b>: docentes que apenas integram a equipe sem coordenar (${fmt(pessoas.equipeDocente)} participações em ${ANO}) não entram nesta linha, pois a base não guarda seus nomes para eliminar a repetição — o total real de docentes envolvidos é igual ou maior.`
    : `Coordenadores distintos das ações de ${ANO}. Para separar docentes de técnicos é preciso ter as bases de servidores em <code>data-privado/</code>.`;
  const docentesStatus = c ? 'ok' : 'warn';

  const estudantesValor = pessoas
    ? `${fmt(pessoas.equipeDiscente)} <span class="hint">participações</span>`
    : '<em>a confirmar</em>';
  const estudantesFonte = pessoas
    ? `Participações de discentes na <b>equipe executora</b> das ações de ${ANO} — que é o que o Anexo III pede (bolsistas + voluntários). <b>Não é o nº de estudantes distintos</b>: a mesma pessoa é contada em cada ação de que participou, e a base não guarda os nomes. Recomenda-se não utilizar o público atendido (${fmt(m.publico)}) para esta linha — ver item 5.`
    : 'Requer consulta ao banco.';
  const quadro21 = [
    { ind: 'Nº total de cursos de graduação (presenciais + EaD)', valor: '<em>a obter</em>',
      fonte: 'Cadastro e-MEC / relação institucional de cursos ativos.', status: 'out' },
    { ind: 'Nº de cursos que já atingiram 10% de extensão no currículo', valor: '<em>a obter</em>',
      fonte: `Depende dos PPCs vigentes, cuja carga horária de extensão por componente não é exposta pelo SIGAA. Registre-se que o Anexo III exige contar apenas os cursos <b>em plena implementação</b>, e não os que apenas reformularam o PPC.`, status: 'out' },
    { ind: 'Percentual médio de inserção curricular da extensão (%)', valor: '<em>a obter</em>',
      fonte: 'Cálculo do Anexo III: soma dos % de extensão de todos os cursos ÷ nº total de cursos.', status: 'out' },
    { ind: 'Nº de programas de Extensão registrados e ativos', valor: '<em>a obter</em>',
      fonte: 'Modalidade fora do escopo desta Divisão e não abrangida pela extração realizada, restrita a cursos, eventos e produtos.', status: 'out' },
    { ind: 'Nº de projetos de Extensão registrados e ativos', valor: '<em>a obter</em>',
      fonte: 'Idem — modalidade fora do nosso escopo.', status: 'out' },
    { ind: `<b>Nº de cursos de Extensão ofertados no último ano</b>`, valor: `<b>${fmt(m.cursos)}</b>`,
      fonte: `Módulo de Extensão do SIGAA, ano-calendário ${ANO}, cobertura ${m.cobertura ? pct(m.cobertura.coletadas, m.cobertura.descoberto) : '—'}% da listagem do SIGAA. Carga horária ofertada: ${fmt(m.chPorTipo.CURSO || 0)} h.`, status: 'ok' },
    { ind: `<b>Nº de eventos de Extensão realizados no último ano</b>`, valor: `<b>${fmt(m.eventos)}</b>`,
      fonte: `Módulo de Extensão do SIGAA, ano-calendário ${ANO}, mesma base e cobertura. Carga horária: ${fmt(m.chPorTipo.EVENTO || 0)} h.`, status: 'ok' },
    { ind: 'Nº de prestação de serviços de Extensão no último ano', valor: '<em>a obter</em>',
      fonte: 'Modalidade fora do nosso escopo e não coletada.', status: 'out' },
    { ind: 'Nº total de docentes envolvidos em atividades de Extensão', valor: docentesValor,
      fonte: docentesFonte, status: docentesStatus },
    { ind: 'Nº total de estudantes de graduação participando (bolsistas + voluntários)', valor: estudantesValor,
      fonte: estudantesFonte, status: 'warn' },
    { ind: 'Nº de bolsas de Extensão vigentes (todas as fontes)', valor: '<em>a obter</em>',
      fonte: 'Fora do escopo desta Divisão.', status: 'out' },
    { ind: 'A instituição possui sistema informatizado de registro?', valor: '<b>Sim</b> — SIGAA, módulo Extensão',
      fonte: `Já preenchido no rascunho. O registro de todas as ações desta Divisão é feito integralmente no módulo, o que permitiu a extração e a conferência de ${m.cobertura ? `${fmt(m.cobertura.coletadas)} das ${fmt(m.cobertura.descoberto)}` : ''} ações de ${ANO}.`, status: 'ok' },
    { ind: 'Possui Resolução interna de inserção curricular aprovada pelo Conselho Superior?', valor: '<b>Sim</b> — Res. nº 725, de 21/12/2022',
      fonte: 'Já preenchido no rascunho.', status: 'ok' },
  ].map(linhaQuadro21).join('');

  const tipoRows = NOSSOS_TIPOS.filter(t => m.porTipo[t]).map(t => ({ label: ROTULO_TIPO[t], valor: m.porTipo[t] }));
  const campusRows = m.porCampus.map(([label, valor]) => ({ label, valor }));

  const cobTxt = m.cobertura
    ? `${pct(m.cobertura.coletadas, m.cobertura.descoberto)}% (${fmt(m.cobertura.coletadas)}/${fmt(m.cobertura.descoberto)} ações)`
    : '—';

  const mapaRI = renderMapaRI(m.porRI);
  const mapaBloco = mapaRI ? `
    <div class="mapa">
      <div class="mapa-head">
        <div class="desc" style="margin:0;">Ações por Região de Integração</div>
        <div class="geo-legend"><span>Menos</span><i class="lg-bar"></i><span>Mais</span></div>
      </div>
      <div class="mapa-grid">
        <div class="mapa-svg">${mapaRI.svg}</div>
        <div class="geo-rank">${mapaRI.ranking.map(([nome, v], i) =>
          `<div class="gr"><span class="rk">${i + 1}</span><span class="nm">${esc(nome)}</span><span class="vl">${fmt(v)}</span></div>`).join('')}</div>
      </div>
      <div class="cap"><b>${m.riAtivas}</b> das 12 Regiões de Integração do Pará com ao menos uma ação em ${ANO}, distribuídas em <b>${fmt(m.municipiosPara)}</b> municípios paraenses. Cada ação é contada uma vez por região que atinge; os distritos de Belém (Mosqueiro, Outeiro) integram a capital.</div>
    </div>` : '';

  // Subsídio à meta de "comunidades/territórios atendidos" (Quadro 5.1).
  const proFloor = Math.round(5 * VALOR_UFRA / 1e6);   // faixa Anexo III (5/milhão) pró-rata UFRA
  const proTop = Math.round(20 * VALOR_UFRA / 1e6);    // faixa Anexo III (20/milhão) pró-rata UFRA
  const metaBaixa = Math.max(1, Math.round(m.municipiosPara2026 / 2)); // metade do alcance parcial de 2026
  const subsidioTerritorio = `
    <div class="subsidio">
      <h4>Subsídio à meta — “Comunidades/territórios atendidos” (Quadro 5.1)</h4>
      <p>Alcance realizado: <b>${fmt(m.municipiosPara2026)} municípios do Pará em 2026</b> (jan–mai, ano em curso) e <b>${fmt(m.municipiosPara)} em ${ANO}</b> (ano cheio). Como a meta se refere aos territórios atendidos <b>com o recurso</b> — e a execução se estende até 2027 (empenho até dez/2026) —, sugere-se meta de referência entre <b>${metaBaixa} e ${proTop}</b> municípios/territórios, na prática algo em torno de <b>10 a 12</b>, compatível com o parâmetro do Anexo III (pró-rata UFRA: ${proFloor}–${proTop} comunidades). Registre-se que os ${fmt(m.municipiosPara2026)} de 2026 já correspondem a cerca de meio ano de atividade. A definição final da meta é institucional.</p>
    </div>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Nota Técnica · Chamada SESu/MEC de Inserção Curricular da Extensão</title>
<style>
  :root{
    --green-900:#0C3B24;--green-800:#0F4E2F;--green-700:#15683E;--green-600:#1B7A48;
    --green-500:#22965A;--green-300:#7CC59C;--green-100:#E2F1E8;--green-50:#F0F8F3;
    --ink:#16201C;--slate:#566761;--muted:#8B9A93;--line:#E7ECEA;--card:#FFFFFF;--bg:#EEF2F0;
    --amber-bg:#FBF6EC;--amber-line:#EBDFC4;--amber-ink:#8A6A1E;
    --red-bg:#FCF0EE;--red-line:#EBD3CE;--red-ink:#96412F;
  }
  *{box-sizing:border-box;margin:0;padding:0;}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg);line-height:1.45;-webkit-font-smoothing:antialiased;}
  .num,.tv,.val,.n,.cv{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;}
  .page{max-width:860px;margin:0 auto;padding:34px 30px 60px;background:#fff;}
  code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;background:var(--green-50);padding:1px 4px;border-radius:4px;}

  header.rep{border-bottom:3px solid var(--green-700);padding-bottom:16px;margin-bottom:22px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;}
  header.rep .bar{width:6px;align-self:stretch;border-radius:4px;background:linear-gradient(180deg,var(--green-600),var(--green-800));}
  header.rep h1{font-size:22px;color:var(--green-900);letter-spacing:-.3px;line-height:1.15;}
  header.rep .sub{font-size:13px;color:var(--slate);margin-top:4px;font-weight:500;}
  header.rep .per{font-size:13px;color:var(--green-700);font-weight:700;margin-top:8px;}
  header.rep .meta{font-size:11px;color:var(--muted);text-align:right;white-space:nowrap;}

  .enderec{margin-bottom:14px;break-inside:avoid;}
  .enderec .para{font-size:13px;color:var(--ink);margin-bottom:10px;line-height:1.5;}
  .enderec .ref{font-size:12px;color:var(--slate);line-height:1.5;margin-bottom:4px;padding-left:52px;text-indent:-52px;}
  .enderec .ref span{display:inline-block;width:52px;text-indent:0;font-weight:700;color:var(--green-800);}
  p.abertura{font-size:12.5px;color:var(--ink);line-height:1.6;text-align:justify;margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid var(--line);}

  .assinatura{margin-top:30px;padding-top:8px;text-align:center;break-inside:avoid;}
  .assinatura .fecho{font-size:12.5px;color:var(--ink);margin-bottom:34px;text-align:left;}
  .assinatura .risco{width:290px;margin:0 auto 6px;border-top:1px solid var(--ink);}
  .assinatura .nome{font-size:12.5px;font-weight:700;color:var(--ink);}
  .assinatura .cargo{font-size:11.5px;color:var(--slate);}

  .stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;margin-bottom:8px;}
  .tile{border:1px solid var(--line);border-radius:12px;padding:13px 15px;background:var(--green-50);}
  .tile.hero{background:linear-gradient(150deg,var(--green-700),var(--green-900));border:none;}
  .tile.hero .tv{color:#fff;}.tile.hero .tl{color:rgba(255,255,255,.82);}.tile.hero .ts{color:rgba(255,255,255,.62);}
  .tv{font-size:24px;font-weight:700;color:var(--green-900);letter-spacing:-.5px;line-height:1;}
  .tl{font-size:11.5px;color:var(--slate);font-weight:600;margin-top:5px;}
  .ts{font-size:10.5px;color:var(--muted);margin-top:2px;}

  .section{margin-top:20px;border:1px solid var(--line);border-radius:14px;padding:17px 20px 19px;background:#fff;break-inside:avoid;}
  .section h2{font-size:14px;color:var(--green-900);text-transform:uppercase;letter-spacing:.4px;display:flex;align-items:center;gap:8px;margin-bottom:3px;}
  .section h2::before{content:"";width:10px;height:10px;border-radius:3px;background:var(--green-600);flex:none;}
  .section .desc{font-size:11.5px;color:var(--muted);margin-bottom:14px;}
  .section p.txt{font-size:12.5px;color:var(--slate);margin-bottom:9px;}
  .section p.txt b{color:var(--green-800);}

  .resumo{background:var(--green-50);border:1px solid var(--green-100);border-radius:12px;padding:15px 18px;margin-top:18px;break-inside:avoid;}
  .resumo h3{font-size:12px;text-transform:uppercase;letter-spacing:.4px;color:var(--green-800);margin-bottom:9px;}
  .resumo ol{margin-left:17px;}
  .resumo li{font-size:12.5px;color:var(--ink);margin-bottom:6px;line-height:1.45;}
  .resumo li b{color:var(--green-800);}

  .bars{display:grid;grid-template-columns:minmax(130px,40%) 1fr auto;gap:5px 12px;align-items:center;}
  .bars .lab{font-size:12.5px;color:var(--ink);}
  .bars .track{height:13px;background:var(--green-100);border-radius:8px;overflow:hidden;}
  .bars .fill{height:100%;background:var(--green-600);border-radius:8px;}
  .bars .val{font-size:12.5px;font-weight:700;color:var(--green-800);text-align:right;white-space:nowrap;}
  .bars .bp{font-size:10.5px;color:var(--muted);font-weight:600;margin-left:5px;}
  .vazio{font-size:12px;color:var(--muted);font-style:italic;}

  table.rel{width:100%;border-collapse:collapse;font-size:12px;}
  table.rel th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:var(--muted);border-bottom:1.5px solid var(--line);padding:6px 8px;font-weight:700;}
  table.rel td{padding:7px 8px;border-bottom:1px solid var(--line);color:var(--ink);vertical-align:top;}
  table.rel td.c{color:var(--slate);}
  table.rel td.n,table.rel th.n{text-align:right;font-weight:700;}
  table.rel td.v{font-weight:700;color:var(--green-800);white-space:nowrap;}
  table.rel td.f{font-size:11px;color:var(--slate);line-height:1.4;}
  table.rel td.s{white-space:nowrap;}
  table.rel td em{color:var(--muted);}
  table.rel tr:last-child td{border-bottom:none;}
  .hint{font-size:10px;color:var(--muted);font-weight:600;display:block;}

  .pill{display:inline-block;font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:.3px;padding:3px 7px;border-radius:20px;white-space:nowrap;}
  .pill.ok{background:var(--green-100);color:var(--green-800);}
  .pill.out{background:#EEF1F0;color:var(--slate);}
  .pill.warn{background:var(--amber-bg);color:var(--amber-ink);border:1px solid var(--amber-line);}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:22px;}
  .kv{font-size:12.5px;color:var(--slate);line-height:1.7;}.kv b{color:var(--green-800);}

  .mapa{margin-top:12px;border-top:1px solid var(--line);padding-top:10px;break-inside:avoid;}
  .mapa-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;}
  .geo-legend{display:flex;align-items:center;gap:6px;font-size:9.5px;color:var(--muted);white-space:nowrap;}
  .geo-legend .lg-bar{width:64px;height:7px;border-radius:4px;display:inline-block;background:linear-gradient(90deg,#E2F1E8,#9CCFB4,#46A472,#2A8A5C,#0F4E2F);}
  .mapa-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:18px;align-items:center;}
  .mapa-svg{min-width:0;}
  .paramap{width:100%;max-width:270px;height:auto;display:block;margin:0 auto;}
  .paramap path{stroke:#fff;stroke-width:2.4;stroke-linejoin:round;}
  .geo-rank .gr{display:grid;grid-template-columns:16px 1fr auto;align-items:center;gap:9px;padding:3px 0;border-bottom:1px solid var(--line);}
  .geo-rank .gr:last-child{border-bottom:none;}
  .geo-rank .rk{font-size:11.5px;font-weight:700;color:var(--green-600);font-variant-numeric:tabular-nums;}
  .geo-rank .nm{font-size:12px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .geo-rank .vl{font-size:13px;font-weight:700;color:var(--green-800);font-variant-numeric:tabular-nums;text-align:right;}
  .mapa .cap{font-size:11px;color:var(--muted);text-align:center;margin:12px auto 0;line-height:1.5;max-width:600px;}
  .mapa .cap b{color:var(--green-700);}

  .subsidio{margin-top:16px;background:var(--green-50);border:1px solid var(--green-100);border-radius:12px;padding:13px 16px;break-inside:avoid;}
  .subsidio h4{font-size:11.5px;text-transform:uppercase;letter-spacing:.3px;color:var(--green-800);margin-bottom:6px;}
  .subsidio p{font-size:11.5px;color:var(--slate);line-height:1.55;}
  .subsidio p b{color:var(--green-800);}

  .ressalvas{margin-top:20px;background:var(--amber-bg);border:1px solid var(--amber-line);border-radius:12px;padding:15px 18px;break-inside:avoid;}
  .ressalvas h3{font-size:12px;text-transform:uppercase;letter-spacing:.4px;color:var(--amber-ink);margin-bottom:8px;}
  .ressalvas ul{margin-left:17px;}
  .ressalvas li{font-size:11.5px;color:#6b5518;margin-bottom:6px;line-height:1.45;}
  .ressalvas li b{color:var(--amber-ink);}
  footer.rep{margin-top:26px;padding-top:14px;border-top:1px solid var(--line);font-size:10.5px;color:var(--muted);text-align:center;line-height:1.6;}

  @page{size:A4;margin:13mm;}
  @media print{
    body{background:#fff;}
    .page{max-width:none;margin:0;padding:0;}
    .section,.ressalvas,.resumo,.stat-grid{break-inside:avoid;}
  }
</style>
</head>
<body>
<div class="page">

  <header class="rep">
    <div style="display:flex;gap:14px;">
      <div class="bar"></div>
      <div>
        <h1>Relatório Técnico</h1>
        <div class="sub">Universidade Federal Rural da Amazônia (UFRA) · Pró-Reitoria de Extensão</div>
        <div class="sub">${esc(SIGNATARIO.unidade)}</div>
      </div>
    </div>
    <div class="meta">${esc(SIGNATARIO.local)}, ${esc(meta.geradoEm)}<br>Valor à UFRA: ${moeda(VALOR_UFRA)}<br>Envio ao MEC até 01/08/2026</div>
  </header>

  <div class="enderec">
    <div class="para">Ao <b>${esc(DESTINATARIO.nome)}</b><br>${esc(DESTINATARIO.cargo)}</div>
    <div class="ref"><span>Ref.:</span> Chamada Institucional SESu/MEC para Apoio à Inserção Curricular da Extensão — Plano de Trabalho Institucional (Ofício Circular nº 44/2026/CGEXT/DDA/SESu/MEC).</div>
    <div class="ref"><span>Assunto:</span> Dados de Cursos, Eventos e Produtos de Extensão sob responsabilidade desta Divisão, referentes ao ano-calendário ${ANO}.</div>
  </div>

  <p class="abertura">Conforme solicitado em ${esc(SOLICITACAO)}, seguem os dados de extensão sob responsabilidade desta Divisão (cursos, eventos e produtos), extraídos do Módulo de Extensão do SIGAA. Para cada indicador do formulário do MEC constam o valor apurado, a fonte e as ressalvas necessárias — a Seção 8 do Plano declara que as informações são verdadeiras e verificáveis —, assinalando-se os dados que dependem das demais áreas.</p>

  <div class="stat-grid">
    ${tile(fmt(m.cursos), 'Cursos de Extensão', `linha do Quadro 2.1 · ${ANO}`, true)}
    ${tile(fmt(m.eventos), 'Eventos de Extensão', `linha do Quadro 2.1 · ${ANO}`, true)}
    ${tile(fmt(m.produtos), 'Produtos de Extensão', 'sem linha no formulário')}
    ${tile(`${fmt(m.ch)} h`, 'Carga horária ofertada', `${fmt(m.total)} ações no total`)}
  </div>

  <div class="resumo">
    <h3>1. Síntese</h3>
    <ol>
      <li><b>Duas das cinco modalidades do Quadro 2.1 estão apuradas e fechadas:</b> ${fmt(m.cursos)} cursos e ${fmt(m.eventos)} eventos de extensão em ${ANO}, sobre base com cobertura de ${cobTxt} da listagem oficial do SIGAA, auditável ação a ação pelo código.</li>
      <li><b>Os Produtos de Extensão não possuem linha correspondente no formulário do MEC.</b> São ${fmt(m.produtos)} ações em ${ANO} que, sem providência, não integrarão o diagnóstico nacional. <b>Sugerimos a V.Sa.</b> que sejam registrados no Campo 2.2 do formulário.</li>
      <li>${c
        ? `<b>O número de docentes envolvidos foi apurado como piso auditável: ${fmt(c.docentes)} docentes distintos.</b> A coordenação identifica a pessoa pelo nome, o que permite contagem sem repetição e conferência contra a base de servidores ativos; docentes que apenas integram equipes sem coordenar não entram, então o total real é igual ou maior. <b>Já o número de estudantes não admite contagem por nome</b> — equipe e público são registrados apenas como contagens por ação (item 5).`
        : `<b>Os números de docentes e de estudantes não podem ser declarados como pessoas distintas.</b> A base registra contagens por ação, com repetição, e a base registra apenas contagens por ação (item 5).`}</li>
    </ol>
  </div>

  <div class="section">
    <h2>2. Quadro 2.1 — Indicadores de Linha de Base</h2>
    <div class="desc">Preenchimento proposto, linha a linha, com a origem de cada número. As linhas de competência de outras áreas foram mantidas no quadro, assinaladas como tal, para que não sejam omitidas no fechamento da proposta. Adotou-se o ano-calendário ${ANO} fechado — e não o semestre 2026.1, ainda em curso, que o formulário admite como alternativa — por ser o último período completo e auditável; os indicadores “no último ano” referem-se exatamente a esse recorte.</div>
    <table class="rel">
      <thead><tr><th style="width:31%">Indicador</th><th style="width:14%">Valor proposto</th><th style="width:41%">Fonte e como foi apurado</th><th style="width:14%">Situação</th></tr></thead>
      <tbody>${quadro21}</tbody>
    </table>
  </div>

  <div class="section">
    <h2>3. Território — alcance das ações em ${ANO}</h2>
    <div class="desc">Distribuição geográfica das ações de extensão (cursos, eventos e produtos) — de onde partem (campus) e onde chegam (Regiões de Integração e municípios). Base do Módulo de Extensão do SIGAA, ano-calendário fechado, cobertura ${cobTxt}.</div>
    <div class="grid2">
      <div>
        <div class="desc" style="margin-bottom:8px;">Por modalidade</div>
        ${barras(tipoRows, m.total)}
      </div>
      <div>
        <div class="desc" style="margin-bottom:8px;">Por campus (origem)</div>
        ${barras(campusRows, m.total)}
      </div>
    </div>
    ${mapaBloco}
    <div class="kv" style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px;">
      <b>${fmt(m.total)}</b> ações · <b>${fmt(m.municipiosPara)}</b> municípios paraenses · <b>${m.riAtivas}</b> das 12 Regiões de Integração · <b>${m.campi}</b> campi ·
      <b>${fmt(m.ch)} h</b> de carga horária · <b>${m.ace}</b> ações registradas como ACE (${m.acePct}%).
    </div>
    ${subsidioTerritorio}
  </div>

  ${!pessoas ? '' : `
  <div class="section">
    <h2>4. Pessoas envolvidas em ${ANO}</h2>
    <div class="desc">A distinção decide o que pode ser declarado ao MEC. Só a coordenação traz o nome da pessoa; equipe e público são contagens por ação.</div>
    <div class="grid2">
      <div>
        <div class="desc" style="margin-bottom:8px;">Coordenação — <b>pessoas distintas</b></div>
        ${barras(c ? [
          { label: 'Docentes', valor: c.docentes },
          { label: 'Técnicos administrativos', valor: c.taes },
          { label: 'Não identificados', valor: c.naoEncontrados },
        ] : [{ label: 'Coordenadores distintos', valor: pessoas.coordenadores }], pessoas.coordenadores)}
        <p class="txt" style="margin-top:11px;font-size:11.5px;">${fmt(pessoas.coordenadores)} pessoas coordenaram as ${fmt(pessoas.acoes)} ações${c ? `, conferidas contra ${fmt(c.baseDocentes)} docentes e ${fmt(c.baseTaes)} técnicos ativos` : ''}. Nenhum coordenador é estudante — a coordenação é sempre de servidor.</p>
      </div>
      <div>
        <div class="desc" style="margin-bottom:8px;">Equipe executora — <b>participações</b> (com repetição)</div>
        ${barras([
          { label: 'Discentes', valor: pessoas.equipeDiscente },
          { label: 'Docentes', valor: pessoas.equipeDocente },
          { label: 'Externos', valor: pessoas.equipeExterno },
          { label: 'Técnicos administrativos', valor: pessoas.equipeServidor },
        ])}
        <p class="txt" style="margin-top:11px;font-size:11.5px;">Público atendido registrado no período: ${fmt(pessoas.publicoDiscente)} discentes. Trata-se de contagem por ação, e não de pessoas distintas.</p>
      </div>
    </div>
  </div>`}

  <div class="ressalvas">
    <h3>5. Ressalvas metodológicas — subsídio para o Campo 2.2</h3>
    <p style="font-size:11.5px;color:#6b5518;line-height:1.5;margin-bottom:10px;">As ressalvas abaixo são o subsídio técnico desta Divisão para o Campo 2.2 e cuidam da <b>integridade dos números</b>. O Campo 2.2 pede, além disso, a <b>narrativa estratégica da instituição</b> — principais desafios da inserção curricular da extensão, como o recurso ajudará a superá-los e as iniciativas já em curso —, cuja redação cabe à Pró-Reitoria na consolidação, por depender de dados e definições que extrapolam o escopo desta Divisão. Não a incluímos aqui.</p>
    <ul>
      <li><b>Participações, não pessoas.</b> O SIGAA registra contagens por ação para equipe e público — a mesma pessoa é contada em cada ação de que participou. A exceção é a coordenação, que identifica pelo nome: por isso o número de docentes pode ser declarado como pessoas distintas, e o de estudantes não.</li>
      <li><b>Cobertura.</b> ${ANO} está fechado com ${cobTxt} da listagem oficial do SIGAA, o que torna as ações auditáveis uma a uma pelo código.</li>
      <li><b>Curricularização incipiente.</b> Apenas ${m.ace} das ${fmt(m.total)} ações de ${ANO} (${m.acePct}%) constam como Atividade Curricular de Extensão. Como o Anexo III só admite contar cursos em <b>plena implementação</b>, o percentual deve ser considerado antes de informar número elevado.</li>
      <li><b>Produtos sem linha no formulário.</b> Os ${fmt(m.produtos)} produtos de ${ANO} integram a Política Nacional de Extensão, mas não têm campo próprio no Quadro 2.1. Sem registro no Campo 2.2, não constarão do panorama nacional.</li>
    </ul>
  </div>

  <div class="assinatura">
    <div class="fecho">Colocamo-nos à disposição para os esclarecimentos que se fizerem necessários e para o levantamento de dados complementares que V.Sa. entender pertinentes.<br><br>Respeitosamente,</div>
    <div class="risco"></div>
    <div class="nome">${esc(SIGNATARIO.nome)}</div>
    <div class="cargo">${esc(SIGNATARIO.unidade)}</div>
    <div class="cargo">${esc(SIGNATARIO.local)}, ${esc(meta.geradoEm)}</div>
  </div>

  <footer class="rep">
    Relatório elaborado a partir de extração do Módulo de Extensão do SIGAA (<code>scripts/gerar-nota-mec.js</code>).<br>
    Base de dados atualizada em ${esc(meta.atualizado)} · recorte: ano-calendário ${ANO} · ${fmt(m.total)} ações · cobertura ${cobTxt}.<br>
    Referências: Ofício Circular nº 44/2026/CGEXT/DDA/SESu/MEC · Anexo II (SEI 7003741) · Anexo III (SEI 7003765) · Resolução CNE/CES nº 7/2018.
  </footer>

</div>
</body>
</html>
`;
}

// ── Checkpoint no console ────────────────────────────────────────────────────
function checkpoint(m, pessoas) {
  const l = [];
  l.push(`=== Relatório Técnico ao Pró-Reitor · Chamada SESu/MEC · base ${ANO} ===`);
  l.push(`Quadro 2.1 (nossas linhas): Cursos ${fmt(m.cursos)} | Eventos ${fmt(m.eventos)}`);
  l.push(`Fora do Quadro 2.1: Produtos ${fmt(m.produtos)}  →  total ${fmt(m.total)} ações`);
  l.push(`Carga horária: ${fmt(m.ch)} h (cursos ${fmt(m.chPorTipo.CURSO || 0)} + eventos ${fmt(m.chPorTipo.EVENTO || 0)})`);
  l.push(`Municípios ${m.municipios} | ODS ${m.odsCount}/17 | Campi ${m.campi} | ACE ${m.ace} (${m.acePct}%), ${fmt(m.chAce)} h`);
  l.push(`Público registrado ${fmt(m.publico)} | discente ${fmt(m.discentes)}${m.publico === m.discentes ? '  <- idêntico: viés "tudo discente"' : ''}`);
  l.push(`Cobertura ${ANO}: ${m.cobertura ? `${pct(m.cobertura.coletadas, m.cobertura.descoberto)}% (${m.cobertura.coletadas}/${m.cobertura.descoberto})` : '—'}`);
  l.push(`Matrizes lidas: ${m.matrizes.length} | vínculos ação→curso em ${ANO}: ${m.vinculosCurso.length}`);
  if (!pessoas) {
    l.push('Pessoas: NÃO consultado (rode com --com-banco).');
  } else {
    const c = pessoas.classif;
    l.push(`Coordenação: ${fmt(pessoas.coordenadores)} PESSOAS DISTINTAS em ${fmt(pessoas.acoesComCoord)}/${fmt(pessoas.acoes)} ações`
      + (c ? `  ->  docentes ${c.docentes} (${c.acoesDocentes} ações) | tecnicos adm ${c.taes} (${c.acoesTaes}) | não identificados ${c.naoEncontrados} (${c.acoesNao})` : '  (bases de servidores ausentes: sem classificação)'));
    l.push(`Equipe (PARTICIPAÇÕES, com repetição): discente ${fmt(pessoas.equipeDiscente)} | docente ${fmt(pessoas.equipeDocente)} | externo ${fmt(pessoas.equipeExterno)} | tecnico adm ${fmt(pessoas.equipeServidor)}`);
    l.push(`Público: discente ${fmt(pessoas.publicoDiscente)} | docente ${fmt(pessoas.publicoDocente)} | tecnico adm ${fmt(pessoas.publicoServidor)} | externo ${fmt(pessoas.publicoExterno)}`);
  }
  console.log(l.join('\n'));
}

// Converte o HTML já gravado em PDF A4, usando o Playwright que o repo já tem
// (mesma dependência de src/automation/login.js). O CSS de impressão do próprio
// documento (@page e break-inside) faz a paginação; aqui só repetimos as margens.
async function gerarPDF(htmlPath, pdfPath) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto('file://' + htmlPath.split(path.sep).join('/'), { waitUntil: 'load' });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '13mm', bottom: '13mm', left: '13mm', right: '13mm' },
    });
  } finally {
    await browser.close();
  }
}

async function gerar({ comBanco = false, pdf = false } = {}) {
  const m = agregar();

  let pessoas = null;
  if (comBanco) {
    try {
      pessoas = await agregarPessoas();
    } catch (err) {
      console.warn(`AVISO: não foi possível consultar o banco (${err.message}).`);
      console.warn('       As linhas de pessoas sairão como "a confirmar".');
      console.warn('       Se o projeto Supabase estiver pausado, restaure em app.supabase.com.');
    }
  }

  const agora = new Date();
  const meta = {
    geradoEm: `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}`,
    // dados.atualizado pode vir como ISO ("2026-07-02...") ou já como texto
    // pronto ("02 jul 2026"). Só reformata o ISO; o texto pronto passa direto —
    // o slice(0,10) cego cortava "02 jul 2026" em "02 jul 202".
    atualizado: m.atualizado
      ? (/^\d{4}-\d{2}-\d{2}/.test(String(m.atualizado))
          ? String(m.atualizado).slice(0, 10).split('-').reverse().join('/')
          : String(m.atualizado))
      : '—',
  };

  const html = gerarHTML(m, pessoas, meta);
  const nome = 'relatorio-chamada-mec-2026.html';
  const saida = path.join(__dirname, '..', 'site', 'observatorio', nome);
  fs.writeFileSync(saida, html, 'utf8');

  // O PDF vai para a RAIZ do projeto: é o arquivo que se anexa ao e-mail, e o
  // nome com maiúsculas é o que o destinatário vê.
  let saidaPdf = null;
  if (pdf) {
    const destino = path.join(__dirname, '..', 'Relatorio-Chamada-MEC-2026.pdf');
    try {
      await gerarPDF(saida, destino);
      saidaPdf = destino;
    } catch (err) {
      console.warn(`AVISO: não foi possível gerar o PDF (${err.message}).`);
      console.warn('       O HTML foi gravado normalmente — abra no navegador e use');
      console.warn('       Imprimir → Salvar como PDF (A4, margens 13 mm).');
      console.warn('       Se faltar o navegador do Playwright: npx playwright install chromium');
    }
  }

  return { m, pessoas, saida, nome, saidaPdf };
}

module.exports = { gerar, agregar, gerarPDF, VALOR_UFRA, ANO };

if (require.main === module) {
  const comBanco = process.argv.includes('--com-banco');
  const pdf = process.argv.includes('--pdf');
  gerar({ comBanco, pdf })
    .then(r => {
      checkpoint(r.m, r.pessoas);
      console.log(`\nHTML gravado em ${r.saida}`);
      if (r.saidaPdf) console.log(`PDF  gravado em ${r.saidaPdf}   <- anexar ao e-mail`);
      else console.log('PDF: não gerado (use --pdf, ou Imprimir → Salvar como PDF no navegador).');
      console.log(`Online (após deploy): /observatorio/${r.nome}`);
    })
    .catch(err => { console.error('ERRO:', err.message); process.exit(1); });
}
