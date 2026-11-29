#!/usr/bin/env node
/**
 * Coleta um exercício completo no escopo da DEC: descoberta + detalhamento + BI.
 *
 *   ANO=2022 node scripts/coletar-exercicio.js
 *   ANO=2022 SO_DESCOBERTA=1 node scripts/coletar-exercicio.js
 *
 * ESCOPO FIXO, idêntico ao dos demais exercícios (ver docs/subsidio-…, B.1.1):
 *   - modalidades: CURSO, EVENTO, PRODUTO — uma busca para cada, porque o SIGAA
 *     nem sempre aceita seleção múltipla no filtro de tipo;
 *   - situação: CONCLUÍDA.
 * Programas, projetos e prestação de serviços são competência de outro setor da
 * UFRA e ficam fora por decisão institucional — não por limitação da coleta.
 *
 * A classificação de participantes por CPF é passo separado:
 *   ANO=2022 node scripts/classificar-participantes.js
 */
require('dotenv').config();
const descoberta = require('../src/historico/descoberta');
const detalhamento = require('../src/historico/detalhamento');
const biTransform = require('../src/historico/bi-transform');
const storage = require('../src/historico/storage');

const ANO = Number(process.env.ANO);
const TIPOS = ['CURSO', 'EVENTO', 'PRODUTO'];
const SITUACAO = 'CONCLUÍDA';
const SO_DESCOBERTA = process.env.SO_DESCOBERTA === '1';

if (!ANO || ANO < 2000 || ANO > 2100) {
  console.error('Defina o ano: ANO=2022 node scripts/coletar-exercicio.js');
  process.exit(1);
}

(async () => {
  const t0 = Date.now();

  console.log(`=== DESCOBERTA ${ANO} (${TIPOS.join(', ')} | ${SITUACAO}) ===`);
  for (const tipo of TIPOS) {
    const r = await descoberta.executar({ ano: ANO, tipos: [tipo], situacao: SITUACAO }, {});
    console.log(`  ${tipo}: ${r.total} ações`);
  }

  const { acoes } = await storage.listarAcoes({ pagina: 1, porPagina: 1000, ano: ANO });
  const porTipo = {};
  (acoes || []).forEach((a) => { porTipo[a.tipo || 'null'] = (porTipo[a.tipo || 'null'] || 0) + 1; });
  console.log(`\n${ANO}: ${(acoes || []).length} ações únicas — ${JSON.stringify(porTipo)}`);

  if (SO_DESCOBERTA) {
    console.log('\nSO_DESCOBERTA=1 — parando aqui.');
    return;
  }

  console.log(`\n=== DETALHAMENTO ===`);
  const det = await detalhamento.executar({});
  console.log(`Detalhamento: ${det.total} processadas, ${det.erros} erros`);

  console.log(`\n=== BI TRANSFORM ===`);
  const bi = await biTransform.executar({});
  console.log(`BI transform: ${bi.total} transformadas, ${bi.erros} erros`);

  console.log(`\nPronto em ${((Date.now() - t0) / 60000).toFixed(0)} min.`);
  console.log(`Próximo passo: ANO=${ANO} node scripts/classificar-participantes.js`);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
