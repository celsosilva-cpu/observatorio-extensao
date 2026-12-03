// Leitor do portal público de extensão (src/historico/agenda-publica.js).
//
// Nada aqui vai à rede: as três telas do SIGAA estão gravadas em
// tests/amostras/, do jeito que o portal as serviu em 03/12/2026. Se o SIGAA
// mudar a tela, o teste continua passando e a coleta quebra em silêncio — por
// isso o robô (scripts/coletar-agenda.js) grita quando a lista vem vazia.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const {
  lerLista, lerDetalhe, lerBusca, paraISO, limpar, decodificar, URL_DETALHE,
} = require('../src/historico/agenda-publica');

const amostra = (nome) => fs.readFileSync(path.join(__dirname, 'amostras', nome), 'utf8');

test('a lista de inscrições abertas vira fichas com prazo e vagas', () => {
  const lista = lerLista(amostra('agenda-lista.html'));
  assert.ok(lista.length >= 1, 'a amostra tem ações');
  for (const a of lista) {
    assert.match(a.sigaaId, /^\d+$/, 'todo item traz o id interno do SIGAA');
    assert.ok(a.titulo, 'todo item traz título');
    assert.match(a.inscricaoAte, /^\d{4}-\d{2}-\d{2}$/, 'o prazo sai em data de banco');
    assert.ok(['CURSO', 'EVENTO'].includes(a.tipo), `tipo inesperado: ${a.tipo}`);
    assert.strictEqual(typeof a.vagas.total, 'number');
  }
});

test('o detalhe traz período, equipe inteira e as fotos reais', () => {
  const d = lerDetalhe(amostra('agenda-detalhe.html'));
  assert.ok(d.titulo);
  assert.strictEqual(d.periodoInicio, '2026-12-04');
  assert.strictEqual(d.periodoFim, '2026-12-04', 'um dia só: fim igual ao início');
  // Cada membro da equipe é uma TABELA à parte, todas com o mesmo id.
  // Pegar só a primeira devolvia 1 pessoa de 13 — por isso o número exato.
  assert.strictEqual(d.equipe.length, 13);
  assert.ok(d.equipe.every((p) => p.nome), 'ninguém entra sem nome');
  assert.ok(d.fotos.length >= 1, 'a ação da amostra tem foto cadastrada');
  assert.ok(d.fotos.every((u) => u.startsWith('https://sigaa.ufra.edu.br/sigaa/ver')));
  // O endereço do retrato de cada pessoa vem junto; quem pode ser publicado é
  // decisão do gerador (src/agenda/retrato.js), não da leitura.
  const comRetrato = d.equipe.filter((p) => p.foto);
  assert.ok(comRetrato.length >= 1, 'a amostra tem gente com retrato no SIGAA');
  assert.ok(comRetrato.every((p) => /^https:\/\/sigaa\.ufra\.edu\.br\/shared\/verFoto\?idFoto=\d+&key=[0-9a-f]+$/.test(p.foto)));
});

test('o detalhe NÃO carrega contato de ninguém', () => {
  // O portal mostra e-mail e telefone do responsável. O Observatório não
  // publica contato pessoal — e a forma mais segura de não publicar é não ler.
  const d = lerDetalhe(amostra('agenda-detalhe.html'));
  const tudo = JSON.stringify(d);
  assert.ok(!/@/.test(tudo), 'nenhum e-mail atravessou o leitor');
  assert.ok(!/\(\d{2}\)|\d{4,5}-\d{4}/.test(tudo), 'nenhum telefone atravessou o leitor');
});

test('a busca pública devolve ano e título separados', () => {
  const l = lerBusca(amostra('agenda-busca.html'));
  assert.ok(l.length > 50, `a amostra é a busca de um ano inteiro (${l.length})`);
  assert.strictEqual(l.filter((a) => !a.ano).length, 0, 'todo item tem ano');
  // A PRIMEIRA linha da tabela vem com um pedaço de script colado na célula;
  // se o leitor não limpar isso, o título fica "function dpf(f) {var adp…".
  assert.ok(!/function dpf/.test(l[0].titulo), `script vazou no título: ${l[0].titulo}`);
  assert.ok(l.every((a) => /^\d+$/.test(a.sigaaId)));
});

test('data é texto, nunca relógio', () => {
  assert.strictEqual(paraISO('04/12/2026'), '2026-12-04');
  assert.strictEqual(paraISO('4/12/2026'), null, 'formato torto não vira data silenciosamente');
  assert.strictEqual(paraISO(null), null);
});

test('as entidades do SIGAA viram letra de gente', () => {
  assert.strictEqual(decodificar('CI&Ecirc;NCIAS'), 'CIÊNCIAS');
  assert.strictEqual(decodificar('A&#231;&#227;o 1&#186;'), 'Ação 1º');
  assert.strictEqual(limpar('<b>  Extens&atilde;o  </b>  rural '), 'Extensão rural');
});

test('o link permanente é o do portal público', () => {
  assert.strictEqual(URL_DETALHE('5831'),
    'https://sigaa.ufra.edu.br/sigaa/link/public/extensao/visualizacaoAcaoExtensao/5831');
});
