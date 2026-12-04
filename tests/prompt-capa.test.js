// A receita das capas (src/historico/prompt-capa.js).

const test = require('node:test');
const assert = require('node:assert');
const {
  promptDaCapa, CENAS, CENAS_FORMATO, CENAS_INTERNAS, CENAS_RURAIS, CENAS_COM_AGUA,
  familiasSemCena, cenasOrfas,
} = require('../src/historico/prompt-capa');
const { FAMILIAS } = require('../src/historico/familias-capa');

test('toda família tem cena escrita, e nenhuma cena sobrou de família extinta', () => {
  // Se este teste cair, alguém acrescentou família em familias-capa.js e
  // esqueceu a cena — e essa família ficaria com capa desenhada para sempre,
  // sem ninguém perceber.
  assert.deepStrictEqual(familiasSemCena(), [], 'famílias sem cena em prompt-capa.js');
  assert.deepStrictEqual(cenasOrfas(), [], 'cenas de famílias que não existem mais');
  assert.strictEqual(Object.keys(CENAS).length, FAMILIAS.length);
});

test('o pedido junta estilo, cena e regras', () => {
  const p = promptDaCapa('solos-fertilidade', { estilo: 'foto' });
  assert.match(p, /documentary photograph/i, 'o estilo entra');
  assert.match(p, /soil/i, 'a cena entra');
  assert.match(p, /UPPER-MIDDLE BAND/, 'o enquadramento entra');
  assert.match(p, /top 15% and the bottom 40%/, 'os dois lados reservados entram');
  assert.match(p, /invented people, not portraits of anyone real/i, 'a regra do rosto entra');
  assert.match(p, /no text, letters, numbers/i, 'a regra do texto entra');
});

test('os dois estilos mudam a imagem, não o assunto nem as regras', () => {
  const foto = promptDaCapa('caes-gatos', { estilo: 'foto' });
  const ilustra = promptDaCapa('caes-gatos', { estilo: 'ilustracao' });
  assert.notStrictEqual(foto, ilustra);
  assert.match(ilustra, /flat editorial illustration/i);
  assert.match(ilustra, /faces sketched in a few strokes/i, 'figura estilizada também tem rosto');
  for (const p of [foto, ilustra]) assert.match(p, /veterinary|dog|cat/i, 'a cena é a mesma');
});

test('o padrão é fotografia, e estilo inventado não passa calado', () => {
  assert.strictEqual(promptDaCapa('apicultura'), promptDaCapa('apicultura', { estilo: 'foto' }));
  assert.throws(() => promptDaCapa('apicultura', { estilo: 'aquarela' }), /estilo desconhecido/);
});

test('família que não existe não gera pedido genérico', () => {
  // Pior que não ter capa é ter uma capa de assunto errado: se o slug não for
  // conhecido, isto para em vez de inventar uma cena.
  assert.throws(() => promptDaCapa('familia-que-nao-existe'), /sem cena escrita/);
});

test('nenhuma cena pede nome, marca ou letra', () => {
  // Rosto PODE desde 04/12/2026: o Celso tirou a trava, e quem segura a
  // honestidade é o selo "imagem ilustrativa · IA" no canto do cartão. Marca e
  // texto continuam proibidos, e por outro motivo — gerador de imagem escreve
  // errado, e marca falsa da UFRA é pior que marca nenhuma.
  const proibido = /\b(logo|brand|UFRA|text|signage|watermark)\b/i;
  for (const [slug, cena] of Object.entries(CENAS)) {
    assert.ok(!proibido.test(cena), `a cena de ${slug} pede algo que a capa não pode ter: ${cena}`);
    assert.ok(cena.length > 20, `a cena de ${slug} está curta demais para virar imagem`);
  }
  const regras = promptDaCapa('apicultura');
  assert.match(regras, /faces included/i, 'rosto pode');
  assert.match(regras, /no text, letters, numbers, signage, logos/i, 'marca e letra não');
  assert.match(regras, /Nobody poses or looks at the camera/i, 'mas ninguém posa para a foto');
});

