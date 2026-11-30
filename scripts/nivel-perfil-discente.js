#!/usr/bin/env node
/**
 * Separa a PÓS da GRADUAÇÃO no perfil de discentes — e mostra por que isso
 * importa.
 *
 * O PROBLEMA
 * As duas populações vieram de buscas diferentes do SIGAA (a da Graduação não
 * enxerga quem é da pós, e vice-versa) e as fichas NÃO têm os mesmos campos: a
 * da pós não traz identidade de gênero, grupo de inscrição (cota) nem
 * comunidade/pertencimento, porque a seleção da pós não tem cota. Somar as duas
 * num único total faz toda proporção de cota e de comunidade ser dividida por
 * gente a quem a pergunta nunca foi feita. O número cai, e cai por motivo de
 * cadastro — não porque a realidade mudou.
 *
 * O QUE FAZ
 *   1. Grava o campo `nivel` em cada registro coletado (graduacao | pos-graduacao),
 *      derivado de ONDE a pessoa foi encontrada. Quem não foi achada em nenhum
 *      dos dois módulos não recebe nível: não há palpite.
 *   2. Imprime as contagens SEPARADAS e, em cada campo, o denominador honesto —
 *      quantas pessoas de fato responderam aquilo.
 *
 *   3. Com --exportar, escreve site/observatorio/pos-em-equipes.json: a CONTAGEM
 *      por ano de alunos de pós dentro das equipes executoras de eventos, para o
 *      gerador do painel tirar a pós do indicador de graduação. Esse arquivo não
 *      tem nome de ninguém — só números por ano — e por isso pode ir para o git
 *      e para o site, enquanto o perfil fica em data-privado.
 *
 * COMO RODAR
 *   node scripts/nivel-perfil-discente.js            # só mostra, não grava
 *   node scripts/nivel-perfil-discente.js --gravar   # grava o campo nivel
 *   node scripts/nivel-perfil-discente.js --exportar # + a contagem por ano
 *   node scripts/nivel-perfil-discente.js --servidores # marca quem é do RH
 * Não rode com um robô de coleta em andamento: os dois escrevem no mesmo arquivo.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { nivelDoRegistro, classificarPerfil, classeIngresso } = require('../src/historico/perfil-discente');
const { nomesDiscentesPorAno, nomesDiscentesDeCodigos, lerVigencia, vigenciaCruzaAno } = require('../src/historico/equipe-discentes');

/**
 * QUEM NÃO É DISCENTE NÃO É "NÃO ENCONTRADO" (--servidores).
 * Parte dos nomes que não existem nem na Graduação nem na pós está na base de
 * RH: são docentes e técnicos anotados como "discente" na lista de equipe da
 * ação. Não é que não os achamos — é que eles nunca estiveram onde procuramos.
 * Marcar isso tira gente do balde de falha e põe no balde certo.
 *
 * Lê as mesmas planilhas de gerar-coordenacao.js, mas com a chave de nome do
 * PERFIL (`norm`), não a do painel (`normalizarNome`) — é por isso que a leitura
 * está repetida aqui em vez de reaproveitada: as duas chaves são diferentes de
 * propósito (ver src/historico/equipe-discentes.js).
 */
const BASES_RH = ['relatorio_consulta_servidor_docente.xls', 'relatorio_consulta_servidor_TAE.xls'];

function lerRH() {
  const XLSX = require('xlsx');
  const { norm } = require('../src/historico/perfil-discente');
  const out = new Map();
  for (const arq of BASES_RH) {
    const caminho = path.join(__dirname, '..', 'data-privado', arq);
    if (!fs.existsSync(caminho)) { console.warn(`[aviso] base de RH ausente: data-privado/${arq}`); continue; }
    const wb = XLSX.readFile(caminho);
    const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    let cab = -1;
    for (let i = 0; i < Math.min(20, linhas.length); i++) {
      if (linhas[i] && linhas[i].some((c) => /^nome$/i.test(String(c).trim()))) { cab = i; break; }
    }
    if (cab < 0) { console.warn(`[aviso] coluna NOME não achada em ${arq}`); continue; }
    const iNome = linhas[cab].map((c) => String(c).trim().toUpperCase()).indexOf('NOME');
    for (let i = cab + 1; i < linhas.length; i++) {
      const k = norm(linhas[i][iNome]);
      if (k) out.set(k, /docente/i.test(arq) ? 'Docente' : 'TAE');
    }
  }
  return out;
}

