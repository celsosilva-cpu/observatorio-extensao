const crypto = require('crypto');

const { tratarLinhas, completarNomes } = require('./participantes/linhas-equipe');
const { login } = require('../automation/login');
const storage   = require('./storage');
const { parsearTurmasCurricularizacao } = require('./parsear-turmas');
const { parsearPlanoCurso, cursoPorCodigoComponente } = require('./parsear-plano-curso');
const { tipoDoCodigo, anoDoCodigo, ehCodigoProvisorio } = require('./tipos-acao');

const URL_PORTAL = 'https://sigaa.ufra.edu.br/sigaa/extensao/menu.jsf';
// Formulário "Emitir Certificação/Declaração (membros)" da aba CCEP.
// Link direto descoberto no HTML do menu — evita depender de cliques em abas JSF.
const URL_CERT_MEMBROS = 'https://sigaa.ufra.edu.br/sigaa/extensao/DocumentosAutenticados/form.jsf?aba=ccep';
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

// ── Navega para Buscar Ações ─────────────────────────────────────────────────
// Robusto: clica em "Buscar Ações" e CONFIRMA que o formulário de busca
// realmente carregou (checkbox de código presente). Se não carregar — o que
// acontece quando o estado do módulo ficou "sujo" por uma tela anterior, como
// o formulário de certificação — reseta o contexto do módulo Extensão
// (verMenuExtensao.do) e tenta de novo, até 3 vezes.
async function abrirBuscarAcoes(page) {
  const formSel = 'input[name="formBuscaAtividade:selectBuscaCodigo"]';

  const clicarTexto = (texto) => page.evaluate((t) => {
    for (const a of document.querySelectorAll('a')) {
      if (a.innerText.trim() === t) { a.click(); return true; }
    }
    return false;
  }, texto);

  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    // A partir da 2ª tentativa, reentra "limpo" no módulo antes de tentar
    if (tentativa > 1) {
      await page.goto(URL_PORTAL, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1000);
    }

    // Ativa a aba "Informações Gerais" (onde fica "Buscar Ações"). Telas
    // anteriores — em especial o formulário de certificação (?aba=ccep) —
    // trocam a aba ativa do menu e escondem "Buscar Ações"; clicar a aba
    // reativa o link. Em sessão limpa, é inofensivo.
    await clicarTexto('Informações Gerais');
    await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);

    await clicarTexto('Buscar Ações');
    await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});

    // Confirma que o formulário de busca apareceu de fato
    const carregou = await page.locator(formSel).first()
      .waitFor({ state: 'attached', timeout: 8000 })
      .then(() => true)
      .catch(() => false);

    if (carregou) {
      await page.waitForTimeout(500);
      return;
    }
  }

  throw new Error('Buscar Ações: formulário de busca não carregou após 3 tentativas');
}

// ── Marca filtro de código e preenche ────────────────────────────────────────
async function aplicarFiltroCodigo(page, codigo) {
  await marcarFiltro(page, 'formBuscaAtividade:selectBuscaCodigo');
  await page.fill('input[name="formBuscaAtividade:buscaCodigo"]', codigo);
}

async function marcarFiltro(page, cbName) {
  const cb = page.locator(`input[name="${cbName}"]`);
  if (!(await cb.isChecked().catch(() => false))) {
    await cb.click({ timeout: 10000 });
    await page.waitForTimeout(300);
  }
}

// Filtro de ano + tipo da ação — o caminho alternativo, para quando a busca
// por código não acha a ação (ver comentário em coletarDetalhesAcao).
async function aplicarFiltroAnoTipo(page, { ano, tipo }) {
  await marcarFiltro(page, 'formBuscaAtividade:selectBuscaAno');
  await page.fill('input[name="formBuscaAtividade:buscaAno"]', String(ano));
  await marcarFiltro(page, 'formBuscaAtividade:selectBuscaTipoAtividade');
  await page.selectOption('select[name="formBuscaAtividade:buscaTipoAcao"]', { label: tipo });
  await page.waitForTimeout(300);
}

