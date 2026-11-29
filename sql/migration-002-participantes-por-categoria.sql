-- Migration 002 — Contagem de participantes por categoria em bi_acoes
-- Substitui a contagem única (lupa) por 8 contagens vindas do caminho
-- "Emitir Certificação/Declaração (membros) → Selecionar Membros da Ação":
--   * Equipe organizadora (membros_*) e Público alvo (publico_*)
--   * Categorias: EXTERNO, DOCENTE, DISCENTE, SERVIDOR (= "Técnico Administrativo")
-- O campo total_participantes passa a ser a soma das 8 contagens (feita no robô).
-- Execute no SQL Editor do Supabase.
-- Data: 2026-05-30

ALTER TABLE bi_acoes
  ADD COLUMN IF NOT EXISTS membros_externo  INTEGER,
  ADD COLUMN IF NOT EXISTS membros_docente  INTEGER,
  ADD COLUMN IF NOT EXISTS membros_discente INTEGER,
  ADD COLUMN IF NOT EXISTS membros_servidor INTEGER,
  ADD COLUMN IF NOT EXISTS publico_externo  INTEGER,
  ADD COLUMN IF NOT EXISTS publico_docente  INTEGER,
  ADD COLUMN IF NOT EXISTS publico_discente INTEGER,
  ADD COLUMN IF NOT EXISTS publico_servidor INTEGER;
