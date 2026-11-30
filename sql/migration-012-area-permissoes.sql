-- Permissões por pessoa na área restrita.
--
-- Toda conta pode o básico: entrar, coletar ações, publicar o site e ler o
-- registro de atividades. Algumas ações ficam restritas a quem recebeu a
-- permissão, uma a uma — a primeira é a coleta de membros das equipes
-- ("coleta.equipe"), liberada por enquanto só para quem administra o sistema.
--
-- Quem não tem a permissão vê o botão desativado, mas o que vale é o servidor:
-- a rota recusa o pedido e registra a tentativa.
--
-- Conceder e retirar: node scripts/usuario-area.js permitir|revogar <login> <permissão>

alter table public.usuarios_area
  add column if not exists permissoes text[] not null default '{}';

comment on column public.usuarios_area.permissoes is
  'O que esta conta pode fazer além do básico (entrar, coletar ações, publicar). Hoje: coleta.equipe. Concedida por scripts/usuario-area.js permitir.';
