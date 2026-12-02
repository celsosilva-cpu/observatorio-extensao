// Encontrar, nas listas do SIGAA, quem a varredura marcou como "da pós, sem
// curso na ficha" — para que uma pessoa possa abrir a ficha e ver com os
// próprios olhos o que ela traz.
//
// POR QUE ISTO PRECISA EXISTIR
// A varredura guarda só um RESUMO do CPF (64 caracteres, mão única): não há
// como voltar do resumo ao número, e nenhum nome é gravado. Isso é de
// propósito. Mas quando o resultado é "não deu para ler o curso", alguém
// precisa conferir na tela se o campo está mesmo vazio — e para isso precisa
// chegar à pessoa.
//
// O caminho é reler as listas e recalcular o resumo de cada CPF até bater com
// um dos procurados. Nenhuma ficha é aberta aqui: o nome vem da própria lista.
//
// O QUE SAI DAQUI
// Um arquivo em data-privado/ (fora do git) com ação, nome e CPF de alguns
// casos, para conferência humana. Nada vai para o site, para o banco ou para
// o terminal: o terminal diz só QUANTOS foram achados e onde ficaram.
//
//   node scripts/achar-sem-curso.js            (acha até 3)
//   node scripts/achar-sem-curso.js --quantos=1
//   node scripts/achar-sem-curso.js --acoes=200   (desiste depois de 200 listas)

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { coletarParticipantes } = require('../src/historico/participantes/coletor-participantes');
const { hashCpf } = require('../src/historico/participantes/cache-classificacao');
const { normalizarCpf } = require('../src/historico/participantes/normalizar-cpf');
const { semCurso } = require('../src/historico/participantes/repescar-sem-curso');
const { juntarAchados, listasJaLidas, ordemDeBusca, ehSessaoMorta, deveSalvar } = require('../src/historico/participantes/achados-sem-curso');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');

const arg = (nome, padrao) => {
  const achado = process.argv.find((a) => a.startsWith(`--${nome}=`));
  return achado ? achado.split('=')[1] : padrao;
};
const QUANTOS = Number(arg('quantos', '3')) || 3;
const LIMITE_ACOES = Number(arg('acoes', '0')) || Infinity;

const PROGRESSO = path.join(__dirname, '..', 'data-privado', 'externos-na-pos.json');
const SAIDA = path.join(__dirname, '..', 'data-privado', 'sem-curso-para-conferir.json');

