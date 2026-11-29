const test = require('node:test');
const assert = require('node:assert');
const { classificarPublico } = require('../src/historico/classificador-publicos');

// Nomes das categorias devolvidas, em ordem de inserção.
const cat = (texto) => classificarPublico(texto).map((p) => p.publico);
const eixo = (texto, nome) => (classificarPublico(texto).find((p) => p.publico === nome) || {}).eixo;

// ── Ruído: campo preenchido sem informação de público ────────────────────────

test('negativas e campos vazios não geram público', () => {
  for (const t of ['', '   ', '-', 'não se aplica', 'não se aplica!', 'não há', 'não haverá.',
    'nenhum', 'não', 'n/a', 'a definir', 'diversos', 'teste', 'apenas interno',
    'equipe interna', 'sem participação', 'sem público externo', 'sem púclico externo',
    'sem público alvo externo']) {
    assert.deepStrictEqual(cat(t), [], `deveria ser ruído: "${t}"`);
  }
});

test('número solto no campo é ruído, não público', () => {
  for (const t of ['1', '100', '200', '1000', '03', '0', '150']) {
    assert.deepStrictEqual(cat(t), [], `deveria ser ruído: "${t}"`);
  }
});

test('lixo de digitação é ruído', () => {
  for (const t of ['xxxx', '00xxxx', 'ddddddd', '"1',
    '100https://sigaa.ufra.edu.br/sigaa/extensao/atividade/seleciona_atividade.jsf#']) {
    assert.deepStrictEqual(cat(t), [], `deveria ser ruído: "${t}"`);
  }
});

// ── RUS10 e RUS12: as duas categorias que viram indicador publicado ──────────

test('RUS10 — escola só entra com evidência de educação básica', () => {
  assert.ok(cat('alunos de escolas públicas de Belém').includes('Escolas e Educação Básica'));
  assert.ok(cat('professores do ensino fundamental').includes('Escolas e Educação Básica'));
  // E não entra por aproximação:
  for (const t of ['profissionais da educação e outras áreas', 'profissionais da educação',
    'profissionais da educação especial e diregentes educacionais', 'egressos do curso',
    'estudandes de outras faculdades', 'fóruns da educação']) {
    assert.ok(!cat(t).includes('Escolas e Educação Básica'), `não é escola: "${t}"`);
  }
});

test('RUS12 — surdez, TEA e Down contam como deficiência', () => {
  for (const t of ['comunidade surda', 'familiares de surdos e surdocegos',
    'surdos de Capitão Poço e dos municípios circunvizinhos',
    'pessoas surdas que sejam tutores de cães e gatos atendidos no HOVET',
    'pessoas adultas com diagnóstico de TEA e síndrome de Down;',
    'pais de pessoas com TEA']) {
    assert.ok(cat(t).includes('Pessoas com Deficiência'), `deveria ser deficiência: "${t}"`);
  }
});

test('RUS12 — "Libras" sozinho é o tema, não prova público surdo', () => {
  // Um curso de Libras para ouvintes não inclui pessoas surdas. Deixar 'libras'
  // como gatilho inflaria o RUS12 em ~16 ações sem evidência no texto.
  for (const t of ['pessoas interessadas em libras',
    'tradutores e intérpretes de Libras das diversas áreas de atuação',
    'tradutores e intérpretes do par linguístico Libras e Língua Portuguesa',
    'profissionais da educação especial e diregentes educacionais',
    'professores e discentes do curso de Letras - Libras, Letras - Português, Pedagogia']) {
    assert.ok(!cat(t).includes('Pessoas com Deficiência'), `não deveria entrar no RUS12: "${t}"`);
  }
  // Mas continuam sendo classificados — como profissionais ou professores.
  assert.ok(cat('tradutores e intérpretes de Libras das diversas áreas de atuação').length > 0);
});

test('RUS12 — "absurdo" e "teatro" NÃO são deficiência', () => {
  // 'absurdo' contém 'surdo' e 'teatro' contém 'tea': se o gatilho fosse
  // substring solta, essas duas frases inflariam o RUS12.
  for (const t of ['oficina de teatro para a comunidade',
    'público em geral interessado em teatro de rua',
    'pessoas que acham absurdo o preço dos alimentos']) {
    assert.ok(!cat(t).includes('Pessoas com Deficiência'), `não é deficiência: "${t}"`);
  }
});

test('RUS12 — idosos no plural e no feminino', () => {
  for (const t of ['pessoas idosas a partir de 60 anos', 'pessoas idosas.', 'idosos da comunidade']) {
    assert.ok(cat(t).includes('Idosos'), `deveria ser idosos: "${t}"`);
  }
});

