#!/usr/bin/env node
/**
 * Captura as telas do Observatório usadas como figuras do encarte
 * (docs/encarte-observatorio-extensao.html).
 *
 * Sobe um servidor estático só de leitura sobre site/observatorio — NÃO sobe a
 * API nem os robôs — e fotografa a parte de cima de cada página, no tamanho em
 * que ela foi desenhada (1600×900).
 *
 *   node scripts/capturar-telas-encarte.js
 *
 * Saída: docs/img-encarte/tela-<nome>.jpg
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const SAIDA = path.join(__dirname, '..', 'docs', 'img-encarte');

// Janela padrão: 1600×900, o tamanho em que os painéis foram desenhados.
// As telas da galeria usam janela menor (1200×675): saem miúdas no papel, e
// numa janela menor a página mostra menos coisa, em tamanho maior.
const GALERIA = { largura: 1200, altura: 675, escala: 2 };
const TELAS = [
  ['visao-geral', 'index.html'],
  ['eventos', 'eventos.html', GALERIA],
  ['cursos', 'cursos.html', GALERIA],
  ['programas', 'programas.html', GALERIA],
  ['territorios', 'territorios.html', GALERIA],
  ['quem-conduz', 'quem-conduz.html', GALERIA],
  ['curricularizacao', 'curricularizacao.html', GALERIA],
  ['indicadores', 'indicadores.html', GALERIA],
  // Só a faixa de cima de Perfil e Alcance: os cartões e a cadeia
  // "quem faz · o que fazemos · quem participa · para quem", com os selos.
  ['publicos-faixa', 'publicos.html', { recorte: { x: 0, y: 0, width: 1600, height: 500 } }],
];

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function servidor() {
  return http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const alvo = path.normalize(path.join(RAIZ, rel));
    if (!alvo.startsWith(RAIZ) || !fs.existsSync(alvo) || fs.statSync(alvo).isDirectory()) {
      res.writeHead(404); res.end('não encontrado'); return;
    }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(alvo).pipe(res);
  });
}

async function main() {
  fs.mkdirSync(SAIDA, { recursive: true });
  const srv = servidor();
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${srv.address().port}/`;

  const browser = await chromium.launch();
  try {
    for (const [nome, arquivo, op = {}] of TELAS) {
      const ctx = await browser.newContext({
        viewport: { width: op.largura || 1600, height: op.altura || 900 },
        deviceScaleFactor: op.escala || 1.5, locale: 'pt-BR',
      });
      const clip = op.recorte;
      const page = await ctx.newPage();
      const erros = [];
      page.on('pageerror', (e) => erros.push(e.message));
      await page.goto(base + arquivo, { waitUntil: 'networkidle', timeout: 60000 });
      await page.evaluate(async () => { await document.fonts.ready; });
      await page.waitForTimeout(1200);
      const destino = path.join(SAIDA, `tela-${nome}.jpg`);
      await page.screenshot({ path: destino, type: 'jpeg', quality: 88, ...(clip ? { clip } : {}) });
      console.log(`${nome.padEnd(18)} ${(fs.statSync(destino).size / 1024).toFixed(0).padStart(5)} KB` +
        (erros.length ? `  [erros na página: ${erros.length}] ${erros[0]}` : ''));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => { console.error('Falha na captura:', err.message); process.exit(1); });
