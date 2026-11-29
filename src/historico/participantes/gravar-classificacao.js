// Grava as contagens por categoria nas colunas part_* do bi_acoes.
async function gravarContagens(client, codigo, cont) {
  const total = cont.Externo + cont.Docente + cont.Discente + cont.Servidor;
  const { error } = await client
    .from('bi_acoes')
    .update({
      part_externo: cont.Externo,
      part_docente: cont.Docente,
      part_discente: cont.Discente,
      part_servidor: cont.Servidor,
      part_total: total,
      part_atualizado_em: new Date().toISOString(),
    })
    .eq('codigo', codigo);
  if (error) throw new Error('bi_acoes (update): ' + error.message);
}

module.exports = { gravarContagens };
