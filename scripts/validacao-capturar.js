#!/usr/bin/env node
// Validação por amostra — passo 2: guardar a página do SIGAA de cada ação sorteada.
//
// Uso:  node scripts/validacao-capturar.js --rodada=2026-12 --abrir-sigaa
//
// ATENÇÃO — este passo ABRE O SIGAA e é uma coleta de verdade:
//   · faz login com a conta do robô e ocupa a trava do SIGAA enquanto roda;
//   · relê as ações sorteadas e regrava a ficha delas no banco, como qualquer
//     coleta (se nada mudou no SIGAA, o banco fica igual);
//   · NÃO refaz os dados do BI nem publica o site.
// Por isso só roda com --abrir-sigaa escrito, e nunca junto com outra coleta.
//
// O QUE FICA: em data-privado/validacao/<rodada>/bruto/, um arquivo
// <CÓDIGO>.txt com o texto da ficha como o robô o recebeu, e `_indice.jsonl`
// com a hora de cada captura. É a "foto" contra a qual as avaliadoras
// conferem quando a tela ao vivo já mudou — a prática de guardar o dado bruto
// ao lado do dado lido é de Boegershausen et al. (2022).
//
// O texto traz nome e e-mail de gente de verdade: a pasta fica em
// data-privado, que não vai para o repositório.
//
// É retomável: página já guardada não é regravada. Se a coleta cair, rode de
// novo — o que falta é só o que ainda não tem arquivo.

const fs = require('fs');
const path = require('path');

const arg = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
};
const RODADA = arg('rodada');
if (!RODADA) { console.error('Informe a rodada: --rodada=2026-12'); process.exit(1); }

const raiz = path.join(__dirname, '..');
const pasta = path.join(raiz, 'data-privado', 'validacao', RODADA);
const arqCodigos = path.join(pasta, 'codigos.txt');
if (!fs.existsSync(arqCodigos)) {
  console.error(`Não achei ${arqCodigos}. Rode antes: node scripts/validacao-sortear.js --rodada=${RODADA}`);
  process.exit(1);
}
const bruto = path.join(pasta, 'bruto');
fs.mkdirSync(bruto, { recursive: true });

const todos = fs.readFileSync(arqCodigos, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const jaTem = new Set(fs.readdirSync(bruto).filter((n) => n.endsWith('.txt')).map((n) => n.replace(/\.txt$/, '')));
const faltam = todos.filter((c) => !jaTem.has(c));

console.log(`=== Captura da rodada ${RODADA} ===`);
console.log(`Sorteadas: ${todos.length} · já guardadas: ${todos.length - faltam.length} · faltam: ${faltam.length}`);
if (!faltam.length) { console.log('Nada a capturar.'); process.exit(0); }

if (!process.argv.includes('--abrir-sigaa')) {
  console.log('\nEnsaio: nada foi aberto. Este passo faz login no SIGAA e regrava a ficha dessas ações no banco.');
  console.log('Para rodar de verdade, com o SIGAA livre:  node scripts/validacao-capturar.js --rodada=' + RODADA + ' --abrir-sigaa');
  process.exit(0);
}

// As variáveis precisam existir ANTES de o módulo de amostras ser carregado.
process.env.AMOSTRAS_FICHA_DIR = bruto;
process.env.AMOSTRAS_FICHA_LIMITE = String(todos.length + 10);
process.env.AMOSTRAS_FICHA_INDICE = '1';
require('dotenv').config();
const detalhamento = require('../src/historico/detalhamento');

(async () => {
  const t0 = Date.now();
  const det = await detalhamento.executar({ codigos: faltam });
  const agora = fs.readdirSync(bruto).filter((n) => n.endsWith('.txt')).length;
  console.log(`\nColeta: ${det.total} processadas, ${det.erros} erros · páginas guardadas: ${agora} de ${todos.length} · ${((Date.now() - t0) / 60000).toFixed(0)} min`);
  if (agora < todos.length) console.log('Ficaram ações sem página guardada: rode de novo para completar.');
  console.log('BI e site público NÃO foram tocados.');
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
