#!/usr/bin/env node
/**
 * Relatório de Extensão de um PERÍODO (intervalo de meses, podendo cruzar anos).
 *
 * Gera uma página HTML AUTOCONTIDA (sem CDN, sem JavaScript no navegador) pronta
 * para abrir por duplo-clique e imprimir/salvar como PDF. Lê as mesmas tabelas BI
 * do Supabase que o Observatório e reaproveita os utilitários de
 * scripts/gerar-dados-observatorio.js (supa, buscarTudo, campusDeUnidade, titulo, num).
 *
 * Diferença para o Observatório: aqui o recorte é por INTERVALO DE MESES
 * (bi_acoes.periodo_inicio), não por ano-calendário.
 *
 * Uso:
 *   node scripts/gerar-relatorio-periodo.js               # padrão 2025-08 a 2026-06
 *   node scripts/gerar-relatorio-periodo.js 2025-08 2026-06
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { supa, buscarTudo, campusDeUnidade, titulo: titleCase, num } = require('./gerar-dados-observatorio');
const { MUN_RI, MUN_CANON } = require('../site/observatorio/regioes.js');

const MES_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const ODS_NOME = {
  1: 'Erradicação da pobreza', 2: 'Fome zero e agricultura sustentável', 3: 'Saúde e bem-estar',
  4: 'Educação de qualidade', 5: 'Igualdade de gênero', 6: 'Água potável e saneamento',
  7: 'Energia limpa e acessível', 8: 'Trabalho decente e crescimento econômico',
  9: 'Indústria, inovação e infraestrutura', 10: 'Redução das desigualdades',
  11: 'Cidades e comunidades sustentáveis', 12: 'Consumo e produção responsáveis',
  13: 'Ação contra a mudança global do clima', 14: 'Vida na água', 15: 'Vida terrestre',
  16: 'Paz, justiça e instituições eficazes', 17: 'Parcerias e meios de implementação',
};

// ---------- utilidades de texto/número ----------
function parseYM(s, fallback) {
  const m = /^(\d{4})-(\d{1,2})$/.exec(String(s || '').trim());
  if (!m) return fallback;
  const y = +m[1], mo = +m[2];
  if (mo < 1 || mo > 12) return fallback;
  return { y, m: mo, ym: `${y}-${String(mo).padStart(2, '0')}` };
}
function ymDeData(d) { return d ? String(d).slice(0, 7) : null; } // "2025-08-14" -> "2025-08"
function fmt(n) {
  n = Math.round(Number(n) || 0);
  const s = String(Math.abs(n));
  let out = '';
  for (let i = 0; i < s.length; i++) { if (i > 0 && (s.length - i) % 3 === 0) out += '.'; out += s[i]; }
  return (n < 0 ? '-' : '') + out;
}
function pct(part, whole) { return whole ? Math.round((part / whole) * 100) : 0; }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function areaLabel(a) { return a && String(a).trim() ? titleCase(a) : 'Não informada'; }

// Constrói a lista de meses (ano+mês) do período, inclusive.
function mesesDoPeriodo(ini, fim) {
  const out = [];
  let y = ini.y, m = ini.m;
  while (y < fim.y || (y === fim.y && m <= fim.m)) {
    out.push({ ano: y, mes: m, ym: `${y}-${String(m).padStart(2, '0')}`, label: `${MES_ABREV[m - 1]}/${String(y).slice(2)}` });
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

// ---------- coleta e agregação ----------
async function coletar(ini, fim) {
  const client = supa();

  const cols = 'codigo, titulo, tipo, tipo_especifico, area_principal, unidade, situacao, modalidade, ' +
    'atividade_complementar, carga_horaria_horas, periodo_inicio, ano, total_participantes, ' +
    'membros_docente, membros_discente, membros_servidor, membros_externo, ' +
    'publico_docente, publico_discente, publico_servidor, publico_externo';
  const acoesAll = await buscarTudo(client, 'bi_acoes', cols);
  const odsRows = await buscarTudo(client, 'bi_acoes_ods', 'codigo, ods');
  const munRows = await buscarTudo(client, 'bi_acoes_municipios', 'codigo, municipio');
  const hist = await buscarTudo(client, 'acoes_historicas', 'ano, detalhes_coletados');

  if (!acoesAll.length) throw new Error('bi_acoes vazio — rode a exportação do BI antes (POST /api/historico/bi/exportar).');

  const odsPorCodigo = {}, munPorCodigo = {};
  odsRows.forEach(o => { (odsPorCodigo[o.codigo] = odsPorCodigo[o.codigo] || []).push(o.ods); });
  munRows.forEach(m => { (munPorCodigo[m.codigo] = munPorCodigo[m.codigo] || []).push(m.municipio); });

  // recorte por período (year-month de periodo_inicio dentro de [ini, fim])
  const dentro = a => { const ym = ymDeData(a.periodo_inicio); return ym && ym >= ini.ym && ym <= fim.ym; };
  const acoes = acoesAll.filter(dentro);

  return { acoes, acoesAll, odsPorCodigo, munPorCodigo, hist };
}

function agregar(dados, ini, fim) {
  const { acoes, acoesAll, odsPorCodigo, munPorCodigo, hist } = dados;

  const inc = (obj, k, v = 1) => { obj[k] = (obj[k] || 0) + v; };
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

  // por ação: vínculos (equipe + público-alvo), = base dos "certificáveis"
  const vinc = code => a => num(a[`membros_${code}`]) + num(a[`publico_${code}`]);
  const tecnicoDe = vinc('servidor'), docenteDe = vinc('docente'), discenteDe = vinc('discente'), externoDe = vinc('externo');

  const porTipo = {}, porCampus = {}, porArea = {}, porOds = {}, porRI = {}, porModalidade = {};
  const mesesLista = mesesDoPeriodo(ini, fim);
  const mesIndex = Object.fromEntries(mesesLista.map((m, i) => [m.ym, i]));
  const evol = mesesLista.map(() => 0);

  const munSet = new Set();      // municípios distintos (canônicos, do Pará)
  let cargaHoraria = 0, ace = 0, comParticipantes = 0;
  let tecnicos = 0, docentes = 0, discentes = 0, externos = 0;
  let pubExterno = 0, pubInterno = 0; // índice de externalização (só público-alvo)

  const linhas = acoes.map(a => {
    const tec = tecnicoDe(a), doc = docenteDe(a), dis = discenteDe(a), ext = externoDe(a);
    const cert = tec + doc + dis + ext;
    tecnicos += tec; docentes += doc; discentes += dis; externos += ext;
    if (cert > 0) comParticipantes++;

    pubExterno += num(a.publico_externo);
    pubInterno += num(a.publico_docente) + num(a.publico_discente) + num(a.publico_servidor);

    const tipo = a.tipo || 'OUTRO';
    inc(porTipo, tipo);
    inc(porCampus, campusDeUnidade(a.unidade));
    inc(porArea, areaLabel(a.area_principal));
    cargaHoraria += num(a.carga_horaria_horas);
    if (a.atividade_complementar === true) ace++;
    if (tipo === 'CURSO') inc(porModalidade, a.modalidade && String(a.modalidade).trim() ? a.modalidade : 'Não informada');

    const ym = ymDeData(a.periodo_inicio);
    if (ym in mesIndex) evol[mesIndex[ym]]++;

    // ODS distintos da ação (parse do número inicial 1..17)
    const odsNums = new Set();
    (odsPorCodigo[a.codigo] || []).forEach(o => { const n = parseInt(o, 10); if (n >= 1 && n <= 17) odsNums.add(n); });
    odsNums.forEach(n => inc(porOds, n));

    // municípios -> Regiões de Integração (uma ação conta 1x por RI)
    const ris = new Set();
    (munPorCodigo[a.codigo] || []).forEach(m => {
      const c = MUN_CANON[m] || m; const ri = MUN_RI[c];
      if (ri) { munSet.add(c); ris.add(ri); }
    });
    ris.forEach(ri => inc(porRI, ri));

    return { titulo: a.titulo || a.codigo, tipo, campus: campusDeUnidade(a.unidade), cert, ano: String(a.ano || '') };
  });

  const certificaveis = tecnicos + docentes + discentes + externos;
  const publicoAtendido = pubExterno + pubInterno;

  // split por ano dentro do período (ago-dez 2025 vs jan-jun 2026, por ex.)
  const splitAno = {};
  linhas.forEach(l => { splitAno[l.ano] = splitAno[l.ano] || { acoes: 0, cert: 0 }; splitAno[l.ano].acoes++; splitAno[l.ano].cert += l.cert; });

  // top ações por público certificável e unidades mais ativas
  const topAcoes = [...linhas].sort((a, b) => b.cert - a.cert).slice(0, 8);
  const porUnidade = {};
  acoes.forEach(a => inc(porUnidade, (a.unidade || 'Não informada').replace(/[\s/]+$/, '').trim() || 'Não informada'));

  // --- ressalvas (transparência) ---
  const anosTocados = new Set();
  mesesLista.forEach(m => anosTocados.add(m.ano));
  const cobPorAno = {};
  hist.forEach(h => {
    const y = h.ano; if (!anosTocados.has(Number(y))) return;
    cobPorAno[y] = cobPorAno[y] || { coletadas: 0, descoberto: 0 };
    cobPorAno[y].descoberto++;
    if (h.detalhes_coletados === true) cobPorAno[y].coletadas++;
  });
  // ações já detalhadas (bi_acoes) dos anos tocados, mas SEM data de início -> ficam fora do recorte
  const semData = acoesAll.filter(a => anosTocados.has(Number(a.ano)) && !a.periodo_inicio).length;

  return {
    totais: {
      acoes: acoes.length,
      cursos: porTipo['CURSO'] || 0, eventos: porTipo['EVENTO'] || 0, produtos: porTipo['PRODUTO'] || 0,
      certificaveis, tecnicos, docentes, discentes, externos,
      publicoAtendido, pubExterno, pubInterno,
      municipios: munSet.size, odsCount: Object.keys(porOds).length,
      cargaHoraria, campiAtivos: Object.keys(porCampus).length,
      ace, acePct: pct(ace, acoes.length),
      extPct: pct(pubExterno, publicoAtendido),
    },
    tipo: [['Cursos', porTipo['CURSO'] || 0], ['Eventos', porTipo['EVENTO'] || 0], ['Produtos', porTipo['PRODUTO'] || 0]],
    campus: Object.entries(porCampus).sort((a, b) => b[1] - a[1]),
    vinculo: [['Discentes', discentes], ['Docentes', docentes], ['Técnicos administrativos', tecnicos], ['Externos', externos]].filter(r => r[1] > 0),
    area: Object.entries(porArea).sort((a, b) => b[1] - a[1]),
    ods: Object.entries(porOds).map(([n, v]) => [Number(n), v]).sort((a, b) => b[1] - a[1] || a[0] - b[0]),
    ri: Object.entries(porRI).sort((a, b) => b[1] - a[1]),
    modalidade: Object.entries(porModalidade).sort((a, b) => b[1] - a[1]),
    meses: mesesLista.map((m, i) => ({ label: m.label, valor: evol[i] })),
    topAcoes, topUnidades: top(porUnidade, 8),
    splitAno,
    caveats: { cobertura: cobPorAno, semData, comParticipantes, totalAcoes: acoes.length },
  };
}

// ---------- render HTML ----------
function barras(rows, opts = {}) {
  if (!rows.length) return '<p class="vazio">Sem dados no período.</p>';
  const max = Math.max(...rows.map(r => r.valor)) || 1;
  const totalRef = opts.total || rows.reduce((s, r) => s + r.valor, 0);
  return '<div class="bars">' + rows.map(r => {
    const w = Math.max(2, Math.round((r.valor / max) * 100));
    const p = opts.pct === false ? '' : `<span class="bp">${pct(r.valor, totalRef)}%</span>`;
    return `<div class="lab">${esc(r.label)}</div>` +
      `<div class="track"><div class="fill" style="width:${w}%"></div></div>` +
      `<div class="val">${fmt(r.valor)}${p}</div>`;
  }).join('') + '</div>';
}
function colunas(meses) {
  const max = Math.max(...meses.map(m => m.valor)) || 1;
  return '<div class="cols">' + meses.map(m => {
    const h = Math.max(3, Math.round((m.valor / max) * 88));
    return `<div class="col"><span class="cv">${m.valor || ''}</span><div class="cbar" style="height:${h}px"></div><span class="cl">${esc(m.label)}</span></div>`;
  }).join('') + '</div>';
}
function tile(v, l, sub) { return `<div class="tile"><div class="tv">${v}</div><div class="tl">${esc(l)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`; }

function gerarHTML(m, meta) {
  const t = m.totais;
  const campusRows = m.campus.map(([label, valor]) => ({ label, valor }));
  const vincRows = m.vinculo.map(([label, valor]) => ({ label, valor }));
  const areaTop = m.area.slice(0, 8).map(([label, valor]) => ({ label, valor }));
  const areaOutras = m.area.slice(8).reduce((s, [, v]) => s + v, 0);
  if (areaOutras > 0) areaTop.push({ label: `Outras (${m.area.length - 8})`, valor: areaOutras });
  const odsRows = m.ods.map(([n, valor]) => ({ label: `ODS ${n} · ${ODS_NOME[n] || ''}`, valor }));
  const riRows = m.ri.map(([label, valor]) => ({ label, valor }));

  const splitTxt = Object.entries(m.splitAno).sort().map(([y, o]) => `${y}: ${fmt(o.acoes)} ações`).join(' · ');
  const cobTxt = Object.entries(m.caveats.cobertura).sort()
    .map(([y, c]) => `${y}: ${pct(c.coletadas, c.descoberto)}% (${fmt(c.coletadas)}/${fmt(c.descoberto)})`).join(' · ') || '—';

  const linhaTop = m.topAcoes.map(a =>
    `<tr><td>${esc(a.titulo)}</td><td class="c">${esc({ CURSO: 'Curso', EVENTO: 'Evento', PRODUTO: 'Produto' }[a.tipo] || a.tipo)}</td><td class="c">${esc(a.campus)}</td><td class="n">${fmt(a.cert)}</td></tr>`
  ).join('');
  const linhaUni = m.topUnidades.map(([u, v]) =>
    `<tr><td>${esc(u)}</td><td class="n">${fmt(v)}</td></tr>`).join('');
  const modalTxt = m.modalidade.length
    ? m.modalidade.map(([k, v]) => `${esc(k)}: ${fmt(v)}`).join(' · ') : '—';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Relatório de Extensão · ${esc(meta.periodoLabel)}</title>
<style>
  :root{
    --green-900:#0C3B24;--green-800:#0F4E2F;--green-700:#15683E;--green-600:#1B7A48;
    --green-500:#22965A;--green-300:#7CC59C;--green-100:#E2F1E8;--green-50:#F0F8F3;
    --ink:#16201C;--slate:#566761;--muted:#8B9A93;--line:#E7ECEA;--card:#FFFFFF;--bg:#EEF2F0;
    --amber-bg:#FBF6EC;--amber-line:#EBDFC4;--amber-ink:#8A6A1E;
  }
  *{box-sizing:border-box;margin:0;padding:0;}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg);line-height:1.45;-webkit-font-smoothing:antialiased;}
  .num,.tv,.val,.n,.cv{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;}
  .page{max-width:820px;margin:0 auto;padding:34px 30px 60px;background:#fff;}

  header.rep{border-bottom:3px solid var(--green-700);padding-bottom:16px;margin-bottom:22px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;}
  header.rep .bar{width:6px;align-self:stretch;border-radius:4px;background:linear-gradient(180deg,var(--green-600),var(--green-800));}
  header.rep h1{font-size:23px;color:var(--green-900);letter-spacing:-.3px;line-height:1.15;}
  header.rep .sub{font-size:13px;color:var(--slate);margin-top:4px;font-weight:500;}
  header.rep .per{font-size:14px;color:var(--green-700);font-weight:700;margin-top:8px;}
  header.rep .meta{font-size:11px;color:var(--muted);text-align:right;white-space:nowrap;}

  .stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;margin-bottom:8px;}
  .tile{border:1px solid var(--line);border-radius:12px;padding:13px 15px;background:var(--green-50);}
  .tile.hero{background:linear-gradient(150deg,var(--green-700),var(--green-900));border:none;grid-column:span 1;}
  .tile.hero .tv{color:#fff;}.tile.hero .tl{color:rgba(255,255,255,.82);}.tile.hero .ts{color:rgba(255,255,255,.6);}
  .tv{font-size:25px;font-weight:700;color:var(--green-900);letter-spacing:-.5px;line-height:1;}
  .tl{font-size:11.5px;color:var(--slate);font-weight:600;margin-top:5px;}
  .ts{font-size:10.5px;color:var(--muted);margin-top:2px;}

  .section{margin-top:20px;border:1px solid var(--line);border-radius:14px;padding:17px 20px 19px;background:#fff;break-inside:avoid;}
  .section h2{font-size:14px;color:var(--green-900);text-transform:uppercase;letter-spacing:.4px;display:flex;align-items:center;gap:8px;margin-bottom:3px;}
  .section h2::before{content:"";width:10px;height:10px;border-radius:3px;background:var(--green-600);flex:none;}
  .section .desc{font-size:11.5px;color:var(--muted);margin-bottom:14px;}

  .bars{display:grid;grid-template-columns:minmax(130px,38%) 1fr auto;gap:7px 14px;align-items:center;}
  .bars .lab{font-size:12.5px;color:var(--ink);}
  .bars .track{height:15px;background:var(--green-100);border-radius:8px;overflow:hidden;}
  .bars .fill{height:100%;background:var(--green-600);border-radius:8px;}
  .bars .val{font-size:12.5px;font-weight:700;color:var(--green-800);text-align:right;white-space:nowrap;}
  .bars .bp{font-size:10.5px;color:var(--muted);font-weight:600;margin-left:5px;}
  .vazio{font-size:12px;color:var(--muted);font-style:italic;}

  .cols{display:flex;align-items:flex-end;gap:6px;height:130px;padding-top:14px;}
  .col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%;}
  .col .cbar{width:70%;max-width:26px;background:var(--green-500);border-radius:5px 5px 0 0;}
  .col .cv{font-size:10px;font-weight:700;color:var(--green-800);}
  .col .cl{font-size:9.5px;color:var(--muted);}

  table.rel{width:100%;border-collapse:collapse;font-size:12px;}
  table.rel th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.4px;color:var(--muted);border-bottom:1.5px solid var(--line);padding:6px 8px;font-weight:700;}
  table.rel td{padding:6px 8px;border-bottom:1px solid var(--line);color:var(--ink);}
  table.rel td.c{color:var(--slate);}table.rel td.n,table.rel th.n{text-align:right;font-weight:700;}
  table.rel tr:last-child td{border-bottom:none;}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
  .kv{font-size:12.5px;color:var(--slate);}.kv b{color:var(--green-800);}

  .ressalvas{margin-top:22px;background:var(--amber-bg);border:1px solid var(--amber-line);border-radius:12px;padding:15px 18px;break-inside:avoid;}
  .ressalvas h3{font-size:12px;text-transform:uppercase;letter-spacing:.4px;color:var(--amber-ink);margin-bottom:8px;}
  .ressalvas ul{margin-left:16px;}
  .ressalvas li{font-size:11.5px;color:#6b5518;margin-bottom:5px;line-height:1.4;}
  footer.rep{margin-top:26px;padding-top:14px;border-top:1px solid var(--line);font-size:10.5px;color:var(--muted);text-align:center;}

  @page{size:A4;margin:13mm;}
  @media print{
    body{background:#fff;}
    .page{max-width:none;margin:0;padding:0;}
    .section,.ressalvas,.stat-grid{break-inside:avoid;}
  }
</style>
</head>
<body>
<div class="page">

  <header class="rep">
    <div style="display:flex;gap:14px;">
      <div class="bar"></div>
      <div>
        <h1>Relatório de Extensão Universitária</h1>
        <div class="sub">Universidade Federal Rural da Amazônia (UFRA) · Pró-Reitoria de Extensão</div>
        <div class="per">Período: ${esc(meta.periodoLabel)}</div>
      </div>
    </div>
    <div class="meta">Gerado em ${esc(meta.geradoEm)}<br>${splitTxt ? esc(splitTxt) : ''}</div>
  </header>

  <div class="stat-grid">
    ${tile(fmt(t.acoes), 'Ações realizadas', 'cursos + eventos + produtos')}
    ${tile(fmt(t.certificaveis), 'Pessoas certificáveis', 'aptas a certificado')}
    ${tile(fmt(t.municipios), 'Municípios atendidos', `${pct(t.municipios, 144)}% do Pará`)}
    ${tile(`${t.odsCount}/17`, 'ODS contemplados', 'Agenda 2030')}
  </div>
  <div class="stat-grid">
    ${tile(fmt(t.cursos), 'Cursos', `${pct(t.cursos, t.acoes)}% das ações`)}
    ${tile(fmt(t.eventos), 'Eventos', `${pct(t.eventos, t.acoes)}% das ações`)}
    ${tile(fmt(t.produtos), 'Produtos', `${pct(t.produtos, t.acoes)}% das ações`)}
    ${tile(fmt(t.cargaHoraria) + ' h', 'Carga horária', 'total ofertada')}
  </div>

  <div class="section">
    <h2>Cursos, produtos e eventos</h2>
    <div class="desc">Distribuição das ações realizadas no período por tipo.</div>
    ${barras(m.tipo.map(([label, valor]) => ({ label, valor })), { total: t.acoes })}
  </div>

  <div class="section">
    <h2>Concentração das ações por campus</h2>
    <div class="desc">Campus derivado da Unidade Proponente. A sede (institutos de Belém) é agrupada em “Belém”.</div>
    ${barras(campusRows, { total: t.acoes })}
  </div>

  <div class="section">
    <h2>Técnicos, docentes e discentes</h2>
    <div class="desc">Pessoas envolvidas (equipe organizadora + público-alvo) por vínculo — a mesma base dos certificados. Soma = ${fmt(t.certificaveis)}.</div>
    ${barras(vincRows, { total: t.certificaveis })}
  </div>

  <div class="section">
    <h2>Certificados emitidos</h2>
    <div class="desc">Proxy: total de pessoas aptas a certificado (origem: tela “Emitir Certificação/Declaração” do SIGAA). Veja ressalvas ao final.</div>
    <div class="grid2">
      <div>${barras([
        { label: 'Discentes', valor: t.discentes },
        { label: 'Docentes', valor: t.docentes },
        { label: 'Técnicos administrativos', valor: t.tecnicos },
        { label: 'Externos', valor: t.externos },
      ].filter(r => r.valor > 0), { total: t.certificaveis })}</div>
      <div class="kv" style="align-self:center;">
        <p style="margin-bottom:8px;"><b style="font-size:22px;">${fmt(t.certificaveis)}</b> pessoas certificáveis</p>
        <p>Média de <b>${t.acoes ? fmt(Math.round(t.certificaveis / t.acoes)) : 0}</b> por ação.</p>
        <p style="margin-top:6px;">Participantes externos à universidade: <b>${fmt(t.externos)}</b> (${pct(t.externos, t.certificaveis)}% do total).</p>
      </div>
    </div>
  </div>

  <div class="section">
    <h2>Concentração por área temática</h2>
    <div class="desc">Áreas temáticas de extensão (CNPq) das ações no período.</div>
    ${barras(areaTop, { total: t.acoes })}
  </div>

  <div class="section">
    <h2>Concentração por ODS</h2>
    <div class="desc">Objetivos de Desenvolvimento Sustentável (Agenda 2030) associados às ações. Uma ação pode contemplar vários ODS.</div>
    ${barras(odsRows, { pct: false })}
  </div>

  <div class="section">
    <h2>Evolução mês a mês</h2>
    <div class="desc">Ações iniciadas em cada mês do período.</div>
    ${colunas(m.meses)}
  </div>

  <div class="section">
    <h2>Territorialização — Regiões de Integração</h2>
    <div class="desc">Alcance por Região de Integração do Pará (SEPLAN-PA). ${fmt(t.municipios)} municípios distintos atendidos.</div>
    ${barras(riRows, { pct: false })}
  </div>

  <div class="section">
    <h2>Curricularização e modalidade</h2>
    <div class="desc">Ações que contam como Atividade Complementar Curricular Extensionista (ACE) e modalidade dos cursos.</div>
    <p class="kv"><b>${fmt(t.ace)}</b> ações curricularizadas (ACE) — ${t.acePct}% do total. Modalidade dos cursos: ${modalTxt}.</p>
  </div>

  <div class="section grid2">
    <div>
      <h2>Ações com maior público</h2>
      <div class="desc">Top 8 por pessoas certificáveis.</div>
      <table class="rel"><thead><tr><th>Ação</th><th class="c">Tipo</th><th class="c">Campus</th><th class="n">Pessoas</th></tr></thead><tbody>${linhaTop}</tbody></table>
    </div>
    <div>
      <h2>Unidades mais ativas</h2>
      <div class="desc">Top 8 unidades proponentes por nº de ações.</div>
      <table class="rel"><thead><tr><th>Unidade</th><th class="n">Ações</th></tr></thead><tbody>${linhaUni}</tbody></table>
    </div>
  </div>

  <div class="ressalvas">
    <h3>Ressalvas sobre os dados</h3>
    <ul>
      <li><b>Certificados:</b> não existe no sistema um campo “certificados emitidos”. Usamos o total de pessoas aptas a certificado, extraído da tela de Emitir Certificação/Declaração do SIGAA — é o dado disponível, não necessariamente o nº de certificados de fato retirados.</li>
      <li><b>Cobertura da coleta:</b> o relatório considera apenas ações já detalhadas. Cobertura por ano — ${cobTxt}. Ações ainda não coletadas não aparecem nos totais.</li>
      <li><b>Ações sem data de início:</b> ${fmt(m.caveats.semData)} ação(ões) detalhada(s) dos anos do período não têm data de início registrada e ficaram fora do recorte mensal.</li>
      <li><b>Preenchimento de participantes:</b> ${fmt(m.caveats.comParticipantes)} de ${fmt(m.caveats.totalAcoes)} ações do período têm contagem de participantes preenchida (${pct(m.caveats.comParticipantes, m.caveats.totalAcoes)}%). Onde falta, o público é subestimado.</li>
    </ul>
  </div>

  <footer class="rep">Relatório gerado automaticamente a partir do banco do Observatório da Extensão (SIGAA/UFRA) · ${esc(meta.geradoEm)}</footer>

</div>
</body>
</html>
`;
}

// ---------- checkpoint no console ----------
function checkpoint(m, meta) {
  const t = m.totais;
  const l = [];
  l.push(`=== Relatório de Extensão · ${meta.periodoLabel} ===`);
  l.push(`Ações realizadas: ${fmt(t.acoes)}  (Cursos ${t.cursos} | Eventos ${t.eventos} | Produtos ${t.produtos})`);
  l.push(`Pessoas certificáveis: ${fmt(t.certificaveis)}  (Discentes ${fmt(t.discentes)} | Docentes ${fmt(t.docentes)} | Técnicos ${fmt(t.tecnicos)} | Externos ${fmt(t.externos)})`);
  l.push(`Participantes externos: ${fmt(t.externos)} (${pct(t.externos, t.certificaveis)}%)  | público-alvo previsto: ${fmt(t.publicoAtendido)}`);
  l.push(`Carga horária total: ${fmt(t.cargaHoraria)} h | Campi ativos: ${t.campiAtivos} | ACE: ${t.ace} (${t.acePct}%)`);
  l.push(`Municípios: ${t.municipios} (${pct(t.municipios, 144)}% do Pará) | ODS: ${t.odsCount}/17`);
  l.push(`Campus: ${m.campus.map(([k, v]) => `${k}=${v}`).join(' | ')}`);
  l.push(`Top 5 áreas: ${m.area.slice(0, 5).map(([k, v]) => `${k}=${v}`).join(' | ')}`);
  l.push(`Top 5 ODS: ${m.ods.slice(0, 5).map(([n, v]) => `ODS${n}=${v}`).join(' | ')}`);
  l.push(`Top 5 RIs: ${m.ri.slice(0, 5).map(([k, v]) => `${k}=${v}`).join(' | ')}`);
  l.push(`Cobertura: ${Object.entries(m.caveats.cobertura).sort().map(([y, c]) => `${y}=${pct(c.coletadas, c.descoberto)}%`).join(' | ')} | sem data: ${m.caveats.semData} | com participantes: ${m.caveats.comParticipantes}/${m.caveats.totalAcoes}`);
  console.log(l.join('\n'));
}

// Lê e agrega os dados do período — SEM renderizar. Reaproveitável por outros
// formatos de saída (HTML, Word, etc.).
async function computar(iniArg, fimArg) {
  const ini = parseYM(iniArg, { y: 2025, m: 8, ym: '2025-08' });
  const fim = parseYM(fimArg, { y: 2026, m: 6, ym: '2026-06' });
  if (fim.ym < ini.ym) throw new Error(`Período inválido: fim (${fim.ym}) antes do início (${ini.ym}).`);

  const periodoLabel = `${MES_LONG[ini.m - 1]} de ${ini.y} a ${MES_LONG[fim.m - 1]} de ${fim.y}`;
  const agora = new Date();
  const geradoEm = `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}`;
  const meta = { periodoLabel, geradoEm };

  const dados = await coletar(ini, fim);
  const modelo = agregar(dados, ini, fim);
  return { modelo, meta, ini, fim };
}

async function gerar(iniArg, fimArg) {
  const { modelo, meta, ini, fim } = await computar(iniArg, fimArg);
  const html = gerarHTML(modelo, meta);

  const nome = `relatorio-extensao-${MES_ABREV[ini.m - 1]}${ini.y}-${MES_ABREV[fim.m - 1]}${fim.y}.html`;
  const saida = path.join(__dirname, '..', 'site', 'observatorio', nome);
  fs.writeFileSync(saida, html, 'utf8');

  return { modelo, meta, saida, nome };
}

module.exports = { gerar, computar, ODS_NOME, MES_ABREV, fmt, pct, esc };

if (require.main === module) {
  gerar(process.argv[2], process.argv[3])
    .then(r => {
      checkpoint(r.modelo, r.meta);
      console.log(`\nGravado em ${r.saida}`);
      console.log(`Abra o arquivo no navegador e use Imprimir → Salvar como PDF.`);
      console.log(`Online (após deploy): /observatorio/${r.nome}`);
    })
    .catch(e => { console.error('ERRO:', e.message); process.exit(1); });
}
