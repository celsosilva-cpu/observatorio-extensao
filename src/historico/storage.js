const { createClient } = require('@supabase/supabase-js');
const ws = require('ws');
const { fetchResiliente } = require('./fetch-resiliente');
const { separarProvisorios } = require('./fila-resumo');

let _cliente = null;

function cliente() {
  if (!_cliente) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL e SUPABASE_KEY são obrigatórias no .env');
    // Em Node < 22 (caso do Railway com Node 18), o supabase-js não tem WebSocket
    // nativo. Injetamos o pacote `ws` como transport realtime para evitar erro.
    // Um soluço de rede de poucos minutos derrubou duas execuções seguidas do
    // detalhamento (18/08/2026). O supabase-js aceita fetch customizado, então
    // a tolerância a falha transitória entra aqui, de uma vez, para todas as
    // chamadas — em vez de espalhar retry por cada função deste arquivo.
    _cliente = createClient(url, key, {
      realtime: { transport: ws },
      global: { fetch: fetchResiliente },
    });
  }
  return _cliente;
}

// Para os testes trocarem o banco por um dublê (`usarCliente(null)` desfaz).
function usarCliente(c) { _cliente = c; }

// ════════════════════════════════════════════════════════════════════════════
// AÇÕES HISTÓRICAS
// Chave de negócio: 'codigo' (PD010-2026, EV136-2026)
// Chave técnica do SIGAA: 'sigaa_id' (nullable, descoberto no detalhamento)
// ════════════════════════════════════════════════════════════════════════════

async function upsertAcao(acao) {
  const { error } = await cliente()
    .from('acoes_historicas')
    .upsert(
      { ...acao, ultima_atualizacao_em: new Date().toISOString() },
      { onConflict: 'codigo' }
    );
  if (error) throw new Error(`upsertAcao: ${error.message}`);
}

async function upsertAcoes(acoes) {
  if (!acoes.length) return;
  const agora = new Date().toISOString();
  // Dedup por codigo: a planilha do SIGAA às vezes lista o mesmo código 2x
  // (ex.: 2024). Sem dedup, o upsert falha ("ON CONFLICT DO UPDATE command
  // cannot affect row a second time"). Mantém a última ocorrência de cada código.
  const porCodigo = new Map();
  for (const a of acoes) porCodigo.set(a.codigo, { ...a, ultima_atualizacao_em: agora });
  const rows = [...porCodigo.values()];
  const { error } = await cliente()
    .from('acoes_historicas')
    .upsert(rows, { onConflict: 'codigo' });
  if (error) throw new Error(`upsertAcoes: ${error.message}`);
}

async function buscarAcaoPorCodigo(codigo) {
  const { data, error } = await cliente()
    .from('acoes_historicas')
    .select('*')
    .eq('codigo', codigo)
    .maybeSingle();
  if (error) throw new Error(`buscarAcaoPorCodigo: ${error.message}`);
  return data;
}

// Retorna os CÓDIGOS das ações que batem com o filtro (ano/situacao/tipos).
// Usado para detalhamento ESCOPADO (atualizar só o grupo filtrado).
// situacao/ano vazios ou "TODOS" não restringem.
// Pagina em lotes de 1000 — o Supabase corta cada select nesse limite. Sem
// isso, um filtro com mais de 1.000 ações faria a coleta detalhar só as
// primeiras 1.000 e terminar sem avisar que ficou coisa de fora.
async function buscarCodigosPorFiltro({ ano, situacao, tipos } = {}) {
  const tiposArr = Array.isArray(tipos) ? tipos : (tipos ? [tipos] : []);
  const passo = 1000;
  const codigos = [];
  for (let de = 0; ; de += passo) {
    let q = cliente().from('acoes_historicas').select('codigo');
    if (ano && ano !== 'TODOS') q = q.eq('ano', ano);
    if (situacao && situacao !== 'TODOS') q = q.eq('situacao', situacao);
    if (tiposArr.length) q = q.in('tipo', tiposArr);
    const { data, error } = await q.order('codigo').range(de, de + passo - 1);
    if (error) throw new Error(`buscarCodigosPorFiltro: ${error.message}`);
    codigos.push(...(data || []).map((r) => r.codigo));
    if (!data || data.length < passo) break;
  }
  return codigos;
}

