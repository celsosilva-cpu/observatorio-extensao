// Trava compartilhada do SIGAA: um robô por vez, entre todos os processos.
//
// O SIGAA não tolera dois robôs da mesma conta ao mesmo tempo. Este módulo é a
// "chave do SIGAA": antes de fazer login, o robô pede a chave ao Supabase; se
// outro processo estiver com ela — neste servidor, em outro servidor ou num
// script rodado à mão —, espera ou desiste. A regra atômica (quem pega primeiro)
// mora no banco: sql/migration-006-trava-sigaa.sql.
//
// Três decisões que valem saber:
//
// 1. REENTRANTE. O mesmo processo pode pedir a chave várias vezes (a coleta
//    longa pega no começo; o login, lá dentro, pede de novo a cada renovação de
//    sessão). Só a última devolução solta a chave de verdade.
//
// 2. PRAZO DE VALIDADE. Quem segura renova a cada minuto. Se o processo morrer
//    sem devolver, a chave se solta sozinha em TTL_SEGUNDOS.
//
// 3. FALHA ABERTA. Se o Supabase não responder (ele hiberna), o robô segue SEM
//    a trava, avisando no log. A aprovação de propostas não usa o Supabase para
//    mais nada e não pode parar por causa dele.
//
// Este arquivo não depende de nada do projeto (só de fetch, nativo no Node 18+)
// porque existe em dois repositórios: sigaa-automacao e observatorio-extensao.

const os = require('os');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

const TTL_SEGUNDOS = 300;
const BATIMENTO_MS = 60 * 1000;
const INTERVALO_ESPERA_MS = 15 * 1000;

function esperaPadraoMs() {
  const v = Number(process.env.SIGAA_TRAVA_ESPERA_MS);
  return Number.isFinite(v) && v >= 0 ? v : 10 * 60 * 1000;
}

// Identidade deste processo perante a trava. O servidor passa SIGAA_TRAVA_DONO
// aos robôs que dispara, para poder devolver a chave por eles se morrerem.
function donoPadrao() {
  return process.env.SIGAA_TRAVA_DONO
    || `${os.hostname()}:${process.pid}:${crypto.randomBytes(4).toString('hex')}`;
}

// Texto que os OUTROS robôs veem quando encontram o SIGAA ocupado.
function descricaoPadrao() {
  const script = path.basename(process.argv[1] || 'node');
  return `${script} @ ${process.env.SIGAA_TRAVA_ORIGEM || os.hostname()}`;
}

async function rpcSupabase(funcao, corpo) {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL/SUPABASE_KEY não definidas');
  const resposta = await fetch(`${url}/rest/v1/rpc/${funcao}`, {
    method: 'POST',
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(corpo || {}),
    signal: AbortSignal.timeout(10000),
  });
  if (!resposta.ok) {
    throw new Error(`HTTP ${resposta.status} em ${funcao}: ${(await resposta.text()).slice(0, 200)}`);
  }
  return resposta.json();
}

function criarTrava({
  rpc = rpcSupabase,
  dono = donoPadrao(),
  agora = Date.now,
  dormir = (ms) => new Promise((r) => setTimeout(r, ms)),
  log = console,
} = {}) {
  let nivel = 0;          // quantas vezes este processo pegou a chave e ainda não devolveu
  let batimento = null;   // renovação periódica enquanto a chave é nossa

  // Toda conversa com o banco passa por esta fila, uma de cada vez. Sem ela, um
  // "devolver" disparado sem await (navegador fechando) poderia chegar ao banco
  // DEPOIS do "pedir" seguinte e soltar a chave recém-pega.
  let fila = Promise.resolve();
  function emSerie(tarefa) {
    const resultado = fila.then(tarefa, tarefa);
    fila = resultado.catch(() => {});
    return resultado;
  }

  const pedir = (descricao) => rpc('adquirir_trava_sigaa', {
    p_dono: dono,
    p_descricao: descricao,
    p_ttl_segundos: TTL_SEGUNDOS,
  });

  function ligarBatimento(descricao) {
    if (batimento) return;
    batimento = setInterval(() => {
      emSerie(async () => {
        if (nivel === 0) return;
        try {
          const r = await pedir(descricao);
          if (!r.adquirida) {
            log.error(`[trava-sigaa] ATENÇÃO: a chave do SIGAA passou para "${r.descricao}" `
              + `enquanto este robô ainda trabalhava. Dois robôs podem estar no SIGAA agora.`);
          }
        } catch (_) { /* soluço de rede: a próxima batida tenta de novo */ }
      });
    }, BATIMENTO_MS);
    batimento.unref(); // não segura o processo vivo só por causa da renovação
  }

  function desligarBatimento() {
    if (batimento) clearInterval(batimento);
    batimento = null;
  }

  // Pede a chave. Devolve { ok: true } ou { ok: false, ocupadaPor, desde }.
  // esperarMs: quanto tempo insistir se estiver ocupada (0 = responde na hora).
  function adquirir(descricao = descricaoPadrao(), { esperarMs = esperaPadraoMs() } = {}) {
    return emSerie(async () => {
      if (nivel > 0) { nivel++; return { ok: true }; }

      const limite = agora() + esperarMs;
      let avisou = false;
      for (;;) {
        let r;
        try {
          r = await pedir(descricao);
        } catch (e) {
          log.warn(`[trava-sigaa] Supabase não respondeu (${e.message}). `
            + `Seguindo SEM GARANTIA de que não há outro robô no SIGAA.`);
          nivel++;
          return { ok: true, semGarantia: true };
        }
        if (r.adquirida) {
          nivel++;
          ligarBatimento(descricao);
          return { ok: true };
        }
        if (agora() >= limite) {
          return { ok: false, ocupadaPor: r.descricao, desde: r.adquirida_em };
        }
        if (!avisou) {
          log.log(`[trava-sigaa] SIGAA ocupado por "${r.descricao}" — aguardando liberar `
            + `(até ${Math.round(esperarMs / 60000)} min).`);
          avisou = true;
        }
        await dormir(Math.min(INTERVALO_ESPERA_MS, Math.max(1, limite - agora())));
      }
    });
  }

  // Devolve a chave. Só a última devolução (nível zero) fala com o banco.
  function liberar() {
    return emSerie(async () => {
      if (nivel === 0) return;
      nivel--;
      if (nivel > 0) return;
      desligarBatimento();
      try {
        await rpc('liberar_trava_sigaa', { p_dono: dono });
      } catch (e) {
        log.warn(`[trava-sigaa] Não consegui devolver a chave (${e.message}). `
          + `Ela se solta sozinha em até ${TTL_SEGUNDOS / 60} min.`);
      }
    });
  }

  // Devolve a chave em nome de OUTRO processo (um robô filho que terminou ou
  // foi morto pelo watchdog). Não faz nada se a chave não for dele.
  async function liberarDono(outroDono) {
    try {
      await rpc('liberar_trava_sigaa', { p_dono: outroDono });
    } catch (_) { /* o prazo de validade resolve */ }
  }

  // Quem está com a chave agora? null = não deu para saber (Supabase fora).
  async function situacao() {
    try {
      return await rpc('situacao_trava_sigaa', {});
    } catch (_) {
      return null;
    }
  }

  return { adquirir, liberar, liberarDono, situacao, dono };
}

// A trava deste processo. Os testes criam as suas com criarTrava().
module.exports = { ...criarTrava(), criarTrava };
