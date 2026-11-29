// ============================================================================
// Teste do detector de "sessão caiu na tela de vínculos" do consultor de
// discente (naTelaDeVinculos).
//
// Bug investigado (24/08/2026, noite): o detector considerava "tela de
// vínculos" QUALQUER página que tivesse um link com `escolhaVinculo` no href.
// O cabeçalho das páginas normais do SIGAA também tem um desses ("Alterar
// vínculo"), então o robô, no menu de consultas (geral/menu_consulta.jsf, com
// o formulário de CPF já visível), achava que tinha perdido o vínculo,
// reescolhia, voltava para a mesma tela, via o link de novo e desistia com
// "sessão caiu em vinculos.jsf mesmo após reescolher o vínculo" — sem nunca
// clicar em "Alunos". Ver docs/incidente-busca-discente.md, seção 9.
//
// Regra: só é tela de vínculos se (a) a URL for vinculos.jsf, ou (b) a página
// mostrar "Escolha seu vínculo", ou (c) tiver links de escolha de vínculo e
// NÃO tiver o cabeçalho autenticado ("Módulos"). Um link de vínculo numa
// página autenticada normal NÃO é queda de sessão.
//
// Rodar: node --test tests/participantes-consultor-vinculos.test.js
// ============================================================================
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { naTelaDeVinculos } = require('../src/historico/participantes/consultor-discente');

// Página falsa: só o que o detector usa (url + o que ele lê da página).
function pagina({ url, texto = '', hrefs = [] }) {
  return {
    url: () => url,
    evaluate: async () => ({ texto, hrefs }),
    // compatibilidade com a versão antiga (locator/count) — o teste deve
    // passar independentemente de qual leitura o detector usa
    locator: () => ({ count: async () => hrefs.length }),
  };
}

const CABECALHO = 'SIGAA  Módulos  Caixa Postal  Abrir Chamado  Alterar vínculo  Sair ';

test('menu de consultas com link de vínculo no cabeçalho NÃO é tela de vínculos', async () => {
  const p = pagina({
    url: 'https://sigaa.ufra.edu.br/sigaa/geral/menu_consulta.jsf',
    texto: CABECALHO + 'Consultas Gerais  Alunos  Cursos  Turmas  Buscar Discente  CPF ',
    hrefs: ['/sigaa/escolhaVinculo.do?dispatch=listar'],
  });
  assert.equal(await naTelaDeVinculos(p), false);
});

test('formulário de busca de discente com link de vínculo no cabeçalho NÃO é tela de vínculos', async () => {
  const p = pagina({
    url: 'https://sigaa.ufra.edu.br/sigaa/graduacao/busca_discente.jsf',
    texto: CABECALHO + 'Informe os critérios de busca  Matrícula  CPF  Nome do Discente  Buscar ',
    hrefs: ['/sigaa/escolhaVinculo.do?dispatch=listar'],
  });
  assert.equal(await naTelaDeVinculos(p), false);
});

test('URL vinculos.jsf É tela de vínculos', async () => {
  const p = pagina({ url: 'https://sigaa.ufra.edu.br/sigaa/vinculos.jsf', texto: 'Escolha seu vínculo para operar o sistema', hrefs: ['/sigaa/escolhaVinculo.do?dispatch=escolher&vinculo=1'] });
  assert.equal(await naTelaDeVinculos(p), true);
});

test('texto "Escolha seu vínculo" É tela de vínculos mesmo com outra URL', async () => {
  const p = pagina({ url: 'https://sigaa.ufra.edu.br/sigaa/verMenuGraduacao.do', texto: 'Escolha seu vínculo para operar o sistema  Servidor  PRÓ-REITORIA DE EXTENSÃO', hrefs: ['/sigaa/escolhaVinculo.do?dispatch=escolher&vinculo=1', '/sigaa/escolhaVinculo.do?dispatch=escolher&vinculo=2'] });
  assert.equal(await naTelaDeVinculos(p), true);
});

test('links de vínculo SEM cabeçalho autenticado (sem "Módulos") É tela de vínculos', async () => {
  const p = pagina({ url: 'https://sigaa.ufra.edu.br/sigaa/verMenuGraduacao.do', texto: 'Selecione  Servidor  PRÓ-REITORIA DE EXTENSÃO  Docente ', hrefs: ['/sigaa/escolhaVinculo.do?dispatch=escolher&vinculo=1'] });
  assert.equal(await naTelaDeVinculos(p), true);
});

test('página autenticada comum, sem link de vínculo, NÃO é tela de vínculos', async () => {
  const p = pagina({ url: 'https://sigaa.ufra.edu.br/sigaa/telaAvisoLogon.jsf', texto: CABECALHO + 'Avisos ', hrefs: [] });
  assert.equal(await naTelaDeVinculos(p), false);
});
