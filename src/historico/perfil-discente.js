/**
 * Núcleo compartilhado da coleta de perfil de discentes.
 *
 * POR QUE EXISTE
 * A coleta (scripts/coletar-perfil-discente.js) e a repescagem
 * (scripts/repescar-perfil-discente.js) conversam com a MESMA tela do SIGAA.
 * Quando o SIGAA muda — e ele muda —, o conserto tem que ser num lugar só.
 *
 * O QUE MORA AQUI
 *   1. Os nove campos lidos da ficha, pelo rótulo (CAMPOS, lerPerfil).
 *   2. A navegação até a busca de discentes e a abertura da ficha.
 *   3. A base unificada de discentes vinda dos CSVs de "consulta geral"
 *      (lerBaseDiscentes) e o DESEMPATE de homônimo (resolverMatricula),
 *      que são funções puras e por isso testáveis sem robô.
 *
 * O QUE NÃO MORA AQUI
 * Qualquer campo além dos nove. A regra de uso do dado sensível está escrita
 * no cabeçalho de scripts/coletar-perfil-discente.js e vale igual para cá.
 */

const fs = require('fs');

// Os nove campos, pelo rótulo EXATO da ficha (confirmados em 12/11/2026).
// "Cor/ Raça" e "Comunidade/ Pertencimento" têm espaço depois da barra — por
// isso o \s* dos dois lados.
const CAMPOS = {
  matricula: '^Matr[íi]cula$',
  sexo: '^Sexo$',
  genero: '^Identidade de G[êe]nero$',
  corRaca: '^Cor\\s*/?\\s*Ra[çc]a$',
  formaIngresso: '^Forma de Ingresso$',
  cota: '^Grupo de Inscri[çc][ãa]o$',
  comunidade: '^Comunidade\\s*/?\\s*Pertencimento$',
  possuiDeficiencia: '^Possui tipos de Defici[êe]ncias$',
  deficiencias: '^Defici[êe]ncias$',
};

const norm = (s) => String(s || '').normalize('NFD').replace(/[^A-Za-z ]/g, '').toUpperCase().replace(/ +/g, ' ').trim();

const lerPerfil = (page) => page.evaluate((padroes) => {
  const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const cels = [...document.querySelectorAll('td, th')];
  const out = {};
  for (const [chave, fonte] of Object.entries(padroes)) {
    const rx = new RegExp(fonte, 'i');
    const rot = cels.find((c) => rx.test(limpa(c.innerText).replace(/:$/, '')));
    const prox = rot && rot.nextElementSibling;
    const v = prox ? limpa(prox.innerText).slice(0, 160) : null;
    out[chave] = v || null;
  }
  return out;
}, CAMPOS);

/**
 * DOIS MÓDULOS, A MESMA TELA DE BUSCA.
 * A busca de discentes da Graduação não vê quem é da pós: um aluno de graduação
 * procurado pelo menu Stricto devolve "não foram encontrados discentes"
 * (conferido em 14/11/2026 com três nomes de controle). São duas populações
 * separadas, e por isso quem não aparece numa pode aparecer na outra.
 *
 * Caminho obrigatório: entrar pelo menu do módulo e CLICAR em "Alunos". Ir
 * direto na URL da busca quebra o fluxo do SIGAA.
 *
 * A ficha da pós tem MENOS campos: vêm matrícula, sexo, cor/raça, forma de
 * ingresso e deficiência; não vêm identidade de gênero, grupo de inscrição
 * (cota) nem comunidade — a seleção da pós não tem cota.
 */
const MENUS = {
  graduacao: 'https://sigaa.ufra.edu.br/sigaa/verMenuGraduacao.do',
  stricto: 'https://sigaa.ufra.edu.br/sigaa/verMenuStricto.do',
};

