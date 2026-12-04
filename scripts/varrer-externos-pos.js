#!/usr/bin/env node
/**
 * VARREDURA COMPLETA: quais pessoas marcadas "Externo" são, na verdade, alunos
 * da pós-graduação da própria UFRA.
 *
 * POR QUE EXISTE
 * A classificação de participantes decide por eliminação — não é docente na
 * planilha do RH, não é técnico, não é aluno NA BUSCA CONSULTADA → é Externo —
 * e a busca consultada era só a da Graduação, que não vê a pós. A amostra
 * sorteada de 01/12/2026 mediu 3 em 100 (IC95% de 0,6% a 8,5%), o que projeta
 * entre 62 e 844 pessoas nos 9.906 externos. O intervalo é largo demais para
 * corrigir número publicado: esta varredura troca a estimativa pela contagem.
 *
 * NÃO ESCREVE NO BANCO. Grava só o seu próprio arquivo de progresso. Corrigir
 * pessoa_categoria e as contagens por ação é decisão à parte, para ser tomada
 * com a lista completa na mão — e não no meio de uma varredura de 11 horas.
 *
 * ── RETOMÁVEL, E POR QUE ISSO NÃO É LUXO ───────────────────────────────────
 * São ~11 h de robô. Sem retomada, uma queda na hora 7 joga fora 7 horas. O
 * progresso é gravado a cada AÇÃO, e uma nova execução pula as ações já feitas.
 *
 * E O CPF NUNCA É GRAVADO. Seria o caminho fácil para retomar no meio de uma
 * ação, mas o projeto inteiro é construído para não ter CPF em claro em lugar
 * nenhum, e não vou abrir essa exceção por conveniência de robô. Por isso a
 * unidade de retomada é a AÇÃO: relê-se a lista (de onde o CPF vem, e para onde
 * ele volta na memória) e decide-se quem ainda não foi decidido. O que fica no
 * arquivo é hash → decisão.
 *
 * ── A SESSÃO MORRE, E ISSO FOI MEDIDO ──────────────────────────────────────
 * A classificação renova a sessão a cada 60 consultas de CPF porque, numa ação
 * com 125 participantes, a taxa de descarte subia de ~1% para ~20% (medido em
 * 19/08/2026). A amostra de 100 desta sonda não viu isso, mas 100 não é 9.906:
 * aqui a renovação preventiva está ligada por padrão.
 *
 * COMO RODAR
 *   node scripts/varrer-externos-pos.js --acoes=3    # prova, três ações
 *   node scripts/varrer-externos-pos.js              # tudo (horas; rode de fundo)
 *   node scripts/varrer-externos-pos.js --relatorio  # só lê o progresso e resume
 *   node scripts/varrer-externos-pos.js --todas      # inclui ações sem externo declarado
 *
 * UM ROBÔ POR VEZ no SIGAA (a trava é tomada pelo login).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');
const { coletarParticipantes } = require('../src/historico/participantes/coletor-participantes');
const { ehDiscentePorCpf } = require('../src/historico/participantes/consultor-discente');
const { normalizarCpf } = require('../src/historico/participantes/normalizar-cpf');
const { hashCpf, hashCpfLegado } = require('../src/historico/participantes/cache-classificacao');
const { carregarCacheSupabase } = require('../src/historico/participantes/cache-supabase');
const { abrirFicha, abrirFichaDoCandidato } = require('../src/historico/perfil-discente');
const { lerCursoDaFicha, lerFormaDeIngressoDaFicha, lerLinhaDaBusca, nivelDoTexto, partesDoCurso } = require('../src/historico/linha-busca-discente');

const PROGRESSO = path.join(__dirname, '..', 'data-privado', 'externos-na-pos.json');

const arg = (n, padrao) => {
  const a = process.argv.find((x) => x.startsWith('--' + n + '='));
  return a ? a.split('=')[1] : padrao;
};
const tem = (n) => process.argv.includes('--' + n);
const LIMITE_ACOES = Number(arg('acoes', '0')) || Infinity;
const TODAS = tem('todas');
// --codigos=EV001-2025,CR002-2024 : relê SÓ estas ações.
// Nasceu de um caso concreto (01/12/2026): uma classificação rodada em paralelo
// pôs 1.336 pessoas novas em "Externo" DEPOIS que o robô já tinha lido as listas
// delas — e o robô carrega as categorias uma vez, no início, então elas eram
// invisíveis para ele. Reler tudo custaria 5 h; reler as 36 ações que o banco
// aponta como classificadas naquele dia custa minutos.
const CODIGOS = (arg('codigos', '') || '').split(/[\s,;]+/).map((c) => c.toUpperCase()).filter(Boolean);
// --repescar : pergunta DE NOVO por quem ficou sem o curso na ficha.
// A decisão "é da pós, mas a ficha não trouxe o curso" é uma resposta pela
// metade: diz que a pessoa existe e não diz de onde ela é. O robô nunca
// repergunta — quem tem decisão é pulado —, então esses casos ficam parados
// para sempre. Em 02/12/2026 eram 21 de 230 (9,1%), todos anteriores ao
// conserto que ensinou o robô a ler VÁRIOS vínculos do mesmo CPF: é provável
// que boa parte deles se resolva só por perguntar outra vez.
const REPESCAR = ['1', 'true', 'sim'].includes(String(arg('repescar', '')).toLowerCase()) || process.argv.includes('--repescar');
const { devePerguntar, deveLerAcao, marcarFeita, motivoSemCurso } = require('../src/historico/participantes/repescar-sem-curso');
const { programaEntreParenteses, ehAlunoEspecial, siglaPeloNome } = require('../src/historico/participantes/aluno-especial');
const SO_RELATORIO = tem('relatorio');
const POR_SESSAO = Number(process.env.CONSULTAS_POR_SESSAO || 60);

const log = (m) => console.log(`[varredura] ${m}`);

function lerProgresso() {
  try {
    const p = JSON.parse(fs.readFileSync(PROGRESSO, 'utf8'));
    return { acoesFeitas: p.acoesFeitas || [], decisoes: p.decisoes || {}, falhas: p.falhas || {} };
  } catch (e) {
    return { acoesFeitas: [], decisoes: {}, falhas: {} };
  }
}

function gravarProgresso(p) {
  fs.writeFileSync(PROGRESSO, JSON.stringify({
    oQueE: 'Varredura dos participantes marcados "Externo" no módulo Stricto do SIGAA. '
      + 'Chave = resumo do CPF (nunca o CPF). Valor = se a pessoa é da pós e, se for, o programa. '
      + 'Arquivo de PROGRESSO: pode ser apagado para refazer tudo. Não vai para o git nem para o Supabase.',
    gerado: new Date().toISOString(),
    acoesFeitas: p.acoesFeitas,
    falhas: p.falhas,
    decisoes: p.decisoes,
  }, null, 1), 'utf8');
}

function resumir(decisoes) {
  const vals = Object.values(decisoes);
  const naPos = vals.filter((d) => d && d.pos);
  // O campo "Curso" traz nível, programa, sigla e campus numa string só. Somar
  // por sigla junta o mestrado e o doutorado do mesmo PPG, que é a pergunta de
  // quem vai conversar com a Propesp; somar por campus mostra onde isto acontece.
  const porPrograma = {};
  const porCampus = {};
  const porNivel = { MESTRADO: 0, DOUTORADO: 0, '(o curso não diz o nível)': 0 };
  // O SIGAA escreve o Curso de dois jeitos: um traz a sigla ("MESTRADO EM
  // AGRONOMIA/PPGAGRO - BELEM") e o outro nao ("MESTRADO - PROGRAMA DE
  // POS-GRADUACAO EM AGRONOMIA", visto em 04/12/2026 nas acoes novas). Sem
  // resolver, o mesmo PPGAGRO saía em duas linhas do relatorio. Primeiro
  // junto os programas que JA vieram com sigla; depois, se o nome bater com
  // um deles, uso a sigla dele — nunca a mais parecida, que seria palpite.
  const conhecidos = [];
  naPos.forEach((d) => {
    const q = partesDoCurso(d.programa || '') || {};
    if (q.sigla && q.nome && !conhecidos.some((c) => c.sigla === q.sigla)) conhecidos.push({ nome: q.nome, sigla: q.sigla });
  });
  naPos.forEach((d) => {
    const bruto = d.programa || '(programa não lido)';
    const p = partesDoCurso(bruto) || {};
    if (!p.sigla && p.nome) p.sigla = siglaPeloNome(p.nome, conhecidos);
    // Agrupa pela SIGLA, não pelo nome. O SIGAA escreve o mesmo programa de
    // jeitos diferentes conforme o nível — PPGSPAA é "SAÚDE E PRODUÇÃO ANIMAL
    // NA AMAZÔNIA" no mestrado e "DA AMAZÔNIA" no doutorado —, e agrupar pelo
    // nome partia um programa em dois (19 + 17 em vez de 36, visto em
    // 01/12/2026). A sigla é o identificador estável; os nomes vistos saem ao
    // lado, porque esconder a variação seria esconder que ela existe.
    const chave = p.sigla || bruto;
    porPrograma[chave] = porPrograma[chave] || { n: 0, nomes: new Set() };
    porPrograma[chave].n += 1;
    if (p.nome) porPrograma[chave].nomes.add(p.nome);
    porCampus[p.campus || '(campus não dito)'] = (porCampus[p.campus || '(campus não dito)'] || 0) + 1;
    porNivel[p.nivel || nivelDoTexto(bruto) || '(o curso não diz o nível)']++;
  });
  const doisVinculos = naPos.filter((d) => Array.isArray(d.vinculos) && d.vinculos.length > 1).length;
  return { conferidos: vals.length, naPos: naPos.length, doisVinculos, porPrograma, porCampus, porNivel };
}

function imprimirRelatorio(prog, totalAcoes) {
  const r = resumir(prog.decisoes);
  const taxa = r.conferidos ? (100 * r.naPos / r.conferidos) : 0;
  console.log('');
  console.log('── EXTERNOS QUE SÃO DA PÓS ──');
  const parq = Object.values(prog.falhas || {}).filter((n) => n >= 3).length;
  console.log(`Ações lidas: ${prog.acoesFeitas.length}${totalAcoes ? ' de ' + totalAcoes : ''}`
    + (parq ? ` · ${parq} sem leitura após 3 tentativas (pendência, não resultado)` : ''));
  console.log(`Pessoas conferidas: ${r.conferidos} · na pós: ${r.naPos} (${taxa.toFixed(1)}%)`
    + (r.doisVinculos ? ` · ${r.doisVinculos} com dois vínculos na pós (contados uma vez, pelo mais adiantado)` : ''));
  if (r.naPos) {
    console.log('');
    console.log('Por nível:');
    Object.entries(r.porNivel).filter(([, v]) => v).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
    console.log('Por programa (mestrado e doutorado do mesmo PPG somados):');
    Object.entries(r.porPrograma).sort((a, b) => b[1].n - a[1].n).forEach(([k, v]) => {
      const nomes = [...v.nomes].filter((n) => n !== k);
      console.log(`  ${String(v.n).padStart(4)}× ${k}${nomes.length ? ' — ' + nomes.join(' / ') : ''}`);
    });
    console.log('Por campus:');
    Object.entries(r.porCampus).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${String(v).padStart(4)}× ${k}`));
  }
  console.log('');
  console.log('Contagem agregada. Nenhum nome, nenhum CPF e nenhuma matrícula saem daqui.');
  console.log(`Progresso em ${PROGRESSO} (fora do git). Nada foi alterado no banco.`);
}

(async () => {
  const prog = lerProgresso();
  if (SO_RELATORIO) { imprimirRelatorio(prog); return; }

  const supa = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY,
    { global: { fetch: fetchResiliente } });
  // A LISTA DE CATEGORIAS ENVELHECE DENTRO DA PRÓPRIA CORRIDA (01/12/2026).
  // Carregada uma vez só, ela não enxerga quem foi classificado DEPOIS — e numa
  // corrida de 10 h isso aconteceu: outra classificação pôs 1.336 pessoas em
  // "Externo" no meio, e o robô passou ao lado delas lendo as listas em que
  // estavam. Recarregar de tempos em tempos faz a corrida se auto-corrigir.
  let cache = await carregarCacheSupabase(supa);
  let lidoEm = Date.now();
  const VALIDADE_CACHE = 30 * 60 * 1000;
  const quantosExternos = Object.values(cache).filter((v) => v === 'Externo').length;
  log(`${Object.keys(cache).length} pessoas classificadas · ${quantosExternos} marcadas Externo`);

  // As duas formas de chave convivem na tabela: até 17/08/2026 a categoria era
  // guardada sob SHA-256 puro, depois passou a HMAC, e a conversão é preguiçosa.
  // Procurar só numa delas faz a varredura achar quase ninguém (foi o erro de
  // 01/12/2026, que custou uma corrida inteira).
  const categoriaDe = (cpf) => cache[hashCpf(cpf)] || cache[hashCpfLegado(cpf)] || null;

  let de = 0, acoes = [];
  for (;;) {
    const { data, error } = await supa.from('bi_acoes').select('codigo, part_total, part_externo').range(de, de + 999);
    if (error) throw new Error('bi_acoes: ' + error.message);
    acoes = acoes.concat(data || []);
    if (!data || data.length < 1000) break;
    de += 1000;
  }
  const alvo = CODIGOS.length
    ? acoes.filter((a) => CODIGOS.includes(String(a.codigo).toUpperCase()))
    : acoes.filter((a) => a.part_total > 0 && (TODAS || a.part_externo > 0));
  const feitas = new Set(prog.acoesFeitas);
  const TENTATIVAS = 3;
  const parqueadas = new Set(Object.entries(prog.falhas).filter(([, n]) => n >= TENTATIVAS).map(([c]) => c));
  const fila = alvo.filter((a) => deveLerAcao(feitas.has(a.codigo), REPESCAR) && !parqueadas.has(a.codigo)).slice(0, LIMITE_ACOES);
  log(`${alvo.length} ações ${CODIGOS.length ? 'pedidas por código' : 'com lista' + (TODAS ? '' : ' e externo declarado')} · ${feitas.size} já feitas`
    + `${parqueadas.size ? ` · ${parqueadas.size} parqueadas após ${TENTATIVAS} falhas` : ''} · ${fila.length} nesta rodada`);
  if (!fila.length) { imprimirRelatorio(prog, alvo.length); return; }

  let sessao = await login();
  if (!sessao.page) throw new Error('login não devolveu página');
  // CLICAR em "Ciente", nao remover o aviso. Remover vale so para a pagina
  // aberta; na navegacao seguinte o aviso volta e INTERCEPTA o clique do menu,
  // estourando 30 s por acao. Foi o que fez duas das tres acoes da prova
  // falharem em 01/12/2026. O clique registra o consentimento e vale para a
  // sessao - e o que scripts/classificar-participantes.js ja fazia.
  const aceitarCookies = async (p) => {
    const btn = p.locator('#sigaa-cookie-consent button');
    if (await btn.count().catch(() => 0)) {
      await btn.first().click({ timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(600);
    }
  };
  await aceitarCookies(sessao.page);

  // Renovação preventiva: a sessão degrada ao longo de centenas de consultas.
  const renovar = async (motivo) => {
    log(`  ↻ renovando a sessão (${motivo})`);
    try { await sessao.browser.close(); } catch (e) { /* noop */ }
    sessao = await login();
    await aceitarCookies(sessao.page);
  };

  const t0 = Date.now();
  let consultasNaSessao = 0, conferidos = 0, achados = 0, erros = 0, listasFalhas = 0, a = 0;
  try {
    for (const acao of fila) {
      a++;
      // Antes de cada ação, a lista de categorias ainda é recente?
      if (Date.now() - lidoEm > VALIDADE_CACHE) {
        try {
          const antes = Object.values(cache).filter((v) => v === 'Externo').length;
          cache = await carregarCacheSupabase(supa);
          lidoEm = Date.now();
          const depois = Object.values(cache).filter((v) => v === 'Externo').length;
          log(`  ↻ lista de categorias recarregada: ${antes} → ${depois} marcados Externo`);
        } catch (e) {
          log(`  (segui com a lista anterior: ${e.message.split('\n')[0].slice(0, 50)})`);
        }
      }
      let lista;
      try {
        lista = await coletarParticipantes(sessao.page, acao.codigo);
      } catch (e) {
        // Não marca como feita: a próxima rodada tenta de novo. Mas conta as
        // tentativas — uma ação que falha sempre não pode custar 30 s a cada
        // rodada para sempre. Depois de 3 vezes ela fica parqueada e aparece no
        // relatório como PENDÊNCIA, que é o lugar honesto para ela.
        listasFalhas++;
        prog.falhas[acao.codigo] = (prog.falhas[acao.codigo] || 0) + 1;
        gravarProgresso(prog);
        log(`  ${acao.codigo}: não deu para ler a lista, ${prog.falhas[acao.codigo]}ª vez (${e.message.split('\n')[0].slice(0, 60)})`);
        continue;
      }

      // Só quem está marcado Externo e ainda não foi decidido.
      const pendentes = new Map();
      for (const p of lista) {
        const cpf = normalizarCpf(p.cpf);
        if (!cpf) continue;
        if (categoriaDe(cpf) !== 'Externo') continue;
        const h = hashCpf(cpf);
        if (!devePerguntar(prog.decisoes[h], REPESCAR)) continue;
        if (!pendentes.has(h)) pendentes.set(h, cpf);
      }

      for (const [h, cpf] of pendentes) {
        if (consultasNaSessao >= POR_SESSAO) { await renovar(`preventivo após ${consultasNaSessao} consultas`); consultasNaSessao = 0; }
        try {
          consultasNaSessao++;
          const naPos = await ehDiscentePorCpf(sessao.page, cpf, { modulo: 'stricto' });
          if (!naPos) { prog.decisoes[h] = { pos: false }; conferidos++; continue; }
          // Achou: a tela está na linha de resultado. O programa está na FICHA,
          // campo "Curso" — não existe coluna de curso na busca da pós.
          //
          // DUAS LINHAS PARA UM CPF NÃO SÃO DUAS PESSOAS (corrigido em
          // 01/12/2026, com a varredura em 40%). Na busca por NOME, duas linhas
          // podem ser homônimos, e por isso `abrirFicha` se recusa a escolher.
          // Por CPF não: o CPF é único, então n linhas são n VÍNCULOS da mesma
          // pessoa — quase sempre o mestrado e depois o doutorado. Devolver
          // "nome repetido" aqui deixava 28% dos achados sem programa por uma
          // cautela que, nesta busca, não protege de nada.
          // ALUNO ESPECIAL (achado em 02/12/2026): quem é matriculado numa
          // DISCIPLINA da pós, não no programa, tem o campo "Curso" da ficha em
          // branco — e o programa aparece na LINHA DE BUSCA, entre parênteses
          // depois do nome. A linha está na tela agora, antes de abrir a ficha.
          const linhaDaBusca = await lerLinhaDaBusca(sessao.page).catch(() => null);
          const programaDaBusca = programaEntreParenteses(linhaDaBusca);

          let programa = null;
          let vinculos = null;
          let especial = false;
          const n = await abrirFicha(sessao.page).catch(() => 0);
          if (n === 1) {
            programa = await lerCursoDaFicha(sessao.page).catch(() => null);
          } else if (n > 1) {
            const cursos = [];
            for (let k = 0; k < n; k++) {
              // k=0 não precisa voltar: `abrirFicha` devolve n sem clicar em
              // nada quando n != 1, então a lista ainda está na tela.
              if (k > 0) await ehDiscentePorCpf(sessao.page, cpf, { modulo: 'stricto' }).catch(() => null);
              if (await abrirFichaDoCandidato(sessao.page, k).catch(() => 0) !== 1) continue;
              const c = await lerCursoDaFicha(sessao.page).catch(() => null);
              if (c) cursos.push(c);
            }
            vinculos = [...new Set(cursos)];
            // A pessoa conta UMA vez. Entre dois vínculos vale o mais adiantado
            // (o doutorado), que é onde ela está hoje; somar os dois inflaria o
            // total além do número de pessoas achadas.
            programa = vinculos.find((c) => nivelDoTexto(c) === 'DOUTORADO') || vinculos[0] || null;
          }
          // Sem curso na ficha: a forma de ingresso diz se é aluno especial, e
          // aí o programa do parêntese vale. Deixar isso como "sem informação"
          // seria descartar um dado que o SIGAA tem, só em outro lugar.
          if (!programa && n === 1) {
            const forma = await lerFormaDeIngressoDaFicha(sessao.page).catch(() => null);
            especial = ehAlunoEspecial(forma);
            if (especial && programaDaBusca) programa = programaDaBusca;
          }

          prog.decisoes[h] = { pos: true, programa: programa || motivoSemCurso(n, programa) };
          if (especial) prog.decisoes[h].especial = true;
          // Quando a resposta sai pela metade, guardar ONDE a pessoa foi vista.
          // Sem isso, reencontrá-la depois custa reler as listas — foi o que
          // aconteceu com as 22 de 02/12/2026: o robô passou por todas elas e
          // não deixou rastro de onde. É um código de ação, nada de pessoal.
          if (!programa) prog.decisoes[h].vistoEm = acao.codigo;
          if (vinculos && vinculos.length > 1) prog.decisoes[h].vinculos = vinculos;
          conferidos++; achados++;
        } catch (e) {
          erros++;
          if (/vinculos\.jsf|Comportamento Inesperado/i.test(e.message)) { await renovar('sessão caída'); consultasNaSessao = 0; }
        }
      }

      marcarFeita(prog.acoesFeitas, acao.codigo);
      gravarProgresso(prog);
      const seg = (Date.now() - t0) / 1000;
      const faltam = fila.length - a;
      log(`${a}/${fila.length} ${acao.codigo}: ${pendentes.size} conferidos agora · total ${conferidos} · na pós ${achados} · erros ${erros}`
        + ` · ${(seg / 60).toFixed(0)} min corridos${faltam ? ` · faltam ~${Math.round(faltam * seg / a / 60)} min` : ''}`);
    }
  } finally {
    gravarProgresso(prog);
    try { await sessao.browser.close(); } catch (e) { /* noop */ }
  }

  if (listasFalhas) log(`${listasFalhas} ação(ões) ficaram sem leitura e NÃO foram marcadas como feitas — rode de novo para pegá-las`);
  imprimirRelatorio(prog, alvo.length);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
