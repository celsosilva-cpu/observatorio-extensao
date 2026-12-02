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

// EM QUE ORDEM VARRER AS LISTAS.
//
// Procurar sem ordem custa ~3h30 (1.572 listas a uns 8s). Medido sobre os 12
// primeiros achados, em 02/12/2026: curso rendeu 19,4 achados por mil listas e
// evento 3,4 — curso é 5,6x mais denso. Varrer os 412 cursos primeiro leva
// ~55min e deve resolver a maior parte.
//
// A razão é do mundo, não da estatística: aluno especial cursa uma DISCIPLINA,
// e um curso de extensão se parece com disciplina — inscrição, carga horária,
// frequência — muito mais do que um evento.
//
// Dentro do mesmo tipo, a lista maior vem antes: mais gente, mais chance.
const PESO_DO_TIPO = { CR: 0, EV: 1 };

function ordemDeBusca(acoes) {
  const peso = (c) => {
    const p = PESO_DO_TIPO[String(c || '').slice(0, 2).toUpperCase()];
    return p === undefined ? 9 : p;   // tipo que não conheço vai para o fim
  };
  return [...(acoes || [])].sort((a, b) => {
    const d = peso(a.codigo) - peso(b.codigo);
    if (d) return d;
    return (Number(b.part_total) || 0) - (Number(a.part_total) || 0);
  });
}

// O NAVEGADOR MORREU? Em 02/12/2026 a busca rodou 5h10 sem entregar nada: o
// Chromium caiu no meio e o programa ficou pendurado esperando uma resposta que
// nunca vinha — 0,5% de CPU, nenhum navegador aberto, e a trava do SIGAA presa
// à toa. Uma corrida longa precisa saber a diferença entre "esta página falhou"
// (segue adiante) e "não há mais navegador" (levanta outro).
const RX_SESSAO_MORTA = /target.*clos|browser.*clos|context.*(clos|destroy)|session.*clos|disconnected/i;

function ehSessaoMorta(mensagem) {
  return RX_SESSAO_MORTA.test(String(mensagem || ''));
}

// QUANDO GRAVAR. Gravar só no fim significa perder tudo ao interromper — e, numa
// corrida de horas, também significa não poder acompanhar o progresso. Grava
// sempre que acha alguém, e de tempos em tempos mesmo sem achar, para que o
// número de listas já lidas não se perca.
function deveSalvar(lidas, achouAgora, intervalo = 25) {
  if (achouAgora) return true;
  const n = Number(lidas) || 0;
  const passo = Number(intervalo) || 25;
  return n > 0 && n % passo === 0;
}

module.exports = { juntarAchados, listasJaLidas, ordemDeBusca, ehSessaoMorta, deveSalvar };
