#!/usr/bin/env node
/**
 * Re-coleta (forçada) as ações ACE para popular o vínculo ACE→curso (drill turma→curso).
 *
 * Lê os códigos das ações marcadas como ACE (ac === true) em
 * site/observatorio/curricularizacao.json e re-detalha cada uma com o robô — o que
 * dispara o drill de cada turma e grava `turmasCurricularizacao` (com curso) no Supabase.
 *
 * ABRE NAVEGADOR e ESCREVE NO SUPABASE. Demora (drill por turma; ~dezenas de ações).
 *
 * Uso:
 *   node scripts/recoletar-ace.js                 # todas as ACE
 *   node scripts/recoletar-ace.js 5               # só as 5 primeiras (teste rápido)
 *   node scripts/recoletar-ace.js --faltantes     # só as que ainda não dizem o curso
 *   node scripts/recoletar-ace.js --faltantes=10  # as 10 primeiras que faltam
 *   node scripts/recoletar-ace.js --arquivo=data/ace-redetalhar.txt
 *
 * POR QUE O --faltantes (13/11/2026): das 142 ações marcadas como ACE, 86 já
 * dizem a qual curso pertencem. Refazer as 142 custa horas de robô no SIGAA
 * para reconfirmar o que já se sabe — e enquanto o robô está lá, nenhum outro
 * pode entrar. O recorte das que faltam é o mesmo trabalho em um terço do
 * tempo. As que faltam são de dois tipos, e os dois valem a tentativa:
 *   - as detalhadas ANTES de o drill existir, que nem têm o campo de turma;
 *   - as que têm turma mas o Plano de Curso não abriu, então ficaram sem o
 *     código do componente.
 * Fica de fora, de propósito, quem já tem curso identificado.
 *
 * Depois, atualize o painel:
 *   node scripts/gerar-dados-observatorio.js
 */
require('dotenv').config();
const fs = require('fs');
const { executar } = require('../src/historico/detalhamento');
const dados = require('../site/observatorio/curricularizacao.json');

const args = process.argv.slice(2);
const acheArg = (nome) => args.find((a) => a === `--${nome}` || a.startsWith(`--${nome}=`));
const valorDe = (a) => (a && a.includes('=') ? a.split('=').slice(1).join('=') : null);

let codigos = (dados.acoes || []).filter((a) => a.ac === true).map((a) => a.codigo);
let origem = `todas as ${codigos.length} ações ACE`;

const argArquivo = acheArg('arquivo');
const argFaltantes = acheArg('faltantes');

if (argArquivo) {
  // Uma lista escrita à mão, um código por linha. Serve para repescagem pontual.
  const caminho = valorDe(argArquivo);
  if (!caminho) {
    console.error('Use --arquivo=caminho/do/arquivo.txt');
    process.exit(1);
  }
  codigos = fs.readFileSync(caminho, 'utf8')
    .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  origem = `${codigos.length} código(s) de ${caminho}`;
} else if (argFaltantes) {
  // Quem já aparece em `cursos` tem pelo menos um componente curricular
  // identificado — não precisa voltar ao SIGAA.
  const resolvidos = new Set((dados.cursos || []).map((c) => c.codigo));
  const total = codigos.length;
  codigos = codigos.filter((c) => !resolvidos.has(c));
  origem = `${codigos.length} ação(ões) sem curso identificado (de ${total} ACE)`;
  const n = parseInt(valorDe(argFaltantes), 10);
  if (Number.isFinite(n) && n > 0) {
    codigos = codigos.slice(0, n);
    origem = `${codigos.length} das que faltam (recorte de teste)`;
  }
} else {
  const limite = parseInt(args[0], 10);
  if (Number.isFinite(limite) && limite > 0) {
    codigos = codigos.slice(0, limite);
    origem = `as ${codigos.length} primeiras ações ACE`;
  }
}

(async () => {
  if (!codigos.length) {
    console.log('Nada a re-coletar: todas as ações ACE já dizem o curso.');
    process.exit(0);
  }
  console.log(`Re-coletando ${origem} (drill turma→curso)...`);
  const r = await executar({ codigos });
  console.log('Concluído:', JSON.stringify(r));
  console.log('Agora rode:  node scripts/gerar-dados-observatorio.js  (atualiza o vínculo por curso)');
  process.exit(0);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
