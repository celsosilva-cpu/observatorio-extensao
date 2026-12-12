// A LUPA: a segunda das três viagens ao SIGAA de cada ação.
//
// Saiu de detalhamento.js em 01/12/2026, idêntico, para que aquele arquivo
// deixasse de ter mil linhas. Este bloco não depende de nada do resto da
// coleta: só do `page` do Playwright. Quem chama é coletarDetalhesAcao.
//
// O que a lupa dá, e a página de impressão não: carga horária de turma,
// atividade complementar e o público-alvo interno/externo.

const { parsearTurmasCurricularizacao } = require('./parsear-turmas');
const { parsearPlanoCurso, cursoPorCodigoComponente } = require('./parsear-plano-curso');

// Espera estar na listagem de resultados (após busca por código).
// Entra na lupa → tela de detalhes → extrai CH turma, atividade complementar
// e público-alvo interno/externo. A CONTAGEM de participantes NÃO é mais feita
// aqui — passou para extrairContagensMembros() (caminho de Certificação/Membros).
// Abre a lupa quando a listagem tem UMA linha (busca por código).
async function abrirLupaUnica(page, log) {
  const lupa = page.locator('td a:has(img[src*="view.gif"])').first();
  if (!(await lupa.isVisible({ timeout: 5000 }).catch(() => false))) {
    log('  [lupa] Ícone de lupa não encontrado — campos extras ignorados');
    return false;
  }
  const nav = page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .catch(() => null);
  await lupa.click({ timeout: 15000 });
  await nav;
  await page.waitForTimeout(2000);
  return true;
}

// Abre a lupa DA LINHA do código, para a listagem por ano+tipo — onde há uma
// lupa por linha e `.first()` abriria a ação errada.
async function abrirLupaDaLinha(page, codigo, log) {
  const nav = page
    .waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .catch(() => null);
  const achou = await page.evaluate((cod) => {
    const candidatas = [...document.querySelectorAll('tr')].filter((tr) =>
      tr.innerText.includes(cod) && tr.querySelector('img[src*="view.gif"]'));
    const tr = candidatas[candidatas.length - 1];
    if (!tr) return false;
    const link = [...tr.querySelectorAll('a')].find((a) => a.querySelector('img[src*="view.gif"]'));
    if (!link) return false;
    link.click();
    return true;
  }, codigo);
  if (!achou) {
    log('  [lupa] linha da ação não encontrada na listagem — campos extras ignorados');
    return false;
  }
  await nav;
  await page.waitForTimeout(2000);
  return true;
}

