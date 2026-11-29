// ════════════════════════════════════════════════════════════════════════════
// Classificador de Público-Alvo
// Converte o texto livre de `publico_alvo_externo` em categorias estruturadas,
// cada uma com um eixo: "Acadêmico" (diálogo com a própria academia) ou
// "Social" (alcance extensionista junto à sociedade).
// Uma ação pode ter VÁRIOS públicos (multi-rótulo).
//
// CUIDADO — duas categorias alimentam indicadores do IBEU (site/observatorio/ibeu.js):
//   · 'Escolas e Educação Básica' é o RUS10 inteiro.
//   · A lista VULNERAVEIS do ibeu.js (7 categorias) é o RUS12.
// Mexer nos gatilhos dessas categorias move indicador publicado. Regra nova
// para elas: só com evidência explícita no texto, e registrada em
// tests/classificador-publicos.test.js.
// ════════════════════════════════════════════════════════════════════════════

function normalizar(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Textos que não carregam informação de público
const RUIDO = new Set([
  '', 'nao ha', 'nenhum', 'nenhuma', 'na', 'n/a', '-', '--', 'sem', 'indefinido',
  'a definir', 'a defin111r', 'todos', 'diversos', 'varios', 'nao se aplica', 'x',
  'nao', 'nao havera', 'teste', 'apenas interno', 'equipe interna',
  'sem participacao', 'todas as areas correlatas',
]);

// Padrões de ruído: negativas, lixo de digitação e campos preenchidos com número
const RUIDO_RE = [
  /^sem\s+p\w*lico/,              // "sem público externo", "sem púclico alvo externo"
  /^nao\s+(ha|havera|se\s+aplica)/,
  /^(.)\1{3,}$/,                  // "xxxx", "ddddddd"
  /^[\dx]+$/,                     // "00xxxx", "0xxxx"
  /^\d*https?:\/\//,              // "100https://sigaa.ufra.edu.br/..."
];

function ehRuido(t) {
  const limpo = t.replace(/[.!;,\s]+$/, '').replace(/^["']+/, '');
  if (RUIDO.has(limpo)) return true;
  if (!/[a-z]/.test(limpo)) return true;        // só números/pontuação
  return RUIDO_RE.some((r) => r.test(limpo));
}

/**
 * @param {string} texto - conteúdo de publico_alvo_externo
 * @returns {Array<{publico: string, eixo: 'Acadêmico'|'Social'}>}
 */
function classificarPublico(texto) {
  const t = normalizar(texto).trim();
  if (ehRuido(t) || t.length < 3) return [];

  const out = [];
  const add = (publico, eixo) => { if (!out.some((a) => a.publico === publico)) out.push({ publico, eixo }); };
  const has = (...ks) => ks.some((k) => t.includes(k));
  const re = (r) => r.test(t);

  const academica = has('comunidade academica', 'comunidade universitaria', 'comunidade univ');
  const temEscola = has('escola', 'ensino fundamental', 'ensino medio', 'educacao basica',
    'educacao infantil', 'creche', 'rede publica de ensino', 'rede de ensino', 'eef', 'eefm');

  // ───────────── EIXO SOCIAL ─────────────
  if (temEscola) add('Escolas e Educação Básica', 'Social');
  // Produção rural em geral — do agricultor ao pecuarista. NÃO entra no RUS12:
  // a categoria mistura agricultura familiar com pecuária patronal, e contar o
  // bloco inteiro faria um curso de bovinocultura de corte valer como inclusão
  // de população vulnerável.
  if (has('agricultor', 'agricultura familiar', 'agricultura', 'produtor rural', 'produtores rurais',
    'campones', 'assentad', 'agropecuar', 'horticultor', 'agricultoras', 'agricultures',
    'pecuarist', 'pecuaria', 'fazendeiro', 'fazenda', 'trabalhador rural', 'trabalhadores rurais',
    'bovinocultura', 'equinocultura', 'avicultura', 'laticinio', 'apicultor', 'meliponicultor',
    'piscicultura', 'aquicol', 'charreteiro', 'tracao animal')
    || (has('produtor') && !has('produtores de conteudo'))) add('Produtores Rurais', 'Social');
  // Agricultura familiar, assentados e acampados — códigos 205, 301, 302 e 303 do
  // CadÚnico. ENTRA no RUS12, por isso exige evidência explícita no texto: um
  // "produtores rurais" genérico não basta.
  if (has('agricultura familiar', 'agricultor familiar', 'agricultores familiares', 'agricultures familiares',
    'produtor familiar', 'produtores familiares', 'assentad', 'acampad', 'reforma agraria',
    'campones', 'pequeno produtor', 'pequenos produtores', 'agricultura de subsistencia')) add('Agricultura Familiar e Assentados', 'Social');
  if (has('cooperativ', 'associac', 'sindicato')) add('Cooperativas e Associações', 'Social');
  if (has('comunidade tradicional', 'comunidades tradicionai', 'povos e comunidades', 'povos tradicionai')) add('Comunidades Tradicionais', 'Social');
  if (has('indigena', 'etnia', 'aldeia')) add('Povos Indígenas', 'Social');
  if (has('quilombola')) add('Quilombolas', 'Social');
  if (has('ribeirinh', 'extrativist', 'jaborandi')) add('Ribeirinhos e Extrativistas', 'Social');
  if (has('pescador', 'pesca artesanal', 'aquicultor')) add('Pescadores e Aquicultores', 'Social');
  if (has('mulher')) add('Mulheres', 'Social');
  if (has('crianca', 'jovem', 'jovens', 'juventude', 'adolescente', 'infantil')) add('Crianças e Jovens', 'Social');
  if (has('idoso', 'idosa', 'terceira idade')) add('Idosos', 'Social');
  // Deficiência (entra no RUS12): exige evidência de que a pessoa com deficiência
  // está no público. 'libras' e 'educacao especial' sozinhos descrevem o TEMA ou
  // o profissional — um curso de Libras para ouvintes não inclui surdos — e
  // inflariam o indicador. Surdez e TEA entram por palavra inteira, porque
  // 'absurdo' contém 'surdo' e 'teatro' contém 'tea'.
  if (has('deficienc', ' pcd', 'autis', 'inclusiv', 'sindrome de down')
    || re(/\bsurd/) || re(/\btea\b/)) add('Pessoas com Deficiência', 'Social');
  if (has('empreend', 'empresari', 'microempre', 'negocio', 'startup')) add('Empreendedores e MEI', 'Social');
  if (has('empresa', 'lojista', 'industria', 'concessionaria', 'franquia', 'iniciativa privada',
    'setor privado', 'representantes comerciais', 'socios-administradores', 'sotreq', 'grupo mavil')
    || re(/\bceos?\b/)) add('Empresas e Setor Privado', 'Social');
  if (has('profissionais de saude', 'profissionais da saude', 'enfermeir', 'agente comunitario',
    'agentes comunitario', 'agente de saude', 'combate a endemias', 'medic', 'veterinar', 'nutricion',
    'psicolog', 'farmaceut', 'odontolog', 'area da saude', 'areas de saude', 'saude mental')) add('Profissionais de Saúde', 'Social');
  if (has('gestor public', 'gestores municipa', 'gestor municipa', 'prefeitura', 'secretaria municipal',
    'secretarias', 'poder public', 'servidor public', 'servidores public', 'servidos public',
    'orgao public', 'orgaos oficiais', 'camara legislativa', 'camara municipal', 'deputado', 'senador',
    'ibama', 'icmbio', 'semma', 'emater', 'extensao rural', 'seguranca publica', 'forcas armadas',
    'militar', 'terceiro setor', ' ong', 'ongs')) add('Gestores e Poder Público', 'Social');
  // Tutores de animais: o HOVET e as feiras de adoção são um público recorrente
  // e próprio da UFRA, não "comunidade em geral".
  if (has('tutor de', 'tutores', 'protetores de animais', 'responsaveis pelos animais',
    'responsaveis dos animais', 'responsaveis por caes', 'caes e gatos', 'animais de estimacao',
    'animais de companhia', 'adocao responsavel')) add('Tutores de Animais', 'Social');
  if (has('visitante', 'transeunte', 'frequentador', 'banhista', 'barraqueiro', 'turista',
    'expositor', 'parque', 'bosque', 'mangal', 'bioparque', 'praia', 'orla', 'praca da republica')) add('Visitantes e Público de Eventos', 'Social');
  // Vulnerabilidade declarada em renda/assistência social. NÃO entra na lista
  // VULNERAVEIS do ibeu.js (RUS12), que é fechada nos 7 grupos do FORPROEX.
  if (has('vulnerav', 'baixa renda', 'carente', 'catador', 'assistencia social') || re(/\bcras\b/)) add('Pessoas em Situação de Vulnerabilidade Social', 'Social');
  // Profissionais e trabalhadores do mercado — o maior público declarado da
  // UFRA depois da comunidade em geral (agrárias, florestal, contábeis, TI).
  if (has('profissiona', 'trabalhador', 'colaborador', 'funcionario', 'funcionaria',
    'engenheiro', 'agronomo', 'zootecnista', 'contador', 'contabilidade', 'biologo',
    'tradutores e interpretes', 'mercado de trabalho', 'areas afins')) add('Profissionais e Trabalhadores', 'Social');

  // ───────────── EIXO ACADÊMICO ─────────────
  if (has('professor', 'docente', 'educador', 'profissionais da educacao', 'profissionais de educacao',
    'dirigentes educacionais', 'diregentes educacionais', 'atores da educacao', 'foruns da educacao')) add('Professores e Docentes', 'Acadêmico');
  if (has('pesquisador', 'grupo de pesquisa') || (has('tecnic') && !has('curso tecnico', 'ensino tecnico'))) add('Técnicos e Pesquisadores', 'Acadêmico');
  if (academica || has('outras ies', 'outras ifes', 'demais instituicoes', 'instituicoes de ensino', 'outras instituicoes', 'instituicao federais')) add('Comunidade Acadêmica', 'Acadêmico');
  // Egressos: o que define esse público é o vínculo passado com a UFRA, por isso
  // fica no eixo Acadêmico mesmo quando a ação é atualização profissional.
  if (has('egress', 'formand', 'recem formad', 'recem-formad', 'formados pela', 'formados que',
    'formados em engenharia', 'ja formados')) add('Egressos', 'Acadêmico');
  const superior = has('graduand', 'graduacao', 'universitar', 'discente', 'ifes', ' ies', 'calouro', 'academic', 'pos-gradua', 'mestrand', 'doutorand', 'residente', 'ensino superior', 'iniciacao cientifica', 'faculdade', 'estudande')
    || (has('estudante', 'aluno', 'aluna') && !temEscola);
  if (superior) add('Estudantes (Ensino Superior)', 'Acadêmico');

  // ───────────── Comunidade em Geral (social genérico) ─────────────
  // Conta quando há sinal de "sociedade" e o texto não é puramente acadêmico.
  if (!academica && has('comunidade', 'counidade', 'comuidade', 'sociedade', 'populacao', 'publico em geral',
    'publico externo', 'comunidade externa', 'sociedade civil', 'familias', 'familiares',
    'publico de modo geral', 'publico geral', 'publico diversificado', 'pulico em geral',
    'cidada', 'morador', 'consumidor', 'leitores', 'estrangeiro', 'seguidor', 'redes sociais',
    'instagram', 'bairro', 'entusiasta', 'pessoas de diferentes', 'pessoas com interesse',
    'qualquer individuo', 'qualquer pessoa', 'quaisquer pessoas')) {
    add('Comunidade em Geral', 'Social');
  }

  // Fallback: textos vagos mas claramente abertos ao público em geral, quando
  // nenhuma outra categoria foi reconhecida.
  if (out.length === 0 && has('interessad', 'qualquer pessoa', 'aberto a todos', 'aberto ao publico', 'de modo geral', 'pessoal interessado', 'todos os publicos', 'amplo publico', 'com interesse', 'geral')) {
    add('Comunidade em Geral', 'Social');
  }

  return out;
}

module.exports = { classificarPublico, normalizar };