test('vulnerabilidade social por renda entra no RUS12 (decisão de 08/11/2026)', () => {
  const { VULNERAVEIS } = require('../site/observatorio/ibeu.js');
  assert.ok(cat('pessoas em situação social vulnerável').includes('Pessoas em Situação de Vulnerabilidade Social'));
  assert.ok(cat('catadores de materiais recicláveis').includes('Pessoas em Situação de Vulnerabilidade Social'));
  // Catadores são o código 306 do CadÚnico; o critério de renda é o do próprio
  // cadastro (½ salário mínimo per capita, Decreto 11.016/2022).
  assert.ok(VULNERAVEIS.includes('Pessoas em Situação de Vulnerabilidade Social'));
});

test('a régua do RUS12 tem as nove categorias ancoradas no CadÚnico', () => {
  const { VULNERAVEIS } = require('../site/observatorio/ibeu.js');
  assert.deepStrictEqual([...VULNERAVEIS].sort(), [
    'Agricultura Familiar e Assentados',
    'Comunidades Tradicionais',
    'Idosos',
    'Pescadores e Aquicultores',
    'Pessoas com Deficiência',
    'Pessoas em Situação de Vulnerabilidade Social',
    'Povos Indígenas',
    'Quilombolas',
    'Ribeirinhos e Extrativistas',
  ]);
  // As que ficam fora de propósito — mudar isto é mudar indicador publicado.
  for (const fora of ['Mulheres', 'Crianças e Jovens', 'Produtores Rurais',
    'Profissionais e Trabalhadores', 'Escolas e Educação Básica']) {
    assert.ok(!VULNERAVEIS.includes(fora), `${fora} não pode entrar no RUS12`);
  }
});

// ── Categorias novas ────────────────────────────────────────────────────────

test('profissionais e trabalhadores do mercado', () => {
  for (const t of ['profissionais que atuam com bovinocultura de corte',
    'profissionais que atuam com o setor florestal', 'profissionais das ciências agrárias.',
    'engenheiros florestais - egressos e profissionais de áreas afins',
    'trabalhadores de fazendas', 'funcionários da Vale', 'egressos e profissionais da contabilidade',
    'profissionais atuantes no mercado de trabalho em tecnologia da informação']) {
    assert.ok(cat(t).includes('Profissionais e Trabalhadores'), `deveria ser profissionais: "${t}"`);
  }
  assert.strictEqual(eixo('profissionais das ciências agrárias', 'Profissionais e Trabalhadores'), 'Social');
});

test('egressos ficam no eixo Acadêmico', () => {
  for (const t of ['egressos do curso de Zootecnia', 'egressos da UFRA Capitão Poço',
    'formandos do curso de engenharia florestal', 'agrônomos recem formados.',
    'engenheiros de produção formados pela UFRA que se interessem pelo tema']) {
    assert.ok(cat(t).includes('Egressos'), `deveria ser egressos: "${t}"`);
  }
  assert.strictEqual(eixo('egressos do curso', 'Egressos'), 'Acadêmico');
});

test('tutores de animais (HOVET e feiras de adoção)', () => {
  for (const t of ['tutores de cães e gatos', 'tutores de pets (cães e gatos)',
    'responsáveis pelos animais atendidos', 'tutores assistidos pelo HOVET',
    'protetores de animais e abrigos de animais de Belem e regiao metropolitana',
    'responsáveis por cães e gatos do município de Belém - PA']) {
    assert.ok(cat(t).includes('Tutores de Animais'), `deveria ser tutores: "${t}"`);
  }
});

test('visitantes de parques, praias e eventos', () => {
  for (const t of ['visitantes do bosque Rodrigues Alves', 'visitantes do Mangal das Garças',
    'usuários de orlas e praias do Pará', 'visitantes do Parque Estadual do Utinga',
    'frequentadores e barraqueiros de Praia Grande, Outeiro', 'transeuntes',
    'visitantes e expositores da Agropec']) {
    assert.ok(cat(t).includes('Visitantes e Público de Eventos'), `deveria ser visitantes: "${t}"`);
  }
});

test('empresas e setor privado', () => {
  for (const t of ['lojistas', 'empresas de pequeno, médio e grande porte, seus colaboradores e gestores',
    'CEOs de empresas e de instituições públicas e privadas',
    'colaboradores, gerente e representantes comerciais do grupo VP Agro',
    'profissionais que atuam na iniciativa privada']) {
    assert.ok(cat(t).includes('Empresas e Setor Privado'), `deveria ser empresas: "${t}"`);
  }
  // 'oceano' e 'Ceará' contêm 'ceo' — não podem virar empresa.
  assert.ok(!cat('comunidade do oceano Atlântico').includes('Empresas e Setor Privado'));
});

// ── Extensões de categorias que já existiam ─────────────────────────────────

