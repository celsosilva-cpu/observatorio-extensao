-- ============================================================
-- Módulo de Histórico Institucional — Schema PostgreSQL/Supabase
-- Execute este script no SQL Editor do Supabase
-- ============================================================

-- Ações históricas do SIGAA (verdade permanente)
-- Identidade: 'codigo' é a chave de negócio (PD010-2026, EV136-2026, CR402-2025)
--             vinda direta do CSV exportado pelo SIGAA.
--             'sigaa_id' é o ID interno do SIGAA (numérico) e só é descoberto
--             quando o detalhamento navega na ação individualmente.
CREATE TABLE IF NOT EXISTS acoes_historicas (
  id                    SERIAL      PRIMARY KEY,
  codigo                VARCHAR(30) UNIQUE NOT NULL,   -- PD010-2026, EV136-2026
  sigaa_id              VARCHAR(20),                   -- ID interno SIGAA (preenchido no detalhamento)
  titulo                TEXT        NOT NULL,
  ano                   INTEGER     NOT NULL,
  tipo                  VARCHAR(20),                   -- CURSO, EVENTO, PRODUTO, PROGRAMA, PROJETO
  prefixo_codigo        VARCHAR(5),                    -- CR, EV, PD, PG, PR (derivado do código)
  situacao              VARCHAR(50),                   -- CONCLUÍDA, EM EXECUÇÃO (preenchido no detalhamento)
  coordenacao           TEXT,
  unidade               TEXT,
  bolsas_solicitadas    INTEGER     DEFAULT 0,
  valor_faex            NUMERIC(12,2) DEFAULT 0,

  -- Controle de coleta de detalhes
  detalhes_coletados    BOOLEAN     NOT NULL DEFAULT FALSE,
  detalhes_coletados_em TIMESTAMPTZ,
  hash_detalhes         VARCHAR(64),
  detalhes              JSONB,

  -- Auditoria
  primeira_coleta_em    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultima_atualizacao_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_acoes_historicas_ano      ON acoes_historicas (ano);
CREATE INDEX IF NOT EXISTS idx_acoes_historicas_situacao ON acoes_historicas (situacao);
CREATE INDEX IF NOT EXISTS idx_acoes_historicas_tipo     ON acoes_historicas (tipo);
CREATE INDEX IF NOT EXISTS idx_acoes_historicas_sigaa_id ON acoes_historicas (sigaa_id);

-- Fila de detalhamento (chave = código institucional)
CREATE TABLE IF NOT EXISTS fila_detalhamento (
  id            SERIAL      PRIMARY KEY,
  codigo        VARCHAR(30) NOT NULL UNIQUE,
  status        VARCHAR(20) NOT NULL DEFAULT 'pendente',  -- pendente, processando, concluido, erro
  tentativas    INTEGER     NOT NULL DEFAULT 0,
  ultimo_erro   TEXT,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fila_status ON fila_detalhamento (status);

-- Execuções de coleta (para auditoria e retomada)
CREATE TABLE IF NOT EXISTS execucoes_coleta (
  id                  SERIAL      PRIMARY KEY,
  tipo                VARCHAR(30) NOT NULL,         -- descoberta, detalhamento, bi_transform, completa
  filtros             JSONB,                        -- {"ano": 2025, "situacao": "EM EXECUÇÃO", "tipos": ["CURSO","EVENTO"]}
  status              VARCHAR(20) NOT NULL DEFAULT 'executando',
  total_descobertos   INTEGER     NOT NULL DEFAULT 0,
  total_detalhados    INTEGER     NOT NULL DEFAULT 0,
  total_erros         INTEGER     NOT NULL DEFAULT 0,
  iniciado_em         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalizado_em       TIMESTAMPTZ,
  ultimo_checkpoint   JSONB
);

-- Tabela desnormalizada para Power BI
CREATE TABLE IF NOT EXISTS bi_acoes (
  codigo                 VARCHAR(30) PRIMARY KEY,
  sigaa_id               VARCHAR(20),
  titulo                 TEXT,
  ano                    INTEGER,
  tipo                   VARCHAR(20),
  situacao               VARCHAR(50),
  coordenacao            TEXT,
  unidade                TEXT,
  area_principal         TEXT,
  area_cnpq              TEXT,
  fonte_financiamento    TEXT,
  tipo_especifico        TEXT,
  carga_horaria_turma    BOOLEAN,
  atividade_complementar BOOLEAN,
  ods                    TEXT[],
  municipios_count       INTEGER,
  carga_horaria_horas    INTEGER,
  periodo_inicio         DATE,
  periodo_fim            DATE,
  bolsas_solicitadas     INTEGER,
  valor_faex             NUMERIC(12,2),
  total_participantes    INTEGER,
  publico_alvo_interno   TEXT,
  publico_alvo_externo   TEXT,
  exportado_em           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
