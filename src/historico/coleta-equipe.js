// Coleta da lista NOMINAL de equipe e público alvo das ações (tabela acao_pessoa).
//
// É a "coleta de membros": a coleta de ações traz QUANTAS pessoas há em cada
// equipe, mas não QUEM são — e sem os nomes o site não consegue contar pessoa
// distinta, nem separar por sexo, nem cruzar com o perfil dos estudantes.
//
// Este módulo é o motor. Quem o chama:
//   · scripts/coletar-equipe.js — pela linha de comando, na máquina de quem opera;
//   · src/historico/orquestrador.js — pelo botão "Membros" da área restrita.
//
// RETOMÁVEL: pula o que já está em acao_pessoa. Se a sessão cair ou o serviço
// reiniciar, é só pedir de novo — continua de onde parou.
//
// UM ROBÔ POR VEZ: o SIGAA não aguenta duas sessões do mesmo usuário mexendo no
// módulo de extensão ao mesmo tempo. Quem chama cuida da trava.

const TIPOS_PADRAO = ['PROGRAMA', 'PROJETO'];
const PAUSA_MS = 1200;          // respiro entre ações, para não martelar o SIGAA

// UMA FILA INTEIRA FALHANDO NÃO É DADO, É PANE.
// Uma ação some da tela de membros de vez em quando, e isso é normal. Doze
// seguidas sem gravar nada, não: aí caiu alguma coisa — a sessão do SIGAA, a
// rede, ou o Supabase. Em 09/11/2026 as duas primeiras varreduras morreram
// assim, uma depois de 240 ações moendo à toa e outra com "fetch failed" no
// banco; nenhuma avisou.
//
// A primeira versão desta trava só abortava. Abortar perde a noite: a varredura
// leva uma dúzia de horas e ninguém está olhando às 3h. Agora ela ESPERA,
// RELIGA e CONTINUA de onde parou — a espera é o que importa, porque queda de
// rede e banco hibernando se resolvem sozinhos em minutos. Só desiste depois de
// cinco tentativas, para não ficar num laço eterno se a conta estiver bloqueada
// de verdade.
const LIMITE_SEGUIDAS = 12;
const MAX_RELIGADAS = 5;
const ESPERA_MS = 120000;

// Lê em páginas: o cliente do Supabase corta em 1.000 linhas por consulta, e
// silenciosamente — sem paginar, uma base maior vira uma coleta incompleta que
// ninguém percebe.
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

// Quais ações entram no recorte. filtros: { codigos?: [..], tipos?: [..], ano?: n }
// tipos = ['TODOS'] não filtra modalidade (a varredura completa).
async function escolherAcoes(client, { codigos, tipos, ano } = {}) {
  if (Array.isArray(codigos) && codigos.length) return codigos.map((c) => String(c).trim()).filter(Boolean);
  const lista = (Array.isArray(tipos) && tipos.length ? tipos : TIPOS_PADRAO).map((t) => String(t).trim().toUpperCase());
  let q = client.from('bi_acoes').select('codigo, tipo, ano').order('codigo');
  if (!lista.includes('TODOS')) q = q.in('tipo', lista);
  if (ano) q = q.eq('ano', parseInt(ano, 10));
  const linhas = await lerTudo(q);
  return linhas.map((l) => l.codigo).filter(Boolean);
}

async function jaColetadas(client) {
  const linhas = await lerTudo(client.from('acao_pessoa').select('codigo').order('codigo'));
  return new Set(linhas.map((l) => l.codigo));
}

// O que há por fazer, sem abrir o SIGAA. Devolve { todas, fila, pendentes }.
// O número de já coletadas sai da tabela, nunca da diferença para a fila: com
// `limite` a diferença inclui o que foi apenas CORTADO.
async function planejar(client, filtros = {}, { refazer = false, limite = 0 } = {}) {
  const todas = await escolherAcoes(client, filtros);
  const feitas = refazer ? new Set() : await jaColetadas(client);
  let fila = todas.filter((c) => !feitas.has(c));
  const pendentes = fila.length;
  if (limite > 0) fila = fila.slice(0, limite);
  return { todas, fila, pendentes };
}

