-- Migration 003 — Adiciona 'modalidade' em bi_acoes
-- Modalidade do Curso (Presencial / Semipresencial / A Distância), coletada da
-- página da lupa. Só preenche para CURSOS; null para evento/produto.
-- Execute no SQL Editor do Supabase.
-- Data: 2026-05-31

ALTER TABLE bi_acoes
  ADD COLUMN IF NOT EXISTS modalidade TEXT;
