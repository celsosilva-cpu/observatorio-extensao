// DOIS MÓDULOS, A MESMA TELA DE BUSCA.
// A busca da Graduação NÃO vê quem é da pós, e vice-versa: são duas populações
// separadas no SIGAA (conferido em 14/11/2026 com nomes de controle). Até
// 01/12/2026 este consultor só olhava a Graduação, e a consequência estava
// escrita no comentário de `ehDiscentePorCpf`: aluno de mestrado ou doutorado
// que participa de ação cai em "Externo", porque a regra é residual.
// Quem chama escolhe o módulo; o padrão segue a Graduação, para nada mudar em
// quem já chamava sem a opção.
//
// Especialização (lato sensu) é um TERCEIRO módulo e continua fora dos dois.
const MENUS = {
  graduacao: 'https://sigaa.ufra.edu.br/sigaa/verMenuGraduacao.do',
  stricto: 'https://sigaa.ufra.edu.br/sigaa/verMenuStricto.do',
};
const URL_MENU_GRADUACAO = MENUS.graduacao;

// Lê o estado da tela de resultado da busca de discente.
// Retorna: 'achou' | 'nao' | 'erro' | 'indefinido'.
async function lerEstado(page) {
  return await page.evaluate(() => {
    const t = (document.body && document.body.innerText) || '';
    if (/Comportamento Inesperado/i.test(t)) return 'erro';
    // "Não foram encontrados discentes com status (...)" OU "Nenhum discente"
    if (/n[ãa]o foram encontrados discentes|nenhum discente/i.test(t)) return 'nao';
    // "CPF inválido." (dígito errado no cadastro CCEP) → não casa com ninguém → Externo.
    if (/inv[áa]lid[oa]/i.test(t)) return 'nao';
    // "N Discente(s) Encontrado(s)"
    const m = t.match(/(\d+)\s+Discente\(s\)\s+Encontrado/i);
    if (m) return Number(m[1]) > 0 ? 'achou' : 'nao';
    // Tabela "Selecione abaixo o discente ..."
    for (const tb of document.querySelectorAll('table')) {
      const cap = ((tb.querySelector('caption') && tb.querySelector('caption').innerText) || '') + (tb.innerText || '');
      if (/selecione abaixo o discente/i.test(cap)) {
        const linhas = Array.from(tb.querySelectorAll('tr')).filter(
          (tr) => tr.querySelectorAll(':scope > td').length >= 3
        );
        return linhas.length > 0 ? 'achou' : 'nao';
      }
    }
    return 'indefinido';
  });
}

// ════════════════════════════════════════════════════════════════════════════
// PERDA DE VÍNCULO — causa real do "Comportamento Inesperado" (22/08/2026)
//
// O SIGAA às vezes devolve a sessão à tela `vinculos.jsf`, como se o vínculo
// escolhido no login tivesse caducado. A partir daí QUALQUER consulta responde
// "Comportamento Inesperado" — o que parecia falha da busca de discente, mas é
// sessão sem vínculo ativo.
//
// Diagnóstico: falhava por qualquer caminho de navegação, com CPF real ou
// sintético, em Chromium ou Chrome, e até com clique humano na janela do robô.
// O que restaurava era voltar a `vinculos.jsf` e reescolher — exatamente o que
// o usuário fazia sem perceber, ao logar de novo no navegador dele.
// ════════════════════════════════════════════════════════════════════════════

const RE_PROEX = /PR[ÓO].?REITORIA\s+DE\s+EXTENS[ÃA]O/i;

