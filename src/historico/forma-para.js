// Programa Forma Pará — os 38 polos e o campus que oferta cada um.
// ---------------------------------------------------------------------------
// POR QUE ISTO EXISTE
// A régua dos 10% desta casa mede os 44 cursos de graduação de SEDE, os do
// levantamento da PROEX sobre os PPCs de 2023 (creditacao-curricular.js). O
// Forma Pará fica inteiro fora desse quadro: são outros 38 polos, com 1.900
// vagas, e a curricularização deles não é medida em lugar nenhum.
//
// Isso apareceu de um jeito concreto em 13/11/2026: a ação EV306-2026 está
// ligada ao componente AGFPR565 ("EMPREENDEDORISMO RURAL"), cuja unidade
// responsável é o "PROJETO FORMA PARÁ". Não havia como atribuí-la a nenhum
// curso do quadro — e dizer apenas "não mapeado" escondia o que de fato
// acontecia: a atividade é de um curso real da UFRA que o painel não enxerga.
//
// A VINCULAÇÃO NÃO ESTÁ NO SIGAA
// No sistema o Forma Pará figura como unidade acadêmica própria (departamento
// "PROJETO FORMA PARÁ: EDUCAÇÃO PROFISSIONAL EM NÍVEL SUPERIOR NO ESTADO DO
// PARÁ", sede Belém), e a coluna Sede de cada curso traz o MUNICÍPIO do polo,
// não um campus. Quem consulta só o SIGAA conclui, errado, que a vinculação
// não existe. Ela existe e está nos editais da PROEN.
//
// O CRITÉRIO É O CURSO, NÃO A GEOGRAFIA
// Cada polo é ofertado pelo campus que já mantém aquele curso na grade
// regular. Daí vinculações que, vistas no mapa, pareceriam erradas — e não
// são: o polo de Parauapebas é ofertado por Belém, porque o curso é Medicina
// Veterinária, que Parauapebas não oferece; e o polo de Tomé-Açu é ofertado
// por Paragominas, porque o curso é Agronomia.
//
// FONTES (levantamento DEC/PROEX/UFRA, 13/11/2026)
//   Edital nº 11/2025 PROEN/UFRA, de 17/04/2025 — Resultado Final Fase II:
//     o campus ofertante dos 38 polos.
//   Edital Único nº 32/2021 — PROEN/FORMA PARÁ: confirma a mesma vinculação
//     para os polos dos convênios de 2020 e 2021.
//   PDI UFRA 2025–2030 (Res. CONSUN nº 387/2025, p. 120–122): a relação de
//     polos por convênio, cursos e vagas.
//   SIGAA/UFRA, Consulta de Cursos — Graduação (13/11/2026): denominação
//     oficial dos cursos e grau.
//   Lei Estadual nº 9.324, de 07/10/2021: instituição do programa.
//
// Quatro convênios (002/2020, 011/2021, 022/2022 e 041/2022) entre SECTET,
// UFRA e FADESP somam 38 municípios e distritos e 1.900 vagas, a 50 por polo.

