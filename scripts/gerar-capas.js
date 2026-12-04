#!/usr/bin/env node
// A oficina das capas: um banco de imagens que cresce até não precisar mais.
//
//     node scripts/gerar-capas.js --listar          o que geraria, sem gastar nada
//     node scripts/gerar-capas.js --limite=4        gera quatro e para
//     node scripts/gerar-capas.js --teto=6          quantas imagens cada família guarda
//     node scripts/gerar-capas.js --estilo=ilustracao
//     node scripts/gerar-capas.js --teto-formato=6   capas de feira e de oficina
//     node scripts/gerar-capas.js --sem-formatos     só as capas de assunto
//
// COMO O BANCO CRESCE
// Cada imagem é gerada a partir do TÍTULO de uma ação de verdade — "Capacitação
// em Qualidade de Ovos" rende uma capa de ovos, não uma capa genérica de
// administração. Mas ela é guardada dentro da FAMÍLIA daquele título, e dali em
// diante serve qualquer ação da mesma família. Então:
//
//     ação nova chega → a família dela já tem imagem suficiente?
//         não → gera uma a partir do título desta ação, e guarda na família
//         sim → usa o que o banco já tem, e não gasta nada
//
// O banco começa vazio e para de crescer sozinho. Com o teto em 4, o gasto
// total é no máximo 4 x 112 famílias — e, na prática, bem menos, porque 19 das
// 112 famílias não têm nenhuma ação na agenda.
//
// A ORDEM DA FILA é a ordem de quem precisa: primeiro as ações com inscrição
// aberta, depois as em cartaz, depois as que vão acontecer, e só então o que já
// passou. Se o dinheiro acabar no meio, acabou no lugar certo.
//
// AS CAPAS DE FORMATO, uma segunda gaveta (04/12/2026). Feira e oficina têm
// cena própria: numa feira, o que a imagem precisa mostrar é a feira — barraca,
// mesa, cartaz, gente andando —, e não o assunto dos estandes. Essas imagens
// são guardadas pelo FORMATO, não pela família, e vêm primeiro na fila: são 160
// ações esperando, contra uma gaveta de família que atende 2 ou 3. Para dar
// variedade, cada uma é gerada a partir de uma ação de ASSUNTO diferente.
//
// QUEM ESCOLHE qual das imagens da família cada cartão usa é a página, pelo
// código da ação — sempre a mesma para a mesma ação, diferente entre ações.
//
// CUSTA DINHEIRO, e o padrão é conservador: --listar mostra a conta antes,
// família cheia é pulada, título já usado nunca é refeito, e --limite prende a
// execução. A chave vive em CAPAS_API_KEY, no ambiente, e não entra no
// repositório.
//
// DEPOIS DE GERAR, rode `node scripts/indexar-capas.js`.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { FAMILIAS, rotuloDaFamilia } = require('../src/historico/familias-capa');
const { SLUGS_FORMATO, formatoDaAcao } = require('../src/historico/formato-acao');
const { promptDaCapa, estiloValido } = require('../src/historico/prompt-capa');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const PASTA = path.join(RAIZ, 'capas');
const FEED = path.join(RAIZ, 'feed.json');
const BANCO = 'banco.json';                 // dentro da pasta de capas
const URL_PADRAO = 'https://api.openai.com/v1/images/generations';
const MODELO_PADRAO = 'gpt-image-2.6-sunburst';   // o mais novo que a conta aceita; troque por CAPAS_MODELO
const TAMANHO = '1024x1536';                // vertical, o formato do cartão
const COMPRESSAO = 72;
const TETO_PADRAO = 4;                      // imagens guardadas por família
const TETO_FORMATO = 6;                     // imagens guardadas por formato (feira, oficina)
const PAUSA_MS = 1500;
const EXTENSOES = { webp: '.webp', png: '.png', jpeg: '.jpg' };

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const SLUGS = new Set(FAMILIAS.map((f) => f[0]));

