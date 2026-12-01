// Listas NOMINAIS de equipe e de público-alvo, para a área restrita.
//
// POR QUE ISTO NÃO ESTÁ NA PÁGINA PÚBLICA DE RELATÓRIOS
// A régua do site (scripts/gerar-relatorios.js, seção 2, guardada por
// tests/relatorios.test.js) é: sai com NOME só quem exerce função pública na
// ação — a coordenação e os servidores. Estudante, membro externo e público
// saem só em CONTAGEM, porque um site aberto, cruzado com as páginas de perfil,
// poderia revelar característica pessoal de quem não exerce função pública.
// Essa régua continua valendo e não foi afrouxada.
//
// O que muda aqui é só QUEM VÊ: estas listas saem atrás do login da área
// restrita, com permissão própria ('listas.nominais') e com o nome de quem
// emitiu no registro de atividades. Decisão de Celso Cardoso Silva em
// 30/11/2026, depois de comparar as duas saídas.
//
// ── TRÊS REGISTROS, DOIS COM NOME GUARDADO ─────────────────────────────────
// O SIGAA tem três telas de pessoas na ação, e o vocabulário do projeto as
// separa de propósito (não trocar os termos):
//
//   Membros de equipe   CCEP → Selecionar Membros da Ação → "Membro de equipe
//                       organizadora". NOME GUARDADO em acao_pessoa.
//   Público-alvo        a mesma tela, tabela "Público alvo". NOME GUARDADO em
//                       acao_pessoa.
//   Participantes       CCEP → Emitir Certificação/Declaração (participantes)
//                       → "Lista de Participantes". É a única com CPF — e dela
//                       o projeto guarda SÓ o resumo do CPF e a categoria
//                       (pessoa_categoria), nunca o nome. Logo: não há lista
//                       nominal de Participantes para emitir, e inventar uma a
//                       partir do público-alvo seria dar um nome de tela a
//                       dados de outra.
//
// Por isso aqui só existem duas listas. Quem precisar da terceira precisa antes
// de uma coleta que guarde aquele nome — decisão que não está tomada.
//
// ── A COLUNA NÍVEL (graduação ou pós) ──────────────────────────────────────
// Pedido de Celso Cardoso Silva em 30/11/2026, junto com a separação da pós nos
// cartões do site. Vem da tabela perfil_discente, onde o nome está embaralhado:
// o servidor embaralha o nome da lista com a mesma chave e procura. Sem a chave
// (CPF_HASH_KEY) não há casamento nenhum — e nesse caso a coluna NÃO SAI, em vez
// de sair inteira em branco fingindo que ninguém foi encontrado.
//
// Nível não é dado sensível: a regra do art. 5º II que acompanha a coleta de
// perfil cerca cor/raça, comunidade e deficiência, que ficam em contagem
// agregada e nunca ao lado de um nome. Graduação ou pós é vínculo acadêmico, e é
// o que responde "esse estudante é da pós?" sem abrir nada além disso.
//
// Os quatro rótulos existem para não confundir três coisas diferentes:
//   Graduação / Pós-graduação  achado no cadastro, com o nível que ele diz;
//   Fora do cadastro           procurado na graduação E na pós, não existe nos
//                              dois — o caso típico do público-alvo, que o
//                              SIGAA marca como discente sem ser;
//   Não verificado             nunca foi procurado. É ausência de trabalho
//                              nosso, não característica da pessoa, e misturar
//                              os dois faria o público inteiro parecer "fora do
//                              cadastro" quando ninguém olhou ainda.

const LISTAS = {
  membros: {
    rotulo: 'Membros de equipe',
    papel: 'Função na ação',
    oQueE: 'Quem organiza a ação, como o SIGAA registra na tabela "Membro de equipe organizadora".',
  },
  publico: {
    rotulo: 'Público-alvo',
    papel: 'Participação',
    oQueE: 'A tabela "Público alvo" da mesma tela. Atenção: no SIGAA ela vem com TODOS marcados como discente, e boa parte dessas pessoas não está no cadastro acadêmico da UFRA — não é a "Lista de Participantes", que é outra tela.',
  },
};

const CATEGORIAS = ['externo', 'docente', 'discente', 'servidor'];

// Erro que pode ser mostrado a quem pediu (mesma convenção de institucional.js).
function recusar(mensagem, status = 400) {
  const e = new Error(mensagem);
  e.paraQuemPediu = true;
  e.status = status;
  return e;
}

