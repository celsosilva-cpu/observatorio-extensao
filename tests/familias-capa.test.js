// Guarda do classificador de capas (src/historico/familias-capa.js).
//
// Quase todo caso aqui é um erro que ACONTECEU de verdade em 03/12/2026, na
// primeira medição sobre as 2.333 ações. São armadilhas de palavra dentro de
// palavra: o padrão certo para o assunto errado. Se alguém tirar os espaços de
// " racao " de novo, este arquivo acusa.

const test = require('node:test');
const assert = require('node:assert');
const { familiaDoTitulo, rotuloDaFamilia, FAMILIAS } = require('../src/historico/familias-capa');

test('palavra dentro de palavra não decide a família', () => {
  // "duRAÇÃO" fazia um curso de gênero virar ração de boi (159 ações erradas).
  assert.notStrictEqual(
    familiaDoTitulo('II Curso de Curta Duração em Gênero, Raça, Diversidade'),
    'nutricao-animal',
  );
  // "bioMASSA" não é panificação.
  assert.notStrictEqual(familiaDoTitulo('Aproveitamento de biomassa florestal'), 'panificacao');
  // "CONSERVAção" do solo não é conserva de alimento.
  assert.notStrictEqual(familiaDoTitulo('Conservação do solo em áreas declivosas'), 'tecnologia-alimentos');
  // "MUDAnças climáticas" não é produção de mudas.
  assert.strictEqual(familiaDoTitulo('Mudanças climáticas na Amazônia'), 'mudancas-climaticas');
  // "apiCULTURA" não é cultura e arte.
  assert.strictEqual(familiaDoTitulo('I Workshop de Apicultura'), 'apicultura');
});

test('acerta o assunto quando o título é claro', () => {
  assert.strictEqual(familiaDoTitulo('Produção de Mudas de Açaizeiro'), 'sementes-mudas');
  assert.strictEqual(familiaDoTitulo('Cirurgia de Castração Minimamente Invasiva em Cadelas'), 'caes-gatos');
  assert.strictEqual(familiaDoTitulo('IMPOSTO DE RENDA 2024 NA PRÁTICA'), 'contabilidade-financas');
  assert.strictEqual(familiaDoTitulo('Setembro amarelo: fatores de risco e proteção'), 'saude-mental');
  assert.strictEqual(familiaDoTitulo('Noções Básicas para Levantamentos Geodésicos'), 'geoprocessamento');
});

test('o assunto vence a peneira fina dos eventos', () => {
  // O título tem "Seminário", mas o assunto é surdez: inclusiva, não
  // eventos-academicos nem formação docente.
  assert.strictEqual(
    familiaDoTitulo('III Seminário de Educação de Surdos: perspectivas pedagógicas'),
    'educacao-inclusiva',
  );
  // Tem "Encontro", mas é economia solidária.
  assert.strictEqual(
    familiaDoTitulo('Encontro de Economia Solidária e Desenvolvimento Local'),
    'cooperativismo',
  );
});

test('título sem assunto reconhecível devolve null', () => {
  assert.strictEqual(familiaDoTitulo('III ExpoISPA'), null);
  assert.strictEqual(familiaDoTitulo(''), null);
  assert.strictEqual(familiaDoTitulo(null), null);
});

test('cada família tem slug único e rótulo', () => {
  const slugs = FAMILIAS.map((f) => f[0]);
  assert.strictEqual(new Set(slugs).size, slugs.length, 'slug repetido');
  for (const [slug, rotulo] of FAMILIAS) {
    assert.match(slug, /^[a-z0-9-]+$/, `slug inválido: ${slug}`);
    assert.ok(rotulo && rotulo.length > 2, `rótulo vazio em ${slug}`);
    assert.strictEqual(rotuloDaFamilia(slug), rotulo);
  }
});

test('a peneira fina fica por último', () => {
  const slugs = FAMILIAS.map((f) => f[0]);
  assert.strictEqual(slugs[slugs.length - 1], 'eventos-academicos');
  assert.strictEqual(slugs[slugs.length - 2], 'vida-universitaria');
});

test('o nome do grupo não decide o assunto: GERFAM não é agricultura familiar', () => {
  // 04/12/2026: um sítio ilustrava uma palestra sobre escolha de periódicos.
  // A sigla do grupo estava na regra — e o GERFAM, olhando os títulos dele na
  // base, nem é de agricultura familiar: é de ruminantes.
  assert.strictEqual(
    familiaDoTitulo('IX CICLO DE PALESTRAS DO GERFAM: MÉTRICAS DE QUALIDADE E ESTRATÉGIAS DE ESCOLHA DE PERIÓDICOS PARA PUBLICAÇÃO DO ARTIGO CIENTÍFICO'),
    'metodologia-cientifica',
  );
  // E o que é agricultura familiar de verdade continua onde estava.
  assert.strictEqual(familiaDoTitulo('III Simpósio de Agricultura Familiar'), 'agricultura-familiar');
  assert.strictEqual(
    familiaDoTitulo('Oficina para mulheres agricultoras familiares do território'),
    'agricultura-familiar',
  );
});

