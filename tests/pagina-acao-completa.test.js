// A página completa de cada ação (scripts/pagina-acao-completa.js) e o conserto
// das aspas e travessões que chegam trocados do SIGAA (feed.js → textoDoSigaa).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { paginaCompleta, caixaDeGente } = require('../scripts/pagina-acao-completa');
const { textoDoSigaa } = require('../site/observatorio/feed.js');

const BASE = 'https://exemplo.test/observatorio';
const ACAO = {
  sid: '5209', cod: 'EV129-2026', tit: 'Treinamento Técnico em Colheita Mecanizada',
  coord: 'VICENTE FILHO ALVES SILVA', tipo: 'EVENTO', tipoEsp: 'DIA DE CAMPO', ano: 2026,
  ini: '2026-05-01', fim: '2026-05-01', inscAte: null, vagas: { total: 140, restantes: null },
  ch: 10, pubEst: 120, area: 'TECNOLOGIA E PRODUÇÃO', campus: 'Parauapebas',
  mun: 'CANAÃ DOS CARAJÁS - PA', eq: { total: 2 }, part: 12,
};
const DET = { tt: 'x', ti: 'EVENTO', te: 'DIA DE CAMPO', an: 2026, pt: 12, px: 0, pu: [1], od: [2, 8] };

function pagina(extra = {}) {
  return paginaCompleta({
    acao: ACAO, det: DET, resumo: 'O evento será realizado na Fazenda Umuarama.',
    publicos: ['Agricultura Familiar', 'Produtores Rurais'], vinculo: 'Docente',
    nomeCompleto: 'Vicente Filho Alves Silva', foto: 'retratos/2089207.png',
    capa: { arquivo: 'graos-cereais-1.webp', tipo: 'ia', selo: 'imagem ilustrativa · IA' },
    imagem: 'graos-cereais-1.jpg', base: BASE, descricao: 'Evento · Dia de Campo', ...extra,
  });
}

