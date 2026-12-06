// Servidor da coleta do Observatório.
//
// O site público NÃO passa por aqui — ele é estático e mora no GitHub Pages.
// Este servidor existe por um motivo só: a coleta no SIGAA leva horas, e um
// notebook que dorme no meio mata a execução. Aqui ela roda numa máquina que
// fica ligada, e pode ser disparada, acompanhada e retomada por HTTP.
//
// Também serve a ÁREA RESTRITA (/area), onde servidores da PROEX, cada um com o
// seu login, disparam a coleta — e fica registrado quem fez o quê.
//
// Rotas (as mesmas que antes viviam no servidor do sigaa-automacao):
//   GET  /api/status                  → o serviço está vivo? há coleta rodando?
//   GET  /api/historico/status        → andamento da coleta e contadores da fila
//   POST /api/historico/executar      → inicia coleta (descoberta → detalhamento → BI)
//   POST /api/historico/equipe        → coleta de membros (lista nominal das equipes)
//   POST /api/historico/retomar       → retoma a última execução parada
//   POST /api/historico/bi/exportar   → refaz a tabela do BI sem tocar no SIGAA
//   GET  /api/historico/acoes[...]    → consulta o que já foi coletado
//
// As rotas POST exigem login na área restrita.
//
// Ao fim de cada coleta o servidor PUBLICA o site sozinho (src/publicacao):
// gera os arquivos e grava no repositório. /api/area/publicar faz o mesmo a pedido.

require('dotenv').config();
const express = require('express');

const path = require('path');
const historico = require('./api/rotas/historico');
const publicacao = require('./api/rotas/publicacao');
const contas = require('./api/rotas/contas');
const institucional = require('./api/rotas/institucional');
const listas = require('./api/rotas/listas');
const area = require('./api/area');
const orquestrador = require('./historico/orquestrador');
const agendaDiaria = require('./agenda/diaria');

// Falha fechada: sem API_TOKEN — que assina as sessões da área restrita — (e
// sem PERMITIR_SEM_TOKEN=1) o processo termina
// aqui, antes de abrir a porta. Ver o comentário em api/auth.js.
require('./api/auth').exigirTokenConfigurado();

const app = express();
const PORT = process.env.PORT || 3002;

// Quais sites de fora podem chamar esta API pelo navegador: só os de
// FRONTEND_ORIGIN; sem ela, nenhum. Ver api/cors.js.
require('./api/cors').aplicarCors(app);

app.use(express.json());

app.get('/api/status', (_req, res) => {
  // `publicacaoLigada` diz só sim ou não (nunca o que falta): serve para conferir
  // de fora, sem login, se as chaves da publicação automática já estão no servidor.
  res.json({
    ok: true,
    servico: 'observatorio-coleta',
    executando: orquestrador.estaRodando(),
    publicacaoLigada: require('./publicacao').situacao().ligada,
    proximaAgenda: despertador ? despertador.proxima : null,
  });
});

// Área restrita: login de cada pessoa e registro de atividades (/api/area/*).
area.registrarRotas(app);

historico.registrar(app);
publicacao.registrar(app);
contas.registrar(app);          // quem pode entrar e o que cada um pode (/api/area/contas)
institucional.registrar(app);   // dados institucionais do site (/api/area/institucional)
listas.registrar(app);          // listas nominais de equipe e público-alvo (/api/area/listas)

// A tela da área restrita. São arquivos sem segredo nenhum (o repositório é
// público): o que protege é o login na frente de toda rota que age.
app.use('/area', express.static(path.join(__dirname, '..', 'area'), {
  setHeaders: (res) => res.set('Cache-Control', 'no-store'),
}));
app.get('/', (_req, res) => res.redirect('/area/'));

// O despertador da agenda: todo dia às 8h de Belém, varre o portal público do
// SIGAA e republica o feed. AGENDA_DIARIA=0 desliga (serve para rodar o servidor
// na máquina de quem programa sem sair varrendo o SIGAA).
let despertador = null;
if (process.env.AGENDA_DIARIA !== '0') {
  despertador = agendaDiaria.ligar({
    rodar: (motivo) => require('./agenda/passada').passar(motivo),
    ultimoDia: () => require('./historico/storage').ultimoDiaDaAgenda(),
    // Dia não cumprido vira linha na área restrita, não só no log do servidor.
    aoFalhar: (falha) => require('./agenda/passada').anotarFalha(falha),
  });
}

app.listen(PORT, () => {
  console.log(`Coleta do Observatório ouvindo em http://localhost:${PORT}`);
});
