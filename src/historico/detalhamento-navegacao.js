// ACHAR E ABRIR uma ação no SIGAA: a navegação que as três viagens usam.
//
// Saiu de detalhamento.js em 01/12/2026, idêntica, em dois pedaços que lá
// estavam separados pela leitura da página de impressão. Não depende de nada
// do resto da coleta: só do `page` do Playwright, do endereço do portal e da
// tradução de código em modalidade.
//
// São dois caminhos até a ação. O direto: filtrar pelo código e abrir a única
// linha. O alternativo, para quando a busca por código não acha (prestação de
// serviços, por exemplo): listar o ano e a modalidade inteiros e procurar a
// linha certa no meio da listagem — é o que marcarLinkDaLinha faz.

const { tipoDoCodigo, anoDoCodigo } = require('./tipos-acao');

const URL_PORTAL = 'https://sigaa.ufra.edu.br/sigaa/extensao/menu.jsf';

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

module.exports = {
  abrirBuscarAcoes, aplicarFiltroCodigo, marcarFiltro, aplicarFiltroAnoTipo,
  abrirListagemComAcao, listagemTemResultado,
  marcarLinkDaLinha, clicarAlvoMarcado, clicarImpressoraDaLinha,
};
