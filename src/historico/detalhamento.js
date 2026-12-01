const crypto = require('crypto');

const { login } = require('../automation/login');
const storage   = require('./storage');
const { parsearTurmasCurricularizacao } = require('./parsear-turmas');
const { parsearPlanoCurso, cursoPorCodigoComponente } = require('./parsear-plano-curso');
const { parsearVersaoImpressao } = require('./parsear-impressao');
const { guardarAmostra } = require('./amostras-ficha');
const { abrirLupaUnica, abrirLupaDaLinha, extrairCamposLupa } = require('./detalhamento-lupa');
const { abrirBuscarAcoes, aplicarFiltroCodigo, aplicarFiltroAnoTipo, abrirListagemComAcao,
        listagemTemResultado, marcarLinkDaLinha, clicarAlvoMarcado, clicarImpressoraDaLinha }
  = require('./detalhamento-navegacao');
const { abrirVisualizacaoDaAcao, extrairContagensMembros, montarCamposParticipantes }
  = require('./detalhamento-membros');
const { anoDoCodigo, ehCodigoProvisorio } = require('./tipos-acao');

const CHECKPOINT_A_CADA = 10;
// O SIGAA derruba a sessão após ~45min/~100 ações. Renovamos o login
// preventivamente bem antes disso para a coleta não falhar em lote.
const RELOGIN_A_CADA = parseInt(process.env.HIST_RELOGIN_A_CADA || '40', 10);

// Pausa entre ações: trata o SIGAA com educação e evita bloqueio temporário
// em coletas grandes (ajustável conforme experiência operacional)
const PAUSA_ENTRE_ACOES_MS = 2000;

