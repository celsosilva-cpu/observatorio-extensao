// Quem é a coordenação de uma ação, e qual retrato dela pode ir ao ar.
//
// A RÉGUA, de novo
// O Observatório publica o NOME de quem exerce função pública e, do resto da
// equipe, só contagem. O retrato segue a mesma régua, e nada além dela: vai ao
// ar o rosto de quem COORDENA — que responde pela ação, assina o projeto e já
// aparece de rosto na página aberta do SIGAA, acessível a qualquer pessoa sem
// senha. Estudante bolsista, membro de equipe e pessoa externa NÃO têm retrato
// publicado, ainda que o SIGAA sirva o deles do mesmo jeito.
//
// QUEM COORDENA
// A ficha traz a função de cada pessoa. "COORDENADOR(A)" é quem coordena;
// "COORDENADOR(A) ADJUNTO(A)" é outra coisa — adjunto(a) não é a coordenação, e
// em 225 das 579 ações da agenda há os dois. Por isso a comparação é exata, não
// "contém a palavra coordenador". Quando a ficha traz mais de uma pessoa com a
// função exata, desempata quem for o(a) responsável declarado(a) no alto da
// página.
//
// O NOME DO ARQUIVO é o número que o SIGAA dá à foto (idFoto). Serve de nome
// porque é estável: a mesma pessoa em dez ações aponta para o mesmo arquivo,
// que é baixado e encolhido uma vez só.

const COORDENA = 'COORDENADORA';   // "COORDENADOR(A)" sem pontuação nem acento

// Tira acento, pontuação e espaço, para comparar função sem depender de como
// o SIGAA escreveu naquele dia.
function achatar(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z]/g, '');
}

const ehCoordenacao = (membro) => achatar(membro && membro.funcao) === COORDENA;

function quemCoordena(equipe, responsavel) {
  const lista = Array.isArray(equipe) ? equipe : [];
  const coordenam = lista.filter(ehCoordenacao);
  if (coordenam.length > 1 && responsavel) {
    const certo = coordenam.find((p) => achatar(p.nome) === achatar(responsavel));
    if (certo) return certo;
  }
  if (coordenam.length) return coordenam[0];
  // Ficha sem função preenchida: vale quem o alto da página aponta como
  // responsável, se essa pessoa estiver na equipe.
  if (responsavel) return lista.find((p) => achatar(p.nome) === achatar(responsavel)) || null;
  return null;
}

// Do endereço do SIGAA, só o número da foto. Devolve null para qualquer coisa
// que não seja esse endereço — inclusive um endereço de outro site.
function idDaFoto(endereco) {
  const m = /^https:\/\/sigaa\.ufra\.edu\.br\/shared\/verFoto\?idFoto=([0-9]+)&key=([0-9a-f]{8,64})$/i.exec(String(endereco ?? ''));
  return m ? m[1] : null;
}

const arquivoDoRetrato = (id) => (id ? `retratos/${id}.png` : null);

// O retrato publicável de uma ação: o número, o endereço de onde copiar e o
// nome do arquivo no site. Null quando não há coordenação com foto.
function retratoDaAcao({ equipe, responsavel }) {
  const quem = quemCoordena(equipe, responsavel);
  const id = quem && idDaFoto(quem.foto);
  if (!id) return null;
  return { id, nome: quem.nome, de: quem.foto, arquivo: arquivoDoRetrato(id) };
}

module.exports = { quemCoordena, idDaFoto, arquivoDoRetrato, retratoDaAcao, achatar };
