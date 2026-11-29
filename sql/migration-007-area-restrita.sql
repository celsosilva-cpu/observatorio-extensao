-- Área restrita do Observatório: quem pode entrar e o registro de quem fez o quê.
--
-- Duas tabelas, ambas com RLS ligado e nenhuma política (só a chave secreta do
-- servidor enxerga), como o resto da base.

-- ── Pessoas que podem entrar ────────────────────────────────────────────────
-- Cada pessoa tem o seu login: é isso que permite dizer QUEM disparou uma
-- coleta ou publicou uma atualização. A senha nunca é guardada — só o resumo
-- dela (scrypt, com sal próprio), no formato "scrypt$N$r$p$sal$resumo".
create table if not exists public.usuarios_area (
  id               bigint generated always as identity primary key,
  login            text not null unique check (login = lower(login) and login ~ '^[a-z0-9._-]{3,40}$'),
  nome             text not null,
  senha_hash       text not null,
  ativo            boolean not null default true,
  criado_em        timestamptz not null default now(),
  ultimo_acesso_em timestamptz
);

alter table public.usuarios_area enable row level security;

-- ── Registro de atividades ──────────────────────────────────────────────────
-- Uma linha por fato: entrou, errou a senha, iniciou coleta, publicou.
-- usuario_login e usuario_nome são CÓPIAS do momento: o registro continua
-- dizendo quem foi mesmo que a pessoa seja renomeada ou desativada depois.
create table if not exists public.auditoria_area (
  id            bigint generated always as identity primary key,
  quando        timestamptz not null default now(),
  usuario_id    bigint references public.usuarios_area (id),
  usuario_login text,
  usuario_nome  text,
  acao          text not null,
  detalhes      jsonb,
  endereco      text
);

create index if not exists auditoria_area_quando_idx on public.auditoria_area (quando desc);

alter table public.auditoria_area enable row level security;

-- O registro é só de acréscimo. Nem o servidor, com a chave secreta, consegue
-- alterar ou apagar uma linha: é o que faz dele uma trilha, e não um rascunho.
create or replace function public.auditoria_area_somente_acrescimo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'auditoria_area é só de acréscimo: linhas não podem ser alteradas nem apagadas';
end $$;

drop trigger if exists auditoria_area_imutavel on public.auditoria_area;
create trigger auditoria_area_imutavel
  before update or delete on public.auditoria_area
  for each row execute function public.auditoria_area_somente_acrescimo();

-- TRUNCATE não dispara gatilho de linha; fecha-se essa porta à parte.
drop trigger if exists auditoria_area_sem_truncate on public.auditoria_area;
create trigger auditoria_area_sem_truncate
  before truncate on public.auditoria_area
  for each statement execute function public.auditoria_area_somente_acrescimo();

revoke execute on function public.auditoria_area_somente_acrescimo() from public, anon, authenticated;
