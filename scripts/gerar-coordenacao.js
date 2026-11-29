#!/usr/bin/env node
/**
 * Gera site/observatorio/coordenacao.json — o perfil de quem COORDENA as ações,
 * para a página quem-conduz.html.
 *
 * ENTRADAS (as duas locais, nenhuma pela rede):
 *   site/observatorio/dados.json ............ ações já publicadas (traz `coord`)
 *   data-privado/relatorio_consulta_servidor_docente.xls
 *   data-privado/relatorio_consulta_servidor_TAE.xls ... registro funcional
 *
 * SAÍDA: só contagens agregadas. NENHUM nome de pessoa.
 *
 * PRIVACIDADE: data-privado/ é dado pessoal e está fora do Git. Cor/raça é dado
 * pessoal sensível (LGPD). O dados.json publicado já traz o NOME do coordenador
 * de cada ação — por isso a cor NUNCA pode ser publicada por ação: bastaria
 * juntar as duas colunas. Este script existe para que o cruzamento aconteça aqui,
 * na máquina do operador, e só o agregado vá para o site.
 *
 * ORDEM: rode DEPOIS de scripts/gerar-dados-observatorio.js. Invertida, este
 * arquivo descreve a coleta anterior.
 *
 * Uso: node scripts/gerar-coordenacao.js
 */
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { normalizarNome, normalizarRaca, cruzarCoordenacao } = require('../src/historico/coordenacao');

const RAIZ = path.join(__dirname, '..');
const PRIV = path.join(RAIZ, 'data-privado');
const ENTRADA = path.join(RAIZ, 'site', 'observatorio', 'dados.json');
const SAIDA = path.join(RAIZ, 'site', 'observatorio', 'coordenacao.json');
const MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const BASES = [
  { arquivo: 'relatorio_consulta_servidor_docente.xls', vinculo: 'Docente' },
  { arquivo: 'relatorio_consulta_servidor_TAE.xls', vinculo: 'TAE' },
];

// Lê uma planilha do RH -> { NOME NORMALIZADO: { sexo, raca, vinculo } }.
// O cabeçalho não está na primeira linha: procuramos a linha que tem "NOME".
function lerBaseRH(arquivo, vinculo) {
  const caminho = path.join(PRIV, arquivo);
  if (!fs.existsSync(caminho)) {
    throw new Error(
      `Base de RH não encontrada: data-privado/${arquivo}\n` +
      '  Peça ao RH o "relatório de consulta de servidor" em .xls e salve em data-privado/.\n' +
      '  O coordenacao.json NÃO foi alterado.'
    );
  }
  const wb = XLSX.readFile(caminho);
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });

  let cab = -1;
  for (let i = 0; i < Math.min(20, linhas.length); i++) {
    if (linhas[i] && linhas[i].some((c) => /^nome$/i.test(String(c).trim()))) { cab = i; break; }
  }
  if (cab < 0) throw new Error(`Coluna "NOME" não encontrada em data-privado/${arquivo}.`);

  const titulos = linhas[cab].map((c) => String(c).trim().toUpperCase());
  const iNome = titulos.indexOf('NOME');
  const iSexo = titulos.indexOf('SEXO');
  const iRaca = titulos.indexOf('COR/RAÇA');
  if (iSexo < 0) throw new Error(`Coluna "SEXO" não encontrada em data-privado/${arquivo}.`);

  const out = {};
  for (let i = cab + 1; i < linhas.length; i++) {
    const chave = normalizarNome(linhas[i][iNome]);
    if (!chave) continue;
    out[chave] = {
      sexo: String(linhas[i][iSexo] || '').trim().toUpperCase(),
      raca: normalizarRaca(iRaca >= 0 ? linhas[i][iRaca] : ''),
      vinculo,
    };
  }
  return out;
}

function gerar() {
  if (!fs.existsSync(ENTRADA)) {
    throw new Error('site/observatorio/dados.json não existe — rode antes: node scripts/gerar-dados-observatorio.js');
  }
  const dados = JSON.parse(fs.readFileSync(ENTRADA, 'utf8'));

  // Docente entra por último: quem tem os dois vínculos conta como Docente.
  const rh = {};
  BASES.forEach((b) => Object.assign(rh, lerBaseRH(b.arquivo, b.vinculo)));

  const porAno = {};
  dados.anos.forEach((ano) => {
    const doAno = dados.acoes.filter((a) => a.ano === ano);
    porAno[ano] = cruzarCoordenacao(doAno, rh, dados.publicos || []);
  });

  const agora = new Date();
  const atualizado = `${String(agora.getDate()).padStart(2, '0')} ${MESES_PT[agora.getMonth()]} ${agora.getFullYear()}`;

  const saida = {
    geradoEm: agora.toISOString(),
    atualizado,
    anos: dados.anos,
    anoPadrao: dados.anoPadrao,
    anoParcial: dados.anoParcial,
    pessoasNoRH: Object.keys(rh).length,
    // Denominadores do PA8 e do PA9: o quadro permanente da UFRA inteiro,
    // não só quem faz extensão. Sai da contagem das duas planilhas do RH.
    rh: {
      docentes: Object.values(rh).filter((r) => r.vinculo === 'Docente').length,
      taes: Object.values(rh).filter((r) => r.vinculo === 'TAE').length,
    },
    porAno,
  };

  // Rede de segurança: nenhum nome do RH pode ter sobrevivido no agregado.
  const texto = JSON.stringify(saida);
  const vazou = Object.keys(rh).find((nome) => {
    const primeiro = nome.split(' ')[0];
    return primeiro.length > 3 && texto.toUpperCase().includes(primeiro);
  });
  if (vazou) throw new Error('ABORTADO: o agregado contém um nome do RH. Nenhum nome pode ser publicado.');

  fs.writeFileSync(SAIDA, JSON.stringify(saida) + '\n', 'utf8');
  return { saida: SAIDA, anos: dados.anos, pessoasNoRH: saida.pessoasNoRH, porAno };
}

module.exports = { gerar, lerBaseRH };

if (require.main === module) {
  try {
    const r = gerar();
    console.log(`Registro funcional: ${r.pessoasNoRH} pessoas`);
    r.anos.forEach((ano) => {
      const a = r.porAno[ano];
      const id = a.coordenadores ? Math.round(a.identificados / a.coordenadores * 100) : 0;
      const tp = a.sexo.pessoas.F + a.sexo.pessoas.M;
      const pf = tp ? Math.round(a.sexo.pessoas.F / tp * 100) : 0;
      console.log(`  ${ano}: ${a.acoes} ações | ${a.identificados}/${a.coordenadores} identificados (${id}%) | mulheres ${pf}% das pessoas`);
    });
    console.log(`Gravado em ${r.saida}`);
  } catch (e) {
    console.error('ERRO:', e.message);
    process.exit(1);
  }
}
