const { chromium } = require('playwright');
require('dotenv').config();
const trava = require('./trava-sigaa');

// O endereço de retorno (service) precisa ser HTTPS. Com http, o SIGAA recusa a
// sessão e nunca chega a vinculos.jsf (descoberto em 29/09/2026).
const URL_VINCULOS = 'https://sigaa.ufra.edu.br/sigaa/vinculos.jsf';
const URL_SSO = 'https://autenticacao.ufra.edu.br/sso-server/login'
  + '?service=https%3A%2F%2Fsigaa.ufra.edu.br%2Fsigaa%2Flogin%2Fcas';

// Quantas vezes tentar quando o nó do cluster recusa a conta (ver comentário em
// `login`). Cada tentativa abre um navegador limpo, então cai num sorteio novo.
const TENTATIVAS = Number(process.env.SIGAA_LOGIN_TENTATIVAS) || 6;
const ESPERA_ENTRE_TENTATIVAS_MS = Number(process.env.SIGAA_LOGIN_ESPERA_MS) || 5000;

// O que a tela mostra depois de enviar usuário e senha. Função PURA (só texto),
// testada em tests/login-deteccao.test.js.
//   'vinculos'   → deu certo, estamos na tela de escolha de vínculo
//   'bloqueado'  → este nó recusou a conta ("não possui conta ativa")
//   'indefinido' → ainda navegando; quem chama continua esperando
function classificarTelaPosLogin(url, textoDaPagina) {
  const texto = String(textoDaPagina || '');
  if (/\/vinculos\.jsf/i.test(String(url || ''))) return 'vinculos';
  if (/ACESSO BLOQUEADO|N[ÃA]O POSSUI CONTA ATIVA/i.test(texto)) return 'bloqueado';
  if (/Escolha seu v[ií]nculo/i.test(texto)) return 'vinculos';
  return 'indefinido';
}

