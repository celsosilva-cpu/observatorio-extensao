#!/usr/bin/env node
// Validação por amostra — passo 1: sortear as ações e montar as planilhas.
//
// Uso:  node scripts/validacao-sortear.js [--n=300] [--semente=2026] [--rodada=2026-12] [--anos=2024,2025]
//
// Lê o que está PUBLICADO (site/observatorio/dados.json) e grava, em
// data-privado/validacao/<rodada>/:
//   amostra.json        as ações sorteadas, a semente e a tabela de estratos
//   codigos.txt         um código por linha (entra no passo 2, a captura)
//   avaliadora-A.xlsx   planilha da primeira pessoa
//   avaliadora-B.xlsx   planilha da segunda pessoa (idêntica; cada uma preenche a sua)
//
// Não abre o SIGAA e não toca no banco. Pode rodar quantas vezes quiser: com a
// mesma semente e o mesmo dados.json, sorteia as mesmas ações. Só não regrava
// por cima de uma rodada que já existe — planilha preenchida não se perde.

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { sortear, linhasDaPlanilha, CAMPOS } = require('../src/historico/validacao-amostra');

const arg = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
};
const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Belem' });
const N = Number(arg('n', 300));
const SEMENTE = Number(arg('semente', 2026));
const RODADA = arg('rodada', hoje.slice(0, 7));
const ANOS = arg('anos', '').split(',').map((s) => s.trim()).filter(Boolean);

const raiz = path.join(__dirname, '..');
const dados = JSON.parse(fs.readFileSync(path.join(raiz, 'site', 'observatorio', 'dados.json'), 'utf8'));
const base = dados.acoes.filter((a) => !ANOS.length || ANOS.includes(String(a.ano)));

const destino = path.join(raiz, 'data-privado', 'validacao', RODADA);
if (fs.existsSync(path.join(destino, 'amostra.json'))) {
  console.error(`A rodada ${RODADA} já existe em ${destino}.`);
  console.error('Para sortear de novo, use outra --rodada= (ou apague a pasta, se as planilhas ainda estiverem vazias).');
  process.exit(1);
}
fs.mkdirSync(destino, { recursive: true });

const { amostra, estratos, total } = sortear(base, { n: N, semente: SEMENTE });

fs.writeFileSync(path.join(destino, 'amostra.json'), JSON.stringify({
  rodada: RODADA, sorteadoEm: hoje, semente: SEMENTE, n: amostra.length, baseTotal: total,
  anos: ANOS.length ? ANOS : 'todos', dadosAtualizadoEm: dados.atualizado, dadosGeradoEm: dados.geradoEm,
  estratos, acoes: amostra,
}, null, 2), 'utf8');
fs.writeFileSync(path.join(destino, 'codigos.txt'), amostra.map((a) => a.cod).join('\n') + '\n', 'utf8');

function planilha(quem) {
  const linhas = linhasDaPlanilha(amostra);
  const cab = ['Código', 'Campo', 'Valor publicado no Observatório', 'Confere com o SIGAA? (S/N)', 'Se N: valor correto no SIGAA', 'Observação', 'Como decidir', 'campoId'];
  const corpo = linhas.map((l) => [l.codigo, l.campo, l.valorPublicado, '', '', '', l.criterio, l.campoId]);
  const ws = XLSX.utils.aoa_to_sheet([cab, ...corpo]);
  ws['!cols'] = [{ wch: 13 }, { wch: 26 }, { wch: 70 }, { wch: 14 }, { wch: 40 }, { wch: 30 }, { wch: 44 }, { hidden: true }];
  ws['!autofilter'] = { ref: `A1:G${corpo.length + 1}` };

  const leia = [
    ['Conferência por amostra — Observatório da Extensão (UFRA/PROEX)'],
    [`Rodada ${RODADA} · planilha ${quem} · ${amostra.length} ações · ${CAMPOS.length} campos por ação`],
    [],
    ['1. Abra cada ação no SIGAA (Extensão > Buscar Ações > código) e compare campo por campo.'],
    ['2. Na coluna D escreva S se o valor publicado confere com a tela, N se não confere.'],
    ['3. Se N, copie na coluna E o valor que está na tela do SIGAA. Se no SIGAA o campo está em branco, escreva (vazio).'],
    ['4. A coluna G diz como decidir cada campo. Na dúvida, marque N e explique na coluna F.'],
    ['5. Não combine respostas com a outra pessoa que confere, nem tire dúvidas com ela: as duas planilhas são comparadas depois.'],
    ['   Dúvida que as instruções não resolvem: marque N, explique na coluna F e siga adiante.'],
    ['6. Se a ação mudou no SIGAA depois da coleta (ex.: situação), a referência é a página guardada no dia da captura.'],
    [],
    ['Esta planilha fica em data-privado e não vai para o repositório.'],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(leia), 'Leia primeiro');
  XLSX.utils.book_append_sheet(wb, ws, 'Conferência');
  XLSX.writeFile(wb, path.join(destino, `avaliadora-${quem}.xlsx`), { compression: true });
}
planilha('A');
planilha('B');

console.log(`=== Sorteio da rodada ${RODADA} (semente ${SEMENTE}) ===`);
console.log(`Base: ${total} ações publicadas (dados de ${dados.atualizado})`);
console.log(`Sorteadas: ${amostra.length} · linhas por planilha: ${amostra.length * CAMPOS.length}`);
estratos.forEach((e) => console.log(`  ${e.estrato.replace('|', ' · ').padEnd(34)} ${String(e.sorteadas).padStart(3)} de ${e.naBase}`));
console.log(`\nGravado em ${destino}`);
console.log('Próximo passo (abre o SIGAA): node scripts/validacao-capturar.js --rodada=' + RODADA);
