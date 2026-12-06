// Quem é a coordenação de uma ação, e quais retratos dela podem ir ao ar.
//
// A RÉGUA DO RETRATO
// Até 06/12/2026 ia ao ar só o rosto de quem COORDENA (autorizado pela PROEX
// em 03/12/2026). Em 06/12/2026 o Celso informou que a PROEX autorizou por
// escrito também o rosto de toda a equipe — docentes, técnicos, estudantes e
// pessoas externas —, o mesmo retrato que a página aberta do SIGAA já mostra
// a qualquer pessoa sem senha. A coordenação continua sendo a primeira da
// fila e ganha o retrato maior; o resto da equipe ganha um menor, porque
// aparece num círculo pequeno.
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

// Todos os retratos publicáveis de uma ação: quem coordena (marcado) e cada
// pessoa da equipe que tem foto no SIGAA. Um por foto, sem repetir.
function retratosDaEquipe({ equipe, responsavel }) {
  const lista = Array.isArray(equipe) ? equipe : [];
  const chefe = quemCoordena(lista, responsavel);
  const vistos = new Set();
  const saida = [];
  for (const p of chefe ? [chefe, ...lista] : lista) {
    const id = idDaFoto(p && p.foto);
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    saida.push({ id, nome: p.nome, de: p.foto, arquivo: arquivoDoRetrato(id), coordena: p === chefe });
  }
  return saida;
}

module.exports = { quemCoordena, idDaFoto, arquivoDoRetrato, retratoDaAcao, retratosDaEquipe, achatar };
