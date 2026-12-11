#!/usr/bin/env node
// A CAPA QUE APARECE QUANDO ALGUÉM COMPARTILHA O LINK.
//
//     node scripts/gerar-capas-paginas.js            gera as capas que faltam
//     node scripts/gerar-capas-paginas.js --todas    refaz todas
//     node scripts/gerar-capas-paginas.js --marcar   só põe as marcas no <head>
//     node scripts/gerar-capas-paginas.js --listar   mostra o que faria
//
// POR QUE ELE EXISTE. Colado no WhatsApp, o link do Observatório vinha sem
// figura: só o título e a primeira linha da descrição, porque as páginas não
// traziam nenhuma marca de prévia (Open Graph) e o aplicativo montava o
// cartão com o que achava no <head>. As páginas de ação, em a/<sid>.html, já
// tinham as suas desde 10/12/2026 — as páginas principais, não.
//
// POR QUE A CAPA NÃO TEM NÚMERO NENHUM. É uma tentação grande pôr "726 ações"
// na imagem, e seria errado: o WhatsApp guarda a figura em cache por tempo
// indeterminado, e a coleta roda toda semana. O número envelheceria dentro da
// imagem, longe da página, sem ninguém para corrigi-lo. Capa diz o que a
// página É; quem quer o número abre a página, onde ele é de hoje.
//
// COMO A IMAGEM É FEITA. Sem custo e sem serviço de fora: um navegador sem
// tela (playwright, que já estava no projeto) desenha um cartão de 1200x630 e
// tira uma foto dele. As fontes vêm do Google Fonts como na página; o script
// espera elas carregarem antes de fotografar, senão a capa sai na fonte de
// reserva e destoa do site.

const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const PAGINAS_DIR = path.join(RAIZ, 'site', 'observatorio');
const SAIDA_DIR = path.join(PAGINAS_DIR, 'share');
const BASE = 'https://observatorio-ufra.github.io/';

// Páginas que NÃO ganham capa: o feed é uma lista que muda a cada hora, e as
// páginas de ação já têm a sua, com a imagem da própria ação.
const FORA = new Set(['feed.html']);

const COR = { fundo: '#1E5043', verde: '#2F6A54', ouro: '#CFB17A' };

// A TRAMA MARAJOARA é a mesma do cartão escuro das páginas (.cds-hero), e é
// LIDA da folha de estilo da casa em vez de copiada para cá: se um dia o
// desenho mudar lá, a capa muda junto, sem ninguém lembrar de atualizar dois
// lugares. Vale a regra do site: a trama é a única da peça, mora na metade
// direita e vai sumindo para a esquerda, para não disputar com o texto.
function tramaDaCasa() {
  const css = fs.readFileSync(path.join(PAGINAS_DIR, 'confluencia.css'), 'utf8');
  const m = css.match(/--cds-trama:\s*(url\("data:image\/svg\+xml,[^\n]*?"\));/);
  if (!m) throw new Error('não achei --cds-trama em confluencia.css');
  return m[1];
}

function paginas() {
  return fs.readdirSync(PAGINAS_DIR)
    .filter((f) => f.endsWith('.html') && !FORA.has(f))
    .sort();
}

const pegar = (html, re) => { const m = html.match(re); return m ? m[1].trim() : ''; };

