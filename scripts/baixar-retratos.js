#!/usr/bin/env node
// Copia e encolhe o retrato de quem faz as ações da agenda: a coordenação e
// o resto da equipe.
//
//     node scripts/baixar-retratos.js              baixa o que falta (a equipe,
//                                                  no máximo 200 por rodada)
//     node scripts/baixar-retratos.js --tudo       baixa a equipe inteira de uma vez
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
// QUEM ENTRA: a COORDENAÇÃO (autorizada pela PROEX em 03/12/2026) e, desde
// 06/12/2026, toda a equipe com foto no SIGAA — autorização escrita da PROEX
// informada pelo Celso (src/agenda/retrato.js). A coordenação ganha o retrato
// maior (83x104); o resto, um menor (50x62), porque aparece num círculo
// pequeno e são milhares: menor, a equipe inteira cabe em poucas dezenas de
// MB. As fotos escolhidas à mão (site/observatorio/fotos-coordenacao.js)
// ganham desta aqui.
//
// AOS POUCOS. Na fila da publicação, a equipe entra no máximo 200 por rodada
// (com a pausa de 400 ms, uns 5 minutos), para a publicação não ficar presa
// horas e o SIGAA não levar uma enxurrada. A primeira carga, grande, roda à
// mão com --tudo.
//
// Este script roda na fila de geradores da publicação, antes do feed: assim o
// feed só aponta para rosto que já está gravado.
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
const { retratosDaEquipe } = require('../src/agenda/retrato');
const { encolher } = require('../src/agenda/foto-png');

const PASTA = path.join(__dirname, '..', 'site', 'observatorio', 'retratos');
const PASSO = 1000;
const PAUSA_MS = 400;          // mesma cadência do robô da agenda
const LARGURA_ALVO = 80;       // dá 83 x 104 — nítido no círculo de quem coordena
const LARGURA_EQUIPE = 48;     // dá 50 x 62 — o círculo pequeno da equipe
const EQUIPE_POR_RODADA = 200;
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

// Os retratos que o feed precisa, um por pessoa. Quem coordena QUALQUER ação
// fica marcado e ganha o retrato maior, mesmo que em outras só integre a equipe.
function retratosNecessarios(agenda) {
  const porId = new Map();
  for (const a of agenda) {
    if (a.saiu_do_ar_em || !a.detalhe_em) continue;
    for (const r of retratosDaEquipe({ equipe: a.equipe, responsavel: a.responsavel })) {
      const ja = porId.get(r.id);
      if (!ja) porId.set(r.id, { ...r });
      else if (r.coordena) ja.coordena = true;
    }
  }
  // Coordenação primeiro: é ela que aparece grande no cartão.
  return [...porId.values()].sort((x, y) => Number(y.coordena) - Number(x.coordena));
}

// A largura de um PNG já gravado, lida do cabeçalho (bytes 16 a 19).
function larguraDoPng(arquivo) {
  try {
    const fd = fs.openSync(arquivo, 'r');
    const b = Buffer.alloc(24);
    fs.readSync(fd, b, 0, 24, 0);
    fs.closeSync(fd);
    return b.readUInt32BE(16);
  } catch (_) { return 0; }
}

async function baixarUm(retrato, buscar, larguraAlvo = LARGURA_ALVO) {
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
  return encolher(bruto, { larguraAlvo });
}

async function baixar({ limite = Infinity, conferir = false, tudo = false, buscar = fetch, pausaMs = PAUSA_MS, log = console } = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error('faltam SUPABASE_URL e SUPABASE_KEY no .env');

  const agenda = await lerAgenda(createClient(url, key));
  const precisa = retratosNecessarios(agenda);
  let jaTem;
  try { jaTem = new Set(fs.readdirSync(PASTA).filter((f) => f.endsWith('.png'))); }
  catch (_) { jaTem = new Set(); }   // a pasta só nasce quando alguém baixa de verdade
  // Falta quem não tem arquivo — e quem passou a coordenar mas só tem o
  // retrato pequeno de equipe gravado: esse é refeito no tamanho maior.
  const pequeno = (r) => r.coordena && jaTem.has(`${r.id}.png`)
    && larguraDoPng(path.join(PASTA, `${r.id}.png`)) < LARGURA_ALVO * 0.8;
  const faltamTodos = precisa.filter((r) => !jaTem.has(`${r.id}.png`) || pequeno(r));
  const chefes = faltamTodos.filter((r) => r.coordena);
  const equipe = faltamTodos.filter((r) => !r.coordena);
  const faltam = chefes.concat(tudo ? equipe : equipe.slice(0, EQUIPE_POR_RODADA));
  const sobrando = [...jaTem].filter((f) => !precisa.some((r) => `${r.id}.png` === f));

  const resumo = { naAgenda: precisa.length, coordenam: precisa.filter((r) => r.coordena).length, jaTinha: precisa.length - faltamTodos.length, faltavam: faltamTodos.length, ficamParaDepois: faltamTodos.length - faltam.length, baixados: 0, bytes: 0, erros: [], sobrando: sobrando.length };
  if (conferir) return resumo;

  fs.mkdirSync(PASTA, { recursive: true });
  for (const r of faltam.slice(0, limite)) {
    try {
      const { png, largura, altura } = await baixarUm(r, buscar, r.coordena ? LARGURA_ALVO : LARGURA_EQUIPE);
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
  const tudo = process.argv.includes('--tudo');

  baixar({ limite, conferir, tudo }).then((r) => {
    console.log(`retratos: ${r.naAgenda} pessoas com foto nas equipes da agenda (${r.coordenam} coordenam)`);
    console.log(`  já estavam no site: ${r.jaTinha}`);
    console.log(`  faltavam: ${r.faltavam}${conferir ? ' (só conferindo, nada foi baixado)' : ''}`);
    if (!conferir) console.log(`  baixados agora: ${r.baixados} (${(r.bytes / 1024 / 1024).toFixed(1)} MB no site)`);
    if (r.ficamParaDepois && !conferir) console.log(`  ficam para as próximas rodadas: ${r.ficamParaDepois}`);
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

module.exports = { baixar, retratosNecessarios, baixarUm, larguraDoPng, LARGURA_ALVO, LARGURA_EQUIPE, EQUIPE_POR_RODADA };