// ── o que já existe ────────────────────────────────────────────────────────
// A VERDADE são os arquivos na pasta. O banco.json é só a memória de onde cada
// um veio; se ele se perder, as imagens continuam valendo.
function lerPasta(pasta = PASTA) {
  const porFamilia = {};
  let arquivos = [];
  try { arquivos = fs.readdirSync(pasta); } catch (_) { /* pasta ainda não existe */ }
  for (const arquivo of arquivos) {
    const m = /^(.+)-(\d+)\.(webp|png|jpe?g)$/i.exec(arquivo);
    if (m) (porFamilia[m[1]] = porFamilia[m[1]] || []).push(Number(m[2]));
  }
  return porFamilia;
}

function lerBanco(pasta = PASTA) {
  try { return JSON.parse(fs.readFileSync(path.join(pasta, BANCO), 'utf8')); }
  catch (_) { return { imagens: {} }; }
}

function gravarBanco(banco, pasta = PASTA) {
  fs.writeFileSync(path.join(pasta, BANCO), JSON.stringify(banco, null, 1) + '\n');
}

// ── a fila ─────────────────────────────────────────────────────────────────
// Quem precisa primeiro. Sem data não vira "passado" por omissão: fica junto do
// que está em cartaz, como no feed.
function urgencia(acao, hoje) {
  if (acao.inscAte && hoje && acao.inscAte >= hoje) return 0;   // inscrição aberta
  if (!acao.fim || !hoje || acao.fim >= hoje) return 1;         // em cartaz ou por vir
  return 2;                                                      // já aconteceu
}

function montarFila({
  acoes, hoje, pasta = PASTA, teto = TETO_PADRAO, familias = null,
  tetoFormato = TETO_FORMATO, formatos = true,
}) {
  const naPasta = lerPasta(pasta);
  const banco = lerBanco(pasta);
  // TÍTULO JÁ USADO É POR GAVETA, não pelo banco inteiro (04/12/2026).
  // A trava existe para não pagar duas vezes a MESMA imagem. Mas a capa de
  // assunto e a capa de formato nascidas do mesmo título são imagens
  // diferentes — uma é um laboratório, a outra é um estande na praça. A trava
  // global custava caro: cinco famílias de feira ficaram sem capa própria
  // (engenharia, solos, agronegócio, pragas, genética) só porque o título já
  // tinha virado capa de assunto, e aí a feira de álgebra linear caía no
  // sorteio e vinha com um vidro de serpente.
  // Dentro de UMA rodada, porém, um título rende uma imagem só: se a mesma
  // ação pode abrir as duas gavetas, ela abre a de formato (que vem primeiro)
  // e a gaveta do assunto fica para a ação seguinte — assim o banco ganha
  // variedade em vez de duas imagens do mesmo título.
  const entradas = Object.values(banco.imagens || {});
  const usadosNoFormato = new Set(entradas.filter((i) => i.fo).map((i) => i.titulo));
  const usadosNaFamilia = new Set(entradas.filter((i) => !i.fo).map((i) => i.titulo));
  const nestaRodada = new Set();
  const quantas = {};
  for (const slug of Object.keys(naPasta)) quantas[slug] = naPasta[slug].length;

  const porUrgencia = (a, b) => urgencia(a, hoje) - urgencia(b, hoje)
    || String(b.ini || '').localeCompare(String(a.ini || ''));

  const livres = (acoes || []).slice().sort(porUrgencia);

  const fila = [];
  // O próximo número livre de uma gaveta, contando o que já está na pasta e o
  // que esta mesma fila vai gravar.
  const proximoNumero = (gaveta) => {
    const usados = new Set(naPasta[gaveta] || []);
    for (const f of fila) if (f.gaveta === gaveta) usados.add(f.n);
    let n = 1;
    while (usados.has(n)) n++;
    return n;
  };
  const pede = (gaveta, { fam = null, formato = null, acao }) => {
    fila.push({
      gaveta, fam, formato, n: proximoNumero(gaveta),
      sid: acao.sid, titulo: acao.tit, urgencia: urgencia(acao, hoje),
    });
    quantas[gaveta] = (quantas[gaveta] || 0) + 1;
    (formato ? usadosNoFormato : usadosNaFamilia).add(acao.tit);
    nestaRodada.add(acao.tit);
  };

  // 1) as capas de formato, primeiro: é o que falta mais.
  if (formatos) {
    for (const slug of SLUGS_FORMATO) {
      // Uma por assunto: seis feiras geradas a partir de seis títulos de
      // agronomia sairiam seis vezes a mesma feira.
      const assuntosUsados = new Set();
      for (const a of livres) {
        if ((quantas[slug] || 0) >= tetoFormato) break;
        if ((a.fo || formatoDaAcao(a)) !== slug) continue;
        if (usadosNoFormato.has(a.tit) || nestaRodada.has(a.tit)) continue;
        if (a.fam && assuntosUsados.has(a.fam)) continue;
        assuntosUsados.add(a.fam);
        pede(slug, { fam: a.fam || null, formato: slug, acao: a });
      }
    }
  }

  // 2) as capas de assunto, como sempre: uma gaveta por família.
  for (const a of livres) {
    if (!a.fam || !SLUGS.has(a.fam)) continue;
    if (familias && !familias.includes(a.fam)) continue;
    if (usadosNaFamilia.has(a.tit) || nestaRodada.has(a.tit)) continue;
    if ((quantas[a.fam] || 0) >= teto) continue;
    pede(a.fam, { fam: a.fam, acao: a });
  }
  return fila;
}

