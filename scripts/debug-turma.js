#!/usr/bin/env node
/**
 * Descoberta da página da turma (Fase A2 — curricularização por curso).
 *
 * Roda o detalhamento ESCOPADO a UM código (recoleta forçada) com DEBUG_TURMA=1.
 * Isso faz o robô abrir a lupa da ação e, se ela tiver turmas vinculadas, salvar
 *   data/turma-lupa-debug.html
 * — o HTML REAL da lupa (com a seção "Curricularização da Atividade de Extensão" e
 * o link/ícone do "drill" para a página da turma, onde está o CURSO). Salvar essa
 * página à mão não funciona: a navegação do SIGAA é POST JSF.
 *
 * Precisa do .env (credenciais SIGAA + Supabase). ABRE NAVEGADOR e recoleta a ação
 * (atualiza o Supabase). Uso:
 *   node scripts/debug-turma.js EV194-2025
 */
require('dotenv').config();
process.env.DEBUG_TURMA = process.env.DEBUG_TURMA || '1';

const { executar } = require('../src/historico/detalhamento');

const codigo = process.argv[2] || 'EV194-2025';

(async () => {
  console.log(`Recoletando ${codigo} (escopado, DEBUG_TURMA=${process.env.DEBUG_TURMA})...`);
  const r = await executar({ codigos: [codigo] });
  console.log('Concluído:', JSON.stringify(r));
  console.log('Se a ação tinha turmas, o HTML da lupa está em data/turma-lupa-debug.html — me envie esse arquivo.');
  process.exit(0);
})().catch((e) => {
  console.error('ERRO:', e.message);
  process.exit(1);
});