// Códigos das ações de certos tipos que AINDA não foram detalhadas.
// Serve para retomar uma coleta grande de onde parou: a cada execução sobra só
// o que falta, sem recoletar o que já está na base (ao contrário do
// detalhamento escopado por filtro, que força recoleta).
// Pagina em lotes de 1000 — o Supabase corta cada select nesse limite.
async function buscarCodigosNaoDetalhados({ tipos = [], anos = [] } = {}) {
  const passo = 1000;
  const codigos = [];
  for (let de = 0; ; de += passo) {
    let q = cliente()
      .from('acoes_historicas')
      .select('codigo')
      .eq('detalhes_coletados', false);
    if (tipos.length) q = q.in('tipo', tipos);
    if (anos.length)  q = q.in('ano', anos);
    const { data, error } = await q.order('codigo').range(de, de + passo - 1);
    if (error) throw new Error(`buscarCodigosNaoDetalhados: ${error.message}`);
    codigos.push(...(data || []).map((r) => r.codigo));
    if (!data || data.length < passo) break;
  }
  return codigos;
}

// Colunas que podem sair deste serviço para quem não se identifica. A lista é
// explícita — coluna nova não sai por omissão —, e o que fica de fora é o que
// importa: `detalhes`, o JSONB cru da ficha do SIGAA, que traz contato da
// coordenação e texto livre. O site nunca publicou esse conteúdo; as consultas
// de leitura da API também não devem entregá-lo (até 30/11/2026 faziam
// `select('*')`).
const COLUNAS_PUBLICAS = [
  'codigo', 'sigaa_id', 'titulo', 'ano', 'tipo', 'prefixo_codigo', 'situacao',
  'coordenacao', 'unidade', 'bolsas_solicitadas', 'valor_faex',
  'detalhes_coletados', 'detalhes_coletados_em', 'primeira_coleta_em', 'ultima_atualizacao_em',
].join(', ');

// Uma ação, sem o JSONB cru — é esta que a API serve.
async function buscarAcaoPublica(codigo) {
  const { data, error } = await cliente()
    .from('acoes_historicas')
    .select(COLUNAS_PUBLICAS)
    .eq('codigo', codigo)
    .maybeSingle();
  if (error) throw new Error(`buscarAcaoPublica: ${error.message}`);
  return data;
}

async function listarAcoes({ pagina = 1, porPagina = 50, ano, situacao, tipo } = {}) {
  let q = cliente().from('acoes_historicas').select(COLUNAS_PUBLICAS, { count: 'exact' });
  if (ano)      q = q.eq('ano', ano);
  if (situacao) q = q.eq('situacao', situacao);
  if (tipo)     q = q.eq('tipo', tipo);
  q = q.order('ano', { ascending: false })
       .order('codigo', { ascending: false })
       .range((pagina - 1) * porPagina, pagina * porPagina - 1);
  const { data, count, error } = await q;
  if (error) throw new Error(`listarAcoes: ${error.message}`);
  return { acoes: data, total: count };
}

async function atualizarDetalhes(codigo, detalhes, hash, camposExtras = {}) {
  const { error } = await cliente()
    .from('acoes_historicas')
    .update({
      detalhes,
      hash_detalhes: hash,
      detalhes_coletados: true,
      detalhes_coletados_em: new Date().toISOString(),
      ultima_atualizacao_em: new Date().toISOString(),
      ...camposExtras,                   // permite atualizar sigaa_id, situacao, etc.
    })
    .eq('codigo', codigo);
  if (error) throw new Error(`atualizarDetalhes: ${error.message}`);
}

