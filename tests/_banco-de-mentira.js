// Dublê do cliente do Supabase para os testes de storage.js: tabelas em memória
// e só os verbos que o storage usa. Não fala com rede nem com banco nenhum.
//
//   const banco = bancoDeMentira({ fila_detalhamento: [{ codigo: 'EV001-2025', ... }] });
//   storage.usarCliente(banco);          // ... e storage.usarCliente(null) ao fim
//   banco.tabela('fila_detalhamento')    // as linhas, para conferir o que foi gravado

function comoRegex(padrao) {
  const fonte = String(padrao).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${fonte}$`, 'i');
}

function bancoDeMentira(tabelas = {}) {
  const dados = {};
  Object.keys(tabelas).forEach((t) => { dados[t] = tabelas[t].map((l) => ({ ...l })); });

  function consulta(nome) {
    const filtros = [];
    let operacao = 'select';
    let carga = null;
    let opcoes = {};
    let ordem = null;
    let limite = null;

    const linhasFiltradas = () => (dados[nome] || []).filter((l) => filtros.every((f) => f(l)));

    function executar() {
      const alvo = linhasFiltradas();
      if (operacao === 'update') {
        alvo.forEach((l) => Object.assign(l, carga));
        return { data: null, error: null };
      }
      let saida = alvo.slice();
      if (ordem) {
        saida.sort((a, b) => (a[ordem.coluna] < b[ordem.coluna] ? -1 : a[ordem.coluna] > b[ordem.coluna] ? 1 : 0));
        if (ordem.descendente) saida.reverse();
      }
      const total = saida.length;
      if (limite != null) saida = saida.slice(0, limite);
      if (opcoes.head) return { data: null, count: total, error: null };
      return { data: saida.map((l) => ({ ...l })), count: opcoes.count ? total : null, error: null };
    }

    const q = {
      select(_colunas, o = {}) { opcoes = o; return q; },
      update(obj) { operacao = 'update'; carga = obj; return q; },
      eq(coluna, valor) { filtros.push((l) => l[coluna] === valor); return q; },
      neq(coluna, valor) { filtros.push((l) => l[coluna] !== valor); return q; },
      in(coluna, valores) { filtros.push((l) => valores.includes(l[coluna])); return q; },
      lt(coluna, valor) { filtros.push((l) => l[coluna] < valor); return q; },
      ilike(coluna, padrao) { const r = comoRegex(padrao); filtros.push((l) => r.test(String(l[coluna] ?? ''))); return q; },
      not(coluna, operador, valor) {
        if (operador !== 'ilike') throw new Error(`dublê: not(${operador}) não implementado`);
        const r = comoRegex(valor);
        filtros.push((l) => !r.test(String(l[coluna] ?? '')));
        return q;
      },
      order(coluna, o = {}) { ordem = { coluna, descendente: o.ascending === false }; return q; },
      limit(n) { limite = n; return q; },
      maybeSingle() { const r = executar(); return Promise.resolve({ data: (r.data && r.data[0]) || null, error: null }); },
      then(resolver, rejeitar) { return Promise.resolve(executar()).then(resolver, rejeitar); },
    };
    return q;
  }

  return {
    from: (nome) => consulta(nome),
    tabela: (nome) => dados[nome] || [],
  };
}

module.exports = { bancoDeMentira };
