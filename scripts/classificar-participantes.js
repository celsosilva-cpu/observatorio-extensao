// scripts/classificar-participantes.js
// Rotina de produção: classifica os participantes (CCEP) das ações de 2025 e
// grava as contagens part_* no bi_acoes. Disparo MANUAL.
//   node scripts/classificar-participantes.js
// Pré-requisitos: migração 003 aplicada; planilhas de servidores em data-privado/.
//
// RESILIÊNCIA: se a sessão do SIGAA cair (expira, pois o run é longo), o robô
// RELOGA sozinho e refaz a ação. RESUMÍVEL: por padrão pula as ações já
// classificadas neste run (part_atualizado_em recente) e faz só as que faltam.
//   REPROCESSAR=1  → reprocessa TODAS (ignora o "já feito")
//   CODIGOS=CR090-2025,...  → só esses códigos (validação)
//   LIMITE=N  → só as N primeiras (validação)
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { lerBasesReferencia } = require('../src/historico/participantes/leitor-bases');
const { classificarParticipante } = require('../src/historico/participantes/classificador');
const { coletarParticipantes } = require('../src/historico/participantes/coletor-participantes');
const { ehDiscentePorCpf } = require('../src/historico/participantes/consultor-discente');
const { alunoEmQualquerModulo, MODULOS_PADRAO } = require('../src/historico/participantes/aluno-em-modulos');
const { vinculoPorNome } = require('../src/historico/participantes/vinculo-por-nome');
const { carregarBaseRH } = require('../src/historico/base-rh');
const { inicioDaRodada, fimDaRodada } = require('../src/historico/participantes/registro-execucao');
const { hashCpf, hashCpfLegado } = require('../src/historico/participantes/cache-classificacao');
const { carregarCacheSupabase, salvarCategoria, migrarParaHmac } = require('../src/historico/participantes/cache-supabase');
const { gravarContagens } = require('../src/historico/participantes/gravar-classificacao');
const { normalizarCpf } = require('../src/historico/participantes/normalizar-cpf');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');

const DIR = path.join(__dirname, '..', 'data-privado');
const ANO = Number(process.env.ANO) || 2025;
const LIMITE = Number(process.env.LIMITE) || null;
const CODIGOS = (process.env.CODIGOS || '').split(',').map((s) => s.trim()).filter(Boolean);
const REPROCESSAR = process.env.REPROCESSAR === '1';
// Módulos consultados para saber se a pessoa é aluna. Padrão: graduação e pós.
// MODULOS=graduacao volta ao comportamento de antes de 01/12/2026.
const MODULOS = (process.env.MODULOS || '').split(',').map((x) => x.trim()).filter(Boolean);
const JANELA_FEITO_MS = 24 * 3600 * 1000; // "já feito neste run" = atualizado nas últimas 24h

function acharServidor(catRegex) {
  const f = fs.readdirSync(DIR).filter((x) => /\.(xlsx|xls|csv)$/i.test(x) && /servidor/i.test(x) && catRegex.test(x));
  return f[0] ? path.join(DIR, f[0]) : null;
}

async function comRetry(fn, tentativas = 3, esperaMs = 8000) {
  let ultimo;
  for (let i = 0; i < tentativas; i++) {
    try {
      return await fn();
    } catch (e) {
      ultimo = e;
      if (i < tentativas - 1) {
        console.error(`  ...rede falhou, retry ${i + 1}: ${e.message.split('\n')[0]}`);
        await new Promise((r) => setTimeout(r, esperaMs));
      }
    }
  }
  throw ultimo;
}

