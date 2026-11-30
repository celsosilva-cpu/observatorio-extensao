// Contas da área restrita do Observatório (só servidores da PROEX).
//
// Não existe cadastro aberto: cada conta é criada aqui, uma a uma, por quem
// administra o sistema. A conta nasce SEM senha. Para a pessoa entrar, gera-se
// um CONVITE: um link de uso único, válido por 7 dias, em que ela mesma define
// a senha. Ninguém além dela chega a conhecer a senha — nem quem a convidou.
//
// Uso:
//   node scripts/usuario-area.js listar
//   node scripts/usuario-area.js criar     <login> "<Nome completo>"
//   node scripts/usuario-area.js convidar  <login>      (também serve para "esqueci a senha")
//   node scripts/usuario-area.js renomear  <login> "<Nome completo>"
//   node scripts/usuario-area.js desativar <login>
//   node scripts/usuario-area.js reativar  <login>
//   node scripts/usuario-area.js permitir  <login> <permissão>   (ex.: coleta.equipe)
//   node scripts/usuario-area.js revogar   <login> <permissão>
//
// O link do convite aparece SÓ na tela de quem rodou o comando. No banco fica
// apenas a impressão digital dele (um resumo que não permite refazer o link).
// Entregue o link à pessoa por um canal direto; ele dá acesso à conta.
//
// Tudo o que este comando faz fica no registro de atividades da área.

require('dotenv').config();
const crypto = require('crypto');
const os = require('os');
const banco = require('../src/api/area/banco');
const { resumoDoConvite, normalizarLogin, PERMISSOES } = require('../src/api/area');

const ENDERECO = (process.env.AREA_URL || 'https://observatorio-extensao-production.up.railway.app').replace(/\/+$/, '');
const DIAS_DO_CONVITE = 7;
const FORMATO_LOGIN = /^[a-z0-9._-]{3,40}$/;

// Quem está no teclado. Não é uma conta da área, então o registro diz isso com
// todas as letras em vez de emprestar o nome de alguém.
const OPERADOR = (() => { try { return os.userInfo().username; } catch (_) { return 'desconhecido'; } })();

async function registrar(acao, conta, extra = {}) {
  await banco.gravarAuditoria({
    usuario_id: null,
    usuario_login: null,
    usuario_nome: 'Administração (terminal)',
    acao,
    detalhes: { conta, por: OPERADOR, ...extra },
    endereco: null,
  });
}

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

async function contaOuSai(login) {
  if (!login) sair('Faltou o login. Exemplo: node scripts/usuario-area.js convidar ana.souza');
  const u = await banco.usuarioPorLogin(normalizarLogin(login));
  if (!u) sair(`Não existe conta com o login "${normalizarLogin(login)}". Use "listar" para ver as que existem.`);
  return u;
}

const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function situacao(u, agora = Date.now()) {
  if (!u.ativo) return 'desativada';
  if (u.senha_hash) return 'ativa';
  if (u.convite_expira_em && new Date(u.convite_expira_em).getTime() > agora) return `convite até ${data(u.convite_expira_em)}`;
  return 'sem senha e sem convite válido';
}

