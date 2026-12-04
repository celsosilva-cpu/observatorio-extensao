// O pedido que gera a capa de cada família — a receita, versionada.
//
// POR QUE A RECEITA MORA NO REPOSITÓRIO
// As 112 capas precisam parecer uma coleção, não 112 imagens avulsas. O que faz
// elas parecerem da mesma casa é o texto do pedido, e não a imagem: mesma luz,
// mesmo enquadramento, mesma paleta. Então o pedido fica aqui, no controle de
// versão, e quem gerar de novo daqui a um ano gera igual.
//
// AS TRÊS PARTES DE UM PEDIDO
//   ESTILO  o jeito da imagem (fotografia documental ou ilustração), igual para
//           todas as famílias.
//   CENA    o que aparece — a única parte que muda de família para família.
//           Nas feiras e oficinas, quem dá a cena é o FORMATO da ação, e não a
//           família: ver CENAS_FORMATO mais abaixo.
//   REGRAS  o que vale para toda capa: enquadramento, o que não pode entrar.
//
// O ENQUADRAMENTO NÃO É GOSTO, É NECESSIDADE
// O cartão tem letra EM CIMA E EMBAIXO. No alto flutuam a busca e as abas
// ("Inscrições abertas", "Em cartaz"), e de baixo sobe o véu verde com o nome
// de quem coordena, o título, as datas e o botão. Sobra uma FAIXA NO MEIO ALTO,
// mais ou menos entre 20% e 55% da altura: é ali que o assunto tem que estar
// centrado.
//
// Dizer só "metade de cima" não bastava: as mãos da capa de solos saíram
// coladas na borda de cima e ficaram atrás da barra de busca. O alto precisa
// ser tão calmo quanto o pé.
//
// ROSTO PODE (04/12/2026). Até esta data a receita proibia rosto reconhecível:
// as pessoas apareciam de costas, de longe ou só pelas mãos. A razão era que um
// rosto inventado por máquina, num site da universidade, seria tomado por gente
// de verdade que esteve na ação.
//
// O Celso tirou a trava, e com razão de dono: *"essas imagens são geradas por
// IA e eu pago, então pode aparecer; quero imagens melhores"*. O que segura a
// honestidade continua de pé e é o que sempre segurou de fato — o selo
// "imagem ilustrativa · IA" no canto de todo cartão que usa capa daqui.
//
// O que a trava custava dava para medir: uma feira sem rosto vira barraca
// vazia, e o Celso mandou a foto do que é uma feira de verdade — a estudante
// mostrando o vidro de amostra, a menina debruçada olhando, a senhora
// perguntando. Isso não existe de costas.
//
// O que CONTINUA proibido, e por outro motivo: texto, número, placa, logotipo
// e marca da UFRA. Não é privacidade, é qualidade — gerador de imagem escreve
// errado, e marca falsa da universidade é pior que marca nenhuma. E ninguém
// posando para foto de grupo, olhando para a câmera: isto é reportagem.
//
// EM INGLÊS porque é a língua em que os geradores de imagem erram menos. O
// rótulo em português de cada família continua em familias-capa.js.

const { FAMILIAS } = require('./familias-capa');

// O LUGAR É A UNIVERSIDADE, e isso precisou ser dito DUAS VEZES.
//
// A receita original dizia só "a Amazônia paraense, lugares simples e
// honestos", e o gerador entendeu aldeia: escola de tábua, casa de palha,
// beira de rio. Nomeamos então o campus de 1958 — arcada branca, esquadria
// verde, telha de barro, gramado, o lago na frente.
//
// NÃO BASTOU. Em 04/12/2026 o Celso olhou as 31 capas prontas e disse que
// ainda estavam "com coisas ribeirinhas", e estava certo: metade delas tinha
// um rio ao fundo. A pipeta da capa de biologia molecular — que o pedido
// mandava ser um LABORATÓRIO — saiu numa mesa à beira d'água. O caderno da
// metodologia científica, idem. O motivo é que o pedido descrevia o lugar como
// paisagem para TODAS as cenas, inclusive as de dentro de prédio, e citava "o
// lago" logo no começo: o gerador ouvia "Amazônia + lago" e punha água em tudo.
//
// Duas correções:
//   1. O lago saiu do texto do lugar. Ele existe no campus, mas é ímã de rio.
//   2. Cena de dentro de prédio recebe outro lugar — paredes, teto, piso —, e
//      não a descrição do campus visto de fora.
// A Amazônia continua inteira: muda de endereço, não de bioma.
const LUGAR_EXTERIOR = [
  'Place: the grounds of a federal agricultural university in Belém, in the Brazilian Amazon (state of Pará) —',
  'its campus and its experimental farm.',
  'The campus: long two-storey 1950s institutional buildings in white plaster with round-arched arcades,',
  'tall windows with green timber frames and red clay tile roofs; mown lawns,',
  'very tall mango trees and palms; humid tropical light.',
  'Everything well kept, well equipped and professional — the working face of a public university.',
].join(' ');