const ARQ = path.join(__dirname, '..', 'data-privado', 'perfil-discente.json');
const SAIDA_POS = path.join(__dirname, '..', 'site', 'observatorio', 'pos-em-equipes.json');
const SAIDA_PERFIL = path.join(__dirname, '..', 'site', 'observatorio', 'perfil-equipes.json');

/**
 * PERFIL DOS DISCENTES DAS EQUIPES, POR ANO — o que alimenta o cartão "Perfil
 * dos membros". Só contagem, e já PROTEGIDA antes de sair desta máquina: o que
 * não está no arquivo o navegador não tem como vazar.
 *
 * A REGRA: quando o grupo identificado de uma régua tem de 1 a 4 pessoas no
 * ano, o número exato não é publicado. A régua sai com "menos de 5" e os outros
 * dois grupos só em percentual INTEIRO — sem as contagens, porque com a base e
 * as duas contagens qualquer um faria a subtração e recuperaria o número
 * escondido. Com a base na casa dos milhares, 1% são dezenas de pessoas: o
 * percentual inteiro não devolve o que foi protegido.
 * Zero não é protegido (não identifica ninguém), e só o grupo IDENTIFICADO é —
 * o atributo sensível é ser indígena, quilombola, PcD ou cotista de renda, não
 * a ausência de resposta.
 *
 * Base: discentes de GRADUAÇÃO distintos nas equipes de eventos do ano, com
 * perfil coletado. A pós fica fora: a ficha dela não tem grupo de inscrição
 * nem comunidade, e somá-la dividiria essas réguas por gente a quem a pergunta
 * nunca foi feita.
 */
const LIMIAR = 5;
const REGUAS = ['vulnerabilidade', 'indigena', 'quilombola', 'pcd', 'mulher', 'negro'];
/* POR ONDE ENTROU, sobre o TOTAL (ver classeIngresso). A mesma regra das
   réguas: classe com 1 a 4 pessoas no ano não sai com número. Se alguma cair
   nisso, nenhuma sai em contagem — todas vão em percentual inteiro do total e a
   pequena vai como null —, senão a soma das outras devolveria a escondida. */
const CLASSES_INGRESSO = ['renda', 'ep', 'ampla', 'ampla_deduzida', 'forma_para', 'pse', 'especifico', 'sem_registro'];
function protegerIngresso(c) {
  const total = CLASSES_INGRESSO.reduce((t, k) => t + c[k], 0);
  const pequena = CLASSES_INGRESSO.some((k) => c[k] >= 1 && c[k] < LIMIAR);
  if (!pequena) return { contagem: c };
  const pct = {};
  CLASSES_INGRESSO.forEach((k) => { pct[k] = c[k] >= 1 && c[k] < LIMIAR ? null : Math.round(100 * c[k] / total); });
  return { protegido: true, pct };
}

function perfilDaPessoa(perfil, chavesPerfil) {
  // Se qualquer grafia do nome foi achada na pós, a pessoa é da pós.
  let grad = null;
  for (const k of chavesPerfil) {
    const r = perfil[k];
    if (!r || r.estado !== 'ok') continue;
    if (r.nivel === 'pos-graduacao') return { pos: true };
    if (r.nivel === 'graduacao' && !grad) grad = r;
  }
  return grad ? { reg: grad } : { semPerfil: true };
}

function protegerRegua(t, base) {
  if (t.sim >= 1 && t.sim < LIMIAR) {
    return { protegido: true, pctNao: Math.round(100 * t.nao / base), pctSem: Math.round(100 * t.sem / base) };
  }
  return { sim: t.sim, nao: t.nao, sem: t.sem };
}

function perfilPorAno(perfil, porAno) {
  const anos = {};
  Object.keys(porAno).sort().forEach((ano) => {
    const t = {}; REGUAS.forEach((r) => { t[r] = { sim: 0, nao: 0, sem: 0 }; });
    const cc = {}; CLASSES_INGRESSO.forEach((k) => { cc[k] = 0; });
    let base = 0, pos = 0, semPerfil = 0;
    porAno[ano].forEach((chavesPerfil) => {
      const p = perfilDaPessoa(perfil, chavesPerfil);
      if (p.pos) { pos++; return; }
      if (p.semPerfil) { semPerfil++; return; }
      base++;
      const c = classificarPerfil(p.reg);
      REGUAS.forEach((r) => { t[r][c[r] === null ? 'sem' : c[r]]++; });
      cc[classeIngresso(p.reg)]++;
    });
    if (!base) return;
    const out = { base, foraDaBase: { pos, semPerfil } };
    REGUAS.forEach((r) => { out[r] = protegerRegua(t[r], base); });
    out.ingresso = protegerIngresso(cc);
    anos[ano] = out;
  });
  return anos;
}

