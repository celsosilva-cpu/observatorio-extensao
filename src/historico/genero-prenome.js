// ════════════════════════════════════════════════════════════════════════════
// ESTIMATIVA DE SEXO PELO PRENOME — o que isto é, e o que NÃO é
//
// Isto NÃO mede o gênero de ninguém. Mede o sexo que o Censo associa ao
// PRENOME da pessoa. São coisas diferentes, e a diferença é inteira: pessoas
// trans são erro por construção, e nome ambíguo é erro de sorte.
//
// Por que mesmo assim entra no Observatório: para discentes e público externo
// não existe registro de sexo nenhum ao nosso alcance — a planilha do RH só
// cobre docentes e técnicos, 9,4% de quem compõe as equipes. Sem estimativa,
// 90% da pergunta "quem conduz a extensão, homens ou mulheres?" fica sem
// resposta de qualquer espécie.
//
// POR QUE NÃO A REGRA POPULAR ("termina em A é mulher"). Medida contra os
// 1.060 servidores do RH, que têm nome E sexo declarado, ela acerta 83,3%.
// Parece aceitável até se olhar a DIREÇÃO do erro: dos 177 erros, 175 eram
// mulheres contadas como homens e 2 eram homens contados como mulheres. Ou
// seja, ela não é imprecisa — é enviesada contra justamente quem o indicador
// quer enxergar. Num painel de equidade isso é pior que não medir.
//
// O QUE ESTE MÓDULO FAZ, medido contra o mesmo gabarito de 1.060 pessoas:
//   sem piso de confiança ...... cobre 95,6% e acerta 99,0% (5 e 5 erros)
//   piso 0,90 .................. cobre 92,8% e acerta 99,7% (1 e 2 erros)
// O piso 0,90 é o padrão: custa 2,8 pontos de cobertura e derruba o erro a um
// terço, com os dois lados equilibrados.
//
// RESSALVA DO GABARITO: os 1.060 são SERVIDORES — adultos de gerações mais
// velhas. Discentes têm nomes de outras safras, com mais grafias criativas; a
// cobertura entre eles tende a ser menor. Por isso quem usa este módulo deve
// publicar a taxa de não classificados ao lado do resultado, sempre.
//
// FONTE: Censo 2010 (IBGE), via o conjunto "genero-nomes" do Brasil.IO —
// docs/fontes-genero/. O arquivo traz, por prenome, o sexo dominante e a
// dominância (0 a 1). As grafias alternativas do Censo viram entradas próprias,
// o que é o que leva a cobertura de ~80% para ~96%.
// ════════════════════════════════════════════════════════════════════════════
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ARQUIVO = path.join(__dirname, '..', '..', 'docs', 'fontes-genero', 'prenomes-censo-2010.csv.gz');
// Complemento local, conferido a olho por quem conhece as pessoas. Tem
// PRECEDÊNCIA sobre o Censo — ver carregar().
const ARQUIVO_UFRA = path.join(__dirname, '..', '..', 'docs', 'fontes-genero', 'prenomes-ufra.csv');

// Piso de dominância padrão. Abaixo dele o módulo prefere dizer "não sei".
const PISO = 0.9;

let dicionario = null;

// "Letícia de Abreu Faria" → "LETICIA". Mesma normalização do resto do
// histórico (acento fora, maiúsculas, só letras), para as chaves casarem.
function prenomeDe(nome) {
  const limpo = String(nome || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpo) return '';
  return limpo.split(' ')[0];
}

// O complemento local entra DEPOIS do Censo, sobrescrevendo. A precedência é
// deliberada: o Censo agrupa grafias no país inteiro, e esse agrupamento às
// vezes leva à conclusão errada aqui — "Laís" sai como masculino com 57% de
// dominância nacional, o que no Pará é implausível. Quem confere é quem
// conhece as pessoas, então a conferência ganha. Dominância 1 porque não é
// frequência: é reconhecimento.
function aplicarComplemento(mapa, caminho) {
  const arq = caminho || ARQUIVO_UFRA;
  if (!fs.existsSync(arq)) return { entradas: 0, corrigidos: 0 };
  let entradas = 0, corrigidos = 0;
  for (const linha of fs.readFileSync(arq, 'utf8').split('\n')) {
    const l = linha.trim();
    if (!l || l.startsWith('#') || /^prenome\s*,/i.test(l)) continue;
    const [nome, sexo] = l.split(',');
    const chave = String(nome || '').trim().toUpperCase();
    if (!chave || (sexo !== 'F' && sexo !== 'M')) continue;
    const antes = mapa.get(chave);
    if (antes && antes.sexo !== sexo) corrigidos++;
    mapa.set(chave, { sexo, dominancia: 1, origem: 'ufra' });
    entradas++;
  }
  return { entradas, corrigidos };
}

function carregar(caminho, caminhoUfra) {
  if (dicionario && !caminho && !caminhoUfra) return dicionario;
  const bruto = zlib.gunzipSync(fs.readFileSync(caminho || ARQUIVO)).toString('utf8');
  const mapa = new Map();
  const linhas = bruto.split('\n');
  for (let i = 1; i < linhas.length; i++) {           // linha 0 é o cabeçalho
    const l = linhas[i];
    if (!l) continue;
    const [nome, sexo, dom] = l.split(',');
    if (!nome || (sexo !== 'F' && sexo !== 'M')) continue;
    mapa.set(nome, { sexo, dominancia: Number(dom) });
  }
  aplicarComplemento(mapa, caminhoUfra);
  if (!caminho && !caminhoUfra) dicionario = mapa;
  return mapa;
}

/**
 * Estima o sexo associado ao prenome.
 *
 * Devolve SEMPRE um objeto — nunca lança e nunca "chuta" em silêncio:
 *   { sexo: 'F'|'M', dominancia }        quando o prenome existe e passa do piso
 *   { sexo: null, motivo: 'ausente' }    prenome fora do Censo
 *   { sexo: null, motivo: 'ambiguo' }    prenome existe, mas divide os dois sexos
 *   { sexo: null, motivo: 'vazio' }      não veio nome
 */
function estimarSexo(nome, opcoes) {
  const piso = (opcoes && typeof opcoes.piso === 'number') ? opcoes.piso : PISO;
  const dic = (opcoes && opcoes.dicionario) || carregar();
  const p = prenomeDe(nome);
  if (!p) return { sexo: null, motivo: 'vazio' };
  const reg = dic.get(p);
  if (!reg) return { sexo: null, motivo: 'ausente' };
  if (reg.dominancia < piso) return { sexo: null, motivo: 'ambiguo', dominancia: reg.dominancia };
  return { sexo: reg.sexo, dominancia: reg.dominancia };
}

module.exports = { estimarSexo, prenomeDe, carregar, aplicarComplemento, PISO, ARQUIVO, ARQUIVO_UFRA };
