#!/usr/bin/env node
/**
 * Lê, na Visualização da Ação de Extensão do SIGAA, os campos de PROJETO, de
 * PROGRAMA e de PRESTAÇÃO DE SERVIÇOS que o detalhamento nunca leu (decisões
 * de 15/11/2026; serviços e produtos entraram depois dos projetos):
 *
 *   - Público Estimado Externo / Interno  (o painel tinha zero para todos)
 *   - Público Real Atingido               (projeto concluído — base do RUS7)
 *   - Bolsas Solicitadas / Concedidas
 *   - Renovação, Abrangência
 *   - Discentes com Planos de Trabalho    → SÓ a contagem por vínculo e situação
 *   - Ações das quais a ação faz parte    → códigos (o programa que a contém)
 *
 * Grava site/observatorio/projetos-tela.json. NENHUM nome de pessoa entra no
 * arquivo: dos planos de trabalho saem só contagens.
 *
 * RETOMÁVEL: grava a cada ação e pula o que já leu (--refazer relê tudo).
 * UM ROBÔ POR VEZ no SIGAA.
 *
 *   node scripts/coletar-tela-projetos.js                    # programas, projetos e serviços
 *   node scripts/coletar-tela-projetos.js --codigos=PJ050-2025,PJ021-2023
 *   node scripts/coletar-tela-projetos.js --limite=5
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { login } = require('../src/automation/login');
const { abrirVisualizacaoDaAcao } = require('../src/historico/detalhamento');

const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'projetos-tela.json');
const PAUSA_MS = 1200;
const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : null; };
const log = (m) => console.log(`[tela] ${m}`);

// "400 pessoas" → 400; "Não informado" / vazio → null (nunca zero inventado).
const numero = (txt) => { const m = String(txt || '').replace(/\./g, '').match(/\d+/); return m ? Number(m[0]) : null; };

async function lerTela(page) {
  return page.evaluate(() => {
    const texto = document.body.innerText || '';
    const campo = (rot) => { const m = texto.match(new RegExp(rot + ':\\s*([^\\r\\n\\t]*)')); return m ? m[1].trim() : null; };
    const tabelaDepois = (re) => {
      const titulo = [...document.querySelectorAll('td.subFormulario')].find((td) => re.test(td.innerText || ''));
      if (!titulo) return null;
      let tabela = null;
      for (let tr = titulo.closest('tr') && titulo.closest('tr').nextElementSibling; tr && !tabela; tr = tr.nextElementSibling) {
        if (tr.querySelector('td.subFormulario')) break;
        tabela = tr.querySelector('table');
      }
      return tabela ? [...tabela.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll(':scope > td')].map((td) => (td.innerText || '').trim())) : [];
    };
    // Planos de trabalho: Nome | Vínculo | Situação | Início | Fim — o nome NÃO sai daqui.
    const planos = (tabelaDepois(/Discentes com Planos de Trabalho/i) || []).filter((c) => c.length >= 3).map((c) => ({ vinculo: c[1], situacao: c[2] }));
    const parte = (tabelaDepois(/A[cç][oõ]es das quais/i) || []).map((c) => (c[0] || '').match(/^([A-Z]{2}\d{3}-\d{4})/)).filter(Boolean).map((m) => m[1]);
    return {
      estExt: campo('Público Estimado Externo'), estInt: campo('Público Estimado Interno'),
      real: campo('Público Real Atingido'),
      bolsasSol: campo('Bolsas Solicitadas'), bolsasCon: campo('Bolsas Concedidas'),
      renovacao: campo('Renovação'), abrangencia: campo('Abrangência'),
      // só do PRODUTO (15/11/2026): "Tiragem: 4 exemplares"
      tiragem: campo('Tiragem'),
      planos, parte,
    };
  });
}

// O Windows às vezes segura o arquivo por um instante (indexador, antivírus,
// outro programa lendo) e a gravação falha com "UNKNOWN: unknown error, open".
// Isso derrubou a coleta duas vezes em 15/11/2026. Agora: grava num arquivo ao
// lado e troca de nome; se falhar, espera e tenta de novo, até 6 vezes.
async function gravarComRetentativa(texto) {
  const tmp = SAIDA + '.tmp';
  for (let t = 1; ; t++) {
    try {
      fs.writeFileSync(tmp, texto, 'utf8');
      fs.renameSync(tmp, SAIDA);
      return;
    } catch (e) {
      if (t >= 6) throw e;
      log(`gravação falhou (${e.message}) — tentando de novo (${t}/5)`);
      await new Promise((r) => setTimeout(r, 1500 * t));
    }
  }
}

function acoesDoPainel() {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'dados.json'), 'utf8'));
  // PRODUTO entrou em 15/11/2026 (página Produtos); fica em `producao`, não em `acoes`.
  return d.acoes.filter((a) => a.tipo === 'PROJETO' || a.tipo === 'PROGRAMA' || a.tipo === 'PRESTAÇÃO DE SERVIÇOS').map((a) => a.cod)
    .concat((d.producao || []).map((a) => a.cod)).sort();
}

(async () => {
  const anterior = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')) : { acoes: {} };
  const todos = arg('codigos') ? arg('codigos').split(',').map((c) => c.trim()) : acoesDoPainel();
  let fila = process.argv.includes('--refazer') || arg('codigos') ? todos : todos.filter((c) => !anterior.acoes[c]);
  const limite = Number(arg('limite') || 0); if (limite > 0) fila = fila.slice(0, limite);
  log(`${todos.length} ações · ${todos.length - todos.filter((c) => !anterior.acoes[c]).length} já lidas · ${fila.length} a ler agora`);
  if (!fila.length) return;

  let s = await login();
  if (!s.page) throw new Error('login no SIGAA falhou');
  const saida = { ...anterior, acoes: { ...anterior.acoes } };
  let ok = 0, seguidas = 0; const falhas = [];
  for (const cod of fila) {
    let feito = false;
    for (let t = 1; t <= 2 && !feito; t++) {
      try {
        if (!(await abrirVisualizacaoDaAcao(s.page, cod, () => {}))) throw new Error('visualização não abriu');
        const r = await lerTela(s.page);
        if (r.estExt === null && r.real === null && r.bolsasSol === null) throw new Error('campos não encontrados na tela');
        const porVinculo = {}; r.planos.forEach((p) => { const k = (p.vinculo || '?').toUpperCase(); porVinculo[k] = (porVinculo[k] || 0) + 1; });
        saida.acoes[cod] = {
          estExt: numero(r.estExt), estInt: numero(r.estInt),
          real: numero(r.real), realTexto: r.real && !numero(r.real) ? r.real : undefined,
          bolsasSol: numero(r.bolsasSol), bolsasCon: numero(r.bolsasCon),
          renovacao: r.renovacao || null, abrangencia: r.abrangencia || null,
          planos: r.planos.length, planosPorVinculo: porVinculo,
          parte: r.parte, lido: new Date().toISOString().slice(0, 10),
          tiragem: numero(r.tiragem) ?? undefined,
        };
        const x = saida.acoes[cod];
        log(`${cod}: estimado ${x.estExt ?? '—'}+${x.estInt ?? '—'} · real ${x.real ?? '—'} · bolsas ${x.bolsasCon ?? '—'}/${x.bolsasSol ?? '—'} · planos ${x.planos}${x.parte.length ? ' · parte de ' + x.parte.join(',') : ''}`);
        ok++; feito = true; seguidas = 0;
      } catch (e) {
        log(`${cod}: falhou (${e.message})${t === 1 ? ' — religando' : ''}`);
        if (t === 1) { await s.browser.close().catch(() => {}); await new Promise((r) => setTimeout(r, 5000)); s = await login(); }
      }
    }
    if (!feito) { falhas.push(cod); seguidas++; }
    if (seguidas >= 8) { log('oito falhas seguidas — parando para não moer à toa; rode de novo que ele retoma'); break; }
    saida.oQueE = 'Campos da Visualização da Ação de Extensão (SIGAA) que o detalhamento não lia, para programas e projetos: público estimado (externo/interno), público real atingido, bolsas, renovação, abrangência, CONTAGEM de discentes com plano de trabalho por vínculo e as ações das quais a ação faz parte. Nenhum nome de pessoa.';
    saida.comoRefazer = 'node scripts/coletar-tela-projetos.js (retomável; --refazer relê tudo)';
    saida.gerado = new Date().toISOString().slice(0, 10);
    await gravarComRetentativa(JSON.stringify(saida, null, 1) + '\n');
    await s.page.waitForTimeout(PAUSA_MS);
  }
  await s.browser.close().catch(() => {});
  log(`fim: ${ok} lidas · ${falhas.length} falhas${falhas.length ? ' (' + falhas.slice(0, 20).join(', ') + ')' : ''}`);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
