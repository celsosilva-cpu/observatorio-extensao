#!/usr/bin/env node
// Imprime os números que a página do Observatório deve exibir (checkpoint de conferência).
// Uso: node scripts/conferir-observatorio.js [ano]
const path = require('path');
const dados = require(path.join(__dirname, '..', 'site', 'observatorio', 'dados.json'));
const { MUN_RI, MUN_CANON } = require(path.join(__dirname, '..', 'site', 'observatorio', 'regioes.js'));

const ano = process.argv[2] || dados.anoPadrao;
const f = dados.acoes.filter(a => a.ano === ano);
const cont = t => f.filter(a => a.tipo === t).length;
const publico = f.reduce((s, a) => s + (a.pub || 0), 0);
const discentes = f.reduce((s, a) => s + (a.disc || 0), 0);
const municipios = new Set(f.flatMap(a => a.mun)).size;

const munPara = new Set();
const porRI = {};
f.forEach(a => {
  const ris = new Set();
  (a.mun || []).forEach(m => {
    const c = MUN_CANON[m] || m;
    const ri = MUN_RI[c];
    if (ri) { munPara.add(c); ris.add(ri); }
  });
  ris.forEach(ri => { porRI[ri] = (porRI[ri] || 0) + 1; });
});

const ods = new Set(f.flatMap(a => a.ods).map(o => parseInt(o)).filter(n => n >= 1 && n <= 17));
const meses = new Array(12).fill(0);
f.forEach(a => { if (a.mes != null) meses[a.mes]++; });
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pico = Math.max(...meses);
const porArea = {};
f.forEach(a => { porArea[a.area] = (porArea[a.area] || 0) + 1; });
const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
const c = dados.cobertura[ano] || { coletadas: 0, descoberto: 0 };

console.log(`=== Observatório · ano ${ano} (atualizado ${dados.atualizado}) ===`);
console.log(`Ações de Extensão: ${f.length}`);
// As cinco modalidades do art. 8º. Produto virou produção acadêmica à parte em
// 07/11/2026 e vive em dados.producao — ver src/historico/tipos-acao.js.
console.log(`Programas: ${cont('PROGRAMA')} | Projetos: ${cont('PROJETO')} | Eventos: ${cont('EVENTO')} | Cursos: ${cont('CURSO')} | Prestação: ${cont('PRESTAÇÃO DE SERVIÇOS')}`);
console.log(`Produção acadêmica (fora da contagem): ${(dados.producao || []).filter((x) => x.ano === ano).length}`);
console.log(`Público Atendido: ${publico} (≈ ${f.length ? Math.round(publico / f.length) : 0} / ação)`);
console.log(`Alunos Participantes (discentes): ${discentes}`);
console.log(`Municípios: ${municipios} | % do Pará: ${Math.round(munPara.size / 144 * 100)}% (${munPara.size}/144)`);
console.log(`ODS contemplados: ${ods.size}/17`);
console.log(`Pico mensal: ${pico > 0 ? MES[meses.indexOf(pico)] + ' (' + pico + ')' : '—'}`);
console.log(`Cobertura: ${c.coletadas}/${c.descoberto}`);
console.log('Top 5 áreas:', top(porArea, 5).map(([k, v]) => `${k}=${v}`).join(' | '));
console.log('Top 5 RIs:', top(porRI, 5).map(([k, v]) => `${k}=${v}`).join(' | '));

// ---- Eventos (página /observatorio/eventos.html) — checkpoint da spec 2026-08-25 ----
const { calcularEventos } = require(path.join(__dirname, '..', 'site', 'observatorio', 'eventos.js'));
const { CAMPUS_SEDE } = require(path.join(__dirname, '..', 'site', 'observatorio', 'regioes.js'));
const ev = calcularEventos(f.filter(a => a.tipo === 'EVENTO'), { publicos: dados.publicos || [], MUN_RI, MUN_CANON, CAMPUS_SEDE });
const pct1 = v => (v * 100).toFixed(1).replace('.', ',') + '%';
console.log(`\n=== Eventos · ano ${ano} ===`);
console.log(`Eventos: ${ev.total} | com lista nominal: ${ev.comLista} (${ev.total ? Math.round(ev.comLista / ev.total * 100) : 0}%) | efetivos (≥1 externo): ${ev.efetivos}`);
console.log(ev.anoClassificado
  ? `Participações: ${ev.part.total} (ext ${ev.part.ext} = ${pct1(ev.part.ext / ev.part.total)} · dis ${ev.part.dis} · doc ${ev.part.doc} · serv ${ev.part.serv})`
  : 'Participações: — (ano ainda não classificado por CPF)');
console.log(`Média por evento com lista: ${ev.media.toFixed(1)} | mediana: ${ev.mediana}`);
console.log(`Equipe cadastrada: ${ev.mem.total} (dis ${ev.mem.dis} · doc ${ev.mem.doc} · ext ${ev.mem.ext} · serv ${ev.mem.serv})`);
console.log(`Carga horária: ${ev.ch} h (mediana ${ev.chMediana} h) | Municípios: ${ev.municipios} (${ev.munPara} no PA · ${ev.munAlemSedes} além das sedes) | fora da sede: ${ev.foraSede}`);
console.log(`Faixas de público: ${ev.faixas.map(x => `${x.label}=${x.n}`).join(' | ')} | sem lista: ${ev.semLista}`);
console.log('Top 5 públicos-alvo:', ev.publicos.slice(0, 5).map(p => `${p.nome}=${p.n}`).join(' | '), `| eventos com público: ${ev.acoesComPublico}`);
console.log('Top 3 municípios:', ev.porMunicipio.slice(0, 3).map(m => `${m.municipio}=${m.eventos} ev/${m.part} part`).join(' | '));
console.log('Maior evento:', ev.maiores[0] ? `${ev.maiores[0].tit} (${ev.maiores[0].part} part · ${ev.maiores[0].ext} ext · ${ev.maiores[0].mun} · coord. ${ev.maiores[0].coord})` : '—');
