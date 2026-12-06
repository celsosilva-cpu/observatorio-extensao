// A que assunto cada ação pertence, lido do TÍTULO — as 100 famílias de capa
// do feed "Feed da Extensão" (site/observatorio/feed.html).
//
// POR QUE PELO TÍTULO, E NÃO PELA ÁREA TEMÁTICA DO SIGAA
// A área temática é grossa demais para ilustrar: "Tecnologia e Produção" cobre
// desde apicultura até programação, e "Meio Ambiente" engole floresta, água,
// solo e fauna. O título diz o que a ação É. Medido em 03/12/2026 sobre as
// 2.333 ações de curso e evento da base.
//
// A ORDEM IMPORTA. A primeira família que casar vence, então o arquivo vai do
// mais específico para o mais genérico. `eventos-academicos` e
// `vida-universitaria` ficam no fim de propósito: são a peneira fina, e se
// subissem engoliriam quase tudo (quase todo título tem "seminário",
// "encontro" ou "semana").
//
// COMO O TEXTO É PREPARADO
// `normalizar` tira acento, baixa para minúscula, troca qualquer coisa que não
// seja letra ou número por espaço e cerca a frase de espaços. Por isso um
// padrão como / solo/ encontra "do solo" e NÃO encontra "consolo"; e
// /apicult/ não é confundido com "cultura". Esse detalhe já deu erro uma vez:
// "Produção de Sabão Artesanal" caiu em Cultura e Arte por causa de
// "artesanal".
//
// O NOME DO GRUPO NÃO É O ASSUNTO. Em 04/12/2026 o Celso viu um sítio ilustrando
// "IX CICLO DE PALESTRAS DO GERFAM: MÉTRICAS DE QUALIDADE E ESTRATÉGIAS DE
// ESCOLHA DE PERIÓDICOS": a sigla GERFAM estava na regra da agricultura
// familiar. Pior: o GERFAM nem é de agricultura familiar — olhando os títulos
// dele na base (2021-2023) são silagem, gado de leite, ruminantes, genômica e
// boi gordo. Sigla de grupo diz QUEM organiza, não SOBRE O QUE É; esta saiu.
//
// PEDAÇO DE PALAVRA PEGA PALAVRA ERRADA, de novo. "eLEITORAl" caía em
// literatura por causa de "leitora", como "artesanal" já caíra em arte. E
// "leitura DE MERCADO", numa palestra de contabilidade, também. As duas saíram.
//
// QUANDO NENHUMA CASA
// `familiaDoTitulo` devolve null. Quem chama cai para a área temática do
// SIGAA, e, se nem isso houver, para a capa desenhada por código.

function normalizar(texto) {
  return ' ' + String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() + ' ';
}