test('produtores rurais, pecuaristas e fazendas entram em Produtores Rurais', () => {
  for (const t of ['produtores', 'produtores e cidadãos da região do Vale do Acará',
    'pecuaristas', 'fazendeiros', 'produtores de leite', 'produtores familiares',
    'apicultores, meliponicultores e artesãos que desenvolvem produtos apícolas',
    'pessoas ligadas a bovinocultura de corte', 'trabalhadores rurais']) {
    assert.ok(cat(t).includes('Produtores Rurais'), `deveria ser produtores rurais: "${t}"`);
  }
  // 'produtores de conteúdo' não é produtor rural.
  assert.ok(!cat('jornalistas e produtores de conteúdo sobre meio ambiente')
    .includes('Produtores Rurais'));
});

// A separação abaixo é o que impede o RUS12 de contar pecuarista como população
// vulnerável. Só 'Agricultura Familiar e Assentados' entra no indicador; a
// categoria larga 'Produtores Rurais' fica fora.
test('agricultura familiar exige evidência explícita e entra no RUS12', () => {
  const { VULNERAVEIS } = require('../site/observatorio/ibeu.js');
  assert.ok(VULNERAVEIS.includes('Agricultura Familiar e Assentados'));
  assert.ok(!VULNERAVEIS.includes('Produtores Rurais'),
    'contar a categoria larga faria curso de bovinocultura valer como inclusão de vulneráveis');

  for (const t of ['agricultores familiares da região', 'agricultura familiar',
    'famílias assentadas da reforma agrária', 'famílias acampadas',
    'pequenos produtores', 'camponeses', 'agricultura de subsistência']) {
    assert.ok(cat(t).includes('Agricultura Familiar e Assentados'), `deveria ser agric. familiar: "${t}"`);
  }
});

test('"produtores rurais" genérico NÃO vira agricultura familiar', () => {
  // 369 das 554 ações da antiga categoria diziam só "produtores" — se isso
  // bastasse, o RUS12 de 2025 saltaria de 6,7% para 21,1% sem evidência.
  for (const t of ['produtores rurais', 'produtores', 'pecuaristas', 'fazendeiros',
    'trabalhadores de fazendas', 'profissionais que atuam com bovinocultura de corte',
    'produtores rurais da região', 'produtores de leite']) {
    assert.ok(!cat(t).includes('Agricultura Familiar e Assentados'), `não é agric. familiar: "${t}"`);
  }
});

test('agricultor familiar é também produtor rural (multi-rótulo)', () => {
  const c = cat('agricultores familiares e produtores rurais da região');
  assert.ok(c.includes('Agricultura Familiar e Assentados'));
  assert.ok(c.includes('Produtores Rurais'));
});

test('grupos cooperativos no plural entram em Cooperativas', () => {
  assert.ok(cat('grupos cooperativos da região de Carajás').includes('Cooperativas e Associações'));
  assert.ok(cat('grupos cooperativos agricolas familiares').includes('Cooperativas e Associações'));
});

test('poder público: câmara, agências ambientais e EMATER', () => {
  for (const t of ['servidores da camara legislativa municipal', 'deputados e senadores',
    'funcionários da SEMMA e ICMBIO', 'agentes ambientais do IBAMA Pará',
    'profissionais de extensão rural', 'gestores municipais locais',
    'militares atuantes em caniis das forças armadas brasileiras']) {
    assert.ok(cat(t).includes('Gestores e Poder Público'), `deveria ser poder público: "${t}"`);
  }
});

test('comunidade em geral: cidadãos, moradores, seguidores e público diversificado', () => {
  for (const t of ['público diversificado', 'público geral', 'cidadãos de Canaã dos Carajás e região',
    'moradores da região metropolitana de Belém', 'seguidores das redes sociais do LABGEFA',
    'counidade em geral que tiver acesso ao instagram', 'púlico em geral',
    'pessoas de diferentes instituições, localidades e faixa-etária',
    'quaisquer pessoas com interesse em tecnologia', 'geral']) {
    assert.ok(cat(t).includes('Comunidade em Geral'), `deveria ser comunidade em geral: "${t}"`);
  }
});

test('texto puramente acadêmico não vira Comunidade em Geral', () => {
  const c = cat('comunidade acadêmica da UFRA');
  assert.ok(c.includes('Comunidade Acadêmica'));
  assert.ok(!c.includes('Comunidade em Geral'));
});

test('multi-rótulo: um texto pode somar públicos de eixos diferentes', () => {
  const c = cat('egressos e profissionais da engenharia florestal');
  assert.ok(c.includes('Egressos'));
  assert.ok(c.includes('Profissionais e Trabalhadores'));
  assert.strictEqual(eixo('egressos e profissionais da engenharia florestal', 'Egressos'), 'Acadêmico');
  assert.strictEqual(eixo('egressos e profissionais da engenharia florestal', 'Profissionais e Trabalhadores'), 'Social');
});
