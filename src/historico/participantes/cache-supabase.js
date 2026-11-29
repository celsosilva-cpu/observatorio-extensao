// Cache persistente de categorias por CPF (guarda só o hash — LGPD).

// Carrega TODO o cache em memória: { [cpf_hash]: categoria }.
async function carregarCacheSupabase(client) {
  const cache = {};
  const passo = 1000;
  for (let de = 0; ; de += passo) {
    const { data, error } = await client
      .from('pessoa_categoria')
      .select('cpf_hash, categoria')
      .range(de, de + passo - 1);
    if (error) throw new Error('pessoa_categoria (select): ' + error.message);
    data.forEach((r) => { cache[r.cpf_hash] = r.categoria; });
    if (data.length < passo) break;
  }
  return cache;
}

// Upsert de uma categoria (idempotente pela PK cpf_hash).
async function salvarCategoria(client, cpfHash, categoria) {
  const { error } = await client
    .from('pessoa_categoria')
    .upsert({ cpf_hash: cpfHash, categoria }, { onConflict: 'cpf_hash' });
  if (error) throw new Error('pessoa_categoria (upsert): ' + error.message);
}

// Migração incremental do cache legado (SHA-256 puro) para HMAC.
// Chamada quando um CPF é encontrado pelo hash antigo: grava a linha nova com
// o HMAC e remove a antiga. A ordem importa — grava primeiro, apaga depois —
// para que uma falha no meio nunca perca a entrada.
async function migrarParaHmac(client, hashNovo, hashLegado, categoria) {
  await salvarCategoria(client, hashNovo, categoria);
  const { error } = await client
    .from('pessoa_categoria')
    .delete()
    .eq('cpf_hash', hashLegado);
  if (error) throw new Error('pessoa_categoria (delete legado): ' + error.message);
}

module.exports = { carregarCacheSupabase, salvarCategoria, migrarParaHmac };