// Está na tela de escolha de vínculo?
//
// CORREÇÃO (24/08/2026): a versão anterior respondia "sim" para QUALQUER página
// com um link `escolhaVinculo` no href. O cabeçalho das páginas autenticadas
// também tem um ("Alterar vínculo"), então o robô, já no menu de consultas com
// o formulário de CPF visível, "restaurava" um vínculo que nunca caiu, voltava
// para a mesma tela, via o link de novo e desistia — sem nunca clicar em
// "Alunos". Foi isso que travou a classificação de 2021 (doc, seção 9).
// Regra: URL vinculos.jsf, OU título "Escolha seu vínculo", OU links de
// vínculo numa página SEM o cabeçalho autenticado ("Módulos").
let avisouLinkVinculo = false;
async function naTelaDeVinculos(page) {
  if (/vinculos\.jsf/i.test(page.url())) return true;
  const { texto, hrefs } = await page
    .evaluate(() => ({
      texto: (document.body && document.body.innerText) || '',
      hrefs: Array.from(document.querySelectorAll('a[href*="escolhaVinculo"]')).map((a) => a.getAttribute('href') || ''),
    }))
    .catch(() => ({ texto: '', hrefs: [] }));
  if (/Escolha seu v[íi]nculo/i.test(texto)) return true;
  const temCabecalho = /(^|\s)M[óo]dulos(\s|$)/.test(texto);
  if (hrefs.length && !temCabecalho) return true;
  if (hrefs.length && !avisouLinkVinculo) {
    // Evidência para a doc: o link que enganava o detector antigo. Uma vez por execução.
    avisouLinkVinculo = true;
    console.error(`    (info) link escolhaVinculo fora da tela de vínculos, ignorado: ${hrefs.slice(0, 3).join(' | ')}`);
  }
  return false;
}

