// A página de uma ação (scripts/gerar-paginas-acao.js): o arquivo que existe
// só para o WhatsApp conseguir montar a prévia com foto e título.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { resumoDaAcao, paginaDaAcao, paginaDaImagem, BASE } = require('../scripts/gerar-paginas-acao');

const ACAO = {
  sid: '5845',
  tit: 'II Trilhas Amazônicas',
  tipo: 'EVENTO',
  tipoEsp: 'CIRCUITO',
  ini: '2026-11-30',
  fim: '2026-11-30',
  inscAte: null,
  ch: 10,
  campus: 'Tomé-Açu',
  mun: 'TOMÉ-AÇU - PA',
};

test('o resumo diz o que é, quando, onde e quanto dura', () => {
  const r = resumoDaAcao(ACAO);
  assert.match(r, /Evento · Circuito/);
  assert.match(r, /30 de novembro de 2026/);
  assert.match(r, /TOMÉ-AÇU - PA/);
  assert.match(r, /10 h/);
  // Data de um dia só não vira "de X a X".
  assert.ok(!/^de /.test(r.split(' · ')[1]), 'um dia só não é intervalo');
});

test('o intervalo não repete o que o fim já diz', () => {
  // Na caixinha do WhatsApp cabe pouco, e "de 23 de fevereiro de 2026 a 24 de
  // fevereiro de 2026" gasta uma linha inteira dizendo duas vezes a mesma coisa.
  const mesmoMes = resumoDaAcao({ ...ACAO, ini: '2026-02-23', fim: '2026-02-24' });
  assert.match(mesmoMes, /de 23 a 24 de fevereiro de 2026/);
  const mesmoAno = resumoDaAcao({ ...ACAO, ini: '2026-02-23', fim: '2026-03-02' });
  assert.match(mesmoAno, /de 23 de fevereiro a 2 de março de 2026/);
  // Virando o ano, a data vai inteira dos dois lados.
  const viraAno = resumoDaAcao({ ...ACAO, ini: '2026-12-28', fim: '2027-01-05' });
  assert.match(viraAno, /de 28 de dezembro de 2026 a 5 de janeiro de 2027/);

  const r = resumoDaAcao({ ...ACAO, fim: '2026-12-02', inscAte: '2026-11-20' });
  assert.match(r, /de 30 de novembro a 2 de dezembro de 2026/);
  assert.match(r, /inscrições até 20 de novembro de 2026/);
});

test('ação sem data nenhuma ainda devolve uma linha', () => {
  const r = resumoDaAcao({ sid: '1', tit: 'X' });
  assert.ok(r.length > 0, 'nunca fica vazio: a prévia ficaria sem descrição');
});

test('a página carrega título, resumo e imagem no cabeçalho', () => {
  const html = paginaDaAcao({ acao: ACAO, imagem: 'turismo-patrimonio-1.jpg' });
  assert.match(html, /<meta property="og:title" content="II Trilhas Amazônicas" \/>/);
  assert.match(html, new RegExp(`og:image" content="${BASE}/share/turismo-patrimonio-1\\.jpg"`));
  assert.match(html, /og:image:width" content="800"/);
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.match(html, new RegExp(`og:url" content="${BASE}/a/5845\\.html"`));
  // O endereço de verdade da ação continua sendo o cartão no feed.
  assert.match(html, new RegExp(`rel="canonical" href="${BASE}/feed\\.html\\?acao=5845"`));
});

test('gente nenhuma fica nessa página: ela devolve ao cartão', () => {
  const html = paginaDaAcao({ acao: ACAO, imagem: 'x.jpg' });
  assert.match(html, /location\.replace\("\.\.\/feed\.html\?acao=5845"\)/);
  // Sem JavaScript, sobra um link clicável — nunca uma tela morta.
  assert.match(html, /<a href="\.\.\/feed\.html\?acao=5845">/);
});

test('aspas e sinais do título não escapam do cabeçalho', () => {
  // Título do SIGAA com aspas quebraria o atributo e derrubaria a prévia.
  const html = paginaDaAcao({
    acao: { ...ACAO, tit: 'Oficina "O planejamento" & a <avaliação>' }, imagem: 'x.jpg',
  });
  assert.match(html, /og:title" content="Oficina &quot;O planejamento&quot; &amp; a &lt;avaliação&gt;"/);
  assert.ok(!/content="Oficina "O/.test(html), 'a aspa não pode fechar o atributo');
});

test('a imagem da prévia é deitada, recortada na faixa do assunto', () => {
  const html = paginaDaImagem({ arquivoCapa: 'capas/feira-3.webp', selo: 'imagem ilustrativa · IA' });
  assert.match(html, /width:800px;height:420px/);
  // A receita das capas põe o assunto entre 20% e 55% da altura; o recorte
  // para deitado precisa cair ali, senão sobra chão.
  assert.match(html, /object-position:center 30%/);
  assert.match(html, /imagem ilustrativa · IA/);
  assert.match(html, /logo-proex-branco-horizontal\.svg/);
});

test('capa desenhada não leva selo de IA emprestado', () => {
  // O selo "imagem ilustrativa · IA" só vale quando existe imagem de IA. Num
  // fundo liso ele estaria dizendo que uma coisa que não é foto é foto falsa.
  const html = paginaDaImagem({ arquivoCapa: null, selo: null });
  assert.ok(!/imagem ilustrativa/.test(html));
  assert.match(html, /class="foto sem"/);
});

test('toda ação do feed tem a sua página, e ela aponta para imagem que existe', () => {
  const raiz = path.join(__dirname, '..', 'site', 'observatorio');
  const paginas = path.join(raiz, 'a');
  if (!fs.existsSync(paginas)) return;      // ainda não foi gerado nesta máquina
  const feed = JSON.parse(fs.readFileSync(path.join(raiz, 'feed.json'), 'utf8'));
  let conferidas = 0;
  for (const a of feed.acoes) {
    const arquivo = path.join(paginas, `${a.sid}.html`);
    assert.ok(fs.existsSync(arquivo), `faltou a página da ação ${a.sid}`);
    const html = fs.readFileSync(arquivo, 'utf8');
    const m = /og:image" content="[^"]*\/share\/([^"]+)"/.exec(html);
    assert.ok(m, `a página de ${a.sid} ficou sem imagem`);
    assert.ok(fs.existsSync(path.join(raiz, 'share', m[1])),
      `a página de ${a.sid} aponta para share/${m[1]}, que não existe`);
    conferidas += 1;
  }
  assert.ok(conferidas > 100, 'o feed encolheu demais para este teste valer');
});
