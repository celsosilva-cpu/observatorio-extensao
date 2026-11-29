// Crachá de sessão da área restrita.
//
// Depois do login, o servidor entrega um cookie que diz QUEM a pessoa é:
//
//     <id da pessoa>.<validade>.<assinatura>
//
// A assinatura (HMAC) cobre o id e a validade juntos: quem alterar qualquer um
// dos dois invalida o crachá. É isso que impede alguém de "virar" outra pessoa
// — e é o que permite ao registro de atividades confiar no nome que anota.
//
// O cookie é HttpOnly (o JavaScript da página não lê), vale 12 horas e nada
// fica guardado no servidor: reiniciar não desloga ninguém.
//
// O segredo da assinatura é derivado de duas credenciais que o serviço já tem
// (API_TOKEN e SUPABASE_KEY), para não exigir mais uma variável no Railway.
// Trocar qualquer uma das duas derruba todas as sessões abertas.

const crypto = require('crypto');
require('dotenv').config();

const NOME_COOKIE = 'area_sessao';
const DURACAO_MS = 12 * 60 * 60 * 1000;
const MAX_FALHAS = 8;
const JANELA_FALHAS_MS = 15 * 60 * 1000;

function segredoPadrao() {
  const token = (process.env.API_TOKEN || '').trim();
  const chaveBanco = (process.env.SUPABASE_KEY || '').trim();
  // Sem as duas não há segredo: a área fica indisponível em vez de assinar
  // crachás com uma chave previsível.
  return token && chaveBanco ? `${token}|${chaveBanco}` : '';
}

function criarSessaoArea({ segredo = segredoPadrao(), agora = Date.now } = {}) {
  const disponivel = segredo.length > 0;
  const chave = crypto.createHash('sha256').update(`area-restrita|${segredo}`).digest();
  const falhas = new Map(); // "login:ana" | "ip:1.2.3.4" → { n, desde }

  const assinar = (id, expira) =>
    crypto.createHmac('sha256', chave).update(`${id}.${expira}`).digest('hex');

  function criarValor(usuarioId) {
    const expira = agora() + DURACAO_MS;
    return `${usuarioId}.${expira}.${assinar(usuarioId, expira)}`;
  }

  // Devolve o id da pessoa, ou null se o crachá não vale.
  function lerValor(valor) {
    if (!disponivel || typeof valor !== 'string') return null;
    const partes = valor.split('.');
    if (partes.length !== 3) return null;
    const [textoId, textoExpira, assinatura] = partes;
    if (!/^\d+$/.test(textoId) || !/^\d+$/.test(textoExpira) || !assinatura) return null;
    if (Number(textoExpira) <= agora()) return null;
    const esperada = assinar(textoId, textoExpira);
    const a = Buffer.from(assinatura), b = Buffer.from(esperada);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return Number(textoId);
  }

  function lerCookie(req) {
    const cabecalho = req.get('cookie');
    if (!cabecalho) return null;
    for (const parte of String(cabecalho).split(';')) {
      const i = parte.indexOf('=');
      if (i > 0 && parte.slice(0, i).trim() === NOME_COOKIE) return parte.slice(i + 1).trim();
    }
    return null;
  }

  const usuarioDoPedido = (req) => lerValor(lerCookie(req));

  // Freio contra adivinhação. Conta nas duas pontas: por LOGIN (protege a conta
  // de quem é atacado a partir de muitos endereços) e por ENDEREÇO (segura quem
  // sai testando vários logins do mesmo lugar).
  const chavesDe = (login, endereco) => [`login:${login}`, `ip:${endereco}`];

  function contagem(k) {
    const f = falhas.get(k);
    if (!f) return 0;
    if (agora() - f.desde > JANELA_FALHAS_MS) { falhas.delete(k); return 0; }
    return f.n;
  }

  const bloqueado = (login, endereco) => chavesDe(login, endereco).some((k) => contagem(k) >= MAX_FALHAS);

  function registrarFalha(login, endereco) {
    for (const k of chavesDe(login, endereco)) {
      const f = falhas.get(k);
      if (!f || agora() - f.desde > JANELA_FALHAS_MS) falhas.set(k, { n: 1, desde: agora() });
      else f.n += 1;
    }
  }

  const registrarSucesso = (login) => { falhas.delete(`login:${login}`); };

  // Vale o ÚLTIMO endereço de X-Forwarded-For: é o que o proxy do Railway
  // acrescentou. Os anteriores são o que o próprio visitante mandou.
  const enderecoDe = (req) =>
    String(req.get('x-forwarded-for') || '').split(',').pop().trim() || req.ip || 'desconhecido';

  function atributos(req) {
    const https = req.secure || req.get('x-forwarded-proto') === 'https';
    return `Path=/; HttpOnly; SameSite=Lax${https ? '; Secure' : ''}`;
  }

  const cookieDeEntrada = (req, usuarioId) =>
    `${NOME_COOKIE}=${criarValor(usuarioId)}; Max-Age=${DURACAO_MS / 1000}; ${atributos(req)}`;
  const cookieDeSaida = (req) => `${NOME_COOKIE}=; Max-Age=0; ${atributos(req)}`;

  return {
    NOME_COOKIE, MAX_FALHAS, disponivel,
    criarValor, lerValor, usuarioDoPedido, enderecoDe,
    bloqueado, registrarFalha, registrarSucesso,
    cookieDeEntrada, cookieDeSaida,
  };
}

module.exports = { ...criarSessaoArea(), criarSessaoArea };
