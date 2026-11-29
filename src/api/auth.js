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
// Sem API_TOKEN definido a proteção fica desligada — serve para rodar o
// servidor na própria máquina, nunca para produção.
const TOKEN = (process.env.API_TOKEN || "").trim();

if (!TOKEN) {
  console.warn(
    "[auth] API_TOKEN não definido — rotas de escrita SEM proteção. " +
    "Defina API_TOKEN no ambiente para ativar a autenticação."
  );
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

module.exports = { exigirToken };