const LUGAR_INTERIOR = [
  'Place: INDOORS, inside a building of a federal agricultural university in Belém, in the Brazilian Amazon —',
  'a laboratory, clinic, classroom, workshop, kitchen or office.',
  'Painted masonry walls, a visible ceiling, tiled or poured floors, proper furniture, modern working equipment;',
  'daylight through tall windows with green timber frames.',
  'The frame stays inside the room: no landscape, no horizon, no open country —',
  'and if a window shows anything, it shows only lawn and trees.',
].join(' ');

// O TERCEIRO LUGAR: O SÍTIO (04/12/2026, no mesmo dia e por excesso de zelo).
// Depois que o campus entrou no texto, a capa da agricultura familiar virou
// uma horta bem cuidada na frente do Prédio Central — parecia o campus, não um
// sítio de família. Antes era um barraco de tábua; agora era um canteiro
// institucional. Nenhum dos dois é o que a agricultura familiar é.
//
// Extensão rural acontece FORA do campus, na propriedade de quem produz, e
// essas cenas precisavam de um lugar próprio: modesto, nunca miserável. Casa
// de alvenaria simples com telha e varanda, terreiro varrido, fruteiras,
// roçado, alguma criação — e ferramenta de verdade na mão de quem sabe usar.
const LUGAR_RURAL = [
  'Place: a small family farm in the countryside of Pará, in the Brazilian Amazon,',
  "visited by the university's rural extension team — not the campus.",
  'A modest, well-kept smallholding: a simple masonry house with a tiled roof and a shaded porch,',
  'a swept yard, fruit trees, a vegetable plot, a few animals; humid tropical light.',
  'Modest but never miserable: solid walls, proper tools, work done with skill.',
].join(' ');

// AS CENAS QUE SE PASSAM NO SÍTIO, e não no campus nem dentro de prédio.
const CENAS_RURAIS = new Set([
  'agricultura-familiar', 'extensao-rural', 'educacao-do-campo', 'saude-unica',
]);

// AS CENAS QUE ACONTECEM DENTRO DE PRÉDIO. Sem esta lista o gerador leva o
// microscópio para o quintal. Quem acrescentar cena de laboratório, sala,
// cozinha, clínica ou escritório tem que escrever o slug aqui — há teste
// conferindo que todo slug daqui existe mesmo em CENAS.
const CENAS_INTERNAS = new Set([
  // pecuária e animais
  'suinocultura', 'caes-gatos', 'reproducao-animal', 'clinica-veterinaria', 'farmacologia-animal',
  // agricultura
  'credito-rural',
  // floresta
  'madeira-tecnologia',
  // ambiente
  'residuos-reciclagem',
  // águas e vida
  'organismos-aquaticos', 'botanica-flora', 'microbiologia', 'genetica-biotecnologia',
  'parasitologia', 'biologia-geral',
  // saúde
  'saude-mental', 'saude-da-mulher', 'saude-do-homem', 'primeiros-socorros', 'doencas-infecciosas',
  'nutricao-humana', 'enfermagem', 'odontologia', 'farmacia-humana', 'saude-geral',
  // alimentos
  'tecnologia-alimentos', 'panificacao', 'boas-praticas-alimentos', 'seguranca-alimentar', 'gastronomia',
  // educação
  'educacao-inclusiva', 'formacao-docente', 'alfabetizacao', 'literatura-sarau', 'vestibular-enem',
  'ensino-superior', 'educacao-basica', 'educacao-geral',
  // pesquisa e técnica
  'metodologia-cientifica', 'lattes-curriculo', 'idiomas', 'oratoria-comunicacao', 'informatica-basica',
  'programacao', 'geoprocessamento', 'sensoriamento-remoto', 'estatistica-dados',
  'inteligencia-artificial', 'design-midias', 'engenharia-geral',
  // gestão e sociedade
  'empreendedorismo', 'contabilidade-financas', 'cooperativismo', 'gestao-publica',
  'administracao-organizacoes', 'direitos-humanos', 'genero-raca', 'povos-tradicionais',
  'cultura-arte', 'eventos-academicos',
]);

// AS ÚNICAS CENAS EM QUE PODE HAVER RIO, LAGO OU BARCO: aquelas em que a água
// é o assunto. Em todas as outras a água está proibida, inclusive ao fundo —
// é esta proibição que tira o ar de beira de rio das capas de laboratório, de
// sala de aula e de escritório.
const CENAS_COM_AGUA = new Set([
  'bubalinocultura', 'recursos-hidricos', 'poluicao', 'meio-ambiente-geral',
  'pesca-artesanal', 'aquicultura', 'organismos-aquaticos', 'turismo-patrimonio',
]);