const texto = (v) => String(v == null ? '' : v).trim();

/**
 * Confere o pedido ANTES de tocar no banco, e devolve só o que vale.
 * Recusar cedo é o que impede um filtro digitado errado de virar uma lista
 * inteira por engano — com 130 mil linhas no público, "sem filtro" é diferente
 * de "filtro vazio por descuido".
 */
function validarPedido(cru = {}) {
  const lista = texto(cru.lista).toLowerCase();
  if (!LISTAS[lista]) {
    throw recusar('Escolha a lista: membros de equipe ou público-alvo.');
  }

  const ano = texto(cru.ano);
  if (ano && !/^\d{4}$/.test(ano)) throw recusar('O ano precisa ter quatro algarismos, como 2025.');

  const tipo = texto(cru.tipo).toUpperCase();

  const categoria = texto(cru.categoria).toLowerCase();
  if (categoria && !CATEGORIAS.includes(categoria)) {
    throw recusar('Categoria desconhecida. Vale externo, docente, discente ou servidor.');
  }

  // Códigos: aceita "EV001-2025, PJ112-2025" e também um por linha.
  const codigos = texto(cru.codigo || cru.codigos)
    .split(/[\s,;]+/).map((c) => c.toUpperCase()).filter(Boolean);

  // Pedir a lista TODA é legítimo (é o acervo inteiro da PROEX), mas tem de ser
  // dito de propósito: senão um campo que não foi preenchido vira o acervo.
  const tudo = Boolean(cru.tudo);
  if (!ano && !tipo && !codigos.length && !tudo) {
    throw recusar('Informe o ano, a modalidade ou os códigos — ou marque que quer a lista inteira.');
  }

  return { lista, ano, tipo, categoria, codigos, tudo };
}

/**
 * Resumo SEM NOME, para a tela mostrar o tamanho antes de alguém puxar os nomes.
 * `pessoas` são as linhas de acao_pessoa já filtradas.
 */
function resumir(pessoas, { chaveDeNome, nivelDe } = {}) {
  const linhas = pessoas || [];
  const acoes = new Set();
  const nomes = new Set();
  const porCategoria = { externo: 0, docente: 0, discente: 0, servidor: 0 };
  // Nível conta PESSOAS, não participações: a pergunta é "quantos da pós há
  // aqui", e quem está em cinco ações é um da pós, não cinco.
  const nivelPorPessoa = new Map();
  linhas.forEach((l) => {
    acoes.add(l.codigo);
    const k = chaveDeNome ? chaveDeNome(l.nome) : texto(l.nome).toUpperCase();
    if (k) nomes.add(k);
    if (porCategoria[l.categoria] != null) porCategoria[l.categoria]++;
    if (nivelDe && l.categoria === 'discente' && k && !nivelPorPessoa.has(k)) {
      nivelPorPessoa.set(k, chaveDoNivel(nivelDe(l.nome)));
    }
  });
  // "linhas" são participações, não pessoas: quem entrou em cinco ações são
  // cinco linhas e uma pessoa. Os dois números saem, porque confundir um com o
  // outro é o erro mais comum de quem lê estas listas.
  const fora = { linhas: linhas.length, acoes: acoes.size, pessoas: nomes.size, porCategoria };
  if (nivelDe) {
    const c = { graduacao: 0, pos: 0, foraDoCadastro: 0, naoVerificado: 0 };
    nivelPorPessoa.forEach((n) => {
      if (n === 'graduacao') c.graduacao++;
      else if (n === 'pos-graduacao') c.pos++;
      else if (n === 'fora-do-cadastro') c.foraDoCadastro++;
      else c.naoVerificado++;
    });
    fora.pessoasPorNivel = c;
  }
  return fora;
}

// ── nível de cada pessoa ────────────────────────────────────────────────────
// `nivelDe(nome)` devolve o que a tabela de perfil sabe: 'graduacao',
// 'pos-graduacao', 'fora-do-cadastro' (tem ficha, não é de nenhum dos dois) ou
// nada (nunca foi procurado).
const NIVEL_ROTULO = {
  graduacao: 'Graduação',
  'pos-graduacao': 'Pós-graduação',
  'fora-do-cadastro': 'Fora do cadastro',
  'nao-verificado': 'Não verificado',
};
const chaveDoNivel = (n) => (NIVEL_ROTULO[texto(n)] ? texto(n) : 'nao-verificado');
// Só discente recebe rótulo: docente, técnico e externo não têm nível acadêmico
// a dizer, e escrever "Não verificado" neles seria sugerir uma busca que nunca
// faria sentido fazer.
const rotuloDeNivel = (categoria, nivel) =>
  (categoria === 'discente' ? NIVEL_ROTULO[chaveDoNivel(nivel)] : '');

