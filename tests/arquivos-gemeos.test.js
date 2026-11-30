// Dois arquivos deste repositório têm um gêmeo idêntico no repositório da
// automação (sigaa-automacao): o login do SIGAA e a trava que impede dois robôs
// de entrarem ao mesmo tempo. Os dois serviços usam a mesma conta e a mesma
// trava — se as cópias se afastarem, um pode deixar de respeitar o outro.
//
// Este teste não enxerga o outro repositório. O que ele faz é LACRAR o conteúdo:
// quem mexer num gêmeo vê o teste falhar e é lembrado de levar a mesma mudança
// para a outra cópia. Só depois disso o lacre é atualizado — nos dois lados.
//
// Lacres conferidos em 30/11/2026: as duas cópias de cada arquivo eram iguais.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LACRES = {
  'src/automation/login.js': 'ba6b61f88777077283c153a52697bac7a5531378b2211923cca1a20a95626bff',
  'src/automation/trava-sigaa.js': 'eca2651609e0bb1527a368fc41e9b91f20de2198ab03c72a494fa800bd02ac92',
};

// O fim de linha muda entre Windows e Linux; o conteúdo, não.
function lacreDe(relativo) {
  const texto = fs.readFileSync(path.join(__dirname, '..', relativo), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(texto, 'utf8').digest('hex');
}

for (const [arquivo, esperado] of Object.entries(LACRES)) {
  test(`${arquivo} continua igual ao gêmeo do repositório da automação`, () => {
    const atual = lacreDe(arquivo);
    assert.equal(atual, esperado,
      `${arquivo} mudou. Ele tem um gêmeo em sigaa-automacao: leve a MESMA mudança para lá `
      + `e só então atualize o lacre, nos dois repositórios, para ${atual}`);
  });
}