test('pedaço de palavra não pode pegar a palavra errada', () => {
  // "eLEITORAl" caía em literatura, como "artesanal" já caíra em arte.
  assert.strictEqual(
    familiaDoTitulo('Aspectos Introdutórios da Contabilidade Eleitoral: do Registro de Candidatura à Prestação de Contas'),
    'contabilidade-financas',
  );
  // "leitura de mercado" também não é leitura de livro.
  assert.strictEqual(
    familiaDoTitulo('Informação Contábil em Perspectiva: confiabilidade informacional e leitura de mercado'),
    'contabilidade-financas',
  );
  // Mas leitura de livro continua sendo.
  assert.strictEqual(
    familiaDoTitulo('Encontro Mensal LiterUFRA: discussão da leitura da obra O Bem Amado'),
    'literatura-sarau',
  );
});

test('três buracos de vocabulário que o feed mostrou', () => {
  // "apícolas" não é "apicultura" — e virava evento acadêmico genérico.
  assert.strictEqual(familiaDoTitulo('IV Exposição de produtos apícolas'), 'apicultura');
  // "Tecnológica de Alimentos" não é "tecnologia de alimentos".
  assert.strictEqual(
    familiaDoTitulo('Da Matéria-Prima ao Produto: Exposição Tecnológica de Alimentos'),
    'tecnologia-alimentos',
  );
  // Educação financeira é sobre dinheiro, e a capa tem de mostrar dinheiro.
  assert.strictEqual(
    familiaDoTitulo('Educação Financeira e Investimentos: introdução às modalidades de aplicação'),
    'contabilidade-financas',
  );
  // Educação segue sendo educação.
  assert.strictEqual(familiaDoTitulo('DIÁLOGOS COM A EDUCAÇÃO BÁSICA: gestão e avaliação'), 'educacao-basica');
});

// A auditoria de fotografia do feed (06/12/2026) achou estes oito na imagem
// errada. Em todos, uma palavra do título falava de QUEM (o curso da atlética,
// o público veterinário) ou de ONDE ("no ambiente de trabalho"), e não do
// assunto da ação.
test('quem organiza ou onde acontece não decide o assunto', () => {
  // A atlética é de Medicina Veterinária; a ação é um torneio.
  assert.strictEqual(
    familiaDoTitulo('III COPA BRUTAL - Associação Atlética Acadêmica Brutal de Medicina Veterinária – UFRA'),
    'esporte-jogos',
  );
  // O público é veterinário; o assunto é comunicação.
  assert.strictEqual(
    familiaDoTitulo('Treinamento: Mais que Marketing: organização, conteúdo e propósito na construção do profissional veterinário'),
    'oratoria-comunicacao',
  );
  // "ambiente corporativo" e "ambiente de trabalho" não são meio ambiente.
  assert.strictEqual(
    familiaDoTitulo('Curso Básico de Inteligência Artificial no Ambiente Corporativo'),
    'inteligencia-artificial',
  );
  assert.strictEqual(
    familiaDoTitulo('Evento em alusão à conscientização e ao combate ao assédio moral e sexual no ambiente de trabalho'),
    'direitos-humanos',
  );
  // Meio ambiente de verdade continua lá.
  assert.strictEqual(familiaDoTitulo('Semana do Meio Ambiente'), 'meio-ambiente-geral');
});

test('o objeto da ação vence a palavra genérica', () => {
  // "qualidade" mandava para administração; o assunto é ovo.
  assert.strictEqual(familiaDoTitulo('II Curso de Capacitação em Qualidade de Ovos'), 'avicultura');
  // "redação" mandava para idiomas; é escrita científica.
  assert.strictEqual(familiaDoTitulo('Oficina sobre Redação Técnico-Científica'), 'metodologia-cientifica');
  // Proteômica é laboratório, não evento genérico nem cozinha.
  assert.strictEqual(
    familiaDoTitulo('Workshop em Preparação de Amostras para Análises Proteômicas'),
    'genetica-biotecnologia',
  );
  assert.strictEqual(
    familiaDoTitulo('Abordagem metaproteômica como ferramenta para controle de qualidade do Queijo do Marajó'),
    'genetica-biotecnologia',
  );
  // Plano de marketing de um negócio é empreendedorismo.
  assert.strictEqual(
    familiaDoTitulo('Pesquisa de Mercado e Plano de Marketing para Uniformes em Alfaiataria em Paragominas – PA'),
    'empreendedorismo',
  );
});

test('palavras de esporte com outro sentido não viram esporte', () => {
  // Torneio leiteiro é concurso de produção de leite.
  assert.notStrictEqual(
    familiaDoTitulo('II Exposição do Estande da Turma de Agronomia de Abel Figueiredo no Torneio Leiteiro'),
    'esporte-jogos',
  );
  // "Copa" da árvore.
  assert.notStrictEqual(familiaDoTitulo('Oficina - Monte sua Árvore – Do solo a Copa'), 'esporte-jogos');
  // Marketing de organização não é comunicação pessoal.
  assert.notStrictEqual(
    familiaDoTitulo('Marketing Aplicado à Administração Pública e ao Agronegócio'),
    'oratoria-comunicacao',
  );
  // E os jogos de verdade continuam esporte.
  assert.strictEqual(familiaDoTitulo('InterUFRA 25/26 — Fase Final Dos campi à COP30'), 'esporte-jogos');
  assert.strictEqual(familiaDoTitulo('Torneio Esportivo Super Copa das Atléticas 2026'), 'esporte-jogos');
});
