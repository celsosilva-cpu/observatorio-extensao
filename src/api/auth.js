const crypto = require("crypto");

// Token compartilhado entre a API (Railway) e o frontend (Lovable).
// Definido na variável de ambiente API_TOKEN. Se ausente, a proteção fica
// desligada e as rotas continuam abertas — assim o sistema não trava antes
// de o token ser configurado nos dois lados.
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

function exigirToken(req, res, next) {
  if (!TOKEN) return next();
  const recebido = extrairToken(req);
  if (recebido && tokensIguais(recebido, TOKEN)) return next();
  return res.status(401).json({ ok: false, mensagem: "Não autorizado." });
}

module.exports = { exigirToken };
