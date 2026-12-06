#!/usr/bin/env node
// Escreve site/observatorio/feed.json — o que a página do feed carrega.
//
//     node scripts/gerar-feed.js
//
// O FEED É A AGENDA, NÃO O ACERVO
// Este arquivo NÃO traz as 2.333 ações já realizadas: para isso o Observatório
// tem nove páginas. Ele traz o que o portal público do SIGAA está anunciando —
// inscrição aberta, em cartaz, e o que acabou de acontecer. Quem junta isso é o
// robô da agenda (scripts/coletar-agenda.js), todo dia às 8h; aqui só se dá a
// forma que a tela precisa.
//
// DE ONDE VEM CADA COISA
//   agenda_publica → tudo o que o portal público mostra: título, coordenação,
//                    período, prazo de inscrição, vagas, carga horária,
//                    resumo, equipe, fotos reais da ação.
//   bi_acoes       → o CÓDIGO da ação (EV001-2026). O portal público não o
//                    mostra; o acervo sabe, pelo id interno do SIGAA.
//   dados.json     → os números CONFERIDOS de quem já passou pela coleta
//                    pesada: participações de verdade, não estimativa.
//   familias-capa  → a família do título, que escolhe a capa.
//   formato-acao   → se a ação é feira ou oficina; nessas, a capa sai do
//                    formato e não do assunto.
//   campus.js      → de que campus é a ação, pela unidade proponente.
//
// PRIVACIDADE
// A tabela da agenda guarda a equipe com nome, inclusive de estudantes. Daqui
// sai o nome de quem coordena e de quem é docente ou servidor (função pública)
// e, do resto, só contagem. O RETRATO: o rosto de quem COORDENA (autorizado
// pela PROEX em 03/12/2026) e, desde 06/12/2026, o de alguém da equipe no
// maço do cartão — autorização escrita da PROEX para a equipe inteira,
// informada pelo Celso. O cartão leva só o rosto e as iniciais; o nome de
// estudante continua fora do cartão. Quem tem foto escolhida à mão em
// fotos-coordenacao.js continua com ela; a página resolve essa preferência.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { familiaDoTitulo } = require('../src/historico/familias-capa');
const { formatoDaAcao } = require('../src/historico/formato-acao');
const { textoDoSigaa } = require('../site/observatorio/feed.js');
const { campusDeUnidade } = require('../src/historico/campus');
const { retratoDaAcao, retratosDaEquipe } = require('../src/agenda/retrato');
const { hojeEmBelem } = require('./coletar-agenda');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const DADOS = path.join(RAIZ, 'dados.json');
const SAIDA = path.join(RAIZ, 'feed.json');
const PASSO = 1000;
const AVATARES = 4;   // quantas iniciais o cartão mostra antes do "+N"

// O Supabase devolve no máximo 1.000 linhas por vez; sem paginar, uma tabela
// maior vira 1.000 e ninguém percebe — já aconteceu antes neste projeto.
async function buscarTudo(cliente, tabela, colunas) {
  const tudo = [];
  for (let de = 0; ; de += PASSO) {
    const { data, error } = await cliente.from(tabela).select(colunas).range(de, de + PASSO - 1);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    tudo.push(...data);
    if (data.length < PASSO) return tudo;
  }
}

function iniciais(nome) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return null;
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

// A equipe, do jeito que pode ir para uma página aberta: contagem de todos, e
// iniciais só de quem exerce função pública.
function resumirEquipe(equipe, coordenacao) {
  const lista = Array.isArray(equipe) ? equipe : [];
  const conta = { doc: 0, dis: 0, serv: 0, ext: 0 };
  const publicos = [];

  for (const p of lista) {
    const cat = String(p.categoria || '').toUpperCase();
    if (cat.includes('DOCENTE')) { conta.doc += 1; publicos.push(p.nome); } else if (cat.includes('DISCENTE')) { conta.dis += 1; } else if (cat.includes('SERVIDOR') || cat.includes('TECNICO') || cat.includes('TÉCNICO')) { conta.serv += 1; publicos.push(p.nome); } else { conta.ext += 1; }
  }

  // Quem coordena vem primeiro, e nunca repetido.
  const ordem = [coordenacao, ...publicos].filter(Boolean);
  const vistos = new Set();
  const avat = [];
  for (const nome of ordem) {
    const ini = iniciais(nome);
    if (ini && !vistos.has(nome)) { vistos.add(nome); avat.push(ini); }
    if (avat.length >= AVATARES) break;
  }

  return { eq: { ...conta, total: lista.length }, avat };
}

