const test = require('node:test');
const assert = require('node:assert');
const { calcularIBEU, VULNERAVEIS, TOTAL_MUN_PARA } = require('../site/observatorio/ibeu.js');
const { MUN_CANON, MUN_RI } = require('../site/observatorio/regioes.js');

// Legenda de públicos no formato do dados.json (índice → {nome, eixo})
const PUBLICOS = [
  { nome: 'Comunidade em Geral', eixo: 'Social' },        // 0
  { nome: 'Escolas e Educação Básica', eixo: 'Social' },  // 1
  { nome: 'Quilombolas', eixo: 'Social' },                // 2
  { nome: 'Estudantes (Ensino Superior)', eixo: 'Acadêmico' }, // 3
  { nome: 'Crianças e Jovens', eixo: 'Social' },          // 4
];
const CTX = { publicos: PUBLICOS, MUN_CANON, MUN_RI, matriculados: 1000 };

// 5 ações cobrindo os casos de cada indicador
const ACOES = [
  { tipo: 'CURSO',   sit: 'CONCLUÍDA',    partTotal: 40, memExt: 2, mun: ['CASTANHAL'], pubs: [1] },
  { tipo: 'EVENTO',  sit: 'CONCLUÍDA',    partTotal: 60, memExt: 0, mun: ['BELÉM'],     pubs: [2, 0] },
  { tipo: 'EVENTO',  sit: 'CANCELADO',    partTotal: 0,  memExt: 1, mun: ['BELÉM'],     pubs: [3] },
  { tipo: 'PRODUTO', sit: 'CONCLUÍDA',    partTotal: 0,  memExt: 0, mun: ['RECIFE'],    pubs: [] },
  { tipo: 'EVENTO',  sit: 'EM EXECUÇÃO',  partTotal: 20, memExt: 3, mun: [],            pubs: [4] },
];
const r = calcularIBEU(ACOES, CTX);

test('RUS8 — público por curso+evento conta só cursos e eventos (produto fica fora)', () => {
  // cursos+eventos = 4 ações (1 curso, 3 eventos); participações = 40+60+0+20 = 120
  assert.strictEqual(r.rus8.cursosEventos, 4);
  assert.strictEqual(r.rus8.participacoes, 120);
  assert.strictEqual(r.rus8.valor, 30);
});

test('RUS10 — ações dirigidas a escolas públicas, em % do total', () => {
  assert.strictEqual(r.rus10.n, 1);
  assert.strictEqual(r.rus10.valor, 20); // 1 de 5
});

test('RUS12 — vulnerabilidade usa a lista fechada; "Crianças e Jovens" NÃO entra', () => {
  assert.ok(VULNERAVEIS.includes('Quilombolas'));
  assert.ok(!VULNERAVEIS.includes('Crianças e Jovens'), 'decisão metodológica: faixa etária não é vulnerabilidade por si');
  assert.strictEqual(r.rus12.n, 1, 'só a ação com público Quilombolas');
  assert.strictEqual(r.rus12.valor, 20);
});

test('RUS13 — municípios do Pará alcançados, sobre os 144 do estado (fora do PA não conta)', () => {
  assert.strictEqual(r.rus13.n, 2, 'CASTANHAL e BELÉM; RECIFE fica fora');
  assert.strictEqual(TOTAL_MUN_PARA, 144);
  assert.strictEqual(r.rus13.valor, 2 / 144 * 100);
});

test('RUS3 — ações com profissionais externos na equipe', () => {
  assert.strictEqual(r.rus3.n, 3);
  assert.strictEqual(r.rus3.valor, 60);
});

test('PG10 — taxa de conclusão conta só o que tem situação declarada', () => {
  assert.strictEqual(r.pg10.concluidas, 3);
  assert.strictEqual(r.pg10.comSituacao, 5);
  assert.strictEqual(r.pg10.valor, 60);
});

