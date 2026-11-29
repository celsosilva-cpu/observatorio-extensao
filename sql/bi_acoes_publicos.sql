-- ════════════════════════════════════════════════════════════════════════════
-- Tabela-ponte: público-alvo classificado por ação
-- Cada linha = (ação, público, eixo). Uma ação pode ter vários públicos.
-- Preenchida pelo classificador (tools/popular-publicos.js), não pelo robô.
-- ════════════════════════════════════════════════════════════════════════════
create table if not exists public.bi_acoes_publicos (
  id            bigint generated always as identity primary key,
  codigo        text        not null,
  publico       text        not null,
  eixo          text        not null,   -- 'Social' | 'Acadêmico'
  exportado_em  timestamptz not null default now()
);

create index if not exists idx_bi_acoes_publicos_codigo on public.bi_acoes_publicos (codigo);
