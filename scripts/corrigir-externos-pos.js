#!/usr/bin/env node
/**
 * CORREÇÃO: quem é aluno da pós da UFRA deixa de ser contado como "Externo".
 *
 * POR QUE
 * A classificação de participantes decide por eliminação — não é docente na
 * planilha do RH, não é técnico, não é aluno na busca consultada → é Externo —
 * e a busca consultada era só a da Graduação, que não enxerga a pós. A
 * varredura de 01-02/12/2026 conferiu as 1.572 listas de participantes, uma a
 * uma, no módulo Stricto: **262 pessoas** marcadas Externo são mestrandos e
 * doutorandos da própria UFRA. Isto as põe onde elas estão.
 *
 * O QUE MUDA, E O QUE NÃO MUDA
 * Muda `pessoa_categoria`: 'Externo' → 'Discente' para esses 262 resumos de
 * CPF. NÃO mexe nas contagens por ação (`bi_acoes.part_*`) — essas dependem de
 * saber em QUE lista cada pessoa está, e isso exige reler as listas no SIGAA.
 * É a etapa seguinte, de outro script. Até ela rodar, o site continua
 * publicando o número antigo, e é melhor assim do que meio corrigido.
 *
 * POR QUE 'Discente' E NÃO UMA CATEGORIA NOVA
 * Mestrando é discente — a correção é dizer a verdade, não inventar gaveta. Uma
 * quinta categoria exigiria coluna nova em bi_acoes e mudaria todas as páginas.
 * A separação entre graduação e pós continua existindo onde ela importa: nos
 * indicadores de estudantes de graduação (que descontam a pós) e na página da
 * pós na extensão, que mostra programa e campus.
 *
 * REVERSÍVEL
 * Antes de gravar, guarda em data-privado/ a categoria anterior de cada resumo.
 * Para desfazer: `--desfazer`, que lê esse arquivo e devolve o que estava lá.
 *
 * COMO RODAR
 *   node scripts/corrigir-externos-pos.js              # SIMULA (padrão)
 *   node scripts/corrigir-externos-pos.js --gravar     # grava
 *   node scripts/corrigir-externos-pos.js --desfazer   # volta atrás
 *
 * Não usa o SIGAA: não toma a trava, e pode rodar com robô trabalhando.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');
const { carregarCacheSupabase, salvarCategoria } = require('../src/historico/participantes/cache-supabase');

const PROGRESSO = path.join(__dirname, '..', 'data-privado', 'externos-na-pos.json');
const BACKUP = path.join(__dirname, '..', 'data-privado', 'correcao-pos-anterior.json');

const GRAVAR = process.argv.includes('--gravar');
const DESFAZER = process.argv.includes('--desfazer');
const log = (m) => console.log(`[correção] ${m}`);

(async () => {
  const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY,
    { global: { fetch: fetchResiliente } });

  // ── desfazer ──────────────────────────────────────────────────────────────
  if (DESFAZER) {
    if (!fs.existsSync(BACKUP)) throw new Error('não há arquivo de cópia anterior: nada a desfazer');
    const b = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
    const antes = b.anterior || {};
    const chaves = Object.keys(antes);
    log(`devolvendo ${chaves.length} registros ao que eram (gravado em ${b.gerado})`);
    if (!GRAVAR) { log('SIMULAÇÃO — rode junto com --gravar para aplicar'); return; }
    let n = 0;
    for (const k of chaves) { await salvarCategoria(supa, k, antes[k]); n++; if (n % 50 === 0) log(`${n}/${chaves.length}`); }
    log(`pronto: ${n} registros devolvidos`);
    return;
  }

  // ── quem muda ─────────────────────────────────────────────────────────────
  const prog = JSON.parse(fs.readFileSync(PROGRESSO, 'utf8'));
  const daPos = Object.entries(prog.decisoes || {}).filter(([, d]) => d && d.pos).map(([k]) => k);
  log(`a varredura achou ${daPos.length} pessoas da pós entre os marcados Externo`);

  const cache = await carregarCacheSupabase(supa);
  const hoje = {};
  daPos.forEach((k) => { hoje[k] = cache[k] || '(sem registro sob esta chave)'; });

  const porCategoria = {};
  Object.values(hoje).forEach((v) => { porCategoria[v] = (porCategoria[v] || 0) + 1; });
  log('como elas estão HOJE no banco:');
  Object.entries(porCategoria).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => log(`    ${k}: ${v}`));

  // Só mexe em quem ainda está como Externo. Quem já mudou de categoria por
  // outro caminho fica como está: esta correção não desfaz trabalho alheio.
  //
  // E QUEM NÃO TEM REGISTRO SOB ESTA CHAVE FICA DE FORA, de propósito. A
  // varredura grava a decisão sob o resumo NOVO (HMAC), mas metade da tabela
  // ainda está sob o resumo ANTIGO (ver reference_pessoa_categoria_dois_hashes).
  // Gravar "Discente" na chave nova dessas pessoas não corrigiria nada: criaria
  // uma linha DUPLICADA, com a antiga seguindo como "Externo" e a pessoa
  // contada duas vezes. Do resumo não se volta ao CPF, então a única forma de
  // alcançá-las é reler as listas — o que a etapa de recontagem já faz, com o
  // CPF em mãos. Elas são corrigidas lá.
  const mudam = daPos.filter((k) => cache[k] === 'Externo');
  const jaDiscente = daPos.filter((k) => cache[k] === 'Discente').length;
  const semRegistro = daPos.filter((k) => !cache[k]).length;

  console.log('');
  console.log('── O QUE ESTA CORREÇÃO FARIA ──');
  console.log(`Externo → Discente: ${mudam.length} pessoas`);
  console.log(`Já estavam como Discente (nada a fazer): ${jaDiscente}`);
  console.log(`Sem registro sob esta chave (provavelmente sob a chave legada): ${semRegistro}`);
  console.log('');
  const externosHoje = Object.values(cache).filter((v) => v === 'Externo').length;
  console.log(`Externos no banco hoje: ${externosHoje} → ficariam ${externosHoje - mudam.length}`);
  console.log('');
  console.log('NÃO muda as contagens por ação (bi_acoes.part_*): isso é a etapa seguinte,');
  console.log('e até ela rodar o site segue publicando o número antigo.');

  if (!GRAVAR) {
    console.log('');
    log('SIMULAÇÃO — nada foi gravado. Para aplicar: --gravar');
    return;
  }

  // ── cópia de segurança antes de tocar em qualquer coisa ──────────────────
  // ACUMULA, não substitui. A correção roda mais de uma vez: a cada recontagem,
  // a migração de chave expõe mais gente que estava sob o resumo antigo, e uma
  // rodada nova alcança quem a anterior não alcançou. Substituir o arquivo
  // deixaria `--desfazer` capaz de devolver só a última leva — foi o que
  // aconteceu em 03/12/2026, quando a segunda rodada (19 pessoas) apagou a
  // cópia da primeira (237).
  let anterior = {};
  try { anterior = JSON.parse(fs.readFileSync(BACKUP, 'utf8')).anterior || {}; } catch (e) { /* primeira rodada */ }
  mudam.forEach((k) => { if (!anterior[k]) anterior[k] = cache[k]; });
  fs.writeFileSync(BACKUP, JSON.stringify({
    oQueE: 'Categoria anterior dos participantes reclassificados por corrigir-externos-pos.js. '
      + 'Para desfazer: node scripts/corrigir-externos-pos.js --desfazer --gravar. Fora do git.',
    gerado: new Date().toISOString(),
    quantos: mudam.length,
    anterior,
  }, null, 1), 'utf8');
  log(`cópia de segurança gravada em ${BACKUP}`);

  let n = 0;
  for (const k of mudam) {
    await salvarCategoria(supa, k, 'Discente');
    n++;
    if (n % 50 === 0 || n === mudam.length) log(`${n}/${mudam.length} gravados`);
  }

  // Só acredita depois de ler de volta.
  const depois = await carregarCacheSupabase(supa);
  const aindaExterno = mudam.filter((k) => depois[k] === 'Externo').length;
  if (aindaExterno) throw new Error(`${aindaExterno} registros não mudaram — rode de novo`);
  log(`conferido: nenhum dos ${mudam.length} continua como Externo`);
  log(`externos no banco agora: ${Object.values(depois).filter((v) => v === 'Externo').length}`);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
