// Transforma a varredura da pós (arquivo privado) em CONTAGENS que podem ir
// para o site.
//
// A varredura lê, ação por ação, as listas de participantes marcados "Externo"
// e pergunta ao módulo Stricto do SIGAA se aquela pessoa é aluna da pós da
// UFRA. O resultado mora em data-privado/externos-na-pos.json, com uma linha
// por PESSOA (chave = resumo do CPF, nunca o CPF) e o programa dela.
//
// Daqui sai um arquivo com SÓ NÚMEROS — nenhum resumo de CPF, nenhum nome —
// e por isso versionado e servido junto da página, como pos-em-equipes.json.
//
// Por que o programa pode ser publicado: é um dado institucional ("quantos
// alunos do PPGAGRO apareceram em extensão"), não um atributo da pessoa. Por
// isso não leva o piso de 5 que protege cor/raça e deficiência no perfil.
//
//   node scripts/exportar-pos-na-extensao.js
//
// O universo da varredura (quantas listas existem para conferir) vem do banco.
// Sem banco, o arquivo sai mesmo assim, com o universo em null — e a página
// diz "cobertura desconhecida" em vez de inventar uma.

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const { partesDoCurso, nivelDoTexto } = require('../src/historico/linha-busca-discente');
const { siglaPeloNome } = require('../src/historico/participantes/aluno-especial');
const { semCurso } = require('../src/historico/participantes/repescar-sem-curso');

// partesDoCurso devolve 'MESTRADO'/'DOUTORADO'; a página escreve por extenso.
const NIVEL_ESCRITO = { MESTRADO: 'Mestrado', DOUTORADO: 'Doutorado' };

const ENTRADA = path.join(__dirname, '..', 'data-privado', 'externos-na-pos.json');
const BACKUP = path.join(__dirname, '..', 'data-privado', 'externos-na-pos.backup.json');
const SAIDA = path.join(__dirname, '..', 'site', 'observatorio', 'pos-na-extensao.json');

// QUANTAS LISTAS JÁ FORAM CONFERIDAS, de verdade.
//
// `acoesFeitas` conta a passada ATUAL, e a varredura pode recomeçar do zero —
// foi o que aconteceu em 02/12/2026: o arquivo mostrava 377 de 1.052 enquanto
// o backup provava que as 1.052 já tinham sido conferidas horas antes. A
// página então dizia que faltava um terço quando faltava zero.
//
// As DECISÕES são cumulativas: a nova passada começa com todas as de antes. Se
// o backup não tem ninguém que o atual não tenha, o conhecimento de hoje
// inclui o daquela passada, e a cobertura é a MAIOR já alcançada. Se tiver
// alguém a mais, não dá para somar — aí vale só a passada atual, e o aviso sai
// no terminal.
function coberturaReal(atual, backup) {
  const agora = (atual.acoesFeitas || []).length;
  if (!backup) return { conferidas: agora, passadaAtual: agora };
  const perdidos = Object.keys(backup.decisoes || {}).filter((k) => !(atual.decisoes || {})[k]);
  if (perdidos.length) {
    console.warn(`  ! o backup tem ${perdidos.length} pessoas que o arquivo atual não tem: cobertura só da passada atual`);
    return { conferidas: agora, passadaAtual: agora };
  }
  const antes = (backup.acoesFeitas || []).length;
  return { conferidas: Math.max(agora, antes), passadaAtual: agora };
}

// O UNIVERSO DEPENDE DO ESCOPO COM QUE A VARREDURA RODOU.
//
// Sem `--todas`, ela percorre só as listas que declaram externo (1.052 em
// 02/12/2026). Com `--todas`, percorre toda lista que exista (1.572). O
// arquivo de progresso não diz qual foi — então o número de ações já feitas é
// que denuncia: passou do menor, foi no escopo largo.
//
// Isso importa porque a página divide um pelo outro. Em 02/12 a corrida larga
// estava em 1.056 e o denominador usado era 1.052: a tela dizia "completa" com
// um terço do caminho por andar.
async function universosDeListas() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return null;
  try {
    const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
    const conta = async (f) => {
      const { count, error } = await f(supa.from('bi_acoes').select('codigo', { count: 'exact', head: true }));
      if (error) throw new Error(error.message);
      return count;
    };
    const comExterno = await conta((q) => q.gt('part_total', 0).gt('part_externo', 0));
    const comLista = await conta((q) => q.gt('part_total', 0));
    return { comExterno, comLista };
  } catch (e) {
    console.warn(`  ! não deu para medir o universo no banco (${e.message}) — cobertura sai em branco`);
    return null;
  }
}

