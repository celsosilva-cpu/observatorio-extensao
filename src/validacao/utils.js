const crypto = require('crypto');

// ── Calcula numero de dias inclusivos de um periodo "DD/MM/YYYY a DD/MM/YYYY" ──
// Retorna null se nao conseguir interpretar.
// Exemplos:
//   "27/03/2026 a 27/03/2026" -> 1
//   "27/03/2026 a 29/03/2026" -> 3
function calcularDiasPeriodo(periodo) {
  if (!periodo || typeof periodo !== 'string') return null;
  const m = periodo.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s*a\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const [, d1, mo1, y1, d2, mo2, y2] = m.map(Number);
  const inicio = Date.UTC(y1, mo1 - 1, d1);
  const fim    = Date.UTC(y2, mo2 - 1, d2);
  if (fim < inicio) return null;
  return Math.round((fim - inicio) / 86_400_000) + 1; // +1 para incluir ambos os extremos
}

// ── Parser de carga horaria: aceita "5 horas", "40h", "12", "60 H" etc. ──
function parsearCargaHoraria(ch) {
  if (ch === null || ch === undefined) return null;
  if (typeof ch === 'number') return Number.isFinite(ch) ? ch : null;
  const m = String(ch).match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

// ── Hash determinístico sobre apenas os campos que entram em regras ──
// Mudança em "resumo" ou "palavrasChave" NAO redispara validacao.
function hashSnapshot(proposta) {
  const campos = {
    sigaa_id:              proposta.sigaa_id              ?? null,
    categoria:             proposta.categoria             ?? null,
    tipoEvento:            proposta.tipoEvento            ?? null,
    cargaHoraria:          proposta.cargaHoraria          ?? null,
    periodoRealizacao:     proposta.periodoRealizacao     ?? null,
    periodoEvento:         proposta.periodoEvento         ?? null,
    fonteFinanciamento:    proposta.fonteFinanciamento    ?? null,
    objetivosAtividades:   proposta.objetivosAtividades   ?? null,
  };
  return crypto.createHash('sha256').update(JSON.stringify(campos), 'utf8').digest('hex');
}

// ── Normalizacao de texto institucional ──
function normalizarTexto(s) {
  return (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')   // remove combining marks (acentos decompostos)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {
  calcularDiasPeriodo,
  parsearCargaHoraria,
  hashSnapshot,
  normalizarTexto,
};