test('Prod1 — ações por 100 alunos; sem matriculados, devolve null (nunca zero)', () => {
  assert.strictEqual(r.prod1.valor, 5 / 1000 * 100);
  const sem = calcularIBEU(ACOES, { ...CTX, matriculados: null });
  assert.strictEqual(sem.prod1.valor, null, 'sem denominador o indicador não existe — não pode virar 0');
});

test('conjunto vazio devolve zeros e nulls, sem NaN', () => {
  const v = calcularIBEU([], CTX);
  assert.strictEqual(v.total, 0);
  assert.strictEqual(v.rus8.valor, null, 'sem cursos/eventos não há média');
  assert.strictEqual(v.rus10.valor, null);
  assert.strictEqual(v.pg10.valor, null);
  assert.ok(!JSON.stringify(v).includes('NaN'));
});

test('ação sem situação declarada não entra no denominador do PG10', () => {
  const x = calcularIBEU([{ tipo: 'CURSO', sit: null, mun: [], pubs: [] }], CTX);
  assert.strictEqual(x.pg10.comSituacao, 0);
  assert.strictEqual(x.pg10.valor, null);
});

/* ═══ Indicadores acrescentados em 08/11/2026 ═══
   PG3, RUS9 e os cinco de Produção Acadêmica. */

const ACOES7 = [
  { tipo: 'PROGRAMA', sit: 'CONCLUÍDA', pub: 0,   partTotal: 0, mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'CONCLUÍDA', pub: 0,   partTotal: 0, mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'CONCLUÍDA', pub: 0,   partTotal: 0, mun: [], pubs: [] },
  { tipo: 'PRESTAÇÃO DE SERVIÇOS', sit: 'CONCLUÍDA', pub: 200, partTotal: 0, mun: [], pubs: [] },
  { tipo: 'PRESTAÇÃO DE SERVIÇOS', sit: 'CONCLUÍDA', pub: 0,   partTotal: 0, mun: [], pubs: [] },
  { tipo: 'CURSO',    sit: 'CONCLUÍDA', pub: 10,  partTotal: 10, mun: [], pubs: [] },
];
const PRODUCAO7 = [
  { tipoEsp: 'CARTILHA' }, { tipoEsp: 'MANUAL' }, { tipoEsp: 'FACÍCULO' },
  { tipoEsp: 'LIVRO' }, { tipoEsp: 'ARTIGO' }, { tipoEsp: 'COMUNICAÇÃO' },
  { tipoEsp: 'PRODUTO AUDIOVISUAL - VÍDEO' }, { tipoEsp: 'PROGRAMA DE RÁDIO' },
  { tipoEsp: 'OUTROS' }, { tipoEsp: 'REVISTA' }, { tipoEsp: 'RELATÓRIO TÉCNICO' },
];
const r7 = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, matriculados: 600, producao: PRODUCAO7 });

test('PG3 — alunos por programa ou projeto; prestação de serviço não entra', () => {
  assert.strictEqual(r7.pg3.programasProjetos, 3);   // 1 programa + 2 projetos
  assert.strictEqual(r7.pg3.valor, 200);             // 600 alunos / 3
});

test('PG3 — sem matrícula devolve null, nunca zero', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, producao: PRODUCAO7 });
  assert.strictEqual(v.pg3.valor, null);
});

test('RUS9 — usa o público DECLARADO da prestação de serviço, não a lista nominal', () => {
  assert.strictEqual(r7.rus9.acoes, 2);
  assert.strictEqual(r7.rus9.valor, 200);
  // a ação que veio com zero não declarou: a página precisa poder dizer isso
  assert.strictEqual(r7.rus9.declararam, 1);
});

test('Prod2 — material de apoio: cartilha, manual, facículo e jogo; revista e "outros" ficam fora', () => {
  assert.strictEqual(r7.prod2.valor, 3);
  assert.deepStrictEqual(r7.prod2.porTipo, { CARTILHA: 1, MANUAL: 1, 'FACÍCULO': 1 });
});

