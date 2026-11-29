const { test } = require('node:test');
const assert = require('node:assert');
const { norm, resolverMatricula, melhorVinculo } = require('../src/historico/perfil-discente');

// Monta a base no mesmo formato de lerBaseDiscentes: nome -> lista de vínculos.
// Matrícula '' é vínculo cancelado que o export do SIGAA manda sem número.
const base = (linhas) => {
  const m = new Map();
  for (const [nome, mat, mail, curso, st] of linhas) {
    const n = norm(nome);
    if (!m.has(n)) m.set(n, []);
    m.get(n).push({ mat, mail, curso, st });
  }
  return m;
};

test('normaliza nome tirando acento, pontuação e espaço sobrando', () => {
  assert.strictEqual(norm('  José  da Silva-Júnior '), 'JOSE DA SILVAJUNIOR');
});

test('um vínculo só: devolve a matrícula direto', () => {
  const b = base([['Ana Lima', '2019001', 'ana@x.com', 'AGRONOMIA', 'CONCLUÍDO']]);
  const r = resolverMatricula('ana lima', b);
  assert.strictEqual(r.matricula, '2019001');
  assert.strictEqual(r.por, 'matricula');
  assert.strictEqual(r.vinculos, 1);
});

test('dois vínculos com o MESMO e-mail são a mesma pessoa, e vale o vínculo vivo', () => {
  const b = base([
    ['Ana Lima', '2019001', 'ana@x.com', 'AGRONOMIA', 'CANCELADO'],
    ['Ana Lima', '2022050', 'ana@x.com', 'ZOOTECNIA', 'ATIVO'],
  ]);
  const r = resolverMatricula('Ana Lima', b);
  assert.strictEqual(r.por, 'matricula-desempate');
  assert.strictEqual(r.matricula, '2022050');
  assert.strictEqual(r.vinculos, 2);
});

test('e-mails diferentes são duas pessoas: a dúvida fica registrada, nada é escolhido', () => {
  const b = base([
    ['Ana Lima', '2019001', 'ana.lima@x.com', 'AGRONOMIA', 'ATIVO'],
    ['Ana Lima', '2022050', 'analima2@y.com', 'ZOOTECNIA', 'ATIVO'],
  ]);
  const r = resolverMatricula('Ana Lima', b);
  assert.strictEqual(r.motivo, 'homonimo-real');
  assert.strictEqual(r.matricula, undefined);
});

test('falta de e-mail não autoriza desempate', () => {
  const b = base([
    ['Ana Lima', '2019001', '', 'AGRONOMIA', 'ATIVO'],
    ['Ana Lima', '2022050', 'ana@x.com', 'ZOOTECNIA', 'ATIVO'],
  ]);
  assert.strictEqual(resolverMatricula('Ana Lima', b).motivo, 'homonimo-real');
});

test('vínculo cancelado SEM matrícula e com outro e-mail delata a segunda pessoa', () => {
  const b = base([
    ['Ana Lima', '2022050', 'ana@x.com', 'ZOOTECNIA', 'ATIVO'],
    ['Ana Lima', '', 'outra.ana@y.com', 'AGRONOMIA', 'CANCELADO'],
  ]);
  assert.strictEqual(resolverMatricula('Ana Lima', b).motivo, 'homonimo-real');
});

test('vínculo cancelado sem matrícula e com o MESMO e-mail não estorva', () => {
  const b = base([
    ['Ana Lima', '2022050', 'ana@x.com', 'ZOOTECNIA', 'ATIVO'],
    ['Ana Lima', '', 'ana@x.com', 'AGRONOMIA', 'CANCELADO'],
  ]);
  const r = resolverMatricula('Ana Lima', b);
  assert.strictEqual(r.por, 'matricula-desempate');
  assert.strictEqual(r.matricula, '2022050');
});

test('só vínculo cancelado sem número: não há o que buscar', () => {
  const b = base([['Ana Lima', '', 'ana@x.com', 'AGRONOMIA', 'CANCELADO']]);
  assert.strictEqual(resolverMatricula('Ana Lima', b).motivo, 'sem-matricula');
});

test('nome aproximado: primeiro e último iguais, uma palavra de diferença', () => {
  const b = base([['Ana Beatriz Lima', '2021007', 'ana@x.com', 'FLORESTAL', 'ATIVO']]);
  const r = resolverMatricula('Ana Lima', b);
  assert.strictEqual(r.por, 'nome-aproximado');
  assert.strictEqual(r.matricula, '2021007');
});

test('último nome diferente não é nome aproximado', () => {
  const b = base([['Ana Beatriz Souza', '2021007', 'ana@x.com', 'FLORESTAL', 'ATIVO']]);
  assert.strictEqual(resolverMatricula('Ana Lima', b).motivo, 'fora-da-graduacao');
});

