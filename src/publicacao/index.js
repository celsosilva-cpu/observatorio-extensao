// Publicação do site pelo servidor.
//
// O site público é uma FOTO da base: arquivos .json em site/observatorio/ — e,
// desde o feed, os retratos de quem coordena, em retratos/ — que o GitHub Pages
// serve. Publicar é tirar a foto de novo e gravá-la no
// repositório. Até aqui só a máquina de quem opera fazia isso; este módulo faz
// o mesmo no servidor de coleta, ao fim de cada coleta ou a pedido.
//
// O QUE ACONTECE, na ordem:
//   1. SINCRONIZAR  traz do repositório os .json de site/observatorio que
//                   estiverem diferentes aqui. O servidor não é reiniciado a
//                   cada publicação (railway.json), então a cópia dele envelhece;
//                   e alguns desses arquivos são ENTRADA dos geradores.
//   2. GERAR        roda os mesmos geradores que a máquina de quem opera
//                   roda, na mesma ordem, lendo o RH e o perfil dos estudantes
//                   das tabelas privadas.
//   3. CONFERIR     compara com o que está publicado. Se nada mudou além do
//                   carimbo de hora, não publica. Se o resultado encolheu de um
//                   jeito que nenhuma coleta explica, RECUSA — é mais provável
//                   uma leitura quebrada do banco do que a realidade.
//   4. GRAVAR       um único commit no ramo principal, só com os arquivos da
//                   lista abaixo. O GitHub Pages republica sozinho.
//
// O QUE PODE SER GRAVADO é uma lista fechada (SAIDAS). Nada fora dela vai para o
// repositório, que é público — nem que um gerador passe a escrever outra coisa.
//
// PRECISA de duas variáveis no ambiente, e sem elas fica DESLIGADA (não falha:
// só não publica, e diz o que falta):
//   GITHUB_TOKEN_SITE  token com permissão de escrita em "Contents" SÓ neste
//                      repositório;
//   CPF_HASH_KEY       a mesma chave da máquina de quem opera, para ligar a
//                      tabela de perfil (que não tem nomes) às equipes.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PASTA = 'site/observatorio';
const SAIDAS_FIXAS = ['dados.json', 'curricularizacao.json', 'envolvidos.json', 'coordenacao.json',
  'perfil-equipes.json', 'pos-em-equipes.json', 'feed.json'];
// A única coisa publicada que não é .json: o retrato de quem coordena as ações
// da agenda, copiado do portal público do SIGAA e encolhido
// (scripts/baixar-retratos.js). O molde é fechado de propósito — pasta fixa,
// nome só de algarismos, extensão .png — para que nenhum outro arquivo entre no
// repositório, que é público, por descuido de um gerador.
const EH_RETRATO = /^retratos\/\d+\.png$/;
// As páginas de cada ação da agenda (scripts/gerar-paginas-acao.js): a de
// passagem, que é o link compartilhado (a/), e a completa (acao/). Mesmo molde
// fechado: pasta fixa, nome só de algarismos, extensão .html.
const EH_PAGINA_DE_ACAO = /^(a|acao)\/\d+\.html$/;
const ehSaida = (relativo) => SAIDAS_FIXAS.includes(relativo) || /^resumos\/\d{4}\.json$/.test(relativo)
  || EH_RETRATO.test(relativo) || EH_PAGINA_DE_ACAO.test(relativo);
// Arquivos do site mantidos por gente, que a área restrita pode ler e gravar.
const EDITAVEIS = ['institucional.json'];

