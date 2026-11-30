// Área restrita do Observatório: guarda de senha e crachá de sessão.
//
// A área existe para que cada ação tenha um autor. Estas duas peças são o que
// sustenta isso: a senha de cada pessoa (nunca guardada, só o resumo) e o
// crachá que diz, a cada pedido, quem está pedindo.
//
// Senhas e segredos aqui são de mentira e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');
const senha = require('../src/api/area/senha');
const { criarSessaoArea } = require('../src/api/area/sessao');

const HORA = 60 * 60 * 1000;

// ── senha ───────────────────────────────────────────────────────────────────

test('o resumo guardado não contém a senha e confere só com a senha certa', async () => {
  const resumo = await senha.gerarResumo('quatro-palavras-de-teste-aqui');
  assert.match(resumo, /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.equal(resumo.includes('quatro-palavras'), false);
  assert.equal(await senha.confere('quatro-palavras-de-teste-aqui', resumo), true);
  assert.equal(await senha.confere('quatro-palavras-de-teste-aquI', resumo), false);
  assert.equal(await senha.confere('', resumo), false);
});

test('a mesma senha gera resumos diferentes (sal próprio por pessoa)', async () => {
  const a = await senha.gerarResumo('quatro-palavras-de-teste-aqui');
  const b = await senha.gerarResumo('quatro-palavras-de-teste-aqui');
  assert.notEqual(a, b);
  assert.equal(await senha.confere('quatro-palavras-de-teste-aqui', b), true);
});

test('resumo corrompido ou de formato desconhecido nunca confere — e não estoura', async () => {
  for (const ruim of ['', null, undefined, 'texto-qualquer', 'scrypt$1$2$3', 'md5$abc$def', 'scrypt$x$8$1$AAAA$BBBB']) {
    assert.equal(await senha.confere('qualquer-senha-de-teste', ruim), false);
  }
});

test('senha curta é recusada com explicação', () => {
  assert.equal(senha.problemaDaSenha('quatro-palavras-de-teste-aqui'), null);
  assert.match(senha.problemaDaSenha('curta'), /pelo menos/);
  assert.match(senha.problemaDaSenha('setecar'), /pelo menos 8/, 'sete caracteres ainda é pouco');
  assert.equal(senha.problemaDaSenha('oitocara'), null, 'oito caracteres passa');
  assert.match(senha.problemaDaSenha(''), /pelo menos/);
  assert.match(senha.problemaDaSenha(undefined), /pelo menos/);
});

// ── crachá ──────────────────────────────────────────────────────────────────

function nova(opcoes = {}) {
  let agora = 1_000_000_000_000;
  const s = criarSessaoArea({ segredo: 'segredo-de-teste', agora: () => agora, ...opcoes });
  return { s, avancar: (ms) => { agora += ms; } };
}

test('o crachá devolve a pessoa para quem foi emitido', () => {
  const { s } = nova();
  assert.equal(s.lerValor(s.criarValor(42)), 42);
  assert.equal(s.lerValor(s.criarValor(7)), 7);
});

test('crachá vence em 12 horas', () => {
  const { s, avancar } = nova();
  const cracha = s.criarValor(42);
  avancar(11 * HORA);
  assert.equal(s.lerValor(cracha), 42);
  avancar(2 * HORA);
  assert.equal(s.lerValor(cracha), null);
});

test('não dá para trocar a pessoa nem esticar a validade de um crachá', () => {
  const { s } = nova();
  const [id, expira, assinatura] = s.criarValor(42).split('.');
  // Virar outra pessoa mantendo a assinatura — o ataque que mais importa aqui,
  // porque é o que faria o registro culpar a pessoa errada.
  assert.equal(s.lerValor(`1.${expira}.${assinatura}`), null);
  assert.equal(s.lerValor(`${id}.${Number(expira) + 999 * HORA}.${assinatura}`), null);
  assert.equal(s.lerValor(`${id}.${expira}.${'0'.repeat(assinatura.length)}`), null);
  for (const lixo of ['', null, undefined, 'abc', '1.2', '1.2.3.4', 'x.y.z']) {
    assert.equal(s.lerValor(lixo), null);
  }
});

test('crachá de um servidor não vale em outro (segredo diferente)', () => {
  const cracha = nova().s.criarValor(42);
  assert.equal(nova({ segredo: 'outro-segredo-de-teste' }).s.lerValor(cracha), null);
});

test('sem segredo configurado não se emite nem se aceita crachá', () => {
  const { s } = nova({ segredo: '' });
  assert.equal(s.disponivel, false);
  assert.equal(s.lerValor(s.criarValor(42)), null);
});

test('lê o cookie da área no meio de outros cookies', () => {
  const { s } = nova();
  const req = (cookie) => ({ get: (n) => (n.toLowerCase() === 'cookie' ? cookie : undefined) });
  const cracha = s.criarValor(42);
  assert.equal(s.usuarioDoPedido(req(`a=1; ${s.NOME_COOKIE}=${cracha}; b=2`)), 42);
  assert.equal(s.usuarioDoPedido(req('a=1')), null);
  assert.equal(s.usuarioDoPedido(req(undefined)), null);
});

test('freio contra adivinhação conta por login E por endereço', () => {
  const { s, avancar } = nova();
  for (let i = 0; i < s.MAX_FALHAS; i++) s.registrarFalha('ana', '1.1.1.1');
  assert.equal(s.bloqueado('ana', '2.2.2.2'), true, 'o login atacado fica travado mesmo de outro endereço');
  assert.equal(s.bloqueado('bruno', '1.1.1.1'), true, 'o endereço que atacou fica travado para qualquer login');
  assert.equal(s.bloqueado('bruno', '2.2.2.2'), false, 'quem não tem nada com isso segue normal');
  avancar(16 * 60 * 1000);
  assert.equal(s.bloqueado('ana', '1.1.1.1'), false);
});
