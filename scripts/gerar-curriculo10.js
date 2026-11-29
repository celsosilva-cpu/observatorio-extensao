#!/usr/bin/env node
/**
 * Recalcula SÓ o bloco `curriculo10` (o 10% da curricularização por curso) e
 * mescla em site/observatorio/curricularizacao.json.
 *
 * NÃO precisa de Supabase nem do robô — usa o lookup src/historico/matrizes-extensao.js
 * (denominador do SIGAA + numerador do PPC). Serve pra testar/atualizar o painel
 * sem rodar o gerador completo.
 *
 * Uso:  node scripts/gerar-curriculo10.js
 */
const fs = require('fs');
const path = require('path');
const { curriculo10 } = require('../src/historico/matrizes-extensao');

const arq = path.join(__dirname, '..', 'site', 'observatorio', 'curricularizacao.json');
const dados = JSON.parse(fs.readFileSync(arq, 'utf8'));
dados.curriculo10 = curriculo10();
fs.writeFileSync(arq, JSON.stringify(dados));

console.log(`curriculo10 atualizado: ${dados.curriculo10.length} curso(s)`);
dados.curriculo10.forEach((c) =>
  console.log(`  ${c.curso} (${c.campus}) · ${c.chExtensao ?? '—'}/${c.chTotal ?? '—'}h = ${c.pct ?? '—'}%  [${c.status}]`)
);
