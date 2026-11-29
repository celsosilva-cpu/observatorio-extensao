// Tabela município → Região de Integração do Pará (SEPLAN-PA, 12 RIs, 144 municípios).
// Chaves em CAIXA ALTA com acento, no formato em que o SIGAA grava os municípios.
// Usada pela página (index.html), pelo teste e pelo script de conferência.
const MUN_RI = {
  // Araguaia (15)
  'ÁGUA AZUL DO NORTE': 'Araguaia', 'BANNACH': 'Araguaia', 'CONCEIÇÃO DO ARAGUAIA': 'Araguaia',
  'CUMARU DO NORTE': 'Araguaia', 'FLORESTA DO ARAGUAIA': 'Araguaia', 'OURILÂNDIA DO NORTE': 'Araguaia',
  "PAU D'ARCO": 'Araguaia', 'REDENÇÃO': 'Araguaia', 'RIO MARIA': 'Araguaia',
  'SANTA MARIA DAS BARREIRAS': 'Araguaia', 'SANTANA DO ARAGUAIA': 'Araguaia',
  'SÃO FÉLIX DO XINGU': 'Araguaia', 'SAPUCAIA': 'Araguaia', 'TUCUMÃ': 'Araguaia', 'XINGUARA': 'Araguaia',
  // Baixo Amazonas (13)
  'ALENQUER': 'Baixo Amazonas', 'ALMEIRIM': 'Baixo Amazonas', 'BELTERRA': 'Baixo Amazonas',
  'CURUÁ': 'Baixo Amazonas', 'FARO': 'Baixo Amazonas', 'JURUTI': 'Baixo Amazonas',
  'MOJUÍ DOS CAMPOS': 'Baixo Amazonas', 'MONTE ALEGRE': 'Baixo Amazonas', 'ÓBIDOS': 'Baixo Amazonas',
  'ORIXIMINÁ': 'Baixo Amazonas', 'PRAINHA': 'Baixo Amazonas', 'SANTARÉM': 'Baixo Amazonas',
  'TERRA SANTA': 'Baixo Amazonas',
  // Carajás (12)
  'BOM JESUS DO TOCANTINS': 'Carajás', 'BREJO GRANDE DO ARAGUAIA': 'Carajás',
  'CANAÃ DOS CARAJÁS': 'Carajás', 'CURIONÓPOLIS': 'Carajás', 'ELDORADO DO CARAJÁS': 'Carajás',
  'MARABÁ': 'Carajás', 'PALESTINA DO PARÁ': 'Carajás', 'PARAUAPEBAS': 'Carajás', 'PIÇARRA': 'Carajás',
  'SÃO DOMINGOS DO ARAGUAIA': 'Carajás', 'SÃO GERALDO DO ARAGUAIA': 'Carajás',
  'SÃO JOÃO DO ARAGUAIA': 'Carajás',
  // Guajará (5)
  'ANANINDEUA': 'Guajará', 'BELÉM': 'Guajará', 'BENEVIDES': 'Guajará', 'MARITUBA': 'Guajará',
  'SANTA BÁRBARA DO PARÁ': 'Guajará',
  // Guamá (18)
  'CASTANHAL': 'Guamá', 'COLARES': 'Guamá', 'CURUÇÁ': 'Guamá', 'IGARAPÉ-AÇU': 'Guamá',
  'INHANGAPI': 'Guamá', 'MAGALHÃES BARATA': 'Guamá', 'MARACANÃ': 'Guamá', 'MARAPANIM': 'Guamá',
  'SANTA IZABEL DO PARÁ': 'Guamá', 'SANTA MARIA DO PARÁ': 'Guamá', 'SANTO ANTÔNIO DO TAUÁ': 'Guamá',
  'SÃO CAETANO DE ODIVELAS': 'Guamá', 'SÃO DOMINGOS DO CAPIM': 'Guamá', 'SÃO FRANCISCO DO PARÁ': 'Guamá',
  'SÃO JOÃO DA PONTA': 'Guamá', 'SÃO MIGUEL DO GUAMÁ': 'Guamá', 'TERRA ALTA': 'Guamá', 'VIGIA': 'Guamá',
  // Lago de Tucuruí (7)
  'BREU BRANCO': 'Lago de Tucuruí', 'GOIANÉSIA DO PARÁ': 'Lago de Tucuruí',
  'ITUPIRANGA': 'Lago de Tucuruí', 'JACUNDÁ': 'Lago de Tucuruí', 'NOVA IPIXUNA': 'Lago de Tucuruí',
  'NOVO REPARTIMENTO': 'Lago de Tucuruí', 'TUCURUÍ': 'Lago de Tucuruí',
  // Marajó (16)
  'AFUÁ': 'Marajó', 'ANAJÁS': 'Marajó', 'BAGRE': 'Marajó', 'BREVES': 'Marajó',
  'CACHOEIRA DO ARARI': 'Marajó', 'CHAVES': 'Marajó', 'CURRALINHO': 'Marajó', 'GURUPÁ': 'Marajó',
  'MELGAÇO': 'Marajó', 'MUANÁ': 'Marajó', 'PONTA DE PEDRAS': 'Marajó', 'PORTEL': 'Marajó',
  'SALVATERRA': 'Marajó', 'SANTA CRUZ DO ARARI': 'Marajó', 'SÃO SEBASTIÃO DA BOA VISTA': 'Marajó',
  'SOURE': 'Marajó',
  // Rio Caeté (15)
  'AUGUSTO CORRÊA': 'Rio Caeté', 'BONITO': 'Rio Caeté', 'BRAGANÇA': 'Rio Caeté',
  'CACHOEIRA DO PIRIÁ': 'Rio Caeté', 'CAPANEMA': 'Rio Caeté', 'NOVA TIMBOTEUA': 'Rio Caeté',
  'PEIXE-BOI': 'Rio Caeté', 'PRIMAVERA': 'Rio Caeté', 'QUATIPURU': 'Rio Caeté',
  'SALINÓPOLIS': 'Rio Caeté', 'SANTA LUZIA DO PARÁ': 'Rio Caeté', 'SANTARÉM NOVO': 'Rio Caeté',
  'SÃO JOÃO DE PIRABAS': 'Rio Caeté', 'TRACUATEUA': 'Rio Caeté', 'VISEU': 'Rio Caeté',
  // Rio Capim (16)
  'ABEL FIGUEIREDO': 'Rio Capim', 'AURORA DO PARÁ': 'Rio Capim', 'BUJARU': 'Rio Capim',
  'CAPITÃO POÇO': 'Rio Capim', 'CONCÓRDIA DO PARÁ': 'Rio Capim', 'DOM ELISEU': 'Rio Capim',
  'GARRAFÃO DO NORTE': 'Rio Capim', 'IPIXUNA DO PARÁ': 'Rio Capim', 'IRITUIA': 'Rio Capim',
  'MÃE DO RIO': 'Rio Capim', 'NOVA ESPERANÇA DO PIRIÁ': 'Rio Capim', 'OURÉM': 'Rio Capim',
  'PARAGOMINAS': 'Rio Capim', 'RONDON DO PARÁ': 'Rio Capim', 'TOMÉ-AÇU': 'Rio Capim',
  'ULIANÓPOLIS': 'Rio Capim',
  // Tapajós (6)
  'AVEIRO': 'Tapajós', 'ITAITUBA': 'Tapajós', 'JACAREACANGA': 'Tapajós', 'NOVO PROGRESSO': 'Tapajós',
  'RURÓPOLIS': 'Tapajós', 'TRAIRÃO': 'Tapajós',
  // Tocantins (11)
  'ABAETETUBA': 'Tocantins', 'ACARÁ': 'Tocantins', 'BAIÃO': 'Tocantins', 'BARCARENA': 'Tocantins',
  'CAMETÁ': 'Tocantins', 'IGARAPÉ-MIRI': 'Tocantins', 'LIMOEIRO DO AJURU': 'Tocantins',
  'MOCAJUBA': 'Tocantins', 'MOJU': 'Tocantins', 'OEIRAS DO PARÁ': 'Tocantins', 'TAILÂNDIA': 'Tocantins',
  // Xingu (10)
  'ALTAMIRA': 'Xingu', 'ANAPU': 'Xingu', 'BRASIL NOVO': 'Xingu', 'MEDICILÂNDIA': 'Xingu',
  'PACAJÁ': 'Xingu', 'PLACAS': 'Xingu', 'PORTO DE MOZ': 'Xingu', 'SENADOR JOSÉ PORFÍRIO': 'Xingu',
  'URUARÁ': 'Xingu', 'VITÓRIA DO XINGU': 'Xingu',
};