// A CENA DO FORMATO: quando o que importa é O QUE A AÇÃO É, e não só de que
// assunto ela trata (04/12/2026).
//
// O Celso mostrou quatro cartões em sequência — duas oficinas e duas feiras —
// em que o assunto estava certo e a imagem, errada: mesa de estudo vazia,
// currículo em cima da mesa, sala de aula de quadro vazio, lupa sobre uma
// folha. Nenhuma parecia feira nem oficina. Ele já tinha mandado as fotos do
// Instagram da UFRA mostrando o que é uma: barraca branca, mesa comprida,
// cartaz, muda em vaso, gente andando entre os estandes.
//
// Então, para as ações que formato-acao.js reconhece como feira ou oficina, a
// cena da família sai de cena e entra a cena do formato. A família CONTINUA
// servindo para outras coisas (fica anotada no banco.json, e é ela que escolhe
// a capa de toda ação sem formato), mas não entra no pedido.
//
// POR QUE NÃO JUNTAR OS DOIS. A tentação era pedir "uma feira em que os
// estandes mostram <a cena da família>". Mas as cenas da família são cenas
// inteiras, não objetos: "vacas leiteiras numa sala de ordenha com baldes de
// aço" não cabe em cima de uma mesa de feira — daria vaca no estande. O que dá
// especificidade a uma capa de formato é o TÍTULO da ação, que já entra no
// pedido logo depois ("Feira de Ciência e Extensão - Entomologia" rende
// estandes com insetos). Assunto, aqui, é dica; a ação é o assunto.
// O QUARTO LUGAR: A PRAÇA (04/12/2026, no fim do dia).
//
// A primeira leva de capas de feira saiu toda igual: barraca branca no gramado
// com o Prédio Central ao fundo, meio-dia, quase ninguém. O Celso mandou então
// duas fotos de feira de verdade da UFRA — e são outra coisa: PRAÇA À NOITE,
// luzinha no varal, mesa comprida com bicho taxidermizado e folheto, criança
// debruçada olhando, gente se amontoando, camiseta verde do grupo de estudos.
// *"Aqui pode retirar esse padrão UFRA com o prédio central e etc."*
//
// E ele está certo pelo que os títulos dizem: a feira da extensão quase nunca
// acontece no campus. "O museu vai à praça", "GEAS vai à escola", "Fitopatologia
// na Praça", "Feira de Profissões do Colégio Santa Rosa", "UFRA na Feira de
// Ciências" — o endereço é a praça, a escola, o ginásio da cidade.
//
// A luz fica solta de propósito (fim de tarde com lâmpada acesa OU dia claro
// sob as árvores): é o que dá variedade entre as capas da mesma gaveta.
const LUGAR_PRACA = [
  'Place: OUT IN THE TOWN, where university extension fairs really happen — a public square, a church-side',
  'plaza, a school yard or a covered market pavilion in a town of Pará, in the Brazilian Amazon.',
  'Paved ground or swept earth, low trees and shrubs, simple railings, ordinary low houses and shopfronts',
  'at the edge of the frame; either plain daylight under the trees or early evening with strings of small',
  'warm lights overhead and lamplight on the tables.',
  'NOT a university campus: no white arcaded institutional building, no grand façade, no wide mown lawn.',
].join(' ');

// QUEM EXPLICA MUDA DE CAPA PARA CAPA (04/12/2026).
//
// A primeira leva com rosto saiu boa e repetida: as sete feiras tinham a MESMA
// estudante — cabelo cacheado, camiseta verde do grupo — mudando só a luz e o
// que estava na mesa. O Celso pediu para variar o personagem, e com razão:
// numa fila de cartões, o mesmo rosto sete vezes denuncia a máquina.
//
// A cena agora traz a marca {QUEM}, e o elenco entra pelo NÚMERO DA IMAGEM
// (feira-1 pega o primeiro, feira-2 o segundo, e assim por diante). É um
// rodízio, não um sorteio: refazer a mesma capa devolve a mesma pessoa, e
// nenhuma gaveta sai com duas iguais seguidas.
//
// A UFRA de verdade é assim: homem e mulher, jovem e nem tanto, toda cor do
// Pará. Ninguém aqui é retrato de alguém — são pessoas inventadas.
const ELENCO_FEIRA = [
  'a young woman student with dark curly hair, in the green team t-shirt',
  'a young man student with short hair and glasses, in the green team t-shirt',
  'a Black woman student in her twenties, hair tied back, in the green team t-shirt',
  'a young man student with straight black hair and brown skin, in the green team t-shirt',
  'a woman student in her thirties, long hair, in the green team t-shirt with the sleeves rolled up',
  'a tall thin young man student in the green team t-shirt and a cap turned backwards',
  'two students side by side, a young woman and a young man in green team t-shirts, one holding the object up and the other adding something',
  'a woman student with very short hair and round glasses, in the green team t-shirt',
  'a young man student with a thin beard, in the green team t-shirt, a folded notebook under one arm',
  'a woman student with braided hair, in the green team t-shirt',
  'a young man student, stocky, in the green team t-shirt, with a pencil behind one ear',
  'an older student, a woman in her forties going back to university, in the green team t-shirt',
];