test('o título vira dica de cena, sem o que não vira imagem', () => {
  const { limparTitulo } = require('../src/historico/prompt-capa');
  assert.strictEqual(limparTitulo('II Curso de Capacitação em Qualidade de Ovos'), 'Capacitação em Qualidade de Ovos');
  assert.strictEqual(limparTitulo('3º Encontro de Agroecologia'), 'Encontro de Agroecologia');
  assert.strictEqual(limparTitulo('MINICURSO: Primeiras horas do paciente crítico'), 'Primeiras horas do paciente crítico');
  assert.strictEqual(limparTitulo('Revisão para o ENADE 2026'), 'Revisão para o ENADE', 'ano não vira imagem');
  // O número romano só sai quando é número romano: "C" é a primeira letra de
  // muita palavra, e já comeu o "C" de "Capacitação" uma vez.
  assert.strictEqual(limparTitulo('Capacitação em Boas Práticas'), 'Boas Práticas');
  assert.strictEqual(limparTitulo('LIVE sobre saúde mental'), 'LIVE sobre saúde mental');
  assert.strictEqual(limparTitulo('Desenvolvimento Rural'), 'Desenvolvimento Rural');
  assert.strictEqual(limparTitulo(null), '');
});

test('o ano leva junto o semestre, e não deixa ponto solto', () => {
  // "2026.2" virava ".2": o ano saiu e o semestre ficou, feito gancho na parede.
  const { limparTitulo } = require('../src/historico/prompt-capa');
  assert.strictEqual(limparTitulo('Vivências em patologia clínica 2026.2'), 'Vivências em patologia clínica');
  assert.strictEqual(limparTitulo('Curso 2025/1 de Solos'), 'Solos');
  assert.strictEqual(limparTitulo('Oficina 2024 - Mel'), 'Mel');
  assert.strictEqual(limparTitulo('Seminário 2026-1'), '');
});

test('título comprido é cortado em palavra inteira', () => {
  const { limparTitulo } = require('../src/historico/prompt-capa');
  const longo = 'Primeiras horas do paciente crítico: Reconhecimento, Estabilização, Monitoramento e Encaminhamento Hospitalar';
  const limpo = limparTitulo(longo);
  assert.ok(limpo.length <= 92, 'não passa de 90 letras mais as reticências');
  assert.ok(limpo.endsWith('…'));
  assert.ok(!/\s$/.test(limpo.slice(0, -1)), 'corta em palavra inteira, sem deixar espaço solto');
});

test('com título, o pedido ganha o assunto exato e proíbe escrevê-lo', () => {
  const comTitulo = promptDaCapa('apicultura', { titulo: 'II Curso de Meliponicultura na Comunidade' });
  const sem = promptDaCapa('apicultura');
  assert.match(comTitulo, /beehive/i, 'a cena da família continua ancorando');
  assert.match(comTitulo, /Curso de Meliponicultura na Comunidade|Meliponicultura na Comunidade/);
  assert.match(comTitulo, /without ever writing it/i);
  assert.ok(!sem.includes('evoke this specific activity'), 'sem título, capa genérica da família');
});

test('cena de dentro de prédio não ganha descrição de paisagem', () => {
  // 04/12/2026: a capa de biologia molecular saía com um rio ao fundo porque o
  // pedido descrevia o campus visto de fora para TODAS as cenas, laboratório
  // incluído. Agora o lugar depende da cena.
  const dentro = promptDaCapa('genetica-biotecnologia');
  assert.match(dentro, /INDOORS/);
  assert.match(dentro, /no landscape, no horizon/);
  assert.ok(!/mown lawns, very tall mango trees/.test(dentro), 'cena interna não leva o campus visto de fora');

  const fora = promptDaCapa('vida-universitaria');
  assert.match(fora, /round-arched arcades/);
  assert.ok(!/INDOORS/.test(fora));

  // E o que acontece no sítio não se passa no campus: a capa da agricultura
  // familiar virou uma horta na frente do Prédio Central antes desta regra.
  const sitio = promptDaCapa('agricultura-familiar');
  assert.match(sitio, /small family farm in the countryside/);
  assert.match(sitio, /not the campus/);
  assert.ok(!/round-arched arcades/.test(sitio), 'cena de sítio não leva o campus');
  // Nenhuma família está em duas listas de lugar ao mesmo tempo.
  for (const slug of CENAS_RURAIS) assert.ok(!CENAS_INTERNAS.has(slug), `${slug} não pode ser sítio e interior`);
});

