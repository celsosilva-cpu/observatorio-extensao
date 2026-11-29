#!/usr/bin/env node
/**
 * Quanto tempo uma pessoa levaria para fazer à mão a coleta que os robôs fazem,
 * comparado com o tempo que os robôs levaram de fato.
 *
 *   node scripts/custo-coleta-manual.js
 *
 * Não toca no SIGAA nem no banco: só faz a conta. Tem duas partes.
 *
 * 1. VOLUMES e TEMPO DO ROBÔ — medidos no banco (Supabase) em 15/11/2026.
 *    Para medir de novo, rodar as consultas do fim deste arquivo e trocar os
 *    números de MEDIDO.
 *
 * 2. TEMPO DE UMA PESSOA — são PREMISSAS, não medições. Foram definidas pelo
 *    autor do Observatório em 15/11/2026, a partir da prática do trabalho na
 *    PROEX. Para mudar, basta trocar o número em PREMISSAS e rodar de novo.
 */

// ── 1. Medido no banco em 15/11/2026 ────────────────────────────────────────
const MEDIDO = {
  data: '15/11/2026',
  detalhamento: { acoes: 3715, camposPorAcao: 33, horasRobo: 37.7, medianaSegRobo: 32.3 },
  equipe:       { acoes: 3698, nomes: 57423, medianaNomes: 9,  horasRobo: 14.6, medianaSegRobo: 10.8 },
  participantes:{ acoes: 2237, nomes: 130652, medianaNomes: 37, horasRobo: 13.9, medianaSegRobo: 17.8 },
  cpf:          { pessoas: 23127, horasRobo: 50.5, medianaSegRobo: 3.7 },
};

// ── 2. Premissas do trabalho manual ─────────────────────────────────────────
const PREMISSAS = {
  // Abrir a ação em três telas e passar os 33 campos para a planilha.
  minPorAcaoDetalhamento: 10,
  // Lista de equipe: cada nome é localizado, transcrito e conferido.
  minPorNomeEquipe: 2,
  // Lista de participantes: cada nome (com o CPF) é localizado, transcrito e conferido.
  minPorNomeParticipantes: 2,
  // Buscar a pessoa no cadastro de discentes e, se não achar, nas relações de servidores.
  // A conta usa PESSOAS DISTINTAS (23.127), isto é, supõe que ninguém é consultado duas
  // vezes. Contando cada nome de cada lista (130.652), esta etapa sozinha iria a 4.355 h.
  minPorPessoaCpf: 2,
  horasPorDiaUtil: 8,
  diasUteisPorMes: 21,
};

