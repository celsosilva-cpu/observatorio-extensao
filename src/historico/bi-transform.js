const { parsearCargaHoraria, calcularDiasPeriodo } = require('../validacao/utils');
const storage = require('./storage');
const { foraDoEscopoPublico } = require('./escopo-publicavel');
const { resumirListasDeEquipe, escolherContagemDeEquipe } = require('./equipe-contagem');

// ── Função principal ──────────────────────────────────────────────────────────
async function executar({ execucaoId, onProgresso } = {}) {
  const log = (msg) => {
    const ts = new Date().toISOString().slice(11, 23);
    console.log(`[HIST:BI ${ts}] ${msg}`);
    if (onProgresso) onProgresso({ fase: 'bi_transform', mensagem: msg });
  };

  log('Buscando ações com detalhes coletados...');
  const acoes = await storage.buscarAcoesParaBI();
  log(`${acoes.length} ações para transformar`);

  // A equipe de cada ação tem duas leituras: os quatro números da ficha e a
  // lista nominal (acao_pessoa). O site já escolhia entre as duas; o BI gravava
  // sempre a ficha, e os dois discordavam. Agora a escolha é feita aqui, com a
  // mesma regra (equipe-contagem.js), e vale para quem lê bi_acoes — o Power BI
  // inclusive. Se as listas não puderem ser lidas, segue só com a ficha.
  let listasDeEquipe = new Map();
  try {
    listasDeEquipe = resumirListasDeEquipe(await storage.buscarListasDeEquipe());
  } catch (err) {
    log(`  AVISO: não foi possível ler as listas de equipe (${err.message}); a contagem segue pela ficha.`);
  }

  let processadas = 0;
  let erros = 0;
  let foraDeEscopo = 0;
  let equipePelaLista = 0;

  for (const acao of acoes) {
    try {
      const row = transformar(acao);
      // A trava de escopo: a modalidade que estiver na lista de
      // escopo-publicavel.js é coletada, mas não entra no BI nem no site.
      // Hoje a lista está VAZIA (programa, projeto e prestação de serviços
      // saíram dela em 05/11/2026) e tudo passa. A trava continua aqui porque
      // buscarAcoesParaBI é "tudo ou nada": sem ela, bastaria detalhar uma
      // modalidade para publicá-la.
      if (foraDoEscopoPublico(row.tipo)) { foraDeEscopo++; continue; }

      const equipe = escolherContagemDeEquipe({
        ficha: { externo: row.membros_externo, docente: row.membros_docente, discente: row.membros_discente, servidor: row.membros_servidor },
        fichaEm: acao.detalhes_coletados_em || null,
        lista: listasDeEquipe.get(row.codigo) || null,
      });
      // Só troca quando a lista prevalece: sem lista, o que a ficha trouxe fica
      // como veio — inclusive vazio, que quer dizer "não sei", e não zero.
      if (equipe.fonte === 'lista') {
        const mudou = ['externo', 'docente', 'discente', 'servidor'].some((c) => (row[`membros_${c}`] ?? 0) !== equipe[c]);
        row.membros_externo = equipe.externo;
        row.membros_docente = equipe.docente;
        row.membros_discente = equipe.discente;
        row.membros_servidor = equipe.servidor;
        if (mudou) equipePelaLista++;
      }
      await storage.upsertBiAcao(row);
      
      const d = acao.detalhes || {};
      const odsList = row.ods || [];
      const municipiosList = Array.isArray(d.municipios) ? d.municipios : [];
      await storage.salvarBiAcoesAuxiliares(row.codigo, odsList, municipiosList);

      processadas++;

      if (processadas % 50 === 0) {
        log(`  ${processadas}/${acoes.length} transformadas...`);
        if (onProgresso) onProgresso({ fase: 'bi_transform', processadas, total: acoes.length });
      }
    } catch (err) {
      log(`  ERRO em ${acao.codigo}: ${err.message}`);
      erros++;
    }
  }

  log(`BI transform concluído: ${processadas} sucesso, ${erros} erros`
    + (foraDeEscopo ? `, ${foraDeEscopo} fora do escopo publicável` : '')
    + (equipePelaLista ? `, equipe pela lista nominal em ${equipePelaLista}` : ''));
  return { total: processadas, erros, foraDeEscopo };
}

