// O perfil dos estudantes na forma de tabela: sem nome, sem matrícula, sem a
// lista de deficiências — e ainda assim dando as mesmas contagens.
//
// Pessoas, matrículas e segredos aqui são inventados e só existem neste arquivo.

const test = require('node:test');
const assert = require('node:assert/strict');

const { classificarPerfil, classeIngresso, norm } = require('../src/historico/perfil-discente');
const {
  criarEmbaralhador, linhaDoRegistro, linhasDoArquivo, registroDaLinha, resolverPerfil, resumo,
  linhasCasadas, MINIMO_DE_CASAMENTO, impressaoDaChave,
} = require('../src/historico/perfil-discente-tabela');

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres-aqui';
const embaralhar = criarEmbaralhador(SEGREDO);

const ARQUIVO = {
  'ANA DE TESTE': { estado: 'ok', por: 'nome', matricula: '2021009999', sexo: 'F', genero: 'Mulher cisgênero',
    corRaca: 'Parda', formaIngresso: 'SISU', cota: '*L2 - Candidatos autodeclarados pretos, pardos ou indígenas', comunidade: '-',
    possuiDeficiencia: 'Sim', deficiencias: 'Deficiência de teste, muito específica', nivel: 'graduacao' },
  'BIA DE TESTE': { estado: 'ok', por: 'nome', matricula: '2020001111', sexo: 'f', genero: '',
    corRaca: 'Branca', formaIngresso: 'SISU', cota: '', comunidade: '', possuiDeficiencia: 'Não', deficiencias: '', nivel: 'graduacao' },
  'CAIO DE TESTE': { estado: 'ok', por: 'nome', matricula: '2023002222', sexo: 'M', genero: '',
    corRaca: 'Indígena', formaIngresso: 'PROCESSO SELETIVO ESPECIAL', cota: '', comunidade: 'Indígena', possuiDeficiencia: 'Não', deficiencias: '', nivel: 'graduacao' },
  'DUDA DA POS': { estado: 'ok', por: 'nome-pos', matricula: '2024003333', sexo: 'F', corRaca: 'Preta', formaIngresso: 'SELEÇÃO', nivel: 'pos-graduacao' },
  'EVA SEM NIVEL GRAVADO': { estado: 'ok', por: 'nome', matricula: '2022004444', sexo: 'F', corRaca: 'Preta',
    formaIngresso: 'VESTIBULAR', cota: 'LB_Q - LB_Q - Quilombolas', comunidade: 'Quilombola', possuiDeficiencia: 'Não' },
  'FULANO NAO ACHADO': { estado: 'fora-da-graduacao' },
  'GIL QUE E SERVIDOR': { estado: 'servidor', vinculo: 'TAE', antes: 'fora-da-graduacao' },
};

test('o nome não sobe: a chave é embaralhada, depende do segredo e não se desfaz', () => {
  const linhas = linhasDoArquivo(ARQUIVO, embaralhar);
  const tudo = JSON.stringify(linhas);
  for (const nome of Object.keys(ARQUIVO)) {
    assert.equal(tudo.includes(nome), false, 'nome completo não aparece');
    assert.equal(tudo.toUpperCase().includes(nome.split(' ')[0] + ' '), false, 'nem o primeiro nome');
  }
  assert.match(linhas[0].chave, /^[0-9a-f]{64}$/);
  assert.equal(embaralhar('ANA DE TESTE'), embaralhar('ANA DE TESTE'), 'a mesma pessoa cai sempre na mesma chave');
  const outro = criarEmbaralhador('outro-segredo-de-teste-tambem-com-mais-de-32');
  assert.notEqual(outro('ANA DE TESTE'), embaralhar('ANA DE TESTE'), 'sem o segredo certo não se chega à chave');
});

test('matrícula, lista de deficiências e identidade de gênero não sobem', () => {
  const linha = linhaDoRegistro('ANA DE TESTE', ARQUIVO['ANA DE TESTE'], embaralhar);
  const texto = JSON.stringify(linha);
  assert.equal(texto.includes('2021009999'), false);
  assert.equal(texto.includes('muito específica'), false);
  assert.equal(texto.includes('cisgênero'), false);
  assert.equal(texto.includes('Candidatos autodeclarados'), false, 'da cota sobe só o código');
  assert.deepEqual(Object.keys(linha).sort(), ['ano_ingresso', 'chave', 'comunidade', 'cor_raca', 'cota', 'estado',
    'forma_ingresso', 'nivel', 'possui_deficiencia', 'sexo']);
  assert.equal(linha.ano_ingresso, '2021');
  assert.equal(linha.cota, 'L2');
  assert.equal(linha.possui_deficiencia, 'Sim');
});

