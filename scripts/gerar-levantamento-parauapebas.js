#!/usr/bin/env node
/**
 * Levantamento das ações de extensão em PARAUAPEBAS E ENTORNO (25/11/2026).
 *
 * O RECORTE (dois olhares somados, sem repetir ação):
 *   · o campus  — tudo que o campus Parauapebas cadastrou, onde quer que aconteça;
 *   · o território — tudo que acontece na Região de Integração Carajás (os 12
 *     municípios de regioes.js), vindo de qualquer campus.
 * Os municípios fora de Carajás que o campus alcança entram num grupo à parte
 * ("além de Carajás"): não são entorno, mas são para onde o campus vai.
 *
 * O QUE SAI
 *   docs/levantamento-parauapebas/index.html — página única, autocontida, feita
 *   de docs/levantamento-parauapebas/modelo.html + os dados embutidos.
 *
 * PRIVACIDADE (as mesmas réguas do Observatório):
 *   · nome só de quem coordena (função pública);
 *   · gênero da coordenação vem do RH, só em contagem; COR/RAÇA de quem
 *     coordena NÃO abre por campus e por isso não entra aqui;
 *   · perfil dos estudantes das equipes só em contagem, com o mesmo limiar da
 *     página de Eventos: grupo identificado com 1 a 4 pessoas sai sem número.
 *
 * COMO RODAR
 *   node scripts/gerar-levantamento-parauapebas.js
 * Só lê (dados.json, RH, perfil e a tabela acao_pessoa do Supabase).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const OBS = path.join(RAIZ, 'site', 'observatorio');
const PASTA = path.join(RAIZ, 'docs', 'levantamento-parauapebas');
const SKILL = path.join(process.env.USERPROFILE || process.env.HOME, '.claude', 'skills', 'proex-ufra-design', 'assets');

const { MUN_RI, MUN_CANON } = require(path.join(OBS, 'regioes.js'));
const { VULNERAVEIS } = require(path.join(OBS, 'ibeu.js'));
const { calcularPublico } = require(path.join(OBS, 'publico.js'));
const { MAPA_MUNICIPIOS } = require(path.join(OBS, 'mapa-municipios.js'));
const { MAPA_RI } = require(path.join(OBS, 'mapa-ri.js'));
const { cruzarCoordenacao } = require('../src/historico/coordenacao');
const { lerBaseRH } = require('./gerar-coordenacao');
const { classificarPerfil, classeIngresso } = require('../src/historico/perfil-discente');
const { nomesDiscentesDeCodigos } = require('../src/historico/equipe-discentes');

const CAMPUS = 'Parauapebas';
const SEDE = 'PARAUAPEBAS';
const RI = 'Carajás';
const LIMIAR = 5;
// 'FLORESTA' solto no SIGAA é Floresta do Araguaia (PA): o título da ação diz (EV349-2026).
const CANON_LOCAL = { 'FLORESTA': 'FLORESTA DO ARAGUAIA' };
const canon = (m) => { const u = String(m || '').trim().toUpperCase(); return CANON_LOCAL[u] || MUN_CANON[u] || u; };
const grupoDe = (m) => (m === SEDE ? 'sede' : MUN_RI[m] === RI ? 'carajas' : MUN_RI[m] ? 'alem' : 'fora');

async function lerEquipe(codigos) {
  const { createClient } = require('@supabase/supabase-js');
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY);
  const out = [];
  for (let i = 0; i < codigos.length; i += 100) {
    const lote = codigos.slice(i, i + 100);
    for (let de = 0; ; de += 1000) {
      const { data, error } = await client.from('acao_pessoa')
        .select('codigo, nome, lista, categoria, funcao').in('codigo', lote).range(de, de + 999);
      if (error) throw new Error('acao_pessoa: ' + error.message);
      out.push(...data);
      if (data.length < 1000) break;
    }
  }
  return out;
}

// As mesmas regras de scripts/nivel-perfil-discente.js (perfilPorAno), para um
// conjunto qualquer de pessoas.
const REGUAS = ['vulnerabilidade', 'indigena', 'quilombola', 'pcd', 'mulher', 'negro'];
const CLASSES = ['renda', 'ep', 'ampla', 'ampla_deduzida', 'forma_para', 'pse', 'especifico', 'sem_registro'];
function perfilDoGrupo(perfil, mapa) {
  const t = {}; REGUAS.forEach((r) => { t[r] = { sim: 0, nao: 0, sem: 0 }; });
  const cc = {}; CLASSES.forEach((k) => { cc[k] = 0; });
  let base = 0, pos = 0, semPerfil = 0;
  mapa.forEach((chaves) => {
    let grad = null, ehPos = false;
    for (const k of chaves) {
      const r = perfil[k];
      if (!r || r.estado !== 'ok') continue;
      if (r.nivel === 'pos-graduacao') { ehPos = true; break; }
      if (r.nivel === 'graduacao' && !grad) grad = r;
    }
    if (ehPos) { pos++; return; }
    if (!grad) { semPerfil++; return; }
    base++;
    const c = classificarPerfil(grad);
    REGUAS.forEach((r) => { t[r][c[r] === null ? 'sem' : c[r]]++; });
    cc[classeIngresso(grad)]++;
  });
  if (!base) return null;
  const out = { base, pos, semPerfil };
  REGUAS.forEach((r) => {
    const x = t[r];
    out[r] = x.sim >= 1 && x.sim < LIMIAR
      ? { protegido: true }
      : { pct: Math.round(1000 * x.sim / base) / 10, pctSem: Math.round(100 * x.sem / base) };
  });
  const pequena = CLASSES.some((k) => cc[k] >= 1 && cc[k] < LIMIAR);
  out.ingresso = {};
  CLASSES.forEach((k) => { out.ingresso[k] = pequena && cc[k] >= 1 && cc[k] < LIMIAR ? null : Math.round(100 * cc[k] / base); });
  return out;
}

async function main() {
  const dados = JSON.parse(fs.readFileSync(path.join(OBS, 'dados.json'), 'utf8'));
  const PUB = dados.publicos;
  const noRecorte = (a) => a.campus === CAMPUS || (a.mun || []).some((m) => MUN_RI[canon(m)] === RI);
  const brutas = [...dados.acoes, ...dados.producao].filter(noRecorte);

  const acoes = brutas.map((a) => {
    const mun = [...new Set((a.mun || []).map(canon))];
    const decl = (a.pubs || []).map((i) => PUB[i]).filter(Boolean);
    const social = decl.some((p) => p.eixo === 'Social');
    const real = a.tela && Number(a.tela.real) > 0 ? Number(a.tela.real) : 0;
    const comprov = (a.partExt || 0) > 0 || (a.memExt || 0) > 0;
    // degrau da comunidade externa (publico.js): 0 não pretende · 1 comprovada · 2 só declarada · 3 sem sinal
    const k = a.tipo === 'PRODUTO' || !social ? 0 : comprov ? 1 : real ? 2 : 3;
    return {
      c: a.cod, t: a.tit, co: a.coord, a: a.ano, tp: a.tipo, te: a.tipoEsp || '', s: a.sit, ar: a.area || '',
      cp: a.campus, mu: mun, pb: a.pubs || [], od: (a.ods || []).map((o) => parseInt(o, 10)).filter(Boolean),
      p: [a.partExt || 0, a.partDoc || 0, a.partDis || 0, a.partServ || 0],
      m: [a.memExt || 0, a.memDoc || 0, a.memDis || 0, a.memServ || 0],
      g: [a.memF || 0, a.memM || 0], v: a.vig || null, r: real, k, ch: a.ch || 0,
    };
  });

  // conferência: os degraus batem com o cálculo oficial do Observatório
  dados.anos.forEach((ano) => {
    const ofi = calcularPublico(brutas.filter((a) => a.ano === ano && a.tipo !== 'PRODUTO'), PUB).comunidade;
    const meu = acoes.filter((a) => a.a === ano && a.k === 1).length;
    if (ofi.comprovada !== meu) throw new Error(`comunidade ${ano}: ${meu} aqui × ${ofi.comprovada} no cálculo oficial`);
  });

  // ── quem coordena (campus Parauapebas, ações) — só sexo e vínculo ──────────
  const rh = {};
  [['relatorio_consulta_servidor_TAE.xls', 'TAE'], ['relatorio_consulta_servidor_docente.xls', 'Docente']]
    .forEach(([arq, v]) => Object.assign(rh, lerBaseRH(arq, v)));
  const doCampus = brutas.filter((a) => a.campus === CAMPUS && a.tipo !== 'PRODUTO');
  const coordenacao = {};
  dados.anos.forEach((ano) => {
    const x = cruzarCoordenacao(doCampus.filter((a) => a.ano === ano), rh, PUB);
    coordenacao[ano] = {
      acoes: x.acoes, coordenadores: x.coordenadores, identificados: x.identificados,
      acoesIdentificadas: x.acoesIdentificadas, pessoas: x.sexo.pessoas, porAcao: x.sexo.acoes, vinculo: x.vinculo,
    };
  });

  // ── estudantes das equipes (campus Parauapebas) ───────────────────────────
  const perfil = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data-privado', 'perfil-discente.json'), 'utf8'));
  const equipe = await lerEquipe(doCampus.map((a) => a.cod));
  const perfilDiscente = {};
  dados.anos.forEach((ano) => {
    const cods = doCampus.filter((a) => a.ano === ano).map((a) => a.cod);
    const p = perfilDoGrupo(perfil, nomesDiscentesDeCodigos(equipe, cods));
    if (p) perfilDiscente[ano] = p;
  });
  // a UFRA inteira, para comparar (já publicado em dados.json, mesma régua)
  const ufra = {};
  Object.entries(dados.perfilEquipesTodas.anos).forEach(([ano, x]) => {
    ufra[ano] = { base: x.base };
    REGUAS.forEach((r) => { ufra[ano][r] = x[r].protegido ? null : Math.round(1000 * x[r].sim / x.base) / 10; });
  });

  // ── mapa: Carajás em detalhe + o Pará inteiro por região ───────────────────
  const carajas = Object.keys(MUN_RI).filter((m) => MUN_RI[m] === RI).sort();
  const alcancados = [...new Set(acoes.flatMap((a) => a.mu))].filter((m) => MUN_RI[m]);
  const mapa = {
    viewBox: MAPA_RI.viewBox,
    ri: MAPA_RI.paths,
    carajas: Object.fromEntries(carajas.map((m) => [m, MAPA_MUNICIPIOS.paths[m]])),
    centro: Object.fromEntries([...new Set([...carajas, ...alcancados])].map((m) => [m, MAPA_RI.centroides[m]])),
  };
  carajas.forEach((m) => { if (!mapa.carajas[m] || !mapa.centro[m]) throw new Error('sem desenho no mapa: ' + m); });

  const L = {
    atualizado: dados.atualizado, anos: dados.anos, anoFoco: dados.anoParcial, campus: CAMPUS, sede: SEDE,
    publicos: PUB.map((p) => ({ n: p.nome, e: p.eixo === 'Social' ? 'S' : 'A', v: VULNERAVEIS.includes(p.nome) ? 1 : 0 })),
    carajas, acoes, coordenacao, perfilDiscente, ufra, mapa,
  };

  // rede de segurança: nenhum nome de estudante pode ter saído
  const texto = JSON.stringify({ coordenacao, perfilDiscente, ufra });
  if (/[A-Za-zÀ-ú]{4,} [A-Za-zÀ-ú]{4,} [A-Za-zÀ-ú]{3,}/.test(texto)) throw new Error('ABORTADO: texto com cara de nome nos agregados.');

  const b64 = (arq) => fs.readFileSync(arq).toString('base64');
  let html = fs.readFileSync(path.join(PASTA, 'modelo.html'), 'utf8');
  const troca = (marca, valor) => {
    if (!html.includes(marca)) throw new Error('modelo sem a marca ' + marca);
    html = html.split(marca).join(valor);
  };
  troca('/*__DADOS__*/null', JSON.stringify(L).replace(/</g, '\\u003c'));
  troca('__FONTE_SWITZER__', b64(path.join(SKILL, 'fonts', 'Switzer-Variable.woff2')));
  troca('__LOGO_PROEX__', b64(path.join(SKILL, 'logo-proex-vertical-branco.svg')));
  html = preRenderizar(html);
  fs.writeFileSync(path.join(PASTA, 'index.html'), html, 'utf8');

  // Arquivo avulso: a mesma página com a "moldura" que o navegador precisa para
  // abrir direto do computador (sem ela, os acentos saem trocados).
  const avulso = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">\n</head>\n<body style="margin:0">\n'
    + html + '\n</body>\n</html>\n';
  fs.writeFileSync(path.join(PASTA, 'levantamento-parauapebas.html'), avulso, 'utf8');

  // resumo para conferência
  const de = (ano) => acoes.filter((a) => a.a === ano);
  console.log('ano   total  ações  produtos  campus  outros');
  dados.anos.forEach((ano) => {
    const x = de(ano);
    console.log(ano, String(x.length).padStart(6), String(x.filter((a) => a.tp !== 'PRODUTO').length).padStart(6),
      String(x.filter((a) => a.tp === 'PRODUTO').length).padStart(8), String(x.filter((a) => a.cp === CAMPUS).length).padStart(7),
      String(x.filter((a) => a.cp !== CAMPUS).length).padStart(7));
  });
  console.log('coordenação', L.anoFoco, JSON.stringify(coordenacao[L.anoFoco]));
  console.log('perfil discente', L.anoFoco, JSON.stringify(perfilDiscente[L.anoFoco]));
  console.log('UFRA', L.anoFoco, JSON.stringify(ufra[L.anoFoco]));
  console.log('página:', path.join(PASTA, 'index.html'), Math.round(html.length / 1024) + ' KB');
}