test('só tem água na capa quando a água é o assunto', () => {
  for (const slug of Object.keys(CENAS)) {
    const pedido = promptDaCapa(slug);
    if (CENAS_COM_AGUA.has(slug)) {
      assert.ok(!/There is NO water/.test(pedido), `${slug} tem a água como assunto e não pode ser proibida`);
    } else {
      assert.match(pedido, /There is NO water in this picture/, `${slug} precisa da proibição da água`);
    }
  }
  // O lago do campus saiu do texto do lugar: é ímã de rio.
  assert.ok(!/still lake/.test(promptDaCapa('vida-universitaria')));
});

test('as três listas de cena falam de famílias que existem', () => {
  for (const slug of [...CENAS_INTERNAS, ...CENAS_RURAIS, ...CENAS_COM_AGUA]) {
    assert.ok(CENAS[slug], `${slug} está numa lista de cena, mas não tem cena escrita`);
  }
});

test('nenhuma cena pede casa de tábua, palha ou chão de terra', () => {
  // O que o Celso chamou de "coisas ribeirinhas": a cena da agricultura
  // familiar pedia "a simple wooden house" e o gerador entregou um barraco.
  const ribeirinho = /(wooden house|shack|hut|thatch|stilt|earthen floor|dirt yard)/i;
  for (const [slug, cena] of Object.entries(CENAS)) {
    assert.ok(!ribeirinho.test(cena), `a cena de ${slug} pede construção precária: ${cena}`);
  }
});

test('o personagem muda de capa para capa, em rodízio', () => {
  // 04/12/2026: as sete primeiras feiras com rosto saíram com a MESMA
  // estudante. O Celso pediu para variar o personagem.
  const quem = (formato, variacao) => promptDaCapa('pragas-doencas-plantas', { formato, variacao })
    .split('Subject: ')[1].split(/,? EXPLAINING| — the one running/)[0];

  for (const formato of ['feira', 'oficina']) {
    const elenco = CENAS_FORMATO[formato].elenco;
    assert.ok(elenco && elenco.length >= 8, `${formato} precisa de elenco com gente de sobra`);
    assert.strictEqual(new Set(elenco).size, elenco.length, `${formato}: elenco sem repetido`);
    assert.ok(CENAS_FORMATO[formato].cena.includes('{QUEM}'), `${formato}: a cena precisa da marca {QUEM}`);

    // Capas seguidas trazem gente diferente...
    const seguidos = [1, 2, 3, 4, 5, 6, 7].map((n) => quem(formato, n));
    assert.strictEqual(new Set(seguidos).size, seguidos.length, `${formato}: sete capas, sete pessoas`);
    // ...e a marca não sobra no pedido.
    assert.ok(!promptDaCapa('x', { formato, variacao: 3 }).includes('{QUEM}'));
  }

  // É rodízio, não sorteio: a mesma capa devolve a mesma pessoa.
  assert.strictEqual(quem('feira', 3), quem('feira', 3));
  assert.strictEqual(quem('feira', 1), quem('feira', 1 + CENAS_FORMATO.feira.elenco.length));
  // Sem número, a primeira pessoa do elenco.
  assert.strictEqual(quem('feira', 0), CENAS_FORMATO.feira.elenco[0]);
});

