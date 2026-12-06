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

  // Cada etapa que explode leva o nome junto, para o registro dizer ONDE parou.
  const naEtapa = (etapa) => (e) => { if (e && !e.etapa) e.etapa = etapa; throw e; };

  const resumo = await coleta({ log }).catch(naEtapa('leitura do SIGAA'));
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
  }).catch(naEtapa('publicação do site'));
  const linha = automatica.linhaDoResultado('publicacao.agenda', resultado, { dia: resumo.hoje });
  await registrar({ req: null, usuario: null, ...linha });

  return { resumo, publicacao: resultado };
}

// A linha do registro quando o dia NÃO foi cumprido (o despertador chama).
// O erro é cortado: é para uma pessoa ler na tela, não um despejo técnico.
async function anotarFalha({ motivo, etapa, erro }, deps = {}) {
  const registrar = deps.registrar || area.registrar;
  await registrar({
    req: null,
    usuario: null,
    acao: 'agenda.falhou',
    detalhes: { motivo, etapa, erro: String(erro || '').slice(0, 300) },
  });
}

module.exports = { passar, anotarFalha, MOTIVO };
