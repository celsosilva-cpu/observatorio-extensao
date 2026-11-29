#!/usr/bin/env node
/**
 * Leva para o bi_acoes — e, por consequência, para o dados.json — as ações de
 * uma modalidade que JÁ está detalhada mas ficava fora da publicação.
 *
 *   TIPOS="PROGRAMA,PROJETO" node scripts/publicar-modalidade.js
 *   TIPOS="PROGRAMA,PROJETO" DRY=1 node scripts/publicar-modalidade.js   # só conta
 *
 * Por que existe: `bi-transform.executar()` reprocessa TODAS as ações
 * detalhadas (~3.100) para alcançar as poucas centenas que faltam, e cada uma
 * custa um upsert mais a reescrita dos auxiliares de ODS e municípios. Este
 * script faz o mesmo trabalho só nas modalidades pedidas — mesma função
 * `transformar`, mesmo upsert, nenhuma regra paralela.
 *
 * É de uso pontual: depois que a modalidade sai da trava de escopo, o
 * orquestrador passa a incluí-la sozinho na sincronização seguinte. Serve de
 * novo quando a coleta de PRESTAÇÃO DE SERVIÇOS fechar.
 *
 * Recusa publicar o que a trava ainda barra (escopo-publicavel.js): a decisão
 * de escopo mora lá, e este script não pode furá-la.
 *
 * Depois de rodar: node scripts/gerar-dados-observatorio.js
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { transformar } = require('../src/historico/bi-transform');
const { foraDoEscopoPublico } = require('../src/historico/escopo-publicavel');
const storage = require('../src/historico/storage');

const TIPOS = (process.env.TIPOS || '').split(',').map((s) => s.trim()).filter(Boolean);
const DRY = process.env.DRY === '1';

function log(msg) {
  console.log(`[PUBLICAR ${new Date().toISOString().slice(11, 19)}] ${msg}`);
}

async function buscarDetalhadasPorTipo(client, tipos) {
  // Pagina em lotes de 1000 — o Supabase limita cada select.
  const passo = 1000;
  const todas = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await client
      .from('acoes_historicas')
      .select('*')
      .in('tipo', tipos)
      .eq('detalhes_coletados', true)
      .range(de, de + passo - 1);
    if (error) throw new Error(`buscarDetalhadasPorTipo: ${error.message}`);
    todas.push(...(data || []));
    if (!data || data.length < passo) break;
  }
  return todas;
}

async function main() {
  if (!TIPOS.length) {
    console.error('Informe as modalidades. Ex.: TIPOS="PROGRAMA,PROJETO" node scripts/publicar-modalidade.js');
    process.exit(1);
  }

  const barrados = TIPOS.filter((t) => foraDoEscopoPublico(t));
  if (barrados.length) {
    console.error(`Fora do escopo publicável: ${barrados.join(', ')}.`);
    console.error('Ajuste src/historico/escopo-publicavel.js antes — a decisão de escopo mora lá.');
    process.exit(1);
  }

  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
  log(`Buscando ações detalhadas de: ${TIPOS.join(', ')}`);
  const acoes = await buscarDetalhadasPorTipo(client, TIPOS);
  log(`${acoes.length} ações detalhadas encontradas`);

  const porTipo = {};
  acoes.forEach((a) => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
  Object.keys(porTipo).sort().forEach((t) => log(`  ${t}: ${porTipo[t]}`));

  if (DRY) { log('DRY=1 — nada foi gravado.'); return; }

  let ok = 0, erros = 0;
  for (const acao of acoes) {
    try {
      const row = transformar(acao);
      await storage.upsertBiAcao(row);
      const d = acao.detalhes || {};
      const municipios = Array.isArray(d.municipios) ? d.municipios : [];
      await storage.salvarBiAcoesAuxiliares(row.codigo, row.ods || [], municipios);
      ok++;
      if (ok % 50 === 0) log(`  ${ok}/${acoes.length} publicadas...`);
    } catch (err) {
      log(`  ERRO em ${acao.codigo}: ${err.message}`);
      erros++;
    }
  }

  log(`Concluído: ${ok} publicadas, ${erros} erros.`);
  log('Agora rode: node scripts/gerar-dados-observatorio.js');
}

main().catch((err) => { console.error(err); process.exit(1); });