function dadosDaPagina(arquivo) {
  const html = fs.readFileSync(path.join(PAGINAS_DIR, arquivo), 'utf8');
  const titulo = pegar(html, /<title>([^<]*)<\/title>/i);
  const descricao = pegar(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  // O selo em cima já diz "Observatório da Extensão": repetir no título grande
  // gastaria a linha mais valiosa do cartão com o que já está escrito acima.
  let grande = titulo.replace(/\s+—\s+Observatório(\s+da\s+Extensão)?\s*$/, '');
  grande = grande.replace(/^Observatório da Extensão\s+—\s+/, '');
  return { arquivo, titulo, descricao, grande, nome: arquivo.replace(/\.html$/, '') };
}

// Várias descrições abrem repetindo o título e a instituição — a de ODS
// começa com "ODS · Agenda 2030 — Observatório da Extensão da UFRA,
// Pró-Reitoria de Extensão." Na capa isso gastaria as duas linhas dizendo o
// que o selo e o título já dizem, então a primeira frase cai quando ela é só
// essa apresentação e sobra conteúdo depois.
function miolo(descricao) {
  const frases = descricao.split(/(?<=\.)\s+/);
  if (frases.length < 2) return descricao;
  const soApresentacao = frases[0].length < 130
    && /Observatório|UFRA|Pró-Reitoria|Universidade Federal Rural/i.test(frases[0]);
  const resto = frases.slice(1).join(' ');
  return (soApresentacao && resto.length >= 30) ? resto : descricao;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// O DESENHO DO CARTÃO. Lido num quadradinho de 300px no telefone, o que
// sobrevive é o título: por isso ele é grande e tem o resto todo em volta
// servindo de moldura.
function cartao({ grande, descricao }) {
  // Cada palavra vai num pedaço que não quebra: sem isso, "Pós-Graduação"
  // partia no hífen e a capa saía com "Forma Pará e Pós-" numa linha.
  const titulo = grande.split(/\s+/).map((w) => `<span>${esc(w)}</span>`).join(' ');
  // Título comprido não pode sair do cartão nem virar três linhas apertadas.
  const corpo = grande.length <= 26 ? 78 : grande.length <= 40 ? 66 : 54;
  // Corta a descrição na PALAVRA, não na letra: deixado para o CSS, o corte
  // saía no meio ("o que não temo…"), que é pior que uma frase mais curta.
  // 92 é o que cabe nas duas linhas de 640px; passando disso quem corta é o
  // CSS, de volta no meio da palavra, e com um espaço solto antes do "…".
  const texto = miolo(descricao);
  const linha = texto.length <= 92 ? texto
    : texto.slice(0, 92).replace(/[\s,;:·—-]+\S*$/, '') + '…';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&family=Source+Serif+4:opsz,wght@8..60,400..600&display=swap" rel="stylesheet" />
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{width:1200px;height:630px;background:${COR.fundo};color:#fff;overflow:hidden;position:relative;
    font-family:Manrope,system-ui,sans-serif;-webkit-font-smoothing:antialiased;}
  /* A trama marajoara, igual à do cartão escuro: metade direita, o mesmo
     tamanho de ladrilho (126x134) e a mesma máscara que a dissolve à esquerda. */
  .trama{position:absolute;inset:0 0 0 auto;width:49%;background:${tramaDaCasa()} repeat;
    background-size:126px 134px;background-position:right -13px top -10px;opacity:.55;
    -webkit-mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.25) 45%,#000 100%);
    mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.25) 45%,#000 100%);}
  .barra{position:absolute;left:0;right:0;bottom:0;height:9px;background:${COR.ouro};}
  .quadro{position:absolute;inset:0;padding:72px 80px 86px;display:flex;flex-direction:column;}
  .selo{display:flex;align-items:center;gap:16px;font-size:21px;font-weight:800;letter-spacing:.17em;
    text-transform:uppercase;color:${COR.ouro};}
  .selo i{display:block;width:54px;height:3px;background:${COR.ouro};border-radius:2px;}
  .tit{margin-top:auto;font-family:'Source Serif 4',Georgia,serif;font-weight:400;font-size:${corpo}px;
    /* Largura em PIXELS, não em ch: ch anda junto com o corpo da letra, de
       modo que o título comprido — justamente o que já diminuiu de tamanho —
       ganhava a caixa mais estreita, e "Universitária" sumia no corte. */
    line-height:1.06;letter-spacing:-.022em;max-width:730px;
    display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;}
  .tit span{white-space:nowrap;}
  /* Largura menor que a do título: a segunda linha precisa parar antes da
     parte cheia da trama, senão a leitura briga com o desenho. */
  .sub{margin-top:26px;font-size:27px;line-height:1.42;font-weight:400;color:rgba(255,255,255,.76);
    max-width:640px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
  /* O endereço do site NÃO vai no pé: o próprio WhatsApp escreve o domínio
     embaixo do cartão, e aqui ele só cairia em cima da trama. */
  .pe{margin-top:34px;font-size:20px;font-weight:600;color:rgba(255,255,255,.6);}
  .pe b{font-weight:700;color:rgba(255,255,255,.82);}
</style></head><body>
<div class="trama"></div>
<div class="quadro">
  <div class="selo"><i></i>Observatório da Extensão</div>
  <div class="tit">${titulo}</div>
  <div class="sub">${esc(linha)}</div>
  <div class="pe"><b>UFRA</b> · Pró-Reitoria de Extensão</div>
</div>
<div class="barra"></div>
</body></html>`;
}

async function desenhar(lista) {
  const { chromium } = require('playwright');
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const p of lista) {
    await pagina.setContent(cartao(p), { waitUntil: 'load' });
    // Sem esperar a fonte, a capa sai na de reserva e destoa do site.
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.waitForTimeout(120);
    const destino = path.join(SAIDA_DIR, 'pagina-' + p.nome + '.jpg');
    await pagina.screenshot({ path: destino, type: 'jpeg', quality: 86 });
    console.log(`  capa  ${path.basename(destino)}  ${(fs.statSync(destino).size / 1024).toFixed(0)} KB`);
  }
  await navegador.close();
}

// AS MARCAS NO <head>. Reescreve o bloco inteiro toda vez, entre dois
// comentários — assim rodar duas vezes não empilha marca repetida, e mudar o
// título da página conserta a prévia junto.
const ABRE = '<!-- prévia ao compartilhar (gerada por scripts/gerar-capas-paginas.js) -->';
const FECHA = '<!-- fim da prévia -->';

function blocoOg(p) {
  // O tamanho do arquivo vai no endereço da imagem. O nome da capa nunca
  // muda, então, quando ela é redesenhada, quem já guardou a antiga serviria
  // a antiga para sempre; com a marca de tamanho junto, o endereço muda
  // sozinho a cada desenho novo e a cópia velha deixa de valer.
  const arq = path.join(SAIDA_DIR, 'pagina-' + p.nome + '.jpg');
  const selo = fs.existsSync(arq) ? '?r=' + fs.statSync(arq).size : '';
  const img = BASE + 'share/pagina-' + p.nome + '.jpg' + selo;
  const url = BASE + (p.arquivo === 'index.html' ? '' : p.arquivo);
  return [
    ABRE,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Observatório da Extensão — UFRA" />',
    '<meta property="og:locale" content="pt_BR" />',
    `<meta property="og:title" content="${esc(p.titulo)}" />`,
    `<meta property="og:description" content="${esc(p.descricao)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${img}" />`,
    '<meta property="og:image:type" content="image/jpeg" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="Cartão do Observatório da Extensão com o título ${esc(p.grande)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    FECHA,
  ].join('\n');
}

function marcar(p) {
  const arq = path.join(PAGINAS_DIR, p.arquivo);
  const antes = fs.readFileSync(arq, 'utf8');
  const fim = antes.includes('\r\n') ? '\r\n' : '\n';
  const bloco = blocoOg(p).replace(/\n/g, fim);

  let depois;
  if (antes.includes(ABRE)) {
    const i = antes.indexOf(ABRE);
    const j = antes.indexOf(FECHA, i);
    if (j === -1) throw new Error(`${p.arquivo}: bloco de prévia aberto e não fechado`);
    depois = antes.slice(0, i) + bloco + antes.slice(j + FECHA.length);
  } else {
    const m = antes.match(/<meta\s+name="description"[^>]*>/i);
    if (!m) throw new Error(`${p.arquivo}: sem <meta name="description"> para ancorar`);
    const corte = antes.indexOf(m[0]) + m[0].length;
    depois = antes.slice(0, corte) + fim + bloco + antes.slice(corte);
  }
  if (depois === antes) return false;
  fs.writeFileSync(arq, depois);
  return true;
}

(async () => {
  const args = process.argv.slice(2);
  const todas = args.includes('--todas');
  const soMarcar = args.includes('--marcar');
  const listar = args.includes('--listar');

  fs.mkdirSync(SAIDA_DIR, { recursive: true });
  const lista = paginas().map(dadosDaPagina);
  const semDescricao = lista.filter((p) => !p.descricao);
  if (semDescricao.length) {
    console.log('! sem <meta name="description"> (ficam de fora): ' + semDescricao.map((p) => p.arquivo).join(', '));
  }
  const boas = lista.filter((p) => p.descricao);

  if (listar) {
    boas.forEach((p) => console.log(`  ${p.arquivo.padEnd(34)} ${p.grande}`));
    return;
  }

  if (!soMarcar) {
    const faltam = todas ? boas : boas.filter((p) => !fs.existsSync(path.join(SAIDA_DIR, 'pagina-' + p.nome + '.jpg')));
    if (faltam.length) { console.log(`desenhando ${faltam.length} capa(s):`); await desenhar(faltam); }
    else console.log('nenhuma capa a desenhar (use --todas para refazer)');
  }

  let marcadas = 0;
  boas.forEach((p) => { if (marcar(p)) marcadas++; });
  console.log(`marcas de prévia escritas em ${marcadas} página(s) de ${boas.length}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