async function gerar() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error('faltam SUPABASE_URL e SUPABASE_KEY no .env');
  const cliente = createClient(url, key);

  const hoje = hojeEmBelem();

  // ── a agenda ──────────────────────────────────────────────────────────────
  const todas = await buscarTudo(cliente, 'agenda_publica', '*');
  // Fora do feed: quem saiu do ar (o portal não anuncia mais) e quem ainda não
  // teve a ficha lida (sem data, o cartão não sabe em que aba fica).
  const agenda = todas.filter((a) => !a.saiu_do_ar_em && a.detalhe_em);

  // ── o que o acervo já sabe sobre essas mesmas ações ───────────────────────
  const bi = await buscarTudo(cliente, 'bi_acoes', 'codigo, sigaa_id');
  const codigoPorId = new Map(bi.filter((b) => b.sigaa_id).map((b) => [String(b.sigaa_id), b.codigo]));

  let conferidas = new Map();
  if (fs.existsSync(DADOS)) {
    const dados = JSON.parse(fs.readFileSync(DADOS, 'utf8'));
    conferidas = new Map((dados.acoes || []).map((a) => [a.cod, a]));
  }

  let semFamilia = 0;
  let comLinhaDeFoto = 0;
  let noAcervo = 0;
  let comRetrato = 0;
  let retratoNaoBaixado = 0;

  // O retrato só entra no feed se a cópia pequena JÁ ESTIVER no site
  // (scripts/baixar-retratos.js a põe lá, antes deste gerador). Assim a página
  // nunca aponta para uma imagem que não existe: sem arquivo, ficam as iniciais.
  const temNoSite = (arquivo) => !!arquivo && fs.existsSync(path.join(RAIZ, ...arquivo.split('/')));

  const acoes = agenda.map((a) => {
    const cod = codigoPorId.get(String(a.sigaa_id)) || null;
    const doAcervo = cod ? conferidas.get(cod) : null;
    const fam = familiaDoTitulo(a.titulo);
    const { eq, avat } = resumirEquipe(a.equipe, a.coordenacao || a.responsavel);
    const fotos = Array.isArray(a.fotos) ? a.fotos : [];
    const retrato = retratoDaAcao({ equipe: a.equipe, responsavel: a.coordenacao || a.responsavel });
    const rosto = retrato && temNoSite(retrato.arquivo) ? retrato.arquivo : null;
    // O MAÇO DA EQUIPE no cartão mostra um círculo de alguém do time. Vai
    // primeiro quem tem retrato já gravado no site; sem ninguém assim, fica o
    // círculo de iniciais que resumirEquipe escolheu.
    const comRosto = retratosDaEquipe({ equipe: a.equipe, responsavel: a.coordenacao || a.responsavel })
      .find((r) => !r.coordena && temNoSite(r.arquivo));
    if (comRosto && iniciais(comRosto.nome)) avat.splice(1, avat.length - 1, iniciais(comRosto.nome));
    const rosto2 = comRosto ? comRosto.arquivo : null;

    if (!fam) semFamilia += 1;
    if (fotos.length) comLinhaDeFoto += 1;
    if (doAcervo) noAcervo += 1;
    if (rosto) comRetrato += 1;
    else if (retrato) retratoNaoBaixado += 1;

    return {
      sid: String(a.sigaa_id),
      cod,
      tit: textoDoSigaa(a.titulo),
      coord: a.coordenacao || a.responsavel || null,
      tipo: a.tipo || null,
      tipoEsp: a.tipo_especifico || null,
      ano: a.ano ?? null,
      ini: a.periodo_inicio || null,
      fim: a.periodo_fim || null,
      inscAte: a.inscricao_ate || null,
      vagas: a.vagas_total ? { total: a.vagas_total, restantes: a.vagas_restantes ?? null } : null,
      ch: a.carga_horaria ?? null,
      pubEst: a.publico_estimado ?? null,
      area: a.area_principal || null,
      campus: campusDeUnidade(a.unidade) || null,
      dep: a.departamento || null,
      mun: a.municipio || null,
      // O resumo e o espaço de realização ficam de FORA de propósito: o cartão
      // de celular não tem linha para eles, e os 579 resumos sozinhos dobravam
      // o tamanho do arquivo que a página baixa (de 450 KB para 921 KB). Eles
      // continuam na tabela da agenda, à espera de quem precise.
      fam,
      // O FORMATO, quando a ação é feira ou oficina (null nas outras). A
      // família diz de que a ação TRATA; o formato diz o que ela É, e nessas
      // duas é o formato que escolhe a capa. A conta é feita aqui, no gerador,
      // e não na página, para a regra morar num lugar só (src/historico/
      // formato-acao.js) — como já acontece com a família.
      fo: formatoDaAcao({ tit: a.titulo, tipoEsp: a.tipo_especifico }),
      // SEM foto do SIGAA, e não por escolha: a "Lista de Fotos" da ação tem
      // linhas, mas as imagens NÃO ABREM para quem não está logado — e nem para
      // quem está: o próprio SIGAA as serve com alt="[Foto não Encotrada!]" e
      // largura zero, e o endereço /sigaa/verArquivo responde "sessão expirada"
      // (conferido no navegador em 03/12/2026, ação 5618). As linhas ficam
      // guardadas na tabela da agenda, para sabermos quem tentou cadastrar foto;
      // aqui vai null, senão 167 cartões mostrariam imagem quebrada.
      foto: null,
      // O rosto de quem coordena, copiado do SIGAA e encolhido para o site.
      rosto,
      // O rosto do círculo da equipe (o segundo de avat), quando há.
      rosto2,
      eq,
      avat,
      // Só de quem já passou pela coleta pesada: participação CONFERIDA.
      part: doAcervo ? (doAcervo.partTotal ?? null) : null,
    };
  });

  const vistoEm = agenda.map((a) => a.visto_em).sort().pop() || null;
  const feed = {
    geradoEm: hoje,
    vistoEm,
    hoje,
    total: acoes.length,
    campi: [...new Set(acoes.map((a) => a.campus).filter(Boolean))].sort(),
    acoes,
  };

  fs.writeFileSync(SAIDA, JSON.stringify(feed) + '\n');

  const kb = (fs.statSync(SAIDA).size / 1024).toFixed(0);
  console.log(`feed.json: ${acoes.length} ações, ${kb} KB`);
  console.log(`  na agenda do portal: ${todas.length} (fora: ${todas.length - agenda.length} sem ficha ou fora do ar)`);
  console.log(`  com inscrição aberta hoje (${hoje}): ${acoes.filter((a) => a.inscAte && a.inscAte >= hoje).length}`);
  console.log(`  em cartaz ou por vir: ${acoes.filter((a) => !a.fim || a.fim >= hoje).length}`);
  console.log(`  com linha de foto no SIGAA (imagem não abre): ${comLinhaDeFoto}`);
  console.log(`  com retrato de quem coordena: ${comRetrato}` + (retratoNaoBaixado ? `  (${retratoNaoBaixado} esperando scripts/baixar-retratos.js)` : ''));
  console.log(`  já conferidas pela coleta pesada: ${noAcervo}`);
  console.log(`  sem família de capa (usam capa desenhada): ${semFamilia}`);
  return feed;
}

if (require.main === module) {
  gerar().catch((e) => {
    console.error('falhou:', e.message);
    process.exit(1);
  });
}

module.exports = { gerar, resumirEquipe };
