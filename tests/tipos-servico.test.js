'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tipoServico, TIPOS_SERVICO } = require('../src/historico/tipos-servico');

const t = (cod, tit) => tipoServico({ cod, tit });

test('tipos do FORPROEX pelo título', () => {
  assert.strictEqual(t('PS015-2025', 'CAMPANHA DE VACINAÇÃO ANTIRRÁBICA DE CÃES E GATOS'), 'saude_animal');
  assert.strictEqual(t('PS016-2026', 'Expedição Vet: IV Edição Acará'), 'saude_animal');
  assert.strictEqual(t('PS025-2025', 'Consultoria em Formação de Preço do Açaí'), 'eventual');
  assert.strictEqual(t('PS006-2025', 'VISITAS GUIADAS AO MUSEU DE ENTOMOLOGIA DA UFRA'), 'espacos');
  assert.strictEqual(t('PS011-2026', 'Serviço de análises de solos e recomendações técnicas'), 'laudos');
});

test('proficiência vem antes de tudo e é tipo próprio', () => {
  assert.strictEqual(t('PS031-2025', 'Exame De Proficiência Em Compreensão Leitora Em Língua Inglesa'), 'proficiencia');
  assert.strictEqual(TIPOS_SERVICO.find((x) => x.id === 'proficiencia').forproex, false);
});

test('palestra, minicurso e feira parecem outra modalidade, mesmo com palavra de outro tipo', () => {
  assert.strictEqual(t('PS009-2024', 'Palestra sobre castração e bem estar animal'), 'outra_modalidade');
  assert.strictEqual(t('PS010-2025', 'VET EDUCA'), 'outra_modalidade');
  assert.strictEqual(t('PS020-2026', 'VER-SUS - Parauapebas'), 'outra_modalidade');
});

test('exceção conferida pelo resumo vence a regra', () => {
  assert.strictEqual(t('PS023-2025', 'Colégio Santa Madre'), 'espacos');
});

test('sem título não quebra', () => {
  assert.strictEqual(tipoServico(null), null);
  assert.strictEqual(t('PS999-2025', ''), 'eventual');
});
