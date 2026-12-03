// A folha de pedidos (src/historico/folha-pedidos.js).

const test = require('node:test');
const assert = require('node:assert');
const { folhaDePedidos, contarPorFamilia } = require('../src/historico/folha-pedidos');

// Três famílias de tamanhos diferentes. A fila chega na ordem da oficina
// (urgência); a folha precisa virá-la para a ordem de cobertura.
const ACOES = [
  ...Array.from({ length: 5 }, (_, i) => ({ sid: `c${i}`, fam: 'caes-gatos', tit: `Castração ${i}` })),
  ...Array.from({ length: 12 }, (_, i) => ({ sid: `s${i}`, fam: 'solos-fertilidade', tit: `Solo ${i}` })),
  { sid: 'a1', fam: 'apicultura', tit: 'Meliponicultura' },
  { sid: 'x1', fam: null, tit: 'Ação sem família' },
];

const FILA = [
  { fam: 'apicultura', n: 1, sid: 'a1', titulo: 'Meliponicultura', urgencia: 0 },
  { fam: 'caes-gatos', n: 1, sid: 'c0', titulo: 'Castração 0', urgencia: 1 },
  { fam: 'solos-fertilidade', n: 1, sid: 's0', titulo: 'Solo 0', urgencia: 2 },
];

test('a ordem é de cobertura, não de urgência', () => {
  const { pedidos } = folhaDePedidos({ acoes: ACOES, fila: FILA });
  assert.deepStrictEqual(pedidos.map((p) => p.fam), ['solos-fertilidade', 'caes-gatos', 'apicultura']);
  assert.deepStrictEqual(pedidos.map((p) => p.cobre), [12, 5, 1]);
});

test('cada pedido diz com que nome a imagem deve ser salva', () => {
  const { pedidos } = folhaDePedidos({ acoes: ACOES, fila: FILA });
  assert.strictEqual(pedidos[0].arquivo, 'solos-fertilidade-1.png');
  assert.strictEqual(pedidos[0].rotulo, 'Solos e fertilidade');
});

test('o pedido leva a cena da família e o título daquela ação', () => {
  const { pedidos } = folhaDePedidos({ acoes: ACOES, fila: FILA });
  const apicultura = pedidos.find((p) => p.fam === 'apicultura');
  assert.match(apicultura.prompt, /beehive/i, 'a cena da família ancora o estilo');
  assert.match(apicultura.prompt, /Meliponicultura/, 'e o título dá o assunto exato');
});

test('a folha diz quanto do feed essas imagens vestem', () => {
  const r = folhaDePedidos({ acoes: ACOES, fila: FILA, quantas: 2 });
  assert.strictEqual(r.pedidos.length, 2);
  assert.strictEqual(r.cobertura, 17, 'as duas maiores: 12 + 5');
  assert.strictEqual(r.totalComFamilia, 18, 'a ação sem família não conta');
});

test('família fora da fila não entra, e a mesma família não vem duas vezes', () => {
  // A oficina já tirou da fila as famílias cheias e os títulos usados; a folha
  // confia nisso em vez de refazer a conta por conta própria.
  const filaRepetida = [...FILA, { fam: 'caes-gatos', n: 2, sid: 'c1', titulo: 'Castração 1', urgencia: 1 }];
  const { pedidos } = folhaDePedidos({ acoes: ACOES, fila: filaRepetida });
  assert.strictEqual(pedidos.filter((p) => p.fam === 'caes-gatos').length, 1);
  assert.ok(!pedidos.some((p) => p.fam === 'educacao-basica'), 'quem não está na fila não é pedido');
});

test('contagem ignora família que não existe no catálogo', () => {
  const conta = contarPorFamilia([{ fam: 'familia-inventada' }, { fam: 'apicultura' }]);
  assert.deepStrictEqual(conta, { apicultura: 1 });
});
