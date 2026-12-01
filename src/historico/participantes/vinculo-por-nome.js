// Último recurso: achar o vínculo de quem entra na lista SEM CPF.
//
// A régua (Celso, 01/12/2026): procura-se por CPF; só quando ele não existe é
// que se procura pelo NOME. E com cuidado, porque nome não identifica ninguém.
//
// O que foi medido antes de escrever isto: a base de servidores tem 1.060
// pessoas e NENHUM homônimo interno. Dos 3.383 nomes que hoje constam como
// externos, 25 batem com algum servidor — quase todos com nome de 4 ou 5
// partes, o que torna o acaso improvável. Mas 171 desses nomes têm uma ou duas
// palavras só; ali, casar seria chute. Daí a régua abaixo.
//
// Só vale para SERVIDORES (docentes e técnicos), que é a base que temos em
// casa, indexada por nome. Discente ficaria de fora: exigiria consulta ao SIGAA
// por nome, e homônimo entre milhares de alunos é bem mais provável.

const { normalizarNome } = require('../coordenacao');

// Quantas partes de nome, no mínimo, para aceitar um casamento. Partículas
// ("da", "de", "dos"…) não contam: "Ana de Sá" tem três palavras e dois nomes.
const PARTES_MINIMAS = 3;
const PARTICULAS = new Set(['DA', 'DE', 'DO', 'DAS', 'DOS', 'E', 'D']);

function partesDoNome(nomeChave) {
  return nomeChave.split(' ').filter((p) => p && !PARTICULAS.has(p));
}

// base: Map(nome normalizado → vínculo), como vem de rh_servidores.
// Devolve { vinculo, nomeChave } quando acha, ou { vinculo: null, motivo }.
function vinculoPorNome(nome, base) {
  const chave = normalizarNome(nome);
  if (!chave) return { vinculo: null, motivo: 'sem-nome' };
  if (partesDoNome(chave).length < PARTES_MINIMAS) return { vinculo: null, motivo: 'nome-curto' };
  const vinculo = base && typeof base.get === 'function' ? base.get(chave) : null;
  if (!vinculo) return { vinculo: null, motivo: 'nao-encontrado' };
  return { vinculo, nomeChave: chave };
}

module.exports = { vinculoPorNome, PARTES_MINIMAS, partesDoNome };
