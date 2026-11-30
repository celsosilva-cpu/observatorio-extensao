// Perfil de quem COORDENA as ações de extensão (página quem-conduz.html).
//
// Cruza o nome do coordenador com o registro funcional da UFRA (sexo e cor/raça
// autodeclarados) e devolve SOMENTE CONTAGENS. Função pura: não lê arquivo, não
// acessa rede, não toca no DOM — testável em Node (tests/coordenacao.test.js).
//
// PRIVACIDADE — a razão de este módulo existir separado:
//   O dados.json publicado já traz o NOME do coordenador de cada ação. Se a cor
//   fosse publicada por ação, bastaria juntar as duas colunas para obter a raça
//   de um servidor identificado. Por isso a saída daqui é agregada, e um teste
//   verifica que nenhum nome sobrevive no resultado.
//
// Definições (docs/conceitos-observatorio.md):
//   identificado = nome do coordenador casou com o registro funcional
//   pessoas × ações = quem coordena 5 ações é 1 pessoa e 5 ações
//   negras e negros = pretas + pardas (critério IBGE)
//   Não informado = categoria própria; nunca redistribuída nem tirada do total

// "Letícia de Abreu Faria" e "LETÍCIA DE ABREU FARIA" viram a mesma chave.
function normalizarNome(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Padrão IBGE. "NEGRA" existe na base fora do padrão (2 pessoas) e vira Preta.
// Qualquer coisa não reconhecida vira "Não informado" — categoria visível, que
// NUNCA é redistribuída entre as demais.
const RACAS = {
  BRANCA: 'Branca',
  PRETA: 'Preta',
  NEGRA: 'Preta',
  PARDA: 'Parda',
  AMARELA: 'Amarela',
  INDIGENA: 'Indígena',
};

function normalizarRaca(s) {
  return RACAS[normalizarNome(s)] || 'Não informado';
}

const TIPOS = ['CURSO', 'EVENTO', 'PRODUTO'];

// Menor contagem de negras que pode ser publicada no recorte por vínculo.
const MINIMO_FATIA_VINCULO = 5;

/**
 * Cruza as ações de UM ano com o registro funcional e devolve só contagens.
 *
 * @param {Array}  acoes    ações do dados.json: { ano, tipo, campus, coord, ods, pubs }
 * @param {Object} rh       { NOME NORMALIZADO: { sexo: 'F'|'M', raca, vinculo } }
 * @param {Array}  publicos legenda de públicos do dados.json: [{ nome, eixo }]
 */
function cruzarCoordenacao(acoes, rh, publicos) {
  const RH = rh || {};
  const zeroSexo = () => ({ F: 0, M: 0 });

  const pessoasVistas = new Set();      // todo mundo que coordenou
  const pessoasIdent = new Set();       // ... e que casou com o RH
  // Recorte do PA8 do IBEU: a fórmula fala de PROGRAMAS E PROJETOS, não de
  // qualquer ação. Guardamos à parte quem coordenou essas duas modalidades
  // para que o indicador seja calculado no recorte certo, e não num parecido.
  const pessoasPP = new Set();
  const sexoAcoes = zeroSexo();
  const porTipo = {};
  TIPOS.forEach((t) => { porTipo[t] = zeroSexo(); });
  const porCampus = {};
  let acoesIdentificadas = 0;

  acoes.forEach((a) => {
    const chave = normalizarNome(a.coord);
    if (!chave) return;                 // ação sem coordenador: nada a cruzar
    pessoasVistas.add(chave);

    const reg = RH[chave];
    if (!reg) return;                   // coordenador fora do RH (ex.: saiu da UFRA)
    pessoasIdent.add(chave);
    acoesIdentificadas++;
    if (a.tipo === 'PROGRAMA' || a.tipo === 'PROJETO') pessoasPP.add(chave);

    const s = reg.sexo;
    if (s !== 'F' && s !== 'M') return; // registro sem sexo: conta como identificado, não entra no recorte
    sexoAcoes[s]++;
    if (porTipo[a.tipo]) porTipo[a.tipo][s]++;
    const c = a.campus || 'Não informado';
    if (!porCampus[c]) porCampus[c] = zeroSexo();
    porCampus[c][s]++;
  });

  // pessoas: cada coordenador conta UMA vez, por mais ações que tenha
  const sexoPessoas = zeroSexo();
  pessoasIdent.forEach((chave) => {
    const s = RH[chave].sexo;
    if (s === 'F' || s === 'M') sexoPessoas[s]++;
  });

  // ── cor/raça: conta PESSOAS identificadas ────────────────────────────────
  const raca = {};
  const vinculo = {};
  const porVinculoBruto = {};
  pessoasIdent.forEach((chave) => {
    const reg = RH[chave];
    const r = reg.raca || 'Não informado';
    const v = reg.vinculo || 'Não informado';
    raca[r] = (raca[r] || 0) + 1;
    vinculo[v] = (vinculo[v] || 0) + 1;
    if (!porVinculoBruto[v]) porVinculoBruto[v] = {};
    porVinculoBruto[v][r] = (porVinculoBruto[v][r] || 0) + 1;
  });
  const negras = (raca['Parda'] || 0) + (raca['Preta'] || 0);

  // Recorte por vínculo: publica-se SÓ o que a página usa — quantas pessoas
  // (n) e quantas negras. Até 30/11/2026 saía também a repartição por categoria
  // ("fatias"), com as menores que 5 somadas em "Outras". A intenção era
  // proteger, mas a conta voltava por subtração, de dois jeitos:
  //   - dentro do vínculo: negras 9 − Parda 8 = Preta 1;
  //   - entre vínculos: total do ano − Docentes = Técnicos, categoria a categoria
  //     (só há dois vínculos, então um é sempre o complemento do outro).
  // Com 17 técnicos coordenando e o nome de todos publicado, isso reduzia cor ou
  // raça — dado sensível — a um grupo de uma pessoa. Nenhuma página lia as
  // fatias; saíram. O que não é publicado não pode ser recomposto.
  //
  // `negras` de 1 a 4 também não sai. E como o total do ano é público, esconder
  // um vínculo só e mostrar o outro devolveria o escondido: se um precisa de
  // proteção, os dois ficam protegidos.
  const racaPorVinculo = {};
  Object.keys(porVinculoBruto).forEach((v) => {
    const bruto = porVinculoBruto[v];
    racaPorVinculo[v] = { n: vinculo[v], negras: (bruto['Parda'] || 0) + (bruto['Preta'] || 0) };
  });
  const pequeno = (n) => n > 0 && n < MINIMO_FATIA_VINCULO;
  if (Object.values(racaPorVinculo).some((d) => pequeno(d.negras))) {
    Object.values(racaPorVinculo).forEach((d) => { d.negras = null; d.protegido = true; });
  }

  // ── extensionistas por vínculo ────────────────────────────────────
  // Numeradores do PA8 (docentes) e do PA9 (técnicos) do IBEU. Conta PESSOAS
  // distintas, nunca participações: quem coordenou dez ações conta uma vez.
  // Só entra quem casou com o registro funcional — é o que permite dizer o
  // vínculo. `emPP` é o recorte de programas e projetos, que o PA8 exige.
  const extensionistas = { docentes: 0, taes: 0, docentesEmPP: 0, taesEmPP: 0 };
  pessoasIdent.forEach((chave) => {
    const v = (RH[chave] || {}).vinculo;
    if (v === 'Docente') { extensionistas.docentes++; if (pessoasPP.has(chave)) extensionistas.docentesEmPP++; }
    if (v === 'TAE') { extensionistas.taes++; if (pessoasPP.has(chave)) extensionistas.taesEmPP++; }
  });

  // ── o que a ação DECLARA sobre gênero ────────────────────────────────────
  // Degrau "declaração" da escada da evidência, separado do registro funcional.
  // Conta TODAS as ações do ano: o ODS é atributo da ação, não de quem coordena.
  const iMulheres = (publicos || []).findIndex((p) => p && p.nome === 'Mulheres');
  const temOds5 = (a) => (a.ods || []).some((o) => /^5\s/.test(String(o)));
  const temPublicoMulheres = (a) => iMulheres >= 0 && (a.pubs || []).includes(iMulheres);

  const declarado = { ods5: 0, publicoMulheres: 0, ambos: 0 };
  acoes.forEach((a) => {
    const o = temOds5(a);
    const m = temPublicoMulheres(a);
    if (o) declarado.ods5++;
    if (m) declarado.publicoMulheres++;
    if (o && m) declarado.ambos++;
  });

  return {
    acoes: acoes.length,
    coordenadores: pessoasVistas.size,
    identificados: pessoasIdent.size,
    acoesIdentificadas,
    sexo: { pessoas: sexoPessoas, acoes: sexoAcoes },
    porTipo,
    porCampus,
    raca,
    negras,
    vinculo,
    extensionistas,
    racaPorVinculo,
    declarado,
  };
}

module.exports = { normalizarNome, normalizarRaca, cruzarCoordenacao };