const ELENCO_OFICINA = [
  'a woman teacher in her fifties',
  'a young man student with short curly hair, in the green team t-shirt',
  'a woman student in her twenties with braided hair, in the green team t-shirt',
  'an older man, a laboratory technician in a work coat',
  'a woman from the community with a printed headwrap',
  'a man teacher with a grey beard and glasses',
  'a young woman extension worker in a plain field shirt',
  'a man student with a thin beard and a cap, in the green team t-shirt',
  'a woman researcher in her thirties, hair tied back',
  'an older woman, a master craftworker with worn hands',
  'a young man technician with brown skin and a lanyard with no writing on it',
  'a woman teacher with very short grey hair',
];

const CENAS_FORMATO = {
  feira: {
    lugar: LUGAR_PRACA,
    elenco: ELENCO_FEIRA,
    cena: [
      '{QUEM}, EXPLAINING something at an extension fair stand, and people listening and asking.',
      'This person stands behind a long cloth-covered table under a simple canopy, holding up one of the',
      'things on display and talking about it, mid-sentence, hands in the air. Around the table a handful',
      'of visitors watch: a child leaning right over the table to see, an older woman asking a question,',
      'a couple of other students in the same green team t-shirt waiting their turn.',
      'WHAT IS ON THAT TABLE, AND IN THOSE HANDS, COMES ENTIRELY FROM THE SUBJECT OF THIS PARTICULAR FAIR,',
      'named below, and from nothing else: a fair about machines or computing carries circuit boards,',
      'a laptop, printed parts and models; one about timber carries boards and cut samples; one about food',
      'carries trays of food; one about books carries books. Do NOT fall back on laboratory glassware,',
      'specimen jars, petri dishes or seedling trays unless the subject itself asks for them.',
      'Behind the table, a plain cloth banner and display boards with NOTHING written on them.',
      'The person explaining and what is in those hands are the middle of the frame, and the visitors —',
      'seen from the side and from behind — close around them',
    ].join(' '),
  },
  oficina: {
    lugar: LUGAR_INTERIOR,
    elenco: ELENCO_OFICINA,
    cena: [
      'a hands-on workshop under way: five or six people around one long work table, with the materials and',
      'tools OF THIS PARTICULAR WORKSHOP, named below, spread across it — and nothing generic in their place.',
      'One of them — {QUEM}, the one running the workshop — leans in',
      'to show the others how something is done, pointing at the work with both hands and talking; the rest',
      'watch those hands, and one of them is already trying it. Several pairs of hands busy at the same time.',
      'The work on the table is the middle of the frame and the people close around it',
    ].join(' '),
  },
};

// O estilo não carrega mais o lugar: o lugar entra depois, e depende da cena.
const ESTILOS = {
  foto: [
    'Vertical documentary photograph, 2:3 aspect ratio, 35mm reportage style, natural available light,',
    'unsaturated true-to-life colours, shallow depth of field.',
  ].join(' '),
  ilustracao: [
    'Vertical flat editorial illustration, 2:3 aspect ratio, simple geometric shapes, soft paper grain,',
    'no outlines, no photorealism.',
    'Strictly limited palette: deep forest green, cream, warm sand, one terracotta accent.',
    'Figures are stylised and simply drawn, with faces sketched in a few strokes.',
  ].join(' '),
};

// Onde a cena se passa. Dentro de prédio, o lugar é a sala; fora, o campus.
const lugarDaCena = (slug) => {
  if (CENAS_INTERNAS.has(slug)) return LUGAR_INTERIOR;
  if (CENAS_RURAIS.has(slug)) return LUGAR_RURAL;
  return LUGAR_EXTERIOR;
};

const REGRAS = [
  'Composition is critical: the main subject must be CENTRED IN THE UPPER-MIDDLE BAND of the frame,',
  'roughly between 20% and 55% of the height, with clear breathing room above it.',
  'The top 15% and the bottom 40% must stay calm and uncluttered — sky, canopy, wall, ground,',
  'shadow or a plain surface — because interface elements and text are laid over both.',
  'Nothing important may touch the top or bottom edge.',
  'People are shown as they are, faces included: students explaining, visitors looking and asking,',
  'children leaning in. Faces are lively, ordinary and unposed — the mixed faces of northern Brazil,',
  'of every age and colour. These are invented people, not portraits of anyone real.',
  'Nobody poses or looks at the camera, and nobody stands alone and centred filling the frame:',
  'this is reportage, caught mid-gesture, not a group photo and not a portrait.',
  'Everything shown must be something that really happens, handled the way it is really handled:',
  'what is on display sits in the container it is actually kept in — a jar, a tray, a sample bag,',
  'a petri dish, a pot, a board, a monolith box. NOBODY holds loose soil, loose powder, loose grain',
  'or liquid in their bare open hands, and nothing floats or is held in a way that would not survive',
  'the next second. No invented apparatus, no impossible object.',
  'Team shirts are UFRA green: a plain deep forest-green t-shirt, the same green on everyone in the team.',
  'The ONLY mark anywhere in the picture is the leaf emblem on the chest of those shirts, left side,',
  'about the size of a palm. Draw it exactly like this and nothing else: ONE single leaf, filled flat',
  'in light green or white, with NO outline, NO veins and NO circle or shield around it. The leaf',
  'is SLENDER and LEANING — at least three times as tall as it is wide, tilted about thirty degrees,',
  'never a round teardrop and never a plump oval. Its upper tip is drawn out into a long thin whisker',
  'that curls over to',
  'one side like a flame, its body widening smoothly as it comes down, and its lower end finishing in',
  'a short blunt rounded beak that points down and to the side. Just inside that rounded lower end',
  'there is ONE small round hole cut clean through the leaf, like an eye. Absolutely NO letters, NO',
  'words, NO initials and nothing written beside it, under it or around it.',
  'Apart from that leaf: absolutely no text, letters, numbers, signage, logos, watermarks or',
  'university branding anywhere — not on banners, boards, boxes, screens, walls or clothing.',
  'This is a public university at work: everything shown is solidly built, well kept and properly equipped.',
  'No stilt houses, no wooden plank shacks, no thatched roofs, no earth-floor huts, no improvised',
  'furniture, no plastic monobloc chairs, no imagery of poverty or precariousness.',
].join(' ');

