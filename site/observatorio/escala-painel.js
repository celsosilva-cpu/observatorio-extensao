// Escala das páginas do Observatório — uma cópia só da conta.
//
// POR QUE ESTE ARQUIVO EXISTE
// As páginas de painel (index, curricularizacao, publicos, quem-conduz,
// territorios, indicadores) são desenhadas numa tela fixa de 1600×900 e
// encolhidas inteiras para caber na janela, como um slide projetado. Eventos
// rola como página comum, mas o menu lateral dela precisa sair do mesmo
// tamanho — senão ele "parece tudo muito maior" ao trocar de página
// (incidente de 07/11/2026, corrigido no commit cf9ebc8).
//
// Até 08/11/2026 a mesma conta estava escrita à mão em SETE lugares, com um
// comentário em cada um avisando "se uma mudar, a outra muda junto". Mudou:
// este arquivo passou a ser o único lugar.
//
// O PISO (novidade de 08/11/2026)
// Encolher a tela inteira resolve a rolagem, mas encolhe o texto junto. Medido
// nesta página: num notebook de 1366×768 com a barra do navegador, a escala
// caía para 0,73 e o menor texto chegava a 8,8px — 82 dos 108 trechos abaixo
// de 12px. Ou seja, a página ficava MENOS legível que um layout comum.
//
// Daí o piso: abaixo dele a página para de encolher e passa a rolar na
// vertical. O piso nunca sobe acima de `vw / LARGURA_MIN`, porque rolagem
// HORIZONTAL é bem pior que vertical — essa, nunca.
//
// A ESCALA DA PÁGINA QUE ROLA (10/11/2026)
// O motivo é uma tela concreta — notebook 1920x1080 com escala 150% do
// Windows, que é como esta página é lida. Nela o navegador entrega só 1280px
// de CSS, e cada um vira 1,5 pixel físico: o texto corrido saía a 18,8px
// físicos, contra os 14-16 de um painel confortável, e o cabeçalho mais os
// números comiam 780 dos 1080 pixels de altura antes do primeiro gráfico.
//
// A primeira tentativa foi dar à página uma largura de desenho FIXA e encolhê-la
// por `zoom` para caber. Funcionou no notebook e errou em todo o resto: com
// zoom = vw / largura fixa, o tamanho do texto passa a depender da largura da
// JANELA. A página saía 45% maior que as de painel, e cada monitor mostrava um
// tamanho diferente.
//
// A conta certa é a inversa. ALVO_LEITURA fixa quantos pixels de TELA vale um
// pixel de desenho, e a LARGURA de desenho é que vira consequência:
// vw ÷ escala, ou seja, os pixels REAIS disponíveis. Assim o texto tem o mesmo
// tamanho físico em qualquer tela, e quem tem mais pixels ganha mais ÁREA em
// vez de letras maiores — é o que finalmente igualou Eventos às páginas de
// painel, as sete em 15,7 pixels de corpo.
//
// A TRAVA. Abaixo de LARGURA_CSS_MIN a escala sai de cena e o CSS responsivo
// assume — é o território de tablet e celular, onde encolher não ajuda.
(function () {
  const ALTURA = 900;
  // Fica em 1500. Tentei 1340 em 10/11/2026 para igualar ao tamanho da pagina
  // de Eventos, mas isso subiu o fator de 1,28 para 1,425 e a Visao Geral
  // passou a nao caber numa tela (855px de conteudo em 685 de janela). Como
  // painel e SLIDE, caber inteiro vale mais que casar de tamanho com uma
  // pagina que rola. O Celso confirmou o tamanho publicado como o ideal.
  const LARGURA_MIN = 1500;
  const LARGURA_MAX = 2100;
  const PISO = 0.95;
  // Menor fator FISICO tolerado: abaixo disso o texto do painel (16px de
  // desenho) cairia de 12 pixels de tela e deixaria de ser legivel.
  const PISO_FISICO = 0.75;

  // Só para as páginas que rolam (hoje Eventos).
  //
  // ALVO_LEITURA: quantos pixels de TELA vale 1 pixel de desenho da página que
  // rola. Fixá-lo (em vez de fixar a largura de desenho) é o que faz Eventos
  // aparecer do mesmo tamanho que as páginas de painel — 15,7px de corpo no
  // notebook do Celso, onde o Windows amplia 1,5×. A largura de desenho passa
  // a ser consequência: vw ÷ escala, ou seja, os pixels REAIS disponíveis.
  // 0,98: o corpo da pagina (16px de desenho) sai a 15,7 pixels de tela —
  // exatamente o das paginas de painel, que rendem 16 x 0,655 x 1,5.
  // ALVO_LEITURA vale para as DUAS páginas que usam zoom — Eventos e
  // Indicadores. 1,18 = 18,9 pixels de tela no corpo do texto.
  //
  // Elas tentaram antes o tamanho do painel (15,7) e ficou pequeno nas duas.
  // Faz sentido: painel é para OLHAR de relance, cabe inteiro na tela e tem
  // pouco texto; estas são para LER, com rolagem. O natural do navegador, no
  // outro extremo, dava 24 e destoava de todas as irmãs.
  const ALVO_LEITURA = 1.18;
  const TETO = 1.45, PISO_PAGINA = 0.5;
  const LARGURA_CSS_MIN = 1000;

  // A conta. `natural` é o comportamento antigo (encolhe sempre); `s` é o que
  // aplicamos; `apertado` diz se a página vai precisar rolar.
  function medidas(vw, vh) {
    let w = Math.max(LARGURA_MIN, Math.min(LARGURA_MAX, Math.round((vw / vh) * ALTURA)));
    const natural = Math.min(vw / w, vh / ALTURA);
    // O PISO era medido em pixels de CSS, e isso o tornava cego para a escala
    // do sistema. Num notebook 1920x1080 com Windows a 150%, cada pixel de CSS
    // vale 1,5 fisico: segurar a escala em 0,95 deixava o slide MAIOR que a
    // janela (855px de conteudo em 685 de altura) e obrigava a rolar.
    // O piso agora e FISICO — o menor fator de 1 pixel de desenho para 1 de
    // tela que ainda da para ler. Onde sobra densidade, a pagina pode encolher
    // ate caber inteira, que e o que um painel-slide deve fazer.
    const dpr = window.devicePixelRatio || 1;
    const piso = Math.min(PISO, PISO_FISICO / dpr);
    const s = Math.max(natural, Math.min(piso, vw / LARGURA_MIN));
    const apertado = s > natural + 1e-9;
    // Com o piso em vigor, a largura da tela acompanha a janela para que a
    // rolagem fique só na vertical.
    if (apertado) w = Math.max(LARGURA_MIN, Math.min(LARGURA_MAX, Math.round(vw / s)));
    return { w, s, natural, apertado };
  }

  // O CSS do modo apertado mora aqui para que cada página só precise carregar
  // este arquivo. Em tela grande nada disso entra em vigor.
  function injetarCSS() {
    if (document.getElementById('css-escala-painel')) return;
    const st = document.createElement('style');
    st.id = 'css-escala-painel';
    st.textContent =
      'body.apertado{overflow:auto !important;display:block !important;}' +
      'body.apertado #stage{position:static !important;display:block !important;margin:0 auto;}' +
      'body.apertado #report{transform-origin:top left !important;}';
    document.head.appendChild(st);
  }

  // A escala NÃO depende da largura da janela: depende só da densidade da
  // tela. Assim o texto tem o mesmo tamanho físico em qualquer monitor, e quem
  // tem mais pixels ganha mais ÁREA de desenho em vez de letras maiores.
  // Abaixo de LARGURA_CSS_MIN a escala sai de cena e o CSS responsivo assume —
  // é o território de tablet e celular.
  // Uma página que rola pode pedir o TAMANHO DO PAINEL, com
  // `data-leitura="painel"` na raiz (14/11/2026) — e aí ela usa a conta do
  // painel, não uma constante própria.
  //
  // Tentei primeiro um ALVO fixo e errei: a escala do painel NÃO depende do
  // DPR, depende da JANELA (ele encolhe para caber, como um slide). Qualquer
  // número fixo acerta numa tela e erra em todas as outras. Usando a mesma
  // fórmula, as duas páginas ficam do mesmo tamanho em qualquer monitor, por
  // construção.
  //
  // Vale para a Curricularização, que fica ao lado da Visão Geral no menu: ver
  // as duas em sequência com tamanhos diferentes parece defeito. Eventos e
  // Indicadores seguem no 1,18, que foi a escolha delas — são páginas para
  // LER, com muito texto corrido, e pediram letra maior.
  function ehEscalaDePainel() {
    return document.documentElement.dataset.leitura === 'painel';
  }

  function escalaDaPagina(vw) {
    if (vw < LARGURA_CSS_MIN) return 1;
    const dpr = window.devicePixelRatio || 1;
    return Math.max(PISO_PAGINA, Math.min(TETO, ALVO_LEITURA / dpr));
  }

  // O MENU EM TELA ESTREITA
  // Ate 15/11/2026 havia aqui uma funcao que TIRAVA o menu de dentro do slide
  // quando a tela era estreita, porque o slide encolhido (0,26 num iPhone)
  // levava o menu junto e o transformava numa miniatura ilegivel.
  //
  // Ela deixou de ser necessaria em 16/11/2026: abaixo de LARGURA_CSS_MIN o
  // slide NAO e mais encolhido — ele vira um documento que rola, e quem manda
  // no desenho e o responsivo.css. Sem transform no caminho, `position:fixed`
  // volta a funcionar e o menu e uma gaveta comum, presa a janela, com a
  // altura em 100dvh (que acompanha sozinha a barra de endereco do celular).

  function aplicar() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const m = medidas(vw, vh);
    // A TRAVA, medida em pixels de CSS reais (clientWidth nao conta a barra de
    // rolagem). Abaixo dela nenhuma pagina e escalada: celular e tablet pedem
    // OUTRO desenho, nao o mesmo desenho menor. Quem faz esse outro desenho e
    // o responsivo.css, que todas as paginas carregam; a classe na raiz existe
    // para o JS das paginas tambem saber em que mundo esta.
    const estreita = (document.documentElement.clientWidth || vw) < LARGURA_CSS_MIN;
    document.documentElement.classList.toggle('estreito', estreita);
    // TRES modos. `data-escala="janela"` na raiz e o do quadro que ocupa a
    // janela inteira e rola por dentro (Indicadores): ele tem #report, mas NAO
    // e um slide de 1600x900 para encolher. Ali o zoom entra na raiz, como nas
    // paginas que rolam, e o quadro ganha mais AREA em vez de letras maiores.
    const modoJanela = document.documentElement.dataset.escala === 'janela';
    const r = modoJanela ? null : document.getElementById('report');

    if (r) {
      // Em tela estreita o slide de 1600x900 deixa de existir: tiramos o que o
      // JS escreveu em linha (que venceria qualquer media query) e o
      // responsivo.css solta o #report para fluir como documento.
      if (estreita) {
        r.style.removeProperty('width');
        r.style.removeProperty('transform');
        r.style.removeProperty('transform-origin');
        document.body.classList.remove('apertado');
        const stE = document.getElementById('stage');
        if (stE) { stE.style.removeProperty('width'); stE.style.removeProperty('height'); }
        const navE = document.querySelector('.sidenav');
        if (navE) { navE.style.removeProperty('height'); navE.style.removeProperty('position'); }
        return;
      }
      injetarCSS();
      r.style.width = m.w + 'px';
      r.style.transformOrigin = m.apertado ? 'top left' : 'center center';
      r.style.transform = 'scale(' + m.s + ')';
      document.body.classList.toggle('apertado', m.apertado);
      const st = document.getElementById('stage');
      if (st) {
        // Sem dar ao palco o tamanho JÁ escalado, o navegador não sabe que há
        // conteúdo para rolar: `transform` não muda a caixa do elemento.
        st.style.width = m.apertado ? Math.ceil(m.w * m.s) + 'px' : '';
        st.style.height = m.apertado ? Math.ceil(ALTURA * m.s) + 'px' : '';
      }
      return;
    }

    // ── Páginas que rolam (hoje só Eventos) ──────────────────────────────
    // A página inteira é ampliada ou encolhida por `zoom`,
    // `zoom` (e não `transform`) porque ele refaz o layout de verdade: as
    // medianas, as grades e as quebras continuam valendo.
    const raiz = document.documentElement;
    // ATENÇÃO: `innerWidth` INCLUI a barra de rolagem; `clientWidth` não. Usar o
    // primeiro aqui faz a página nascer alguns pixels mais larga que o espaço
    // real e cria rolagem horizontal — o defeito mais chato que existe.
    // Zero antes de medir, senão a medida sai na escala anterior.
    raiz.style.removeProperty('zoom');
    raiz.style.removeProperty('width');
    const disponivel = raiz.clientWidth || vw;
    // `m.s` é a escala que um painel teria nesta janela — a mesma da Visão Geral.
    // `escalaDaPagina` ja respeita a trava sozinha; quem pede a escala do
    // PAINEL (Curricularizacao) nao respeitava, e era por isso que ela chegava
    // ao iPhone com zoom 0,26 — o print que o Celso mandou em 16/11/2026,
    // com o texto corrido pintado por cima dos cartoes.
    const z = estreita ? 1 : (ehEscalaDePainel() ? m.s : escalaDaPagina(disponivel));
    // A largura de DESENHO: quanto a página acha que tem para trabalhar.
    const larguraDesenho = Math.round(disponivel / z);
    if (z !== 1) {
      // `zoom` encolhe, mas não alarga a área de desenho: sem esta largura o
      // conteúdo ficaria espremido em vw × z e sobraria vão à direita.
      raiz.style.zoom = z;
      raiz.style.width = larguraDesenho + 'px';
    }
    // O ponto de quebra de 1560px é decidido aqui, e não por media query, que
    // continuaria medindo a janela em vez da área de desenho.
    // 1280 (era 1560) porque a largura de desenho encolheu junto com a escala:
    // o que antes eram 1560px de desenho hoje são ~1340.
    raiz.classList.toggle('largo', larguraDesenho >= 1280);

    const nav = document.querySelector('.sidenav');
    if (!nav) return;
    // TELA ESTREITA (celular e tablet): a escala saiu de cena para a página, e
    // tem de sair para o menu também. Ela continuava valendo só para ele, e
    // como `m.s` ali é o fator de encaixar um slide de 1500px numa tela de
    // 390 — cerca de 0,26 num iPhone —, o menu abria como uma miniatura de
    // 74x234px encolhida no canto superior esquerdo, com a letra ilegível.
    // Medido em 15/11/2026, num print de iPhone enviado pelo Celso.
    //
    // Fora dela a regra antiga continua: com a página já escalada o menu NÃO
    // pode escalar de novo (seria duas vezes); quando o zoom não entra, ele
    // volta a acompanhar o painel, para não "parecer tudo muito maior" ao
    // trocar de página.
    const escalaNav = (estreita || z !== 1) ? 1 : m.s;
    nav.style.setProperty('--nav-s', escalaNav);
    // O MENU ÚNICO (menu-lateral.js, 07/12/2026) preso à janela: ele tem de
    // sair na tela do MESMO tamanho do menu da Visão Geral, que encolhe junto
    // com o slide (fator m.s). Aqui a raiz já está ampliada por z, então o
    // menu leva o que falta: m.s ÷ z. O mesmo número desloca a página para
    // depois do trilho (menu-lateral.css).
    const navZ = estreita ? 1 : m.s / (z || 1);
    const novo = nav.classList.contains('ml-fixo');
    if (novo) {
      document.documentElement.style.setProperty('--nav-z', navZ);
      if (estreita) nav.style.removeProperty('height');
      else nav.style.height = Math.round((document.documentElement.clientHeight || vh) / ((z || 1) * navZ)) + 'px';
    }

    // A escala muda a largura de desenho e a classe `largo`, e isso REPOSICIONA
    // os cartões. Um balão de nota decide para que lado abrir pela posição dele,
    // então precisa recalcular DEPOIS daqui — senão um balão fica parado além da
    // borda e cria rolagem horizontal na página inteira.
    if (typeof window.virarNotas === 'function') window.virarNotas();
    // A ALTURA DO MENU. Uma ideia só: ele tem a altura da ÁREA VISÍVEL, a não
    // ser que esteja sendo encolhido para acompanhar o painel — e aí tem os
    // 900 da tela de desenho, que encolhidos dão a janela.
    //
    // Os 900 fixos valiam para todo caso, e erravam sempre que o menu NÃO
    // estava encolhido: num notebook 1366x768 a página de Eventos amplia por
    // zoom 1,18, e 900 de desenho viravam 1.062 pixels de tela numa janela de
    // 768 — a marca da PROEX, que vive no pé do menu, ficava 294px abaixo da
    // borda, sem rolagem que a alcançasse. No celular era o mesmo defeito por
    // outro caminho.
    //
    // clientHeight vem em pixels de TELA, e o menu mora na raiz, que pode
    // estar ampliada por zoom — daí a divisão por z. Sem ela, num notebook
    // 1366x768 com zoom 1,18 o menu nasceria com 768 de desenho e sairia com
    // 906 na tela, e o rodapé voltaria a cair para fora pelo mesmo motivo.
    // A medida acompanha também a barra de endereço que some ao rolar no
    // celular: ela dispara resize, e esta função roda de novo. No modo janela
    // o menu se vira sozinho com top:0/bottom:0.
    // Em tela estreita nao ha altura em linha: o responsivo.css poe 100dvh, que
    // acompanha sozinho a barra de endereco que some ao rolar no celular.
    if (novo) return;
    if (modoJanela || estreita) nav.style.removeProperty('height');
    else if (escalaNav === 1) nav.style.height = Math.round((document.documentElement.clientHeight || vh) / (z || 1)) + 'px';
    else nav.style.height = ALTURA + 'px';
  }

  window.EscalaPainel = { ALTURA, LARGURA_MIN, LARGURA_MAX, PISO, PISO_FISICO, ALVO_LEITURA, TETO, PISO_PAGINA, medidas, escalaDaPagina, aplicar };

  // Se este arquivo não carregar, o CSS cai no fallback `--nav-s: 1` e as
  // páginas de painel ficam em tamanho natural — maior, mas funcional.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aplicar);
  else aplicar();
  window.addEventListener('resize', aplicar);
})();
