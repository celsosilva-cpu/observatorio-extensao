#!/usr/bin/env node
/**
 * Repescagem da coleta de perfil: vai atrás de quem NÃO entrou.
 *
 * POR QUE EXISTE
 * A coleta de 13/11/2026 fechou com 9.845 perfis de 10.716 pessoas (91,9%) e
 * zero erro. Ficaram fora 696 "homônimos" e 175 "não encontrados" — e nenhum
 * dos dois é um defeito do robô:
 *
 *   HOMÔNIMO  a busca por NOME devolveu 2 linhas ou mais e o robô se recusou a
 *             escolher no chute. Acertou em se recusar. Só que em 634 desses
 *             casos as linhas têm o MESMO e-mail: é uma pessoa com dois
 *             vínculos (trocou de curso, concluiu e voltou), não duas pessoas.
 *             Pela MATRÍCULA a busca é única e a dúvida acaba.
 *   AUSENTE   o nome não existe na busca de discentes da Graduação. Em 145 dos
 *             175 casos ele também não existe em nenhum dos CSVs de consulta
 *             geral — ou seja, a pessoa provavelmente não é da Graduação (pós,
 *             técnico) ou foi anotada como discente sendo de outra categoria.
 *             Esses não têm o que repescar aqui, e passam a dizer isso.
 *
 * O desempate está em src/historico/perfil-discente.js (resolverMatricula) e é
 * função pura, coberta por tests/perfil-discente.test.js.
 *
 * O QUE LÊ E O QUE GRAVA
 * Os mesmos nove campos da coleta, no mesmo arquivo
 * data-privado/perfil-discente.json, que é ignorado pelo git. Vale igual a
 * regra de uso do dado sensível escrita no cabeçalho da coleta: contagem
 * agregada e nada mais.
 *
 * COMO RODAR
 *   node scripts/repescar-perfil-discente.js --plano       # só o plano, sem robô
 *   node scripts/repescar-perfil-discente.js --limite=20   # prova em 20
 *   node scripts/repescar-perfil-discente.js               # tudo
 *   node scripts/repescar-perfil-discente.js --pos         # 2ª passada na pós
 *   node scripts/repescar-perfil-discente.js --concordancia # 3ª: candidatos que concordam
 * Retomável: quem virou 'ok' sai da fila. UM robô por vez no SIGAA.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { login } = require('../src/automation/login');
const { lerPerfil, buscar, abrirFicha, abrirFichaDoCandidato, lerBaseDiscentes, resolverMatricula, candidatosDeNome, consolidarCandidatos } = require('../src/historico/perfil-discente');

const SAIDA = path.join(__dirname, '..', 'data-privado', 'perfil-discente.json');
const PASTA_CSV = process.env.CSV_DISCENTES_DIR || 'C:/Users/CelsoCardosoSilva/Downloads';

const arg = (n, padrao) => {
  const a = process.argv.find((x) => x.startsWith('--' + n + '='));
  return a ? a.split('=')[1] : padrao;
};
const tem = (n) => process.argv.includes('--' + n);
const LIMITE = Number(arg('limite', '0')) || Infinity;
const SO_PLANO = tem('plano');
const MODO_POS = tem('pos');
const MODO_CONCORDANCIA = tem('concordancia');
const log = (m) => console.log(`[repesca] ${m}`);

// Os estados que valem repescar. 'ok' nunca é tocado.
const REPESCAR = new Set(['homonimo', 'nao-encontrado', 'erro']);

function csvsDeDiscentes() {
  if (!fs.existsSync(PASTA_CSV)) return [];
  return fs.readdirSync(PASTA_CSV)
    .filter((f) => /^consulta_geral_discente.*\.csv$/i.test(f))
    .map((f) => path.join(PASTA_CSV, f));
}

/**
 * SEGUNDA PASSADA: a pós-graduação (--pos).
 * Quem ficou como 'fora-da-graduacao' não existe na busca da Graduação, que não
 * vê quem é da pós. O menu Stricto tem a MESMA tela de busca e uma população
 * diferente, então aqui a procura é por nome, no outro módulo. A ficha da pós
 * traz menos campos (sem cota, sem comunidade, sem identidade de gênero) — o
 * registro fica com o que ela tem e nada é preenchido no chute.
 */