const log = (m) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${m}`);

async function principal() {
  const prog = JSON.parse(fs.readFileSync(PROGRESSO, 'utf8'));
  const procurados = new Map();
  for (const [chave, d] of Object.entries(prog.decisoes || {})) {
    if (semCurso(d)) procurados.set(chave, d.programa);
  }
  if (!procurados.size) return log('não há ninguém sem curso: nada a procurar');
  log(`${procurados.size} pessoas sem curso. Procurando as ${Math.min(QUANTOS, procurados.size)} primeiras nas listas.`);

  // Retomada: o que rodadas anteriores já acharam, e as listas que já leram.
  let antes = { achados: [], listasLidas: [] };
  try { antes = { ...antes, ...JSON.parse(fs.readFileSync(SAIDA, 'utf8')) }; } catch (e) { /* primeira rodada */ }
  const jaAchados = antes.achados || [];
  const jaLidas = new Set(antes.listasLidas || []);
  for (const a of jaAchados) {
    const cpf = normalizarCpf(a.cpf);
    if (cpf) procurados.delete(hashCpf(cpf));
  }
  if (jaAchados.length) log(`${jaAchados.length} já achado(s) em rodadas anteriores · ${jaLidas.size} listas já lidas · faltam ${procurados.size}`);

  const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { global: { fetch: fetchResiliente } });
  // PAGINAR. O Supabase devolve no máximo 1.000 linhas por consulta, e são 1.572
  // ações com lista: sem paginar, 572 delas nunca eram olhadas — e os que
  // faltavam podiam estar justamente ali. Descoberto em 02/12/2026, quando o
  // próprio log do script dizia "1000 ações com lista".
  const brutas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supa
      .from('bi_acoes').select('codigo, part_total').gt('part_total', 0).range(de, de + 999);
    if (error) throw new Error(error.message);
    brutas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const acoes = ordemDeBusca(brutas);
  const cursos = acoes.filter((a) => String(a.codigo).startsWith('CR')).length;
  log(`${acoes.length} ações com lista. CURSOS primeiro (${cursos}): aluno especial cursa disciplina, e ali a chance é 5,6x maior.`);

  let sessao = await login();
  const achados = [];
  let lidas = 0;
  const lidasAgora = [];

  // Grava DURANTE a corrida, não só no fim: cinco horas de trabalho não podem
  // depender de o processo chegar vivo ao final.
  const salvar = () => {
    const parciais = juntarAchados(jaAchados, achados);
    fs.writeFileSync(SAIDA, JSON.stringify({
      oQueE: 'Pessoas que a varredura marcou como da pós sem conseguir ler o curso na ficha. '
        + 'Para conferência humana na tela do SIGAA. NÃO vai para o git, para o site nem para o banco.',
      gerado: new Date().toISOString(),
      emAndamento: parciais.length < QUANTOS,
      comoConferir: 'No SIGAA, módulo Stricto Sensu: Discente > Buscar Discente, procurar pelo CPF, '
        + 'abrir a ficha e olhar o campo "Curso".',
      achados: parciais,
      listasLidas: listasJaLidas(antes.listasLidas, lidasAgora),
      faltam: procurados.size - achados.length,
    }, null, 2) + '\n', 'utf8');
  };
  try {
    for (const acao of acoes) {
      if (achados.length + jaAchados.length >= QUANTOS || lidas >= LIMITE_ACOES) break;
      if (jaLidas.has(acao.codigo)) continue;
      lidas++;
      lidasAgora.push(acao.codigo);
      let lista = [];
      try {
        lista = await coletarParticipantes(sessao.page, acao.codigo) || [];
      } catch (e) {
        if (!ehSessaoMorta(e.message)) continue;   // página ruim: segue adiante
        log(`  ↻ o navegador caiu (${String(e.message).split('\n')[0].slice(0, 60)}) — levantando outro`);
        try { await sessao.browser.close(); } catch (e2) { /* já morreu */ }
        sessao = await login();
        continue;
      }
      let achouNestaAcao = false;
      for (const p of lista) {
        const cpf = normalizarCpf(p.cpf);
        if (!cpf) continue;
        const h = hashCpf(cpf);
        if (!procurados.has(h)) continue;
        achados.push({ acao: acao.codigo, nome: p.nome || '(a lista não trouxe o nome)', cpf, motivoGravado: procurados.get(h) });
        achouNestaAcao = true;
        procurados.delete(h);
        if (achados.length >= QUANTOS) break;
      }
      if (deveSalvar(lidas, achouNestaAcao, 25)) {
        salvar();
        log(`${lidas} listas lidas · ${achados.length + jaAchados.length} de ${QUANTOS} achado(s) · gravado`);
      }
    }
  } finally {
    try { await sessao.browser.close(); } catch (e) { /* noop */ }
  }

  const todos = juntarAchados(jaAchados, achados);
  if (!todos.length) {
    log(`nenhum encontrado em ${lidas} listas. Rode de novo para continuar de onde parou.`);
    return;
  }
  fs.writeFileSync(SAIDA, JSON.stringify({
    oQueE: 'Pessoas que a varredura marcou como da pós sem conseguir ler o curso na ficha. '
      + 'Para conferência humana na tela do SIGAA. NÃO vai para o git, para o site nem para o banco.',
    gerado: new Date().toISOString(),
    comoConferir: 'No SIGAA, módulo Stricto Sensu: Discente > Buscar Discente, procurar pelo CPF, '
      + 'abrir a ficha e olhar o campo "Curso".',
    achados: todos,
    listasLidas: listasJaLidas(antes.listasLidas, lidasAgora),
    faltam: procurados.size - achados.length,
  }, null, 2) + '\n', 'utf8');
  log(`${todos.length} achado(s) ao todo (+${achados.length} nesta rodada, ${lidas} listas novas lidas). Em ${path.relative(process.cwd(), SAIDA)}`);
  if (procurados.size - achados.length > 0) log(`ainda faltam ${procurados.size - achados.length}: rode de novo para continuar`);
  log('Os nomes e CPFs ficam SÓ nesse arquivo — não saem no terminal.');
}

principal().catch((e) => { console.error(e.message); process.exit(1); });
