// ════════════════════════════════════════════════════════════════════════════
// fetch com nova tentativa para chamadas ao Supabase.
//
// MOTIVO (18/08/2026): uma instabilidade de rede de poucos minutos derrubou duas
// execuções seguidas do detalhamento. O erro era "TypeError: fetch failed" numa
// gravação — e a rotina que registra o erro TAMBÉM escreve no banco, então
// falhava junto e matava o processo. Perdia-se a execução inteira por causa de
// um soluço de rede.
//
// Aqui o problema é atacado na raiz: o supabase-js aceita um fetch customizado,
// então basta envolvê-lo. Todas as chamadas passam a tolerar falha transitória,
// sem precisar alterar cada função de storage.
//
// Só reenvia em ERRO DE REDE (fetch rejeitado). Respostas HTTP de erro — 400,
// 409, 500 — passam direto, porque são respostas legítimas do servidor e
// reenviar poderia duplicar efeito.
// ════════════════════════════════════════════════════════════════════════════

// Paciência total ≈ 90s (2+4+8+16+30+30). Era ~30s até 05/11/2026, quando o
// projeto do Supabase cochilou no meio de um lote: cada chamada esgotava as
// tentativas em 30s e o lote morria na ação 30 de 35. O banco respondeu de novo
// poucos minutos depois — bastava esperar mais.
const TENTATIVAS = Number(process.env.SUPABASE_RETRY_TENTATIVAS || 7);
const ESPERA_BASE_MS = Number(process.env.SUPABASE_RETRY_ESPERA_MS || 2000);
const ESPERA_MAX_MS = Number(process.env.SUPABASE_RETRY_ESPERA_MAX_MS || 30000);

function ehErroDeRede(e) {
  const m = String((e && e.message) || e).toLowerCase();
  return m.includes('fetch failed')
    || m.includes('econnreset')
    || m.includes('etimedout')
    || m.includes('enotfound')
    || m.includes('eai_again')
    || m.includes('socket hang up')
    || m.includes('network');
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchResiliente(url, opcoes) {
  let ultimo;
  for (let i = 0; i < TENTATIVAS; i++) {
    try {
      return await fetch(url, opcoes);
    } catch (e) {
      ultimo = e;
      if (!ehErroDeRede(e) || i === TENTATIVAS - 1) throw e;
      const espera = Math.min(ESPERA_BASE_MS * Math.pow(2, i), ESPERA_MAX_MS); // 2s…30s
      console.error(
        `  [rede] falha ao falar com o Supabase (${e.message}); ` +
        `nova tentativa ${i + 1}/${TENTATIVAS - 1} em ${espera / 1000}s`
      );
      await dormir(espera);
    }
  }
  throw ultimo;
}

module.exports = { fetchResiliente, ehErroDeRede };
