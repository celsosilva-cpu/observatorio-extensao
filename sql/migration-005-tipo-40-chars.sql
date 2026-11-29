-- ============================================================================
-- Migração 005 — amplia a coluna `tipo` de VARCHAR(20) para VARCHAR(40)
--
-- Motivo: a descoberta de 2023 devolveu ações do tipo "PRESTAÇÃO DE SERVIÇOS"
-- (21 caracteres), que estourava o limite de 20 e abortava o upsert inteiro
-- com "value too long for type character varying(20)".
--
-- Os exercícios de 2024 e 2025 só continham CURSO, EVENTO e PRODUTO, por isso
-- o limite nunca havia sido atingido. Outros tipos previstos no schema
-- (PROGRAMA, PROJETO) cabem em 20, mas 40 dá folga para variações futuras.
--
-- Aplicada em 2026-08-17.
-- ============================================================================

ALTER TABLE acoes_historicas ALTER COLUMN tipo TYPE VARCHAR(40);
ALTER TABLE bi_acoes          ALTER COLUMN tipo TYPE VARCHAR(40);
