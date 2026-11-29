// Tradução entre o código da ação do SIGAA e a modalidade.
//
// O prefixo do código identifica a modalidade (descoberto empiricamente, e
// confirmado em 04/11/2026 na coleta de programas/projetos/prestações):
//   CR001-2025 = curso · EV136-2026 = evento · PD010-2026 = produto
//   PG001-2025 = programa · PJ001-2025 = projeto · PS033-2025 = prestação
// "PR" aparece em registros antigos de projeto.
//
// Os rótulos são exatamente os do filtro "Tipo da Ação" do SIGAA — a busca
// seleciona a opção por rótulo, então não podem ser "embelezados".
const PREFIXO_PARA_TIPO = {
  CR: 'CURSO',
  EV: 'EVENTO',
  PD: 'PRODUTO',
  PG: 'PROGRAMA',
  PR: 'PROJETO',
  PJ: 'PROJETO',
  PS: 'PRESTAÇÃO DE SERVIÇOS',
};

// PD010-2026 → { prefixo: "PD", numero: "010", ano: 2026 }
function decompoCodigo(codigo) {
  const m = String(codigo).match(/^([A-Z]+)(\d+)[\s\-_]?(\d{4})?/i);
  if (!m) return { prefixo: null, numero: null, ano: null };
  return {
    prefixo: m[1].toUpperCase(),
    numero:  m[2],
    ano:     m[3] ? parseInt(m[3], 10) : null,
  };
}

function tipoDoCodigo(codigo) {
  const { prefixo } = decompoCodigo(codigo);
  return (prefixo && PREFIXO_PARA_TIPO[prefixo]) || null;
}

function anoDoCodigo(codigo) {
  return decompoCodigo(codigo).ano;
}

// "PSxxx-2024": ação que o SIGAA ainda não numerou. O "xxx" é o mesmo para
// todas as ações sem número daquela modalidade e ano — então o código NÃO
// identifica uma ação, identifica um grupo. Quem busca por ele no SIGAA recebe
// várias linhas e não tem como saber qual é a sua (ver detalhamento.js).
function ehCodigoProvisorio(codigo) {
  return /^[A-Z]+x{2,}[\s\-_]\d{4}$/i.test(String(codigo ?? '').trim());
}

// ---------------------------------------------------------------------------
// O que é, e o que NÃO é, uma ação de extensão
// ---------------------------------------------------------------------------
// Decisão de 07/11/2026. O SIGAA registra SEIS tipos, mas só CINCO são ação de
// extensão. Produto é produção acadêmica DECORRENTE de uma ação — não a ação.
//
// Os dois documentos que fundam o conceito concordam:
//
//   FORPROEX, "Extensão Universitária: Organização e Sistematização" (2007)
//     Enumera cinco tipos de ação — I Programa, II Projeto, III Curso,
//     IV Evento, V Prestação de Serviço — e trata "publicações e produtos
//     acadêmicos" em capítulo separado, FORA dessa numeração, com a ressalva
//     explícita: "Embora não sejam consideradas como ações de extensão"
//     — acrescentando que devem ser REGISTRADAS e RELATADAS.
//
//   Resolução CNE/CES nº 7/2018, art. 8º
//     Enumera as mesmas cinco modalidades. Produtos não constam.
//
// Por isso produto continua sendo coletado, guardado e publicado (o FORPROEX
// manda registrar e relatar) — só não entra na CONTAGEM de ações. No painel
// ele aparece como "Produção Acadêmica", fora do indicador principal.
//
// Antes desta data o Observatório somava as seis categorias do SIEX/Brasil.
// O efeito da correção em 2025: 798 → 726 ações, mais 72 produtos à parte.
const MODALIDADES_ACAO = ['PROGRAMA', 'PROJETO', 'CURSO', 'EVENTO', 'PRESTAÇÃO DE SERVIÇOS'];
const TIPOS_PRODUCAO = ['PRODUTO'];

// Produção acadêmica decorrente (não é ação). Os valores reais de `tipo` nas
// tabelas são exatamente os seis rótulos do SIGAA — conferido em 07/11/2026 em
// bi_acoes e acoes_historicas — então o teste pode ser exato. "PUBLICAÇÃO"
// entra por precaução: é como o SIEX/Brasil nomeia a mesma categoria.
function ehProducaoAcademica(tipo) {
  if (!tipo) return false;
  const t = String(tipo).toUpperCase();
  return t.startsWith('PRODUTO') || t.startsWith('PUBLICA');
}

// Tipo desconhecido ou em branco conta como ação: errar para o lado de incluir
// mantém o total fiel ao que foi coletado em vez de sumir com registro que
// ninguém classificou. São 5 linhas assim em acoes_historicas (07/11/2026).
function ehAcaoDeExtensao(tipo) {
  return !ehProducaoAcademica(tipo);
}

// ---------------------------------------------------------------------------
// Quem tem carga horária, e quem não tem
// ---------------------------------------------------------------------------
// Descoberto em 13/11/2026, conferindo as ações marcadas como ACE que o painel
// acusava de "sem carga horária". Não era descuido de quem cadastrou: PROJETO,
// PROGRAMA e PRESTAÇÃO DE SERVIÇOS simplesmente NÃO TÊM campo de carga horária
// na ficha do SIGAA — eles se definem por período de execução (data de início e
// de fim), não por horas. CURSO e EVENTO têm o campo, e o preenchem.
//
// A contagem no recorte publicado, que não deixa dúvida:
//   PROJETO                544 de 544 sem CH  (100%)
//   PRESTAÇÃO DE SERVIÇOS   86 de  86 sem CH  (100%)
//   PROGRAMA                27 de  27 sem CH  (100%)
//   EVENTO                   9 de 1798 sem CH  (1%)
//   CURSO                    1 de  532 sem CH  (0%)
//
// Serve para o painel cobrar carga horária só de quem tem onde informá-la.
// Cobrar das outras três seria erro de categoria — e, pior, apareceria para a
// comunidade como pendência de cadastro de uma coisa que não existe no sistema.
const TIPOS_COM_CARGA_HORARIA = ['CURSO', 'EVENTO'];

function temCargaHoraria(tipo) {
  if (!tipo) return false;
  return TIPOS_COM_CARGA_HORARIA.includes(String(tipo).toUpperCase());
}

module.exports = {
  PREFIXO_PARA_TIPO, decompoCodigo, tipoDoCodigo, anoDoCodigo, ehCodigoProvisorio,
  MODALIDADES_ACAO, TIPOS_PRODUCAO, ehProducaoAcademica, ehAcaoDeExtensao,
  TIPOS_COM_CARGA_HORARIA, temCargaHoraria,
};
