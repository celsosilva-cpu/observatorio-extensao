// Depuração VISÍVEL da tela de Emitir Certificação/Declaração (membros).
// Abre o navegador, vai até o formulário, e PAUSA antes da busca para você
// observar/interagir. Use o Inspector do Playwright (botão "Resume") para avançar.
//
// Uso (PowerShell):
//   $env:HEADFUL=1; node scripts/debug-membros-visivel.js CRQ14-2026
require('dotenv').config();
process.env.HEADFUL = '1';

const { login } = require('../src/automation/login');
const fs   = require('fs');
const path = require('path');

const codigo = process.argv[2] || 'CRQ14-2026';
const URL_CERT = 'https://sigaa.ufra.edu.br/sigaa/extensao/DocumentosAutenticados/form.jsf?aba=ccep';

function salvar(nome, html) {
  const d = path.join(process.cwd(), 'data', nome);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.writeFileSync(d, html, 'utf8');
  console.log(`  → salvo ${d} (${html.length} chars)`);
}

(async () => {
  const { browser, page } = await login();
  try {
    console.log('\n[1] Abrindo o formulário de certificação (membros)...');
    await page.goto(URL_CERT, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    console.log('\n>>> PAUSA 1: o formulário está aberto na tela.');
    console.log('    Marque MANUALMENTE o filtro Código, digite ' + codigo + ' e clique Buscar.');
    console.log('    Observe quais filtros precisam estar marcados/desmarcados.');
    console.log('    Quando a listagem aparecer, clique em "Resume" no Inspector.\n');
    await page.pause(); // abre o Playwright Inspector e espera você

    // Após você retomar, capturamos o estado da tela resultante
    salvar('membros-apos-busca-manual.html', await page.content());

    console.log('\n>>> PAUSA 2: agora clique em "Selecionar Membros da Ação" da ação.');
    console.log('    Quando as duas listas (equipe e público) aparecerem, clique "Resume".\n');
    await page.pause();

    salvar('membros-listas.html', await page.content());
    console.log('\nPronto. HTMLs salvos em data/. Fechando em 5s...');
    await page.waitForTimeout(5000);
  } catch (e) {
    console.error('ERRO:', e);
  } finally {
    await browser.close();
  }
})();
