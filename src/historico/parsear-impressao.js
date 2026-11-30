// Leitor da página de impressão de uma ação do SIGAA: texto → campos.
//
// É daqui que sai quase tudo o que se sabe de cada ação — título, situação,
// coordenação, período, área, financiamento, carga horária, resumo, palavras-
// chave. O texto chega de `extrairTextoImpressao` (detalhamento.js), que anda
// pela página e devolve UMA LINHA POR LINHA DE TABELA, com as células separadas
// por tabulação ("Rótulo<TAB>valor"), mais os parágrafos soltos.
//
// Função pura, sem navegador: até 30/11/2026 ela morava dentro de
// detalhamento.js, que só carrega com o robô por perto, e por isso não tinha
// teste nenhum. Veio para cá do jeito que estava — nenhuma regra mudou — para
// ganhar tests/parsear-impressao.test.js. Mesmo caminho de parsear-turmas.js e
// de linhas-equipe.js.
//
// AS REGRAS, em ordem:
//   · linha com duas ou mais colunas: a primeira é o rótulo, a segunda o valor;
//   · o PRIMEIRO valor de cada campo vence — repetição mais abaixo é ignorada;
//   · "Resumo" e "Palavras-Chave" são campos LONGOS: juntam as linhas soltas
//     que vêm depois, até o próximo rótulo ou até um marcador de fim de seção;
//   · os marcadores de fim de seção (FIM_SECAO) existem porque, sem eles, o
//     resumo engolia a seção seguinte da página;
//   · os ODS são lidos das linhas soltas que começam com número, depois do
//     cabeçalho "Objetivos de Desenvolvimento Sustentável".
//
// LIMITE CONHECIDO: ODS em DUAS colunas ("4<TAB>Educação de Qualidade") não é
// capturado — a linha de duas colunas encerra o bloco de ODS antes de ser
// examinada. Hoje não faz falta: os ODS que vão para o banco vêm da outra
// tela (a "lupa", extrairCamposLupa), que sobrescreve este campo. Fica
// registrado em teste, para ser decisão de quem mexer e não surpresa.

function parsearVersaoImpressao(texto) {
  const dados = {};
  const CAMPOS = [
    [/^C[oó]digo$/i,                                   'codigo'],
    [/^T[ií]tulo$/i,                                   'titulo'],
    [/^Categoria$/i,                                   'categoria'],
    [/^Tipo\s+da\s+A[cç][aã]o$/i,                     'categoria'],
    [/^Tipo\s+do\s+Evento$/i,                          'tipoEvento'],
    [/^Tipo\s+do\s+Curso$/i,                           'tipoCurso'],
    [/^Tipo\s+do\s+Produto$/i,                         'tipoProduto'],
    [/^Tipo$/i,                                        'categoria'],
    [/^Ano$/i,                                         'ano'],
    [/^Situa[cç][aã]o$/i,                             'situacao'],
    [/^Per[ií]odo\s+de\s+Realiza[cç][aã]o$/i,        'periodoRealizacao'],
    [/^Per[ií]odo\s+do\s+Evento$/i,                   'periodoEvento'],
    [/^Per[ií]odo\s+do\s+Curso$/i,                    'periodoEvento'],
    [/^Unidade\s+Proponente$/i,                       'unidadeProponente'],
    [/^[ÁAa]rea\s+do\s+CNPq$/i,                      'areaCNPq'],
    [/^[ÁAa]rea\s+Tem[aá]tica\s+Principal$/i,        'areaPrincipal'],
    [/^[ÁAa]rea\s+Principal$/i,                      'areaPrincipal'],
    [/^Fonte\s+de\s+Financiamento$/i,                 'fonteFinanciamento'],
    [/^Carga\s+Hor[aá]ria$/i,                        'cargaHoraria'],
    [/^Coordena[cç][aã]o$/i,                         'coordenacao'],
    [/^Respons[aá]vel\s+Pela\s+A[cç][aã]o$/i,        'coordenacao'],
    [/^E-?mail\s*(?:do\s+Respons[aá]vel)?$/i,        'emailCoordenacao'],
    [/^Resumo$/i,                                     'resumo'],
    [/^Palavras[-\s]?Chave$/i,                       'palavrasChave'],
    [/^Objetivos?\s+de\s+Desenvolvimento\s+Sustent[aá]vel$/i, '_ods_header'],
  ];

  const CAMPOS_LONGOS = new Set([
    'resumo','palavrasChave',
  ]);

  // Marcadores de fim de seção: interrompem a coleta de campos longos.
  // Inclui os campos que NÃO coletamos mais (programação, objetivos, etc.) —
  // sem eles aqui, palavrasChave/resumo engoliriam o conteúdo seguinte.
  const FIM_SECAO = /^(Membros\s+da\s+Equipe|Discentes|Or[çc]amento|Voltar|SIGAA\s*\||Programa[cç][aã]o|Objetivos?\s+Gerais?|Objetivo\s+Geral|Resultados?\s+Esperados?|Justificativa|Metodologia|P[úu]blico[-\s]?Alvo)/i;

  function identificar(rotulo) {
    const r = rotulo.replace(/:$/, '').trim();
    for (const [re, campo] of CAMPOS) if (re.test(r)) return campo;
    return null;
  }

  function commit(campo, linhasValor) {
    if (!campo || dados[campo]) return;
    const v = linhasValor.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (v) dados[campo] = v;
  }

  const linhas = texto.split('\n');
  let campoAtual = null;
  let valorAtual = [];
  const odsLinhas = [];
  let emODS = false;

  for (const linha of linhas) {
    const partes = linha.split('\t').map(p => p.trim()).filter(p => p);
    if (!partes.length) continue;

    if (FIM_SECAO.test(partes[0])) {
      commit(campoAtual, valorAtual);
      campoAtual = null; valorAtual = []; emODS = false;
      continue;
    }

    if (partes.length >= 2) {
      commit(campoAtual, valorAtual);
      campoAtual = null; valorAtual = []; emODS = false;
      const campo = identificar(partes[0]);
      if (campo === '_ods_header') emODS = true;
      else if (campo) {
        if (CAMPOS_LONGOS.has(campo)) { campoAtual = campo; if (partes[1]) valorAtual = [partes[1]]; }
        else if (!dados[campo]) dados[campo] = partes[1];
      } else if (emODS && /^\d+/.test(partes[0])) {
        odsLinhas.push(`${partes[0]} - ${partes[1]}`);
      }
    } else {
      const unico = partes[0];
      const campo = identificar(unico);
      if (campo === '_ods_header') {
        commit(campoAtual, valorAtual); campoAtual = null; valorAtual = []; emODS = true;
      } else if (campo) {
        commit(campoAtual, valorAtual);
        campoAtual = CAMPOS_LONGOS.has(campo) ? campo : null;
        valorAtual = [];
        if (!CAMPOS_LONGOS.has(campo) && !dados[campo]) dados[campo] = '';
      } else if (emODS && /^\d+/.test(unico)) {
        odsLinhas.push(unico);
      } else if (campoAtual) {
        valorAtual.push(unico);
      }
    }
  }
  commit(campoAtual, valorAtual);
  if (odsLinhas.length) dados.ods = odsLinhas;
  return dados;
}

module.exports = { parsearVersaoImpressao };
