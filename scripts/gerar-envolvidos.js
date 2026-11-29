#!/usr/bin/env node
/**
 * Gera site/observatorio/envolvidos.json — quantas PESSOAS DISTINTAS de cada
 * vínculo estiveram na extensão em cada ano, contando a equipe das ações e
 * não só quem coordena.
 *
 * É o que tira os indicadores PA8 e PA9 do IBEU da condição de PISO. A fórmula
 * fala de "docentes/técnicos ENVOLVIDOS"; até aqui só sabíamos quem coordenava,
 * porque era o único nome que a base guardava.
 *
 * ENTRADAS (todas locais ou do banco, nenhuma planilha vai para o site):
 *   acao_pessoa ............................ lista nominal da equipe (Supabase)
 *   site/observatorio/dados.json ........... ano e tipo de cada ação
 *   data-privado/relatorio_consulta_servidor_docente.xls
 *   data-privado/relatorio_consulta_servidor_TAE.xls ... registro funcional
 *
 * SAÍDA: só contagens. NENHUM nome de pessoa, com a mesma trava do
 * gerar-coordenacao.js — se um nome do RH aparecer no agregado, aborta.
 *
 * SEXO (desde 11/11/2026): para cada pessoa distinta do ano, o bloco `genero`
 * separa o que foi MEDIDO (nome casou com o registro funcional, sexo declarado)
 * do que foi ESTIMADO pelo prenome contra o Censo 2010. Os dois nunca se
 * misturam sem rótulo, e quem não se encaixa em nenhum dos dois aparece como
 * não classificado — nunca é redistribuído nem somem do total.
 *
 * DUAS MEDIDAS, de propósito:
 *   · `verificado` — a pessoa casou com o registro funcional da UFRA pelo nome.
 *     É o numerador que combina com o denominador (o quadro permanente).
 *   · `declarado`  — o rótulo que o SIGAA deu à pessoa naquela ação. Serve de
 *     referência: quando os dois divergem muito, é sinal de cadastro frouxo.
 *
 * Uso: node scripts/gerar-envolvidos.js
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { normalizarNome } = require('../src/historico/coordenacao');
const { carregarBaseRH } = require('../src/historico/base-rh');
const { estimarSexo, PISO } = require('../src/historico/genero-prenome');

const RAIZ = path.join(__dirname, '..');
const ENTRADA = path.join(RAIZ, 'site', 'observatorio', 'dados.json');
const SAIDA = path.join(RAIZ, 'site', 'observatorio', 'envolvidos.json');
const MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// O PA8 do IBEU recorta programas e projetos. O PA9 não recorta modalidade.
const TIPOS_PP = ['PROGRAMA', 'PROJETO'];

async function lerTudo(query, passo = 1000) {
  const fora = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await query.range(de, de + passo - 1);
    if (error) throw new Error(error.message);
    fora.push(...data);
    if (data.length < passo) break;
  }
  return fora;
}

function vazio() {
  return {
    acoesComLista: 0, acoesComListaPP: 0, pessoas: 0,
    verificado: { docentes: 0, taes: 0, docentesEmPP: 0, taesEmPP: 0 },
    declarado: { docentes: 0, taes: 0, docentesEmPP: 0, taesEmPP: 0 },
    genero: null,
  };
}

// As quatro categorias que o SIGAA usa na lista de equipe. Ficam explícitas
// para a página poder mostrar as quatro mesmo quando uma delas der zero.
const CATEGORIAS = ['discente', 'docente', 'servidor', 'externo'];

function zeroSexo() {
  return { F: 0, M: 0, naoClassificado: 0 };
}

async function gerar() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar no .env');
  const client = createClient(url, chave);

  const dados = JSON.parse(fs.readFileSync(ENTRADA, 'utf8'));
  const anoDe = {}, tipoDe = {};
  dados.acoes.forEach((a) => { anoDe[a.codigo || a.cod] = a.ano; tipoDe[a.codigo || a.cod] = a.tipo; });

  // Docente por último: quem tem os dois vínculos conta como docente, igual
  // ao gerar-coordenacao.js — as duas páginas precisam dizer a mesma coisa.
  // Vem das planilhas do RH ou, na falta delas, da tabela rh_servidores (ver
  // base-rh.js). Sem nenhuma das duas, este gerador para: o indicador é
  // justamente o cruzamento com o registro funcional.
  const base = await carregarBaseRH({ client });
  if (base.aviso) console.warn('  aviso:', base.aviso);
  const rh = base.rh;

  // Só a lista de EQUIPE: o público alvo é outro registro e responde a outra
  // pergunta (quem foi alcançado), não a esta (quem fez).
  const linhas = await lerTudo(
    client.from('acao_pessoa').select('codigo, nome, categoria, funcao').eq('lista', 'membros')
  );

  // Conjuntos por ano: pessoa entra UMA vez, por mais ações que tenha.
  const porAno = {};
  const acoesVistas = {};
  const conj = {};
  const garantir = (ano) => {
    if (!porAno[ano]) {
      porAno[ano] = vazio();
      acoesVistas[ano] = { todas: new Set(), pp: new Set() };
      conj[ano] = {
        vDoc: new Set(), vTae: new Set(), vDocPP: new Set(), vTaePP: new Set(),
        dDoc: new Set(), dTae: new Set(), dDocPP: new Set(), dTaePP: new Set(),
        pessoas: new Set(),
        // chave da pessoa -> categorias em que ela apareceu NAQUELE ano. Quem
        // foi discente numa ação e externo noutra conta nas duas: são rótulos
        // da ação, não atributos da pessoa.
        categoriasDe: new Map(),
      };
    }
    return ano;
  };

  linhas.forEach((l) => {
    const ano = anoDe[l.codigo];
    if (!ano) return;                       // ação fora do recorte publicado
    garantir(ano);
    const ehPP = TIPOS_PP.includes(tipoDe[l.codigo]);
    acoesVistas[ano].todas.add(l.codigo);
    if (ehPP) acoesVistas[ano].pp.add(l.codigo);

    const chave = normalizarNome(l.nome);
    if (!chave) return;
    const c = conj[ano];
    c.pessoas.add(chave);
    if (l.categoria) {
      if (!c.categoriasDe.has(chave)) c.categoriasDe.set(chave, new Set());
      c.categoriasDe.get(chave).add(l.categoria);
    }

    // Medida VERIFICADA: o nome casou com o registro funcional.
    const reg = rh[chave];
    if (reg && reg.vinculo === 'Docente') { c.vDoc.add(chave); if (ehPP) c.vDocPP.add(chave); }
    if (reg && reg.vinculo === 'TAE') { c.vTae.add(chave); if (ehPP) c.vTaePP.add(chave); }

    // Medida DECLARADA: o rótulo do SIGAA naquela ação.
    if (l.categoria === 'docente') { c.dDoc.add(chave); if (ehPP) c.dDocPP.add(chave); }
    if (l.categoria === 'servidor') { c.dTae.add(chave); if (ehPP) c.dTaePP.add(chave); }
  });

  // O sexo não depende do ano, só do nome — então cada nome é resolvido UMA
  // vez para todos os anos. São dezenas de milhares de linhas; resolver por
  // linha custaria caro e daria a mesma resposta.
  const sexoDe = new Map();
  const resolver = (chave) => {
    if (sexoDe.has(chave)) return sexoDe.get(chave);
    const reg = rh[chave];
    let r;
    if (reg && (reg.sexo === 'F' || reg.sexo === 'M')) {
      r = { sexo: reg.sexo, origem: 'medido' };
    } else {
      const e = estimarSexo(chave);
      r = e.sexo ? { sexo: e.sexo, origem: 'estimado' } : { sexo: null, origem: e.motivo };
    }
    sexoDe.set(chave, r);
    return r;
  };

  Object.keys(porAno).forEach((ano) => {
    const c = conj[ano], p = porAno[ano];
    p.acoesComLista = acoesVistas[ano].todas.size;
    p.acoesComListaPP = acoesVistas[ano].pp.size;
    p.pessoas = c.pessoas.size;
    p.verificado = { docentes: c.vDoc.size, taes: c.vTae.size, docentesEmPP: c.vDocPP.size, taesEmPP: c.vTaePP.size };
    p.declarado = { docentes: c.dDoc.size, taes: c.dTae.size, docentesEmPP: c.dDocPP.size, taesEmPP: c.dTaePP.size };

    const g = {
      piso: PISO,
      total: zeroSexo(),
      medido: { F: 0, M: 0 },
      estimado: { F: 0, M: 0 },
      // Por que o prenome não respondeu: fora do Censo ou dividido entre os
      // dois sexos. Separar os dois motivos é o que permite saber, depois, se
      // vale a pena melhorar o dicionário ou se o limite é outro.
      semResposta: { ausente: 0, ambiguo: 0, vazio: 0 },
      porCategoria: {},
    };
    CATEGORIAS.forEach((k) => { g.porCategoria[k] = zeroSexo(); });

    c.pessoas.forEach((chave) => {
      const r = resolver(chave);
      if (r.sexo) {
        g.total[r.sexo]++;
        g[r.origem][r.sexo]++;
      } else {
        g.total.naoClassificado++;
        if (g.semResposta[r.origem] !== undefined) g.semResposta[r.origem]++;
      }
      const cats = c.categoriasDe.get(chave);
      if (cats) {
        cats.forEach((cat) => {
          const alvo = g.porCategoria[cat];
          if (!alvo) return;                       // categoria nova no SIGAA: ignora em silêncio seria pior
          if (r.sexo) alvo[r.sexo]++; else alvo.naoClassificado++;
        });
      }
    });
    p.genero = g;
  });

  // Cobertura: de quantas ações do ano temos lista de equipe. Sem isso o
  // número engana — 3 ações cobertas dariam um indicador que parece do ano.
  const totalPorAno = {}, totalPPPorAno = {};
  dados.acoes.forEach((a) => {
    totalPorAno[a.ano] = (totalPorAno[a.ano] || 0) + 1;
    if (TIPOS_PP.includes(a.tipo)) totalPPPorAno[a.ano] = (totalPPPorAno[a.ano] || 0) + 1;
  });
  Object.keys(porAno).forEach((ano) => {
    porAno[ano].acoesNoAno = totalPorAno[ano] || 0;
    porAno[ano].acoesPPNoAno = totalPPPorAno[ano] || 0;
  });

  const agora = new Date();
  const saida = {
    geradoEm: agora.toISOString(),
    atualizado: `${String(agora.getDate()).padStart(2, '0')} ${MESES_PT[agora.getMonth()]} ${agora.getFullYear()}`,
    _leia_primeiro: 'Pessoas DISTINTAS na equipe das ações, por ano. "verificado" casou com o registro funcional da UFRA; "declarado" é o rótulo do SIGAA. Cobertura (acoesComLista ÷ acoesNoAno) diz de quanto do ano isto fala.',
    _sobre_genero: 'genero.medido = sexo declarado no registro funcional da UFRA. genero.estimado = sexo associado ao PRENOME no Censo 2010, com dominância mínima de ' + PISO + '. Não é o gênero da pessoa: é o do nome. porCategoria soma mais que o total porque quem aparece em duas categorias conta nas duas.',
    rh: {
      docentes: Object.values(rh).filter((r) => r.vinculo === 'Docente').length,
      taes: Object.values(rh).filter((r) => r.vinculo === 'TAE').length,
    },
    porAno,
  };

  // Mesma rede de segurança do gerar-coordenacao.js: nenhum nome pode sair.
  const texto = JSON.stringify(saida);
  const vazou = Object.keys(rh).find((nome) => {
    const primeiro = nome.split(' ')[0];
    return primeiro.length > 3 && texto.toUpperCase().includes(primeiro);
  });
  if (vazou) throw new Error('ABORTADO: o agregado contém um nome do RH. Nenhum nome pode ser publicado.');

  fs.writeFileSync(SAIDA, JSON.stringify(saida) + '\n', 'utf8');
  return { saida: SAIDA, porAno, rh: saida.rh, linhas: linhas.length, origemRH: base.origem };
}

if (require.main === module) {
  gerar()
    .then((r) => {
      console.log(`Registro funcional: ${r.rh.docentes} docentes · ${r.rh.taes} técnicos (lidos da ${r.origemRH})`);
      console.log(`Linhas de equipe lidas: ${r.linhas}`);
      Object.entries(r.porAno).sort().forEach(([ano, p]) => {
        const cob = p.acoesNoAno ? (p.acoesComLista / p.acoesNoAno * 100).toFixed(0) : 0;
        console.log(`  ${ano}: ${p.acoesComLista}/${p.acoesNoAno} ações (${cob}%) · ` +
          `docentes em PP ${p.verificado.docentesEmPP} (decl. ${p.declarado.docentesEmPP}) · ` +
          `técnicos ${p.verificado.taes} (decl. ${p.declarado.taes})`);
      });
      console.log(`Gravado em ${r.saida}`);
    })
    .catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
}

module.exports = { gerar };