const COLUNAS_FIXAS = ['Nome', 'Categoria'];
const COLUNAS_DA_ACAO = ['Código', 'Título', 'Ano', 'Modalidade', 'Tipo', 'Campus', 'Situação', 'Coordenação'];

/**
 * Cabeçalho da lista: a coluna do papel muda de nome conforme a tabela de
 * origem, e "Nível" só entra quando há como preenchê-la (ver o cabeçalho).
 */
function colunasDe(lista, { comNivel } = {}) {
  return COLUNAS_FIXAS
    .concat(comNivel ? ['Nível'] : [])
    .concat([LISTAS[lista].papel], COLUNAS_DA_ACAO);
}

const CATEGORIA_ROTULO = { externo: 'Externo', docente: 'Docente', discente: 'Discente', servidor: 'Técnico' };

/**
 * Monta { colunas, linhas } no mesmo formato colunar dos relatórios do site.
 * `acoes` é um mapa código → dados da ação; `campusDe` traduz a unidade.
 * Linha de pessoa cujo código não está no mapa continua saindo: o nome é o
 * dado pedido, e esconder a linha por falta do título seria perder gente.
 */
function montarLinhas(pessoas, acoes = {}, { lista, campusDe, nivelDe } = {}) {
  const colunas = colunasDe(lista, { comNivel: Boolean(nivelDe) });
  const linhas = (pessoas || []).map((p) => {
    const a = acoes[p.codigo] || {};
    return [
      texto(p.nome),
      CATEGORIA_ROTULO[p.categoria] || texto(p.categoria),
    ].concat(nivelDe ? [rotuloDeNivel(p.categoria, nivelDe(p.nome))] : []).concat([
      texto(p.funcao),
      texto(p.codigo),
      texto(a.titulo),
      texto(a.ano),
      texto(a.tipo),
      texto(a.tipo_especifico),
      a.unidade && campusDe ? campusDe(a.unidade) : '',
      texto(a.situacao),
      texto(a.coordenacao),
    ]);
  });
  return { colunas, linhas };
}

/**
 * CSV no formato que o Excel em português abre sem configurar nada: ponto e
 * vírgula como separador e BOM no começo. É o mesmo de relatorios.html — se os
 * dois divergissem, a mesma pessoa abriria dois arquivos do mesmo sistema de
 * dois jeitos diferentes.
 */
function paraCsv({ colunas, linhas }) {
  const campo = (v) => {
    const s = String(v == null ? '' : v);
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const matriz = [colunas].concat(linhas);
  return '﻿' + matriz.map((l) => l.map(campo).join(';')).join('\r\n');
}

/** Nome do arquivo, previsível e sem acento: lista-ano-modalidade-data.csv */
function nomeDoArquivo(pedido, hoje = new Date()) {
  const partes = ['lista', pedido.lista === 'publico' ? 'publico-alvo' : 'membros-equipe'];
  if (pedido.ano) partes.push(pedido.ano);
  if (pedido.tipo) partes.push(pedido.tipo.toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''));
  if (pedido.categoria) partes.push(pedido.categoria);
  if (pedido.codigos.length === 1) partes.push(pedido.codigos[0].toLowerCase());
  partes.push(hoje.toISOString().slice(0, 10));
  return partes.join('-') + '.csv';
}

/** O que vai para o registro de atividades: o recorte e o tamanho, nunca um nome. */
function paraAuditoria(pedido, resumo) {
  return {
    lista: pedido.lista,
    ano: pedido.ano || null,
    modalidade: pedido.tipo || null,
    categoria: pedido.categoria || null,
    codigos: pedido.codigos.length ? pedido.codigos.slice(0, 20) : null,
    lista_inteira: pedido.tudo && !pedido.ano && !pedido.tipo && !pedido.codigos.length ? true : undefined,
    linhas: resumo.linhas,
    acoes: resumo.acoes,
    pessoas: resumo.pessoas,
  };
}

module.exports = {
  LISTAS, CATEGORIAS, CATEGORIA_ROTULO, NIVEL_ROTULO,
  validarPedido, resumir, colunasDe, montarLinhas, rotuloDeNivel, paraCsv, nomeDoArquivo, paraAuditoria,
};
