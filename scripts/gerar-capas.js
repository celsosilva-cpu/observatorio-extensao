#!/usr/bin/env node
// Gera as capas do feed, uma por família de assunto.
//
//     node scripts/gerar-capas.js --listar                 o que falta, sem gastar nada
//     node scripts/gerar-capas.js --limite=4               gera só quatro, para olhar
//     node scripts/gerar-capas.js --familias=caes-gatos    uma família escolhida
//     node scripts/gerar-capas.js --estilo=ilustracao      o outro jeito
//     node scripts/gerar-capas.js --quantas=2              duas variações por família
//
// O QUE É UMA CAPA
// Imagem de ASSUNTO, não registro da ação: ilustra "solos", "literatura",
// "cães e gatos". Por isso todo cartão que usa capa daqui leva o selo "imagem
// ilustrativa". A receita — estilo, cena e regras — está em
// src/historico/prompt-capa.js, versionada, para que as 112 pareçam uma
// coleção e não 112 imagens avulsas.
//
// CUSTA DINHEIRO. Cada imagem é cobrada de quem for dono da chave. Por isso o
// padrão é CONSERVADOR: pula família que já tem imagem, nunca refaz sem
// --refazer, e --listar mostra a conta antes de qualquer gasto.
//
// PRECISA de uma chave no ambiente:
//     CAPAS_API_KEY    a chave (OpenAI, ou a do gateway que preferir)
//     CAPAS_API_URL    endereço, se não for o da OpenAI
//     CAPAS_MODELO     modelo, se não for o padrão
// A chave NÃO entra no repositório nem no .env versionado.
//
// DEPOIS DE GERAR, rode `node scripts/indexar-capas.js`: é ele que escreve o
// índice que a página lê.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { FAMILIAS, rotuloDaFamilia } = require('../src/historico/familias-capa');
const { promptDaCapa, estiloValido } = require('../src/historico/prompt-capa');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'capas');
const URL_PADRAO = 'https://api.openai.com/v1/images/generations';
const MODELO_PADRAO = 'gpt-image-1';
const TAMANHO = '1024x1536';     // vertical, o formato do cartão
const COMPRESSAO = 72;           // webp: peso de celular sem estragar a foto
const PAUSA_MS = 1500;
const EXTENSOES = { webp: '.webp', png: '.png', jpeg: '.jpg' };

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// O que já existe na pasta, por família.
function jaTem(pasta = PASTA) {
  const porFamilia = {};
  let arquivos = [];
  try { arquivos = fs.readdirSync(pasta); } catch (_) { /* pasta ainda não existe */ }
  for (const arquivo of arquivos) {
    const m = /^(.+)-(\d+)\.(webp|png|jpe?g)$/i.exec(arquivo);
    if (m) (porFamilia[m[1]] = porFamilia[m[1]] || []).push(Number(m[2]));
  }
  return porFamilia;
}

// O que falta: família por família, quais números ainda não existem.
function oQueFalta({ quantas = 2, familias = null, pasta = PASTA } = {}) {
  const tem = jaTem(pasta);
  const alvo = familias && familias.length ? familias : FAMILIAS.map((f) => f[0]);
  const faltam = [];
  for (const slug of alvo) {
    if (!FAMILIAS.some((f) => f[0] === slug)) throw new Error(`família desconhecida: ${slug}`);
    const numeros = tem[slug] || [];
    for (let n = 1; n <= quantas; n++) if (!numeros.includes(n)) faltam.push({ slug, n });
  }
  return faltam;
}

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
    // A mensagem de erro do serviço pode repetir o pedido inteiro, mas nunca a
    // chave: ela só vai no cabeçalho.
    const texto = (await resposta.text()).slice(0, 300);
    throw new Error(`o serviço respondeu ${resposta.status}: ${texto}`);
  }
  const corpo = await resposta.json();
  const primeira = corpo && corpo.data && corpo.data[0];
  if (!primeira || !primeira.b64_json) throw new Error('a resposta não trouxe imagem');
  const formato = (corpo.output_format || primeira.output_format || 'webp').toLowerCase();
  return { bytes: Buffer.from(primeira.b64_json, 'base64'), extensao: EXTENSOES[formato] || '.webp' };
}

async function gerar({
  quantas = 2, familias = null, estilo = 'foto', limite = Infinity, listar = false, pasta = PASTA,
  chave = process.env.CAPAS_API_KEY, url = process.env.CAPAS_API_URL || URL_PADRAO,
  modelo = process.env.CAPAS_MODELO || MODELO_PADRAO, buscar = fetch, pausaMs = PAUSA_MS, log = console,
} = {}) {
  if (!estiloValido(estilo)) throw new Error(`estilo desconhecido: ${estilo}`);
  const faltam = oQueFalta({ quantas, familias, pasta });
  const resumo = { familias: FAMILIAS.length, faltavam: faltam.length, geradas: 0, bytes: 0, erros: [] };

  if (listar) {
    resumo.lista = faltam.map((f) => `${f.slug}-${f.n}`);
    return resumo;
  }
  if (!chave) throw new Error('falta CAPAS_API_KEY no ambiente (e ela não entra no repositório)');

  fs.mkdirSync(pasta, { recursive: true });
  for (const { slug, n } of faltam.slice(0, limite)) {
    try {
      const { bytes, extensao } = await pedirImagem({ prompt: promptDaCapa(slug, { estilo }), chave, url, modelo, buscar });
      fs.writeFileSync(path.join(pasta, `${slug}-${n}${extensao}`), bytes);
      resumo.geradas++;
      resumo.bytes += bytes.length;
      log.log(`  ${slug}-${n}${extensao}  ${(bytes.length / 1024).toFixed(0)} KB  — ${rotuloDaFamilia(slug)}`);
    } catch (e) {
      // Uma imagem que falha não derruba a fila: a família fica com a capa
      // desenhada até alguém rodar de novo.
      resumo.erros.push(`${slug}-${n}: ${e.message}`);
      log.log(`  ${slug}-${n}: ${e.message}`);
    }
    await dormir(pausaMs);
  }
  return resumo;
}

if (require.main === module) {
  const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').split('=')[1];
  const familias = (arg('familias') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const opcoes = {
    quantas: Number(arg('quantas')) || 2,
    familias: familias.length ? familias : null,
    estilo: arg('estilo') || 'foto',
    limite: Number(arg('limite')) || Infinity,
    listar: process.argv.includes('--listar'),
  };

  gerar(opcoes).then((r) => {
    console.log(`capas: ${r.familias} famílias, faltam ${r.faltavam} imagem(ns) para ${opcoes.quantas} por família`);
    if (r.lista) {
      console.log('  (só listando, nada foi gerado nem cobrado)');
      for (const nome of r.lista.slice(0, 20)) console.log(`    ${nome}`);
      if (r.lista.length > 20) console.log(`    ... e mais ${r.lista.length - 20}`);
      return;
    }
    console.log(`  geradas agora: ${r.geradas} (${(r.bytes / 1024 / 1024).toFixed(1)} MB)`);
    if (r.erros.length) console.log(`  falharam: ${r.erros.length}`);
    if (r.geradas) console.log('  agora rode: node scripts/indexar-capas.js');
  }).catch((e) => {
    console.error('falhou:', e.message);
    process.exit(1);
  });
}

module.exports = { gerar, oQueFalta, jaTem, pedirImagem };
