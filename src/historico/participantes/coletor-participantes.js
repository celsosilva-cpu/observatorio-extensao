const { filtrarPessoas } = require('./linhas-de-participante');

const URL_PORTAL = 'https://sigaa.ufra.edu.br/sigaa/extensao/menu.jsf';

// A "Lista de Participantes" é PAGINADA (50 por página por padrão). Até 08/2026 o
// coletor lia só a 1ª página, o que truncava toda ação com mais de 50 participantes
// (121 ações do acervo pararam em exatamente 50, e nenhuma passava disso).
// A página oferece um seletor "Participantes por página" (50/100/200) e um botão de
// avançar com id estável `paginacaoAvancarFooter`; o total vem no rodapé como
// "N Registro(s) Encontrado(s)", o que permite VALIDAR a coleta.
const MAX_PAGINAS = 30;          // trava de segurança (30 × 200 = 6.000 participantes)
const POR_PAGINA_ALVO = '200';   // reduz o nº de viagens por ação

// Navega: CCEP → Emitir Certificação/Declaração (participantes) → busca por
// Código → Selecionar Projeto → Gerenciar Participantes → Lista de Participantes.
// Devolve [{ cpf, passaporte, nome }].
//
// Scraping de página SIGAA: a estrutura de navegação vem dos prints; os
// seletores finos são finalizados em execução HEADFUL sobre 1 ação real
// (padrão do detalhamento.js). A leitura da tabela usa cabeçalho (resiliente
// à ordem das colunas), espelhando extrairContagensMembros().
async function coletarParticipantes(page, codigo) {
  await page.goto(URL_PORTAL, { waitUntil: 'domcontentloaded', timeout: 30000 });

  // Aba CCEP + link de participantes (por texto — resiliente a posição).
  await page.getByText('CCEP', { exact: true }).first().click();
  await page
    .getByRole('link', { name: /Certifica.+Declara.+\(participantes\)/i })
    .click();
  await page.waitForLoadState('domcontentloaded');

  // Filtro por Código: marca o checkbox e preenche o campo do CÓDIGO mirando a
  // LINHA do rótulo "Código" — assim NÃO cai no "Título da Ação" (que é o 1º
  // input de texto da página). Espelha aplicarFiltroCodigo() do detalhamento.js,
  // que mira o campo por identidade em vez de "primeiro input".
  const linhaCodigo = page
    .locator('tr')
    .filter({ hasText: /Código/ })
    .filter({ has: page.locator('input[type="text"]') })
    .first();
  const cbCodigo = linhaCodigo.locator('input[type="checkbox"]');
  if (!(await cbCodigo.isChecked().catch(() => false))) {
    await cbCodigo.check().catch(() => {});
  }
  await linhaCodigo.locator('input[type="text"]').first().fill(codigo);
  await page.getByRole('button', { name: /^Buscar$/i }).first().click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1200);

  // Selecionar Projeto (ícone seta.gif na linha do resultado). Se a busca não
  // trouxe projeto (ação sem lista de participantes no CCEP), o ícone não existe:
  // devolve 0 na hora em vez de esperar 30s e virar PULADA.
  const seta = page.locator('td a:has(img[src*="seta.gif"])').first();
  if (!(await seta.isVisible({ timeout: 10000 }).catch(() => false))) return [];
  await seta.click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1200);

  // Gerenciar Participantes. Procura o link PELO TÍTULO; só se não achar é que
  // cai no último ícone da tela.
  //
  // Por que isso importa (01/12/2026): o último ícone nem sempre é este. Em
  // EV395-2025 e EV445-2025 o `.last()` pegava um elemento que não respondia ao
  // clique, a função devolvia lista vazia e a classificação gravava ZERO numa
  // ação com 200 participantes — todos com CPF na tela. A falha era silenciosa:
  // ação marcada como classificada, público inteiro fora da conta.
  const porTitulo = page.locator('td a[title*="articipante" i]').first();
  const gerenciar = (await porTitulo.isVisible({ timeout: 5000 }).catch(() => false))
    ? porTitulo
    : page.locator('td a:has(img)').last();
  if (!(await gerenciar.isVisible({ timeout: 10000 }).catch(() => false))) return [];
  if (!(await gerenciar.click({ timeout: 15000 }).then(() => true).catch(() => false))) return [];
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1200);

  // ── Lê o total esperado do rodapé ("83 Registro(s) Encontrado(s)") ──────────
  const totalEsperado = await lerTotalEsperado(page);

  // Se cabe mais de uma página, tenta exibir 200 por vez (menos viagens).
  if (totalEsperado == null || totalEsperado > 50) {
    await aumentarPorPagina(page).catch(() => {});
  }

  // ── Percorre as páginas acumulando as linhas ────────────────────────────────
  const out = [];
  let semDocumento = 0;
  let assinaturaAnterior = null;

  for (let pag = 1; pag <= MAX_PAGINAS; pag++) {
    const pagina = await lerPaginaAtual(page);
    const filtrado = filtrarPessoas(pagina.linhas, pagina.colunas);
    const linhas = filtrado.pessoas;
    semDocumento += filtrado.semDocumento;

    // Guarda contra clique que não avançou: se a página repetiu, para.
    const assinatura = linhas.length + '|' + (linhas[0]?.cpf || '') + '|' + (linhas[linhas.length - 1]?.cpf || '');
    if (assinatura === assinaturaAnterior) break;
    assinaturaAnterior = assinatura;

    out.push(...linhas);
    if (totalEsperado != null && out.length >= totalEsperado) break;

    const avancar = page.locator('input[name*="paginacaoAvancar"]').first();
    if (!(await avancar.count().catch(() => 0))) break;
    if (!(await avancar.isVisible().catch(() => false))) break;

    await avancar.click().catch(() => {});
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await page.waitForTimeout(1000);
  }

  // Validação explícita: divergência vira aviso, nunca silêncio.
  if (totalEsperado != null && out.length !== totalEsperado) {
    console.warn(
      `  ! ${codigo}: lidos ${out.length} participantes, rodapé informa ${totalEsperado}`
    );
  }
  // Quem veio só com o nome entra na lista (antes era descartado em silêncio) e
  // é anunciado: a classificação não terá CPF para conferir o vínculo dessa gente.
  if (semDocumento) {
    console.warn(`  ! ${codigo}: ${semDocumento} participante(s) sem CPF e sem passaporte`);
  }

  return out;
}