/**
 * Deixa a página já "escrita" no arquivo. A prévia de anexo do telefone (WhatsApp,
 * e-mail) mostra o HTML mas não roda os filtros; sem isto, os quadros saíam vazios.
 * Aqui o próprio roteiro da página roda uma vez, com um documento de mentira que só
 * anota o que cada quadro receberia, e o resultado é gravado dentro do HTML.
 * Num navegador de verdade a página redesenha tudo e os filtros funcionam.
 */
function preRenderizar(html) {
  const vm = require('vm');
  const ini = html.lastIndexOf('<script>'), fim = html.lastIndexOf('</script>');
  const els = {};
  const el = (id) => els[id] || (els[id] = { addEventListener() {} });
  vm.runInNewContext(html.slice(ini + 8, fim), { document: { getElementById: el, addEventListener() {} }, __PRE: true });
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let corpo = html.slice(0, ini);
  Object.entries(els).forEach(([id, e]) => {
    const dentro = e.innerHTML != null ? e.innerHTML : e.textContent != null ? esc(e.textContent) : null;
    if (dentro != null) {
      const re = new RegExp('(<(\\w+)\\b[^>]*\\bid="' + id + '"[^>]*>)[^<]*(</\\2>)');
      if (!re.test(corpo)) throw new Error('pré-renderização: não achei o quadro ' + id);
      corpo = corpo.replace(re, (m, abre, tag, fecha) => abre + dentro + fecha);
    }
    if (typeof e.hidden === 'boolean') {
      corpo = corpo.replace(new RegExp('<\\w+\\b[^>]*\\bid="' + id + '"[^>]*>'), (t) => {
        const sem = t.replace(/\s+hidden(?=[\s>])/, '');
        return e.hidden ? sem.replace(/>$/, ' hidden>') : sem;
      });
    }
  });
  return corpo + html.slice(ini);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
