// Quais modalidades podem chegar ao BI e ao site público do Observatório.
//
// A coleta é mais ampla do que a publicação. Desde 04/11/2026 a base também
// guarda PROGRAMA, PROJETO e PRESTAÇÃO DE SERVIÇOS.
//
// 05/11/2026 — PROGRAMA e PROJETO passaram a ser PUBLICADOS. Duas razões:
//   · estão 100% detalhados (27 programas + 544 projetos, 2021-2026), então
//     entrar não derruba a cobertura de nenhum ano;
//   · sem eles o Observatório não calcula o RUS7 do IBEU ("público alcançado
//     por programas e projetos"), o indicador mais bem avaliado da consulta
//     nacional do FORPROEX (4,70 de 5).
// O recorte "cursos, eventos e produtos" do relatório da chamada do MEC era
// demanda específica daquele edital, não uma regra do Observatório.
//
// PRESTAÇÃO DE SERVIÇOS entrou no mesmo dia, algumas horas depois: a coleta
// fechou em 86 de 86 detalhadas (a busca por código do SIGAA não acha
// prestação, e o detalhamento precisou do caminho alternativo pela listagem —
// ver detalhamento.js). Com a coleta completa, publicar não mexe no selo de
// cobertura.
//
// Hoje a lista está VAZIA: tudo que a base coleta vai para o ar. Ela continua
// existindo porque é aqui que a decisão de escopo mora — se o SIGAA ganhar uma
// modalidade nova, ou se alguma precisar esperar a coleta fechar, o lugar de
// segurá-la é este, com o motivo escrito junto.
//
// ATENÇÃO para quem for somar: programa, projeto e prestação duram anos, então
// boa parte está EM EXECUÇÃO, e não CONCLUÍDA como curso, evento e produto. Por
// isso o painel deixou de rotular o total como "Ações Realizadas" (index.html).
//
// A trava é por EXCLUSÃO, não por lista de permitidos: tipo nulo ou
// desconhecido continua passando, para não alterar o que já está publicado.
const PADROES_FORA = [];

function foraDoEscopoPublico(tipo) {
  if (!tipo) return false;
  const t = String(tipo).toUpperCase();
  return PADROES_FORA.some((re) => re.test(t));
}

module.exports = { foraDoEscopoPublico, PADROES_FORA };