// Qual dos dois vale para esta varredura: o menor que ainda comporte o que já
// foi lido. Quem leu mais do que o escopo estreito permite estava no largo.
function universoDe(conferidas, universos) {
  if (!universos) return { universo: null, escopo: null };
  if (universos.comExterno != null && conferidas <= universos.comExterno) {
    return { universo: universos.comExterno, escopo: 'listas com externo declarado' };
  }
  return { universo: universos.comLista, escopo: 'todas as listas de participantes' };
}

function agregar(varredura) {
  const decisoes = varredura.decisoes || {};
  const pessoas = Object.values(decisoes);
  const daPos = pessoas.filter((p) => p && p.pos === true);

  const porNivel = { Mestrado: 0, Doutorado: 0, semInformacao: 0 };
  const porSigla = new Map();
  const porCampus = new Map();

  // DUAS PASSADAS, e a divisão NÃO é "especial ou não": é ter sigla ou não.
  //
  // O texto por extenso ("MESTRADO - PROGRAMA DE PÓS-GRADUAÇÃO EM AGRONOMIA")
  // chega por duas portas — da linha de busca, no aluno especial, e da própria
  // ficha, quando ela não traz sigla. Tratar só a primeira deixava a segunda
  // cair fora da lista de programas: a pessoa era contada no nível e sumia dos
  // programas. Hoje não há ninguém nesse caso, mas a armadilha estava armada.
  //
  // Quem tem sigla entra agora; quem não tem espera a segunda passada, que
  // casa o nome com as siglas já conhecidas.
  const semSigla = [];
  for (const pessoa of daPos) {
    // Quem está SEM CURSO também chega sem sigla, mas não é um programa: o
    // texto é a frase que o robô grava entre parênteses quando não conseguiu
    // ler. Deixá-lo passar criaria um "programa" chamado "(a ficha não trouxe
    // o curso)" e zeraria semPrograma, escondendo a lacuna em vez de mostrá-la.
    if (semCurso(pessoa)) { porNivel.semInformacao += 1; continue; }
    const p = partesDoCurso(pessoa.programa) || { nivel: null, nome: null, sigla: null, campus: null };
    if (!p.sigla) { semSigla.push({ pessoa, p }); continue; }
    const nivel = NIVEL_ESCRITO[p.nivel] || null;
    if (nivel) porNivel[nivel] += 1; else porNivel.semInformacao += 1;

    if (p.sigla) {
      const atual = porSigla.get(p.sigla)
        || { sigla: p.sigla, nome: p.nome, campus: p.campus, n: 0, nomes: new Set(), Mestrado: 0, Doutorado: 0, semNivel: 0 };
      atual.n += 1;
      // o mesmo PPG costuma ter mestrado E doutorado: guardar os dois, para a
      // página poder dizer de onde vem cada pessoa em vez de só somar
      if (nivel) atual[nivel] += 1; else atual.semNivel += 1;
      if (p.nome) atual.nomes.add(p.nome);
      // o campus da sigla é estável; se divergir, fica o primeiro visto
      if (!atual.campus && p.campus) atual.campus = p.campus;
      porSigla.set(p.sigla, atual);
    }
    const campus = p.campus || null;
    if (campus) porCampus.set(campus, (porCampus.get(campus) || 0) + 1);
  }

  // Agora quem veio sem sigla. Vai para o MESMO programa de quem veio com ela
  // quando o nome casa; senão, vira um programa com o nome por extenso. Nunca
  // ganha campus: o texto por extenso não diz qual é, e chutar "Belém" porque
  // é o mais comum seria afirmar o que ninguém disse.
  const jaConhecidos = [...porSigla.values()].map((x) => ({ sigla: x.sigla, nome: [...x.nomes][0] || x.nome }));
  for (const { pessoa, p } of semSigla) {
    const nivel = NIVEL_ESCRITO[p.nivel] || null;
    if (nivel) porNivel[nivel] += 1; else porNivel.semInformacao += 1;
    p.nivel = nivel;

    const sigla = siglaPeloNome(pessoa.programa, jaConhecidos) || p.nome;
    if (!sigla) continue;
    const atual = porSigla.get(sigla)
      || { sigla, nome: p.nome, campus: null, n: 0, nomes: new Set(), Mestrado: 0, Doutorado: 0, semNivel: 0 };
    atual.n += 1;
    if (p.nivel) atual[p.nivel] += 1; else atual.semNivel += 1;
    if (p.nome) atual.nomes.add(p.nome);
    porSigla.set(sigla, atual);
  }

  const programas = [...porSigla.values()]
    .map((x) => ({
      sigla: x.sigla,
      // o nome mais curto entre as grafias: é o que cabe na tela, e as outras
      // variam só no "NA/DA Amazônia"
      nome: [...x.nomes].sort((a, b) => a.length - b.length)[0] || null,
      grafias: x.nomes.size,
      campus: x.campus,
      pessoas: x.n,
      mestrado: x.Mestrado,
      doutorado: x.Doutorado,
      semNivel: x.semNivel,
    }))
    .sort((a, b) => b.pessoas - a.pessoas || a.sigla.localeCompare(b.sigla));

  const campi = [...porCampus.entries()]
    .map(([campus, pessoas]) => ({ campus, pessoas }))
    .sort((a, b) => b.pessoas - a.pessoas || a.campus.localeCompare(b.campus));

  // quantas das pessoas da pós ficaram sem programa na ficha
  const semPrograma = daPos.length - programas.reduce((s, p) => s + p.pessoas, 0);

  return {
    pessoas: { analisadas: pessoas.length, daPos: daPos.length, semPrograma, especiais: daPos.filter((x) => x.especial).length },
    porNivel,
    programas,
    campi,
  };
}