// O rodapé do SIGAA identifica qual máquina do cluster respondeu (sigaa1.sigaa1,
// sigaa2.sigaa2, ...). Guardamos isso no log porque o bloqueio varia por máquina.
function noDoCluster(textoDaPagina) {
  const m = String(textoDaPagina || '').match(/(sigaa\d+\.sigaa\d+)/i);
  return m ? m[1] : null;
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Observa a página até ela decidir entre sucesso e bloqueio — ou até o prazo.
// Diferente de `waitForURL`, não gasta 60s quando a resposta já veio negativa.
async function esperarDesfecho(page, prazoMs = 45000) {
  const limite = Date.now() + prazoMs;
  let ultimoTexto = '';
  while (Date.now() < limite) {
    ultimoTexto = await page.locator('body').innerText().catch(() => '');
    const desfecho = classificarTelaPosLogin(page.url(), ultimoTexto);
    if (desfecho !== 'indefinido') return { desfecho, texto: ultimoTexto };
    await dormir(1000);
  }
  return { desfecho: 'indefinido', texto: ultimoTexto };
}

// Uma tentativa completa: abre o navegador, autentica e devolve o desfecho.
// Em caso de bloqueio/timeout fecha o navegador — quem chama decide se insiste.
async function tentarLogin() {
  const browser = await chromium.launch({
    headless: process.env.HEADFUL !== '1',
    slowMo: process.env.HEADFUL === '1' ? 800 : 500,
  });
  try {
    const page = await browser.newPage();
    await page.goto(URL_SSO, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.fill('#username', process.env.SIGAA_USUARIO);
    await page.fill('#password', process.env.SIGAA_SENHA);
    await page.locator('#password').press('Enter', { timeout: 60000 });

    const { desfecho, texto } = await esperarDesfecho(page);
    if (desfecho === 'vinculos') return { browser, page, no: noDoCluster(texto) };

    const no = noDoCluster(texto);
    await browser.close();
    return { browser: null, page: null, no, desfecho };
  } catch (e) {
    await browser.close().catch(() => {});
    return { browser: null, page: null, no: null, desfecho: 'erro', erro: e.message };
  }
}

// Porta de entrada de TODO robô — e por isso o lugar da trava. Antes de abrir o
// navegador, pede a chave do SIGAA (src/automation/trava-sigaa.js); se outro
// robô estiver lá dentro, espera a vez. A chave é devolvida quando o navegador
// desta sessão fecha (ou cai), que é exatamente quando o robô sai do SIGAA.
async function login() {
  const chave = await trava.adquirir();
  if (!chave.ok) {
    throw new Error(
      `SIGAA ocupado por outro robô ("${chave.ocupadaPor}", desde ${chave.desde}). `
      + `Só um robô pode usar o SIGAA por vez — tente de novo quando ele terminar.`
    );
  }
  try {
    const sessao = await entrarNoSigaa();
    sessao.browser.once('disconnected', () => { trava.liberar(); });
    return sessao;
  } catch (e) {
    await trava.liberar();
    throw e;
  }
}

async function entrarNoSigaa() {
  // Por que insistir: o SIGAA da UFRA responde por várias máquinas (sigaa1,
  // sigaa2, sigaa3...) e nem todas reconhecem a conta — umas devolvem "ACESSO
  // BLOQUEADO: o login informado não possui conta ativa no sistema" enquanto
  // outras entram normalmente, com a MESMA credencial, no mesmo minuto
  // (confirmado em 29/09/2026: navegador entrou por sigaa3; robô foi barrado em
  // sigaa1 e sigaa2). Como cada tentativa cai num sorteio novo, repetir resolve.
  // Se TODAS as tentativas forem barradas, aí sim é problema de conta/STIC.
  let sessao = null;
  const barrados = [];

  for (let i = 1; i <= TENTATIVAS; i++) {
    sessao = await tentarLogin();
    if (sessao.browser) {
      if (i > 1) console.log(`Login aceito na tentativa ${i} (nó ${sessao.no || '?'}).`);
      break;
    }
    barrados.push(sessao.no || sessao.desfecho || '?');
    console.log(`  [login] tentativa ${i}/${TENTATIVAS} recusada por ${sessao.no || sessao.desfecho}`
      + (i < TENTATIVAS ? ` — nova tentativa em ${ESPERA_ENTRE_TENTATIVAS_MS / 1000}s` : ''));
    if (i < TENTATIVAS) await dormir(ESPERA_ENTRE_TENTATIVAS_MS);
  }

  if (!sessao || !sessao.browser) {
    throw new Error(
      `SIGAA recusou o login em ${TENTATIVAS} tentativas (${barrados.join(', ')}). `
      + `A conta pode estar realmente inativa — conferir entrando pelo navegador. `
      + `Se o navegador entrar, é inconsistência entre as máquinas do SIGAA (assunto para a STIC).`
    );
  }

  const { browser, page } = sessao;

  // Clicar no vínculo da PROEX — busca por TEXTO do link (não por posição).
  // Posição (`vinculo=1`) é frágil: se a UFRA adicionar outro vínculo à frente,
  // o robô entraria silenciosamente na unidade errada. Na tela, o vínculo da
  // PROEX aparece como "Lotação: PRÓ-REITORIA DE EXTENSÃO" (a sigla "PROEX" NÃO
  // aparece). O regex tolera acento/hífen e distingue da "Divisão de Esporte".
  // `esperarDesfecho` devolve 'vinculos' assim que a URL vira vinculos.jsf — o
  // que pode acontecer ANTES da tabela de vínculos chegar ao DOM. Como `count()`
  // responde na hora (não espera), a conta dava 0 e o robô morria com
  // "nenhum link com href=escolhaVinculo" numa tela que estava correta
  // (reproduzido duas vezes em 04/11/2026). Esperar não basta: às vezes a
  // tabela não vem nessa resposta e só aparece ao recarregar vinculos.jsf —
  // é o que a descoberta já fazia por conta própria. Isso importa muito no
  // detalhamento, que renova o login a cada 40 ações: uma falha aqui derrubava
  // uma coleta de horas.
  const vinculos = page.locator('a[href*="escolhaVinculo"]');
  const proex = vinculos.filter({ hasText: /PR[ÓO].?REITORIA\s+DE\s+EXTENS[ÃA]O/i }).first();
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    await vinculos.first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
    // O aviso de cookies é um overlay que pode cobrir os links de vínculo.
    await page.evaluate(() => {
      const d = document.getElementById('sigaa-cookie-consent');
      if (d) { try { d.close(); } catch (e) { /* noop */ } d.remove(); }
    }).catch(() => {});
    if ((await proex.count()) > 0) break;
    if (tentativa < 3) {
      console.log(`  [login] tela de vínculos veio sem a lista — recarregando (${tentativa}/2)`);
      await page.goto(URL_VINCULOS, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1500);
    }
  }
  if ((await proex.count()) === 0) {
    const encontrados = (await vinculos.allTextContents()).map(s => s.trim()).filter(Boolean);
    throw new Error(
      `Vinculo da Pro-Reitoria de Extensao nao encontrado na tela de vinculos. `
      + `Vinculos disponiveis: ${encontrados.length ? encontrados.join(' | ') : '(nenhum link com href=escolhaVinculo)'}`
    );
  }
  await proex.click({ timeout: 60000 });

  // Aguardar carregamento do módulo selecionado
  await page.waitForLoadState('networkidle');

  console.log('Login realizado com sucesso.');
  return { browser, page };
}

module.exports = { login, classificarTelaPosLogin, noDoCluster };
