#!/usr/bin/env node
/**
 * Levanta no SIGAA TODAS as ações de extensão em que cada servidor aparece —
 * como coordenador OU como membro de equipe organizadora — e com a situação
 * cadastral do dia.
 *
 * Por que existe: a base institucional (bi_acoes) só guarda o nome do
 * COORDENADOR e, em alguns anos, só as ações CONCLUÍDAS. O formulário
 * "Emissão de Certificado/Declaração" (aba CCEP) tem um filtro por Servidor
 * que devolve a participação completa, em qualquer situação, numa única busca.
 *
 * O autocompletar do campo Servidor devolve "SIAPE NOME", o que permite
 * confirmar a identidade pela matrícula — e não só pelo nome.
 *
 * DADO PESSOAL: entrada e saída ficam em data-privado/ (git-ignored).
 *
 * Uso:
 *   node scripts/acoes-por-servidor.js                            # data-privado/docentes-solicitados.csv
 *   node scripts/acoes-por-servidor.js --docentes <arquivo.csv>
 *   node scripts/acoes-por-servidor.js --saida acoes-por-servidor # nome do JSON
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { login } = require('../src/automation/login');

const PRIV = path.join(__dirname, '..', 'data-privado');
const URL_CERT = 'https://sigaa.ufra.edu.br/sigaa/extensao/DocumentosAutenticados/form.jsf?aba=ccep';
// O SIGAA derruba a sessão em ~45min; 12 buscas cabem folgadamente numa só.
const PAUSA_ENTRE_BUSCAS_MS = 2500;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function normNome(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function lerSolicitados(arquivo) {
  const txt = fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, '');
  const linhas = txt.split(/\r?\n/).filter(l => l.trim());
  const cab = linhas[0].toLowerCase().split(';').map(s => s.trim());
  const iS = cab.indexOf('siape'), iN = cab.indexOf('nome');
  if (iS < 0 || iN < 0) throw new Error(`"${path.basename(arquivo)}" precisa das colunas siape;nome.`);
  return linhas.slice(1).map(l => {
    const c = l.split(';');
    return { siape: String(c[iS] || '').replace(/\D/g, ''), nome: String(c[iN] || '').trim() };
  }).filter(x => x.nome && x.siape);
}

// ── Uma busca por servidor ──────────────────────────────────────────────────
async function buscarPorServidor(page, pessoa, log) {
  // Formulário limpo a cada busca: o estado do JSF guarda os filtros da busca
  // anterior e uma segunda busca em cima da tela de resultados devolve erro.
  await page.goto(URL_CERT, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(1500);

  // Deixa SÓ o filtro de Servidor marcado (alguns vêm marcados por padrão e,
  // combinados em E lógico, zeram o resultado).
  await page.evaluate(() => {
    document.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
      if (/selectBusca/i.test(chk.name || '') && chk.checked) {
        chk.checked = false;
        chk.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  });
  await page.locator('input[name="formBuscaAtividade:selectBuscaServidor"]').click();
  await page.waitForTimeout(400);

  // Digitação devagar: o autocompletar é AJAX e não dispara com fill().
  const campo = page.locator('input[name="formBuscaAtividade:buscaNomeServidor"]');
  await campo.click();
  await campo.fill('');
  await campo.type(pessoa.nome.slice(0, 20), { delay: 130 });
  await page.waitForTimeout(3000);

  // Escolhe a sugestão cujo texto começa pelo SIAPE do pedido — é o que
  // distingue homônimos. Sem isso, o primeiro da lista poderia ser outra pessoa.
  const sugestoes = page.locator('.autocomplete tr, .autocomplete li, .autocomplete div');
  const total = await sugestoes.count();
  let escolhida = null;
  for (let i = 0; i < total; i++) {
    const txt = (await sugestoes.nth(i).innerText().catch(() => '')).trim();
    if (txt.startsWith(pessoa.siape)) { escolhida = sugestoes.nth(i); break; }
  }
  if (!escolhida) {
    const vistas = [];
    for (let i = 0; i < Math.min(total, 8); i++) {
      vistas.push((await sugestoes.nth(i).innerText().catch(() => '')).replace(/\s+/g, ' ').trim());
    }
    return { erro: `autocompletar não ofereceu o SIAPE ${pessoa.siape}`, sugestoes: vistas.filter(Boolean), acoes: [] };
  }
  await escolhida.click();
  await page.waitForTimeout(1200);

  const preenchido = await page.evaluate(() => ({
    nome: (document.querySelector('input[name="formBuscaAtividade:buscaNomeServidor"]') || {}).value || '',
    id: (document.querySelector('input[name="formBuscaAtividade:buscaServidor"]') || {}).value || '',
  }));
  if (!preenchido.id) return { erro: 'servidor não foi fixado no formulário', acoes: [] };
  log(`  servidor fixado: ${preenchido.nome.replace(/\s+/g, ' ').trim()} (id interno ${preenchido.id})`);

  await page.click('input[name="formBuscaAtividade:btBuscar"]');
  await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  await page.waitForTimeout(2000);

  // Lê a tabela "Ações de extensão localizadas". Colunas:
  // Código | Título (+ "Coordenador(a): NOME" em itálico) | Unidade | Situação | Dimensão
  return page.evaluate(() => {
    const saida = { total: null, acoes: [] };
    for (const tabela of document.querySelectorAll('table.listagem')) {
      const cap = tabela.querySelector('caption');
      if (!cap || !/localizadas/i.test(cap.innerText)) continue;
      const m = cap.innerText.match(/\((\d+)\)/);
      saida.total = m ? Number(m[1]) : null;
      for (const tr of tabela.querySelectorAll('tbody > tr')) {
        const tds = Array.from(tr.querySelectorAll(':scope > td'));
        if (tds.length < 5) continue;
        const bloco = tds[1];
        const italico = bloco.querySelector('i');
        const coordenador = italico ? italico.innerText.replace(/^\s*Coordenador\(a\):\s*/i, '').trim() : '';
        const titulo = bloco.innerText.replace(/Coordenador\(a\):.*$/is, '').replace(/\s+/g, ' ').trim();
        saida.acoes.push({
          codigo: tds[0].innerText.trim(),
          titulo,
          coordenador,
          unidade: tds[2].innerText.trim(),
          situacao: tds[3].innerText.trim(),
          dimensao: tds[4].innerText.trim(),
        });
      }
      break;
    }
    return saida;
  });
}

