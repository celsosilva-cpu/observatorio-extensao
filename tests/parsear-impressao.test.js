// O leitor da página de impressão do SIGAA: é dele que saem quase todos os
// campos de todas as ações publicadas.
//
// Os textos aqui são SINTÉTICOS, montados no formato que `extrairTextoImpressao`
// entrega (uma linha por linha de tabela, células separadas por tabulação).
// Travam as regras do leitor contra regressão; NÃO provam que a tela do SIGAA
// continua igual — para isso é preciso juntar amostras reais numa coleta.
// Pessoas, códigos e e-mails são inventados.

const test = require('node:test');
const assert = require('node:assert/strict');

const { parsearVersaoImpressao: ler } = require('../src/historico/parsear-impressao');

const TAB = '\t';
const par = (rotulo, valor) => `${rotulo}${TAB}${valor}`;
const pagina = (...linhas) => linhas.join('\n');

test('evento: cada campo sai do par rótulo<TAB>valor', () => {
  const r = ler(pagina(
    par('Código', 'EV001-2025'),
    par('Título', 'Feira de Ciências do Campus'),
    par('Categoria', 'EVENTO'),
    par('Tipo do Evento', 'FEIRA'),
    par('Ano', '2025'),
    par('Situação', 'CONCLUÍDA'),
    par('Período de Realização', '10/03/2025 a 12/03/2025'),
    par('Período do Evento', '10/03/2025 a 12/03/2025'),
    par('Unidade Proponente', 'INSTITUTO DE TESTE'),
    par('Área do CNPq', 'Ciências Agrárias'),
    par('Área Temática Principal', 'Educação'),
    par('Fonte de Financiamento', 'AUTOFINANCIADA'),
    par('Carga Horária', '20 horas'),
    par('Coordenação', 'FULANA DE TAL'),
    par('E-mail', 'fulana@exemplo.invalid'),
  ));
  assert.deepEqual(r, {
    codigo: 'EV001-2025',
    titulo: 'Feira de Ciências do Campus',
    categoria: 'EVENTO',
    tipoEvento: 'FEIRA',
    ano: '2025',
    situacao: 'CONCLUÍDA',
    periodoRealizacao: '10/03/2025 a 12/03/2025',
    periodoEvento: '10/03/2025 a 12/03/2025',
    unidadeProponente: 'INSTITUTO DE TESTE',
    areaCNPq: 'Ciências Agrárias',
    areaPrincipal: 'Educação',
    fonteFinanciamento: 'AUTOFINANCIADA',
    cargaHoraria: '20 horas',
    coordenacao: 'FULANA DE TAL',
    emailCoordenacao: 'fulana@exemplo.invalid',
  });
});

test('curso e produto: os rótulos próprios de cada modalidade caem nos mesmos campos', () => {
  const curso = ler(pagina(
    par('Tipo da Ação', 'CURSO'),
    par('Tipo do Curso', 'ATUALIZAÇÃO'),
    par('Período do Curso', '01/04/2025 a 30/04/2025'),
    par('Área Principal', 'Tecnologia e Produção'),
    par('Responsável Pela Ação', 'BELTRANO DE TAL'),
    par('E-mail do Responsável', 'beltrano@exemplo.invalid'),
  ));
  assert.deepEqual(curso, {
    categoria: 'CURSO',
    tipoCurso: 'ATUALIZAÇÃO',
    periodoEvento: '01/04/2025 a 30/04/2025',
    areaPrincipal: 'Tecnologia e Produção',
    coordenacao: 'BELTRANO DE TAL',
    emailCoordenacao: 'beltrano@exemplo.invalid',
  });

  const produto = ler(pagina(par('Tipo', 'PRODUTO'), par('Tipo do Produto', 'CARTILHA'), par('Email', 'x@exemplo.invalid')));
  assert.deepEqual(produto, { categoria: 'PRODUTO', tipoProduto: 'CARTILHA', emailCoordenacao: 'x@exemplo.invalid' });
});

test('o rótulo é reconhecido com dois-pontos, sem acento e em qualquer caixa', () => {
  assert.equal(ler(par('Título:', 'A')).titulo, 'A');
  assert.equal(ler(par('titulo', 'B')).titulo, 'B');
  assert.equal(ler(par('SITUAÇÃO', 'CONCLUÍDA')).situacao, 'CONCLUÍDA');
  assert.equal(ler(par('Situacao', 'EM EXECUÇÃO')).situacao, 'EM EXECUÇÃO');
  assert.equal(ler(par('Periodo de Realizacao', '01/01/2025 a 02/01/2025')).periodoRealizacao, '01/01/2025 a 02/01/2025');
});