test('Prod3 a Prod6 — proporção por 100 ações, sobre o total de ações do ano', () => {
  const total = ACOES7.length;                       // 6 ações
  assert.strictEqual(r7.prod3.n, 1);                 // LIVRO
  assert.strictEqual(r7.prod4.n, 1);                 // ARTIGO
  assert.strictEqual(r7.prod5.n, 1);                 // COMUNICAÇÃO
  assert.strictEqual(r7.prod6.n, 2);                 // vídeo + rádio
  assert.strictEqual(r7.prod6.valor, 2 / total * 100);
});

test('sem produção coletada, os indicadores de produto dão zero — e não quebram', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, matriculados: 600 });
  assert.strictEqual(v.prod2.valor, 0);
  assert.strictEqual(v.prod4.valor, 0);
  assert.deepStrictEqual(v.prod2.porTipo, {});
});

/* ═══ Infra1 e Infra2: estrutura da própria pró-reitoria ═══
   Os denominadores não saem do SIGAA — vêm do Quadro 1 (área) e do Quadro 2
   (pessoal) dos relatórios anuais da PROEX. O que estes testes protegem é o
   critério: docente conta no Infra1 e não conta no Infra2, afastado nunca é
   descontado, e ano sem quadro publicado devolve null em vez de zero. */
const EQUIPE = { servidores: 14, docentes: 2, taes: 12, afastados: 2 };
const rInfra = calcularIBEU(ACOES7, {
  publicos: PUBLICOS, MUN_CANON, MUN_RI, equipe: EQUIPE, areaAdm: 283.05,
});

test('Infra1 — área administrativa por servidor LOTADO, docente incluído', () => {
  assert.strictEqual(rInfra.infra1.servidores, 14);
  assert.strictEqual(rInfra.infra1.areaAdm, 283.05);
  assert.strictEqual(rInfra.infra1.valor, 283.05 / 14);
});

test('Infra1 — afastado vai declarado, nunca descontado do denominador', () => {
  // 2 dos 14 estão afastados; o indicador segue dividindo por 14, porque a
  // estrutura de lotação não mudou. Descontar faria o número subir sem motivo.
  assert.strictEqual(rInfra.infra1.afastados, 2);
  assert.strictEqual(rInfra.infra1.valor, 283.05 / 14);
});

test('Infra2 — ações por TÉCNICO-administrativo: docente fica fora', () => {
  assert.strictEqual(rInfra.infra2.total, ACOES7.length);
  assert.strictEqual(rInfra.infra2.taes, 12);
  assert.strictEqual(rInfra.infra2.valor, ACOES7.length / 12);
});

test('Infra1 e Infra2 — ano sem quadro de pessoal devolve null, nunca zero', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, areaAdm: 283.05 });
  assert.strictEqual(v.infra1.valor, null);
  assert.strictEqual(v.infra2.valor, null);
  assert.strictEqual(v.infra1.servidores, null);
});

test('Infra1 — sem a área publicada também devolve null', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, equipe: EQUIPE });
  assert.strictEqual(v.infra1.valor, null);
  // mas o Infra2 não depende da área: segue medindo
  assert.strictEqual(v.infra2.valor, ACOES7.length / 12);
});

/* ═══ PA8 e PA9: quem faz extensão, cruzado com o registro funcional ═══
   Os dois contam PESSOAS distintas que coordenam, e são declaradamente um
   piso — "envolvido" no IBEU é mais que "coordena". O que estes testes
   protegem é o recorte: o PA8 só conta programa e projeto (é da fórmula),
   o PA9 conta qualquer ação, e cada um usa o seu próprio quadro. */
const COORDENACAO = { docentes: 213, taes: 23, docentesEmPP: 89, taesEmPP: 11 };
const QUADRO = { docentes: 551, taes: 509 };
const rPA = calcularIBEU(ACOES7, {
  publicos: PUBLICOS, MUN_CANON, MUN_RI, coordenacao: COORDENACAO, quadroUFRA: QUADRO,
});

