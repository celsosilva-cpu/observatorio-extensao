#!/usr/bin/env node
/**
 * Coleta, para cada PROGRAMA, as ações que ele reúne — a seção "Ações
 * Vinculadas ao PROGRAMA" da Visualização da Ação de Extensão no SIGAA — e a
 * seção "Ações das quais o PROGRAMA faz parte". Decisão de 15/11/2026: é o que
 * a definição de programa pede ("conjunto articulado de projetos e outras
 * ações") e o detalhamento não lia.
 *
 * Grava site/observatorio/programas-vinculos.json: código, título e tipo de cada
 * ação vinculada. Tudo dado público da ação — nenhum nome de pessoa. O gerador
 * do painel lê esse arquivo.
 *
 * RETOMÁVEL: guarda o que já leu e pula na próxima rodada (use --refazer para
 * ler tudo de novo). UM ROBÔ POR VEZ no SIGAA.
 *
 *   node scripts/coletar-vinculos-programas.js
 *   node scripts/coletar-vinculos-programas.js --codigos=PG001-2023,PG002-2025
 *   node scripts/coletar-vinculos-programas.js --refazer
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { login } = require('../src/automation/login');
const { abrirVisualizacaoDaAcao } = require('../src/historico/detalhamento');

const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'programas-vinculos.json');
const PAUSA_MS = 1500;
const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : null; };
const log = (m) => console.log(`[vinculos] ${m}`);

// Lê a tabela que vem depois do título de seção (td.subFormulario) pedido.
// Cada linha: "CÓDIGO - Título" | TIPO. Seção sem tabela = lista vazia.
async function lerSecao(page, rotulo) {
  return page.evaluate((rotulo) => {
    const re = new RegExp(rotulo, 'i');
    const titulo = [...document.querySelectorAll('td.subFormulario')].find((td) => re.test(td.innerText || ''));
    if (!titulo) return { achou: false, itens: [] };
    const bloco = titulo.closest('tr');
    let tabela = null;
    for (let tr = bloco && bloco.nextElementSibling; tr && !tabela; tr = tr.nextElementSibling) {
      if (tr.querySelector('td.subFormulario')) break;      // chegou na próxima seção
      tabela = tr.querySelector('table');
    }
    if (!tabela) return { achou: true, itens: [] };
    const itens = [];
    for (const tr of tabela.querySelectorAll('tr')) {
      const tds = [...tr.querySelectorAll(':scope > td')];
      if (tds.length < 2) continue;
      const cel = (tds[0].innerText || '').trim();
      const m = cel.match(/^([A-Z]{2}\d{3}-\d{4})\s*-\s*([\s\S]*)$/);
      if (!m) continue;                                     // cabeçalho ou aviso
      itens.push({ cod: m[1], tit: m[2].replace(/\s+/g, ' ').trim(), tipo: (tds[1].innerText || '').trim().toUpperCase() });
    }
    return { achou: true, itens };
  }, rotulo);
}

function programasDoPainel() {
  const dados = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'dados.json'), 'utf8'));
  return dados.acoes.filter((a) => a.tipo === 'PROGRAMA').map((a) => a.cod).sort();
}

(async () => {
  const anterior = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')) : { programas: {} };
  const todos = arg('codigos') ? arg('codigos').split(',').map((c) => c.trim()) : programasDoPainel();
  const fila = process.argv.includes('--refazer') || arg('codigos') ? todos : todos.filter((c) => !anterior.programas[c]);
  log(`${todos.length} programas · ${todos.length - fila.length} já lidos · ${fila.length} a ler`);
  if (!fila.length) return;

  let s = await login();
  if (!s.page) throw new Error('login no SIGAA falhou');
  const saida = { ...anterior, programas: { ...anterior.programas } };
  let ok = 0, falhas = [];
  for (const cod of fila) {
    let feito = false;
    for (let tentativa = 1; tentativa <= 2 && !feito; tentativa++) {
      try {
        if (!(await abrirVisualizacaoDaAcao(s.page, cod, () => {}))) throw new Error('visualização não abriu');
        const vinc = await lerSecao(s.page, 'A[cç][oõ]es Vinculadas ao');
        const parte = await lerSecao(s.page, 'A[cç][oõ]es das quais');
        if (!vinc.achou) throw new Error('seção "Ações Vinculadas" não encontrada');
        saida.programas[cod] = { vinculadas: vinc.itens, fazParte: parte.itens, lido: new Date().toISOString().slice(0, 10) };
        log(`${cod}: ${vinc.itens.length} ações vinculadas${parte.itens.length ? ` · faz parte de ${parte.itens.length}` : ''}`);
        ok++; feito = true;
      } catch (e) {
        log(`${cod}: falhou (${e.message})${tentativa === 1 ? ' — religando e tentando de novo' : ''}`);
        if (tentativa === 1) { await s.browser.close().catch(() => {}); s = await login(); }
      }
    }
    if (!feito) falhas.push(cod);
    // grava a cada programa: se a sessão cair, nada do que foi lido se perde
    saida.oQueE = 'Ações que cada PROGRAMA reúne, lidas na Visualização da Ação de Extensão do SIGAA (seções "Ações Vinculadas ao PROGRAMA" e "Ações das quais o PROGRAMA faz parte"). Só código, título e tipo da ação — dado público, nenhum nome de pessoa.';
    saida.comoRefazer = 'node scripts/coletar-vinculos-programas.js --refazer';
    saida.gerado = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 1) + '\n', 'utf8');
    await s.page.waitForTimeout(PAUSA_MS);
  }
  await s.browser.close().catch(() => {});
  log(`fim: ${ok} lidos · ${falhas.length} falhas${falhas.length ? ' (' + falhas.join(', ') + ')' : ''}`);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