// Abre "Buscar Ações" e submete o filtro escolhido: por código (uma linha) ou
// por ano+tipo (listagem da modalidade inteira naquele ano).
async function abrirListagemComAcao(page, codigo, modo) {
  await page.goto(URL_PORTAL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(1000);
  await abrirBuscarAcoes(page);
  if (modo === 'listagem') {
    const tipo = tipoDoCodigo(codigo);
    const ano  = anoDoCodigo(codigo);
    if (!tipo || !ano) {
      throw new Error(`Não dá para listar por ano+tipo: o código ${codigo} não revela modalidade/ano`);
    }
    await aplicarFiltroAnoTipo(page, { ano, tipo });
  } else {
    await aplicarFiltroCodigo(page, codigo);
  }
  await page.click('input[name="formBuscaAtividade:btBuscar"]');
  await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  await page.waitForTimeout(1500);
}

// A busca trouxe alguma ação? Vale como resultado o ícone de impressão OU uma
// linha que exiba o código — porque algumas ações aparecem sem o ícone e eram
// abertas pelo link do próprio código. Assim o caminho alternativo entra só
// quando a busca realmente não achou nada, e não quando achou de outro jeito.
// (O código digitado no formulário fica no `value` do input, que não conta como
// texto da linha — então a tela de "nenhum resultado" não dá falso positivo.)
async function listagemTemResultado(page, codigo) {
  return page.evaluate((cod) => {
    if (document.querySelectorAll('img[src*="printer"]').length > 0) return true;
    return [...document.querySelectorAll('tr')].some((tr) => tr.innerText.includes(cod));
  }, codigo);
}

// ── Abre a ação na listagem e extrai detalhes via página de impressão ───────
// Lê a página de impressão já aberta. Separado para que os dois caminhos de
// localização (por código e por linha da listagem) compartilhem a extração.
async function lerPaginaImpressao(page) {
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const texto = await extrairTextoImpressao(page);
  return parsearVersaoImpressao(texto);
}

// ── Caminho alternativo: achar a ação DENTRO de uma listagem grande ─────────
// Usado quando a busca por código não devolve nada. A listagem por ano+tipo
// traz dezenas de linhas, então aqui tudo é preso à LINHA do código pedido —
// pegar o "primeiro ícone de impressora da página" abriria a ação errada.
// Marca o link da linha com um atributo e devolve o sigaa_id lido na MESMA
// linha. Quem clica depois é o Playwright, pelo seletor abaixo: só ele espera a
// navegação. Clicar dentro do evaluate derruba o contexto no meio do caminho e
// o passo seguinte falha com "Execution context was destroyed".
const SELETOR_ALVO = 'a[data-robo-alvo="1"]';

async function marcarLinkDaLinha(page, codigo, imagem) {
  return page.evaluate(({ cod, img }) => {
    document.querySelectorAll('[data-robo-alvo]').forEach((el) => el.removeAttribute('data-robo-alvo'));
    // Tabelas do SIGAA são aninhadas: várias <tr> contêm o código. A mais
    // interna (última da lista) é a linha da ação.
    const candidatas = [...document.querySelectorAll('tr')].filter((tr) =>
      tr.innerText.includes(cod) && tr.querySelector('a'));
    const tr = candidatas[candidatas.length - 1];
    if (!tr) return null;
    // Preferência pelo ícone pedido. Sendo a impressora (versão de impressão,
    // que o parser espera), vale também o link do próprio código — a mesma
    // tolerância do caminho antigo.
    const link = [...tr.querySelectorAll('a')].find((a) => a.querySelector(`img[src*="${img}"]`))
      || (img === 'printer' ? [...tr.querySelectorAll('a')].find((a) => a.innerText.includes(cod)) : null);
    if (!link) return null;
    link.setAttribute('data-robo-alvo', '1');
    const m = tr.innerHTML.match(/['"]id['"]\s*:\s*['"](\d+)['"]/);
    return { sigaa_id: m ? m[1] : null };
  }, { cod: codigo, img: imagem });
}

async function clicarAlvoMarcado(page) {
  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => null),
    page.click(SELETOR_ALVO, { timeout: 15000 }),
  ]);
}

async function clicarImpressoraDaLinha(page, codigo) {
  const achado = await marcarLinkDaLinha(page, codigo, 'printer');
  if (!achado) return null;
  await clicarAlvoMarcado(page);
  return achado;
}