test('PA8 — docentes em programas e projetos sobre o quadro docente', () => {
  assert.strictEqual(rPA.pa8.n, 89);
  assert.strictEqual(rPA.pa8.de, 551);
  assert.strictEqual(rPA.pa8.valor, 89 / 551 * 100);
  // o número mais largo fica guardado para a página mostrar ao lado, mas NÃO
  // é o indicador: a fórmula do IBEU recorta programas e projetos
  assert.strictEqual(rPA.pa8.emQualquerAcao, 213);
});

test('PA9 — técnicos de qualquer modalidade sobre o quadro de técnicos', () => {
  assert.strictEqual(rPA.pa9.n, 23);
  assert.strictEqual(rPA.pa9.de, 509);
  assert.strictEqual(rPA.pa9.valor, 23 / 509 * 100);
});

test('PA8 e PA9 — cada um usa o seu quadro, nunca o do outro', () => {
  assert.notStrictEqual(rPA.pa8.de, rPA.pa9.de);
});

test('PA8 e PA9 — sem cruzamento devolvem null, nunca zero', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI });
  assert.strictEqual(v.pa8.valor, null);
  assert.strictEqual(v.pa9.valor, null);
});

test('PA8 e PA9 — sem o quadro da UFRA também devolvem null', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, coordenacao: COORDENACAO });
  assert.strictEqual(v.pa8.valor, null);
  assert.strictEqual(v.pa9.valor, null);
});

/* ═══ a troca de piso para medida cheia ═══
   Quando a lista nominal da equipe do ano existe, o PA8 e o PA9 deixam de
   contar só quem coordena. Mas só com COBERTURA ALTA: um ano com lista de
   poucas ações daria um número que parece do ano inteiro e não é. */
const ENVOL_CHEIO = {
  acoesComLista: 100, acoesNoAno: 100, acoesComListaPP: 50, acoesPPNoAno: 50,
  verificado: { docentes: 300, taes: 60, docentesEmPP: 240, taesEmPP: 40 },
};

test('com lista de equipe cobrindo o ano, o PA8 conta a EQUIPE, não a coordenação', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI,
    coordenacao: COORDENACAO, quadroUFRA: QUADRO, envolvidos: ENVOL_CHEIO,
  });
  assert.strictEqual(v.pa8.medida, 'equipe');
  assert.strictEqual(v.pa8.n, 240);
  assert.strictEqual(v.pa8.valor, 240 / 551 * 100);
  // o piso continua guardado, para a página poder mostrar os dois
  assert.strictEqual(v.pa8.coordenam, 89);
});

test('com lista de equipe, o PA9 conta a equipe de QUALQUER modalidade', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI,
    coordenacao: COORDENACAO, quadroUFRA: QUADRO, envolvidos: ENVOL_CHEIO,
  });
  assert.strictEqual(v.pa9.medida, 'equipe');
  assert.strictEqual(v.pa9.n, 60);
  assert.strictEqual(v.pa9.coordenam, 23);
});

test('cobertura baixa NÃO troca: um ano pela metade mentiria mais que o piso', () => {
  const magro = { ...ENVOL_CHEIO, acoesComLista: 40, acoesComListaPP: 20 };
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI,
    coordenacao: COORDENACAO, quadroUFRA: QUADRO, envolvidos: magro,
  });
  assert.strictEqual(v.pa8.medida, 'coordenacao');
  assert.strictEqual(v.pa8.n, 89);
  assert.strictEqual(v.pa9.medida, 'coordenacao');
  assert.strictEqual(v.pa9.n, 23);
});

test('sem lista de equipe nenhuma, segue o piso — e a página sabe disso', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, coordenacao: COORDENACAO, quadroUFRA: QUADRO,
  });
  assert.strictEqual(v.pa8.medida, 'coordenacao');
  assert.strictEqual(v.pa8.cobertura, null);
});

