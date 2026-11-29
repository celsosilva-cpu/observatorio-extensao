const test = require('node:test');
const assert = require('node:assert');
const { POLOS, VAGAS_POR_POLO, ehComponenteFormaPara, resumoFormaPara,
  mencionaFormaPara, polosCitados } = require('../src/historico/forma-para');
const { CURSOS: CURSOS_SEDE } = require('../src/historico/creditacao-curricular');

/* O levantamento DEC/PROEX de 13/11/2026 sobre a vinculação institucional dos
   polos. Os testes guardam a fidelidade ao documento — se alguém reescrever o
   módulo, os totais têm de continuar batendo com as duas tabelas de
   distribuição que o próprio documento traz (por campus e por curso). */

test('são 38 polos, cada um com polo, curso, grau e campus ofertante', () => {
  assert.strictEqual(POLOS.length, 38);
  const graus = new Set(['Bacharelado', 'Licenciatura']);
  POLOS.forEach((p) => {
    assert.ok(p.polo && p.curso && p.campus, `${p.polo}: faltou campo obrigatório`);
    assert.ok(graus.has(p.grau), `${p.polo}: grau inesperado ${p.grau}`);
  });
});

test('nenhum polo repetido', () => {
  const nomes = new Set(POLOS.map((p) => p.polo));
  assert.strictEqual(nomes.size, POLOS.length);
});

test('a distribuição por campus ofertante é a do documento', () => {
  const r = resumoFormaPara();
  assert.deepStrictEqual(Object.fromEntries(r.porCampus), {
    'Belém': 11, 'Parauapebas': 8, 'Capanema': 6, 'Paragominas': 5, 'Tomé-Açu': 5, 'Capitão Poço': 3,
  });
  assert.strictEqual(r.campi, 6);
});

test('a distribuição por curso é a do documento', () => {
  const r = resumoFormaPara();
  assert.deepStrictEqual(Object.fromEntries(r.porCurso), {
    'Agronomia': 16, 'Sistemas de Informação': 4, 'Administração': 3, 'Ciências Contábeis': 3,
    'Enfermagem': 2, 'Engenharia Florestal': 2, 'Letras - Língua Portuguesa': 2, 'Medicina Veterinária': 2,
    'Computação': 1, 'Engenharia Ambiental e Energias Renováveis': 1, 'Engenharia de Pesca': 1, 'Zootecnia': 1,
  });
  assert.strictEqual(r.cursos, 12);
});

test('1.900 vagas, a 50 por polo', () => {
  assert.strictEqual(VAGAS_POR_POLO, 50);
  assert.strictEqual(resumoFormaPara().vagas, 1900);
});

/* A regra que o documento enuncia: o polo é ofertado pelo campus que já tem
   aquele curso na grade regular — não pelo campus mais perto. Os dois exemplos
   que o próprio documento dá para ilustrar isso. */
test('a vinculação é pelo curso, não pela geografia', () => {
  const parauapebas = POLOS.find((p) => p.polo === 'Parauapebas');
  assert.strictEqual(parauapebas.curso, 'Medicina Veterinária');
  assert.strictEqual(parauapebas.campus, 'Belém', 'Parauapebas não oferece Medicina Veterinária');
  const tomeAcu = POLOS.find((p) => p.polo === 'Tomé-Açu');
  assert.strictEqual(tomeAcu.curso, 'Agronomia');
  assert.strictEqual(tomeAcu.campus, 'Paragominas', 'Tomé-Açu não oferece Agronomia');
});

/* Santa Izabel é o único polo com ressalva: o edital traz erro material no
   campo do campus ofertante. A ressalva viaja junto do dado. */
test('a ressalva de Santa Izabel do Pará viaja junto do polo', () => {
  const comRessalva = POLOS.filter((p) => p.ressalva);
  assert.strictEqual(comRessalva.length, 1);
  assert.strictEqual(comRessalva[0].polo, 'Santa Izabel do Pará');
  assert.strictEqual(comRessalva[0].campus, 'Belém');
  assert.match(comRessalva[0].ressalva, /erro material/);
});