// Um polo = { polo, curso, grau, campus, instituto? , ressalva? }
// `campus` é o CAMPUS OFERTANTE — o termo dos editais —, não onde fica o polo.
const POLOS = [
  { polo: 'Abel Figueiredo',            curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Paragominas' },
  { polo: 'Anapu',                      curso: 'Ciências Contábeis',                     grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'Augusto Corrêa',             curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'Aurora do Pará',             curso: 'Administração',                          grau: 'Bacharelado',  campus: 'Tomé-Açu' },
  { polo: 'Baião',                      curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Belém' },
  { polo: 'Bujaru',                     curso: 'Ciências Contábeis',                     grau: 'Bacharelado',  campus: 'Tomé-Açu' },
  { polo: 'Colares',                    curso: 'Engenharia de Pesca',                    grau: 'Bacharelado',  campus: 'Belém', instituto: 'ISARH' },
  { polo: 'Dom Eliseu',                 curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Paragominas' },
  { polo: 'Floresta do Araguaia',       curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Garrafão do Norte',          curso: 'Letras - Língua Portuguesa',             grau: 'Licenciatura', campus: 'Tomé-Açu' },
  { polo: 'Goianésia do Pará',          curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Icoaraci',                   curso: 'Sistemas de Informação',                 grau: 'Bacharelado',  campus: 'Belém', instituto: 'ICIBE', distrito: 'Belém' },
  { polo: 'Igarapé-Açu',                curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'Inhangapi',                  curso: 'Enfermagem',                             grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Jacundá',                    curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Paragominas' },
  { polo: 'Limoeiro do Ajuru',          curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'Magalhães Barata',           curso: 'Enfermagem',                             grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Mãe do Rio',                 curso: 'Administração',                          grau: 'Bacharelado',  campus: 'Tomé-Açu' },
  { polo: 'Marapanim',                  curso: 'Engenharia Ambiental e Energias Renováveis', grau: 'Bacharelado', campus: 'Belém' },
  { polo: 'Mocajuba',                   curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Belém' },
  { polo: 'Mosqueiro',                  curso: 'Computação',                             grau: 'Licenciatura', campus: 'Belém', distrito: 'Belém' },
  { polo: 'Ourém',                      curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Capitão Poço' },
  { polo: 'Pacajá',                     curso: 'Engenharia Florestal',                   grau: 'Bacharelado',  campus: 'Belém' },
  { polo: 'Parauapebas',                curso: 'Medicina Veterinária',                   grau: 'Bacharelado',  campus: 'Belém', instituto: 'ISPA' },
  { polo: 'Portel',                     curso: 'Medicina Veterinária',                   grau: 'Bacharelado',  campus: 'Belém' },
  { polo: 'Porto de Moz',               curso: 'Sistemas de Informação',                 grau: 'Bacharelado',  campus: 'Belém' },
  { polo: 'Quatipuru',                  curso: 'Engenharia Florestal',                   grau: 'Bacharelado',  campus: 'Capitão Poço' },
  { polo: 'Salvaterra',                 curso: 'Ciências Contábeis',                     grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'Santa Cruz do Arari',        curso: 'Letras - Língua Portuguesa',             grau: 'Licenciatura', campus: 'Tomé-Açu' },
  // O Edital nº 11/2025 repete o nome do município no campo do campus ofertante
  // ("Campus ofertante: Santa Izabel do Pará"), o que é erro material. A
  // vinculação a Belém foi confirmada pela Coordenação do InterUFRA (DEC/PROEX)
  // em 13/11/2026 e é sustentada pelo próprio edital: a coordenação do curso é
  // exercida por docente lotado no ICIBE — Campus Belém.
  { polo: 'Santa Izabel do Pará',       curso: 'Sistemas de Informação',                 grau: 'Bacharelado',  campus: 'Belém', instituto: 'ICIBE',
    ressalva: 'O Edital nº 11/2025 repete o nome do município no campo do campus ofertante — erro material. A vinculação a Belém (ICIBE) foi confirmada pela Coordenação do InterUFRA em 13/11/2026.' },
  { polo: 'Santana do Araguaia',        curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'São Domingos do Capim',      curso: 'Administração',                          grau: 'Bacharelado',  campus: 'Capanema' },
  { polo: 'São Miguel do Guamá',        curso: 'Sistemas de Informação',                 grau: 'Bacharelado',  campus: 'Capitão Poço' },
  { polo: 'Sapucaia',                   curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Tomé-Açu',                   curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Paragominas' },
  { polo: 'Ulianópolis',                curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Paragominas' },
  { polo: 'Vitória do Xingu',           curso: 'Zootecnia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
  { polo: 'Xinguara',                   curso: 'Agronomia',                              grau: 'Bacharelado',  campus: 'Parauapebas' },
];

// 50 vagas por polo, pelos quatro convênios.
const VAGAS_POR_POLO = 50;

// O prefixo que o SIGAA usa nos componentes do programa. "FP" de Forma Pará
// aparece a partir da terceira letra do código ([2 do curso][FP…]): AGFPR565,
// MVFPP024, SIFPR565, CCFPR509, ENFPR515. As letras seguintes identificam o
// polo, e NÃO temos a tabela que as traduz — por isso uma ação ligada a um
// componente desses sabe-se que é do Forma Pará, mas não de qual polo.
const RE_COMPONENTE = /^[A-Z]{2}F?FP/;

function ehComponenteFormaPara(codigo) {
  return RE_COMPONENTE.test(String(codigo || '').toUpperCase());
}

function contar(chave) {
  const m = {};
  POLOS.forEach((p) => { m[p[chave]] = (m[p[chave]] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
}

function resumoFormaPara() {
  const porCampus = contar('campus');
  const porCurso = contar('curso');
  return {
    polos: POLOS.length,
    cursos: porCurso.length,
    campi: porCampus.length,
    vagas: POLOS.length * VAGAS_POR_POLO,
    porCampus,
    porCurso,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// COMO SE DESCOBRE QUE UMA AÇÃO DE EXTENSÃO É DO FORMA PARÁ
// ───────────────────────────────────────────────────────────────────────────
// O SIGAA não tem campo para isso. A unidade proponente de uma ação do
// programa é o CAMPUS OFERTANTE ("CAMPUS DE CAPANEMA"), igual à de qualquer
// outra; o departamento "PROJETO FORMA PARÁ" não aparece em nenhuma ação
// (conferido nas 3.660 ações detalhadas em 14/11/2026). Sobram dois caminhos,
// de forças muito diferentes — e vale manter a distinção à vista, porque um é
// registro e o outro é relato:
//
//   1. O COMPONENTE CURRICULAR (ehComponenteFormaPara, acima). Ligação de
//      sistema: a ação está amarrada a uma turma de disciplina do programa.
//      É a prova, e é raríssima — 1 ação em 14/11/2026.
//   2. O TEXTO da própria ação (mencionaFormaPara, abaixo). O coordenador
//      escreve no resumo que a turma é do programa. Não é registro, é
//      declaração — mas é o que existe, e são dezenas.
//
// A ARMADILHA DO "forma para"
// "Forma Pará" sem acento é a frase mais banal do português: "uma forma para
// a interação entre as disciplinas". Nas 3.660 ações, 61 traziam a expressão
// e 17 delas eram essa frase. O que separa um caso do outro:
//   - o ACENTO em "Pará" (quem escreve o nome do programa acentua);
//   - a MAIÚSCULA em "Para" (idem);
//   - ou o que vem depois: "Forma Para de Mocajuba", "do Forma Para 2021".
// Qualquer outra coisa é a frase, não o programa.
const RE_EXPRESSAO = /forma\s*par[aá]/i;

function semAcento(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function mencionaFormaPara(texto) {
  const bruto = String(texto || '');
  if (!RE_EXPRESSAO.test(semAcento(bruto))) return false;
  // Com acento: "Forma Pará". O NFD separa o acento da letra, por isso a busca
  // é pelo par "a" + combinante — assim funciona nas duas formas de gravação.
  if (/forma\s*par[aA]\u0301/.test(bruto.normalize('NFD'))) return true;
  const s = semAcento(bruto);
  if (/[Ff]orma\s+Para\b/.test(s)) return true;   // "Para" com P maiúsculo: nome próprio
  if (/FORMA\s+PARA\b/.test(s)) return true;      // tudo em caixa alta
  // Sem acento e sem maiúscula, só o que vem depois decide: "forma para de
  // Mocajuba", "forma para 2021" — nenhuma dessas é a frase do português.
  return /forma\s+para\s+(de|do|da|em|no|na|polo|\d)/i.test(s);
}

// Quais dos 38 polos o texto nomeia. Serve para dizer ONDE a ação aconteceu
// quando o componente não diz (ele identifica o programa, nunca o polo).
// É leitura de texto, não vínculo de sistema: um polo citado é um polo citado.
function polosCitados(texto) {
  const s = semAcento(String(texto || '')).toLowerCase();
  return POLOS.filter((p) => {
    const nome = semAcento(p.polo).toLowerCase();
    const i = s.indexOf(nome);
    if (i < 0) return false;
    // Fronteira de palavra nas duas pontas, para "Baião" não casar dentro de
    // outra palavra e "Portel" não casar em "Portelinha".
    const antes = i === 0 ? ' ' : s[i - 1];
    const depois = s[i + nome.length] || ' ';
    return !/[a-z0-9]/.test(antes) && !/[a-z0-9]/.test(depois);
  }).map((p) => p.polo);
}

module.exports = { POLOS, VAGAS_POR_POLO, RE_COMPONENTE, ehComponenteFormaPara,
  resumoFormaPara, mencionaFormaPara, polosCitados };