/* ═══ PG9: financiamento externo ═══
   O único indicador financeiro do IBEU que a base sustenta, porque é o único
   que pergunta SE houve financiamento, não QUANTO. O campo de valor em reais
   do SIGAA está preenchido em 7 das 3.660 ações e não serve a nada. */
const ACOES_FIN = [
  { tipo: 'PROGRAMA', fin: 'E' },
  { tipo: 'PROJETO', fin: 'IE' },   // externo somado ao interno também conta
  { tipo: 'PROJETO', fin: 'I' },    // só interno: não conta
  { tipo: 'PROJETO', fin: 'A' },    // auto-financiada: não conta
  { tipo: 'EVENTO', fin: 'E' },     // fora do recorte da fórmula
  { tipo: 'CURSO', fin: 'E' },      // idem
];

test('PG9 — externo e misto contam; interno e auto-financiada não', () => {
  const v = calcularIBEU(ACOES_FIN, { publicos: PUBLICOS, MUN_CANON, MUN_RI });
  assert.strictEqual(v.pg9.de, 4);          // só programas e projetos
  assert.strictEqual(v.pg9.n, 2);           // 'E' e 'IE'
  assert.strictEqual(v.pg9.valor, 50);
});

test('PG9 — curso e evento ficam fora, é o recorte da fórmula', () => {
  const v = calcularIBEU(ACOES_FIN.filter((a) => a.tipo === 'EVENTO' || a.tipo === 'CURSO'), {
    publicos: PUBLICOS, MUN_CANON, MUN_RI,
  });
  assert.strictEqual(v.pg9.valor, null);    // sem programa nem projeto, não há indicador
});

// PG11 — o unico indicador financeiro do IBEU que a base responde com reais.
// E piso por construcao: o numerador e o que se consegue apontar como SO de
// extensao, porque nao existe dotacao de extensao no orcamento da UFRA.
const ORCAMENTO_2025 = { total: 369715400, acao20GK: 2370526 };
const PIBEX_2025 = { bolsas: 62, valorMensal: 700, meses: 12, total: 520800 };

test('PG11 - divide o edital de bolsas do ano pelo orcamento da UFRA', () => {
  const v = calcularIBEU([], { publicos: PUBLICOS, MUN_CANON, MUN_RI, orcamento: ORCAMENTO_2025, pibex: PIBEX_2025 });
  assert.strictEqual(v.pg11.n, 520800);
  assert.strictEqual(v.pg11.de, 369715400);
  assert.strictEqual(v.pg11.compartilhado, 2370526);   // a 20GK vai ao lado, nao no numerador
  assert.strictEqual(v.pg11.bolsas, 62);               // para a legenda do cartao
  assert.strictEqual(v.pg11.valorMensal, 700);
  assert.strictEqual(v.pg11.medida, 'piso');
  assert.ok(Math.abs(v.pg11.valor - 0.1409) < 0.0005);
});

test('PG11 - o numerador vem do edital, nao do orcamento', () => {
  // Ano com orcamento publicado e sem edital de bolsas conhecido: 2022.
  const v = calcularIBEU([], { publicos: PUBLICOS, MUN_CANON, MUN_RI,
    orcamento: { total: 272096176, acao20GK: 1263297 }, pibex: { bolsas: 79 } });
  assert.strictEqual(v.pg11.valor, null);
  assert.strictEqual(v.pg11.n, null);
  assert.strictEqual(v.pg11.compartilhado, 1263297);   // a 20GK aparece assim mesmo
});

test('PG11 — ano sem orcamento publicado devolve null, nunca zero', () => {
  const v = calcularIBEU([], { publicos: PUBLICOS, MUN_CANON, MUN_RI });
  assert.strictEqual(v.pg11.valor, null);
  assert.strictEqual(v.pg11.de, null);
});

