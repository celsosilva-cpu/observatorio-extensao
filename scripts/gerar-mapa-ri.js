#!/usr/bin/env node
/**
 * Gera site/observatorio/mapa-ri.js: contornos REAIS das 12 Regiões de Integração
 * do Pará, a partir dos dados oficiais do IBGE.
 *
 * Pipeline:
 *   1. IBGE localidades  -> 144 municípios do PA (id + nome)
 *   2. IBGE malhas v3    -> TopoJSON do PA por município (codarea + arcs)
 *   3. join município->RI via site/observatorio/regioes.js (nome normalizado)
 *   4. topojson.merge dissolve os municípios de cada RI num contorno único
 *   5. projeção equiretangular (correção de cosseno) lon/lat -> SVG, Y invertido
 *   6. centroide de cada municipio (maior anel externo, formula do laco) na MESMA projecao
 *   7. grava { viewBox, paths:{ "<RI>": "M..Z" }, centroides:{ "<MUNICIPIO>": [x, y] } }
 *
 * Rode quando quiser regenerar o desenho: `node scripts/gerar-mapa-ri.js`.
 * O site consome o arquivo pronto; NÃO depende do IBGE em runtime.
 */
const https = require('https');
const fs = require('fs');
const path = require('path');
const topojson = require('topojson-client');
const { MUN_RI } = require('../site/observatorio/regioes.js');

const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'mapa-ri.js');
const UF_PARA = 15;
const LARGURA_ALVO = 1000; // px da maior dimensão no viewBox

function get(url) {
  return new Promise((res, rej) => {
    https.get(url, r => {
      let d = '';
      r.on('data', c => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}

const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/[''`´]/g, "'").replace(/\s+/g, ' ').trim();

async function gerar() {
  // 1) municípios (id + nome) -> mapa codarea -> RI
  const muni = JSON.parse(await get(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${UF_PARA}/municipios`));
  const nossa = {}, chaveNome = {};
  Object.keys(MUN_RI).forEach(k => { nossa[norm(k)] = MUN_RI[k]; chaveNome[norm(k)] = k; });
  const codRI = {}, codNome = {};
  const semRI = [];
  muni.forEach(m => {
    const ri = nossa[norm(m.nome)];
    if (ri) { codRI[String(m.id)] = ri; codNome[String(m.id)] = chaveNome[norm(m.nome)]; }
    else semRI.push(m.nome);
  });
  if (semRI.length) throw new Error(`Municípios sem RI: ${semRI.join(', ')}`);

  // 2) malha TopoJSON do PA por município
  const topo = JSON.parse(await get(
    `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${UF_PARA}` +
    `?formato=application/json&intrarregiao=municipio`));
  const obj = Object.values(topo.objects)[0];

  // 3) agrupa geometrias por RI
  const grupos = {};
  obj.geometries.forEach(g => {
    const ri = codRI[g.properties.codarea];
    if (!ri) return;
    (grupos[ri] = grupos[ri] || []).push(g);
  });
  const nomesRI = Object.keys(grupos);
  if (nomesRI.length !== 12) throw new Error(`Esperava 12 RIs, achei ${nomesRI.length}`);

  // 4) merge (dissolve municípios -> contorno único) em lon/lat
  const mergedPorRI = {};
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  nomesRI.forEach(ri => {
    const geo = topojson.merge(topo, grupos[ri]); // MultiPolygon lon/lat
    mergedPorRI[ri] = geo;
    geo.coordinates.forEach(poly => poly.forEach(ring => ring.forEach(([lon, lat]) => {
      if (lon < minLon) minLon = lon; if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
    })));
  });

  // 5) projeção equiretangular preservando proporção real
  const meanLat = (minLat + maxLat) / 2;
  const k = Math.cos(meanLat * Math.PI / 180); // compressão da longitude
  const wProj = (maxLon - minLon) * k;
  const hProj = (maxLat - minLat);
  const S = LARGURA_ALVO / Math.max(wProj, hProj);
  const W = Math.round(wProj * S);
  const H = Math.round(hProj * S);
  // coordenadas inteiras: resolução de 1px (suficiente no tamanho exibido) e
  // arquivo enxuto. Costuras sub-pixel ficam escondidas sob o traço branco de 2.4px.
  const px = lon => Math.round(((lon - minLon) * k) * S);
  const py = lat => Math.round(((maxLat - lat)) * S); // norte para cima

  // 5b) centroide de cada municipio (bolhas da pagina Territorializacao): centroide do
  // maior anel externo pela formula do laco (shoelace), em coordenadas projetadas SEM
  // arredondar - so o resultado vira inteiro. Mesma projecao dos contornos -> a bolha cai
  // exatamente dentro da sua RI.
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
  const centroides = {};
  obj.geometries.forEach(g => {
    const nome = codNome[g.properties.codarea];
    if (!nome) return;
    const geo = topojson.feature(topo, g).geometry;
    const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
    let melhor = null;
    polys.forEach(poly => {
      const c = centroideAnel(poly[0]);
      if (c && (!melhor || c.area > melhor.area)) melhor = c;
    });
    if (melhor) centroides[nome] = [Math.round(melhor.x), Math.round(melhor.y)];
  });
  const esperados = Object.keys(MUN_RI).length;
  if (Object.keys(centroides).length !== esperados) {
    throw new Error(`Centroides: esperava ${esperados} municipios, achei ${Object.keys(centroides).length}`);
  }

  // remove pontos coincidentes/quase-coincidentes (após projeção) p/ enxugar o arquivo
  const EPS = 2;
  function ringToPath(ring) {
    let out = '', lastX = null, lastY = null, started = false;
    ring.forEach(([lon, lat]) => {
      const x = px(lon), y = py(lat);
      if (started && Math.abs(x - lastX) < EPS && Math.abs(y - lastY) < EPS) return;
      out += (started ? 'L' : 'M') + x + ' ' + y + ' ';
      lastX = x; lastY = y; started = true;
    });
    return out.trim() + ' Z';
  }

  const paths = {};
  nomesRI.forEach(ri => {
    const d = mergedPorRI[ri].coordinates
      .map(poly => poly.map(ringToPath).join(' '))
      .join(' ');
    paths[ri] = d;
  });

  const body = '// GERADO por scripts/gerar-mapa-ri.js a partir do IBGE (malhas municipais\n'
    + '// do Pará dissolvidas nas 12 Regiões de Integração + centroide de cada municipio). NÃO editar à mão.\n'
    + 'const MAPA_RI = ' + JSON.stringify({ viewBox: `0 0 ${W} ${H}`, paths, centroides }, null, 0) + ';\n'
    + "if (typeof module !== 'undefined') module.exports = { MAPA_RI };\n";
  fs.writeFileSync(SAIDA, body, 'utf8');

  const bytes = Buffer.byteLength(body, 'utf8');
  return { viewBox: `0 0 ${W} ${H}`, ris: nomesRI.length, municipios: Object.keys(centroides).length, kb: (bytes / 1024).toFixed(1), saida: SAIDA };
}

module.exports = { gerar };

if (require.main === module) {
  gerar()
    .then(r => {
      console.log(`mapa-ri.js: ${r.ris} RIs | ${r.municipios} centroides | viewBox ${r.viewBox} | ${r.kb} KB`);
      console.log(`Gravado em ${r.saida}`);
    })
    .catch(e => { console.error('ERRO:', e.message); process.exit(1); });
}
