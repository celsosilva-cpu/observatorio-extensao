// Quais sites podem chamar esta API pelo navegador (CORS).
//
// FRONTEND_ORIGIN traz uma ou mais URLs separadas por vírgula. Sem ela, NENHUM
// site de fora é aceito. As telas servidas por este mesmo servidor não dependem
// disso: pedido da própria casa não passa por esta regra.
//
// Até 01/12/2026, sem a variável o servidor aceitava qualquer origem e só
// avisava no registro.

const cors = require('cors');

function origensPermitidas(variavel) {
  return String(variavel || '').split(',').map((o) => o.trim()).filter(Boolean);
}

function aplicarCors(app, { variavel = process.env.FRONTEND_ORIGIN, registro = console } = {}) {
  const origens = origensPermitidas(variavel);
  if (origens.length === 0) {
    registro.log('[cors] FRONTEND_ORIGIN não definido — nenhum site de fora pode chamar esta API pelo navegador.');
    return [];
  }
  app.use(cors({ origin: origens }));
  return origens;
}

module.exports = { origensPermitidas, aplicarCors };
