// Quando reperguntar por alguém que o robô já decidiu.
//
// A varredura pula quem já tem decisão — é o que a torna retomável. Mas há uma
// decisão que não é resposta inteira: "é da pós, e a ficha não trouxe o curso".
// Ela diz que a pessoa existe e não diz de onde ela é, e como o robô nunca
// repergunta, fica assim para sempre.
//
// Em 02/12/2026 eram 21 de 230 (9,1%), todas gravadas ANTES do conserto que
// ensinou o robô a abrir os vários vínculos do mesmo CPF (mestrado e depois
// doutorado). É provável que boa parte se resolva só por perguntar de novo.
//
// A regra tem de ser estreita: repescar quem respondeu pela metade, e NUNCA
// quem respondeu inteiro — senão uma corrida de horas recomeça do zero.

// As respostas pela metade são as que o próprio robô grava entre parênteses
// quando não conseguiu ler: "(a ficha não trouxe o curso)", "(ficha não
// aberta)". Um programa de verdade nunca começa com parêntese.
function semCurso(decisao) {
  if (!decisao || decisao.pos !== true) return false;
  return String(decisao.programa || '').startsWith('(');
}

function devePerguntar(decisao, repescar) {
  if (!decisao) return true;
  return !!repescar && semCurso(decisao);
}

// As pessoas sem curso estão em ações que JÁ foram lidas, e a corrida normal
// pula ação já feita — por isso a repescagem precisa reler as listas. O que a
// torna barata é o filtro pessoa a pessoa acima: relê a lista, mas só pergunta
// ao SIGAA por quem respondeu pela metade.
function deveLerAcao(jaFeita, repescar) {
  return !!repescar || !jaFeita;
}

// Marca a ação como lida SEM repetir. Na corrida normal nunca repetiria — ação
// feita é pulada —, mas a repescagem relê de propósito, e um push cego faria a
// lista passar do número de ações que existem. A cobertura publicada sairia
// acima de 100%: um número impossível com cara de medida.
function marcarFeita(feitas, codigo) {
  if (!Array.isArray(feitas) || !codigo) return feitas;
  if (!feitas.includes(codigo)) feitas.push(codigo);
  return feitas;
}

module.exports = { semCurso, devePerguntar, deveLerAcao, marcarFeita };
