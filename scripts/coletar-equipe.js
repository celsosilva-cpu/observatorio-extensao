#!/usr/bin/env node
/**
 * Coleta a lista NOMINAL de equipe e público alvo das ações e grava em
 * acao_pessoa. É o que transforma os indicadores PA8 e PA9 do IBEU de PISO
 * (só quem coordena) em medida cheia (quem está na equipe).
 *
 * Por que é um script à parte, e não mais um passo do robô de detalhamento:
 * a tela que interessa — Selecionar Membros da Ação — já é visitada lá, mas
 * as 571 ações de programa e projeto já detalhadas não seriam revisitadas sem
 * uma recoleta inteira, que é cara e mexe em dado que está certo. Este script
 * visita SÓ essa tela.
 *
 * RETOMÁVEL: pula o que já está em acao_pessoa. Se a máquina dormir ou a
 * sessão cair, é só rodar de novo — ele continua de onde parou.
 *
 * UM ROBÔ POR VEZ. O SIGAA não aguenta duas sessões do mesmo usuário mexendo
 * no módulo de extensão ao mesmo tempo.
 *
 * Uso:
 *   node scripts/coletar-equipe.js                  # programas e projetos (padrão)
 *   node scripts/coletar-equipe.js --tipos=EVENTO,CURSO
 *   node scripts/coletar-equipe.js --ano=2025
 *   node scripts/coletar-equipe.js --codigos=PJ112-2025,PG003-2025
 *   node scripts/coletar-equipe.js --limite=10      # amostra, para conferir antes
 *   node scripts/coletar-equipe.js --refazer        # não pula o que já foi coletado
 */
require('dotenv').config();

const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { extrairContagensMembros } = require('../src/historico/detalhamento');
const { gravarEquipe } = require('../src/historico/participantes/gravar-equipe');

const TIPOS_PADRAO = ['PROGRAMA', 'PROJETO'];
const PAUSA_MS = 1200;        // respiro entre ações, para não martelar o SIGAA

function argumento(nome) {
  const achado = process.argv.find((a) => a.startsWith(`--${nome}=`));
  return achado ? achado.split('=').slice(1).join('=') : null;
}
const temFlag = (nome) => process.argv.includes(`--${nome}`);
const log = (msg) => console.log(`[equipe] ${msg}`);

function cliente() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar no .env');
  return createClient(url, chave);
}

// Lê em páginas: o cliente do Supabase corta em 1.000 linhas por consulta, e
// silenciosamente — sem paginar, uma base maior vira uma coleta incompleta
// que ninguém percebe.
async function lerTudo(query, passo = 1000) {
  const fora = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await query.range(de, de + passo - 1);
    if (error) throw new Error(error.message);
    fora.push(...data);
    if (data.length < passo) break;
  }
  return fora;
}

async function escolherAcoes(client) {
  const codigos = argumento('codigos');
  if (codigos) return codigos.split(',').map((c) => c.trim()).filter(Boolean);

  // --tipos=TODOS não filtra modalidade. Existe para a varredura completa:
  // o PA9 do IBEU não recorta modalidade, então só sai do piso com a base
  // inteira coletada. E evita ter que escrever PRESTAÇÃO DE SERVIÇOS, com
  // cedilha e til, numa linha de comando do Windows.
  const tipos = (argumento('tipos') || TIPOS_PADRAO.join(',')).split(',').map((t) => t.trim().toUpperCase());
  const todasModalidades = tipos.includes('TODOS');
  let q = client.from('bi_acoes').select('codigo, tipo, ano').order('codigo');
  if (!todasModalidades) q = q.in('tipo', tipos);
  const ano = argumento('ano');
  if (ano) q = q.eq('ano', parseInt(ano, 10));
  const linhas = await lerTudo(q);
  return linhas.map((l) => l.codigo).filter(Boolean);
}

async function jaColetadas(client) {
  const linhas = await lerTudo(client.from('acao_pessoa').select('codigo'));
  return new Set(linhas.map((l) => l.codigo));
}