// A frase que faltava. Vale para toda cena cujo assunto não é a água.
const SEM_AGUA = [
  'There is NO water in this picture: no river, no lake, no stream, no pond, no riverbank, no waterfront,',
  'no boats and no canoes — not in the subject, not in the background, not through a window.',
].join(' ');

// A cena de cada família. Uma linha por família, na ordem de familias-capa.js.
// Quem acrescentar família lá tem que acrescentar cena aqui — há teste para isso.
const CENAS = {
  // ---------- Pecuária e animais ----------
  // "milking parlour" foi recusado pelo filtro da OpenAI (falso positivo:
  // safety_violations=[sexual], 04/12/2026). A cena passou a olhar para o
  // LEITE em vez do animal sendo ordenhado — e ficou melhor: latão e tanque
  // dizem "gado de leite" mais depressa que vaca no pasto, que serviria
  // igualmente para corte.
  'bovinocultura-leite': 'steel milk churns and a stainless cooling tank in a clean dairy shed, black and white cows waiting in the green pasture just outside, early morning mist',
  'bovinocultura-corte': 'beef cattle grazing on open tropical pasture, wooden corral fence, wide sky',
  bubalinocultura: 'water buffalo standing in a shallow flooded field at golden hour, Marajó island landscape',
  equinocultura: 'horses in a sandy paddock beside a wooden stable, warm afternoon light',
  'caprinos-ovinos': 'goats and sheep in a shaded pen with wooden slats and fresh forage',
  suinocultura: 'clean modern pig barn, concrete floor, soft overhead light, young pigs',
  avicultura: 'free-range chickens on packed earth beside a simple poultry shed',
  apicultura: 'wooden beehive boxes among flowering trees, a smoker and gloved hands, stingless native bees',
  'caes-gatos': 'a calm dog and a cat on a veterinary examination table, hands of a vet, clinic in soft light',
  'animais-silvestres': 'a rescued wild Amazonian animal in a rehabilitation enclosure, leafy background',
  'reproducao-animal': 'laboratory straws and a microscope in an animal reproduction lab, gloved hands',
  'nutricao-animal': 'troughs of green chopped forage and mineral supplement beside grazing pasture',
  'sanidade-animal': 'vaccination of livestock in a corral, syringe and cool box, dust in the light',
  'clinica-veterinaria': 'veterinary surgery room, sterile instruments laid on blue cloth, focused hands',
  'farmacologia-animal': 'veterinary medicine vials and labelled bottles on a clinic counter',
  'zootecnia-geral': 'mixed livestock farm seen from a gate at sunrise, cattle and sheds',

  // ---------- Agricultura ----------
  'solos-fertilidade': 'hands holding dark crumbly soil over an open soil profile pit, measuring tape along the layers',
  'agricultura-familiar': 'a worked plot of cassava, maize and vegetables beside fruit trees, a wheelbarrow and a hoe left in the row, the family house with its tiled roof and porch further back',
  agroecologia: 'a diverse polyculture bed with companion plants, compost heap, no machinery',
  'olericultura-horta': 'neat raised vegetable beds with lettuce and herbs under shade cloth',
  fruticultura: 'ripening tropical fruit on the branch — orange, guava, cupuaçu — in a tidy orchard',
  'acai-cacau': 'açaí palms and cacao pods, a woven basket of purple açaí berries',
  'graos-cereais': 'rows of maize and soy at knee height, grain in cupped hands',
  'palmaceas-dende': 'oil palm plantation in orderly rows, fresh fruit bunch on the ground',
  mandioca: 'freshly pulled cassava roots on a work table beside a wide toasting pan in a tidy flour house',
  'pimenta-especiarias': 'black pepper vines on posts and drying spices on a cloth',
  'sementes-mudas': 'seedling trays in a shaded nursery, small plants in black bags',
  irrigacao: 'drip irrigation lines glistening in a crop row, a water valve',
  'pragas-doencas-plantas': 'a magnifying glass over a spotted leaf, insect damage on a green plant',
  'agricultura-precisao': 'an agricultural drone hovering above a crop field, tablet on a tailgate',
  agronegocio: 'grain silos and a loaded truck at a rural storage yard',
  'credito-rural': 'a farmer and an adviser at a simple table with papers and a calculator, rural office',
  'extensao-rural': 'a field meeting of farmers standing in a crop, an adviser pointing at a plant',
  'agricultura-geral': 'open cultivated fields at sunrise with a line of forest at the horizon',

  // ---------- Floresta ----------
  'manejo-florestal': 'marked trees in managed native forest, a measuring tape around a thick trunk',
  'madeira-tecnologia': 'stacked sawn timber boards in a workshop, sawdust in a beam of light',
  silvicultura: 'young planted trees in rows on reforested land, a planting hoe',
  'sistemas-agroflorestais': 'layered agroforestry plot — banana, cacao and tall trees growing together',
  'restauracao-ecologica': 'native seedlings planted on degraded land, green returning to bare soil',
  'dendrologia-arvores': 'a huge buttressed Amazonian tree seen from below, canopy light',
  'incendios-florestais': 'smoke rising over scorched vegetation at the forest edge, firebreak line',
  'engenharia-florestal': 'forest inventory work: clinometer, notebook and tagged trees on a trail',

  // ---------- Ambiente ----------
  'educacao-ambiental': 'children seen from behind on a nature trail with a guide pointing at the canopy',
  'recursos-hidricos': 'a clear Amazonian stream through forest, a water sampling bottle on a rock',
  saneamento: 'a water treatment tank and clean pipework at a small community facility',
  'residuos-reciclagem': 'sorted recycling in labelled bins and bales of cardboard at a co-op shed',
  'mudancas-climaticas': 'forest canopy under a dramatic sky, a carbon flux measuring tower above the trees',
  'licenciamento-ambiental': 'a site inspection in the field with a clipboard and a measuring staff',
  'conservacao-biodiversidade': 'a protected forest reserve, camera trap on a trunk, rich undergrowth',
  poluicao: 'oil sheen and litter on a river bank, gloved hands collecting a sample',
  'energia-renovavel': 'solar panels on a rural rooftop against a bright tropical sky',
  bioeconomia: 'Amazonian forest products — oils, seeds, fibres — arranged on a wooden bench',
  'meio-ambiente-geral': 'wide view of river, forest and sky at dawn in the Amazon',

  // ---------- Águas e vida ----------
  'pesca-artesanal': 'a small wooden fishing boat and nets on a river bank at dawn',
  aquicultura: 'fish ponds in rows with aerators, a net dipping into clear water',
  'organismos-aquaticos': 'freshwater Amazonian fish in clear water, scientific tray and ruler',
  'zoologia-fauna': 'field zoology work: binoculars, field notebook and a bird in the canopy',
  'botanica-flora': 'a pressed plant specimen, hand lens and herbarium sheet on a wooden table',
  microbiologia: 'petri dishes with colonies under a lab lamp, gloved hands and an inoculation loop',
  'genetica-biotecnologia': 'pipettes and microtubes in a molecular biology lab, blue rack',
  parasitologia: 'a microscope slide and microscope in a parasitology lab, focused light',
  'biologia-geral': 'a biology field laboratory bench with specimens, lens and notebook',

  // ---------- Saúde ----------
  'saude-mental': 'a circle of empty chairs in a bright calm room with a plant by the window',
  'saude-da-mulher': 'a welcoming primary care consulting room, soft light, information leaflets',
  'saude-do-homem': 'a community health screening table with blood pressure cuff in a simple hall',
  'primeiros-socorros': 'first aid training on a CPR mannequin, hands in position, kit open nearby',
  'doencas-infecciosas': 'a vaccination post with cool box and prepared syringes on a clean tray',
  'nutricao-humana': 'fresh regional vegetables and fruit arranged on a kitchen counter, a food scale',
  enfermagem: 'nursing hands preparing care materials on a hospital trolley, soft light',
  odontologia: 'a dental chair and instruments in a clean clinic, overhead lamp',
  'farmacia-humana': 'medicine boxes on pharmacy shelves, hands checking a prescription',
  'saude-unica': 'a veterinarian and a health worker side by side in a rural community, animals nearby',
  'saude-geral': 'a university health unit seen from the waiting area, clean benches, light through tall windows',

  // ---------- Alimentos ----------
  'tecnologia-alimentos': 'a food processing laboratory, stainless steel, jars of processed pulp',
  panificacao: 'fresh bread and dough on a floured wooden bench, hands shaping a loaf',
  'boas-praticas-alimentos': 'a spotless commercial kitchen, gloves, hairnet and a cleaning checklist board',
  'seguranca-alimentar': 'a community kitchen serving fresh food, baskets of staples on a table',
  gastronomia: 'regional Amazonian dishes being plated on a rustic table, fresh herbs',

  // ---------- Educação ----------
  'educacao-inclusiva': 'a university classroom with a ramp, braille material and hands signing, warm light',
  'formacao-docente': 'teachers in a university workshop room around a table of lesson materials, seen from behind',
  'educacao-do-campo': 'a modest rural school in painted masonry with a flagpole, a swept yard and bicycles parked outside, green fields beyond',
  alfabetizacao: 'an exercise book with large handwriting, a pencil and a child-sized chair',
  'literatura-sarau': 'a circle of wooden chairs for a poetry reading in a university hall, open books and a microphone on a stand, warm evening light',
  'vestibular-enem': 'a study desk with answer sheet, pencil and a stack of revision books',
  'ensino-superior': 'a university lecture hall with students in the tiered seats, seen from the back over their shoulders; at the front a teacher stands talking, one hand raised; daylight through tall green-framed windows',
  'educacao-basica': 'a primary school classroom with coloured chairs and children seen from behind',
  'educacao-geral': 'an open notebook and chalk on a desk in a bright university classroom, whitewashed wall and a green-framed window onto the lawn',

  // ---------- Pesquisa e técnica ----------
  'metodologia-cientifica': 'an open research notebook, printed articles and a pen on a desk in a quiet university study room, nobody in the frame',
  'lattes-curriculo': 'a printed curriculum vitae, a laptop and a pen seen close up on a desk from slightly above, the papers high in the frame',
  idiomas: 'language study materials — dictionaries, flashcards and headphones — on a desk',
  'oratoria-comunicacao': 'a student speaking into a microphone on a stand, seen from the side of the stage, mid-sentence; below and beyond, the auditorium seats with people listening, their heads and shoulders in the near dark; one stage light on the speaker',
  'informatica-basica': 'a university computer lab with rows of monitors, daylight through tall windows',
  programacao: 'a laptop showing abstract code shapes on a desk with a notebook of diagrams',
  geoprocessamento: 'a large printed map with coloured zones, GPS unit and ruler on a table',
  'sensoriamento-remoto': 'a satellite image of forest and rivers displayed on a screen in a lab',
  'estatistica-dados': 'printed charts and a notebook of calculations on a desk, pencil on the margin',
  'inteligencia-artificial': 'abstract network of glowing nodes over a dark workspace, laptop below',
  'design-midias': 'a design workspace with colour swatches, tablet, pen and layout sketches',
  mineracao: 'core samples and rock specimens laid out in wooden trays on a field table, a geologist hammer and a hand lens beside them, an open-pit mine terrace far off in the haze',
  'engenharia-geral': 'an engineering workbench with tools, a technical drawing and a prototype part',

  // ---------- Gestão e sociedade ----------
  empreendedorismo: 'a small business counter with handmade local products and a price board',
  'contabilidade-financas': 'ledger books, a calculator and receipts arranged on a wooden desk',
  cooperativismo: 'a co-operative meeting room with a round table and the group seen from behind',
  'gestao-publica': 'a public service counter in an arcaded civic building, orderly files and daylight',
  'administracao-organizacoes': 'a planning board with sticky notes and a meeting table, seen from the side',
  'direitos-humanos': 'open hands raised together in a community hall, banner cloth without writing',
  'genero-raca': 'a diverse group of people seen from behind in a community gathering, colourful cloth',
  'povos-tradicionais': 'traditional Amazonian basketry and woven fibre crafts laid out on a table at a university exhibition',
  'turismo-patrimonio': 'a historic tiled façade in a riverside town, boats on the water beyond',
  'cultura-arte': 'drums, strings and painted Amazonian craft on the edge of a lit stage inside a university hall',
  'esporte-jogos': 'an outdoor community sports court at golden hour, ball on the ground',
  'vida-universitaria': 'a campus walkway under very tall mango trees, the white arcaded façade of the main building beyond, students seen from a distance',
  'eventos-academicos': 'a university auditorium before a conference, rows of seats and a lectern, plain banner cloth without writing',
};