test('a página tem endereço próprio e tudo escrito nela', () => {
  const html = pagina();
  assert.match(html, /<link rel="canonical" href="https:\/\/exemplo\.test\/observatorio\/acao\/5209\.html" \/>/);
  assert.match(html, /<h1>Treinamento Técnico em Colheita Mecanizada<\/h1>/);
  assert.match(html, /O evento será realizado na Fazenda Umuarama\./, 'o resumo vai no arquivo, para o Google ler');
  assert.match(html, /Produtores Rurais/);
  assert.match(html, /8 · Trabalho Decente/);
  assert.match(html, /EV129-2026/);
  assert.match(html, /og:image" content="https:\/\/exemplo\.test\/observatorio\/share\/graos-cereais-1\.jpg"/);
  assert.match(html, /href="\.\.\/acao\.css"/, 'o estilo é um arquivo só para todas as páginas');
});

test('o link que se compartilha continua sendo o do cartão no feed', () => {
  const html = pagina();
  assert.match(html, /"https:\/\/exemplo\.test\/observatorio\/a\/5209\.html"/);
  assert.match(html, /href="\.\.\/feed\.html\?acao=5209">← Ver no feed/);
});

test('quem coordena aparece com nome e rosto; a equipe, só em número', () => {
  const html = pagina();
  assert.match(html, /Vicente Filho Alves Silva/);
  assert.match(html, /Coordenação · Docente/);
  assert.match(html, /src="\.\.\/retratos\/2089207\.png"/);
  assert.match(html, /2 pessoas/);
  assert.match(html, /feed\.html\?acao=5209&amp;quem=1/, 'a trajetória abre o perfil no feed');
});

test('a situação é do dia de quem abre, não do dia em que a página foi escrita', () => {
  const html = pagina();
  // Nada de "já aconteceu" gravado no texto: quem calcula é o navegador.
  assert.ok(!/>Já aconteceu</.test(html));
  assert.match(html, /data-ini="2026-05-01"/);
  // E por isso a mesma ação gera sempre o mesmo arquivo: o servidor só
  // regrava a página quando um dado muda.
  assert.strictEqual(pagina(), pagina());
});

test('sem ficha nem resumo, a página ainda existe e diz o que falta', () => {
  const html = pagina({ det: null, resumo: null });
  assert.match(html, /O SIGAA não traz resumo para esta ação\./);
  assert.match(html, /ainda não passou pela coleta detalhada/);
});

test('aspas e sinais do título não escapam do HTML', () => {
  const html = pagina({ acao: { ...ACAO, tit: 'Oficina "A" & <b>' } });
  assert.match(html, /<h1>Oficina &quot;A&quot; &amp; &lt;b&gt;<\/h1>/);
});

test('nomes em caixa alta viram caixa de gente, com as palavras miúdas em minúscula', () => {
  assert.strictEqual(caixaDeGente('EVENTO · DIA DE CAMPO'), 'Evento · Dia de Campo');
  assert.strictEqual(caixaDeGente('TECNOLOGIA E PRODUÇÃO'), 'Tecnologia e Produção');
  assert.strictEqual(caixaDeGente('PRESTAÇÃO DE SERVIÇOS'), 'Prestação de Serviços');
});

test('aspas e travessões do SIGAA voltam a ser o que eram', () => {
  // O SIGAA grava no padrão antigo do Windows; chegam como controle invisível.
  assert.strictEqual(textoDoSigaa('Grãos \u0096 Grupo'), 'Grãos – Grupo');
  assert.strictEqual(textoDoSigaa('\u0093Sabores\u0094'), '“Sabores”');
  assert.strictEqual(textoDoSigaa('sem nada'), 'sem nada');
  assert.strictEqual(textoDoSigaa(null), null);
});

test('a data do cartão cabe na linha: curta, sem repetir mês e ano', () => {
  const { dataCurta } = require('../site/observatorio/feed.js');
  assert.strictEqual(dataCurta('2026-12-04', '2026-12-04'), '4 dez. 2026');
  assert.strictEqual(dataCurta('2026-05-03'), '3 maio 2026', 'maio não leva ponto');
  assert.strictEqual(dataCurta('2026-11-27', '2026-11-30'), '27–30 nov. 2026');
  assert.strictEqual(dataCurta('2026-11-27', '2026-12-15'), '27 nov. – 15 dez. 2026');
  assert.strictEqual(dataCurta('2026-12-28', '2027-01-05'), '28 dez. 2026 – 5 jan. 2027');
  assert.strictEqual(dataCurta(null), null);
});

test('o município sai das maiúsculas, a sigla do estado fica, e repetido não conta duas vezes', () => {
  const { lugaresLegiveis, lugarLegivel } = require('../site/observatorio/feed.js');
  assert.deepStrictEqual(lugaresLegiveis('SANTA IZABEL DO PARÁ - PA'), ['Santa Izabel do Pará – PA']);
  assert.deepStrictEqual(lugaresLegiveis('TOMÉ-AÇU - PA'), ['Tomé-Açu – PA']);
  assert.deepStrictEqual(lugaresLegiveis('Capanema'), ['Capanema']);
  // O SIGAA emenda os municípios de uma ação num texto só.
  assert.deepStrictEqual(lugaresLegiveis('BELÉM - PA BELÉM - PA MOJU - PA'), ['Belém – PA', 'Moju – PA']);
  assert.strictEqual(lugarLegivel('AUGUSTO CORRÊA - PA BRAGANÇA - PA'), 'Augusto Corrêa – PA · Bragança – PA');
  assert.deepStrictEqual(lugaresLegiveis(null), []);
});

test('toda ação do feed tem página completa, e o feed não tem caractere de controle', () => {
  const raiz = path.join(__dirname, '..', 'site', 'observatorio');
  const pasta = path.join(raiz, 'acao');
  if (!fs.existsSync(pasta)) return;          // ainda não foi gerado nesta máquina
  const feed = JSON.parse(fs.readFileSync(path.join(raiz, 'feed.json'), 'utf8'));
  for (const a of feed.acoes) {
    assert.ok(fs.existsSync(path.join(pasta, `${a.sid}.html`)), `faltou a página completa da ação ${a.sid}`);
    assert.ok(!/[\u0080-\u009f]/.test(a.tit), `o título de ${a.sid} tem caractere de controle`);
  }
});
