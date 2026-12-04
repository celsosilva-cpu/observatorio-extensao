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
// SEM ROSTO RECONHECÍVEL
// Capa é imagem de ASSUNTO, não registro da ação. Rosto inventado por máquina
// num site da universidade seria tomado por gente de verdade que esteve lá.
// Por isso as pessoas aparecem de costas, de longe ou só pelas mãos — e todo
// cartão que usa capa daqui leva o selo "imagem ilustrativa".
//
// EM INGLÊS porque é a língua em que os geradores de imagem erram menos. O
// rótulo em português de cada família continua em familias-capa.js.

const { FAMILIAS } = require('./familias-capa');

// O LUGAR É A UNIVERSIDADE, e isso precisou ser dito.
// A receita antiga dizia só "a Amazônia paraense, lugares simples e honestos",
// e o gerador entendeu aldeia: escola de tábua no meio do mato, casa de palha,
// beira de rio. Saía uma universidade ribeirinha, que a UFRA não é. O lugar
// agora é nomeado — o campus de 1958 (arcada branca, esquadria verde, telha de
// barro, gramado, o lago na frente), os laboratórios e a fazenda experimental.
// A Amazônia continua inteira: muda de endereço, não de bioma.
const LUGAR = [
  'Place: a federal agricultural university in Belém, in the Brazilian Amazon (state of Pará) —',
  'its campus, its laboratories and its experimental farm.',
  'The campus: long two-storey 1950s institutional buildings in white plaster with round-arched arcades,',
  'tall windows with green timber frames and red clay tile roofs; mown lawns, a still lake,',
  'very tall mango trees and palms; humid tropical light.',
  'Everything well kept, well equipped and professional — the working face of a public university.',
].join(' ');

const ESTILOS = {
  foto: [
    'Vertical documentary photograph, 2:3 aspect ratio, 35mm reportage style, natural available light,',
    'unsaturated true-to-life colours, shallow depth of field.',
    LUGAR,
  ].join(' '),
  ilustracao: [
    'Vertical flat editorial illustration, 2:3 aspect ratio, simple geometric shapes, soft paper grain,',
    'no outlines, no photorealism.',
    'Strictly limited palette: deep forest green, cream, warm sand, one terracotta accent.',
    LUGAR,
    'Figures are stylised silhouettes with no facial features.',
  ].join(' '),
};

const REGRAS = [
  'Composition is critical: the main subject must be CENTRED IN THE UPPER-MIDDLE BAND of the frame,',
  'roughly between 20% and 55% of the height, with clear breathing room above it.',
  'The top 15% and the bottom 40% must stay calm and uncluttered — sky, canopy, wall, ground,',
  'shadow, water or a plain surface — because interface elements and text are laid over both.',
  'Nothing important may touch the top or bottom edge.',
  'People are seen from behind, at a distance, or only their hands; no recognizable faces, no portraits.',
  'Absolutely no text, letters, numbers, signage, logos, watermarks or university branding.',
  'This is a university, not a village: no stilt houses, no wooden shacks, no thatched roofs,',
  'no canoes or river boats, no earth-floor huts, no improvised furniture, no imagery of poverty —',
  'unless the subject itself is river fishing or a visit to a family farm, and even then the work',
  'shown is skilled and dignified.',
].join(' ');