// ── Transforma uma ação histórica para o formato BI ──────────────────────────
function transformar(acao) {
  const d = acao.detalhes || {};

  const cargaHorariaHoras = parsearCargaHoraria(d.cargaHoraria || acao.carga_horaria);

  const { inicio: periodoInicio, fim: periodoFim } = parsearPeriodo(
    d.periodoRealizacao || d.periodoEvento
  );

  const odsArray = parsearODS(d.ods);

  return {
    codigo:                acao.codigo,
    sigaa_id:              acao.sigaa_id,
    titulo:                d.titulo              || acao.titulo,
    ano:                   parseInt(d.ano)       || acao.ano,
    tipo:                  normalizarTipo(d.categoria || acao.tipo),
    situacao:              d.situacao            || acao.situacao    || null,
    coordenacao:           d.coordenacao         || acao.coordenacao || null,
    unidade:               d.unidadeProponente   || acao.unidade     || null,
    area_principal:        d.areaPrincipal       || null,
    area_cnpq:             d.areaCNPq            || null,
    fonte_financiamento:   d.fonteFinanciamento  || null,
    tipo_especifico:       d.tipoEvento || d.tipoCurso || d.tipoProduto || null,
    modalidade:            d.modalidadeCurso     || null,
    carga_horaria_turma:   parsearSimNao(d.cargaHorariaTurma),
    atividade_complementar: parsearSimNao(d.atividadeComplementar),
    ods:                   odsArray,
    municipios_count:      contarMunicipios(d.municipios),
    carga_horaria_horas:   cargaHorariaHoras,
    periodo_inicio:        periodoInicio,
    periodo_fim:           periodoFim,
    bolsas_solicitadas:    acao.bolsas_solicitadas,
    valor_faex:            acao.valor_faex,
    total_participantes:   d.totalParticipantes  ?? null,
    publico_alvo_interno:  d.publicoAlvoInterno  || null,
    publico_alvo_externo:  d.publicoAlvoExterno  || null,
    // Contagens por categoria (equipe organizadora + público alvo)
    membros_externo:       d.membrosExterno   ?? null,
    membros_docente:       d.membrosDocente   ?? null,
    membros_discente:      d.membrosDiscente  ?? null,
    membros_servidor:      d.membrosServidor  ?? null,
    publico_externo:       d.publicoExterno   ?? null,
    publico_docente:       d.publicoDocente   ?? null,
    publico_discente:      d.publicoDiscente  ?? null,
    publico_servidor:      d.publicoServidor  ?? null,
  };
}

// ── Funções auxiliares ────────────────────────────────────────────────────────

function normalizarTipo(tipo) {
  if (!tipo) return null;
  const t = String(tipo).toUpperCase();
  if (t.includes('EVENTO')) return 'EVENTO';
  if (t.includes('CURSO')) return 'CURSO';
  if (t.includes('PRODUTO')) return 'PRODUTO';
  return String(tipo).toUpperCase();
}

function parsearSimNao(valor) {
  if (!valor) return null;
  return /^s(im)?$/i.test(String(valor).trim());
}

function parsearPeriodo(periodo) {
  if (!periodo) return { inicio: null, fim: null };
  const m = periodo.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s*a\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return { inicio: null, fim: null };
  const [, d1, m1, y1, d2, m2, y2] = m;
  return {
    inicio: `${y1}-${m1.padStart(2,'0')}-${d1.padStart(2,'0')}`,
    fim:    `${y2}-${m2.padStart(2,'0')}-${d2.padStart(2,'0')}`,
  };
}

function parsearODS(ods) {
  if (!ods) return null;
  if (Array.isArray(ods)) return ods.map(String);
  if (typeof ods === 'string') return ods.split('\n').map(s => s.trim()).filter(Boolean);
  return null;
}

function contarMunicipios(municipios) {
  if (!municipios) return null;
  if (Array.isArray(municipios)) return municipios.length;
  if (typeof municipios === 'string') {
    return municipios.split('\n').filter(l => l.trim()).length;
  }
  return null;
}

module.exports = { executar, transformar };
