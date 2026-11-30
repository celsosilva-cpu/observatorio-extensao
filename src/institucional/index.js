// Os dados INSTITUCIONAIS do site: os números que o Observatório não coleta do
// SIGAA — matriculados, ingressantes, concluintes, cursos, equipe e orçamento da
// PROEX, bolsas PIBEX. Servem de denominador e de contexto para os indicadores.
//
// Moram em site/observatorio/institucional.json, no repositório do site, e
// continuam morando lá: a área restrita não cria uma segunda cópia. Editar pela
// tela é gravar esse mesmo arquivo, com um commit em nome de quem editou.
//
// Este módulo é a parte que não fala com ninguém: descreve o arquivo para a
// tela montar o formulário e aplica uma alteração, com as regras. São funções
// puras — quem lê e grava é src/api/rotas/institucional.js.
//
// AS REGRAS, que são as que o arquivo sempre seguiu à mão:
//   · todo número tem FONTE (de onde foi lido) e SITUAÇÃO (confirmado,
//     a confirmar, ilustrativo). A página marca o que não é "confirmado";
//   · só se mexe em campo que a série já tem — a tela não inventa coluna;
//   · detalhamentos (por campus, composição do orçamento, distribuição das
//     bolsas) não são editados por aqui: ficam como estão;
//   · nada some calado: o que estava antes vai para o registro de atividades.

const SITUACOES = { confirmado: 'Confirmado', 'a-confirmar': 'A confirmar', ilustrativo: 'Ilustrativo (provisório)' };

// As séries que a tela edita, na ordem em que aparecem. O que não está aqui
// (área física da PROEX, respostas do IBEU, pendências) não é editável por aqui.
const SERIES = {
  matriculados: { nome: 'Matriculados na graduação', explicacao: 'Matrícula do primeiro semestre do ano, para a série ser comparável.' },
  estudantesAtivos: { nome: 'Estudantes ativos', explicacao: 'Usado como população de referência nos indicadores por estudante. Só entra no cálculo quando está "confirmado".' },
  ingressantes: { nome: 'Ingressantes' },
  conclusoes: { nome: 'Concluintes' },
  cursosGraduacao: { nome: 'Cursos de graduação' },
  proexEquipe: { nome: 'Equipe da PROEX', explicacao: 'Só servidores permanentes: estagiários e terceirizados ficam fora.' },
  orcamento: { nome: 'Orçamento', explicacao: 'Em reais. O SIGAA não registra valor; estes números vêm dos relatórios de gestão.' },
  pibex: { nome: 'Bolsas PIBEX' },
};

// Séries que o gerador do site lê para dentro do dados.json. Mudou uma delas, o
// site precisa ser gerado de novo; as outras as páginas leem direto do arquivo.
// (Se scripts/gerar-dados-observatorio.js passar a ler outra série, ela entra aqui.)
const ENTRAM_NO_DADOS = new Set(['estudantesAtivos']);

const ROTULOS = {
  valor: 'Valor', referencia: 'Referência (semestre ou ano)', status: 'Situação', fonte: 'Fonte', nota: 'Observação',
  presenciais: 'Presenciais', ead: 'A distância', licenciaturas: 'Licenciaturas', bacharelados: 'Bacharelados',
  servidores: 'Servidores', docentes: 'Docentes', taes: 'Técnicos', afastados: 'Afastados',
  total: 'Total', dotacaoInicial: 'Dotação inicial', empenhado: 'Empenhado', destaqueRecebido: 'Destaque recebido',
  acao20GK: 'Ação 20GK', acao20GKEmpenhado: 'Ação 20GK — empenhado', custeioOrcamentario: 'Custeio', capital: 'Capital',
  semNumeradorPorque: 'Por que não há numerador',
  bolsas: 'Bolsas', ofertadas: 'Ofertadas', preenchidas: 'Preenchidas', editais: 'Editais', valorMensal: 'Valor mensal (R$)',
  meses: 'Meses', ciclo: 'Ciclo',
};
const SEMPRE_PERMITIDOS = ['status', 'fonte', 'nota'];
const MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MAXIMO_DE_TEXTO = 1500;
const MAXIMO_NUMERO = 1e13;

// "Hoje", para a universidade, é o dia de Belém. O servidor vive no horário
// universal, três horas adiante: lido pelo relógio dele, o que se grava depois
// das 21h saía carimbado com o dia seguinte — e, na noite de 31 de dezembro, com
// o ano seguinte. Por isso o dia sai do instante, pelo fuso, e não do relógio.
const DIA_EM_BELEM = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year: 'numeric', month: 'numeric', day: 'numeric' });
function hojeEmBelem(agora) {
  const p = {};
  for (const { type, value } of DIA_EM_BELEM.formatToParts(agora)) p[type] = Number(value);
  return { dia: p.day, mes: p.month - 1, ano: p.year };
}