// Clica "Ciente" no modal de cookies do SIGAA (senão cobre a busca de discente).
async function aceitarCookies(page) {
  const btn = page.locator('#sigaa-cookie-consent button');
  if (await btn.count().catch(() => 0)) {
    await btn.first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(600);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// LOGIN MANUAL — contorno enquanto a STIC não corrige o comportamento
//
// Desde 19/08/2026 a sessão criada por login PROGRAMÁTICO falha na busca de
// discente ("Comportamento Inesperado"), enquanto a criada por login MANUAL
// funciona — mesmo usuário, mesmo vínculo, mesma instância. Comprovado em
// 23/08/2026: o robô operou uma sessão aberta à mão e a busca respondeu normal.
// Ver docs/incidente-busca-discente.md.
//
//   LOGIN_MANUAL=1 ANO=2021 node scripts/classificar-participantes.js
//
// A janela abre, você faz o login e o robô assume dali. Remover quando o SSO
// voltar a produzir sessão válida.
// ════════════════════════════════════════════════════════════════════════════
const LOGIN_MANUAL = process.env.LOGIN_MANUAL === '1';
// Espera longa por padrão: se a sessão cair enquanto ninguém está por perto,
// o robô AGUARDA em vez de morrer, e retoma quando alguém refizer o login.
const ESPERA_LOGIN_MS = Number(process.env.ESPERA_LOGIN_MS || 8 * 3600 * 1000); // 8 h

async function sessaoManual() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: false, slowMo: 150 });
  const page = await (await browser.newContext({ viewport: null })).newPage();
  await page.goto('https://sigaa.ufra.edu.br/sigaa/', { waitUntil: 'domcontentloaded', timeout: 40000 });

  console.log('\n' + '='.repeat(66));
  console.log('  FAÇA O LOGIN NA JANELA QUE ABRIU.');
  console.log('  Usuário, senha e vínculo Servidor / PRÓ-REITORIA DE EXTENSÃO.');
  console.log('  Pare em qualquer tela já autenticada — o robô assume dali.');
  console.log(`  Aguardo até ${Math.round(ESPERA_LOGIN_MS / 60000)} minutos.`);
  console.log('='.repeat(66) + '\n');

  const t0 = Date.now();
  while (Date.now() - t0 < ESPERA_LOGIN_MS) {
    const st = await page.evaluate(() => {
      const t = (document.body && document.body.innerText) || '';
      return {
        temModulos: /(^|\s)M[óo]dulos(\s|$)/m.test(t),
        emVinculos: /Escolha seu v[íi]nculo/i.test(t),
        url: location.href,
      };
    }).catch(() => ({}));
    if (st.temModulos && !st.emVinculos && !/sso-server|autenticacao/i.test(st.url || '')) {
      const inst = await page.evaluate(() => {
        const t = ((document.body && document.body.innerText) || '').replace(/\s+/g, ' ');
        return (t.match(/(sigaa\d+\.sigaa\d+)/i) || ['(n/d)'])[0];
      }).catch(() => '(n/d)');
      console.log(`Sessão manual pronta (instância ${inst}). Assumindo.\n`);
      return { browser, page };
    }
    await page.waitForTimeout(2000);
  }
  await browser.close().catch(() => {});
  throw new Error('login manual não detectado dentro do prazo');
}

// Abre uma sessão nova (login + trata cookies). Usada no início e a cada relogin.
async function novaSessao() {
  const { browser, page } = LOGIN_MANUAL
    ? await sessaoManual()
    : await comRetry(() => login(), 3, 10000);
  await aceitarCookies(page);
  await page
    .addLocatorHandler(page.locator('#sigaa-cookie-consent'), async () => {
      await page.evaluate(() => {
        const d = document.getElementById('sigaa-cookie-consent');
        if (d) { try { d.close(); } catch (e) { /* noop */ } d.remove(); }
      });
    })
    .catch(() => {});
  return { browser, page };
}

// Processa UMA ação inteira. LANÇA se algo falhar (o chamador reloga e refaz).
// Só devolve quando TODOS os participantes foram classificados (0 quedas), para
// que a ação só seja marcada "feita" quando estiver completa.
let migrados = 0;   // entradas migradas do cache legado p/ HMAC
let consultas = 0;  // consultas de CPF desde o último login

// Quantas consultas de CPF antes de renovar a sessão preventivamente.
// Ajustável para calibrar o teste da hipótese de degradação por sessão longa.
const CONSULTAS_POR_SESSAO = Number(process.env.CONSULTAS_POR_SESSAO || 60);

