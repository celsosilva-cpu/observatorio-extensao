const area = require("./area");

// Quem pode disparar ações de coleta?
//
// Só PESSOA: alguém com conta na área restrita, logado (ver area/index.js). É o
// caminho que deixa rastro com nome.
//
// Até 01/12/2026 havia um segundo jeito: o cabeçalho "Authorization: Bearer
// <API_TOKEN>", que era como o painel da DEC (outro sistema) chamava este
// serviço. Deixava rastro sem nome — "token compartilhado". O painel deixou de
// chamar, e o token deixou de valer como credencial: quem o apresenta é tratado
// como anônimo.
//
// A variável API_TOKEN CONTINUA OBRIGATÓRIA, por outro motivo: ela entra na
// chave que assina os crachás de sessão da área restrita (area/sessao.js). Sem
// ela não há login — e, sem login, as rotas de coleta ficariam abertas. Por
// isso o servidor RECUSA SUBIR sem ela (exigirTokenConfigurado, chamada em
// server.js), a não ser que o modo aberto seja pedido em voz alta com
// PERMITIR_SEM_TOKEN=1, que serve só para a máquina de quem desenvolve.
const TOKEN = (process.env.API_TOKEN || "").trim();
const SEM_TOKEN_PERMITIDO = String(process.env.PERMITIR_SEM_TOKEN || "").trim() === "1";

// Chamada uma vez, na subida do servidor. Falha fechada: sem token e sem
// permissão explícita, o processo termina em vez de servir desprotegido.
function exigirTokenConfigurado({ sair = () => process.exit(1) } = {}) {
  if (TOKEN) return { ok: true, modo: "token" };
  if (SEM_TOKEN_PERMITIDO) {
    console.warn(
      "[auth] API_TOKEN não definido e PERMITIR_SEM_TOKEN=1 — rotas de escrita SEM proteção. " +
      "Isto é só para a máquina de quem desenvolve."
    );
    return { ok: true, modo: "aberto" };
  }
  console.error(
    "[auth] API_TOKEN não definido. Sem ele não há login, e as rotas de coleta ficariam abertas a qualquer pessoa, " +
    "então o servidor não vai subir. Defina API_TOKEN no ambiente — ou, para rodar na sua " +
    "máquina sem proteção, defina PERMITIR_SEM_TOKEN=1."
  );
  sair();
  return { ok: false, modo: "recusado" };
}

async function exigirLogin(req, res, next) {
  if (!TOKEN) {
    req.autor = { tipo: "aberto" };
    return next();
  }
  try {
    const usuario = await area.usuarioDoPedido(req);
    if (usuario) {
      req.usuario = usuario;
      req.autor = { tipo: "usuario" };
      return next();
    }
  } catch (e) {
    return res.status(503).json({ ok: false, mensagem: "Não foi possível conferir o acesso agora. Tente de novo." });
  }
  return res.status(401).json({ ok: false, mensagem: "Não autorizado." });
}

// Quem está pedindo — SEM barrar ninguém. Para as rotas de LEITURA, que seguem
// abertas mas entregam mais a quem se identifica. Devolve 'usuario', 'aberto'
// (só no modo de desenvolvimento) ou null, que é o anônimo.
// Se não der para conferir o login (banco fora do ar), vale o tratamento de
// anônimo: na dúvida, o mínimo.
async function identificarPedido(req) {
  if (!TOKEN) return SEM_TOKEN_PERMITIDO ? "aberto" : null;
  try {
    if (await area.usuarioDoPedido(req)) return "usuario";
  } catch (e) {
    return null;
  }
  return null;
}

module.exports = { exigirLogin, exigirTokenConfigurado, identificarPedido };