// ── a ida ao serviço ───────────────────────────────────────────────────────
async function pedirImagem({ prompt, chave, url, modelo, buscar }) {
  const resposta = await buscar(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelo,
      prompt,
      n: 1,
      size: TAMANHO,
      quality: 'high',
      output_format: 'webp',
      output_compression: COMPRESSAO,
    }),
    signal: AbortSignal.timeout(180000),
  });
  if (!resposta.ok) {
    // A mensagem do serviço pode repetir o pedido inteiro, mas nunca a chave:
    // ela só viaja no cabeçalho.
    const texto = (await resposta.text()).slice(0, 300);
    throw new Error(`o serviço respondeu ${resposta.status}: ${texto}`);
  }
  const corpo = await resposta.json();
  const primeira = corpo && corpo.data && corpo.data[0];
  if (!primeira || !primeira.b64_json) throw new Error('a resposta não trouxe imagem');
  const formato = (corpo.output_format || primeira.output_format || 'webp').toLowerCase();
  return { bytes: Buffer.from(primeira.b64_json, 'base64'), extensao: EXTENSOES[formato] || '.webp' };
}

function lerFeed(caminho = FEED) {
  try {
    const f = JSON.parse(fs.readFileSync(caminho, 'utf8'));
    return { acoes: f.acoes || [], hoje: f.hoje || null };
  } catch (_) {
    throw new Error('não achei site/observatorio/feed.json; rode antes node scripts/gerar-feed.js');
  }
}

