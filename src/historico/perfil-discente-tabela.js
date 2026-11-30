// O perfil dos estudantes das equipes, na sua forma de tabela: mínima e SEM NOME.
//
// Na máquina de quem opera, o perfil é um arquivo (data-privado/perfil-discente.json)
// indexado pelo NOME de cada estudante, com a ficha inteira. Para o servidor
// conseguir refazer os cartões do site, uma cópia vai para a tabela
// perfil_discente — mas diferente do arquivo em três pontos (ver migration-011):
//
//   · no lugar do nome vai o nome EMBARALHADO (HMAC-SHA256 com chave secreta
//     que não está no banco);
//   · no lugar da matrícula vai só o ano de ingresso;
//   · não vão a lista de deficiências nem a identidade de gênero.
//
// A ligação com a pessoa é refeita só em memória, na hora de contar: o servidor
// já tem a lista de equipe (acao_pessoa) com os nomes; embaralha cada nome com a
// mesma chave e procura na tabela. Sem a chave, a tabela não devolve ninguém.
//
// É pseudonimização (LGPD art. 13, §4º), não anonimização: continua sendo dado
// pessoal. O que muda é o estrago de um vazamento da base.

const crypto = require('crypto');
const { norm, nivelDoRegistro } = require('./perfil-discente');

const TABELA = 'perfil_discente';
const COLUNAS = 'chave, estado, nivel, sexo, cor_raca, cota, comunidade, possui_deficiencia, forma_ingresso, ano_ingresso';
const CAMPOS_DA_LINHA = COLUNAS.split(', ');

// ── a chave secreta ─────────────────────────────────────────────────────────
// Reaproveita o segredo que o projeto já usa para embaralhar CPF, com um rótulo
// próprio: assim um mesmo texto nunca gera o mesmo resultado nos dois usos, e
// quem opera cuida de UM segredo só. Trocar CPF_HASH_KEY exige recarregar a
// tabela (node scripts/carregar-perfil-discente.js).
const ROTULO = 'observatorio/perfil-discente/v1';

function criarEmbaralhador(segredo = process.env.CPF_HASH_KEY) {
  const s = String(segredo || '').trim();
  if (!s) {
    throw new Error('CPF_HASH_KEY não definida: sem ela não há como embaralhar (nem reencontrar) os nomes do perfil de estudantes.');
  }
  if (s.length < 32) throw new Error('CPF_HASH_KEY curta demais (mínimo 32 caracteres).');
  const chave = crypto.createHmac('sha256', s).update(ROTULO).digest();
  // Recebe a chave de nome do arquivo de perfil (a de `norm`) e devolve 64 hex.
  return (nomeNormalizado) => crypto.createHmac('sha256', chave).update(String(nomeNormalizado)).digest('hex');
}

// A IMPRESSÃO DIGITAL da chave: seis caracteres que mudam se a chave mudar, e
// dos quais não se volta à chave. Serve para duas pessoas (ou duas máquinas)
// conferirem que têm a MESMA chave sem nenhuma delas mostrá-la. É o que resolve
// "o servidor não reconhece a tabela": compara-se a impressão de lá com a daqui.
function impressaoDaChave(segredo = process.env.CPF_HASH_KEY) {
  const s = String(segredo || '').trim();
  if (!s) return null;
  return { impressao: crypto.createHash('sha256').update(`observatorio/impressao-da-chave/v1|${s}`).digest('hex').slice(0, 6), tamanho: s.length };
}

// ── do arquivo para linhas da tabela ────────────────────────────────────────
const vazio = (v) => v === null || v === undefined || String(v).trim() === '' || String(v).trim() === '-';
const texto = (v) => (vazio(v) ? '' : String(v).trim());
// "*L2 - Candidatos ..." → "L2". Só o código sobe: é o que as regras leem.
const codigoDaCota = (cota) => (vazio(cota) ? '' : String(cota).split(' - ')[0].replace(/^\*/, '').trim().toUpperCase());