// [slug, rótulo para gente ler, padrão]
const FAMILIAS = [
  // ---------- Pecuária e animais ----------
  ['bovinocultura-leite',      'Bovinocultura de leite',        /bovinocultura de leite|gado de leite| leite |leiteir|ordenha|laticini/],
  ['bovinocultura-corte',      'Bovinocultura de corte',        /bovin|gado de corte|confinament| boi |novilh|rebanho de corte/],
  ['bubalinocultura',          'Bubalinocultura',               /bubalin|bufal|bufalo/],
  ['equinocultura',            'Equinos',                       /equin|equideo|cavalo|cabresto|hipi/],
  ['caprinos-ovinos',          'Caprinos e ovinos',             /caprin|ovino|ovinocultura|cabra | ovelh/],
  ['suinocultura',             'Suinocultura',                  /suin|suinocultura| porco/],
  ['avicultura',               'Avicultura',                    /avicult| aves |frango|galinha|postura|codorn| ovo | ovos |poedeir/],
  ['apicultura',               'Apicultura e meliponicultura',  /apicult|apicol|melipon|abelha| mel |colmeia/],
  ['caes-gatos',               'Cães e gatos',                  / caes | cao | gato|canino|felin| pets | pet |prevpet|castrac/],
  ['animais-silvestres',       'Animais silvestres',            /silvestre|quelonio|primata|peconhent|serpente|jacare/],
  ['reproducao-animal',        'Reprodução animal',             /reproduc|inseminac|procriar|embria|semen |genetica animal/],
  // ATENÇÃO: " racao " precisa dos espaços. Sem eles casa dentro de "duRAÇÃO",
  // "elaboRAÇÃO", "integRAÇÃO" — e um curso de Gênero e Raça virava ração de boi.
  ['nutricao-animal',          'Nutrição animal e pastagem',    /nutricao animal| racao | racoes |silagem|forrage|pastagem|suplementac|ruminante/],
  ['sanidade-animal',          'Sanidade animal',               /sanidade|zoonose|vermifug|biosseguranca|vacinacao animal|doenca animal/],
  ['clinica-veterinaria',      'Clínica e cirurgia veterinária',/clinica|clinico|neoplasia| vet |cirurg|medicina veterinaria|anestesi|veterinari|semiolog|necrops/],
  ['farmacologia-animal',      'Medicamentos veterinários',     /farmacolog|receituario|prescricao|medicament|automedicac/],
  ['zootecnia-geral',          'Zootecnia',                     /zootec|pecuaria|animais|animal|criacao de/],

  // ---------- Agricultura ----------
  ['solos-fertilidade',        'Solos e fertilidade',           / solo| solos|fertilidade|adubac|calagem|nutricao de plantas|fertilizante/],
  ['agricultura-familiar',     'Agricultura familiar',          /agricultura familiar|agricultor familiar|familiares/],
  ['agroecologia',             'Agroecologia',                  /agroecolog|organic|permacultur|agricultura sustentav/],
  ['olericultura-horta',       'Hortas e olericultura',         / horta|olericult|hortalic|hidropon/],
  ['fruticultura',             'Fruticultura',                  /fruticult| fruta|frutifer|citros|banana|abacaxi|maracuj/],
  ['acai-cacau',               'Açaí e cacau',                  / acai |cacau|cupuacu|chocolat/],
  ['graos-cereais',            'Grãos e cereais',               / graos| milho| soja| arroz|feijao|cereal/],
  ['palmaceas-dende',          'Palmáceas e dendê',             / palma|dende|oleo de palma| coco |palmeira/],
  ['mandioca',                 'Mandioca e derivados',          /mandioc|fecula|farinha|tapioca|macaxeira/],
  ['pimenta-especiarias',      'Pimenta e especiarias',         /pimenta|especiaria|acafrao|gengibre/],
  // " mudas " e " muda " com espaços: solto, " muda" casaria "MUDAnças climáticas".
  ['sementes-mudas',           'Sementes, mudas e viveiro',     /semente| mudas | muda |viveiro|propagac|germinac|enxert|açaizeiro|acaizeiro/],
  // Saneamento vem ANTES de irrigação de propósito: "BACIAS DE
  // EVAPOTRANSPIRAÇÃO ... TRATANDO O ESGOTO" casava com `evapotranspirac` e
  // caía na lavoura, quando é tratamento de esgoto. Quem fala em esgoto,
  // fossa ou efluente é saneamento, mesmo citando evapotranspiração.
  ['saneamento',               'Saneamento e esgoto',           /saneament|esgoto|tratamento de agua|efluente|fossa/],
  ['irrigacao',                'Irrigação e água na lavoura',   /irriga|evapotranspirac|manejo de agua/],
  ['pragas-doencas-plantas',   'Pragas e doenças das plantas',  / praga|formiga| insetos |fitossanit|fitopatolog|defensivo|entomolog|nematoid|nematolog|herbicid|doenca[s]? (de|da|das) plant/],
  ['agricultura-precisao',     'Agricultura de precisão e drones', /precisao|drone|agricultura digital|vant |piloto remoto/],
  ['agronegocio',              'Agronegócio e cadeias produtivas', /agronegocio| agro |cadeia produtiva|commodit|agropec/],
  ['credito-rural',            'Crédito rural e financiamento', /credito rural|pronaf|financiamento agricola|seguro rural/],
  ['extensao-rural',           'Extensão rural e ATER',         /extensao rural|assistencia tecnica| ater |produtor[a-z]* rur|sistemas produtivos/],
  ['agricultura-geral',        'Agricultura',                   /agricult|agronomo|agricola|lavoura|cultivo|plantio|colheita|agrari/],

  // ---------- Floresta ----------
  ['manejo-florestal',         'Manejo florestal',              /manejo florestal|exploracao florestal|plano de manejo|nao madeireiro|castanha|copaiba|seringa/],
  ['madeira-tecnologia',       'Madeira e serraria',            /madeira|serraria|secagem|laminad|movelei|carpintar/],
  ['silvicultura',             'Silvicultura e reflorestamento',/silvicult|reflorest|plantio florestal|eucalipto|paric/],
  ['sistemas-agroflorestais',  'Sistemas agroflorestais',       /agroflorest| saf |consorcio florestal/],
  ['restauracao-ecologica',    'Restauração ecológica',         /restaurac|recuperacao de area|area degradada|revegetac/],
  // " arvore" pega "árvore filogenética", que é genética e não dendrologia, e
  // "identificacao botanica" pegava a oficina de diafanização de folhas, que é
  // anatomia vegetal. Os dois casos saem daqui pelas exceções à frente — é por
  // isso que `filogenet` e `diafaniza` aparecem nas famílias de baixo.
  ['dendrologia-arvores',      'Árvores e arborização',         /dendrolog|arboriz|arborea| arvore(?! filogenet)|paisagis/],
  ['incendios-florestais',     'Incêndios e queimadas',         /incendio|queimada| fogo |brigada/],
  ['engenharia-florestal',     'Engenharia florestal',          /florest/],

  // ---------- Meio ambiente ----------
  ['educacao-ambiental',       'Educação ambiental',            /educacao ambiental|conscientizacao ambiental|sensibilizacao ambiental/],
  ['recursos-hidricos',        'Águas e bacias',                / agua| aguas|hidric|bacia| rio |igarape|nascente|limnolog/],
  ['residuos-reciclagem',      'Resíduos e reciclagem',         /residuo|reciclag| lixo |compostag|coleta seletiva|logistica reversa/],
  ['mudancas-climaticas',      'Clima e carbono',               /climat| clima |carbono|cop30| cop 30|aquecimento|descarboniz|credito de carbono/],
  ['licenciamento-ambiental',  'Licenciamento e impacto',       /licenciament|impacto ambiental| eia | rima |regularizacao ambiental|car /],
  ['conservacao-biodiversidade','Conservação e biodiversidade', /conservac|biodivers|unidade de conservacao|area protegida|especie ameacad/],
  ['poluicao',                 'Poluição e contaminação',       /poluic|contamina| oleo |derramament|agrotoxic|metal pesado/],
  ['energia-renovavel',        'Energia renovável',             /energia|renovavel| solar |biodiesel|bioenergia|biogas|fotovoltaic/],
  ['bioeconomia',              'Bioeconomia',                   /bioeconomia|economia verde|produto da sociobio/],
  // "ambient" solto pegava "no AMBIENTE corporativo" e "no AMBIENTE de trabalho"
  // (06/12/2026): o lugar onde a coisa acontece não é meio ambiente.
  ['meio-ambiente-geral',      'Meio ambiente',                 /ambiental|meio ambiente|ambientes naturais|sustentab|sustentavel|socioambient|ecolog/],

  // ---------- Pesca e vida aquática ----------
  ['pesca-artesanal',          'Pesca artesanal',               / pesca|pescad|pescaria|defeso/],
  ['aquicultura',              'Aquicultura e piscicultura',    /aquicult|piscicult|tanque rede|alevin|cultivo de peixe/],
  ['organismos-aquaticos',     'Peixes e organismos aquáticos', /aquatic| peixe|camarao|mexilhao|molusc|tambaqui|pirarucu|marisco|crustaceo/],

  // ---------- Ciências biológicas ----------
  ['zoologia-fauna',           'Zoologia e fauna',              /zoolog| fauna|mastofauna|avifauna|herpetolog|ictiolog/],
  ['botanica-flora',           'Botânica e flora',              /botanic| flora|orquide|orchidace| folhas |herbario|vegetal|taxonom|fitossociolog|diafaniza|nervura|identificacao botanica/],
  ['microbiologia',            'Microbiologia',                 /microbiolog|bacteri| fungo|micolog|levedur/],
  ['genetica-biotecnologia',   'Genética e biotecnologia',      /genetic|biotecnolog| dna |melhorament|biologia molecular|filogenet|sequencias 16s|proteom/],
  ['parasitologia',            'Parasitologia',                 /parasitolog|parasita|verminose|helmint/],
  ['biologia-geral',           'Ciências biológicas',           /biolog|biologo|ciencias biologicas|bioetica/],

  // ---------- Saúde ----------
  ['saude-mental',             'Saúde mental',                  / mental|setembro amarelo|suicid|ansiedade|depressa|psicolog|acolhiment/],
  ['saude-da-mulher',          'Saúde da mulher',               /outubro rosa|cancer de mama| mama |colo de utero|gestante|pre natal|saude da mulher/],
  ['saude-do-homem',           'Saúde do homem',                /novembro azul|prostata|saude do homem/],
  ['primeiros-socorros',       'Primeiros socorros',            /primeiros socorros|hemorrag| rcp |parada cardi|emergenc|resgate/],
  ['doencas-infecciosas',      'Doenças infecciosas e vacinas', / covid|dengue|arbovirose|tuberculose|pandemia| vacin|hanseniase|malaria|influenza/],
  ['nutricao-humana',          'Nutrição humana',               /nutricao|alimentac|obesidade|dieta|desnutric/],
  ['enfermagem',               'Enfermagem',                    /enfermag|curativo|tecnico de enfermagem/],
  ['odontologia',              'Odontologia',                   /odontolog|dental| bucal|dentist/],
  ['farmacia-humana',          'Farmácia e medicamentos',       /farmac|medicamento controlado|dispensac/],
  ['saude-unica',              'Saúde única',                   /saude unica|one health/],
  ['saude-geral',              'Saúde',                         / saude|doenca|prevencao|promocao da saude|bem estar|qualidade de vida/],

  // ---------- Alimentos ----------
  // " conserva " com espaços: solto casaria "CONSERVAção do solo".
  // " massa " idem: solto casaria "bioMASSA".
  ['tecnologia-alimentos',     'Tecnologia de alimentos',       /tecnolog[a-z]* de aliment|processamento de aliment| conserva | conservas |polpa|desidrat/],
  ['panificacao',              'Panificação e confeitaria',     /panific| pao |confeitaria| bolo | massa | massas /],
  ['boas-praticas-alimentos',  'Boas práticas e higiene',       /boas praticas|manipulacao de aliment|higiene|rotulagem/],
  ['seguranca-alimentar',      'Segurança alimentar',           /seguranca alimentar| fome |soberania alimentar|horta comunitaria/],
  ['gastronomia',              'Gastronomia e culinária',       /gastronom|culinar|receita|queij|chef/],

  // ---------- Educação ----------
  // Inclusiva ANTES de docente: "Seminário de Educação de Surdos: perspectivas
  // pedagógicas" é sobre surdez, não sobre formação de professor.
  ['educacao-inclusiva',       'Educação inclusiva',            /inclusiv|inclusa|acessib| libras|lingua brasileira de sinais|sinalize|surdo|autis|deficien|lingua de sinais|neurodiver/],
  ['formacao-docente',         'Formação docente',              /docente|professor|pedagog|formacao continuada|pratica de ensino/],
  ['educacao-do-campo',        'Educação do campo',             /educacao do campo|escola do campo|educacao rural/],
  ['alfabetizacao',            'Alfabetização e letramento',    /alfabetiz|letrament/],
  ['literatura-sarau',         'Literatura, leitura e sarau',   /literufra|literat|redeteca|macunaima| lira | leitura(?! de mercado)| livro | obra |poesi|sarau|cordel|escritor|biblio|contacao|literari/],
  ['vestibular-enem',          'Vestibular e ENEM',             /vestibul| enem |pre vestibular|cursinho/],
  ['ensino-superior',          'Ensino superior e currículo',   /graduacao| enade |curriculo do curso|licenciatur|ensino superior|pos graduac/],
  ['educacao-basica',          'Escola e educação básica',      / escola|educacao basica|ensino fundamental|ensino medio| aluno|colegio|infantil|juventude|estudante/],
  ['educacao-geral',           'Educação e ensino',             /educac(?!ao financeira)| ensino |aprendiz|didatic/],

  // ---------- Método e carreira ----------
  ['metodologia-cientifica',   'Metodologia científica',        /metodolog| ebsco |base de dados cientific|periodicos capes| abnt |normalizac|artigo cientific|monografi| tcc |resumo|plagio|redacao cientific|redacao tecnic|tecnico cientific|escrita cientific|referencia/],
  // "curriculo" solto roubava "CURRÍCULO escolar" e "CURRICULArização".
  ['lattes-curriculo',         'Currículo Lattes e carreira',   / lattes |curriculo lattes|carreira|formacao profissional|mercado de trabalho|profissoes|vocacional|empregabilidade|entrevista de emprego/],
  ['idiomas',                  'Idiomas',                       /ingles|lingua inglesa|espanhol|frances|idioma|proficienc|lingua portuguesa|redacao/],
  ['oratoria-comunicacao',     'Oratória e comunicação',        /oratoria|comunicac|apresentacao oral|escrita|linguagem|divulgacao cientific/],

  // ---------- Tecnologia ----------
  ['informatica-basica',       'Informática básica',            /informatic|computac| excel |planilh|editor de texto|digitacao/],
  ['programacao',              'Programação e software',        /programac|software|python| java |desenvolvimento de sistema|aplicativ|banco de dados/],
  ['geoprocessamento',         'Geoprocessamento e SIG',        /geoprocess| sig | qgis |cartograf|geodesic|topograf|georreferenc|mapeament|geotecnolog/],
  ['sensoriamento-remoto',     'Sensoriamento remoto',          /sensoriament|earth engine|satelit|imagem orbital|monitorament/],
  ['estatistica-dados',        'Estatística e análise de dados',/estatistic|data science|ciencia de dados| dados |analise de dados| spss |bioestatistic/],
  ['inteligencia-artificial',  'Inteligência artificial',       /inteligencia artificial| ia |machine learning|aprendizado de maquina|chatgpt/],
  ['design-midias',            'Design e mídias digitais',      / design | canva |midias digitais|audiovisual|fotograf|video|rede social|marketing digital/],
  ['mineracao',                'Mineração',                     /mineracao|minerad| mina | minas |jazida|lavra mineral|siderurg/],
  ['engenharia-geral',         'Engenharia e tecnologia',       /engenhar|tecnolog|inovac|automac|robotic|mecaniz/],

  // ---------- Gestão, economia e sociedade ----------
  ['empreendedorismo',         'Empreendedorismo',              /empreend|negocio|startup| mei |microempreend|plano de negocio|plano de marketing|pesquisa de mercado/],
  ['contabilidade-financas',   'Contabilidade e finanças',      /contab|suficiencia|financ|imposto de renda|fluxo de caixa|investiment|tributar|custo/],
  ['cooperativismo',           'Cooperativismo e economia solidária', /cooperativ|economia solidaria|banco de trocas|associac|icoopeb|associativ/],
  ['gestao-publica',           'Gestão pública e políticas',    /politica publica|gestao publica|admissibilidade|sindicanci|processo administrativo|municipal|prefeitura|estado|licitac|governanca/],
  ['administracao-organizacoes','Administração e organizações', /administrac|organizac|gestao|lideranc|planejament|estrategic| esg |logistic|qualidade/],
  ['direitos-humanos',         'Direitos humanos e cidadania',  /direito|cidadan| humanos|violenc|justica|assistencia social|seguranca publica|assedio/],
  ['genero-raca',              'Gênero, raça e diversidade',    / genero| mulher|negr|racial| lgbt|feminis|diversidade|consciencia negra/],
  ['povos-tradicionais',       'Povos e comunidades tradicionais', /indigen|quilombol|ribeirinh|tradicional|povos| marajo |extrativist/],
  ['turismo-patrimonio',       'Turismo e patrimônio',          /turismo|ecoturis| trilha|hotelar|patrimonio| museu /],
  ['cultura-arte',             'Cultura, arte e música',        / cultura|culturais| musica|musical| danca|teatr| arte | artes |folclor|carimbo|cinema|festival|artesan|encantaria/],
  ['esporte-jogos',            'Esporte e jogos',               /esport|interufra| copa | cup |torneio| jogos | kata |karate| judo |atletis|futebol|xadrez|corrida|campeonato/],

  // ---------- Peneira fina: fica por último de propósito ----------
  ['vida-universitaria',       'Vida universitária',            /calouro|aniversari|comemorac|confraterniz|formatura|boas vindas|recepcao|semana academica|dia do estudante|homenagem|alusivo/],
  ['eventos-academicos',       'Encontros e eventos acadêmicos',/seminari|simposi|congress|jornada| mostra |coloquio| feira |workshop|encontro| ciclo |palestra|debate|roda de conversa|dialogo|exposicao| semana | forum | live |webinar|circuito|papo|mesa redonda|visita|pesquisa|cientific|academic/],
];

