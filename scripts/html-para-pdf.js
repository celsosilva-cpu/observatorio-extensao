#!/usr/bin/env node
/**
 * Converte um documento HTML de impressão (com @page no CSS) em PDF, usando o
 * Chromium do Playwright que já é dependência do projeto.
 *
 *   node scripts/html-para-pdf.js docs/arquivo.html            # gera docs/arquivo.pdf
 *   node scripts/html-para-pdf.js docs/arquivo.html saida.pdf
 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function main() {
  const entrada = process.argv[2];
  if (!entrada) {
    console.error('Uso: node scripts/html-para-pdf.js <entrada.html> [saida.pdf]');
    process.exit(1);
  }
  const saida = process.argv[3] || entrada.replace(/\.html?$/i, '.pdf');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(entrada)).href, { waitUntil: 'networkidle' });
    await page.evaluate(async () => { await document.fonts.ready; });
    await page.pdf({ path: saida, preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
  console.log('PDF gerado:', saida);
}

main().catch((err) => {
  console.error('Falha ao gerar PDF:', err.message);
  process.exit(1);
});
