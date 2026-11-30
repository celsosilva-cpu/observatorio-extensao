const path = require('path');
const fs   = require('fs');
const XLSX = require('xlsx');

const { login } = require('../automation/login');
const storage   = require('./storage');

// ── URLs e seletores ──────────────────────────────────────────────────────────
const URL_PORTAL = 'https://sigaa.ufra.edu.br/sigaa/extensao/menu.jsf';
const URL_VINCULOS = 'https://sigaa.ufra.edu.br/sigaa/vinculos.jsf';
const RE_PROEX = /PR[ÓO].?REITORIA\s+DE\s+EXTENS[ÃA]O/i;

// Prefixo de código → modalidade: um só lugar, compartilhado com o
// detalhamento (que também precisa deduzir a modalidade pelo código).
const { PREFIXO_PARA_TIPO, decompoCodigo } = require('./tipos-acao');

// ── Escolha do vínculo ────────────────────────────────────────────────────────
// O SSO às vezes deixa a sessão SEM vínculo ativo ("Não Definido" na trilha).
// Nesse estado o SIGAA serve um formulário de "Buscar Ações" REDUZIDO (21
// filtros), SEM o filtro de "Situação da Ação" — e a descoberta por CONCLUÍDA
// quebra com "locator.click Timeout" no checkbox de situação. Escolher o vínculo
// Servidor / PRÓ-REITORIA DE EXTENSÃO restaura o formulário completo (33 filtros,
// com Situação). Comprovado em 25/08/2026 (scratch-diag-situacao8). Mesma raiz do
// incidente da busca de discente (docs/incidente-busca-discente.md).
async function selecionarVinculoPROEX(page, log) {
  await page.goto(URL_VINCULOS, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600);
  // Remove o overlay de cookies, que pode cobrir os links de vínculo.
  await page.evaluate(() => {
    const d = document.getElementById('sigaa-cookie-consent');
    if (d) { try { d.close(); } catch (e) { /* noop */ } d.remove(); }
  }).catch(() => {});
  const link = page.locator('a[href*="escolhaVinculo"]').filter({ hasText: RE_PROEX }).first();
  if (await link.count().catch(() => 0)) {
    await link.click({ timeout: 20000 }).catch(() => {});
    await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    log('Vínculo PRÓ-REITORIA DE EXTENSÃO selecionado.');
  } else {
    log('Aviso: link do vínculo PROEX não encontrado em vinculos.jsf (seguindo assim mesmo).');
  }
}

// ── Função principal ──────────────────────────────────────────────────────────
// filtros: { ano, situacao, tipos: [...] }
// Se tipos tiver mais de um valor, faz UMA busca enviando todos juntos (SIGAA aceita multi)
async function executar({ ano, situacao, tipos } = {}, { execucaoId, onProgresso } = {}) {
  const log = (msg) => {
    const ts = new Date().toISOString().slice(11, 23);
    console.log(`[HIST:DESCOBERTA ${ts}] ${msg}`);
    if (onProgresso) onProgresso({ fase: 'descoberta', mensagem: msg });
  };

  const tiposArr = Array.isArray(tipos) ? tipos : (tipos ? [tipos] : []);
  log(`Iniciando descoberta — ano=${ano}, situacao=${situacao}, tipos=[${tiposArr.join(', ')}]`);

  const { browser, page } = await login();

  try {
    await selecionarVinculoPROEX(page, log);
    log('Navegando para Portal de Extensão...');
    await page.goto(URL_PORTAL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);

    log('Abrindo "Buscar Ações"...');
    await page.evaluate(() => {
      for (const a of document.querySelectorAll('a')) {
        if (a.innerText.trim() === 'Buscar Ações') { a.click(); return; }
      }
      throw new Error('Link "Buscar Ações" não encontrado no portal');
    });
    await page.waitForLoadState('domcontentloaded', { timeout: 20000 });
    await page.waitForTimeout(2000);

    const { situacaoAplicada } = await aplicarFiltros(page, { ano, situacao, tipos: tiposArr }, log);
    // A planilha não traz a situação: as linhas herdam a do FILTRO. Isso só é
    // verdade se o filtro entrou de fato. Sem ele a busca devolve ações de
    // todas as situações, e carimbar todas com a pedida grava informação falsa
    // (foi assim que EV100-2024, cancelada, ficou CONCLUÍDA na coluna).
    const situacaoConfirmada = situacaoAplicada ? situacao : null;
    if (situacao && !situacaoAplicada) {
      log(`Filtro de situação NÃO aplicado — as ações desta busca ficam sem situação presumida (vale a da ficha).`);
    }

    log('Marcando "Gerar no Formato Excel"...');
    await clicarCheckbox(page, 'formBuscaAtividade:Check1');
    await page.waitForTimeout(500);

    const arquivoBaixado = await submeterEBaixar(page, log);
    if (!arquivoBaixado) {
      log('Descoberta concluída: 0 ações (filtro sem resultados).');
      return { total: 0 };
    }
    const acoes = parsearArquivo(arquivoBaixado, { ano, situacao: situacaoConfirmada }, log);
    log(`Arquivo parseado: ${acoes.length} ações`);

    if (acoes.length > 0) {
      await storage.upsertAcoes(acoes);
      log(`${acoes.length} ações salvas/atualizadas no banco`);

      await storage.adicionarNaFila(acoes.map(a => a.codigo));
      log(`Ações adicionadas à fila de detalhamento`);
    }

    try { fs.unlinkSync(arquivoBaixado); } catch (_) {}
    return { total: acoes.length };

  } finally {
    await browser.close();
  }
}

