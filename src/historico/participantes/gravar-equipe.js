// Grava a lista NOMINAL de equipe e público alvo de uma ação em acao_pessoa.
//
// Esta tabela não é publicada. Ela existe para que os indicadores PA8 e PA9 do
// IBEU ("docentes/técnicos ENVOLVIDOS em extensão") possam contar PESSOA
// DISTINTA entre ações, em vez de só quem coordena. O site recebe agregados.
//
// Idempotente por ação: apaga as linhas daquele código e grava as novas. Isso
// faz a recoleta de uma ação substituir o que havia, nunca duplicar.

const LOTE = 500;

async function gravarEquipe(client, codigo, linhas) {
  if (!codigo) throw new Error('gravarEquipe: código vazio');

  // Apagar ANTES de gravar: se a coleta nova vier menor (membro removido da
  // equipe no SIGAA), o resto não pode sobreviver de uma coleta anterior.
  const { error: erroDel } = await client.from('acao_pessoa').delete().eq('codigo', codigo);
  if (erroDel) throw new Error('acao_pessoa (delete): ' + erroDel.message);

  const lista = linhas || [];
  if (!lista.length) return { codigo, gravadas: 0 };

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
