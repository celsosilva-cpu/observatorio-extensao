#!/usr/bin/env node
// Lê a pasta de capas, confere os nomes e escreve o índice que o feed carrega.
//
// Você joga os arquivos em site/observatorio/capas/ e roda:
//     node scripts/indexar-capas.js
//
// NOME DO ARQUIVO = <familia>-<numero>.<extensao>
//     solos-fertilidade-1.webp
//     caes-gatos-2.jpg
//
// A família tem que ser um slug de src/historico/familias-capa.js. Arquivo com
// nome que não bate NÃO é descartado em silêncio: entra em "desconhecidos" no
// índice e aparece no relatório, para ninguém perder imagem por erro de nome.
//
// CAPA DE FORMATO: há uma segunda gaveta, com os nomes de
// src/historico/formato-acao.js — hoje `feira` e `oficina`.
//
//     feira-1.webp   oficina-3.webp
//
// Essas não ilustram o ASSUNTO da ação: ilustram O QUE ELA É. O feed usa uma
// delas em toda ação que é feira, mostra, exposição ou oficina, porque numa
// feira o que precisa aparecer é a feira. Ficam separadas das famílias no
// índice para ninguém trocar uma pela outra por acidente.
//
// FOTO DE CAMPUS: a subpasta capas/campus/ guarda uma coisa diferente — a foto
// REAL de cada campus da UFRA, com o nome <campus>-<numero>. Ela não ilustra o
// assunto da ação: ela mostra o lugar. O feed usa essas nas ações
// institucionais (aniversário de campus, semana do calouro, evento acadêmico),
// onde o retrato certo é o da própria universidade, e nunca um desenho de IA.
//
//     capas/campus/capanema-1.webp
//
// O índice é só a lista do que existe. Quem escolhe a capa de cada ação é o
// feed, pela família do título — e, quando a família não tem imagem, cai para a
// capa desenhada por código.

const fs = require('fs');
const path = require('path');
const { FAMILIAS, rotuloDaFamilia } = require('../src/historico/familias-capa');
const { SLUGS_FORMATO, rotuloDoFormato } = require('../src/historico/formato-acao');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'capas');
const INDICE = path.join(PASTA, 'indice.json');
const BANCO = path.join(PASTA, 'banco.json');
const PASTA_CAMPUS = path.join(PASTA, 'campus');
// As capas PRÓPRIAS (06/12/2026): uma imagem feita para uma ação só, com o
// código dela no nome — capas/acao/5846.webp. Ver scripts/gerar-capas-proprias.js.
const PASTA_ACAO = path.join(PASTA, 'acao');
const EXTENSOES = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const SLUGS = new Set(FAMILIAS.map((f) => f[0]));
const SLUGS_DE_FORMATO = new Set(SLUGS_FORMATO);

// Os seis campi da UFRA, no mesmo formato em que o feed.json grava o nome.
// Quem escrever um arquivo com outro nome vê isso no relatório.
const CAMPI = {
  belem: 'Belém',
  capanema: 'Capanema',
  'capitao-poco': 'Capitão Poço',
  paragominas: 'Paragominas',
  parauapebas: 'Parauapebas',
  'tome-acu': 'Tomé-Açu',
};

// Lê capas/campus/ e devolve { belem: ['belem-1.webp'], ... }. Pasta que não
// existe devolve lista vazia: o feed segue com desenho, sem quebrar.
function indexarCampi(desconhecidos) {
  const campi = {};
  let bytes = 0;
  if (!fs.existsSync(PASTA_CAMPUS)) return { campi, bytes };
  for (const arquivo of fs.readdirSync(PASTA_CAMPUS).sort()) {
    const ext = path.extname(arquivo).toLowerCase();
    if (!EXTENSOES.has(ext)) continue;
    const m = /^(.+)-(\d+)$/.exec(path.basename(arquivo, ext));
    const slug = m && m[1];
    if (!slug || !CAMPI[slug]) { desconhecidos.push(`campus/${arquivo}`); continue; }
    (campi[slug] = campi[slug] || []).push(arquivo);
    bytes += fs.statSync(path.join(PASTA_CAMPUS, arquivo)).size;
  }
  return { campi, bytes };
}