// ── Total do rodapé: "83 Registro(s) Encontrado(s)" ──────────────────────────
// Retorna null se a frase não existir (páginas antigas / lista muito curta).
async function lerTotalEsperado(page) {
  return await page.evaluate(() => {
    const t = (document.body && document.body.innerText) || '';
    const m = t.match(/(\d+)\s*Registro\(?s?\)?\s*Encontrado/i);
    return m ? Number(m[1]) : null;
  }).catch(() => null);
}

// ── Troca "Participantes por página" para 200 e reaplica o filtro ────────────
// Mira a linha do rótulo (o `name` do select é um id gerado pelo JSF e muda entre
// versões). Falhar aqui não é problema: a paginação por clique cobre o caso.
async function aumentarPorPagina(page) {
  const linha = page.locator('tr').filter({ hasText: /Participantes por p[áa]gina/i }).first();
  if (!(await linha.count().catch(() => 0))) return;

  const select = linha.locator('select').first();
  if (!(await select.count().catch(() => 0))) return;

  const jaEm = await select.inputValue().catch(() => null);
  if (jaEm === POR_PAGINA_ALVO) return;

  await select.selectOption(POR_PAGINA_ALVO);
  await page.locator('input[type="submit"][value="Filtrar"]').first().click();
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForTimeout(1200);
}

// ── Lê a tabela "Lista de Participantes" da página atual ─────────────────────
async function lerPaginaAtual(page) {
  return await page.evaluate(() => {
    function idxPorTitulo(tabela, regex) {
      for (const tr of tabela.querySelectorAll('tr')) {
        const cells = Array.from(tr.querySelectorAll('th, td'));
        const i = cells.findIndex((c) => regex.test(c.innerText.trim()));
        if (i >= 0) return i;
      }
      return -1;
    }
    // A tabela certa é a que tem coluna "CPF" no cabeçalho.
    let alvo = null;
    let iCpf = -1;
    for (const t of document.querySelectorAll('table')) {
      const i = idxPorTitulo(t, /^cpf$/i);
      if (i >= 0) {
        alvo = t;
        iCpf = i;
        break;
      }
    }
    if (!alvo) return { colunas: [], linhas: [] };
    const iPass = idxPorTitulo(alvo, /passaporte/i);
    const iNome = idxPorTitulo(alvo, /nome/i);
    // Os TÍTULOS das colunas saem junto: quem decide o que é pessoa precisa
    // deles para reconhecer a linha de cabeçalho (ver linhas-de-participante.js).
    let colunas = [];
    for (const tr of alvo.querySelectorAll('tr')) {
      const textos = Array.from(tr.querySelectorAll('th, td')).map((c) => c.innerText.trim());
      if (textos.some((x) => /^cpf$/i.test(x))) { colunas = textos; break; }
    }
    const linhas = [];
    for (const tr of alvo.querySelectorAll('tr')) {
      const tds = Array.from(tr.querySelectorAll(':scope > td'));
      if (tds.length <= iCpf) continue; // linha curta demais para ter CPF
      linhas.push({
        cpf: (tds[iCpf]?.innerText || '').trim(),
        passaporte: iPass >= 0 ? (tds[iPass]?.innerText || '').trim() : '',
        nome: iNome >= 0 ? (tds[iNome]?.innerText || '').trim() : '',
      });
    }
    // NÃO filtra aqui: o navegador devolve tudo, e a regra de "isto é pessoa"
    // fica em módulo testável, fora daqui.
    return { colunas, linhas };
  });
}

module.exports = { coletarParticipantes };