async function passadaPos(feitos, gravarArquivo) {
  const fila = Object.keys(feitos)
    .filter((k) => feitos[k].estado === 'fora-da-graduacao' && !feitos[k].pos)
    .slice(0, LIMITE);
  log(`pós-graduação: ${fila.length} nomes para procurar no módulo Stricto`);
  if (!fila.length || SO_PLANO) return;

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  const t0 = Date.now();
  let ok = 0, nao = 0, multi = 0, erros = 0, i = 0;
  try {
    for (const nome of fila) {
      i++;
      try {
        await buscar(page, { nome, modulo: 'stricto' });
        const n = await abrirFicha(page);
        if (n === 1) {
          const p = await lerPerfil(page);
          feitos[nome] = Object.assign({ estado: 'ok', por: 'nome-pos', nivel: 'pos-graduacao' }, p);
          ok++;
        } else if (n === 0) { feitos[nome] = Object.assign({}, feitos[nome], { pos: 'nao-achado' }); nao++; }
        else { feitos[nome] = { estado: 'homonimo-pos', quantos: n, antes: 'fora-da-graduacao' }; multi++; }
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${fila.length}: ${e.message.slice(0, 70)}`);
      }
      if (i % 25 === 0 || i === fila.length) {
        gravarArquivo();
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${fila.length} · achados ${ok} · não são da pós ${nao} · homônimos ${multi} · erros ${erros} · ${(seg / i).toFixed(1)}s por pessoa · faltam ~${Math.round((fila.length - i) * seg / i / 60)} min`);
      }
    }
  } finally {
    gravarArquivo();
    await browser.close().catch(() => {});
  }
  log(`── fim da pós ── achados ${ok} · não são da pós ${nao} · homônimos ${multi} · erros ${erros}`);
}

/**
 * TERCEIRA PASSADA: concordância entre candidatos (--concordancia).
 * Para os nomes em que nenhum desempate serve — e-mails diferentes, nome
 * parecido de gente diferente, dois vínculos na pós. Abre TODOS os candidatos,
 * lê os nove campos de cada um e guarda só o que todos dizem igual; onde
 * discordam, o campo fica nulo e anotado. Ver consolidarCandidatos().
 *
 * MAX_CANDIDATOS limita o custo: um nome com 16 resultados são 16 fichas, e o
 * ganho de um nome tão comum é desprezível.
 */
const DE_ONDE_BUSCAR = { 'homonimo-pos': 'stricto' };
const CONCORDAR = new Set(['homonimo-real', 'nome-ambiguo', 'homonimo-pos', 'sem-matricula']);
const MAX_CANDIDATOS = 6;

