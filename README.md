# Observatório da Extensão — UFRA

Base histórica das ações de extensão da UFRA e o site público que a apresenta.

Este projeto nasceu dentro do repositório `sigaa-automacao` e foi separado em
28/11/2026, porque são duas coisas com vidas diferentes: lá ficou a automação
que conduz propostas pelo fluxo de aprovação, aqui ficou a memória da extensão.

## O caminho do dado, do SIGAA até a tela

```
SIGAA  →  coleta (robô)  →  Supabase  →  gerador  →  site/observatorio/*.json  →  GitHub Pages
```

1. **Coleta.** Os scripts abrem o SIGAA num navegador automatizado, descobrem as
   ações do período e detalham uma a uma. O resultado é gravado no Supabase
   (projeto `sigaa-historico`), que é a base permanente.
2. **Geração.** `scripts/gerar-dados-observatorio.js` lê o Supabase e escreve os
   arquivos `.json` dentro de `site/observatorio/`.
3. **Publicação.** O site é HTML puro: ele lê esses `.json` que estão do lado
   dele. Não existe servidor, não existe banco por trás da página. Quando os
   `.json` chegam na `main`, o GitHub Pages republica sozinho.

Essa é a razão de o site ser tão barato de manter: ele é um arquivo parado.

## Rodar o site aqui

```
npm install
npm run site
```

## Atualizar os dados

Precisa das variáveis do Supabase e do SIGAA num arquivo `.env` (veja
`.env.example`). Depois:

```
npm run dados
```

Isso só **lê** o Supabase e reescreve os `.json`. Para coletar de verdade no
SIGAA, os scripts `coletar-*.js` abrem o navegador e levam tempo.

## Um robô por vez: a chave do SIGAA

O SIGAA não aceita dois robôs da mesma conta mexendo nele ao mesmo tempo — a
coleta falha na hora de gerar o Excel. E são vários os que podem querer entrar:
a coleta daqui, os robôs de propostas do `sigaa-automacao`, um script rodado à
mão.

Por isso existe uma **chave única**, guardada no Supabase (tabela
`trava_sigaa`). Todo robô passa por `src/automation/login.js`, e é ali que a
chave é pedida:

- SIGAA livre → o robô pega a chave e entra.
- SIGAA ocupado → o robô espera a vez (até 10 minutos) e avisa no log quem está
  lá dentro. "Iniciar Coleta" não espera: responde na hora que está ocupado.
- O robô saiu (o navegador fechou) → a chave é devolvida.
- O robô morreu sem devolver → a chave se solta sozinha em 5 minutos.
- O Supabase não respondeu → o robô segue **sem** a garantia e avisa no log.

Para ver quem está com a chave agora, no SQL do Supabase:

```sql
select public.situacao_trava_sigaa();
```

O mesmo arquivo `src/automation/trava-sigaa.js` existe nos dois repositórios.
Se mudar em um, mude no outro.

Rodar os testes (sempre apontando a pasta — há scripts em `scripts/test-*.js`
que abrem o SIGAA de verdade e não devem ser pegos por engano):

```
node --test tests/*.test.js
```

## O que ficou de fora desta primeira separação

Este repositório é **público**, porque é assim que o GitHub Pages sai de graça.
Por isso dois conjuntos de arquivos continuam, por enquanto, no repositório
antigo:

- `docs/` — inclui material de mestrado ainda não publicado (artigo, relato de
  experiência) além da documentação técnica do Observatório. A exceção é
  `docs/fontes-genero/`, que veio porque não é documento: é o dicionário de
  prenomes (Censo 2010 do IBGE + complemento local) que o código lê para
  funcionar.
- `PowerBi/` — o painel interno, que não é material público.

Os dados que estão aqui são os mesmos que o site já publicava: nenhum CPF,
nenhum e-mail, e nome apenas de quem exerce função pública (coordenação e
servidores). Estudantes, participantes e público externo entram só como
contagem.
