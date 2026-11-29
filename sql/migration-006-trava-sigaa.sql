-- Trava compartilhada do SIGAA: um robô por vez, entre TODOS os processos.
--
-- O SIGAA não tolera dois robôs da mesma conta ao mesmo tempo (a coleta falha no
-- "Gerar Excel"). Até aqui havia duas travas que não se conheciam — a dos robôs
-- de propostas (arquivo estado-robo.json) e a da coleta do Observatório
-- (variável em memória no orquestrador) — e nenhuma cobria os scripts rodados
-- à mão. Esta tabela é o ponto único que todos consultam antes de fazer login.
--
-- Uma linha só. "dono" identifica o processo que segura a chave; "expira_em" é
-- o prazo de validade: quem segura renova a cada minuto, e se o processo morrer
-- sem devolver, a chave se solta sozinha quando o prazo vence.

create table if not exists public.trava_sigaa (
  id           smallint primary key default 1 check (id = 1),
  dono         text,
  descricao    text,
  adquirida_em timestamptz,
  expira_em    timestamptz
);

insert into public.trava_sigaa (id) values (1) on conflict (id) do nothing;

-- Mesmo padrão das outras tabelas: RLS ligado, nenhuma política. Só a chave
-- secreta do servidor enxerga.
alter table public.trava_sigaa enable row level security;

-- Pega a chave (ou renova, se já for de quem pede). Um único UPDATE: se dois
-- processos chamarem no mesmo instante, o banco enfileira os dois na linha e o
-- segundo já encontra a chave ocupada.
create or replace function public.adquirir_trava_sigaa(
  p_dono         text,
  p_descricao    text,
  p_ttl_segundos integer default 300
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  r jsonb;
begin
  update public.trava_sigaa t
     set adquirida_em = case when t.dono = p_dono and t.expira_em > now()
                             then t.adquirida_em else now() end,
         dono         = p_dono,
         descricao    = p_descricao,
         expira_em    = now() + make_interval(secs => p_ttl_segundos)
   where t.id = 1
     and (t.dono is null or t.dono = p_dono or t.expira_em <= now());

  select jsonb_build_object(
           'adquirida',    coalesce(t.dono = p_dono, false),
           'dono',         t.dono,
           'descricao',    t.descricao,
           'adquirida_em', t.adquirida_em,
           'expira_em',    t.expira_em)
    into r
    from public.trava_sigaa t
   where t.id = 1;
  return r;
end $$;

-- Devolve a chave — só se ela for mesmo de quem está devolvendo.
create or replace function public.liberar_trava_sigaa(p_dono text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  update public.trava_sigaa t
     set dono = null, descricao = null, adquirida_em = null, expira_em = null
   where t.id = 1 and t.dono = p_dono;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Quem está com a chave agora? (Chave vencida conta como livre.)
create or replace function public.situacao_trava_sigaa()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
           'ocupada',      t.dono is not null and t.expira_em > now(),
           'dono',         t.dono,
           'descricao',    t.descricao,
           'adquirida_em', t.adquirida_em,
           'expira_em',    t.expira_em)
    from public.trava_sigaa t
   where t.id = 1;
$$;

revoke execute on function public.adquirir_trava_sigaa(text, text, integer) from public, anon, authenticated;
revoke execute on function public.liberar_trava_sigaa(text)                 from public, anon, authenticated;
revoke execute on function public.situacao_trava_sigaa()                    from public, anon, authenticated;
grant  execute on function public.adquirir_trava_sigaa(text, text, integer) to service_role;
grant  execute on function public.liberar_trava_sigaa(text)                 to service_role;
grant  execute on function public.situacao_trava_sigaa()                    to service_role;