class ErroInstitucional extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; this.paraQuemPediu = true; }
}

const ehRegistro = (v) => v && typeof v === 'object' && !Array.isArray(v);
// "Existe na lista?" tem que olhar só o que a lista TEM: perguntar por
// "constructor" ou "__proto__" a um objeto comum devolve coisa que não é dela.
const tem = (objeto, chave) => typeof chave === 'string' && Object.prototype.hasOwnProperty.call(objeto, chave);
const ehEscalar = (v) => v === null || ['number', 'string', 'boolean'].includes(typeof v);

// Os campos que a série tem, somando todos os anos: { chave → 'numero' | 'texto' }.
// Campo que em ALGUM ano é um detalhamento (objeto) fica de fora.
function camposDaSerie(serie) {
  const tipos = new Map();
  const detalhes = new Set();
  for (const registro of Object.values(serie || {})) {
    if (!ehRegistro(registro)) continue;
    for (const [chave, valor] of Object.entries(registro)) {
      if (chave.startsWith('_')) continue;
      if (!ehEscalar(valor)) { detalhes.add(chave); continue; }
      if (typeof valor === 'number') tipos.set(chave, 'numero');
      else if (!tipos.has(chave)) tipos.set(chave, valor === null ? 'numero' : 'texto');
    }
  }
  for (const d of detalhes) tipos.delete(d);
  for (const fixo of SEMPRE_PERMITIDOS) if (!tipos.has(fixo)) tipos.set(fixo, 'texto');
  // Números primeiro, depois os textos, com situação/fonte/observação no fim.
  const ordem = (c) => (SEMPRE_PERMITIDOS.includes(c) ? 2 + SEMPRE_PERMITIDOS.indexOf(c) : tipos.get(c) === 'numero' ? 0 : 1);
  const campos = [...tipos.keys()].sort((a, b) => ordem(a) - ordem(b));
  return { campos, tipos, detalhes: [...detalhes] };
}

// O arquivo, do jeito que a tela precisa para montar o formulário.
function descrever(json) {
  const series = Object.entries(SERIES).filter(([chave]) => ehRegistro(json[chave])).map(([chave, info]) => {
    const { campos, tipos, detalhes } = camposDaSerie(json[chave]);
    const anos = {};
    for (const [ano, registro] of Object.entries(json[chave])) {
      if (!/^\d{4}$/.test(ano) || !ehRegistro(registro)) continue;
      const valores = {};
      for (const c of campos) if (ehEscalar(registro[c]) && registro[c] !== undefined) valores[c] = registro[c];
      anos[ano] = { valores, detalhes: detalhes.filter((d) => registro[d] !== undefined) };
    }
    return {
      chave, nome: info.nome, explicacao: info.explicacao || '',
      campos: campos.map((c) => ({ chave: c, rotulo: ROTULOS[c] || c, tipo: c === 'status' ? 'situacao' : tipos.get(c) })),
      anos,
    };
  });
  return {
    atualizado: json.atualizado || '',
    situacoes: SITUACOES,
    series,
    pendencias: Array.isArray(json.pendencias) ? json.pendencias.filter((p) => typeof p === 'string') : [],
  };
}

function numeroOuErro(rotulo, bruto) {
  if (bruto === null || bruto === '' || bruto === undefined) return null;   // campo deixado em branco
  // Texto só é aceito se for um número sem separador de milhar: "1.234" tanto
  // pode ser mil duzentos e trinta e quatro quanto um vírgula dois, e errar
  // aqui é publicar um indicador mil vezes maior ou menor.
  let n = bruto;
  if (typeof bruto === 'string') {
    const t = bruto.trim();
    if (!/^\d+([.,]\d+)?$/.test(t) || /^\d{1,3}\.\d{3}$/.test(t)) {
      throw new ErroInstitucional(`"${rotulo}": escreva o número sem ponto de milhar (por exemplo 12220, ou 1234,5).`);
    }
    n = Number(t.replace(',', '.'));
  }
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > MAXIMO_NUMERO) throw new ErroInstitucional(`"${rotulo}" precisa ser um número, zero ou maior.`);
  return n;
}

function textoOuErro(rotulo, bruto) {
  if (bruto === null || bruto === undefined) return '';
  if (typeof bruto !== 'string') throw new ErroInstitucional(`"${rotulo}" precisa ser um texto.`);
  const t = bruto.trim();
  if (t.length > MAXIMO_DE_TEXTO) throw new ErroInstitucional(`"${rotulo}" ficou longo demais (máximo de ${MAXIMO_DE_TEXTO} caracteres).`);
  return t;
}

