#!/usr/bin/env node
/**
 * De que PROGRAMA são as pessoas da pós que aparecem nas equipes — e quantas
 * são de mestrado e quantas de doutorado.
 *
 * POR QUE EXISTE
 * A coleta de perfil já identificou 90 pessoas de pós-graduação nas equipes das
 * ações: buscou cada nome nos dois módulos do SIGAA e guardou o nível. Mas o
 * nível guardado é só "pos-graduacao" — a ficha da pós não traz o curso. Para
 * dizer "são N do PPGAD, M de doutorado" falta ler a LINHA da busca, que traz.
 *
 * Isto NÃO é amostra: percorre as pessoas que já sabemos serem da pós. Por isso
 * o resultado é a distribuição real desse conjunto, não uma estimativa.
 *
 * O QUE SAI DAQUI
 * CONTAGEM por programa e por nível. Nenhum nome, nenhuma matrícula: a regra do
 * que pode sair da linha está em src/historico/linha-busca-discente.js, com
 * teste próprio. Programa é vínculo acadêmico, e sai agregado.
 *
 * NÃO ESCREVE NADA. É medição; não toca em perfil-discente.json nem no Supabase.
 *
 * COMO RODAR
 *   node scripts/sondar-programas-pos.js             # todas as da pós
 *   node scripts/sondar-programas-pos.js --limite=20 # prova em 20
 *
 * UM ROBÔ POR VEZ no SIGAA (a trava é tomada pelo login).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { login } = require('../src/automation/login');
const { buscar, abrirFicha, abrirFichaDoCandidato } = require('../src/historico/perfil-discente');
const { lerCursoDaFicha, nivelDoTexto } = require('../src/historico/linha-busca-discente');

const ARQ = path.join(__dirname, '..', 'data-privado', 'perfil-discente.json');
const arg = (n, padrao) => {
  const a = process.argv.find((x) => x.startsWith('--' + n + '='));
  return a ? a.split('=')[1] : padrao;
};
const LIMITE = Number(arg('limite', '0')) || Infinity;
const log = (m) => console.log(`[programas] ${m}`);

// ── --rotulos=N: olhar antes de supor ───────────────────────────────────────
// Eu supus duas vezes onde estava o programa e errei duas vezes: primeiro
// achando que a linha de resultado tinha coluna de curso (não tem — o cabeçalho
// é Matrícula | Aluno | Nome Social | Status), depois que a ficha teria.
// Este modo abre a ficha e imprime SÓ OS RÓTULOS dos campos, para descobrir
// como o SIGAA chama o programa sem olhar valor de ninguém.
//
// Por que só o que termina em dois-pontos: na ficha do SIGAA o rótulo carrega o
// ":" e o valor não. É a regra mais simples que separa nome-de-campo de
// conteúdo — e, se ela falhar, o modo não devolve nada em vez de devolver dado.
const ROTULOS = Number(arg('rotulos', '0')) || 0;

// ── --concordantes: os nomes com 2 ou 3 vínculos na pós ─────────────────────
// 26 das 90 pessoas da pós foram identificadas por CONCORDÂNCIA: o nome devolve
// 2 ou 3 linhas, e a coleta guardou só os campos em que todos os vínculos
// concordam. Matrícula não é um deles — cada vínculo tem a sua —, então essas 26
// ficaram sem matrícula, e não por descuido: guardar uma seria escolher um
// vínculo no sorteio.
//
// Para o PROGRAMA, porém, a dúvida pode não existir: se os dois vínculos
// apontam o mesmo curso, o curso está resolvido sem escolher nada. Este modo
// abre a ficha de CADA candidato (abrirFichaDoCandidato, que já existia para a
// passada de concordância) e compara.
//
// Quando os cursos divergem, o modo NÃO escolhe: conta como divergente e guarda
// o par. Divergência aqui costuma ser a mesma pessoa que fez mestrado e depois
// doutorado — mas "costuma" não é medida, e dois homônimos reais produziriam o
// mesmo sinal.
const CONCORDANTES = process.argv.includes('--concordantes');

const lerRotulosDaFicha = (page) => page.evaluate(() => {
  const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const fora = new Set();
  for (const c of document.querySelectorAll('td, th')) {
    const t = limpa(c.innerText);
    if (!t || t.length > 40 || !t.endsWith(':')) continue;
    if (/\d/.test(t)) continue;             // rótulo não tem número
    fora.add(t);
  }
  return [...fora];
});

(async () => {
  if (!fs.existsSync(ARQ)) throw new Error('data-privado/perfil-discente.json não existe nesta máquina.');
  const perfil = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
  const todasDaPos = Object.keys(perfil).filter((n) => perfil[n] && perfil[n].nivel === 'pos-graduacao');
  const daPos = CONCORDANTES
    ? todasDaPos.filter((n) => perfil[n].por === 'candidatos-concordantes')
    : todasDaPos;
  log(`${todasDaPos.length} pessoas da pós no arquivo de perfil`
    + (CONCORDANTES ? ` · ${daPos.length} delas com 2 ou 3 vínculos (nome repetido)` : ''));
  const fila = daPos.slice(0, LIMITE);
  if (!fila.length) throw new Error('nenhuma pessoa da pós para conferir');
  log(`conferindo ${fila.length} no módulo Stricto…`);

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  // Modo exploratório: abre a ficha de poucas pessoas e lista os nomes dos
  // campos. Sai antes de contar qualquer coisa.
  if (ROTULOS) {
    const vistos = new Set();
    for (const nome of daPos.slice(0, ROTULOS)) {
      await buscar(page, { nome, modulo: 'stricto' });
      const n = await abrirFicha(page);
      if (n !== 1) { log(`  (pulando: a busca devolveu ${n} linhas)`); continue; }
      (await lerRotulosDaFicha(page)).forEach((r) => vistos.add(r));
    }
    await browser.close().catch(() => {});
    console.log('');
    console.log('── RÓTULOS DA FICHA DA PÓS ──');
    [...vistos].sort().forEach((r) => console.log('  ' + r));
    console.log('');
    console.log('Só nomes de campo: nenhum valor foi lido.');
    return;
  }

  // ── modo concordantes ────────────────────────────────────────────────────
  if (CONCORDANTES) {
    const porPrograma = {};
    const porNivel = { MESTRADO: 0, DOUTORADO: 0, '(o curso não diz o nível)': 0 };
    const pares = {};
    let resolvidos = 0, divergem = 0, semCurso = 0, erros = 0, i = 0;
    const t = Date.now();
    try {
      for (const nome of daPos) {
        i++;
        try {
          await buscar(page, { nome, modulo: 'stricto' });
          const quantos = await page.evaluate(() => document.querySelectorAll('input[type=image][src*="seta.gif"]').length);
          const cursos = [];
          for (let k = 0; k < quantos; k++) {
            if (k > 0) await buscar(page, { nome, modulo: 'stricto' });   // a ficha substituiu a lista
            if (await abrirFichaDoCandidato(page, k) !== 1) continue;
            const c = await lerCursoDaFicha(page);
            if (c) cursos.push(c);
          }
          const distintos = [...new Set(cursos)];
          if (!distintos.length) { semCurso++; continue; }
          if (distintos.length === 1) {
            // Todos os vínculos no mesmo curso: resolvido sem escolher nada.
            porPrograma[distintos[0]] = (porPrograma[distintos[0]] || 0) + 1;
            porNivel[nivelDoTexto(distintos[0]) || '(o curso não diz o nível)']++;
            resolvidos++;
          } else {
            const par = distintos.slice().sort().join('  +  ');
            pares[par] = (pares[par] || 0) + 1;
            divergem++;
          }
        } catch (e) {
          erros++;
          log(`  erro em ${i}/${daPos.length}: ${e.message.split('\n')[0].slice(0, 70)}`);
        }
        if (i % 10 === 0 || i === daPos.length) {
          log(`${i}/${daPos.length} · resolvidos ${resolvidos} · divergem ${divergem} · sem curso ${semCurso} · erros ${erros} · ${((Date.now() - t) / 1000 / i).toFixed(1)}s cada`);
        }
      }
    } finally {
      await browser.close().catch(() => {});
    }
    console.log('');
    console.log('── OS NOMES COM 2 OU 3 VÍNCULOS NA PÓS ──');
    console.log(`De ${daPos.length}: ${resolvidos} resolvidos (os vínculos apontam o MESMO curso), ${divergem} divergem, ${semCurso} sem o campo Curso, ${erros} com erro`);
    if (resolvidos) {
      console.log('');
      console.log('Resolvidos, por nível:');
      Object.entries(porNivel).filter(([, v]) => v).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
      console.log('Resolvidos, por programa:');
      Object.entries(porPrograma).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${String(v).padStart(3)}× ${k}`));
    }
    if (divergem) {
      console.log('');
      console.log('Divergentes — dois cursos para o mesmo nome. Pode ser a mesma pessoa');
      console.log('com dois vínculos (mestrado e depois doutorado) ou dois homônimos:');
      Object.entries(pares).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${String(v).padStart(3)}× ${k}`));
    }
    console.log('');
    console.log('Contagem agregada: nenhum nome e nenhuma matrícula saem desta sonda.');
    return;
  }

  const porPrograma = {};
  const porNivel = { MESTRADO: 0, DOUTORADO: 0, '(o curso não diz o nível)': 0 };
  let lidos = 0, semLinha = 0, semCurso = 0, homonimos = 0, erros = 0, i = 0;
  const t0 = Date.now();
  try {
    for (const nome of fila) {
      i++;
      try {
        await buscar(page, { nome, modulo: 'stricto' });
        // Mais de uma linha para o mesmo nome: não há como saber qual é a
        // pessoa, e `abrirFicha` se recusa a escolher no chute. Conta à parte.
        const n = await abrirFicha(page);
        if (n === 0) { semLinha++; continue; }
        if (n !== 1) { homonimos++; continue; }

        const curso = await lerCursoDaFicha(page);
        if (!curso) { semCurso++; continue; }
        porPrograma[curso] = (porPrograma[curso] || 0) + 1;
        porNivel[nivelDoTexto(curso) || '(o curso não diz o nível)']++;
        lidos++;
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${fila.length}: ${e.message.split('\n')[0].slice(0, 70)}`);
      }
      if (i % 20 === 0 || i === fila.length) {
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${fila.length} · lidos ${lidos} · homônimos ${homonimos} · não achados ${semLinha} · sem curso ${semCurso} · erros ${erros} · ${(seg / i).toFixed(1)}s cada`);
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  console.log('');
  console.log('── A PÓS NAS EQUIPES DE EXTENSÃO ──');
  console.log(`Conferidas: ${lidos} de ${fila.length} (${homonimos} com nome repetido na pós, ${semLinha} não achados pelo nome, ${semCurso} sem o campo Curso, ${erros} com erro)`);
  console.log('');
  console.log('Por nível:');
  Object.entries(porNivel).filter(([, v]) => v).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log('');
  console.log('Por programa:');
  Object.entries(porPrograma).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${String(v).padStart(3)}× ${k}`));
  console.log('');
  console.log('Contagem agregada: nenhum nome e nenhuma matrícula saem desta sonda.');
  console.log('Fica de fora a especialização (lato sensu), que é um terceiro módulo do SIGAA.');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
