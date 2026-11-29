const test = require('node:test');
const assert = require('node:assert');
const { classificarTelaPosLogin, noDoCluster } = require('../src/automation/login');

// Trechos reais capturados em 29/09/2026 (diagnóstico do bloqueio intermitente).
const BLOQUEIO = 'Utilizamos cookies em nosso site. Ao navegar no SIGAA, você está concordando com nossa '
  + 'política de monitoramento de cookies. Por favor, clique em Ciente. Ciente UFRA - SIGAA - Sistema '
  + 'Integrado de Gestão de Atividades Acadêmicas ACESSO BLOQUEADO USUÁRIO NÃO AUTORIZADO A ACESSAR O '
  + 'SIGAA: O LOGIN INFORMADO NÃO POSSUI CONTA ATIVA NO SISTEMA. SAIR SIGAA | Superintendência de '
  + 'Tecnologia da Informação e Comunicação - (91) 3210-5208 | Copyright © 2006-2026 - UFRN - '
  + 'sigaa1.sigaa1 - v4.20.6_11.127.16';
const VINCULOS = 'Ciente UFRA - SIGAA Tempo de Sessão: 01:30 SAIR CELSO CARDOSO SILVA Escolha seu vínculo '
  + 'para operar o sistema Caro Usuário, O sistema detectou que você possui mais de um vínculo ativo com a '
  + 'instituição. Servidor 2426459 Lotação: PRÓ-REITORIA DE EXTENSÃO Chefia/Diretoria 2426459 Unidade: '
  + 'DIVISÃO DE ESPORTE EVENTO E CULTURA SIGAA | ... - UFRN - sigaa3.sigaa3 - v4.20.6_11.127.16';

test('tela de bloqueio do nó é reconhecida pelo texto', () => {
  assert.strictEqual(
    classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/login/cas?ticket=ST-1-abc-sso', BLOQUEIO),
    'bloqueado');
});

test('tela de vínculos é reconhecida pela URL', () => {
  assert.strictEqual(classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/vinculos.jsf', VINCULOS), 'vinculos');
});

test('tela de vínculos é reconhecida pelo texto mesmo se a URL ainda não trocou', () => {
  assert.strictEqual(classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/login/cas?ticket=ST-2-x-sso', VINCULOS), 'vinculos');
});

test('a URL de vínculos vence mesmo com o aviso de cookies no texto', () => {
  assert.strictEqual(classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/vinculos.jsf', 'Ciente'), 'vinculos');
});

test('tela ainda carregando fica indefinida (não é sucesso nem bloqueio)', () => {
  assert.strictEqual(classificarTelaPosLogin('https://autenticacao.ufra.edu.br/sso-server/login', ''), 'indefinido');
  assert.strictEqual(classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/login/cas?ticket=ST-3-y-sso', 'Ciente UFRA - SIGAA'), 'indefinido');
});

test('a frase "não possui conta ativa" basta, mesmo sem o título ACESSO BLOQUEADO', () => {
  assert.strictEqual(
    classificarTelaPosLogin('https://sigaa.ufra.edu.br/sigaa/login/cas?ticket=ST-4-z-sso',
      'O LOGIN INFORMADO NÃO POSSUI CONTA ATIVA NO SISTEMA.'),
    'bloqueado');
});

test('identifica qual nó do cluster atendeu (para o diagnóstico)', () => {
  assert.strictEqual(noDoCluster(BLOQUEIO), 'sigaa1.sigaa1');
  assert.strictEqual(noDoCluster(VINCULOS), 'sigaa3.sigaa3');
  assert.strictEqual(noDoCluster('sem rodapé'), null);
});
