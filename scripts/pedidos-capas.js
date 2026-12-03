#!/usr/bin/env node
// Escreve a folha de pedidos das capas, para gerar as imagens à MÃO.
//
//     node scripts/pedidos-capas.js                 as 20 que mais vestem o feed
//     node scripts/pedidos-capas.js --quantas=40
//     node scripts/pedidos-capas.js --estilo=ilustracao
//
// Não chama serviço nenhum e não gasta nada: só lê a agenda e escreve um
// arquivo de texto com um pedido por família, na ordem de quem veste mais
// cartões. A pessoa cola cada pedido no ChatGPT, baixa a imagem e salva na
// pasta de capas com o nome que a folha manda.
//
// DEPOIS DE SALVAR AS IMAGENS, rode `node scripts/indexar-capas.js`.

const fs = require('fs');
const path = require('path');
const { montarFila, lerPasta } = require('./gerar-capas');
const { folhaDePedidos } = require('../src/historico/folha-pedidos');
const { FAMILIAS } = require('../src/historico/familias-capa');

const RAIZ = path.join(__dirname, '..');
const FEED = path.join(RAIZ, 'site', 'observatorio', 'feed.json');
const PASTA_CAPAS = path.join(RAIZ, 'site', 'observatorio', 'capas');
const SAIDA = path.join(RAIZ, 'data-privado', 'pedidos-capas.md');

function escrever({ quantas = 20, estilo = 'foto' } = {}) {
  const feed = JSON.parse(fs.readFileSync(FEED, 'utf8'));
  // Teto 1: nesta primeira volta cada família ganha UMA imagem. Quem já tem
  // alguma na pasta nem aparece, para ninguém refazer trabalho feito.
  const fila = montarFila({ acoes: feed.acoes, hoje: feed.hoje, pasta: PASTA_CAPAS, teto: 1 });
  const { pedidos, cobertura, totalComFamilia } = folhaDePedidos({ acoes: feed.acoes, fila, quantas, estilo });

  const naPasta = Object.values(lerPasta(PASTA_CAPAS)).reduce((s, v) => s + v.length, 0);
  const pct = totalComFamilia ? Math.round((cobertura / totalComFamilia) * 100) : 0;

  const linhas = [];
  linhas.push('# Pedidos de capa — para gerar à mão no ChatGPT');
  linhas.push('');
  linhas.push(`Agenda de ${feed.hoje}. São **${pedidos.length} imagens** e elas vestem`);
  linhas.push(`**${cobertura} dos ${totalComFamilia} cartões** com família na agenda (${pct}%).`);
  linhas.push(`Hoje a pasta de capas tem ${naPasta} imagem(ns), de ${FAMILIAS.length} famílias possíveis.`);
  linhas.push('');
  linhas.push('## Como usar');
  linhas.push('');
  linhas.push('1. Abra o ChatGPT e cole o texto do pedido (só o que está na caixa cinza).');
  linhas.push('2. Baixe a imagem que ele devolver.');
  linhas.push('3. Renomeie com o **nome do arquivo** indicado e salve em `site/observatorio/capas/`.');
  linhas.push('4. No fim de tudo, rode `node scripts/indexar-capas.js`.');
  linhas.push('');
  linhas.push('**Antes de colar, dê uma olhada.** A frase que começa com *The scene should');
  linhas.push('evoke* carrega o título de uma ação de verdade. Apague **só essa frase** quando:');
  linhas.push('');
  linhas.push('- o título não tiver nada a ver com o nome da família (acontece — um curso de');
  linhas.push('  ovos foi parar em "Administração"), ou');
  linhas.push('- o ChatGPT recusar o pedido, o que é comum quando o título cita uma obra ou');
  linhas.push('  uma pessoa real.');
  linhas.push('');
  linhas.push('Sem essa frase sai a capa genérica da família, que veste os cartões igual.');
  linhas.push('');
  linhas.push('A imagem é vertical (retrato) e o cartão tem letra **em cima e embaixo**:');
  linhas.push('a busca e as abas no alto, o título e o botão no pé. O assunto tem que ficar');
  linhas.push('**centrado na faixa do meio alto**, sem encostar em nenhuma das duas bordas.');
  linhas.push('');
  linhas.push('---');
  linhas.push('');

  pedidos.forEach((p, i) => {
    linhas.push(`## ${i + 1}. ${p.rotulo}`);
    linhas.push('');
    linhas.push(`**Nome do arquivo:** \`${p.arquivo}\`  `);
    linhas.push(`**Veste:** ${p.cobre} ação(ões) da agenda  `);
    linhas.push(`**Inspirada em:** ${p.titulo}`);
    linhas.push('');
    linhas.push('```');
    linhas.push(p.prompt);
    linhas.push('```');
    linhas.push('');
  });

  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, linhas.join('\n'));
  return { arquivo: SAIDA, pedidos: pedidos.length, cobertura, totalComFamilia, pct };
}

if (require.main === module) {
  const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').split('=')[1];
  const r = escrever({ quantas: Number(arg('quantas')) || 20, estilo: arg('estilo') || 'foto' });
  console.log(`folha escrita: ${r.arquivo}`);
  console.log(`  ${r.pedidos} pedidos, vestindo ${r.cobertura} de ${r.totalComFamilia} cartões (${r.pct}%)`);
}

module.exports = { escrever };