// ── Aplicar filtros ──────────────────────────────────────────────────────────
async function aplicarFiltros(page, { ano, situacao, tipos }, log) {
  if (ano) {
    log(`Filtro ano = ${ano}`);
    await clicarCheckbox(page, 'formBuscaAtividade:selectBuscaAno');
    await page.waitForTimeout(400);
    await page.fill('input[name="formBuscaAtividade:buscaAno"]', String(ano));
  }

  if (tipos && tipos.length > 0) {
    log(`Filtro tipos = ${tipos.join('+')}`);
    await clicarCheckbox(page, 'formBuscaAtividade:selectBuscaTipoAtividade');
    await page.waitForTimeout(400);
    try {
      await page.selectOption(
        'select[name="formBuscaAtividade:buscaTipoAcao"]',
        tipos.map(t => ({ label: t.toUpperCase() }))
      );
    } catch (err) {
      // Se não for multiselect, seleciona só o primeiro
      log(`  Aviso: select não aceitou múltiplos. Usando apenas ${tipos[0]}`);
      await page.selectOption(
        'select[name="formBuscaAtividade:buscaTipoAcao"]',
        { label: tipos[0].toUpperCase() }
      );
    }
  }

  let situacaoAplicada = false;
  if (situacao) {
    log(`Filtro situação = ${situacao}`);
    await clicarCheckbox(page, 'formBuscaAtividade:selectBuscaSituacaoAtividade');
    await page.waitForTimeout(400);
    try {
      await page.selectOption(
        'select[name="formBuscaAtividade:buscaSituacao"]',
        { label: situacao.toUpperCase() }
      );
      situacaoAplicada = true;
    } catch (err) {
      log(`  Aviso: situação "${situacao}" não encontrada nas opções`);
    }
  }
  return { situacaoAplicada };
}

async function clicarCheckbox(page, name) {
  const seletor = `input[name="${name}"]`;
  const el = page.locator(seletor);
  const checked = await el.isChecked().catch(() => false);
  if (!checked) {
    await el.click({ timeout: 5000 });
    await page.waitForTimeout(300);
  }
}

// ── Submete e recebe download ────────────────────────────────────────────────
async function submeterEBaixar(page, log) {
  const downloadDir = path.join(require('os').tmpdir(), 'sigaa-hist-' + Date.now());
  fs.mkdirSync(downloadDir, { recursive: true });

  log('Clicando em Buscar e aguardando download...');
  // Prepara os dois desfechos ANTES de clicar: ou vem o download (há ações),
  // ou a página mostra "Nenhuma ação localizada" (filtro sem resultados). Sem
  // isso, um filtro vazio faria o robô esperar 120s e quebrar a execução.
  const downloadPromise = page
    .waitForEvent('download', { timeout: 120000 })
    .catch(() => null);
  const semResultadoPromise = page
    .waitForFunction(
      () => /nenhuma\s+a[çc][ãa]o.*(localizad|encontrad)/i.test(document.body?.innerText || ''),
      { timeout: 120000 }
    )
    .then(() => 'VAZIO')
    .catch(() => null);

  await page.click('input[name="formBuscaAtividade:btBuscar"]');
  const resultado = await Promise.race([downloadPromise, semResultadoPromise]);

  if (resultado === 'VAZIO' || resultado == null) {
    log('Nenhuma ação localizada para o filtro — descoberta sem resultados.');
    return null;
  }

  const download = resultado;
  const nomeOriginal = download.suggestedFilename() || 'historico.csv';
  const destino = path.join(downloadDir, nomeOriginal);
  await download.saveAs(destino);
  log(`Arquivo baixado: ${nomeOriginal} (${(fs.statSync(destino).size / 1024).toFixed(1)} KB)`);
  return destino;
}

