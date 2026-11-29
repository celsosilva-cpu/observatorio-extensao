#!/usr/bin/env node
/**
 * EXPLORAÇÃO (15/11/2026): onde o SIGAA mostra as ações que um programa reúne?
 * Abre a "Visualização da Ação de Extensão" de um programa e lista os títulos de
 * seção (td.subFormulario) e o texto em volta de qualquer "vinculad". Não grava
 * nada no banco — só lê e imprime. UM ROBÔ POR VEZ.
 *
 *   node scripts/explorar-programa-sigaa.js --codigo=PG001-2023
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { login } = require('../src/automation/login');
const { abrirVisualizacaoDaAcao } = require('../src/historico/detalhamento');

const codigo = (process.argv.find((a) => a.startsWith('--codigo=')) || '--codigo=PG001-2023').split('=')[1];

(async () => {
  const s = await login();
  if (!s.page) throw new Error('login falhou');
  try {
    const ok = await abrirVisualizacaoDaAcao(s.page, codigo, (m) => console.log(m));
    if (!ok) throw new Error('não abriu a visualização de ' + codigo);
    const r = await s.page.evaluate(() => {
      const secoes = [...document.querySelectorAll('td.subFormulario, caption, h3, h4')].map((e) => (e.innerText || '').trim()).filter(Boolean);
      const texto = document.body.innerText || '';
      const trechos = [];
      const re = /vincul|projetos? (do|deste) programa|a[cç][oõ]es (do|deste) programa/gi;
      let m; while ((m = re.exec(texto)) && trechos.length < 8) trechos.push(texto.slice(Math.max(0, m.index - 120), m.index + 400).replace(/\s+/g, ' '));
      return { url: location.href, secoes, trechos, tamanho: texto.length };
    });
    console.log('\nURL:', r.url.replace(/jsessionid=[^?;]*/i, 'jsessionid=…'));
    console.log('SEÇÕES:', r.secoes.join(' | '));
    console.log('\nTRECHOS COM "VINCUL…":');
    r.trechos.forEach((t, i) => console.log(`[${i + 1}] ${t}`));
    // guarda o texto inteiro fora do git para leitura com calma
    const dir = path.join(__dirname, '..', 'data-privado');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `visualizacao-${codigo}.txt`), await s.page.evaluate(() => document.body.innerText), 'utf8');
    console.log('\ntexto completo em data-privado/visualizacao-' + codigo + '.txt');
  } finally {
    await s.browser.close().catch(() => {});
  }
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