async function abrirEExtrairDetalhesDaLinha(page, codigo, log) {
  const achado = await clicarImpressoraDaLinha(page, codigo);
  if (!achado) {
    throw new Error(`Ação ${codigo} não encontrada na listagem por ano+tipo `
      + `(pode estar em outra página da listagem)`);
  }
  if (achado.sigaa_id) log(`  sigaa_id interno = ${achado.sigaa_id}`);
  return { sigaa_id: achado.sigaa_id, detalhes: await lerPaginaImpressao(page) };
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

  return { sigaa_id, detalhes: await lerPaginaImpressao(page) };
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

// ── Parser dos campos ────────────────────────────────────────────────────────
function parsearVersaoImpressao(texto) {
  const dados = {};
  const CAMPOS = [
    [/^C[oó]digo$/i,                                   'codigo'],
    [/^T[ií]tulo$/i,                                   'titulo'],
    [/^Categoria$/i,                                   'categoria'],
    [/^Tipo\s+da\s+A[cç][aã]o$/i,                     'categoria'],
    [/^Tipo\s+do\s+Evento$/i,                          'tipoEvento'],
    [/^Tipo\s+do\s+Curso$/i,                           'tipoCurso'],
    [/^Tipo\s+do\s+Produto$/i,                         'tipoProduto'],
    [/^Tipo$/i,                                        'categoria'],
    [/^Ano$/i,                                         'ano'],
    [/^Situa[cç][aã]o$/i,                             'situacao'],
    [/^Per[ií]odo\s+de\s+Realiza[cç][aã]o$/i,        'periodoRealizacao'],
    [/^Per[ií]odo\s+do\s+Evento$/i,                   'periodoEvento'],
    [/^Per[ií]odo\s+do\s+Curso$/i,                    'periodoEvento'],
    [/^Unidade\s+Proponente$/i,                       'unidadeProponente'],
    [/^[ÁAa]rea\s+do\s+CNPq$/i,                      'areaCNPq'],
    [/^[ÁAa]rea\s+Tem[aá]tica\s+Principal$/i,        'areaPrincipal'],
    [/^[ÁAa]rea\s+Principal$/i,                      'areaPrincipal'],
    [/^Fonte\s+de\s+Financiamento$/i,                 'fonteFinanciamento'],
    [/^Carga\s+Hor[aá]ria$/i,                        'cargaHoraria'],
    [/^Coordena[cç][aã]o$/i,                         'coordenacao'],
    [/^Respons[aá]vel\s+Pela\s+A[cç][aã]o$/i,        'coordenacao'],
    [/^E-?mail\s*(?:do\s+Respons[aá]vel)?$/i,        'emailCoordenacao'],
    [/^Resumo$/i,                                     'resumo'],
    [/^Palavras[-\s]?Chave$/i,                       'palavrasChave'],
    [/^Objetivos?\s+de\s+Desenvolvimento\s+Sustent[aá]vel$/i, '_ods_header'],
  ];

  const CAMPOS_LONGOS = new Set([
    'resumo','palavrasChave',
  ]);

  // Marcadores de fim de seção: interrompem a coleta de campos longos.
  // Inclui os campos que NÃO coletamos mais (programação, objetivos, etc.) —
  // sem eles aqui, palavrasChave/resumo engoliriam o conteúdo seguinte.
  const FIM_SECAO = /^(Membros\s+da\s+Equipe|Discentes|Or[çc]amento|Voltar|SIGAA\s*\||Programa[cç][aã]o|Objetivos?\s+Gerais?|Objetivo\s+Geral|Resultados?\s+Esperados?|Justificativa|Metodologia|P[úu]blico[-\s]?Alvo)/i;

  function identificar(rotulo) {
    const r = rotulo.replace(/:$/, '').trim();
    for (const [re, campo] of CAMPOS) if (re.test(r)) return campo;
    return null;
  }

  function commit(campo, linhasValor) {
    if (!campo || dados[campo]) return;
    const v = linhasValor.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (v) dados[campo] = v;
  }

  const linhas = texto.split('\n');
  let campoAtual = null;
  let valorAtual = [];
  const odsLinhas = [];
  let emODS = false;

  for (const linha of linhas) {
    const partes = linha.split('\t').map(p => p.trim()).filter(p => p);
    if (!partes.length) continue;

    if (FIM_SECAO.test(partes[0])) {
      commit(campoAtual, valorAtual);
      campoAtual = null; valorAtual = []; emODS = false;
      continue;
    }

    if (partes.length >= 2) {
      commit(campoAtual, valorAtual);
      campoAtual = null; valorAtual = []; emODS = false;
      const campo = identificar(partes[0]);
      if (campo === '_ods_header') emODS = true;
      else if (campo) {
        if (CAMPOS_LONGOS.has(campo)) { campoAtual = campo; if (partes[1]) valorAtual = [partes[1]]; }
        else if (!dados[campo]) dados[campo] = partes[1];
      } else if (emODS && /^\d+/.test(partes[0])) {
        odsLinhas.push(`${partes[0]} - ${partes[1]}`);
      }
    } else {
      const unico = partes[0];
      const campo = identificar(unico);
      if (campo === '_ods_header') {
        commit(campoAtual, valorAtual); campoAtual = null; valorAtual = []; emODS = true;
      } else if (campo) {
        commit(campoAtual, valorAtual);
        campoAtual = CAMPOS_LONGOS.has(campo) ? campo : null;
        valorAtual = [];
        if (!CAMPOS_LONGOS.has(campo) && !dados[campo]) dados[campo] = '';
      } else if (emODS && /^\d+/.test(unico)) {
        odsLinhas.push(unico);
      } else if (campoAtual) {
        valorAtual.push(unico);
      }
    }
  }
  commit(campoAtual, valorAtual);
  if (odsLinhas.length) dados.ods = odsLinhas;
  return dados;
}

// Espera estar na listagem de resultados (após busca por código).
// Entra na lupa → tela de detalhes → extrai CH turma, atividade complementar
// e público-alvo interno/externo. A CONTAGEM de participantes NÃO é mais feita
// aqui — passou para extrairContagensMembros() (caminho de Certificação/Membros).
// Abre a lupa quando a listagem tem UMA linha (busca por código).
async function abrirLupaUnica(page, log) {
  const lupa = page.locator('td a:has(img[src*="view.gif"])').first();
  if (!(await lupa.isVisible({ timeout: 5000 }).catch(() => false))) {
    log('  [lupa] Ícone de lupa não encontrado — campos extras ignorados');
    return false;
  }
  const nav = page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .catch(() => null);
  await lupa.click({ timeout: 15000 });
  await nav;
  await page.waitForTimeout(2000);
  return true;
}

// Abre a lupa DA LINHA do código, para a listagem por ano+tipo — onde há uma
// lupa por linha e `.first()` abriria a ação errada.
async function abrirLupaDaLinha(page, codigo, log) {
  const nav = page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .catch(() => null);
  const achou = await page.evaluate((cod) => {
    const candidatas = [...document.querySelectorAll('tr')].filter((tr) =>
      tr.innerText.includes(cod) && tr.querySelector('img[src*="view.gif"]'));
    const tr = candidatas[candidatas.length - 1];
    if (!tr) return false;
    const link = [...tr.querySelectorAll('a')].find((a) => a.querySelector('img[src*="view.gif"]'));
    if (!link) return false;
    link.click();
    return true;
  }, codigo);
  if (!achou) {
    log('  [lupa] linha da ação não encontrada na listagem — campos extras ignorados');
    return false;
  }
  await nav;
  await page.waitForTimeout(2000);
  return true;
}

async function extrairCamposLupa(page, log, { codigo, porLinha = false } = {}) {
  try {
    const abriu = porLinha
      ? await abrirLupaDaLinha(page, codigo, log)
      : await abrirLupaUnica(page, log);
    if (!abriu) return {};

    log('  [lupa] Tela de detalhes aberta');

    const extras = await page.evaluate(() => {
      const body = document.body?.innerText || '';
      function pegar(re) {
        const m = body.match(re);
        return m ? m[1].trim().toUpperCase() : null;
      }
      function pegarTexto(re) {
        const m = body.match(re);
        return m ? m[1].trim() : null;
      }
      // ODS ativos: ícones cujo src é /ODS/N.png (colorido). O sufixo "_light"
      // marca os cinzas (não selecionados). Captura "N - Título" dos ativos.
      const ods = [];
      document.querySelectorAll('img[src*="/ODS/"]').forEach((img) => {
        const m = (img.getAttribute('src') || '').match(/\/ODS\/(\d+)(_light)?\.png/i);
        if (m && !m[2]) {
          const titulo = (img.getAttribute('title') || '').trim();
          ods.push(titulo ? `${m[1]} - ${titulo}` : m[1]);
        }
      });

      // Municípios de realização: tabela #tbLocaisRealizacao (Estado, Município,
      // Bairro, Espaço Realização). Ignora a linha vazia de placeholder.
      const municipios = [];
      const tblMun = document.querySelector('#tbLocaisRealizacao');
      if (tblMun) {
        tblMun.querySelectorAll('tbody tr').forEach((tr) => {
          const c = Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.trim());
          if (c.length >= 4 && c.some((v) => v)) {
            municipios.push({ estado: c[0], municipio: c[1], bairro: c[2], espaco: c[3] });
          }
        });
      }

      // Seção "Curricularização da Atividade de Extensão" (só existe em ações ACE):
      // captura o texto da menor tabela que contém o título; fallback = body inteiro.
      // O parse das linhas de turma é feito no Node (função pura, testável).
      const tblCurric = Array.from(document.querySelectorAll('table'))
        .find((t) => /Curriculariza[çc][aã]o\s+da\s+Atividade\s+de\s+Extens[aã]o/i.test(t.innerText || ''));
      const curricTexto = tblCurric ? tblCurric.innerText : body;

      return {
        curricTexto,
        cargaHorariaTurma: pegar(
          /A\s+a[cç][aã]o\s+[eé]\s+parte\s+integrante\s+da\s+Carga\s+Hor[aá]ria\s+de\s+turma\s*\(s\)\s*[:\-]\s*(\S+)/i
        ),
        atividadeComplementar: pegar(
          /A\s+a[cç][aã]o\s+[eé]\s+uma\s+Atividade\s+Complementar\s+Curricular\s+Extensionista\s*[:\-]\s*(\S+)/i
        ),
        publicoAlvoInterno: pegarTexto(
          /P[úu]blico\s+Alvo\s+Interno\s*:\s*(.+?)(?:\n|P[úu]blico\s+Alvo\s+Externo)/i
        ),
        publicoAlvoExterno: pegarTexto(
          /P[úu]blico\s+Alvo\s+Externo\s*:\s*(.+?)(?:\n|P[úu]blico\s+Estimado)/i
        ),
        // Específico de CURSO: "Modalidade do Curso: Presencial" (null em evento/produto)
        modalidadeCurso: pegarTexto(
          /Modalidade\s+do\s+Curso\s*:?\s*(.+?)(?:\n|Tipo\s+do\s+Curso|Per[ií]odo\s+do\s+Curso)/i
        ),
        ods: ods.length ? ods : null,
        municipios: municipios.length ? municipios : null,
      };
    });

    // Ponte ACE→curso: parseia as turmas/componentes vinculados (só ACE têm).
    const turmas = parsearTurmasCurricularizacao(extras.curricTexto || '');
    delete extras.curricTexto;
    extras.turmasCurricularizacao = turmas.length ? turmas : null;

    // DRILL turma→curso (Fase A2, curricularização por curso): para cada turma
    // vinculada, abre o "Plano de Curso" (AJAX RichFaces), lê o CÓDIGO do componente
    // (ex.: AGCPP166) e deriva o CURSO pelo prefixo (AGCPP=Agronomia CP, EFCPP=Eng.
    // Florestal CP). Volta com "<< Voltar" para poder abrir a próxima turma.
    // Salvar essas páginas à mão não funciona: a navegação do SIGAA é POST JSF.
    if (turmas.length) {
      try {
        const fs = require('fs');
        const path = require('path');
        const dbgDir = process.env.DATA_PATH || path.join(process.cwd(), 'data');
        if (process.env.DEBUG_TURMA) {
          try {
            if (!fs.existsSync(dbgDir)) fs.mkdirSync(dbgDir, { recursive: true });
            fs.writeFileSync(path.join(dbgDir, 'turma-lupa-debug.html'), await page.content(), 'utf8');
          } catch (e) { /* debug best-effort */ }
        }

        const nLinhas = await page.locator('#tbTurmas tbody tr').count();
        for (let i = 0; i < nLinhas && i < turmas.length; i++) {
          const link = page.locator('#tbTurmas tbody tr').nth(i).locator('a[title*="Plano"]').first();
          if (!(await link.count())) continue;
          await link.click({ timeout: 15000 });
          // Espera CONDICIONAL: aguarda o Plano de Curso renderizar (AJAX) antes de ler.
          await page.waitForFunction(
            () => /Visualiza[çc][ãa]o de Plano de Curso|Dados da Turma/i.test(document.body ? document.body.innerText : ''),
            { timeout: 15000 }
          ).catch(() => {});
          const planoTxt = await page.evaluate(() => (document.body ? document.body.innerText : ''));
          if (process.env.DEBUG_TURMA && i === 0) {
            try { fs.writeFileSync(path.join(dbgDir, 'turma-plano-debug.html'), await page.content(), 'utf8'); } catch (e) { /* best-effort */ }
          }
          const plano = parsearPlanoCurso(planoTxt);
          if (plano) {
            const c = cursoPorCodigoComponente(plano.codigoComponente);
            turmas[i].codigoComponente = plano.codigoComponente;
            turmas[i].chComponente = plano.ch;
            turmas[i].curso = c ? c.curso : null;
            turmas[i].cursoCampus = c ? c.campus : null;
          }
          // "<< Voltar" restaura a lupa; aguarda #tbTurmas reaparecer antes da próxima.
          const voltar = page.locator('input[value*="Voltar"]').first();
          if (await voltar.count()) {
            await voltar.click({ timeout: 15000 }).catch(() => {});
            await page.waitForSelector('#tbTurmas', { timeout: 15000 }).catch(() => {});
          }
        }
        extras.turmasCurricularizacao = turmas;
        log(`  [turma] drill: componentes=[${turmas.map((t) => t.codigoComponente || '?').join(', ')}] | cursos=[${[...new Set(turmas.map((t) => t.curso).filter(Boolean))].join(', ') || 'não mapeado'}]`);
      } catch (e) {
        log(`  [turma] drill falhou: ${e.message}`);
      }
    }

    log(`  [lupa] cargaHorariaTurma=${extras.cargaHorariaTurma} | atividadeComplementar=${extras.atividadeComplementar} | modalidadeCurso=${extras.modalidadeCurso} | publicoAlvoInterno=${extras.publicoAlvoInterno} | publicoAlvoExterno=${extras.publicoAlvoExterno} | ods=${extras.ods ? extras.ods.length : 0} | municipios=${extras.municipios ? extras.municipios.length : 0} | turmas=${turmas.length}`);

    return extras;
  } catch (err) {
    log(`  [lupa] Erro ao extrair campos da lupa: ${err.message}`);
    // Erro não é ausência de informação — mesma regra já aplicada na tela de
    // membros. O sinal sobe para quem grava, que decide se pode sobrescrever
    // o que já está no banco (ver `parcial` em coletarDetalhesAcao).
    return { _lupaFalhou: true };
  }
}

