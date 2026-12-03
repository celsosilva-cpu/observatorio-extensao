#!/usr/bin/env node
// O robô da agenda: varre o portal PÚBLICO do SIGAA e atualiza a tabela
// agenda_publica, que é o que o feed mostra.
//
//     node scripts/coletar-agenda.js                 # a passada de todo dia
//     node scripts/coletar-agenda.js --anos=2026,2025
//     node scripts/coletar-agenda.js --limite=20     # para experimentar
//     node scripts/coletar-agenda.js --tudo          # relê o detalhe de todas
//
// POR QUE ELE É DIFERENTE DOS OUTROS ROBÔS
// Os robôs do acervo entram no SIGAA com login, abrem navegador de verdade
// (Playwright), levam horas e disputam a trava do SIGAA entre si. Este não:
// são páginas públicas que respondem a um pedido simples, sem senha e sem
// sessão. Por isso ele pode rodar todo dia de manhã sem atrapalhar ninguém, e
// por isso não pede a trava.
//
// O QUE ELE FAZ, NA ORDEM
//   1. lê a lista de inscrições abertas (poucas, e é o que muda toda hora:
//      prazo e vagas restantes);
//   2. lê a consulta pública por tipo e ano — todos os cursos e eventos do ano
//      corrente, inclusive os que ainda não têm inscrição aberta;
//   3. decide de QUEM vale a pena reler a ficha completa (ver `precisaDetalhe`),
//      para não baixar novecentas páginas por dia;
//   4. grava, somando ao que já estava lá: nunca apaga um dado bom por um
//      vazio (a lista não sabe a data, o detalhe não sabe as vagas);
//   5. marca quem saiu do ar — a ação desapareceu das listas do portal. Ela
//      fica guardada, marcada, e sai do feed.

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const agenda = require('../src/historico/agenda-publica');

const PASSO = 1000;
const DIAS_PARA_RELER = 7;     // ficha de quem está em cartaz envelhece em uma semana
const PAUSA_MS = 400;          // uma página a cada 0,4s: o portal nem sente

// ── O dia de hoje em Belém, como texto ──────────────────────────────────────
// Nada aqui pode depender do fuso da máquina: o servidor vive no horário
// universal, três horas à frente de Belém. `new Date()` às 22h de Belém já diz
// que é amanhã — e aí uma ação que termina hoje sairia do feed cedo. Então o
// dia é montado no braço, a partir do instante universal menos três horas.
// (O Pará não tem horário de verão, e o Brasil não tem desde 2019.)
function hojeEmBelem(agora = new Date()) {
  const belem = new Date(agora.getTime() - 3 * 3600 * 1000);
  return belem.toISOString().slice(0, 10);
}

function argumento(nome, padrao = null) {
  const achado = process.argv.find((a) => a.startsWith(`--${nome}=`));
  return achado ? achado.split('=').slice(1).join('=') : padrao;
}

async function buscarTudo(cliente, tabela, colunas) {
  const tudo = [];
  for (let de = 0; ; de += PASSO) {
    const { data, error } = await cliente.from(tabela).select(colunas).range(de, de + PASSO - 1);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    tudo.push(...data);
    if (data.length < PASSO) return tudo;
  }
}

// Vale a pena gastar um pedido de rede com o detalhe desta ação?
//   • nunca foi lido                      → sim, é a ficha inteira que falta
//   • inscrição aberta                    → sim, todo dia: vagas mudam
//   • ainda não terminou (ou não se sabe) → sim, se a ficha passou de uma semana
//   • já terminou                         → não: o que aconteceu não muda mais
function precisaDetalhe(antigo, hoje, { tudo = false } = {}) {
  if (tudo || !antigo || !antigo.detalhe_em) return true;
  if (antigo.inscricao_ate && antigo.inscricao_ate >= hoje) return true;
  const terminou = antigo.periodo_fim && antigo.periodo_fim < hoje;
  if (terminou) return false;
  const idade = (Date.now() - Date.parse(antigo.detalhe_em)) / 86400000;
  return idade >= DIAS_PARA_RELER;
}

// Os anos que a consulta pública precisa cobrir. O ano corrente sempre; e, nos
// dois primeiros meses, também o anterior — uma ação que começou em novembro e
// termina em fevereiro está em execução, e está cadastrada no ano passado.
function anosDeInteresse(hoje) {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  return mes <= 2 ? [ano, ano - 1] : [ano];
}

