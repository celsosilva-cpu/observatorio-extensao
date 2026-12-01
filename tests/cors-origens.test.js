// Quais sites podem chamar esta API pelo navegador.
//
// Até 01/12/2026, sem a variável FRONTEND_ORIGIN o servidor aceitava chamadas
// de QUALQUER site e só avisava no registro — mais uma porta que abria sozinha
// se a configuração se perdesse num deploy. Agora, sem a variável, nenhum site
// de fora é aceito: quem usa as telas servidas por este mesmo servidor não
// precisa de permissão nenhuma, e continua funcionando.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { origensPermitidas, aplicarCors } = require('../src/api/cors');

test('a variável vira uma lista limpa; vazia ou ausente, lista vazia', () => {
  assert.deepEqual(origensPermitidas(' https://a.exemplo , https://b.exemplo,, '), ['https://a.exemplo', 'https://b.exemplo']);
  assert.deepEqual(origensPermitidas(''), []);
  assert.deepEqual(origensPermitidas(undefined), []);
});

async function montar(variavel) {
  const avisos = [];
  const app = express();
  aplicarCors(app, { variavel, registro: { warn: (m) => avisos.push(m), log: (m) => avisos.push(m) } });
  app.get('/x', (_req, res) => res.json({ ok: true }));
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const liberado = async (origem) => (await fetch(base + '/x', { headers: { Origin: origem } })).headers.get('access-control-allow-origin');
  return { avisos, liberado, base, fechar: () => new Promise((r) => servidor.close(r)) };
}

test('sem a variável, nenhum site de fora é liberado — e a própria tela segue funcionando', async () => {
  const t = await montar(undefined);
  try {
    assert.equal(await t.liberado('https://qualquer.exemplo'), null);
    assert.equal((await fetch(t.base + '/x')).status, 200, 'pedido sem origem (a tela do próprio servidor) passa');
    assert.equal(t.avisos.length, 1);
    assert.match(t.avisos[0], /nenhum site de fora/);
  } finally { await t.fechar(); }
});

test('com a variável, só os sites da lista são liberados', async () => {
  const t = await montar('https://painel.exemplo');
  try {
    assert.equal(await t.liberado('https://painel.exemplo'), 'https://painel.exemplo');
    assert.equal(await t.liberado('https://outro.exemplo'), null);
  } finally { await t.fechar(); }
});