// O título do SIGAA vira dica de cena. Sai o que não é assunto — rótulo de
// modalidade ("MINICURSO:"), número de edição ("II"), ano — porque nada disso
// vira imagem, e sobra o que a ação é de fato. O que resta é cortado em 90
// letras: pedido comprido confunde o gerador mais do que ajuda.
function limparTitulo(titulo) {
  let t = String(titulo ?? '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[IVXLC]{1,5}\s*[-–.:]?\s+/, '');                               // "II Curso...", nunca o "C" de "Capacitação"
  t = t.replace(/^\d+\s*[º°ª]?\s*[-–.:]?\s*/, '');                                 // "3º Encontro..."
  t = t.replace(/^(mini)?(curso|oficina|palestra|evento|semin[aá]rio|workshop|roda de conversa|capacita[cç][aã]o)\b\s*(de|da|do|sobre|em)?\s*[-–.:]?\s*/i, '');
  t = t.replace(/\b(19|20)\d{2}\s*[./-]\s*[12]\b/g, '');               // "2026.2": o semestre vai junto com o ano
  t = t.replace(/\b(19|20)\d{2}\b/g, '');                                // anos soltos
  t = t.replace(/\s*[.–-]\s*(?=[.–-]|$)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.–-]+|[\s.–-]+$/g, '').trim();
  t = t.replace(/^(de|da|do|dos|das)\s+/i, '');                                  // sobra de "Curso 2025/1 de Solos"
  if (t.length > 90) t = t.slice(0, 90).replace(/\s\S*$/, '') + '…';
  return t;
}