function exportarPerfilEquipes(perfil, porAno, porAnoCursos, prog, proj, serv, prod, todas) {
  const anos = perfilPorAno(perfil, porAno);
  // PROGRAMAS (página Programas, 15/11/2026): por ano de CADASTRO, como as
  // outras modalidades, e — só no ano corrente — também sobre os programas EM
  // EXECUÇÃO (vigência cruza o ano), cadastrados em qualquer ano.
  const porTipo = (x) => x ? {
    anos: perfilPorAno(perfil, x.porAno),
    exec: x.exec ? { [x.exec.ano]: perfilPorAno(perfil, { [x.exec.ano]: x.exec.mapa })[x.exec.ano] || null } : {},
  } : undefined;
  const projetos = porTipo(proj);
  // PRESTAÇÃO DE SERVIÇOS (página própria, 15/11/2026): só por ano do cadastro.
  const servicos = serv ? { anos: perfilPorAno(perfil, serv) } : undefined;
  // PRODUTOS (página própria, 15/11/2026): só por ano do cadastro.
  const produtos = prod ? { anos: perfilPorAno(perfil, prod) } : undefined;
  // TODAS AS MODALIDADES juntas, sem repetir quem está em mais de uma (16/11/2026,
  // página Quem Faz e Para Quem): é a base para falar da extensão como um todo.
  const todasMod = todas ? { anos: perfilPorAno(perfil, todas) } : undefined;
  const programas = prog ? {
    anos: perfilPorAno(perfil, prog.porAno),
    exec: prog.exec ? { [prog.exec.ano]: perfilPorAno(perfil, { [prog.exec.ano]: prog.exec.mapa })[prog.exec.ano] || null } : {},
  } : undefined;
  // Mesma régua e mesma proteção, sobre as equipes de CURSOS (página Cursos,
  // 15/11/2026). Fica numa chave à parte para a página de Eventos não mudar.
  const cursos = porAnoCursos ? { anos: perfilPorAno(perfil, porAnoCursos) } : undefined;

  const saida = {
    oQueE: 'Perfil dos discentes de graduação distintos nas equipes executoras de eventos, por ano. Só contagem: nenhum nome, nenhum dado de pessoa. Grupo identificado com 1 a 4 pessoas no ano não é publicado (sai "protegido", e os outros dois grupos só em percentual inteiro, para a conta não devolver o número).',
    reguas: {
      mulher: 'Sexo registrado na ficha do discente (F). O gênero (cisgênero, transgênero, não binário) é campo opcional e não entra aqui.',
      negro: 'Cor/raça Preta ou Parda, como no IBGE. Sem cor/raça = sem informação.',
      vulnerabilidade: 'Ingressou pela reserva de vagas POR RENDA: L1, L2, L9, L10 (até 1,5 salário mínimo per capita, Lei 12.711/2012) e LB_* (até 1 salário mínimo, Portaria SiSU 2.027/2023). Sem grupo de inscrição = sem informação.',
      indigena: 'Cor/raça "Indígena" OU comunidade "Indígena". A cota PPI não decide.',
      quilombola: 'Comunidade "Quilombola" OU a cota de quilombola (LB_Q). O campo comunidade foi respondido por poucos.',
      pcd: 'Campo "possui deficiência" OU cota de pessoa com deficiência.',
      ingresso: 'Por onde entrou, sobre o total. renda = cota de renda (L1, L2, L9, L10, LB_*); ep = escola pública sem critério de renda; ampla = ampla concorrência gravada; ampla_deduzida = SISU/vestibular de 2019 a 2022 sem grupo gravado — nesses anos o SIGAA só gravou o grupo de quem entrou por cota (entre os gravados, a ampla é 0%; metade do branco veio de escola privada, o que nenhuma cota permite); forma_para, pse, especifico = formas de ingresso sem grupo de cota por definição; sem_registro = o resto, sobretudo quem entrou antes de 2019.',
    },
    fonte: 'data-privado/perfil-discente.json (fora do git), cruzado com acao_pessoa',
    comoRefazer: 'node scripts/nivel-perfil-discente.js --exportar',
    limiar: LIMIAR,
    gerado: new Date().toISOString().slice(0, 10),
    anos,
    cursos,
    programas,
    projetos,
    servicos,
    produtos,
    todas: todasMod,
  };
  fs.writeFileSync(SAIDA_PERFIL, JSON.stringify(saida, null, 1) + '\n', 'utf8');
  console.log('\nperfil dos discentes das equipes, por ano (o que vai para o cartão):');
  Object.keys(anos).forEach((a) => {
    const x = anos[a];
    const f = (r) => (x[r].protegido ? '<5' : x[r].sim);
    console.log(`  ${a}: base ${x.base} · vulner ${f('vulnerabilidade')} · indíg ${f('indigena')} · quilomb ${f('quilombola')} · PcD ${f('pcd')}`);
  });
  console.log(`gravado: ${path.relative(process.cwd(), SAIDA_PERFIL)} (sem nome de ninguém)`);
}
const EXPORTAR = process.argv.includes('--exportar');
const SERVIDORES = process.argv.includes('--servidores');
const GRAVAR = process.argv.includes('--gravar') || EXPORTAR || SERVIDORES;
const CAMPOS = ['sexo', 'genero', 'corRaca', 'cota', 'comunidade', 'possuiDeficiencia'];

