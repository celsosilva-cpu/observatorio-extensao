// A passada da agenda, de ponta a ponta: varrer o portal público, refazer o
// feed e publicar o site.
//
// O que ela NÃO faz: não entra no SIGAA com senha, não abre navegador, não pede
// a trava do SIGAA e não toca no acervo. Se ela falhar inteira, o Observatório
// continua no ar exatamente como estava — só a agenda fica com a cara de ontem.
//
// Fica registrada no mesmo livro de atividades da área restrita, em nome de
// ninguém (foi o servidor), como já acontece com a publicação automática.

const { coletar } = require('../../scripts/coletar-agenda');
const publicador = require('../publicacao');
const automatica = require('../publicacao/automatica');
const area = require('../api/area');

const MOTIVO = 'agenda do dia';

async function passar(motivo = MOTIVO, deps = {}) {
  const coleta = deps.coletar || coletar;
  const pub = deps.publicador || publicador;
  const registrar = deps.registrar || area.registrar;
  const log = deps.log || console;

  const resumo = await coleta({ log });
  await registrar({
    req: null,
    usuario: null,
    acao: 'agenda.varredura',
    detalhes: {
      motivo,
      dia: resumo.hoje,
      abertas: resumo.abertas,
      no_catalogo: resumo.noCatalogo,
      gravadas: resumo.gravadas,
      fichas_lidas: resumo.fichasLidas,
      saiu_do_ar: resumo.saiuDoAr,
      erros: resumo.erros,
    },
  });

  // A publicação roda os geradores todos — inclusive o do feed — e grava um
  // commit só com o que mudou. Se nada mudou, ela mesma não publica nada.
  const resultado = await pub.publicar({
    motivo,
    mensagem: `data(observatorio): agenda do dia ${resumo.hoje} — ${resumo.abertas} com inscrição aberta`,
  });
  const linha = automatica.linhaDoResultado('publicacao.agenda', resultado, { dia: resumo.hoje });
  await registrar({ req: null, usuario: null, ...linha });

  return { resumo, publicacao: resultado };
}

module.exports = { passar, MOTIVO };
