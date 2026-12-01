// O rastro da classificação de participantes.
//
// A tabela execucoes_coleta registra coleta, detalhamento, BI e equipe — tudo
// que passa pelo servidor. A classificação por CPF é script, rodado à mão, e
// não registrava nada: em 01/12/2026 ela rodou cinco vezes, reclassificou 36
// ações e recuperou 6.607 pessoas, sem deixar uma linha dizendo que aconteceu.
// (Achado OBS-001 da auditoria de 30/11/2026.)
//
// Aqui só se monta o CONTEÚDO do registro; gravar é com quem tem o banco.
// Números ausentes viram zero, nunca nulo: a linha precisa ser somável.

const TIPO = 'participantes';
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Quantas ações a rodada vai tentar, e com que recorte.
function inicioDaRodada({ ano, codigos = [], modulos = [], acoes = 0 } = {}) {
  return {
    tipo: TIPO,
    status: 'executando',
    filtros: {
      ano: ano == null ? null : num(ano),
      // A lista de códigos pode ser longa e não acrescenta nada ao rastro:
      // guarda-se quantos eram.
      codigos: codigos && codigos.length ? codigos.length : null,
      modulos: [...(modulos || [])],
    },
    total_descobertos: num(acoes),
    total_detalhados: 0,
    total_erros: 0,
  };
}

// O que de fato aconteceu. `erro` presente marca a rodada como interrompida —
// com o que deu tempo de fazer, que é melhor do que apagar o rastro.
function fimDaRodada({ feitas, puladas, participantes, externos, naPos, porNome, semDocumento, erro } = {}) {
  const checkpoint = {
    participantes: num(participantes),
    externos: num(externos),
    achadosNaPos: num(naPos),
    vinculoPeloNome: num(porNome),
    semDocumento: num(semDocumento),
  };
  if (erro) checkpoint.erro = String(erro).split('\n')[0].slice(0, 300);
  return {
    status: erro ? 'erro' : 'concluido',
    total_detalhados: num(feitas),
    total_erros: num(puladas),
    finalizado_em: new Date().toISOString(),
    ultimo_checkpoint: checkpoint,
  };
}

module.exports = { TIPO, inicioDaRodada, fimDaRodada };
