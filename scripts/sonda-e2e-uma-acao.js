// Teste ponta a ponta de UMA ação, usando as funções REAIS da pipeline:
//   1. coletarDetalhesAcao (3 viagens ao SIGAA)
//   2. storage.upsertAcao + atualizarDetalhes (grava em acoes_historicas)
//   3. bi-transform.transformar + storage.upsertBiAcao (grava em bi_acoes)
//   4. lê bi_acoes de volta e mostra as 8 contagens + total
//
// Uso:  EU_SEI_QUE_ESCREVE_EM_PRODUCAO=1 node scripts/sonda-e2e-uma-acao.js EV019-2026
//
// SONDA MANUAL, não teste automatizado: abre o SIGAA de verdade. O arquivo se
// chamava "test-*.js", e esse prefixo é um dos que o `node --test` procura
// sozinho — bastava rodar o executor de testes sem dizer a pasta para este
// script abrir um robô. O nome mudou em 30/11/2026 para sair desse alcance.

// ESTE SCRIPT GRAVA NO BANCO DE PRODUÇÃO. Só roda com a intenção dita em voz
// alta — e a recusa vem antes de qualquer `require`, para que nem importar o
// arquivo por engano tenha efeito.
if (process.env.EU_SEI_QUE_ESCREVE_EM_PRODUCAO !== '1') {
  console.error('Este script grava no banco de produção e não roda por engano.');
  console.error('Para rodar de propósito: EU_SEI_QUE_ESCREVE_EM_PRODUCAO=1 node scripts/sonda-e2e-uma-acao.js <código>');
  process.exit(1);
}

require('dotenv').config();

const { login } = require('../src/automation/login');
const { coletarDetalhesAcao, calcularHash } = require('../src/historico/detalhamento');
const { transformar } = require('../src/historico/bi-transform');
const storage = require('../src/historico/storage');
const { createClient } = require('@supabase/supabase-js');

const codigo = process.argv[2] || 'EV019-2026';
const log = (msg) => console.log(`[E2E] ${msg}`);

(async () => {
  const { browser, page } = await login();
  try {
    log(`Coletando ${codigo} no SIGAA (3 viagens)...`);
    const { sigaa_id, detalhesCompletos } = await coletarDetalhesAcao(page, codigo, log);

    // 2) grava em acoes_historicas (insere a linha pai com título/ano reais do scrape)
    log('Gravando em acoes_historicas...');
    await storage.upsertAcao({
      codigo,
      titulo: detalhesCompletos.titulo || codigo,
      ano: parseInt(detalhesCompletos.ano, 10) || new Date().getFullYear(),
      situacao: detalhesCompletos.situacao || null,
    });
    const hash = calcularHash(detalhesCompletos);
    await storage.atualizarDetalhes(codigo, detalhesCompletos, hash, {
      sigaa_id,
      situacao: detalhesCompletos.situacao || undefined,
    });

    // 3) BI transform desta ação
    log('Transformando para bi_acoes...');
    const acao = await storage.buscarAcaoPorCodigo(codigo);
    const row = transformar(acao);
    await storage.upsertBiAcao(row);

    // 4) lê de volta e confere
    const c = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
    const { data, error } = await c
      .from('bi_acoes')
      .select('codigo, total_participantes, membros_externo, membros_docente, membros_discente, membros_servidor, publico_externo, publico_docente, publico_discente, publico_servidor')
      .eq('codigo', codigo)
      .maybeSingle();
    if (error) throw new Error(error.message);

    console.log('\n── bi_acoes (lido de volta do banco) ──');
    console.log(JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('ERRO E2E:', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