// Um registro do arquivo → uma linha da tabela. É AQUI que se decide o que sai
// da máquina: o que não está nesta lista não sobe.
function linhaDoRegistro(nomeNormalizado, reg, embaralhar) {
  const r = reg || {};
  return {
    chave: embaralhar(nomeNormalizado),
    estado: texto(r.estado),
    nivel: nivelDoRegistro(r) || '',
    sexo: texto(r.sexo).toUpperCase(),
    cor_raca: texto(r.corRaca),
    cota: codigoDaCota(r.cota),
    comunidade: texto(r.comunidade),
    possui_deficiencia: texto(r.possuiDeficiencia),
    forma_ingresso: texto(r.formaIngresso),
    ano_ingresso: /^\d{4}/.test(String(r.matricula || '')) ? String(r.matricula).slice(0, 4) : '',
  };
}

function linhasDoArquivo(perfil, embaralhar) {
  return Object.keys(perfil).map((nome) => linhaDoRegistro(nome, perfil[nome], embaralhar));
}

// ── da tabela de volta para o formato que os geradores leem ─────────────────
// O ano de ingresso volta no campo `matricula` porque a regra de ingresso lê os
// quatro primeiros caracteres dela — e é só isso que ela lê.
function registroDaLinha(l) {
  return {
    estado: l.estado,
    nivel: l.nivel || undefined,
    sexo: l.sexo,
    corRaca: l.cor_raca,
    cota: l.cota,
    comunidade: l.comunidade,
    possuiDeficiencia: l.possui_deficiencia,
    formaIngresso: l.forma_ingresso,
    matricula: l.ano_ingresso,
  };
}

// Refaz, em memória, o dicionário { NOME NORMALIZADO: registro } — mas só para
// os nomes que o chamador JÁ TEM (os da lista de equipe). Linhas que não casam
// com nenhum nome continuam no resultado sob a própria chave embaralhada: elas
// não identificam ninguém, mas contam nos totais ("quantas pessoas com perfil").
function resolverPerfil(linhas, nomes, embaralhar) {
  const porChave = new Map(linhas.map((l) => [l.chave, l]));
  const perfil = {};
  const usadas = new Set();
  for (const nome of nomes) {
    const k = norm(nome);
    if (!k || perfil[k]) continue;
    const chave = embaralhar(k);
    const linha = porChave.get(chave);
    if (!linha) continue;
    perfil[k] = registroDaLinha(linha);
    usadas.add(chave);
  }
  for (const l of linhas) if (!usadas.has(l.chave)) perfil[`#${l.chave}`] = registroDaLinha(l);
  return perfil;
}

// Quantas linhas da tabela ganharam nome de volta. É o termômetro da chave: com
// a CPF_HASH_KEY certa, quase todas; com a errada, nenhuma — e sem erro algum.
const linhasCasadas = (perfil) => Object.keys(perfil).filter((k) => !k.startsWith('#')).length;
// Abaixo disto, quem gera deve parar em vez de publicar cartões vazios.
const MINIMO_DE_CASAMENTO = 0.8;

// Impressão digital do conteúdo, em qualquer ordem: é como se compara o arquivo
// com a tabela sem olhar para linha nenhuma.
function resumo(linhas) {
  const t = linhas.map((l) => CAMPOS_DA_LINHA.map((c) => l[c] || '').join('|')).sort().join('\n');
  return crypto.createHash('sha256').update(t).digest('hex');
}

// Lê a tabela inteira, em páginas e ORDENADA (o Supabase corta em 1.000 linhas).
async function linhasDaTabela(client) {
  const linhas = [];
  const passo = 1000;
  for (let de = 0; ; de += passo) {
    const { data, error } = await client.from(TABELA).select(COLUNAS).order('chave').range(de, de + passo - 1);
    if (error) throw new Error(`${TABELA}: ${error.message}`);
    linhas.push(...data);
    if (data.length < passo) break;
  }
  return linhas;
}

module.exports = {
  TABELA, COLUNAS, criarEmbaralhador, impressaoDaChave, linhaDoRegistro, linhasDoArquivo, registroDaLinha,
  resolverPerfil, linhasCasadas, MINIMO_DE_CASAMENTO, resumo, linhasDaTabela,
};
