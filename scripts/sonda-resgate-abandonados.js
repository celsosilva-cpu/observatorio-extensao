// Verificação manual de storage.resgatarAbandonados.
// Conecta no Supabase real (lê .env). Insere um item fake em 'processando'
// com atualizado_em antigo, executa o resgate, confere o resultado e
// remove o item.
// Uso: EU_SEI_QUE_ESCREVE_EM_PRODUCAO=1 node scripts/sonda-resgate-abandonados.js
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
  console.error('Para rodar de propósito: EU_SEI_QUE_ESCREVE_EM_PRODUCAO=1 node scripts/sonda-resgate-abandonados.js');
  process.exit(1);
}

require('dotenv').config();
const storage = require('../src/historico/storage');
const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');

const TEST_CODIGO = `TEST-RESGATE-${Date.now()}`;
const MINUTOS_ATRAS = 40;
const MINUTOS_LIMITE = 30;

function clienteDireto() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    realtime: { transport: ws },
  });
}

async function main() {
  const db = clienteDireto();
  const atualizadoAntigo = new Date(Date.now() - MINUTOS_ATRAS * 60_000).toISOString();

  console.log(`[teste] Inserindo ${TEST_CODIGO} em 'processando' (atualizado ha ${MINUTOS_ATRAS} min)`);
  const { error: insertErr } = await db.from('fila_detalhamento').insert({
    codigo: TEST_CODIGO,
    status: 'processando',
    tentativas: 0,
    atualizado_em: atualizadoAntigo,
  });
  if (insertErr) throw new Error(`falha ao inserir item de teste: ${insertErr.message}`);

  let falhou = false;
  try {
    console.log(`[teste] Chamando storage.resgatarAbandonados(${MINUTOS_LIMITE})...`);
    const resultado = await storage.resgatarAbandonados(MINUTOS_LIMITE);
    console.log(`[teste] retorno:`, resultado);

    console.log(`[teste] Lendo o item de volta para conferir o estado...`);
    const { data: item, error: readErr } = await db
      .from('fila_detalhamento')
      .select('*')
      .eq('codigo', TEST_CODIGO)
      .maybeSingle();
    if (readErr) throw new Error(`falha ao ler item de teste: ${readErr.message}`);

    console.log(`[teste] item apos resgate:`, item);

    const checagens = [
      ['existe',            item !== null && item !== undefined],
      ['status === erro',   item && item.status === 'erro'],
      ['tentativas === 1',  item && item.tentativas === 1],
      ['ultimo_erro contem "Resgatado"', item && typeof item.ultimo_erro === 'string' && item.ultimo_erro.includes('Resgatado')],
      // Nao checamos === 1: pode haver outros orfaos reais resgatados na mesma corrida.
      ['resultado.resgatados >= 1',      resultado && typeof resultado.resgatados === 'number' && resultado.resgatados >= 1],
      ['resultado.codigos contem TEST',  resultado && Array.isArray(resultado.codigos) && resultado.codigos.includes(TEST_CODIGO)],
    ];
    for (const [nome, ok] of checagens) {
      console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${nome}`);
      if (!ok) falhou = true;
    }
  } finally {
    console.log(`[teste] Limpando item de teste ${TEST_CODIGO}`);
    await db.from('fila_detalhamento').delete().eq('codigo', TEST_CODIGO);
  }

  if (falhou) {
    console.error('FALHA: estado do item nao bate com o esperado');
    process.exit(1);
  }
  console.log('OK: resgate funcionou corretamente');
  process.exit(0);
}

main().catch(err => {
  console.error('[teste] erro nao tratado:', err.message);
  process.exit(1);
});