async function principal() {
  const varredura = JSON.parse(fs.readFileSync(ENTRADA, 'utf8'));
  let backup = null;
  try { backup = JSON.parse(fs.readFileSync(BACKUP, 'utf8')); } catch (e) { /* sem backup, sem problema */ }
  const dados = agregar(varredura);
  const { conferidas, passadaAtual } = coberturaReal(varredura, backup);
  const falhas = Object.keys(varredura.falhas || {}).length;
  const universos = await universosDeListas();
  const { universo, escopo } = universoDe(conferidas, universos);

  const saida = {
    oQueE: 'Participantes marcados "Externo" nas listas do SIGAA que são, na verdade, alunos da pós-graduação da UFRA. '
      + 'Contagem de PESSOAS distintas, de todos os anos juntos: a varredura não guarda o ano de cada lista. '
      + 'Nenhum nome, nenhum CPF — só números.',
    fonte: 'data-privado/externos-na-pos.json (fora do git), produzido por scripts/varrer-externos-pos.js',
    comoRefazer: 'node scripts/varrer-externos-pos.js && node scripts/exportar-pos-na-extensao.js',
    gerado: new Date().toISOString().slice(0, 10),
    cobertura: {
      listasConferidas: conferidas,
      listasNoEscopo: universo,
      falhas,
      completa: universo != null && conferidas >= universo,
      escopo,
      // quando uma nova passada está em curso, dizer isso em vez de parecer
      // que a varredura nunca terminou
      passadaEmCurso: passadaAtual < conferidas ? passadaAtual : null,
    },
    ...dados,
  };

  fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2) + '\n', 'utf8');
  console.log(`Escrito: ${path.relative(process.cwd(), SAIDA)}`);
  console.log(`  ${dados.pessoas.daPos} da pós em ${dados.pessoas.analisadas} analisadas`);
  console.log(`  mestrado ${dados.porNivel.Mestrado} · doutorado ${dados.porNivel.Doutorado} · sem informação ${dados.porNivel.semInformacao}`);
  console.log(`  ${dados.programas.length} programas · ${dados.campi.length} campi`);
  console.log(`  cobertura: ${conferidas}${universo ? ' de ' + universo : ''} listas${falhas ? ` · ${falhas} falhas` : ''}`
    + (escopo ? ` (${escopo})` : '')
    + (passadaAtual < conferidas ? ` · nova passada em curso: ${passadaAtual}` : ''));
}

if (require.main === module) {
  principal().catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { agregar };
