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

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'capas');
const INDICE = path.join(PASTA, 'indice.json');
const PASTA_CAMPUS = path.join(PASTA, 'campus');
const EXTENSOES = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const SLUGS = new Set(FAMILIAS.map((f) => f[0]));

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

function indexar() {
  if (!fs.existsSync(PASTA)) {
    console.error(`Pasta não encontrada: ${PASTA}`);
    process.exit(1);
  }

  const familias = {};
  const desconhecidos = [];
  let bytes = 0;

  const { campi, bytes: bytesCampus } = indexarCampi(desconhecidos);
  bytes += bytesCampus;

  for (const arquivo of fs.readdirSync(PASTA).sort()) {
    const ext = path.extname(arquivo).toLowerCase();
    if (!EXTENSOES.has(ext)) continue;

    const base = path.basename(arquivo, ext);
    const m = /^(.+)-(\d+)$/.exec(base);
    const slug = m && m[1];

    if (!slug || !SLUGS.has(slug)) {
      desconhecidos.push(arquivo);
      continue;
    }

    (familias[slug] = familias[slug] || []).push(arquivo);
    bytes += fs.statSync(path.join(PASTA, arquivo)).size;
  }

  const indice = {
    geradoEm: new Date().toISOString().slice(0, 10),
    totalArquivos: Object.values(familias).reduce((s, l) => s + l.length, 0),
    familias,
    campi,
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
