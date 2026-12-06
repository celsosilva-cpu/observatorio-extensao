#!/usr/bin/env node
// UMA PÁGINA POR AÇÃO, só para a prévia do compartilhamento.
//
//     node scripts/gerar-paginas-acao.js            gera o que falta
//     node scripts/gerar-paginas-acao.js --refazer  refaz também as imagens
//     node scripts/gerar-paginas-acao.js --sem-imagens  só o texto (o servidor)
//
// Escreve DUAS páginas por ação (05/12/2026):
//   a/<sid>.html     a de passagem, só para a prévia do compartilhamento — é o
//                    link que se manda, e cai no cartão do feed;
//   acao/<sid>.html  a página completa (scripts/pagina-acao-completa.js), que
//                    a folha do feed abre em "Ver página completa".
//
// O servidor roda com --sem-imagens a cada publicação, para que ação nova da
// agenda já nasça com as duas páginas: sem isso o link compartilhado de uma
// ação nova cairia numa página inexistente. Lá não há Chromium para fotografar,
// então ação cuja capa ainda não tem imagem deitada usa share/padrao.jpg.
//
// O PROBLEMA. Quando alguém manda no WhatsApp o endereço de um cartão do feed,
// chega só o nome do site: nenhuma imagem, nenhum título da ação. O motivo é
// que `feed.html?acao=5845` é SEMPRE o mesmo arquivo — o que muda é o pedaço
// depois do "?", e esse pedaço só o navegador lê. O robô do WhatsApp lê o
// arquivo, não o navegador, e o arquivo não sabe de que ação se trata.
//
// A SAÍDA. Para cada ação nasce um arquivo próprio, `a/5845.html`, com o título
// daquela ação, uma linha de resumo e o endereço da imagem escritos no
// cabeçalho — é dali que o WhatsApp monta a prévia. Quem é gente não fica
// nessa página: ela manda o navegador direto para o cartão no feed. Quem é robô
// não executa o desvio, então fica com o cabeçalho, que é o que ele queria.
//
// A IMAGEM DA PRÉVIA é outro arquivo, em `share/`. Não dá para reaproveitar a
// capa como ela é: a capa é um retrato em pé de 1024x1536 em .webp, e a prévia
// pede uma imagem deitada e em .jpg, que é o que todo aplicativo de mensagem
// sabe abrir. Então cada capa vira uma versão deitada de 800x420, recortada na
// faixa de cima — que é onde a receita manda o assunto ficar —, com a marca da
// PROEX no pé e, quando a capa é de IA, o mesmo selo que aparece no cartão.
// Uma por CAPA, não uma por ação: as 579 ações dividem 134 capas.
//
// Rode depois de `indexar-capas.js`, e antes de publicar.

const fs = require('fs');
const path = require('path');
const { escolherCapa } = require('../site/observatorio/feed.js');
const { paginaCompleta } = require('./pagina-acao-completa');
const FotosCoordenacao = require('../site/observatorio/fotos-coordenacao.js');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const PASTA_PAGINAS = path.join(RAIZ, 'a');
const PASTA_COMPLETAS = path.join(RAIZ, 'acao');
const PASTA_IMAGENS = path.join(RAIZ, 'share');
const BASE = 'https://celsosilva-cpu.github.io/observatorio-extensao';
const LARGURA = 800;
const ALTURA = 420;
const QUALIDADE = 78;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const porExtenso = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
};

