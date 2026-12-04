// A oficina das capas (scripts/gerar-capas.js) — sem rede e sem gastar nada.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gerar, montarFila, lerBanco, urgencia } = require('../scripts/gerar-capas');

// Teste nenhum escreve na pasta de capas de verdade: cada um ganha a sua.
const pastaDeTeste = () => fs.mkdtempSync(path.join(os.tmpdir(), 'capas-'));

const HOJE = '2026-12-03';
const acao = (sid, fam, tit, extra) => ({ sid, fam, tit, ...extra });

// Uma agenda pequena: uma com inscrição aberta, uma em cartaz, uma passada.
// A de inscrição aberta chama-se "Oficina de Meliponicultura" de propósito: ela
// é apicultura POR ASSUNTO e oficina POR FORMATO, e é por isso que ela abre a
// fila na gaveta `oficina` e não na gaveta `apicultura`.
const FEED = {
  hoje: HOJE,
  acoes: [
    acao('1', 'apicultura', 'Curso de Mel', { ini: '2026-06-01', fim: '2026-06-02' }),               // passou
    acao('2', 'apicultura', 'Oficina de Meliponicultura', { inscAte: '2026-12-20' }),                 // aberta
    acao('3', 'caes-gatos', 'Castração solidária', { ini: '2026-12-10', fim: '2026-12-11' }),         // em cartaz
    acao('4', null, 'Ação sem família', {}),
  ],
};

// Um serviço de mentira: devolve sempre a mesma "imagem" e anota o que pediram.
function servicoFalso({ falharEm = [] } = {}) {
  const pedidos = [];
  const buscar = async (url, opcoes) => {
    const corpo = JSON.parse(opcoes.body);
    pedidos.push({ url, prompt: corpo.prompt, modelo: corpo.model, cabecalho: opcoes.headers });
    if (falharEm.includes(pedidos.length)) return { ok: false, status: 429, text: async () => 'devagar' };
    return { ok: true, json: async () => ({ output_format: 'webp', data: [{ b64_json: Buffer.from('imagem').toString('base64') }] }) };
  };
  return { buscar, pedidos };
}

const semSaida = { log: { log: () => {} } };

test('a fila atende primeiro quem tem inscrição aberta', () => {
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta: pastaDeTeste(), teto: 4 });
  assert.deepStrictEqual(fila.map((f) => f.sid), ['2', '3', '1'], 'aberta, em cartaz, passada');
  assert.ok(!fila.some((f) => f.sid === '4'), 'ação sem família não entra na fila');
  assert.strictEqual(urgencia(FEED.acoes[1], HOJE), 0);
  assert.strictEqual(urgencia(FEED.acoes[2], HOJE), 1);
  assert.strictEqual(urgencia(FEED.acoes[0], HOJE), 2);
});

test('a família para de crescer no teto', () => {
  const pasta = pastaDeTeste();
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 1, formatos: false });
  // Duas ações são de apicultura, mas o teto é um: só a primeira da fila entra.
  assert.deepStrictEqual(fila.map((f) => `${f.gaveta}-${f.n}`), ['apicultura-1', 'caes-gatos-1']);
});

test('numeração continua de onde a pasta parou', () => {
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'apicultura-1.webp'), 'já existe');
  fs.writeFileSync(path.join(pasta, 'README.md'), 'isto não é capa');
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 2, formatos: false });
  assert.deepStrictEqual(fila.map((f) => `${f.gaveta}-${f.n}`), ['apicultura-2', 'caes-gatos-1']);
});

test('feira e oficina têm gaveta própria, e furam a fila', () => {
  // A gaveta de formato atende 160 ações; uma gaveta de família atende duas ou
  // três. Por isso ela vem primeiro — e leva o título embora, para o mesmo
  // título não pagar duas imagens.
  const pasta = pastaDeTeste();
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 4 });
  assert.deepStrictEqual(
    fila.map((f) => `${f.gaveta}-${f.n}`),
    ['oficina-1', 'caes-gatos-1', 'apicultura-1'],
  );
  const oficina = fila[0];
  assert.strictEqual(oficina.formato, 'oficina');
  assert.strictEqual(oficina.fam, 'apicultura', 'o assunto fica anotado, mesmo fora do pedido');
  assert.strictEqual(oficina.titulo, 'Oficina de Meliponicultura');
  assert.ok(!fila.slice(1).some((f) => f.titulo === oficina.titulo), 'título não paga duas vezes');
});

