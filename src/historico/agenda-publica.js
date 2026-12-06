// Leitor do portal PÚBLICO de extensão do SIGAA — a agenda do que está com
// inscrição aberta.
//
// É outro caminho, e muito mais leve, do que o resto da coleta deste projeto:
// aqui não há login, não há sessão, não há Playwright e não há disputa pela
// trava do SIGAA. São duas páginas públicas que respondem a um `fetch` simples
// (conferido em 03/12/2026, HTTP 200). Por isso esta coleta pode rodar todo dia
// sem atrapalhar os robôs pesados.
//
// AS DUAS PÁGINAS
//   lista    — quem está com inscrição aberta, com prazo e vagas
//   detalhe  — tudo sobre uma ação, por link permanente com o id interno
//
// O id da lista (`idAtividadeExtensaoSelecionada`) é o MESMO `sigaa_id` que
// acoes_historicas já guarda. É por ele que a agenda e o acervo se encontram.
//
// FUNÇÕES PURAS: `lerLista` e `lerDetalhe` recebem HTML em texto e não tocam a
// rede — testadas contra amostras gravadas em tests/amostras/.

const URL_LISTA = 'https://sigaa.ufra.edu.br/sigaa/public/extensao/paginaListaPeriodosInscricoesAtividadesPublico.jsf?aba=p-extensao';
const URL_DETALHE = (id) => `https://sigaa.ufra.edu.br/sigaa/link/public/extensao/visualizacaoAcaoExtensao/${id}`;
const AGENTE = 'Observatorio-Extensao-UFRA/1.0 (+https://github.com/ufra/observatorio-extensao)';

// O SIGAA mistura entidade numérica (&#231;) com nomeada (&Ecirc;), e usa as
// maiúsculas acentuadas porque grava quase tudo em caixa-alta. Faltar uma aqui
// não quebra nada: ela só aparece crua na tela, como "CI&Ecirc;NCIAS".
const NOMEADAS = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', agrave: 'à', atilde: 'ã', acirc: 'â', eacute: 'é', ecirc: 'ê',
  egrave: 'è', iacute: 'í', icirc: 'î', oacute: 'ó', otilde: 'õ', ocirc: 'ô',
  uacute: 'ú', ucirc: 'û', uuml: 'ü', ccedil: 'ç', ntilde: 'ñ',
  Aacute: 'Á', Agrave: 'À', Atilde: 'Ã', Acirc: 'Â', Eacute: 'É', Ecirc: 'Ê',
  Iacute: 'Í', Oacute: 'Ó', Otilde: 'Õ', Ocirc: 'Ô', Uacute: 'Ú', Ccedil: 'Ç',
  ordm: 'º', ordf: 'ª', deg: '°', hellip: '…', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·',
};

function decodificar(texto) {
  return String(texto ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, n) => (n in NOMEADAS ? NOMEADAS[n] : m));
}