// De que ASSUNTO nasceu cada capa de formato. A capa de oficina gerada a partir
// de "Oficina de Pintura com Tinta do Solo" serve qualquer oficina, mas serve
// MELHOR uma oficina de solos — e são oito delas na agenda. O feed usa este
// mapa para casar assunto com assunto quando pode, e sorteia quando não pode.
//
// Sai do banco.json, que é só memória: se ele sumir, o mapa fica vazio e o feed
// volta a sortear. Nenhuma imagem se perde por isso.
function indexarProprias(desconhecidos) {
  const porAcao = {};
  let bytes = 0;
  if (!fs.existsSync(PASTA_ACAO)) return { porAcao, bytes };
  for (const arquivo of fs.readdirSync(PASTA_ACAO).sort()) {
    const ext = path.extname(arquivo).toLowerCase();
    if (!EXTENSOES.has(ext)) continue;
    const sid = path.basename(arquivo, ext);
    if (!/^\d+$/.test(sid)) { desconhecidos.push(`acao/${arquivo}`); continue; }
    porAcao[sid] = `acao/${arquivo}`;
    bytes += fs.statSync(path.join(PASTA_ACAO, arquivo)).size;
  }
  return { porAcao, bytes };
}

function assuntoDasCapas(formatos) {
  const doFormato = new Set(Object.values(formatos).flat());
  const mapa = {};
  let banco;
  try { banco = JSON.parse(fs.readFileSync(BANCO, 'utf8')); } catch (_) { return mapa; }
  for (const [arquivo, dado] of Object.entries((banco && banco.imagens) || {})) {
    if (doFormato.has(arquivo) && dado && dado.fam) mapa[arquivo] = dado.fam;
  }
  return mapa;
}

function indexar() {
  if (!fs.existsSync(PASTA)) {
    console.error(`Pasta não encontrada: ${PASTA}`);
    process.exit(1);
  }

  const familias = {};
  const formatos = {};
  const desconhecidos = [];
  let bytes = 0;

  const { campi, bytes: bytesCampus } = indexarCampi(desconhecidos);
  bytes += bytesCampus;
  const { porAcao, bytes: bytesProprias } = indexarProprias(desconhecidos);
  bytes += bytesProprias;

  for (const arquivo of fs.readdirSync(PASTA).sort()) {
    const ext = path.extname(arquivo).toLowerCase();
    if (!EXTENSOES.has(ext)) continue;

    const base = path.basename(arquivo, ext);
    const m = /^(.+)-(\d+)$/.exec(base);
    const slug = m && m[1];

    if (!slug || !(SLUGS.has(slug) || SLUGS_DE_FORMATO.has(slug))) {
      desconhecidos.push(arquivo);
      continue;
    }

    const gaveta = SLUGS_DE_FORMATO.has(slug) ? formatos : familias;
    (gaveta[slug] = gaveta[slug] || []).push(arquivo);
    bytes += fs.statSync(path.join(PASTA, arquivo)).size;
  }

  const indice = {
    geradoEm: new Date().toISOString().slice(0, 10),
    totalArquivos: [...Object.values(familias), ...Object.values(formatos)]
      .reduce((s, l) => s + l.length, 0),
    familias,
    formatos,
    assuntoDaCapa: assuntoDasCapas(formatos),
    campi,
    porAcao,
    desconhecidos,
  };

  fs.writeFileSync(INDICE, JSON.stringify(indice, null, 2) + '\n');
  return { indice, bytes };
}

function relatorio({ indice, bytes }) {
  const comImagem = Object.keys(indice.familias).length;
  console.log(`capas indexadas: ${indice.totalArquivos}`);
  console.log(`famílias com imagem: ${comImagem} de ${FAMILIAS.length}`);
  console.log(`peso total: ${(bytes / 1048576).toFixed(1)} MB`);

  for (const [slug, arquivos] of Object.entries(indice.familias).sort()) {
    console.log(`  ${rotuloDaFamilia(slug)}: ${arquivos.length}`);
  }

  console.log(`capas de formato: ${Object.values(indice.formatos || {}).reduce((s, l) => s + l.length, 0)}`);
  for (const slug of SLUGS_FORMATO) {
    const tem = (indice.formatos || {})[slug] || [];
    console.log(`  ${rotuloDoFormato(slug)}: ${tem.length ? tem.length : 'nenhuma'}`);
  }

  console.log(`capas próprias (uma ação só): ${Object.keys(indice.porAcao || {}).length}`);
  const campi = Object.keys(indice.campi || {});
  console.log(`fotos de campus: ${campi.length} de ${Object.keys(CAMPI).length}`);
  for (const slug of Object.keys(CAMPI)) {
    const tem = (indice.campi || {})[slug] || [];
    console.log(`  ${CAMPI[slug]}: ${tem.length ? tem.length : 'nenhuma'}`);
  }

  if (indice.desconhecidos.length) {
    console.log(`\nNOME NÃO RECONHECIDO (${indice.desconhecidos.length}) — estes ficam de fora do feed:`);
    for (const a of indice.desconhecidos) console.log(`  ${a}`);
    console.log('\nO nome tem que ser <familia>-<numero>.<extensao>, com a família');
    console.log('igual a um slug de src/historico/familias-capa.js.');
  }
}

if (require.main === module) relatorio(indexar());

module.exports = { indexar, CAMPI };
