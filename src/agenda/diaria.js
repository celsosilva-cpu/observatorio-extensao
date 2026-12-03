// A passada de todo dia às 8h da manhã: ler o portal público do SIGAA e
// republicar o feed.
//
// POR QUE AQUI DENTRO, E NÃO NUM AGENDADOR DE FORA
// O serviço do Observatório já fica de pé o dia inteiro no Railway. Botar um
// agendador externo (um cron de nuvem) significaria mais uma conta, mais uma
// chave e mais um lugar para procurar quando algo não rodar. Como a passada é
// leve — umas poucas páginas públicas, sem login e sem disputar a trava do
// SIGAA —, ela cabe dentro do próprio serviço.
//
// HORA DE BELÉM, SEM DEPENDER DO RELÓGIO DA MÁQUINA
// O servidor vive no horário universal, três horas à frente de Belém. Então 8h
// da manhã de Belém são 11h universais. Em vez de confiar no fuso da máquina
// (que no Railway é UTC e na máquina de quem programa não é), a hora de Belém é
// montada no braço, a partir do instante universal menos três horas. O Pará não
// tem horário de verão, e o Brasil não tem desde 2019 — então o deslocamento é
// fixo e não vai mudar sozinho.
//
// SE O SERVIÇO ESTAVA DORMINDO ÀS 8h
// O Railway reinicia o serviço quando há deploy, e um reinício às 7h59 apagaria
// o despertador do dia. Por isso, ao subir, o agendador pergunta quando foi a
// última passada: se já passou das 8h de hoje e a agenda não foi varrida hoje,
// ele roda logo — depois da carência, para não disputar com o arranque do
// servidor. É a mesma lição do agendador de coleta, que perdia o horário em
// silêncio quando a chave do SIGAA estava ocupada.

const FUSO_BELEM_H = -3;
const HORA_PADRAO = 8;
const CARENCIA_MS = 60 * 1000;          // espera um minuto depois de subir
const UM_DIA_MS = 24 * 3600 * 1000;

// O instante universal visto de Belém. Devolve { dia, hora, minuto }.
function emBelem(agora = new Date()) {
  const d = new Date(agora.getTime() + FUSO_BELEM_H * 3600 * 1000);
  return {
    dia: d.toISOString().slice(0, 10),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
  };
}

// Quantos milissegundos faltam para a próxima vez que o relógio de Belém
// marcar `hora:00`. Se já passou hoje, é a de amanhã.
function msAteAHora(hora = HORA_PADRAO, agora = new Date()) {
  const b = emBelem(agora);
  const alvo = Date.UTC(
    Number(b.dia.slice(0, 4)), Number(b.dia.slice(5, 7)) - 1, Number(b.dia.slice(8, 10)),
    hora, 0, 0, 0,
  ) - FUSO_BELEM_H * 3600 * 1000;
  const falta = alvo - agora.getTime();
  return falta > 0 ? falta : falta + UM_DIA_MS;
}

// Perdemos o horário de hoje? Só se o relógio de Belém já passou da hora e a
// última passada não foi hoje.
function perdeuOHorario({ ultimoDia, hora = HORA_PADRAO, agora = new Date() }) {
  const b = emBelem(agora);
  if (b.hora < hora) return false;
  return ultimoDia !== b.dia;
}

// Liga o despertador. Devolve { parar, proxima } — `proxima` em texto, para o
// /api/status poder dizer quando é.
// `rodar` é a passada; `ultimoDia` diz quando foi a última (ou null).
function ligar({
  rodar,
  ultimoDia = async () => null,
  hora = HORA_PADRAO,
  log = console,
  carenciaMs = CARENCIA_MS,
} = {}) {
  if (typeof rodar !== 'function') throw new Error('ligar() precisa de `rodar`');

  let relogio = null;
  let proxima = null;
  let rodando = false;

  async function passada(motivo) {
    if (rodando) { log.log(`[agenda] já há uma passada em andamento; ${motivo} fica para a próxima`); return; }
    rodando = true;
    try {
      log.log(`[agenda] passada começando (${motivo})`);
      await rodar(motivo);
    } catch (e) {
      // Uma passada que falha NÃO derruba o serviço nem cancela o dia seguinte.
      log.error(`[agenda] a passada falhou (${motivo}): ${e.message}`);
    } finally {
      rodando = false;
    }
  }

  function agendar() {
    const falta = msAteAHora(hora);
    proxima = new Date(Date.now() + falta).toISOString();
    relogio = setTimeout(async () => {
      await passada(`horário das ${hora}h de Belém`);
      agendar();
    }, falta);
    if (relogio.unref) relogio.unref();
    log.log(`[agenda] próxima passada em ${(falta / 3600000).toFixed(1)}h (${proxima})`);
  }

  agendar();

  // A recuperação de quem subiu depois da hora.
  const carencia = setTimeout(async () => {
    try {
      const dia = await ultimoDia();
      if (perdeuOHorario({ ultimoDia: dia, hora })) {
        log.log(`[agenda] a agenda não foi varrida hoje (última: ${dia || 'nunca'}) e já passou das ${hora}h`);
        await passada('recuperando o horário perdido');
      }
    } catch (e) {
      log.error(`[agenda] não deu para saber da última passada: ${e.message}`);
    }
  }, carenciaMs);
  if (carencia.unref) carencia.unref();

  return {
    parar() { clearTimeout(relogio); clearTimeout(carencia); },
    get proxima() { return proxima; },
    get rodando() { return rodando; },
  };
}

module.exports = { ligar, emBelem, msAteAHora, perdeuOHorario, HORA_PADRAO, FUSO_BELEM_H };
