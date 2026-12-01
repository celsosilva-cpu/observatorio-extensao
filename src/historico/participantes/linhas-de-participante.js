// Quais linhas da tabela "Lista de Participantes" são PESSOA.
//
// O coletor jogava fora toda linha sem CPF e sem passaporte — "linha sem
// identificador". A intenção era pular cabeçalho e rodapé; o efeito era
// DESCARTAR quem está na lista só com o nome. Essa pessoa não virava externo:
// sumia da contagem, e a ação ficava com menos gente do que tem.
//
// A regra agora é: é pessoa quem tem qualquer um dos três — CPF, passaporte ou
// nome. Fora ficam a linha de títulos (que às vezes vem como dado) e o rodapé
// de paginação.
//
// Quem entra só com o nome é contado à parte (`semDocumento`), porque é o que
// a classificação precisa saber: ela não terá como conferir vínculo por CPF.

// Textos que a tabela usa em linhas que NÃO são pessoa.
const RODAPE = /registro\(s\)\s*encontrado|p[áa]gina\s+\d+\s+de\s+\d+|^\s*\d+\s*$/i;

const vazio = (x) => !String(x == null ? '' : x).trim();

function ehLinhaDePessoa(linha, colunas = []) {
  const cpf = String(linha.cpf || '').trim();
  const passaporte = String(linha.passaporte || '').trim();
  const nome = String(linha.nome || '').trim();
  if (vazio(cpf) && vazio(passaporte) && vazio(nome)) return false;

  // A linha de títulos repete os nomes das colunas nos próprios campos.
  const titulos = new Set(colunas.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean));
  const ehTitulo = (v) => v && titulos.has(v.toLowerCase());
  if (ehTitulo(cpf) || ehTitulo(nome) || ehTitulo(passaporte)) return false;

  // Rodapé de paginação: só texto no lugar do nome.
  if (vazio(cpf) && vazio(passaporte) && RODAPE.test(nome)) return false;

  return true;
}

// Devolve as pessoas e quantas delas vieram sem CPF e sem passaporte.
function filtrarPessoas(linhas, colunas = []) {
  const pessoas = [];
  let semDocumento = 0;
  for (const l of linhas || []) {
    if (!ehLinhaDePessoa(l, colunas)) continue;
    pessoas.push(l);
    if (vazio(l.cpf) && vazio(l.passaporte)) semDocumento++;
  }
  return { pessoas, semDocumento };
}

module.exports = { ehLinhaDePessoa, filtrarPessoas };
