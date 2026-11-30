// Testa DUAS ações em sequência usando coletarDetalhesAcao — reproduz o cenário
// que quebrava em produção: ação 1 (com a 3ª viagem de certificação) deixava a
// sessão "suja" e a ação 2 falhava ao abrir "Buscar Ações".
// Sucesso = AMBAS coletam total/contagens sem erro.
//
// Uso:  node scripts/sonda-2acoes-sequencia.js EV019-2026 CR014-2026
//
// SONDA MANUAL, não teste automatizado: abre o SIGAA de verdade. O arquivo se
// chamava "test-*.js", e esse prefixo é um dos que o `node --test` procura
// sozinho — bastava rodar o executor de testes sem dizer a pasta para este
// script abrir um robô. O nome mudou em 30/11/2026 para sair desse alcance.
require('dotenv').config();

const { login } = require('../src/automation/login');
const { coletarDetalhesAcao } = require('../src/historico/detalhamento');

const a = process.argv[2] || 'EV019-2026';
const b = process.argv[3] || 'CR014-2026';
const log = (m) => console.log(`[SEQ] ${m}`);

(async () => {
  const { browser, page } = await login();
  try {
    for (const codigo of [a, b]) {
      log(`──── Coletando ${codigo} ────`);
      const { detalhesCompletos } = await coletarDetalhesAcao(page, codigo, log);
      const d = detalhesCompletos;
      console.log(`  RESULTADO ${codigo}: total=${d.totalParticipantes}`
        + ` | membros=${[d.membrosExterno,d.membrosDocente,d.membrosDiscente,d.membrosServidor].join('/')}`
        + ` | publico=${[d.publicoExterno,d.publicoDocente,d.publicoDiscente,d.publicoServidor].join('/')}`);
    }
    console.log('\n✓ AMBAS as ações coletadas sem erro de navegação.');
  } catch (e) {
    console.error('\n✗ FALHOU:', e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
