// As contas da área restrita: criar, convidar, renomear, desativar e dizer o
// que cada uma pode fazer.
//
// É o MESMO motor para os dois jeitos de administrar:
//   · a tela "Contas" da área restrita (src/api/rotas/contas.js), para quem tem
//     a permissão "contas.gerir";
//   · a linha de comando (scripts/usuario-area.js), que continua existindo como
//     porta dos fundos — é por ela que se cria a primeira conta e que se
//     recupera o acesso se a única pessoa com "contas.gerir" o perder.
//
// REGRAS QUE VALEM NOS DOIS:
//   · Não existe cadastro aberto. Conta nasce sem senha; quem entra é quem
//     recebe o CONVITE (link de uso único, 7 dias) e define a própria senha.
//   · O convite é uma credencial: aparece UMA vez, para quem o gerou, e no banco
//     fica só o resumo dele.
//   · Tudo é registrado ANTES de acontecer (quem chama passa o `registrar`); se
//     o registro falhar, nada muda.
//   · Ninguém se tranca para fora: a própria pessoa não desativa a própria
//     conta nem tira de si mesma o direito de gerir contas.

const crypto = require('crypto');

const DIAS_DO_CONVITE = 7;
const FORMATO_LOGIN = /^[a-z0-9._-]{3,40}$/;
const ENDERECO_PADRAO = 'https://observatorio-extensao-production.up.railway.app';

// Erro que pode ser mostrado a quem pediu, com o código HTTP que lhe cabe.
class ErroDeConta extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; this.paraQuemPediu = true; }
}

const resumoDoConvite = (codigo) => crypto.createHash('sha256').update(String(codigo)).digest('hex');
const normalizarLogin = (login) => String(login ?? '').trim().toLowerCase();

function situacaoDaConta(u, agora = Date.now()) {
  if (!u.ativo) return 'desativada';
  if (u.senha_hash) return 'ativa';
  if (u.convite_expira_em && new Date(u.convite_expira_em).getTime() > agora) return 'convidada';
  return 'sem acesso';
}

// O que da conta pode ser mostrado numa tela: nunca o resumo da senha nem o do convite.
function retratoDaConta(u, agora = Date.now()) {
  const situacao = situacaoDaConta(u, agora);
  return {
    login: u.login,
    nome: u.nome,
    situacao,
    conviteAte: situacao === 'convidada' ? u.convite_expira_em : null,
    ultimoAcesso: u.ultimo_acesso_em || null,
    permissoes: Array.isArray(u.permissoes) ? u.permissoes : [],
  };
}

