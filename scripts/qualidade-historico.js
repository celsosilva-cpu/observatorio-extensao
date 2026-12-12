#!/usr/bin/env node
// Histórico da cobertura: aplica a medida de HOJE a cada versão do dados.json
// que já foi publicada, e grava um ponto por dia em qualidade-historico.json.
//
// Uso:  node scripts/qualidade-historico.js [pasta-de-repositório ...]
// Sem argumento, lê só este repositório. As versões anteriores a 28/11/2026
// estão no repositório de origem do projeto; passe a pasta dele também para
// refazer a série inteira.
//
// Só entra o que é comparável no tempo: ações lidas ÷ ações que a busca do
// SIGAA devolveu. Preenchimento de campo e regras ficam de fora, porque o
// formato do arquivo mudou e a comparação com versões antigas seria falsa.

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { calcularQualidade } = require('../site/observatorio/qualidade.js');

const ARQUIVO = 'site/observatorio/dados.json';
const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'qualidade-historico.json');

function git(repo, args) {
  return execFileSync('git', ['-C', repo].concat(args), { encoding: 'utf8', maxBuffer: 1024 * 1024 * 512 });
}

function pontosDe(repo) {
  const linhas = git(repo, ['log', '--format=%H %ad', '--date=short', '--', ARQUIVO]).trim().split('\n').filter(Boolean);
  const pontos = [];
  linhas.forEach(function (linha) {
    const partes = linha.split(' ');
    let dados;
    try { dados = JSON.parse(git(repo, ['show', partes[0] + ':' + ARQUIVO])); } catch (e) { return; }
    const q = calcularQualidade(dados);
    let lidas = 0, achadas = 0;
    q.anos.forEach(function (a) { lidas += a.acoes.certos || 0; achadas += a.acoes.avaliados || 0; });
    if (!achadas) return;
    pontos.push({ data: partes[1], total: q.total, lidas: lidas, achadas: achadas });
  });
  return pontos; // do mais novo para o mais antigo
}

function montar(repos) {
  const porDia = {};
  repos.forEach(function (repo) {
    // Percorre do mais antigo para o mais novo: fica a última versão de cada dia.
    pontosDe(repo).reverse().forEach(function (p) { porDia[p.data] = p; });
  });
  return Object.keys(porDia).sort().map(function (d) { return porDia[d]; });
}

if (require.main === module) {
  const repos = process.argv.slice(2);
  if (!repos.length) repos.push(path.join(__dirname, '..'));
  const pontos = montar(repos);
  const saida = {
    nota: 'Cobertura da população em cada versão publicada do dados.json: ações lidas ÷ ações devolvidas pela busca do SIGAA. Um ponto por dia (a última versão do dia). Gerado por scripts/qualidade-historico.js.',
    pontos: pontos
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 1) + '\n');
  console.log(pontos.length + ' pontos, de ' + pontos[0].data + ' a ' + pontos[pontos.length - 1].data);
}

module.exports = { montar: montar };
