#!/usr/bin/env node
// Validação por amostra — passo 3: comparar as duas planilhas e fazer a conta.
//
// Uso:  node scripts/validacao-calcular.js --rodada=2026-12 [--publicar]
//
// Lê avaliadora-A.xlsx e avaliadora-B.xlsx (e desempate.xlsx, se existir) em
// data-privado/validacao/<rodada>/ e grava, na mesma pasta:
//   resultado.json     a conta completa, com os erros e as divergências
//   divergencias.xlsx  as linhas em que as duas discordaram, para o desempate
//
// Com --publicar grava também site/observatorio/qualidade.json — só as
// contas, sem código de ação nem valor de campo. Sem a opção, o site não muda.
// E só publica rodada fechada: com divergência ou linha em branco, recusa.

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { calcular, resultadoPublico } = require('../src/historico/validacao-amostra');

const arg = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
};
const RODADA = arg('rodada');
const PUBLICAR = process.argv.includes('--publicar');
if (!RODADA) { console.error('Informe a rodada: --rodada=2026-12'); process.exit(1); }

const raiz = path.join(__dirname, '..');
const pasta = path.join(raiz, 'data-privado', 'validacao', RODADA);

function ler(nome, obrigatoria = true) {
  const arq = path.join(pasta, nome);
  if (!fs.existsSync(arq)) {
    if (!obrigatoria) return [];
    console.error(`Não achei ${arq}`); process.exit(1);
  }
  const wb = XLSX.readFile(arq);
  const ws = wb.Sheets['Conferência'] || wb.Sheets[wb.SheetNames[wb.SheetNames.length - 1]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }).slice(1)
    .filter((l) => l[0] && l[7])
    .map((l) => ({ codigo: String(l[0]).trim(), campo: l[1], valorPublicado: l[2], confere: l[3], valorCorreto: String(l[4] || '').trim(), obs: l[5], criterio: l[6], campoId: String(l[7]).trim() }));
}

const amostra = JSON.parse(fs.readFileSync(path.join(pasta, 'amostra.json'), 'utf8'));
const r = calcular({ avaliadoraA: ler('avaliadora-A.xlsx'), avaliadoraB: ler('avaliadora-B.xlsx'), desempate: ler('desempate.xlsx', false) });

const pct = (v) => (v == null ? '—' : (v * 100).toFixed(1).replace('.', ',') + '%');
const ic = (i) => (i ? `${pct(i.de)} a ${pct(i.ate)}` : '—');

console.log(`=== Validação por amostra · rodada ${RODADA} ===`);
console.log(`Ações sorteadas: ${r.acoes.sorteadas} · conferidas por inteiro: ${r.acoes.conferidasPorInteiro} · sem nenhum erro: ${r.acoes.semNenhumErro} (${pct(r.acoes.taxa)}; margem ${ic(r.acoes.intervalo)})`);
console.log(`Campos conferidos: ${r.geral.conferidos} de ${r.geral.sorteados} · certos: ${r.geral.certos} · erros: ${r.geral.erros} · pendentes: ${r.geral.pendentes} · em branco: ${r.geral.semResposta}`);
console.log('\nPor campo (certos ÷ conferidos; margem de erro a 95%):');
r.porCampo.forEach((c) => console.log(`  ${c.campo.padEnd(28)} ${String(c.certos).padStart(4)} / ${String(c.conferidos).padEnd(4)} ${pct(c.taxa).padStart(7)}   ${ic(c.intervalo)}${c.pendentes ? `   (${c.pendentes} pendentes)` : ''}`));
const dec = (v, casas = 2) => (v == null ? '—' : v.toFixed(casas).replace('.', ','));
console.log(`\nConcordância entre os dois avaliadores (antes de qualquer desempate): ${r.concordancia.iguais} de ${r.concordancia.comparados} (${pct(r.concordancia.taxa)}) · alfa de Krippendorff ${dec(r.concordancia.alfa)} · kappa de Cohen ${dec(r.concordancia.kappa)}`);
const d = r.desempenho;
console.log(`Desempenho da extração: precisão ${pct(d.precisao)} · revocação ${pct(d.revocacao)} · F1 ${dec(d.f1, 3)}   (certos ${d.certos} · valores a mais ou trocados ${d.sobras} · valores que faltaram ou trocados ${d.faltas})`);

const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Belem' });
let capturadoEm = null;
try {
  const linhas = fs.readFileSync(path.join(pasta, 'bruto', '_indice.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  capturadoEm = linhas.map((l) => l.capturadoEm).sort()[0].slice(0, 10);
} catch (e) { /* captura ainda não feita: a conferência foi contra a tela ao vivo */ }

fs.writeFileSync(path.join(pasta, 'resultado.json'), JSON.stringify({ rodada: RODADA, calculadoEm: hoje, semente: amostra.semente, capturadoEm, ...r, itens: undefined }, null, 2), 'utf8');

if (r.divergentes.length) {
  const cab = ['Código', 'Campo', 'Valor publicado no Observatório', 'Confere com o SIGAA? (S/N)', 'Se N: valor correto no SIGAA', 'Observação', 'A marcou', 'campoId', 'B marcou'];
  const ws = XLSX.utils.aoa_to_sheet([cab, ...r.divergentes.map((d) => [d.codigo, d.campo, d.valorPublicado, '', '', '', d.a, d.campoId, d.b])]);
  ws['!cols'] = [{ wch: 13 }, { wch: 26 }, { wch: 70 }, { wch: 14 }, { wch: 40 }, { wch: 30 }, { wch: 9 }, { hidden: true }, { wch: 9 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Conferência');
  XLSX.writeFile(wb, path.join(pasta, 'divergencias.xlsx'));
  console.log(`\n${r.divergentes.length} linhas divergentes gravadas em divergencias.xlsx.`);
  console.log('Quem desempata preenche as colunas D e E, salva como desempate.xlsx e a conta é refeita.');
}
if (r.erros.length) {
  console.log(`\nErros confirmados (${r.erros.length}) — os primeiros:`);
  r.erros.slice(0, 15).forEach((e) => console.log(`  ${e.codigo} · ${e.campo}: publicado "${String(e.valorPublicado).slice(0, 50)}" · no SIGAA "${String(e.valorCorreto).slice(0, 50)}"`));
}

if (PUBLICAR) {
  if (r.geral.pendentes || r.geral.semResposta) {
    console.error(`\nNão publiquei: há ${r.geral.pendentes} divergências e ${r.geral.semResposta} linhas em branco. Rodada aberta não vai ao site.`);
    process.exit(1);
  }
  const pub = resultadoPublico(r, { rodada: RODADA, conferidoEm: hoje, semente: amostra.semente, capturadoEm });
  fs.writeFileSync(path.join(raiz, 'site', 'observatorio', 'qualidade.json'), JSON.stringify(pub, null, 2) + '\n', 'utf8');
  console.log('\nGravado site/observatorio/qualidade.json (só contas). Falta o commit e o envio.');
} else {
  console.log('\nO site não foi tocado. Para levar as contas à página de qualidade: --publicar');
}
