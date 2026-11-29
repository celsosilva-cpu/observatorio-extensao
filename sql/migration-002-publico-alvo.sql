-- Migration 002 — Adiciona publico_alvo_interno e publico_alvo_externo na bi_acoes
-- Execute no SQL Editor do Supabase
-- Data: 2026-05-27

ALTER TABLE bi_acoes
  ADD COLUMN IF NOT EXISTS publico_alvo_interno TEXT,
  ADD COLUMN IF NOT EXISTS publico_alvo_externo TEXT;