// Junta o que se sabe: a linha que já estava no banco, o que a lista disse
// agora e, se foi lido, o detalhe. Vazio nunca sobrescreve valor.
function montarLinha({ antigo, item, detalhe, fonte, agora }) {
  const pegar = (...valores) => valores.find((v) => v !== undefined && v !== null && v !== '') ?? null;
  const vagas = item && item.vagas ? item.vagas : {};

  return {
    sigaa_id: String((item && item.sigaaId) || (antigo && antigo.sigaa_id)),
    tipo: pegar(detalhe && detalhe.tipo, item && item.tipo, antigo && antigo.tipo),
    titulo: pegar(item && item.titulo, detalhe && detalhe.titulo, antigo && antigo.titulo),
    coordenacao: pegar(item && item.coordenacao, antigo && antigo.coordenacao),
    ano: pegar(detalhe && detalhe.ano, item && item.ano, antigo && antigo.ano),
    periodo_inicio: pegar(detalhe && detalhe.periodoInicio, antigo && antigo.periodo_inicio),
    periodo_fim: pegar(detalhe && detalhe.periodoFim, antigo && antigo.periodo_fim),
    // O prazo e as vagas valem o que a LISTA de hoje diz. Se a ação não está
    // mais na lista, a inscrição fechou: o prazo antigo fica, as vagas também,
    // e é a data que conta a história.
    inscricao_ate: pegar(item && item.inscricaoAte, antigo && antigo.inscricao_ate),
    vagas_total: pegar(vagas.total, detalhe && detalhe.vagasTotal, antigo && antigo.vagas_total),
    vagas_aprovadas: pegar(vagas.aprovadas, antigo && antigo.vagas_aprovadas),
    vagas_pendentes: pegar(vagas.pendentes, antigo && antigo.vagas_pendentes),
    vagas_restantes: pegar(vagas.restantes, antigo && antigo.vagas_restantes),
    carga_horaria: pegar(detalhe && detalhe.cargaHoraria, antigo && antigo.carga_horaria),
    publico_estimado: pegar(detalhe && detalhe.publicoEstimado, antigo && antigo.publico_estimado),
    tipo_especifico: pegar(detalhe && detalhe.tipoEspecifico, antigo && antigo.tipo_especifico),
    area_principal: pegar(detalhe && detalhe.areaPrincipal, antigo && antigo.area_principal),
    unidade: pegar(detalhe && detalhe.unidade, antigo && antigo.unidade),
    departamento: pegar(item && item.departamento, antigo && antigo.departamento),
    municipio: pegar(detalhe && detalhe.municipio, antigo && antigo.municipio),
    espaco: pegar(detalhe && detalhe.espaco, antigo && antigo.espaco),
    financiamento: pegar(detalhe && detalhe.financiamento, antigo && antigo.financiamento),
    responsavel: pegar(detalhe && detalhe.responsavel, antigo && antigo.responsavel),
    resumo: pegar(detalhe && detalhe.resumo, antigo && antigo.resumo),
    equipe: detalhe ? detalhe.equipe : (antigo && antigo.equipe) || [],
    fotos: detalhe ? detalhe.fotos : (antigo && antigo.fotos) || [],
    fonte: fonte || (antigo && antigo.fonte) || null,
    visto_em: agora,
    detalhe_em: detalhe ? agora : (antigo && antigo.detalhe_em) || null,
    saiu_do_ar_em: null,
  };
}