test('o teto da gaveta de formato é separado do teto das famílias', () => {
  const pasta = pastaDeTeste();
  const acoes = [
    acao('10', 'solos-fertilidade', 'Oficina de tinta do solo', { inscAte: '2026-12-20' }),
    acao('11', 'apicultura', 'Oficina de Meliponicultura', { inscAte: '2026-12-20' }),
    acao('12', 'caes-gatos', 'Oficina de injetáveis', { inscAte: '2026-12-20' }),
  ];
  const fila = montarFila({ acoes, hoje: HOJE, pasta, teto: 4, tetoFormato: 2 });
  const deFormato = fila.filter((f) => f.formato);
  assert.strictEqual(deFormato.length, 2, 'parou no teto de formato');
  assert.deepStrictEqual(deFormato.map((f) => f.gaveta), ['oficina', 'oficina']);
  // E a terceira oficina sobrou para a gaveta do assunto dela, como antes.
  assert.ok(fila.some((f) => f.gaveta === 'caes-gatos'));
});

test('uma oficina por assunto: seis capas iguais não servem de nada', () => {
  const pasta = pastaDeTeste();
  const acoes = [
    acao('20', 'solos-fertilidade', 'Oficina de tinta do solo', { inscAte: '2026-12-20' }),
    acao('21', 'solos-fertilidade', 'Oficina de cores da terra', { inscAte: '2026-12-20' }),
    acao('22', 'apicultura', 'Oficina de Meliponicultura', { inscAte: '2026-12-20' }),
  ];
  const fila = montarFila({ acoes, hoje: HOJE, pasta, teto: 4, tetoFormato: 6 });
  const assuntos = fila.filter((f) => f.formato).map((f) => f.fam);
  assert.deepStrictEqual(assuntos, ['solos-fertilidade', 'apicultura']);
});

test('título que já virou imagem nunca é refeito', () => {
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'banco.json'), JSON.stringify({
    imagens: { 'apicultura-1.webp': { fam: 'apicultura', titulo: 'Oficina de Meliponicultura' } },
  }));
  fs.writeFileSync(path.join(pasta, 'apicultura-1.webp'), 'já existe');
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 4, formatos: false });
  assert.ok(!fila.some((f) => f.titulo === 'Oficina de Meliponicultura'), 'o título já está no banco');
  assert.deepStrictEqual(fila.map((f) => f.sid), ['3', '1']);
});

test('listar não chama o serviço nem pede chave', async () => {
  const { buscar, pedidos } = servicoFalso();
  const r = await gerar({ listar: true, chave: null, buscar, pasta: pastaDeTeste(), feed: FEED, ...semSaida });
  assert.strictEqual(pedidos.length, 0, 'nada foi pedido');
  assert.strictEqual(r.naFila, 3);
  assert.strictEqual(r.abertas, 1);
  assert.strictEqual(r.lista.length, 3);
});

test('sem chave, gerar para antes de tentar', async () => {
  await assert.rejects(
    () => gerar({ chave: '', limite: 1, pasta: pastaDeTeste(), feed: FEED, ...semSaida }),
    /CAPAS_API_KEY/,
  );
});

