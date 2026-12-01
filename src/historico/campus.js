// De que CAMPUS é uma ação, a partir da "Unidade Proponente" do SIGAA.
//
// Morava dentro de scripts/gerar-dados-observatorio.js, e saiu para cá em
// 30/11/2026 porque o servidor passou a precisar dela (as listas nominais da
// área restrita trazem a coluna Campus). Importar o gerador inteiro só por esta
// função carregaria, no arranque do servidor, uma dúzia de módulos que ele não
// usa — e copiar a regra criaria duas verdades sobre o que é "Belém".
// O gerador agora lê daqui e segue reexportando `campusDeUnidade`, então nada
// mudou para os outros scripts que o chamam.

// Maiúsculas sem acento, para casar nomes de unidade de forma robusta.
function semAcento(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}

// Mapeia a "Unidade Proponente" do SIGAA para um dos 6 campi da UFRA.
// Os 5 campi do interior aparecem com o nome da cidade na unidade; tudo o que
// fica em Belém (institutos ISPA/ICIBE/ICA/ISARH, pró-reitorias, hospital
// veterinário, administrativo) é agrupado em "Belém" — a sede registra ações
// pelo nome do instituto, não como "Campus Belém". (Decisão validada com a
// Pró-Reitoria de Extensão.)
function campusDeUnidade(u) {
  const t = semAcento(u);
  if (t.includes('TOME')) return 'Tomé-Açu';
  if (t.includes('CAPANEMA')) return 'Capanema';
  if (t.includes('PARAUAPEBAS')) return 'Parauapebas';
  if (t.includes('CAPITAO')) return 'Capitão Poço';
  if (t.includes('PARAGOMINAS')) return 'Paragominas';
  return 'Belém';
}

module.exports = { semAcento, campusDeUnidade };
