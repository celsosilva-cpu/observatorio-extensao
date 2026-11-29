// De onde vem o registro funcional (vínculo e sexo de cada servidor).
//
// Há duas fontes com o MESMO conteúdo, e os geradores não precisam saber qual:
//
//   · as PLANILHAS do RH em data-privado/ — só existem na máquina de quem opera;
//   · a TABELA rh_servidores no Supabase — a cópia mínima (nome normalizado,
//     vínculo, sexo, cor/raça) que o servidor de coleta consegue ler.
//
// Regra: havendo planilha, vale a planilha (é a origem). Sem planilha, vale a
// tabela. A tabela é preenchida por scripts/carregar-rh.js; quando a planilha
// local e a tabela não batem, quem gera é avisado — senão o servidor publicaria
// com um RH velho sem ninguém notar.
//
// Cor/raça vem junto desde 29/11/2026 (migration-010). É dado pessoal sensível:
// serve só ao agregado de gerar-coordenacao.js e nunca sai por pessoa nem por
// ação. Nenhum aviso ou erro daqui cita nome ou cor de ninguém.

const crypto = require('crypto');

const TABELA = 'rh_servidores';

// A ordem importa: quem aparece nas duas planilhas conta como Docente, então
// Docente entra por último e sobrescreve.
const PLANILHAS = [
  { arquivo: 'relatorio_consulta_servidor_TAE.xls', vinculo: 'TAE' },
  { arquivo: 'relatorio_consulta_servidor_docente.xls', vinculo: 'Docente' },
];
const ORDEM_DO_VINCULO = { TAE: 0, Docente: 1 };

// Lê as duas planilhas e devolve linhas no formato da tabela. Lança erro se
// alguma planilha faltar (é o lerBaseRH de gerar-coordenacao.js que reclama).
function linhasDasPlanilhas({ lerBaseRH } = {}) {
  const ler = lerBaseRH || require('../../scripts/gerar-coordenacao').lerBaseRH;
  const linhas = [];
  for (const { arquivo, vinculo } of PLANILHAS) {
    const base = ler(arquivo, vinculo);
    for (const [nomeChave, reg] of Object.entries(base)) {
      linhas.push({ nome_chave: nomeChave, vinculo, sexo: reg.sexo || '', raca: reg.raca || '' });
    }
  }
  return linhas;
}

// Linhas → { NOME NORMALIZADO: { sexo, raca, vinculo } }, o formato que os geradores
// consultam.
function montarMapa(linhas) {
  const rh = {};
  [...linhas]
    .sort((a, b) => ORDEM_DO_VINCULO[a.vinculo] - ORDEM_DO_VINCULO[b.vinculo])
    .forEach((l) => { rh[l.nome_chave] = { sexo: l.sexo || '', raca: l.raca || '', vinculo: l.vinculo }; });
  return rh;
}

// Impressão digital do conteúdo: iguais se, e só se, as linhas forem as mesmas
// — em qualquer ordem. É o que permite comparar planilha e tabela sem mostrar
// nome nenhum.
function resumo(linhas) {
  const texto = linhas
    .map((l) => `${l.nome_chave}|${l.vinculo}|${l.sexo || ''}|${l.raca || ''}`)
    .sort()
    .join('\n');
  return crypto.createHash('sha256').update(texto).digest('hex');
}

// Lê a tabela inteira. O Supabase corta cada resposta em 1.000 linhas, então
// vai em páginas — e ORDENADO, senão uma página pode repetir ou pular linha.
async function linhasDaTabela(client) {
  const linhas = [];
  const passo = 1000;
  for (let de = 0; ; de += passo) {
    const { data, error } = await client
      .from(TABELA)
      .select('nome_chave, vinculo, sexo, raca')
      .order('nome_chave')
      .order('vinculo')
      .range(de, de + passo - 1);
    if (error) throw new Error(`${TABELA}: ${error.message}`);
    linhas.push(...data);
    if (data.length < passo) break;
  }
  return linhas;
}

// Devolve { rh, origem, pessoas, aviso }.
//   origem: 'planilha' | 'tabela'
//   aviso:  texto quando planilha e tabela não batem (ou a tabela não pôde ser
//           conferida); null quando está tudo certo.
// `fonte` força uma das duas ('planilha' | 'tabela'); o padrão vem de RH_FONTE.
// Lança erro quando não há fonte nenhuma: decidir o que fazer sem o RH é de
// quem chama, não daqui.
async function carregarBaseRH({ client, fonte = process.env.RH_FONTE, lerBaseRH } = {}) {
  let daPlanilha = null;
  let erroDaPlanilha = null;
  if (fonte !== 'tabela') {
    try { daPlanilha = linhasDasPlanilhas({ lerBaseRH }); }
    catch (e) { erroDaPlanilha = e; }
    if (fonte === 'planilha' && !daPlanilha) throw erroDaPlanilha;
  }

  if (daPlanilha) {
    let aviso = null;
    if (client) {
      try {
        const daTabela = await linhasDaTabela(client);
        if (resumo(daTabela) !== resumo(daPlanilha)) {
          aviso = `a tabela ${TABELA} (${daTabela.length} linhas) não bate com as planilhas do RH (${daPlanilha.length} linhas). ` +
            'O servidor publicaria com um registro diferente do seu. Atualize: node scripts/carregar-rh.js';
        }
      } catch (e) {
        aviso = `não foi possível conferir a tabela ${TABELA} contra as planilhas: ${e.message}`;
      }
    }
    const rh = montarMapa(daPlanilha);
    return { rh, origem: 'planilha', pessoas: Object.keys(rh).length, aviso };
  }

  if (!client) throw erroDaPlanilha || new Error('sem planilhas do RH e sem acesso ao banco');
  const daTabela = await linhasDaTabela(client);
  if (daTabela.length === 0) {
    throw new Error(`sem planilhas do RH em data-privado/ e a tabela ${TABELA} está vazia (preencha com: node scripts/carregar-rh.js)`);
  }
  const rh = montarMapa(daTabela);
  return { rh, origem: 'tabela', pessoas: Object.keys(rh).length, aviso: null };
}

module.exports = { TABELA, PLANILHAS, linhasDasPlanilhas, linhasDaTabela, montarMapa, resumo, carregarBaseRH };