// Marca como coletada sem reescrever os detalhes. Usado quando o hash não
// mudou (dados idênticos) mas precisamos garantir detalhes_coletados=true —
// ex.: a descoberta zera essa flag e o BI dependeria dela para incluir a ação.
// `situacao` (opcional): a que a ficha acabou de mostrar. A coluna pode ter sido
// carimbada pela descoberta com o filtro da busca; quando a ficha é relida e não
// mudou, este é o único ponto em que a coluna volta a concordar com ela.
async function marcarColetado(codigo, { situacao } = {}) {
  const campos = { detalhes_coletados: true, detalhes_coletados_em: new Date().toISOString() };
  if (situacao) campos.situacao = situacao;
  const { error } = await cliente()
    .from('acoes_historicas')
    .update(campos)
    .eq('codigo', codigo);
  if (error) throw new Error(`marcarColetado: ${error.message}`);
}

async function buscarHashAtual(codigo) {
  const { data, error } = await cliente()
    .from('acoes_historicas')
    .select('hash_detalhes')
    .eq('codigo', codigo)
    .maybeSingle();
  if (error) throw new Error(`buscarHashAtual: ${error.message}`);
  return data?.hash_detalhes ?? null;
}

// ════════════════════════════════════════════════════════════════════════════
// FILA DE DETALHAMENTO (chave = código institucional)
// ════════════════════════════════════════════════════════════════════════════

async function adicionarNaFila(codigos) {
  if (!codigos.length) return;
  const rows = codigos.map(c => ({ codigo: c, status: 'pendente', tentativas: 0 }));
  const { error } = await cliente()
    .from('fila_detalhamento')
    .upsert(rows, { onConflict: 'codigo', ignoreDuplicates: true });
  if (error) throw new Error(`adicionarNaFila: ${error.message}`);
}

async function buscarPendentes(limite = 100) {
  const { data, error } = await cliente()
    .from('fila_detalhamento')
    .select('*')
    .in('status', ['pendente', 'erro'])
    .lt('tentativas', 3)
    .order('criado_em')
    .limit(limite);
  if (error) throw new Error(`buscarPendentes: ${error.message}`);
  return data;
}

async function marcarProcessando(codigo) {
  const { error } = await cliente()
    .from('fila_detalhamento')
    .update({ status: 'processando', atualizado_em: new Date().toISOString() })
    .eq('codigo', codigo);
  if (error) throw new Error(`marcarProcessando: ${error.message}`);
}

// Deu certo: o histórico de falhas desta ação se encerra aqui. Sem zerar, uma
// ação que falhou duas vezes meses atrás ficaria a uma falha de sair da fila.
async function marcarConcluido(codigo) {
  const { error } = await cliente()
    .from('fila_detalhamento')
    .update({ status: 'concluido', tentativas: 0, atualizado_em: new Date().toISOString() })
    .eq('codigo', codigo);
  if (error) throw new Error(`marcarConcluido: ${error.message}`);
}

// O contador de tentativas é o DO BANCO, lido aqui. Até 30/11/2026 quem chamava
// informava quantas tentativas a ação já tinha, e o valor gravado era esse + 1.
// Na coleta pelo filtro ("Iniciar Coleta") o chamador não sabe — mandava sempre
// zero —, então toda falha gravava "1", por cima de um 2 ou de um 3 que já
// estivesse lá. O teto de três tentativas da fila nunca era alcançado por ali.
// Só um robô escreve por vez (trava do SIGAA), então ler e gravar em dois
// passos não disputa com ninguém.
async function marcarErro(codigo, mensagem) {
  const { data: atual, error: erroLer } = await cliente()
    .from('fila_detalhamento')
    .select('tentativas')
    .eq('codigo', codigo)
    .maybeSingle();
  if (erroLer) throw new Error(`marcarErro (leitura): ${erroLer.message}`);
  const { error } = await cliente()
    .from('fila_detalhamento')
    .update({
      status: 'erro',
      ultimo_erro: mensagem,
      tentativas: ((atual && atual.tentativas) || 0) + 1,
      atualizado_em: new Date().toISOString(),
    })
    .eq('codigo', codigo);
  if (error) throw new Error(`marcarErro: ${error.message}`);
}