// ── Função principal ──────────────────────────────────────────────────────────
// codigos: se for uma lista, detalha ESCOPADO (só essas ações, forçando
// recoleta — ignora o "pulo rápido"). Caso contrário, processa a fila pendente.
async function executar({ execucaoId, onProgresso, codigos } = {}) {
  const log = (msg) => {
    const ts = new Date().toISOString().slice(11, 23);
    console.log(`[HIST:DETALHE ${ts}] ${msg}`);
    if (onProgresso) onProgresso({ fase: 'detalhamento', mensagem: msg });
  };

  // Escopado = recebeu uma lista de códigos (mesmo vazia). Lista vazia significa
  // "filtro sem ações" → não processa nada (não cai na fila inteira por engano).
  const escopado = Array.isArray(codigos);

  // Resgate de orfãos: itens em 'processando' ha mais de 30 min sao
  // residuo de crash do Playwright / restart do Railway. Marcamos como
  // 'erro' para que buscarPendentes os recapture. (Pulado no modo escopado.)
  if (!escopado) {
    try {
      const { resgatados, codigos: resg } = await storage.resgatarAbandonados(30);
      if (resgatados > 0) {
        log(`Resgatados ${resgatados} item(ns) abandonados: ${resg.join(', ')}`);
      }
    } catch (err) {
      log(`Falha ao resgatar abandonados (seguindo mesmo assim): ${err.message}`);
    }
  }

  let pendentes;
  if (escopado) {
    log(`Detalhamento ESCOPADO ao filtro: ${codigos.length} ações (recoleta forçada)`);
    pendentes = codigos.map((c) => ({ codigo: c, tentativas: 0 }));
  } else {
    log('Buscando itens pendentes na fila...');
    pendentes = await storage.buscarPendentes(1000);
  }
  // Código provisório não é detalhável (ver coletarDetalhesAcao): sai da lista
  // antes de começar. Deixá-lo entrar só para ser recusado contava a recusa
  // como ERRO da coleta, a cada coleta — erro que nenhuma coleta resolve.
  const provisorios = pendentes.filter((p) => ehCodigoProvisorio(p.codigo));
  if (provisorios.length) {
    log(`${provisorios.length} código(s) provisório(s) fora desta coleta, aguardando número no SIGAA: ${provisorios.map((p) => p.codigo).join(', ')}`);
    pendentes = pendentes.filter((p) => !ehCodigoProvisorio(p.codigo));
  }
  if (!pendentes.length) {
    log(escopado ? 'Nenhuma ação no filtro — nada a detalhar' : 'Fila vazia — nada a detalhar');
    return { total: 0, erros: 0 };
  }
  log(`${pendentes.length} itens na fila`);

  let { browser, page } = await login();
  let processados = 0;
  let erros = 0;
  let desdeLogin = 0; // ações navegadas desde o último login (skip não conta)

  // Pausa que NÃO depende da página. Usar page.waitForTimeout aqui já custou uma
  // execução: quando a renovação de sessão falhava, o laço seguia com a página
  // fechada e morria no próprio intervalo entre ações (18/08/2026).
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

  // Fecha o browser atual e refaz o login (sessão SIGAA nova).
  // Tenta mais de uma vez: o SSO da UFRA às vezes demora, e falhar aqui em
  // silêncio deixava `page` apontando para uma aba já fechada.
  const renovarSessao = async (motivo) => {
    log(`  ↻ Renovando sessão SIGAA (${motivo})...`);
    await browser.close().catch(() => {});
    let ultimo;
    for (let i = 0; i < 3; i++) {
      try {
        ({ browser, page } = await login());
        desdeLogin = 0;
        return;
      } catch (e) {
        ultimo = e;
        log(`  ↻ login falhou (${i + 1}/3): ${e.message.split('\n')[0]}`);
        if (i < 2) await dormir(15000 * (i + 1));
      }
    }
    // Sem sessão não há como seguir: interrompe de forma limpa, preservando o
    // que já foi gravado. A fila garante que a retomada continue de onde parou.
    throw new Error(`não foi possível renovar a sessão do SIGAA: ${ultimo && ultimo.message}`);
  };

  try {
    for (const [idx, item] of pendentes.entries()) {
      // Skip rápido: se já tem detalhes coletados, fecha a fila sem navegar
      // (economiza ~10s por ação e zero tráfego no SIGAA). NÃO se aplica no
      // modo escopado — ali a intenção é justamente RECOLETAR o grupo do filtro.
      if (!escopado) {
        const jaTem = await storage.buscarAcaoPorCodigo(item.codigo);
        if (jaTem && jaTem.detalhes_coletados) {
          log(`[${idx + 1}/${pendentes.length}] ⏭ ${item.codigo} já detalhada — pulando`);
          await storage.marcarConcluido(item.codigo);
          processados++;
          continue;
        }
      }

      // Renovação preventiva: evita que a sessão expire no meio do lote.
      if (desdeLogin >= RELOGIN_A_CADA) {
        await renovarSessao(`preventivo após ${desdeLogin} ações`);
      }

      desdeLogin++;
      log(`[${idx + 1}/${pendentes.length}] Detalhando ${item.codigo}...`);

      try {
        // Dentro do try: se o banco estiver fora do ar, esta anotação de fila
        // falha — e falhando aqui fora ela derrubava o lote inteiro (05/11/2026,
        // morreu na ação 30 de 35 por um cochilo do Supabase). Uma ação perdida
        // é retomável; o lote inteiro custa horas.
        await storage.marcarProcessando(item.codigo);

        const { sigaa_id, detalhesCompletos, parcial } = await coletarDetalhesAcao(page, item.codigo, log);

        // DEGRADADO NÃO SOBRESCREVE CONHECIDO.
        // `atualizarDetalhes` troca o JSONB inteiro, sem mesclar, e o BI apaga
        // e regrava as linhas de ODS e município da ação. Então uma coleta que
        // perdeu a lupa ou a tela de membros, gravada por cima de uma coleta
        // boa, APAGA participantes, ODS, municípios e curricularização dessa
        // ação — e o servidor publica o site logo em seguida, sem que a trava
        // de encolhimento (que olha total de ações e ano sumido) perceba.
        // Quando não há nada gravado, não há o que perder: segue e grava o que
        // deu para trazer, como antes.
        if (parcial) {
          const gravada = await storage.buscarAcaoPorCodigo(item.codigo);
          if (gravada && gravada.detalhes_coletados) {
            throw new Error('coleta parcial (lupa ou tela de membros falhou) — mantive o que já estava gravado');
          }
        }

        if (detalhesCompletos && Object.keys(detalhesCompletos).length > 0) {
          const hash = calcularHash(detalhesCompletos);
          const hashAtual = await storage.buscarHashAtual(item.codigo);

          if (hash !== hashAtual) {
            await storage.atualizarDetalhes(item.codigo, detalhesCompletos, hash, {
              sigaa_id,
              situacao: detalhesCompletos.situacao || undefined,
            });
            log(`  ✓ Salvo (sigaa_id=${sigaa_id || 'n/a'})`);
          } else {
            // Dados idênticos: não reescreve, mas garante a flag de coletado
            // (a descoberta pode tê-la zerado) para o BI incluir a ação.
            // A situação da ficha vai junto: se a descoberta carimbou outra na
            // coluna, a ficha — que acabou de ser lida — é quem vale.
            await storage.marcarColetado(item.codigo, { situacao: detalhesCompletos.situacao });
            log(`  ✓ Sem mudanças (hash idêntico)`);
          }

          await storage.marcarConcluido(item.codigo);
          processados++;
        } else {
          throw new Error('Nenhum detalhe extraído da impressão');
        }

      } catch (err) {
        log(`  ✗ ERRO: ${err.message}`);
        // Registrar o erro também é uma escrita no banco: se a causa do erro FOI
        // o banco, ela falha junto. Melhor esforço — anotar o erro não vale
        // interromper o lote.
        try {
          await storage.marcarErro(item.codigo, err.message);
        } catch (e) {
          log(`  (não deu para anotar o erro na fila: ${e.message})`);
        }
        erros++;
        // Erro típico de sessão expirada (formulário não carrega / página perdida)
        // → renova o login para a próxima ação se recuperar.
        if (/n[ãa]o carregou|Timeout|Target.*closed|detached|Navigation|net::/i.test(err.message)) {
          // NÃO engolir a falha: sem sessão nova, seguir com a página morta
          // derruba o laço adiante, num ponto que nada diz sobre a causa.
          await renovarSessao('erro sugere sessão expirada');
        }
      }

      if (execucaoId && (processados + erros) % CHECKPOINT_A_CADA === 0) {
        await storage.salvarCheckpoint(execucaoId, {
          fase: 'detalhamento',
          processados, erros,
          ultimo_codigo: item.codigo,
        });
        if (onProgresso) onProgresso({
          fase: 'detalhamento', processados, total: pendentes.length, erros,
        });
      }

      // Pausa entre ações para não sobrecarregar o SIGAA.
      // Sleep puro, de propósito: não depende de página viva.
      if (idx < pendentes.length - 1) {
        await dormir(PAUSA_ENTRE_ACOES_MS);
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  log(`Concluído: ${processados} sucesso, ${erros} erros`);
  return { total: processados, erros };
}

// ── Coleta completa de UMA ação (3 viagens ao SIGAA) ─────────────────────────
// Viagem 1: página de impressão (campos básicos) + sigaa_id
// Viagem 2: lupa (carga horária turma, atividade complementar, público interno/externo)
// Viagem 3: Certificação/Declaração (membros) → contagem de participantes por categoria
// Retorna { sigaa_id, detalhesCompletos } com tudo fundido.
async function coletarDetalhesAcao(page, codigo, log) {
  // Código provisório ("PSxxx-2024") não identifica uma ação: toda ação sem
  // número daquela modalidade e ano aparece no SIGAA com o mesmo código. O robô
  // abriria a primeira linha que achasse e gravaria, nesta ação, os dados de
  // OUTRA. Aconteceu com as quatro detalhadas em 16-18/08/2026 (título da
  // descoberta ≠ título no detalhe) e de novo em 29/11/2026. Recusar é o único
  // comportamento seguro: melhor ficar sem detalhe do que com o detalhe errado.
  if (ehCodigoProvisorio(codigo)) {
    throw new Error(
      `Código provisório (${codigo}) não identifica uma única ação no SIGAA — `
      + `detalhar por ele gravaria os dados de outra ação. `
      + `A ação precisa receber número no SIGAA antes de ser detalhada.`
    );
  }

  // Viagem 1: listagem filtrada por código → página de impressão
  await abrirListagemComAcao(page, codigo, 'codigo');

  // A busca por CÓDIGO do SIGAA não encontra PRESTAÇÃO DE SERVIÇOS — nem com o
  // código que a própria listagem exibe (PS001-2025 e PS033-2025 respondem
  // "Não foram encontrados resultados", enquanto PJ001-2025 e PG001-2025 vêm na
  // hora; verificado em 04/11/2026). Quando a busca não devolve linha, o robô
  // cai para a listagem por ano+tipo, tirando os dois do próprio código.
  let modo = 'codigo';
  if (!(await listagemTemResultado(page, codigo))) {
    log('  busca por código não devolveu resultado — tentando pela listagem (ano + tipo)');
    modo = 'listagem';
    await abrirListagemComAcao(page, codigo, modo);
  }

  const { sigaa_id, detalhes } = modo === 'listagem'
    ? await abrirEExtrairDetalhesDaLinha(page, codigo, log)
    : await abrirEExtrairDetalhes(page, codigo, log);

  // Viagem 2: volta à listagem (do mesmo jeito) e entra na lupa
  await abrirListagemComAcao(page, codigo, modo);

  const extras = await extrairCamposLupa(page, log, { codigo, porLinha: modo === 'listagem' });

  // Viagem 3: Certificação/Declaração (membros) → contagem por categoria
  const contagens = await extrairContagensMembros(page, codigo, log);
  const camposParticipantes = montarCamposParticipantes(contagens);

  // Esta coleta deu certo por inteiro, ou alguma das três viagens caiu?
  // Uma falha de rede na lupa ou na tela de membros devolve campos vazios ou
  // nulos — que são indistinguíveis de "esta ação realmente não tem nada".
  // Quem grava precisa saber a diferença, senão um timeout apaga do banco o
  // que uma coleta boa já tinha trazido. O marcador não entra no JSONB.
  const parcial = Boolean(extras._lupaFalhou) || Boolean(contagens.naoLocalizada);
  delete extras._lupaFalhou;

  const detalhesCompletos = { ...detalhes, ...extras, ...camposParticipantes };
  return { sigaa_id, detalhesCompletos, parcial };
}

// ── Abre a ação na listagem e extrai detalhes via página de impressão ───────
// Lê a página de impressão já aberta. Separado para que os dois caminhos de
// localização (por código e por linha da listagem) compartilhem a extração.
async function lerPaginaImpressao(page, codigo) {
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const texto = await extrairTextoImpressao(page);
  // Só grava se AMOSTRAS_FICHA_DIR estiver definida — ver amostras-ficha.js.
  guardarAmostra(codigo, texto);
  return parsearVersaoImpressao(texto);
}

async function abrirEExtrairDetalhesDaLinha(page, codigo, log) {
  const achado = await clicarImpressoraDaLinha(page, codigo);
  if (!achado) {
    throw new Error(`Ação ${codigo} não encontrada na listagem por ano+tipo `
      + `(pode estar em outra página da listagem)`);
  }
  if (achado.sigaa_id) log(`  sigaa_id interno = ${achado.sigaa_id}`);
  return { sigaa_id: achado.sigaa_id, detalhes: await lerPaginaImpressao(page, codigo) };
}

async function abrirEExtrairDetalhes(page, codigo, log) {
  // Captura o sigaa_id (ID interno) do onclick do link da ação
  const sigaa_id = await page.evaluate(() => {
    const links = document.querySelectorAll('a[onclick], input[onclick]');
    for (const el of links) {
      const onclick = el.getAttribute('onclick') || '';
      const m = onclick.match(/['"]id['"]\s*:\s*['"](\d+)['"]/);
      if (m) return m[1];
    }
    return null;
  });

  if (sigaa_id) log(`  sigaa_id interno = ${sigaa_id}`);

  // Procura ícone de impressora na linha da ação encontrada
  const iconeImpressora = page.locator('td a:has(img[src*="printer"])').first();
  const temIcone = await iconeImpressora.isVisible({ timeout: 5000 }).catch(() => false);

  if (!temIcone) {
    // Sem ícone de impressora — tenta clicar no link de detalhes principal
    log(`  Ícone de impressora não encontrado, tentando link principal...`);
    const linkPrincipal = page.locator(`td a:has-text("${codigo}")`).first();
    if (await linkPrincipal.isVisible({ timeout: 3000 }).catch(() => false)) {
      await linkPrincipal.click();
    } else {
      throw new Error(`Ação ${codigo} não encontrada na listagem (sem ícone nem link)`);
    }
  } else {
    await iconeImpressora.click();
  }

  return { sigaa_id, detalhes: await lerPaginaImpressao(page, codigo) };
}

// ── Extração de texto da página de impressão (mesma lógica do Robô 1) ───────
async function extrairTextoImpressao(pagina) {
  return pagina.evaluate(() => {
    const linhas = [];
    document.querySelectorAll('tr').forEach(tr => {
      const cells = Array.from(tr.querySelectorAll('td, th'));
      if (!cells.length) return;
      const textos = cells.map(c =>
        c.innerText.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
      );
      linhas.push(textos.join('\t'));
    });
    document.querySelectorAll('p, li, h1, h2, h3, h4, b, strong').forEach(el => {
      if (el.closest('td') || el.closest('th') || el.closest('table')) return;
      const tag = el.tagName;
      if (tag === 'B' || tag === 'STRONG') {
        if (el.closest('p, li')) return;
        const label = el.innerText.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!label) return;
        const INLINE = new Set(['BR','SPAN','A','FONT','EM','I','U','ABBR','CITE','SMALL','SUB','SUP']);
        let valor = '';
        let sib = el.nextSibling;
        while (sib) {
          if (sib.nodeType === Node.TEXT_NODE) { valor += sib.textContent.replace(/\s+/g, ' '); sib = sib.nextSibling; }
          else if (sib.nodeType === Node.ELEMENT_NODE && INLINE.has(sib.tagName)) {
            if (sib.tagName !== 'BR') valor += sib.innerText.replace(/[\r\n]+/g, ' ');
            sib = sib.nextSibling;
          } else { break; }
        }
        valor = valor.trim();
        linhas.push(valor ? label + '\t' + valor : label);
      } else {
        const t = el.innerText.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return;
        const fc = el.firstElementChild;
        if (fc?.tagName === 'STRONG' || fc?.tagName === 'B') {
          const label = fc.innerText.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
          const INLINE = new Set(['BR','SPAN','A','FONT','EM','I','U']);
          let textAfter = '';
          let sib = fc.nextSibling;
          while (sib) {
            if (sib.nodeType === Node.TEXT_NODE) { textAfter += sib.textContent.replace(/\s+/g, ' '); sib = sib.nextSibling; }
            else if (sib.nodeType === Node.ELEMENT_NODE && INLINE.has(sib.tagName)) {
              if (sib.tagName !== 'BR') textAfter += sib.innerText.replace(/[\r\n]+/g, ' ');
              sib = sib.nextSibling;
            } else { break; }
          }
          textAfter = textAfter.trim();
          linhas.push(textAfter ? label + '\t' + textAfter : t);
        } else { linhas.push(t); }
      }
    });
    return linhas.filter(l => l.trim()).join('\n');
  });
}

// O leitor dos campos (texto da página → objeto) mora em parsear-impressao.js:
// é função pura, e fora deste arquivo pode ser testada sem navegador.

function calcularHash(detalhes) {
  const campos = {
    titulo:             detalhes.titulo             ?? null,
    situacao:           detalhes.situacao           ?? null,
    coordenacao:        detalhes.coordenacao        ?? null,
    fonteFinanciamento: detalhes.fonteFinanciamento ?? null,
    areaPrincipal:      detalhes.areaPrincipal      ?? null,
    cargaHoraria:       detalhes.cargaHoraria       ?? null,
    // Contagens de participantes por categoria entram no hash para que
    // reprocessamentos detectem dados novos/alterados e persistam.
    membrosExterno:     detalhes.membrosExterno     ?? null,
    membrosDocente:     detalhes.membrosDocente     ?? null,
    membrosDiscente:    detalhes.membrosDiscente    ?? null,
    membrosServidor:    detalhes.membrosServidor    ?? null,
    publicoExterno:     detalhes.publicoExterno     ?? null,
    publicoDocente:     detalhes.publicoDocente     ?? null,
    publicoDiscente:    detalhes.publicoDiscente    ?? null,
    publicoServidor:    detalhes.publicoServidor    ?? null,
    ods:                detalhes.ods                ?? null,
    modalidadeCurso:    detalhes.modalidadeCurso    ?? null,
    // Curricularização por curso: as turmas vinculadas (componente:curso) entram no
    // hash para que o vínculo ACE→curso, quando coletado/alterado, seja persistido.
    turmas: Array.isArray(detalhes.turmasCurricularizacao)
      ? detalhes.turmasCurricularizacao.map((t) => `${t.codigoComponente || t.componente || ''}:${t.curso || ''}`).join('|')
      : null,
  };
  return crypto.createHash('sha256').update(JSON.stringify(campos), 'utf8').digest('hex');
}

module.exports = { executar, extrairContagensMembros, montarCamposParticipantes, coletarDetalhesAcao, calcularHash, abrirVisualizacaoDaAcao };
