#!/usr/bin/env node
/**
 * Gera site/observatorio/dados.json com o dataset REAL lido do Supabase.
 *
 * Em vez de uma "foto" fixa, exporta as AÇÕES (compactas) + cobertura por ano.
 * A página (index.html) calcula KPIs/gráficos ao vivo conforme os filtros
 * (Ano / Tipo / Área / ODS), espelhando as medidas do Power BI:
 *   - Ações de Extensão = nº de ações filtradas (as CINCO modalidades; produto
 *     é produção acadêmica decorrente e sai em `producao` — ver tipos-acao.js)
 *   - Programas/Projetos/Cursos/Eventos/Prestação = contagem por tipo
 *   - Público Atendido = soma(publico_externo+docente+discente+servidor)
 *   - Alunos Participantes = soma(publico_discente)
 *   - Municipios Atendidos = distintos de municipio nas ações filtradas
 *   - ODS Contemplados = distintos de ods nas ações filtradas
 *   - Cobertura Coleta = coletadas/descoberto (acoes_historicas, por ano)
 *   - Publicos = dicionario `publicos` [{nome, eixo}] + indices `pubs` por acao
 *     (bi_acoes_publicos, classificador de publico-alvo) — pagina Territorios
 *   - Por acao tambem: cod/tit/tipoEsp (identificacao), ch (carga horaria),
 *     part* (participantes por CPF), mem* (equipe cadastrada por categoria),
 *     cert (participantes + equipe) — paginas Eventos e Publicos & Alcance
 *
 * Pode ser chamado pelo CLI (`node scripts/gerar-dados-observatorio.js`) ou
 * importado: `require('./scripts/gerar-dados-observatorio').gerar()`.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { cursoPorCodigoComponente } = require('../src/historico/parsear-plano-curso');
const { curriculo10 } = require('../src/historico/matrizes-extensao');
const { CURSOS: CURSOS_PPC, MINIMO: MINIMO_EXT, pctExtensao, resumoCreditacao } = require('../src/historico/creditacao-curricular');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');
const { foraDoEscopoPublico } = require('../src/historico/escopo-publicavel');
const { ehAcaoDeExtensao, ehCodigoProvisorio, TIPOS_COM_CARGA_HORARIA } = require('../src/historico/tipos-acao');
const { calcularCobertura } = require('../src/historico/cobertura');
const { resumirListasDeEquipe, escolherContagemDeEquipe } = require('../src/historico/equipe-contagem');
const { tipoServico } = require('../src/historico/tipos-servico');
const { mesDoInicio } = require('../src/historico/mes-do-inicio');
// Tipos com vigência, turma e tela do SIGAA lidas (prestação de serviços entrou em 15/11/2026).
const COM_TELA = ['PROGRAMA', 'PROJETO', 'PRESTAÇÃO DE SERVIÇOS', 'PRODUTO'];
const { familiaProduto } = require('../src/historico/formato-produto');
const { FORMATOS_CIRCULANTES } = require('../src/historico/formato-evento');
const { resumoFormaPara, POLOS: POLOS_FP, ehComponenteFormaPara,
  mencionaFormaPara, polosCitados } = require('../src/historico/forma-para');
const { MUN_RI } = require('../site/observatorio/regioes.js');

const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'dados.json');
const SAIDA_CURRIC = path.join(__dirname, '..', 'site', 'observatorio', 'curricularizacao.json');
const MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function supa() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL e SUPABASE_KEY são obrigatórias no .env');
  return createClient(url, key, { global: { fetch: fetchResiliente } });
}

// Busca TODAS as linhas (Supabase pagina de 1000 em 1000).
const DIR_RESUMOS = path.join(__dirname, '..', 'site', 'observatorio', 'resumos');

// SÓ ENTRA NO PAINEL A AÇÃO QUE ACONTECEU (decisão de 15/11/2026). O painel
// publicava também ações CANCELADAS, REMOVIDAS, DEVOLVIDAS para o coordenador
// reeditar, NÃO APROVADAS e com CADASTRO EM ANDAMENTO — todas de 2024 (23
// eventos e 22 cursos) e um programa de 2021, nenhuma com participação
// registrada. A regra é de PERMITIDOS: concluída ou em execução. Situação em
// branco continua passando, para não sumir ação por falha de leitura.
// Vale também para a cobertura, senão o rodapé "N / N ações" deixaria de bater
// com o total mostrado.
function acaoValida(sit) {
  if (sit === null || sit === undefined || String(sit).trim() === '') return true;
  return /^(CONCLU[IÍ]DA|EM EXECU[CÇ][AÃ]O)$/i.test(String(sit).trim());
}

// Tira do resumo o que é contato pessoal (e-mail e telefone) e normaliza os
// espaços. O resto fica como a coordenação escreveu.
function limparResumo(t) {
  return String(t || '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail]')
    .replace(/(\+?55\s*)?\(?\b\d{2}\)?\s*9?\d{4}[-.\s]?\d{4}\b/g, '[telefone]')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

async function gravarResumos(client, codigos, anos) {
  const publicados = new Set(codigos);
  const linhas = await buscarTudo(client, 'acoes_historicas', 'codigo, ano, resumo:detalhes->>resumo');
  const porAno = {};
  linhas.forEach((r) => {
    if (!publicados.has(r.codigo) || !r.resumo || !String(r.resumo).trim()) return;
    const ano = String(r.ano || '');
    (porAno[ano] = porAno[ano] || {})[r.codigo] = limparResumo(r.resumo);
  });
  fs.mkdirSync(DIR_RESUMOS, { recursive: true });
  anos.forEach((ano) => {
    fs.writeFileSync(path.join(DIR_RESUMOS, ano + '.json'), JSON.stringify(porAno[ano] || {}) + '\n', 'utf8');
  });
  const total = Object.values(porAno).reduce((t, o) => t + Object.keys(o).length, 0);
  console.log(`Resumos: ${total} de ${codigos.length} ações publicadas | gravados em site/observatorio/resumos/<ano>.json`);
}

async function buscarTudo(client, tabela, colunas) {
  const out = [];
  const passo = 1000;
  for (let de = 0; ; de += passo) {
    const { data, error } = await client.from(tabela).select(colunas).range(de, de + passo - 1);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...data);
    if (data.length < passo) break;
  }
  return out;
}

// Busca linhas cujo 'codigo' esteja na lista (em lotes, para não estourar o 'in').
async function buscarPorCodigos(client, tabela, colunas, codigos) {
  const out = [];
  const passo = 300;
  for (let i = 0; i < codigos.length; i += passo) {
    const lote = codigos.slice(i, i + passo);
    const { data, error } = await client.from(tabela).select(colunas).in('codigo', lote);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...data);
  }
  return out;
}

// ── AS AÇÕES DE EXTENSÃO DO FORMA PARÁ ─────────────────────────────────────
// Duas peneiras, porque o SIGAA não tem campo que marque o programa.
// A primeira é do banco e é grossa: traz toda ação cujo texto contenha
// "forma par" (o ilike ignora caixa, e o padrão sem acento alcança "Pará").
// A segunda é mencionaFormaPara, que separa o nome do programa da frase
// "uma forma para..." — das 61 que a primeira traz, 17 são a frase.
// Três consultas e não um `or`: o campo do resumo é uma chave de JSON, e a
// sintaxe de `or` com `->>` e curinga é frágil o bastante para não valer a
// economia de duas viagens de rede que trazem poucas dezenas de linhas.
async function acoesQueSeDizemFormaPara(client) {
  const campos = 'codigo, titulo, ano, tipo, detalhes->>resumo, detalhes->>palavrasChave';
  const alvo = '%forma par%';
  const achadas = {};
  for (const coluna of ['detalhes->>resumo', 'titulo', 'detalhes->>palavrasChave']) {
    const { data, error } = await client.from('acoes_historicas').select(campos).ilike(coluna, alvo);
    if (error) throw new Error(`acoes_historicas (Forma Pará, ${coluna}): ${error.message}`);
    data.forEach((r) => { achadas[r.codigo] = r; });
  }
  return Object.values(achadas)
    .filter((r) => mencionaFormaPara([r.titulo, r.resumo, r.palavrasChave].join(' | ')))
    .map((r) => ({
      codigo: r.codigo,
      ano: String(r.ano || ''),
      tipo: r.tipo || '',
      titulo: r.titulo || '',
      // O polo não vem de campo nenhum: é o que o texto nomeia.
      polos: polosCitados([r.titulo, r.resumo].join(' ')),
    }));
}

function num(v) { return Number(v) || 0; }

// "TECNOLOGIA E PRODUÇÃO" -> "Tecnologia e Produção"
function titulo(s) {
  const minus = new Set(['e', 'de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'em', 'para', 'por', 'com']);
  return String(s).toLowerCase().split(/\s+/)
    .map((w, i) => (i > 0 && minus.has(w)) ? w : (w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

// A regra de campus saiu daqui para src/historico/campus.js em 30/11/2026: o
// servidor passou a precisar dela (as listas nominais da área restrita trazem a
// coluna Campus) e não pode carregar este gerador inteiro só por isso. Segue
// reexportada no fim do arquivo, para os scripts que já a importavam daqui.
const { semAcento, campusDeUnidade } = require('../src/historico/campus');

// 'FINANCIAMENTO INTERNO , FINANCIAMENTO EXTERNO' -> 'IE'. Lemos o TEXTO do
// SIGAA em vez de casar com uma lista fechada: fonte nova aparece como null,
// em vez de ser silenciosamente classificada errado.
function codigoFinanciamento(f) {
  const t = String(f || '').toUpperCase();
  if (!t) return null;
  const ext = t.includes('EXTERNO');
  const int = t.includes('INTERNO');
  if (ext && int) return 'IE';
  if (ext) return 'E';
  if (int) return 'I';
  if (t.includes('AUTO')) return 'A';
  return null;
}

const { normalizarNome } = require('../src/historico/coordenacao');
const { nomesDiscentesPorAno, nomesDiscentesDeCodigos, vigenciaCruzaAno } = require('../src/historico/equipe-discentes');

const { estimarSexo } = require('../src/historico/genero-prenome');

async function gerar() {
  const client = supa();

  const acoes = await buscarTudo(client, 'bi_acoes',
    'codigo, titulo, coordenacao, tipo, tipo_especifico, situacao, area_principal, unidade, ano, publico_externo, publico_docente, publico_discente, publico_servidor, periodo_inicio, atividade_complementar, carga_horaria_horas, part_externo, part_docente, part_discente, part_servidor, part_total, membros_externo, membros_docente, membros_discente, membros_servidor, fonte_financiamento, modalidade');
  const odsRows = await buscarTudo(client, 'bi_acoes_ods', 'codigo, ods');
  const munRows = await buscarTudo(client, 'bi_acoes_municipios', 'codigo, municipio');
  const pubRows = await buscarTudo(client, 'bi_acoes_publicos', 'codigo, publico, eixo');
  const hist = await buscarTudo(client, 'acoes_historicas', 'codigo, ano, tipo, situacao, detalhes_coletados');
  // VIGÊNCIA de programa e projeto (15/11/2026): eles duram anos e se medem por
  // período de execução, não por carga horária. O SIGAA grava "dd/mm/aaaa a
  // dd/mm/aaaa" em detalhes.periodoRealizacao; aqui vira [início, fim] em ISO.
  // A página de Programas usa para a linha do tempo e para contar, no ano
  // corrente, os programas EM EXECUÇÃO além dos cadastrados.
  // Ações vinculadas a cada programa (arquivo gerado pela coleta no SIGAA).
  // Sem o arquivo, o programa sai com `vinc: null` — "não coletado", nunca "zero".
  let vinculos = null;
  try {
    vinculos = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'programas-vinculos.json'), 'utf8')).programas || {};
  } catch (e) {
    console.warn('[aviso] programas-vinculos.json ausente: os programas saem sem ações vinculadas');
  }
  const vinculosDoPrograma = (cod) => {
    const v = vinculos && vinculos[cod];
    return v ? (v.vinculadas || []).map((x) => x.cod) : null;
  };
  // Tela do SIGAA de programas e projetos (coleta de 15/11/2026).
  let telaProj = {};
  try { telaProj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'projetos-tela.json'), 'utf8')).acoes || {}; }
  catch (e) { console.warn('[aviso] projetos-tela.json ausente: projetos sem público estimado e atingido'); }
  const telaDe = (cod) => {
    const t = telaProj[cod];
    if (!t) return null;
    return { estExt: t.estExt, estInt: t.estInt, real: t.real, bolsasSol: t.bolsasSol, bolsasCon: t.bolsasCon,
      planos: t.planos || 0, planosV: t.planosPorVinculo || {}, renov: t.renovacao || null, abr: t.abrangencia || null, parte: t.parte || [],
      // tiragem: só o produto tem (15/11/2026)
      tir: t.tiragem != null ? t.tiragem : undefined };
  };
  const vigPorCodigo = {};
  // TURMA DE GRADUAÇÃO (15/11/2026): o campo "A ação é parte integrante da
  // Carga Horária de turma(s)" do SIGAA lista as turmas ligadas à ação — é o
  // registro de integração com o ENSINO que o PA3 do IBEU pede. Vai como o
  // número de turmas (0 = nenhuma), só para programa e projeto.
  const turmasPorCodigo = {};
  // Quando a ficha de cada ação foi lida pela última vez — decide, mais abaixo,
  // qual contagem de equipe vale (ver src/historico/equipe-contagem.js).
  const fichaEmPorCodigo = {};
  (await buscarTudo(client, 'acoes_historicas', 'codigo, detalhes_coletados_em, periodo:detalhes->>periodoRealizacao, turmas:detalhes->turmasCurricularizacao')).forEach((r) => {
    fichaEmPorCodigo[r.codigo] = r.detalhes_coletados_em || null;
    const m = String(r.periodo || '').match(/(\d{2})\/(\d{2})\/(\d{4}).*?(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) vigPorCodigo[r.codigo] = [`${m[3]}-${m[2]}-${m[1]}`, `${m[6]}-${m[5]}-${m[4]}`];
    turmasPorCodigo[r.codigo] = Array.isArray(r.turmas) ? r.turmas.length : 0;
  });
  // Lista nominal da equipe: entra só para virar contagem por sexo. NENHUM
  // nome vai para o dados.json — o que sai daqui são três números por ação.
  const equipe = await buscarTudo(client, 'acao_pessoa', 'codigo, nome, lista, categoria, funcao, coletado_em');
  // A mesma lista, contada por categoria: é a segunda leitura do tamanho da
  // equipe, ao lado dos quatro números da ficha (membros_* em bi_acoes).
  const listasDeEquipe = resumirListasDeEquipe(equipe);

  if (!acoes.length) throw new Error('bi_acoes vazio — rode a exportação do BI antes.');

  // ── sexo da equipe, por ação ──────────────────────────────────────────────
  // Duas procedências, somadas no total mas contadas à parte: MEDIDO é o nome
  // que casou com o registro funcional da UFRA (sexo declarado); ESTIMADO é o
  // prenome cruzado com o Censo 2010. Quem não se encaixa em nenhum dos dois
  // vira "não classificado" e NUNCA é redistribuído — é o mesmo tratamento que
  // a página dá ao ano sem classificação por CPF.
  // O registro funcional vem das planilhas do RH (máquina de quem opera) ou,
  // na falta delas, da tabela rh_servidores (servidor) — ver base-rh.js.
  const rhSexo = {};
  let baseRH = { origem: null, pessoas: 0, aviso: null };
  try {
    const { carregarBaseRH } = require('../src/historico/base-rh');
    const base = await carregarBaseRH({ client });
    Object.assign(rhSexo, base.rh);
    baseRH = { origem: base.origem, pessoas: base.pessoas, aviso: base.aviso };
    if (base.aviso) console.warn('  aviso:', base.aviso);
  } catch (e) {
    // Sem o registro do RH o recorte não para: cai inteiro na estimativa, que
    // é o que acontece de qualquer forma para discentes e externos. Quem chama
    // decide se aceita publicar assim: `baseRH.origem` volta nulo.
    // Na publicação pelo servidor isso NÃO é aceitável: sem o RH quase toda
    // ação sai diferente. Lá o gerador para em vez de seguir (EXIGIR_RH).
    if (process.env.OBSERVATORIO_EXIGIR_RH === '1') throw new Error(`registro funcional (RH) indisponível: ${e.message}`);
    console.warn('  aviso: base do RH indisponível, o sexo da equipe sai todo estimado —', e.message);
  }
  const memoria = new Map();
  const sexoDoNome = (chave) => {
    if (memoria.has(chave)) return memoria.get(chave);
    const reg = rhSexo[chave];
    let r = null;
    if (reg && (reg.sexo === 'F' || reg.sexo === 'M')) r = reg.sexo;
    else r = estimarSexo(chave).sexo;
    memoria.set(chave, r);
    return r;
  };
  const generoPorCodigo = {};
  equipe.forEach((l) => {
    if (l.lista !== 'membros') return;            // público alvo é outro registro
    const g = generoPorCodigo[l.codigo] || (generoPorCodigo[l.codigo] = { F: 0, M: 0, SN: 0, NR: 0 });
    // SEM NOME e NÃO RESOLVIDO são buracos de naturezas opostas e não podem
    // virar um número só: o primeiro é cadastro faltando no SIGAA (nada que
    // estatística resolva), o segundo é o limite do dicionário de prenomes.
    const chave = normalizarNome(l.nome);
    if (!chave) { g.SN++; return; }
    const s = sexoDoNome(chave);
    if (s === 'F') g.F++; else if (s === 'M') g.M++; else g.NR++;
  });

  // mapas codigo -> [ods] / [municipios]
  const odsPorCodigo = {}, munPorCodigo = {};
  odsRows.forEach(o => { (odsPorCodigo[o.codigo] = odsPorCodigo[o.codigo] || []).push(o.ods); });
  munRows.forEach(m => { (munPorCodigo[m.codigo] = munPorCodigo[m.codigo] || []).push(m.municipio); });

  // dicionario de publicos (Social A-Z, depois Academico A-Z) e indices por acao —
  // indices em vez de nomes repetidos para o dados.json nao inchar.
  const eixoDe = {};
  pubRows.forEach(r => { eixoDe[r.publico] = r.eixo; });
  const publicos = Object.keys(eixoDe)
    .map(nome => ({ nome, eixo: eixoDe[nome] }))
    .sort((a, b) => (a.eixo === b.eixo ? 0 : (a.eixo === 'Social' ? -1 : 1)) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const idxPublico = {};
  publicos.forEach((p, i) => { idxPublico[p.nome] = i; });
  const pubsPorCodigo = {};
  pubRows.forEach(r => { (pubsPorCodigo[r.codigo] = pubsPorCodigo[r.codigo] || new Set()).add(idxPublico[r.publico]); });
  Object.keys(pubsPorCodigo).forEach(k => { pubsPorCodigo[k] = [...pubsPorCodigo[k]].sort((a, b) => a - b); });

  // ---------------------------------------------------------------------------
  // Vínculo de quem coordena: docente ou técnico
  // ---------------------------------------------------------------------------
  // POR QUE AQUI, se cor/raça nunca pode vir: o dados.json publicado já traz o
  // NOME do coordenador de cada ação. Publicar a COR ao lado revelaria dado
  // pessoal SENSÍVEL de servidor identificado (LGPD art. 5º, II) — por isso
  // gerar-coordenacao.js só publica agregado. Vínculo funcional não é dado
  // sensível: é informação institucional que a própria UFRA publica em lista
  // nominal. E precisa ser por AÇÃO porque a página recorta por campus, área,
  // ODS e município — nenhum agregado pré-calculado atenderia os recortes.
  //
  // DUAS FONTES, nesta ordem (decisão de 13/11/2026):
  //   1. registro funcional do RH (rhSexo) — autoritativo;
  //   2. a categoria que o SIGAA dá à pessoa nas listas de EQUIPE.
  // A segunda existe porque a extração do RH traz o quadro efetivo: professor
  // substituto e temporário ficam de fora e caíam como "não identificado"
  // mesmo coordenando há anos. Quando o vínculo vem da segunda fonte, a ação
  // leva `coordVincSigaa`, e a tela declara isso na nota.
  const catSigaa = {};
  equipe.forEach((l) => {
    if (l.lista !== 'membros') return;
    const c = String(l.categoria || '').toLowerCase();
    if (c !== 'docente' && c !== 'servidor') return;
    const k = normalizarNome(l.nome);
    if (!k) return;
    const o = catSigaa[k] || (catSigaa[k] = { docente: 0, servidor: 0 });
    o[c]++;
  });
  function vinculoDoCoordenador(nome) {
    const k = normalizarNome(nome);
    if (!k) return { v: null, sigaa: false };
    const reg = rhSexo[k];
    if (reg && reg.vinculo) return { v: /docente/i.test(reg.vinculo) ? 'D' : 'T', sigaa: false };
    const c = catSigaa[k];
    if (c && (c.docente || c.servidor)) return { v: c.docente >= c.servidor ? 'D' : 'T', sigaa: true };
    return { v: null, sigaa: false };
  }

  // dataset de ações (compacto)
  // Ficha × lista nominal: quantas ações tinham as duas leituras discordando, e
  // qual venceu. Só vai para o log desta geração — o site recebe o número já escolhido.
  const equipeDivergente = { lista: [], ficha: [] };
  const dataset = acoes.map(a => {
    const vinc = vinculoDoCoordenador(a.coordenacao);
    // UMA contagem de equipe por ação, a lida por último. Antes o cartão de
    // certificados usava a ficha e o recorte por sexo usava a lista, e as duas
    // discordavam em 44 ações (a EV106-2024 saía com 0 pessoas num e 176 no outro).
    const eq = escolherContagemDeEquipe({
      ficha: { externo: a.membros_externo, docente: a.membros_docente, discente: a.membros_discente, servidor: a.membros_servidor },
      fichaEm: fichaEmPorCodigo[a.codigo] || null,
      lista: listasDeEquipe.get(a.codigo) || null,
    });
    if (eq.divergente) equipeDivergente[eq.fonte].push(a.codigo);
    // O ano de uma ação é SEMPRE o ano de cadastro no SIGAA (o do código:
    // PJ001-2025 → 2025), e não o do período de realização. Isso importa desde
    // que programa e projeto entraram (05/11/2026): eles duram anos, então o
    // período pode começar antes do cadastro.
    // Pela mesma razão, o mês só vale quando o início cai DENTRO do ano de
    // cadastro — senão a ação apareceria na curva mensal de um ano em que não
    // começou. Fora disso fica null, e a curva simplesmente não a conta
    // (são 32 ações em 3.574, de todas as modalidades).
    // Lido do TEXTO da data, não de um relógio: senão o resultado muda com o
    // fuso de quem gera (ver src/historico/mes-do-inicio.js).
    const mes = mesDoInicio(a.periodo_inicio, a.ano);
    return {
      // Identificação (página Eventos: tabelas de destaque por título)
      cod: a.codigo || '',
      tit: a.titulo || '',
      coord: a.coordenacao ? titulo(a.coordenacao) : '',
      coordVinc: vinc.v,
      coordVincSigaa: vinc.sigaa || undefined,
      ano: String(a.ano || ''),
      tipo: a.tipo || '',
      tipoEsp: a.tipo_especifico || null,
      // Situação no SIGAA (CONCLUÍDA, CANCELADO, EM EXECUÇÃO...) — base do
      // indicador PG10 do IBEU (taxa de conclusão de ações de extensão).
      sit: a.situacao || null,
      area: a.area_principal ? titulo(a.area_principal) : 'Não informada',
      campus: campusDeUnidade(a.unidade),
      mes,
      ch: num(a.carga_horaria_horas),
      pub: num(a.publico_externo) + num(a.publico_docente) + num(a.publico_discente) + num(a.publico_servidor),
      disc: num(a.publico_discente),
      partExt: num(a.part_externo),
      partDoc: num(a.part_docente),
      partDis: num(a.part_discente),
      partServ: num(a.part_servidor),
      partTotal: num(a.part_total),
      // Equipe cadastrada ("Membros da Ação"), categoria pelo rótulo do SIGAA —
      // não verificada por CPF. Separada por categoria para as páginas Eventos e Públicos.
      memExt: eq.externo,
      memDoc: eq.docente,
      memDis: eq.discente,
      memServ: eq.servidor,
      // Sexo de quem está na equipe. memF + memM + memNC fecha com a lista
      // nominal coletada, que pode ser menor que memDis+memDoc+memServ+memExt
      // quando a ação ainda não teve a lista coletada.
      memF: (generoPorCodigo[a.codigo] || {}).F || 0,
      memM: (generoPorCodigo[a.codigo] || {}).M || 0,
      memSN: (generoPorCodigo[a.codigo] || {}).SN || 0,
      memNR: (generoPorCodigo[a.codigo] || {}).NR || 0,
      // Certificados emitidos = participantes (listas de certificação, por CPF)
      // + equipe/membros. Ambos concretos (≠ público declarado).
      cert: num(a.part_total) + eq.total,
      // Fonte de financiamento declarada na proposta, em código curto.
      // É CATEGORIA, nunca valor: o campo de valor em reais do SIGAA está
      // preenchido em 7 das 3.660 ações, e com lixo dentro (0,06 e 100,05).
      fin: codigoFinanciamento(a.fonte_financiamento),
      // Só o CURSO tem campo de modalidade no SIGAA (Presencial, Remoto, A
      // Distância, Semi-Presencial) — vai cru, a página lê pelos três formatos
      // da definição. A marcação de Atividade Curricular de Extensão vai para os
      // cursos também: é a seção 06 da página de Cursos. Nas outras ações os
      // dois campos ficam fora, para o arquivo não inchar.
      mod: a.tipo === 'CURSO' ? (a.modalidade || null) : undefined,
      vig: COM_TELA.includes(a.tipo) ? (vigPorCodigo[a.codigo] || null) : undefined,
      tur: COM_TELA.includes(a.tipo) ? (turmasPorCodigo[a.codigo] || 0) : undefined,
      // Tipo de serviço do FORPROEX, derivado do título (src/historico/tipos-servico.js).
      ts: a.tipo === 'PRESTAÇÃO DE SERVIÇOS' ? tipoServico({ cod: a.codigo, tit: a.titulo }) : undefined,
      // Família de formato do produto (src/historico/formato-produto.js).
      fp: a.tipo === 'PRODUTO' ? familiaProduto({ tipoEsp: a.tipo_especifico || a.tipoEsp, tit: a.titulo }) : undefined,
      // Campos da tela do SIGAA (scripts/coletar-tela-projetos.js): público
      // estimado e REAL ATINGIDO, bolsas e CONTAGEM de planos de trabalho.
      // null = ainda não lida; dentro, null = "não informado" — nunca zero.
      tela: COM_TELA.includes(a.tipo) ? telaDe(a.codigo) : undefined,
      // Ações que o programa reúne, lidas no SIGAA por
      // scripts/coletar-vinculos-programas.js. Só os códigos — título e tipo de
      // cada uma já estão no próprio painel, ou no arquivo de vínculos.
      vinc: a.tipo === 'PROGRAMA' ? vinculosDoPrograma(a.codigo) : undefined,
      ace: (a.tipo === 'CURSO' || a.tipo === 'PROGRAMA' || a.tipo === 'PROJETO' || a.tipo === 'PRODUTO') ? (a.atividade_complementar === true ? true : (a.atividade_complementar === false ? false : null)) : undefined,
      ods: odsPorCodigo[a.codigo] || [],
      mun: munPorCodigo[a.codigo] || [],
      pubs: pubsPorCodigo[a.codigo] || [],
    };
  });
  const nDivergentes = equipeDivergente.lista.length + equipeDivergente.ficha.length;
  if (nDivergentes) {
    console.log(`  equipe: ${nDivergentes} ações com a ficha diferente da lista nominal — valeu a lida por último`
      + ` (lista em ${equipeDivergente.lista.length}, ficha em ${equipeDivergente.ficha.length})`);
  }

  // cobertura por ano (acoes_historicas)
  // Só conta o que é publicável. Programa e projeto entram desde 05/11/2026 e
  // não mexem no selo, porque estão 100% detalhados; prestação de serviços
  // ainda não (28 de 86), e se entrasse aqui derrubaria a cobertura divulgada
  // de 2025 e poderia jogar um ano abaixo do piso de 50% logo após a
  // descoberta, antes do detalhamento.
  //
  // Duas coberturas desde 07/11/2026, porque produto deixou de ser ação: o
  // rodapé do painel diz "N / N ações detalhadas" e tem de bater com o total
  // mostrado. Se produto continuasse aqui, o rodapé falaria de 798 enquanto o
  // indicador principal mostrasse 726.
  //
  // A conta mora em src/historico/cobertura.js (com teste). O ponto central: a
  // situação que decide se a ação entra é a de `bi_acoes` — a mesma que filtra o
  // painel, mais abaixo —, não a coluna que a descoberta carimba com o filtro da
  // busca. Lendo de fontes diferentes, selo e painel discordavam (536 × 535 em
  // 2024). De lá saem também as ações retiradas por situação e os códigos
  // provisórios, para o site poder dizer quantos são.
  const { cobertura, coberturaProducao, retiradas, aguardandoNumero } = calcularCobertura({
    historicas: hist, bi: acoes, valida: acaoValida,
    foraDoEscopo: foraDoEscopoPublico, ehAcao: ehAcaoDeExtensao, ehProvisorio: ehCodigoProvisorio,
  });

  // Só publica anos "recentes" (>= ANO_MINIMO) e com cobertura razoável (>= 50%).
  // O piso de ano evita expor no painel público anos antigos detalhados por
  // backfill (ex.: 2020, coletado tardiamente) que não fazem parte do recorte
  // atual do Observatório. Cobertura baixa também descarta o ano. Ajustável por env.
  const LIMITE_COBERTURA = 0.5;
  // O piso é o ano mais antigo COMPLETO — não basta estar detalhado, a
  // classificação de participantes por CPF precisa estar fechada; publicar um
  // ano pela metade mostraria participação subestimada, o que pareceria queda
  // de desempenho quando é só processamento pendente.
  // 2022 desde 19/08/2026. **2021 desde 07/10/2026**: as duas últimas ações
  // pendentes do ano (EV139-2021 e EV198-2021) foram classificadas em
  // 29/09/2026, fechando 508/508 — o motivo que o mantinha fora deixou de valer.
  // 2020 segue fora por outro motivo: é backfill incompleto (471 ações, todas
  // EVENTO, sem cursos nem produtos).
  // Alterar aqui (e não só por env) porque o orquestrador regenera o painel ao
  // fim de cada coleta e voltaria ao padrão antigo, derrubando anos do ar.
  const ANO_MINIMO = parseInt(process.env.OBSERVATORIO_ANO_MINIMO || '2021', 10);
  // ── indicador 3: estudantes DISTINTOS nas equipes de eventos, por ano ─────
  // O numerador é PESSOA, não registro: quem entrou em cinco equipes conta uma
  // vez no ano. Sem matrícula nem CPF na lista de equipe, a única chave que
  // temos é o NOME normalizado — e isso tem erro nos dois sentidos: homônimo
  // vira uma pessoa só, grafia diferente vira duas. É estimativa, e a página
  // diz isso.
  //
  // OUVINTE e EXPOSITOR ficam FORA: a tela "Membros da Equipe" do SIGAA mistura
  // plateia com execução (em 2025 eram 425 ouvintes e 826 expositores entre os
  // 7.339 registros de discente). O indicador fala em equipe EXECUTORA.
  // A peneira (membros, discente, evento, sem plateia) mora em
  // src/historico/equipe-discentes.js, compartilhada com o script que mede a
  // pós dentro desta mesma contagem.
  const nomesPorAno = nomesDiscentesPorAno(equipe, dataset);

  // ── a pós-graduação sai do numerador ─────────────────────────────────────
  // O indicador fala em "estudantes de GRADUAÇÃO" e o denominador é a população
  // de graduação; os alunos de pós que aparecem em equipe de evento eram contados
  // no numerador, o que é laranja dividida por maçã. Até 14/11/2026 isso era
  // invisível, porque a lista de equipe não diz o nível de ninguém — a coleta de
  // perfil é que descobriu, buscando cada nome nos dois módulos do SIGAA.
  //
  // O arquivo lido aqui tem SÓ CONTAGEM POR ANO, nenhum nome: o perfil mora em
  // data-privado (fora do git) e não entra no gerador. Sem o arquivo, o número
  // fica como antes e a página avisa — nunca cai calado.
  // Refazer com: node scripts/nivel-perfil-discente.js --exportar
  let posEmEquipes = null;
  try {
    posEmEquipes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'pos-em-equipes.json'), 'utf8'));
  } catch (e) {
    console.warn('[aviso] pos-em-equipes.json ausente: o indicador de graduação seguirá com a pós dentro');
  }
  // Perfil dos discentes das equipes (cartão "Perfil dos membros"). Mesmo
  // arranjo da pós: o arquivo só tem contagem, já protegida na origem — grupo
  // de 1 a 4 pessoas não sai com número —, e por isso pode ir para o site.
  // Sem ele o cartão diz que o perfil não está disponível; nunca inventa.
  let perfilEquipes = null;
  try {
    perfilEquipes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'perfil-equipes.json'), 'utf8'));
  } catch (e) {
    console.warn('[aviso] perfil-equipes.json ausente: o cartão de perfil discente ficará sem dados');
  }
  const envolvidosEventos = {};
  const posPorAno = (posEmEquipes && posEmEquipes.emEquipesDeEventos) || {};
  Object.keys(nomesPorAno).forEach((a) => {
    const pos = Number(posPorAno[a]) || 0;
    envolvidosEventos[a] = Math.max(0, nomesPorAno[a].size - pos);
  });
  // O mesmo indicador sobre as equipes de CURSOS (página Cursos). Mesma
  // peneira, mesma retirada da pós — que tem a sua própria contagem por ano.
  const envolvidosCursos = {};
  const nomesCursos = nomesDiscentesPorAno(equipe, dataset, 'CURSO');
  const posCursos = (posEmEquipes && posEmEquipes.emEquipesDeCursos) || {};
  Object.keys(nomesCursos).forEach((a) => {
    envolvidosCursos[a] = Math.max(0, nomesCursos[a].size - (Number(posCursos[a]) || 0));
  });
  // E sobre as equipes de PROGRAMAS (página Programas): por ano de cadastro, só
  // programa que aconteceu; e, no ano corrente, sobre os EM EXECUÇÃO — vigência
  // cruzando o ano, cadastrados em qualquer ano. A pós sai pela contagem da
  // mesma origem (pos-em-equipes.json).
  const progValidos = dataset.filter((a) => a.tipo === 'PROGRAMA' && acaoValida(a.sit));
  const envolvidosProgramas = {};
  const nomesProg = nomesDiscentesPorAno(equipe, progValidos, 'PROGRAMA');
  const posProg = (posEmEquipes && posEmEquipes.emEquipesDeProgramas) || {};
  Object.keys(nomesProg).forEach((a) => {
    envolvidosProgramas[a] = Math.max(0, nomesProg[a].size - (Number(posProg[a]) || 0));
  });
  const anoAtual = String(new Date().getFullYear());
  const emExecucao = new Set(progValidos.filter((p) => vigenciaCruzaAno(vigPorCodigo[p.cod], anoAtual)).map((p) => p.cod));
  const posExec = (posEmEquipes && posEmEquipes.emProgramasEmExecucao) || {};
  // E sobre as equipes de PROJETOS (página Projetos), na mesma régua.
  const projValidos = dataset.filter((a) => a.tipo === 'PROJETO' && acaoValida(a.sit));
  const envolvidosProjetos = {};
  const nomesProj = nomesDiscentesPorAno(equipe, projValidos, 'PROJETO');
  const posProj = (posEmEquipes && posEmEquipes.emEquipesDeProjetos) || {};
  Object.keys(nomesProj).forEach((a) => { envolvidosProjetos[a] = Math.max(0, nomesProj[a].size - (Number(posProj[a]) || 0)); });
  const projExec = new Set(projValidos.filter((p) => vigenciaCruzaAno(vigPorCodigo[p.cod], anoAtual)).map((p) => p.cod));
  const posExecProj = (posEmEquipes && posEmEquipes.emProjetosEmExecucao) || {};
  const totalProjExec = nomesDiscentesDeCodigos(equipe, projExec).size;
  const envolvidosProjetosExec = { [anoAtual]: Math.max(0, totalProjExec - (Number(posExecProj[anoAtual]) || 0)) };
  // E sobre as equipes de PRESTAÇÃO DE SERVIÇOS (15/11/2026), por ano do cadastro.
  const servValidos = dataset.filter((a) => a.tipo === 'PRESTAÇÃO DE SERVIÇOS' && acaoValida(a.sit));
  const envolvidosServicos = {};
  const nomesServ = nomesDiscentesPorAno(equipe, servValidos, 'PRESTAÇÃO DE SERVIÇOS');
  const posServ = (posEmEquipes && posEmEquipes.emEquipesDeServicos) || {};
  Object.keys(nomesServ).forEach((a) => { envolvidosServicos[a] = Math.max(0, nomesServ[a].size - (Number(posServ[a]) || 0)); });
  const totalProgExec = nomesDiscentesDeCodigos(equipe, emExecucao).size;
  const envolvidosProgramasExec = { [anoAtual]: Math.max(0, totalProgExec - (Number(posExec[anoAtual]) || 0)) };

  // ── a pós deixa de ser desconto silencioso e passa a ser número na tela ───
  // Pedido de Celso Cardoso Silva em 30/11/2026. Até aqui a pós era subtraída em
  // seis lugares e o resultado saía como se a pós não existisse; o número já
  // estava no pos-em-equipes.json, só não chegava à página.
  //
  // De cada modalidade sai o PAR: `pos` (quantos da pós) e `total` (quantas
  // pessoas na equipe antes da subtração). O par é o que permite à página dizer
  // "3 da pós entre 1.559" sem recalcular nada — e `total - pos` é exatamente o
  // envolvidos* publicado ao lado, então os três números sempre fecham.
  const parDeNivel = (contagensPos, totais) => {
    const pos = {}, total = {};
    Object.keys(totais).forEach((a) => {
      const p = Number((contagensPos || {})[a]) || 0;
      const t = Number(totais[a]) || 0;
      // Mais pós do que gente na equipe não acontece, mas se acontecesse seria
      // sinal de arquivo desencontrado: não publicar número impossível.
      pos[a] = Math.min(p, t);
      total[a] = t;
    });
    return { pos, total };
  };
  const tamanhos = (porAno) => Object.fromEntries(Object.keys(porAno).map((a) => [a, porAno[a].size]));
  const posPorModalidade = posEmEquipes ? {
    eventos: parDeNivel(posPorAno, tamanhos(nomesPorAno)),
    cursos: parDeNivel(posCursos, tamanhos(nomesCursos)),
    programas: parDeNivel(posProg, tamanhos(nomesProg)),
    programasExec: parDeNivel(posExec, { [anoAtual]: totalProgExec }),
    projetos: parDeNivel(posProj, tamanhos(nomesProj)),
    projetosExec: parDeNivel(posExecProj, { [anoAtual]: totalProjExec }),
    servicos: parDeNivel(posServ, tamanhos(nomesServ)),
  } : null;

  // ── denominador: POPULAÇÃO ANUAL, não matrícula de um semestre ────────────
  // Decisão de 12/11/2026. O IBEU escreve "matriculados", mas matrícula é uma
  // foto de UM semestre e o numerador destes indicadores é do ANO inteiro —
  // dividir gente do ano por gente de meio ano infla o resultado. A adaptação
  // está declarada na página e aqui.
  let populacaoAnual = {};
  try {
    const inst = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'institucional.json'), 'utf8'));
    Object.entries(inst.estudantesAtivos || {}).forEach(([ano, r]) => {
      if (r && r.status === 'confirmado' && Number(r.valor) > 0) populacaoAnual[ano] = { valor: Number(r.valor), fonte: r.fonte || '' };
    });
  } catch (e) {
    console.warn('  aviso: não li estudantesAtivos do institucional.json —', e.message);
  }

  const todosAnos = [...new Set(dataset.map(a => a.ano).filter(Boolean))].sort();
  const anos = todosAnos.filter(a => {
    const c = cobertura[a];
    return parseInt(a, 10) >= ANO_MINIMO && c && c.descoberto > 0 && (c.coletadas / c.descoberto) >= LIMITE_COBERTURA;
  });
  const descartados = todosAnos.filter(a => !anos.includes(a));

  // mantém no dataset só as ações dos anos publicáveis (reduz tamanho) — e só
  // as que ACONTECERAM (ver acaoValida, lá em cima).
  const datasetPub = dataset.filter(a => anos.includes(a.ano) && acaoValida(a.sit));

  // Separa AÇÃO de PRODUÇÃO ACADÊMICA (ver src/historico/tipos-acao.js).
  // Esta é a linha que faz todas as páginas obedecerem de uma vez: elas leem
  // `DADOS.acoes`, então produto sai do total, dos gráficos, dos filtros e dos
  // recortes por campus/área/ODS sem precisar tocar em cada uma.
  const datasetAcoes = datasetPub.filter(a => ehAcaoDeExtensao(a.tipo));
  const datasetProducao = datasetPub.filter(a => !ehAcaoDeExtensao(a.tipo));

  const anoMax = anos[anos.length - 1];
  const anoCorrente = String(new Date().getFullYear());
  // o ano mais recente é "parcial" se for o ano-calendário corrente
  const anoParcial = (anoMax === anoCorrente) ? anoMax : null;
  const anoPadrao = anoParcial && anos.length > 1 ? anos[anos.length - 2] : anoMax;

  const agora = new Date();
  const atualizado = `${String(agora.getDate()).padStart(2, '0')} ${MESES_PT[agora.getMonth()]} ${agora.getFullYear()}`;

  const cobPub = {};
  anos.forEach(a => { cobPub[a] = cobertura[a]; });
  const cobProdPub = {};
  anos.forEach(a => { cobProdPub[a] = coberturaProducao[a] || { coletadas: 0, descoberto: 0 }; });
  // O que ficou FORA do painel, por ano publicado: ações detalhadas mas
  // canceladas, removidas, devolvidas ou não aprovadas (`retiradas`), e códigos
  // que o SIGAA ainda não numerou (`aguardandoNumero`). Só anos com algo a dizer.
  const retiradasPub = {};
  const aguardandoPub = {};
  anos.forEach(a => {
    if (retiradas[a]) retiradasPub[a] = retiradas[a];
    if (aguardandoNumero[a]) aguardandoPub[a] = aguardandoNumero[a];
  });

  const dados = { geradoEm: agora.toISOString(), atualizado, anos, anoPadrao, anoParcial,
    cobertura: cobPub, coberturaProducao: cobProdPub, retiradas: retiradasPub, aguardandoNumero: aguardandoPub, publicos,
    envolvidosEventos, envolvidosCursos, envolvidosProgramas, envolvidosProgramasExec, envolvidosProjetos, envolvidosProjetosExec, envolvidosServicos, populacaoAnual,
    // A pós fica GUARDADA, não apagada: sai do indicador de graduação e segue
    // publicada aqui como informação própria, ano a ano.
    posEmEquipes: posEmEquipes ? { aplicado: true, porAno: posPorAno, porModalidade: posPorModalidade, pessoas: posEmEquipes.pessoas || null, fonte: posEmEquipes.fonte || '', gerado: posEmEquipes.gerado || '' } : { aplicado: false },
    perfilEquipes: perfilEquipes ? { anos: perfilEquipes.anos || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    perfilEquipesProgramas: perfilEquipes && perfilEquipes.programas ? { anos: perfilEquipes.programas.anos || {}, exec: perfilEquipes.programas.exec || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    // Todas as modalidades juntas, sem repetir pessoa (página Quem Faz e Para Quem).
    perfilEquipesTodas: perfilEquipes && perfilEquipes.todas ? { anos: perfilEquipes.todas.anos || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    perfilEquipesProdutos: perfilEquipes && perfilEquipes.produtos ? { anos: perfilEquipes.produtos.anos || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    perfilEquipesServicos: perfilEquipes && perfilEquipes.servicos ? { anos: perfilEquipes.servicos.anos || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    perfilEquipesProjetos: perfilEquipes && perfilEquipes.projetos ? { anos: perfilEquipes.projetos.anos || {}, exec: perfilEquipes.projetos.exec || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    perfilEquipesCursos: perfilEquipes && perfilEquipes.cursos ? { anos: perfilEquipes.cursos.anos || {}, reguas: perfilEquipes.reguas || {}, limiar: perfilEquipes.limiar || 5, gerado: perfilEquipes.gerado || '' } : null,
    formatosCirculantes: FORMATOS_CIRCULANTES,
    acoes: datasetAcoes, producao: datasetProducao };

  fs.writeFileSync(SAIDA, JSON.stringify(dados) + '\n', 'utf8');

  // ---- RESUMO DE CADA AÇÃO (painel de detalhe de Eventos e Cursos) ----
  // O resumo é o texto da proposta no SIGAA, coletado no detalhamento. São
  // ~1.000 caracteres por ação e quase 3 MB no conjunto — grande demais para o
  // dados.json, que toda página baixa inteiro. Vai um arquivo POR ANO em
  // site/observatorio/resumos/, e a página só busca o do ano quando alguém
  // abre o detalhe de uma ação. Só entram as ações publicadas no painel.
  // E-mail e telefone escritos no texto saem: é dado pessoal que não acrescenta
  // nada ao resumo.
  await gravarResumos(client, datasetPub.map((a) => a.cod), anos);

  // ---- dataset de CURRICULARIZAÇÃO (página /observatorio/curricularizacao.html) ----
  // Inclui o código da ação e o campo "Atividade Complementar Curricular Extensionista"
  // como TRI-ESTADO real: true=SIM, false=NÃO, null=em branco no SIGAA. Como bi_acoes só
  // tem ações já detalhadas, null = "detalhada mas o formulário veio vazio" (não "não coletada").
  const datasetCurric = acoes
    .filter(a => anos.includes(String(a.ano || '')) && acaoValida(a.situacao))
    .map(a => ({
      codigo: a.codigo || '',
      ano: String(a.ano || ''),
      tipo: a.tipo || '',
      tipoEsp: a.tipo_especifico || null,
      area: a.area_principal ? titulo(a.area_principal) : 'Não informada',
      campus: campusDeUnidade(a.unidade),
      ch: num(a.carga_horaria_horas),
      ac: (a.atividade_complementar === true ? true : (a.atividade_complementar === false ? false : null)),
      ods: odsPorCodigo[a.codigo] || [],
    }));
  // Mesma separação do painel: a régua dos 10% é da Res. CNE/CES 7/2018, e o
  // art. 8º dela não tem produto entre as modalidades. Então a TAXA de ações
  // marcadas como ACE passa a ser medida sobre as cinco modalidades. Produto
  // marcado como ACE continua no arquivo, em `producao`, porque é justamente o
  // achado que interessa: uma cartilha declarada atividade curricular
  // extensionista numa norma onde cartilha não é modalidade.
  const curricAcoes = datasetCurric.filter(a => ehAcaoDeExtensao(a.tipo));
  const curricProducao = datasetCurric.filter(a => !ehAcaoDeExtensao(a.tipo));

  // ---- vínculo ACE→CURSO (curricularização por curso) ----
  // Lê as turmas coletadas no drill (detalhes.turmasCurricularizacao) das ações ACE e
  // explode UMA linha por curso vinculado (uma ação que toca 2 cursos aparece 2×).
  const codigosACE = datasetCurric.filter(a => a.ac === true).map(a => a.codigo);
  const acePorCodigo = Object.fromEntries(datasetCurric.map(a => [a.codigo, a]));
  const cursos = [];
  // Quem o robô já abriu a lupa para ver as turmas. A distinção importa porque
  // sem ela a página acusa a comunidade por uma lacuna que é NOSSA: uma ação
  // sem vínculo pode ser "o coordenador não ligou a turma no SIGAA" OU "o robô
  // ainda não passou por ela". Em 13/11/2026 eram 51 do segundo caso, e das 91
  // que o robô abriu, NENHUMA estava sem turma — ou seja, quase tudo que parece
  // falha de cadastro é, na verdade, coleta que falta.
  const comDrill = new Set();
  // E quem, tendo sido aberto, realmente TEM turma vinculada no SIGAA.
  const comTurma = new Set();
  // E quem está ligado a componente do FORMA PARÁ: o curso existe, é da UFRA,
  // mas fica fora dos 44 PPCs de sede — então a ação não tem onde ser
  // contada na régua dos 10%. Melhor dizer isso do que marcá-la "sem curso".
  const comFormaPara = new Set();
  // E, dessas, o componente que fez a ligação — a prova, não o relato.
  const fpComponente = [];
  if (codigosACE.length) {
    // detalhes é grande — busca só das ACE (dezenas). 'in' aguenta esse volume.
    const detRows = await buscarPorCodigos(client, 'acoes_historicas', 'codigo, detalhes', codigosACE);
    detRows.forEach(r => {
      const d = r.detalhes || {};
      // A chave existe (mesmo valendo null) quando o drill rodou; ausente, não rodou.
      if (d && Object.prototype.hasOwnProperty.call(d, 'turmasCurricularizacao')) comDrill.add(r.codigo);
      const turmas = Array.isArray(d.turmasCurricularizacao) ? d.turmasCurricularizacao : [];
      if (turmas.length) comTurma.add(r.codigo);
      const turmasFP = turmas.filter((t) => ehComponenteFormaPara(t.codigoComponente));
      if (turmasFP.length) {
        comFormaPara.add(r.codigo);
        // A ligação de sistema guarda O COMPONENTE: é ele a prova, e é ele que
        // a página mostra. O polo o componente não diz (ver forma-para.js).
        fpComponente.push({ codigo: r.codigo, ano: (acePorCodigo[r.codigo] || {}).ano || '',
          titulo: d.titulo || d.tituloLista || '',
          comps: turmasFP.map((t) => ({ cod: t.codigoComponente, nome: t.componente || '',
            ch: num(t.chComponente), sem: t.semestre || '' })) });
      }
      const base = acePorCodigo[r.codigo] || {};
      turmas.forEach(t => {
        // Deriva curso/campus do CÓDIGO do componente (prefixo) na hora de gerar —
        // assim, ampliar o mapa de cursos não exige re-coletar, só re-gerar.
        const info = cursoPorCodigoComponente(t.codigoComponente);
        if (!info) return; // prefixo ainda não mapeado
        cursos.push({
          codigo: r.codigo,
          titulo: d.titulo || d.tituloLista || '',
          ano: base.ano || '',
          area: base.area || 'Não informada',
          ch: num(base.ch),                       // CH da ação
          chComponente: num(t.chComponente),      // CH do componente no currículo
          curso: info.curso,
          campus: info.campus,
          componente: t.componente || '',
          codigoComponente: t.codigoComponente || '',
          semestre: t.semestre || '',
        });
      });
    });
  }

  // Dedup: uma ação conta UMA vez por curso (2 turmas do mesmo curso = 1 vínculo).
  const vistosCurso = new Set();
  const cursosUnicos = cursos.filter((c) => {
    const k = `${c.codigo}|${c.curso}|${c.campus}`;
    if (vistosCurso.has(k)) return false;
    vistosCurso.add(k);
    return true;
  });

  // ── AS AÇÕES DO FORMA PARÁ ────────────────────────────────────────────────
  // A união de dois conjuntos de forças diferentes, e a página mostra os dois
  // separados de propósito:
  //   `sis` — o componente curricular prova a ligação (1 ação em 14/11/2026);
  //   o resto — o coordenador escreveu no resumo que a turma é do programa.
  // Nenhum dos dois é o total verdadeiro: quem não escreveu e não amarrou a
  // turma fica de fora, e por isso o número é PISO, não contagem.
  const fpDeclaradas = await acoesQueSeDizemFormaPara(client);
  const fpPorCodigo = {};
  fpDeclaradas.forEach((a) => { fpPorCodigo[a.codigo] = Object.assign({}, a); });
  fpComponente.forEach((c) => {
    const a = (fpPorCodigo[c.codigo] = fpPorCodigo[c.codigo]
      || { codigo: c.codigo, ano: c.ano, tipo: '', titulo: c.titulo, polos: [] });
    a.sis = true;
    a.comps = c.comps;
  });
  const fpLista = Object.values(fpPorCodigo)
    .sort((a, b) => String(b.ano).localeCompare(String(a.ano)) || a.codigo.localeCompare(b.codigo));
  const fpContar = (chave) => {
    const m = {};
    fpLista.forEach((a) => { const k = a[chave] || '—'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'pt-BR'));
  };
  const fpPorPolo = {};
  fpLista.forEach((a) => (a.polos || []).forEach((pl) => { fpPorPolo[pl] = (fpPorPolo[pl] || 0) + 1; }));

  // 10% do MEC por curso (denominador SIGAA + numerador PPC) — o "coração" da curricularização.
  const dadosCurric = { geradoEm: agora.toISOString(), atualizado, anos, anoPadrao, anoParcial,
    cobertura: cobPub, coberturaProducao: cobProdPub, curriculo10: curriculo10(),
    // A creditação curricular curso a curso, do levantamento da PROEX sobre os
    // PPCs 2023 (src/historico/creditacao-curricular.js). O percentual vai
    // calculado aqui para a página não repetir a divisão.
    creditacao: {
      minimo: MINIMO_EXT,
      resumo: resumoCreditacao(),
      cursos: CURSOS_PPC.map(c => Object.assign({}, c, { pct: pctExtensao(c) })),
    },
    // `dr` (drill): o robô já abriu as turmas desta ação? Só faz sentido para
    // as ACE; nas demais fica de fora do arquivo.
    acoes: curricAcoes.map(a => (a.ac === true
      ? Object.assign({}, a, { dr: comDrill.has(a.codigo), tv: comTurma.has(a.codigo),
          fp: comFormaPara.has(a.codigo) || undefined })
      : a)),
    producao: curricProducao, cursos: cursosUnicos,
    // Quais modalidades têm campo de carga horária no SIGAA. Vai no arquivo
    // para a página não repetir a regra: só CURSO e EVENTO têm onde informar,
    // então só deles faz sentido cobrar (src/historico/tipos-acao.js).
    tiposComCH: TIPOS_COM_CARGA_HORARIA,
    // O Forma Pará é o outro lado do universo: 38 polos que a régua dos 44 não
    // cobre. Vai no arquivo com a vinculação oficial de cada polo ao campus
    // ofertante (src/historico/forma-para.js, levantamento DEC/PROEX).
    formaPara: Object.assign({}, resumoFormaPara(), {
      polos: POLOS_FP.length,
      lista: POLOS_FP,
      // As ações de extensão do programa (ver o bloco acima).
      acoes: {
        total: fpLista.length,
        comSistema: fpLista.filter((a) => a.sis).length,
        polosComAcao: Object.keys(fpPorPolo).length,
        porAno: Object.entries(fpLista.reduce((m, a) => { m[a.ano] = (m[a.ano] || 0) + 1; return m; }, {}))
          .sort((x, y) => x[0].localeCompare(y[0])),
        porTipo: fpContar('tipo'),
        porPolo: Object.entries(fpPorPolo).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'pt-BR')),
        lista: fpLista,
      },
      // Polos por Região de Integração, para o mapa pintar a área pela
      // quantidade. Calculado aqui e não no navegador: a página teria de
      // carregar o regioes.js inteiro só para fazer esta soma.
      // Entram TODAS as 12 RIs, inclusive as de zero — "nenhum polo" é
      // informação, e sem a linha o mapa não saberia pintá-las de neutro.
      porRI: (() => {
        const semAcento = (t) => String(t).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
        const ri = {};
        Object.keys(MUN_RI).forEach((m) => { ri[semAcento(m)] = MUN_RI[m]; });
        const conta = {};
        [...new Set(Object.values(MUN_RI))].forEach((r) => { conta[r] = 0; });
        POLOS_FP.forEach((pp) => {
          const r = ri[semAcento(pp.distrito || pp.polo)];
          if (r) conta[r] += 1;
        });
        return Object.entries(conta).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'pt-BR'));
      })(),
    }) };
  fs.writeFileSync(SAIDA_CURRIC, JSON.stringify(dadosCurric) + '\n', 'utf8');

  return { total: datasetAcoes.length, producao: datasetProducao.length,
    curric: curricAcoes.length, curricProducao: curricProducao.length,
    vinculosCurso: cursosUnicos.length, anos, anoPadrao, anoParcial, descartados,
    baseRH, saida: SAIDA, saidaCurric: SAIDA_CURRIC };
}

// Utilitários reaproveitados por outros geradores desta branch (gerar-relatorio-periodo.js,
// gerar-nota-mec.js, gerar-tabela-atividades-complementares.js, listar-docentes-coordenadores.js).
module.exports = { gerar, supa, buscarTudo, campusDeUnidade, titulo, num };

// Execução direta pelo CLI
if (require.main === module) {
  gerar()
    .then(r => {
      console.log(`Dataset: ${r.total} ações + ${r.producao} produtos (produção acadêmica) | anos ${r.anos.join(', ')} | padrão ${r.anoPadrao}${r.anoParcial ? ` | parcial ${r.anoParcial}` : ''}`);
      console.log(r.baseRH.origem
        ? `Registro funcional: ${r.baseRH.pessoas} servidores, lidos da ${r.baseRH.origem}`
        : 'Registro funcional: INDISPONÍVEL — vínculo e sexo saíram só por estimativa. NÃO publique este resultado.');
      console.log(`Gravado em ${r.saida}`);
      console.log(`Curricularização: ${r.curric} ações + ${r.curricProducao} produtos | gravado em ${r.saidaCurric}`);
    })
    .catch(e => { console.error('ERRO:', e.message); process.exit(1); });
}