async function resgatarAbandonados(minutosLimite = 30) {
  const cutoff = new Date(Date.now() - minutosLimite * 60_000).toISOString();
  const { data: candidatos, error: erroLer } = await cliente()
    .from('fila_detalhamento')
    .select('codigo, tentativas')
    .eq('status', 'processando')
    .lt('atualizado_em', cutoff);
  if (erroLer) throw new Error(`resgatarAbandonados (leitura): ${erroLer.message}`);
  if (!candidatos || candidatos.length === 0) return { resgatados: 0, codigos: [] };

  const agora = new Date().toISOString();
  const mensagem = `Resgatado pelo recovery: estava em 'processando' ha mais de ${minutosLimite} minutos sem progresso`;
  const rows = candidatos.map(c => ({
    codigo: c.codigo,
    status: 'erro',
    tentativas: (c.tentativas || 0) + 1,
    ultimo_erro: mensagem,
    atualizado_em: agora,
  }));
  const { error: erroAtualizar } = await cliente()
    .from('fila_detalhamento')
    .upsert(rows, { onConflict: 'codigo' });
  if (erroAtualizar) throw new Error(`resgatarAbandonados (atualizacao): ${erroAtualizar.message}`);

  return { resgatados: candidatos.length, codigos: candidatos.map(c => c.codigo) };
}

// Quem conta é o banco, um status por consulta (`head: true` pede só o número,
// nenhuma linha). A versão anterior trazia as linhas e contava aqui — e o
// Supabase corta cada select em 1.000 linhas. Com a fila maior que isso, o
// painel mostrava "1000 concluídas, 0 pendentes" havendo pendentes de verdade.
const STATUS_DA_FILA = ['pendente', 'processando', 'concluido', 'erro'];

async function contarFila() {
  const pares = await Promise.all(STATUS_DA_FILA.map(async (status) => {
    const { count, error } = await cliente()
      .from('fila_detalhamento')
      .select('*', { count: 'exact', head: true })
      .eq('status', status);
    if (error) throw new Error(`contarFila (${status}): ${error.message}`);
    return [status, count || 0];
  }));
  const contagem = Object.fromEntries(pares);

  // Códigos provisórios não são trabalho por fazer (ver fila-resumo.js): saem
  // de "pendente" e "com erro" e viram `aguardandoNumero`. O filtro do banco é
  // largo de propósito — nenhum código de verdade tem "xx" —; a regra exata é
  // aplicada aqui. São poucos por ano, então cabem numa consulta.
  // Estas duas consultas são um refinamento: se falharem, os quatro contadores
  // seguem valendo, só sem a separação.
  const { data: suspeitas, error: erroSuspeitas } = await cliente()
    .from('fila_detalhamento')
    .select('codigo, status')
    .neq('status', 'concluido')
    .ilike('codigo', '%xx%')
    .limit(1000);
  if (erroSuspeitas) return contagem;
  const resumo = separarProvisorios(contagem, suspeitas);

  // Desde quando a mais antiga das que esperam DE VERDADE está parada. Só se
  // pergunta quando há alguma: o painel consulta isto a cada cinco segundos, e
  // no dia a dia a fila está vazia.
  resumo.paradaDesde = null;
  if (resumo.pendente + resumo.erro > 0) {
    const { data: antiga, error: erroAntiga } = await cliente()
      .from('fila_detalhamento')
      .select('atualizado_em')
      .in('status', ['pendente', 'erro'])
      .not('codigo', 'ilike', '%xx%')
      .order('atualizado_em', { ascending: true })
      .limit(1);
    if (!erroAntiga && antiga && antiga[0]) resumo.paradaDesde = antiga[0].atualizado_em;
  }
  return resumo;
}

