// Script de diagnóstico: captura o HTML completo da tela da lupa
// Salva em data/lupa-debug.html para inspeção manual da estrutura real do DOM
require('dotenv').config();

const { login }  = require('../src/automation/login');
const fs         = require('fs');
const path       = require('path');

async function navegarEFiltrar(page) {
  await page.getByText('Informações Gerais', { exact: false }).click();
  await page.waitForTimeout(2000);
  await page.getByText('Buscar Ações', { exact: false }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1500);

  const selects = page.locator('select');
  const total   = await selects.count();
  let tipoOk = false, sitOk = false;

  for (let i = 0; i < total; i++) {
    const sel   = selects.nth(i);
    const upper = ((await sel.textContent()) || '').toUpperCase();
    if (!tipoOk && upper.includes('CURSO') && upper.includes('EVENTO') && upper.includes('PRODUTO')) {
      await sel.selectOption([{ label: 'CURSO' }, { label: 'EVENTO' }, { label: 'PRODUTO' }]);
      tipoOk = true;
    }
    if (!sitOk && upper.includes('SUBMETIDA') && upper.includes('REMOVIDA')) {
      await sel.selectOption({ label: 'SUBMETIDA' });
      sitOk = true;
    }
    if (tipoOk && sitOk) break;
  }

  await page.getByRole('button', { name: /buscar/i }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1000);
}

(async () => {
  const { browser, page } = await login();

  await navegarEFiltrar(page);

  const SELETOR_LUPA = 'td a:has(img[src*="view.gif"])';
  const qtd = await page.locator(SELETOR_LUPA).count();
  console.log(`Lupas disponíveis: ${qtd}`);

  // Captura a primeira lupa (índice 0)
  const lupa = page.locator(SELETOR_LUPA).first();
  const navPromise = page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .catch(() => null);
  await lupa.click({ timeout: 15000 });
  await navPromise;
  await page.waitForTimeout(2000);

  const html = await page.content();
  const destino = path.join(process.cwd(), 'data', 'lupa-debug.html');
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, html, 'utf8');
  console.log(`HTML salvo em: ${destino}`);
  console.log(`Tamanho: ${html.length} chars`);

  // Extrai só a seção Objetivos/Atividades para inspecionar no terminal
  const secao = await page.evaluate(() => {
    const todasCelulas = Array.from(document.querySelectorAll('td, th'));
    const idx = todasCelulas.findIndex(el =>
      /Objetivos\s*[\/e]\s*Atividades/i.test(el.innerText?.trim())
    );
    if (idx === -1) return 'SEÇÃO NÃO ENCONTRADA';

    // Retorna o outerHTML das próximas 80 células para diagnóstico
    return todasCelulas
      .slice(idx, idx + 80)
      .map((el, i) => `[${i}] <${el.tagName} colspan="${el.colSpan}"> ${el.innerText?.replace(/\s+/g,' ').trim().slice(0,100)}`)
      .join('\n');
  });

  console.log('\n── Células a partir da seção Objetivos/Atividades ──');
  console.log(secao);

  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
