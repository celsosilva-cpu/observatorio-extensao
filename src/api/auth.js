const crypto = require("crypto");
const area = require("./area");

// Quem pode disparar ações de coleta?
//
// Há dois jeitos de provar que pode, e basta um:
//
// 1. PESSOA — alguém com conta na área restrita, logado (ver area/index.js).
//    É o caminho que deixa rastro com nome.
// 2. TOKEN — o cabeçalho "Authorization: Bearer <API_TOKEN>". É como o servidor
//    da automação (painel da DEC) chama este serviço. Deixa rastro também, mas
//    sem nome: o registro anota "token compartilhado".
//
// req.autor diz qual dos dois foi, para o registro de atividades.
//
// Sem API_TOKEN definido a proteção ficaria desligada — serve para rodar o
// servidor na própria máquina, nunca para produção.
//
// Até 30/11/2026 isso falhava ABERTO: se a variável faltasse no ambiente de
// produção (um deploy novo, um nome trocado), as rotas de coleta ficavam sem
// proteção, e o aviso no console não é lido lá. Agora o modo aberto precisa
// ser pedido em voz alta, e sem ele o servidor RECUSA SUBIR
// (exigirTokenConfigurado, chamada em server.js).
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
    "[auth] API_TOKEN não definido. As rotas de coleta ficariam abertas a qualquer pessoa, " +
    "então o servidor não vai subir. Defina API_TOKEN no ambiente — ou, para rodar na sua " +
    "máquina sem proteção, defina PERMITIR_SEM_TOKEN=1."
  );
  sair();
  return { ok: false, modo: "recusado" };
}

function extrairToken(req) {
  const header = req.get("authorization") || "";
  if (header.startsWith("Bearer ")) return header.slice(7).trim();
  return "";
}

// Comparação em tempo constante para não vazar o tamanho/conteúdo do token
// via tempo de resposta.
function tokensIguais(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function exigirToken(req, res, next) {
  if (!TOKEN) {
    req.autor = { tipo: "aberto" };
    return next();
  }
  const recebido = extrairToken(req);
  if (recebido && tokensIguais(recebido, TOKEN)) {
    req.autor = { tipo: "token" };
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
// abertas mas entregam mais a quem se identifica. Devolve 'token', 'usuario',
// 'aberto' (só no modo de desenvolvimento sem token) ou null, que é o anônimo.
// Se não der para conferir o login (banco fora do ar), vale o tratamento de
// anônimo: na dúvida, o mínimo.
async function identificarPedido(req) {
  if (!TOKEN) return SEM_TOKEN_PERMITIDO ? "aberto" : null;
  const recebido = extrairToken(req);
  if (recebido && tokensIguais(recebido, TOKEN)) return "token";
  try {
    if (await area.usuarioDoPedido(req)) return "usuario";
  } catch (e) {
    return null;
  }
  return null;
}

module.exports = { exigirToken, exigirTokenConfigurado, identificarPedido };
