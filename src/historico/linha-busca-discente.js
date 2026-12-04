// A LINHA DE RESULTADO da busca de discente do SIGAA — e o que pode sair dela.
//
// POR QUE EXISTE
// "Está na pós" responde metade da pergunta. Para corrigir um número e para
// conversar com a Propesp interessa QUAL programa e se é mestrado ou doutorado.
// Isso não está na ficha: a ficha da pós traz matrícula, sexo, cor/raça, forma
// de ingresso e deficiência, e não traz o curso. Está na linha da tabela de
// resultado da busca — aquela com a seta de "selecionar" —, que até 01/12/2026
// era lida só para contar quantas linhas havia.
//
// A REGRA DE QUE SAI E QUE NÃO SAI
// A linha inteira tem nome e matrícula. Daqui sai SÓ o que não identifica:
// curso/programa, nível e situação, escolhidos pelo RÓTULO da coluna. Nome,
// matrícula, CPF, e-mail e documento são recusados pela lista `RECUSADAS`, e
// não por confiar na ordem das colunas — o SIGAA já mudou ordem de coluna antes.
//
// Programa é vínculo acadêmico, não dado sensível do art. 5º II: entra em
// contagem agregada, como o nível. Nada disto sai ao lado de um nome.

// Colunas que nunca saem desta função.
//
// "ALUNO" ENTROU DEPOIS, E ERA O NOME (01/12/2026). Eu escrevi esta lista
// supondo que a coluna do nome se chamasse "Nome". Ao rodar de verdade, o
// cabeçalho da busca na pós veio assim:
//     | Matrícula | | Aluno | Nome Social | Status |
// Ou seja: a coluna do nome chama-se "Aluno", passava pela peneira, e a função
// a devolvia como coluna publicável. Não vazou — quem chama pede o programa, e
// programa não casa com "Aluno" —, mas a função prometia o que não cumpria.
//
// A lição ficou na lista: recusar por SEMELHANÇA de rótulo é frágil, porque
// depende de adivinhar como o SIGAA chama as coisas. Por isso, além da peneira,
// `colunasPublicaveis` passou a aceitar só os rótulos que estão em PERMITIDAS.
const RECUSADAS = /nome|aluno|discente|matr[íi]cula|cpf|e-?mail|identidade|documento|passaporte/i;

// A lista do que PODE sair. Rótulo desconhecido fica de fora por padrão: é o
// contrário da peneira, e é o que impede uma coluna nova do SIGAA de sair sem
// ninguém ter decidido que ela pode.
const PERMITIDAS = /^(curso|programa|curso\s*\/\s*programa|n[íi]vel|situa[çc][ãa]o|status)$/i;

// Rótulos que, quando existem, carregam o programa. Em ordem de preferência.
const ROTULOS_DE_PROGRAMA = ['Curso', 'Programa', 'Curso/Programa', 'Curso / Programa'];

/**
 * Lê a linha de resultado da página (precisa de uma page do Playwright).
 * Devolve { cabecalho: [...], valores: [...] } ou null se não houver resultado.
 */
function lerLinhaDaBusca(page) {
  return page.evaluate(() => {
    const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const seta = document.querySelector('input[type=image][src*="seta.gif"]');
    const tabela = seta && seta.closest('table');
    if (!tabela) return null;
    const cabecalho = [...tabela.querySelectorAll('th')].map((c) => limpa(c.innerText));
    const linha = seta.closest('tr');
    const valores = [...linha.querySelectorAll(':scope > td')].map((c) => limpa(c.innerText));
    return { cabecalho, valores };
  });
}

// ── o programa está na FICHA, campo "Curso" ────────────────────────────────
// Descoberto olhando os rótulos da ficha da pós em 01/12/2026 (modo --rotulos
// de scripts/sondar-programas-pos.js). A linha de resultado não tem curso
// nenhum; a ficha tem "Curso:" — e tem também RG, título de eleitor, nome dos
// pais, endereço e telefone, que esta função NÃO lê. Lê um campo, pelo rótulo.
const RX_CURSO = /^Curso$/i;
// A forma de ingresso diz se a pessoa é ALUNO ESPECIAL — matriculada em
// disciplina, não no programa, e por isso com o campo "Curso" em branco.
const RX_INGRESSO = /^Forma de Ingresso$/i;

function lerCursoDaFicha(page) {
  return page.evaluate((fonte) => {
    const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const rx = new RegExp(fonte, 'i');
    const cels = [...document.querySelectorAll('td, th')];
    const rot = cels.find((c) => rx.test(limpa(c.innerText).replace(/:$/, '')));
    const prox = rot && rot.nextElementSibling;
    const v = prox ? limpa(prox.innerText).slice(0, 160) : null;
    return v || null;
  }, RX_CURSO.source);
}