// Quantas quedas de sessão SEGUIDAS antes de pedir novo login. Baixo demais
// vira laço de logins; alto demais queima participantes. 5 equilibra os dois.
const QUEDAS_ATE_RENOVAR = Number(process.env.QUEDAS_ATE_RENOVAR || 5);
let quedasSeguidas = 0;

// `sessao` é { browser, page } e pode ser TROCADA aqui dentro pelo relogin
// preventivo — por isso vem como objeto, e não como page solta.
// Duas sessões, porque só UMA parte do fluxo está quebrada:
//   sessaoColeta  → módulo Extensão, lista de participantes (login programático,
//                   invisível, funciona normalmente)
//   sessaoBusca   → módulo Graduação, consulta de CPF (login manual, visível —
//                   é a única etapa afetada pelo incidente)
// Quando não há login manual, as duas apontam para a mesma sessão.
async function processarAcao(sessaoColeta, sessaoBusca, acao, bases, cache, supa, renovar) {
  const participantes = await comRetry(() => coletarParticipantes(sessaoColeta.page, acao.codigo));
  const cont = { Externo: 0, Docente: 0, Discente: 0, Servidor: 0 };
  // Quem entrou em "Externo" SEM ter sido conferido, por não trazer CPF (ver
  // classificador.js). Só contagem para o resumo: nada disto é gravado.
  const semCpf = { passaporte: 0, semDocumento: 0 };
  // Quantos foram achados SÓ na pós: é o que a mudança de 01/12/2026 recupera.
  let naPos = 0;
  // Quantos tiveram o vínculo achado pelo NOME (sem CPF na lista).
  let porNome = 0;
  let quedas = 0;
  for (const p of participantes) {
    const cpfN = normalizarCpf(p.cpf);
    const h = cpfN ? hashCpf(cpfN) : null;

    // 1) Cache atual (HMAC).
    if (h && cache[h]) { cont[cache[h]]++; continue; }

    // 2) Cache legado (SHA-256 puro), aproveitado e migrado na hora. As ~9.9 mil
    //    pessoas classificadas antes da troca de algoritmo continuam valendo:
    //    reconhecemos pelo hash antigo, gravamos a linha nova em HMAC e apagamos
    //    a antiga. O passivo do hash fraco some conforme as pessoas reaparecem,
    //    sem custar uma única consulta extra ao SIGAA.
    const hLeg = cpfN ? hashCpfLegado(cpfN) : null;
    if (hLeg && cache[hLeg]) {
      const categoria = cache[hLeg];
      cache[h] = categoria;
      delete cache[hLeg];
      try {
        await migrarParaHmac(supa, h, hLeg, categoria);
        migrados++;
      } catch (e) {
        console.error(`    migração de cache falhou (seguindo): ${e.message.split('\n')[0]}`);
      }
      cont[categoria]++;
      continue;
    }

    // ── Relogin PREVENTIVO ────────────────────────────────────────────────
    // O detalhamento já renovava a sessão antes de ela expirar; a classificação
    // só renovava DEPOIS de falhar. Numa ação com 125 participantes são 125
    // consultas seguidas, e a taxa de descarte subia de ~1% para ~20% (medido
    // em 2021, 19/08/2026). Renovar a cada N consultas testa — e, se a hipótese
    // estiver certa, corrige — essa degradação.
    // Em LOGIN_MANUAL o relogin exige a presença de uma pessoa, então o
    // preventivo fica desligado — só se reloga quando realmente falhar.
    if (!LOGIN_MANUAL && consultas >= CONSULTAS_POR_SESSAO) {
      await renovar(`preventivo após ${consultas} consultas de CPF`);
      consultas = 0;
    }

    try {
      consultas++;
      // Pergunta à graduação e, se não achar, à pós. Quem é da graduação custa
      // uma consulta, como antes; quem não é custa duas — é o preço de não
      // contar aluno de mestrado e doutorado como gente de fora.
      const achado = cpfN
        ? await comRetry(() => alunoEmQualquerModulo(cpfN,
            (cpf, opc) => ehDiscentePorCpf(sessaoBusca.page, cpf, opc),
            MODULOS.length ? { modulos: MODULOS } : {}))
        : { aluno: false, modulo: null };
      const aluno = achado.aluno;
      if (achado.modulo === 'stricto') naPos++;
      const classificado = classificarParticipante(p, bases, () => aluno);
      let categoria = classificado.categoria;
      // Sem CPF não houve o que conferir, e a pessoa caiu em Externo. Último
      // recurso: procurar o NOME na base de servidores (ver vinculo-por-nome.js).
      // Só serve para docente e técnico — discente exigiria consulta ao SIGAA
      // por nome, com risco de homônimo bem maior.
      if (!cpfN && bases.rhPorNome) {
        const achadoNome = vinculoPorNome(p.nome, bases.rhPorNome);
        if (achadoNome.vinculo) {
          categoria = achadoNome.vinculo === 'Docente' ? 'Docente' : 'Servidor';
          porNome++;
        }
      }
      if (classificado.motivo === 'passaporte') semCpf.passaporte++;
      else if (classificado.motivo === 'sem-documento') semCpf.semDocumento++;
      if (h) {
        cache[h] = categoria;
        await salvarCategoria(supa, h, categoria);
      }
      cont[categoria]++;
      quedasSeguidas = 0; // sucesso: a sessão está viva
    } catch (e) {
      // Um CPF problemático (tela irreconhecível persistente) NÃO derruba a ação:
      // dropa só ele e segue. Mas MUITAS quedas na mesma ação = provável sessão
      // morta → aborta para o chamador relogar e refazer a ação inteira.
      quedas++;
      // Perda de vínculo não é problema deste CPF: é a sessão. Mas ela costuma
      // se recuperar sozinha (o consultor reescolhe o vínculo e repete), então
      // abortar na PRIMEIRA ocorrência faz pedir login novo à toa — e o robô
      // entra num laço de logins sem processar nada.
      // Critério: só desiste após várias quedas SEGUIDAS. Uma recuperação
      // bem-sucedida zera o contador.
      if (/vinculos\.jsf|Comportamento Inesperado/i.test(e.message)) {
        quedasSeguidas++;
        if (quedasSeguidas >= QUEDAS_ATE_RENOVAR) {
          throw new Error(`sessão caída em ${acao.codigo} (${quedasSeguidas} quedas seguidas) — renovar`);
        }
      } else {
        quedasSeguidas = 0;
      }
      // Demais erros: tolera alguns, mas aborta se virarem padrão.
      if (quedas >= 4 && quedas >= participantes.length * 0.25) {
        throw new Error(`sessao instavel (${quedas} quedas em ${acao.codigo}): ${e.message.split('\n')[0]}`);
      }
      console.error(`    [${acao.codigo}] 1 participante dropado (${quedas}): ${e.message.split('\n')[0]}`);
    }
  }
  // Se TODOS falharam numa ação com gente, é global (sessão) → relogar e refazer.
  if (participantes.length > 0 && quedas === participantes.length) {
    throw new Error(`todos os ${quedas} participantes falharam em ${acao.codigo} — relogar`);
  }
  return { participantes, cont, quedas, semCpf, naPos, porNome };
}

