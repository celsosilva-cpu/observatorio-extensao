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
 *
 *   # o PÚBLICO ALVO, com a pós na mesma passada e amostra sorteada (30/11/2026)
 *   node scripts/coletar-perfil-discente.js --lista=publico --ano=todos --tudo \
 *        --com-pos --sorteio --limite=30
 *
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

// ── QUEM ENTRA NA FILA (--lista) ─────────────────────────────────────────────
// Até 30/11/2026 esta coleta só olhava a lista de EQUIPE ('membros'). O público
// alvo ficou de fora porque o perfil nasceu para o indicador de estudantes
// ENVOLVIDOS na execução. Só que a mesma pergunta — quem aqui é da pós? — vale
// para o público, e lá não há nenhuma resposta: das 37.015 pessoas distintas do
// público, 28.781 nunca tiveram ficha (medido em 30/11/2026).
// O padrão segue 'membros' para nada mudar em quem já chamava sem a opção.
const LISTA = (arg('lista', 'membros') || '').toLowerCase();
if (!['membros', 'publico', 'ambas'].includes(LISTA)) {
  console.error(`[perfil] --lista só aceita membros, publico ou ambas (veio "${LISTA}")`);
  process.exit(1);
}

// ── A PÓS NA MESMA PASSADA (--com-pos) ───────────────────────────────────────
// A busca da Graduação não vê quem é da pós, e vice-versa. Até aqui a pós era
// uma SEGUNDA varredura (repescar-perfil-discente.js --pos), o que custava um
// segundo login e uma segunda visita a cada nome não achado. Com 28 mil nomes
// pela frente isso deixa de ser detalhe: quando a Graduação devolve zero, esta
// opção procura o mesmo nome no módulo Stricto ali mesmo. Grava no FORMATO JÁ
// EXISTENTE da repescagem (por: 'nome-pos', nivel: 'pos-graduacao'), senão os
// dois caminhos produziriam registros que não se somam.
const COM_POS = tem('com-pos');

// Amostra SORTEADA (--sorteio). Sem isso, --limite pega os primeiros nomes na
// ordem do banco, que é a ordem dos códigos de ação: um teste cairia quase todo
// em 2021 e mediria o acerto das ações mais velhas, não o do conjunto.
const SORTEIO = tem('sorteio');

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
    let q = client.from('acao_pessoa').select('codigo,nome').eq('categoria', 'discente');
    if (LISTA !== 'ambas') q = q.eq('lista', LISTA);
    const { data, error } = await q.range(de, de + passo - 1);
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
  // O sorteio embaralha uma CÓPIA: a fila completa (sem --limite) não muda de
  // conteúdo, só de ordem, e o arquivo de saída é o mesmo de qualquer jeito.
  const sacola = SORTEIO ? pendentes.slice().sort(() => Math.random() - 0.5) : pendentes;
  const fila = sacola.slice(0, LIMITE);
  log(`${todos.length} discentes no recorte (lista ${LISTA}, ${ANO === 'todos' ? 'todos os ciclos' : ANO}${TUDO ? ', todas as modalidades' : ', eventos'}) · ${todos.length - pendentes.length} já coletados · ${pendentes.length} pendentes · ${fila.length} nesta rodada${SORTEIO ? ' (sorteados)' : ''}${COM_POS ? ' · com 2ª tentativa na pós' : ''}`);
  if (!fila.length) return;

  const { browser, page } = await login();
  if (!page) throw new Error('login não devolveu página');
  await page.evaluate(() => { const d = document.getElementById('sigaa-cookie-consent'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }).catch(() => {});

  const t0 = Date.now();
  let ok = 0, ambiguos = 0, ausentes = 0, erros = 0, i = 0, naPos = 0;
  const gravar = () => fs.writeFileSync(SAIDA, JSON.stringify(feitos, null, 1), 'utf8');
  try {
    for (const nome of fila) {
      i++;
      const mats = ativos.get(nome);
      const matricula = mats && mats.size === 1 ? [...mats][0] : null;
      try {
        await buscar(page, matricula ? { matricula } : { nome });
        const n = await abrirFicha(page);
        if (n === 0) {
          // Zero na Graduação é o sinal de "talvez seja da pós" — e só com
          // --com-pos vamos olhar. Sem a opção, nada muda: fica 'nao-encontrado'
          // e a repescagem resolve depois, como sempre.
          let achadoNaPos = false;
          if (COM_POS) {
            await buscar(page, { nome, modulo: 'stricto' });
            const m = await abrirFicha(page);
            if (m === 1) {
              const p = await lerPerfil(page);
              feitos[nome] = Object.assign({ estado: 'ok', por: 'nome-pos', nivel: 'pos-graduacao' }, p);
              ok++; naPos++; achadoNaPos = true;
            } else if (m > 1) {
              feitos[nome] = { estado: 'homonimo-pos', quantos: m, antes: 'fora-da-graduacao' };
              ambiguos++; achadoNaPos = true;
            }
          }
          // Não está em nenhum dos dois módulos. Anotar `pos: 'nao-achado'` é o
          // que impede a repescagem de ir procurar de novo onde já se procurou.
          if (!achadoNaPos) {
            feitos[nome] = COM_POS ? { estado: 'nao-encontrado', pos: 'nao-achado' } : { estado: 'nao-encontrado' };
            ausentes++;
          }
        } else if (n !== 1) { feitos[nome] = { estado: 'homonimo', quantos: n }; ambiguos++; }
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
        log(`${i}/${fila.length} · ok ${ok}${COM_POS ? ` (${naPos} na pós)` : ''} · homônimos ${ambiguos} · ausentes ${ausentes} · erros ${erros} · ${(seg / i).toFixed(1)}s por pessoa · faltam ~${Math.round((fila.length - i) * seg / i / 60)} min`);
      }
    }
  } finally {
    gravar();
    await browser.close().catch(() => {});
  }
  log(`── fim ── ok ${ok}${COM_POS ? ` · dos quais ${naPos} achados na pós (${ok ? Math.round(100 * naPos / ok) : 0}%)` : ''} · homônimos ${ambiguos} · ausentes ${ausentes} · erros ${erros}`);
  log(`gravado em ${SAIDA} (fora do git)`);
})();