// Abre a tela de membros e submete o filtro escolhido: por código (uma linha)
// ou pela listagem de ano+tipo (a modalidade inteira naquele ano).
async function buscarNaTelaDeMembros(page, codigo, modo, log) {
  await page.goto(URL_CERT_MEMBROS, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(1500);

  // Marca o que interessa com clique de verdade — é o onchange do checkbox que
  // habilita o campo ao lado.
  const querer = modo === 'listagem'
    ? ['selectBuscaAno', 'selectBuscaTipoAtividade']
    : ['selectBuscaCodigo'];
  if (modo === 'listagem') {
    await aplicarFiltroAnoTipo(page, { ano: anoDoCodigo(codigo), tipo: tipoDoCodigo(codigo) });
  } else {
    await aplicarFiltroCodigo(page, codigo);
  }

  // Só depois desmarca o resto — e desmarca TODOS os outros, não apenas os três
  // que vêm marcados por padrão (Edital/Servidor/Coordenador). O formulário
  // guarda a marcação da busca anterior e o SIGAA combina os filtros com E:
  // um ano preso aqui da ação anterior faria a busca por código não achar nada.
  const estado = await page.evaluate((nomes) => {
    const marcados = {};
    document.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
      const n = chk.name || '';
      if (!/selectBusca/i.test(n)) return;
      const curto = n.split(':').pop();
      if (!nomes.includes(curto) && chk.checked) {
        chk.checked = false;
        chk.dispatchEvent(new Event('change', { bubbles: true }));
      }
      marcados[curto] = chk.checked;
    });
    return marcados;
  }, querer);
  log(`  [membros] filtros ativos: ${Object.entries(estado).filter(([, v]) => v).map(([k]) => k).join(', ') || '(nenhum)'}`);
  await page.waitForTimeout(300);

  await page.click('input[name="formBuscaAtividade:btBuscar"]');
  await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  await page.waitForTimeout(1500);
}