// O começo de um intervalo só diz o que o fim não vai repetir: mesmo mês e
// ano, fica só o dia; mesmo ano, dia e mês; anos diferentes, a data inteira.
function encurtar(iniIso, fimIso) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iniIso || ''));
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fimIso || ''));
  if (!a || !b) return porExtenso(iniIso) || '';
  if (a[1] !== b[1]) return porExtenso(iniIso);
  if (a[2] !== b[2]) return `${Number(a[3])} de ${MESES[Number(a[2]) - 1]}`;
  return String(Number(a[3]));
}
// A linha de resumo da prévia: o que a pessoa precisa saber antes de abrir.
// Modalidade, quando, onde e quanto dura — nessa ordem, separados por ponto.
function resumoDaAcao(a) {
  const partes = [];
  const classe = [a.tipo, a.tipoEsp].filter(Boolean)
    .map((t) => t.charAt(0) + t.slice(1).toLowerCase()).join(' · ');
  if (classe) partes.push(classe);
  // Intervalo não repete o que já foi dito: dois dias do mesmo mês viram
  // "de 23 a 24 de fevereiro de 2026", e não "de 23 de fevereiro de 2026 a
  // 24 de fevereiro de 2026" — que é o que cabe na caixinha do WhatsApp.
  const ini = porExtenso(a.ini);
  const fim = porExtenso(a.fim);
  if (ini && fim && fim !== ini) partes.push(`de ${encurtar(a.ini, a.fim)} a ${fim}`);
  else if (ini) partes.push(ini);
  if (a.mun || a.campus) partes.push(a.mun || a.campus);
  if (a.ch) partes.push(`${a.ch} h`);
  if (a.inscAte) partes.push(`inscrições até ${porExtenso(a.inscAte) || a.inscAte}`);
  return partes.join(' · ') || 'Ação de extensão da UFRA.';
}

