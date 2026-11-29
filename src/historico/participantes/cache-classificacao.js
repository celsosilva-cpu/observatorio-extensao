const crypto = require('node:crypto');
const fs = require('node:fs');

// ════════════════════════════════════════════════════════════════════════════
// Pseudonimização do CPF — nunca se grava o CPF em claro.
//
// POR QUE HMAC E NÃO HASH SIMPLES (corrigido em 2026-08-17):
// O CPF tem 11 dígitos, ~10^9 combinações com dígito verificador válido. Um
// SHA-256 puro desse espaço é revertido por força bruta em ~26 min em um núcleo
// e em ~0,1 s em GPU. Ou seja: hash simples de CPF NÃO protege nada — quem
// obtivesse a tabela recuperaria todos os CPFs.
//
// Com HMAC e uma chave secreta mantida FORA do banco (variável de ambiente), a
// força bruta deixa de ser viável sem a chave.
//
// IMPORTANTE, para não gerar falsa sensação de segurança: isto é
// PSEUDONIMIZAÇÃO (LGPD art. 13, §4º), não anonimização (art. 12). O dado
// continua sendo dado pessoal e a LGPD se aplica integralmente. O que muda é o
// risco em caso de vazamento da base.
// ════════════════════════════════════════════════════════════════════════════

const CHAVE = process.env.CPF_HASH_KEY;

if (!CHAVE) {
  throw new Error(
    'CPF_HASH_KEY não definida. Gere uma chave com:\n' +
    '  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"\n' +
    'e defina-a no .env (local) e nas variáveis de ambiente do servidor.\n' +
    'ATENÇÃO: trocar a chave invalida todo o cache de classificação.'
  );
}

if (CHAVE.length < 32) {
  throw new Error('CPF_HASH_KEY curta demais (mínimo 32 caracteres).');
}

// HMAC-SHA256 do CPF normalizado, com a chave secreta.
function hashCpf(cpfNormalizado) {
  return crypto.createHmac('sha256', CHAVE).update(String(cpfNormalizado)).digest('hex');
}

// Hash legado (SHA-256 puro), mantido apenas para migração do cache existente.
// Não usar em código novo.
function hashCpfLegado(cpfNormalizado) {
  return crypto.createHash('sha256').update(String(cpfNormalizado)).digest('hex');
}

// Cache = { [hashCpf]: categoria }. Arquivo ausente/corrompido → {}.
function carregarCache(caminho) {
  try {
    return JSON.parse(fs.readFileSync(caminho, 'utf8'));
  } catch {
    return {};
  }
}

function salvarCache(caminho, cache) {
  fs.writeFileSync(caminho, JSON.stringify(cache, null, 2));
}

module.exports = { hashCpf, hashCpfLegado, carregarCache, salvarCache };