test('o limite prende o gasto, e a chave só viaja no cabeçalho', async () => {
  const { buscar, pedidos } = servicoFalso();
  const pasta = pastaDeTeste();
  const r = await gerar({
    // `modelo` vai explícito: sem isso o teste leria CAPAS_MODELO do .env de
    // quem está rodando, e passaria ou falharia conforme a máquina.
    chave: 'chave-de-teste', buscar, pausaMs: 0, limite: 2, pasta, feed: FEED,
    modelo: 'gpt-image-2.6-sunburst', ...semSaida,
  });
  assert.strictEqual(pedidos.length, 2, 'parou no limite, mesmo com três na fila');
  assert.strictEqual(r.geradas, 2);
  assert.deepStrictEqual(fs.readdirSync(pasta).sort(), ['banco.json', 'caes-gatos-1.webp', 'oficina-1.webp']);
  assert.match(pedidos[0].prompt, /Meliponicultura/, 'o pedido leva o título da ação');
  assert.match(pedidos[0].prompt, /hands-on workshop/i, 'a primeira é capa de FORMATO: a cena é a oficina');
  assert.ok(!/beehive/i.test(pedidos[0].prompt), 'e não a cena da família, que daria colmeia em cima da mesa');
  assert.match(pedidos[1].prompt, /dog and a cat/i, 'a de assunto continua ancorada na cena da família');
  assert.strictEqual(pedidos[0].modelo, 'gpt-image-2.6-sunburst');
  for (const p of pedidos) {
    assert.strictEqual(p.cabecalho.Authorization, 'Bearer chave-de-teste');
    assert.ok(!p.prompt.includes('chave-de-teste'), 'a chave não vai no texto do pedido');
  }
});

test('o banco guarda de onde veio cada imagem', async () => {
  const { buscar } = servicoFalso();
  const pasta = pastaDeTeste();
  await gerar({
    chave: 'x', buscar, pausaMs: 0, limite: 1, pasta, feed: FEED,
    agora: () => new Date('2026-12-03T10:00:00Z'), ...semSaida,
  });
  const banco = lerBanco(pasta);
  assert.deepStrictEqual(banco.imagens['oficina-1.webp'], {
    fam: 'apicultura', fo: 'oficina', sid: '2', titulo: 'Oficina de Meliponicultura',
    estilo: 'foto', em: '2026-12-03',
  });
});

test('uma imagem que falha não derruba a fila', async () => {
  const { buscar } = servicoFalso({ falharEm: [1] });
  const pasta = pastaDeTeste();
  const r = await gerar({ chave: 'x', buscar, pausaMs: 0, pasta, feed: FEED, ...semSaida });
  assert.strictEqual(r.geradas, 2);
  assert.strictEqual(r.erros.length, 1);
  assert.match(r.erros[0], /429/);
  assert.ok(!fs.readdirSync(pasta).includes('oficina-1.webp'), 'a que falhou não deixou arquivo pela metade');
});

test('família inventada não gera pedido', async () => {
  await assert.rejects(
    () => gerar({ familias: ['familia-que-nao-existe'], pasta: pastaDeTeste(), feed: FEED, ...semSaida }),
    /família desconhecida/,
  );
});

test('título já usado trava a gaveta dele, não as duas', () => {
  // 04/12/2026: cinco famílias de feira ficaram sem capa própria — entre elas
  // engenharia, e por isso a "Feira Científica de Álgebra Linear" caiu no
  // sorteio e veio com um vidro de serpente. A causa era a trava: o título já
  // tinha virado capa de ASSUNTO, e a trava valia para o banco inteiro.
  // Capa de assunto e capa de formato são imagens diferentes — laboratório
  // contra estande na praça —, então cada gaveta tem a sua trava.
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'banco.json'), JSON.stringify({
    imagens: { 'apicultura-1.webp': { fam: 'apicultura', fo: null, titulo: 'Oficina de Meliponicultura' } },
  }));

  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 4 });
  const oficina = fila.find((f) => f.gaveta === 'oficina');
  assert.ok(oficina, 'o título já usado no assunto ainda pode virar capa de formato');
  assert.strictEqual(oficina.titulo, 'Oficina de Meliponicultura');
  // E não volta a virar capa de assunto.
  assert.ok(!fila.some((f) => f.gaveta === 'apicultura' && f.titulo === 'Oficina de Meliponicultura'));

  // Na mesma rodada, porém, um título rende UMA imagem só: quem abre as duas
  // gavetas abre a de formato, e o assunto fica com a ação seguinte.
  const limpa = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta: pastaDeTeste(), teto: 4 });
  const doTitulo = limpa.filter((f) => f.titulo === 'Oficina de Meliponicultura');
  assert.strictEqual(doTitulo.length, 1, 'uma rodada não paga duas vezes o mesmo título');
  assert.strictEqual(doTitulo[0].gaveta, 'oficina');
});
