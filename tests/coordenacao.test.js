const test = require('node:test');
const assert = require('node:assert');
const { normalizarNome, normalizarRaca } = require('../src/historico/coordenacao.js');

test('normalizarNome: acento, caixa e pontuação não atrapalham o cruzamento', () => {
  assert.strictEqual(normalizarNome('Letícia de Abreu Faria'), 'LETICIA DE ABREU FARIA');
  assert.strictEqual(normalizarNome('LETÍCIA DE ABREU FARIA'), 'LETICIA DE ABREU FARIA');
  assert.strictEqual(normalizarNome('  Sebastião   Tavares  '), 'SEBASTIAO TAVARES');
  assert.strictEqual(normalizarNome("D'Ávila Sant'Ana"), 'D AVILA SANT ANA');
  assert.strictEqual(normalizarNome(''), '');
  assert.strictEqual(normalizarNome(null), '');
  assert.strictEqual(normalizarNome(undefined), '');
});

test('normalizarRaca: padrão IBGE, com NEGRA virando Preta', () => {
  assert.strictEqual(normalizarRaca('PARDA'), 'Parda');
  assert.strictEqual(normalizarRaca('Branca'), 'Branca');
  assert.strictEqual(normalizarRaca('PRETA'), 'Preta');
  // "NEGRA" não é categoria do IBGE e aparece na base em 2 pessoas
  assert.strictEqual(normalizarRaca('NEGRA'), 'Preta');
  assert.strictEqual(normalizarRaca('AMARELA'), 'Amarela');
  assert.strictEqual(normalizarRaca('INDIGENA'), 'Indígena');
  assert.strictEqual(normalizarRaca('INDÍGENA'), 'Indígena');
});

test('normalizarRaca: ausência vira categoria própria, nunca some', () => {
  assert.strictEqual(normalizarRaca(''), 'Não informado');
  assert.strictEqual(normalizarRaca(null), 'Não informado');
  assert.strictEqual(normalizarRaca('NAO INFORMADO'), 'Não informado');
  assert.strictEqual(normalizarRaca('NÃO INFORMADO'), 'Não informado');
  assert.strictEqual(normalizarRaca('qualquer coisa estranha'), 'Não informado');
});

const { cruzarCoordenacao } = require('../src/historico/coordenacao.js');

// Ação no formato do dados.json — só os campos que este módulo lê.
const A = (o) => Object.assign({
  ano: '2025', tipo: 'EVENTO', campus: 'Belém', coord: 'Ana Souza',
  ods: [], pubs: [],
}, o);

// Registro funcional de mentira, na forma que o script entrega.
const RH = {
  'ANA SOUZA':    { sexo: 'F', raca: 'Parda',  vinculo: 'Docente' },
  'BRUNO LIMA':   { sexo: 'M', raca: 'Branca', vinculo: 'Docente' },
  'CARLA DIAS':   { sexo: 'F', raca: 'Preta',  vinculo: 'TAE' },
};

test('conjunto vazio: zeros, sem NaN', () => {
  const r = cruzarCoordenacao([], RH, []);
  assert.strictEqual(r.acoes, 0);
  assert.strictEqual(r.coordenadores, 0);
  assert.strictEqual(r.identificados, 0);
  assert.strictEqual(r.acoesIdentificadas, 0);
  assert.deepStrictEqual(r.sexo.pessoas, { F: 0, M: 0 });
  assert.deepStrictEqual(r.sexo.acoes, { F: 0, M: 0 });
});

test('pessoas e ações são contagens diferentes', () => {
  // Ana coordena 3 ações, Bruno 1. São 2 pessoas e 4 ações.
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: 'Ana Souza' }),
    A({ coord: 'ANA SOUZA' }),      // mesma pessoa, caixa diferente
    A({ coord: 'Bruno Lima' }),
  ], RH, []);

  assert.strictEqual(r.acoes, 4);
  assert.strictEqual(r.identificados, 2);
  assert.strictEqual(r.acoesIdentificadas, 4);
  assert.deepStrictEqual(r.sexo.pessoas, { F: 1, M: 1 });
  assert.deepStrictEqual(r.sexo.acoes, { F: 3, M: 1 });
});

test('coordenador fora do RH não entra nos percentuais, mas é contado', () => {
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: 'Pessoa Que Saiu Da Ufra' }),
  ], RH, []);

  assert.strictEqual(r.acoes, 2);
  assert.strictEqual(r.coordenadores, 2);   // duas pessoas coordenaram
  assert.strictEqual(r.identificados, 1);   // só uma casou com o RH
  assert.strictEqual(r.acoesIdentificadas, 1);
  assert.deepStrictEqual(r.sexo.pessoas, { F: 1, M: 0 });
});