/** A forma de ingresso, pelo rótulo. Um campo, como o curso — nada mais. */
function lerFormaDeIngressoDaFicha(page) {
  return page.evaluate((fonte) => {
    const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const rx = new RegExp(fonte, 'i');
    const cels = [...document.querySelectorAll('td, th')];
    const rot = cels.find((c) => rx.test(limpa(c.innerText).replace(/:$/, '')));
    const prox = rot && rot.nextElementSibling;
    const v = prox ? limpa(prox.innerText).slice(0, 80) : null;
    return v || null;
  }, RX_INGRESSO.source);
}

/** Só as colunas publicáveis, como { rótulo: valor }. */
function colunasPublicaveis(linha) {
  if (!linha || !Array.isArray(linha.cabecalho)) return {};
  const fora = {};
  linha.cabecalho.forEach((rot, i) => {
    if (!rot || RECUSADAS.test(rot)) return;
    if (!PERMITIDAS.test(rot)) return;   // o que não foi autorizado não sai
    const v = (linha.valores || [])[i];
    if (v) fora[rot] = v;
  });
  return fora;
}

/** O programa, pelo rótulo que existir. Sem rótulo conhecido, devolve null. */
function programaDaLinha(linha) {
  const cols = colunasPublicaveis(linha);
  for (const r of ROTULOS_DE_PROGRAMA) if (cols[r]) return cols[r];
  return null;
}

/**
 * MESTRADO ou DOUTORADO a partir do texto do programa.
 * null quando a linha não diz — e null tem de ser dito, não virar "mestrado"
 * por ser o caso mais comum.
 */
function nivelDoTexto(texto) {
  const t = String(texto || '').toUpperCase();
  if (/DOUTORAD/.test(t)) return 'DOUTORADO';
  if (/MESTRAD/.test(t)) return 'MESTRADO';
  return null;
}

// ── o campo "Curso" da pós carrega QUATRO informações ──────────────────────
// Visto na tela em 01/12/2026. Dois formatos reais:
//   MESTRADO EM AGRONOMIA/PPGAGRO - BELÉM
//   MESTRADO PROFISSIONAL EM ADMINISTRAÇÃO PÚBLICA - PROFIAP/PROFIAP - TOMÉ-AÇU
// Ou seja: <nível e nome do programa>/<sigla> - <campus>.
//
// Contar a string crua separa o que deveria somar: mestrado e doutorado do
// mesmo PPGAGRO viram duas linhas sem jeito de juntar por programa ou por
// campus. Daí esta função.
//
// O campus sai pelo ÚLTIMO " - " (com espaços). "TOMÉ-AÇU" não se parte porque
// o hífen dele não tem espaço em volta — foi o caso que mostrou que separar
// por hífen simples quebraria.
function partesDoCurso(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;

  let resto = t;
  let campus = null;
  const corte = resto.lastIndexOf(' - ');
  if (corte > 0) {
    const cauda = resto.slice(corte + 3).trim();
    // SEGUNDO FORMATO DO CAMPO CURSO, visto em 04/12/2026 ao varrer as acoes
    // novas: "MESTRADO - PROGRAMA DE POS-GRADUACAO EM AGRONOMIA", sem sigla e
    // sem campus. Cortar no ultimo " - " fazia o nome do PROGRAMA virar campus,
    // e o relatorio listava "Programa de Pos-Graduacao em Agronomia" como se
    // fosse um lugar — em 12 pessoas. Um campus nunca se chama assim, entao a
    // cauda so vira campus quando NAO parece nome de programa.
    if (cauda && !/PROGRAMA|P[ÓO]S-? ?GRADUA/i.test(cauda)) {
      campus = cauda || null;
      resto = resto.slice(0, corte).trim();
    }
  }

  let sigla = null;
  const barra = resto.lastIndexOf('/');
  if (barra > 0) {
    sigla = resto.slice(barra + 1).trim() || null;
    resto = resto.slice(0, barra).trim();
  }

  // O que sobra é "<NÍVEL> EM <NOME>" — ou só o nome, quando o nível não é dito.
  const nivel = nivelDoTexto(resto);
  let nome = resto;
  const m = resto.match(/\bEM\s+(.+)$/i);
  if (nivel && m) nome = m[1].trim();

  return { nivel, nome: nome || null, sigla, campus, texto: t };
}

/** O nível olhando o programa e, se ele não disser, as outras colunas. */
function nivelDaLinha(linha) {
  const cols = colunasPublicaveis(linha);
  return nivelDoTexto(programaDaLinha(linha)) || nivelDoTexto(Object.values(cols).join(' '));
}

module.exports = {
  RECUSADAS, PERMITIDAS, ROTULOS_DE_PROGRAMA,
  lerLinhaDaBusca, lerCursoDaFicha, lerFormaDeIngressoDaFicha, colunasPublicaveis, programaDaLinha, partesDoCurso, nivelDoTexto, nivelDaLinha,
};