async function abrirBusca(page, modulo = 'graduacao') {
  await page.goto(MENUS[modulo] || MENUS.graduacao, { waitUntil: 'domcontentloaded', timeout: 40000 });
  await page.waitForTimeout(600);
  await page.getByRole('link', { name: 'Alunos', exact: true }).first().click().catch(() => {});
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function buscar(page, { matricula, nome, modulo }) {
  await abrirBusca(page, modulo);
  const querido = matricula ? 'checkMatricula' : 'checkNome';
  await page.evaluate((q) => {
    document.querySelectorAll('input[type="checkbox"]').forEach((c) => {
      if (!/formulario:check/i.test(c.name || '')) return;
      const quer = new RegExp(q + '$', 'i').test(c.name);
      if (c.checked !== quer) c.click();
    });
  }, querido);
  await page.waitForTimeout(350);
  const sel = matricula ? 'input[name$="matriculaDiscente"]' : 'input[name$="nomeDiscente"]';
  await page.locator(sel).first().fill(String(matricula || nome), { timeout: 8000 });
  await page.click('input[value="Buscar"]');
  await page.waitForLoadState('domcontentloaded', { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(900);
}

/**
 * A SETA (seta.gif) é o "selecionar" que abre a ficha completa. O link
 * "Visualizar Detalhes" ao lado NÃO serve: ele só expande, na própria linha,
 * um painel com quatro campos acadêmicos — e foi o que me custou dois pilotos.
 * Devolve: 0 sem resultado, 1 abriu, n>1 homônimos (não escolhe no chute).
 */
async function abrirFicha(page) {
  const n = await page.evaluate(() => {
    if (/n[ãa]o foram encontrados discentes|nenhum discente/i.test(document.body.innerText)) return 0;
    return document.querySelectorAll('input[type=image][src*="seta.gif"]').length;
  });
  if (n !== 1) return n;
  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => null),
    page.locator('input[type=image][src*="seta.gif"]').first().click({ timeout: 10000 }),
  ]);
  await page.waitForTimeout(1100);
  return 1;
}

/**
 * Abre a ficha do k-ésimo candidato da lista (0 = primeiro). Serve para a
 * passada de concordância, que precisa ver TODOS os candidatos de um nome.
 * Devolve 0 quando não existe candidato nessa posição.
 */
async function abrirFichaDoCandidato(page, k) {
  const setas = page.locator('input[type=image][src*="seta.gif"]');
  const n = await setas.count();
  if (k >= n) return 0;
  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => null),
    setas.nth(k).click({ timeout: 10000 }),
  ]);
  await page.waitForTimeout(1100);
  return 1;
}

/**
 * BASE UNIFICADA DE DISCENTES
 * Lê um ou mais CSVs de "consulta geral de discente" (Matrícula;Nome;Email;
 * Curso;Status) e devolve Map<nome normalizado, Map<matrícula, {mail,curso,st}>>.
 * Juntar vários exports é de propósito: cada um cobre um recorte (ativos de
 * agora, todos os status, um curso só), e quem participou de ação em 2021 pode
 * não estar no export de hoje.
 *
 * MATRÍCULA VAZIA NÃO É LINHA RUIM. Em 11.962 linhas do export completo a
 * coluna Matrícula vem em branco — são vínculos CANCELADOS, que o SIGAA exporta
 * com nome, e-mail, curso e situação, mas sem número. Elas não servem para
 * buscar, e ainda assim contam: um vínculo cancelado com e-mail DIFERENTE é a
 * prova de que existe uma segunda pessoa com aquele nome. Guardar só as linhas
 * com matrícula faria 398 homônimos parecerem gente de um vínculo só.
 */
function lerBaseDiscentes(arquivos) {
  const base = new Map();
  const vistos = new Set();
  for (const f of arquivos) {
    if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, 'latin1').split(/\r?\n/).slice(1)) {
      const p = l.split(';');
      if (p.length < 5) continue;
      const n = norm(p[1]);
      if (!n) continue;
      const linha = {
        mat: String(p[0] || '').trim(),
        mail: String(p[2] || '').trim().toLowerCase(),
        curso: String(p[3] || '').trim(),
        st: String(p[4] || '').trim(),
      };
      // Os exports se sobrepõem: a mesma linha aparece em dois arquivos.
      const chave = [n, linha.mat, linha.mail, linha.curso, linha.st].join('|');
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      if (!base.has(n)) base.set(n, []);
      base.get(n).push(linha);
    }
  }
  return base;
}

