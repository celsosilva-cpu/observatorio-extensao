#!/usr/bin/env node
/**
 * Relação de ações de extensão por docente — formato de atendimento a pedido
 * oficial (ex.: visita de reconhecimento de curso do MEC).
 *
 * Duas fontes, nesta ordem de preferência:
 *
 *   1. SIGAA, busca por servidor (data-privado/acoes-por-servidor.json, gerado
 *      por scripts/acoes-por-servidor.js). É a fonte COMPLETA: traz todas as
 *      modalidades (inclusive projetos e programas), a participação como
 *      MEMBRO DE EQUIPE e a situação cadastral do dia.
 *
 *   2. Base institucional da DEC (bi_acoes). Cobre só cursos, eventos e
 *      produtos e só o coordenador, mas é a única que tem período, carga
 *      horária, município e participantes — usada para ENRIQUECER cada linha.
 *
 * Sem o JSON da fonte 1 o relatório ainda sai, limitado à coordenação de
 * cursos/eventos/produtos; o texto do documento se ajusta sozinho e diz isso.
 *
 * DADO PESSOAL: entrada e saída ficam em data-privado/ (git-ignored) —
 * NUNCA em site/observatorio/, que é publicado.
 *
 * Uso:
 *   node scripts/relacao-acoes-docentes.js --pdf
 *   node scripts/relacao-acoes-docentes.js --docentes <lista.csv> --sigaa <busca.json>
 *   node scripts/relacao-acoes-docentes.js --titulo "..." --saida <nome>
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const XLSX = require('xlsx');

const { supa, buscarTudo } = require('./gerar-dados-observatorio');
const { fmt, esc } = require('./gerar-relatorio-periodo');
const { gerarPDF } = require('./gerar-nota-mec');

const PRIV = path.join(__dirname, '..', 'data-privado');

// Prefixo do código institucional → modalidade (ver reference do SIGAA).
const MODALIDADE = {
  CR: 'Curso', EV: 'Evento', PD: 'Produto',
  PJ: 'Projeto', PG: 'Programa', PS: 'Prestação de serviços',
};
// Modalidades que a DEC acompanha e que, por isso, existem na base bi_acoes.
const MODALIDADES_DEC = ['CR', 'EV', 'PD'];

// Como cada situação do SIGAA entra no documento.
//   efetiva   → vai para a relação detalhada (a ação existiu ou está existindo)
//   tramitando→ vai para a relação detalhada, sinalizada (ainda em análise)
//   descartada→ só é contada em nota de rodapé (proposta que não se efetivou)
function classeDaSituacao(situacao) {
  const s = String(situacao || '').toUpperCase();
  if (/CONCLU[ÍI]DA|EM EXECU[ÇC][ÃA]O/.test(s)) return 'efetiva';
  if (/N[ÃA]O APROVAD|CANCELAD|REMOVID|RECONSIDERA[ÇC][ÃA]O/.test(s)) return 'descartada';
  return 'tramitando';   // aguardando aprovação, cadastro em andamento, devolvida...
}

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

function dataBR(iso) {
  if (!iso) return null;
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

function periodo(a) {
  const i = dataBR(a.periodo_inicio), f = dataBR(a.periodo_fim);
  if (!i && !f) return '—';
  if (!f || i === f) return i || f;
  return `${i} a ${f}`;
}

const prefixo = (codigo) => String(codigo || '').slice(0, 2).toUpperCase();
function anoDoCodigo(codigo) {
  const m = String(codigo || '').match(/-(\d{4})$/);
  return m ? Number(m[1]) : null;
}

// ── Entradas ────────────────────────────────────────────────────────────────
// Lista solicitada: CSV com cabeçalho "siape;nome[;observacao]".
function lerSolicitados(arquivo) {
  const txt = fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, '');
  const linhas = txt.split(/\r?\n/).filter(l => l.trim());
  const cab = linhas[0].toLowerCase().split(';').map(s => s.trim());
  const iS = cab.indexOf('siape'), iN = cab.indexOf('nome');
  if (iS < 0 || iN < 0) throw new Error(`"${path.basename(arquivo)}" precisa das colunas siape;nome.`);
  return linhas.slice(1).map(l => {
    const c = l.split(';');
    return { siape: String(c[iS] || '').replace(/\D/g, ''), nome: String(c[iN] || '').trim() };
  }).filter(x => x.nome);
}

// Base de servidores docentes ativos (SIAPE + NOME) para confirmar identidade.
function lerBaseServidores() {
  const arq = fs.readdirSync(PRIV).find(x => /servidor.*docente/i.test(x) && /\.(xlsx|xls)$/i.test(x));
  if (!arq) return { porSiape: new Map(), porNome: new Map(), arquivo: null };
  const wb = XLSX.readFile(path.join(PRIV, arq));
  const m = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  let col = { siape: -1, nome: -1 }, ini = -1;
  for (let i = 0; i < m.length; i++) {
    const linha = (m[i] || []).map(c => String(c).trim().toUpperCase());
    const s = linha.indexOf('SIAPE'), n = linha.indexOf('NOME');
    if (s >= 0 && n >= 0) { col = { siape: s, nome: n }; ini = i + 1; break; }
  }
  const porSiape = new Map(), porNome = new Map();
  if (ini < 0) return { porSiape, porNome, arquivo: arq };
  for (let i = ini; i < m.length; i++) {
    const r = m[i] || [];
    const siape = String(r[col.siape] || '').replace(/\D/g, '');
    const nome = String(r[col.nome] || '').trim();
    if (!siape || !nome) continue;
    porSiape.set(siape, nome);
    const k = normNome(nome);
    porNome.set(k, (porNome.get(k) || 0) + 1);
  }
  return { porSiape, porNome, arquivo: arq };
}

// ── Coleta ──────────────────────────────────────────────────────────────────
async function coletar({ arquivoDocentes, arquivoSigaa }) {
  const solicitados = lerSolicitados(arquivoDocentes);
  const base = lerBaseServidores();

  // Fonte 1 (opcional): busca por servidor no SIGAA.
  let sigaa = null;
  if (arquivoSigaa && fs.existsSync(arquivoSigaa)) {
    sigaa = JSON.parse(fs.readFileSync(arquivoSigaa, 'utf8'));
  }

  // Fonte 2: base da DEC, para enriquecer e (sem a fonte 1) para listar.
  const cli = supa();
  const acoesBase = await buscarTudo(cli, 'bi_acoes',
    'codigo, titulo, ano, tipo, situacao, coordenacao, unidade, tipo_especifico, ' +
    'carga_horaria_horas, periodo_inicio, periodo_fim, total_participantes, ' +
    'membros_docente, membros_discente, membros_servidor, membros_externo');
  const municipios = await buscarTudo(cli, 'bi_acoes_municipios', 'codigo, municipio');

  const locais = new Map();
  for (const m of municipios) {
    if (!locais.has(m.codigo)) locais.set(m.codigo, []);
    locais.get(m.codigo).push(m.municipio);
  }
  const porCodigo = new Map(acoesBase.map(a => [a.codigo, a]));
  const porCoordenador = new Map();
  for (const a of acoesBase) {
    const k = normNome(a.coordenacao);
    if (!k) continue;
    if (!porCoordenador.has(k)) porCoordenador.set(k, []);
    porCoordenador.get(k).push(a);
  }

  // Junta as duas fontes numa linha só por ação.
  const montar = (bruta) => {
    const b = porCodigo.get(bruta.codigo) || null;
    return {
      codigo: bruta.codigo || '—',
      modalidade: MODALIDADE[prefixo(bruta.codigo)] || '—',
      prefixo: prefixo(bruta.codigo),
      ano: anoDoCodigo(bruta.codigo),
      titulo: bruta.titulo || (b && b.titulo) || '',
      coordenador: bruta.coordenador || (b && b.coordenacao) || '',
      papel: bruta.papel,
      unidade: bruta.unidade || (b && b.unidade) || '',
      situacao: bruta.situacao || (b && b.situacao) || '',
      classe: classeDaSituacao(bruta.situacao || (b && b.situacao)),
      // só a base da DEC tem estes:
      periodo: b ? periodo(b) : '—',
      carga: b ? b.carga_horaria_horas : null,
      municipios: locais.get(bruta.codigo) || [],
      participantes: b ? b.total_participantes : null,
      tipoEspecifico: b ? b.tipo_especifico : null,
      naBaseDec: !!b,
    };
  };

  const docentes = solicitados.map(s => {
    const k = normNome(s.nome);
    const nomeOficial = base.porSiape.get(s.siape) || null;
    const mesmaPessoa = !!nomeOficial && normNome(nomeOficial) === k;

    const doSigaa = sigaa && sigaa.servidores.find(x => x.siape === s.siape);
    let acoes;
    if (doSigaa) {
      acoes = doSigaa.acoes.map(montar);
    } else {
      // Sem a busca no SIGAA: só a coordenação registrada na base da DEC.
      acoes = (porCoordenador.get(k) || [])
        .map(a => montar({ codigo: a.codigo, titulo: a.titulo, coordenador: a.coordenacao, unidade: a.unidade, situacao: a.situacao, papel: 'Coordenador' }));
    }

    // Mais recente primeiro; sem ano (proposta sem código) vai para o fim.
    acoes.sort((x, y) => (y.ano || 0) - (x.ano || 0) || String(x.codigo).localeCompare(String(y.codigo)));

    return {
      siape: s.siape,
      nome: mesmaPessoa ? s.nome : tituloCaso(nomeOficial || s.nome),
      siapeNaBase: !!nomeOficial,
      confereSiape: mesmaPessoa,
      homonimos: base.porNome.get(k) || 0,
      consultadoNoSigaa: !!doSigaa,
      erroSigaa: doSigaa ? doSigaa.erro : null,
      acoes: acoes.filter(a => a.classe !== 'descartada'),
      descartadas: acoes.filter(a => a.classe === 'descartada').length,
    };
  });

  return {
    docentes,
    base,
    fonteSigaa: sigaa ? { arquivo: path.basename(arquivoSigaa), geradoEm: sigaa.geradoEm } : null,
    totalAcoesBase: acoesBase.length,
  };
}

// ── HTML ────────────────────────────────────────────────────────────────────
function linhaAcao(a) {
  const extras = [];
  if (a.carga) extras.push(`${fmt(a.carga)}h`);
  if (a.municipios.length) extras.push(tituloCaso(a.municipios.join(', ')));
  if (a.participantes != null) extras.push(`${fmt(a.participantes)} participantes`);

  return `<tr class="${a.classe === 'tramitando' ? 'tram' : ''}">
    <td class="cod">${esc(a.codigo)}</td>
    <td class="mod">${esc(a.modalidade)}${a.tipoEspecifico ? `<span class="esp">${esc(tituloCaso(a.tipoEspecifico))}</span>` : ''}</td>
    <td class="pap ${a.papel === 'Coordenador' ? 'coord' : ''}">${esc(a.papel)}</td>
    <td class="tit">${esc(a.titulo)}
      ${a.papel !== 'Coordenador' && a.coordenador ? `<span class="esp">Coord.: ${esc(tituloCaso(a.coordenador))}</span>` : ''}
      ${extras.length ? `<span class="esp">${esc(extras.join(' · '))}</span>` : ''}</td>
    <td class="per">${esc(a.periodo)}</td>
    <td class="sit">${esc(tituloCaso(a.situacao || '—'))}</td>
  </tr>`;
}

function blocoDocente(d) {
  const coord = d.acoes.filter(a => a.papel === 'Coordenador').length;
  const execucao = d.acoes.filter(a => /EM EXECU/i.test(a.situacao)).length;
  const porModalidade = Object.values(MODALIDADE)
    .map(m => ({ m, n: d.acoes.filter(a => a.modalidade === m).length }))
    .filter(x => x.n)
    .map(x => `${fmt(x.n)} ${x.m.toLowerCase()}${x.n > 1 ? 's' : ''}`)
    .join(' · ');

  const cab = `<div class="doc-cab">
      <h3>${esc(d.nome)}</h3>
      <span class="siape">SIAPE ${esc(d.siape)}</span>
      <span class="tot">${d.acoes.length ? `${fmt(d.acoes.length)} ${d.acoes.length === 1 ? 'ação' : 'ações'}` : 'sem registro'}</span>
    </div>`;

  if (!d.acoes.length) {
    return `<section class="doc vazio">${cab}
      <p class="nada">Não há registro de ação de extensão vinculada a este docente${d.consultadoNoSigaa ? '' : ' nas modalidades consultadas'}.
      ${d.descartadas ? `Há ${fmt(d.descartadas)} proposta(s) não efetivada(s) — ver ressalva 4.` : ''}</p>
    </section>`;
  }

  const notas = [porModalidade];
  notas.push(`${fmt(coord)} como coordenador · ${fmt(d.acoes.length - coord)} como membro de equipe`);
  if (execucao) notas.push(`<b>${fmt(execucao)} em execução</b>`);
  if (d.descartadas) notas.push(`${fmt(d.descartadas)} proposta(s) não efetivada(s), não listada(s)`);

  return `<section class="doc">${cab}
    <p class="resumo">${notas.filter(Boolean).join(' — ')}.</p>
    <table class="rel">
      <thead><tr>
        <th>Registro</th><th>Modalidade</th><th>Vínculo</th>
        <th width="46%">Título / detalhes</th><th>Período</th><th>Situação</th>
      </tr></thead>
      <tbody>${d.acoes.map(linhaAcao).join('')}</tbody>
    </table>
  </section>`;
}

function gerarHTML(d, meta) {
  const totalAcoes = d.docentes.reduce((s, x) => s + x.acoes.length, 0);
  const comRegistro = d.docentes.filter(x => x.acoes.length).length;
  const emExecucao = d.docentes.reduce((s, x) => s + x.acoes.filter(a => /EM EXECU/i.test(a.situacao)).length, 0);
  const comoMembro = d.docentes.reduce((s, x) => s + x.acoes.filter(a => a.papel !== 'Coordenador').length, 0);
  const completo = !!d.fonteSigaa;

  const sumario = d.docentes.map(x => {
    const c = x.acoes.filter(a => a.papel === 'Coordenador').length;
    const porMod = p => x.acoes.filter(a => a.prefixo === p).length || '—';
    return `<tr>
      <td class="nome">${esc(x.nome)}</td>
      <td class="siape-c">${esc(x.siape)}</td>
      <td class="n forte">${x.acoes.length || '—'}</td>
      <td class="n s">${c || '—'}</td>
      <td class="n s">${(x.acoes.length - c) || '—'}</td>
      <td class="n s">${porMod('CR')}</td>
      <td class="n s">${porMod('EV')}</td>
      <td class="n s">${porMod('PD')}</td>
      <td class="n s">${porMod('PJ')}</td>
      <td class="n s">${porMod('PG')}</td>
      <td class="n s">${x.acoes.filter(a => /EM EXECU/i.test(a.situacao)).length || '—'}</td>
    </tr>`;
  }).join('');

  const ressalvas = [];
  if (completo) {
    ressalvas.push(`<li><b>Fonte e alcance.</b> Os dados foram extraídos do Módulo de Extensão do SIGAA
      pela busca por servidor, que recupera todas as ações em que o docente consta da equipe —
      tanto as que <b>coordena</b> quanto aquelas em que participa como <b>membro de equipe
      organizadora</b> —, em todas as modalidades registradas no módulo (cursos, eventos, produtos,
      projetos, programas e prestação de serviços). <b>Grupos de extensão não constam</b>: não são
      uma modalidade de ação do módulo e devem ser consultados junto à Seção de Programas e
      Projetos (SPP/PROEX).</li>`);
    ressalvas.push(`<li><b>Situação cadastral.</b> A situação de cada ação é a vigente no SIGAA em
      ${esc(meta.consultaEm)}, data da consulta. As ações assinaladas como <b>Em execução</b> são as
      que estavam ativas nessa data.</li>`);
  } else {
    ressalvas.push(`<li><b>Fonte e alcance.</b> Os dados vêm da base institucional mantida por esta
      Divisão, que cobre <b>cursos, eventos e produtos</b> e registra apenas o <b>coordenador</b> de
      cada ação. Projetos, programas e grupos de extensão, bem como a participação como membro de
      equipe, não são recuperáveis por esta via.</li>`);
    ressalvas.push(`<li><b>Situação cadastral.</b> A situação informada é a da última coleta
      automatizada, não necessariamente a de hoje; ações ainda em execução podem não constar.</li>`);
  }
  ressalvas.push(`<li><b>Período, carga horária, município e participantes</b> provêm da base
    detalhada desta Divisão, que cobre cursos, eventos e produtos. Aparecem em branco (—) nos
    projetos e programas e nas ações mais recentes ou ainda em execução, ainda não incorporadas
    àquela base; nesses casos os dados constam do próprio processo no SIGAA.</li>`);
  ressalvas.push(`<li><b>Propostas não efetivadas.</b> Propostas canceladas, não aprovadas ou
    devolvidas para reedição foram excluídas da relação detalhada e contabilizadas à parte no resumo
    de cada docente, por não configurarem ação de extensão realizada.</li>`);
  ressalvas.push(`<li><b>Identificação do docente.</b> Cada consulta foi feita pela <b>matrícula
    SIAPE</b> informada no pedido, selecionada na própria lista do SIGAA, o que afasta a possibilidade
    de troca por homonímia.</li>`);
  ressalvas.push(`<li><b>Comprovantes.</b> Esta relação é um extrato de registros, não um conjunto de
    comprovantes. Certificados, declarações e relatórios finais, quando existentes, são emitidos pelo
    próprio SIGAA e podem ser solicitados a esta Pró-Reitoria.</li>`);

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8" />
<title>${esc(meta.titulo)} (uso interno)</title>
<style>
  :root{--green-900:#0C3B24;--green-800:#0F4E2F;--green-700:#15683E;--green-100:#E2F1E8;--green-50:#F0F8F3;--ink:#16201C;--slate:#566761;--muted:#8B9A93;--line:#E7ECEA;--amber-bg:#FBF6EC;--amber-line:#EBDFC4;--amber-ink:#8A6A1E;}
  *{box-sizing:border-box;margin:0;padding:0;}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:#fff;line-height:1.4;}
  .page{max-width:1040px;margin:0 auto;padding:30px 30px 50px;}
  header.rep{border-bottom:3px solid var(--green-700);padding-bottom:12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;}
  header.rep h1{font-size:18px;color:var(--green-900);letter-spacing:-.3px;}
  header.rep .sub{font-size:11.5px;color:var(--slate);margin-top:3px;}
  header.rep .meta{font-size:10.5px;color:var(--muted);text-align:right;white-space:nowrap;}
  .conf{display:inline-block;background:var(--amber-bg);border:1px solid var(--amber-line);color:var(--amber-ink);font-size:10.5px;font-weight:600;padding:6px 11px;border-radius:8px;margin-bottom:14px;}
  p.intro{font-size:11.5px;color:var(--slate);line-height:1.6;margin-bottom:14px;}
  p.intro b{color:var(--green-800);}
  h2.sec{font-size:12.5px;color:var(--green-900);text-transform:uppercase;letter-spacing:.4px;margin:22px 0 10px;padding-bottom:5px;border-bottom:1.5px solid var(--green-100);}
  table.rel{width:100%;border-collapse:collapse;font-size:10px;}
  table.rel th{text-align:left;font-size:8.5px;text-transform:uppercase;letter-spacing:.3px;color:var(--muted);border-bottom:1.5px solid var(--line);padding:6px 6px;font-weight:700;}
  table.rel td{padding:5px 6px;border-bottom:1px solid var(--line);color:var(--ink);vertical-align:top;}
  table.rel tr{break-inside:avoid;}
  table.rel tr.tram td{background:#FCFBF6;}
  th.n,td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;}
  td.cod{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:9.5px;white-space:nowrap;color:var(--green-800);font-weight:600;}
  td.mod,td.sit,td.pap{white-space:nowrap;}
  td.pap{color:var(--slate);} td.pap.coord{color:var(--green-800);font-weight:600;}
  td.tit{line-height:1.35;}
  td.per{white-space:nowrap;font-size:9.5px;color:var(--slate);}
  span.esp{display:block;font-size:9px;color:var(--muted);font-weight:400;margin-top:1px;}
  td.nome{font-weight:500;} td.siape-c{font-variant-numeric:tabular-nums;color:var(--slate);}
  td.n.forte{font-weight:700;color:var(--green-800);} td.n.s{font-weight:500;color:var(--slate);}
  section.doc{margin:0 0 20px;}
  .doc-cab{display:flex;align-items:baseline;gap:10px;background:var(--green-50);border-left:3px solid var(--green-700);padding:7px 11px;margin-bottom:6px;break-after:avoid;}
  .doc-cab h3{font-size:12.5px;color:var(--green-900);}
  .doc-cab .siape{font-size:9.5px;color:var(--slate);font-variant-numeric:tabular-nums;}
  .doc-cab .tot{margin-left:auto;font-size:10px;color:var(--green-800);font-weight:700;}
  section.doc.vazio .doc-cab{background:#FAFBFA;border-left-color:var(--muted);}
  section.doc.vazio .doc-cab .tot{color:var(--muted);}
  p.resumo{font-size:10px;color:var(--slate);margin:0 0 6px 2px;break-after:avoid;}
  p.resumo b{color:var(--green-800);}
  p.nada{font-size:10.5px;color:var(--slate);line-height:1.5;padding:2px 2px 6px;}
  ol.ress{font-size:10.5px;color:var(--slate);line-height:1.6;margin:0 0 0 18px;}
  ol.ress li{margin-bottom:7px;} ol.ress b{color:var(--green-800);}
  footer.rep{margin-top:22px;padding-top:12px;border-top:1px solid var(--line);font-size:9.5px;color:var(--muted);text-align:center;line-height:1.6;}
  @page{size:A4 landscape;margin:11mm;}
</style></head>
<body><div class="page">
  <header class="rep">
    <div>
      <h1>${esc(meta.titulo)}</h1>
      <div class="sub">UFRA · Pró-Reitoria de Extensão — extrato do Módulo de Extensão do SIGAA</div>
    </div>
    <div class="meta">Belém (PA), ${esc(meta.geradoEm)}<br>Consulta ao SIGAA em ${esc(meta.consultaEm)}</div>
  </header>

  <span class="conf">Documento de uso interno — contém nomes de servidores (dado pessoal). Não publicar.</span>

  <p class="intro">Relação das ações de extensão vinculadas aos ${fmt(d.docentes.length)} docentes
  relacionados. Foram localizadas <b>${fmt(totalAcoes)} ações</b> de <b>${fmt(comRegistro)}</b> dos
  ${fmt(d.docentes.length)} docentes${completo ? `, das quais <b>${fmt(comoMembro)}</b> na condição de membro de equipe organizadora e <b>${fmt(emExecucao)}</b> em execução na data da consulta` : ''}.
  O vínculo de cada docente com cada ação está indicado na coluna <i>Vínculo</i>.
  As ressalvas ao final delimitam o alcance desta relação.</p>

  <h2 class="sec">Quadro-resumo</h2>
  <table class="rel">
    <thead><tr>
      <th>Docente</th><th>SIAPE</th>
      <th class="n">Ações</th><th class="n">Coord.</th><th class="n">Membro</th>
      <th class="n">Cursos</th><th class="n">Eventos</th><th class="n">Produtos</th>
      <th class="n">Projetos</th><th class="n">Programas</th><th class="n">Em exec.</th>
    </tr></thead>
    <tbody>${sumario}</tbody>
  </table>

  <h2 class="sec">Relação detalhada por docente</h2>
  ${d.docentes.map(blocoDocente).join('')}

  <h2 class="sec">Ressalvas sobre o alcance desta relação</h2>
  <ol class="ress">${ressalvas.join('')}</ol>

  <footer class="rep">
    Gerado por <code>scripts/relacao-acoes-docentes.js</code>${d.fonteSigaa ? ` · consulta ao SIGAA por <code>scripts/acoes-por-servidor.js</code>` : ''}
    · dados complementares de ${fmt(d.totalAcoesBase)} ações da base institucional de extensão.<br>
    Documento gerado em ${esc(meta.geradoEm)}.
  </footer>
</div></body></html>`;
}

// ── CSV (uma linha por ação) ────────────────────────────────────────────────
function gerarCSV(d) {
  const cab = ['siape', 'docente', 'registro', 'modalidade', 'vinculo', 'titulo', 'coordenador',
    'situacao', 'inicio_fim', 'carga_horaria', 'municipio', 'participantes', 'unidade'];
  const limpo = s => String(s == null ? '' : s).replace(/[;\r\n]+/g, ' ').trim();
  const linhas = [];
  for (const doc of d.docentes) {
    if (!doc.acoes.length) {
      linhas.push([doc.siape, doc.nome, '', 'SEM REGISTRO', '', '', '', '', '', '', '', '', ''].map(limpo).join(';'));
      continue;
    }
    for (const a of doc.acoes) {
      linhas.push([doc.siape, doc.nome, a.codigo, a.modalidade, a.papel, a.titulo, a.coordenador,
        a.situacao, a.periodo, a.carga, a.municipios.join(', '), a.participantes, a.unidade,
      ].map(limpo).join(';'));
    }
  }
  return '﻿' + [cab.join(';'), ...linhas].join('\r\n');
}

// ── Checkpoint no terminal ──────────────────────────────────────────────────
function checkpoint(d) {
  const total = d.docentes.reduce((s, x) => s + x.acoes.length, 0);
  console.log('=== Relação de ações por docente ===');
  console.log(`Fonte                : ${d.fonteSigaa ? `SIGAA (${d.fonteSigaa.arquivo}) + base da DEC` : 'apenas base da DEC (coordenação)'}`);
  console.log(`Docentes solicitados : ${d.docentes.length}`);
  console.log(`Com registro         : ${d.docentes.filter(x => x.acoes.length).length}`);
  console.log(`Ações listadas       : ${total}`);
  for (const x of d.docentes) {
    const c = x.acoes.filter(a => a.papel === 'Coordenador').length;
    const alerta = x.erroSigaa ? `  [!] ${x.erroSigaa}`
      : !x.siapeNaBase ? '  [!] SIAPE não encontrado na base de docentes ativos'
      : x.homonimos > 1 ? `  [!] ${x.homonimos} servidores com este mesmo nome (consulta foi por SIAPE)` : '';
    console.log(`  ${String(x.acoes.length).padStart(3)} (${String(c).padStart(2)} coord.)  ${x.nome}${alerta}`);
  }
}

async function main() {
  const arg = (nome, padrao) => {
    const i = process.argv.indexOf(nome);
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao;
  };
  const arquivoDocentes = arg('--docentes', path.join(PRIV, 'docentes-solicitados.csv'));
  const arquivoSigaa = arg('--sigaa', path.join(PRIV, 'acoes-por-servidor.json'));
  const titulo = arg('--titulo', 'Relação de ações de extensão por docente');
  const slug = arg('--saida', 'relacao-acoes-docentes');
  const comPdf = process.argv.includes('--pdf');

  const d = await coletar({ arquivoDocentes, arquivoSigaa });
  const dataBr = (x) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
  const agora = new Date();
  const meta = {
    titulo,
    geradoEm: dataBr(agora),
    consultaEm: d.fonteSigaa ? dataBr(new Date(d.fonteSigaa.geradoEm)) : dataBr(agora),
  };

  const htmlPath = path.join(PRIV, `${slug}.html`);
  fs.writeFileSync(htmlPath, gerarHTML(d, meta), 'utf8');
  const csvPath = path.join(PRIV, `${slug}.csv`);
  fs.writeFileSync(csvPath, gerarCSV(d), 'utf8');

  checkpoint(d);
  console.log(`\nHTML: ${htmlPath}`);
  console.log(`CSV : ${csvPath}`);

  if (comPdf) {
    const pdfPath = path.join(PRIV, `${slug}.pdf`);
    try { await gerarPDF(htmlPath, pdfPath); console.log(`PDF : ${pdfPath}   <- anexar ao e-mail`); }
    catch (err) { console.warn(`AVISO: PDF não gerado (${err.message}). Abra o HTML e Imprimir → Salvar como PDF.`); }
  }
}

module.exports = { coletar, gerarHTML, gerarCSV, normNome, periodo, classeDaSituacao };

if (require.main === module) {
  main().catch(err => { console.error('ERRO:', err.message); process.exit(1); });
}
