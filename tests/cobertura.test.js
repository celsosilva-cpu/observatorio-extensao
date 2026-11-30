// O selo de cobertura tem de bater com o que o painel publica.

const test = require('node:test');
const assert = require('node:assert/strict');

const { calcularCobertura } = require('../src/historico/cobertura');
const { ehAcaoDeExtensao, ehCodigoProvisorio } = require('../src/historico/tipos-acao');
const { foraDoEscopoPublico } = require('../src/historico/escopo-publicavel');

// A mesma regra do gerador: só entra no painel a ação que aconteceu.
const valida = (sit) => {
  if (sit === null || sit === undefined || String(sit).trim() === '') return true;
  return /^(CONCLU[IÍ]DA|EM EXECU[CÇ][AÃ]O)$/i.test(String(sit).trim());
};
const calcular = (historicas, bi) => calcularCobertura({
  historicas, bi, valida,
  foraDoEscopo: foraDoEscopoPublico, ehAcao: ehAcaoDeExtensao, ehProvisorio: ehCodigoProvisorio,
});

const H = (codigo, extra = {}) => ({ codigo, ano: 2024, tipo: 'EVENTO', situacao: 'CONCLUÍDA', detalhes_coletados: true, ...extra });
const B = (codigo, extra = {}) => ({ codigo, ano: 2024, tipo: 'EVENTO', situacao: 'CONCLUÍDA', ...extra });

test('a situação que vale é a da ficha (bi_acoes), a mesma que o painel usa', () => {
  // O caso real de 2024: a descoberta carimbou CONCLUÍDA numa ação que a ficha
  // diz CANCELADO. O painel não a publica; o selo não pode contá-la.
  const r = calcular(
    [H('EV001-2024'), H('EV100-2024', { situacao: 'CONCLUÍDA' })],
    [B('EV001-2024'), B('EV100-2024', { situacao: 'CANCELADO' })],
  );
  assert.deepStrictEqual(r.cobertura['2024'], { coletadas: 1, descoberto: 1 });
  assert.deepStrictEqual(r.retiradas['2024'], { total: 1, porSituacao: { CANCELADO: 1 } });
});

test('ação ainda não detalhada usa a situação da descoberta e conta como pendente', () => {
  const r = calcular(
    [H('EV001-2024'), H('EV002-2024', { detalhes_coletados: false })],
    [B('EV001-2024')],
  );
  assert.deepStrictEqual(r.cobertura['2024'], { coletadas: 1, descoberto: 2 });
});

test('código provisório sai do denominador e é contado à parte', () => {
  // "PSxxx-2024" é um grupo de ações sem número: nenhuma coleta o detalha, então
  // não pode segurar o selo abaixo de 100% para sempre.
  const r = calcular(
    [H('EV001-2024'), H('PSxxx-2024', { tipo: null, situacao: null, detalhes_coletados: false })],
    [B('EV001-2024')],
  );
  assert.deepStrictEqual(r.cobertura['2024'], { coletadas: 1, descoberto: 1 });
  assert.strictEqual(r.aguardandoNumero['2024'], 1);
});

test('retiradas somam por situação, e produto fica na sua própria gaveta', () => {
  const r = calcular(
    [H('EV001-2024'), H('CR002-2024', { tipo: 'CURSO' }), H('EV003-2024'), H('PD004-2024', { tipo: 'PRODUTO' }), H('PD005-2024', { tipo: 'PRODUTO' })],
    [
      B('EV001-2024', { situacao: 'CANCELADO' }),
      B('CR002-2024', { tipo: 'CURSO', situacao: 'REMOVIDA' }),
      B('EV003-2024', { situacao: 'Cancelado' }),
      B('PD004-2024', { tipo: 'PRODUTO' }),
      B('PD005-2024', { tipo: 'PRODUTO', situacao: 'NÃO APROVADA' }),
    ],
  );
  assert.strictEqual(r.cobertura['2024'], undefined);
  assert.deepStrictEqual(r.retiradas['2024'], { total: 3, porSituacao: { CANCELADO: 2, REMOVIDA: 1 } });
  assert.deepStrictEqual(r.coberturaProducao['2024'], { coletadas: 1, descoberto: 1 });
  assert.deepStrictEqual(r.retiradasProducao['2024'], { total: 1, porSituacao: { 'NÃO APROVADA': 1 } });
});

test('situação em branco continua passando, e o ano que vale é o da ficha', () => {
  const r = calcular(
    [H('EV001-2024', { situacao: null }), H('EV002-2024', { ano: 2024 })],
    [B('EV001-2024', { situacao: null }), B('EV002-2024', { ano: 2025 })],
  );
  assert.deepStrictEqual(r.cobertura['2024'], { coletadas: 1, descoberto: 1 });
  assert.deepStrictEqual(r.cobertura['2025'], { coletadas: 1, descoberto: 1 });
});

test('reproduz 2024: 535 no painel, 535 no selo, 43 retiradas e 4 sem número', () => {
  const historicas = [];
  const bi = [];
  const por = (n, prefixo, sitFicha, sitColuna = sitFicha) => {
    for (let i = 0; i < n; i++) {
      const codigo = `${prefixo}${String(historicas.length).padStart(4, '0')}-2024`;
      historicas.push(H(codigo, { situacao: sitColuna }));
      bi.push(B(codigo, { situacao: sitFicha }));
    }
  };
  por(455, 'EV', 'CONCLUÍDA');
  por(80, 'EV', 'EM EXECUÇÃO');
  por(18, 'EV', 'CANCELADO');
  por(1, 'EV', 'CANCELADO', 'CONCLUÍDA');   // a ação carimbada pela descoberta
  por(15, 'EV', 'PROPOSTA DEVOLVIDA PARA COORDENADOR REEDITAR');
  por(8, 'EV', 'REMOVIDA');
  por(1, 'EV', 'NÃO APROVADA');
  for (let i = 0; i < 4; i++) historicas.push(H('EVxxx-2024', { tipo: null, situacao: null, detalhes_coletados: false }));

  const r = calcular(historicas, bi);
  assert.deepStrictEqual(r.cobertura['2024'], { coletadas: 535, descoberto: 535 });
  assert.strictEqual(r.retiradas['2024'].total, 43);
  assert.strictEqual(r.aguardandoNumero['2024'], 4);
});
