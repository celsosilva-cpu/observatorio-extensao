-- Cor/raça entra no registro funcional mínimo (decisão de 29/11/2026).
--
-- A migration-009 deixou cor/raça de fora, e por isso o perfil de quem coordena
-- (site/observatorio/coordenacao.json, página "Quem Conduz") só podia ser
-- gerado na máquina de quem opera. A PROEX decidiu levar o campo para a tabela
-- privada, para o servidor conseguir gerar o site inteiro.
--
-- É DADO PESSOAL SENSÍVEL (LGPD, art. 5º, II), guardado ao lado do nome. O que
-- protege:
--   · RLS ligado e nenhuma política — só a chave secreta do servidor lê;
--   · a regra do site não muda: cor/raça NUNCA sai por ação nem por pessoa, só
--     em contagens agregadas (ver scripts/gerar-coordenacao.js).
--
-- Continuam FORA, porque nada no Observatório usa: CPF, SIAPE, endereço,
-- telefone, e-mail, nascimento e as demais colunas da planilha do RH.

alter table public.rh_servidores
  add column if not exists raca text not null default '';

comment on table public.rh_servidores is
  'Registro funcional mínimo (nome normalizado, vínculo, sexo, cor/raça) para os geradores do Observatório. Cor/raça é dado sensível: só sai do site em contagem agregada. Preenchida por scripts/carregar-rh.js. Sem políticas de RLS: só a chave secreta lê.';