// ── Execução ────────────────────────────────────────────────────────────────
async function executar({ arquivoDocentes, onLog } = {}) {
  const log = onLog || ((m) => console.log(m));
  const pessoas = lerSolicitados(arquivoDocentes);
  log(`${pessoas.length} servidores a consultar no SIGAA.`);

  const { browser, page } = await login();
  const resultado = { geradoEm: new Date().toISOString(), servidores: [] };

  try {
    for (const [i, p] of pessoas.entries()) {
      log(`[${i + 1}/${pessoas.length}] ${p.nome} (SIAPE ${p.siape})`);
      try {
        const r = await buscarPorServidor(page, p, log);
        if (r.erro) {
          log(`  ! ${r.erro}${r.sugestoes && r.sugestoes.length ? ` — sugestões: ${r.sugestoes.join(' | ')}` : ''}`);
        }
        const nomeNorm = normNome(p.nome);
        const acoes = (r.acoes || []).map(a => ({
          ...a,
          papel: normNome(a.coordenador) === nomeNorm ? 'Coordenador' : 'Membro de equipe',
        }));
        const coord = acoes.filter(a => a.papel === 'Coordenador').length;
        log(`  ${acoes.length} ações (${coord} como coordenador, ${acoes.length - coord} como membro)`);
        resultado.servidores.push({ ...p, total: r.total, erro: r.erro || null, acoes });
      } catch (err) {
        log(`  ERRO em ${p.nome}: ${err.message}`);
        resultado.servidores.push({ ...p, total: null, erro: err.message, acoes: [] });
      }
      await dormir(PAUSA_ENTRE_BUSCAS_MS);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  return resultado;
}

async function main() {
  const arg = (nome, padrao) => {
    const i = process.argv.indexOf(nome);
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao;
  };
  const arquivoDocentes = arg('--docentes', path.join(PRIV, 'docentes-solicitados.csv'));
  const slug = arg('--saida', 'acoes-por-servidor');

  const r = await executar({ arquivoDocentes });
  const saida = path.join(PRIV, `${slug}.json`);
  fs.writeFileSync(saida, JSON.stringify(r, null, 1), 'utf8');

  const totalAcoes = r.servidores.reduce((s, x) => s + x.acoes.length, 0);
  const comoMembro = r.servidores.reduce((s, x) => s + x.acoes.filter(a => a.papel === 'Membro de equipe').length, 0);
  console.log('\n=== Resumo ===');
  console.log(`Servidores consultados : ${r.servidores.length}`);
  console.log(`Ações encontradas      : ${totalAcoes} (${comoMembro} como membro de equipe)`);
  const falhas = r.servidores.filter(x => x.erro);
  if (falhas.length) console.log(`Falhas                 : ${falhas.map(x => x.nome).join(', ')}`);
  console.log(`JSON: ${saida}`);
}

module.exports = { executar, buscarPorServidor, lerSolicitados, normNome };

if (require.main === module) {
  main().catch(err => { console.error('ERRO:', err.message); process.exit(1); });
}
