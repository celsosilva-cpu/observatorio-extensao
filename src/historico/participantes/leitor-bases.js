const XLSX = require('xlsx');
const { normalizarCpf } = require('./normalizar-cpf');

// Recebe a MATRIZ (array de arrays) de uma planilha e devolve o Set de CPFs
// normalizados. As planilhas de servidores do SIGAA vêm com título e metadados
// nas primeiras linhas ("RELATÓRIO DE CONSULTA...", "Categoria do Servidor:..."),
// então primeiro achamos a LINHA de cabeçalho (a que tem uma célula "CPF") e só
// então lemos a coluna do CPF nas linhas seguintes.
function extrairCpfsDeMatriz(matriz) {
  const set = new Set();
  let colCpf = -1;
  let inicioDados = -1;
  for (let i = 0; i < matriz.length; i++) {
    const linha = matriz[i] || [];
    const idx = linha.findIndex((c) => /cpf/i.test(String(c)));
    if (idx >= 0) {
      colCpf = idx;
      inicioDados = i + 1;
      break;
    }
  }
  if (colCpf < 0) return set;
  for (let i = inicioDados; i < matriz.length; i++) {
    const cpf = normalizarCpf((matriz[i] || [])[colCpf]);
    if (cpf) set.add(cpf);
  }
  return set;
}

// Lê a 1ª aba de um .xlsx/.xls/.csv (como matriz) e devolve o Set de CPFs.
function lerPlanilhaCpfs(caminho) {
  const wb = XLSX.readFile(caminho);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  return extrairCpfsDeMatriz(matriz);
}

// Carrega as duas bases de servidores.
function lerBasesReferencia({ docentesPath, taesPath }) {
  return {
    docentesCPF: lerPlanilhaCpfs(docentesPath),
    taesCPF: lerPlanilhaCpfs(taesPath),
  };
}

module.exports = { extrairCpfsDeMatriz, lerPlanilhaCpfs, lerBasesReferencia };
