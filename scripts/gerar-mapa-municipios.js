#!/usr/bin/env node
/**
 * Gera site/observatorio/mapa-municipios.js: o contorno de cada um dos 144
 * municípios do Pará, na MESMA projeção do mapa das Regiões de Integração.
 *
 * POR QUE UM SEGUNDO ARQUIVO, E NÃO UMA CHAVE A MAIS NO PRIMEIRO
 * O mapa-ri.js tem 12 contornos dissolvidos e pesa 57 KB. A malha municipal
 * tem 144 contornos e cada divisa aparece duas vezes (uma por município
 * vizinho), então ela pesa várias vezes mais. Três páginas carregam o mapa das
 * RIs; só uma precisa do detalhe por município. Separados, quem não precisa
 * não paga.
 *
 * A PROJEÇÃO PRECISA SER A MESMA, AO PIXEL
 * Os dois desenhos se sobrepõem na mesma tela e as bolinhas dos polos usam os
 * centroides do mapa-ri.js. Se as projeções divergirem um fio, a bolinha cai
 * fora do município dela. Por isso o script faz DUAS conferências antes de
 * gravar: o viewBox tem de bater com o do mapa-ri.js, e o centroide
 * recalculado de cada um dos 144 municípios tem de bater com o que já está
 * lá. Qualquer diferença aborta a geração.
 *
 * Pipeline (o mesmo do gerar-mapa-ri.js, sem a etapa de dissolver):
 *   1. IBGE localidades -> 144 municípios do PA (id + nome)
 *   2. IBGE malhas v3   -> TopoJSON do PA por município
 *   3. bbox sobre TODOS os anéis -> projeção equiretangular com correção de
 *      cosseno, Y invertido, mesma LARGURA_ALVO
 *   4. grava { viewBox, paths: { "<MUNICIPIO>": "M..Z" } }
 *
 * Rode quando quiser regenerar: `node scripts/gerar-mapa-municipios.js`.
 * O site consome o arquivo pronto; NÃO depende do IBGE em runtime.
 */
const https = require('https');
const fs = require('fs');
const path = require('path');
const topojson = require('topojson-client');
const { MUN_RI } = require('../site/observatorio/regioes.js');
const { MAPA_RI } = require('../site/observatorio/mapa-ri.js');

const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'mapa-municipios.js');
const UF_PARA = 15;
const LARGURA_ALVO = 1000; // o mesmo do gerar-mapa-ri.js — não mexer sem regerar os dois

