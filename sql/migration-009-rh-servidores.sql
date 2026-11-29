-- Registro funcional da UFRA, no mínimo necessário para o Observatório.
--
-- Por que existe: o gerador do site (scripts/gerar-dados-observatorio.js) cruza
-- o nome de quem coordena e de quem está nas equipes com o registro funcional,
-- para saber o VÍNCULO (docente ou técnico) e o SEXO declarado. Até aqui esse
-- registro só existia em duas planilhas do RH na máquina de quem opera — e por
-- isso o site só podia ser publicado de lá. Com esta tabela, o servidor de
-- coleta passa a ter a mesma informação.
--
-- O que NÃO entra, de propósito: a planilha do RH tem 31 colunas (CPF, SIAPE,
-- endereço, telefone, e-mail, nascimento, cor/raça...). Aqui ficam TRÊS: o nome
-- já normalizado (a chave do cruzamento), o vínculo e o sexo. Cor/raça é dado
-- pessoal sensível e continua só na planilha, fora da nuvem.
--
-- Quem lê: só o servidor, com a chave secreta. A tabela tem RLS ligado e
-- nenhuma política, então as chaves públicas não enxergam nada.
--
-- Como é preenchida: node scripts/carregar-rh.js (lê as planilhas e substitui o
-- conteúdo). Rodar sempre que o RH mandar planilha nova.

create table if not exists public.rh_servidores (
  nome_chave   text not null check (nome_chave <> ''),
  vinculo      text not null check (vinculo in ('Docente', 'TAE')),
  sexo         text not null default '',
  carregado_em timestamptz not null default now(),
  primary key (nome_chave, vinculo)
);

alter table public.rh_servidores enable row level security;
revoke all on public.rh_servidores from anon, authenticated;

comment on table public.rh_servidores is
  'Registro funcional mínimo (nome normalizado, vínculo, sexo) para o gerador do Observatório. Preenchida por scripts/carregar-rh.js. Sem políticas de RLS: só a chave secreta lê.';
