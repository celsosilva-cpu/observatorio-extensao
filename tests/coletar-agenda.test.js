// As decisões do robô da agenda (scripts/coletar-agenda.js).
//
// A ida à rede e a gravação ficam de fora: aqui estão as três perguntas que o
// robô responde sozinho, e que, se ele errar, estragam a tabela em silêncio —
// de quem vale reler a ficha, que anos procurar, e como juntar o que se sabe
// sem apagar o que já estava certo.

const test = require('node:test');
const assert = require('node:assert');
const { hojeEmBelem, precisaDetalhe, anosDeInteresse, montarLinha } = require('../scripts/coletar-agenda');

const HOJE = '2026-12-03';
const diasAtras = (n) => new Date(Date.now() - n * 86400000).toISOString();

test('o dia é o de Belém, não o do servidor', () => {
  // 1h universal de 4 de dezembro ainda é 3 de dezembro em Belém.
  assert.strictEqual(hojeEmBelem(new Date('2026-12-04T01:00:00Z')), '2026-12-03');
  assert.strictEqual(hojeEmBelem(new Date('2026-12-03T11:00:00Z')), '2026-12-03');
  assert.strictEqual(hojeEmBelem(new Date('2027-01-01T02:00:00Z')), '2026-12-31');
});

test('a ficha é relida de quem está em cartaz, e nunca de quem já passou', () => {
  // Nunca vista: a ficha inteira falta.
  assert.strictEqual(precisaDetalhe(null, HOJE), true);
  assert.strictEqual(precisaDetalhe({ detalhe_em: null }, HOJE), true);

  // Inscrição aberta: todo dia, porque as vagas restantes mudam.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(0), inscricao_ate: '2026-12-10' }, HOJE), true);

  // Já terminou: o que aconteceu não muda mais.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(300), periodo_fim: '2026-06-30' }, HOJE), false);

  // Em cartaz, ficha nova: não precisa.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(1), periodo_fim: '2026-12-20' }, HOJE), false);
  // Em cartaz, ficha de mais de uma semana: relê.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(8), periodo_fim: '2026-12-20' }, HOJE), true);
  // Sem data de fim: não dá para dizer que passou, então envelhece igual.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(8), periodo_fim: null }, HOJE), true);

  // --tudo relê tudo, inclusive o que já passou.
  assert.strictEqual(precisaDetalhe({ detalhe_em: diasAtras(1), periodo_fim: '2026-06-30' }, HOJE, { tudo: true }), true);
});

test('em janeiro e fevereiro o ano anterior também entra', () => {
  assert.deepStrictEqual(anosDeInteresse('2026-12-03'), [2026]);
  assert.deepStrictEqual(anosDeInteresse('2027-01-05'), [2027, 2026], 'ação que começou em novembro e termina em fevereiro');
  assert.deepStrictEqual(anosDeInteresse('2027-02-28'), [2027, 2026]);
  assert.deepStrictEqual(anosDeInteresse('2027-03-01'), [2027]);
});

test('juntar o que se sabe nunca apaga um dado bom com um vazio', () => {
  const antigo = {
    sigaa_id: '5831', titulo: 'Título antigo', periodo_inicio: '2026-12-04', periodo_fim: '2026-12-04',
    carga_horaria: 8, resumo: 'resumo lido na ficha', equipe: [{ nome: 'ANA' }], fotos: ['a.jpg'],
    detalhe_em: '2026-11-30T10:00:00Z', vagas_total: 50, vagas_restantes: 10, inscricao_ate: '2026-12-01',
  };
  // Hoje a ação apareceu só no catálogo: a lista não sabe data, nem vagas, nem
  // carga horária. Nada disso pode virar nulo.
  const linha = montarLinha({
    antigo,
    item: { sigaaId: '5831', titulo: 'Título novo', tipo: 'EVENTO', departamento: 'ISPA' },
    detalhe: null,
    fonte: 'catalogo',
    agora: '2026-12-03T11:00:00Z',
  });
  assert.strictEqual(linha.periodo_inicio, '2026-12-04');
  assert.strictEqual(linha.carga_horaria, 8);
  assert.strictEqual(linha.resumo, 'resumo lido na ficha');
  assert.deepStrictEqual(linha.fotos, ['a.jpg']);
  assert.strictEqual(linha.vagas_total, 50);
  assert.strictEqual(linha.inscricao_ate, '2026-12-01', 'o prazo vencido conta a história; não vira nulo');
  assert.strictEqual(linha.titulo, 'Título novo', 'o que a lista de hoje diz é o mais recente');
  assert.strictEqual(linha.detalhe_em, '2026-11-30T10:00:00Z', 'a ficha não foi relida hoje');
  assert.strictEqual(linha.visto_em, '2026-12-03T11:00:00Z');
  assert.strictEqual(linha.saiu_do_ar_em, null, 'voltou a aparecer: deixa de estar fora do ar');
});

test('quando a ficha é lida, ela manda nas datas', () => {
  const linha = montarLinha({
    antigo: { sigaa_id: '5831', periodo_fim: '2026-12-04', equipe: [], fotos: [] },
    item: { sigaaId: '5831', titulo: 'Oficina', vagas: { total: 30, restantes: 7 } },
    detalhe: { periodoInicio: '2026-12-05', periodoFim: '2026-12-06', equipe: [{ nome: 'ANA' }], fotos: [], cargaHoraria: 4 },
    fonte: 'inscricoes',
    agora: '2026-12-03T11:00:00Z',
  });
  assert.strictEqual(linha.periodo_fim, '2026-12-06', 'a data mudou no SIGAA e a nossa acompanha');
  assert.strictEqual(linha.vagas_restantes, 7);
  assert.strictEqual(linha.detalhe_em, '2026-12-03T11:00:00Z');
  assert.strictEqual(linha.equipe.length, 1);
});
