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
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 1 });
  // Duas ações são de apicultura, mas o teto é um: só a primeira da fila entra.
  assert.deepStrictEqual(fila.map((f) => `${f.fam}-${f.n}`), ['apicultura-1', 'caes-gatos-1']);
});

test('numeração continua de onde a pasta parou', () => {
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'apicultura-1.webp'), 'já existe');
  fs.writeFileSync(path.join(pasta, 'README.md'), 'isto não é capa');
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 2 });
  assert.deepStrictEqual(fila.map((f) => `${f.fam}-${f.n}`), ['apicultura-2', 'caes-gatos-1']);
});

test('título que já virou imagem nunca é refeito', () => {
  const pasta = pastaDeTeste();
  fs.writeFileSync(path.join(pasta, 'banco.json'), JSON.stringify({
    imagens: { 'apicultura-1.webp': { fam: 'apicultura', titulo: 'Oficina de Meliponicultura' } },
  }));
  fs.writeFileSync(path.join(pasta, 'apicultura-1.webp'), 'já existe');
  const fila = montarFila({ acoes: FEED.acoes, hoje: HOJE, pasta, teto: 4 });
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
  assert.deepStrictEqual(fs.readdirSync(pasta).sort(), ['apicultura-1.webp', 'banco.json', 'caes-gatos-1.webp']);
  assert.match(pedidos[0].prompt, /Meliponicultura/, 'o pedido leva o título da ação');
  assert.match(pedidos[0].prompt, /beehive/i, 'e a cena da família, que ancora o estilo');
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
  assert.deepStrictEqual(banco.imagens['apicultura-1.webp'], {
    fam: 'apicultura', sid: '2', titulo: 'Oficina de Meliponicultura', estilo: 'foto', em: '2026-12-03',
  });
});

test('uma imagem que falha não derruba a fila', async () => {
  const { buscar } = servicoFalso({ falharEm: [1] });
  const pasta = pastaDeTeste();
  const r = await gerar({ chave: 'x', buscar, pausaMs: 0, pasta, feed: FEED, ...semSaida });
  assert.strictEqual(r.geradas, 2);
  assert.strictEqual(r.erros.length, 1);
  assert.match(r.erros[0], /429/);
  assert.ok(!fs.readdirSync(pasta).includes('apicultura-1.webp'), 'a que falhou não deixou arquivo pela metade');
});

test('família inventada não gera pedido', async () => {
  await assert.rejects(
    () => gerar({ familias: ['familia-que-nao-existe'], pasta: pastaDeTeste(), feed: FEED, ...semSaida }),
    /família desconhecida/,
  );
});