// Clica o ícone "Selecionar Membros da Ação" — a SETA (seta.gif); o view.gif
// ao lado é "Visualizar Ação". Na busca por código a tela devolve uma linha só;
// na listagem por ano+tipo são dezenas, então lá o clique é preso à LINHA do
// código pedido — a primeira seta da página abriria a equipe de outra ação.
async function clicarSetaDeSelecao(page, codigo, { porLinha }) {
  if (!porLinha) {
    const icone = page.locator('td a:has(img[src*="seta.gif"])').first();
    if (!(await icone.isVisible({ timeout: 8000 }).catch(() => false))) return false;
    await Promise.all([
      page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => null),
      icone.click({ timeout: 15000 }),
    ]);
    return true;
  }

  if (!(await marcarLinkDaLinha(page, codigo, 'seta.gif'))) return false;
  await clicarAlvoMarcado(page);
  return true;
}

// ── O nome de quem é EXTERNO mora na OUTRA tela ──────────────────────────────
// A tela de "Selecionar Membros da Ação" devolve <td></td> no lugar do nome de
// todo membro externo — não é falha de leitura, a célula está vazia no HTML.
// Quem traz o nome é a "Visualização da Ação de Extensão", o ícone view.gif que
// fica ao lado da seta na MESMA listagem. Custo: uma página a mais, e só nas
// ações em que falta nome.
//
// Lê a tabela que vem logo depois do título "Membros da Equipe". Ali o título
// não é <caption>: é uma célula com class="subFormulario", e a tabela de dados
// vem aninhada na linha seguinte.
async function lerEquipeNaVisualizacao(page) {
  return await page.evaluate(() => {
    const titulo = [...document.querySelectorAll('td.subFormulario')]
      .find((td) => /membros\s+da\s+equipe/i.test(td.innerText || ''));
    if (!titulo) return [];
    const bloco = titulo.closest('tr');
    if (!bloco) return [];
    let tabela = null;
    for (let tr = bloco.nextElementSibling; tr && !tabela; tr = tr.nextElementSibling) {
      tabela = tr.querySelector('table');
    }
    if (!tabela) return [];
    const fora = [];
    for (const tr of tabela.querySelectorAll('tr')) {
      const tds = Array.from(tr.querySelectorAll(':scope > td'));
      if (tds.length < 3) continue;                       // cabeçalho
      fora.push({
        lista: 'membros',
        nome: (tds[0].innerText || '').trim(),
        categoria: (tds[1].innerText || '').trim(),
        funcao: (tds[2].innerText || '').trim(),
      });
    }
    return fora;
  });
}