// HTML → texto limpo, com os espaços colapsados.
function limpar(html) {
  return decodificar(String(html ?? '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

// "04/12/2026" → "2026-12-04". Qualquer outra coisa → null.
// A data vira texto no formato do banco SEM passar por Date: ver a explicação
// do fuso em src/historico/mes-do-inicio.js.
function paraISO(br) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(br ?? '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function inteiro(texto) {
  const m = /-?\d+/.exec(String(texto ?? '').replace(/\./g, ''));
  return m ? Number(m[0]) : null;
}

// ── A lista de inscrições abertas ────────────────────────────────────────────
// Cada linha é um <tr class="linhaPar|linhaImpar"> com, nesta ordem:
//   título + "Coordenação: NOME" | tipo | prazo | total | aprovadas |
//   pendentes | restantes | ... | link com o id interno
function lerLista(html) {
  const linhas = String(html ?? '').match(/<tr class="linha(?:Par|Impar)"[\s\S]*?<\/tr>/g) || [];
  const saida = [];

  for (const linha of linhas) {
    const idM = /idAtividadeExtensaoSelecionada'\s*:\s*'(\d+)'/.exec(linha);
    if (!idM) continue;

    const tituloM = /<span style="font-weight: bold;">([\s\S]*?)<\/span>/.exec(linha);
    const coordM = /Coordena(?:&#231;|ç)(?:&#227;|ã)o:\s*([\s\S]*?)<\/i>/.exec(linha);
    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => limpar(m[1]));

    // A 2ª célula é o tipo e a 3ª o prazo; as quatro de números vêm depois.
    const tipo = (celulas[1] || '').toUpperCase();
    const prazo = paraISO(celulas[2]);
    const numeros = celulas.slice(3, 7).map(inteiro);

    saida.push({
      sigaaId: idM[1],
      titulo: tituloM ? limpar(tituloM[1]) : null,
      coordenacao: coordM ? limpar(coordM[1]) : null,
      tipo: tipo === 'CURSO' || tipo === 'EVENTO' ? tipo : null,
      inscricaoAte: prazo,
      vagas: {
        total: numeros[0], aprovadas: numeros[1],
        pendentes: numeros[2], restantes: numeros[3],
      },
    });
  }

  return saida;
}

// ── O detalhe de uma ação ────────────────────────────────────────────────────
// A tela é uma tabela de pares <th>Rótulo:</th><td>valor</td>.
const ROTULOS = [
  [/^t[íi]tulo$/i, 'titulo'],
  [/^ano$/i, 'ano'],
  [/^p[úu]blico estimado$/i, 'publicoEstimado'],
  [/^n[ºo]?\s*discentes envolvidos$/i, 'discentesEnvolvidos'],
  [/^per[íi]odo (?:do evento|do curso|de realiza[çc][ãa]o)$/i, 'periodo'],
  [/^[áa]rea principal$/i, 'areaPrincipal'],
  [/^[áa]rea do cnpq$/i, 'areaCnpq'],
  [/^unidade proponente$/i, 'unidade'],
  [/^tipo$/i, 'tipo'],
  [/^munic[íi]pios de realiza[çc][ãa]o$/i, 'municipios'],
  [/^espa[çc]os de realiza[çc][ãa]o$/i, 'espacos'],
  [/^fonte de financiamento$/i, 'financiamento'],
  [/^tipo do (?:evento|curso)$/i, 'tipoEspecifico'],
  [/^carga hor[áa]ria$/i, 'cargaHoraria'],
  [/^quantidade de vagas$/i, 'vagasTotal'],
  [/^respons[áa]vel pela a[çc][ãa]o$/i, 'responsavel'],
];

function lerDetalhe(html) {
  const texto = String(html ?? '');
  const bruto = {};

  for (const m of texto.matchAll(/<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)) {
    const rotulo = limpar(m[1]).replace(/:\s*$/, '');
    const par = ROTULOS.find(([re]) => re.test(rotulo));
    if (par && bruto[par[1]] === undefined) bruto[par[1]] = limpar(m[2]);
  }

  // "04/12/2026 a 06/12/2026" — quando há uma data só, início e fim são iguais.
  const datas = (bruto.periodo || '').match(/\d{2}\/\d{2}\/\d{4}/g) || [];
  const inicio = paraISO(datas[0]);
  const fim = paraISO(datas[1]) || inicio;

  // Resumo: o parágrafo sob o <h3>/<h4> "Resumo". Pode não existir.
  const resumoM = /<h\d[^>]*>\s*Resumo\s*<\/h\d>([\s\S]*?)<h\d/i.exec(texto);

  // Equipe: a tabela <table id="tbEquipe">, uma pessoa por <tr>.
  //
  // O ENDEREÇO do retrato de cada membro vem junto (/shared/verFoto), e fica
  // guardado na tabela PRIVADA da agenda. O endereço em si não vai ao site:
  // scripts/baixar-retratos.js copia e encolhe a foto, e o site serve a cópia.
  // A PROEX autorizou o rosto da coordenação em 03/12/2026 e, por escrito, o
  // da equipe inteira em 06/12/2026 (informado pelo Celso). Contato — e-mail
  // e telefone — continua sem ser lido, nem aqui nem em lugar nenhum.
  // ATENÇÃO: cada membro é uma TABELA inteira, todas com o mesmo id="tbEquipe"
  // (id repetido é HTML inválido, mas é o que o SIGAA serve). Pegar só a
  // primeira devolvia 1 pessoa de 13.
  const equipe = [];
  for (const bloco of texto.match(/<table[^>]*id="tbEquipe"[\s\S]*?<\/table>/gi) || []) {
    const nomeM = /<span class="nome">([\s\S]*?)(?:<br|<\/span>)/i.exec(bloco);
    const catM = /Categoria:\s*([\s\S]*?)<br/i.exec(bloco);
    const funM = /Fun(?:&#231;|ç)(?:&#227;|ã)o\s*:\s*([\s\S]*?)(?:<br|<\/)/i.exec(bloco);
    const fotoM = /<img[^>]+src="(\/shared\/verFoto[^"]*)"/i.exec(bloco);
    const nome = nomeM ? limpar(nomeM[1]) : null;
    if (nome) {
      equipe.push({
        nome,
        categoria: catM ? limpar(catM[1]) : null,
        funcao: funM ? limpar(funM[1]) : null,
        foto: fotoM ? `https://sigaa.ufra.edu.br${decodificar(fotoM[1])}` : null,
      });
    }
  }

  // "Lista de Fotos": fotos REAIS da ação, subidas por quem a coordenou. São a
  // primeira escolha de capa do feed — melhor do que qualquer imagem gerada,
  // porque registram o que de fato aconteceu.
  const fotos = [];
  const blocoFotos = /<table[^>]*id="form:dtFotos"[\s\S]*?<\/table>/i.exec(texto);
  if (blocoFotos) {
    for (const m of blocoFotos[0].matchAll(/href="(\/sigaa\/ver(?:Arquivo|Foto)[^"]*)"/gi)) {
      const caminho = decodificar(m[1]);
      if (!fotos.includes(caminho)) fotos.push(`https://sigaa.ufra.edu.br${caminho}`);
    }
  }

  return {
    titulo: bruto.titulo || null,
    ano: inteiro(bruto.ano),
    tipo: (bruto.tipo || '').toUpperCase() || null,
    tipoEspecifico: bruto.tipoEspecifico || null,
    periodoInicio: inicio,
    periodoFim: fim,
    areaPrincipal: bruto.areaPrincipal || null,
    areaCnpq: bruto.areaCnpq || null,
    unidade: bruto.unidade || null,
    municipio: (bruto.municipios || '').split(',')[0].trim() || null,
    espaco: bruto.espacos || null,
    financiamento: bruto.financiamento || null,
    cargaHoraria: inteiro(bruto.cargaHoraria),
    vagasTotal: inteiro(bruto.vagasTotal),
    publicoEstimado: inteiro(bruto.publicoEstimado),
    responsavel: bruto.responsavel || null,
    resumo: resumoM ? limpar(resumoM[1]) : null,
    equipe,
    fotos,
  };
}

// ── A ida à rede ─────────────────────────────────────────────────────────────
// `buscar` entra por fora para o teste poder rodar sem internet.
// Um minuto por página: uma página que não responde vira erro com nome, em vez
// de segurar a passada do dia parada.
const ESPERA_PAGINA_MS = 60 * 1000;
async function baixar(url, buscar = fetch) {
  const r = await buscar(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(ESPERA_PAGINA_MS) });
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`);
  return r.text();
}

// A agenda inteira: a lista, e o detalhe de cada uma.
// Uma ação cujo detalhe falhar NÃO derruba a passada: ela volta só com o que a
// lista disse, e o erro fica registrado. Melhor meia ficha do que nenhuma.
async function buscarAgenda({ buscar = fetch, pausaMs = 400, aviso = () => {} } = {}) {
  const lista = lerLista(await baixar(URL_LISTA, buscar));
  const acoes = [];
  const erros = [];

  for (const item of lista) {
    try {
      const detalhe = lerDetalhe(await baixar(URL_DETALHE(item.sigaaId), buscar));
      acoes.push({ ...item, ...detalhe, titulo: item.titulo || detalhe.titulo });
    } catch (e) {
      erros.push({ sigaaId: item.sigaaId, erro: e.message });
      aviso(`detalhe de ${item.sigaaId} falhou: ${e.message}`);
      acoes.push(item);
    }
    if (pausaMs) await new Promise((r) => setTimeout(r, pausaMs));
  }

  return { acoes, erros, vistoEm: new Date().toISOString() };
}

// ── O catálogo público: busca por tipo e ano ─────────────────────────────────
// A lista de inscrições abertas só mostra quem está com inscrição aberta HOJE.
// Para saber o que está em execução — já começou e ainda não terminou, mesmo
// sem inscrição — existe a tela de consulta pública, que aceita tipo e ano e
// devolve TODAS as ações daquele ano (471 eventos de 2026, conferido em
// 03/12/2026). Ela não diz data nem situação: para isso é preciso o detalhe.
//
// É um formulário JSF: precisa do cookie de sessão e do campo ViewState que a
// própria página serve. Nada de login — só a cortesia de mandar de volta o que
// a página pediu.
const URL_BUSCA = 'https://sigaa.ufra.edu.br/sigaa/public/extensao/consulta_extensao.jsf';
const TIPOS_DA_BUSCA = { PROGRAMA: '1', PROJETO: '2', CURSO: '3', EVENTO: '4', 'PRESTACAO DE SERVICOS': '5', PRODUTO: '6' };

// Cada linha: "ANO - TÍTULO" | tipo | sigla do departamento, e o id no link.
function lerBusca(html) {
  const linhas = String(html ?? '').match(/<tr class="linha(?:Par|Impar)"[\s\S]*?<\/tr>/g) || [];
  const saida = [];

  for (const linha of linhas) {
    const idM = /idAtividadeExtensaoSelecionada'\s*:\s*'(\d+)'/.exec(linha)
      || /idAtividadeExtensaoSelecionada[^0-9]{0,20}(\d+)/.exec(linha);
    if (!idM) continue;

    const celulas = [...linha.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => limpar(m[1]));
    // A 1ª célula é "ANO - TÍTULO", mas na PRIMEIRA linha da tabela o SIGAA
    // cola um pedaço de script dentro da célula ("function dpf(f) {var adp…").
    // Por isso o ano é procurado onde estiver, e não só no começo.
    const primeira = celulas[0] || '';
    const anoTitulo = /(\d{4})\s*-\s*(\S[\s\S]*)$/.exec(primeira);

    saida.push({
      sigaaId: idM[1],
      ano: anoTitulo ? Number(anoTitulo[1]) : null,
      titulo: anoTitulo ? anoTitulo[2].trim() : primeira || null,
      tipo: (celulas[1] || '').toUpperCase() || null,
      departamento: celulas[2] || null,
    });
  }

  return saida;
}

// O formulário de busca, uma passada: devolve o HTML da resposta.
async function buscarNoCatalogo({ tipo, ano }, buscar = fetch) {
  const inicial = await buscar(URL_BUSCA, { headers: { 'User-Agent': AGENTE } });
  if (!inicial.ok) throw new Error(`${URL_BUSCA} respondeu ${inicial.status}`);
  const html = await inicial.text();
  const cookie = String(inicial.headers.get('set-cookie') || '').split(';')[0];
  const vs = /javax\.faces\.ViewState"[^>]*value="([^"]*)"/.exec(html);

  const codigo = TIPOS_DA_BUSCA[tipo];
  if (!codigo) throw new Error(`tipo "${tipo}" não existe na busca pública`);

  const corpo = new URLSearchParams({
    formBuscaAtividade: 'formBuscaAtividade',
    'formBuscaAtividade:selectBuscaTipoAtividade': 'on',
    'formBuscaAtividade:buscaTipoAcao': codigo,
    'formBuscaAtividade:selectBuscaAno': 'on',
    'formBuscaAtividade:buscaAno': String(ano),
    'formBuscaAtividade:btBuscar': 'Buscar',
    'javax.faces.ViewState': vs ? vs[1] : 'j_id1',
  });

  const r = await buscar(URL_BUSCA, {
    method: 'POST',
    headers: {
      'User-Agent': AGENTE,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: corpo.toString(),
  });
  if (!r.ok) throw new Error(`busca ${tipo}/${ano} respondeu ${r.status}`);
  return r.text();
}

// O catálogo de vários tipos e anos, já sem repetição de id.
async function buscarCatalogo({ tipos = ['CURSO', 'EVENTO'], anos = [], buscar = fetch, pausaMs = 400, aviso = () => {} } = {}) {
  const porId = new Map();
  const erros = [];

  for (const ano of anos) {
    for (const tipo of tipos) {
      try {
        const achados = lerBusca(await buscarNoCatalogo({ tipo, ano }, buscar));
        for (const a of achados) if (!porId.has(a.sigaaId)) porId.set(a.sigaaId, a);
        aviso(`catálogo ${tipo} ${ano}: ${achados.length} ações`);
      } catch (e) {
        erros.push({ tipo, ano, erro: e.message });
        aviso(`catálogo ${tipo} ${ano} falhou: ${e.message}`);
      }
      if (pausaMs) await new Promise((r) => setTimeout(r, pausaMs));
    }
  }

  return { acoes: [...porId.values()], erros };
}

module.exports = {
  URL_LISTA, URL_DETALHE, URL_BUSCA, lerLista, lerDetalhe, buscarAgenda,
  lerBusca, buscarNoCatalogo, buscarCatalogo, baixar,
  limpar, paraISO, decodificar, inteiro,
};
