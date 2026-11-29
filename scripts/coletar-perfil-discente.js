#!/usr/bin/env node
/**
 * Coleta o PERFIL dos discentes que aparecem nas equipes das ações.
 *
 * POR QUE EXISTE
 * O sexo de 69% dos registros de equipe hoje é ESTIMADO pelo prenome no Censo
 * 2010, enquanto para os 1.060 servidores usamos o sexo DECLARADO do registro
 * funcional. Esta coleta desfaz a assimetria: busca no cadastro acadêmico o que
 * a própria instituição já sabe sobre quem participa.
 *
 * O QUE LÊ — nove campos, e só eles:
 *   matrícula · sexo · identidade de gênero · cor/raça · forma de ingresso ·
 *   grupo de cota · comunidade/pertencimento · possui deficiência · deficiências
 *
 * O QUE NÃO LÊ, mesmo estando na mesma página:
 *   CPF, RG, título de eleitor, certificado militar, passaporte, endereço,
 *   telefone, celular, e-mail, nome do pai, nome da mãe, data de nascimento,
 *   naturalidade, estado civil, tipo sanguíneo e dados bancários.
 * A extração é por RÓTULO, campo a campo (ver CAMPOS). O resto da página nunca
 * sai do navegador.
 *
 * DADO SENSÍVEL
 * Cor/raça, comunidade/pertencimento e deficiência são dados pessoais sensíveis
 * (LGPD art. 5º, II). Deficiência é dado de SAÚDE, a categoria mais protegida.
 * Foram incluídos por decisão expressa de Celso Cardoso Silva em 12/11/2026.
 * Regra de uso que acompanha este arquivo: entram em CONTAGEM AGREGADA e nada
 * mais. Nenhuma página do Observatório mostra esses campos ao lado de um nome,
 * de uma ação ou de qualquer recorte pequeno o bastante para reconhecer a
 * pessoa — num campus com uma única estudante cega, "deficiência visual ·
 * Paragominas" é o nome dela.
 *
 * ONDE GRAVA
 * data-privado/perfil-discente.json, que é ignorado pelo git (.gitignore linha
 * 16). NÃO vai para o Supabase e NÃO entra no repositório — mesmo tratamento da
 * base do RH.
 *
 * COMO RODAR
 *   node scripts/coletar-perfil-discente.js --ano=2026            # equipes de eventos de 2026
 *   node scripts/coletar-perfil-discente.js --ano=todos           # eventos de TODOS os ciclos
 *   node scripts/coletar-perfil-discente.js --ano=todos --tudo    # tudo, todas as modalidades
 *   node scripts/coletar-perfil-discente.js --ano=2026 --limite=50
 * Retomável: quem já está no arquivo é pulado. Pode parar e continuar depois.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { login } = require('../src/automation/login');
const { norm, lerPerfil, buscar, abrirFicha } = require('../src/historico/perfil-discente');

const SAIDA = path.join(__dirname, '..', 'data-privado', 'perfil-discente.json');
const CSV_ATIVOS = process.env.CSV_DISCENTES_ATIVOS
  || 'C:/Users/CelsoCardosoSilva/Downloads/consulta_geral_discente (3).csv';

const arg = (n, padrao) => {
  const a = process.argv.find((x) => x.startsWith('--' + n + '='));
  return a ? a.split('=')[1] : padrao;
};
const tem = (n) => process.argv.includes('--' + n);
const ANO = arg('ano', '2026');
const LIMITE = Number(arg('limite', '0')) || Infinity;
const TUDO = tem('tudo');

const log = (m) => console.log(`[perfil] ${m}`);

function lerAtivos() {
  const porNome = new Map();
  if (!fs.existsSync(CSV_ATIVOS)) {
    log('aviso: consulta geral de discentes não encontrada — tudo será buscado por NOME');
    return porNome;
  }
  for (const l of fs.readFileSync(CSV_ATIVOS, 'latin1').split(/\r?\n/).slice(1)) {
    const p = l.split(';');
    if (p.length < 2) continue;
    const n = norm(p[1]);
    if (!n) continue;
    if (!porNome.has(n)) porNome.set(n, new Set());
    porNome.get(n).add(p[0].trim());
  }
  return porNome;
}

async function alvos(client) {
  let de = 0, L = [], passo = 1000;
  for (;;) {
    const { data, error } = await client.from('acao_pessoa').select('codigo,nome')
      .eq('lista', 'membros').eq('categoria', 'discente').range(de, de + passo - 1);
    if (error) throw new Error(error.message);
    L = L.concat(data || []);
    if (!data || data.length < passo) break;
    de += passo;
  }
  // --ano=todos tira o recorte de ano: pega os discentes de TODOS os ciclos.
  const doAno = (cod) => ANO === 'todos' || String(cod).endsWith('-' + ANO);
  return [...new Set(L
    .filter((l) => doAno(l.codigo) && (TUDO || String(l.codigo).startsWith('EV')))
    .map((l) => norm(l.nome))
    .filter((n) => n.length > 3))];
}

(async () => {
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY);
  const feitos = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')) : {};
  const ativos = lerAtivos();
  const todos = await alvos(client);
  const pendentes = todos.filter((n) => !feitos[n]);
  const fila = pendentes.slice(0, LIMITE);
  log(`${todos.length} discentes no recorte (${ANO === 'todos' ? 'todos os ciclos' : ANO}${TUDO ? ', todas as modalidades' : ', eventos'}) · ${todos.length - pendentes.length} já coletados · ${pendentes.length} pendentes · ${fila.length} nesta rodada`);
  if (!fila.length) return;

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  const t0 = Date.now();
  let ok = 0, ambiguos = 0, ausentes = 0, erros = 0, i = 0;
  const gravar = () => fs.writeFileSync(SAIDA, JSON.stringify(feitos, null, 1), 'utf8');
  try {
    for (const nome of fila) {
      i++;
      const mats = ativos.get(nome);
      const matricula = mats && mats.size === 1 ? [...mats][0] : null;
      try {
        await buscar(page, matricula ? { matricula } : { nome });
        const n = await abrirFicha(page);
        if (n === 0) { feitos[nome] = { estado: 'nao-encontrado' }; ausentes++; }
        else if (n !== 1) { feitos[nome] = { estado: 'homonimo', quantos: n }; ambiguos++; }
        else {
          const p = await lerPerfil(page);
          feitos[nome] = Object.assign({ estado: 'ok', por: matricula ? 'matricula' : 'nome' }, p);
          ok++;
        }
      } catch (e) {
        erros++;
        log(`  erro em ${i}/${fila.length}: ${e.message.slice(0, 70)}`);
      }
      if (i % 25 === 0 || i === fila.length) {
        gravar();
        const seg = (Date.now() - t0) / 1000;
        log(`${i}/${fila.length} · ok ${ok} · homônimos ${ambiguos} · ausentes ${ausentes} · erros ${erros} · ${(seg / i).toFixed(1)}s por pessoa · faltam ~${Math.round((fila.length - i) * seg / i / 60)} min`);
      }
    }
  } finally {
    gravar();
    await browser.close().catch(() => {});
  }
  log(`── fim ── ok ${ok} · homônimos ${ambiguos} · ausentes ${ausentes} · erros ${erros}`);
  log(`gravado em ${SAIDA} (fora do git)`);
})();