// Quem vem primeiro quando a pessoa tem mais de um vínculo: o vínculo vivo
// manda, depois o concluído, por último o cancelado. Empate: matrícula maior,
// que é a mais recente.
const PESO = { ATIVO: 0, FORMANDO: 1, TRANCADO: 2, CADASTRADO: 3, FORMADO: 4, 'CONCLUÍDO': 5, CONCLUIDO: 5, CANCELADO: 6 };
const peso = (st) => (PESO[String(st || '').toUpperCase()] === undefined ? 9 : PESO[String(st || '').toUpperCase()]);

function melhorVinculo(linhas) {
  return linhas.filter((x) => x.mat)
    .sort((a, b) => peso(a.st) - peso(b.st) || Number(b.mat) - Number(a.mat))[0];
}

// Uma pessoa só? É o MESMO e-mail em todas as linhas do nome, as sem matrícula
// incluídas. Linha sem e-mail não serve de prova, então não autoriza nada.
function umaPessoaSo(linhas) {
  const mails = linhas.map((x) => x.mail);
  return mails.length > 0 && mails.every(Boolean) && new Set(mails).size === 1;
}

/**
 * DESEMPATE DE HOMÔNIMO — a parte que interessa.
 *
 * O problema: a busca por nome do SIGAA devolveu 2, 3, 16 linhas e o robô se
 * recusou a escolher no chute. Acertou em se recusar; errado seria desistir.
 *
 * A saída: o MESMO e-mail em duas matrículas quer dizer uma pessoa com dois
 * vínculos (trocou de curso, concluiu e voltou), não duas pessoas de nome
 * igual. Nesse caso a busca por MATRÍCULA é única e a dúvida acaba. Quando os
 * e-mails diferem, são de fato duas pessoas: aí a dúvida é real e fica
 * registrada como tal — nenhum perfil é inventado.
 *
 * Devolve {matricula, por, vinculos} quando resolveu, ou {motivo} quando não:
 *   homonimo-real     duas pessoas diferentes com o mesmo nome
 *   fora-da-graduacao nome não existe na base de graduação (pós? técnico?)
 *   sem-matricula     só vínculo cancelado, que o export manda sem número
 *   nome-ambiguo      nomes parecidos de pessoas diferentes
 */
/**
 * QUANDO A IDENTIDADE NÃO DÁ PARA RESOLVER, MAS A RESPOSTA DÁ.
 *
 * Sobram nomes em que a busca devolve dois ou três candidatos e nenhum
 * desempate serve: e-mails diferentes (duas pessoas mesmo), nome parecido de
 * gente diferente, ou dois vínculos da pós. Descartar tudo é desperdício, e
 * escolher um no chute é invenção. Há um terceiro caminho.
 *
 * Como o perfil só é usado em CONTAGEM AGREGADA, não precisamos saber QUEM a
 * pessoa é — precisamos saber o que responder. Se todos os candidatos declaram o
 * mesmo sexo, a resposta "sexo" é certa mesmo sem saber qual deles estava na
 * ação. Onde discordam, o campo fica NULO e é anotado como divergente: a
 * ignorância fica registrada em vez de virar palpite.
 *
 * Campos de PESSOA (sexo, gênero, cor/raça, comunidade, deficiência) são os que
 * decidem se vale registrar. Campos de VÍNCULO (forma de ingresso, grupo de
 * inscrição) divergem até dentro da mesma pessoa com dois vínculos, então
 * discordância neles não desqualifica nada — só apaga o campo.
 */
const CAMPOS_PESSOA = ['sexo', 'genero', 'corRaca', 'comunidade', 'possuiDeficiencia', 'deficiencias'];
const CAMPOS_VINCULO = ['formaIngresso', 'cota', 'matricula'];

function consolidarCandidatos(fichas) {
  const perfil = {};
  const divergentes = [];
  let resolvidosDePessoa = 0;
  for (const campo of CAMPOS_PESSOA.concat(CAMPOS_VINCULO)) {
    const valores = [...new Set(fichas.map((f) => (f && f[campo]) || null).filter((v) => v !== null))];
    if (valores.length === 1) {
      perfil[campo] = valores[0];
      if (CAMPOS_PESSOA.includes(campo)) resolvidosDePessoa++;
    } else {
      perfil[campo] = null;
      if (valores.length > 1) divergentes.push(campo);
    }
  }
  const discordamComoPessoa = divergentes.some((c) => CAMPOS_PESSOA.includes(c));
  return { perfil, divergentes, resolvidosDePessoa, discordamComoPessoa };
}