test('o primeiro valor de cada campo vence', () => {
  const r = ler(pagina(
    par('Título', 'O título da ação'),
    par('Situação', 'CONCLUÍDA'),
    par('Categoria', 'EVENTO'),
    par('Título', 'Outro título, mais abaixo na página'),
    par('Situação', 'CANCELADO'),
    par('Tipo', 'CURSO'),               // "Tipo" também é categoria: a primeira vale
  ));
  assert.deepEqual(r, { titulo: 'O título da ação', situacao: 'CONCLUÍDA', categoria: 'EVENTO' });
});

test('espaço nas pontas não entra no valor, e a terceira coluna em diante é ignorada', () => {
  assert.equal(ler(`  Título  ${TAB}   Feira de Ciências   `).titulo, 'Feira de Ciências');
  assert.equal(ler(`Título${TAB}Feira${TAB}coluna extra${TAB}mais uma`).titulo, 'Feira');
});

test('resumo junta as linhas soltas, até o próximo rótulo', () => {
  const r = ler(pagina(
    'Resumo',
    'Primeira linha do resumo.',
    'Segunda linha do resumo.',
    par('Palavras-Chave', 'extensão, feira, ciência'),
  ));
  assert.deepEqual(r, {
    resumo: 'Primeira linha do resumo.\nSegunda linha do resumo.',
    palavrasChave: 'extensão, feira, ciência',
  });
});

test('resumo que começa na linha do rótulo continua nas linhas de baixo', () => {
  const r = ler(pagina(par('Resumo', 'Começa aqui.'), 'E continua aqui.', '', 'Linha depois de uma em branco.'));
  // linha em branco não é preservada: o texto sai corrido, uma linha por parágrafo
  assert.equal(r.resumo, 'Começa aqui.\nE continua aqui.\nLinha depois de uma em branco.');
});

test('palavras-chave também é campo longo', () => {
  const r = ler(pagina('Palavras Chave', 'extensão', 'agricultura familiar', par('Ano', '2025')));
  assert.deepEqual(r, { palavrasChave: 'extensão\nagricultura familiar', ano: '2025' });
});

test('marcador de fim de seção corta o campo longo — o resumo não engole a seção seguinte', () => {
  // A lista existe porque isto já aconteceu: sem ela, resumo e palavras-chave
  // absorviam o conteúdo que vinha depois na página.
  const marcadores = [
    'Membros da Equipe', 'Discentes', 'Orçamento', 'Orcamento', 'Voltar', 'SIGAA | Sistema Integrado',
    'Programação', 'Objetivos Gerais', 'Objetivo Geral', 'Resultados Esperados', 'Resultado Esperado',
    'Justificativa', 'Metodologia', 'Público-Alvo', 'Público Alvo', 'Publico-Alvo',
  ];
  for (const marcador of marcadores) {
    const r = ler(pagina('Resumo', 'Texto do resumo.', marcador, 'isto já é outra seção e não é resumo'));
    assert.deepEqual(r, { resumo: 'Texto do resumo.' }, marcador);
  }
});

test('linha de duas colunas também encerra o campo longo', () => {
  const r = ler(pagina('Resumo', 'Texto do resumo.', par('Fulana de Tal', 'DOCENTE'), 'isto não volta para o resumo'));
  assert.deepEqual(r, { resumo: 'Texto do resumo.' });
});

test('campo longo: a primeira ocorrência também vence', () => {
  const r = ler(pagina('Resumo', 'O resumo de verdade.', 'Membros da Equipe', 'Resumo', 'Um segundo bloco chamado resumo.'));
  assert.equal(r.resumo, 'O resumo de verdade.');
});

test('ODS: linhas soltas que começam com número, depois do cabeçalho', () => {
  const r = ler(pagina(
    par('Título', 'Feira de Ciências'),
    'Objetivos de Desenvolvimento Sustentável',
    '4 - Educação de Qualidade',
    'texto solto que não começa com número',
    '10 - Redução das Desigualdades',
    'Membros da Equipe',
    '5 - Igualdade de Gênero',           // depois do fim da seção: não é ODS da ação
  ));
  assert.deepEqual(r, { titulo: 'Feira de Ciências', ods: ['4 - Educação de Qualidade', '10 - Redução das Desigualdades'] });
});

