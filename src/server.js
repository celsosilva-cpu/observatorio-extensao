// Servidor da coleta do Observatório.
//
// O site público NÃO passa por aqui — ele é estático e mora no GitHub Pages.
// Este servidor existe por um motivo só: a coleta no SIGAA leva horas, e um
// notebook que dorme no meio mata a execução. Aqui ela roda numa máquina que
// fica ligada, e pode ser disparada, acompanhada e retomada por HTTP.
//
// Rotas (as mesmas que antes viviam no servidor do sigaa-automacao):
//   GET  /api/status                  → o serviço está vivo? há coleta rodando?
//   GET  /api/historico/status        → andamento da coleta e contadores da fila
//   POST /api/historico/executar      → inicia coleta (descoberta → detalhamento → BI)
//   POST /api/historico/retomar       → retoma a última execução parada
//   POST /api/historico/bi/exportar   → refaz a tabela do BI sem tocar no SIGAA
//   GET  /api/historico/acoes[...]    → consulta o que já foi coletado
//
// As rotas POST exigem o cabeçalho "Authorization: Bearer <API_TOKEN>".

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const historico = require('./api/rotas/historico');
const orquestrador = require('./historico/orquestrador');

const app = express();
const PORT = process.env.PORT || 3002;

// Quais sites podem chamar esta API pelo navegador. FRONTEND_ORIGIN aceita uma
// ou mais URLs separadas por vírgula; sem ela, aceita qualquer origem e avisa.
const origensPermitidas = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (origensPermitidas.length === 0) {
  console.warn('[cors] FRONTEND_ORIGIN não definido — aceitando chamadas de qualquer origem.');
  app.use(cors());
} else {
  app.use(cors({ origin: origensPermitidas }));
}

app.use(express.json());

app.get('/api/status', (_req, res) => {
  res.json({ ok: true, servico: 'observatorio-coleta', executando: orquestrador.estaRodando() });
});

historico.registrar(app);

app.listen(PORT, () => {
  console.log(`Coleta do Observatório ouvindo em http://localhost:${PORT}`);
});
