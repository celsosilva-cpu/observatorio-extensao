// Área restrita do Observatório: quem entra, e o registro de quem fez o quê.
//
// Só entra quem tem conta, e conta só existe se alguém da PROEX a criou
// (scripts/usuario-area.js) — não há cadastro aberto. Cada pessoa tem o seu
// login, e toda ação relevante vira uma linha em auditoria_area com o nome de
// quem a fez. A tabela é só de acréscimo (ver sql/migration-007).
//
// Rotas:
//   GET  /api/area/sessao           quem está logado neste navegador?
//   POST /api/area/login            { login, senha }
//   POST /api/area/primeiro-acesso  { login, convite, senha }  define a senha
//   POST /api/area/logout
//   GET  /api/area/auditoria        últimas atividades (só para quem está logado)

const crypto = require('crypto');
const bancoPadrao = require('./banco');
const senhaPadrao = require('./senha');
const sessaoPadrao = require('./sessao');

const resumoDoConvite = (codigo) => crypto.createHash('sha256').update(String(codigo)).digest('hex');

// Login é sempre minúsculo e sem espaços em volta: "Ana.Souza " entra como
// "ana.souza".
const normalizarLogin = (login) => String(login ?? '').trim().toLowerCase();

// PERMISSÕES. Toda conta pode o básico (entrar, coletar ações, publicar, ler o
// registro). O que está nesta lista só pode quem recebeu a permissão, uma a uma
// (scripts/usuario-area.js permitir). A tela desativa o botão de quem não tem,
// mas quem decide é o servidor.
const PERMISSOES = {
  'coleta.equipe': 'coletar os membros das equipes',
  'contas.gerir': 'criar contas, gerar convites e dar permissões',
  'institucional.editar': 'alterar os dados institucionais do site',
  // Emitir lista COM NOME de membro de equipe e de público-alvo. Fica fora do
  // básico porque o site público não publica esses nomes (ver src/listas-
  // nominais.js): aqui eles saem, e cada emissão fica no registro com o nome de
  // quem emitiu.
  'listas.nominais': 'emitir listas com o nome das pessoas das ações',
};
const permissoesDe = (u) => (Array.isArray(u?.permissoes) ? u.permissoes.filter((p) => typeof p === 'string') : []);
const temPermissao = (usuario, permissao) => permissoesDe(usuario).includes(permissao);