const comandos = {
  async listar() {
    const todos = await banco.listarUsuarios();
    if (todos.length === 0) return console.log('Nenhuma conta criada ainda.');
    console.table(todos.map((u) => ({
      login: u.login, nome: u.nome, situação: situacao(u), 'último acesso': data(u.ultimo_acesso_em),
      'pode também': (u.permissoes || []).join(', ') || '—',
    })));
  },

  async criar(loginCru, nomeCru) {
    const login = normalizarLogin(loginCru);
    const nome = String(nomeCru ?? '').trim();
    if (!FORMATO_LOGIN.test(login)) sair('Login inválido: use de 3 a 40 caracteres entre letras minúsculas, números, ponto, hífen e sublinhado.');
    if (nome.length < 3) sair('Faltou o nome da pessoa, entre aspas. Exemplo: criar ana.souza "Ana de Souza"');
    if (await banco.usuarioPorLogin(login)) sair(`Já existe uma conta com o login "${login}".`);
    await banco.criarUsuario({ login, nome });
    await registrar('usuario.criado', login, { nome });
    console.log(`Conta "${login}" (${nome}) criada, ainda sem senha.`);
    console.log(`Para a pessoa poder entrar: node scripts/usuario-area.js convidar ${login}`);
  },

  async convidar(loginCru) {
    const u = await contaOuSai(loginCru);
    if (!u.ativo) sair(`A conta "${u.login}" está desativada. Reative antes de convidar.`);
    const codigo = crypto.randomBytes(24).toString('base64url');
    const expira = new Date(Date.now() + DIAS_DO_CONVITE * 24 * 3600e3).toISOString();
    await banco.atualizarUsuario(u.id, { convite_hash: resumoDoConvite(codigo), convite_expira_em: expira });
    await registrar('usuario.convite', u.login, { validade: expira, troca_de_senha: Boolean(u.senha_hash) });
    console.log('');
    console.log(`Convite para ${u.nome} (${u.login}) — vale até ${data(expira)} e serve uma única vez:`);
    console.log('');
    console.log(`  ${ENDERECO}/area/#convite=${codigo}&login=${encodeURIComponent(u.login)}`);
    console.log('');
    console.log('Entregue este link só a essa pessoa, por um canal direto. Quem tiver o link define a senha da conta.');
    if (u.senha_hash) console.log('A senha atual continua valendo até a pessoa definir a nova por este link.');
  },

  async renomear(loginCru, nomeCru) {
    const u = await contaOuSai(loginCru);
    const nome = String(nomeCru ?? '').trim();
    if (nome.length < 3) sair('Faltou o nome novo, entre aspas.');
    await banco.atualizarUsuario(u.id, { nome });
    await registrar('usuario.renomeado', u.login, { de: u.nome, para: nome });
    console.log(`A conta "${u.login}" agora aparece como "${nome}".`);
  },

  async desativar(loginCru) {
    const u = await contaOuSai(loginCru);
    // Desativar também anula um convite pendente: uma conta desligada não deve
    // ter uma porta de entrada esquecida aberta.
    await banco.atualizarUsuario(u.id, { ativo: false, convite_hash: null, convite_expira_em: null });
    await registrar('usuario.desativado', u.login);
    console.log(`Conta "${u.login}" desativada. O acesso cai na hora, mesmo que a pessoa esteja logada.`);
  },

  // Dá a UMA conta o direito de fazer uma das ações restritas.
  async permitir(loginCru, permissao) {
    const u = await contaOuSai(loginCru);
    if (!PERMISSOES[permissao]) sair(`Permissão desconhecida: "${permissao || ''}". As que existem: ${Object.keys(PERMISSOES).join(', ')}.`);
    const atuais = u.permissoes || [];
    if (atuais.includes(permissao)) return console.log(`A conta "${u.login}" já pode ${PERMISSOES[permissao]}.`);
    await banco.atualizarUsuario(u.id, { permissoes: [...atuais, permissao] });
    await registrar('usuario.permissao-concedida', u.login, { permissao });
    console.log(`A conta "${u.login}" agora pode ${PERMISSOES[permissao]}. Vale na hora, sem precisar entrar de novo.`);
  },

  async revogar(loginCru, permissao) {
    const u = await contaOuSai(loginCru);
    const atuais = u.permissoes || [];
    if (!atuais.includes(permissao)) return console.log(`A conta "${u.login}" não tem a permissão "${permissao || ''}".`);
    await banco.atualizarUsuario(u.id, { permissoes: atuais.filter((p) => p !== permissao) });
    await registrar('usuario.permissao-retirada', u.login, { permissao });
    console.log(`A conta "${u.login}" não pode mais ${PERMISSOES[permissao] || permissao}. Vale na hora.`);
  },

  async reativar(loginCru) {
    const u = await contaOuSai(loginCru);
    await banco.atualizarUsuario(u.id, { ativo: true });
    await registrar('usuario.reativado', u.login);
    console.log(`Conta "${u.login}" reativada.${u.senha_hash ? '' : ' Ela ainda não tem senha: gere um convite.'}`);
  },
};

async function main() {
  const [comando, ...args] = process.argv.slice(2);
  const executar = comandos[comando];
  if (!executar) {
    sair('Comandos: listar | criar <login> "<Nome>" | convidar <login> | renomear <login> "<Nome>" | desativar <login> | reativar <login> | permitir <login> <permissão> | revogar <login> <permissão>');
  }
  await executar(...args);
}

if (require.main === module) {
  main().catch((e) => sair(`Não deu certo: ${e.message}`));
}

module.exports = { situacao };