(async () => {
  const client = cliente();

  const todas = await escolherAcoes(client);
  const feitas = temFlag('refazer') ? new Set() : await jaColetadas(client);
  let fila = todas.filter((c) => !feitas.has(c));

  // O número de já coletadas sai da tabela, nunca da diferença para a fila:
  // com --limite a diferença inclui o que foi apenas CORTADO, e o log diria
  // que 551 ações foram coletadas quando nenhuma foi.
  const pendentes = fila.length;
  const limite = parseInt(argumento('limite') || '0', 10);
  if (limite > 0) fila = fila.slice(0, limite);

  log(`${todas.length} ações no recorte · ${todas.length - pendentes} já coletadas · ${pendentes} pendentes`
    + (limite > 0 && fila.length < pendentes ? ` · fazendo ${fila.length} agora (--limite)` : ''));
  if (!fila.length) { log('Nada a fazer.'); return; }

  let sessao = await login();
  const resumo = { ok: 0, semLista: 0, naoLocalizada: 0, erro: 0, pessoas: 0, religadas: 0 };

  // UMA FILA INTEIRA FALHANDO NÃO É DADO, É PANE.
  // Uma ação some da tela de membros de vez em quando, e isso é normal. Doze
  // seguidas sem gravar nada, não: aí caiu alguma coisa — a sessão do SIGAA,
  // a rede, ou o Supabase. Em 09/11/2026 as duas primeiras varreduras morreram
  // assim, uma depois de 240 ações moendo à toa e outra com "fetch failed" no
  // banco; nenhuma avisou.
  //
  // A primeira versão desta trava só abortava. Abortar perde a noite: a
  // varredura leva uma dúzia de horas e ninguém está olhando às 3h. Agora ela
  // ESPERA, RELIGA e CONTINUA de onde parou — a espera é o que importa, porque
  // queda de rede e banco hibernando se resolvem sozinhos em minutos. Só
  // desiste depois de cinco tentativas, para não ficar num laço eterno se a
  // conta estiver bloqueada de verdade.
  const LIMITE_SEGUIDAS = 12;
  const MAX_RELIGADAS = 5;
  const ESPERA_MS = 120000;
  let seguidas = 0;

  async function religar(motivo) {
    if (resumo.religadas >= MAX_RELIGADAS) {
      log(`── DESISTINDO: ${motivo}, e já religuei ${resumo.religadas}x sem resolver. ──`);
      log('Rode de novo mais tarde: o script retoma de onde parou.');
      return false;
    }
    resumo.religadas++;
    log(`── ${motivo}. Esperando ${ESPERA_MS / 1000}s e religando (${resumo.religadas}/${MAX_RELIGADAS}) ──`);
    try { await sessao.browser.close(); } catch (e) { /* já estava fechado */ }
    await new Promise((r) => setTimeout(r, ESPERA_MS));
    try {
      sessao = await login();
    } catch (e) {
      log(`── o religamento falhou: ${e.message} ──`);
      return false;
    }
    log('── religado; continuando de onde parou ──');
    seguidas = 0;
    return true;
  }

  try {
    for (let i = 0; i < fila.length; i++) {
      const codigo = fila[i];
      const prefixo = `(${i + 1}/${fila.length}) ${codigo}`;
      try {
        const r = await extrairContagensMembros(sessao.page, codigo, () => {});

        // "Não localizada" não é ação sem equipe: é ação que o robô não
        // conseguiu abrir. Gravar zero aqui faria uma falha de navegação
        // parecer uma equipe vazia — e as duas são indistinguíveis depois.
        if (r.naoLocalizada) {
          resumo.naoLocalizada++;
          seguidas++;
          log(`${prefixo} — não localizada na tela de membros, PULADA (não gravei nada)`);
          if (seguidas >= LIMITE_SEGUIDAS) {
            if (!(await religar(`${seguidas} ações seguidas sem abrir`))) break;
            i--; // refaz esta ação com a sessão nova
          }
          continue;
        }

        seguidas = 0;
        const grav = await gravarEquipe(client, codigo, r.linhas || []);
        resumo.pessoas += grav.gravadas;
        if (grav.gravadas === 0) { resumo.semLista++; log(`${prefixo} — sem ninguém nas duas listas`); }
        else { resumo.ok++; log(`${prefixo} — equipe ${grav.membros} · público ${grav.publico}`); }
      } catch (e) {
        resumo.erro++;
        seguidas++;
        log(`${prefixo} — ERRO: ${e.message}`);
        if (seguidas >= LIMITE_SEGUIDAS) {
          if (!(await religar(`${seguidas} ações seguidas sem gravar`))) break;
          i--; // refaz esta ação com a sessão nova
        }
      }
      await sessao.page.waitForTimeout(PAUSA_MS);
    }
  } finally {
    try { await sessao.browser.close(); } catch (e) { /* já fechado pelo religar */ }
  }

  log('── fim ──');
  log(`gravadas: ${resumo.ok} ações (${resumo.pessoas} pessoas) · vazias: ${resumo.semLista} · não localizadas: ${resumo.naoLocalizada} · erros: ${resumo.erro}`
    + (resumo.religadas ? ` · religou ${resumo.religadas}x` : ''));
  if (resumo.naoLocalizada || resumo.erro) {
    log('Rode de novo para tentar as que faltaram — o script pula o que já gravou.');
  }
})().catch((e) => { console.error('[equipe] FALHOU:', e.message); process.exit(1); });
