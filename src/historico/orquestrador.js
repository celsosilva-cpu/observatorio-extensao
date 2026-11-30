const descoberta   = require('./descoberta');
const detalhamento = require('./detalhamento');
const biTransform  = require('./bi-transform');
const storage      = require('./storage');
const trava        = require('../automation/trava-sigaa');

// Estado em memória da execução atual (um robô por vez)
let _execucaoAtiva = null;

function estaRodando() { return _execucaoAtiva !== null; }
function estadoAtual() { return _execucaoAtiva; }

// ── Atualiza o site público ao fim da coleta ─────────────────────────────────
// Terminou de coletar, publica: gera os arquivos do site e grava no repositório
// (src/publicacao). É por isso que quem visita o site vê a coleta nova sem
// ninguém precisar fazer mais nada.
//
// O SIGAA já não é necessário nesta etapa, então a chave é devolvida ANTES —
// publicar leva minutos, e os robôs da automação não devem esperar por isso. A
// coleta continua "em andamento" (fase "publicando") até o fim, para que outra
// não comece no meio.
//
// É best-effort: uma falha aqui NUNCA derruba a coleta. O que aconteceu fica no
// registro de atividades, com o nome de quem pediu a coleta.
async function atualizarObservatorio(motivo) {
  const ativa = _execucaoAtiva;
  if (ativa) ativa.fase = 'publicando';
  await trava.liberar();
  try {
    await require('../publicacao/automatica').depoisDaColeta({
      motivo,
      execucaoId: ativa?.execucaoId ?? null,
      pedidaPor: ativa?.pedidaPor ?? null,
    });
  } catch (err) {
    console.error(`[OBSERVATORIO] Falha ao publicar o site (${motivo}): ${err.message}`);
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
// `opcoes.pedidaPor` diz quem pediu ({ usuario, origem }): acompanha a execução
// para que a publicação automática do fim saia no nome de quem começou.
async function executar(filtros = {}, opcoes = {}) {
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
    pedidaPor: opcoes.pedidaPor || null,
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
async function retomar(opcoes = {}) {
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
    pedidaPor: opcoes.pedidaPor || null,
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
async function executarBITransform(opcoes = {}) {
  if (estaRodando()) throw new Error('Já há uma coleta em andamento');

  const execucaoId = await storage.criarExecucao('bi_transform', {});
  _execucaoAtiva = {
    execucaoId,
    fase: 'bi_transform',
    filtros: {},
    progresso: { descobertos: 0, detalhados: 0, erros: 0 },
    iniciadoEm: new Date().toISOString(),
    pedidaPor: opcoes.pedidaPor || null,
  };

  biTransform.executar({ execucaoId }).then(async (result) => {
    await storage.finalizarExecucao(execucaoId, 'concluido', { total_detalhados: result.total });
    await atualizarObservatorio('bi transform');
  }).catch(async (err) => {
    // Sem esta linha a falha sumia: a execução ficava marcada "erro" e ninguém
    // tinha como saber por quê.
    console.error(`[ORQUESTRADOR] Erro no BI transform: ${err.message}`);
    await storage.finalizarExecucao(execucaoId, 'erro', {}).catch(() => {});
  }).finally(() => {
    _execucaoAtiva = null;
  });

  return { execucaoId };
}

// ── Coleta de MEMBROS: a lista nominal de equipe e público alvo ──────────────
// Visita só a tela de membros das ações que ainda não têm lista (ver
// coleta-equipe.js). É retomável por natureza: pedir de novo continua de onde
// parou. filtros: { ano?, tipos? } — sem `tipos`, todas as modalidades.
async function executarEquipe(filtros = {}, opcoes = {}) {
  if (estaRodando()) throw new Error('Já há uma coleta em andamento');

  const coletaEquipe = require('./coleta-equipe');
  const recorte = {
    ano: filtros.ano ? parseInt(filtros.ano, 10) : null,
    tipos: Array.isArray(filtros.tipos) && filtros.tipos.length ? filtros.tipos : ['TODOS'],
  };

  await segurarSigaa();
  let execucaoId, plano, client;
  try {
    const { createClient } = require('@supabase/supabase-js');
    client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY);
    plano = await coletaEquipe.planejar(client, recorte);
    execucaoId = await storage.criarExecucao('equipe', recorte);
  } catch (err) {
    await trava.liberar();
    throw err;
  }
  _execucaoAtiva = {
    execucaoId,
    fase: 'equipe',
    filtros: recorte,
    progresso: { descobertos: plano.todas.length, total: plano.fila.length, detalhados: 0, erros: 0 },
    iniciadoEm: new Date().toISOString(),
    pedidaPor: opcoes.pedidaPor || null,
  };

  (async () => {
    try {
      const resumo = await coletaEquipe.coletar({
        client,
        fila: plano.fila,
        log: (m) => console.log(`[equipe] ${m}`),
        onProgresso: (p) => {
          if (!_execucaoAtiva) return;
          _execucaoAtiva.progresso.detalhados = p.feitos;
          _execucaoAtiva.progresso.erros = p.erros;
        },
      });
      await storage.finalizarExecucao(execucaoId, 'concluido', {
        total_descobertos: plano.todas.length,
        total_detalhados: resumo.ok + resumo.semLista,
        total_erros: resumo.erro + resumo.naoLocalizada,
      });
      // Só publica se entrou gente nova: sem lista nova, o site não muda.
      if (resumo.ok > 0) await atualizarObservatorio('coleta de membros das equipes');
    } catch (err) {
      console.error(`[ORQUESTRADOR] Erro na coleta de membros: ${err.message}`);
      await storage.finalizarExecucao(execucaoId, 'erro', {}).catch(() => {});
    } finally {
      _execucaoAtiva = null;
      await trava.liberar();
    }
  })();

  return { execucaoId, pendentes: plano.fila.length, noRecorte: plano.todas.length };
}

module.exports = {
  executar,
  retomar,
  executarBITransform,
  executarEquipe,
  estaRodando,
  estadoAtual,
};
