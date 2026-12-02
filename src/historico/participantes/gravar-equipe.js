// Grava a lista NOMINAL de equipe e público alvo de uma ação em acao_pessoa.
//
// Esta tabela não é publicada. Ela existe para que os indicadores PA8 e PA9 do
// IBEU ("docentes/técnicos ENVOLVIDOS em extensão") possam contar PESSOA
// DISTINTA entre ações, em vez de só quem coordena. O site recebe agregados.
//
// Idempotente por ação: apaga as linhas daquele código e grava as novas. Isso
// faz a recoleta de uma ação substituir o que havia, nunca duplicar — mas só
// quando há o que gravar. Lista vazia preserva o que já estava lá (veja abaixo).

const LOTE = 500;

async function gravarEquipe(client, codigo, linhas) {
  if (!codigo) throw new Error('gravarEquipe: código vazio');

  const lista = linhas || [];

  // VAZIO NÃO APAGA. Apagar antes de gravar é certo quando há o que gravar —
  // membro removido da equipe no SIGAA não pode sobreviver de uma coleta
  // anterior. Mas lista vazia quase nunca significa "a equipe foi dissolvida":
  // significa que o robô não achou a tela, ou que a página veio incompleta.
  // Toda ação tem ao menos quem a coordena.
  //
  // Até 01/12/2026 o vazio apagava a lista e não inseria nada, deixando a ação
  // sem ninguém. É o mesmo padrão que zerou 36 ações no coletor de
  // participantes: resultado vazio aceito como se fosse resposta.
  //
  // O preço de preservar: se uma equipe REALMENTE esvaziar no SIGAA, a lista
  // antiga fica. É o mal menor, e quem chama recebe `preservado` para saber.
  if (!lista.length) return { codigo, gravadas: 0, preservado: true };

  const { error: erroDel } = await client.from('acao_pessoa').delete().eq('codigo', codigo);
  if (erroDel) throw new Error('acao_pessoa (delete): ' + erroDel.message);

  // `ordem` é a posição dentro da própria lista, e entra na chave primária:
  // duas pessoas de mesmo nome na mesma ação continuam sendo duas linhas.
  const contador = { membros: 0, publico: 0 };
  const registros = lista.map((l) => {
    const qual = l.lista === 'publico' ? 'publico' : 'membros';
    return {
      codigo,
      lista: qual,
      ordem: contador[qual]++,
      nome: l.nome || '',
      categoria: l.categoria,
      funcao: l.funcao || null,
    };
  });

  for (let i = 0; i < registros.length; i += LOTE) {
    const { error } = await client.from('acao_pessoa').insert(registros.slice(i, i + LOTE));
    if (error) throw new Error('acao_pessoa (insert): ' + error.message);
  }

  return { codigo, gravadas: registros.length, membros: contador.membros, publico: contador.publico };
}

module.exports = { gravarEquipe };