test('ODS: o cabeçalho vale no singular, sem acento e numa linha de duas colunas', () => {
  assert.deepEqual(ler(pagina('Objetivo de Desenvolvimento Sustentavel', '2 - Fome Zero')).ods, ['2 - Fome Zero']);
  assert.deepEqual(ler(pagina(par('Objetivos de Desenvolvimento Sustentável', 'selecionados'), '2 - Fome Zero')).ods, ['2 - Fome Zero']);
});

test('LIMITE CONHECIDO — ODS em duas colunas não é capturado por este leitor', () => {
  // A linha de duas colunas encerra o bloco de ODS antes de ser examinada.
  // Não faz falta hoje: os ODS gravados vêm da outra tela (a "lupa"), que
  // sobrescreve este campo. Se alguém consertar isto, este teste deve mudar
  // junto — de propósito.
  const r = ler(pagina('Objetivos de Desenvolvimento Sustentável', par('4', 'Educação de Qualidade'), '10 - Redução das Desigualdades'));
  assert.equal(r.ods, undefined);
});

test('LIMITE CONHECIDO — valor na linha de baixo do rótulo não é lido', () => {
  // Campo curto só é lido na MESMA linha do rótulo. Rótulo sozinho deixa o campo
  // vazio; se o par completo aparecer depois, ele preenche.
  assert.deepEqual(ler(pagina('Título', 'Feira de Ciências')), { titulo: '' });
  assert.deepEqual(ler(pagina('Título', 'Feira de Ciências', par('Título', 'Feira de Ciências'))), { titulo: 'Feira de Ciências' });
});

test('sem nada reconhecível, devolve objeto vazio', () => {
  assert.deepEqual(ler(''), {});
  assert.deepEqual(ler(`\n${TAB}\n   \n`), {});
  assert.deepEqual(ler(pagina(par('Rótulo que não existe', 'valor'), 'linha solta qualquer')), {});
});

test('página inteira de um evento: o contrato do que o detalhamento recebe', () => {
  const r = ler(pagina(
    'UNIVERSIDADE DE TESTE',
    'Visualização da Ação de Extensão',
    par('Código', 'EV042-2025'),
    par('Título', 'Dia de Campo sobre Manejo de Solos'),
    par('Ano', '2025'),
    par('Período de Realização', '05/05/2025 a 05/05/2025'),
    par('Tipo', 'EVENTO'),
    par('Tipo do Evento', 'DIA DE CAMPO'),
    par('Situação', 'CONCLUÍDA'),
    par('Unidade Proponente', 'CAMPUS DE TESTE'),
    par('Área do CNPq', 'Ciências Agrárias'),
    par('Área Temática Principal', 'Meio Ambiente'),
    par('Fonte de Financiamento', 'AUTOFINANCIADA'),
    par('Carga Horária', '8 horas'),
    par('Coordenação', 'FULANA DE TAL'),
    par('E-mail', 'fulana@exemplo.invalid'),
    'Resumo',
    'Atividade prática com produtores da região.',
    'Inclui demonstração de coleta de amostras.',
    par('Palavras-Chave', 'solo, manejo, produtores'),
    'Objetivos de Desenvolvimento Sustentável',
    '2 - Fome Zero e Agricultura Sustentável',
    '15 - Vida Terrestre',
    'Público-Alvo',
    'Produtores rurais do município',
    'Membros da Equipe',
    `Nome${TAB}Categoria${TAB}Função`,
    `FULANA DE TAL${TAB}DOCENTE${TAB}COORDENADOR(A)`,
    par('Situação', 'ATIVO'),            // "Situação" de um membro, mais abaixo: não substitui a da ação
    'SIGAA | Superintendência de Tecnologia',
  ));
  assert.deepEqual(r, {
    codigo: 'EV042-2025',
    titulo: 'Dia de Campo sobre Manejo de Solos',
    ano: '2025',
    periodoRealizacao: '05/05/2025 a 05/05/2025',
    categoria: 'EVENTO',
    tipoEvento: 'DIA DE CAMPO',
    situacao: 'CONCLUÍDA',
    unidadeProponente: 'CAMPUS DE TESTE',
    areaCNPq: 'Ciências Agrárias',
    areaPrincipal: 'Meio Ambiente',
    fonteFinanciamento: 'AUTOFINANCIADA',
    cargaHoraria: '8 horas',
    coordenacao: 'FULANA DE TAL',
    emailCoordenacao: 'fulana@exemplo.invalid',
    resumo: 'Atividade prática com produtores da região.\nInclui demonstração de coleta de amostras.',
    palavrasChave: 'solo, manejo, produtores',
    ods: ['2 - Fome Zero e Agricultura Sustentável', '15 - Vida Terrestre'],
  });
});