/**
 * PÓS NÃO É GRADUAÇÃO — e a conta não pode misturar as duas.
 *
 * Não é preciosismo de nomenclatura: a ficha da pós simplesmente NÃO TEM três
 * dos nove campos (identidade de gênero, grupo de inscrição e comunidade),
 * porque a seleção da pós não tem cota. Se as duas populações entrarem no mesmo
 * saco, toda proporção de cota e de comunidade passa a ser calculada sobre um
 * denominador que inclui gente para quem a pergunta nunca foi feita — e o
 * indicador cai sozinho, por motivo de cadastro, não de realidade. É a mesma
 * armadilha do "Grupo de Inscrição" só existir de 2020 em diante.
 *
 * O nível vem de ONDE a pessoa foi encontrada, que é o único testemunho que
 * temos: a busca da Graduação não vê quem é da pós e vice-versa (conferido com
 * nomes de controle em 14/11/2026). Quem não foi achado em nenhuma das duas não
 * recebe nível — e não recebe palpite.
 */
const NIVEL_POR = { 'nome-pos': 'pos-graduacao' };

function nivelDoRegistro(reg) {
  if (!reg || typeof reg !== 'object') return null;
  if (reg.nivel) return reg.nivel;
  if (reg.estado !== 'ok') return null;
  return NIVEL_POR[reg.por] || 'graduacao';
}

/**
 * Todos os vínculos que podem ser desta pessoa: os do nome exato, ou, se o nome
 * exato não existe, os dos nomes aproximados. É a matéria-prima do desempate e
 * também da passada de concordância, que precisa visitar cada candidato.
 */
function candidatosDeNome(nome, base) {
  const alvo = norm(nome);
  const exato = base.get(alvo) || [];
  if (exato.length) return { linhas: exato, por: 'exato' };

  // Nome aproximado: primeiro e último nome iguais e no máximo duas palavras de
  // diferença no meio — é o que acontece quando a lista da ação abreviou um
  // nome composto ou comeu uma preposição.
  const w = alvo.split(' ');
  if (w.length < 2) return { linhas: [], por: 'nenhum' };
  const linhas = [];
  for (const [n, vinc] of base) {
    const v = n.split(' ');
    if (v[0] !== w[0] || v[v.length - 1] !== w[w.length - 1]) continue;
    const a = new Set(w); const b = new Set(v);
    const falta = [...a].filter((x) => !b.has(x)).length;
    const sobra = [...b].filter((x) => !a.has(x)).length;
    if (falta + sobra > 2) continue;
    linhas.push(...vinc);
  }
  return { linhas, por: linhas.length ? 'aproximado' : 'nenhum' };
}

function resolverMatricula(nome, base) {
  const alvo = norm(nome);
  const exato = base.get(alvo) || [];
  if (exato.length) {
    const melhor = melhorVinculo(exato);
    if (!melhor) return { motivo: 'sem-matricula', candidatos: exato.length };
    if (exato.length === 1) return { matricula: melhor.mat, por: 'matricula', vinculos: 1, curso: melhor.curso };
    if (umaPessoaSo(exato)) return { matricula: melhor.mat, por: 'matricula-desempate', vinculos: exato.length, curso: melhor.curso };
    return { motivo: 'homonimo-real', candidatos: exato.length };
  }

  const w = alvo.split(' ');
  if (w.length < 2) return { motivo: 'fora-da-graduacao' };
  const linhas = [];
  for (const [n, vinc] of base) {
    const v = n.split(' ');
    if (v[0] !== w[0] || v[v.length - 1] !== w[w.length - 1]) continue;
    const a = new Set(w); const b = new Set(v);
    const falta = [...a].filter((x) => !b.has(x)).length;
    const sobra = [...b].filter((x) => !a.has(x)).length;
    if (falta + sobra > 2) continue;
    linhas.push(...vinc);
  }
  if (!linhas.length) return { motivo: 'fora-da-graduacao' };
  const melhor = melhorVinculo(linhas);
  if (melhor && umaPessoaSo(linhas)) {
    return { matricula: melhor.mat, por: 'nome-aproximado', vinculos: linhas.length, curso: melhor.curso };
  }
  return { motivo: 'nome-ambiguo', candidatos: linhas.length };
}