const vazio = (v) => v === null || v === undefined || v === '' || v === '-';
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '—');

function topo(registros, campo, quantos) {
  const o = {};
  registros.forEach((r) => { if (!vazio(r[campo])) o[r[campo]] = (o[r[campo]] || 0) + 1; });
  const n = Object.values(o).reduce((s, x) => s + x, 0);
  return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, quantos || 4)
    .map(([k, v]) => `${k.slice(0, 26)} ${pct(v, n)}`).join(' · ') || '(ninguém respondeu)';
}

/**
 * Conta, ano a ano, quantas pessoas da equipe executora de eventos são da pós.
 * Usa a MESMA peneira do painel (src/historico/equipe-discentes.js), senão a
 * correção não casaria com o número que ela corrige. Conta pessoa pela chave do
 * painel: se qualquer grafia daquele nome foi achada na pós, a pessoa é da pós.
 */
// `origem` diz de onde vem o perfil:
//   { perfil }          o arquivo local, já lido (máquina de quem opera);
//   { daTabela: true }  a tabela perfil_discente (servidor, sem o arquivo).
async function exportarPosPorAno(origem) {
  const { createClient } = require('@supabase/supabase-js');
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY);
  const tabela = require('../src/historico/perfil-discente-tabela');
  const tudo = async (tabela, colunas) => {
    const out = []; const passo = 1000;
    for (let de = 0; ; de += passo) {
      const { data, error } = await client.from(tabela).select(colunas).range(de, de + passo - 1);
      if (error) throw new Error(`${tabela}: ${error.message}`);
      out.push(...data);
      if (data.length < passo) break;
    }
    return out;
  };
  const acoes = await tudo('bi_acoes', 'codigo, ano, tipo, situacao');
  const equipe = await tudo('acao_pessoa', 'codigo, nome, lista, categoria, funcao');
  const dataset = acoes.map((a) => ({ cod: a.codigo || '', ano: String(a.ano || ''), tipo: a.tipo || '' }));

  // O PERFIL. Do arquivo, ele já vem indexado pelo nome. Da tabela, vem SEM
  // nome (a chave é o nome embaralhado): a ligação é refeita aqui, em memória,
  // só para os nomes que a lista de equipe já traz.
  let perfil;
  if (origem.daTabela) {
    const linhas = await tabela.linhasDaTabela(client);
    if (!linhas.length) throw new Error('a tabela perfil_discente está vazia (preencha com: node scripts/carregar-perfil-discente.js)');
    perfil = tabela.resolverPerfil(linhas, equipe.map((l) => l.nome), tabela.criarEmbaralhador());
    // CHAVE ERRADA NÃO DÁ ERRO, DÁ SILÊNCIO: com outra CPF_HASH_KEY nenhum nome
    // casa, todo estudante vira "sem perfil" e os cartões sairiam vazios — e
    // seriam publicados assim. A tabela foi montada a partir destes mesmos
    // nomes, então quase todas as linhas TÊM que casar. Se não casam, para.
    const casadas = tabela.linhasCasadas(perfil);
    console.log(`perfil de estudantes: ${casadas} de ${linhas.length} linhas da tabela reconhecidas na lista de equipe`);
    if (casadas < linhas.length * tabela.MINIMO_DE_CASAMENTO) {
      const k = tabela.impressaoDaChave();
      throw new Error(`só ${casadas} de ${linhas.length} linhas do perfil foram reconhecidas. A CPF_HASH_KEY deste servidor (${k.tamanho} caracteres, impressão ${k.impressao}) não é a mesma usada para carregar a tabela. Nada foi gerado.`);
    }
  } else {
    perfil = origem.perfil;
    // Usando o arquivo, confere se a tabela do servidor está em dia — senão o
    // servidor publicaria com um perfil velho sem ninguém notar.
    try {
      const doArquivo = tabela.linhasDoArquivo(perfil, tabela.criarEmbaralhador());
      const daTabela = await tabela.linhasDaTabela(client);
      if (tabela.resumo(doArquivo) !== tabela.resumo(daTabela)) {
        console.warn(`[aviso] a tabela perfil_discente (${daTabela.length} linhas) não bate com o arquivo local (${doArquivo.length}). ` +
          'O servidor publicaria com um perfil diferente do seu. Atualize: node scripts/carregar-perfil-discente.js');
      }
    } catch (e) {
      console.warn(`[aviso] não foi possível conferir a tabela perfil_discente contra o arquivo: ${e.message}`);
    }
  }

  const porAno = nomesDiscentesPorAno(equipe, dataset);
  const porAnoCursos = nomesDiscentesPorAno(equipe, dataset, 'CURSO');
  // Programas: só os que aconteceram (concluído ou em execução — a mesma regra
  // do gerador do painel), por cadastro; e os EM EXECUÇÃO no ano corrente.
  const valida = (sit) => !sit || /^(CONCLU[IÍ]DA|EM EXECU[CÇ][AÃ]O)$/i.test(String(sit).trim());
  const progValidos = acoes.filter((a) => a.tipo === 'PROGRAMA' && valida(a.situacao));
  const porAnoProgramas = nomesDiscentesPorAno(equipe, dataset.filter((d) => progValidos.some((p) => p.codigo === d.cod)), 'PROGRAMA');
  const periodos = await tudo('acoes_historicas', 'codigo, tipo, periodo:detalhes->>periodoRealizacao');
  const anoAtual = String(new Date().getFullYear());
  const vigDe = {}; periodos.forEach((r) => { vigDe[r.codigo] = lerVigencia(r.periodo); });
  const emExecucao = new Set(progValidos.filter((p) => vigenciaCruzaAno(vigDe[p.codigo], anoAtual)).map((p) => p.codigo));
  const mapaExec = nomesDiscentesDeCodigos(equipe, emExecucao);
  // O mesmo para PROJETOS (página Projetos, 15/11/2026).
  const projValidos = acoes.filter((a) => a.tipo === 'PROJETO' && valida(a.situacao));
  const codProj = new Set(projValidos.map((p) => p.codigo));
  const porAnoProjetos = nomesDiscentesPorAno(equipe, dataset.filter((d) => codProj.has(d.cod)), 'PROJETO');
  const projExec = new Set(projValidos.filter((p) => vigenciaCruzaAno(vigDe[p.codigo], anoAtual)).map((p) => p.codigo));
  const mapaExecProj = nomesDiscentesDeCodigos(equipe, projExec);
  // E para PRESTAÇÃO DE SERVIÇOS (15/11/2026), só por ano do cadastro.
  const codServ = new Set(acoes.filter((a) => a.tipo === 'PRESTAÇÃO DE SERVIÇOS' && valida(a.situacao)).map((p) => p.codigo));
  const porAnoServicos = nomesDiscentesPorAno(equipe, dataset.filter((d) => codServ.has(d.cod)), 'PRESTAÇÃO DE SERVIÇOS');
  const codProd = new Set(acoes.filter((a) => a.tipo === 'PRODUTO' && valida(a.situacao)).map((p) => p.codigo));
  const porAnoProdutos = nomesDiscentesPorAno(equipe, dataset.filter((d) => codProd.has(d.cod)), 'PRODUTO');
  // todas as modalidades de AÇÃO juntas (produto fica de fora: não é ação)
  const MODS = ['EVENTO', 'CURSO', 'PROJETO', 'PROGRAMA', 'PRESTAÇÃO DE SERVIÇOS'];
  const codAcao = new Set(acoes.filter((a) => MODS.includes(a.tipo) && valida(a.situacao)).map((p) => p.codigo));
  const porAnoTodas = {};
  MODS.forEach((t) => {
    const m = nomesDiscentesPorAno(equipe, dataset.filter((d) => codAcao.has(d.cod)), t);
    Object.entries(m).forEach(([ano, mapa]) => { porAnoTodas[ano] = porAnoTodas[ano] || new Map(); mapa.forEach((v, k) => { const j = porAnoTodas[ano].get(k); porAnoTodas[ano].set(k, j ? new Set([...j, ...v]) : v); }); });
  });
  const ehPos = (chaves) => [...chaves].some((k) => perfil[k] && perfil[k].nivel === 'pos-graduacao');
  const contar = (mapa) => {
    const pos = {}, total = {};
    Object.keys(mapa).sort().forEach((ano) => {
      let n = 0;
      mapa[ano].forEach((chavesPerfil) => { if (ehPos(chavesPerfil)) n++; });
      pos[ano] = n;
      total[ano] = mapa[ano].size;
    });
    return { pos, total };
  };
  const ev = contar(porAno), cu = contar(porAnoCursos), pg = contar(porAnoProgramas);
  const pgExec = contar({ [anoAtual]: mapaExec });
  const pj = contar(porAnoProjetos), pjExec = contar({ [anoAtual]: mapaExecProj });
  const ps = contar(porAnoServicos);
  const contagem = ev.pos;
  const totalPorAno = ev.total;

  const conta = (f) => Object.values(perfil).filter(f).length;
  const saida = {
    oQueE: 'Alunos de PÓS-GRADUAÇÃO dentro das equipes executoras de eventos, contados por ano. Serve para tirar a pós do indicador "estudantes de graduação envolvidos em extensão", cujo denominador é só a população de graduação. Contagem apenas: nenhum nome, nenhum dado de pessoa.',
    fonte: 'data-privado/perfil-discente.json (fora do git), cruzado com acao_pessoa',
    comoRefazer: 'node scripts/nivel-perfil-discente.js --exportar',
    gerado: new Date().toISOString().slice(0, 10),
    pessoas: {
      comPerfil: conta((r) => r.estado === 'ok'),
      graduacao: conta((r) => r.nivel === 'graduacao'),
      posGraduacao: conta((r) => r.nivel === 'pos-graduacao'),
      semPerfil: conta((r) => r.estado !== 'ok'),
    },
    emEquipesDeEventos: contagem,
    totalEmEquipesDeEventos: totalPorAno,
    emEquipesDeCursos: cu.pos,
    totalEmEquipesDeCursos: cu.total,
    emEquipesDeProgramas: pg.pos,
    totalEmEquipesDeProgramas: pg.total,
    // só o ano corrente: programas em execução (vigência cruza o ano)
    emProgramasEmExecucao: pgExec.pos,
    totalEmProgramasEmExecucao: pgExec.total,
    emEquipesDeProjetos: pj.pos,
    totalEmEquipesDeProjetos: pj.total,
    emProjetosEmExecucao: pjExec.pos,
    totalEmProjetosEmExecucao: pjExec.total,
    emEquipesDeServicos: ps.pos,
    totalEmEquipesDeServicos: ps.total,
  };
  fs.writeFileSync(SAIDA_POS, JSON.stringify(saida, null, 1) + '\n', 'utf8');
  exportarPerfilEquipes(perfil, porAno, porAnoCursos, { porAno: porAnoProgramas, exec: { ano: anoAtual, mapa: mapaExec } }, { porAno: porAnoProjetos, exec: { ano: anoAtual, mapa: mapaExecProj } }, porAnoServicos, porAnoProdutos, porAnoTodas);
  console.log(`projetos: ${projExec.size} em execução em ${anoAtual} · ${mapaExecProj.size} discentes distintos nas equipes`);
  console.log(`programas: ${emExecucao.size} em execução em ${anoAtual} · ${mapaExec.size} discentes distintos nas equipes`);
  console.log('\npós em equipes de eventos, por ano (o que sai do indicador):');
  Object.keys(contagem).forEach((a) => console.log(`  ${a}: ${contagem[a]} de ${totalPorAno[a]} pessoas`));
  console.log(`gravado: ${path.relative(process.cwd(), SAIDA_POS)} (sem nome de ninguém)`);
}

