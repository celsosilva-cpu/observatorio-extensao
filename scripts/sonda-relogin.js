// Testa renovação de sessão: ação A → re-login (close+login) → ação B.
// Prova que a página funciona depois de renovar a sessão.
//
// Uso:  node scripts/sonda-relogin.js
//
// SONDA MANUAL, não teste automatizado: abre o SIGAA de verdade. O arquivo se
// chamava "test-*.js", e esse prefixo é um dos que o `node --test` procura
// sozinho — bastava rodar o executor de testes sem dizer a pasta para este
// script abrir um robô. O nome mudou em 30/11/2026 para sair desse alcance.
require('dotenv').config();
const { login } = require('../src/automation/login');
const { coletarDetalhesAcao } = require('../src/historico/detalhamento');
const log = (m)=>console.log('[RELOGIN] '+m);
(async () => {
  let { browser, page } = await login();
  try {
    log('Ação A (EV019-2026)...');
    let r = await coletarDetalhesAcao(page, 'EV019-2026', log);
    console.log('  A total=', r.detalhesCompletos.totalParticipantes);
    log('↻ Renovando sessão (fecha browser + novo login)...');
    await browser.close(); ({ browser, page } = await login());
    log('Ação B (CR014-2026) com sessão NOVA...');
    r = await coletarDetalhesAcao(page, 'CR014-2026', log);
    console.log('  B total=', r.detalhesCompletos.totalParticipantes, '| modalidade=', r.detalhesCompletos.modalidadeCurso);
    console.log('\n✓ Re-login funciona: ação B coletou com sessão nova.');
  } catch(e){ console.error('✗ FALHOU:', e.message); process.exitCode=1; }
  finally { await browser.close(); }
})();