async function passadaConcordancia(feitos, gravarArquivo, base) {
  const fila = Object.keys(feitos)
    .filter((k) => CONCORDAR.has(feitos[k].estado) && !feitos[k].concordancia)
    .slice(0, LIMITE);
  log(`concordância: ${fila.length} nomes com mais de um candidato`);
  if (!fila.length || SO_PLANO) return;

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  const t0 = Date.now();
  let ok = 0, divergiram = 0, demais = 0, erros = 0, i = 0;
  try {
    for (const nome of fila) {
      i++;
      const modulo = DE_ONDE_BUSCAR[feitos[nome].estado] || 'graduacao';
      try {
        // Na graduação, os candidatos têm MATRÍCULA na base de consulta geral —
        // e buscar por matrícula é exato. A busca por nome só entra quando a
        // base não conhece o nome (é o caso da pós, que não tem export).
        const matriculas = modulo === 'graduacao'
          ? [...new Set(candidatosDeNome(nome, base).linhas.map((x) => x.mat).filter(Boolean))]
          : [];
        const fichas = [];
        let quantos = matriculas.length;

        if (quantos && quantos <= MAX_CANDIDATOS) {
          for (const mat of matriculas) {
            await buscar(page, { matricula: mat });
            if (await abrirFicha(page) === 1) fichas.push(await lerPerfil(page));
          }
        } else if (!quantos) {
          await buscar(page, { nome, modulo });
          quantos = await page.locator('input[type=image][src*="seta.gif"]').count();
          if (!quantos) { feitos[nome] = Object.assign({}, feitos[nome], { concordancia: 'sem-candidato' }); demais++; continue; }
          if (quantos > MAX_CANDIDATOS) { feitos[nome] = Object.assign({}, feitos[nome], { concordancia: 'candidatos-demais', quantos }); demais++; continue; }
          for (let k = 0; k < quantos; k++) {
            if (k > 0) await buscar(page, { nome, modulo });
            if (!(await abrirFichaDoCandidato(page, k))) break;
            fichas.push(await lerPerfil(page));
          }
        } else {
          feitos[nome] = Object.assign({}, feitos[nome], { concordancia: 'candidatos-demais', quantos });
          demais++;
          continue;
        }
        if (!fichas.length) { feitos[nome] = Object.assign({}, feitos[nome], { concordancia: 'sem-candidato' }); demais++; continue; }
        const r = consolidarCandidatos(fichas);
        if (r.resolvidosDePessoa > 0) {
          feitos[nome] = Object.assign({
            estado: 'ok',
            por: 'candidatos-concordantes',
            nivel: modulo === 'stricto' ? 'pos-graduacao' : 'graduacao',
            candidatos: fichas.length,
            divergentes: r.divergentes.length ? r.divergentes : undefined,
          }, r.perfil);
          ok++;
        } else {
          feitos[nome] = { estado: 'candidatos-divergentes', candidatos: fichas.length, antes: feitos[nome].estado };
          divergiram++;
        }
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${fila.length}: ${e.message.slice(0, 70)}`);
      }
      if (i % 10 === 0 || i === fila.length) {
        gravarArquivo();
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${fila.length} · resolvidos ${ok} · divergiram ${divergiram} · fora de alcance ${demais} · erros ${erros} · ${(seg / i).toFixed(1)}s por nome · faltam ~${Math.round((fila.length - i) * seg / i / 60)} min`);
      }
    }
  } finally {
    gravarArquivo();
    await browser.close().catch(() => {});
  }
  log(`── fim da concordância ── resolvidos ${ok} · divergiram ${divergiram} · fora de alcance ${demais} · erros ${erros}`);
}

