-- A tabela acao_pessoa, por escrito — e a segunda tranca nas tabelas que ainda
-- só tinham uma.
--
-- ESTADO: escrita em 30/11/2026 a partir do que está no banco. A parte 1 só
-- documenta (não muda nada: a tabela já existe exatamente assim). A parte 2 MUDA
-- permissões e FOI APLICADA em 30/11/2026, às 19h28 de Belém — no banco, é a
-- migração `revoke_anon_authenticated_doze_tabelas`. Conferido antes e depois:
-- as catorze tabelas sem nenhuma permissão para os papéis públicos, a regra de
-- linhas ligada em todas, o serviço lendo como antes e as permissões de
-- escrita dele intactas.
--
-- ── Parte 1: por que documentar ────────────────────────────────────────────────
-- acao_pessoa guarda a lista NOMINAL de equipe e de público alvo de cada ação:
-- é a tabela com mais nomes de pessoas de todo o banco (188 mil linhas em
-- 30/11/2026), inclusive de estudantes e de gente de fora da universidade. E era
-- a única das catorze sem nenhum arquivo aqui dizendo como foi criada. Se o
-- banco precisasse ser refeito, ela voltaria do jeito que alguém lembrasse.
--
-- O que ela NÃO guarda: CPF, matrícula, e-mail. Só nome, categoria declarada
-- pelo SIGAA e função na ação. Nada dela é publicado — o site recebe contagens.
--
-- Quem escreve: src/historico/participantes/gravar-equipe.js (apaga as linhas da
-- ação e grava as novas; por isso a chave inclui `ordem`: duas pessoas de mesmo
-- nome na mesma ação continuam sendo duas linhas).

create table if not exists public.acao_pessoa (
  codigo       text        not null,
  lista        text        not null check (lista in ('membros', 'publico')),
  ordem        integer     not null,
  nome         text        not null,
  categoria    text        not null check (categoria in ('externo', 'docente', 'discente', 'servidor')),
  coletado_em  timestamptz not null default now(),
  funcao       text,
  primary key (codigo, lista, ordem)
);

create index if not exists acao_pessoa_codigo_idx    on public.acao_pessoa (codigo);
create index if not exists acao_pessoa_categoria_idx on public.acao_pessoa (lista, categoria);

alter table public.acao_pessoa enable row level security;

comment on table public.acao_pessoa is
  'Lista nominal de equipe e público alvo por ação (CCEP). Privada: só agregados vão ao site.';

-- ── Parte 2: a segunda tranca ────────────────────────────────────────────────
-- Todas as tabelas têm a regra de linhas (RLS) ligada e nenhuma política: quem
-- chega com a chave pública não enxerga linha alguma. Essa é a primeira tranca,
-- e está em pé nas catorze.
--
-- Mas o Supabase, ao criar uma tabela, dá aos papéis públicos (`anon` e
-- `authenticated`) TODAS as permissões sobre ela. Em doze das catorze essas
-- permissões continuavam lá até esta migração — só rh_servidores e
-- perfil_discente tinham recebido o `revoke`. Enquanto a regra de linhas
-- estiver ligada, isso não abre nada. O risco é o dia em que alguém desligar a
-- regra de uma tabela, ou criar uma política larga demais: sem a segunda
-- tranca, a tabela fica legível e gravável por qualquer pessoa com a chave
-- pública, na hora. E há uma permissão que a regra de linhas nunca cobriu:
-- esvaziar a tabela (TRUNCATE).
--
-- Tirar as permissões dos papéis públicos não afeta o serviço: ele usa a chave
-- secreta (papel `service_role`), que não passa por aqui.

revoke all on public.acao_pessoa         from anon, authenticated;
revoke all on public.acoes_historicas    from anon, authenticated;
revoke all on public.auditoria_area      from anon, authenticated;
revoke all on public.bi_acoes            from anon, authenticated;
revoke all on public.bi_acoes_municipios from anon, authenticated;
revoke all on public.bi_acoes_ods        from anon, authenticated;
revoke all on public.bi_acoes_publicos   from anon, authenticated;
revoke all on public.execucoes_coleta    from anon, authenticated;
revoke all on public.fila_detalhamento   from anon, authenticated;
revoke all on public.pessoa_categoria    from anon, authenticated;
revoke all on public.trava_sigaa         from anon, authenticated;
revoke all on public.usuarios_area       from anon, authenticated;

-- Para conferir depois de aplicar (esperado: nenhuma linha):
--
--   select table_name, grantee, string_agg(privilege_type, ', ')
--   from information_schema.role_table_grants
--   where table_schema = 'public' and grantee in ('anon', 'authenticated')
--   group by table_name, grantee;
--
-- Tabela NOVA continua nascendo com as permissões abertas: toda migração que
-- criar tabela precisa trazer o seu `revoke`, como a 009 e a 011 trazem.