/**
 * AS QUATRO RÉGUAS DO CARTÃO "PERFIL DOS MEMBROS".
 *
 * Cada régua devolve 'sim', 'nao' ou null — e null quer dizer SEM INFORMAÇÃO,
 * nunca "não". É a distinção que o cartão existe para mostrar: um campo vazio
 * não é uma resposta negativa, é uma pergunta que não foi feita ou não foi
 * respondida.
 *
 * VULNERABILIDADE = ingressou pela reserva de vagas POR RENDA. Não é régua
 * inventada aqui: é o critério socioeconômico da própria Lei de Cotas.
 *   L1, L2, L9, L10 — renda per capita até 1,5 salário mínimo (Lei 12.711/2012,
 *                     Portaria Normativa 18/2012)
 *   LB_*            — renda per capita até 1 salário mínimo (Portaria SiSU
 *                     2.027/2023, que baixou o teto)
 * Ampla concorrência e as cotas de escola pública "independentemente da renda"
 * (L5, L6, L13, L14, LI_*) têm grupo informado e NÃO são por renda: "nao".
 * CUIDADO: o grupo de inscrição só é preenchido de forma sistemática nas
 * matrículas recentes (62% em 2020+, 0% antes de 2015) — o "sem informação"
 * mede sobretudo a idade da matrícula.
 *
 * INDÍGENA = cor/raça "Indígena" OU comunidade "Indígena". A cota PPI não
 * decide: "pretos, pardos OU indígenas" não separa um do outro.
 * QUILOMBOLA = comunidade "Quilombola" OU a cota de quilombola (LB_Q). O campo
 * comunidade foi respondido por só 7,4%, então o sem-informação é a regra.
 * PcD = o campo declarado OU uma cota de pessoa com deficiência.
 *
 * Em todas, qualquer declaração positiva conta: as fontes se somam, não se
 * anulam.
 */
const COTA_RENDA = /^(L1|L2|L9|L10|LB_[A-Z]+)$/;
const COTA_PCD = /^(L9|L10|L13|L14|LB_PCD|LI_PCD)$/i;
const vazioPerfil = (v) => v === null || v === undefined || String(v).trim() === '' || String(v).trim() === '-';
// "*L2 - Candidatos ..." -> "L2" · "LB_PPI - LB_PPI - ..." -> "LB_PPI"
const codigoCota = (cota) => (vazioPerfil(cota) ? null : String(cota).split(' - ')[0].replace(/^\*/, '').trim().toUpperCase());

/**
 * O DETALHE DA VULNERABILIDADE: em que grupo de inscrição a pessoa entrou.
 * Quatro classes, todas grandes o bastante para não expor ninguém por ano:
 *   renda_ppi — cota de renda para pretos, pardos ou indígenas (L2, L10, LB_PPI)
 *   renda_ep  — as demais cotas de renda (L1, L9, LB_EP, LB_PcD, LB_Q)
 *   ep        — escola pública SEM critério de renda (L5, L6, L13, L14, LI_*)
 *   ampla     — ampla concorrência e o que não é cota da Lei 12.711: o bônus
 *               regional (B7769) e a vaga de surdos em Letras-Libras (V7770).
 *               Ficam aqui, e não numa classe própria, porque somam poucas
 *               pessoas — e a de Libras identificaria alguém por deficiência.
 * renda_ppi + renda_ep é exatamente o "sim" de vulnerabilidade em
 * classificarPerfil (há teste garantindo que as duas não se desencontrem).
 */
function classeCota(cota) {
  const cod = codigoCota(cota);
  if (cod === null) return null;
  if (/^(L2|L10|LB_PPI)$/.test(cod)) return 'renda_ppi';
  if (COTA_RENDA.test(cod)) return 'renda_ep';
  if (/^(L5|L6|L13|L14|LI_[A-Z]+)$/.test(cod)) return 'ep';
  return 'ampla';
}

