// Parser puro do "Plano de Curso" da turma (drill da curricularização por curso).
//
// A página (view_plano_curso_turma.jsf) traz, em "Dados da Turma", a linha:
//   "AGCPP166 - EXTENSÃO RURAL (30h) - Turma: 01 (2024.2)"
// O CÓDIGO do componente segue o padrão [2 letras=curso][3 letras=campus][número]:
//   AGCPP166 = AG (Agronomia) + CPP (Capitão Poço)
//   EFBEL228 = EF (Eng. Florestal) + BEL (Belém)
// Assim o mesmo componente ("EXTENSÃO RURAL") em cursos diferentes tem código distinto —
// o que resolve o empate (ex.: AGCPP vs EFCPP, ambos "EXTENSÃO RURAL" em Capitão Poço).
//
// Isolado e sem dependências pesadas — testável sem abrir o navegador.

// [2 letras] → curso. Serve para os casos em que as duas letras bastam.
const CURSO_2 = {
  AG: 'Agronomia',
  EF: 'Engenharia Florestal',
};

// PREFIXO COMPLETO (5 letras) → curso e campus.
// ---------------------------------------------------------------------------
// Por que uma tabela de prefixo inteiro, e não só a regra [2 letras]+[3 letras]:
// as duas primeiras letras NÃO identificam o curso sozinhas. "EA" é Engenharia
// Ambiental em Belém e Capanema, mas Engenharia Agrícola em Tomé-Açu — cursos
// diferentes, com PPCs diferentes. Adivinhar pelo par de letras colocaria
// atividade no curso errado, que é pior do que não atribuir.
//
// Cada linha foi conferida em 13/11/2026 contra DUAS fontes: o nome do
// componente que veio no drill (ENPBS119 = "Enfermagem na Promoção à Saúde";
// PEBEL057 = "História da Educação Ocidental", logo PE é Pedagogia e não Pesca)
// e o quadro de PPCs da PROEX — só entrou par curso+campus que existe lá.
//
// Três prefixos entraram em 14/11/2026, depois que a recoleta abriu as turmas
// de 55 ações que nunca tinham sido conferidas. Os nomes dos componentes
// confirmam cada um: LLBEL traz "LITERATURA SURDA" e "INTRODUÇÃO AOS ESTUDOS
// DA TRADUÇÃO" (Letras - Libras, sem dúvida); CCPGM traz "LABORATÓRIO CONTÁBIL
// I" e CC já era Ciências Contábeis em CAP e TMA; LPBEL traz "EDUCAÇÃO DO CAMPO
// E DIREITOS HUMANOS" — nome que surpreende, mas Letras - Português (Belém) é a
// única licenciatura LP do quadro, e a UFRA não tem curso de Educação do Campo.
//
// FICAM DE FORA, de propósito, os prefixos que não casam com nenhum curso do
// quadro. Todos foram conferidos na consulta pública do SIGAA (sem login) em
// 13/11/2026, e cada um está fora por uma razão que se sustenta:
//
//   PÓS-GRADUAÇÃO — PBAA (Biotecnologia Aplicada à Agropecuária) e SPA (Saúde e
//   Produção Animal na Amazônia). Ex.: PBAA0048 "FISIOLOGIA DE MICRORGANISMOS"
//   e SPA0393 "SANIDADE DE ORGANISMOS AQUÁTICOS", este último confirmado como
//   MÓDULO de stricto sensu. A régua dos 10% é a da Res. CNE/CES nº 7/2018, que
//   fala dos cursos de GRADUAÇÃO — componente de pós não tem lugar nela.
//
//   FORMA PARÁ — AGFPR565 "EMPREENDEDORISMO RURAL" tem como unidade responsável
//   o "PROJETO FORMA PARÁ: EDUCAÇÃO PROFISSIONAL EM NÍVEL SUPERIOR NO ESTADO DO
//   PARÁ". O FPR é de Forma PARá, não de campus; é Agronomia da interiorização,
//   e esses cursos NÃO estão entre os 44 PPCs do levantamento da PROEX. Atribuir
//   a atividade a uma das cinco Agronomias de campus seria inventá-la em curso
//   que não a recebeu. (A família é grande: AGFPG, AGFPL, AGFPD, MVFPP, SIFPR,
//   CCFPR... todas do mesmo projeto.)
//
// Quando o "Plano de Curso" da turma não abre e o drill volta sem código, dá
// para recuperar o componente pela consulta pública: busca_componentes.jsf pelo
// NOME e, se o nome se repetir entre campi, public/turmas/listar.jsf pelo
// semestre + campus + rótulo da turma. Foi assim que MVBEL328, AGCAP269 e
// MVBEL228 entraram. O código gravado nesses casos leva junto, no próprio
// registro da turma, de onde veio.
const PREFIXO_5 = {
  ADCAP: ['Administração', 'Capanema'],
  ADPBS: ['Administração', 'Parauapebas'],
  ADPGM: ['Administração', 'Paragominas'],
  ADTMA: ['Administração', 'Tomé-Açu'],
  BLCAP: ['Ciências Biológicas/Biologia (LICENCIATURA)', 'Capanema'],
  BLTMA: ['Ciências Biológicas/Biologia (LICENCIATURA)', 'Tomé-Açu'],
  CBBEL: ['Ciências Biológicas/Biologia (BACHARELADO)', 'Belém'],
  CBCAP: ['Ciências Biológicas/Biologia (BACHARELADO)', 'Capanema'],
  CCCAP: ['Ciências Contábeis', 'Capanema'],
  CCPGM: ['Ciências Contábeis', 'Paragominas'],
  CCTMA: ['Ciências Contábeis', 'Tomé-Açu'],
  EABEL: ['Engenharia Ambiental e Enérgias Renováveis', 'Belém'],
  EACAP: ['Engenharia Ambiental e Sanitária', 'Capanema'],
  EATMA: ['Engenharia Agrícola', 'Tomé-Açu'],
  ECBEL: ['Engenharia Cartográfica e de Agrimensura', 'Belém'],
  ENPBS: ['Enfermagem', 'Parauapebas'],
  EPPBS: ['Engenharia de Produção', 'Parauapebas'],
  LCBEL: ['Computação (LICENCIATURA)', 'Belém'],
  LLBEL: ['Letras - Libras', 'Belém'],
  LPBEL: ['Letras - Português', 'Belém'],
  LCCPP: ['Computação (LICENCIATURA)', 'Capitão Poço'],
  MVBEL: ['Medicina Veterinária', 'Belém'],
  PEBEL: ['Pedagogia', 'Belém'],
  SIBEL: ['Sistemas da Informação', 'Belém'],
  SICCP: ['Sistemas da Informação', 'Capitão Poço'],
  SIPGM: ['Sistemas da Informação', 'Paragominas'],
  TABEL: ['Ciência e Tecnologia de Alimentos', 'Belém'],
  ZTBEL: ['Zootecnia', 'Belém'],
  ZTPBS: ['Zootecnia', 'Parauapebas'],
  ZTPGM: ['Zootecnia', 'Paragominas'],
};

