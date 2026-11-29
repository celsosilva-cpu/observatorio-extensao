#!/usr/bin/env node
/**
 * Recalcula todos os números citados no encarte
 * (docs/encarte-observatorio-extensao.html) a partir dos arquivos publicados
 * pelo Observatório. Não toca no SIGAA nem no banco: só lê os JSON do site.
 *
 *   node scripts/numeros-encarte.js
 *
 * Use ao atualizar o encarte: se um número impresso aqui for diferente do que
 * está no texto, é o texto que precisa mudar.
 */
const path = require('node:path');

const SITE = path.join(__dirname, '..', 'site', 'observatorio');
const dados = require(path.join(SITE, 'dados.json'));
const curric = require(path.join(SITE, 'curricularizacao.json'));
const { MAPA_RI } = require(path.join(SITE, 'mapa-ri.js'));

const SEDES = new Set(['BELÉM', 'CAPANEMA', 'CAPITÃO POÇO', 'PARAGOMINAS', 'PARAUAPEBAS', 'TOMÉ-AÇU']);
const FECHADOS = ['2022', '2023', '2024', '2025'];
const ULTIMO = '2025';

const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1).replace('.', ',')}%` : '—');
const soma = (lista, campo) => lista.reduce((t, a) => t + (a[campo] || 0), 0);
const membros = (lista) => soma(lista, 'memExt') + soma(lista, 'memDoc') + soma(lista, 'memDis') + soma(lista, 'memServ');
const titulo = (t) => console.log(`\n── ${t} ${'─'.repeat(Math.max(0, 66 - t.length))}`);

titulo(`A base (dados de ${dados.atualizado})`);
console.log('ações de extensão        ', dados.acoes.length);
console.log('produtos, à parte        ', dados.producao.length);
console.log('participações conferidas ', soma(dados.acoes, 'partTotal'));
console.log('campi                    ', new Set(dados.acoes.map((a) => a.campus)).size);
console.log('modalidades              ', [...new Set(dados.acoes.map((a) => a.tipo))].join(' · '));

titulo('Cobertura da coleta, por exercício');
for (const ano of dados.anos) {
  const c = dados.cobertura[ano];
  const p = dados.coberturaProducao[ano];
  console.log(ano, `descobertas ${c.descoberto} · detalhadas ${c.coletadas} · ${pct(c.coletadas, c.descoberto)} · produtos ${p.coletadas}`);
}
const desc = dados.anos.reduce((t, a) => t + dados.cobertura[a].descoberto, 0);
const col = dados.anos.reduce((t, a) => t + dados.cobertura[a].coletadas, 0);
console.log(`total: ${col} de ${desc} (${pct(col, desc)})`);

titulo(`Exercício de ${ULTIMO}`);
const ult = dados.acoes.filter((a) => a.ano === ULTIMO);
const porTipo = {};
ult.forEach((a) => { porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1; });
console.log('ações', ult.length, JSON.stringify(porTipo));
console.log('público-alvo (ficha)   ', soma(ult, 'pub'), '· discentes', soma(ult, 'disc'),
  '· ações em que tudo é discente:', ult.filter((a) => a.pub > 0 && a.pub === a.disc).length, 'de', ult.filter((a) => a.pub > 0).length);
console.log('membros de equipe      ', membros(ult), '· externos', pct(soma(ult, 'memExt'), membros(ult)));
console.log('participantes (com CPF)', soma(ult, 'partTotal'), '· externos', soma(ult, 'partExt'), pct(soma(ult, 'partExt'), soma(ult, 'partTotal')));

titulo('Cursos e eventos com lista de participantes');
for (const ano of FECHADOS) {
  const ce = dados.acoes.filter((a) => a.ano === ano && (a.tipo === 'CURSO' || a.tipo === 'EVENTO'));
  const lista = ce.filter((a) => a.partTotal > 0);
  console.log(ano, `${lista.length} de ${ce.length} (${pct(lista.length, ce.length)}) · externos ${pct(soma(lista, 'partExt'), soma(lista, 'partTotal'))}`);
}

titulo(`Composição do público, ${FECHADOS[0]} a ${ULTIMO}`);
const comLista = dados.acoes.filter((a) => FECHADOS.includes(a.ano) && a.partTotal > 0);
const extTotal = soma(comLista, 'partExt');
console.log('ações com lista', comLista.length, '· participações', soma(comLista, 'partTotal'), '· externos', extTotal, pct(extTotal, soma(comLista, 'partTotal')));
const perfil = (a) => { const r = a.partExt / a.partTotal; return r === 1 ? 'exclusiva' : r >= 0.5 ? 'majoritária' : r > 0 ? 'parcial' : 'interna'; };
for (const nome of ['exclusiva', 'majoritária', 'parcial', 'interna']) {
  const g = comLista.filter((a) => perfil(a) === nome);
  console.log(nome.padEnd(12), String(g.length).padStart(4), pct(g.length, comLista.length).padStart(6), '· alcance externo', pct(soma(g, 'partExt'), extTotal));
}
const maioria = comLista.filter((a) => a.partExt / a.partTotal >= 0.5);
console.log('maioria externa:', pct(maioria.length, comLista.length), 'das ações ·', pct(soma(maioria, 'partExt'), extTotal), 'do alcance');
for (const ano of FECHADOS) {
  const doAno = comLista.filter((a) => a.ano === ano);
  const m = doAno.filter((a) => a.partExt / a.partTotal >= 0.5);
  console.log(' ', ano, pct(m.length, doAno.length), 'das ações ·', pct(soma(m, 'partExt'), soma(doAno, 'partExt')), 'do alcance');
}

titulo('Taxa de externos por modalidade, formato e campus');
const agrupa = (chave) => {
  const g = {};
  comLista.forEach((a) => { const k = chave(a); g[k] ??= []; g[k].push(a); });
  return Object.entries(g).map(([k, l]) => [k, l.length, soma(l, 'partExt') / soma(l, 'partTotal')]).sort((x, y) => y[2] - x[2]);
};
agrupa((a) => a.tipo).forEach(([k, n, t]) => console.log(k.padEnd(34), String(n).padStart(4), `${(100 * t).toFixed(1).replace('.', ',')}%`));
console.log('· formatos com 15 ações ou mais:');
agrupa((a) => a.tipoEsp).filter(([, n]) => n >= 15).forEach(([k, n, t]) => console.log(' ', k.padEnd(32), String(n).padStart(4), `${(100 * t).toFixed(1).replace('.', ',')}%`));
console.log('· campus:');
agrupa((a) => a.campus).forEach(([k, n, t]) => console.log(' ', k.padEnd(32), String(n).padStart(4), `${(100 * t).toFixed(1).replace('.', ',')}%`));

titulo('Território');
for (const ano of FECHADOS) {
  const doAno = dados.acoes.filter((a) => a.ano === ano);
  const locais = new Set(doAno.flatMap((a) => a.mun || []));
  const doPara = [...locais].filter((m) => MAPA_RI.centroides[m]);
  const semCampus = doPara.filter((m) => !SEDES.has(m));
  const acoesSemCampus = doAno.filter((a) => (a.mun || []).some((m) => MAPA_RI.centroides[m] && !SEDES.has(m)));
  console.log(ano, `localidades ${locais.size} · municípios do Pará ${doPara.length} (${pct(doPara.length, 144)} de 144) · sem campus ${semCampus.length} · ações neles ${acoesSemCampus.length} (${pct(acoesSemCampus.length, doAno.length)})`);
}

titulo('Curricularização');
const r = curric.creditacao.resumo;
console.log('cursos', r.cursos, JSON.stringify(r.porSituacao));
console.log(`carga horária de extensão ${r.chExtensao} h de ${r.chTotal} h · ${pct(r.chExtensao, r.chTotal)}`);
const marcadas = curric.acoes.filter((a) => a.ano === ULTIMO);
console.log(`ações de ${ULTIMO} marcadas como atividade curricular: ${marcadas.filter((a) => a.ac).length} de ${marcadas.length} (${pct(marcadas.filter((a) => a.ac).length, marcadas.length)})`);

// A página "O que um relatório feito do SIGAA consegue dizer" compara o
// Relatório de Gestão 2024 da PROEX — o último ANTERIOR ao Observatório — com os
// dados de 2024 do Observatório. (O Relatório Anual de 2025 não serve de "antes":
// ele já foi feito com dados do Observatório.)
//
// O relatório de 2024 traz "Participação de Docentes, Técnicos Administrativos,
// Discentes e Comunidade Externa" (Tabelas 81, 86 e 91):
//   cursos   214 docentes ·  85 técnicos ·   670 discentes ·  51 externos
//   eventos  896 docentes · 124 técnicos · 3.618 discentes · 456 externos
//   produtos  21 docentes ·   6 técnicos ·   421 discentes ·   8 externos
//   soma   1.131 (17,2%)  · 215 (3,3%)   · 4.709 (71,7%)   · 515 (7,8%) = 6.570
// As linhas abaixo mostram que isso é o registro de EQUIPE, não a lista de
// participantes: mesmas quatro categorias, e produto nem tem lista.
const ANTES = '2024';
titulo(`Comparação com o Relatório de Gestão ${ANTES}`);
const doAnoAntes = dados.acoes.filter((a) => a.ano === ANTES);
const produtosAntes = dados.producao.filter((a) => a.ano === ANTES);
const equipeDe = (rotulo, lista) => {
  const eq = membros(lista);
  console.log(`equipe · ${rotulo.padEnd(30)} ${String(lista.length).padStart(4)} ações · ${eq} · docentes ${soma(lista, 'memDoc')} · técnicos ${soma(lista, 'memServ')} · discentes ${soma(lista, 'memDis')} · externos ${soma(lista, 'memExt')} (${pct(soma(lista, 'memExt'), eq)})`);
};
const cursosAntes = doAnoAntes.filter((a) => a.tipo === 'CURSO');
const eventosAntes = doAnoAntes.filter((a) => a.tipo === 'EVENTO');
equipeDe('cursos', cursosAntes);
equipeDe('eventos', eventosAntes);
equipeDe('produtos', produtosAntes);
equipeDe('cursos + eventos + produtos', [...cursosAntes, ...eventosAntes, ...produtosAntes]);
console.log(`ações nas cinco modalidades: ${doAnoAntes.length} · produtos com lista de participantes: ${produtosAntes.filter((p) => p.partTotal > 0).length} de ${produtosAntes.length}`);
const listaAntes = [...cursosAntes, ...eventosAntes].filter((a) => a.partTotal > 0);
console.log(`participantes por CPF: ${listaAntes.length} de ${cursosAntes.length + eventosAntes.length} cursos e eventos com lista · ${soma(listaAntes, 'partTotal')} participações · externos ${pct(soma(listaAntes, 'partExt'), soma(listaAntes, 'partTotal'))} · docentes ${soma(listaAntes, 'partDoc')} · técnicos ${soma(listaAntes, 'partServ')}`);
// Cruzamento que o relatório não permite: ele traz ações por área e participação
// por campus, em tabelas separadas e já somadas. Participação por área só sai da
// lista de cada ação.
const porAreaAntes = {};
listaAntes.forEach((a) => { (porAreaAntes[a.area] = porAreaAntes[a.area] || []).push(a); });
console.log('externos por área temática (ações com lista): ' + Object.entries(porAreaAntes)
  .map(([area, l]) => ({ area, n: l.length, taxa: soma(l, 'partExt') / soma(l, 'partTotal') }))
  .sort((x, y) => y.taxa - x.taxa)
  .map((x) => `${x.area} ${(100 * x.taxa).toFixed(1).replace('.', ',')}% (${x.n})`).join(' · '));
const coordAntes = require(path.join(SITE, 'coordenacao.json')).porAno[ANTES];
console.log(`quem coordena: mulheres ${pct(coordAntes.sexo.pessoas.F, coordAntes.identificados)} · pessoas negras ${pct(coordAntes.negras, coordAntes.identificados)} (${coordAntes.identificados} de ${coordAntes.coordenadores} identificados)`);
const peAntes = dados.perfilEquipes.anos[ANTES];
console.log(`estudantes nas equipes de eventos: ${peAntes.base} · com deficiência ${peAntes.pcd.sim} · quilombolas ${peAntes.quilombola.sim} · indígenas ${peAntes.indigena.sim}`);

titulo(`Diversidade, ${ULTIMO}`);
const coord = require(path.join(SITE, 'coordenacao.json')).porAno[ULTIMO];
const idf = coord.identificados;
console.log(`quem coordena (dados de ${require(path.join(SITE, 'coordenacao.json')).atualizado}): ${idf} de ${coord.coordenadores} pessoas identificadas no registro funcional`);
console.log(`  mulheres ${coord.sexo.pessoas.F} (${pct(coord.sexo.pessoas.F, idf)}) · ações coordenadas por mulheres ${coord.sexo.acoes.F} de ${coord.acoesIdentificadas} (${pct(coord.sexo.acoes.F, coord.acoesIdentificadas)})`);
console.log(`  cor ou raça ${JSON.stringify(coord.raca)} · negras ${coord.negras} (${pct(coord.negras, idf)}) · sem declaração ${pct(coord.raca['Não informado'], idf)}`);
const pe = dados.perfilEquipes.anos[ULTIMO];
console.log(`estudantes de graduação nas equipes de eventos: ${pe.base}`);
console.log(`  cota de renda ${pe.vulnerabilidade.sim} (${pct(pe.vulnerabilidade.sim, pe.base)}) · sem grupo de ingresso ${pct(pe.vulnerabilidade.sem, pe.base)}`);
console.log(`  com deficiência ${pe.pcd.sim} (${pct(pe.pcd.sim, pe.base)}) · quilombolas ${pe.quilombola.sim} · indígenas ${pe.indigena.sim}`);
const declarado = {};
ult.forEach((a) => (a.pubs || []).forEach((i) => { const p = dados.publicos[i]; if (p) declarado[p.nome] = (declarado[p.nome] || 0) + 1; }));
console.log(`público declarado, em ${ult.length} ações (${dados.publicos.length} categorias):`);
for (const nome of ['Mulheres', 'Quilombolas', 'Ribeirinhos e Extrativistas', 'Povos Indígenas', 'Pessoas com Deficiência']) {
  console.log(`  ${nome}: ${declarado[nome] || 0}`);
}
