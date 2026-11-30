// A descoberta não lê a situação da ação: a planilha do SIGAA não traz essa
// coluna. O que ela grava é a situação do FILTRO da busca — e só pode fazer isso
// quando o filtro entrou de fato.

const test = require('node:test');
const assert = require('node:assert/strict');

const { mapearLinha } = require('../src/historico/descoberta');

const LINHA = { 'Código': 'EV100-2024', 'Título': 'Feira de Ciências', 'Coordenador': 'Fulana de Tal' };

test('com o filtro de situação confirmado, a linha herda a situação pedida', () => {
  const r = mapearLinha(LINHA, { ano: 2024, situacao: 'concluída' });
  assert.strictEqual(r.situacao, 'CONCLUÍDA');
  assert.strictEqual(r.codigo, 'EV100-2024');
  assert.strictEqual(r.tipo, 'EVENTO');
});

test('sem filtro confirmado, a situação NÃO vai no payload (não apaga a da ficha)', () => {
  // O upsert atualiza toda coluna presente. Mandar `situacao: null` apagaria a
  // situação que o detalhamento gravou a partir da ficha; mandar a do filtro que
  // não entrou gravaria informação falsa. O campo tem de estar AUSENTE.
  for (const situacao of [null, undefined, '']) {
    const r = mapearLinha(LINHA, { ano: 2024, situacao });
    assert.ok(!Object.prototype.hasOwnProperty.call(r, 'situacao'), `situacao=${String(situacao)}`);
  }
});

test('a flag de coletado nunca vai no payload da descoberta', () => {
  const r = mapearLinha(LINHA, { ano: 2024, situacao: 'CONCLUÍDA' });
  assert.ok(!Object.prototype.hasOwnProperty.call(r, 'detalhes_coletados'));
});
