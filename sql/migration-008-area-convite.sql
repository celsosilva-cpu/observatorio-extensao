-- Primeiro acesso por convite.
--
-- Ninguém além da própria pessoa deve conhecer a senha dela — nem quem cria a
-- conta. Por isso a conta nasce SEM senha e com um convite: um código de uso
-- único, com validade, que a pessoa usa para definir a senha no primeiro acesso.
--
-- Do convite só se guarda o resumo (sha256). O código em si aparece uma vez, no
-- terminal de quem o gerou, e vai para a pessoa convidada.

alter table public.usuarios_area alter column senha_hash drop not null;

alter table public.usuarios_area
  add column if not exists convite_hash      text,
  add column if not exists convite_expira_em timestamptz;
