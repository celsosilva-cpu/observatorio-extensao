#!/usr/bin/env node
/**
 * Leva o perfil dos estudantes das equipes para a tabela perfil_discente, para
 * que o servidor consiga refazer os cartões "Perfil dos membros" do site sem
 * depender da máquina de quem opera.
 *
 * ENTRADA: data-privado/perfil-discente.json (a ficha de cada estudante)
 * SAÍDA:   tabela perfil_discente (Supabase), substituída pelo conteúdo novo.
 *
 * O QUE SOBE, e como (ver sql/migration-011 e src/historico/perfil-discente-tabela.js):
 *   · o NOME não sobe: vai embaralhado por uma chave secreta (CPF_HASH_KEY) que
 *     não está no banco;
 *   · a MATRÍCULA não sobe: vai só o ano de ingresso;
 *   · a LISTA DE DEFICIÊNCIAS e a identidade de gênero não sobem;
 *   · sobem: situação da busca, nível (graduação ou pós), sexo, cor/raça, código
 *     da cota, comunidade, "possui deficiência" e forma de ingresso.
 *
 * Rode depois de cada coleta de perfil (coletar-perfil-discente.js) e de cada
 * `nivel-perfil-discente.js --gravar`. O gerador avisa quando a tabela e o
 * arquivo deixam de bater.
 *
 * Uso:
 *   node scripts/carregar-perfil-discente.js            # carrega
 *   node scripts/carregar-perfil-discente.js --conferir # só compara, não altera
 *
 * Esta tela mostra só contagens: nenhum nome e nenhum dado de pessoa é impresso.
 */
require('dotenv').config();
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');
const { TABELA, criarEmbaralhador, impressaoDaChave, linhasDoArquivo, linhasDaTabela, resumo } = require('../src/historico/perfil-discente-tabela');

const ARQ = path.join(__dirname, '..', 'data-privado', 'perfil-discente.json');
const LOTE = 500;

function contar(linhas) {
  const c = { total: linhas.length, comPerfil: 0, graduacao: 0, pos: 0 };
  linhas.forEach((l) => {
    if (l.estado === 'ok') c.comPerfil++;
    if (l.nivel === 'graduacao') c.graduacao++;
    if (l.nivel === 'pos-graduacao') c.pos++;
  });
  return c;
}
const frase = (c) => `${c.total} pessoas (${c.comPerfil} com perfil: ${c.graduacao} da graduação · ${c.pos} da pós)`;

async function main() {
  const soConferir = process.argv.includes('--conferir');
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_KEY precisam estar no .env');
  if (!fs.existsSync(ARQ)) throw new Error('data-privado/perfil-discente.json não encontrado nesta máquina.');
  const client = createClient(url, chave, { global: { fetch: fetchResiliente } });
  const embaralhar = criarEmbaralhador();

  const novas = linhasDoArquivo(JSON.parse(fs.readFileSync(ARQ, 'utf8')), embaralhar);
  const antes = await linhasDaTabela(client);
  console.log(`Arquivo de perfil: ${frase(contar(novas))}`);
  console.log(`Tabela hoje:       ${frase(contar(antes))}`);
  // O servidor precisa ter ESTA chave para reconhecer a tabela. A área restrita
  // mostra a impressão da chave de lá: as duas têm que ser iguais.
  const digital = impressaoDaChave();
  console.log(`Chave desta máquina: impressão ${digital.impressao} (${digital.tamanho} caracteres)`);

  if (resumo(novas) === resumo(antes)) {
    console.log('A tabela já está igual ao arquivo. Nada a fazer.');
    return;
  }
  if (soConferir) {
    const linhaDe = (lista) => new Map(lista.map((l) => [l.chave, resumo([l])]));
    const tabela = linhaDe(antes), arquivo = linhaDe(novas);
    const entram = [...arquivo.keys()].filter((k) => !tabela.has(k)).length;
    const saem = [...tabela.keys()].filter((k) => !arquivo.has(k)).length;
    const mudam = [...arquivo].filter(([k, v]) => tabela.has(k) && tabela.get(k) !== v).length;
    console.log(`A tabela NÃO bate com o arquivo: ${entram} entrariam, ${saem} sairiam e ${mudam} teriam o registro alterado. Para atualizar, rode sem --conferir.`);
    process.exitCode = 2;
    return;
  }

  // Primeiro grava o novo, DEPOIS tira o que saiu: a tabela nunca fica vazia ou
  // pela metade para quem estiver gerando o site.
  const marca = new Date().toISOString();
  for (let i = 0; i < novas.length; i += LOTE) {
    const lote = novas.slice(i, i + LOTE).map((l) => ({ ...l, carregado_em: marca }));
    const { error } = await client.from(TABELA).upsert(lote, { onConflict: 'chave' });
    if (error) throw new Error(`gravando ${TABELA}: ${error.message}`);
  }
  const { error: erroAoTirar, count: tirados } = await client
    .from(TABELA).delete({ count: 'exact' }).lt('carregado_em', marca);
  if (erroAoTirar) throw new Error(`tirando quem saiu de ${TABELA}: ${erroAoTirar.message}`);

  // Só acredita depois de ler de volta.
  const depois = await linhasDaTabela(client);
  if (resumo(depois) !== resumo(novas)) {
    throw new Error('a tabela foi gravada mas NÃO ficou igual ao arquivo. Rode de novo; se repetir, não publique pelo servidor.');
  }
  console.log(`Tabela agora:      ${frase(contar(depois))} — igual ao arquivo. ${tirados || 0} registro(s) antigo(s) retirado(s).`);

  // Fica no registro de atividades da área restrita: quem carregou, e quanto.
  try {
    const operador = (() => { try { return os.userInfo().username; } catch (_) { return 'desconhecido'; } })();
    const c = contar(depois);
    await require('../src/api/area/banco').gravarAuditoria({
      usuario_id: null, usuario_login: null, usuario_nome: 'Administração (terminal)',
      acao: 'perfil-discente.carregado',
      detalhes: { por: operador, pessoas: c.total, comPerfil: c.comPerfil, chave: digital.impressao },
      endereco: null,
    });
  } catch (e) {
    console.warn(`[aviso] a carga foi feita, mas não entrou no registro de atividades: ${e.message}`);
  }
}

main().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