const estiloValido = (estilo) => Object.prototype.hasOwnProperty.call(ESTILOS, estilo);

// Famílias sem cena escrita: tem que ser sempre lista vazia.
const familiasSemCena = () => FAMILIAS.map((f) => f[0]).filter((slug) => !CENAS[slug]);

// Cenas escritas para família que não existe mais: lixo a limpar.
const cenasOrfas = () => {
  const vivas = new Set(FAMILIAS.map((f) => f[0]));
  return Object.keys(CENAS).filter((slug) => !vivas.has(slug));
};

// O pedido de uma capa. Sem título, sai a capa genérica da família; com título,
// a cena da família continua ancorando o estilo e o título dá o assunto exato —
// é assim que o banco de imagens cresce ganhando especificidade sem perder a
// cara de coleção.
// Com `formato` ("feira" ou "oficina"), quem manda é a cena do formato: aí a
// família pode até vir nula, porque o que a imagem mostra é a ação acontecendo.
// Nunca tem água: nem feira nem oficina são assunto de rio.
// Quem aparece nesta imagem da gaveta. Rodízio pelo número do arquivo, não
// sorteio: feira-3 devolve sempre a mesma pessoa, e a gaveta não repete rosto
// enquanto houver elenco.
function elencoDoFormato(formato, variacao) {
  const lista = (CENAS_FORMATO[formato] || {}).elenco;
  if (!lista || !lista.length) return null;
  const n = Number.isFinite(variacao) ? Math.abs(Math.trunc(variacao)) : 0;
  return lista[n % lista.length];
}