// A cena de cada família. Uma linha por família, na ordem de familias-capa.js.
// Quem acrescentar família lá tem que acrescentar cena aqui — há teste para isso.
const CENAS = {
  // ---------- Pecuária e animais ----------
  'bovinocultura-leite': 'dairy cows in a milking parlour, steel buckets, early morning mist over green pasture',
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
  'agricultura-familiar': 'a small family plot with mixed crops, a simple wooden house and a wheelbarrow',
  agroecologia: 'a diverse polyculture bed with companion plants, compost heap, no machinery',
  'olericultura-horta': 'neat raised vegetable beds with lettuce and herbs under shade cloth',
  fruticultura: 'ripening tropical fruit on the branch — orange, guava, cupuaçu — in a tidy orchard',
  'acai-cacau': 'açaí palms and cacao pods, a woven basket of purple açaí berries',
  'graos-cereais': 'rows of maize and soy at knee height, grain in cupped hands',
  'palmaceas-dende': 'oil palm plantation in orderly rows, fresh fruit bunch on the ground',
  mandioca: 'cassava roots freshly pulled, a flour house with a wide toasting pan',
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
  'educacao-do-campo': 'a small rural school building with a dirt yard and green surroundings',
  alfabetizacao: 'an exercise book with large handwriting, a pencil and a child-sized chair',
  'literatura-sarau': 'a circle of chairs for a poetry reading under a university arcade, open books and a microphone, warm evening light',
  'vestibular-enem': 'a study desk with answer sheet, pencil and a stack of revision books',
  'ensino-superior': 'a university lecture hall seen from the back, empty tiered seats, daylight through tall green-framed windows',
  'educacao-basica': 'a primary school classroom with coloured chairs and children seen from behind',
  'educacao-geral': 'an open notebook and chalk on a desk in a bright university classroom, whitewashed wall and a green-framed window onto the lawn',

  // ---------- Pesquisa e técnica ----------
  'metodologia-cientifica': 'a desk in a university study room with a research notebook, printed articles and a pen, focused work',
  'lattes-curriculo': 'a tidy desk with a printed curriculum vitae, laptop and coffee cup',
  idiomas: 'language study materials — dictionaries, flashcards and headphones — on a desk',
  'oratoria-comunicacao': 'a microphone on a stand facing an empty university auditorium, stage light',
  'informatica-basica': 'a university computer lab with rows of monitors, daylight through tall windows',
  programacao: 'a laptop showing abstract code shapes on a desk with a notebook of diagrams',
  geoprocessamento: 'a large printed map with coloured zones, GPS unit and ruler on a table',
  'sensoriamento-remoto': 'a satellite image of forest and rivers displayed on a screen in a lab',
  'estatistica-dados': 'printed charts and a notebook of calculations on a desk, pencil on the margin',
  'inteligencia-artificial': 'abstract network of glowing nodes over a dark workspace, laptop below',
  'design-midias': 'a design workspace with colour swatches, tablet, pen and layout sketches',
  'engenharia-geral': 'an engineering workbench with tools, a technical drawing and a prototype part',

  // ---------- Gestão e sociedade ----------
  empreendedorismo: 'a small business counter with handmade local products and a price board',
  'contabilidade-financas': 'ledger books, a calculator and receipts arranged on a wooden desk',
  cooperativismo: 'a co-operative meeting room with a round table and the group seen from behind',
  'gestao-publica': 'a public service counter in an arcaded civic building, orderly files and daylight',
  'administracao-organizacoes': 'a planning board with sticky notes and a meeting table, seen from the side',
  'direitos-humanos': 'open hands raised together in a community hall, banner cloth without writing',
  'genero-raca': 'a diverse group of people seen from behind in a community gathering, colourful cloth',
  'povos-tradicionais': 'traditional Amazonian basketry and woven fibre crafts on an earthen floor',
  'turismo-patrimonio': 'a historic tiled façade in a riverside town, boats on the water beyond',
  'cultura-arte': 'drums, strings and painted wooden craft of Amazonian culture on a stage edge',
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
function promptDaCapa(slug, { estilo = 'foto', titulo = null } = {}) {
  if (!estiloValido(estilo)) throw new Error(`estilo desconhecido: ${estilo} (vale ${Object.keys(ESTILOS).join(' ou ')})`);
  const cena = CENAS[slug];
  if (!cena) throw new Error(`família sem cena escrita: ${slug} (acrescente em prompt-capa.js)`);
  const limpo = limparTitulo(titulo);
  const dica = limpo
    ? ` The scene should evoke this specific activity, without ever writing it: "${limpo}".`
    : '';
  return `${ESTILOS[estilo]} Subject: ${cena}.${dica} ${REGRAS}`;
}

module.exports = { promptDaCapa, limparTitulo, CENAS, ESTILOS, REGRAS, familiasSemCena, cenasOrfas, estiloValido };