test('PG11 - orcamento sem edital de bolsas nao vira zero', () => {
  // Zero no numerador seria mentira: ninguem mediu.
  const v = calcularIBEU([], { publicos: PUBLICOS, MUN_CANON, MUN_RI, orcamento: { total: 310803556 } });
  assert.strictEqual(v.pg11.valor, null);
  assert.strictEqual(v.pg11.n, null);
  assert.strictEqual(v.pg11.de, 310803556);   // o denominador existe e fica a vista
});

/* ═══ PA2: a extensão nos currículos ═══
   O numerador é "tem carga de extensão na matriz", qualquer carga — não
   "chega aos 10%". Confundir os dois derruba o indicador de 97,7% para 79,5%
   na vida real, então o teste fixa a diferença. */
const QUADRO_PPC = { cursos: [
  { curso: 'Agronomia',   campus: 'Belém',    chExtensao: 450, situacao: 'sim' },
  { curso: 'Agronomia',   campus: 'Capanema', chExtensao: 442, situacao: 'sim' },
  { curso: 'Pedagogia',   campus: 'Belém',    chExtensao: 260, situacao: 'abaixo' },
  { curso: 'Letras-Libras', campus: 'Belém',  chExtensao: null, situacao: 'nao' },
] };

test('PA2 — conta quem TEM extensão na matriz, não quem chega aos 10%', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI, creditacao: QUADRO_PPC });
  assert.strictEqual(v.pa2.n, 3);
  assert.strictEqual(v.pa2.de, 4);
  assert.strictEqual(v.pa2.valor, 75);
  // o piso dos 10% vai junto, para a página mostrar ao lado — não é o indicador
  assert.strictEqual(v.pa2.noPiso, 2);
});

test('PA2 — sem o quadro dos PPCs devolve null, nunca zero', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI });
  assert.strictEqual(v.pa2.valor, null);
  assert.strictEqual(v.pa2.de, null);
});

/* ═══ PA6: estudantes envolvidos ═══
   Mesma trava de cobertura do PA8 e do PA9, e um denominador que é o de
   estudantes ATIVOS — nunca o de matriculados, que é foto de um semestre.
   Desde 16/11/2026 o numerador é o de FICHA CONFERIDA (perfil-equipes.json,
   chave "todas"): estudantes de graduação distintos nas equipes executoras —
   o mesmo número da página Quem Faz e Para Quem. O rótulo "discente" da lista
   segue junto, só para a ficha explicar a diferença. */
const ENVOL_DISCENTES = {
  acoesComLista: 98, acoesNoAno: 100,
  acoesComListaPP: 50, acoesPPNoAno: 50,
  genero: { porCategoria: { discente: { F: 2851, M: 1953, naoClassificado: 0 } } },
};
const FICHAS = { base: 4353, foraDaBase: { pos: 29, semPerfil: 16 } };

test('PA6 — estudantes de graduação com ficha conferida sobre os ativos', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, envolvidos: ENVOL_DISCENTES, fichas: FICHAS, ativos: 12220,
  });
  assert.strictEqual(v.pa6.n, 4353);
  assert.strictEqual(v.pa6.de, 12220);
  assert.strictEqual(v.pa6.valor, 4353 / 12220 * 100);
});

test('PA6 — o rótulo da lista e quem ficou fora da base vão junto, para explicar', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, envolvidos: ENVOL_DISCENTES, fichas: FICHAS, ativos: 12220,
  });
  assert.strictEqual(v.pa6.rotulados, 4804);
  assert.strictEqual(v.pa6.pos, 29);
  assert.strictEqual(v.pa6.semFicha, 16);
});

test('PA6 — sem a ficha conferida não há número: o rótulo da lista não serve de reserva', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, envolvidos: ENVOL_DISCENTES, ativos: 12220,
  });
  assert.strictEqual(v.pa6.valor, null);
  assert.strictEqual(v.pa6.n, null);
});

test('PA6 — cobertura baixa não vira número do ano', () => {
  const magro = { ...ENVOL_DISCENTES, acoesComLista: 40 };
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, envolvidos: magro, fichas: FICHAS, ativos: 12220,
  });
  assert.strictEqual(v.pa6.valor, null);
});

