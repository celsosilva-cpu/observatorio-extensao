// Capas dos produtos de extensão (página Produtos, 15/11/2026).
//
// Pedido: "a cartilha tem que parecer cartilha". O SIGAA não guarda imagem do
// produto, então cada FORMATO ganha uma capa desenhada aqui — um desenho
// simples, sem texto, na cor da família de formato:
//   material educativo → verde · publicação → azul-ardósia
//   audiovisual e mídia → âmbar · outros → cinza-verde
//
// Uso: CapasProduto.capa(tipoEsp, familia, { w: 56 }) devolve um <svg>.
// O desenho é decorativo (aria-hidden): o nome do formato vai sempre ao lado.
(function (raiz) {
  const COR = {
    material:   { f: '#216B50', c: '#E9EEE6', m: '#A7C2B5' },
    publicacao: { f: '#315D65', c: '#DDE7E8', m: '#9FB9BE' },
    midia:      { f: '#805B24', c: '#F4EBDA', m: '#CFB17A' },
    outros:     { f: '#536B5F', c: '#EDF1EB', m: '#CFDDD5' },
    outra_modalidade: { f: '#87998D', c: '#F7F8F5', m: '#CFDDD5' },
    // Uma cor só, com o âmbar de destaque (vitrine de 16/11/2026, desenho do Celso).
    mono:       { f: '#216B50', c: '#E9EEE6', m: '#A7C2B5', a: '#CFB17A' },
  };
  Object.keys(COR).forEach((k) => { if (!COR[k].a) COR[k].a = COR[k].f; });
  const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

  // Qual desenho cada tipo do SIGAA usa (lista do FORPROEX, Quadro 9).
  function desenhoDe(tipoEsp, familia) {
    const t = sem(tipoEsp);
    if (familia === 'outra_modalidade') return 'visita';
    if (/CARTILHA/.test(t)) return 'cartilha';
    if (/MANUAL/.test(t)) return 'manual';
    if (/FA?CICULO|FASCICULO/.test(t)) return 'fasciculo';
    if (/JOGO/.test(t)) return 'jogo';
    if (/EBOOK/.test(t)) return 'ebook';
    if (/LIVRO|CAPITULO/.test(t)) return 'livro';
    if (/REVISTA/.test(t)) return 'revista';
    if (/JORNAL/.test(t)) return 'jornal';
    if (/ARTIGO|ANAIS|RELATORIO|COMUNICACAO/.test(t)) return 'documento';
    if (/RADIO/.test(t)) return 'radio';
    if (/\bTV\b/.test(t)) return 'tv';
    if (/AUDIOVISUAL|VIDEO/.test(t)) return 'video';
    return 'caixa';
  }

  // Cada desenho num quadro 64×80 (retrato, como uma capa).
  const D = {
    // livreto aberto, com linhas nas duas páginas
    cartilha: (k) => `
      <path d="M32 24 C24 19 15 18 7 20 V60 C15 58 24 59 32 64 Z" fill="${k.m}" stroke="${k.f}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M32 24 C40 19 49 18 57 20 V60 C49 58 40 59 32 64 Z" fill="#fff" stroke="${k.f}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M12 29 H26 M12 35 H26 M12 41 H26 M12 47 H24" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
      <path d="M38 29 H52 M38 35 H52 M38 41 H52 M38 47 H50" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round"/>`,
    // caderno de espiral
    manual: (k) => `
      <rect x="14" y="10" width="40" height="62" rx="4" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <rect x="14" y="10" width="9" height="62" rx="3" fill="${k.m}"/>
      ${[18, 28, 38, 48, 58].map((y) => `<circle cx="14" cy="${y}" r="3" fill="#fff" stroke="${k.f}" stroke-width="1.8"/>`).join('')}
      <rect x="28" y="18" width="20" height="6" rx="1.5" fill="${k.f}"/>
      <path d="M28 32 H48 M28 38 H48 M28 44 H44 M28 50 H48 M28 56 H42" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>`,
    // fascículo grampeado, com número
    fasciculo: (k) => `
      <rect x="16" y="14" width="36" height="58" rx="3" fill="${k.m}"/>
      <rect x="12" y="10" width="36" height="58" rx="3" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <path d="M12 24 h-0 M12 54 h0" stroke="${k.f}" stroke-width="4" stroke-linecap="round"/>
      <rect x="18" y="17" width="24" height="12" rx="2" fill="${k.f}"/>
      <path d="M18 37 H42 M18 43 H42 M18 49 H36" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
      <circle cx="36" cy="60" r="4" fill="${k.m}"/>`,
    // tabuleiro com casas e um dado
    jogo: (k) => `
      <rect x="8" y="14" width="48" height="48" rx="5" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      ${[0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => ((i + j) % 2 ? `<rect x="${12 + j * 10}" y="${18 + i * 10}" width="10" height="10" fill="${k.m}"/>` : '')).join('')).join('')}
      <rect x="34" y="44" width="20" height="20" rx="4" fill="${k.f}"/>
      <circle cx="39" cy="49" r="1.8" fill="#fff"/><circle cx="44" cy="54" r="1.8" fill="#fff"/><circle cx="49" cy="59" r="1.8" fill="#fff"/>`,
    // livro fechado com lombada
    livro: (k) => `
      <path d="M14 12 H50 a2 2 0 0 1 2 2 V68 a2 2 0 0 1 -2 2 H18 a4 4 0 0 1 -4 -4 Z" fill="${k.f}"/>
      <path d="M18 62 H52 V70 H18 a4 4 0 0 1 0 -8 Z" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <rect x="22" y="22" width="24" height="5" rx="1.5" fill="#fff"/>
      <rect x="22" y="31" width="16" height="3" rx="1.5" fill="${k.m}"/>
      <path d="M20 12 V62" stroke="${k.m}" stroke-width="2"/>`,
    // livro dentro de uma tela
    ebook: (k) => `
      <rect x="10" y="8" width="44" height="66" rx="6" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <rect x="16" y="15" width="32" height="48" rx="2" fill="${k.c}"/>
      <path d="M22 24 H42 M22 30 H42 M22 36 H38 M22 42 H42 M22 48 H36" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
      <circle cx="32" cy="68" r="2.4" fill="${k.f}"/>`,
    // revista: capa com grande imagem e título
    revista: (k) => `
      <rect x="12" y="8" width="40" height="64" rx="3" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <rect x="16" y="13" width="32" height="7" rx="1.5" fill="${k.f}"/>
      <rect x="16" y="24" width="32" height="30" rx="2" fill="${k.m}"/>
      <path d="M18 50 L27 38 L33 45 L37 41 L46 50 Z" fill="${k.f}" opacity=".6"/>
      <circle cx="40" cy="31" r="3" fill="#fff"/>
      <path d="M16 60 H40 M16 65 H34" stroke="${k.f}" stroke-width="1.8" stroke-linecap="round"/>`,
    // jornal dobrado, em colunas
    jornal: (k) => `
      <rect x="8" y="14" width="48" height="54" rx="3" fill="#fff" stroke="${k.f}" stroke-width="2"/>
      <rect x="13" y="19" width="38" height="7" rx="1.5" fill="${k.f}"/>
      <rect x="13" y="30" width="17" height="14" rx="1.5" fill="${k.m}"/>
      <path d="M34 31 H51 M34 36 H51 M34 41 H48 M13 49 H30 M13 54 H30 M13 59 H26 M34 49 H51 M34 54 H51 M34 59 H46" stroke="${k.f}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
    // página com canto dobrado (artigo, relatório, comunicação)
    documento: (k) => `
      <path d="M14 8 H40 L52 20 V72 H14 Z" fill="#fff" stroke="${k.f}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M40 8 V20 H52" fill="${k.m}" stroke="${k.f}" stroke-width="2" stroke-linejoin="round"/>
      <rect x="20" y="16" width="16" height="4" rx="1.5" fill="${k.f}"/>
      <path d="M20 28 H46 M20 34 H46 M20 40 H42 M20 46 H46 M20 52 H40 M20 58 H46 M20 64 H36" stroke="${k.f}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
    // tela com botão de "play"
    video: (k) => `
      <rect x="6" y="18" width="52" height="38" rx="5" fill="#fff" stroke="${k.f}" stroke-width="2.4"/>
      <path d="M27 28 L41 37 L27 46 Z" fill="${k.a === k.f ? k.f : k.a}"/>
      <rect x="6" y="60" width="52" height="4" rx="2" fill="${k.m}"/>
      <rect x="6" y="60" width="22" height="4" rx="2" fill="${k.f}"/>
      <circle cx="28" cy="62" r="3.5" fill="#fff" stroke="${k.f}" stroke-width="2"/>`,
    // microfone com ondas
    radio: (k) => `
      <rect x="25" y="14" width="14" height="28" rx="7" fill="${k.f}"/>
      <path d="M19 34 a13 13 0 0 0 26 0" fill="none" stroke="${k.f}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M32 47 V58 M24 60 H40" stroke="${k.f}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M11 22 a24 24 0 0 0 0 22 M53 22 a24 24 0 0 1 0 22" fill="none" stroke="${k.a === k.f ? k.m : k.a}" stroke-width="2.4" stroke-linecap="round"/>`,
    // aparelho de TV
    tv: (k) => `
      <rect x="6" y="20" width="52" height="38" rx="5" fill="#fff" stroke="${k.f}" stroke-width="2.2"/>
      <rect x="11" y="25" width="42" height="28" rx="2" fill="${k.m}"/>
      <path d="M24 12 L32 20 L40 12" fill="none" stroke="${k.f}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M20 64 H44" stroke="${k.f}" stroke-width="2.6" stroke-linecap="round"/>`,
    // blocos com um "+" (outros produtos)
    caixa: (k) => `
      <rect x="9" y="17" width="21" height="21" rx="4" fill="${k.m}" stroke="${k.f}" stroke-width="2.2"/>
      <rect x="34" y="17" width="21" height="21" rx="4" fill="${k.m}" stroke="${k.f}" stroke-width="2.2"/>
      <rect x="9" y="42" width="21" height="21" rx="4" fill="${k.m}" stroke="${k.f}" stroke-width="2.2"/>
      <rect x="34" y="42" width="21" height="21" rx="4" fill="#fff" stroke="${k.f}" stroke-width="2.2"/>
      <path d="M44.5 46.5 V58.5 M38.5 52.5 H50.5" stroke="${k.a === k.f ? k.f : k.a}" stroke-width="2.6" stroke-linecap="round"/>`,
    // visita (não é produto): marcador de lugar
    visita: (k) => `
      <path d="M32 66 C20 50 14 41 14 32 a18 18 0 0 1 36 0 c0 9 -6 18 -18 34 Z" fill="${k.m}" stroke="${k.f}" stroke-width="2"/>
      <circle cx="32" cy="32" r="7" fill="#fff" stroke="${k.f}" stroke-width="2"/>`,
  };

  function capa(tipoEsp, familia, opc) {
    // opc.mono: a vitrine usa uma cor só (desenho de 16/11/2026)
    const k = (opc && opc.mono) ? COR.mono : (COR[familia] || COR.outros);
    const w = (opc && opc.w) || 56;
    const h = Math.round(w * 80 / 64);
    const nome = desenhoDe(tipoEsp, familia);
    return `<svg class="capa-prod" viewBox="0 0 64 80" width="${w}" height="${h}" aria-hidden="true" focusable="false">`
      + `<rect x="0" y="0" width="64" height="80" rx="10" fill="${k.c}"/>${D[nome](k)}</svg>`;
  }

  raiz.CapasProduto = { capa, desenhoDe, COR };
  if (typeof module !== 'undefined') module.exports = raiz.CapasProduto;
})(typeof window !== 'undefined' ? window : globalThis);