function criarArea({ banco = bancoPadrao, senha = senhaPadrao, sessao = sessaoPadrao, agora = Date.now, log = console } = {}) {
  // Um resumo de senha que nenhuma senha confere. Serve para gastar o mesmo
  // tempo de conta quando o login não existe — senão o tempo de resposta
  // revelaria quais logins existem.
  let resumoFalso = null;
  const gastarTempoDeConferencia = async (tentativa) => {
    if (!resumoFalso) resumoFalso = await senha.gerarResumo(crypto.randomBytes(24).toString('hex'));
    await senha.confere(String(tentativa || 'x'), resumoFalso);
  };

  // ── registro de atividades ────────────────────────────────────────────────
  function linhaDeAuditoria({ req, usuario, acao, detalhes }) {
    return {
      usuario_id: usuario?.id ?? null,
      usuario_login: usuario?.login ?? null,
      usuario_nome: usuario?.nome ?? null,
      acao,
      detalhes: detalhes ?? null,
      endereco: req ? sessao.enderecoDe(req) : null,
    };
  }

  // Para AÇÕES: se não der para registrar, a ação não acontece. Rastreabilidade
  // que falha calada não é rastreabilidade.
  async function registrarOuFalhar(evento) {
    await banco.gravarAuditoria(linhaDeAuditoria(evento));
  }

  // Para fatos já consumados (entrou, errou a senha, a coleta foi recusada):
  // tenta registrar, e uma falha vai para o log do servidor.
  async function registrar(evento) {
    try {
      await banco.gravarAuditoria(linhaDeAuditoria(evento));
    } catch (e) {
      log.error(`[area] não foi possível registrar "${evento.acao}": ${e.message}`);
    }
  }

  // ── quem está fazendo o pedido ────────────────────────────────────────────
  // Confere o crachá E consulta a conta: desativar alguém vale na hora, mesmo
  // com o crachá dele ainda dentro da validade.
  async function usuarioDoPedido(req) {
    const id = sessao.usuarioDoPedido(req);
    if (id === null) return null;
    const u = await banco.usuarioPorId(id);
    if (!u || !u.ativo || !u.senha_hash) return null;
    return { id: u.id, login: u.login, nome: u.nome, permissoes: permissoesDe(u) };
  }

  async function exigirUsuario(req, res, next) {
    try {
      const usuario = await usuarioDoPedido(req);
      if (!usuario) return res.status(401).json({ ok: false, mensagem: 'Faça login para continuar.' });
      req.usuario = usuario;
      next();
    } catch (e) {
      res.status(503).json({ ok: false, mensagem: 'Não foi possível conferir o acesso agora. Tente de novo.' });
    }
  }

  function registrarRotas(app) {
    const semCache = (res) => res.set('Cache-Control', 'no-store');

    app.get('/api/area/sessao', async (req, res) => {
      semCache(res);
      try {
        const usuario = sessao.disponivel ? await usuarioDoPedido(req) : null;
        res.json({ ok: true, disponivel: sessao.disponivel, autenticado: Boolean(usuario),
          usuario: usuario ? { login: usuario.login, nome: usuario.nome, permissoes: usuario.permissoes } : null });
      } catch (e) {
        res.status(503).json({ ok: false, disponivel: sessao.disponivel, autenticado: false, usuario: null });
      }
    });

    app.post('/api/area/login', async (req, res) => {
      semCache(res);
      if (!sessao.disponivel) return res.status(503).json({ ok: false, mensagem: 'A área restrita não está configurada neste servidor.' });
      const login = normalizarLogin(req.body?.login);
      const tentativa = req.body?.senha;
      const endereco = sessao.enderecoDe(req);
      if (!login || typeof tentativa !== 'string' || !tentativa) {
        return res.status(400).json({ ok: false, mensagem: 'Informe login e senha.' });
      }
      if (sessao.bloqueado(login, endereco)) {
        return res.status(429).json({ ok: false, mensagem: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' });
      }
      try {
        const u = await banco.usuarioPorLogin(login);
        let confere = false;
        if (u && u.ativo && u.senha_hash) confere = await senha.confere(tentativa, u.senha_hash);
        else await gastarTempoDeConferencia(tentativa);

        if (!confere) {
          sessao.registrarFalha(login, endereco);
          // Quem tentou é desconhecido, então a linha não leva o nome de ninguém.
          // Guarda só a CONTA alvo, e só quando ela existe: o que foi digitado
          // num login que não existe não é guardado, porque é comum a pessoa
          // digitar a senha no campo errado — e este registro é lido por todos
          // os que têm acesso. A senha tentada nunca é guardada.
          await registrar({ req, usuario: null, acao: 'login.falhou', detalhes: { conta: u ? u.login : null } });
          // A mesma mensagem para login inexistente, conta desativada, conta sem
          // senha e senha errada: não se diz a quem tenta o que ele acertou.
          return res.status(401).json({ ok: false, mensagem: 'Login ou senha incorretos.' });
        }

        sessao.registrarSucesso(login);
        await banco.atualizarUsuario(u.id, { ultimo_acesso_em: new Date(agora()).toISOString() });
        await registrar({ req, usuario: u, acao: 'login.entrou' });
        res.set('Set-Cookie', sessao.cookieDeEntrada(req, u.id));
        res.json({ ok: true, usuario: { login: u.login, nome: u.nome, permissoes: permissoesDe(u) } });
      } catch (e) {
        log.error(`[area] falha no login: ${e.message}`);
        res.status(503).json({ ok: false, mensagem: 'Não foi possível conferir o acesso agora. Tente de novo.' });
      }
    });

    // Primeiro acesso: a pessoa convidada define a própria senha.
    app.post('/api/area/primeiro-acesso', async (req, res) => {
      semCache(res);
      if (!sessao.disponivel) return res.status(503).json({ ok: false, mensagem: 'A área restrita não está configurada neste servidor.' });
      const login = normalizarLogin(req.body?.login);
      const convite = String(req.body?.convite ?? '');
      const novaSenha = req.body?.senha;
      const endereco = sessao.enderecoDe(req);
      if (!login || !convite) return res.status(400).json({ ok: false, mensagem: 'Convite incompleto. Abra de novo o link que você recebeu.' });
      if (sessao.bloqueado(login, endereco)) {
        return res.status(429).json({ ok: false, mensagem: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' });
      }
      const problema = senha.problemaDaSenha(novaSenha);
      if (problema) return res.status(400).json({ ok: false, mensagem: problema });
      try {
        const u = await banco.usuarioPorLogin(login);
        const esperado = u?.convite_hash || '';
        const recebido = resumoDoConvite(convite);
        const bate = esperado.length === recebido.length
          && crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(recebido));
        const vigente = u?.convite_expira_em && new Date(u.convite_expira_em).getTime() > agora();
        if (!u || !u.ativo || !bate || !vigente) {
          sessao.registrarFalha(login, endereco);
          await registrar({ req, usuario: null, acao: 'convite.recusado', detalhes: { conta: u ? u.login : null } });
          return res.status(401).json({ ok: false, mensagem: 'Este convite não vale mais. Peça um novo a quem administra a área.' });
        }
        // O convite é consumido junto com a gravação da senha: não serve duas vezes.
        await banco.atualizarUsuario(u.id, {
          senha_hash: await senha.gerarResumo(novaSenha),
          convite_hash: null,
          convite_expira_em: null,
          ultimo_acesso_em: new Date(agora()).toISOString(),
        });
        await registrar({ req, usuario: u, acao: 'usuario.definiu-senha' });
        res.set('Set-Cookie', sessao.cookieDeEntrada(req, u.id));
        res.json({ ok: true, usuario: { login: u.login, nome: u.nome, permissoes: permissoesDe(u) } });
      } catch (e) {
        log.error(`[area] falha no primeiro acesso: ${e.message}`);
        res.status(503).json({ ok: false, mensagem: 'Não foi possível concluir agora. Tente de novo.' });
      }
    });

    app.post('/api/area/logout', async (req, res) => {
      semCache(res);
      const usuario = await usuarioDoPedido(req).catch(() => null);
      if (usuario) await registrar({ req, usuario, acao: 'login.saiu' });
      res.set('Set-Cookie', sessao.cookieDeSaida(req));
      res.json({ ok: true });
    });

    app.get('/api/area/auditoria', exigirUsuario, async (req, res) => {
      semCache(res);
      try {
        res.json({ ok: true, registros: await banco.listarAuditoria(req.query.limite) });
      } catch (e) {
        res.status(503).json({ ok: false, mensagem: 'Não foi possível ler o registro agora.' });
      }
    });
  }

  return { registrarRotas, exigirUsuario, usuarioDoPedido, registrar, registrarOuFalhar, resumoDoConvite, normalizarLogin, temPermissao };
}

module.exports = { ...criarArea(), criarArea, resumoDoConvite, normalizarLogin, temPermissao, PERMISSOES };
