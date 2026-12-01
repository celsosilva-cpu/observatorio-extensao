// A pós-graduação dentro das equipes: de desconto invisível a número na tela.
//
// POR QUE EXISTE
// Os indicadores de "estudantes envolvidos" falam em estudantes de GRADUAÇÃO,
// porque o denominador é a população de graduação. Quem é da pós e entra numa
// equipe sai do numerador — correto para o indicador, e até 30/11/2026 invisível
// para quem lê: a equipe aparecia menor do que foi, sem dizer por quê.
//
// Este arquivo é a tradução do par que o gerador publica em
// DADOS.posEmEquipes.porModalidade[modalidade] = { pos: {ano: n}, total: {ano: n} }
// onde `total` é a equipe inteira e `total - pos` é o envolvidos* do mesmo ano.
// Nada é recalculado aqui: a contagem vem da coleta de perfil (cada nome buscado
// nos dois módulos do SIGAA, Graduação e Stricto) e chega sem nome nenhum.
//
// POR QUE A PÓS NÃO É SOMADA DE VOLTA
// Somar seria dividir gente da pós pela população da graduação. O número fica ao
// LADO, com a sua própria base, e a soma dos dois é o `total`.
// As três funções são PURAS (não tocam o DOM): a página as pega em `window`,
// e tests/nivel-pos.test.js as pega por require.
(function (raiz) {
  'use strict';

  var MODALIDADES = ['eventos', 'cursos', 'programas', 'programasExec', 'projetos', 'projetosExec', 'servicos'];

  function numero(v) {
    var n = Number(v);
    return isFinite(n) && n >= 0 ? n : null;
  }

  /**
   * O par da pós para uma modalidade e um ano.
   * Devolve null quando não há dado — e null é diferente de zero: zero quer
   * dizer "procuramos e não havia ninguém da pós", null quer dizer "não sei".
   */
  function posDaModalidade(dados, modalidade, ano) {
    var raiz = (dados && dados.posEmEquipes) || null;
    if (!raiz || raiz.aplicado !== true || !raiz.porModalidade) return null;
    if (MODALIDADES.indexOf(modalidade) < 0) return null;
    var m = raiz.porModalidade[modalidade];
    if (!m) return null;
    var pos = numero((m.pos || {})[ano]);
    var total = numero((m.total || {})[ano]);
    if (pos === null || total === null) return null;
    return { pos: pos, total: total, graduacao: Math.max(0, total - pos) };
  }

  var fmt = function (n) { return Number(n).toLocaleString('pt-BR'); };

  /**
   * A frase curta do cartão, para ir depois do percentual. Vazia quando não há
   * ninguém da pós: ali o número não acrescenta nada à manchete, e a ficha do
   * indicador continua dizendo que a conferência foi feita.
   */
  function fraseCurta(par) {
    if (!par || !par.pos) return '';
    return par.pos === 1 ? '1 da pós fica fora desta conta' : fmt(par.pos) + ' da pós ficam fora desta conta';
  }

  /**
   * A linha da ficha do indicador, que sai SEMPRE que há dado — inclusive com
   * zero. É o que torna a conta auditável: equipe inteira, pós e graduação.
   */
  function fraseDaFicha(par) {
    if (!par) return '';
    if (!par.pos) {
      return '<li><b>Nenhum estudante de pós-graduação</b> neste recorte: as <b>' + fmt(par.total)
        + '</b> pessoas da equipe são todas da graduação. Cada nome foi procurado nos dois módulos do SIGAA (Graduação e Stricto Sensu).</li>';
    }
    return '<li><b>' + fmt(par.pos) + ' de pós-graduação' + (par.pos === 1 ? ' está' : ' estão')
      + ' fora do indicador:</b> a equipe tem <b>' + fmt(par.total) + '</b> estudantes, dos quais <b>'
      + fmt(par.graduacao) + '</b> da graduação. A pós sai porque o denominador é a população de graduação — somá-la seria dividir uma por outra. O nível de cada nome vem da busca nos dois módulos do SIGAA.</li>';
  }

  raiz.posDaModalidade = posDaModalidade;
  raiz.posFraseCurta = fraseCurta;
  raiz.posFraseDaFicha = fraseDaFicha;
  if (typeof module !== 'undefined') module.exports = { posDaModalidade: posDaModalidade, fraseCurta: fraseCurta, fraseDaFicha: fraseDaFicha, MODALIDADES: MODALIDADES };
})(typeof window !== 'undefined' ? window : globalThis);