function promptDaCapa(slug, {
  estilo = 'foto', titulo = null, formato = null, variacao = 0,
} = {}) {
  if (!estiloValido(estilo)) throw new Error(`estilo desconhecido: ${estilo} (vale ${Object.keys(ESTILOS).join(' ou ')})`);
  if (formato && !CENAS_FORMATO[formato]) {
    throw new Error(`formato sem cena escrita: ${formato} (vale ${Object.keys(CENAS_FORMATO).join(' ou ')})`);
  }
  let cena = formato ? CENAS_FORMATO[formato].cena : CENAS[slug];
  if (!cena) throw new Error(`família sem cena escrita: ${slug} (acrescente em prompt-capa.js)`);
  // A marca {QUEM} vira a pessoa da vez. Cena de formato sem elenco escrito
  // perderia a marca no meio do pedido, então isto é um erro e não um remendo.
  if (cena.includes('{QUEM}')) {
    const quem = elencoDoFormato(formato, variacao);
    if (!quem) throw new Error(`formato ${formato} usa {QUEM} e não tem elenco escrito`);
    cena = cena.split('{QUEM}').join(quem);
  }
  const lugar = formato ? CENAS_FORMATO[formato].lugar : lugarDaCena(slug);
  // A DICA DO TÍTULO PESA MAIS NA CAPA DE FORMATO. Na capa de assunto ela só
  // tempera uma cena que já é do assunto certo. Na de formato ela é a ÚNICA
  // coisa que diz do que a feira trata — e a primeira versão, escrita em voz
  // baixa ("should evoke"), perdia para a lista de objetos que a cena trazia:
  // a feira de álgebra linear saiu com folha em vidro de laboratório.
  const limpo = limparTitulo(titulo);
  let dica = '';
  if (limpo && formato) {
    dica = ` THE SUBJECT OF THIS ${formato === 'feira' ? 'FAIR' : 'WORKSHOP'} IS: "${limpo}".`
      + ' Everything on the table, in the hands and on the boards must belong to that subject and be'
      + ' recognisable as it. Never write the words themselves.';
  } else if (limpo) {
    dica = ` The scene should evoke this specific activity, without ever writing it: "${limpo}".`;
  }
  const agua = !formato && CENAS_COM_AGUA.has(slug) ? '' : ` ${SEM_AGUA}`;
  return `${ESTILOS[estilo]} ${lugar} Subject: ${cena}.${dica} ${REGRAS}${agua}`;
}

module.exports = {
  promptDaCapa, limparTitulo, elencoDoFormato, CENAS, CENAS_FORMATO, ESTILOS, REGRAS, SEM_AGUA,
  LUGAR_INTERIOR, LUGAR_EXTERIOR, LUGAR_RURAL, LUGAR_PRACA, CENAS_INTERNAS, CENAS_RURAIS, CENAS_COM_AGUA, lugarDaCena,
  familiasSemCena, cenasOrfas, estiloValido,
};