// A ordem importa: o perfil dos estudantes é ENTRADA dos dados do site, e os
// dados do site são entrada dos outros dois.
const GERADORES = [
  { nome: 'perfil dos estudantes', args: ['scripts/nivel-perfil-discente.js', '--exportar'] },
  { nome: 'dados do site', args: ['scripts/gerar-dados-observatorio.js'] },
  { nome: 'pessoas envolvidas', args: ['scripts/gerar-envolvidos.js'] },
  { nome: 'quem conduz', args: ['scripts/gerar-coordenacao.js'] },
  // O feed lê a tabela da agenda, que o robô das 8h atualiza; entra aqui para
  // que toda publicação leve junto a agenda do dia. Os retratos vêm ANTES
  // porque o feed só aponta para o rosto que já estiver gravado no site. Desde
  // 06/12/2026 entram os da equipe inteira, no máximo 200 novos por rodada.
  { nome: 'retratos da equipe', args: ['scripts/baixar-retratos.js'] },
  { nome: 'feed da agenda', args: ['scripts/gerar-feed.js'] },
  // A ficha que o feed abre ao toque. Lê dados.json, não o banco, e por isso
  // vem depois dele — e depois do feed, para estarem sempre do mesmo dia.
  { nome: 'ficha do feed', args: ['scripts/gerar-feed-detalhes.js'] },
  // Quem está na equipe de cada ação da agenda. Vem depois dos retratos,
  // porque só põe rosto no que já está gravado em site/observatorio/retratos.
  { nome: 'equipes do feed', args: ['scripts/gerar-feed-equipes.js'] },
  // Uma página por ação da agenda: a de passagem (o link compartilhado) e a
  // completa. Vem por último porque lê o feed, a ficha e os resumos. Sem
  // imagens: aqui não se fotografa nada; capa sem imagem usa a padrão.
  { nome: 'páginas das ações', args: ['scripts/gerar-paginas-acao.js', '--sem-imagens'] },
];
// No servidor não há planilha nem arquivo de perfil; forçar as tabelas deixa
// isso explícito, e EXIGIR_RH faz o gerador parar em vez de publicar tudo
// "estimado" se o registro funcional não puder ser lido.
// TZ: o servidor vive no horário universal; sem isto, o "atualizado em" do site
// viraria o dia seguinte toda noite depois das 21h de Belém. Nenhum DADO pode
// depender do fuso (ver mes-do-inicio.js) — isto acerta só os carimbos.
const AMBIENTE_DOS_GERADORES = { RH_FONTE: 'tabela', PERFIL_FONTE: 'tabela', OBSERVATORIO_EXIGIR_RH: '1', TZ: 'America/Belem' };

const CARIMBOS = new Set(['geradoEm', 'atualizado', 'gerado']);
const QUEDA_MAXIMA = 0.10;   // o total de ações não pode encolher mais que isso de uma publicação para a outra

// O identificador que o git dá a um arquivo: permite saber se a cópia daqui é
// igual à do repositório sem baixar nada.
const shaDeBlob = (conteudo) => crypto.createHash('sha1')
  .update(`blob ${conteudo.length}\0`).update(conteudo).digest('hex');

function semCarimbos(v) {
  if (Array.isArray(v)) return v.map(semCarimbos);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) if (!CARIMBOS.has(k)) o[k] = semCarimbos(v[k]);
    return o;
  }
  return v;
}
// Dois .json dizem a mesma coisa, ignorando só a hora em que foram gerados?
function mesmoConteudo(a, b) {
  if (!a || !b) return false;
  if (a.equals(b)) return true;
  try {
    return JSON.stringify(semCarimbos(JSON.parse(a.toString('utf8')))) === JSON.stringify(semCarimbos(JSON.parse(b.toString('utf8'))));
  } catch (_) { return false; }
}

// Roda um gerador como processo separado: se ele estourar a memória ou travar,
// não leva o servidor junto.
function rodarProcesso(raiz, args, ambiente, limiteMs = 15 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const filho = spawn(process.execPath, args, { cwd: raiz, env: { ...process.env, ...ambiente }, stdio: ['ignore', 'pipe', 'pipe'] });
    let saida = '';
    const guardar = (d) => { saida = (saida + d.toString('utf8')).slice(-4000); };
    filho.stdout.on('data', guardar);
    filho.stderr.on('data', guardar);
    const relogio = setTimeout(() => { filho.kill('SIGKILL'); }, limiteMs);
    filho.on('error', (e) => { clearTimeout(relogio); reject(e); });
    filho.on('close', (codigo) => {
      clearTimeout(relogio);
      if (codigo === 0) return resolve(saida);
      const ultimas = saida.trim().split('\n').slice(-3).join(' | ');
      reject(new Error(`parou com código ${codigo}: ${ultimas || 'sem mensagem'}`));
    });
  });
}

