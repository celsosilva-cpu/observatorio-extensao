#!/usr/bin/env node
/**
 * Versão em Word (.doc) do relatório de extensão por período.
 *
 * Reaproveita o cálculo dos números de gerar-relatorio-periodo.js (função
 * computar) e renderiza um HTML compatível com o Microsoft Word — abre direto
 * no Word como documento A4 editável, mantendo o visual verde, os quadros e as
 * barras. Não precisa de biblioteca externa.
 *
 * Uso:
 *   node scripts/gerar-relatorio-periodo-word.js               # padrão 2025-08 a 2026-06
 *   node scripts/gerar-relatorio-periodo-word.js 2025-08 2026-06
 */
const fs = require('fs');
const path = require('path');
const { computar, ODS_NOME, MES_ABREV, fmt, pct, esc } = require('./gerar-relatorio-periodo');

const GREEN = '#1B7A48', GREEN_DK = '#0C3B24', GREEN_HD = '#0F4E2F', LIGHT = '#E2F1E8', SLATE = '#566761', LINE = '#E7ECEA';

function bar(value, max) {
  const n = Math.max(1, Math.round((value / (max || 1)) * 20));
  return `<span style="color:${GREEN};font-family:'Segoe UI Symbol','Segoe UI'">${'█'.repeat(n)}</span>`;
}
function tabelaBarras(rows, opts = {}) {
  if (!rows.length) return `<p style="color:${SLATE};font-style:italic">Sem dados no período.</p>`;
  const max = Math.max(...rows.map(r => r.valor)) || 1;
  const total = opts.total || rows.reduce((s, r) => s + r.valor, 0);
  const trs = rows.map(r => {
    const p = opts.pct === false ? '' : `<td style="width:8%;text-align:right;color:${SLATE};font-size:8.5pt">${pct(r.valor, total)}%</td>`;
    return `<tr>` +
      `<td style="width:40%;padding:1px 6px 1px 0;font-size:10pt">${esc(r.label)}</td>` +
      `<td style="width:38%;padding:1px 0">${bar(r.valor, max)}</td>` +
      `<td style="width:14%;text-align:right;font-weight:bold;color:${GREEN_HD};font-size:10pt">${fmt(r.valor)}</td>` +
      p + `</tr>`;
  }).join('');
  return `<table border="0" cellspacing="0" cellpadding="0" width="100%" style="border-collapse:collapse">${trs}</table>`;
}
function secao(titulo, desc, corpo) {
  return `<h2 style="font-size:12pt;color:${GREEN_DK};border-bottom:1.5pt solid ${LINE};padding-bottom:2pt;margin:16pt 0 2pt">${esc(titulo)}</h2>` +
    (desc ? `<p style="font-size:8.5pt;color:${SLATE};margin:0 0 6pt">${esc(desc)}</p>` : '') + corpo;
}
function tile(v, l) {
  return `<td style="background:${LIGHT};padding:8pt;border:0.75pt solid ${LINE};width:25%;vertical-align:top">` +
    `<div style="font-size:17pt;font-weight:bold;color:${GREEN_DK}">${v}</div>` +
    `<div style="font-size:8.5pt;color:${SLATE};margin-top:2pt">${esc(l)}</div></td>`;
}
function tilesRow(cells) {
  return `<table border="0" cellspacing="3" cellpadding="0" width="100%"><tr>${cells.join('')}</tr></table>`;
}
function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

