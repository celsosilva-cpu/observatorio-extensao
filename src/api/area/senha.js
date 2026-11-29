// Guarda de senha da área restrita.
//
// A senha de ninguém é guardada. Guarda-se um RESUMO dela, calculado com scrypt
// — uma conta deliberadamente cara, para que quem roube a tabela não consiga
// testar milhões de palpites por segundo — e com um "sal" sorteado por pessoa,
// para que duas pessoas com a mesma senha tenham resumos diferentes.
//
// Formato guardado:  scrypt$N$r$p$sal$resumo   (sal e resumo em base64)
// Os parâmetros vão junto para que possam ser endurecidos no futuro sem
// invalidar as senhas antigas.

const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);

const N = 16384, R = 8, P = 1;   // custo: ~16 MB de memória e dezenas de ms por conta
const TAMANHO_RESUMO = 64;
const TAMANHO_MINIMO = 10;

function problemaDaSenha(senha) {
  if (typeof senha !== 'string' || senha.length < TAMANHO_MINIMO) {
    return `A senha precisa ter pelo menos ${TAMANHO_MINIMO} caracteres. Uma frase de quatro palavras funciona bem.`;
  }
  return null;
}

async function gerarResumo(senha) {
  const sal = crypto.randomBytes(16);
  const resumo = await scrypt(senha, sal, TAMANHO_RESUMO, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${resumo.toString('base64')}`;
}

// Devolve false para qualquer coisa que não seja a senha certa — inclusive
// resumo vazio, corrompido ou de formato desconhecido. Nunca lança erro: um
// registro estragado no banco não pode virar "erro 500" na tela de login.
async function confere(senha, guardado) {
  try {
    if (typeof senha !== 'string' || !senha || typeof guardado !== 'string') return false;
    const [esquema, n, r, p, salB64, resumoB64] = guardado.split('$');
    if (esquema !== 'scrypt' || !salB64 || !resumoB64) return false;
    const esperado = Buffer.from(resumoB64, 'base64');
    if (esperado.length === 0) return false;
    const calculado = await scrypt(senha, Buffer.from(salB64, 'base64'), esperado.length,
      { N: Number(n), r: Number(r), p: Number(p) });
    return crypto.timingSafeEqual(calculado, esperado);
  } catch (_) {
    return false;
  }
}

module.exports = { gerarResumo, confere, problemaDaSenha, TAMANHO_MINIMO };
