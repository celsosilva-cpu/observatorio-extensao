// O que a fila de detalhamento mostra a quem opera.
//
// Código provisório ("PSxxx-2024") não é trabalho por fazer: é um grupo de ações
// que o SIGAA ainda não numerou, e o detalhamento se recusa a abri-lo (ver
// coletarDetalhesAcao). Mas ele entra na fila pela descoberta e fica lá, como
// "pendente" ou "com erro", para sempre. Em 30/11/2026 o painel dizia
// "1 pendente, 4 com erro" e os cinco eram isso — nenhum era problema de coleta.
// Um aviso que está sempre aceso deixa de avisar: no dia em que uma ação de
// verdade travar, o número já não chama atenção.
//
// Aqui eles saem dos contadores e viram uma linha própria.

const { ehCodigoProvisorio } = require('./tipos-acao');

// contagem:  { pendente, processando, concluido, erro }
// suspeitas: [{ codigo, status }] — linhas fora de "concluido" que PODEM ser
//            provisórias (o banco filtra por aproximação; quem decide é a regra
//            de tipos-acao.js, a mesma do detalhamento e do selo de cobertura).
function separarProvisorios(contagem, suspeitas) {
  const saida = { ...contagem, aguardandoNumero: 0 };
  (suspeitas || []).forEach((linha) => {
    if (!linha || linha.status === 'concluido') return;
    if (!ehCodigoProvisorio(linha.codigo)) return;
    if (saida[linha.status] > 0) saida[linha.status]--;
    saida.aguardandoNumero++;
  });
  return saida;
}

module.exports = { separarProvisorios };