async function main() {
  const docentesPath = acharServidor(/docente/i);
  const taesPath = acharServidor(/tae|t[ée]cnico/i);
  if (!docentesPath || !taesPath) {
    throw new Error('Faltam os relatórios de servidores (docente/tae) em data-privado/.');
  }
  const bases = lerBasesReferencia({ docentesPath, taesPath });
  // Base de servidores POR NOME, para o último recurso de quem vem sem CPF.
  // Se não der para carregar, segue sem ela: é melhoria, não requisito.
  try {
    const base = await carregarBaseRH({ client: supa });
    const porNomeMapa = new Map(Object.entries(base.rh || {}).map(([nome, reg]) => [nome, reg.vinculo]));
    if (!porNomeMapa.size) throw new Error('base de nomes veio vazia');
    bases.rhPorNome = porNomeMapa;
    console.log(`Base de nomes do RH (${base.origem}): ${porNomeMapa.size} servidores`);
  } catch (e) {
    console.warn(`  ! sem base de nomes do RH (${e.message.split('\n')[0]}) — quem vier sem CPF ficará como externo`);
  }
  console.log(`Bases: ${bases.docentesCPF.size} docentes, ${bases.taesCPF.size} TAEs`);

  const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { global: { fetch: fetchResiliente } });
  const cache = await carregarCacheSupabase(supa);
  console.log(`Cache: ${Object.keys(cache).length} pessoas já classificadas`);

  // PAGINAR, mesmo que hoje caiba. O Supabase devolve no máximo 1.000 linhas por
  // consulta e NÃO avisa quando corta. O maior ano tem 801 ações (2025, em
  // 02/12/2026): cabe — e a 199 de uma falha silenciosa, que chegaria sem erro
  // nenhum, só com ações deixadas de fora da classificação. Custa três linhas
  // evitar isso agora em vez de descobrir depois.
  const acoesTodas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supa.from('bi_acoes')
      .select('codigo, part_atualizado_em').eq('ano', ANO).range(de, de + 999);
    if (error) throw new Error('bi_acoes (select): ' + error.message);
    acoesTodas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  let acoes;
  if (CODIGOS.length) {
    acoes = acoesTodas.filter((a) => CODIGOS.includes(a.codigo));
  } else if (LIMITE) {
    acoes = acoesTodas.slice(0, LIMITE);
  } else if (REPROCESSAR) {
    acoes = acoesTodas;
  } else {
    const corte = Date.now() - JANELA_FEITO_MS;
    acoes = acoesTodas.filter((a) => !a.part_atualizado_em || new Date(a.part_atualizado_em).getTime() < corte);
  }
  console.log(`Ações de ${ANO}: ${acoesTodas.length} — processando ${acoes.length}` +
    (CODIGOS.length ? ' (códigos específicos)' : LIMITE ? ` (primeiras ${acoes.length})` : REPROCESSAR ? ' (reprocessar tudo)' : ' (só as que faltam)'));

  // ── Sessões ────────────────────────────────────────────────────────────────
  // Sem LOGIN_MANUAL: uma sessão só, como sempre foi.
  // Com LOGIN_MANUAL: DUAS — a coleta segue automática e invisível (essa parte
  // não está quebrada), e só a consulta de CPF usa a janela com login humano.
  // Assim a pessoa faz UM login e não precisa acompanhar o resto.
  let sessaoColeta, sessaoBusca;

  if (LOGIN_MANUAL) {
    console.log('Modo assistido: a coleta roda sozinha; só a consulta de CPF usa o login manual.\n');
    const auto = await comRetry(() => login(), 3, 10000);
    await aceitarCookies(auto.page);
    sessaoColeta = { browser: auto.browser, page: auto.page };

    const humana = await novaSessao(); // abre a janela e espera o login
    sessaoBusca = { browser: humana.browser, page: humana.page };
  } else {
    const s0 = await novaSessao();
    sessaoColeta = { browser: s0.browser, page: s0.page };
    sessaoBusca = sessaoColeta; // mesma sessão para tudo
  }

  // Renova a sessão de BUSCA (a que sofre com o incidente). A de coleta é
  // programática e não vem apresentando problema.
  const renovar = async (motivo) => {
    console.error(`  ↻ renovando sessão de busca (${motivo})`);
    try { await sessaoBusca.browser.close(); } catch (x) { /* noop */ }
    const nova = await novaSessao();
    sessaoBusca.browser = nova.browser;
    sessaoBusca.page = nova.page;
    quedasSeguidas = 0;
    if (!LOGIN_MANUAL) { sessaoColeta.browser = nova.browser; sessaoColeta.page = nova.page; }
  };

  let erros = 0;
  // Quanto do "Externo" desta rodada é gente sem CPF — isto é, não conferida.
  const resumoSemCpf = { participantes: 0, externos: 0, passaporte: 0, semDocumento: 0, naPos: 0, porNome: 0 };
  // Rastro da rodada em execucoes_coleta. É conveniência: se falhar, a
  // classificação segue — mas aí ninguém saberá que ela aconteceu.
  let execucaoId = null;
  try {
    const { data, error } = await supa.from('execucoes_coleta')
      .insert(inicioDaRodada({ ano: ANO, codigos: CODIGOS, modulos: MODULOS.length ? MODULOS : MODULOS_PADRAO, acoes: acoes.length }))
      .select('id').single();
    if (error) throw new Error(error.message);
    execucaoId = data.id;
    console.log(`Rodada registrada: execução nº ${execucaoId}`);
  } catch (e) {
    console.warn(`  ! não deu para registrar a rodada (${e.message.split('\n')[0]}) — seguindo sem rastro`);
  }

  for (const acao of acoes) {
    let ok = false;
    for (let tent = 0; tent < 2 && !ok; tent++) {
      try {
        const { participantes, cont, quedas, semCpf, naPos, porNome } = await processarAcao(sessaoColeta, sessaoBusca, acao, bases, cache, supa, renovar);
        await gravarContagens(supa, acao.codigo, cont);
        resumoSemCpf.participantes += participantes.length;
        resumoSemCpf.externos += cont.Externo;
        resumoSemCpf.passaporte += semCpf.passaporte;
        resumoSemCpf.semDocumento += semCpf.semDocumento;
        resumoSemCpf.naPos += naPos;
        resumoSemCpf.porNome += porNome;
        console.log(`[${acao.codigo}] ${participantes.length} → Ext ${cont.Externo} Doc ${cont.Docente} Dis ${cont.Discente} Serv ${cont.Servidor}`
          + (quedas ? ` (${quedas} dropados)` : '')
          + (semCpf.passaporte || semCpf.semDocumento ? ` (externos sem CPF: ${semCpf.passaporte} com passaporte, ${semCpf.semDocumento} sem documento)` : '')
          + (naPos ? ` (${naPos} achado(s) só na pós)` : '')
          + (porNome ? ` (${porNome} vínculo(s) achado(s) pelo nome)` : ''));
        ok = true;
      } catch (e) {
        console.error(`  [${acao.codigo}] falha (tent ${tent + 1}/2): ${e.message.split('\n')[0]} → relogando`);
        await renovar('erro ao processar a ação');
        consultas = 0;
      }
    }
    if (!ok) { erros++; console.error(`[${acao.codigo}] PULADA (falhou mesmo após relogar) — re-rodar resolve`); }
  }
  await sessaoBusca.browser.close().catch(() => {});
  if (sessaoColeta !== sessaoBusca) await sessaoColeta.browser.close().catch(() => {});
  if (execucaoId) {
    const fecho = fimDaRodada({
      feitas: acoes.length - erros, puladas: erros,
      participantes: resumoSemCpf.participantes, externos: resumoSemCpf.externos,
      naPos: resumoSemCpf.naPos, porNome: resumoSemCpf.porNome, semDocumento: resumoSemCpf.semDocumento,
    });
    const { error } = await supa.from('execucoes_coleta').update(fecho).eq('id', execucaoId);
    if (error) console.warn(`  ! não deu para fechar o registro da rodada: ${error.message}`);
  }

  console.log(`\nPronto. Ações puladas (re-rodar resolve): ${erros}`);
  // A medida que faltava: dos externos desta rodada, quantos NÃO foram
  // conferidos por CPF. Passaporte é estrangeiro; "sem documento" é sobra.
  console.log(`Externos nesta rodada: ${resumoSemCpf.externos} de ${resumoSemCpf.participantes} participações — `
    + `${resumoSemCpf.passaporte} com passaporte e ${resumoSemCpf.semDocumento} sem documento nenhum (não conferidos por CPF)`);
  console.log(`Achados na PÓS (seriam externos antes de 01/12/2026): ${resumoSemCpf.naPos}`
    + ` — módulos consultados: ${(MODULOS.length ? MODULOS : MODULOS_PADRAO).join(', ')}`);
  console.log(`Cache legado migrado para HMAC nesta execução: ${migrados} pessoas`);
}

main().catch((e) => {
  console.error('FALHOU:', e.message);
  process.exit(1);
});
