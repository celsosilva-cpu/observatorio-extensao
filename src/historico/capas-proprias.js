// AS CAPAS PRÓPRIAS — uma imagem feita para UMA ação, contando a história do
// título (06/12/2026).
//
// DE ONDE VEIO
// A auditoria de fotografia do feed (documento "Conexões Reels — Direção
// Fotográfica e Identidade Amazônica", entregue pelo Celso em 06/12/2026)
// mostrou o limite do banco por família: 579 cartões dividem 134 imagens, e
// "Do Mel ao Lucro" ganha a mesma abelha que qualquer curso de apicultura. A
// proposta dele: a imagem tem que contar a história ESPECÍFICA do título —
// mel, favos e planilha de custos, e não abelha genérica.
//
// COMO FUNCIONA
// Cada ação daqui tem uma direção escrita à mão, lida do título: o que a cena
// mostra, com que tratamento (reportagem, natureza-morta, macro) e se tem gente.
// scripts/gerar-capas-proprias.js transforma a direção em pedido e grava
// capas/acao/<sid>.webp; o feed prefere essa imagem a qualquer outra que não
// seja foto real do SIGAA.
//
// REGRAS DA DIREÇÃO (as do documento, que já eram as nossas)
// - A ação é lida pelo ASSUNTO, não pelo formato nem pela área de quem organiza.
// - Nada é inventado: sem instrumento, espécie ou procedimento que o título não
//   sustente. Título vago demais (COLÓQUIO CIENTÍFICO II, "Ação única
//   integrada") NÃO ganha capa própria: fica com a do banco.
// - Obra de ficção vira clima, nunca personagem, capa ou cena reconhecível.
// - Libras: a IA inventa sinais com a mão errada, então a mão aparece em
//   movimento, levemente borrada, e nunca em close.
// - Desde 06/12/2026 (as travas saíram, ver prompt-capa.js): uma ou duas
//   pessoas DE PERTO, no gesto que conta a história, como nas fotos de
//   referência do Celso — e não grupo arrumado em volta da mesa.
// - Amazônia só quando o assunto é da Amazônia; curso de planilha não ganha açaí.
//
// PARA ACRESCENTAR uma ação: uma entrada nova em DIRECOES, com o título copiado
// do SIGAA (o teste confere que ele bate com o feed), e rode o gerador.

const { ESTILOS, REGRAS, SEM_AGUA } = require('./prompt-capa');

const TRATAMENTOS = {
  reportagem: ESTILOS.foto,
  natureza: [
    'Vertical editorial still-life photograph, 2:3 aspect ratio, low directional natural light with',
    'deep soft shadows, rich true-to-life colours and fine texture, shallow depth of field, the feel of',
    'a magazine photo essay.',
  ].join(' '),
  macro: [
    'Vertical scientific macro photograph, 2:3 aspect ratio, close and detailed, directional natural',
    'light with real contrast, rich true-to-life colours, crisp focus on the subject and a soft background.',
  ].join(' '),
};

// A composição e as proibições das REGRAS, sem a parte que fala de gente: numa
// natureza-morta, a frase "pessoas aparecem com o rosto" puxaria alguém para a mesa.
const COMPOSICAO = REGRAS.split('People are shown')[0].trim();
const SEM_TEXTO = [
  'Absolutely no text, letters, numbers, logos or watermarks anywhere — not on papers, screens,',
  'labels, jars or packaging: printed pages and screens show only soft lines, blocks and charts.',
  'This is a public university at work: everything is clean, well kept and properly equipped.',
].join(' ');