function get(url) {
  return new Promise((res, rej) => {
    https.get(url, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();

async function gerar() {
  // 1) municípios (id + nome), com o nome na grafia que o projeto já usa
  const muni = JSON.parse(await get(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${UF_PARA}/municipios`));
  const chaveNome = {};
  Object.keys(MUN_RI).forEach((k) => { chaveNome[norm(k)] = k; });
  const codNome = {};
  const desconhecidos = [];
  muni.forEach((m) => {
    const nome = chaveNome[norm(m.nome)];
    if (nome) codNome[String(m.id)] = nome;
    else desconhecidos.push(m.nome);
  });
  if (desconhecidos.length) throw new Error(`Municípios fora de regioes.js: ${desconhecidos.join(', ')}`);

  // 2) malha por município
  const topo = JSON.parse(await get(
    `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${UF_PARA}`
    + `?formato=application/json&intrarregiao=municipio`));
  const obj = Object.values(topo.objects)[0];

  // 3) bbox sobre todos os anéis de todos os municípios. Os extremos do estado
  //    estão na borda externa, que sobrevive ao dissolve — por isso esta caixa
  //    é a mesma que o gerador das RIs obteve a partir da união.
  const feicoes = {};
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  obj.geometries.forEach((g) => {
    const nome = codNome[g.properties.codarea];
    if (!nome) return;
    const geo = topojson.feature(topo, g).geometry;
    feicoes[nome] = geo;
    const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
    polys.forEach((poly) => poly.forEach((ring) => ring.forEach(([lon, lat]) => {
      if (lon < minLon) minLon = lon; if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
    })));
  });

  const meanLat = (minLat + maxLat) / 2;
  const k = Math.cos(meanLat * Math.PI / 180);
  const S = LARGURA_ALVO / Math.max((maxLon - minLon) * k, (maxLat - minLat));
  const W = Math.round((maxLon - minLon) * k * S);
  const H = Math.round((maxLat - minLat) * S);
  const viewBox = `0 0 ${W} ${H}`;
  if (viewBox !== MAPA_RI.viewBox) {
    throw new Error(`viewBox divergiu do mapa-ri.js: "${viewBox}" vs "${MAPA_RI.viewBox}". `
      + 'Os dois desenhos precisam da MESMA projeção — regere os dois.');
  }

  // 4) conferência forte: o centroide recalculado tem de bater com o que o
  //    mapa-ri.js já guarda, município por município. Se bater nos 144, as duas
  //    projeções são a mesma e as bolinhas caem no lugar certo nos dois modos.
  function centroideAnel(ring) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const x0 = (ring[i][0] - minLon) * k * S, y0 = (maxLat - ring[i][1]) * S;
      const x1 = (ring[i + 1][0] - minLon) * k * S, y1 = (maxLat - ring[i + 1][1]) * S;
      const f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    if (!a) return null;
    return { area: Math.abs(a / 2), x: cx / (3 * a), y: cy / (3 * a) };
  }
  const divergentes = [];
  Object.keys(feicoes).forEach((nome) => {
    const geo = feicoes[nome];
    const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
    let melhor = null;
    polys.forEach((poly) => { const c = centroideAnel(poly[0]); if (c && (!melhor || c.area > melhor.area)) melhor = c; });
    if (!melhor) return;
    const esperado = MAPA_RI.centroides[nome];
    if (!esperado) { divergentes.push(`${nome}: sem centroide no mapa-ri.js`); return; }
    const dx = Math.abs(Math.round(melhor.x) - esperado[0]);
    const dy = Math.abs(Math.round(melhor.y) - esperado[1]);
    if (dx > 1 || dy > 1) divergentes.push(`${nome}: (${Math.round(melhor.x)},${Math.round(melhor.y)}) vs (${esperado[0]},${esperado[1]})`);
  });
  if (divergentes.length) {
    throw new Error(`Centroides divergiram em ${divergentes.length} município(s): ${divergentes.slice(0, 5).join(' · ')}`);
  }

  // 5) os contornos. Mesma tolerância de 2px do outro gerador: a costura
  //    sub-pixel some sob o traço branco da divisa.
  const EPS = 2;
  const px = (lon) => Math.round(((lon - minLon) * k) * S);
  const py = (lat) => Math.round((maxLat - lat) * S);
  function anelParaPath(ring) {
    let out = '', ux = null, uy = null, comecou = false;
    ring.forEach(([lon, lat]) => {
      const x = px(lon), y = py(lat);
      if (comecou && Math.abs(x - ux) < EPS && Math.abs(y - uy) < EPS) return;
      out += (comecou ? 'L' : 'M') + x + ' ' + y + ' ';
      ux = x; uy = y; comecou = true;
    });
    return out.trim() + ' Z';
  }

  const paths = {};
  Object.keys(feicoes).sort().forEach((nome) => {
    const geo = feicoes[nome];
    const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
    paths[nome] = polys.map((poly) => poly.map(anelParaPath).join(' ')).join(' ');
  });
  const esperados = Object.keys(MUN_RI).length;
  if (Object.keys(paths).length !== esperados) {
    throw new Error(`Esperava ${esperados} municípios, gerei ${Object.keys(paths).length}`);
  }

  const corpo = '// GERADO por scripts/gerar-mapa-municipios.js a partir do IBGE (malhas\n'
    + '// municipais do Pará, uma por município). Mesma projeção do mapa-ri.js —\n'
    + '// conferida no gerador pelo viewBox e pelos 144 centroides. NÃO editar à mão.\n'
    + 'const MAPA_MUNICIPIOS = ' + JSON.stringify({ viewBox, paths }, null, 0) + ';\n'
    + "if (typeof module !== 'undefined') module.exports = { MAPA_MUNICIPIOS };\n";
  fs.writeFileSync(SAIDA, corpo, 'utf8');

  return { viewBox, municipios: Object.keys(paths).length, kb: (Buffer.byteLength(corpo, 'utf8') / 1024).toFixed(1), saida: SAIDA };
}

module.exports = { gerar };

if (require.main === module) {
  gerar()
    .then((r) => {
      console.log(`mapa-municipios.js: ${r.municipios} municípios | viewBox ${r.viewBox} | ${r.kb} KB`);
      console.log(`Gravado em ${r.saida}`);
    })
    .catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
}