test('todo campus ofertante é um campus que tem aquele curso na sede', () => {
  // O documento diz que o critério é esse; aqui ele é CONFERIDO contra o quadro
  // dos 44 cursos de sede. Os dois documentos nomeiam os mesmos cursos de
  // formas diferentes — o edital diz "Sistemas DE Informação" e o quadro da
  // PROEX, "Sistemas DA Informação"; "Letras - Língua Portuguesa" vira "Letras
  // - Português"; e o quadro grafa "Enérgias" com acento. São os mesmos
  // cursos, e esta tabela é a ponte entre as duas gramáticas.
  const ALIAS = {
    'Letras - Língua Portuguesa': 'Letras - Português',
    'Computação': 'Computação (LICENCIATURA)',
    'Sistemas de Informação': 'Sistemas da Informação',
    'Engenharia Ambiental e Energias Renováveis': 'Engenharia Ambiental e Enérgias Renováveis',
  };
  const naSede = new Set(CURSOS_SEDE.map((c) => c.curso + '|' + c.campus));
  const fora = POLOS.filter((p) => !naSede.has((ALIAS[p.curso] || p.curso) + '|' + p.campus))
    .map((p) => p.polo + ': ' + p.curso + ' / ' + p.campus);
  assert.deepStrictEqual(fora, [], 'polo ofertado por campus que não tem o curso: ' + fora.join(' · '));
});

test('reconhece o componente do Forma Pará pelo código', () => {
  assert.ok(ehComponenteFormaPara('AGFPR565'), 'Agronomia Forma Pará');
  assert.ok(ehComponenteFormaPara('MVFPP024'), 'Medicina Veterinária Forma Pará');
  assert.ok(ehComponenteFormaPara('SIFPR565'));
  assert.ok(ehComponenteFormaPara('CCFPR509'));
  assert.ok(ehComponenteFormaPara('ENFFPM0023'), 'Enfermagem tem três letras de curso');
  // Os de sede não podem cair aqui.
  assert.ok(!ehComponenteFormaPara('AGCAP269'));
  assert.ok(!ehComponenteFormaPara('MVBEL228'));
  assert.ok(!ehComponenteFormaPara('LLBEL132'));
  assert.ok(!ehComponenteFormaPara(''));
  assert.ok(!ehComponenteFormaPara(null));
});

/* O TEXTO COMO FONTE — e a armadilha do "forma para"
   O SIGAA não marca o programa em campo nenhum, então quem diz que a ação é do
   Forma Pará, quase sempre, é o resumo escrito pelo coordenador. O risco é
   óbvio: "uma forma para a interação" é português corrente. Destas 3.660 ações
   (14/11/2026), 61 traziam a expressão e só 44 falavam do programa. */

test('reconhece o programa quando o texto o nomeia', () => {
  assert.ok(mencionaFormaPara('curso de Agronomia do Forma Pará em Dom Eliseu'), 'com acento');
  assert.ok(mencionaFormaPara('PROGRAMA FORMA PARA'), 'caixa alta');
  assert.ok(mencionaFormaPara('convênio SECTET/UFRA/FADESP Forma Para 2021'), 'seguido de ano');
  assert.ok(mencionaFormaPara('turma do forma Para de Mocajuba'), 'seguido de polo');
  assert.ok(mencionaFormaPara('discentes do Projeto Forma Pará'), 'dentro da frase');
});

test('não confunde o programa com a frase "forma para"', () => {
  assert.ok(!mencionaFormaPara('uma forma para a interação entre as disciplinas'));
  assert.ok(!mencionaFormaPara('buscamos uma forma para que todos participem'));
  assert.ok(!mencionaFormaPara('a melhor forma para se chegar ao resultado'));
  assert.ok(!mencionaFormaPara('evento sobre fruticultura'));
  assert.ok(!mencionaFormaPara(''));
  assert.ok(!mencionaFormaPara(null));
});

test('acha os polos nomeados no texto, sem casar pedaço de palavra', () => {
  assert.deepStrictEqual(polosCitados('Feira em Dom Eliseu e em Mocajuba'), ['Dom Eliseu', 'Mocajuba']);
  // "Colares" dentro de "escolares" era o falso positivo real desta base.
  assert.deepStrictEqual(polosCitados('atividades escolares no município'), []);
  assert.deepStrictEqual(polosCitados('visita a Portelinha'), []);
  assert.deepStrictEqual(polosCitados('turma de Portel'), ['Portel']);
  assert.deepStrictEqual(polosCitados('evento em Belém'), []);
});
