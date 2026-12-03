-- A agenda: o que a extensão está fazendo AGORA.
--
-- ESTADO: escrita em 03/12/2026, para ser aplicada.
--
-- ── Por que uma tabela nova, e não o acervo ──────────────────────────────────
-- acoes_historicas e bi_acoes guardam o ACERVO: 2.333 cursos e eventos de
-- 2021 a 2026, o que já aconteceu e foi conferido. Serve para medir a extensão,
-- não para avisar ninguém. Quem abre o feed no celular quer saber de duas
-- coisas que o acervo não tem:
--
--   1. o que está com inscrição aberta — e isso muda todo dia, às vezes de
--      hora em hora (vagas restantes);
--   2. o que está acontecendo ou vai acontecer — e o acervo só entra depois,
--      quando a ação é concluída e passa pela coleta pesada.
--
-- Então a agenda é outra coisa, com outra vida: uma tabela pequena, varrida
-- todo dia às 8h da manhã, que pode estar errada amanhã sem prejuízo nenhum
-- para o acervo. Se esta tabela for apagada inteira, nada do Observatório se
-- perde: ela se refaz na próxima passada.
--
-- ── De onde vem ──────────────────────────────────────────────────────────────
-- Do portal PÚBLICO do SIGAA, por `fetch` simples (src/historico/agenda-publica.js):
-- sem login, sem Playwright e sem disputar a trava do SIGAA com os robôs
-- pesados. Duas telas: a lista de inscrições abertas e a consulta por tipo+ano.
--
-- ── A chave é o id interno do SIGAA ─────────────────────────────────────────
-- O portal público não mostra o código da ação (EV001-2026). Mostra só o id
-- interno — o mesmo `sigaa_id` que bi_acoes já guarda. É por ele que a agenda
-- e o acervo se encontram: quando a ação terminar e a coleta pesada a trouxer,
-- o feed passa a mostrar os números conferidos no lugar da expectativa.
--
-- ── Privacidade ─────────────────────────────────────────────────────────────
-- `equipe` guarda nome, categoria e função de cada pessoa da ação — inclusive
-- de estudantes. É tabela PRIVADA, como acao_pessoa: do feed sai o nome de quem
-- coordena e de quem é servidor ou docente (função pública) e, do resto, só
-- contagem. E o leitor NÃO lê o e-mail nem o telefone do responsável, que o
-- portal mostra: o jeito mais seguro de não publicar um contato é não guardá-lo.

create table if not exists public.agenda_publica (
  sigaa_id          text        not null,
  tipo              text,
  titulo            text,
  coordenacao       text,
  ano               integer,
  periodo_inicio    date,
  periodo_fim       date,
  inscricao_ate     date,
  vagas_total       integer,
  vagas_aprovadas   integer,
  vagas_pendentes   integer,
  vagas_restantes   integer,
  carga_horaria     integer,
  publico_estimado  integer,
  tipo_especifico   text,
  area_principal    text,
  unidade           text,
  departamento      text,
  municipio         text,
  espaco            text,
  financiamento     text,
  responsavel       text,
  resumo            text,
  equipe            jsonb       not null default '[]'::jsonb,
  -- A "Lista de Fotos" da ação. Guardamos os endereços, mas eles NÃO ABREM:
  -- o SIGAA responde "sessão expirada" mesmo dentro da própria página pública,
  -- e o <img> da página dele mesmo vem com alt="[Foto não Encotrada!]".
  -- Fica aqui como registro de quem cadastrou foto — serve para cobrar a STIC.
  fotos             jsonb       not null default '[]'::jsonb,
  -- `inscricoes` = apareceu na lista de inscrições abertas (tem prazo e vagas).
  -- `catalogo`   = apareceu só na consulta por tipo e ano.
  fonte             text,
  -- quando a ação foi vista numa das listas pela última vez
  visto_em          timestamptz not null default now(),
  -- quando a ficha completa (o detalhe) foi lida pela última vez; o robô só
  -- volta ao detalhe de quem está em cartaz, para não baixar 900 páginas por dia
  detalhe_em        timestamptz,
  -- a ação saiu das listas do portal: fica guardada, marcada, sem ir ao feed
  saiu_do_ar_em     timestamptz,
  primary key (sigaa_id)
);

create index if not exists agenda_publica_inscricao_idx on public.agenda_publica (inscricao_ate);
create index if not exists agenda_publica_periodo_idx    on public.agenda_publica (periodo_fim);

alter table public.agenda_publica enable row level security;

-- A mesma segunda tranca das outras catorze (ver migration-013, Parte 2): o
-- serviço entra com a chave secreta e não passa por aqui.
revoke all on public.agenda_publica from anon, authenticated;

comment on table public.agenda_publica is
  'Agenda do portal público do SIGAA: inscrições abertas e ações em execução. Varrida todo dia às 8h; alimenta o feed. Privada (equipe tem nomes).';