test('nas feiras e oficinas, quem dá a cena é o formato', () => {
  // 04/12/2026: quatro cartões de feira e oficina com o assunto certo e a
  // imagem errada — mesa de estudo vazia, currículo na mesa, sala de quadro
  // vazio, lupa sobre uma folha. Nenhuma parecia o que a ação era.
  const feira = promptDaCapa('pragas-doencas-plantas', { formato: 'feira' });
  assert.match(feira, /extension fair/i, 'a cena é a feira');
  // A foto que o Celso mandou: a estudante mostrando o vidro de amostra, a
  // menina debruçada olhando, a senhora perguntando. Feira sem isso é barraca
  // vazia — e foi o que saiu enquanto rosto era proibido.
  assert.match(feira, /EXPLAINING something at an extension fair stand/, 'tem quem expõe');
  assert.match(feira, /student/i, 'e quem expõe é estudante');
  assert.match(feira, /listening and asking/, 'e tem quem olha e pergunta');
  assert.ok(!/magnifying glass/i.test(feira), 'e não a cena da família');
  assert.match(feira, /OUT IN THE TOWN/, 'feira é na praça, na escola, no ginásio — não no campus');
  assert.match(feira, /NOT a university campus/);
  assert.ok(!/its campus and its experimental farm/.test(feira), 'o padrão do Prédio Central saiu das feiras');

  const oficina = promptDaCapa('metodologia-cientifica', { formato: 'oficina' });
  assert.match(oficina, /hands-on workshop/i);
  assert.match(oficina, /INDOORS/, 'oficina é dentro de prédio');
  assert.ok(!/research notebook/i.test(oficina), 'a cena do assunto fica de fora');

  // O título continua dando a especificidade: é ele que faz a feira de
  // entomologia ter insetos no estande.
  const comTitulo = promptDaCapa(null, { formato: 'feira', titulo: 'FEIRA DE CIÊNCIA E EXTENSÃO - Entomologia' });
  assert.match(comTitulo, /Entomologia/);
  assert.match(comTitulo, /extension fair/i, 'capa de formato não precisa de família');
});

test('capa de formato nunca tem água, mesmo em família de rio', () => {
  // A proibição da água segue o FORMATO, não o assunto: uma feira de pesca
  // acontece no campus, com peixe na mesa e sem rio ao fundo.
  assert.match(promptDaCapa('pesca-artesanal', { formato: 'feira' }), /There is NO water/);
  assert.ok(!/There is NO water/.test(promptDaCapa('pesca-artesanal')), 'na capa de assunto a água é o assunto');
});

test('formato inventado para em vez de gerar cena vazia', () => {
  assert.throws(() => promptDaCapa('apicultura', { formato: 'palestra' }), /formato sem cena escrita/);
  assert.throws(() => promptDaCapa(null), /família sem cena escrita/);
});

test('a cena de cada formato cabe no cartão e não pede marca', () => {
  const proibido = /\b(logo|brand|UFRA|watermark)\b/i;
  for (const [slug, { cena, lugar }] of Object.entries(CENAS_FORMATO)) {
    assert.ok(!proibido.test(cena), `a cena de ${slug} pede algo que a capa não pode ter`);
    assert.ok(cena.length > 80, `a cena de ${slug} está curta demais para virar imagem`);
    assert.ok(!/\.$/.test(cena), `a cena de ${slug} termina em ponto e sai com ponto dobrado no pedido`);
    assert.ok(lugar, `${slug} sem lugar: a cena ficaria no vácuo`);
  }
});

