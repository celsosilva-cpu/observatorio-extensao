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
// O índice é só a lista do que existe. Quem escolhe a capa de cada ação é o
// feed, pela família do título — e, quando a família não tem imagem, cai para a
// capa desenhada por código.

const fs = require('fs');
const path = require('path');
const { FAMILIAS, rotuloDaFamilia } = require('../src/historico/familias-capa');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'capas');
const INDICE = path.join(PASTA, 'indice.json');
const EXTENSOES = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const SLUGS = new Set(FAMILIAS.map((f) => f[0]));

function indexar() {
  if (!fs.existsSync(PASTA)) {
    console.error(`Pasta não encontrada: ${PASTA}`);
    process.exit(1);
  }

  const familias = {};
  const desconhecidos = [];
  let bytes = 0;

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

  if (indice.desconhecidos.length) {
    console.log(`\nNOME NÃO RECONHECIDO (${indice.desconhecidos.length}) — estes ficam de fora do feed:`);
    for (const a of indice.desconhecidos) console.log(`  ${a}`);
    console.log('\nO nome tem que ser <familia>-<numero>.<extensao>, com a família');
    console.log('igual a um slug de src/historico/familias-capa.js.');
  }
}

if (require.main === module) relatorio(indexar());

module.exports = { indexar };