// ════════════════════════════════════════════════════════════════════════════
// EXECUÇÕES DE COLETA
// ════════════════════════════════════════════════════════════════════════════

async function criarExecucao(tipo, filtros) {
  const { data, error } = await cliente()
    .from('execucoes_coleta')
    .insert({ tipo, filtros, status: 'executando' })
    .select('id')
    .single();
  if (error) throw new Error(`criarExecucao: ${error.message}`);
  return data.id;
}

async function atualizarExecucao(id, campos) {
  const { error } = await cliente()
    .from('execucoes_coleta')
    .update(campos)
    .eq('id', id);
  if (error) throw new Error(`atualizarExecucao: ${error.message}`);
}

async function finalizarExecucao(id, status, totais) {
  const { error } = await cliente()
    .from('execucoes_coleta')
    .update({ status, finalizado_em: new Date().toISOString(), ...totais })
    .eq('id', id);
  if (error) throw new Error(`finalizarExecucao: ${error.message}`);
}

async function salvarCheckpoint(id, checkpoint) {
  await atualizarExecucao(id, { ultimo_checkpoint: checkpoint });
}

async function listarExecucoes(limite = 20) {
  const { data, error } = await cliente()
    .from('execucoes_coleta')
    .select('*')
    .order('iniciado_em', { ascending: false })
    .limit(limite);
  if (error) throw new Error(`listarExecucoes: ${error.message}`);
  return data;
}

async function buscarUltimaExecucaoPausada() {
  const { data, error } = await cliente()
    .from('execucoes_coleta')
    .select('*')
    .in('status', ['erro', 'pausado'])
    // A coleta de membros não se retoma por aqui: pedir de novo já continua
    // de onde parou, e "retomar" refaz o DETALHAMENTO, que é outra coisa.
    .neq('tipo', 'equipe')
    .order('iniciado_em', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`buscarUltimaExecucaoPausada: ${error.message}`);
  return data;
}

// ════════════════════════════════════════════════════════════════════════════
// BI
// ════════════════════════════════════════════════════════════════════════════

async function upsertBiAcao(row) {
  const { error } = await cliente()
    .from('bi_acoes')
    .upsert({ ...row, exportado_em: new Date().toISOString() }, { onConflict: 'codigo' });
  if (error) throw new Error(`upsertBiAcao: ${error.message}`);
}

async function buscarAcoesParaBI() {
  // Pagina em lotes de 1000 (o Supabase limita cada select a 1000 linhas).
  // Sem isso, com >1000 ações detalhadas o BI transform ignorava o excedente
  // (ex.: 2024 entrava só parcialmente no bi_acoes).
  // A ordem fixa por código importa: sem ORDER BY o Postgres não garante a
  // mesma sequência entre uma página e a seguinte, e uma ação poderia vir
  // repetida numa página e faltar em outra.
  const passo = 1000;
  const todas = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await cliente()
      .from('acoes_historicas')
      .select('*')
      .eq('detalhes_coletados', true)
      .order('codigo')
      .range(de, de + passo - 1);
    if (error) throw new Error(`buscarAcoesParaBI: ${error.message}`);
    todas.push(...(data || []));
    if (!data || data.length < passo) break;
  }
  return todas;
}

// A lista nominal da equipe, só com o que a contagem precisa: nenhum nome sai
// daqui. Paginada e em ordem fixa, pelo mesmo motivo de buscarAcoesParaBI.
async function buscarListasDeEquipe() {
  const passo = 1000;
  const todas = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await cliente()
      .from('acao_pessoa')
      .select('codigo, lista, categoria, coletado_em')
      .eq('lista', 'membros')
      .order('codigo')
      .order('ordem')
      .range(de, de + passo - 1);
    if (error) throw new Error(`buscarListasDeEquipe: ${error.message}`);
    todas.push(...(data || []));
    if (!data || data.length < passo) break;
  }
  return todas;
}