test('a impressão da chave distingue chaves sem revelar nenhuma', () => {
    const a = impressaoDaChave(SEGREDO), b = impressaoDaChave('outro-segredo-de-teste-tambem-com-mais-de-32');
    assert.match(a.impressao, /^[0-9a-f]{6}$/);
    assert.notEqual(a.impressao, b.impressao);
    assert.equal(a.tamanho, SEGREDO.length);
    assert.deepEqual(impressaoDaChave(`  ${SEGREDO}\n`), a, 'espaço em volta não muda a chave nem a impressão');
    assert.equal(SEGREDO.includes(a.impressao), false);
    assert.equal(impressaoDaChave(''), null);
});

test('sem o segredo, ou com segredo curto, não embaralha', () => {
  assert.throws(() => criarEmbaralhador(''), /CPF_HASH_KEY não definida/);
  assert.throws(() => criarEmbaralhador('curto'), /curta demais/);
});

test('a linha da tabela classifica igual à ficha do arquivo, em todas as réguas', () => {
  for (const [nome, reg] of Object.entries(ARQUIVO)) {
    if (reg.estado !== 'ok') continue;
    const volta = registroDaLinha(linhaDoRegistro(nome, reg, embaralhar));
    assert.deepEqual(classificarPerfil(volta), classificarPerfil(reg), `réguas de ${nome}`);
    assert.equal(classeIngresso(volta), classeIngresso(reg), `ingresso de ${nome}`);
  }
  // Os casos que as regras distinguem estão mesmo cobertos:
  assert.equal(classeIngresso(ARQUIVO['ANA DE TESTE']), 'renda');
  assert.equal(classeIngresso(ARQUIVO['BIA DE TESTE']), 'ampla_deduzida');   // SISU 2020, sem cota gravada
  assert.equal(classeIngresso(ARQUIVO['CAIO DE TESTE']), 'pse');
  assert.equal(classificarPerfil(ARQUIVO['EVA SEM NIVEL GRAVADO']).quilombola, 'sim');
});

test('o nível vai resolvido, mesmo quando o arquivo ainda não o gravou', () => {
  const linhas = linhasDoArquivo(ARQUIVO, embaralhar);
  const de = (nome) => linhas.find((l) => l.chave === embaralhar(nome));
  assert.equal(de('EVA SEM NIVEL GRAVADO').nivel, 'graduacao');
  assert.equal(de('DUDA DA POS').nivel, 'pos-graduacao');
  assert.equal(de('FULANO NAO ACHADO').nivel, '');
  assert.equal(de('GIL QUE E SERVIDOR').estado, 'servidor');
});

test('quem tem o segredo e a lista de equipe refaz a ligação; o resto só conta', () => {
  const linhas = linhasDoArquivo(ARQUIVO, embaralhar);
  // A equipe traz o nome como o SIGAA escreve: com acento, caixa mista, repetido.
  const equipe = ['Ana de Teste', 'ANA DE TESTE', 'Bia de Teste', 'Duda da Pós', 'Zeca Fora do Perfil'];
  const perfil = resolverPerfil(linhas, equipe, embaralhar);

  assert.equal(perfil[norm('Ana de Teste')].corRaca, 'Parda');
  assert.equal(perfil[norm('Duda da Pós')].nivel, 'pos-graduacao');
  assert.equal(perfil[norm('Zeca Fora do Perfil')], undefined);
  // Quem não está na equipe não ganha nome de volta, mas não some dos totais.
  assert.equal(Object.keys(perfil).length, Object.keys(ARQUIVO).length);
  assert.equal(Object.keys(perfil).filter((k) => k.startsWith('#')).length, 4);
  assert.equal(Object.values(perfil).filter((r) => r.estado === 'ok').length, 5);
});

test('com o segredo errado, a tabela não devolve ninguém', () => {
  const linhas = linhasDoArquivo(ARQUIVO, embaralhar);
  const perfil = resolverPerfil(linhas, Object.keys(ARQUIVO), criarEmbaralhador('outro-segredo-de-teste-tambem-com-mais-de-32'));
  assert.equal(Object.keys(perfil).every((k) => k.startsWith('#')), true);
  // É assim que o gerador percebe a chave errada e para, em vez de publicar
  // cartões vazios: nenhuma linha ganhou nome de volta.
  assert.equal(linhasCasadas(perfil), 0);
  assert.equal(linhasCasadas(resolverPerfil(linhas, Object.keys(ARQUIVO), embaralhar)), linhas.length);
  assert.ok(MINIMO_DE_CASAMENTO > 0.5 && MINIMO_DE_CASAMENTO < 1);
});

test('o resumo acusa qualquer diferença e ignora a ordem', () => {
  const linhas = linhasDoArquivo(ARQUIVO, embaralhar);
  assert.equal(resumo([...linhas].reverse()), resumo(linhas));
  const mudada = linhas.map((l, i) => (i === 0 ? { ...l, cor_raca: 'Branca' } : l));
  assert.notEqual(resumo(mudada), resumo(linhas));
  assert.notEqual(resumo(linhas.slice(1)), resumo(linhas));
});
