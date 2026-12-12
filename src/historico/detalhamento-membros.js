// OS MEMBROS: a terceira das três viagens ao SIGAA de cada ação.
//
// Saiu de detalhamento.js em 01/12/2026, idêntica. Conta os participantes por
// categoria (externo, docente, discente, servidor) e, quando há gente de fora,
// busca o nome na tela de visualização — porque na tela de membros o nome de
// quem é EXTERNO não aparece.
//
// Depende da navegação (achar e abrir a ação na listagem) e das funções que
// tratam as linhas da equipe. Quem chama é coletarDetalhesAcao, e os scripts
// de conferência importam extrairContagensMembros e montarCamposParticipantes.

const { tratarLinhas, completarNomes } = require('./participantes/linhas-equipe');
const { tipoDoCodigo, anoDoCodigo } = require('./tipos-acao');
const { aplicarFiltroCodigo, aplicarFiltroAnoTipo, marcarLinkDaLinha, clicarAlvoMarcado }
  = require('./detalhamento-navegacao');

// Formulário "Emitir Certificação/Declaração (membros)" da aba CCEP.
// Link direto descoberto no HTML do menu — evita depender de cliques em abas JSF.
const URL_CERT_MEMBROS = 'https://sigaa.ufra.edu.br/sigaa/extensao/DocumentosAutenticados/form.jsf?aba=ccep';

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

module.exports = {
  buscarNaTelaDeMembros, clicarSetaDeSelecao, lerEquipeNaVisualizacao,
  abrirVisualizacaoDaAcao, extrairContagensMembros, montarCamposParticipantes,
};