// Distritos que aparecem no SIGAA como se fossem municípios → município-sede,
// mais grafias erradas do próprio SIGAA → nome oficial do IBGE.
// Sem isso o município some da contagem: ele não casa com MUN_RI, cai fora do
// Pará e deixa de contar no RUS13 (municípios atendidos) e no mapa das RIs.
const MUN_CANON = {
  'MOSQUEIRO': 'BELÉM', 'OUTEIRO': 'BELÉM', 'ICOARACI': 'BELÉM',
  'MIRASSELVAS': 'CAPANEMA',
  // Vila na ilha de mesmo nome, no município de Maracanã (RI Guamá).
  'ALGODOAL': 'MARACANÃ',
  // O SIGAA grava no plural; o nome oficial é "Eldorado do Carajás" (RI Carajás).
  'ELDORADO DOS CARAJÁS': 'ELDORADO DO CARAJÁS',
  // O SIGAA gravou só "FLORESTA" com estado Pará (EV349-2026, cujo título fala
  // em Floresta do Araguaia, RI Araguaia). O dicionário casa só pelo nome: se um
  // dia aparecer a Floresta de outro estado, ela precisa de tratamento à parte.
  'FLORESTA': 'FLORESTA DO ARAGUAIA',
};

// Município-sede de cada campus da UFRA (nome do campus como em dados.json → chave de MUN_RI).
// Base do eixo "sede × fora da sede" da página Territorialização (territorio.js).
const CAMPUS_SEDE = {
  'Belém': 'BELÉM', 'Capanema': 'CAPANEMA', 'Capitão Poço': 'CAPITÃO POÇO',
  'Paragominas': 'PARAGOMINAS', 'Parauapebas': 'PARAUAPEBAS', 'Tomé-Açu': 'TOMÉ-AÇU',
};

if (typeof module !== 'undefined') module.exports = { MUN_RI, MUN_CANON, CAMPUS_SEDE };