// Reescolhe o vínculo da PROEX. Devolve true se conseguiu.
async function reescolherVinculo(page) {
  const link = page.locator('a[href*="escolhaVinculo"]').filter({ hasText: RE_PROEX }).first();
  if (!(await link.count().catch(() => 0))) return false;
  await link.click({ timeout: 30000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  return true;
}

// Abre o formulário de busca de discente (Graduação → Alunos). Ir direto à URL
// busca_discente.jsf quebra o fluxo JSF; por isso navegamos o menu.
// Se a sessão tiver perdido o vínculo, reescolhe e refaz a navegação.
async function abrirBuscaDiscente(page, jaRestaurou, modulo = 'graduacao') {
  await page.goto(MENUS[modulo] || URL_MENU_GRADUACAO, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(800);

  if (await naTelaDeVinculos(page)) {
    if (jaRestaurou) throw new Error('sessão caiu em vinculos.jsf mesmo após reescolher o vínculo');
    await reescolherVinculo(page);
    return abrirBuscaDiscente(page, true, modulo);
  }

  await page.getByRole('link', { name: 'Alunos', exact: true }).first().click().catch(() => {});
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);

  // O clique em "Alunos" também pode expor a perda de vínculo.
  if (await naTelaDeVinculos(page)) {
    if (jaRestaurou) throw new Error('sessão caiu em vinculos.jsf ao abrir a busca de discente');
    await reescolherVinculo(page);
    return abrirBuscaDiscente(page, true, modulo);
  }
}

// Preenche o CPF e envia UMA vez; devolve o estado lido da tela.
// Se `forcarNavegar`, abre o formulário do zero (fresh) antes de buscar.
async function tentarBusca(page, cpfFmt, forcarNavegar, modulo = 'graduacao') {
  const temForm = forcarNavegar ? 0 : await page.locator('input[name="formulario:cpfDiscente"]').count().catch(() => 0);
  if (!temForm) await abrirBuscaDiscente(page, false, modulo);
  await page.uncheck('input[name="formulario:checkMatricula"]').catch(() => {});
  await page.check('input[name="formulario:checkCpf"]').catch(() => {});
  try {
    await page.fill('input[name="formulario:cpfDiscente"]', cpfFmt, { timeout: 5000 });
  } catch (e) {
    // Campo ausente/instável (ex.: página não é a de busca) → renavega e refaz.
    await abrirBuscaDiscente(page, false, modulo);
    await page.uncheck('input[name="formulario:checkMatricula"]').catch(() => {});
    await page.check('input[name="formulario:checkCpf"]').catch(() => {});
    await page.fill('input[name="formulario:cpfDiscente"]', cpfFmt);
  }
  // UM único envio. NÃO reenviar o MESMO CPF — reenviar quebra o SIGAA (NPE).
  await page.click('input[name="formulario:buscar"]').catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  let estado = 'indefinido';
  for (let i = 0; i < 16; i++) {
    estado = await lerEstado(page);
    if (estado !== 'indefinido') break;
    await page.waitForTimeout(500);
  }
  return estado;
}

// Busca o discente por CPF no módulo pedido (padrão: Graduação). Retorna true
// se houver ao menos um discente.
//
// ATENÇÃO, e é o ponto que importa para quem lê os números: com o padrão, quem
// é da PÓS responde false aqui — e, como a classificação é residual, cai em
// "Externo". Era limitação sem alternativa; desde 01/12/2026 há `modulo:
// 'stricto'`, e quem classifica precisa decidir se consulta os dois.
//
// HISTÓRICO/CORREÇÃO (2026-08): o SIGAA responde "Não foram encontrados
// discentes" quando o CPF não é aluno. Antes o robô não reconhecia essa frase,
// achava que a página não havia carregado e RE-ENVIAVA o mesmo Buscar — e é esse
// 2º envio que dispara "Comportamento Inesperado!" (NullPointerException em
// buscarPaginado). A busca funciona com UM único envio (idêntico ao humano).
//
// OTIMIZAÇÃO (híbrida): renavegar o menu a cada CPF é seguro porém lento.
// Reutilizar o formulário É rápido, mas reusá-lo LOGO APÓS uma tela de "achou"
// (com a tabela de discentes) volta a disparar o NPE. Então: reusamos o
// formulário SÓ depois de um "não encontrado" (caso da maioria dos eventos,
// cheios de externos) e renavegamos depois de um "achou". Se ainda assim vier
// erro/indefinido, AUTO-CURA: renavega e tenta 1x; persistindo, LANÇA para o
// comRetry refazer do zero — nunca classificar silenciosamente como Externo.
async function ehDiscentePorCpf(page, cpf, { modulo = 'graduacao' } = {}) {
  const digitos = String(cpf).replace(/\D/g, '').padStart(11, '0');
  const cpfFmt = digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');

  // Só reutiliza o formulário se o ÚLTIMO resultado foi "não" (página segura).
  // O formulário reusável é POR MÓDULO: reusar o da Graduação para buscar na
  // pós devolveria o resultado do módulo errado, calado.
  const forcarNavegar = page.__discReusavel !== modulo;
  let estado = await tentarBusca(page, cpfFmt, forcarNavegar, modulo);

  if (estado === 'erro' || estado === 'indefinido') {
    // "Comportamento Inesperado" quase sempre significa SESSÃO SEM VÍNCULO, e
    // não problema com este CPF. Restaura o vínculo antes de gastar a segunda
    // tentativa — sem isso, o retry repete o erro e o participante é descartado
    // por engano (foi o que produziu ~17% de descarte em 2021).
    if (await naTelaDeVinculos(page)) {
      await reescolherVinculo(page);
    } else if (estado === 'erro') {
      await page.goto('https://sigaa.ufra.edu.br/sigaa/vinculos.jsf', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(600);
      if (await naTelaDeVinculos(page)) await reescolherVinculo(page);
    }
    estado = await tentarBusca(page, cpfFmt, true, modulo); // auto-cura: fresh + 1 retry
  }
  page.__discReusavel = estado === 'nao' ? modulo : null;

  if (estado === 'erro') {
    throw new Error('SIGAA respondeu "Comportamento Inesperado" na busca de discente (retry)');
  }
  if (estado === 'indefinido') {
    const trecho = await page
      .evaluate(() => {
        const t = ((document.body && document.body.innerText) || '').replace(/\s+/g, ' ');
        const m = t.match(/(inv[aá]lid[oa]|crit[ée]rio|obrigat[óo]ri|dever[aá]|preencha|informe|nenhum|encontrad|discente|erro)[^]{0,90}/i);
        return (m ? m[0] : t.slice(160, 380)).replace(/\d/g, '#');
      })
      .catch(() => '');
    throw new Error('indefinido tela="' + trecho + '"');
  }
  return estado === 'achou';
}

module.exports = { ehDiscentePorCpf, lerEstado, naTelaDeVinculos, MENUS };
