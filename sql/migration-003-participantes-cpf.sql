-- Migration 003 — Classificação de participantes por CPF (fonte CCEP)
-- Contagens por categoria da "Lista de Participantes" (CCEP) + tabela de cache
-- que guarda SÓ o hash do CPF (LGPD). Execute no SQL Editor do Supabase.
-- Data: 2026-08-08

ALTER TABLE bi_acoes
  ADD COLUMN IF NOT EXISTS part_externo       INTEGER,
  ADD COLUMN IF NOT EXISTS part_docente       INTEGER,
  ADD COLUMN IF NOT EXISTS part_discente      INTEGER,
  ADD COLUMN IF NOT EXISTS part_servidor      INTEGER,
  ADD COLUMN IF NOT EXISTS part_total         INTEGER,
  ADD COLUMN IF NOT EXISTS part_atualizado_em TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS pessoa_categoria (
  cpf_hash      TEXT PRIMARY KEY,
  categoria     TEXT NOT NULL CHECK (categoria IN ('Externo','Docente','Discente','Servidor')),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
