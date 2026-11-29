#!/usr/bin/env node
/**
 * Leva o registro funcional das planilhas do RH para a tabela rh_servidores,
 * para que o servidor de coleta consiga gerar o site sem depender da máquina
 * de quem opera.
 *
 * ENTRADA: data-privado/relatorio_consulta_servidor_docente.xls e ..._TAE.xls
 * SAÍDA:   tabela rh_servidores (Supabase), substituída pelo conteúdo novo.
 *
 * O QUE SOBE: quatro colunas — o nome normalizado, o vínculo, o sexo e a
 * cor/raça. As outras 27 colunas da planilha (CPF, SIAPE, endereço, telefone,
 * e-mail, nascimento...) NÃO saem da sua máquina, porque nada as usa.
 *
 * Cor/raça é dado pessoal sensível: a tabela é privada (só a chave secreta do
 * servidor lê) e o site só publica contagem agregada, nunca por pessoa.
 *
 * Rode sempre que o RH mandar planilha nova. O gerador do site avisa quando a
 * tabela e as planilhas deixam de bater.
 *
 * Uso:
 *   node scripts/carregar-rh.js            # carrega
 *   node scripts/carregar-rh.js --conferir # só compara, não altera nada
 *
 * Esta tela mostra só contagens: nenhum nome é impresso.
 */
require('dotenv').config();
const os = require('os');
const { createClient } = require('@supabase/supabase-js');
const { TABELA, linhasDasPlanilhas, linhasDaTabela, resumo } = require('../src/historico/base-rh');
const { fetchResiliente } = require('../src/historico/fetch-resiliente');

const LOTE = 500;

function contar(linhas) {
  const c = { total: linhas.length, Docente: 0, TAE: 0 };
  linhas.forEach((l) => { c[l.vinculo]++; });
  return c;
}
const frase = (c) => `${c.total} servidores (${c.Docente} docentes · ${c.TAE} técnicos)`;

async function main() {
  const soConferir = process.argv.includes('--conferir');
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_KEY precisam estar no .env');
  const client = createClient(url, chave, { global: { fetch: fetchResiliente } });

  const novas = linhasDasPlanilhas();
  const antes = await linhasDaTabela(client);
  console.log(`Planilhas do RH: ${frase(contar(novas))}`);
  console.log(`Tabela hoje:     ${frase(contar(antes))}`);

  if (resumo(novas) === resumo(antes)) {
    console.log('A tabela já está igual às planilhas. Nada a fazer.');
    return;
  }
  if (soConferir) {
    const chaves = new Set(antes.map((l) => `${l.nome_chave}|${l.vinculo}`));
    const novasChaves = new Set(novas.map((l) => `${l.nome_chave}|${l.vinculo}`));
    const entram = [...novasChaves].filter((k) => !chaves.has(k)).length;
    const saem = [...chaves].filter((k) => !novasChaves.has(k)).length;
    const linhaDe = (lista) => new Map(lista.map((l) => [`${l.nome_chave}|${l.vinculo}`, `${l.sexo || ''}|${l.raca || ''}`]));
    const tabela = linhaDe(antes);
    const mudam = [...linhaDe(novas)].filter(([k, v]) => tabela.has(k) && tabela.get(k) !== v).length;
    console.log(`A tabela NÃO bate com as planilhas: ${entram} entrariam, ${saem} sairiam e ${mudam} teriam o registro alterado. Para atualizar, rode sem --conferir.`);
    process.exitCode = 2;
    return;
  }

  // Primeiro grava tudo o que é novo, DEPOIS tira o que saiu: em nenhum momento
  // a tabela fica vazia ou pela metade para quem estiver gerando o site.
  const marca = new Date().toISOString();
  for (let i = 0; i < novas.length; i += LOTE) {
    const lote = novas.slice(i, i + LOTE).map((l) => ({ ...l, carregado_em: marca }));
    const { error } = await client.from(TABELA).upsert(lote, { onConflict: 'nome_chave,vinculo' });
    if (error) throw new Error(`gravando ${TABELA}: ${error.message}`);
  }
  const { error: erroAoTirar, count: tirados } = await client
    .from(TABELA).delete({ count: 'exact' }).lt('carregado_em', marca);
  if (erroAoTirar) throw new Error(`tirando quem saiu de ${TABELA}: ${erroAoTirar.message}`);

  // Só acredita depois de ler de volta.
  const depois = await linhasDaTabela(client);
  if (resumo(depois) !== resumo(novas)) {
    throw new Error('a tabela foi gravada mas NÃO ficou igual às planilhas. Rode de novo; se repetir, não publique pelo servidor.');
  }
  console.log(`Tabela agora:    ${frase(contar(depois))} — igual às planilhas. ${tirados || 0} registro(s) antigo(s) retirado(s).`);

  // Fica no registro de atividades da área restrita: quem carregou, e quanto.
  try {
    const operador = (() => { try { return os.userInfo().username; } catch (_) { return 'desconhecido'; } })();
    await require('../src/api/area/banco').gravarAuditoria({
      usuario_id: null, usuario_login: null, usuario_nome: 'Administração (terminal)',
      acao: 'rh.carregado',
      detalhes: { por: operador, servidores: depois.length, docentes: contar(depois).Docente, taes: contar(depois).TAE },
      endereco: null,
    });
  } catch (e) {
    console.warn(`[aviso] a carga foi feita, mas não entrou no registro de atividades: ${e.message}`);
  }
}

main().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