// SEM O ARQUIVO (no servidor) só existe um caminho: --exportar, lendo a tabela
// perfil_discente. PERFIL_FONTE=tabela força esse caminho mesmo com o arquivo
// presente — serve para conferir que as duas fontes dão o mesmo resultado.
const FONTE = process.env.PERFIL_FONTE;
const USAR_TABELA = FONTE === 'tabela' || (FONTE !== 'arquivo' && !fs.existsSync(ARQ));

if (USAR_TABELA) {
  if (!EXPORTAR) {
    console.error('Sem data-privado/perfil-discente.json, este script só faz --exportar (lendo a tabela perfil_discente).');
    process.exit(1);
  }
  console.log('perfil de estudantes: lido da tabela perfil_discente');
  exportarPosPorAno({ daTabela: true }).catch((e) => { console.error('erro ao exportar:', e.message); process.exit(1); });
} else {
  aPartirDoArquivo();
}

function aPartirDoArquivo() {
const d = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const nomes = Object.keys(d);

let marcados = 0;
for (const n of nomes) {
  const nivel = nivelDoRegistro(d[n]);
  if (nivel && d[n].nivel !== nivel) { d[n].nivel = nivel; marcados++; }
}

let servidores = 0;
if (SERVIDORES) {
  const rh = lerRH();
  console.log(`base de RH: ${rh.size} servidores`);
  for (const n of nomes) {
    if (d[n].estado === 'ok' || d[n].estado === 'servidor') continue;
    const v = rh.get(n);
    if (!v) continue;
    d[n] = { estado: 'servidor', vinculo: v, antes: d[n].estado };
    servidores++;
  }
  console.log(`${servidores} nomes que não eram discente: estão na base de RH (anotados como discente na equipe da ação)`);
}

const porNivel = { graduacao: [], 'pos-graduacao': [] };
const semNivel = [];
for (const n of nomes) {
  const nivel = nivelDoRegistro(d[n]);
  if (nivel && porNivel[nivel]) porNivel[nivel].push(d[n]);
  else semNivel.push(d[n]);
}

console.log(`\n${nomes.length} pessoas nas equipes das ações`);
console.log(`  graduação      ${String(porNivel.graduacao.length).padStart(6)}  (${pct(porNivel.graduacao.length, nomes.length)})`);
console.log(`  pós-graduação  ${String(porNivel['pos-graduacao'].length).padStart(6)}  (${pct(porNivel['pos-graduacao'].length, nomes.length)})`);
console.log(`  sem perfil     ${String(semNivel.length).padStart(6)}  (${pct(semNivel.length, nomes.length)})`);

const estados = {};
semNivel.forEach((r) => { estados[r.estado] = (estados[r.estado] || 0) + 1; });
console.log('  o que são as sem perfil:', JSON.stringify(estados));

for (const [nivel, lista] of Object.entries(porNivel)) {
  if (!lista.length) continue;
  console.log(`\n── ${nivel.toUpperCase()} · ${lista.length} pessoas ──`);
  for (const campo of CAMPOS) {
    const responderam = lista.filter((r) => !vazio(r[campo])).length;
    console.log(`  ${campo.padEnd(18)} respondido por ${String(responderam).padStart(5)} (${pct(responderam, lista.length).padStart(6)})  ${topo(lista, campo)}`);
  }
}

console.log('\nLEMBRETE: toda proporção acima é sobre QUEM RESPONDEU aquele campo,');
console.log('nunca sobre o total — e cota e comunidade não existem na ficha da pós.');

if (GRAVAR) {
  fs.writeFileSync(ARQ, JSON.stringify(d, null, 1), 'utf8');
  console.log(`\ngravado: ${marcados} registros ganharam o campo nivel`);
} else {
  console.log(`\n(nada gravado — ${marcados} registros ganhariam o campo nivel com --gravar)`);
}

if (EXPORTAR) {
  exportarPosPorAno({ perfil: d }).catch((e) => { console.error('erro ao exportar:', e.message); process.exit(1); });
}
}