async function coletar({ anos, limite, tudo, log = console } = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error('faltam SUPABASE_URL e SUPABASE_KEY no .env');
  const cliente = createClient(url, key);

  const hoje = hojeEmBelem();
  const agora = new Date().toISOString();
  const quaisAnos = anos && anos.length ? anos : anosDeInteresse(hoje);
  log.log(`[agenda] hoje em Belém: ${hoje} · anos: ${quaisAnos.join(', ')}`);

  // ── 1. quem está com inscrição aberta ─────────────────────────────────────
  const abertas = agenda.lerLista(await agenda.baixar(agenda.URL_LISTA));
  log.log(`[agenda] inscrições abertas: ${abertas.length}`);

  // ── 2. o catálogo do ano ──────────────────────────────────────────────────
  const cat = await agenda.buscarCatalogo({
    anos: quaisAnos, pausaMs: PAUSA_MS, aviso: (m) => log.log(`[agenda] ${m}`),
  });
  for (const e of cat.erros) log.error(`[agenda] ERRO no catálogo: ${e.tipo}/${e.ano}: ${e.erro}`);

  // A lista de inscrições manda: ela é a que traz prazo e vagas.
  const vistos = new Map();
  for (const a of cat.acoes) vistos.set(a.sigaaId, { item: a, fonte: 'catalogo' });
  for (const a of abertas) {
    const antes = vistos.get(a.sigaaId);
    vistos.set(a.sigaaId, { item: { ...(antes && antes.item), ...a }, fonte: 'inscricoes' });
  }

  if (!vistos.size) throw new Error('o portal não devolveu ação nenhuma — tela mudou ou SIGAA fora do ar; nada foi gravado');

  // ── 3. de quem vale reler a ficha ─────────────────────────────────────────
  const guardados = await buscarTudo(cliente, 'agenda_publica', '*');
  const porId = new Map(guardados.map((l) => [l.sigaa_id, l]));

  let aLer = [...vistos.keys()].filter((id) => precisaDetalhe(porId.get(id), hoje, { tudo }));
  if (limite) aLer = aLer.slice(0, limite);
  log.log(`[agenda] já guardadas: ${guardados.length} · vistas agora: ${vistos.size} · fichas a ler: ${aLer.length}`);

  const detalhes = new Map();
  const erros = [];
  for (const [i, id] of aLer.entries()) {
    try {
      detalhes.set(id, agenda.lerDetalhe(await agenda.baixar(agenda.URL_DETALHE(id))));
    } catch (e) {
      erros.push({ sigaaId: id, erro: e.message });
      log.error(`[agenda] ficha ${id} falhou: ${e.message}`);
    }
    if ((i + 1) % 25 === 0) log.log(`[agenda] fichas: ${i + 1}/${aLer.length}`);
    await new Promise((r) => setTimeout(r, PAUSA_MS));
  }

  // ── 4. gravar ─────────────────────────────────────────────────────────────
  const linhas = [...vistos.entries()].map(([id, { item, fonte }]) => montarLinha({
    antigo: porId.get(id), item, detalhe: detalhes.get(id), fonte, agora,
  }));

  for (let de = 0; de < linhas.length; de += 200) {
    const { error } = await cliente.from('agenda_publica')
      .upsert(linhas.slice(de, de + 200), { onConflict: 'sigaa_id' });
    if (error) throw new Error(`gravação: ${error.message}`);
  }

  // ── 5. quem saiu do ar ────────────────────────────────────────────────────
  // Só marca quem o portal deixou de mostrar NESTA passada completa — e só se a
  // passada foi completa mesmo (sem --limite e sem erro no catálogo), senão uma
  // falha de rede marcaria o acervo inteiro como desaparecido.
  let saiuDoAr = 0;
  const passadaCompleta = !limite && !cat.erros.length;
  if (passadaCompleta) {
    const desaparecidas = guardados
      .filter((l) => !vistos.has(l.sigaa_id) && !l.saiu_do_ar_em)
      .map((l) => l.sigaa_id);
    for (let de = 0; de < desaparecidas.length; de += 200) {
      const pedaco = desaparecidas.slice(de, de + 200);
      const { error } = await cliente.from('agenda_publica')
        .update({ saiu_do_ar_em: agora }).in('sigaa_id', pedaco);
      if (error) throw new Error(`marcar saída do ar: ${error.message}`);
    }
    saiuDoAr = desaparecidas.length;
  }

  const resumo = {
    hoje,
    anos: quaisAnos,
    abertas: abertas.length,
    noCatalogo: cat.acoes.length,
    gravadas: linhas.length,
    fichasLidas: detalhes.size,
    erros: erros.length + cat.erros.length,
    saiuDoAr,
    passadaCompleta,
  };
  log.log(`[agenda] fim: ${linhas.length} ações gravadas, ${detalhes.size} fichas lidas, ${saiuDoAr} saíram do ar, ${resumo.erros} erro(s)`);
  return resumo;
}

if (require.main === module) {
  const anos = (argumento('anos') || '').split(',').map((s) => Number(s.trim())).filter(Boolean);
  const limite = Number(argumento('limite')) || null;
  coletar({ anos, limite, tudo: process.argv.includes('--tudo') })
    .then((r) => { if (r.erros) process.exitCode = 0; })
    .catch((e) => { console.error('falhou:', e.message); process.exit(1); });
}

module.exports = { coletar, hojeEmBelem, precisaDetalhe, anosDeInteresse, montarLinha };
