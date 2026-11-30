// Contas da área restrita do Observatório (só servidores da PROEX), pela linha
// de comando.
//
// O dia a dia é pela tela "Contas" da própria área, para quem tem a permissão
// "contas.gerir". Este comando é a PORTA DOS FUNDOS: é por ele que se cria a
// primeira conta, e é por ele que se recupera o acesso se a única pessoa que
// gere contas ficar para fora. As regras são as mesmas (src/api/area/contas.js).
//
// Não existe cadastro aberto: cada conta é criada uma a uma. A conta nasce SEM
// senha. Para a pessoa entrar, gera-se um CONVITE: um link de uso único, válido
// por 7 dias, em que ela mesma define a senha. Ninguém além dela chega a
// conhecer a senha — nem quem a convidou.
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
const os = require('os');
const banco = require('../src/api/area/banco');
const { PERMISSOES } = require('../src/api/area');
const { criarContas } = require('../src/api/area/contas');

const contas = criarContas({ banco, permissoesValidas: PERMISSOES });

// Quem está no teclado. Não é uma conta da área, então o registro diz isso com
// todas as letras em vez de emprestar o nome de alguém.
const OPERADOR = (() => { try { return os.userInfo().username; } catch (_) { return 'desconhecido'; } })();

async function registrar(acao, detalhes = {}) {
  await banco.gravarAuditoria({
    usuario_id: null,
    usuario_login: null,
    usuario_nome: 'Administração (terminal)',
    acao,
    detalhes: { ...detalhes, por: OPERADOR },
    endereco: null,
  });
}

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const SITUACAO = {
  ativa: () => 'ativa',
  desativada: () => 'desativada',
  convidada: (c) => `convite até ${data(c.conviteAte)}`,
  'sem acesso': () => 'sem senha e sem convite válido',
};

const comandos = {
  async listar() {
    const todas = await contas.listar();
    if (todas.length === 0) return console.log('Nenhuma conta criada ainda.');
    console.table(todas.map((c) => ({
      login: c.login, nome: c.nome, situação: SITUACAO[c.situacao](c), 'último acesso': data(c.ultimoAcesso),
      'pode também': c.permissoes.join(', ') || '—',
    })));
  },

  async criar(login, nome) {
    const c = await contas.criar({ login, nome }, registrar);
    console.log(`Conta "${c.login}" (${c.nome}) criada, ainda sem senha.`);
    console.log(`Para a pessoa poder entrar: node scripts/usuario-area.js convidar ${c.login}`);
  },

  async convidar(login) {
    const c = await contas.convidar(login, registrar);
    console.log('');
    console.log(`Convite para ${c.nome} (${c.login}) — vale até ${data(c.validade)} e serve uma única vez:`);
    console.log('');
    console.log(`  ${c.link}`);
    console.log('');
    console.log('Entregue este link só a essa pessoa, por um canal direto. Quem tiver o link define a senha da conta.');
    if (c.jaTinhaSenha) console.log('A senha atual continua valendo até a pessoa definir a nova por este link.');
  },

  async renomear(login, nome) {
    const c = await contas.renomear(login, nome, registrar);
    console.log(c.mudou ? `A conta "${c.login}" agora aparece como "${c.nome}".` : `A conta "${c.login}" já tinha esse nome.`);
  },

  async desativar(login) {
    const c = await contas.definirAtiva(login, false, registrar);
    console.log(c.mudou ? `Conta "${c.login}" desativada. O acesso cai na hora, mesmo que a pessoa esteja logada.` : `A conta "${c.login}" já estava desativada.`);
  },

  async reativar(login) {
    const c = await contas.definirAtiva(login, true, registrar);
    if (!c.mudou) return console.log(`A conta "${c.login}" já estava ativa.`);
    console.log(`Conta "${c.login}" reativada.${c.temSenha ? '' : ' Ela ainda não tem senha: gere um convite.'}`);
  },

  async permitir(login, permissao) {
    const c = await contas.definirPermissao(login, permissao, true, registrar);
    console.log(c.mudou ? `A conta "${c.login}" agora pode ${PERMISSOES[permissao]}. Vale na hora, sem precisar entrar de novo.`
      : `A conta "${c.login}" já pode ${PERMISSOES[permissao]}.`);
  },

  async revogar(login, permissao) {
    const c = await contas.definirPermissao(login, permissao, false, registrar);
    console.log(c.mudou ? `A conta "${c.login}" não pode mais ${PERMISSOES[permissao]}. Vale na hora.`
      : `A conta "${c.login}" não tinha essa permissão.`);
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
  // Sem process.exit aqui: sair no tranco com uma conexão ao banco ainda aberta
  // faz o Node do Windows imprimir um erro interno feio depois da mensagem.
  main().catch((e) => {
    console.error(e.paraQuemPediu ? e.message : `Não deu certo: ${e.message}`);
    process.exitCode = 1;
  });
}