test('gênero aberto por modalidade e por campus', () => {
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza',  tipo: 'CURSO',   campus: 'Belém' }),
    A({ coord: 'Bruno Lima', tipo: 'CURSO',   campus: 'Belém' }),
    A({ coord: 'Ana Souza',  tipo: 'PRODUTO', campus: 'Capanema' }),
    A({ coord: 'Carla Dias', tipo: 'EVENTO',  campus: 'Capanema' }),
  ], RH, []);

  assert.deepStrictEqual(r.porTipo.CURSO,   { F: 1, M: 1 });
  assert.deepStrictEqual(r.porTipo.PRODUTO, { F: 1, M: 0 });
  assert.deepStrictEqual(r.porTipo.EVENTO,  { F: 1, M: 0 });
  assert.deepStrictEqual(r.porCampus['Belém'],    { F: 1, M: 1 });
  assert.deepStrictEqual(r.porCampus['Capanema'], { F: 2, M: 0 });
});

test('ação sem coordenador não quebra e não conta', () => {
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: '' }),
    A({ coord: null }),
  ], RH, []);

  assert.strictEqual(r.acoes, 3);
  assert.strictEqual(r.coordenadores, 1);
  assert.strictEqual(r.acoesIdentificadas, 1);
});

test('cor/raça: conta pessoas, e negras = pretas + pardas', () => {
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: 'Ana Souza' }),    // mesma pessoa, conta 1 vez
    A({ coord: 'Bruno Lima' }),
    A({ coord: 'Carla Dias' }),
  ], RH, []);

  assert.strictEqual(r.raca['Parda'], 1);
  assert.strictEqual(r.raca['Branca'], 1);
  assert.strictEqual(r.raca['Preta'], 1);
  assert.strictEqual(r.negras, 2);            // Parda + Preta
  assert.deepStrictEqual(r.vinculo, { Docente: 2, TAE: 1 });
});

test('cor/raça: total do ano mostra até categoria com 1 pessoa', () => {
  // A supressão apagaria justamente a minoria que a página quer tornar visível.
  const rh = {
    'ANA SOUZA':  { sexo: 'F', raca: 'Parda',    vinculo: 'Docente' },
    'IARA TEMBE': { sexo: 'F', raca: 'Indígena', vinculo: 'Docente' },
  };
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: 'Iara Tembe' }),
  ], rh, []);

  assert.strictEqual(r.raca['Indígena'], 1);
});

// Monta um ano de coordenação a partir de uma lista [nome, raça, vínculo].
// ATENÇÃO: nomes SEM dígito. normalizarNome descarta números (nome de pessoa não
// tem), então "Pardo 1" e "Pardo 2" virariam a mesma chave e o cruzamento falharia.
function anoCom(pessoas) {
  const rh = {};
  const acoes = [];
  pessoas.forEach(([nome, raca, vinculo]) => {
    rh[normalizarNome(nome)] = { sexo: 'F', raca, vinculo };
    acoes.push(A({ coord: nome }));
  });
  return cruzarCoordenacao(acoes, rh, []);
}
const DOCENTES_PARDAS = ['Ana Alfa', 'Bia Beta', 'Cris Gama', 'Duda Delta', 'Eva Lambda', 'Fabi Sigma']
  .map((nome) => [nome, 'Parda', 'Docente']);

test('cor/raça por vínculo: publica só n e negras, sem repartição por categoria', () => {
  const r = anoCom([
    ...DOCENTES_PARDAS,
    ['Iara Tembe', 'Indígena', 'Docente'],
    ['Gil Ramos', 'Não informado', 'Docente'],
    ['Hugo Neves', 'Não informado', 'Docente'],
  ]);

  // no TOTAL do ano, Indígena continua visível (decisão registrada)
  assert.strictEqual(r.raca['Indígena'], 1);
  const d = r.racaPorVinculo.Docente;
  assert.strictEqual(d.n, 9);
  assert.strictEqual(d.negras, 6);
  // a repartição por categoria dentro do vínculo não é publicada: era ela que
  // permitia recompor, por subtração, a categoria escondida
  assert.deepStrictEqual(Object.keys(d).sort(), ['n', 'negras']);
});

test('cor/raça por vínculo: não dá para recompor a categoria pequena por subtração', () => {
  // Um vínculo com muitas pessoas de uma categoria e poucas de outra. Publicar o
  // total de negras ao lado de uma das partes devolveria a outra por subtração;
  // por isso nenhuma categoria aparece no recorte por vínculo.
  const tecnicas = ['Lia Prado', 'Mara Reis', 'Nina Rocha', 'Olga Pires', 'Rita Sales', 'Sara Viana']
    .map((nome) => [nome, 'Parda', 'TAE']);
  const r = anoCom([...DOCENTES_PARDAS, ...tecnicas, ['Zeca Moura', 'Preta', 'TAE'], ['Tania Melo', 'Preta', 'TAE']]);

  const t = r.racaPorVinculo.TAE;
  assert.strictEqual(t.negras, 8);
  const publicado = JSON.stringify(r.racaPorVinculo);
  assert.ok(!/Parda|Preta|fatias|Outras/.test(publicado), 'nenhuma categoria aparece no recorte por vínculo');
});