test('quem não está na base de graduação é dito assim, e não "não encontrado"', () => {
  assert.strictEqual(resolverMatricula('Fulano De Tal Neto', base([])).motivo, 'fora-da-graduacao');
});

test('nomes parecidos de pessoas diferentes não viram desempate', () => {
  const b = base([
    ['Ana Beatriz Lima', '2021007', 'ab@x.com', 'FLORESTAL', 'ATIVO'],
    ['Ana Carolina Lima', '2021008', 'ac@y.com', 'FLORESTAL', 'ATIVO'],
  ]);
  assert.strictEqual(resolverMatricula('Ana Lima', b).motivo, 'nome-ambiguo');
});

test('empate de status: ganha a matrícula mais recente', () => {
  const v = [
    { mat: '2018001', mail: 'a@x.com', curso: 'X', st: 'ATIVO' },
    { mat: '2023001', mail: 'a@x.com', curso: 'Y', st: 'ATIVO' },
  ];
  assert.strictEqual(melhorVinculo(v).mat, '2023001');
});

test('vínculo vivo ganha do cancelado mesmo sendo matrícula mais antiga', () => {
  const v = [
    { mat: '2023001', mail: 'a@x.com', curso: 'Y', st: 'CANCELADO' },
    { mat: '2018001', mail: 'a@x.com', curso: 'X', st: 'ATIVO' },
  ];
  assert.strictEqual(melhorVinculo(v).mat, '2018001');
});

const { nivelDoRegistro } = require('../src/historico/perfil-discente');

test('quem foi achado na Graduação é graduação', () => {
  assert.strictEqual(nivelDoRegistro({ estado: 'ok', por: 'matricula-desempate' }), 'graduacao');
});

test('quem foi achado no módulo da pós é pós-graduação', () => {
  assert.strictEqual(nivelDoRegistro({ estado: 'ok', por: 'nome-pos' }), 'pos-graduacao');
});

test('quem não foi achado em nenhum dos dois não ganha nível no palpite', () => {
  assert.strictEqual(nivelDoRegistro({ estado: 'fora-da-graduacao', pos: 'nao-achado' }), null);
  assert.strictEqual(nivelDoRegistro({ estado: 'homonimo-real' }), null);
  assert.strictEqual(nivelDoRegistro(null), null);
});

test('nível já gravado no registro manda', () => {
  assert.strictEqual(nivelDoRegistro({ estado: 'ok', por: 'matricula', nivel: 'pos-graduacao' }), 'pos-graduacao');
});

const { consolidarCandidatos } = require('../src/historico/perfil-discente');

test('candidatos que concordam resolvem o campo sem resolver a identidade', () => {
  const r = consolidarCandidatos([
    { sexo: 'F', corRaca: 'Parda', possuiDeficiencia: 'Não', cota: 'A0' },
    { sexo: 'F', corRaca: 'Parda', possuiDeficiencia: 'Não', cota: '*L2' },
  ]);
  assert.strictEqual(r.perfil.sexo, 'F');
  assert.strictEqual(r.perfil.corRaca, 'Parda');
  assert.strictEqual(r.discordamComoPessoa, false);
  // cota é de vínculo: discorda sem desqualificar a pessoa
  assert.strictEqual(r.perfil.cota, null);
  assert.deepStrictEqual(r.divergentes, ['cota']);
});

test('campo de pessoa em que discordam fica nulo e anotado', () => {
  const r = consolidarCandidatos([
    { sexo: 'F', corRaca: 'Parda' },
    { sexo: 'M', corRaca: 'Parda' },
  ]);
  assert.strictEqual(r.perfil.sexo, null);
  assert.strictEqual(r.perfil.corRaca, 'Parda');
  assert.strictEqual(r.discordamComoPessoa, true);
  assert.ok(r.divergentes.includes('sexo'));
});

test('quem não declarou não conta como discordância', () => {
  const r = consolidarCandidatos([
    { sexo: 'F', corRaca: 'Parda' },
    { sexo: 'F', corRaca: null },
  ]);
  assert.strictEqual(r.perfil.corRaca, 'Parda');
  assert.deepStrictEqual(r.divergentes, []);
  assert.strictEqual(r.resolvidosDePessoa, 2);
});

test('nenhum candidato declarou nada: nada é resolvido', () => {
  const r = consolidarCandidatos([{}, {}]);
  assert.strictEqual(r.resolvidosDePessoa, 0);
  assert.strictEqual(r.perfil.sexo, null);
});

// ── classificarPerfil: as quatro réguas do cartão "Perfil dos membros" ──────
const { classificarPerfil } = require('../src/historico/perfil-discente');