// ANTES DA LISTA: o que a ação FAZ vence a área de quem a faz. A ordem das
// famílias põe a veterinária lá no alto, e aí "Copa Brutal — Atlética de
// Medicina Veterinária" virava clínica, e "Mais que Marketing ... profissional
// veterinário" também (auditoria de 06/12/2026). Torneio é esporte e marketing
// pessoal é comunicação, seja de que curso for. Lista curta de propósito: cada
// linha aqui passa na frente de todas as famílias.
const PRIMEIRO = [
  // "torneio leiteiro" é concurso de vaca, e "do solo à copa" é a copa da
  // árvore: os dois ficam de fora.
  ['esporte-jogos',        /(?<! a| da| na) copa |torneio(?! leiteir)|campeonato|interufra|atletica academica|jogos universitarios/],
  // Só o marketing de si e da carreira. "Plano de marketing" de um negócio e
  // "marketing aplicado à administração" seguem o caminho normal.
  ['oratoria-comunicacao', /marketing pessoal|marca pessoal| marketing .{0,80}profission/],
];

// A que família o título pertence; null quando nenhuma casa.
function familiaDoTitulo(titulo) {
  const t = normalizar(titulo);
  for (const [slug, padrao] of PRIMEIRO) if (padrao.test(t)) return slug;
  for (const [slug, , padrao] of FAMILIAS) if (padrao.test(t)) return slug;
  return null;
}

// O rótulo legível de uma família.
function rotuloDaFamilia(slug) {
  const f = FAMILIAS.find((x) => x[0] === slug);
  return f ? f[1] : null;
}

module.exports = { FAMILIAS, familiaDoTitulo, rotuloDaFamilia, normalizar };
