// O detalhamento recusa código provisório ("PSxxx-2024").
//
// Por quê: toda ação sem número de uma modalidade e ano aparece no SIGAA com o
// mesmo código. O robô abria a primeira linha que achava e gravava, na ação
// pedida, os dados de OUTRA. Aconteceu com as quatro ações provisórias
// detalhadas em 16-18/08/2026 e de novo em 29/11/2026 (a "Consultoria em
// Diagnóstico Socioeconômico", de Tomé-Açu, recebeu os dados da "Ação
// Itinerante do SIAE", do ISPA — situação inclusive).
//
// O teste garante que a recusa vem ANTES de qualquer passo no SIGAA: a página
// de mentira estoura se alguém tocar nela.

const test = require('node:test');
const assert = require('node:assert/strict');
const { coletarDetalhesAcao } = require('../src/historico/detalhamento');

function paginaIntocavel() {
  const toques = [];
  const pagina = new Proxy({}, {
    get(_alvo, propriedade) {
      toques.push(String(propriedade));
      throw new Error(`o robô tocou na página (${String(propriedade)})`);
    },
  });
  return { pagina, toques };
}

test('código provisório é recusado sem encostar no SIGAA', async () => {
  for (const codigo of ['PSxxx-2024', 'EVxxx-2024', 'CRXXX-2024', 'PDxxx-2021']) {
    const { pagina, toques } = paginaIntocavel();
    await assert.rejects(
      coletarDetalhesAcao(pagina, codigo, () => {}),
      /Código provisório .* não identifica uma única ação/,
      `${codigo} deveria ser recusado`,
    );
    assert.deepEqual(toques, [], `${codigo}: o robô não pode ter tocado na página`);
  }
});

test('código numerado segue para o SIGAA normalmente', async () => {
  // Não é recusado pela proteção: chega a tocar na página (que aqui estoura).
  const { pagina, toques } = paginaIntocavel();
  await assert.rejects(
    coletarDetalhesAcao(pagina, 'PS033-2025', () => {}),
    /o robô tocou na página/,
  );
  assert.ok(toques.length > 0);
});
