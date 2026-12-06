// Cálculo do feed (site/observatorio/feed.js).

const test = require('node:test');
const assert = require('node:assert');
const {
  ABAS, abaDaAcao, separarAbas, rotuloDeData, rotuloDePrazo, situacaoNoTempo,
  escolherCapa, slugDoCampus, ehInstitucional, FAMILIAS_INSTITUCIONAIS, USAR_FOTO_DE_CAMPUS,
  movimentoDaCapa, MOVIMENTOS, iniciais, nomeCurto, linkDoSigaa,
  filtrar, diasEntre, semente,
} = require('../site/observatorio/feed');

const HOJE = '2026-12-03';
const acao = (extra) => ({ sid: '5831', tit: 'Teste', ...extra });

test('a aba responde, nesta ordem: posso entrar? está acontecendo? já foi?', () => {
  // Inscrição aberta ganha de tudo, mesmo que a ação só aconteça em março.
  assert.strictEqual(abaDaAcao(acao({ inscAte: '2026-12-20', ini: '2027-03-01' }), HOJE), 'abertas');
  assert.strictEqual(abaDaAcao(acao({ inscAte: '2026-12-03' }), HOJE), 'abertas', 'o prazo de hoje ainda está aberto');
  // Prazo vencido, mas a ação é hoje: está em cartaz.
  assert.strictEqual(abaDaAcao(acao({ inscAte: '2026-11-30', ini: HOJE, fim: HOJE }), HOJE), 'cartaz');
  assert.strictEqual(abaDaAcao(acao({ ini: '2026-12-10', fim: '2026-12-12' }), HOJE), 'cartaz');
  assert.strictEqual(abaDaAcao(acao({ ini: '2026-10-01', fim: '2026-11-30' }), HOJE), 'passou');
  // O que não se sabe não vira passado por omissão.
  assert.strictEqual(abaDaAcao(acao({ ini: null, fim: null }), HOJE), 'cartaz');
});

