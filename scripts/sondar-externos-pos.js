#!/usr/bin/env node
/**
 * SONDA: quanto do "Externo" é, na verdade, aluno da PÓS da própria UFRA?
 *
 * POR QUE EXISTE
 * A classificação de participantes decide a categoria por eliminação: não é
 * docente na planilha do RH, não é técnico, não é aluno NA BUSCA DA GRADUAÇÃO →
 * é Externo. Só que a busca da Graduação não vê quem é da pós. Logo, todo
 * mestrando e doutorando da casa que assina lista de presença entra na conta
 * como comunidade externa. Isso infla o alcance externo — que é manchete da
 * página de Eventos — e esvazia o interno.
 *
 * Hoje há 9.906 pessoas marcadas Externo (01/12/2026). Conferir todas no módulo
 * Stricto custaria ~22 h de robô. Esta sonda mede a TAXA numa amostra sorteada,
 * para a decisão de varrer tudo ser tomada com número e não com palpite — a
 * mesma tática que resolveu a dúvida do público-alvo em 30/11.
 *
 * COMO FUNCIONA
 * O CPF não está guardado em lugar nenhum: pessoa_categoria tem só o resumo
 * (hash) e a categoria. Então a sonda precisa reler listas de participantes no
 * SIGAA para ter CPF em mãos, e aí:
 *   1. lê as listas de algumas ações sorteadas entre as que têm externos;
 *   2. mantém só os CPFs cujo hash está hoje como 'Externo';
 *   3. sorteia até --amostra deles e busca cada um no módulo STRICTO;
 *   4. imprime CONTAGEM. Nenhum CPF, nenhum nome, nenhum código de pessoa.
 *
 * NÃO ESCREVE NADA. Não altera pessoa_categoria nem bi_acoes: é medição, e uma
 * medição que já corrigisse os números impediria de comparar antes e depois.
 *
 * COMO RODAR
 *   node scripts/sondar-externos-pos.js                      # 100, de 2025
 *   node scripts/sondar-externos-pos.js --amostra=100 --ano=2025
 *   node scripts/sondar-externos-pos.js --acoes=12            # quantas listas reler
 *   node scripts/sondar-externos-pos.js --densas              # ações onde o externo é maioria
 *
 * SOBRE --densas (01/12/2026)
 * Sorteando ações entre as 195 que têm externo, a primeira tentativa colheu 3
 * candidatos em 124 participantes: na maioria das ações o externo é 2 ou 3 numa
 * lista de 45. Para juntar 100 candidatos seriam ~40 listas. `--densas` lê
 * primeiro as ações com MAIS externos, que é onde eles estão.
 * O que isso custa: a amostra deixa de ser sorteada entre todas as ações e
 * passa a falar das ações de público mais externo — e essas podem ter perfil
 * próprio. Serve para saber se o problema EXISTE e qual a ordem de grandeza;
 * não serve para publicar uma taxa.
 *
 * UM ROBÔ POR VEZ no SIGAA (a trava é tomada pelo login).
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');
const { coletarParticipantes } = require('../src/historico/participantes/coletor-participantes');
const { ehDiscentePorCpf } = require('../src/historico/participantes/consultor-discente');
const { normalizarCpf } = require('../src/historico/participantes/normalizar-cpf');
const { lerLinhaDaBusca, colunasPublicaveis, programaDaLinha, nivelDaLinha } = require('../src/historico/linha-busca-discente');
const { hashCpf, hashCpfLegado } = require('../src/historico/participantes/cache-classificacao');
const { carregarCacheSupabase } = require('../src/historico/participantes/cache-supabase');

const arg = (n, padrao) => {
  const a = process.argv.find((x) => x.startsWith('--' + n + '='));
  return a ? a.split('=')[1] : padrao;
};
const AMOSTRA = Number(arg('amostra', '100'));
const ANO = arg('ano', '2025');
const ACOES = Number(arg('acoes', '12'));
const DENSAS = process.argv.includes('--densas');

const log = (m) => console.log(`[sonda] ${m}`);
const embaralhar = (a) => a.slice().sort(() => Math.random() - 0.5);

// ── que programa, e mestrado ou doutorado ───────────────────────────────────
// A leitura da linha de resultado (e a regra do que pode sair dela) mora em
// src/historico/linha-busca-discente.js, com teste próprio: a linha tem nome e
// matrícula ao lado do curso, e essa separação não é lugar para cópia solta.

(async () => {
  const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY,
    { global: { fetch: fetchResiliente } });

  const cache = await carregarCacheSupabase(supa);
  const quantos = Object.values(cache).reduce((c, v) => (c[v] = (c[v] || 0) + 1, c), {});
  log(`classificação de hoje: ${Object.entries(quantos).map(([k, v]) => `${k} ${v}`).join(' · ')}`);

  // Ações com externos: é onde há o que conferir. Sorteadas, para a amostra não
  // virar "as primeiras ações do ano".
  const { data: acoes, error } = await supa.from('bi_acoes')
    .select('codigo, part_externo, part_total')
    .eq('ano', Number(ANO)).gt('part_externo', 0);
  if (error) throw new Error('bi_acoes: ' + error.message);
  const fila = (DENSAS
    ? acoes.slice().sort((a, b) => b.part_externo - a.part_externo)
    : embaralhar(acoes)).slice(0, ACOES);
  const externosNoAno = acoes.reduce((s, a) => s + (a.part_externo || 0), 0);
  log(`${acoes.length} ações de ${ANO} com externo (${externosNoAno} participações externas) · relendo ${fila.length} listas`
    + (DENSAS ? ' — as de MAIS externos primeiro' : ' sorteadas'));

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  // Candidatos: CPF cujo hash está hoje como 'Externo'. Por hash, para a mesma
  // pessoa em duas ações não ser medida duas vezes.
  // DUAS FORMAS DE CHAVE, e esquecer isso custou uma corrida inteira
  // (01/12/2026). Até 17/08/2026 a categoria era guardada sob SHA-256 puro do
  // CPF; naquele dia passou para HMAC com chave secreta, e a conversão é
  // preguiçosa — cada linha só vira HMAC quando a classificação reencontra
  // aquele CPF. Então pessoa_categoria é uma MISTURA das duas.
  // Procurar só pelo HMAC fez a sonda achar 1 candidato numa ação com 250
  // externos declarados, e eu quase li isso como "as contagens do site estão
  // defasadas". Era a minha consulta que estava errada.
  const categoriaDe = (cpf) => {
    const h = hashCpf(cpf);
    if (cache[h]) return { categoria: cache[h], forma: 'hmac' };
    const l = hashCpfLegado(cpf);
    if (cache[l]) return { categoria: cache[l], forma: 'legado' };
    return { categoria: null, forma: 'ausente' };
  };

  const candidatos = new Map();   // hash → cpf normalizado
  const formas = { hmac: 0, legado: 0, ausente: 0 };
  let lidos = 0, semCpf = 0, naoExterno = 0;
  try {
    for (const a of fila) {
      let lista;
      try {
        lista = await coletarParticipantes(page, a.codigo);
      } catch (e) {
        log(`  ${a.codigo}: não deu para reler a lista (${e.message.split('\n')[0].slice(0, 60)})`);
        continue;
      }
      lidos += lista.length;
      for (const p of lista) {
        const cpf = normalizarCpf(p.cpf);
        if (!cpf) { semCpf++; continue; }
        const { categoria, forma } = categoriaDe(cpf);
        formas[forma]++;
        if (categoria !== 'Externo') { naoExterno++; continue; }
        const h = hashCpf(cpf);
        if (!candidatos.has(h)) candidatos.set(h, cpf);
      }
      log(`  ${a.codigo}: ${lista.length} participantes · candidatos acumulados ${candidatos.size}`);
      if (candidatos.size >= AMOSTRA * 2) break;   // já dá para sortear com folga
    }

    log(`${lidos} participações relidas · ${semCpf} sem CPF · ${naoExterno} de outra categoria · ${candidatos.size} candidatos distintos`);
    log(`chave encontrada: ${formas.hmac} por HMAC · ${formas.legado} pelo hash legado · ${formas.ausente} sem registro de categoria`);
    const sorteados = embaralhar([...candidatos.values()]).slice(0, AMOSTRA);
    if (!sorteados.length) throw new Error('nenhum candidato: nada a medir');
    log(`conferindo ${sorteados.length} no módulo STRICTO (mestrado e doutorado)…`);

    const t0 = Date.now();
    let naPos = 0, fora = 0, erros = 0, i = 0;
    const porPrograma = {};     // programa → quantos
    const porNivel = { MESTRADO: 0, DOUTORADO: 0, '(não dito na linha)': 0 };
    let colunasVistas = null;   // o cabeçalho real da busca, impresso uma vez
    for (const cpf of sorteados) {
      i++;
      try {
        if (await ehDiscentePorCpf(page, cpf, { modulo: 'stricto' })) {
          naPos++;
          // Achou: a tela está na linha de resultado, então é aqui que o
          // programa pode ser lido — sem abrir a ficha e sem segunda busca.
          const linha = await lerLinhaDaBusca(page).catch(() => null);
          const cols = colunasPublicaveis(linha);
          if (!colunasVistas && linha) {
            colunasVistas = linha.cabecalho;
            log(`  colunas da busca na pós: ${linha.cabecalho.join(' | ')}`);
            log(`  (publicáveis: ${Object.keys(cols).join(', ') || 'nenhuma'})`);
          }
          const programa = programaDaLinha(linha) || '(a linha não trouxe o programa)';
          porPrograma[programa] = (porPrograma[programa] || 0) + 1;
          porNivel[nivelDaLinha(linha) || '(não dito na linha)']++;
        } else fora++;
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${sorteados.length}: ${e.message.split('\n')[0].slice(0, 70)}`);
      }
      if (i % 20 === 0 || i === sorteados.length) {
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${sorteados.length} · na pós ${naPos} · fora ${fora} · erros ${erros} · ${(seg / i).toFixed(1)}s cada`);
      }
    }

    const conferidos = naPos + fora;
    const taxa = conferidos ? (100 * naPos / conferidos) : 0;
    console.log('');
    console.log('── RESULTADO ──');
    console.log(`Conferidos: ${conferidos} externos de ${ANO} (${erros} descartados por erro de sessão)`);
    console.log(`Vieram de ${fila.length} listas ${DENSAS ? 'com MAIS externos (não é amostra do ano todo)' : 'sorteadas entre as ações com externo'}`);
    console.log(`Na pós stricto sensu: ${naPos} (${taxa.toFixed(1)}%)`);
    console.log(`Realmente fora da pós: ${fora}`);
    if (naPos) {
      console.log('');
      console.log('Por nível:');
      Object.entries(porNivel).filter(([, v]) => v).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
      console.log('Por programa:');
      Object.entries(porPrograma).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${v}× ${k}`));
    }
    console.log('');
    // A projeção é aritmética simples e vem com o aviso: amostra pequena tem
    // margem larga, e ela cresce quanto menor a taxa.
    const EXTERNOS = Object.values(cache).filter((v) => v === 'Externo').length;
    console.log(`Se a taxa valesse para todos os ${EXTERNOS} externos, seriam ~${Math.round(EXTERNOS * taxa / 100)} alunos da pós contados como comunidade externa.`);
    console.log('Projeção de amostra: serve para decidir se vale a varredura completa, não para publicar.');
    console.log('E segue de fora a especialização (lato sensu), que é um terceiro módulo do SIGAA.');
  } finally {
    await browser.close().catch(() => {});
  }
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
