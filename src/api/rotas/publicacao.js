// Publicação do site, vista da área restrita.
//
//   GET  /api/area/publicacao  a publicação está ligada? o que falta? como foi a última?
//   POST /api/area/publicar    publica agora (o normal é ela acontecer sozinha,
//                              ao fim de cada coleta — ver orquestrador.js)
//
// Só para quem está logado: publicar muda o que o público vê.

function registrar(app, deps = {}) {
  const area = deps.area || require('../area');
  const publicador = deps.publicador || require('../../publicacao');
  const automatica = deps.automatica || require('../../publicacao/automatica');
  const orquestrador = deps.orquestrador || require('../../historico/orquestrador');

  app.get('/api/area/publicacao', area.exigirUsuario, (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, ...publicador.situacao() });
  });

  app.post('/api/area/publicar', area.exigirUsuario, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const s = publicador.situacao();
    if (!s.ligada) {
      return res.status(409).json({ ok: false, mensagem: `A publicação pelo servidor ainda está desligada: falta ${s.faltando.join(' e ')} no servidor.` });
    }
    if (orquestrador.estaRodando()) {
      return res.status(409).json({ ok: false, mensagem: 'Há uma coleta em andamento. O site será atualizado sozinho quando ela terminar.' });
    }
    if (publicador.estaPublicando()) {
      return res.status(409).json({ ok: false, mensagem: 'Já há uma publicação em andamento.' });
    }
    try {
      await area.registrarOuFalhar({ req, usuario: req.usuario, acao: 'publicacao.pedido', detalhes: { origem: 'área restrita' } });
    } catch (e) {
      return res.status(503).json({ ok: false, mensagem: 'Não foi possível registrar a ação, então ela não foi executada. Tente de novo.' });
    }
    // Publicar leva minutos: responde já e segue trabalhando. O desfecho fica
    // no registro de atividades e em GET /api/area/publicacao.
    automatica.aPedido({ usuario: req.usuario }).catch((e) => {
      console.error(`[publicacao] falha inesperada: ${e.message}`);
    });
    res.status(202).json({ ok: true, mensagem: 'Publicação iniciada. Leva alguns minutos.' });
  });
}

module.exports = { registrar };
