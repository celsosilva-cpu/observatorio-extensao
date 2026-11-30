#!/usr/bin/env node
/**
 * Coleta a lista NOMINAL de equipe e público alvo das ações e grava em
 * acao_pessoa. É o que transforma os indicadores PA8 e PA9 do IBEU de PISO
 * (só quem coordena) em medida cheia (quem está na equipe).
 *
 * Por que é uma coleta à parte, e não mais um passo do robô de detalhamento:
 * a tela que interessa — Selecionar Membros da Ação — já é visitada lá, mas
 * as 571 ações de programa e projeto já detalhadas não seriam revisitadas sem
 * uma recoleta inteira, que é cara e mexe em dado que está certo. Esta coleta
 * visita SÓ essa tela.
 *
 * O motor mora em src/historico/coleta-equipe.js; este arquivo é a linha de
 * comando. A mesma coleta pode ser pedida pelo botão "Membros" da área restrita.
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
 *   node scripts/coletar-equipe.js --tipos=TODOS    # todas as modalidades
 *   node scripts/coletar-equipe.js --ano=2025
 *   node scripts/coletar-equipe.js --codigos=PJ112-2025,PG003-2025
 *   node scripts/coletar-equipe.js --limite=10      # amostra, para conferir antes
 *   node scripts/coletar-equipe.js --refazer        # não pula o que já foi coletado
 */
require('dotenv').config();

const { createClient } = require('@supabase/supabase-js');
const { planejar, coletar } = require('../src/historico/coleta-equipe');

function argumento(nome) {
  const achado = process.argv.find((a) => a.startsWith(`--${nome}=`));
  return achado ? achado.split('=').slice(1).join('=') : null;
}
const temFlag = (nome) => process.argv.includes(`--${nome}`);
const lista = (texto) => (texto ? texto.split(',').map((c) => c.trim()).filter(Boolean) : null);
const log = (msg) => console.log(`[equipe] ${msg}`);

function cliente() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar no .env');
  return createClient(url, chave);
}

(async () => {
  const client = cliente();
  const filtros = { codigos: lista(argumento('codigos')), tipos: lista(argumento('tipos')), ano: argumento('ano') };
  const limite = parseInt(argumento('limite') || '0', 10);

  const { todas, fila, pendentes } = await planejar(client, filtros, { refazer: temFlag('refazer'), limite });
  log(`${todas.length} ações no recorte · ${todas.length - pendentes} já coletadas · ${pendentes} pendentes`
    + (limite > 0 && fila.length < pendentes ? ` · fazendo ${fila.length} agora (--limite)` : ''));
  if (!fila.length) { log('Nada a fazer.'); return; }

  const resumo = await coletar({ client, fila, log });

  log('── fim ──');
  log(`gravadas: ${resumo.ok} ações (${resumo.pessoas} pessoas) · vazias: ${resumo.semLista} · não localizadas: ${resumo.naoLocalizada} · erros: ${resumo.erro}`
    + (resumo.religadas ? ` · religou ${resumo.religadas}x` : ''));
  if (resumo.naoLocalizada || resumo.erro) {
    log('Rode de novo para tentar as que faltaram — o script pula o que já gravou.');
  }
})().catch((e) => { console.error('[equipe] FALHOU:', e.message); process.exit(1); });
