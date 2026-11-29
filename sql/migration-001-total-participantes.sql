-- Migration 001 — Adiciona total_participantes na tabela bi_acoes
-- Execute no SQL Editor do Supabase
-- Data: 2026-05-24

ALTER TABLE bi_acoes
  ADD COLUMN IF NOT EXISTS total_participantes INTEGER;
