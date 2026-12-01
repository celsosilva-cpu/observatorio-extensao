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

## O servidor de coleta (Railway)

A coleta completa leva horas, e um notebook que dorme no meio mata a execução.
Por isso existe `src/server.js`: um servidor pequeno que roda a coleta numa
máquina que fica ligada e deixa disparar, acompanhar e retomar por HTTP.

Ele **não serve o site** — o site é estático e mora no GitHub Pages.

```
npm start                 # sobe em http://localhost:3002
```

| Rota | O que faz |
|---|---|
| `GET /api/status` | o serviço está vivo? há coleta rodando? |
| `GET /api/historico/status` | andamento da coleta e contadores da fila |
| `POST /api/historico/executar` | inicia: descoberta → detalhamento → BI |
| `POST /api/historico/retomar` | retoma a última execução parada |
| `POST /api/historico/bi/exportar` | refaz a tabela do BI sem tocar no SIGAA |
| `GET /api/historico/acoes` | consulta o que já foi coletado |

As rotas `POST` exigem login na área restrita (`/area`). O `API_TOKEN` não vale
mais como credencial (01/12/2026): continua obrigatório porque assina as
sessões da área restrita.

### Criar o serviço no Railway

1. No projeto do Railway: **New → GitHub Repo → `observatorio-extensao`**.
   O `railway.json` já diz como construir (instala o Chromium do Playwright) e
   como iniciar.
2. Em **Variables**, preencher as de `.env.example`. As do Supabase e do SIGAA
   são as mesmas do serviço da automação; o `API_TOKEN` deve ser um valor novo,
   só deste serviço.
3. Em **Settings → Networking**, gerar um domínio público.
4. Conferir: `https://<domínio>/api/status` tem que responder `"ok": true`.

### Depois de uma coleta, o site não se atualiza sozinho

O servidor regenera os `.json` ao fim da coleta, mas no disco dele — que é
apagado a cada reinício e não é o que o GitHub Pages publica. Para o site
refletir a coleta: rodar `npm run dados` na sua máquina e dar push dos `.json`.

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

Os arquivos `src/automation/trava-sigaa.js` e `src/automation/login.js`
existem, idênticos, nos dois repositórios. Se mudar em um, mude no outro: o
teste `tests/arquivos-gemeos.test.js` guarda um lacre do conteúdo de cada um e
falha, com esse lembrete, quando alguém mexe só de um lado.

Rodar os testes:

```
npm test
```

O comando roda só o que está em `tests/` — nenhum teste abre o SIGAA nem fala
com o banco. Nunca rode `node --test` sem dizer a pasta: sem caminho, o Node
procura sozinho por arquivos com cara de teste no projeto inteiro.

Os scripts que abrem o SIGAA de verdade para conferir algo à mão chamam-se
`scripts/sonda-*.js` (até 30/11/2026 eram `scripts/test-*.js`, nome que o
executor de testes pegava por engano). Dois deles gravam no banco de produção e
só rodam com `EU_SEI_QUE_ESCREVE_EM_PRODUCAO=1`. O teste
`tests/descoberta-de-testes.test.js` falha se um arquivo com nome de teste
aparecer fora de `tests/`.

### Amostras da ficha do SIGAA

Os testes do leitor da ficha (`src/historico/parsear-impressao.js`) usam textos
escritos à mão, imitando o SIGAA. Eles pegam regressão nossa, mas não pegam
mudança NA TELA do SIGAA — se ela mudar, todos passam e a coleta vem vazia.

Para guardar amostras de verdade, rode uma coleta pequena com a pasta de
destino definida:

```
AMOSTRAS_FICHA_DIR=data-privado/amostras-ficha
```

A pasta precisa existir e estar dentro de `data-privado/` (que não vai para o
git): o texto sai como o leitor o recebe, com nome de coordenação, e-mail e
resumo. Guarda no máximo 12 arquivos, um por ação, e nunca derruba a coleta.
Sem a variável, nada é gravado. Para virar teste, o texto precisa ser
anonimizado à mão.

Os mesmos testes rodam sozinhos no GitHub a cada mudança que chega na `main`
— inclusive a cada publicação automática de dados, porque parte deles confere
o que está publicado (nenhum CPF nos relatórios, todo município com região).
A receita está em `.github/workflows/testes.yml`. O resultado é um aviso: não
segura o servidor nem o site.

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
