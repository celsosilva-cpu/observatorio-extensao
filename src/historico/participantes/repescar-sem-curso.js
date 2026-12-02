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

// POR QUE a pessoa ficou sem curso. Em 02/12/2026 a repescagem reperguntou
// pelas 21 e nenhuma se resolveu — e não deu para saber se o SIGAA não tem o
// dado ou se o robô não conseguiu abrir a ficha, porque a frase gravada era a
// mesma nos dois casos. São problemas diferentes: "não abriu" é do robô e vale
// insistir; "abriu e não tinha" é do SIGAA e insistir não adianta.
//
// `n` é quantas fichas o robô achou para aquele CPF (0 = não abriu nenhuma,
// 1 = uma, mais de 1 = vários vínculos).
function motivoSemCurso(n, programa) {
  if (programa) return null;
  if (!n) return '(a ficha não abriu)';
  if (n === 1) return '(a ficha não trouxe o curso)';
  return `(nenhum dos ${n} vínculos trouxe o curso)`;
}

module.exports = { semCurso, devePerguntar, deveLerAcao, marcarFeita, motivoSemCurso };