test('data é texto, nunca relógio', () => {
  // Em Belém, new Date('2026-12-01') cai em 30/11 às 21h. Se alguém trocar a
  // comparação de texto por Date, este teste cai.
  assert.strictEqual(diasEntre('2026-12-01', '2026-12-04'), 3);
  assert.strictEqual(diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.strictEqual(diasEntre('2026-02-28', '2026-03-01'), 1, '2026 não é bissexto');
  assert.strictEqual(diasEntre('mês que vem', '2026-12-04'), null);
});

test('cada aba vem na ordem que a tela precisa', () => {
  const lista = [
    acao({ sid: 'A', inscAte: '2026-12-20' }),
    acao({ sid: 'B', inscAte: '2026-12-10' }),
    acao({ sid: 'C', ini: '2026-12-20', fim: '2026-12-21' }),
    acao({ sid: 'D', ini: '2026-12-05', fim: '2026-12-06' }),
    acao({ sid: 'E', ini: null, fim: null }),
    acao({ sid: 'F', ini: '2026-09-01', fim: '2026-09-02' }),
    acao({ sid: 'G', ini: '2026-11-20', fim: '2026-11-21' }),
  ];
  const abas = separarAbas(lista, HOJE);
  assert.deepStrictEqual(abas.abertas.map((a) => a.sid), ['B', 'A'], 'prazo que vence antes primeiro');
  assert.deepStrictEqual(abas.cartaz.map((a) => a.sid), ['D', 'C', 'E'], 'quem começa antes primeiro, sem data por último');
  assert.deepStrictEqual(abas.passou.map((a) => a.sid), ['G', 'F'], 'mais recente primeiro');
  assert.deepStrictEqual(ABAS.map(([k]) => k), ['abertas', 'cartaz', 'passou']);
});

test('rótulo de data cobre um dia, um mês e a virada de ano', () => {
  assert.strictEqual(rotuloDeData('2026-12-04', '2026-12-04'), '4 de dezembro de 2026');
  assert.strictEqual(rotuloDeData('2023-08-17', '2023-08-21'), '17 a 21 de agosto de 2023');
  assert.strictEqual(rotuloDeData('2025-11-28', '2025-12-02'), '28 de novembro a 2 de dezembro de 2025');
  assert.strictEqual(rotuloDeData('2025-12-30', '2026-01-05'), '30 de dezembro de 2025 a 5 de janeiro de 2026');
  assert.strictEqual(rotuloDeData(null, null), null);
});

test('o prazo avisa quando está em cima da hora', () => {
  assert.strictEqual(rotuloDePrazo('2026-12-03', HOJE).urgencia, 'Inscrições encerram hoje');
  assert.strictEqual(rotuloDePrazo('2026-12-04', HOJE).urgencia, 'Inscrições encerram amanhã');
  assert.strictEqual(rotuloDePrazo('2026-12-06', HOJE).urgencia, 'Inscrições encerram em 3 dias');
  assert.strictEqual(rotuloDePrazo('2026-12-30', HOJE).urgencia, null);
  assert.strictEqual(rotuloDePrazo('2026-12-30', HOJE).data, '30 de dezembro');
});

test('o selo diz onde a ação está no tempo', () => {
  assert.strictEqual(situacaoNoTempo({ ini: HOJE, fim: HOJE }, HOJE), 'acontecendo agora');
  assert.strictEqual(situacaoNoTempo({ ini: '2026-12-01', fim: '2026-12-10' }, HOJE), 'acontecendo agora');
  assert.strictEqual(situacaoNoTempo({ ini: '2026-12-04', fim: '2026-12-05' }, HOJE), 'começa amanhã');
  assert.strictEqual(situacaoNoTempo({ ini: '2026-12-08', fim: '2026-12-09' }, HOJE), 'começa em 5 dias');
  assert.strictEqual(situacaoNoTempo({ ini: '2027-02-01', fim: '2027-02-02' }, HOJE), 'vai acontecer');
  assert.strictEqual(situacaoNoTempo({ ini: '2026-10-01', fim: '2026-10-02' }, HOJE), 'já aconteceu');
  assert.strictEqual(situacaoNoTempo({ ini: null, fim: null }, HOJE), null);
});

test('a capa segue a ordem de preferência', () => {
  const indice = { familias: { 'caes-gatos': ['caes-gatos-1.webp', 'caes-gatos-2.webp'] } };
  assert.strictEqual(escolherCapa(acao({ foto: 'real.jpg', fam: 'caes-gatos' }), indice).tipo, 'foto');
  assert.strictEqual(escolherCapa(acao({ fam: 'caes-gatos' }), indice).tipo, 'imagem');
  assert.strictEqual(escolherCapa(acao({ fam: 'turismo-patrimonio' }), indice).tipo, 'desenho');
  assert.strictEqual(escolherCapa(acao({ fam: null }), null).tipo, 'desenho');
});

test('numa feira, a capa é a feira — o formato passa na frente do assunto', () => {
  // 04/12/2026. "FEIRA DE CIÊNCIA E EXTENSÃO - Entomologia" mostrava uma lupa
  // sobre uma folha: capa de entomologia, perfeita no lugar dela, mas que não
  // diz a ninguém que ali tem uma feira. O formato da ação vem na frente.
  const indice = {
    familias: { 'pragas-doencas-plantas': ['pragas-doencas-plantas-1.webp'] },
    formatos: { feira: ['feira-1.webp', 'feira-2.webp'], oficina: ['oficina-1.webp'] },
  };
  const feira = escolherCapa(acao({ fam: 'pragas-doencas-plantas', fo: 'feira' }), indice);
  assert.strictEqual(feira.tipo, 'imagem');
  assert.match(feira.arquivo, /^feira-/);
  assert.strictEqual(feira.selo, 'imagem ilustrativa · IA');

  // Sem formato, o assunto continua mandando: são 419 ações das 579.
  assert.strictEqual(
    escolherCapa(acao({ fam: 'pragas-doencas-plantas', fo: null }), indice).arquivo,
    'pragas-doencas-plantas-1.webp',
  );

  // Feira sem assunto reconhecível — nove delas — deixava de ter capa; agora
  // tem, porque a gaveta do formato não depende da família.
  assert.match(escolherCapa(acao({ fam: null, fo: 'feira' }), indice).arquivo, /^feira-/);

  // Gaveta de formato vazia cai no assunto, e não no vazio.
  const semGaveta = { familias: indice.familias, formatos: {} };
  assert.strictEqual(
    escolherCapa(acao({ fam: 'pragas-doencas-plantas', fo: 'feira' }), semGaveta).arquivo,
    'pragas-doencas-plantas-1.webp',
  );
  assert.strictEqual(escolherCapa(acao({ fam: null, fo: 'oficina' }), semGaveta).tipo, 'desenho');

  // E a foto de verdade, quando houver, ganha de todas.
  assert.strictEqual(escolherCapa(acao({ foto: 'real.jpg', fo: 'feira' }), indice).tipo, 'foto');
});

test('dentro da gaveta do formato, assunto casa com assunto', () => {
  // Seis oficinas para 46 ações: quando uma delas nasceu do mesmo assunto, é
  // ela que vai. A oficina de tinta do solo ilustrando uma oficina de solos é
  // melhor do que a mesma imagem caindo numa oficina de currículo Lattes.
  const indice = {
    familias: {},
    formatos: { oficina: ['oficina-1.webp', 'oficina-2.webp', 'oficina-3.webp'] },
    assuntoDaCapa: { 'oficina-1.webp': 'clinica-veterinaria', 'oficina-2.webp': 'solos-fertilidade' },
  };
  assert.strictEqual(
    escolherCapa(acao({ fam: 'solos-fertilidade', fo: 'oficina' }), indice).arquivo,
    'oficina-2.webp',
  );
  // Assunto sem capa própria sorteia entre todas, como antes.
  const outra = escolherCapa(acao({ fam: 'idiomas', fo: 'oficina' }), indice).arquivo;
  assert.ok(indice.formatos.oficina.includes(outra));
  // E sem o mapa (banco.json perdido) nada quebra: volta a sortear.
  const semMapa = { familias: {}, formatos: indice.formatos };
  assert.ok(indice.formatos.oficina.includes(
    escolherCapa(acao({ fam: 'solos-fertilidade', fo: 'oficina' }), semMapa).arquivo,
  ));
});

test('o nome do campus vira nome de arquivo sem acento nem espaço', () => {
  assert.strictEqual(slugDoCampus('Capitão Poço'), 'capitao-poco');
  assert.strictEqual(slugDoCampus('Tomé-Açu'), 'tome-acu');
  assert.strictEqual(slugDoCampus('Belém'), 'belem');
  assert.strictEqual(slugDoCampus(null), '');
});

test('institucional é exceção: só o que fala da própria universidade', () => {
  assert.ok(ehInstitucional({ fam: 'vida-universitaria', tit: 'XIV Aniversário da UFRA' }));
  // A família errou o alvo, mas o título salva: isto é semana de calouro.
  assert.ok(ehInstitucional({ fam: 'enfermagem', tit: 'SEMANA DE BOAS VINDAS AOS CALOUROS DE ENFERMAGEM' }));

  // O que o Celso cortou em 04/12/2026: evento acadêmico NÃO é institucional.
  assert.ok(!ehInstitucional({ fam: 'eventos-academicos', tit: 'Workshop em Preparação de Amostras para Análises Proteômicas' }));
  assert.ok(!ehInstitucional({ fam: 'ensino-superior', tit: 'Revisão Preparatória para o ENADE 2026' }));
  // Aula inaugural de um curso qualquer também não.
  assert.ok(!ehInstitucional({ fam: 'educacao-inclusiva', tit: 'Aula inaugural do Curso de Educação Bilíngue de Surdos' }));
  assert.ok(!ehInstitucional(null));
});

test('com a chave desligada, nenhum cartão usa foto de campus', () => {
  // A chave USAR_FOTO_DE_CAMPUS está em false desde 04/12/2026: as fotos dos
  // campi ficam guardadas, e o cartão cai para a imagem da família. Este teste
  // vale dos dois lados — se alguém religar a chave, ele cobra o outro
  // comportamento em vez de quebrar.
  const indice = {
    familias: { 'vida-universitaria': ['vida-universitaria-1.webp'] },
    campi: { capanema: ['capanema-1.webp'], belem: ['belem-1.webp'] },
  };
  const capa = escolherCapa(acao({ fam: 'vida-universitaria', campus: 'Capanema' }), indice);

  if (USAR_FOTO_DE_CAMPUS) {
    assert.strictEqual(capa.tipo, 'campus');
    assert.strictEqual(capa.arquivo, 'campus/capanema-1.webp');
    assert.strictEqual(capa.selo, 'Campus Capanema');
  } else {
    assert.strictEqual(capa.tipo, 'imagem');
    assert.strictEqual(capa.selo, 'imagem ilustrativa · IA');
  }

  // Institucional num campus sem imagem nenhuma: sobra a capa desenhada.
  assert.strictEqual(
    escolherCapa(acao({ fam: 'turismo-patrimonio', campus: 'Capitão Poço' }), indice).tipo,
    'desenho',
  );

  // Foto real da própria ação continua ganhando de tudo.
  assert.strictEqual(
    escolherCapa(acao({ foto: 'real.jpg', fam: 'vida-universitaria', campus: 'Belém' }), indice).tipo,
    'foto',
  );

  // A lista institucional não pode ficar vazia por um descuido de edição.
  assert.ok(FAMILIAS_INSTITUCIONAIS.length >= 1);
});

test('o selo diz IA só quando a imagem é de IA', () => {
  const indice = {
    familias: { 'caes-gatos': ['caes-gatos-1.webp'] },
    campi: { belem: ['belem-1.webp'] },
  };
  assert.strictEqual(escolherCapa(acao({ fam: 'caes-gatos' }), indice).selo, 'imagem ilustrativa · IA');
  // Com a chave desligada não existe mais selo de campus em cartão nenhum.
  assert.strictEqual(
    escolherCapa(acao({ fam: 'vida-universitaria', campus: 'Belém' }), indice).selo,
    USAR_FOTO_DE_CAMPUS ? 'Campus Belém' : 'capa desenhada',
  );
  assert.strictEqual(escolherCapa(acao({ foto: 'real.jpg' }), indice).selo, null);
});

test('a mesma ação mostra sempre a mesma capa', () => {
  const indice = { familias: { f: ['a.webp', 'b.webp', 'c.webp'] } };
  const uma = acao({ sid: '5831', fam: 'f' });
  const escolha = escolherCapa(uma, indice).arquivo;
  for (let i = 0; i < 20; i++) assert.strictEqual(escolherCapa(uma, indice).arquivo, escolha);
  assert.strictEqual(semente('5831'), semente('5831'));
  assert.notStrictEqual(semente('5831'), semente('5832'));
});

test('nome de gente sai legível do caixa-alta do SIGAA', () => {
  assert.strictEqual(nomeCurto('GILSON SERGIO BASTOS DE MATOS'), 'Gilson Matos');
  assert.strictEqual(iniciais('GILSON SERGIO BASTOS DE MATOS'), 'GM');
  assert.strictEqual(iniciais('Madonna'), 'MA');
  assert.strictEqual(iniciais(''), '?');
  assert.strictEqual(nomeCurto(null), '');
});

test('sem id do SIGAA não há link inventado', () => {
  assert.strictEqual(linkDoSigaa(null), null);
  assert.match(linkDoSigaa('5831'), /visualizacaoAcaoExtensao\/5831$/);
});

test('o filtro combina campus, tipo e busca', () => {
  const lista = [
    acao({ sid: 'A', tit: 'Manejo de solo', campus: 'Belém', tipo: 'CURSO' }),
    acao({ sid: 'B', tit: 'Feira do livro', campus: 'Capanema', tipo: 'EVENTO' }),
    acao({ sid: 'C', tit: 'Solos na prática', campus: 'Belém', tipo: 'EVENTO' }),
  ];
  assert.deepStrictEqual(filtrar(lista, { campus: 'Belém' }).map((a) => a.sid), ['A', 'C']);
  assert.deepStrictEqual(filtrar(lista, { tipo: 'EVENTO' }).map((a) => a.sid), ['B', 'C']);
  assert.deepStrictEqual(filtrar(lista, { busca: 'SOLO' }).map((a) => a.sid), ['A', 'C'], 'busca ignora maiúscula');
  assert.deepStrictEqual(filtrar(lista, { campus: 'todos', tipo: 'todos', busca: '' }).length, 3);
});

test('o movimento da capa é sempre o mesmo para a mesma ação', () => {
  // Se mudasse a cada rolada, a capa daria um salto toda vez que o cartão
  // voltasse à tela.
  const uma = { sid: '5871' };
  const escolha = movimentoDaCapa(uma);
  for (let i = 0; i < 20; i++) assert.strictEqual(movimentoDaCapa(uma), escolha);
  assert.ok(MOVIMENTOS.includes(escolha));
});

test('ações vizinhas não se mexem todas do mesmo jeito', () => {
  // Dez cartões seguidos crescendo igual viram tique nervoso, não vida.
  const vistos = new Set();
  for (let i = 5800; i < 5840; i++) vistos.add(movimentoDaCapa({ sid: String(i) }));
  assert.strictEqual(vistos.size, MOVIMENTOS.length, 'os quatro movimentos aparecem');
});

test('ação sem código ainda ganha um movimento válido', () => {
  // Nunca pode devolver undefined: isso viraria class="card undefined" no HTML.
  for (const vazia of [{}, { sid: null }, null, undefined]) {
    assert.ok(MOVIMENTOS.includes(movimentoDaCapa(vazia)), 'movimento válido mesmo sem código');
  }
});

test('o código serve de chave quando não há sid', () => {
  assert.strictEqual(movimentoDaCapa({ cod: 'EV123-2026' }), movimentoDaCapa({ cod: 'EV123-2026' }));
});

test('compartilhar manda o CARTÃO, e não a ficha do SIGAA', () => {
  // 04/12/2026: o botão Compartilhar mandava o link do SIGAA. O Celso pediu
  // que mandasse o cartão que está na tela — quem recebe cai no feed, nessa
  // ação, e segue deslizando. A página do feed não tem teste de unidade (o
  // código vive dentro do HTML), então o que se confere aqui é a ligação.
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'observatorio', 'feed.html'), 'utf8');

  const bloco = html.split(".closest('.compartilhar')")[1];
  assert.ok(bloco, 'o botão Compartilhar sumiu do feed.html');
  const handler = bloco.slice(0, 700);
  assert.match(handler, /enderecoDoCartao\(acao\.sid\)/, 'compartilha o endereço do cartão');
  assert.ok(!/linkDoSigaa/.test(handler), 'e não o link do SIGAA');

  // O endereço que SAI daqui é a página própria da ação (a/5845.html), e não
  // feed.html?acao=5845: só assim o WhatsApp mostra foto e título na prévia,
  // porque o robô dele lê o arquivo e o pedaço depois do "?" não chega lá.
  const builder = html.split('function enderecoDoCartao(sid)')[1].slice(0, 300);
  assert.match(builder, /'a\/' \+ encodeURIComponent\(sid\) \+ '\.html'/, 'manda a página da ação');
  assert.ok(!/\?acao='/.test(builder), 'e não mais o endereço com ?acao=');

  // Mas a porta de entrada por ?acao= continua de pé: é por ela que a página
  // da ação devolve a pessoa ao cartão certo.
  assert.match(html, /URLSearchParams\(location\.search\)\.get\('acao'\)/, 'e a página lê esse parâmetro');
  assert.match(html, /estado\.lista\.slice\(ondeEsta\)/, 'e a fila começa no cartão pedido');
});

test('a capa feita para a ação vence o banco, e só perde para a foto real', () => {
  // 06/12/2026, auditoria de fotografia: a imagem que conta a história do
  // título ("Do Mel ao Lucro" com mel e planilha) vale mais que a imagem
  // genérica da família ou da feira. Foto real do SIGAA continua na frente.
  const indice = {
    familias: { 'caes-gatos': ['caes-gatos-1.webp'] },
    formatos: { feira: ['feira-1.webp'] },
    porAcao: { 5831: 'acao/5831.webp' },
  };
  const propria = escolherCapa(acao({ fam: 'caes-gatos', fo: 'feira' }), indice);
  assert.deepStrictEqual(propria, { tipo: 'imagem', arquivo: 'acao/5831.webp', selo: 'imagem ilustrativa · IA' });
  assert.strictEqual(escolherCapa(acao({ foto: 'real.jpg', fam: 'caes-gatos' }), indice).tipo, 'foto');
  // Ação sem capa própria segue o caminho de sempre.
  assert.strictEqual(escolherCapa({ sid: '9999', tit: 'x', fam: 'caes-gatos' }, indice).arquivo, 'caes-gatos-1.webp');
});
