// Página Validade e Confiabilidade (qualidade dos dados) — as contas de verificação (site/observatorio/qualidade.js).
//
// A página promete uma coisa: cada medida diz quantos foram avaliados e
// quantos passaram, sem arredondar para cima. Estes testes guardam isso, e
// conferem que o que está publicado hoje cumpre as regras de conformidade.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { calcularQualidade } = require('../site/observatorio/qualidade.js');

const acao = (extra) => ({
  cod: 'EV001-2025', ano: '2025', tipo: 'EVENTO', tit: 'Feira', coord: 'Fulana', area: 'Educação', campus: 'Belém',
  mes: 3, ch: 8, ods: ['4'], mun: ['BELÉM'], partExt: 1, partDoc: 1, partDis: 2, partServ: 0, partTotal: 4, ...extra,
});
const base = (acoes) => ({
  atualizado: '04 dez 2026', anos: ['2025'], anoParcial: '2026', acoes,
  cobertura: { 2025: { coletadas: 9, descoberto: 10 } }, coberturaProducao: { 2025: { coletadas: 2, descoberto: 2 } },
  retiradas: { 2025: { total: 3, porSituacao: { CANCELADO: 3 } } }, aguardandoNumero: { 2025: 1 },
});
const regra = (q, trecho) => q.regras.find((r) => r.regra.includes(trecho)).m;
const campo = (q, nome) => q.campos.find((c) => c.campo === nome).m;

test('cobertura por ano: lidas ÷ encontradas, com retiradas e códigos sem número à parte', () => {
  const [a] = calcularQualidade(base([acao()])).anos;
  assert.deepEqual(a.acoes, { certos: 9, avaliados: 10, taxa: 0.9 });
  assert.equal(a.producao.taxa, 1);
  assert.equal(a.retiradas, 3);
  assert.equal(a.aguardandoNumero, 1);
  assert.equal(a.parcial, false);
});

test('preenchimento: campo vazio conta como vazio, lista vazia também', () => {
  const q = calcularQualidade(base([acao(), acao({ cod: 'EV002-2025', mun: [], area: '', mes: null })]));
  assert.deepEqual(campo(q, 'Município de realização'), { certos: 1, avaliados: 2, taxa: 0.5 });
  assert.equal(campo(q, 'Área temática').certos, 1);
  assert.equal(campo(q, 'Mês de início').certos, 1);
  assert.equal(campo(q, 'Título').taxa, 1);
});

test('carga horária só é cobrada de curso e evento', () => {
  const q = calcularQualidade(base([acao(), acao({ cod: 'PJ001-2025', tipo: 'PROJETO', ch: null }), acao({ cod: 'CR001-2025', tipo: 'CURSO', ch: 0 })]));
  assert.deepEqual(campo(q, 'Carga horária'), { certos: 1, avaliados: 2, taxa: 0.5 });
});

test('regras: cada desvio é pego pela regra certa', () => {
  const q = calcularQualidade(base([
    acao(),
    acao({ cod: 'EV001-2025' }),                       // repetido
    acao({ cod: 'EVxxx-2025' }),                       // formato
    acao({ cod: 'EV003-2024' }),                       // ano diferente do código
    acao({ cod: 'CR004-2025' }),                       // letras de curso numa ação de evento
    acao({ cod: 'EV005-2025', partTotal: 9 }),         // soma não fecha
    acao({ cod: 'EV006-2025', ch: -2 }),               // carga negativa
  ]));
  assert.equal(regra(q, 'formato').certos, 6);
  assert.equal(regra(q, 'duas vezes').certos, 6);
  assert.equal(regra(q, 'ano do código').certos, 6);
  assert.equal(regra(q, 'modalidade').certos, 6);
  assert.equal(regra(q, 'soma').certos, 6);
  assert.equal(regra(q, 'negativa').certos, 6);
  assert.ok(q.regras.every((r) => r.m.avaliados === 7));
});

test('base vazia não quebra e não inventa 100%', () => {
  const q = calcularQualidade({ anos: [], acoes: [] });
  assert.equal(q.total, 0);
  assert.ok(q.campos.every((c) => c.m.taxa === null));
});

test('o que está publicado cumpre todas as regras de conformidade', () => {
  const dados = require(path.join(__dirname, '..', 'site', 'observatorio', 'dados.json'));
  const q = calcularQualidade(dados);
  assert.ok(q.total > 0);
  q.regras.forEach((r) => assert.equal(r.m.certos, r.m.avaliados, r.regra));
});

test('a página carrega a conta e o menu aponta para ela', () => {
  const fs = require('node:fs');
  const dir = path.join(__dirname, '..', 'site', 'observatorio');
  const html = fs.readFileSync(path.join(dir, 'qualidade.html'), 'utf8');
  assert.ok(html.includes('src="qualidade.js"') && html.includes('src="menu-lateral.js"') && html.includes('src="escala-painel.js"'));
  assert.ok(fs.readFileSync(path.join(dir, 'menu-lateral.js'), 'utf8').includes("item('qualidade.html'"));
});

const fs = require('node:fs');

test('o histórico da cobertura está em ordem de data e nenhuma versão leu mais do que a busca devolveu', () => {
  const hist = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'qualidade-historico.json'), 'utf8'));
  assert.ok(hist.pontos.length >= 2);
  hist.pontos.forEach((p, i) => {
    assert.match(p.data, /^\d{4}-\d{2}-\d{2}$/);
    if (i) assert.ok(p.data > hist.pontos[i - 1].data, 'datas em ordem e sem repetição');
    assert.ok(p.achadas > 0 && p.lidas <= p.achadas, 'cobertura nunca passa de 100% em ' + p.data);
  });
  const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'qualidade.html'), 'utf8');
  assert.ok(html.includes('qualidade-historico.json'));
});

test('integridade referencial: vínculo que aponta para fora é contado como inconsistente', () => {
  const q = calcularQualidade({ anos: [], publicos: [{ nome: 'A' }], producao: [{ cod: 'PD001-2025' }], acoes: [
    { cod: 'PG001-2025', pubs: [0, 3], vinc: ['EV001-2025', 'PD001-2025', 'EV999-2019'] },
    { cod: 'EV001-2025', pubs: [0] }
  ] });
  assert.deepEqual([q.integridade.m.certos, q.integridade.m.avaliados], [4, 6]);
  assert.deepEqual(q.integridade.partes.map((p) => [p.m.certos, p.m.avaliados]), [[2, 3], [2, 3]]);
});