function criarContas({ banco, permissoesValidas, agora = Date.now, endereco = process.env.AREA_URL || ENDERECO_PADRAO }) {
  const base = String(endereco).replace(/\/+$/, '');

  async function contaOuErro(loginCru) {
    const login = normalizarLogin(loginCru);
    if (!login) throw new ErroDeConta('Faltou dizer de qual conta.');
    const u = await banco.usuarioPorLogin(login);
    if (!u) throw new ErroDeConta(`Não existe conta com o login "${login}".`, 404);
    return u;
  }

  async function listar() {
    const todos = await banco.listarUsuarios();
    return todos.map((u) => retratoDaConta(u, agora()));
  }

  async function criar({ login: loginCru, nome: nomeCru }, registrar) {
    const login = normalizarLogin(loginCru);
    const nome = String(nomeCru ?? '').trim().replace(/\s+/g, ' ');
    if (!FORMATO_LOGIN.test(login)) throw new ErroDeConta('Login inválido: use de 3 a 40 caracteres entre letras minúsculas, números, ponto, hífen e sublinhado.');
    if (nome.length < 3 || nome.length > 120) throw new ErroDeConta('Informe o nome completo da pessoa.');
    if (await banco.usuarioPorLogin(login)) throw new ErroDeConta(`Já existe uma conta com o login "${login}".`, 409);
    await registrar('usuario.criado', { conta: login, nome });
    await banco.criarUsuario({ login, nome });
    return { login, nome };
  }

  // Devolve o link — é a ÚNICA vez em que ele existe por extenso.
  async function convidar(loginCru, registrar) {
    const u = await contaOuErro(loginCru);
    if (!u.ativo) throw new ErroDeConta(`A conta "${u.login}" está desativada. Reative antes de convidar.`, 409);
    const codigo = crypto.randomBytes(24).toString('base64url');
    const validade = new Date(agora() + DIAS_DO_CONVITE * 24 * 3600e3).toISOString();
    await registrar('usuario.convite', { conta: u.login, validade, troca_de_senha: Boolean(u.senha_hash) });
    await banco.atualizarUsuario(u.id, { convite_hash: resumoDoConvite(codigo), convite_expira_em: validade });
    return {
      login: u.login,
      nome: u.nome,
      validade,
      jaTinhaSenha: Boolean(u.senha_hash),
      link: `${base}/area/#convite=${codigo}&login=${encodeURIComponent(u.login)}`,
    };
  }

  async function renomear(loginCru, nomeCru, registrar) {
    const u = await contaOuErro(loginCru);
    const nome = String(nomeCru ?? '').trim().replace(/\s+/g, ' ');
    if (nome.length < 3 || nome.length > 120) throw new ErroDeConta('Informe o nome completo da pessoa.');
    if (nome === u.nome) return { login: u.login, nome, mudou: false };
    await registrar('usuario.renomeado', { conta: u.login, de: u.nome, para: nome });
    await banco.atualizarUsuario(u.id, { nome });
    return { login: u.login, nome, mudou: true };
  }

  // `autorId`: a conta de quem está pedindo, quando é uma pessoa (pela tela).
  async function definirAtiva(loginCru, ativa, registrar, { autorId = null } = {}) {
    const u = await contaOuErro(loginCru);
    if (Boolean(u.ativo) === Boolean(ativa)) return { login: u.login, ativa: Boolean(u.ativo), mudou: false };
    if (!ativa && autorId !== null && u.id === autorId) {
      throw new ErroDeConta('Você não pode desativar a própria conta. Peça a outra pessoa que administra, ou use a linha de comando.', 409);
    }
    if (ativa) {
      await registrar('usuario.reativado', { conta: u.login });
      await banco.atualizarUsuario(u.id, { ativo: true });
    } else {
      // Desativar também anula um convite pendente: uma conta desligada não
      // deve ter uma porta de entrada esquecida aberta.
      await registrar('usuario.desativado', { conta: u.login });
      await banco.atualizarUsuario(u.id, { ativo: false, convite_hash: null, convite_expira_em: null });
    }
    return { login: u.login, ativa: Boolean(ativa), mudou: true, temSenha: Boolean(u.senha_hash) };
  }

  async function definirPermissao(loginCru, permissao, conceder, registrar, { autorId = null } = {}) {
    const u = await contaOuErro(loginCru);
    // hasOwnProperty, e não permissoesValidas[permissao]: "constructor" não é permissão.
    if (typeof permissao !== 'string' || !Object.prototype.hasOwnProperty.call(permissoesValidas, permissao)) {
      throw new ErroDeConta(`Permissão desconhecida: "${permissao || ''}". As que existem: ${Object.keys(permissoesValidas).join(', ')}.`);
    }
    const atuais = Array.isArray(u.permissoes) ? u.permissoes : [];
    if (atuais.includes(permissao) === Boolean(conceder)) return { login: u.login, permissoes: atuais, mudou: false };
    if (!conceder && permissao === 'contas.gerir' && autorId !== null && u.id === autorId) {
      throw new ErroDeConta('Você não pode tirar de si mesmo o direito de gerir contas: ninguém mais conseguiria devolvê-lo pela tela.', 409);
    }
    const novas = conceder ? [...atuais, permissao] : atuais.filter((p) => p !== permissao);
    await registrar(conceder ? 'usuario.permissao-concedida' : 'usuario.permissao-retirada', { conta: u.login, permissao });
    await banco.atualizarUsuario(u.id, { permissoes: novas });
    return { login: u.login, permissoes: novas, mudou: true };
  }

  return { listar, criar, convidar, renomear, definirAtiva, definirPermissao };
}

module.exports = { criarContas, ErroDeConta, situacaoDaConta, retratoDaConta, resumoDoConvite, normalizarLogin, FORMATO_LOGIN, DIAS_DO_CONVITE };