// Refaz a busca por código e abre a Visualização pelo view.gif.
async function abrirVisualizacaoDaAcao(page, codigo, log) {
  await buscarNaTelaDeMembros(page, codigo, 'codigo', log);
  const icone = page.locator('td a:has(img[src*="view.gif"])').first();
  if (!(await icone.isVisible({ timeout: 8000 }).catch(() => false))) return false;
  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => null),
    icone.click({ timeout: 15000 }),
  ]);
  await page.waitForTimeout(1500);
  return true;
}

// ── Contagem de participantes por categoria ──────────────────────────────────
// Caminho: CCEP → Emitir Certificação/Declaração (membros) → buscar por código
// → "Selecionar Membros da Ação". Lê as duas tabelas (equipe organizadora e
// público alvo) e conta a coluna "Categoria": EXTERNO, DOCENTE, DISCENTE,
// SERVIDOR (onde "Técnico Administrativo" conta como SERVIDOR).
async function extrairContagensMembros(page, codigo, log) {
  // Estrutura de retorno: zero por padrão (ação sem participantes = 0, não null)
  const zerado = () => ({ externo: 0, docente: 0, discente: 0, servidor: 0 });
  const resultado = { membros: zerado(), publico: zerado() };

  try {
    // 1) Busca a ação por código e clica a seta de seleção de membros.
    await buscarNaTelaDeMembros(page, codigo, 'codigo', log);
    let clicou = await clicarSetaDeSelecao(page, codigo, { porLinha: false });

    // 2) Esta tela também localiza a ação pelo código — e a busca por código do
    //    SIGAA não acha prestação de serviços. Mesmo caminho alternativo do
    //    detalhamento: listar ano+tipo e achar a LINHA do código.
    if (!clicou && tipoDoCodigo(codigo) && anoDoCodigo(codigo)) {
      log('  [membros] busca por código não devolveu a ação — tentando pela listagem (ano + tipo)');
      await buscarNaTelaDeMembros(page, codigo, 'listagem', log);
      clicou = await clicarSetaDeSelecao(page, codigo, { porLinha: true });
    }

    if (!clicou) {
      log('  [membros] Ícone "Selecionar Membros da Ação" (seta) não encontrado para ' + codigo);
      // Não localizada ≠ ação sem participantes. Gravar zero aqui faria uma
      // ação que o robô não conseguiu abrir parecer "sem ninguém". Marcada como
      // desconhecida, vira null (o painel mostra "—", nunca 0).
      return { ...resultado, naoLocalizada: true };
    }
    await page.waitForTimeout(1500);

    // 4) Lê as tabelas identificando-as pelo próprio <caption>. Cada lista
    //    (equipe organizadora / público alvo) é uma <table> com seu título no
    //    <caption> e as colunas "Nome" e "Categoria" no cabeçalho de dados.
    //
    //    O navegador devolve as LINHAS CRUAS — nome e categoria como estão na
    //    tela. Classificar e contar é trabalho do Node (linhas-equipe.js), que
    //    tem teste. Até 09/11/2026 tudo acontecia aqui dentro e o nome era
    //    descartado na hora, o que impedia contar pessoa distinta entre ações.
    const cruas = await page.evaluate(() => {
      // Índice de uma coluna pelo cabeçalho da tabela (resiliente à ordem)
      function indiceColuna(tabela, regex) {
        for (const tr of tabela.querySelectorAll('tr')) {
          const cells = Array.from(tr.querySelectorAll('th, td'));
          const idx = cells.findIndex((c) => regex.test(c.innerText.trim()));
          if (idx >= 0) return idx;
        }
        return -1;
      }

      // Lê as linhas de DADOS (td diretos). Linha sem célula de categoria é
      // cabeçalho, rodapé de paginação ou linha-título com colspan.
      //
      // A coluna do nome NÃO se chama "Nome": na equipe o cabeçalho é
      // "Membro Projeto" (ou "Membro Programa", "Membro Curso"...) e no
      // público é "Participante" — verificado em tela, 09/11/2026. Por isso
      // procuramos por esses rótulos e, se nenhum casar, caímos na coluna
      // imediatamente à esquerda de "Categoria", que é onde o nome está nas
      // duas tabelas. Procurar só por /nome/ devolvia string vazia.
      function lerTabela(tabela, lista, fora) {
        const iCat = indiceColuna(tabela, /^categoria$/i);
        if (iCat < 0) return;
        let iNome = indiceColuna(tabela, /^(nome|membro\b|participante)/i);
        if (iNome < 0 || iNome === iCat) iNome = iCat > 0 ? iCat - 1 : 0;
        // "Função" (equipe) e "Participação" (público) dizem o papel da pessoa
        // naquela ação — coordenação, ministério, aluno membro. Vem de graça
        // na mesma leitura.
        const iFun = indiceColuna(tabela, /^(fun[\u00e7c][\u00e3a]o|participa[\u00e7c][\u00e3a]o)$/i);
        for (const tr of tabela.querySelectorAll('tr')) {
          const tds = Array.from(tr.querySelectorAll(':scope > td'));
          if (tds.length <= iCat) continue;
          fora.push({
            lista,
            nome: tds.length > iNome ? tds[iNome].innerText : '',
            categoria: tds[iCat].innerText,
            funcao: iFun >= 0 && tds.length > iFun ? tds[iFun].innerText : '',
          });
        }
      }

      const fora = [];
      for (const tabela of document.querySelectorAll('table')) {
        const cap = tabela.querySelector('caption');
        const titulo = cap ? cap.innerText : '';
        if (/membro\s+de\s+equipe\s+organizadora/i.test(titulo)) lerTabela(tabela, 'membros', fora);
        else if (/p[\u00fau]blico\s+alvo/i.test(titulo)) lerTabela(tabela, 'publico', fora);
      }
      return fora;
    });

    let tratadas = tratarLinhas(cruas);

    // Faltou nome de alguém na equipe? Vai buscar na Visualização da Ação.
    // Falha aqui não derruba a coleta: o que já veio continua valendo, e o
    // nome que faltava segue faltando — como antes desta correção.
    const semNome = tratadas.linhas.filter((l) => l.lista === 'membros' && !String(l.nome || '').trim()).length;
    if (semNome) {
      try {
        log(`  [membros] ${semNome} sem nome na equipe — buscando na Visualização da Ação`);
        if (await abrirVisualizacaoDaAcao(page, codigo, log)) {
          const daViz = await lerEquipeNaVisualizacao(page);
          const juntas = completarNomes(tratadas.linhas, daViz);
          if (juntas.motivo) log(`  [membros] não completei os nomes: ${juntas.motivo}`);
          else log(`  [membros] nomes recuperados na Visualização: ${juntas.preenchidos}`);
          tratadas = Object.assign({}, tratadas, { linhas: juntas.linhas });
        } else {
          log('  [membros] ícone de Visualização não encontrado — nomes seguem em branco');
        }
      } catch (e) {
        log(`  [membros] falha ao buscar nomes na Visualização: ${e.message}`);
      }
    }

    resultado.membros = tratadas.membros;
    resultado.publico = tratadas.publico;
    // A lista nominal segue junto do retorno. Quem só quer as contagens
    // (montarCamposParticipantes) ignora; quem vai gravar a equipe usa.
    resultado.linhas = tratadas.linhas;

    const m = resultado.membros, p = resultado.publico;
    log(`  [membros] equipe: EXT=${m.externo} DOC=${m.docente} DIS=${m.discente} SERV=${m.servidor} | publico: EXT=${p.externo} DOC=${p.docente} DIS=${p.discente} SERV=${p.servidor}`);

    return resultado;
  } catch (err) {
    log(`  [membros] Erro ao contar participantes por categoria: ${err.message}`);
    // Erro não é ação vazia. Uma falha de rede no meio desta tela gravaria
    // "0 participantes" numa ação que tem dezenas — e o zero é indistinguível
    // de uma ação realmente sem ninguém. Fica desconhecido (null).
    return { ...resultado, naoLocalizada: true };
  }
}

// Monta os campos planos (8 contagens + total) a partir do retorno de extrairContagensMembros
function montarCamposParticipantes(contagens) {
  // Ação que não foi localizada na tela de membros: não se sabe quantas pessoas
  // participaram, e isso não é o mesmo que ninguém ter participado.
  if (contagens.naoLocalizada) {
    return {
      membrosExterno:  null, membrosDocente:  null,
      membrosDiscente: null, membrosServidor: null,
      publicoExterno:  null, publicoDocente:  null,
      publicoDiscente: null, publicoServidor: null,
      totalParticipantes: null,
    };
  }
  const m = contagens.membros, p = contagens.publico;
  const total =
    m.externo + m.docente + m.discente + m.servidor +
    p.externo + p.docente + p.discente + p.servidor;
  return {
    membrosExterno:  m.externo,
    membrosDocente:  m.docente,
    membrosDiscente: m.discente,
    membrosServidor: m.servidor,
    publicoExterno:  p.externo,
    publicoDocente:  p.docente,
    publicoDiscente: p.discente,
    publicoServidor: p.servidor,
    totalParticipantes: total,
  };
}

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
