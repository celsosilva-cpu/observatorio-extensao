// Indicadores Brasileiros de Extensão Universitária (IBEU/FORPROEX, 2017)
// aplicados aos dados do Observatório. Função PURA — não toca no DOM.
// Testes em tests/ibeu.test.js.
//
// O IBEU validou 52 indicadores em 5 dimensões, por consulta Delphi a 130
// profissionais de 65 instituições. Aqui ficam SÓ os que nossos dados sustentam;
// a página declara abertamente os que não medimos — a omissão também é informação.
//
// Decisões metodológicas assumidas (precisam aparecer na página):
//  · RUS13 usa como denominador os 144 municípios do Pará (estado de atuação da UFRA).
//  · RUS12 usa uma lista FECHADA de públicos (VULNERAVEIS), ancorada no CadÚnico.
//    "Crianças e Jovens" e "Mulheres" ficam fora: faixa etária e gênero não
//    definem vulnerabilidade social por si — incluí-los inflaria o indicador sem
//    lastro. "Produtores Rurais" também fica fora, e "Agricultura Familiar e
//    Assentados" entra: a primeira mistura pecuária patronal, a segunda tem
//    definição estrita no CadÚnico (até 4 módulos fiscais, mão de obra familiar).
//  · Onde falta denominador (ex.: matriculados de um ano), o indicador devolve
//    null, nunca zero: "não medido" é diferente de "mediu e deu zero".

const TOTAL_MUN_PARA = 144;

// Os indicadores de Produção Acadêmica saem dos PRODUTOS registrados no SIGAA,
// que trazem um tipo específico declarado pelo coordenador. O mapeamento abaixo
// é literal — cada tipo do SIGAA para o indicador que o descreve.
//
// FICA DE FORA, de propósito: OUTROS, RELATÓRIO TÉCNICO, APLICATIVO, REVISTA e
// JORNAL. Os dois últimos são veículos de comunicação, não material de apoio à
// extensão (Prod2) nem publicação com base em resultados (Prod3 a Prod5).
//
// RESSALVA QUE A PÁGINA PRECISA CARREGAR: um "PRODUTO: ARTIGO" é produto de
// extensão AUTODECLARADO, não necessariamente artigo em periódico com revisão
// por pares, que é o que o IBEU pede no Prod4. Vale o mesmo para Prod3 e Prod5.
// Prod2 e Prod6 não têm essa ambiguidade: o tipo do SIGAA já é o que se pede.
const TIPOS_PRODUTO = {
  // 'FACÍCULO' é como o SIGAA grafa (sem o S). Casamos com a fonte, não com
  // a ortografia — mudar aqui para 'FASCÍCULO' zeraria 4 registros por ano.
  prod2: ['CARTILHA', 'MANUAL', 'FACÍCULO', 'JOGO EDUCATIVO'],
  prod3: ['LIVRO', 'eBook'],
  prod4: ['ARTIGO'],
  prod5: ['COMUNICAÇÃO'],
  prod6: ['PRODUTO AUDIOVISUAL - VÍDEO', 'PRODUTO AUDIOVISUAL - OUTROS',
          'PROGRAMA DE RÁDIO', 'PROGRAMA DE TV'],
};

// Públicos declarados que caracterizam população em situação de vulnerabilidade
// social, no vocabulário do classificador (bi_acoes_publicos).
//
// A régua está ANCORADA em fonte oficial desde 08/11/2026 — antes era escolha
// nossa, sem fonte citada. A base é a lista de Grupos Populacionais Tradicionais
// e Específicos (GPTE) do Cadastro Único, campo 2.07 do Formulário Suplementar 1:
// lista fechada, com código, mantida pelo MDS, e ancorada em renda (estar no
// CadÚnico já pressupõe baixa renda). O levantamento das fontes, com as
// transcrições e as réguas descartadas, está em
// docs/fontes-ibeu/rus12-populacao-vulneravel.md.
const VULNERAVEIS = [
  'Quilombolas',                                   // CadÚnico, campos 3.05 e 3.06
  'Povos Indígenas',                               // CadÚnico, campos 3.01 a 3.04
  'Ribeirinhos e Extrativistas',                   // CadÚnico 204 e 201
  'Comunidades Tradicionais',                      // CadÚnico 203; Decreto 8.750/2016
  'Pescadores e Aquicultores',                     // CadÚnico 202
  'Agricultura Familiar e Assentados',             // CadÚnico 205, 301, 302 e 303
  'Pessoas em Situação de Vulnerabilidade Social', // CadÚnico 306 e o critério de renda
  'Pessoas com Deficiência',                       // LBI (Lei 13.146/2015); FORPLAD E06
  'Idosos',                                        // PNEU/FORPROEX 2012, área prioritária
];