test('vulnerabilidade: cota de RENDA é sim, nos códigos velhos e nos novos', () => {
  for (const cota of ['*L1 - renda até 1,5 SM', 'L2 - PPI com renda', '*L10 - PcD PPI com renda', 'LB_PPI - LB_PPI - renda até 1 SM', 'LB_Q - LB_Q - Quilombola, renda']) {
    assert.strictEqual(classificarPerfil({ cota }).vulnerabilidade, 'sim', cota);
  }
});

test('vulnerabilidade: grupo informado mas não por renda é não', () => {
  for (const cota of ['A0 - Ampla Concorrência', 'AC - AC - Ampla', '*L6 - PPI independente da renda', 'LI_EP - LI_EP - escola pública', 'B7769 - concluiu no Pará']) {
    assert.strictEqual(classificarPerfil({ cota }).vulnerabilidade, 'nao', cota);
  }
});

test('vulnerabilidade: sem grupo de inscrição é sem informação, nunca "não"', () => {
  for (const cota of [null, undefined, '', '-']) {
    assert.strictEqual(classificarPerfil({ cota }).vulnerabilidade, null, String(cota));
  }
});

test('indígena: vale a cor/raça OU a comunidade declarada', () => {
  assert.strictEqual(classificarPerfil({ corRaca: 'Indígena' }).indigena, 'sim');
  assert.strictEqual(classificarPerfil({ corRaca: 'Parda', comunidade: 'Indígena' }).indigena, 'sim');
  assert.strictEqual(classificarPerfil({ corRaca: 'Parda' }).indigena, 'nao');
  assert.strictEqual(classificarPerfil({}).indigena, null);
});

test('indígena: cota PPI não decide — preto, pardo OU indígena não separa', () => {
  assert.strictEqual(classificarPerfil({ cota: 'L2 - PPI com renda' }).indigena, null);
});

test('quilombola: comunidade declarada OU a cota de quilombola', () => {
  assert.strictEqual(classificarPerfil({ comunidade: 'Quilombola' }).quilombola, 'sim');
  assert.strictEqual(classificarPerfil({ cota: 'LB_Q - LB_Q - Quilombola' }).quilombola, 'sim');
  assert.strictEqual(classificarPerfil({ comunidade: 'Outra' }).quilombola, 'nao');
  assert.strictEqual(classificarPerfil({ cota: 'A0 - Ampla' }).quilombola, null);
});

test('PcD: o campo declarado OU uma cota de pessoa com deficiência', () => {
  assert.strictEqual(classificarPerfil({ possuiDeficiencia: 'Sim' }).pcd, 'sim');
  assert.strictEqual(classificarPerfil({ possuiDeficiencia: 'Não', cota: 'LI_PcD - LI_PcD - com deficiência' }).pcd, 'sim');
  assert.strictEqual(classificarPerfil({ possuiDeficiencia: 'Não' }).pcd, 'nao');
  assert.strictEqual(classificarPerfil({}).pcd, null);
});

// ── classeCota: o detalhe da vulnerabilidade por grupo de inscrição ─────────
const { classeCota } = require('../src/historico/perfil-discente');

test('classeCota: renda com PPI, nos códigos velhos e nos novos', () => {
  for (const c of ['L2 - PPI com renda', '*L10 - PcD PPI com renda', 'LB_PPI - LB_PPI - renda até 1 SM']) {
    assert.strictEqual(classeCota(c), 'renda_ppi', c);
  }
});

test('classeCota: as demais cotas de renda', () => {
  for (const c of ['*L1 - renda até 1,5 SM', 'L9 - PcD com renda', 'LB_EP - LB_EP - renda', 'LB_PcD - LB_PcD - renda', 'LB_Q - LB_Q - Quilombola, renda']) {
    assert.strictEqual(classeCota(c), 'renda_ep', c);
  }
});

test('classeCota: escola pública sem critério de renda', () => {
  for (const c of ['*L5 - independentemente da renda', '*L6 - PPI independente da renda', 'L14 - PcD PPI', 'LI_EP - LI_EP - escola pública', 'LI_PPI - LI_PPI - PPI', 'LI_PcD - LI_PcD - PcD']) {
    assert.strictEqual(classeCota(c), 'ep', c);
  }
});

test('classeCota: ampla concorrência e o que não é cota de lei (bônus regional, Libras)', () => {
  for (const c of ['A0 - Ampla Concorrência', 'AC - AC - Ampla', '*B7769 - concluiu no Pará', 'V7770 - Surdos Letras-Libras']) {
    assert.strictEqual(classeCota(c), 'ampla', c);
  }
});

test('classeCota: sem grupo de inscrição é null', () => {
  for (const c of [null, undefined, '', '-']) assert.strictEqual(classeCota(c), null, String(c));
});

