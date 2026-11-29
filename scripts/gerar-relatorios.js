#!/usr/bin/env node
/**
 * Gera os arquivos da página de Relatórios (site/observatorio/relatorios/).
 * Decisões aprovadas em 16/11/2026 — docs/proposta-pagina-relatorios.md.
 *
 *   acoes.json     a tabela-mãe: toda ação de extensão, com os campos que o
 *                  painel já publica MAIS os 8 que só existiam no banco
 *                  (unidade proponente, área do CNPq, período de início e fim,
 *                  bolsas, FAEX, público-alvo em texto, modalidade, CH de turma)
 *   produtos.json  o mesmo, para a produção acadêmica decorrente
 *   equipe.json    docentes e técnicos como membros de equipe, COM NOME
 *
 * RÉGUA DO DADO PESSOAL (proposta, seção 2). Sai com nome só quem exerce
 * FUNÇÃO PÚBLICA na ação: a coordenação (que o painel já publica em todas as
 * páginas) e os servidores — docente e técnico — na equipe. É a mesma natureza:
 * servidor público em atividade institucional, com certificado emitido pela
 * universidade.
 * NÃO sai com nome: estudante, membro externo e participante. Eles não exercem
 * função pública, e uma lista nominal num site aberto, cruzada com as páginas
 * de perfil, poderia revelar características pessoais deles. Desses vai só a
 * CONTAGEM por ação, que o painel já publica.
 * NUNCA sai: CPF e qualquer perfil individual (gênero, cor/raça, deficiência,
 * cota). tests/relatorios.test.js guarda essa régua.
 *
 * FORMATO COLUNAR: { colunas: [...], linhas: [[...], ...] }. Não repete o nome
 * do campo em cada linha (o arquivo fica ~3x menor) e já é a forma do CSV.
 *
 *   node scripts/gerar-relatorios.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const OBS = path.join(__dirname, '..', 'site', 'observatorio');
const DIR = path.join(OBS, 'relatorios');
const VINCULO = { D: 'Docente', T: 'Técnico', S: 'Técnico', E: 'Externo', P: 'Pós-graduação' };
const SIM_NAO = (v) => (v === true ? 'Sim' : v === false ? 'Não' : '');

async function buscarTudo(client, tabela, colunas) {
  const out = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await client.from(tabela).select(colunas).range(de, de + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

// O SIGAA grava a unidade toda em maiúsculas: "CAMPUS DE CAPANEMA /".
// Siglas pela lista — "DE", "EM" e "CURSO" também são curtas e maiúsculas, e
// não podem virar sigla.
const SIGLAS = new Set(['ICA', 'ICIBE', 'ISARH', 'ISPA', 'STIC', 'PROAES', 'PROGEP', 'PROPLADI', 'PROEX', 'PROEN', 'UFRA', 'DEC', 'NTI']);
const MINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em']);
function limparUnidade(u) {
  const s = String(u || '').replace(/\s*\/\s*$/, '').trim();
  if (!s) return '';
  return s.split(/\s+/).map((p, i) => {
    if (SIGLAS.has(p)) return p;
    const b = p.toLowerCase();
    if (i && MINUSC.has(b)) return b;
    // capitaliza depois de hífen também: "tomé-açu" → "Tomé-Açu"
    return b.replace(/(^|-)([a-zà-ÿ])/g, (m, a, c) => a + c.toUpperCase());
  }).join(' ');
}

// A unidade proponente às vezes É a coordenação de um curso de graduação:
// "CAMPUS PARAUAPEBAS - COORDENADORIA DO CURSO DE BACHARELADO EM ZOOTECNIA".
// Daí sai a coluna "Curso de graduação" — o recorte que a PROEX mais pede.
function cursoDe(u) {
  const m = String(u || '').match(/COORDENADORIA DO CURSO DE\s+(.+?)\s*\/?\s*$/i);
  if (!m) return '';
  return limparUnidade(m[1].replace(/^(BACHARELADO|LICENCIATURA)\s+EM\s+/i, ''));
}
function grauDe(u) {
  const m = String(u || '').match(/CURSO DE\s+(BACHARELADO|LICENCIATURA)/i);
  return m ? m[1].charAt(0) + m[1].slice(1).toLowerCase() : '';
}

const COLUNAS = [
  'Código', 'Título', 'Ano', 'Modalidade', 'Tipo', 'Situação',
  'Coordenação', 'Vínculo da coordenação', 'Unidade proponente', 'Curso de graduação', 'Grau', 'Campus',
  'Área temática', 'Área do CNPq', 'Formato do curso', 'Carga horária',
  'Início', 'Fim', 'Financiamento', 'Bolsas solicitadas', 'Bolsas concedidas', 'Valor FAEX',
  'Atividade curricular', 'Turmas de graduação',
  'Público-alvo interno', 'Público-alvo externo', 'Públicos classificados', 'ODS', 'Municípios',
  'Equipe total', 'Equipe discentes', 'Equipe docentes', 'Equipe técnicos', 'Equipe externos',
  'Participações', 'Part. discentes', 'Part. docentes', 'Part. técnicos', 'Part. externos',
  'Certificados', 'Público estimado externo', 'Público estimado interno', 'Público real atingido',
  'Planos de trabalho', 'Tiragem', 'Faz parte de',
];

function linhaDe(a, banco, publicos) {
  const b = banco[a.cod] || {};
  const t = a.tela || {};
  const num = (v) => (v == null || v === '' ? '' : Number(v));
  return [
    a.cod, a.tit, a.ano, a.tipo, a.tipoEsp || '', a.sit,
    a.coord || '', VINCULO[a.coordVinc] || '', limparUnidade(b.unidade), cursoDe(b.unidade), grauDe(b.unidade), a.campus || '',
    a.area || '', b.area_cnpq || '', a.mod || b.modalidade || '', num(a.ch),
    b.periodo_inicio || (a.vig ? a.vig[0] : ''), b.periodo_fim || (a.vig ? a.vig[1] : ''),
    { A: 'Autofinanciada', I: 'Recurso interno', E: 'Recurso externo', IE: 'Interno e externo' }[a.fin] || '',
    num(b.bolsas_solicitadas), num(t.bolsasCon), num(b.valor_faex),
    SIM_NAO(a.ace), num(a.tur),
    b.publico_alvo_interno || '', b.publico_alvo_externo || '',
    (a.pubs || []).map((i) => (publicos[i] || {}).nome).filter(Boolean).join(' · '),
    (a.ods || []).join(' · '), (a.mun || []).join(' · '),
    (a.memDis || 0) + (a.memDoc || 0) + (a.memServ || 0) + (a.memExt || 0),
    num(a.memDis), num(a.memDoc), num(a.memServ), num(a.memExt),
    num(a.partTotal), num(a.partDis), num(a.partDoc), num(a.partServ), num(a.partExt),
    num(a.cert), num(t.estExt), num(t.estInt), num(t.real),
    num(t.planos), num(t.tir), (t.parte || []).join(' · '),
  ];
}

(async () => {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY);
  const dados = JSON.parse(fs.readFileSync(path.join(OBS, 'dados.json'), 'utf8'));
  const publicos = dados.publicos || [];

  console.log('lendo o banco…');
  const bruto = await buscarTudo(client, 'bi_acoes',
    'codigo, unidade, area_cnpq, periodo_inicio, periodo_fim, bolsas_solicitadas, valor_faex, publico_alvo_interno, publico_alvo_externo, modalidade, carga_horaria_turma');
  const banco = {};
  bruto.forEach((r) => { banco[r.codigo] = r; });

  fs.mkdirSync(DIR, { recursive: true });
  const meta = { gerado: new Date().toISOString().slice(0, 10), atualizado: dados.atualizado, anos: dados.anos };

  for (const [arq, lista, oQueE] of [
    ['acoes', dados.acoes, 'Toda ação de extensão registrada no SIGAA e coletada pelo Observatório, uma por linha.'],
    ['produtos', dados.producao, 'A produção acadêmica decorrente das ações (cartilha, vídeo, livro, jogo). Produto não é ação de extensão.'],
  ]) {
    const linhas = lista.map((a) => linhaDe(a, banco, publicos));
    // colunas que ficaram inteiramente vazias saem (produto não tem turma, ação não tem tiragem)
    const usada = COLUNAS.map((_, i) => linhas.some((l) => l[i] !== '' && l[i] != null));
    const colunas = COLUNAS.filter((_, i) => usada[i]);
    const enxutas = linhas.map((l) => l.filter((_, i) => usada[i]));
    fs.writeFileSync(path.join(DIR, arq + '.json'),
      JSON.stringify({ oQueE, ...meta, colunas, linhas: enxutas }) + '\n', 'utf8');
    console.log(`${arq}.json: ${enxutas.length} linhas × ${colunas.length} colunas`);
  }

  // ---- equipe: SÓ docente e técnico, que exercem função pública na ação ----
  console.log('lendo a equipe…');
  const equipe = await buscarTudo(client, 'acao_pessoa', 'codigo, nome, lista, categoria, funcao');
  const acaoDe = {};
  dados.acoes.concat(dados.producao).forEach((a) => { acaoDe[a.cod] = a; });
  const linhasEq = equipe
    .filter((r) => r.lista === 'membros' && (r.categoria === 'docente' || r.categoria === 'servidor') && acaoDe[r.codigo])
    .map((r) => {
      const a = acaoDe[r.codigo];
      // Só o código da ação: título, ano, modalidade, campus, unidade e área a
      // página busca em acoes.json, que ela já carrega. Repetir o título aqui
      // triplicava o arquivo (2,4 MB → 0,7 MB).
      return [r.nome, r.categoria === 'docente' ? 'Docente' : 'Técnico', (r.funcao || '').trim(), a.cod];
    })
    .sort((x, y) => String(x[0]).localeCompare(String(y[0]), 'pt-BR') || String(x[3]).localeCompare(String(y[3])));
  fs.writeFileSync(path.join(DIR, 'equipe.json'), JSON.stringify({
    oQueE: 'Docentes e técnicos como membros da equipe das ações. Sai com nome porque é servidor público em atividade institucional — a mesma natureza do nome da coordenação, que o painel já publica. Estudantes, externos e participantes NÃO entram: deles vai só a contagem por ação, nos outros relatórios.',
    ...meta,
    colunas: ['Nome', 'Vínculo', 'Função na ação', 'Código'],
    linhas: linhasEq,
  }) + '\n', 'utf8');
  console.log(`equipe.json: ${linhasEq.length} linhas`);

  const kb = (f) => Math.round(fs.statSync(path.join(DIR, f)).size / 1024);
  console.log(`\ntamanho: acoes ${kb('acoes.json')} KB · produtos ${kb('produtos.json')} KB · equipe ${kb('equipe.json')} KB`);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
