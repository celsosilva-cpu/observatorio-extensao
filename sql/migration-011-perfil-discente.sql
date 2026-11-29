-- Perfil dos estudantes que aparecem nas equipes das ações, no mínimo necessário
-- e SEM NOME (decisão de 29/11/2026).
--
-- Por que existe: os cartões "Perfil dos membros" do site (perfil-equipes.json)
-- e a separação entre graduação e pós (pos-em-equipes.json) nascem do cruzamento
-- da lista de equipe com a ficha de cada estudante. Essas fichas só existiam em
-- data-privado/perfil-discente.json, na máquina de quem opera — e por isso só de
-- lá esses cartões podiam ser refeitos.
--
-- É A BASE MAIS DELICADA DO OBSERVATÓRIO: cor/raça, deficiência, comunidade de
-- pertencimento e cota de ingresso são dados pessoais sensíveis (LGPD, art. 5º,
-- II). Por isso ela sobe com três proteções a mais do que rh_servidores:
--
--   1. SEM NOME. A coluna `chave` é o nome embaralhado por HMAC-SHA256 com uma
--      chave secreta que NÃO está no banco (variável CPF_HASH_KEY, com rótulo
--      próprio). Quem tiver só esta tabela não sabe de quem é cada linha, nem
--      consegue descobrir testando nomes. Só o servidor, que tem a chave e a
--      lista de equipe, refaz a ligação — em memória, na hora de contar.
--   2. SEM MATRÍCULA. Fica só o ANO de ingresso, que é o que a regra usa.
--   3. SEM A LISTA DE DEFICIÊNCIAS. Fica só "possui ou não", que é o que a
--      régua usa. Identidade de gênero também não sobe: o site não a usa.
--
-- É pseudonimização (LGPD art. 13, §4º), não anonimização: o dado continua
-- sendo pessoal. O que muda é o estrago de um vazamento da base.
--
-- Do site só sai contagem, e grupo de 1 a 4 pessoas não sai com número
-- (ver scripts/nivel-perfil-discente.js).
--
-- Quem lê: só o servidor, com a chave secreta do banco. RLS ligado, sem política.
-- Como é preenchida: node scripts/carregar-perfil-discente.js

create table if not exists public.perfil_discente (
  chave              text primary key check (chave ~ '^[0-9a-f]{64}$'),
  estado             text not null,
  nivel              text not null default '',
  sexo               text not null default '',
  cor_raca           text not null default '',
  cota               text not null default '',   -- só o código do grupo de inscrição (L2, LB_PPI...)
  comunidade         text not null default '',
  possui_deficiencia text not null default '',
  forma_ingresso     text not null default '',
  ano_ingresso       text not null default '',
  carregado_em       timestamptz not null default now()
);

alter table public.perfil_discente enable row level security;
revoke all on public.perfil_discente from anon, authenticated;

comment on table public.perfil_discente is
  'Perfil mínimo dos estudantes das equipes, SEM NOME: a chave é o nome embaralhado por HMAC com segredo fora do banco. Dado sensível; do site só sai contagem. Preenchida por scripts/carregar-perfil-discente.js. Sem políticas de RLS: só a chave secreta lê.';
