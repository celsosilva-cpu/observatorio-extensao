-- Migration 004 — Tabelas Auxiliares de ODS e Municípios para Power BI
-- Execute este script no SQL Editor do Supabase antes de rodar o bi-transform.

CREATE TABLE IF NOT EXISTS bi_acoes_ods (
  id          SERIAL PRIMARY KEY,
  codigo      VARCHAR(30) REFERENCES bi_acoes(codigo) ON DELETE CASCADE,
  ods         VARCHAR(50) NOT NULL,
  exportado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bi_acoes_municipios (
  id          SERIAL PRIMARY KEY,
  codigo      VARCHAR(30) REFERENCES bi_acoes(codigo) ON DELETE CASCADE,
  municipio   TEXT NOT NULL,
  estado      VARCHAR(50),
  bairro      TEXT,
  espaco      TEXT,
  exportado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bi_acoes_ods_codigo ON bi_acoes_ods(codigo);
CREATE INDEX IF NOT EXISTS idx_bi_acoes_mun_codigo ON bi_acoes_municipios(codigo);