function gerarWord(m, meta) {
  const t = m.totais;
  const R = a => a.map(([label, valor]) => ({ label, valor }));
  const campusRows = R(m.campus), vincRows = R(m.vinculo), tipoRows = R(m.tipo), riRows = R(m.ri);
  const areaTop = m.area.slice(0, 8).map(([label, valor]) => ({ label, valor }));
  const areaOutras = m.area.slice(8).reduce((s, [, v]) => s + v, 0);
  if (areaOutras > 0) areaTop.push({ label: `Outras (${m.area.length - 8})`, valor: areaOutras });
  const odsRows = m.ods.map(([n, valor]) => ({ label: `ODS ${n} · ${ODS_NOME[n] || ''}`, valor }));
  const mesesRows = m.meses.map(x => ({ label: x.label, valor: x.valor }));

  const splitTxt = Object.entries(m.splitAno).sort().map(([y, o]) => `${y}: ${fmt(o.acoes)} ações`).join(' · ');
  const cobTxt = Object.entries(m.caveats.cobertura).sort().map(([y, c]) => `${y}: ${pct(c.coletadas, c.descoberto)}% (${fmt(c.coletadas)}/${fmt(c.descoberto)})`).join(' · ') || '—';
  const modalTxt = m.modalidade.length ? m.modalidade.map(([k, v]) => `${esc(k)}: ${fmt(v)}`).join(' · ') : '—';

  const TIPO_PT = { CURSO: 'Curso', EVENTO: 'Evento', PRODUTO: 'Produto' };
  const linhaTop = m.topAcoes.map(a =>
    `<tr><td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};font-size:9.5pt">${esc(a.titulo)}</td>` +
    `<td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};color:${SLATE};font-size:9.5pt">${esc(TIPO_PT[a.tipo] || a.tipo)}</td>` +
    `<td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};color:${SLATE};font-size:9.5pt">${esc(a.campus)}</td>` +
    `<td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};text-align:right;font-weight:bold;font-size:9.5pt">${fmt(a.cert)}</td></tr>`).join('');
  const linhaUni = m.topUnidades.map(([u, v]) =>
    `<tr><td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};font-size:9.5pt">${esc(u)}</td>` +
    `<td style="padding:3pt 6pt;border-bottom:0.5pt solid ${LINE};text-align:right;font-weight:bold;font-size:9.5pt">${fmt(v)}</td></tr>`).join('');

  const th = txt => `<td style="padding:4pt 6pt;border-bottom:1.5pt solid ${LINE};font-size:8pt;color:${SLATE};font-weight:bold;text-transform:uppercase">${txt}</td>`;

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<title>Relatório de Extensão · ${esc(meta.periodoLabel)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
  @page{size:21.0cm 29.7cm;margin:2.0cm 2.0cm;}
  body{font-family:'Segoe UI',Calibri,Arial,sans-serif;color:#16201C;font-size:10pt;line-height:1.35;}
  h1{font-size:19pt;color:${GREEN_DK};margin:0;}
  table{border-collapse:collapse;}
  p{margin:0 0 4pt;}
  ul{margin:4pt 0 0 14pt;}
</style>
</head>
<body>

<table border="0" cellspacing="0" cellpadding="0" width="100%" style="border-bottom:2.25pt solid ${GREEN_HD};margin-bottom:10pt">
  <tr><td style="padding-bottom:8pt">
    <h1>Relatório de Extensão Universitária</h1>
    <p style="font-size:10pt;color:${SLATE};margin-top:3pt">Universidade Federal Rural da Amazônia (UFRA) · Pró-Reitoria de Extensão</p>
    <p style="font-size:11pt;color:${GREEN_HD};font-weight:bold;margin-top:4pt">Período: ${esc(meta.periodoLabel)}</p>
  </td>
  <td style="text-align:right;vertical-align:bottom;font-size:8.5pt;color:${SLATE}">Gerado em ${esc(meta.geradoEm)}<br>${esc(splitTxt)}</td></tr>
</table>

${tilesRow([
    tile(fmt(t.acoes), 'Ações realizadas'),
    tile(fmt(t.certificaveis), 'Pessoas certificáveis'),
    tile(`${fmt(t.municipios)}`, `Municípios (${pct(t.municipios, 144)}% do Pará)`),
    tile(`${t.odsCount}/17`, 'ODS contemplados'),
  ])}
${tilesRow([
    tile(fmt(t.cursos), `Cursos (${pct(t.cursos, t.acoes)}%)`),
    tile(fmt(t.eventos), `Eventos (${pct(t.eventos, t.acoes)}%)`),
    tile(fmt(t.produtos), `Produtos (${pct(t.produtos, t.acoes)}%)`),
    tile(`${fmt(t.cargaHoraria)} h`, 'Carga horária total'),
  ])}

${secao('Cursos, produtos e eventos', 'Distribuição das ações realizadas no período por tipo.', tabelaBarras(tipoRows, { total: t.acoes }))}
${secao('Concentração das ações por campus', 'Campus derivado da Unidade Proponente. A sede (institutos de Belém) é agrupada em “Belém”.', tabelaBarras(campusRows, { total: t.acoes }))}
${secao('Técnicos, docentes e discentes', `Pessoas envolvidas (equipe organizadora + público-alvo) por vínculo — a mesma base dos certificados. Soma = ${fmt(t.certificaveis)}.`, tabelaBarras(vincRows, { total: t.certificaveis }))}
${secao('Certificados emitidos', 'Proxy: total de pessoas aptas a certificado (origem: tela “Emitir Certificação/Declaração” do SIGAA). Veja ressalvas ao final.', tabelaBarras([
    { label: 'Discentes', valor: t.discentes }, { label: 'Docentes', valor: t.docentes },
    { label: 'Técnicos administrativos', valor: t.tecnicos }, { label: 'Externos', valor: t.externos },
  ].filter(r => r.valor > 0), { total: t.certificaveis }) +
    `<p style="font-size:9.5pt;color:${SLATE};margin-top:6pt"><b style="color:${GREEN_HD}">${fmt(t.certificaveis)}</b> pessoas certificáveis · média de <b>${t.acoes ? fmt(Math.round(t.certificaveis / t.acoes)) : 0}</b> por ação · participantes externos à universidade: <b>${fmt(t.externos)}</b> (${pct(t.externos, t.certificaveis)}%).</p>`)}
${secao('Concentração por área temática', 'Áreas temáticas de extensão (CNPq) das ações no período.', tabelaBarras(areaTop, { total: t.acoes }))}
${secao('Concentração por ODS', 'Objetivos de Desenvolvimento Sustentável (Agenda 2030) associados às ações. Uma ação pode contemplar vários ODS.', tabelaBarras(odsRows, { pct: false }))}
${secao('Evolução mês a mês', 'Ações iniciadas em cada mês do período.', tabelaBarras(mesesRows, { pct: false }))}
${secao('Territorialização — Regiões de Integração', `Alcance por Região de Integração do Pará (SEPLAN-PA). ${fmt(t.municipios)} municípios distintos atendidos.`, tabelaBarras(riRows, { pct: false }))}
${secao('Curricularização e modalidade', '', `<p style="font-size:10pt"><b style="color:${GREEN_HD}">${fmt(t.ace)}</b> ações curricularizadas (Atividade Complementar Curricular Extensionista — ACE), ${t.acePct}% do total. Modalidade dos cursos: ${modalTxt}.</p>`)}

${secao('Ações com maior público', 'Top 8 por pessoas certificáveis.',
    `<table border="0" cellspacing="0" cellpadding="0" width="100%"><tr>${th('Ação')}${th('Tipo')}${th('Campus')}<td style="padding:4pt 6pt;border-bottom:1.5pt solid ${LINE};text-align:right;font-size:8pt;color:${SLATE};font-weight:bold;text-transform:uppercase">Pessoas</td></tr>${linhaTop}</table>`)}
${secao('Unidades mais ativas', 'Top 8 unidades proponentes por nº de ações.',
    `<table border="0" cellspacing="0" cellpadding="0" width="100%"><tr>${th('Unidade')}<td style="padding:4pt 6pt;border-bottom:1.5pt solid ${LINE};text-align:right;font-size:8pt;color:${SLATE};font-weight:bold;text-transform:uppercase">Ações</td></tr>${linhaUni}</table>`)}

<table border="0" cellspacing="0" cellpadding="0" width="100%" style="border:0.75pt solid #EBDFC4;background:#FBF6EC;margin-top:16pt">
  <tr><td style="padding:10pt 12pt">
    <p style="font-weight:bold;color:#8A6A1E;font-size:9pt;text-transform:uppercase">Ressalvas sobre os dados</p>
    <ul style="font-size:9pt;color:#6b5518">
      <li><b>Certificados:</b> não existe no sistema um campo “certificados emitidos”. Usamos o total de pessoas aptas a certificado, extraído da tela de Emitir Certificação/Declaração do SIGAA — é o dado disponível, não necessariamente o nº de certificados de fato retirados.</li>
      <li><b>Cobertura da coleta:</b> o relatório considera apenas ações já detalhadas. Cobertura por ano — ${cobTxt}. Ações ainda não coletadas não aparecem nos totais.</li>
      <li><b>Ações sem data de início:</b> ${fmt(m.caveats.semData)} ação(ões) detalhada(s) dos anos do período não têm data de início registrada e ficaram fora do recorte mensal.</li>
      <li><b>Preenchimento de participantes:</b> ${fmt(m.caveats.comParticipantes)} de ${fmt(m.caveats.totalAcoes)} ações do período têm contagem de participantes preenchida (${pct(m.caveats.comParticipantes, m.caveats.totalAcoes)}%). Onde falta, o público é subestimado.</li>
    </ul>
  </td></tr>
</table>

<p style="text-align:center;font-size:8pt;color:${SLATE};margin-top:16pt">Relatório gerado automaticamente a partir do banco do Observatório da Extensão (SIGAA/UFRA) · ${esc(meta.geradoEm)}</p>

</body></html>`;
}

async function gerar(iniArg, fimArg) {
  const { modelo, meta, ini, fim } = await computar(iniArg, fimArg);
  const html = gerarWord(modelo, meta);
  const nome = `Relatorio-Extensao-${cap(MES_ABREV[ini.m - 1])}${ini.y}-${cap(MES_ABREV[fim.m - 1])}${fim.y}.doc`;
  const saida = path.join(__dirname, '..', nome);
  // BOM ajuda o Word a reconhecer UTF-8 (acentos e o caractere de barra █).
  fs.writeFileSync(saida, '﻿' + html, 'utf8');
  return { modelo, meta, saida, nome };
}

module.exports = { gerar };

if (require.main === module) {
  gerar(process.argv[2], process.argv[3])
    .then(r => {
      console.log(`Word gerado: ${r.saida}`);
      console.log('Abra no Microsoft Word (duplo-clique). Se aparecer aviso de formato, é só clicar em “Sim”/“Abrir”.');
    })
    .catch(e => { console.error('ERRO:', e.message); process.exit(1); });
}
