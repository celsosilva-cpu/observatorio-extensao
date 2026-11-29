const descoberta   = require('./descoberta');
const detalhamento = require('./detalhamento');
const biTransform  = require('./bi-transform');
const storage      = require('./storage');
const trava        = require('../automation/trava-sigaa');
const { gerar: gerarObservatorio } = require('../../scripts/gerar-dados-observatorio');

// Estado em memória da execução atual (um robô por vez)
let _execucaoAtiva = null;

function estaRodando() { return _execucaoAtiva !== null; }
function estadoAtual() { return _execucaoAtiva; }

// ── Atualiza o dataset do site público do Observatório ───────────────────────
// Após cada exportação BI, regenera site/observatorio/dados.json a partir do
// Supabase para que a página pública reflita os dados recém-coletados.
// É best-effort: uma falha aqui NUNCA derruba a coleta (só registra no log).
// (No Railway o arquivo é efêmero — volta ao commit no restart e é regerado na
//  próxima coleta; é exatamente o comportamento desejado.)
async function atualizarObservatorio(motivo) {
  try {
    const r = await gerarObservatorio();
    console.log(`[OBSERVATORIO] dados.json atualizado (${motivo}): ${r.total} ações | anos ${r.anos.join(', ')}`);
  } catch (err) {
    console.error(`[OBSERVATORIO] Falha ao atualizar dados.json (${motivo}): ${err.message}`);
  }
}

// ── Chave do SIGAA para a coleta inteira ─────────────────────────────────────
// A coleta fecha e reabre o navegador várias vezes (descoberta, depois
// detalhamento, que ainda renova o login a cada 40 ações). Se a chave fosse
// pega só em cada login, outro robô poderia entrar num desses intervalos e a
// coleta de horas morreria no login seguinte. Por isso ela é segurada aqui, do
// começo ao fim. Responde na hora (sem fila de espera): quem clicou "Iniciar
// Coleta" precisa saber já que o SIGAA está ocupado.
async function segurarSigaa() {
  const chave = await trava.adquirir('coleta do Observatório', { esperarMs: 0 });
  if (!chave.ok) {
    throw new Error(`SIGAA ocupado por outro robô ("${chave.ocupadaPor}"). Tente de novo quando ele terminar.`);
  }
}

// ── Iniciar coleta completa ───────────────────────────────────────────────────
async function executar(filtros = {}) {
  if (estaRodando()) throw new Error('Já há uma coleta em andamento');

  await segurarSigaa();
  let execucaoId;
  try {
    execucaoId = await storage.criarExecucao('completa', filtros);
  } catch (err) {
    await trava.liberar();
    throw err;
  }
  _execucaoAtiva = {
    execucaoId,
    fase: 'descoberta',
    filtros,
    progresso: { descobertos: 0, detalhados: 0, erros: 0 },
    iniciadoEm: new Date().toISOString(),
  };

  // Executa de forma assíncrona para não bloquear a resposta HTTP
  _executarAsync(execucaoId, filtros).catch(err => {
    console.error(`[ORQUESTRADOR] Erro fatal: ${err.message}`);
    _execucaoAtiva = null;
  });

  return { execucaoId };
}