// [3 letras] → campus. Extensível.
const CAMPUS_3 = {
  CPP: 'Capitão Poço',
  BEL: 'Belém',
  PGM: 'Paragominas',
  PBS: 'Parauapebas',
  CAP: 'Capanema',
  // pendentes de confirmação: Tomé-Açu, Santarém.
};

const RE_TURMA_PLANO = /([A-Za-z]{2,}\d+)\s*-\s*(.+?)\s*\((\d+)\s*h\)\s*-\s*Turma:\s*(\S+)\s*\((\d{4}\.\d)\)/i;
const RE_CODIGO = /^([A-Za-z]{2})([A-Za-z]{3})\d/; // [curso][campus][número]

function parsearPlanoCurso(texto) {
  if (!texto) return null;
  const m = String(texto).match(RE_TURMA_PLANO);
  if (!m) return null;
  return {
    codigoComponente: m[1].toUpperCase(),
    componente: m[2].trim(),
    ch: parseInt(m[3], 10),
    turma: m[4],
    semestre: m[5],
  };
}

// Retorna { curso, campus, prefixo } ou null se curso e/ou campus ainda não mapeados.
function cursoPorCodigoComponente(codigo) {
  const cod = String(codigo || '').toUpperCase();
  // Tabela de prefixo inteiro primeiro: ela cobre os casos em que as duas
  // primeiras letras são ambíguas entre campi.
  const exato = PREFIXO_5[cod.slice(0, 5)];
  if (exato) return { curso: exato[0], campus: exato[1] };
  const m = cod.match(RE_CODIGO);
  if (!m) return null;
  const curso = CURSO_2[m[1].toUpperCase()];
  const campus = CAMPUS_3[m[2].toUpperCase()];
  if (!curso || !campus) return null;
  return { curso, campus, prefixo: (m[1] + m[2]).toUpperCase() };
}

function prefixoDe(codigo) {
  const m = String(codigo || '').match(/^([A-Za-z]+)\d/);
  return m ? m[1].toUpperCase() : null;
}

module.exports = { parsearPlanoCurso, cursoPorCodigoComponente, prefixoDe, CURSO_2, CAMPUS_3, PREFIXO_5 };
