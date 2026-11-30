// Teste avulso da NOVA contagem de participantes por categoria.
// Percorre: Emitir Certificação/Declaração (membros) → Selecionar Membros da Ação
// e imprime as contagens das duas listas (equipe organizadora + público alvo).
//
// Uso:  node scripts/sonda-contagem-membros.js CRQ14-2026
//
// SONDA MANUAL, não teste automatizado: abre o SIGAA de verdade. O arquivo se
// chamava "test-*.js", e esse prefixo é um dos que o `node --test` procura
// sozinho — bastava rodar o executor de testes sem dizer a pasta para este
// script abrir um robô. O nome mudou em 30/11/2026 para sair desse alcance.
//
// Se a contagem vier zerada/errada, o HTML da tela é salvo em
// data/membros-debug.html para inspeção da estrutura real do DOM.
require('dotenv').config();

const { login } = require('../src/automation/login');
const { extrairContagensMembros, montarCamposParticipantes } = require('../src/historico/detalhamento');
const fs   = require('fs');
const path = require('path');

const codigo = process.argv[2];
if (!codigo) {
  console.error('Informe o código da ação. Ex: node scripts/sonda-contagem-membros.js CRQ14-2026');
  process.exit(1);
}

const log = (msg) => console.log(`[TEST] ${msg}`);

(async () => {
  const { browser, page } = await login();
  try {
    log(`Testando contagem de membros para a ação: ${codigo}`);
    const contagens = await extrairContagensMembros(page, codigo, log);

    console.log('\n── Contagens brutas ──');
    console.log(JSON.stringify(contagens, null, 2));

    console.log('\n── Campos que serão salvos (planos) ──');
    console.log(JSON.stringify(montarCamposParticipantes(contagens), null, 2));

    // Salva o HTML atual da tela para conferência da estrutura
    const html = await page.content();
    const destino = path.join(process.cwd(), 'data', 'membros-debug.html');
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, html, 'utf8');
    console.log(`\nHTML da tela salvo em: ${destino} (${html.length} chars)`);
  } catch (e) {
    console.error('ERRO no teste:', e);
  } finally {
    await browser.close();
  }
})();
