// A publicação que acontece SOZINHA ao fim de cada coleta — e a que alguém pede
// pelo botão. As duas passam por aqui para deixarem o mesmo rastro no registro
// de atividades: o que foi publicado, por causa de quê, e em nome de quem.

const publicador = require('./index');
const area = require('../api/area');

function mensagemDoCommit({ motivo, execucaoId, quem }) {
  const coleta = execucaoId ? ` (coleta nº ${execucaoId})` : '';
  const autor = quem ? `\n\nPedida por ${quem}, pela área restrita.` : '';
  return `data(observatorio): atualização do site pelo servidor — ${motivo}${coleta}${autor}`;
}

// Transforma o resultado do publicador numa linha do registro de atividades.
function linhaDoResultado(prefixo, r, extra) {
  if (r.publicado) return { acao: `${prefixo}.feita`, detalhes: { ...extra, arquivos: r.arquivos, commit: r.commit.slice(0, 7) } };
  if (r.semMudanca) return { acao: `${prefixo}.sem-mudanca`, detalhes: extra };
  if (r.desligada) return { acao: `${prefixo}.desligada`, detalhes: { ...extra, motivo: r.motivoDaRecusa } };
  return { acao: `${prefixo}.recusada`, detalhes: { ...extra, motivo: r.motivoDaRecusa } };
}

// Chamado pelo orquestrador quando uma coleta termina bem.
// pedidaPor: { usuario: {id, login, nome} | null, origem } — quem começou a coleta.
async function depoisDaColeta({ motivo, execucaoId, pedidaPor }, deps = {}) {
  const pub = deps.publicador || publicador;
  const registrar = deps.registrar || area.registrar;
  const usuario = pedidaPor?.usuario || null;
  const resultado = await pub.publicar({
    motivo,
    mensagem: mensagemDoCommit({ motivo, execucaoId, quem: usuario?.nome }),
  });
  const linha = linhaDoResultado('publicacao.automatica', resultado,
    { depois_de: motivo, execucao_id: execucaoId ?? null, origem: pedidaPor?.origem || null });
  await registrar({ req: null, usuario, ...linha });
  return resultado;
}

// Chamado pelo botão "Publicar agora". O pedido já foi registrado por quem
// chama (antes de agir); aqui fica o desfecho.
async function aPedido({ usuario }, deps = {}) {
  const pub = deps.publicador || publicador;
  const registrar = deps.registrar || area.registrar;
  const motivo = 'a pedido';
  const resultado = await pub.publicar({ motivo, mensagem: mensagemDoCommit({ motivo, quem: usuario?.nome }) });
  await registrar({ req: null, usuario, ...linhaDoResultado('publicacao', resultado, { origem: 'área restrita' }) });
  return resultado;
}

module.exports = { depoisDaColeta, aPedido, mensagemDoCommit, linhaDoResultado };
