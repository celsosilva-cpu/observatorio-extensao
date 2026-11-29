// Normaliza um CPF para 11 dígitos (string). Planilhas Excel costumam perder
// zeros à esquerda (o CPF vira número), então completamos com zero à esquerda.
function normalizarCpf(valor) {
  const digitos = String(valor == null ? '' : valor).replace(/\D/g, '');
  if (!digitos || digitos.length > 11) return null;
  return digitos.padStart(11, '0');
}
module.exports = { normalizarCpf };
