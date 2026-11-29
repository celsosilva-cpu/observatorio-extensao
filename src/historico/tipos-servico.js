'use strict';

// Tipo de PRESTAÇÃO DE SERVIÇOS, segundo o FORPROEX (2007, p. 39–41, Quadro 8).
//
// O SIGAA não registra o tipo do serviço (o campo existe no banco e está vazio
// em todas as ações). O Observatório o deriva do TÍTULO, por esta regra
// versionada — decisão de 15/11/2026, docs/proposta-pagina-prestacao-servicos.md.
//
// Ordem importa: a primeira regra que casa vence. EXCECOES corrige, à mão, o
// que a regra erra — conferido pelo resumo da ação.
//
// Dois tipos não vêm do FORPROEX:
//   proficiencia      exame de proficiência em língua (decisão de 15/11/2026)
//   outra_modalidade  palestra, minicurso, feira, vivência… — o FORPROEX manda
//                     registrar como curso/projeto o serviço oferecido assim.
//                     Fica na conta (é o registro da coordenação); a página só
//                     informa quantos são, sem lista.

const TIPOS_SERVICO = [
  { id: 'saude_animal', rotulo: 'Atendimento em saúde animal', forproex: true,
    def: 'Atendimento ambulatorial, internação, cirurgia e exames em animais.' },
  { id: 'eventual', rotulo: 'Serviço eventual', forproex: true,
    def: 'Consultoria, assessoria, curadoria, pesquisa encomendada e outros serviços pontuais, com pessoal do quadro.' },
  { id: 'espacos', rotulo: 'Atendimento em museus e espaços de ciência', forproex: true,
    def: 'Atendimento ao público em museus, centros de memória e espaços de cultura, ciência e tecnologia da universidade.' },
  { id: 'laudos', rotulo: 'Exames e laudos técnicos', forproex: true,
    def: 'Exames, perícias e laudos — inclui análise de solos, exames agronômicos e botânicos, qualidade de produtos.' },
  { id: 'propriedade', rotulo: 'Propriedade intelectual', forproex: true,
    def: 'Depósito de patentes, registro de marcas, softwares e direitos autorais, transferência de tecnologia.' },
  { id: 'juridico', rotulo: 'Atendimento jurídico e judicial', forproex: true,
    def: 'Orientação ou encaminhamento de questões jurídicas ou judiciais.' },
  { id: 'saude_humana', rotulo: 'Atendimento em saúde humana', forproex: true,
    def: 'Consultas, internações, cirurgias e exames em pessoas.' },
  { id: 'proficiencia', rotulo: 'Exame de proficiência em língua', forproex: false,
    def: 'Exame de compreensão leitora em língua estrangeira. Tipo próprio do Observatório: o FORPROEX não o prevê.' },
  { id: 'outra_modalidade', rotulo: 'Parece outra modalidade', forproex: false,
    def: 'Palestra, minicurso, feira, vivência: o FORPROEX manda registrar como curso ou projeto o serviço oferecido assim.' },
];

const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

const REGRAS = [
  ['proficiencia', /PROFICIENCIA/],
  ['outra_modalidade', /PALESTRA|MINI ?CURSO|CAPACITACAO EM|FEIRA DE CIENCIAS|FEIRA CRIATIVA|DESCOMPLICANDO|CURRICULO LATTES|CLEAN UP|TRABALHO PRATICO|PARA A DISCIPLINA|VET EDUCA|FEIRA VOCACIONAL|EXPOFAC|CULTIVAR|VER-SUS/],
  ['espacos', /MUSEU|VISITA (GUIADA|MONITORADA)/],
  ['saude_animal', /VET|RAIVA|ANTIRRABICA|CARROCEIRO|CASTRA|PET|ZOONOSE|LACLIPAM|SAUDE ANIMAL|ECTOPARASITAS|PREV ?ACAO|SAUDE UNICA/],
  ['laudos', /SOLO|LAUDO|PERICIA/],
  ['juridico', /ATENDIMENTO JURIDICO|ASSISTENCIA JURIDICA/],
  ['propriedade', /PATENTE|REGISTRO DE MARCA|TRANSFERENCIA DE TECNOLOGIA/],
  ['eventual', /CONSULTORIA|ASSESSORIA|ESCRITORIO VIRTUAL|PLANEJAMENTO ESTRATEGICO|DIAGNOSTICO|PESQUISA-ACAO|OBSERVATORIO|PRECO|QUALIDADE|CUSTOS|PARCERIA|ORIENTACOES|COMPOSTAGEM|JARDIM|HORTAS|GESTAO|SUPORTE|INOVACAO|BANCO DE TROCAS|JURIDICOS|FERRAMENTAS/],
];

// Conferidas pelo resumo da ação (15/11/2026).
const EXCECOES = {
  'PS023-2025': 'espacos',   // "Colégio Santa Madre": visita às coleções do Museu de Zoologia
};

function tipoServico(acao) {
  if (!acao) return null;
  if (EXCECOES[acao.cod]) return EXCECOES[acao.cod];
  const t = sem(acao.tit);
  for (const [id, re] of REGRAS) if (re.test(t)) return id;
  return 'eventual';
}

module.exports = { TIPOS_SERVICO, tipoServico, EXCECOES };