// Aplica UMA alteração: os campos de um ano de uma série. Devolve o arquivo
// novo (sem tocar no que recebeu) e o antes/depois só do que mudou.
// `campos` traz o registro como a tela o mostra; campo em branco é campo retirado.
function aplicar(json, { serie, ano, campos }, { agora = new Date() } = {}) {
  if (!tem(SERIES, serie) || !tem(json, serie) || !ehRegistro(json[serie])) throw new ErroInstitucional('Série desconhecida.');
  const anoTexto = String(ano ?? '').trim();
  const hoje = hojeEmBelem(agora);
  const limite = hoje.ano + 1;
  if (!/^\d{4}$/.test(anoTexto) || Number(anoTexto) < 2000 || Number(anoTexto) > limite) {
    throw new ErroInstitucional(`Ano inválido: use um ano entre 2000 e ${limite}.`);
  }
  if (!ehRegistro(campos)) throw new ErroInstitucional('Faltaram os campos a gravar.');

  const { campos: permitidos, tipos, detalhes } = camposDaSerie(json[serie]);
  const existente = tem(json[serie], anoTexto) && ehRegistro(json[serie][anoTexto]) ? json[serie][anoTexto] : null;
  const registro = existente ? { ...existente } : {};
  const antes = {}, depois = {};

  for (const [chave, bruto] of Object.entries(campos)) {
    const rotulo = ROTULOS[chave] || chave;
    if (detalhes.includes(chave)) throw new ErroInstitucional(`"${rotulo}" tem detalhamento próprio e não é alterado por esta tela.`);
    if (!permitidos.includes(chave)) throw new ErroInstitucional(`A série "${SERIES[serie].nome}" não tem o campo "${chave}".`);

    let novo;
    if (chave === 'status') {
      novo = textoOuErro(rotulo, bruto);
      if (!tem(SITUACOES, novo)) throw new ErroInstitucional(`Escolha a situação: ${Object.values(SITUACOES).join(', ')}.`);
    } else if (tipos.get(chave) === 'numero') {
      novo = numeroOuErro(rotulo, bruto);
    } else {
      novo = textoOuErro(rotulo, bruto);
    }

    const atual = registro[chave];
    const vazio = novo === null || novo === '';
    // Número em branco: se o campo já existia (mesmo vazio), continua existindo
    // como "sem valor"; se não existia, não é criado. Texto em branco é retirado.
    if (vazio) {
      if (atual === undefined || atual === null) continue;
      if (tipos.get(chave) === 'numero') registro[chave] = null; else delete registro[chave];
      antes[chave] = atual; depois[chave] = null;
    } else if (atual !== novo) {
      registro[chave] = novo;
      antes[chave] = atual === undefined ? null : atual;
      depois[chave] = novo;
    }
  }

  if (!registro.fonte) throw new ErroInstitucional('Informe a fonte: de onde este número foi lido (documento e página).');
  if (!tem(SITUACOES, registro.status)) throw new ErroInstitucional('Escolha a situação do número (confirmado, a confirmar ou ilustrativo).');
  const temNumero = [...tipos].some(([c, t]) => t === 'numero' && typeof registro[c] === 'number');
  if (!temNumero) throw new ErroInstitucional('Informe ao menos um número.');
  if (!Object.keys(depois).length) throw new ErroInstitucional('Nada mudou em relação ao que já está gravado.', 409);

  // Monta o arquivo novo: mesma ordem de chaves, anos em ordem crescente.
  const novaSerie = {};
  const chaves = new Set([...Object.keys(json[serie]), anoTexto]);
  const ordenadas = [...chaves].sort((a, b) => {
    const na = /^\d{4}$/.test(a), nb = /^\d{4}$/.test(b);
    if (na && nb) return Number(a) - Number(b);
    return na ? -1 : nb ? 1 : 0;   // anos primeiro; as notas ("_leia") ficam onde estavam, no fim
  });
  for (const k of ordenadas) novaSerie[k] = k === anoTexto ? registro : json[serie][k];

  const novo = {};
  for (const k of Object.keys(json)) novo[k] = k === serie ? novaSerie : json[k];
  novo.atualizado = `${String(hoje.dia).padStart(2, '0')} ${MESES_PT[hoje.mes]} ${hoje.ano}`;

  return { novo, antes, depois, anoNovo: !existente, serie, ano: anoTexto, entraNoDados: ENTRAM_NO_DADOS.has(serie) };
}

// O arquivo é sempre gravado do mesmo jeito, para que cada alteração apareça
// no histórico do repositório como a linha que mudou, e não o arquivo inteiro.
const serializar = (json) => JSON.stringify(json, null, 2) + '\n';

module.exports = { SERIES, SITUACOES, ROTULOS, ENTRAM_NO_DADOS, ErroInstitucional, camposDaSerie, descrever, aplicar, serializar };
