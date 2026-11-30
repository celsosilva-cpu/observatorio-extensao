// A tela "Contas" da área restrita: quem pode entrar e o que cada um pode fazer.
//
//   GET  /api/area/contas                       lista (sem senha nem convite, claro)
//   POST /api/area/contas                       { login, nome }           cria, sem senha
//   POST /api/area/contas/:login/convite        gera o link de primeiro acesso / troca de senha
//   POST /api/area/contas/:login/nome           { nome }
//   POST /api/area/contas/:login/ativa          { ativa: true|false }
//   POST /api/area/contas/:login/permissao      { permissao, conceder: true|false }
//
// Tudo exige estar logado E ter a permissão "contas.gerir". Cada ação é
// registrada no nome de quem a fez, antes de acontecer.

function registrar(app, deps = {}) {
  const area = deps.area || require('../area');
  const contas = deps.contas || require('../area/contas').criarContas({
    banco: require('../area/banco'),
    permissoesValidas: area.PERMISSOES,
  });

  const exigirGestor = (req, res, next) => {
    if (!area.temPermissao(req.usuario, 'contas.gerir')) {
      return res.status(403).json({ ok: false, mensagem: 'Só quem administra a área pode mexer nas contas.' });
    }
    next();
  };
  const guardas = [area.exigirUsuario, exigirGestor];
  const semCache = (res) => res.set('Cache-Control', 'no-store');

  // Quem registra: a pessoa logada. Falha fechada — sem registro, sem ação.
  const registrarDe = (req) => (acao, detalhes) => area.registrarOuFalhar({ req, usuario: req.usuario, acao, detalhes });

  // Executa uma ação de conta e traduz o desfecho em resposta.
  const acao = (executar) => async (req, res) => {
    semCache(res);
    try {
      res.json({ ok: true, ...(await executar(req)) });
    } catch (e) {
      if (e.paraQuemPediu) return res.status(e.status || 400).json({ ok: false, mensagem: e.message });
      console.error(`[contas] ${e.message}`);
      res.status(503).json({ ok: false, mensagem: 'Não foi possível concluir agora (nada foi alterado). Tente de novo.' });
    }
  };

  app.get('/api/area/contas', guardas, acao(async () => ({
    contas: await contas.listar(),
    permissoes: area.PERMISSOES,
  })));

  app.post('/api/area/contas', guardas, acao(async (req) => ({
    conta: await contas.criar({ login: req.body?.login, nome: req.body?.nome }, registrarDe(req)),
  })));

  // O link volta SÓ nesta resposta, para quem o gerou. Não fica guardado.
  app.post('/api/area/contas/:login/convite', guardas, acao(async (req) => ({
    convite: await contas.convidar(req.params.login, registrarDe(req)),
  })));

  app.post('/api/area/contas/:login/nome', guardas, acao(async (req) => ({
    conta: await contas.renomear(req.params.login, req.body?.nome, registrarDe(req)),
  })));

  app.post('/api/area/contas/:login/ativa', guardas, acao(async (req) => {
    if (typeof req.body?.ativa !== 'boolean') throw Object.assign(new Error('Diga se a conta fica ativa ou não.'), { paraQuemPediu: true });
    return { conta: await contas.definirAtiva(req.params.login, req.body.ativa, registrarDe(req), { autorId: req.usuario.id }) };
  }));

  app.post('/api/area/contas/:login/permissao', guardas, acao(async (req) => {
    if (typeof req.body?.conceder !== 'boolean') throw Object.assign(new Error('Diga se a permissão é concedida ou retirada.'), { paraQuemPediu: true });
    return { conta: await contas.definirPermissao(req.params.login, req.body.permissao, req.body.conceder, registrarDe(req), { autorId: req.usuario.id }) };
  }));
}

module.exports = { registrar };