test('cor/raça por vínculo: menos de 5 negras num vínculo protege os dois', () => {
  // 3 técnicas negras. Publicar "3" exporia um grupo pequeno; esconder só o dos
  // técnicos e manter o dos docentes devolveria o número, porque o total do ano
  // é público (total − docentes = técnicos).
  const r = anoCom([
    ...DOCENTES_PARDAS,
    ['Lia Prado', 'Parda', 'TAE'], ['Mara Reis', 'Preta', 'TAE'], ['Nina Rocha', 'Parda', 'TAE'],
    ['Olga Pires', 'Branca', 'TAE'],
  ]);

  assert.strictEqual(r.racaPorVinculo.TAE.negras, null);
  assert.strictEqual(r.racaPorVinculo.TAE.protegido, true);
  assert.strictEqual(r.racaPorVinculo.Docente.negras, null);
  assert.strictEqual(r.racaPorVinculo.Docente.protegido, true);
  // o tamanho do grupo continua público, e o total de negras do ano também
  assert.strictEqual(r.racaPorVinculo.TAE.n, 4);
  assert.strictEqual(r.negras, 9);
});

test('cor/raça por vínculo: zero negras não é grupo pequeno, pode sair', () => {
  const r = anoCom([...DOCENTES_PARDAS, ['Olga Pires', 'Branca', 'TAE']]);
  assert.strictEqual(r.racaPorVinculo.TAE.negras, 0);
  assert.strictEqual(r.racaPorVinculo.Docente.negras, 6);
});

// Legenda de públicos no formato do dados.json
const LEG = [
  { nome: 'Comunidade em Geral', eixo: 'Social' },
  { nome: 'Mulheres', eixo: 'Social' },
  { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' },
];

test('declarado: ODS 5, público Mulheres e as que têm os dois sinais', () => {
  const r = cruzarCoordenacao([
    A({ ods: ['5 - Igualdade de Gênero'], pubs: [1] }),        // os dois
    A({ ods: ['5 - Igualdade de Gênero'], pubs: [0] }),        // só ODS 5
    A({ ods: ['4 - Educação de Qualidade'], pubs: [1] }),      // só público
    A({ ods: ['15 - Vida Terrestre'], pubs: [0] }),            // nenhum
  ], RH, LEG);

  assert.strictEqual(r.declarado.ods5, 2);
  assert.strictEqual(r.declarado.publicoMulheres, 2);
  assert.strictEqual(r.declarado.ambos, 1);
});

test('declarado: ODS 15 não é confundido com ODS 5', () => {
  // O prefixo tem de ser "5 " e não apenas começar com 5.
  const r = cruzarCoordenacao([
    A({ ods: ['15 - Vida Terrestre'] }),
    A({ ods: ['5 - Igualdade de Gênero'] }),
  ], RH, LEG);

  assert.strictEqual(r.declarado.ods5, 1);
});

test('declarado conta TODAS as ações, mesmo sem coordenador identificado', () => {
  // O ODS é atributo da ação, não de quem a coordena.
  const r = cruzarCoordenacao([
    A({ coord: 'Pessoa Que Saiu Da Ufra', ods: ['5 - Igualdade de Gênero'] }),
  ], RH, LEG);

  assert.strictEqual(r.identificados, 0);
  assert.strictEqual(r.declarado.ods5, 1);
});

test('PRIVACIDADE: nenhum nome de pessoa sobrevive no resultado', () => {
  // Este teste é a rede de segurança da página. O dados.json publicado já traz o
  // nome do coordenador; se a saída daqui carregasse nome junto com cor/raça,
  // bastaria juntar as duas colunas para expor a raça de um servidor.
  const r = cruzarCoordenacao([
    A({ coord: 'Ana Souza' }),
    A({ coord: 'Bruno Lima' }),
    A({ coord: 'Carla Dias' }),
  ], RH, LEG);

  const json = JSON.stringify(r);
  ['ANA', 'SOUZA', 'BRUNO', 'LIMA', 'CARLA', 'DIAS'].forEach((pedaco) => {
    assert.ok(!json.toUpperCase().includes(pedaco),
      `o resultado vazou "${pedaco}" — a saída tem de ser só contagem`);
  });
});