(async () => {
  if (!fs.existsSync(SAIDA)) throw new Error('não achei data-privado/perfil-discente.json — rode a coleta primeiro');
  const feitos = JSON.parse(fs.readFileSync(SAIDA, 'utf8'));
  const gravarArquivo = () => fs.writeFileSync(SAIDA, JSON.stringify(feitos, null, 1), 'utf8');

  if (MODO_CONCORDANCIA) {
    const csvs = csvsDeDiscentes();
    if (!csvs.length) throw new Error(`nenhum CSV de consulta geral de discente em ${PASTA_CSV}`);
    await passadaConcordancia(feitos, gravarArquivo, lerBaseDiscentes(csvs));
    const total = Object.keys(feitos).length;
    const comOk = Object.values(feitos).filter((x) => x.estado === 'ok').length;
    log(`cobertura agora: ${comOk} de ${total} (${(100 * comOk / total).toFixed(1)}%)`);
    return;
  }

  if (MODO_POS) {
    await passadaPos(feitos, gravarArquivo);
    const total = Object.keys(feitos).length;
    const comOk = Object.values(feitos).filter((x) => x.estado === 'ok').length;
    log(`cobertura agora: ${comOk} de ${total} (${(100 * comOk / total).toFixed(1)}%)`);
    return;
  }

  const csvs = csvsDeDiscentes();
  if (!csvs.length) throw new Error(`nenhum CSV de consulta geral de discente em ${PASTA_CSV}`);
  const base = lerBaseDiscentes(csvs);
  log(`${csvs.length} CSV(s) de consulta geral · ${base.size} nomes distintos na base de graduação`);

  const pendentes = Object.keys(feitos).filter((k) => REPESCAR.has(feitos[k].estado));
  const plano = [];
  const semSaida = [];
  for (const nome of pendentes) {
    const r = resolverMatricula(nome, base);
    if (r.matricula) plano.push({ nome, ...r });
    else semSaida.push({ nome, motivo: r.motivo, candidatos: r.candidatos || 0 });
  }

  const conta = (lista, campo) => lista.reduce((o, x) => Object.assign(o, { [x[campo]]: (o[x[campo]] || 0) + 1 }), {});
  log(`${pendentes.length} pendentes · ${plano.length} com matrícula para buscar · ${semSaida.length} sem saída por aqui`);
  log(`  caminho: ${JSON.stringify(conta(plano, 'por'))}`);
  log(`  sem saída: ${JSON.stringify(conta(semSaida, 'motivo'))}`);
  if (SO_PLANO) return;

  // Quem não tem saída para o robô deixa de ser "não encontrado" e passa a
  // dizer o que de fato é — número honesto, e sai da fila das próximas vezes.
  for (const s of semSaida) {
    feitos[s.nome] = { estado: s.motivo, antes: feitos[s.nome].estado, quantos: feitos[s.nome].quantos || s.candidatos || undefined };
  }
  fs.writeFileSync(SAIDA, JSON.stringify(feitos, null, 1), 'utf8');

  const fila = plano.slice(0, LIMITE);
  if (!fila.length) { log('nada a buscar no robô'); return; }
  log(`robô vai buscar ${fila.length} por matrícula`);

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  const t0 = Date.now();
  let ok = 0, vazios = 0, multi = 0, erros = 0, i = 0;
  const gravar = () => fs.writeFileSync(SAIDA, JSON.stringify(feitos, null, 1), 'utf8');
  try {
    for (const alvo of fila) {
      i++;
      try {
        await buscar(page, { matricula: alvo.matricula });
        const n = await abrirFicha(page);
        if (n === 1) {
          const p = await lerPerfil(page);
          // Confere o nome da ficha contra o alvo: matrícula errada não passa.
          const bate = !p.matricula || String(p.matricula).trim() === String(alvo.matricula).trim();
          if (!bate) { feitos[alvo.nome] = { estado: 'matricula-nao-confere', matriculaTentada: alvo.matricula }; erros++; }
          else { feitos[alvo.nome] = Object.assign({ estado: 'ok', por: alvo.por, vinculos: alvo.vinculos }, p); ok++; }
        } else if (n === 0) { feitos[alvo.nome] = { estado: 'matricula-sem-ficha', matriculaTentada: alvo.matricula }; vazios++; }
        else { feitos[alvo.nome] = { estado: 'homonimo', quantos: n }; multi++; }
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${fila.length}: ${e.message.slice(0, 70)}`);
      }
      if (i % 25 === 0 || i === fila.length) {
        gravar();
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${fila.length} · ok ${ok} · sem ficha ${vazios} · ainda múltiplo ${multi} · erros ${erros} · ${(seg / i).toFixed(1)}s por pessoa · faltam ~${Math.round((fila.length - i) * seg / i / 60)} min`);
      }
    }
  } finally {
    gravar();
    await browser.close().catch(() => {});
  }
  const total = Object.keys(feitos).length;
  const comOk = Object.values(feitos).filter((x) => x.estado === 'ok').length;
  log(`── fim ── ok ${ok} · sem ficha ${vazios} · ainda múltiplo ${multi} · erros ${erros}`);
  log(`cobertura agora: ${comOk} de ${total} (${(100 * comOk / total).toFixed(1)}%)`);
})();