/**
 * POR ONDE A PESSOA ENTROU — a classe usada para calcular SOBRE O TOTAL.
 *
 * O grupo de inscrição vazio NÃO é um desconhecido só. Descoberto em 15/11/2026:
 *  1. Forma Pará, Processo Seletivo Especial, Processo Seletivo Específico,
 *     Programas Especiais e Promover não passam pela tabela de cotas do SISU:
 *     o campo fica vazio POR DEFINIÇÃO, e a forma de ingresso diz o que é.
 *  2. Em 2019–2022 o SIGAA gravou o grupo SÓ DE QUEM ENTROU POR COTA. Entre os
 *     que têm grupo nesses anos, a ampla concorrência é 0% (de 2023 em diante
 *     ela é ~40%); ~50% de cada ano ficou em branco, em todo curso e campus; e
 *     metade desse branco estudou em escola privada, o que nenhuma cota permite.
 *     O branco de SISU/vestibular 2019–2022 é AMPLA, DEDUZIDA — e vai separada
 *     ("ampla_deduzida") para a tela poder mostrar que é dedução, não leitura.
 *  3. O resto (antes de 2019 ninguém tem grupo gravado) é "sem_registro".
 */
const INGRESSO_SEM_COTA = [
  [/FORMA PAR/i, 'forma_para'],
  [/SELETIVO ESPECIAL/i, 'pse'],
  [/SELETIVO ESPEC[IÍ]FICO|PROGRAMAS ESPECIAIS|PROMOVER/i, 'especifico'],
];
function classeIngresso(reg) {
  const r = reg || {};
  const k = classeCota(r.cota);
  if (k === 'renda_ppi' || k === 'renda_ep') return 'renda';
  if (k === 'ep' || k === 'ampla') return k;
  const forma = String(r.formaIngresso || '');
  for (const [re, classe] of INGRESSO_SEM_COTA) if (re.test(forma)) return classe;
  const ano = Number(String(r.matricula || '').slice(0, 4));
  if (/SISU|VESTIBULAR/i.test(forma) && ano >= 2019 && ano <= 2022) return 'ampla_deduzida';
  return 'sem_registro';
}

function classificarPerfil(reg) {
  const r = reg || {};
  const cod = codigoCota(r.cota);
  const cor = vazioPerfil(r.corRaca) ? null : String(r.corRaca).trim();
  const com = vazioPerfil(r.comunidade) ? null : String(r.comunidade).trim();
  const def = vazioPerfil(r.possuiDeficiencia) ? null : String(r.possuiDeficiencia).trim();

  const vulnerabilidade = cod === null ? null : (COTA_RENDA.test(cod) ? 'sim' : 'nao');

  const indigena = (cor === 'Indígena' || com === 'Indígena') ? 'sim'
    : (cor !== null || com !== null) ? 'nao' : null;

  const quilombola = (com === 'Quilombola' || cod === 'LB_Q') ? 'sim'
    : com !== null ? 'nao' : null;

  const pcd = (def === 'Sim' || (cod !== null && COTA_PCD.test(cod))) ? 'sim'
    : def !== null ? 'nao' : null;

  // Mulheres e pretos e pardos (15/11/2026): os dois grupos do Programa Federal
  // de Ações Afirmativas (Decreto 11.785/2023) que faltavam no cartão — o
  // documento de referência MEC/SNPS "Extensão em Participação Social" (2025)
  // pede a diversidade da participação com esses cinco grupos. Sexo da ficha
  // (não o gênero, que é opcional); "negro" = Preta + Parda, como no IBGE.
  const sexo = vazioPerfil(r.sexo) ? null : String(r.sexo).trim().toUpperCase();
  const mulher = sexo === 'F' ? 'sim' : sexo === 'M' ? 'nao' : null;
  const negro = cor === null ? null : (cor === 'Preta' || cor === 'Parda') ? 'sim' : 'nao';

  return { vulnerabilidade, indigena, quilombola, pcd, mulher, negro };
}

module.exports = { CAMPOS, MENUS, norm, lerPerfil, abrirBusca, buscar, abrirFicha, abrirFichaDoCandidato, lerBaseDiscentes, resolverMatricula, candidatosDeNome, melhorVinculo, umaPessoaSo, nivelDoRegistro, consolidarCandidatos, CAMPOS_PESSOA, classificarPerfil, codigoCota, classeCota, classeIngresso };
