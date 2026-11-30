// Em que mês a ação começou — o que alimenta a curva mensal do site.
//
// Devolve 0 (janeiro) a 11 (dezembro), ou null quando não há data de início ou
// quando ela cai fora do ano de cadastro da ação (programa e projeto duram
// anos; a ação não deve aparecer na curva mensal de um ano em que não começou).
//
// O MÊS É LIDO DO TEXTO DA DATA, NÃO DE UM RELÓGIO. A data vem do banco como
// "2025-09-01", sem hora. Até 29/11/2026 isto era `new Date(data).getMonth()`,
// que interpreta a data como meia-noite no horário universal e depois a
// converte para o fuso de quem está rodando. Em Belém (3 horas atrás), "1º de
// setembro" virava "31 de agosto, 21h" — e toda ação que começa no dia 1º caía
// no mês anterior (janeiro virava dezembro do mesmo ano). Eram 334 das 3.196
// ações e produtos publicados. Apareceu quando o servidor, que trabalha no
// horário universal, gerou o site pela primeira vez e deu resultado diferente
// do da máquina de quem opera.
function mesDoInicio(periodoInicio, anoDeCadastro) {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(String(periodoInicio ?? ''));
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]) - 1;
  if (mes < 0 || mes > 11) return null;
  if (ano !== Number(anoDeCadastro)) return null;
  return mes;
}

module.exports = { mesDoInicio };
