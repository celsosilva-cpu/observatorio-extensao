#!/usr/bin/env node
/**
 * Tabela das Atividades Complementares Curriculares Extensionistas (ACCE) da UFRA.
 *
 * Lista TODAS as ações de extensão que, no SIGAA, respondem "Sim" ao campo
 * "A ação é uma Atividade Complementar Curricular Extensionista" — ou seja, as
 * ações curricularizadas (o mesmo recorte que o relatório da Chamada MEC chamou
 * de "ACE"). Gera um HTML autocontido (sem CDN) e, com --pdf, o PDF.
 *
 * Uso:
 *   node scripts/gerar-tabela-atividades-complementares.js          # HTML
 *   node scripts/gerar-tabela-atividades-complementares.js --pdf    # + PDF
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { supa, buscarTudo, campusDeUnidade } = require('./gerar-dados-observatorio');
const { fmt, pct, esc } = require('./gerar-relatorio-periodo');
const { gerarPDF } = require('./gerar-nota-mec');

const ROTULO_TIPO = { CURSO: 'Curso', EVENTO: 'Evento', PRODUTO: 'Produto' };
const plural = (n, s, p) => `${fmt(n)} ${n === 1 ? s : p}`;

// area_principal vem em CAIXA ALTA no banco; deixa em Caixa de Título para leitura.
function tituloCaso(s) {
  return String(s || '').toLowerCase().replace(/(^|\s|-|\/)([a-zà-ú])/g, (_, sep, c) => sep + c.toUpperCase());
}

async function coletar() {
  const linhas = await buscarTudo(supa(), 'bi_acoes',
    'codigo, titulo, tipo, tipo_especifico, area_principal, unidade, ano, situacao, carga_horaria_horas, atividade_complementar');
  return linhas
    .filter(l => l.atividade_complementar === true)
    .map(l => ({
      codigo: l.codigo || '',
      titulo: l.titulo || '(sem título)',
      tipo: l.tipo || '',
      tipoEsp: l.tipo_especifico || '',
      area: l.area_principal ? tituloCaso(l.area_principal) : '—',
      campus: campusDeUnidade(l.unidade) || '—',
      ano: Number(l.ano) || null,
      situacao: l.situacao ? tituloCaso(l.situacao) : '—',
      ch: Number(l.carga_horaria_horas) || 0,
    }))
    // ano desc, depois campus, depois código
    .sort((a, b) => (b.ano - a.ano) || a.campus.localeCompare(b.campus, 'pt-BR') || a.codigo.localeCompare(b.codigo, 'pt-BR'));
}

function linha(a) {
  return `<tr>
    <td class="cod">${esc(a.codigo)}</td>
    <td class="tit">${esc(a.titulo)}</td>
    <td>${esc(ROTULO_TIPO[a.tipo] || a.tipo)}${a.tipoEsp ? `<span class="sub">${esc(tituloCaso(a.tipoEsp))}</span>` : ''}</td>
    <td>${esc(a.area)}</td>
    <td>${esc(a.campus)}</td>
    <td class="ch">${a.ch ? fmt(a.ch) + ' h' : '—'}</td>
    <td class="sit">${esc(a.situacao)}</td>
  </tr>`;
}

function grupoAno(ano, acoes) {
  const rows = acoes.map(linha).join('');
  const porTipo = { CURSO: 0, EVENTO: 0, PRODUTO: 0 };
  acoes.forEach(a => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
  const chTotal = acoes.reduce((s, a) => s + a.ch, 0);
  return `
    <div class="ano-head">
      <span class="ano">${ano}</span>
      <span class="ano-meta">${plural(acoes.length, 'ação', 'ações')} · ${plural(porTipo.EVENTO, 'evento', 'eventos')} · ${plural(porTipo.CURSO, 'curso', 'cursos')} · ${plural(porTipo.PRODUTO, 'produto', 'produtos')} · ${fmt(chTotal)} h</span>
    </div>
    <table class="rel">
      <thead><tr>
        <th style="width:9%">Código</th><th style="width:37%">Título</th><th style="width:13%">Tipo</th>
        <th style="width:13%">Área</th><th style="width:13%">Campus</th><th style="width:7%">CH</th><th style="width:8%">Situação</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function gerarHTML(acoes, meta) {
  const anos = [...new Set(acoes.map(a => a.ano))].sort((a, b) => b - a);
  const grupos = anos.map(ano => grupoAno(ano, acoes.filter(a => a.ano === ano))).join('');
  const total = acoes.length;
  const porTipo = { CURSO: 0, EVENTO: 0, PRODUTO: 0 };
  acoes.forEach(a => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
  const porAno = anos.map(ano => `${ano}: ${acoes.filter(a => a.ano === ano).length}`).join(' · ');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Atividades Complementares Curriculares Extensionistas · UFRA</title>
<style>
  :root{
    --green-900:#0C3B24;--green-800:#0F4E2F;--green-700:#15683E;--green-600:#1B7A48;
    --green-100:#E2F1E8;--green-50:#F0F8F3;--ink:#16201C;--slate:#566761;--muted:#8B9A93;
    --line:#E7ECEA;--bg:#EEF2F0;
  }
  *{box-sizing:border-box;margin:0;padding:0;}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg);line-height:1.4;}
  .page{max-width:900px;margin:0 auto;padding:32px 30px 56px;background:#fff;}
  header.rep{border-bottom:3px solid var(--green-700);padding-bottom:14px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;}
  header.rep h1{font-size:20px;color:var(--green-900);letter-spacing:-.3px;line-height:1.15;}
  header.rep .sub{font-size:12.5px;color:var(--slate);margin-top:4px;font-weight:500;}
  header.rep .meta{font-size:11px;color:var(--muted);text-align:right;white-space:nowrap;}
  p.intro{font-size:12px;color:var(--slate);line-height:1.55;margin-bottom:14px;}
  p.intro b{color:var(--green-800);}
  .stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;}
  .tile{border:1px solid var(--line);border-radius:11px;padding:11px 13px;background:var(--green-50);}
  .tile.hero{background:linear-gradient(150deg,var(--green-700),var(--green-900));border:none;}
  .tile.hero .tv,.tile.hero .tl{color:#fff;}
  .tv{font-size:22px;font-weight:700;color:var(--green-900);letter-spacing:-.5px;line-height:1;font-variant-numeric:tabular-nums;}
  .tl{font-size:11px;color:var(--slate);font-weight:600;margin-top:4px;}
  .ano-head{display:flex;align-items:baseline;gap:12px;margin:18px 0 7px;padding-bottom:5px;border-bottom:2px solid var(--green-100);break-after:avoid;}
  .ano-head .ano{font-size:15px;font-weight:700;color:var(--green-800);font-variant-numeric:tabular-nums;}
  .ano-head .ano-meta{font-size:11px;color:var(--muted);}
  table.rel{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:8px;}
  table.rel th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;color:var(--muted);border-bottom:1.5px solid var(--line);padding:5px 7px;font-weight:700;}
  table.rel td{padding:5px 7px;border-bottom:1px solid var(--line);color:var(--ink);vertical-align:top;line-height:1.35;}
  table.rel tr{break-inside:avoid;}
  td.cod{font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--green-800);font-weight:600;}
  td.tit{color:var(--ink);}
  td.ch{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--slate);}
  td.sit{color:var(--slate);font-size:10px;}
  .sub{display:block;font-size:9.5px;color:var(--muted);}
  footer.rep{margin-top:22px;padding-top:12px;border-top:1px solid var(--line);font-size:10px;color:var(--muted);text-align:center;line-height:1.6;}
  @page{size:A4;margin:12mm;}
  @media print{ body{background:#fff;} .page{max-width:none;margin:0;padding:0;} }
</style>
</head>
<body>
<div class="page">
  <header class="rep">
    <div>
      <h1>Atividades Complementares Curriculares Extensionistas</h1>
      <div class="sub">Universidade Federal Rural da Amazônia (UFRA) · Pró-Reitoria de Extensão · DEC/PROEX</div>
    </div>
    <div class="meta">Belém (PA), ${esc(meta.geradoEm)}<br>Fonte: Módulo de Extensão do SIGAA</div>
  </header>

  <p class="intro">Relação de todas as ações de extensão marcadas no SIGAA como <b>Atividade Complementar Curricular Extensionista</b> (campo "A ação é uma Atividade Complementar Curricular Extensionista: Sim") — ou seja, as ações efetivamente <b>curricularizadas</b>. Total de <b>${fmt(total)}</b> ações (${esc(porAno)}).</p>

  <div class="stat-grid">
    ${`<div class="tile hero"><div class="tv">${fmt(total)}</div><div class="tl">Atividades Complementares</div></div>`}
    ${`<div class="tile"><div class="tv">${fmt(porTipo.EVENTO)}</div><div class="tl">Eventos</div></div>`}
    ${`<div class="tile"><div class="tv">${fmt(porTipo.CURSO)}</div><div class="tl">Cursos</div></div>`}
    ${`<div class="tile"><div class="tv">${fmt(porTipo.PRODUTO)}</div><div class="tl">Produtos</div></div>`}
  </div>

  ${grupos}

  <footer class="rep">
    Elaborado a partir de extração do Módulo de Extensão do SIGAA (<code>scripts/gerar-tabela-atividades-complementares.js</code>).<br>
    ${fmt(total)} ações com "Atividade Complementar Curricular Extensionista = Sim" · gerado em ${esc(meta.geradoEm)}.
  </footer>
</div>
</body>
</html>`;
}

async function main() {
  const pdf = process.argv.includes('--pdf');
  const acoes = await coletar();

  const agora = new Date();
  const meta = {
    geradoEm: `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}`,
  };

  const html = gerarHTML(acoes, meta);
  const saida = path.join(__dirname, '..', 'site', 'observatorio', 'atividades-complementares.html');
  fs.writeFileSync(saida, html, 'utf8');

  // checkpoint
  const porAno = {}; const porTipo = {};
  acoes.forEach(a => { porAno[a.ano] = (porAno[a.ano] || 0) + 1; porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
  console.log(`=== Atividades Complementares Curriculares Extensionistas ===`);
  console.log(`Total: ${acoes.length} | por ano: ${JSON.stringify(porAno)} | por tipo: ${JSON.stringify(porTipo)}`);
  console.log(`HTML gravado em ${saida}`);

  if (pdf) {
    const destino = path.join(__dirname, '..', 'Atividades-Complementares-Extensao.pdf');
    try {
      await gerarPDF(saida, destino);
      console.log(`PDF  gravado em ${destino}`);
    } catch (err) {
      console.warn(`AVISO: não foi possível gerar o PDF (${err.message}). Abra o HTML e Imprimir → Salvar como PDF.`);
    }
  }
}

if (require.main === module) {
  main().catch(err => { console.error('ERRO:', err.message); process.exit(1); });
}