// ── Parsear arquivo (CSV ou XLSX — a lib xlsx lê ambos) ──────────────────────
function parsearArquivo(caminho, { ano, situacao }, log) {
  const wb = XLSX.readFile(caminho);
  const aba = wb.Sheets[wb.SheetNames[0]];
  const todas = XLSX.utils.sheet_to_json(aba, { header: 1, defval: '' });
  if (!todas.length) return [];

  // Encontra cabeçalho (linha que contém "Código" e "Título")
  let idxCab = 0;
  for (let i = 0; i < Math.min(todas.length, 10); i++) {
    const linha = todas[i].map(c => String(c).toLowerCase());
    if (linha.some(c => c.includes('código') || c.includes('codigo')) &&
        linha.some(c => c.includes('título') || c.includes('titulo'))) {
      idxCab = i;
      break;
    }
  }

  const cabecalho = todas[idxCab].map(c => String(c).trim());
  log(`Cabeçalho (linha ${idxCab+1}): ${cabecalho.filter(Boolean).join(' | ')}`);

  const linhas = todas.slice(idxCab + 1).map(linhaArr => {
    const obj = {};
    cabecalho.forEach((col, i) => { obj[col] = linhaArr[i]; });
    return obj;
  });

  return linhas
    .map(linha => mapearLinha(linha, { ano, situacao }))
    .filter(Boolean);
}

function mapearLinha(linha, { ano: anoFiltro, situacao: situacaoFiltro }) {
  const codigo  = extrairCampo(linha, ['Código', 'Codigo']);
  const titulo  = extrairCampo(linha, ['Título', 'Titulo']);
  if (!codigo || !titulo) return null;

  const codigoStr = String(codigo).trim();
  const coordenador = extrairCampo(linha, ['Coordenador', 'Coordenação']);
  const unidade     = extrairCampo(linha, ['Centro/Departamento', 'Centro', 'Unidade', 'Departamento']);
  const bolsas      = extrairCampo(linha, ['Bolsas Solicitadas', 'Bolsas']);
  const valorFaex   = extrairCampo(linha, ['Valor FAEX', 'FAEX']);

  const { prefixo, ano: anoCodigo } = decompoCodigo(codigoStr);
  const tipo = PREFIXO_PARA_TIPO[prefixo] || null;

  return {
    codigo:             codigoStr,
    titulo:             String(titulo).trim(),
    ano:                anoCodigo || parseInt(anoFiltro, 10) || new Date().getFullYear(),
    tipo,
    prefixo_codigo:     prefixo,
    // O CSV não traz a situação. Se a busca foi filtrada por uma (e o filtro
    // entrou de fato — ver `situacaoConfirmada` em executar), as linhas herdam
    // essa. Sem filtro o campo NÃO VAI no payload: o upsert atualiza toda coluna
    // presente, e mandar null apagava a situação que a ficha já tinha gravado.
    // Omitindo: em INSERT fica nulo (preenchido no detalhamento); em UPDATE o
    // valor existente é preservado. Mesma lógica de `detalhes_coletados`, abaixo.
    ...(situacaoFiltro ? { situacao: String(situacaoFiltro).toUpperCase() } : {}),
    coordenacao:        coordenador ? String(coordenador).trim() : null,
    unidade:            unidade ? String(unidade).trim() : null,
    bolsas_solicitadas: parseInt(bolsas, 10) || 0,
    valor_faex:         parseFloat(String(valorFaex).replace(',', '.')) || 0,
    // NÃO enviar `detalhes_coletados` aqui. O upsert atualiza toda coluna
    // presente no payload, então mandar `false` DESMARCAVA como coletada
    // qualquer ação já detalhada — bastava rodar a descoberta de novo.
    // Em 18/08/2026 isso zerou a flag de 298 ações de 2021 já detalhadas; o
    // conteúdo estava salvo, mas `buscarAcoesParaBI` filtra por essa flag e as
    // teria excluído do BI silenciosamente.
    // Omitindo o campo: em INSERT vale o DEFAULT FALSE do schema; em UPDATE o
    // valor existente é preservado.
  };
}

function extrairCampo(linha, candidatos) {
  for (const c of candidatos) {
    if (linha[c] !== undefined && linha[c] !== '' && linha[c] !== null) return linha[c];
  }
  const chaves = Object.keys(linha);
  for (const c of candidatos) {
    const k = chaves.find(k => k && k.toLowerCase() === c.toLowerCase());
    if (k && linha[k] !== '' && linha[k] !== null) return linha[k];
  }
  return null;
}

module.exports = { executar, mapearLinha };