test('classeCota e classificarPerfil concordam: renda_* é exatamente a vulnerabilidade', () => {
  const codigos = ['L1', 'L2', 'L5', 'L6', 'L9', 'L10', 'L13', 'L14', 'LB_PPI', 'LB_EP', 'LB_PcD', 'LB_Q', 'LI_PPI', 'LI_EP', 'LI_PcD', 'A0', 'AC', 'B7769', 'V7770'];
  for (const cod of codigos) {
    const cota = cod + ' - x';
    const ehRenda = String(classeCota(cota)).startsWith('renda_');
    assert.strictEqual(ehRenda, classificarPerfil({ cota }).vulnerabilidade === 'sim', cod);
  }
});

// ── classeIngresso: por onde a pessoa entrou, para o cálculo SOBRE O TOTAL ───
const { classeIngresso } = require('../src/historico/perfil-discente');

test('classeIngresso: o grupo de inscrição gravado decide primeiro', () => {
  assert.strictEqual(classeIngresso({ cota: 'L2 - PPI renda', formaIngresso: 'SISU', matricula: '2021000001' }), 'renda');
  assert.strictEqual(classeIngresso({ cota: 'LB_EP - renda', formaIngresso: 'VESTIBULAR', matricula: '2024000001' }), 'renda');
  assert.strictEqual(classeIngresso({ cota: 'L6 - PPI sem renda', formaIngresso: 'SISU', matricula: '2020000001' }), 'ep');
  assert.strictEqual(classeIngresso({ cota: 'A0 - Ampla', formaIngresso: 'SISU', matricula: '2023000001' }), 'ampla');
});

test('classeIngresso: formas de ingresso que não têm grupo de cota por definição', () => {
  assert.strictEqual(classeIngresso({ formaIngresso: 'PROJETO FORMA PARÁ', matricula: '2022000001' }), 'forma_para');
  assert.strictEqual(classeIngresso({ formaIngresso: 'PROCESSO SELETIVO ESPECIAL - PSE', matricula: '2021000001' }), 'pse');
  assert.strictEqual(classeIngresso({ formaIngresso: 'PROCESSO SELETIVO ESPECÍFICO', matricula: '2021000001' }), 'especifico');
  assert.strictEqual(classeIngresso({ formaIngresso: 'PROGRAMAS ESPECIAIS', matricula: '2021000001' }), 'especifico');
  assert.strictEqual(classeIngresso({ formaIngresso: 'PROMOVER ANDIFES', matricula: '2021000001' }), 'especifico');
});

test('classeIngresso: SISU/vestibular de 2019 a 2022 sem grupo é ampla DEDUZIDA', () => {
  for (const ano of ['2019', '2020', '2021', '2022']) {
    assert.strictEqual(classeIngresso({ cota: '-', formaIngresso: 'SISU', matricula: ano + '000123' }), 'ampla_deduzida', ano);
  }
  assert.strictEqual(classeIngresso({ cota: null, formaIngresso: 'VESTIBULAR', matricula: '2020000123' }), 'ampla_deduzida');
});

test('classeIngresso: fora de 2019-2022 o vazio continua desconhecido, sem dedução', () => {
  assert.strictEqual(classeIngresso({ cota: '-', formaIngresso: 'SISU', matricula: '2017000001' }), 'sem_registro');
  assert.strictEqual(classeIngresso({ cota: '-', formaIngresso: 'SISU', matricula: '2024000001' }), 'sem_registro');
  assert.strictEqual(classeIngresso({ cota: '-', formaIngresso: 'TRANSF. COMPULSORIA', matricula: '2021000001' }), 'sem_registro');
  assert.strictEqual(classeIngresso({}), 'sem_registro');
});

test('mulher: sexo da ficha; sem sexo = sem informação', () => {
  assert.strictEqual(classificarPerfil({ sexo: 'F' }).mulher, 'sim');
  assert.strictEqual(classificarPerfil({ sexo: 'M' }).mulher, 'nao');
  assert.strictEqual(classificarPerfil({ sexo: null }).mulher, null);
});

test('negro: preta ou parda, como no IBGE; sem cor/raça = sem informação', () => {
  assert.strictEqual(classificarPerfil({ corRaca: 'Preta' }).negro, 'sim');
  assert.strictEqual(classificarPerfil({ corRaca: 'Parda' }).negro, 'sim');
  assert.strictEqual(classificarPerfil({ corRaca: 'Indígena' }).negro, 'nao');
  assert.strictEqual(classificarPerfil({ corRaca: 'Branca' }).negro, 'nao');
  assert.strictEqual(classificarPerfil({}).negro, null);
});