// ── a imagem deitada da prévia ─────────────────────────────────────────────
// Montada numa página de verdade e fotografada pelo Chromium: é o mesmo
// caminho que o resto do projeto já usa para virar imagem, e evita depender de
// mais uma biblioteca só para recortar um retângulo.
function paginaDaImagem({ arquivoCapa, selo }) {
  const fundo = arquivoCapa
    ? `<img class="foto" src="${esc(arquivoCapa)}" />`
    : '<div class="foto sem"></div>';
  const marca = path.join(RAIZ, 'logo-proex-branco-horizontal.svg').replace(/\\/g, '/');
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden;background:#04342C}
  .cartao{position:relative;width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
  /* 30% da altura: a receita das capas manda o assunto ficar entre 20% e 55%,
     então é essa faixa que tem de sobreviver ao recorte para deitado. */
  .foto{width:100%;height:100%;object-fit:cover;object-position:center 30%;display:block}
  .foto.sem{background:linear-gradient(135deg,#085041 0%,#04342C 70%)}
  .veu{position:absolute;left:0;right:0;bottom:0;height:46%;
       background:linear-gradient(180deg,rgba(4,52,44,0) 0%,rgba(4,52,44,.55) 45%,rgba(4,52,44,.93) 100%)}
  .marca{position:absolute;left:28px;bottom:24px;height:30px;opacity:.96}
  .selo{position:absolute;right:28px;bottom:28px;
        font:500 13px/1 'Segoe UI',system-ui,sans-serif;letter-spacing:.04em;
        color:#9FE1CB;text-shadow:0 1px 6px rgba(4,33,28,.8)}
</style></head><body>
  <div class="cartao">${fundo}<div class="veu"></div>
  <img class="marca" src="logo-proex-branco-horizontal.svg" />
  ${selo ? `<span class="selo">${esc(selo)}</span>` : ''}
  </div>
</body></html>`;
}

// ── a página de uma ação ───────────────────────────────────────────────────
function paginaDaAcao({ acao, imagem }) {
  const destino = `../feed.html?acao=${encodeURIComponent(acao.sid)}`;
  const titulo = acao.tit;
  const resumo = resumoDaAcao(acao);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(titulo)} — Feed da Extensão da UFRA</title>
<meta name="description" content="${esc(resumo)}" />
<link rel="canonical" href="${BASE}/acao/${encodeURIComponent(acao.sid)}.html" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Observatório da Extensão da UFRA" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:title" content="${esc(titulo)}" />
<meta property="og:description" content="${esc(resumo)}" />
<meta property="og:url" content="${BASE}/a/${encodeURIComponent(acao.sid)}.html" />
<meta property="og:image" content="${BASE}/share/${imagem}" />
<meta property="og:image:width" content="${LARGURA}" />
<meta property="og:image:height" content="${ALTURA}" />
<meta property="og:image:alt" content="${esc(titulo)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(titulo)}" />
<meta name="twitter:description" content="${esc(resumo)}" />
<meta name="twitter:image" content="${BASE}/share/${imagem}" />
<meta name="theme-color" content="#04342C" />
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
       background:#04342C;color:#E1F5EE;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
  a{color:#9FE1CB}
</style>
</head>
<body>
<!-- Esta página existe só para o robô do WhatsApp ler o cabeçalho acima.
     Gente nenhuma fica aqui: a linha abaixo troca a página pelo cartão no
     feed antes de dar tempo de ler. Quem estiver sem JavaScript vê o link. -->
<script>location.replace(${JSON.stringify(destino)});</script>
<p>Abrindo o cartão no Feed da Extensão…<br />
<a href="${esc(destino)}">${esc(titulo)}</a></p>
</body>
</html>
`;
}

// ── o trabalho ─────────────────────────────────────────────────────────────
const chaveDePessoa = (nome) => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/\s+/g, ' ').trim();
const VINCULO = { D: 'Docente', T: 'Técnico-administrativo' };

function lerJson(arquivo, padrao) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (_) { return padrao; }
}

async function gerar({ refazer = false, semImagens = false, log = console } = {}) {
  const feed = JSON.parse(fs.readFileSync(path.join(RAIZ, 'feed.json'), 'utf8'));
  const indice = JSON.parse(fs.readFileSync(path.join(RAIZ, 'capas', 'indice.json'), 'utf8'));
  const ficha = lerJson(path.join(RAIZ, 'feed-detalhes.json'), { acoes: {}, pessoas: {}, publicos: [] });
  const resumos = {};
  const resumoDe = (a) => {
    if (!a.cod || !a.ano) return null;
    if (!(a.ano in resumos)) resumos[a.ano] = lerJson(path.join(RAIZ, 'resumos', a.ano + '.json'), {});
    return resumos[a.ano][a.cod] || null;
  };
  fs.mkdirSync(PASTA_PAGINAS, { recursive: true });
  fs.mkdirSync(PASTA_COMPLETAS, { recursive: true });
  fs.mkdirSync(PASTA_IMAGENS, { recursive: true });

  // 1) de que capa cada ação precisa, e quais capas distintas aparecem.
  const porAcao = new Map();
  const capaDe = new Map();
  const capas = new Map();           // nome do jpg → { arquivoCapa, selo }
  for (const a of feed.acoes) {
    const capa = escolherCapa(a, indice);
    const nome = capa.arquivo
      ? capa.arquivo.replace(/[\\/]/g, '-').replace(/\.(webp|png|jpe?g)$/i, '') + '.jpg'
      : 'padrao.jpg';
    capaDe.set(a.sid, capa);
    // Sem Chromium, capa sem imagem deitada usa a padrão em vez de um endereço morto.
    porAcao.set(a.sid, semImagens && !fs.existsSync(path.join(PASTA_IMAGENS, nome)) ? 'padrao.jpg' : nome);
    if (!capas.has(nome)) {
      capas.set(nome, {
        arquivoCapa: capa.arquivo ? 'capas/' + capa.arquivo.replace(/\\/g, '/') : null,
        selo: capa.tipo === 'desenho' ? null : capa.selo,
      });
    }
  }

  // 2) as imagens que faltam.
  const faltam = semImagens ? [] : [...capas.entries()]
    .filter(([nome]) => refazer || !fs.existsSync(path.join(PASTA_IMAGENS, nome)));
  log.log(`capas distintas em uso: ${capas.size}  ·  imagens a gerar: ${faltam.length}`);

  if (faltam.length) {
    // O molde é gravado DENTRO da pasta do site e aberto como arquivo: só
    // assim os caminhos relativos (a capa, a marca) valem. Montar a página
    // pela memória deixava o Chromium sem endereço de origem, e ele recusava
    // abrir as imagens — saíam 129 retângulos verdes iguais.
    const molde = path.join(RAIZ, '.previa-tmp.html');
    const { chromium } = require('playwright');
    const navegador = await chromium.launch();
    const pagina = await navegador.newPage({ viewport: { width: LARGURA, height: ALTURA } });
    try {
      for (const [nome, dados] of faltam) {
        fs.writeFileSync(molde, paginaDaImagem(dados));
        await pagina.goto('file:///' + molde.replace(/\\/g, '/'), { waitUntil: 'load' });
        await pagina.screenshot({
          path: path.join(PASTA_IMAGENS, nome), type: 'jpeg', quality: QUALIDADE,
        });
      }
    } finally {
      await navegador.close();
      if (fs.existsSync(molde)) fs.unlinkSync(molde);
    }
  }

  // 3) uma página por ação, sempre reescrita: é texto, custa nada.
  const vivas = new Set();
  for (const a of feed.acoes) {
    const arquivo = `${a.sid}.html`;
    vivas.add(arquivo);
    fs.writeFileSync(path.join(PASTA_PAGINAS, arquivo),
      paginaDaAcao({ acao: a, imagem: porAcao.get(a.sid) }));
    const pessoa = a.coord ? ficha.pessoas[chaveDePessoa(a.coord)] : null;
    fs.writeFileSync(path.join(PASTA_COMPLETAS, arquivo), paginaCompleta({
      acao: a,
      det: a.cod ? ficha.acoes[a.cod] || null : null,
      resumo: resumoDe(a),
      publicos: ficha.publicos || [],
      vinculo: pessoa ? VINCULO[pessoa.v] || null : null,
      nomeCompleto: pessoa ? pessoa.n : null,
      foto: (a.coord && FotosCoordenacao.fotoDeCoordenador(a.coord)) || a.rosto || null,
      capa: capaDe.get(a.sid),
      imagem: porAcao.get(a.sid),
      base: BASE,
      descricao: resumoDaAcao(a),
    }));
  }

  // 4) página de ação que saiu do feed não pode ficar no ar apontando para um
  //    cartão que não existe mais.
  let apagadas = 0;
  for (const pasta of [PASTA_PAGINAS, PASTA_COMPLETAS]) {
    for (const arquivo of fs.readdirSync(pasta)) {
      if (/\.html$/.test(arquivo) && !vivas.has(arquivo)) {
        fs.unlinkSync(path.join(pasta, arquivo)); apagadas += 1;
      }
    }
  }
  // 5) o mesmo para as imagens que nenhuma ação usa mais. No servidor (sem
  //    imagens) nada se apaga: ele não refaz as que faltariam.
  let sobras = 0;
  if (!semImagens) for (const arquivo of fs.readdirSync(PASTA_IMAGENS)) {
    if (/\.jpg$/.test(arquivo) && !capas.has(arquivo)) {
      fs.unlinkSync(path.join(PASTA_IMAGENS, arquivo)); sobras += 1;
    }
  }

  const bytes = fs.readdirSync(PASTA_IMAGENS)
    .reduce((s, f) => s + fs.statSync(path.join(PASTA_IMAGENS, f)).size, 0);
  log.log(`páginas escritas: ${vivas.size}  (apagadas: ${apagadas})`);
  log.log(`imagens de prévia: ${capas.size}  (sobras apagadas: ${sobras})  ${(bytes / 1048576).toFixed(1)} MB`);
  return { paginas: vivas.size, imagens: capas.size, bytes };
}

if (require.main === module) {
  gerar({ refazer: process.argv.includes('--refazer'), semImagens: process.argv.includes('--sem-imagens') })
    .catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { gerar, resumoDaAcao, paginaDaAcao, paginaDaImagem, BASE };
