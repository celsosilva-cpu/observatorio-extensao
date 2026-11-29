#!/usr/bin/env node
/**
 * Lista dos DOCENTES que coordenaram ações de extensão em 2025 (escopo da DEC:
 * Cursos, Eventos e Produtos) — os "178 docentes" do Relatório da Chamada MEC.
 *
 * É a mesma apuração de scripts/gerar-nota-mec.js (--com-banco): coordenadores
 * distintos por nome, cruzados com a base de servidores docentes em data-privado/.
 *
 * DADO PESSOAL: a saída (HTML/PDF/CSV) vai para data-privado/ (git-ignored) —
 * NUNCA para site/observatorio/, que é publicado.
 *
 * Uso:
 *   node scripts/listar-docentes-coordenadores.js          # HTML + CSV
 *   node scripts/listar-docentes-coordenadores.js --pdf    # + PDF
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const XLSX = require('xlsx');

const { supa, buscarTudo } = require('./gerar-dados-observatorio');
const { fmt, esc } = require('./gerar-relatorio-periodo');
const { gerarPDF } = require('./gerar-nota-mec');

const ANO = 2025;
const NOSSOS_TIPOS = ['CURSO', 'EVENTO', 'PRODUTO'];
const PRIV = path.join(__dirname, '..', 'data-privado');

function normNome(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
}
const CONECT = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'di', 'du', 'del']);
function tituloCaso(s) {
  return String(s || '').toLowerCase().split(/\s+/)
    .map((w, i) => (i > 0 && CONECT.has(w)) ? w : (w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

// Lê a base de servidores docentes (coluna NOME) → mapa nome-normalizado → nome oficial.
function lerBaseDocentes() {
  const arq = fs.readdirSync(PRIV).find(x => /docente/i.test(x) && /\.(xlsx|xls|csv)$/i.test(x));
  if (!arq) throw new Error('Base de docentes não encontrada em data-privado/.');
  const wb = XLSX.readFile(path.join(PRIV, arq));
  const m = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const map = new Map();
  let col = -1, ini = -1;
  for (let i = 0; i < m.length; i++) {
    const idx = (m[i] || []).findIndex(c => /^nome$/i.test(String(c).trim()));
    if (idx >= 0) { col = idx; ini = i + 1; break; }
  }
  if (col < 0) throw new Error('Coluna "NOME" não encontrada na base de docentes.');
  for (let i = ini; i < m.length; i++) {
    const orig = String((m[i] || [])[col] || '').trim();
    const k = normNome(orig);
    if (k && !map.has(k)) map.set(k, orig);
  }
  return { map, arquivo: arq };
}

async function coletar() {
  const linhas = await buscarTudo(supa(), 'bi_acoes', 'tipo, ano, coordenacao');
  const alvo = linhas.filter(l => Number(l.ano) === ANO && NOSSOS_TIPOS.includes(l.tipo));
  const { map: base, arquivo } = lerBaseDocentes();

  const porCoord = new Map();
  for (const l of alvo) {
    const k = normNome(l.coordenacao);
    if (!k) continue;
    if (!porCoord.has(k)) porCoord.set(k, { n: 0, CURSO: 0, EVENTO: 0, PRODUTO: 0 });
    const e = porCoord.get(k);
    e.n++; e[l.tipo]++;
  }

  const docentes = [...porCoord.entries()]
    .filter(([k]) => base.has(k))
    .map(([k, e]) => ({ nome: tituloCaso(base.get(k)), n: e.n, cursos: e.CURSO, eventos: e.EVENTO, produtos: e.PRODUTO }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  return { docentes, arquivoBase: arquivo, coordenadores: porCoord.size, acoes: alvo.length };
}

function gerarHTML(d, meta) {
  const totalAcoes = d.docentes.reduce((s, x) => s + x.n, 0);
  const rows = d.docentes.map((x, i) => `<tr>
    <td class="idx">${i + 1}</td>
    <td class="nome">${esc(x.nome)}</td>
    <td class="n">${fmt(x.n)}</td>
    <td class="n s">${x.cursos || '—'}</td>
    <td class="n s">${x.eventos || '—'}</td>
    <td class="n s">${x.produtos || '—'}</td>
  </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8" />
<title>Docentes coordenadores de extensão · ${ANO} · UFRA (uso interno)</title>
<style>
  :root{--green-900:#0C3B24;--green-800:#0F4E2F;--green-700:#15683E;--green-600:#1B7A48;--green-100:#E2F1E8;--green-50:#F0F8F3;--ink:#16201C;--slate:#566761;--muted:#8B9A93;--line:#E7ECEA;--amber-bg:#FBF6EC;--amber-line:#EBDFC4;--amber-ink:#8A6A1E;}
  *{box-sizing:border-box;margin:0;padding:0;}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:#fff;line-height:1.4;}
  .page{max-width:820px;margin:0 auto;padding:30px 30px 50px;}
  header.rep{border-bottom:3px solid var(--green-700);padding-bottom:12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;}
  header.rep h1{font-size:19px;color:var(--green-900);letter-spacing:-.3px;}
  header.rep .sub{font-size:12px;color:var(--slate);margin-top:3px;}
  header.rep .meta{font-size:11px;color:var(--muted);text-align:right;white-space:nowrap;}
  .conf{display:inline-block;background:var(--amber-bg);border:1px solid var(--amber-line);color:var(--amber-ink);font-size:10.5px;font-weight:600;padding:6px 11px;border-radius:8px;margin-bottom:14px;}
  p.intro{font-size:12px;color:var(--slate);line-height:1.55;margin-bottom:14px;}
  p.intro b{color:var(--green-800);}
  table.rel{width:100%;border-collapse:collapse;font-size:11.5px;}
  table.rel th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;color:var(--muted);border-bottom:1.5px solid var(--line);padding:6px 8px;font-weight:700;}
  table.rel td{padding:4px 8px;border-bottom:1px solid var(--line);color:var(--ink);}
  table.rel tr{break-inside:avoid;}
  th.n,td.n{text-align:right;font-variant-numeric:tabular-nums;}
  td.idx{color:var(--muted);font-variant-numeric:tabular-nums;width:34px;}
  td.nome{font-weight:500;}
  td.n{font-weight:700;color:var(--green-800);width:70px;}
  td.n.s{font-weight:500;color:var(--slate);width:64px;}
  footer.rep{margin-top:20px;padding-top:12px;border-top:1px solid var(--line);font-size:10px;color:var(--muted);text-align:center;line-height:1.6;}
  @page{size:A4;margin:12mm;}
</style></head>
<body><div class="page">
  <header class="rep">
    <div>
      <h1>Docentes coordenadores de ações de extensão — ${ANO}</h1>
      <div class="sub">UFRA · Pró-Reitoria de Extensão · DEC/PROEX — Cursos, Eventos e Produtos</div>
    </div>
    <div class="meta">Belém (PA), ${esc(meta.geradoEm)}<br>Fonte: Módulo de Extensão do SIGAA</div>
  </header>

  <span class="conf">Documento de uso interno — contém nomes de servidores (dado pessoal). Não publicar.</span>

  <p class="intro"><b>${fmt(d.docentes.length)} docentes distintos</b> coordenaram <b>${fmt(totalAcoes)}</b> ações de extensão (cursos, eventos e produtos) em ${ANO}. A lista é obtida cruzando o coordenador de cada ação (nome no SIGAA) com a base de servidores docentes ativos da UFRA; ordenada alfabeticamente. Não inclui os 20 coordenadores técnico-administrativos nem os 5 nomes não localizados na base.</p>

  <table class="rel">
    <thead><tr>
      <th style="width:34px">#</th><th>Docente</th>
      <th class="n">Ações</th><th class="n">Cursos</th><th class="n">Eventos</th><th class="n">Produtos</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <footer class="rep">
    Gerado por <code>scripts/listar-docentes-coordenadores.js</code> · base de docentes: <code>${esc(d.arquivoBase)}</code>.<br>
    ${fmt(d.docentes.length)} docentes de ${fmt(d.coordenadores)} coordenadores distintos (${fmt(d.acoes)} ações de ${ANO}) · gerado em ${esc(meta.geradoEm)}.
  </footer>
</div></body></html>`;
}

async function main() {
  const pdf = process.argv.includes('--pdf');
  const d = await coletar();

  const agora = new Date();
  const meta = { geradoEm: `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}` };

  // HTML (privado)
  const htmlPath = path.join(PRIV, 'docentes-coordenadores-2025.html');
  fs.writeFileSync(htmlPath, gerarHTML(d, meta), 'utf8');

  // CSV (privado)
  const csv = ['nome;acoes;cursos;eventos;produtos',
    ...d.docentes.map(x => `${x.nome.replace(/;/g, ',')};${x.n};${x.cursos};${x.eventos};${x.produtos}`)].join('\r\n');
  const csvPath = path.join(PRIV, 'docentes-coordenadores-2025.csv');
  fs.writeFileSync(csvPath, '﻿' + csv, 'utf8');

  console.log(`=== Docentes coordenadores de extensão ${ANO} (DEC) ===`);
  console.log(`Docentes: ${d.docentes.length} | coordenadores distintos: ${d.coordenadores} | ações: ${d.acoes}`);
  console.log(`HTML: ${htmlPath}`);
  console.log(`CSV : ${csvPath}`);

  if (pdf) {
    const pdfPath = path.join(PRIV, 'Docentes-Coordenadores-Extensao-2025.pdf');
    try { await gerarPDF(htmlPath, pdfPath); console.log(`PDF : ${pdfPath}`); }
    catch (err) { console.warn(`AVISO: PDF não gerado (${err.message}). Abra o HTML e Imprimir → Salvar como PDF.`); }
  }
}

if (require.main === module) {
  main().catch(err => { console.error('ERRO:', err.message); process.exit(1); });
}