async function gerar({
  teto = TETO_PADRAO, tetoFormato = TETO_FORMATO, formatos = true,
  familias = null, estilo = 'foto', limite = Infinity, listar = false,
  pasta = PASTA, feed = null, agora = () => new Date(),
  chave = process.env.CAPAS_API_KEY, url = process.env.CAPAS_API_URL || URL_PADRAO,
  modelo = process.env.CAPAS_MODELO || MODELO_PADRAO, buscar = fetch, pausaMs = PAUSA_MS, log = console,
} = {}) {
  if (!estiloValido(estilo)) throw new Error(`estilo desconhecido: ${estilo}`);
  if (familias) for (const f of familias) if (!SLUGS.has(f)) throw new Error(`família desconhecida: ${f}`);

  const { acoes, hoje } = feed || lerFeed();
  const fila = montarFila({ acoes, hoje, pasta, teto, familias, tetoFormato, formatos });
  const naPasta = lerPasta(pasta);

  const resumo = {
    teto,
    tetoFormato,
    noBanco: Object.values(naPasta).reduce((s, v) => s + v.length, 0),
    familiasCheias: Object.values(naPasta).filter((v) => v.length >= teto).length,
    naFila: fila.length,
    abertas: fila.filter((f) => f.urgencia === 0).length,
    geradas: 0,
    bytes: 0,
    erros: [],
  };
  if (listar) {
    resumo.lista = fila.map((f) => `${f.gaveta}-${f.n}  ← ${f.titulo}`);
    return resumo;
  }
  if (!chave) throw new Error('falta CAPAS_API_KEY no ambiente (e ela não entra no repositório)');

  fs.mkdirSync(pasta, { recursive: true });
  const banco = lerBanco(pasta);
  banco.imagens = banco.imagens || {};

  for (const item of fila.slice(0, limite)) {
    try {
      // A variação é o NÚMERO DO ARQUIVO: feira-1 e feira-2 saem com pessoas
      // diferentes explicando, e refazer a feira-3 devolve a mesma pessoa.
      const prompt = promptDaCapa(item.fam, {
        estilo, titulo: item.titulo, formato: item.formato, variacao: item.n,
      });
      const { bytes, extensao } = await pedirImagem({ prompt, chave, url, modelo, buscar });
      const arquivo = `${item.gaveta}-${item.n}${extensao}`;
      fs.writeFileSync(path.join(pasta, arquivo), bytes);
      // De onde veio cada imagem: serve para não refazer o mesmo título e para
      // saber, daqui a um ano, por que a capa de "agroecologia" tem abelhas.
      // Nas capas de formato o assunto fica anotado do mesmo jeito, ainda que
      // não tenha entrado no pedido: é o registro de qual ação pagou a imagem.
      banco.imagens[arquivo] = {
        fam: item.fam, fo: item.formato || null, sid: item.sid,
        titulo: item.titulo, estilo, em: agora().toISOString().slice(0, 10),
      };
      gravarBanco(banco, pasta);
      resumo.geradas++;
      resumo.bytes += bytes.length;
      log.log(`  ${arquivo}  ${(bytes.length / 1024).toFixed(0)} KB  ← ${item.titulo}`);
    } catch (e) {
      // Uma imagem que falha não derruba a fila.
      resumo.erros.push(`${item.gaveta}-${item.n}: ${e.message}`);
      log.log(`  ${item.gaveta}-${item.n}: ${e.message}`);
    }
    await dormir(pausaMs);
  }
  return resumo;
}

if (require.main === module) {
  const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').split('=')[1];
  const familias = (arg('familias') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const opcoes = {
    teto: Number(arg('teto')) || TETO_PADRAO,
    familias: familias.length ? familias : null,
    estilo: arg('estilo') || 'foto',
    limite: Number(arg('limite')) || Infinity,
    tetoFormato: Number(arg('teto-formato')) || TETO_FORMATO,
    formatos: !process.argv.includes('--sem-formatos'),
    listar: process.argv.includes('--listar'),
  };

  gerar(opcoes).then((r) => {
    console.log(`banco de capas: ${r.noBanco} imagem(ns), ${r.familiasCheias} de ${FAMILIAS.length} famílias já cheias (teto ${r.teto})`);
    console.log(`  na fila: ${r.naFila}  (${r.abertas} de ações com inscrição aberta)`);
    if (r.lista) {
      console.log('  (só listando, nada foi gerado nem cobrado)');
      for (const linha of r.lista.slice(0, 15)) console.log(`    ${linha}`);
      if (r.lista.length > 15) console.log(`    ... e mais ${r.lista.length - 15}`);
      return;
    }
    console.log(`  geradas agora: ${r.geradas} (${(r.bytes / 1024 / 1024).toFixed(1)} MB)`);
    if (r.erros.length) {
      console.log(`  falharam: ${r.erros.length}`);
      for (const e of r.erros.slice(0, 5)) console.log(`    ${e}`);
    }
    if (r.geradas) console.log('  agora rode: node scripts/indexar-capas.js');
  }).catch((e) => {
    console.error('falhou:', e.message);
    process.exit(1);
  });
}

module.exports = {
  gerar, montarFila, lerPasta, lerBanco, pedirImagem, urgencia, TETO_PADRAO, TETO_FORMATO,
};
