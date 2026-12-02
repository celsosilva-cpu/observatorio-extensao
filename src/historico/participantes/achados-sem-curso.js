// Acumular o que a busca já encontrou, entre uma rodada e outra.
//
// Procurar as pessoas sem curso exige reler as listas de participantes — são
// cerca de mil, a uns quinze segundos cada. Uma corrida que recomeça do zero a
// cada vez nunca chega às listas menores, que é justamente onde estão os que
// faltam.
//
// O perigo de acumular é perder: reescrever o arquivo com só o que a rodada
// nova achou apaga o que a anterior tinha achado. Daí estas duas funções, puras
// e com teste, em vez de um spread no meio do script.

// Pessoas: a identidade é o CPF. A mesma pessoa pode reaparecer numa segunda
// lista, e não deve entrar duas vezes.
function juntarAchados(anteriores, novos) {
  const porCpf = new Map();
  for (const lista of [anteriores || [], novos || []]) {
    for (const a of lista) {
      if (a && a.cpf && !porCpf.has(a.cpf)) porCpf.set(a.cpf, a);
    }
  }
  return [...porCpf.values()];
}

// Listas: só os códigos, sem repetir, para a retomada pular o que já leu.
function listasJaLidas(anteriores, agora) {
  return [...new Set([...(anteriores || []), ...(agora || [])])];
}

module.exports = { juntarAchados, listasJaLidas };