async function _executarAsync(execucaoId, filtros) {
  const atualizar = (patch) => {
    if (_execucaoAtiva) Object.assign(_execucaoAtiva, patch);
  };

  const onProgresso = (info) => {
    if (!_execucaoAtiva) return;
    if (info.fase) _execucaoAtiva.fase = info.fase;
    if (info.processados !== undefined) {
      if (info.fase === 'detalhamento') _execucaoAtiva.progresso.detalhados = info.processados;
    }
    if (info.total !== undefined) _execucaoAtiva.progresso.total = info.total;
    if (info.erros   !== undefined) _execucaoAtiva.progresso.erros   = info.erros;
  };

  try {
    // ── Fase 1: Descoberta ──────────────────────────────────────────────────
    atualizar({ fase: 'descoberta' });
    const resultDesc = await descoberta.executar(filtros, { execucaoId, onProgresso });
    atualizar({ progresso: { ..._execucaoAtiva?.progresso, descobertos: resultDesc.total } });

    await storage.atualizarExecucao(execucaoId, {
      tipo: 'completa',
      total_descobertos: resultDesc.total,
    });

    // ── Fase 2: Detalhamento (ESCOPADO ao filtro) ──────────────────────────
    // "Iniciar Coleta" atualiza só as ações que batem com o filtro escolhido.
    atualizar({ fase: 'detalhamento' });
    const codigosFiltro = await storage.buscarCodigosPorFiltro(filtros);
    onProgresso({ fase: 'detalhamento', mensagem: `${codigosFiltro.length} ações no filtro` });
    const resultDet = await detalhamento.executar({ execucaoId, onProgresso, codigos: codigosFiltro });

    await storage.atualizarExecucao(execucaoId, {
      total_detalhados: resultDet.total,
      total_erros:      resultDet.erros,
    });

    // ── Fase 3: BI Transform ────────────────────────────────────────────────
    atualizar({ fase: 'bi_transform' });
    const resultBI = await biTransform.executar({ execucaoId, onProgresso });

    // ── Finalização ─────────────────────────────────────────────────────────
    await storage.finalizarExecucao(execucaoId, 'concluido', {
      total_descobertos: resultDesc.total,
      total_detalhados:  resultDet.total,
      total_erros:       resultDet.erros + resultBI.erros,
    });

    await atualizarObservatorio('coleta completa');

  } catch (err) {
    await storage.finalizarExecucao(execucaoId, 'erro', {}).catch(() => {});
    throw err;
  } finally {
    _execucaoAtiva = null;
    await trava.liberar();
  }
}

// ── Retomar execução pausada/com erro ────────────────────────────────────────
// Retoma apenas o detalhamento (pula descoberta) e re-executa BI no fim
async function retomar() {
  if (estaRodando()) throw new Error('Já há uma coleta em andamento');

  const execucaoPausada = await storage.buscarUltimaExecucaoPausada();
  if (!execucaoPausada) throw new Error('Nenhuma execução pausada encontrada para retomar');

  await segurarSigaa();
  const execucaoId = execucaoPausada.id;
  _execucaoAtiva = {
    execucaoId,
    fase: 'detalhamento',
    filtros: execucaoPausada.filtros,
    progresso: { descobertos: execucaoPausada.total_descobertos, detalhados: 0, erros: 0 },
    iniciadoEm: new Date().toISOString(),
    retomada: true,
  };

  _retomarAsync(execucaoId).catch(err => {
    console.error(`[ORQUESTRADOR] Erro ao retomar: ${err.message}`);
    _execucaoAtiva = null;
  });

  return { execucaoId, mensagem: 'Retomando detalhamento...' };
}

async function _retomarAsync(execucaoId) {
  const onProgresso = (info) => {
    if (!_execucaoAtiva) return;
    if (info.fase) _execucaoAtiva.fase = info.fase;
    if (info.processados !== undefined) _execucaoAtiva.progresso.detalhados = info.processados;
  };

  try {
    await storage.atualizarExecucao(execucaoId, { status: 'executando' });

    const resultDet = await detalhamento.executar({ execucaoId, onProgresso });
    const resultBI  = await biTransform.executar({ execucaoId, onProgresso });

    await storage.finalizarExecucao(execucaoId, 'concluido', {
      total_detalhados: resultDet.total,
      total_erros:      resultDet.erros + resultBI.erros,
    });

    await atualizarObservatorio('retomada');

  } catch (err) {
    await storage.finalizarExecucao(execucaoId, 'erro', {}).catch(() => {});
    throw err;
  } finally {
    _execucaoAtiva = null;
    await trava.liberar();
  }
}

// ── Apenas executar BI transform (sem coletar do SIGAA) ──────────────────────
async function executarBITransform() {
  if (estaRodando()) throw new Error('Já há uma coleta em andamento');

  const execucaoId = await storage.criarExecucao('bi_transform', {});
  _execucaoAtiva = {
    execucaoId,
    fase: 'bi_transform',
    filtros: {},
    progresso: { descobertos: 0, detalhados: 0, erros: 0 },
    iniciadoEm: new Date().toISOString(),
  };

  biTransform.executar({ execucaoId }).then(async (result) => {
    await storage.finalizarExecucao(execucaoId, 'concluido', { total_detalhados: result.total });
    await atualizarObservatorio('bi transform');
  }).catch(async (err) => {
    await storage.finalizarExecucao(execucaoId, 'erro', {}).catch(() => {});
  }).finally(() => {
    _execucaoAtiva = null;
  });

  return { execucaoId };
}

module.exports = {
  executar,
  retomar,
  executarBITransform,
  estaRodando,
  estadoAtual,
};