// Percorre a fila. `deps` existe para os testes trocarem o robô e o banco.
async function coletar({ client, fila, log = () => {}, onProgresso = () => {}, deps = {} }) {
  const login = deps.login || require('../automation/login').login;
  const extrair = deps.extrair || require('./detalhamento').extrairContagensMembros;
  const gravar = deps.gravar || require('./participantes/gravar-equipe').gravarEquipe;
  const dormir = deps.dormir || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const pausaMs = deps.pausaMs ?? PAUSA_MS;
  const esperaMs = deps.esperaMs ?? ESPERA_MS;

  const resumo = { ok: 0, semLista: 0, naoLocalizada: 0, erro: 0, pessoas: 0, religadas: 0, total: fila.length };
  if (!fila.length) return resumo;

  let sessao = await login();
  let seguidas = 0;
  const avisar = (feitos) => onProgresso({ total: fila.length, feitos, erros: resumo.erro + resumo.naoLocalizada });

  async function religar(motivo) {
    if (resumo.religadas >= MAX_RELIGADAS) {
      log(`── DESISTINDO: ${motivo}, e já religuei ${resumo.religadas}x sem resolver. ──`);
      log('Peça de novo mais tarde: a coleta retoma de onde parou.');
      return false;
    }
    resumo.religadas++;
    log(`── ${motivo}. Esperando ${esperaMs / 1000}s e religando (${resumo.religadas}/${MAX_RELIGADAS}) ──`);
    try { await sessao.browser.close(); } catch (e) { /* já estava fechado */ }
    await dormir(esperaMs);
    try {
      sessao = await login();
    } catch (e) {
      log(`── o religamento falhou: ${e.message} ──`);
      return false;
    }
    log('── religado; continuando de onde parou ──');
    seguidas = 0;
    return true;
  }

  try {
    avisar(0);
    for (let i = 0; i < fila.length; i++) {
      const codigo = fila[i];
      const prefixo = `(${i + 1}/${fila.length}) ${codigo}`;
      try {
        const r = await extrair(sessao.page, codigo, () => {});

        // "Não localizada" não é ação sem equipe: é ação que o robô não
        // conseguiu abrir. Gravar zero aqui faria uma falha de navegação
        // parecer uma equipe vazia — e as duas são indistinguíveis depois.
        if (r.naoLocalizada) {
          resumo.naoLocalizada++;
          seguidas++;
          log(`${prefixo} — não localizada na tela de membros, PULADA (não gravei nada)`);
          if (seguidas >= LIMITE_SEGUIDAS) {
            if (!(await religar(`${seguidas} ações seguidas sem abrir`))) break;
            resumo.naoLocalizada--;   // esta vai ser tentada de novo
            i--;
          }
          avisar(i + 1);
          continue;
        }

        seguidas = 0;
        const grav = await gravar(client, codigo, r.linhas || []);
        resumo.pessoas += grav.gravadas;
        if (grav.gravadas === 0) {
          resumo.semLista++;
          // `preservado` quer dizer que havia (ou podia haver) lista gravada e
          // nada foi apagado. Ver gravar-equipe.js: vazio não apaga.
          log(`${prefixo} — sem ninguém nas duas listas${grav.preservado ? ' (o que havia foi preservado)' : ''}`);
        }
        else { resumo.ok++; log(`${prefixo} — equipe ${grav.membros} · público ${grav.publico}`); }
      } catch (e) {
        resumo.erro++;
        seguidas++;
        log(`${prefixo} — ERRO: ${e.message}`);
        if (seguidas >= LIMITE_SEGUIDAS) {
          if (!(await religar(`${seguidas} ações seguidas sem gravar`))) break;
          resumo.erro--;              // esta vai ser tentada de novo
          i--;
        }
      }
      avisar(i + 1);
      if (pausaMs > 0) await dormir(pausaMs);
    }
  } finally {
    try { await sessao.browser.close(); } catch (e) { /* já fechado pelo religar */ }
  }
  return resumo;
}

module.exports = { TIPOS_PADRAO, LIMITE_SEGUIDAS, MAX_RELIGADAS, lerTudo, escolherAcoes, jaColetadas, planejar, coletar };