// [sid]: { titulo, universo, tratamento, gente, agua, cena }
// `titulo` é o do SIGAA, letra por letra; `cena` é o que se pede, em inglês.
const DIRECOES = {
  5770: {
    titulo: 'QGIS APLICADO ÀS CIÊNCIAS AGRÁRIAS: GEOPROCESSAMENTO, ANÁLISE ESPACIAL E AGRICULTURA DIGITAL',
    universo: 'Geotecnologias', tratamento: 'reportagem', gente: true,
    cena: 'a young agronomist at a desk by a window on a farm in southeastern Para, seen close from the side, tracing with one finger a field boundary on a laptop screen that shows a colourful satellite map of crop plots divided into coloured polygons, a handheld GPS receiver in the other hand; rows of crops blurred through the window behind',
  },
  5744: {
    titulo: 'Treinamento em Inventário de Florestas Tropicais, com aplicação do Protocolo RAINFOR',
    universo: 'Florestas e biodiversidade', tratamento: 'reportagem', gente: true,
    cena: 'in a permanent research plot inside dense tropical rainforest, two forestry trainees wrap a diameter tape around the trunk of a large tree at chest height, a small plain aluminium tag nailed to the bark, one of them writing on a clipboard; tall straight trunks and green understorey around them',
  },
  5620: {
    titulo: 'Vivências em patologia clínica 2026.2',
    universo: 'Medicina veterinária', tratamento: 'reportagem', gente: true,
    cena: 'in a veterinary clinical pathology laboratory, a veterinary student in a white coat and gloves looks into a microscope while another prepares a blood smear on a glass slide; small blood sample tubes stand in a rack and a haematology analyser sits on the clean bench',
  },
  5703: {
    titulo: 'CURSO DE LIBRAS - NIVEL INTERMEDIÁRIO',
    universo: 'Inclusão e acessibilidade', tratamento: 'reportagem', gente: true,
    // 06/12/2026: a primeira versão escondia tanto as mãos que virou "gente
    // conversando em volta de uma mesa com plantas" — ninguém reconhecia Libras.
    // Agora a conversa em sinais É a cena: duas pessoas sinalizando uma para a
    // outra, gesto em movimento (levemente borrado, para a IA não inventar um
    // sinal errado nítido), rosto expressivo, sala sem objetos que puxem para
    // laboratório. Na segunda, de pé, a IA cortou as pernas numa linha reta
    // para deixar o pé da imagem livre; na terceira (06/12, estilo novo) são
    // só duas pessoas sentadas, de perto, como nas fotos de referência.
    cena: 'two adults sitting face to face in a quiet, plain classroom, in the middle of a conversation in Brazilian Sign Language (Libras): seen over the shoulder of one of them, the other signs with both hands raised at chest height, the hands slightly motion-blurred and never in close-up, her face animated and warm, eyebrows raised; facial expression is part of the language; soft window light; bare walls with nothing on them',
  },
  5608: {
    titulo: 'Epidemiologia de Doenças de Plantas: Avaliação, Quantificação em Softwares Digitais e Análise Gráfica no RStudio',
    universo: 'Agricultura e pragas', tratamento: 'natureza', gente: false,
    cena: 'on a laboratory bench, a row of detached crop leaves showing leaf spots in increasing severity, laid out in order beside a laptop whose screen shows a disease progress curve and a scatter plot; a magnifying glass and a pencil complete the scene',
  },
  5870: {
    titulo: 'III FEIRA PRODUTOS FLORESTAIS NÃO MADEIREIROS (PFNM)',
    universo: 'Florestas e comunidades', tratamento: 'reportagem', gente: true,
    cena: 'close on the hands of a forest producer cracking open a hard Brazil nut pod with a short machete on a wooden table at a fair, the nuts spilling out, small glass bottles of copaiba and andiroba oil catching the light beside them and a visitor watching, blurred behind',
  },
  5891: {
    titulo: 'OFICINA DE COLETA DE DADOS DO FINANCIAMENTO DA EDUCAÇÃO BÁSICA NO RREO/SIOPE',
    universo: 'Gestão pública', tratamento: 'reportagem', gente: true,
    cena: 'a municipal education officer in her fifties, reading glasses on, compares a printed school budget report with a spreadsheet on her laptop, one finger on a column of the table, while a colleague beside her leans in; soft office window light',
  },
  5880: {
    titulo: '1º SIMPOSIO DE PESQUISAS E EXPERIÊNCIAS DA AGRICULTURA FAMILIAR POVOS E COMUNIDADES TRADICIONAIS',
    universo: 'Comunidades e territórios', tratamento: 'reportagem', gente: true,
    cena: 'in the dappled shade of an agroforestry plot with cocoa trees and black pepper vines, an older family farmer splits open a ripe cocoa pod with his thumbs and shows the white pulp and seeds to a young university researcher who crouches beside him taking notes',
  },
  5861: {
    titulo: 'FEIRA DE CIÊNCIA E EXTENSÃO - Entomologia, Microbiologia e Clima',
    universo: 'Laboratório e ciência', tratamento: 'reportagem', gente: true,
    cena: 'at a science fair stand, a girl leans over a glass-topped box of pinned insects with a magnifying glass, her eye enlarged in the lens, while a student beside her points at one beetle; petri dishes with coloured microbial colonies and a small rain gauge softly blurred behind',
  },
  5867: {
    titulo: 'PALESTRA | REFORMA TRIBUTÁRIA',
    universo: 'Gestão e contabilidade', tratamento: 'natureza', gente: false,
    cena: 'on a plain wooden desk, a neat composition of tax forms and printed invoices with blurred lines, a desktop calculator, a stack of receipts held by a clip, an open notebook and a pen; calm and orderly',
  },
  5847: {
    titulo: 'Bactérias rizosféricas e rizorremediação: uma estratégia biotecnológica para solos contaminados',
    universo: 'Laboratório e solo', tratamento: 'macro', gente: false,
    cena: 'a narrow glass rhizobox on a laboratory bench showing a young plant with its fine roots spreading through dark soil against the glass, beside it petri dishes with small cream-coloured bacterial colonies and a gloved hand holding a sterile loop at the edge of the frame',
  },
  5846: {
    titulo: 'Abordagem metaproteômica como ferramenta para controle de qualidade do Queijo do Marajó',
    // 06/12/2026: o Celso trouxe uma natureza-morta de laboratório (lote 01) e
    // gostou do enquadramento, mas o queijo era AMARELO e ficava na altura do
    // título. O do Marajó é de leite de búfala, branco e macio: a cena guarda o
    // enquadramento dele e põe o queijo certo, no alto do quadro.
    universo: 'Ciência de alimentos', tratamento: 'natureza', gente: false,
    cena: 'a still life on a stainless steel laboratory bench: a round of Marajo buffalo-milk cheese, soft and creamy, pure ivory-white with no rind and no yellow tint, with one wedge cut out to show its smooth moist white interior, resting on a clear glass petri dish; it sits high in the frame, in the upper half of the picture. Around it a few sample vials with blue caps and a small glass jar; behind, softly blurred, a mass spectrometer and a monitor showing a spectrum chart. The bench simply continues toward the bottom of the frame',
  },
  5837: {
    titulo: 'I AgroProcessa – Mostra de Tecnologia e Processamento de Produtos Agropecuários',
    universo: 'Agroindústria', tratamento: 'reportagem', gente: true,
    cena: 'a student in an apron fills a glass jar with bright fruit pulp from a small stainless steel pulper, the light catching the fruit; jars of jam and bags of cassava flour softly blurred on the table behind',
  },
  5853: {
    titulo: 'Encontro Mensal LiterUFRA: Discussão da leitura de 100% da obra Harry Potter e a Pedra Filosofal, de J. K. Rolling.',
    universo: 'Literatura', tratamento: 'reportagem', gente: true,
    cena: 'at dusk in a warm university library, a student sits reading an old hardcover book under a table lamp, absorbed, the pages lit golden, while across the table another reader leans in to share a passage; shelves softly blurred behind; the mood is one of wonder; NO fictional characters, no wands, no robes, no owls, no castles, no trains, no house colours, no lightning bolts and nothing from any film or book cover',
  },
  5817: {
    titulo: 'III Encontro da Cultura Popular e dos Saberes Tradicionais.',
    universo: 'Cultura', tratamento: 'reportagem', gente: true,
    cena: 'an elder master of popular culture from Para plays a hand-made curimbo drum, eyes half closed, while a young student beside him tries to follow the rhythm on maracas; warm late-afternoon light, woven crafts and bundles of medicinal herbs softly blurred on the table; respectful and warm, never folkloric costume or stereotype',
  },
  5804: {
    titulo: 'XVI Integrar Produção: perspectivas para formação profissional na era de Transformação Digital',
    universo: 'Engenharia e inovação', tratamento: 'reportagem', gente: true,
    cena: 'in a production engineering laboratory, a student leans close to a small industrial robotic arm that is placing a part on a short conveyor, a tablet showing a simple production dashboard of charts in her hand; cool light from the machines, the rest of the lab blurred behind',
  },
  5783: {
    titulo: '2ª Feira Científica de Álgebra Linear e o Mundo da Tecnologia',
    universo: 'Educação e tecnologia', tratamento: 'reportagem', gente: true,
    cena: 'at a science fair table, a student holds up a transparent acrylic cube crossed by three coloured rods, the axes of a vector space, and turns it slowly in front of a curious boy, whose face is lit by the laptop beside them showing a rotating 3D wireframe surface',
  },
  5771: {
    titulo: 'Drones Agrícolas e Agricultura Digital: Formação em Tecnologia de Aplicação, Operação e Manutenção de Equipamentos',
    universo: 'Geotecnologias', tratamento: 'reportagem', gente: true,
    cena: 'at the edge of a crop field in early morning light, a trainee kneels beside an agricultural spraying drone and slides a battery into it while checking a spray nozzle with the other hand; a colleague holding the remote controller stands blurred behind; dew on the crop leaves',
  },
  5687: {
    titulo: '1ª Edição - Fitopatologia na Praça',
    universo: 'Agricultura e pragas', tratamento: 'reportagem', gente: true,
    cena: 'in a shaded public square, a plant pathology student crouches beside a small table and holds a diseased leaf under a magnifying glass for an older woman passer-by, who leans in to look; the spots on the leaf are sharp in the lens, the square softly blurred behind',
  },
  5616: {
    titulo: 'IX CICLO DE PALESTRAS DO GERFAM: MÉTRICAS DE QUALIDADE E ESTRATÉGIAS DE ESCOLHA DE PERIÓDICOS PARA PUBLICAÇÃO DO ARTIGO CIENTÍFICO',
    universo: 'Formação acadêmica', tratamento: 'natureza', gente: false,
    cena: 'on a desk, a fan of printed scientific journal articles with blurred lines, a laptop showing a simple bar chart comparing journals, coloured highlighters and a cup of coffee; orderly and calm',
  },
  5827: {
    titulo: 'Elaboração de resumos científicos: as redes e nós da pesquisa científica na Amazônia Paraense.',
    universo: 'Formação acadêmica', tratamento: 'reportagem', gente: true,
    cena: 'a student at a desk by a window pins a printed page onto a cork board and runs a coloured thread from it to another pin, a web of pins and threads mapping research connections around her hand; the laptop and paper drafts blurred in the foreground',
  },
};

// O pedido para o serviço de imagem, a partir da direção.
function promptDaCapaPropria(sid) {
  const d = DIRECOES[sid];
  if (!d) throw new Error(`ação sem direção de capa: ${sid}`);
  const estilo = TRATAMENTOS[d.tratamento];
  if (!estilo) throw new Error(`tratamento desconhecido em ${sid}: ${d.tratamento}`);
  const regras = d.gente
    ? REGRAS
    : `There are no people in this picture. ${COMPOSICAO} ${SEM_TEXTO}`;
  const agua = d.agua ? '' : ` ${SEM_AGUA}`;
  return `${estilo} Subject: ${d.cena}. ${regras}${agua}`;
}

module.exports = { DIRECOES, TRATAMENTOS, promptDaCapaPropria };
