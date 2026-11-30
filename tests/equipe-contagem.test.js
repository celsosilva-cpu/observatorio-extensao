// O tamanho da equipe tem duas leituras (ficha e lista nominal); o site tem de
// usar uma só, a lida por último. Nomes e códigos aqui são inventados.

const test = require('node:test');
const assert = require('node:assert/strict');

const { resumirListasDeEquipe, escolherContagemDeEquipe } = require('../src/historico/equipe-contagem');

const L = (codigo, categoria, extra = {}) => ({ codigo, lista: 'membros', categoria, nome: 'Pessoa de Teste', coletado_em: '2026-11-09T12:00:00+00:00', ...extra });
const numeros = (r) => [r.externo, r.docente, r.discente, r.servidor, r.total];

test('resumirListasDeEquipe conta por categoria e guarda a leitura mais nova', () => {
  const r = resumirListasDeEquipe([
    L('EV001-2025', 'docente'),
    L('EV001-2025', 'discente', { coletado_em: '2026-11-12T08:00:00+00:00' }),
    L('EV001-2025', 'discente'),
    L('EV001-2025', 'externo', { lista: 'publico' }),     // público alvo não é equipe
    L('EV001-2025', 'visitante'),                          // categoria que não existe
    L('EV002-2025', 'servidor'),
  ]);
  assert.deepStrictEqual(numeros(r.get('EV001-2025')), [0, 1, 2, 0, 3]);
  assert.strictEqual(r.get('EV001-2025').lidaEm, '2026-11-12T08:00:00+00:00');
  assert.deepStrictEqual(numeros(r.get('EV002-2025')), [0, 0, 0, 1, 1]);
  assert.strictEqual(r.size, 2);
});

const lista = (externo, docente, discente, servidor, lidaEm = '2026-11-09T12:00:00+00:00') =>
  ({ externo, docente, discente, servidor, total: externo + docente + discente + servidor, lidaEm });
const ficha = (externo, docente, discente, servidor) =>
  ({ externo, docente, discente, servidor });

test('sem lista nominal, vale a ficha — e nulo vira zero', () => {
  const r = escolherContagemDeEquipe({ ficha: ficha(null, 2, 5, null), fichaEm: '2026-06-01T00:00:00Z', lista: null });
  assert.deepStrictEqual(numeros(r), [0, 2, 5, 0, 7]);
  assert.strictEqual(r.fonte, 'ficha');
  assert.strictEqual(r.divergente, false);
});

test('ficha zerada não é equipe vazia: vale a lista (o caso EV106-2024, 0 × 176)', () => {
  // Toda ação tem ao menos quem a coordena. Zero na ficha é leitura que falhou —
  // inclusive quando a ficha é a mais nova das duas.
  const r = escolherContagemDeEquipe({
    ficha: ficha(0, 0, 0, 0), fichaEm: '2026-11-20T00:00:00Z',
    lista: lista(1, 13, 154, 8),
  });
  assert.deepStrictEqual(numeros(r), [1, 13, 154, 8, 176]);
  assert.strictEqual(r.fonte, 'lista');
});

test('ficha nula (ação não localizada) também cede à lista', () => {
  const r = escolherContagemDeEquipe({ ficha: ficha(null, null, null, null), fichaEm: null, lista: lista(0, 1, 3, 0) });
  assert.deepStrictEqual(numeros(r), [0, 1, 3, 0, 4]);
  assert.strictEqual(r.fonte, 'lista');
});

test('as duas conhecidas e diferentes: vale a lida por último', () => {
  // lista mais nova (a equipe cresceu depois da ficha)
  const a = escolherContagemDeEquipe({
    ficha: ficha(2, 2, 15, 0), fichaEm: '2026-06-01T00:00:00Z',
    lista: lista(2, 2, 53, 0, '2026-11-09T12:00:00+00:00'),
  });
  assert.deepStrictEqual(numeros(a), [2, 2, 53, 0, 57]);
  assert.deepStrictEqual([a.fonte, a.divergente], ['lista', true]);

  // ficha mais nova (a ação foi recoletada depois da varredura de membros)
  const b = escolherContagemDeEquipe({
    ficha: ficha(2, 2, 60, 0), fichaEm: '2026-12-01T00:00:00Z',
    lista: lista(2, 2, 53, 0, '2026-11-09T12:00:00+00:00'),
  });
  assert.deepStrictEqual(numeros(b), [2, 2, 60, 0, 64]);
  assert.deepStrictEqual([b.fonte, b.divergente], ['ficha', true]);
});

test('a equipe também pode encolher: a leitura mais nova vale mesmo sendo menor', () => {
  // o caso EV160-2026: 31 na ficha de agosto, 23 na lista de novembro
  const r = escolherContagemDeEquipe({
    ficha: ficha(1, 1, 29, 0), fichaEm: '2026-08-25T00:00:00Z',
    lista: lista(1, 1, 21, 0, '2026-11-12T00:00:00Z'),
  });
  assert.deepStrictEqual(numeros(r), [1, 1, 21, 0, 23]);
  assert.strictEqual(r.fonte, 'lista');
});

test('sem data de um dos lados, vale a lista (é conferível nome a nome)', () => {
  const r = escolherContagemDeEquipe({ ficha: ficha(0, 1, 4, 0), fichaEm: null, lista: lista(0, 1, 6, 0) });
  assert.deepStrictEqual(numeros(r), [0, 1, 6, 0, 7]);
  assert.deepStrictEqual([r.fonte, r.divergente], ['lista', true]);

  const s = escolherContagemDeEquipe({ ficha: ficha(0, 1, 4, 0), fichaEm: '2026-12-01T00:00:00Z', lista: lista(0, 1, 6, 0, null) });
  assert.strictEqual(s.fonte, 'lista');
});

test('iguais não são divergência, e a soma sempre fecha com as categorias', () => {
  const r = escolherContagemDeEquipe({ ficha: ficha(1, 2, 3, 4), fichaEm: '2026-06-01T00:00:00Z', lista: lista(1, 2, 3, 4) });
  assert.strictEqual(r.divergente, false);
  assert.strictEqual(r.total, r.externo + r.docente + r.discente + r.servidor);
  // mesmo total com outra repartição É divergência
  const s = escolherContagemDeEquipe({ ficha: ficha(0, 3, 3, 4), fichaEm: '2026-06-01T00:00:00Z', lista: lista(1, 2, 3, 4) });
  assert.strictEqual(s.divergente, true);
});

test('chamada sem nada devolve zeros, sem estourar', () => {
  assert.deepStrictEqual(numeros(escolherContagemDeEquipe()), [0, 0, 0, 0, 0]);
});
