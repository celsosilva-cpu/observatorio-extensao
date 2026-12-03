#!/usr/bin/env node
// Copia e encolhe o retrato de quem coordena as ações da agenda.
//
//     node scripts/baixar-retratos.js              baixa o que falta
//     node scripts/baixar-retratos.js --limite=5   só os cinco primeiros
//     node scripts/baixar-retratos.js --conferir   não baixa nada, só conta
//
// POR QUE COPIAR, EM VEZ DE APONTAR PARA O SIGAA
// O retrato que o SIGAA serve tem 500x625 e cerca de 700 KB — e o SIGAA não
// manda o navegador guardar nada em cache. Num feed de celular, cada cartão
// cobraria 700 KB do pacote de dados de quem está olhando. Aqui ele é copiado
// uma vez e encolhido para uns 20 KB (src/agenda/foto-png.js), e é essa cópia
// pequena que o site serve.
//
// ESTE SCRIPT NÃO RODA SOZINHO, e o que ele grava NÃO É PUBLICADO.
// No Observatório, rosto só vai ao ar com a CONCORDÂNCIA da pessoa — a lista de
// quem concordou está em site/observatorio/fotos-coordenacao.js, e é dela que o
// feed tira as fotos hoje. O SIGAA serve o retrato de perfil de todo mundo numa
// página aberta, mas estar lá não é concordar em ilustrar um feed: quem decide
// se esses retratos podem ser republicados é a PROEX.
//
// Enquanto a decisão não vem, isto fica pronto e parado: não está na fila de
// geradores da publicação, e a lista do que pode ser gravado no repositório
// (src/publicacao/index.js) só aceita arquivos .json. Ver §6.4 de
// docs/feed-explore-extensao.md.
//
// SE A RESPOSTA FOR SIM, só a coordenação entra — nunca estudante nem quem só
// integra a equipe (src/agenda/retrato.js explica quem é quem).
//
// O ARQUIVO é site/observatorio/retratos/<idFoto>.png. O nome é o número que o
// SIGAA dá à foto, que é o mesmo em todas as ações daquela pessoa: quem
// coordena dez ações é baixado uma vez só.
//
// NÃO APAGA NADA. Se uma ação sai da agenda, o retrato de quem a coordenou fica
// no site até alguém tirar à mão. O script diz quantos estão nessa situação.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { retratoDaAcao } = require('../src/agenda/retrato');
const { encolher } = require('../src/agenda/foto-png');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'retratos');
const PASSO = 1000;
const PAUSA_MS = 400;          // mesma cadência do robô da agenda
const LARGURA_ALVO = 80;       // dá 83 x 104 — nítido no círculo do cartão
const TAMANHO_MAXIMO = 8 * 1024 * 1024;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function lerAgenda(cliente) {
  const tudo = [];
  for (let de = 0; ; de += PASSO) {
    const { data, error } = await cliente.from('agenda_publica')
      .select('sigaa_id, responsavel, equipe, saiu_do_ar_em, detalhe_em').range(de, de + PASSO - 1);
    if (error) throw new Error(`agenda_publica: ${error.message}`);
    tudo.push(...data);
    if (data.length < PASSO) return tudo;
  }
}

// Os retratos que o feed precisa, um por pessoa.
function retratosNecessarios(agenda) {
  const porId = new Map();
  for (const a of agenda) {
    if (a.saiu_do_ar_em || !a.detalhe_em) continue;
    const r = retratoDaAcao({ equipe: a.equipe, responsavel: a.responsavel });
    if (r && !porId.has(r.id)) porId.set(r.id, r);
  }
  return [...porId.values()];
}

async function baixarUm(retrato, buscar) {
  const resposta = await buscar(retrato.de, {
    headers: { 'User-Agent': 'Observatorio-Extensao-UFRA/1.0' },
    signal: AbortSignal.timeout(30000),
  });
  if (!resposta.ok) throw new Error(`o SIGAA respondeu ${resposta.status}`);
  const bruto = Buffer.from(await resposta.arrayBuffer());
  if (!bruto.length) throw new Error('veio vazio');
  if (bruto.length > TAMANHO_MAXIMO) throw new Error(`veio com ${(bruto.length / 1024 / 1024).toFixed(1)} MB, grande demais`);
  // encolher() recusa qualquer coisa que não seja o PNG que o SIGAA serve —
  // inclusive uma página de erro disfarçada de imagem.
  return encolher(bruto, { larguraAlvo: LARGURA_ALVO });
}

async function baixar({ limite = Infinity, conferir = false, buscar = fetch, pausaMs = PAUSA_MS, log = console } = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error('faltam SUPABASE_URL e SUPABASE_KEY no .env');

  const agenda = await lerAgenda(createClient(url, key));
  const precisa = retratosNecessarios(agenda);
  let jaTem;
  try { jaTem = new Set(fs.readdirSync(PASTA).filter((f) => f.endsWith('.png'))); }
  catch (_) { jaTem = new Set(); }   // a pasta só nasce quando alguém baixa de verdade
  const faltam = precisa.filter((r) => !jaTem.has(`${r.id}.png`));
  const sobrando = [...jaTem].filter((f) => !precisa.some((r) => `${r.id}.png` === f));

  const resumo = { naAgenda: precisa.length, jaTinha: precisa.length - faltam.length, faltavam: faltam.length, baixados: 0, bytes: 0, erros: [], sobrando: sobrando.length };
  if (conferir) return resumo;

  fs.mkdirSync(PASTA, { recursive: true });
  for (const r of faltam.slice(0, limite)) {
    try {
      const { png, largura, altura } = await baixarUm(r, buscar);
      fs.writeFileSync(path.join(PASTA, `${r.id}.png`), png);
      resumo.baixados++;
      resumo.bytes += png.length;
      log.log(`  ${r.id}.png  ${largura}x${altura}  ${(png.length / 1024).toFixed(0)} KB`);
    } catch (e) {
      // Um retrato que não abre não para a fila: a pessoa fica com as iniciais.
      resumo.erros.push(`${r.id}: ${e.message}`);
    }
    await dormir(pausaMs);
  }
  return resumo;
}

if (require.main === module) {
  const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').split('=')[1];
  const limite = Number(arg('limite')) || Infinity;
  const conferir = process.argv.includes('--conferir');

  baixar({ limite, conferir }).then((r) => {
    console.log(`retratos: ${r.naAgenda} pessoas coordenam ações da agenda`);
    console.log(`  já estavam no site: ${r.jaTinha}`);
    console.log(`  faltavam: ${r.faltavam}${conferir ? ' (só conferindo, nada foi baixado)' : ''}`);
    if (!conferir) console.log(`  baixados agora: ${r.baixados} (${(r.bytes / 1024 / 1024).toFixed(1)} MB no site)`);
    if (r.sobrando) console.log(`  no site sem ação na agenda: ${r.sobrando} (ninguém apaga automaticamente)`);
    if (r.erros.length) {
      console.log(`  não abriram: ${r.erros.length}`);
      for (const e of r.erros.slice(0, 10)) console.log(`    ${e}`);
    }
  }).catch((e) => {
    console.error('falhou:', e.message);
    process.exit(1);
  });
}

module.exports = { baixar, retratosNecessarios, baixarUm, LARGURA_ALVO };
