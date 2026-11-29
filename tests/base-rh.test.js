// De onde vem o registro funcional: planilha (máquina de quem opera) ou tabela
// (servidor). Nomes e registros aqui são inventados; nada lê planilha de
// verdade nem toca no banco.

const test = require('node:test');
const assert = require('node:assert/strict');

const { carregarBaseRH, montarMapa, resumo } = require('../src/historico/base-rh');

const PLANILHA = {
  'relatorio_consulta_servidor_TAE.xls': {
    'ANA DE TESTE': { sexo: 'F', raca: 'Parda', vinculo: 'TAE' },
    'CAIO DOS DOIS': { sexo: 'M', raca: '', vinculo: 'TAE' },
  },
  'relatorio_consulta_servidor_docente.xls': {
    'BIA DE TESTE': { sexo: 'F', raca: 'Branca', vinculo: 'Docente' },
    'CAIO DOS DOIS': { sexo: 'M', raca: '', vinculo: 'Docente' },
    'DUDA SEM SEXO': { sexo: '', raca: '', vinculo: 'Docente' },
  },
};
const lerBaseRH = (arquivo) => PLANILHA[arquivo];
const semPlanilha = () => { throw new Error('Base de RH não encontrada'); };

const LINHAS = [
  { nome_chave: 'ANA DE TESTE', vinculo: 'TAE', sexo: 'F', raca: 'Parda' },
  { nome_chave: 'BIA DE TESTE', vinculo: 'Docente', sexo: 'F', raca: 'Branca' },
  { nome_chave: 'CAIO DOS DOIS', vinculo: 'Docente', sexo: 'M', raca: '' },
  { nome_chave: 'CAIO DOS DOIS', vinculo: 'TAE', sexo: 'M', raca: '' },
  { nome_chave: 'DUDA SEM SEXO', vinculo: 'Docente', sexo: '', raca: '' },
];

// Dublê do cliente do Supabase: devolve as linhas em páginas, como o de verdade.
function clienteCom(linhas, { erro = null, pedidos = [] } = {}) {
  return {
    from() {
      const q = {
        select() { return q; },
        order() { return q; },
        range(de, ate) {
          pedidos.push([de, ate]);
          return Promise.resolve(erro ? { data: null, error: { message: erro } } : { data: linhas.slice(de, ate + 1), error: null });
        },
      };
      return q;
    },
  };
}

test('com planilha, vale a planilha — com sexo, cor/raça e vínculo', async () => {
  const r = await carregarBaseRH({ client: clienteCom(LINHAS), lerBaseRH, fonte: undefined });
  assert.equal(r.origem, 'planilha');
  assert.equal(r.pessoas, 4);
  assert.equal(r.aviso, null);
  assert.deepEqual(r.rh['ANA DE TESTE'], { sexo: 'F', raca: 'Parda', vinculo: 'TAE' });
});

test('quem está nas duas planilhas conta como Docente', async () => {
  const r = await carregarBaseRH({ client: clienteCom(LINHAS), lerBaseRH, fonte: undefined });
  assert.equal(r.rh['CAIO DOS DOIS'].vinculo, 'Docente');
  // ...e a tabela, em qualquer ordem, dá o mesmo resultado.
  assert.equal(montarMapa([...LINHAS].reverse())['CAIO DOS DOIS'].vinculo, 'Docente');
});

test('sem planilha, vale a tabela — e o resultado é o mesmo', async () => {
  const daPlanilha = await carregarBaseRH({ client: clienteCom(LINHAS), lerBaseRH, fonte: undefined });
  const daTabela = await carregarBaseRH({ client: clienteCom(LINHAS), lerBaseRH: semPlanilha, fonte: undefined });
  assert.equal(daTabela.origem, 'tabela');
  assert.deepEqual(daTabela.rh, daPlanilha.rh);
});

test('RH_FONTE=tabela ignora a planilha mesmo que ela exista', async () => {
  const outra = [{ nome_chave: 'SO NA TABELA', vinculo: 'TAE', sexo: 'M' }];
  const r = await carregarBaseRH({ client: clienteCom(outra), lerBaseRH, fonte: 'tabela' });
  assert.equal(r.origem, 'tabela');
  assert.deepEqual(Object.keys(r.rh), ['SO NA TABELA']);
});

test('planilha e tabela diferentes: usa a planilha e AVISA', async () => {
  const velha = LINHAS.filter((l) => l.nome_chave !== 'BIA DE TESTE');
  const r = await carregarBaseRH({ client: clienteCom(velha), lerBaseRH, fonte: undefined });
  assert.equal(r.origem, 'planilha');
  assert.match(r.aviso, /não bate/);
  assert.match(r.aviso, /carregar-rh/);
  assert.equal(r.aviso.includes('BIA'), false, 'o aviso não cita nome de ninguém');
  assert.equal(/Branca|Parda/.test(r.aviso), false, 'nem cor de ninguém');
});

test('sexo ou cor trocados na tabela também são diferença', () => {
  const trocada = LINHAS.map((l) => (l.nome_chave === 'ANA DE TESTE' ? { ...l, sexo: 'M' } : l));
  assert.notEqual(resumo(trocada), resumo(LINHAS));
  const semCor = LINHAS.map((l) => ({ ...l, raca: '' }));
  assert.notEqual(resumo(semCor), resumo(LINHAS), 'tabela carregada antes da cor/raça não passa por igual');
  assert.equal(resumo([...LINHAS].reverse()), resumo(LINHAS), 'a ordem não muda o resumo');
});

test('banco fora do ar na conferência não impede gerar pela planilha', async () => {
  const r = await carregarBaseRH({ client: clienteCom([], { erro: 'fetch failed' }), lerBaseRH, fonte: undefined });
  assert.equal(r.origem, 'planilha');
  assert.match(r.aviso, /não foi possível conferir/);
});

test('sem planilha e com a tabela vazia, falha em vez de devolver um RH vazio', async () => {
  await assert.rejects(
    carregarBaseRH({ client: clienteCom([]), lerBaseRH: semPlanilha, fonte: undefined }),
    /tabela rh_servidores está vazia/);
});

test('a tabela é lida em páginas até o fim', async () => {
  const muitas = Array.from({ length: 2300 }, (_, i) => ({ nome_chave: `PESSOA ${String(i).padStart(4, '0')}`, vinculo: 'TAE', sexo: 'F' }));
  const pedidos = [];
  const r = await carregarBaseRH({ client: clienteCom(muitas, { pedidos }), lerBaseRH: semPlanilha, fonte: undefined });
  assert.equal(r.pessoas, 2300);
  assert.deepEqual(pedidos, [[0, 999], [1000, 1999], [2000, 2999]]);
});
