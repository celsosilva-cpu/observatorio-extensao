#!/usr/bin/env node
// A oficina das CAPAS PRÓPRIAS: uma imagem feita para uma ação só.
//
//     node scripts/gerar-capas-proprias.js --listar     o que geraria, sem gastar nada
//     node scripts/gerar-capas-proprias.js --limite=3   gera três e para
//     node scripts/gerar-capas-proprias.js --sid=5846   só esta (refaz, se já existir)
//
// As direções estão em src/historico/capas-proprias.js, escritas à mão a partir
// do título. Cada imagem vai para site/observatorio/capas/acao/<sid>.webp, e o
// que foi pedido fica anotado em capas/acao/banco.json — para saber, daqui a
// um ano, por que a capa do queijo tem um gel de eletroforese.
//
// CUSTA DINHEIRO (uns US$ 0,05 por imagem). Imagem que já existe não é refeita,
// a não ser com --sid. A chave vive em CAPAS_API_KEY, no .env.
//
// DEPOIS DE GERAR, rode `node scripts/indexar-capas.js`.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { DIRECOES, promptDaCapaPropria } = require('../src/historico/capas-proprias');
const { pedirImagem } = require('./gerar-capas');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'capas', 'acao');
const URL_PADRAO = 'https://api.openai.com/v1/images/generations';
const MODELO_PADRAO = 'gpt-image-2.6-sunburst';

function lerBanco(pasta) {
  try { return JSON.parse(fs.readFileSync(path.join(pasta, 'banco.json'), 'utf8')); }
  catch (_) { return { imagens: {} }; }
}

function jaExiste(pasta, sid) {
  return ['.webp', '.png', '.jpg'].some((e) => fs.existsSync(path.join(pasta, sid + e)));
}

// A fila: as ações com direção escrita que ainda não têm imagem.
function montarFila({ pasta = PASTA, sid = null, direcoes = DIRECOES } = {}) {
  if (sid) {
    if (!direcoes[sid]) throw new Error(`ação sem direção de capa: ${sid}`);
    return [String(sid)];
  }
  return Object.keys(direcoes).filter((s) => !jaExiste(pasta, s));
}

async function gerar({
  pasta = PASTA, sid = null, limite = Infinity, listar = false,
  chave = process.env.CAPAS_API_KEY, url = process.env.CAPAS_API_URL || URL_PADRAO,
  modelo = process.env.CAPAS_MODELO || MODELO_PADRAO, buscar = fetch, log = console,
  agora = () => new Date(),
} = {}) {
  const fila = montarFila({ pasta, sid }).slice(0, limite);
  if (listar) return { fila: fila.map((s) => `${s}  ← ${DIRECOES[s].titulo}`), geradas: 0, erros: [] };
  if (!chave) throw new Error('falta CAPAS_API_KEY no ambiente (e ela não entra no repositório)');
  fs.mkdirSync(pasta, { recursive: true });
  const banco = lerBanco(pasta);
  const r = { fila, geradas: 0, erros: [] };
  for (const s of fila) {
    try {
      const prompt = promptDaCapaPropria(s);
      const { bytes, extensao } = await pedirImagem({ prompt, chave, url, modelo, buscar });
      const arquivo = s + extensao;
      fs.writeFileSync(path.join(pasta, arquivo), bytes);
      const d = DIRECOES[s];
      banco.imagens[arquivo] = {
        sid: s, titulo: d.titulo, universo: d.universo, tratamento: d.tratamento,
        em: agora().toISOString().slice(0, 10),
      };
      fs.writeFileSync(path.join(pasta, 'banco.json'), JSON.stringify(banco, null, 1) + '\n');
      r.geradas++;
      log.log(`  ${arquivo}  ${(bytes.length / 1024).toFixed(0)} KB  ← ${d.titulo.slice(0, 70)}`);
    } catch (e) {
      r.erros.push(`${s}: ${e.message}`);
      log.log(`  ${s}: ${e.message}`);
    }
  }
  return r;
}

if (require.main === module) {
  const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').split('=')[1];
  gerar({
    sid: arg('sid') || null,
    limite: Number(arg('limite')) || Infinity,
    listar: process.argv.includes('--listar'),
  }).then((r) => {
    if (r.fila.length && typeof r.fila[0] === 'string' && r.fila[0].includes('←')) {
      console.log(`na fila: ${r.fila.length} (só listando, nada foi gerado nem cobrado)`);
      for (const l of r.fila) console.log(`  ${l}`);
      return;
    }
    console.log(`geradas: ${r.geradas} de ${r.fila.length}`);
    if (r.erros.length) console.log(`falharam: ${r.erros.length}`);
    if (r.geradas) console.log('agora rode: node scripts/indexar-capas.js');
  }).catch((e) => { console.error('falhou:', e.message); process.exit(1); });
}

module.exports = { gerar, montarFila };