const num = (v) => Number(v) || 0;
const pct = (parte, todo) => (todo ? parte / todo * 100 : null);

function calcularIBEU(acoes, ctx) {
  const { publicos = [], MUN_CANON = {}, MUN_RI = {}, matriculados = null, producao = [],
          respostas = {}, equipe = null, areaAdm = null, orcamento = null, pibex = null,
          coordenacao = null, quadroUFRA = null, envolvidos = null,
          creditacao = null, ativos = null, fichas = null } = ctx || {};
  const nomePublico = (i) => (publicos[i] || {}).nome || '';
  const temPublico = (a, lista) => (a.pubs || []).some((i) => lista.includes(nomePublico(i)));
  const total = acoes.length;

  // RUS8 — Público alcançado por cursos e eventos (2º melhor avaliado: 4,64)
  // Fórmula IBEU: pessoas atendidas ÷ (cursos + eventos). O recorte é do
  // próprio indicador — programa e projeto têm o seu (RUS7), e produto desde
  // 07/11/2026 nem chega aqui (não é ação de extensão: ver tipos-acao.js).
  // Nosso numerador é verificado por CPF, não declarado.
  // O denominador vai aberto (cursos e eventos separados) porque a soma sozinha
  // esconde quem a compõe: as duas modalidades têm porte muito diferente, e um
  // ano com mais curso e menos evento muda a média sem que nada tenha mudado
  // na mobilização.
  const cursos = acoes.filter((a) => a.tipo === 'CURSO');
  const eventos = acoes.filter((a) => a.tipo === 'EVENTO');
  const cursosEventos = cursos.concat(eventos);
  const participacoes = cursosEventos.reduce((s, a) => s + num(a.partTotal), 0);

  // RUS10 — Ações dirigidas às escolas públicas (3º: 4,63)
  const escolas = acoes.filter((a) => temPublico(a, ['Escolas e Educação Básica'])).length;

  // RUS12 — Inclusão de população vulnerável (4º: 4,62)
  const vulner = acoes.filter((a) => temPublico(a, VULNERAVEIS)).length;
  const porCategoriaVuln = {};
  acoes.forEach((a) => (a.pubs || []).forEach((i) => {
    const n = nomePublico(i);
    if (VULNERAVEIS.includes(n)) porCategoriaVuln[n] = (porCategoriaVuln[n] || 0) + 1;
  }));

  // RUS13 — Municípios atendidos (sobre os 144 do Pará)
  const munPara = new Set();
  acoes.forEach((a) => (a.mun || []).forEach((m) => {
    const c = MUN_CANON[m] || m;
    if (MUN_RI[c]) munPara.add(c);
  }));

  // RUS3 — Envolvimento de profissionais externos na extensão
  const comExternos = acoes.filter((a) => num(a.memExt) > 0).length;

  // PG10 — Taxa de conclusão de ações de extensão
  const comSituacao = acoes.filter((a) => a.sit).length;
  const concluidas = acoes.filter((a) => /CONCLU/i.test(a.sit || '')).length;

  // Prod1 — Ações de extensão por modalidade, relativas ao corpo discente
  // (expresso por 100 alunos, que é mais legível que a fração do IBEU)
  // PG3 — Institucionalização de programas e projetos (alunos por programa/projeto).
  // "Institucionalizado" aqui é "registrado no SIGAA", que é o universo da base.
  const listaPP = acoes.filter((a) => a.tipo === 'PROGRAMA' || a.tipo === 'PROJETO');
  const programasProjetos = listaPP.length;

  // PG9 — propostas de programas e projetos com financiamento externo.
  // A fonte é a CATEGORIA declarada na proposta ('E' externo, 'IE' externo e
  // interno), preenchida em 100% da base. O campo de VALOR em reais do SIGAA
  // não serve a nada: está preenchido em 7 das 3.660 ações, com 0,06 e
  // 100,05 entre os valores. Por isso o PG9 é o único indicador financeiro do
  // IBEU que esta base sustenta — os outros quatro pedem orçamento.
  const ppExterno = listaPP.filter((a) => a.fin === 'E' || a.fin === 'IE').length;

  // RUS9 — Público alcançado por prestação de serviço. Usa o público DECLARADO
  // na proposta (campo `pub`), não a lista de participantes: prestação de serviço não
  // emite certificado, logo não tem lista. O IBEU aceita o declarado — é assim
  // que ele define o RUS8 também. O que a página precisa dizer é quantas das
  // ações realmente declararam: nas que vêm com zero, não há como distinguir
  // "atendeu ninguém" de "não preencheu".
  // RUS7 — Público alcançado por programas e projetos (1º do país: 4,70).
  // Fórmula do IBEU, ao pé da letra: "nº total de pessoas atendidas por
  // programas e projetos no ano ÷ nº total de programas e projetos apoiados".
  // Ela NÃO pede lista de participantes — foi a nossa página que escreveu
  // "participações registradas" e, daí, deu o indicador como não mensurável
  // (corrigido em 16/11/2026). A fonte é o campo "Público Real Atingido" da
  // tela do SIGAA (`tela.real`), informado pela coordenação no relatório
  // parcial ou final; programa também tem o campo, não só projeto.
  // Quem não informou fica FORA do denominador: dividir por todos trataria
  // "não preencheu" como "não atendeu ninguém". A conta literal vai junto em
  // `sobreTodos`, para a ficha mostrar a diferença.
  const publicoReal = (a) => num(a.tela && a.tela.real);
  const ppInformaram = listaPP.filter((a) => publicoReal(a) > 0);
  const ppPessoas = ppInformaram.reduce((s, a) => s + publicoReal(a), 0);
  const ppReais = ppInformaram.map(publicoReal).sort((x, y) => x - y);
  const medianaDe = (v) => (v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null);
  const porModalidade = (lista, tipo) => lista.filter((a) => a.tipo === tipo).length;

  // PA3 — Articulação extensão – ensino: NÃO É MEDIDO (decisão de 16/11/2026).
  // O manual pede programas e projetos "integrados com o ensino" e não define
  // o termo. O que o SIGAA tem é o vínculo com turma de graduação (`tur`), que
  // mede curricularização — se a ação conta carga horária —, não integração.
  // Chegou a ser publicado como PA3 por algumas horas e foi retirado: o número
  // confundia mais do que informava. O vínculo com turma segue nas páginas
  // Programas e Projetos, com o nome que tem. Não recriar a chave `pa3` aqui.

  const prestacoes = acoes.filter((a) => a.tipo === 'PRESTAÇÃO DE SERVIÇOS');
  const psDeclararam = prestacoes.filter((a) => num(a.pub) > 0).length;
  const psPublico = prestacoes.reduce((s, a) => s + num(a.pub), 0);

  // Produção acadêmica: conta os produtos do ano por tipo declarado.
  const contaProduto = (chave) => producao.filter((x) => TIPOS_PRODUTO[chave].includes(x.tipoEsp)).length;
  const porCem = (n) => (total ? (n / total) * 100 : null);
  const porTipoProd2 = {};
  producao.forEach((x) => {
    if (TIPOS_PRODUTO.prod2.includes(x.tipoEsp)) porTipoProd2[x.tipoEsp] = (porTipoProd2[x.tipoEsp] || 0) + 1;
  });

  // Infra1 e Infra2 — estrutura da PROPRIA pro-reitoria. O numerador do Infra2
  // sai do SIGAA (as acoes do ano); os denominadores nao: vem dos Relatorios
  // Anuais de Atividades da PROEX, pelo institucional.json.
  //
  // Duas decisoes que a pagina precisa carregar:
  //  · Infra1 divide pelo total de servidores LOTADOS, docentes incluidos. O
  //    IBEU pede "servidores da pro-reitoria", e quem esta lotado ocupa lugar
  //    no organograma e no espaco. Os afastados vao DECLARADOS ao lado, nunca
  //    descontados: descontar mudaria o indicador sem que a estrutura mudasse.
  //  · Infra2 divide so pelos TECNICO-ADMINISTRATIVOS, porque e o que a formula
  //    diz. Docente coordena acao; a gestao da acao e trabalho de tecnico.
  // Sem quadro de pessoal publicado para o ano, os dois devolvem null — nunca
  // zero, e nunca o numero de outro ano.
  const infra = (chave) => (equipe && num(equipe[chave])) || null;

  // PA8 e PA9 — participação de docentes e de técnicos na extensão.
  //
  // O numerador conta PESSOAS DISTINTAS que COORDENAM, cruzadas com o registro
  // funcional da UFRA — é o cruzamento que diz se a pessoa é docente ou
  // técnico. Quem coordenou dez ações conta uma vez.
  //
  // O LIMITE, que a página precisa dizer em voz alta: a fórmula do IBEU fala
  // de "envolvidos", e envolvido é mais do que quem coordena.
  //
  // A lista de membros EXISTE no SIGAA, e é NOMINAL: a tabela "Membro de
  // equipe organizadora" tem uma linha por pessoa, com a categoria ao lado.
  // Quem não guarda os nomes é a NOSSA coleta — extrairContagensMembros()
  // conta as linhas e descarta o resto, e o que chega aqui é só o número
  // (memDoc). Enquanto for assim, estes dois indicadores são PISO: o valor
  // real é igual ou maior. Guardar os nomes dessa tabela numa próxima coleta
  // transforma os dois na medida cheia.
  //
  // O PA8 respeita o recorte da fórmula (programas e projetos). O PA9 não tem
  // recorte de modalidade na fórmula, então conta qualquer ação.
  const coord = coordenacao || {};
  const quadro = quadroUFRA || {};

  // DUAS MEDIDAS PARA A MESMA PERGUNTA, e a melhor disponível vence.
  //
  //  · MEDIDA CHEIA — pessoas distintas na EQUIPE das ações, que é o que a
  //    fórmula do IBEU pede ("envolvidos"). Depende da lista de equipe,
  //    coletada por scripts/coletar-equipe.js.
  //  · PISO — só quem COORDENA. É o que dá para dizer quando a lista de
  //    equipe do ano ainda não foi coletada.
  //
  // A troca só acontece com COBERTURA ALTA. Um ano com lista de 10 das 123
  // ações daria um número que parece do ano inteiro e não é — pior que o
  // piso, que pelo menos tem definição estável. Abaixo do corte, fica o piso.
  const COBERTURA_MINIMA = 0.95;
  const env = envolvidos || null;
  const cobre = (feitas, total) => !!(total && feitas / total >= COBERTURA_MINIMA);
  const temEquipePP = env && cobre(num(env.acoesComListaPP), num(env.acoesPPNoAno));
  const temEquipeTudo = env && cobre(num(env.acoesComLista), num(env.acoesNoAno));
  const verif = (env && env.verificado) || {};

  // Indicadores de resposta institucional: o IBEU os mede com "sim ou não".
  // Não saem de dado coletado — vêm do institucional.json, respondidos pela
  // unidade, com a evidência junto. Sem resposta registrada o valor é null:
  // "não respondido" é diferente de "não".
  const binario = (cod, nome) => {
    const r = respostas[cod] || null;
    return {
      codigo: cod, nome, binario: true, unidade: 'sim ou não',
      valor: r ? (r.resposta ? 'SIM' : 'NÃO') : null,
      evidencia: r ? r.evidencia : null,
      link: r ? (r.link || null) : null,
      nota: r ? (r.nota || null) : null,
      registradoEm: r ? r.registradoEm : null,
      quemRespondeu: r ? r.quemRespondeu : null,
    };
  };

  return {
    total,
    rus8: {
      codigo: 'RUS8', nome: 'Público alcançado por cursos e eventos',
      valor: cursosEventos.length ? participacoes / cursosEventos.length : null,
      participacoes, cursosEventos: cursosEventos.length,
      cursos: cursos.length, eventos: eventos.length, unidade: 'pessoas por ação',
    },
    rus10: {
      codigo: 'RUS10', nome: 'Ações dirigidas às escolas públicas',
      valor: pct(escolas, total), n: escolas, unidade: '%',
    },
    rus12: {
      codigo: 'RUS12', nome: 'Inclusão de população em situação de vulnerabilidade',
      valor: pct(vulner, total), n: vulner, porCategoria: porCategoriaVuln, unidade: '%',
    },
    rus13: {
      codigo: 'RUS13', nome: 'Municípios atendidos por ações extensionistas',
      valor: pct(munPara.size, TOTAL_MUN_PARA), n: munPara.size, de: TOTAL_MUN_PARA, unidade: '%',
    },
    rus3: {
      codigo: 'RUS3', nome: 'Envolvimento de profissionais externos',
      valor: pct(comExternos, total), n: comExternos, unidade: '%',
    },
    pg10: {
      codigo: 'PG10', nome: 'Taxa de conclusão de ações de extensão',
      valor: pct(concluidas, comSituacao), concluidas, comSituacao, unidade: '%',
    },
    prod1: {
      codigo: 'Prod1', nome: 'Ações de extensão por 100 alunos de graduação',
      valor: matriculados ? total / matriculados * 100 : null,
      matriculados, unidade: 'ações / 100 alunos',
    },
    pg3: {
      codigo: 'PG3', nome: 'Institucionalização de programas e projetos',
      valor: (matriculados && programasProjetos) ? matriculados / programasProjetos : null,
      programasProjetos, matriculados, unidade: 'alunos por programa ou projeto',
    },
    rus7: {
      codigo: 'RUS7', nome: 'Público alcançado por programas e projetos',
      valor: ppInformaram.length ? ppPessoas / ppInformaram.length : null,
      pessoas: ppPessoas, informaram: ppInformaram.length, total: programasProjetos,
      sobreTodos: programasProjetos ? ppPessoas / programasProjetos : null,
      mediana: medianaDe(ppReais), maior: ppReais.length ? ppReais[ppReais.length - 1] : null,
      programas: { informaram: porModalidade(ppInformaram, 'PROGRAMA'), total: porModalidade(listaPP, 'PROGRAMA') },
      projetos: { informaram: porModalidade(ppInformaram, 'PROJETO'), total: porModalidade(listaPP, 'PROJETO') },
      unidade: 'pessoas por programa ou projeto',
    },
    rus9: {
      codigo: 'RUS9', nome: 'Público alcançado por prestação de serviço',
      valor: prestacoes.length ? psPublico : null,
      acoes: prestacoes.length, declararam: psDeclararam, unidade: 'pessoas no ano',
    },
    prod2: {
      codigo: 'Prod2', nome: 'Materiais para instrumentalização da extensão',
      valor: contaProduto('prod2'),
      porTipo: porTipoProd2, unidade: 'materiais no ano',
    },
    prod3: {
      codigo: 'Prod3', nome: 'Livros ou capítulos com base em resultados da extensão',
      valor: porCem(contaProduto('prod3')), n: contaProduto('prod3'), unidade: 'por 100 ações',
    },
    prod4: {
      codigo: 'Prod4', nome: 'Artigos em periódicos com base em resultados da extensão',
      valor: porCem(contaProduto('prod4')), n: contaProduto('prod4'), unidade: 'por 100 ações',
    },
    prod5: {
      codigo: 'Prod5', nome: 'Comunicações em eventos com base em resultados da extensão',
      valor: porCem(contaProduto('prod5')), n: contaProduto('prod5'), unidade: 'por 100 ações',
    },
    // PG11 — quanto do orçamento da universidade é exclusivamente de extensão.
    // Um dos 17 pactuados pelo FORPROEX Norte.
    //
    // É PISO POR CONSTRUÇÃO, e a razão não é nossa: não existe dotação de
    // extensão no orçamento da UFRA. A atividade-fim inteira — graduação,
    // pós-graduação, pesquisa e extensão — divide a ação 20GK, e nenhum
    // documento publicado abre essa ação por finalidade. O numerador é, então,
    // o que se consegue apontar como SÓ de extensão: as bolsas do PIBEX.
    // Enquanto a 20GK não for aberta, o valor real é igual ou maior, nunca menor.
    pg11: (() => {
      // Ter o orçamento do ano NÃO basta: sem um gasto apontável como só de
      // extensão o indicador não existe. Somar zero no numerador daria 0,00%,
      // que a página leria como "mediu e deu zero" — e o que houve foi não medir.
      // O numerador é o edital de bolsas do ano, que mora no bloco pibex — um
      // lugar só para o dado da bolsa. O orçamento guarda orçamento.
      const temNumerador = !!(pibex && pibex.total != null);
      const exclusivo = temNumerador ? num(pibex.total) : null;
      const totalOrc = orcamento ? num(orcamento.total) : 0;
      return {
        codigo: 'PG11', nome: 'Recursos do orçamento público para extensão',
        valor: (temNumerador && totalOrc) ? (exclusivo / totalOrc) * 100 : null,
        n: exclusivo,
        de: totalOrc || null,
        compartilhado: orcamento ? num(orcamento.acao20GK) || null : null,
        bolsas: pibex ? num(pibex.bolsas) || null : null,
        valorMensal: pibex ? num(pibex.valorMensal) || null : null,
        unidade: '%', medida: 'piso',
      };
    })(),
    pg9: {
      codigo: 'PG9', nome: 'Propostas de extensão com financiamento externo',
      valor: pct(ppExterno, programasProjetos),
      n: ppExterno, de: programasProjetos, unidade: '%',
    },
    pa8: (() => {
      const cheia = temEquipePP && num(verif.docentesEmPP);
      const n = cheia ? num(verif.docentesEmPP) : num(coord.docentesEmPP);
      const de = num(quadro.docentes);
      return {
        codigo: 'PA8', nome: 'Participação de docentes na extensão',
        valor: (n && de) ? pct(n, de) : null,
        n: n || null, de: de || null,
        medida: cheia ? 'equipe' : 'coordenacao',
        coordenam: num(coord.docentesEmPP) || null,
        emQualquerAcao: num(coord.docentes) || null,
        cobertura: env ? { feitas: num(env.acoesComListaPP), total: num(env.acoesPPNoAno) } : null,
        unidade: '%',
      };
    })(),
    // PA2 — Nível de inclusão da extensão nos currículos.
    // Numerador e denominador saem do MESMO quadro (os 44 PPCs 2023 levantados
    // pela PROEX): medir um lado aqui e o outro no Relatório de Gestão daria
    // uma razão entre duas contagens que não se definem do mesmo jeito — o
    // relatório conta curso por nome, o quadro conta curso POR CAMPUS.
    // NÃO É SÉRIE: o quadro é uma foto dos PPCs, e não muda com o ano do
    // filtro. O valor repetido em todos os anos é correto, não um bug.
    // "Incorporada" aqui é ter CH de extensão na matriz, qualquer que seja —
    // é o que a fórmula pede. Quantos chegam aos 10% é outra pergunta, e vai
    // junto no `noPiso` porque sem ela o 97,7% engana.
    pa2: (() => {
      const cur = (creditacao && creditacao.cursos) || [];
      const de = cur.length;
      const n = cur.filter((c) => num(c.chExtensao) > 0).length;
      return {
        codigo: 'PA2', nome: 'Nível de inclusão da extensão nos currículos',
        valor: de ? pct(n, de) : null,
        n: n || null, de: de || null,
        noPiso: cur.filter((c) => c.situacao === 'sim').length || null,
        serie: false, unidade: '%',
      };
    })(),
    // PA6 — Proporção de estudantes de graduação envolvidos em extensão.
    // Numerador (desde 16/11/2026): estudantes de GRADUAÇÃO distintos nas
    // equipes EXECUTORAS das ações do ano, com a FICHA DE DISCENTE CONFERIDA —
    // `fichas` é a entrada do ano em perfil-equipes.json, chave "todas", a
    // mesma que a página Quem Faz e Para Quem mostra. Antes o numerador era o
    // rótulo "discente" da lista de equipe, que incluía ouvinte e expositor e
    // não separava a pós nem o servidor anotado como discente: as duas páginas
    // respondiam à mesma pergunta com números diferentes (39,3% × 35,6% em
    // 2025). Sem a ficha não há número — o rótulo NÃO serve de reserva, senão a
    // série trocaria de medida no meio sem avisar. Ele segue em `rotulados`,
    // só para a ficha do indicador explicar a diferença.
    // Vale a mesma trava do PA8/PA9 — abaixo de 95% de cobertura o ano não tem
    // número, em vez de ter um que parece do ano inteiro e não é.
    // Denominador: estudantes ATIVOS, não matriculados (decisão de 12/11/2026,
    // estendida a este indicador em 15/11/2026): matrícula é foto de um
    // semestre e o numerador é do ano inteiro.
    pa6: (() => {
      const d = (env && env.genero && env.genero.porCategoria && env.genero.porCategoria.discente) || null;
      const f = fichas || null;
      const fora = (f && f.foraDaBase) || {};
      const n = (temEquipeTudo && f) ? num(f.base) : 0;
      const de = num(ativos);
      return {
        codigo: 'PA6', nome: 'Proporção de estudantes de graduação envolvidos em extensão',
        valor: (n && de) ? pct(n, de) : null,
        n: n || null, de: de || null,
        rotulados: d ? num(d.F) + num(d.M) + num(d.naoClassificado) : null,
        pos: f ? num(fora.pos) : null,
        semFicha: f ? num(fora.semPerfil) : null,
        cobertura: env ? { feitas: num(env.acoesComLista), total: num(env.acoesNoAno) } : null,
        unidade: '%',
      };
    })(),
    pa9: (() => {
      const cheia = temEquipeTudo && num(verif.taes);
      const n = cheia ? num(verif.taes) : num(coord.taes);
      const de = num(quadro.taes);
      return {
        codigo: 'PA9', nome: 'Participação de técnico-administrativos na extensão',
        valor: (n && de) ? pct(n, de) : null,
        n: n || null, de: de || null,
        medida: cheia ? 'equipe' : 'coordenacao',
        coordenam: num(coord.taes) || null,
        emPP: num(coord.taesEmPP) || null,
        cobertura: env ? { feitas: num(env.acoesComLista), total: num(env.acoesNoAno) } : null,
        unidade: '%',
      };
    })(),
    infra1: {
      codigo: 'Infra1', nome: 'Espaço físico dos setores de gestão da extensão',
      valor: (num(areaAdm) && infra('servidores')) ? num(areaAdm) / infra('servidores') : null,
      areaAdm: num(areaAdm) || null,
      servidores: infra('servidores'), docentes: infra('docentes'),
      taes: infra('taes'), afastados: equipe ? num(equipe.afastados) : null,
      unidade: 'm² por servidor',
    },
    infra2: {
      codigo: 'Infra2', nome: 'Estrutura de pessoal na gestão da extensão',
      valor: infra('taes') ? total / infra('taes') : null,
      total, taes: infra('taes'),
      afastados: equipe ? num(equipe.afastados) : null,
      unidade: 'ações por técnico',
    },
    pg1: binario('PG1', 'Importância estratégica da extensão'),
    pg2: binario('PG2', 'Estrutura organizacional de suporte à extensão'),
    pg8: binario('PG8', 'Garantia da qualidade na extensão'),
    pg4: binario('PG4', 'Valoriza\u00e7\u00e3o da extens\u00e3o na carreira'),
    rus5: binario('RUS5', 'Meios de comunica\u00e7\u00e3o com a sociedade'),
    infra3: binario('Infra3', 'Equipamentos para eventos culturais'),
    infra4: binario('Infra4', 'Espaços esportivos adequados'),
    infra5: binario('Infra5', 'Espaços de apoio ao empreendedorismo'),
    infra7: binario('Infra7', 'Acesso e transparência das ações de extensão'),
    infra8: binario('Infra8', 'Sistemas informatizados de apoio à extensão'),
    prod6: {
      codigo: 'Prod6', nome: 'Produções audiovisuais',
      valor: porCem(contaProduto('prod6')), n: contaProduto('prod6'), unidade: 'por 100 ações',
    },
  };
}

if (typeof module !== 'undefined') module.exports = { calcularIBEU, VULNERAVEIS, TOTAL_MUN_PARA, TIPOS_PRODUTO };