function criarPublicador({
  token = (process.env.GITHUB_TOKEN_SITE || '').trim(),
  chaveDePerfil = (process.env.CPF_HASH_KEY || '').trim(),
  repo = process.env.SITE_REPO || 'observatorio-ufra/observatorio-ufra.github.io',
  ramo = process.env.SITE_RAMO || 'main',
  raiz = path.join(__dirname, '..', '..'),
  buscar = fetch,
  rodar = rodarProcesso,
  agora = () => new Date(),
  log = console,
} = {}) {
  let emAndamento = null;   // { desde, motivo, etapa }
  let ultima = null;        // o resultado da última tentativa, para a tela

  function situacao() {
    const faltando = [];
    if (!token) faltando.push('GITHUB_TOKEN_SITE');
    if (!chaveDePerfil) faltando.push('CPF_HASH_KEY');
    // A impressão da chave de embaralhamento (não a chave): quem opera compara
    // com a da própria máquina para saber se colou a chave certa.
    const chave = require('../historico/perfil-discente-tabela').impressaoDaChave(chaveDePerfil);
    return { ligada: faltando.length === 0, faltando, emAndamento, ultima, chave };
  }

  // ── GitHub ────────────────────────────────────────────────────────────────
  // As mensagens de erro nunca levam cabeçalho nem corpo do pedido: é onde o
  // token está.
  async function gh(metodo, caminho, corpo) {
    const resposta = await buscar(`https://api.github.com/repos/${repo}/${caminho}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'observatorio-coleta',
        ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(60000),
    });
    if (!resposta.ok) {
      const erro = new Error(`GitHub respondeu ${resposta.status} em ${metodo} ${caminho.split('?')[0]}`);
      erro.status = resposta.status;
      throw erro;
    }
    return resposta.json();
  }

  async function retratoDoRepositorio() {
    const ref = await gh('GET', `git/ref/heads/${ramo}`);
    const commit = await gh('GET', `git/commits/${ref.object.sha}`);
    const arvore = await gh('GET', `git/trees/${commit.tree.sha}?recursive=1`);
    if (arvore.truncated) throw new Error('a listagem do repositório veio cortada; não dá para publicar com segurança');
    const arquivos = new Map();   // caminho relativo a PASTA → sha
    for (const e of arvore.tree) {
      if (e.type !== 'blob' || !e.path.startsWith(PASTA + '/')) continue;
      const relativo = e.path.slice(PASTA.length + 1);
      // Os retratos entram aqui para que o servidor, que começa com o disco
      // vazio a cada implantação, não vá buscar de novo no SIGAA o que já está
      // publicado.
      if (e.path.endsWith('.json') || EH_RETRATO.test(relativo)) arquivos.set(relativo, e.sha);
    }
    return { cabeca: ref.object.sha, arvore: commit.tree.sha, arquivos };
  }

  const caminhoLocal = (relativo) => path.join(raiz, PASTA, ...relativo.split('/'));
  const lerLocal = (relativo) => { try { return fs.readFileSync(caminhoLocal(relativo)); } catch (_) { return null; } };

  // 1. Deixa os .json daqui iguais aos do repositório.
  async function sincronizar(retrato) {
    let baixados = 0;
    for (const [relativo, sha] of retrato.arquivos) {
      const local = lerLocal(relativo);
      if (local && shaDeBlob(local) === sha) continue;
      const blob = await gh('GET', `git/blobs/${sha}`);
      const conteudo = Buffer.from(blob.content, blob.encoding || 'base64');
      fs.mkdirSync(path.dirname(caminhoLocal(relativo)), { recursive: true });
      fs.writeFileSync(caminhoLocal(relativo), conteudo);
      baixados++;
    }
    return baixados;
  }

  function saidasLocais() {
    const lista = [...SAIDAS_FIXAS];
    for (const pasta of ['resumos', 'retratos', 'a', 'acao']) {
      try {
        for (const f of fs.readdirSync(caminhoLocal(pasta))) if (ehSaida(`${pasta}/${f}`)) lista.push(`${pasta}/${f}`);
      } catch (_) { /* pasta ainda não existe */ }
    }
    return lista;
  }

  // 3. A trava contra publicar um site encolhido por engano.
  function conferirEncolhimento(antes, depois) {
    if (!antes) return;
    let a, d;
    try { a = JSON.parse(antes.toString('utf8')); d = JSON.parse(depois.toString('utf8')); }
    catch (_) { throw new Error('o dados.json gerado não é um JSON válido'); }
    const na = (a.acoes || []).length, nd = (d.acoes || []).length;
    if (na > 0 && nd < na * (1 - QUEDA_MAXIMA)) {
      throw new Error(`o site passaria de ${na} para ${nd} ações (queda maior que ${QUEDA_MAXIMA * 100}%). Isso parece leitura incompleta do banco, não coleta; nada foi publicado.`);
    }
    const sumiram = (a.anos || []).filter((ano) => !(d.anos || []).includes(ano));
    if (sumiram.length) {
      throw new Error(`o ano ${sumiram.join(', ')} sairia do site. Isso acontece quando a coleta de um ano fica pela metade; nada foi publicado.`);
    }
  }

  async function executar({ motivo, mensagem }) {
    // Cada etapa é um passo da barra de progresso da tela.
    if (emAndamento) emAndamento.passo = 0;
    const etapa = (nome) => { if (emAndamento) { emAndamento.etapa = nome; emAndamento.passo++; } };

    etapa('conferindo o repositório');
    const retrato = await retratoDoRepositorio();
    const baixados = await sincronizar(retrato);
    if (baixados) log.log(`[publicacao] ${baixados} arquivo(s) trazido(s) do repositório antes de gerar`);

    // O que está publicado agora — depois de sincronizar, é o que está no disco.
    const publicado = new Map(saidasLocais().map((r) => [r, lerLocal(r)]));

    for (const g of GERADORES) {
      etapa(`gerando: ${g.nome}`);
      try { await rodar(raiz, g.args, AMBIENTE_DOS_GERADORES); }
      catch (e) { throw new Error(`o gerador "${g.nome}" ${e.message}`); }
    }

    etapa('comparando com o publicado');
    const mudaram = [];
    for (const relativo of saidasLocais()) {
      const novo = lerLocal(relativo);
      if (!novo) continue;
      if (!mesmoConteudo(publicado.get(relativo), novo)) mudaram.push({ relativo, conteudo: novo });
    }
    if (!mudaram.length) return { publicado: false, semMudanca: true, arquivos: [] };

    const dados = mudaram.find((m) => m.relativo === 'dados.json');
    if (dados) conferirEncolhimento(publicado.get('dados.json'), dados.conteudo);

    etapa('gravando no repositório');
    const entradas = [];
    for (const m of mudaram) {
      if (!ehSaida(m.relativo)) continue;   // cinto e suspensório: só o que está na lista
      const blob = await gh('POST', 'git/blobs', { content: m.conteudo.toString('base64'), encoding: 'base64' });
      entradas.push({ path: `${PASTA}/${m.relativo}`, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const arvore = await gh('POST', 'git/trees', { base_tree: retrato.arvore, tree: entradas });
    const quando = agora().toISOString();
    const assinatura = { name: 'Observatório da Extensão (servidor)', email: 'observatorio-servidor@users.noreply.github.com', date: quando };
    const commit = await gh('POST', 'git/commits', {
      message: mensagem || `data(observatorio): publicação pelo servidor — ${motivo}`,
      tree: arvore.sha,
      parents: [retrato.cabeca],
      author: assinatura,
      committer: assinatura,
    });
    // Sem "force": se alguém publicou no meio do caminho, o GitHub recusa e
    // nada é sobrescrito.
    await gh('PATCH', `git/refs/heads/${ramo}`, { sha: commit.sha, force: false });
    return { publicado: true, commit: commit.sha, arquivos: mudaram.map((m) => m.relativo) };
  }

  // Devolve SEMPRE um resultado (nunca lança): { publicado, ... } ou { publicado:false, motivoDaRecusa }.
  async function publicar({ motivo = 'a pedido', mensagem } = {}) {
    const s = situacao();
    if (!s.ligada) {
      return { publicado: false, desligada: true, motivoDaRecusa: `publicação desligada: falta ${s.faltando.join(' e ')} no servidor` };
    }
    if (emAndamento) return { publicado: false, motivoDaRecusa: 'já há uma publicação em andamento' };
    // passos: conferir o repositório + um por gerador + comparar + gravar.
    emAndamento = { desde: agora().toISOString(), motivo, etapa: 'começando', passo: 0, passos: GERADORES.length + 3 };
    let resultado;
    try {
      try {
        resultado = await executar({ motivo, mensagem });
      } catch (e) {
        // Alguém gravou no repositório enquanto gerávamos: refaz uma vez, do começo.
        if (e.status === 409 || e.status === 422) {
          log.warn('[publicacao] o repositório mudou durante a publicação; refazendo uma vez');
          resultado = await executar({ motivo, mensagem });
        } else throw e;
      }
    } catch (e) {
      resultado = { publicado: false, motivoDaRecusa: e.message };
    } finally {
      emAndamento = null;
    }
    ultima = { quando: agora().toISOString(), motivo, ...resultado };
    if (resultado.publicado) log.log(`[publicacao] publicado (${motivo}): ${resultado.arquivos.join(', ')} — commit ${resultado.commit.slice(0, 7)}`);
    else if (resultado.semMudanca) log.log(`[publicacao] nada mudou (${motivo}); nada publicado`);
    else log.error(`[publicacao] NÃO publicado (${motivo}): ${resultado.motivoDaRecusa}`);
    return resultado;
  }

  // ── arquivos editados pela área restrita ──────────────────────────────────
  // Além das saídas dos geradores, há arquivos do site que são mantidos por
  // gente (os dados institucionais). A área restrita os lê e grava por aqui,
  // direto no repositório — que continua sendo o único lugar onde eles moram.
  // Também é lista fechada.
  const exigirEditavel = (relativo) => {
    if (!EDITAVEIS.includes(relativo)) throw new Error(`"${relativo}" não é um arquivo editável pela área restrita`);
    if (!token) {
      const erro = new Error('falta GITHUB_TOKEN_SITE no servidor');
      erro.semToken = true;
      throw erro;
    }
  };

  // Devolve o conteúdo e a VERSÃO (o identificador do git). Quem grava devolve
  // a versão que leu: se o arquivo mudou no meio, a gravação é recusada.
  async function lerEditavel(relativo) {
    exigirEditavel(relativo);
    const r = await gh('GET', `contents/${PASTA}/${relativo}?ref=${encodeURIComponent(ramo)}`);
    return { conteudo: Buffer.from(r.content, r.encoding || 'base64'), versao: r.sha };
  }

  async function gravarEditavel(relativo, conteudo, { versao, mensagem }) {
    exigirEditavel(relativo);
    const assinatura = { name: 'Observatório da Extensão (servidor)', email: 'observatorio-servidor@users.noreply.github.com' };
    try {
      const r = await gh('PUT', `contents/${PASTA}/${relativo}`, {
        message: mensagem,
        content: Buffer.from(conteudo).toString('base64'),
        sha: versao,
        branch: ramo,
        author: assinatura,
        committer: assinatura,
      });
      return { commit: r.commit.sha, versao: r.content.sha };
    } catch (e) {
      // 409: a versão informada já não é a atual — alguém gravou antes.
      if (e.status === 409 || e.status === 422) e.mudouNoMeio = true;
      throw e;
    }
  }

  return { situacao, publicar, estaPublicando: () => emAndamento !== null, lerEditavel, gravarEditavel, podeEditar: () => Boolean(token) };
}

module.exports = { ...criarPublicador(), criarPublicador, shaDeBlob, mesmoConteudo, ehSaida, PASTA, GERADORES };
