#!/usr/bin/env node
// Escreve site/observatorio/feed-detalhes.json — a ficha das ações e a ficha de
// quem coordena, para o feed abrir sob demanda.
//
//     node scripts/gerar-feed-detalhes.js
//
// POR QUE UM ARQUIVO SEPARADO
// O feed carrega feed.json (300 KB) de cara, no telefone, muitas vezes no 4G.
// dados.json tem 2,3 MB — baixar aquilo só para o caso de alguém tocar em
// "Detalhes" seria cobrar o preço de todo mundo pelo uso de poucos. Então aqui
// se faz uma cópia magra: só os campos que o painel mostra, com as chaves
// curtas, e a página só busca este arquivo quando o primeiro painel abre.
//
// NÃO HÁ NÚMERO NOVO AQUI. Tudo sai de dados.json, que é o acervo já conferido
// pela coleta pesada. Este script não fala com o SIGAA nem com o banco: lê um
// arquivo e escreve outro, então pode rodar quantas vezes quiser.
//
// PRIVACIDADE
// A ficha de pessoa existe só para QUEM COORDENA — função pública, nome e
// retrato liberados pela PROEX em 03/12/2026. Membro de equipe e estudante
// continuam só na contagem, aqui como em todo o resto do site. Por isso o
// índice de pessoas se monta a partir do campo `coord`, e de mais nenhum.

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const DADOS = path.join(RAIZ, 'dados.json');
const SAIDA = path.join(RAIZ, 'feed-detalhes.json');

// Nome sem acento, em maiúsculas: é a chave que casa o nome vindo da agenda
// (que escreve em caixa alta) com o nome do acervo (que escreve capitalizado).
const chaveDePessoa = (nome) => String(nome || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/\s+/g, ' ').trim();

// O ODS vem como "7 - Energia Limpa e Acessível"; guarda-se só o número, e a
// página sabe o nome dos dezessete.
const numeroDoOds = (txt) => {
  const m = String(txt || '').match(/^\s*(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 17 ? n : null;
};

// O painel mostra o título em duas ou três linhas; guardar 400 caracteres só
// engorda o arquivo para ninguém ver. 130 corta menos de 5% dos títulos.
const cortar = (txt) => {
  const t = String(txt || '').trim();
  return t.length > 130 ? t.slice(0, 129).trimEnd() + '…' : t;
};

const inteiro = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

function gerar() {
  if (!fs.existsSync(DADOS)) {
    throw new Error('não achei site/observatorio/dados.json; rode antes node scripts/gerar-dados-observatorio.js');
  }
  const base = JSON.parse(fs.readFileSync(DADOS, 'utf8'));
  const acoesBase = Array.isArray(base.acoes) ? base.acoes : [];
  const publicos = (base.publicos || []).map((p) => p && p.nome).filter(Boolean);

  const acoes = {};
  const pessoas = {};

  acoesBase.forEach((a) => {
    if (!a || !a.cod) return;

    const equipe = [inteiro(a.memDoc), inteiro(a.memDis), inteiro(a.memServ), inteiro(a.memExt)];
    const ficha = {
      tt: cortar(a.tit),
      ti: a.tipo || '',
      te: a.tipoEsp || '',
      an: Number(a.ano) || null,
      me: Number(a.mes) || null,
      si: a.sit || '',
      cp: a.campus || '',
      ar: a.area || '',
      ch: inteiro(a.ch),
    };
    const muns = [...new Set((a.mun || []).filter(Boolean))];
    if (muns.length) ficha.mu = muns;
    if (equipe.some(Boolean)) ficha.eq = equipe;
    // Participações só existem onde houve lista; zero aqui significa "não
    // medido", e a página diz isso em palavras em vez de mostrar um zero.
    if (inteiro(a.partTotal)) {
      ficha.pt = inteiro(a.partTotal);
      ficha.px = inteiro(a.partExt);
    }
    if (inteiro(a.pub)) ficha.pb = inteiro(a.pub);
    const pubs = (a.pubs || []).map(Number).filter((i) => Number.isInteger(i) && publicos[i]);
    if (pubs.length) ficha.pu = [...new Set(pubs)];
    const ods = (a.ods || []).map(numeroDoOds).filter(Boolean);
    if (ods.length) ficha.od = [...new Set(ods)].sort((x, y) => x - y);

    acoes[a.cod] = ficha;

    const chave = chaveDePessoa(a.coord);
    if (!chave) return;
    if (!pessoas[chave]) pessoas[chave] = { n: a.coord, v: a.coordVinc || '', a: [] };
    // O nome capitalizado do acervo é melhor de ler que o CAIXA ALTA da agenda.
    if (a.coord && a.coord.length && a.coord !== a.coord.toUpperCase()) pessoas[chave].n = a.coord;
    pessoas[chave].a.push(a.cod);
  });

  // Da mais recente para a mais antiga: é assim que a ficha mostra.
  Object.values(pessoas).forEach((p) => {
    p.a.sort((x, y) => {
      const ax = acoes[x], ay = acoes[y];
      return (ay.an || 0) - (ax.an || 0) || (ay.me || 0) - (ax.me || 0);
    });
  });

  const saida = {
    geradoEm: new Date().toISOString().slice(0, 10),
    oQueE: 'Ficha das ações e de quem coordena, para o feed abrir sob demanda. Cópia magra de dados.json; nenhum número novo.',
    comoRefazer: 'node scripts/gerar-feed-detalhes.js',
    publicos,
    acoes,
    pessoas,
  };

  fs.writeFileSync(SAIDA, JSON.stringify(saida) + '\n');

  const kb = (fs.statSync(SAIDA).size / 1024).toFixed(0);
  const comParte = Object.values(acoes).filter((f) => f.pt).length;
  console.log(`feed-detalhes.json: ${Object.keys(acoes).length} ações, ${Object.keys(pessoas).length} pessoas na coordenação, ${kb} KB`);
  console.log(`  com lista de participantes: ${comParte}`);
  console.log(`  com área temática: ${Object.values(acoes).filter((f) => f.ar).length}`);
  console.log(`  com ODS declarado: ${Object.values(acoes).filter((f) => f.od).length}`);
  return saida;
}

if (require.main === module) {
  try {
    gerar();
  } catch (e) {
    console.error('falhou:', e.message);
    process.exit(1);
  }
}

module.exports = { gerar, chaveDePessoa };