test('na capa de formato, a mesa vem do título e não de uma lista fixa', () => {
  // 04/12/2026: a "2ª Feira Científica de Álgebra Linear e o Mundo da
  // Tecnologia" saiu com uma folha dentro de um vidro de laboratório. A culpa
  // não era do classificador: a própria cena da feira LISTAVA os objetos da
  // mesa (placas de Petri, mudas, bandejas de produto), e a lista vencia o
  // título, que entrava em voz baixa ("should evoke").
  const tit = '2ª Feira Científica de Álgebra Linear e o Mundo da Tecnologia';
  const feira = promptDaCapa('engenharia-geral', { formato: 'feira', titulo: tit });

  assert.match(feira, /THE SUBJECT OF THIS FAIR IS/, 'o assunto entra em voz alta');
  assert.match(feira, /Álgebra Linear e o Mundo da Tecnologia/);
  assert.match(feira, /COMES ENTIRELY FROM THE SUBJECT/, 'a mesa é do assunto');
  assert.match(feira, /Do NOT fall back on laboratory glassware/, 'e o vidro de laboratório é recusado');

  // A cena não pode voltar a listar o que a mesa carrega.
  // (Petri e muda ainda aparecem na cena, mas do lado de dentro do "não use".)
  const cena = CENAS_FORMATO.feira.cena;
  assert.ok(!/The table carries the rest of what was brought/.test(cena),
    'a cena da feira voltou a listar o que a mesa carrega');
  assert.ok(!/things on display — a jar with a specimen/.test(cena),
    'e voltou a dizer o que está na mão');
  assert.match(CENAS_FORMATO.oficina.cena, /OF THIS PARTICULAR WORKSHOP/, 'a oficina também');

  // Na capa de ASSUNTO a dica continua em voz baixa: ali a cena já é do
  // assunto certo, e o título só tempera.
  const assunto = promptDaCapa('apicultura', { titulo: tit });
  assert.match(assunto, /should evoke this specific activity/);
  assert.ok(!/THE SUBJECT OF THIS/.test(assunto));

  // Sem título, nenhuma das duas frases sobra solta no pedido.
  const semTitulo = promptDaCapa('engenharia-geral', { formato: 'feira' });
  assert.ok(!/THE SUBJECT OF THIS FAIR IS/.test(semTitulo));
});

test('a cena tem de ser coisa que acontece de verdade', () => {
  // 04/12/2026: o Celso viu uma capa com a pessoa segurando um punhado de terra
  // solta na mão aberta. "Isso não existe, não pode gerar imagem fora da
  // realidade." A regra manda tudo aparecer no recipiente em que a coisa é
  // mesmo guardada.
  const regras = promptDaCapa('solos-fertilidade');
  assert.match(regras, /really happens, handled the way it is really handled/i);
  assert.match(regras, /NOBODY holds loose soil, loose powder, loose grain/i);
  assert.match(regras, /No invented apparatus, no impossible object/i);
});

test('a equipe veste o verde da UFRA, e a folha é a única marca permitida', () => {
  // Pedido do Celso em 04/12/2026: aluno da UFRA aparece de camiseta verde com
  // a folha. A folha é a ÚNICA marca do quadro — e ela não pode vir com letra
  // nenhuma do lado, senão vira marca falsa da UFRA, que é pior que marca
  // nenhuma.
  const regras = promptDaCapa('apicultura');
  assert.match(regras, /Team shirts are UFRA green/i);
  // A folha é a da UFRA, descrita forma por forma: gerador de imagem não cola
  // arquivo, desenha. Se a descrição encolher, a folha vira folha qualquer.
  assert.match(regras, /leaf emblem on the chest of those shirts/i);
  assert.match(regras, /ONE small round hole cut clean through the leaf/i);
  assert.match(regras, /curls over to one side like a flame/i);
  // Esguia e inclinada: sem isso o gerador devolve uma gota bojuda, que foi
  // o que saiu na primeira tentativa.
  assert.match(regras, /three times as tall as it is wide/i);
  assert.match(regras, /never a round teardrop/i);
  assert.match(regras, /NO letters, NO words/i);
  assert.match(regras, /no text, letters, numbers, signage, logos/i, 'fora a folha, nada escrito');

  // Quem é ALUNO da UFRA chega de verde — não adianta a regra mandar o verde se
  // o personagem vem descrito de camisa creme. Professor, técnico e gente da
  // comunidade NÃO vestem a camiseta da equipe: eles não são a equipe.
  for (const formato of ['feira', 'oficina']) {
    for (const pessoa of CENAS_FORMATO[formato].elenco) {
      if (!/student/i.test(pessoa)) continue;
      assert.match(pessoa, /green team t-shirt/i, `${formato}: "${pessoa}" não está de verde`);
    }
  }
  const alunosFeira = CENAS_FORMATO.feira.elenco.filter((q) => /student/i.test(q));
  assert.strictEqual(alunosFeira.length, CENAS_FORMATO.feira.elenco.length, 'na feira quem expõe é aluno');
});