const br = (n, casas = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const linha = (...c) => console.log(c.map((v, i) => String(v).padEnd([24, 30, 22, 14][i] || 12)).join(''));

const etapas = [
  ['Detalhamento', `${br(MEDIDO.detalhamento.acoes)} ações × ${MEDIDO.detalhamento.camposPorAcao} campos`,
    `${PREMISSAS.minPorAcaoDetalhamento} min por ação`, MEDIDO.detalhamento.acoes * PREMISSAS.minPorAcaoDetalhamento / 60, MEDIDO.detalhamento.horasRobo],
  ['Lista de equipe', `${br(MEDIDO.equipe.acoes)} ações, ${br(MEDIDO.equipe.nomes)} nomes`,
    `${PREMISSAS.minPorNomeEquipe} min por nome`, MEDIDO.equipe.nomes * PREMISSAS.minPorNomeEquipe / 60, MEDIDO.equipe.horasRobo],
  ['Lista de participantes', `${br(MEDIDO.participantes.acoes)} ações, ${br(MEDIDO.participantes.nomes)} nomes`,
    `${PREMISSAS.minPorNomeParticipantes} min por nome`, MEDIDO.participantes.nomes * PREMISSAS.minPorNomeParticipantes / 60, MEDIDO.participantes.horasRobo],
  ['Conferência por CPF', `${br(MEDIDO.cpf.pessoas)} pessoas`,
    `${PREMISSAS.minPorPessoaCpf} min por pessoa`, MEDIDO.cpf.pessoas * PREMISSAS.minPorPessoaCpf / 60, MEDIDO.cpf.horasRobo],
];

console.log(`\nUma passada completa pela base (volumes de ${MEDIDO.data})\n`);
linha('Etapa', 'Volume', 'Premissa', 'Pessoa (h)', 'Robô (h)');
let pessoa = 0;
let robo = 0;
for (const [nome, volume, premissa, h, r] of etapas) {
  linha(nome, volume, premissa, br(h, 0), br(r, 1));
  pessoa += h;
  robo += r;
}
linha('TOTAL', '', '', br(pessoa, 0), br(robo, 1));

const dias = pessoa / PREMISSAS.horasPorDiaUtil;
const meses = dias / PREMISSAS.diasUteisPorMes;
console.log(`\nEm jornada de ${PREMISSAS.horasPorDiaUtil} h: ${br(dias, 0)} dias úteis = ${br(meses, 1)} meses = ${br(meses / 12, 1)} anos de um servidor em dedicação exclusiva`);
console.log(`Com 4 servidores ao mesmo tempo: ${br(meses / 4, 1)} meses de cada um`);
console.log(`Com 20 servidores ao mesmo tempo: ${br(dias / 20, 0)} dias úteis = ${br(meses / 20, 1)} meses de cada um`);
console.log(`A pessoa gasta ${br(pessoa / robo, 0)} vezes as horas do robô — e as do robô correm sem ninguém diante da tela`);

// Uma ação típica com lista: as medianas de nomes, sem nenhuma pessoa já conferida antes.
const nEq = MEDIDO.equipe.medianaNomes;
const nPart = MEDIDO.participantes.medianaNomes;
const minPessoa = PREMISSAS.minPorAcaoDetalhamento + nEq * PREMISSAS.minPorNomeEquipe
  + nPart * PREMISSAS.minPorNomeParticipantes + nPart * PREMISSAS.minPorPessoaCpf;
const minRobo = (MEDIDO.detalhamento.medianaSegRobo + MEDIDO.equipe.medianaSegRobo + MEDIDO.participantes.medianaSegRobo + nPart * MEDIDO.cpf.medianaSegRobo) / 60;
console.log(`\nUma ação típica com lista (${nEq} nomes na equipe, ${nPart} participantes): pessoa ${br(minPessoa, 0)} min = ${br(minPessoa / 60, 1)} h · robô ${br(minRobo, 1)} min`);
console.log(`Uma ação sem lista de participantes: pessoa ${PREMISSAS.minPorAcaoDetalhamento + nEq * PREMISSAS.minPorNomeEquipe} min · robô ${br((MEDIDO.detalhamento.medianaSegRobo + MEDIDO.equipe.medianaSegRobo) / 60, 1)} min`);
console.log(`\nSe a conferência por CPF fosse feita nome a nome (${br(MEDIDO.participantes.nomes)}), o total iria a ${br(pessoa - etapas[3][3] + MEDIDO.participantes.nomes * PREMISSAS.minPorPessoaCpf / 60, 0)} h`);
console.log('Fora da conta, dos dois lados: perfil dos estudantes, cruzamento com o registro funcional e leitura dos projetos pedagógicos.\n');

/*
 * COMO OS NÚMEROS DE "MEDIDO" FORAM OBTIDOS (SQL, somente leitura)
 *
 * Tempo ativo do robô = soma dos intervalos entre registros consecutivos,
 * descontando as pausas maiores que 10 minutos (fim de sessão, máquina parada).
 *
 *   with eventos as (
 *     select 'detalhamento' etapa, detalhes_coletados_em ts from acoes_historicas where detalhes_coletados_em is not null
 *     union all select 'equipe', min(coletado_em) from acao_pessoa where lista = 'membros' group by codigo
 *     union all select 'participantes', min(coletado_em) from acao_pessoa where lista = 'publico' group by codigo
 *     union all select 'cpf', atualizado_em from pessoa_categoria
 *   ), g as (
 *     select etapa, extract(epoch from ts - lag(ts) over (partition by etapa order by ts)) gap from eventos
 *   )
 *   select etapa, count(*) itens,
 *          percentile_cont(0.5) within group (order by gap) mediana_seg,
 *          sum(gap) filter (where gap <= 600) / 3600 horas_ativas
 *   from g group by etapa;
 *
 * Volumes: count(*) e count(distinct codigo) em acao_pessoa por lista; count(*) em
 * pessoa_categoria; número de chaves de acoes_historicas.detalhes (mediana 33).
 */
