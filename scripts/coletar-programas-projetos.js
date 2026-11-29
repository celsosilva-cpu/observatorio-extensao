#!/usr/bin/env node
/**
 * Coleta as modalidades que estavam FORA da base até 04/11/2026:
 * PROGRAMA, PROJETO e PRESTAÇÃO DE SERVIÇOS.
 *
 *   node scripts/coletar-programas-projetos.js                 # descoberta + detalhamento
 *   SO_DESCOBERTA=1 node scripts/coletar-programas-projetos.js # só a listagem
 *   ANOS=2025,2026 node scripts/coletar-programas-projetos.js  # recorte menor
 *
 * Por que script separado de `coletar-exercicio.js`: aquele é o escopo da DEC
 * (curso/evento/produto, só CONCLUÍDA) e alimenta o Observatório público. Estas
 * modalidades são de outro setor da UFRA e entram para análise INTERNA — a
 * trava que as mantém fora do BI e do site está em
 * src/historico/escopo-publicavel.js. Este script NÃO roda bi-transform e NÃO
 * regenera o dados.json, de propósito.
 *
 * Situações coletadas: CONCLUÍDA e EM EXECUÇÃO — programa e projeto duram anos,
 * e filtrar só por concluída esconderia justamente os vigentes.
 *
 * Retomável: o detalhamento processa apenas o que ainda não foi detalhado, então
 * basta rodar de novo se a execução for interrompida (máquina dormiu, sessão
 * caiu). Rode UM robô por vez — o agendador do Railway dispara o Robô 1 às 9h,
 * 12h e 16h (horário de Belém), e dois robôs no SIGAA ao mesmo tempo fazem a
 * geração do Excel falhar.
 */
require('dotenv').config();
const descoberta   = require('../src/historico/descoberta');
const detalhamento = require('../src/historico/detalhamento');
const storage      = require('../src/historico/storage');

// A busca por CÓDIGO do SIGAA não encontra PRESTAÇÃO DE SERVIÇOS — nem com o
// código que a própria listagem exibe (testado em 04/11/2026 com PS001-2025 e
// PS033-2025: "Não foram encontrados resultados"). Projeto e programa acham
// normalmente. Como o detalhamento localiza a ação pelo código, as duas telas
// que ele usa (Buscar Ações e Certificação/Declaração) caem num caminho
// alternativo: listam ano+tipo e acham a LINHA do código — ver detalhamento.js.
// Validado ao vivo em 05/11/2026. O tipo segue escolhível para rodar em lotes:
// ex. TIPOS="PROGRAMA,PROJETO" node scripts/coletar-programas-projetos.js
const TODOS_OS_TIPOS = ['PROGRAMA', 'PROJETO', 'PRESTAÇÃO DE SERVIÇOS'];
const TIPOS = (process.env.TIPOS || TODOS_OS_TIPOS.join(','))
  .split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);
const SITUACOES = ['CONCLUÍDA', 'EM EXECUÇÃO'];
const ANOS = (process.env.ANOS || '2021,2022,2023,2024,2025,2026')
  .split(',').map((a) => parseInt(a.trim(), 10)).filter(Boolean);
const SO_DESCOBERTA = process.env.SO_DESCOBERTA === '1';
// Para retomar o detalhamento sem repetir as 36 buscas da listagem.
const SO_DETALHAMENTO = process.env.SO_DETALHAMENTO === '1';

// Uma busca por (ano × tipo × situação) — o filtro de tipo do SIGAA não aceita
// seleção múltipla, e a situação vem do filtro, não do arquivo baixado.
async function descobrirTudo() {
  console.log(`=== DESCOBERTA — ${TIPOS.join(' / ')} ===`);
  console.log(`anos: ${ANOS.join(', ')} | situações: ${SITUACOES.join(' / ')}`);
  console.log(`${ANOS.length * TIPOS.length * SITUACOES.length} buscas no SIGAA\n`);

  const achados = {};
  const falhas = [];
  for (const ano of ANOS) {
    for (const tipo of TIPOS) {
      for (const situacao of SITUACOES) {
        const rotulo = `${ano} ${tipo} ${situacao}`;
        try {
          const r = await descoberta.executar({ ano, tipos: [tipo], situacao }, {});
          achados[`${tipo}|${situacao}`] = (achados[`${tipo}|${situacao}`] || 0) + r.total;
          console.log(`  ${rotulo}: ${r.total}`);
        } catch (err) {
          // Uma busca que falha (sessão caída, nó recusando a conta) não pode
          // derrubar as outras — anota e segue.
          console.log(`  ${rotulo}: FALHOU — ${err.message}`);
          falhas.push(rotulo);
        }
      }
    }
  }

  console.log('\n--- resumo da descoberta ---');
  Object.entries(achados).forEach(([k, v]) => console.log(`  ${k.replace('|', ' / ')}: ${v}`));
  if (falhas.length) console.log(`  buscas que falharam (${falhas.length}): ${falhas.join('; ')}`);
}

(async () => {
  const t0 = Date.now();
  if (SO_DETALHAMENTO) console.log(`=== DETALHAMENTO SOMENTE — ${TIPOS.join(' / ')} ===`);
  else await descobrirTudo();

  const pendentes = await storage.buscarCodigosNaoDetalhados({ tipos: TIPOS });
  console.log(`\nações destes tipos ainda sem detalhamento: ${pendentes.length}`);

  if (SO_DESCOBERTA) {
    console.log('\nSO_DESCOBERTA=1 — parando aqui.');
    console.log('Para detalhar depois: node scripts/coletar-programas-projetos.js');
    return;
  }
  if (!pendentes.length) {
    console.log('\nNada a detalhar.');
    return;
  }

  console.log(`\n=== DETALHAMENTO (${pendentes.length} ações) ===`);
  const det = await detalhamento.executar({ codigos: pendentes });
  console.log(`Detalhamento: ${det.total} processadas, ${det.erros} erros`);

  console.log(`\nPronto em ${((Date.now() - t0) / 60000).toFixed(0)} min.`);
  console.log('BI e site público NÃO foram tocados (escopo-publicavel.js).');
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