async function salvarBiAcoesAuxiliares(codigo, odsList, municipiosList) {
  const supabase = cliente();
  const agora = new Date().toISOString();

  // 1) Limpa registros antigos
  const { error: errorDelOds } = await supabase
    .from('bi_acoes_ods')
    .delete()
    .eq('codigo', codigo);
  if (errorDelOds) throw new Error(`salvarBiAcoesAuxiliares (del ODS): ${errorDelOds.message}`);

  const { error: errorDelMun } = await supabase
    .from('bi_acoes_municipios')
    .delete()
    .eq('codigo', codigo);
  if (errorDelMun) throw new Error(`salvarBiAcoesAuxiliares (del Mun): ${errorDelMun.message}`);

  // 2) Insere novos ODS se houver
  if (odsList && odsList.length > 0) {
    const rowsOds = odsList.map(o => ({ codigo, ods: o, exportado_em: agora }));
    const { error: errorInsOds } = await supabase
      .from('bi_acoes_ods')
      .insert(rowsOds);
    if (errorInsOds) throw new Error(`salvarBiAcoesAuxiliares (ins ODS): ${errorInsOds.message}`);
  }

  // 3) Insere novos Municípios se houver
  if (municipiosList && municipiosList.length > 0) {
    const rowsMun = municipiosList.map(m => ({
      codigo,
      municipio: m.municipio || m.nome || m,
      estado: m.estado || null,
      bairro: m.bairro || null,
      espaco: m.espaco || null,
      exportado_em: agora
    }));
    const { error: errorInsMun } = await supabase
      .from('bi_acoes_municipios')
      .insert(rowsMun);
    if (errorInsMun) throw new Error(`salvarBiAcoesAuxiliares (ins Mun): ${errorInsMun.message}`);
  }
}

// Em que DIA de Belém a agenda do portal público foi varrida pela última vez.
// Serve ao despertador: se o serviço subiu depois das 8h e a agenda não foi
// varrida hoje, ele roda logo em vez de esperar amanhã.
// Devolve "AAAA-MM-DD" ou null. O carimbo vem em horário universal e é
// convertido para o dia de Belém por subtração — não por fuso da máquina.
async function ultimoDiaDaAgenda() {
  const { data, error } = await cliente()
    .from('agenda_publica')
    .select('visto_em')
    .order('visto_em', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`ultimoDiaDaAgenda: ${error.message}`);
  if (!data || !data.visto_em) return null;
  const belem = new Date(Date.parse(data.visto_em) - 3 * 3600 * 1000);
  return belem.toISOString().slice(0, 10);
}

module.exports = {
  // Exportado para quem precisa de uma consulta que não cabe numa função daqui
  // (hoje: as listas nominais da área restrita). É o MESMO cliente, com o fetch
  // resiliente — abrir um segundo perderia essa tolerância a soluço de rede.
  cliente,
  usarCliente,
  ultimoDiaDaAgenda,
  upsertAcao,
  upsertAcoes,
  buscarAcaoPorCodigo,
  buscarAcaoPublica,
  buscarCodigosPorFiltro,
  buscarCodigosNaoDetalhados,
  listarAcoes,
  atualizarDetalhes,
  marcarColetado,
  buscarHashAtual,

  adicionarNaFila,
  buscarPendentes,
  marcarProcessando,
  marcarConcluido,
  marcarErro,
  resgatarAbandonados,
  contarFila,

  criarExecucao,
  atualizarExecucao,
  finalizarExecucao,
  salvarCheckpoint,
  listarExecucoes,
  buscarUltimaExecucaoPausada,

  upsertBiAcao,
  buscarAcoesParaBI,
  buscarListasDeEquipe,
  salvarBiAcoesAuxiliares,
};
