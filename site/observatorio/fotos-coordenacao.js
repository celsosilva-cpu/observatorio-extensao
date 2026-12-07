// Foto de quem coordena, para o avatar circular dos rankings de eventos.
//
// Como funciona: o dados.json traz o NOME do coordenador em cada ação (campo
// `coord`), escrito como o SIGAA grava. Aqui esse nome vira uma chave estável
// — sem acento, em maiúsculas, espaços colapsados — e a chave aponta para o
// arquivo em `fotos/`. Assim um acento a mais ou a menos no cadastro não
// quebra a associação.
//
// Quem não tem foto NÃO fica com um buraco: entra um círculo com as iniciais,
// no mesmo tamanho. Dez linhas com o mesmo peso visual, e a ausência de foto
// não vira destaque involuntário.
//
// Para acrescentar alguém: recorte a foto em quadrado, salve em
// `site/observatorio/fotos/<slug>.webp` (160×160 basta — as atuais têm 4 a 7 KB)
// e some uma linha ao mapa abaixo. Nada mais precisa mudar.
//
// Dado pessoal: isto publica o rosto de pessoas identificadas num site aberto.
// O nome de quem coordena já era público no painel; a imagem é um passo a mais.
// Incluídas em 07/11/2026 a pedido da PROEX.
//
// 03/12/2026: a PROEX autorizou também o uso do RETRATO DE PERFIL DO SIGAA de
// quem coordena, que o portal público serve sem senha. Quem não está no mapa
// abaixo passou a aparecer por ali (scripts/baixar-retratos.js copia e encolhe;
// o feed usa). Este mapa continua valendo e GANHA do retrato do SIGAA: são
// fotos escolhidas e recortadas à mão, melhores do que a do cadastro.
(function (raiz) {
  const FOTOS = {
    'GILSON SERGIO BASTOS DE MATOS': 'gilson-sergio-bastos-de-matos.webp',
    'RAIMUNDO THIAGO LIMA DA SILVA': 'raimundo-thiago-lima-da-silva.webp',
    'AYRES FRAN DA SILVA E SILVA':   'ayres-fran-da-silva-e-silva.webp',
    'GRACIALDA COSTA FERREIRA':      'gracialda-costa-ferreira.webp',
    // 15/11/2026, a pedido da PROEX, com a página de Cursos.
    'MARCUS DE BARROS BRAGA':          'marcus-de-barros-braga.webp',
    'JEFFERSON LUIS DA SILVA CARDOSO': 'jefferson-luis-da-silva-cardoso.webp',
    'WALBER GONCALVES DE ABREU':       'walber-goncalves-de-abreu.webp',
    'THAISA PEGORARO COMASSETTO':      'thaisa-pegoraro-comassetto.webp',
    'EULALIA CARVALHO DA MATA':        'eulalia-carvalho-da-mata.webp',
    // 07/12/2026, a pedido do Celso, para o ranking de Cursos.
    'MARCELO SPITZNER':                'marcelo-spitzner.webp',
    // 15/11/2026 — coordenações de Prestação de Serviços
    'ANDREA MAGALHAES BEZERRA':        'andrea-magalhaes-bezerra.webp',
    'DEBORAH MARA COSTA DE OLIVEIRA':  'deborah-mara-costa-de-oliveira.webp',
    'ANA PAULA MARTINS ALVES SALGADO': 'ana-paula-martins-alves-salgado.webp',
    'TADEU JUNIOR DE CASTRO GONCALVES': 'tadeu-junior-de-castro-goncalves.webp',
    // 15/11/2026 — coordenações de Produtos
    'SALMA SARATY DE CARVALHO':        'salma-saraty-de-carvalho.webp',
    'ANTONIA BENEDITA DA SILVA BRONZE': 'antonia-benedita-da-silva-bronze.webp',
  };

  // "Ayres Fran da Silva e Silva" → "AYRES FRAN DA SILVA E SILVA"
  function chaveNome(nome) {
    return String(nome || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function fotoDeCoordenador(nome) {
    const arq = FOTOS[chaveNome(nome)];
    return arq ? 'fotos/' + arq : null;
  }

  // Primeiro nome + último sobrenome, pulando as partículas: "Ayres Fran da
  // Silva e Silva" → "AS". Um nome só devolve uma letra, e vazio devolve nada
  // (o círculo fica liso em vez de mostrar um traço solto).
  function iniciaisDe(nome) {
    const PARTICULAS = ['DA', 'DE', 'DO', 'DAS', 'DOS', 'E'];
    const partes = chaveNome(nome).split(' ').filter((p) => p && !PARTICULAS.includes(p));
    if (!partes.length) return '';
    if (partes.length === 1) return partes[0][0];
    return partes[0][0] + partes[partes.length - 1][0];
  }

  raiz.FotosCoordenacao = { fotoDeCoordenador, iniciaisDe, chaveNome, FOTOS };
  if (typeof module !== 'undefined') module.exports = raiz.FotosCoordenacao;
})(typeof window !== 'undefined' ? window : globalThis);