async function extrairCamposLupa(page, log, { codigo, porLinha = false } = {}) {
  try {
    const abriu = porLinha
      ? await abrirLupaDaLinha(page, codigo, log)
      : await abrirLupaUnica(page, log);
    if (!abriu) return {};

    log('  [lupa] Tela de detalhes aberta');

    const extras = await page.evaluate(() => {
      const body = document.body?.innerText || '';
      function pegar(re) {
        const m = body.match(re);
        return m ? m[1].trim().toUpperCase() : null;
      }
      function pegarTexto(re) {
        const m = body.match(re);
        return m ? m[1].trim() : null;
      }
      // ODS ativos: ícones cujo src é /ODS/N.png (colorido). O sufixo "_light"
      // marca os cinzas (não selecionados). Captura "N - Título" dos ativos.
      const ods = [];
      document.querySelectorAll('img[src*="/ODS/"]').forEach((img) => {
        const m = (img.getAttribute('src') || '').match(/\/ODS\/(\d+)(_light)?\.png/i);
        if (m && !m[2]) {
          const titulo = (img.getAttribute('title') || '').trim();
          ods.push(titulo ? `${m[1]} - ${titulo}` : m[1]);
        }
      });

      // Municípios de realização: tabela #tbLocaisRealizacao (Estado, Município,
      // Bairro, Espaço Realização). Ignora a linha vazia de placeholder.
      const municipios = [];
      const tblMun = document.querySelector('#tbLocaisRealizacao');
      if (tblMun) {
        tblMun.querySelectorAll('tbody tr').forEach((tr) => {
          const c = Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.trim());
          if (c.length >= 4 && c.some((v) => v)) {
            municipios.push({ estado: c[0], municipio: c[1], bairro: c[2], espaco: c[3] });
          }
        });
      }

      // Seção "Curricularização da Atividade de Extensão" (só existe em ações ACE):
      // captura o texto da menor tabela que contém o título; fallback = body inteiro.
      // O parse das linhas de turma é feito no Node (função pura, testável).
      const tblCurric = Array.from(document.querySelectorAll('table'))
        .find((t) => /Curriculariza[çc][aã]o\s+da\s+Atividade\s+de\s+Extens[aã]o/i.test(t.innerText || ''));
      const curricTexto = tblCurric ? tblCurric.innerText : body;

      return {
        curricTexto,
        cargaHorariaTurma: pegar(
          /A\s+a[cç][aã]o\s+[eé]\s+parte\s+integrante\s+da\s+Carga\s+Hor[aá]ria\s+de\s+turma\s*\(s\)\s*[:\-]\s*(\S+)/i
        ),
        atividadeComplementar: pegar(
          /A\s+a[cç][aã]o\s+[eé]\s+uma\s+Atividade\s+Complementar\s+Curricular\s+Extensionista\s*[:\-]\s*(\S+)/i
        ),
        publicoAlvoInterno: pegarTexto(
          /P[úu]blico\s+Alvo\s+Interno\s*:\s*(.+?)(?:\n|P[úu]blico\s+Alvo\s+Externo)/i
        ),
        publicoAlvoExterno: pegarTexto(
          /P[úu]blico\s+Alvo\s+Externo\s*:\s*(.+?)(?:\n|P[úu]blico\s+Estimado)/i
        ),
        // Específico de CURSO: "Modalidade do Curso: Presencial" (null em evento/produto)
        modalidadeCurso: pegarTexto(
          /Modalidade\s+do\s+Curso\s*:?\s*(.+?)(?:\n|Tipo\s+do\s+Curso|Per[ií]odo\s+do\s+Curso)/i
        ),
        ods: ods.length ? ods : null,
        municipios: municipios.length ? municipios : null,
      };
    });

    // Ponte ACE→curso: parseia as turmas/componentes vinculados (só ACE têm).
    const turmas = parsearTurmasCurricularizacao(extras.curricTexto || '');
    delete extras.curricTexto;
    extras.turmasCurricularizacao = turmas.length ? turmas : null;

    // DRILL turma→curso (Fase A2, curricularização por curso): para cada turma
    // vinculada, abre o "Plano de Curso" (AJAX RichFaces), lê o CÓDIGO do componente
    // (ex.: AGCPP166) e deriva o CURSO pelo prefixo (AGCPP=Agronomia CP, EFCPP=Eng.
    // Florestal CP). Volta com "<< Voltar" para poder abrir a próxima turma.
    // Salvar essas páginas à mão não funciona: a navegação do SIGAA é POST JSF.
    if (turmas.length) {
      try {
        const fs = require('fs');
        const path = require('path');
        const dbgDir = process.env.DATA_PATH || path.join(process.cwd(), 'data');
        if (process.env.DEBUG_TURMA) {
          try {
            if (!fs.existsSync(dbgDir)) fs.mkdirSync(dbgDir, { recursive: true });
            fs.writeFileSync(path.join(dbgDir, 'turma-lupa-debug.html'), await page.content(), 'utf8');
          } catch (e) { /* debug best-effort */ }
        }

        const nLinhas = await page.locator('#tbTurmas tbody tr').count();
        for (let i = 0; i < nLinhas && i < turmas.length; i++) {
          const link = page.locator('#tbTurmas tbody tr').nth(i).locator('a[title*="Plano"]').first();
          if (!(await link.count())) continue;
          await link.click({ timeout: 15000 });
          // Espera CONDICIONAL: aguarda o Plano de Curso renderizar (AJAX) antes de ler.
          await page.waitForFunction(
            () => /Visualiza[çc][ãa]o de Plano de Curso|Dados da Turma/i.test(document.body ? document.body.innerText : ''),
            { timeout: 15000 }
          ).catch(() => {});
          const planoTxt = await page.evaluate(() => (document.body ? document.body.innerText : ''));
          if (process.env.DEBUG_TURMA && i === 0) {
            try { fs.writeFileSync(path.join(dbgDir, 'turma-plano-debug.html'), await page.content(), 'utf8'); } catch (e) { /* best-effort */ }
          }
          const plano = parsearPlanoCurso(planoTxt);
          if (plano) {
            const c = cursoPorCodigoComponente(plano.codigoComponente);
            turmas[i].codigoComponente = plano.codigoComponente;
            turmas[i].chComponente = plano.ch;
            turmas[i].curso = c ? c.curso : null;
            turmas[i].cursoCampus = c ? c.campus : null;
          }
          // "<< Voltar" restaura a lupa; aguarda #tbTurmas reaparecer antes da próxima.
          const voltar = page.locator('input[value*="Voltar"]').first();
          if (await voltar.count()) {
            await voltar.click({ timeout: 15000 }).catch(() => {});
            await page.waitForSelector('#tbTurmas', { timeout: 15000 }).catch(() => {});
          }
        }
        extras.turmasCurricularizacao = turmas;
        log(`  [turma] drill: componentes=[${turmas.map((t) => t.codigoComponente || '?').join(', ')}] | cursos=[${[...new Set(turmas.map((t) => t.curso).filter(Boolean))].join(', ') || 'não mapeado'}]`);
      } catch (e) {
        log(`  [turma] drill falhou: ${e.message}`);
      }
    }

    log(`  [lupa] cargaHorariaTurma=${extras.cargaHorariaTurma} | atividadeComplementar=${extras.atividadeComplementar} | modalidadeCurso=${extras.modalidadeCurso} | publicoAlvoInterno=${extras.publicoAlvoInterno} | publicoAlvoExterno=${extras.publicoAlvoExterno} | ods=${extras.ods ? extras.ods.length : 0} | municipios=${extras.municipios ? extras.municipios.length : 0} | turmas=${turmas.length}`);

    return extras;
  } catch (err) {
    log(`  [lupa] Erro ao extrair campos da lupa: ${err.message}`);
    // Erro não é ausência de informação — mesma regra já aplicada na tela de
    // membros. O sinal sobe para quem grava, que decide se pode sobrescrever
    // o que já está no banco (ver `parcial` em coletarDetalhesAcao).
    return { _lupaFalhou: true };
  }
}

module.exports = { abrirLupaUnica, abrirLupaDaLinha, extrairCamposLupa };