test('PA6 — sem o total de estudantes ativos, null; e matriculados não serve', () => {
  const v = calcularIBEU(ACOES7, {
    publicos: PUBLICOS, MUN_CANON, MUN_RI, envolvidos: ENVOL_DISCENTES, fichas: FICHAS, matriculados: 7019,
  });
  assert.strictEqual(v.pa6.valor, null);
});

/* ═══ RUS7: público alcançado por programas e projetos ═══
   O IBEU pede "pessoas atendidas ÷ programas e projetos" — não pede lista de
   participantes. A fonte é o campo "Público Real Atingido" da tela do SIGAA
   (`tela.real`), que programa e projeto têm. Quem não informou fica FORA da
   conta, e não como zero: senão "não preencheu" viraria "não atendeu ninguém". */
const ACOES_PP = [
  { tipo: 'PROGRAMA', sit: 'CONCLUÍDA',   tur: 0, tela: { real: 1000 }, mun: [], pubs: [] },
  { tipo: 'PROGRAMA', sit: 'EM EXECUÇÃO', tur: 2, tela: { real: null }, mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'CONCLUÍDA',   tur: 1, tela: { real: 100 },  mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'CONCLUÍDA',   tur: 0, tela: { real: 50 },   mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'EM EXECUÇÃO', tur: 0, tela: { real: 0 },    mun: [], pubs: [] },
  { tipo: 'PROJETO',  sit: 'EM EXECUÇÃO', tur: 0,                       mun: [], pubs: [] },   // tela não lida
  { tipo: 'EVENTO',   sit: 'CONCLUÍDA',   tur: 3, tela: { real: 9999 }, mun: [], pubs: [] },   // não é programa nem projeto
];
const rpp = calcularIBEU(ACOES_PP, { publicos: PUBLICOS, MUN_CANON, MUN_RI });

test('RUS7 — pessoas atendidas ÷ programas e projetos que informaram o público', () => {
  assert.strictEqual(rpp.rus7.pessoas, 1150);
  assert.strictEqual(rpp.rus7.informaram, 3);
  assert.strictEqual(rpp.rus7.total, 6);
  assert.strictEqual(rpp.rus7.valor, 1150 / 3);
});

test('RUS7 — evento com público real não entra; quem não informou não vira zero', () => {
  assert.strictEqual(rpp.rus7.pessoas, 1150);          // sem os 9.999 do evento
  assert.strictEqual(rpp.rus7.sobreTodos, 1150 / 6);   // a conta literal vai junto, só para a ficha comparar
});

test('RUS7 — abre por modalidade, com mediana e o peso da maior ação', () => {
  assert.deepStrictEqual(rpp.rus7.programas, { informaram: 1, total: 2 });
  assert.deepStrictEqual(rpp.rus7.projetos, { informaram: 2, total: 4 });
  assert.strictEqual(rpp.rus7.mediana, 100);
  assert.strictEqual(rpp.rus7.maior, 1000);
});

test('RUS7 — ninguém informou: null, não zero', () => {
  const v = calcularIBEU(ACOES7, { publicos: PUBLICOS, MUN_CANON, MUN_RI });
  assert.strictEqual(v.rus7.valor, null);
  assert.strictEqual(v.rus7.informaram, 0);
  assert.strictEqual(v.rus7.total, 3);
});

/* ═══ PA3: articulação extensão – ensino ═══
   NÃO É MEDIDO (decisão de 16/11/2026). O IBEU pede programas e projetos
   "integrados com o ensino" e não define o termo; o vínculo com turma de
   graduação (`tur`) mede curricularização, não integração. O teste guarda a
   decisão: a conta não deve voltar a devolver esse indicador, mesmo com
   ações ligadas a turma nos dados. */
test('PA3 — não é medido: o resultado não traz o indicador', () => {
  assert.strictEqual(rpp.pa3, undefined);
});
