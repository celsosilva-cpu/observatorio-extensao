// Os dados institucionais do site, vistos da área restrita.
//
//   GET  /api/area/institucional   as séries, para a tela montar o formulário
//   POST /api/area/institucional   { serie, ano, campos, versao }  grava um ano de uma série
//
// Ler: qualquer conta (são dados públicos — já estão no site).
// Gravar: só quem tem a permissão "institucional.editar".
//
// Gravar é fazer um commit no arquivo site/observatorio/institucional.json, em
// nome de quem editou. O antes e o depois ficam no registro de atividades.
// `versao` é a que a tela leu: se outra pessoa gravou no meio, recusa-se em vez
// de passar por cima.

const ARQUIVO = 'institucional.json';

function registrar(app, deps = {}) {
  const area = deps.area || require('../area');
  const publicador = deps.publicador || require('../../publicacao');
  const automatica = deps.automatica || require('../../publicacao/automatica');
  const orquestrador = deps.orquestrador || require('../../historico/orquestrador');
  const inst = require('../../institucional');
  const semCache = (res) => res.set('Cache-Control', 'no-store');

  async function lerAtual() {
    const { conteudo, versao } = await publicador.lerEditavel(ARQUIVO);
    return { json: JSON.parse(conteudo.toString('utf8')), versao };
  }

  app.get('/api/area/institucional', area.exigirUsuario, async (req, res) => {
    semCache(res);
    if (!publicador.podeEditar()) {
      return res.json({ ok: true, disponivel: false, mensagem: 'Os dados institucionais ainda não podem ser lidos por aqui: falta a chave do GitHub no servidor.' });
    }
    try {
      const { json, versao } = await lerAtual();
      res.json({ ok: true, disponivel: true, versao, podeEditar: area.temPermissao(req.usuario, 'institucional.editar'), ...inst.descrever(json) });
    } catch (e) {
      console.error(`[institucional] leitura: ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível ler os dados institucionais agora. Tente de novo.' });
    }
  });

  app.post('/api/area/institucional', area.exigirUsuario, async (req, res) => {
    semCache(res);
    if (!area.temPermissao(req.usuario, 'institucional.editar')) {
      return res.status(403).json({ ok: false, mensagem: 'Só quem recebeu essa permissão pode alterar os dados institucionais.' });
    }
    const { serie, ano, campos, versao } = req.body || {};
    try {
      const atual = await lerAtual();
      if (!versao || versao !== atual.versao) {
        return res.status(409).json({ ok: false, mensagem: 'Os dados foram alterados por outra pessoa enquanto você editava. Recarregue para ver a versão atual e refaça a mudança.' });
      }
      const r = inst.aplicar(atual.json, { serie, ano, campos });
      const detalhes = { serie: r.serie, ano: r.ano, antes: r.antes, depois: r.depois, ano_novo: r.anoNovo };

      // Registra ANTES de gravar: o antes e o depois não podem depender de a
      // gravação ter dado certo para existirem.
      try {
        await area.registrarOuFalhar({ req, usuario: req.usuario, acao: 'institucional.pedido', detalhes });
      } catch (e) {
        return res.status(503).json({ ok: false, mensagem: 'Não foi possível registrar a alteração, então ela não foi feita. Tente de novo.' });
      }

      let gravado;
      try {
        gravado = await publicador.gravarEditavel(ARQUIVO, inst.serializar(r.novo), {
          versao: atual.versao,
          mensagem: `data(institucional): ${inst.SERIES[r.serie].nome} ${r.ano}\n\nAlterado por ${req.usuario.nome}, pela área restrita.`,
        });
      } catch (e) {
        await area.registrar({ req, usuario: req.usuario, acao: 'institucional.nao-gravado', detalhes: { serie: r.serie, ano: r.ano, motivo: e.mudouNoMeio ? 'o arquivo mudou no meio' : e.message } });
        if (e.mudouNoMeio) return res.status(409).json({ ok: false, mensagem: 'Os dados foram alterados por outra pessoa enquanto você editava. Recarregue e refaça a mudança.' });
        throw e;
      }
      await area.registrar({ req, usuario: req.usuario, acao: 'institucional.gravado', detalhes: { serie: r.serie, ano: r.ano, commit: gravado.commit.slice(0, 7) } });

      // As páginas leem este arquivo direto, e o GitHub Pages o republica
      // sozinho. Mas algumas séries entram no dados.json: aí o site precisa ser
      // gerado de novo — a não ser que uma coleta já esteja rodando (ela publica
      // no fim) ou outra publicação esteja em curso.
      let publicacao = 'nao-precisa';
      if (r.entraNoDados) {
        if (orquestrador.estaRodando() || publicador.estaPublicando()) publicacao = 'depois';
        else {
          publicacao = 'iniciada';
          automatica.depoisDaColeta({ motivo: 'alteração dos dados institucionais', execucaoId: null,
            pedidaPor: { usuario: req.usuario, origem: 'área restrita' } })
            .catch((e) => console.error(`[institucional] publicação depois da alteração: ${e.message}`));
        }
      }
      res.json({ ok: true, commit: gravado.commit.slice(0, 7), versao: gravado.versao, publicacao });
    } catch (e) {
      if (e.paraQuemPediu) return res.status(e.status || 400).json({ ok: false, mensagem: e.message });
      console.error(`[institucional] gravação: ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível gravar agora. Tente de novo.' });
    }
  });
}

module.exports = { registrar };
