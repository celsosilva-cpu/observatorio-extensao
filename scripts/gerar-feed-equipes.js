#!/usr/bin/env node
// Escreve site/observatorio/feed-equipes.json — quem está na equipe de cada
// ação da agenda, para o feed abrir ao toque nos círculos.
//
//     node scripts/gerar-feed-equipes.js
//
// DE ONDE VEM
// Da mesma tabela que alimenta o feed (agenda_publica), campo `equipe`: a
// lista que o SIGAA mostra na tela "Membros da Ação", com nome, categoria,
// função e o endereço do retrato. Nada é inventado nem recalculado aqui.
//
// QUEM APARECE POR NOME
// Todo mundo da equipe. Até 03/12/2026 o feed mostrava só contagem e as
// iniciais de quem exerce função pública — estudante e membro de equipe
// ficavam no anonimato. Em 04/12/2026 o Celso informou que a PROEX autoriza
// mostrar as pessoas da equipe, e esta lista passou a sair com nome. Se a
// autorização mudar, basta parar de rodar este gerador e apagar o arquivo: o
// cartão volta sozinho a mostrar só a contagem.
//
// O RETRATO só entra quando a cópia pequena JÁ ESTÁ no site, em
// site/observatorio/retratos/. Hoje o robô baixa só os de quem coordena, então
// quase todo mundo sai com as iniciais. Assim a página nunca aponta para
// imagem que não existe.
//
// POR QUE UM ARQUIVO SEPARADO, e não dentro de feed.json: são 10 mil pessoas.
// Cobrar isso de quem só desliza o feed seria errado. Este arquivo só é
// baixado quando a primeira lista de equipe abre.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'site', 'observatorio', 'feed-equipes.json');
const RETRATOS = path.join(RAIZ, 'site', 'observatorio', 'retratos');

// A ordem importa: é o índice que vai para o arquivo.
const CATEGORIAS = ['docente', 'discente', 'servidor', 'externo'];

function indiceDaCategoria(texto) {
  const c = String(texto || '').toUpperCase();
  if (c.includes('DOCENTE')) return 0;
  if (c.includes('DISCENTE')) return 1;
  if (c.includes('SERVIDOR') || c.includes('TECNICO') || c.includes('TÉCNICO')) return 2;
  return 3;
}

// Do endereço do SIGAA, só o número da foto — igual ao que src/agenda/retrato.js
// faz para a coordenação. Endereço de outro site devolve null.
function idDaFoto(endereco) {
  const m = /^https:\/\/sigaa\.ufra\.edu\.br\/shared\/verFoto\?idFoto=([0-9]+)&key=[0-9a-f]{8,64}$/i
    .exec(String(endereco ?? ''));
  return m ? m[1] : null;
}

async function buscarTudo(cliente, tabela, colunas) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await cliente.from(tabela).select(colunas).range(de, de + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

async function gerar({ cliente = null, log = console } = {}) {
  const c = cliente || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
  const todas = await buscarTudo(c, 'agenda_publica', 'sigaa_id, equipe, saiu_do_ar_em, detalhe_em');
  // O mesmo recorte do feed: fora quem saiu do ar e quem ainda não teve a
  // ficha lida. Publicar equipe de ação que o cartão não mostra não serve.
  const agenda = todas.filter((a) => !a.saiu_do_ar_em && a.detalhe_em);

  const funcoes = [];
  const indiceDaFuncao = (texto) => {
    const f = String(texto || '').trim();
    if (!f) return -1;
    let i = funcoes.indexOf(f);
    if (i < 0) { funcoes.push(f); i = funcoes.length - 1; }
    return i;
  };

  const temRetrato = (id) => !!id && fs.existsSync(path.join(RETRATOS, `${id}.png`));

  const acoes = {};
  let pessoas = 0;
  let comRosto = 0;
  for (const a of agenda) {
    const lista = Array.isArray(a.equipe) ? a.equipe : [];
    if (!lista.length) continue;
    acoes[String(a.sigaa_id)] = lista.map((p) => {
      pessoas += 1;
      const id = idDaFoto(p.foto);
      const rosto = temRetrato(id) ? id : null;
      if (rosto) comRosto += 1;
      return [String(p.nome || '').trim(), indiceDaCategoria(p.categoria), indiceDaFuncao(p.funcao), rosto];
    });
  }

  const saida = {
    geradoEm: new Date().toISOString().slice(0, 10),
    oQueE: 'Quem está na equipe de cada ação da agenda, para o feed abrir ao toque. Vem de agenda_publica.equipe; nada é recalculado.',
    comoRefazer: 'node scripts/gerar-feed-equipes.js',
    categorias: CATEGORIAS,
    funcoes,
    acoes,
  };
  fs.writeFileSync(SAIDA, JSON.stringify(saida) + '\n');

  const kb = (fs.statSync(SAIDA).size / 1024).toFixed(0);
  log.log(`feed-equipes.json: ${Object.keys(acoes).length} ações, ${pessoas} pessoas, ${kb} KB`);
  log.log(`  com retrato já no site: ${comRosto}`);
  log.log(`  funções distintas: ${funcoes.length}`);
  return saida;
}

if (require.main === module) {
  gerar().catch((e) => { console.error('falhou:', e.message); process.exit(1); });
}

module.exports = { gerar, indiceDaCategoria, idDaFoto, CATEGORIAS };
