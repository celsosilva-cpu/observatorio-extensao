# Capas do feed

As imagens que o feed mostra em cima de cada curso ou evento.

## Como acrescentar uma imagem

1. Gere ou tire a foto em **vertical, 1024 × 1536**.
2. Salve aqui dentro com o nome `<familia>-<numero>.webp`.
3. Rode `node scripts/indexar-capas.js`.

O indexador confere os nomes e escreve `indice.json`, que é o que o feed lê.
Arquivo com nome fora do padrão **não some calado**: ele aparece no relatório
como "nome não reconhecido", para ninguém perder imagem por erro de digitação.

Aceita `.webp`, `.jpg`, `.jpeg` e `.png`. WebP é o melhor: mesma qualidade,
menos peso. Pode salvar em JPEG ou PNG e converter depois.

## As capas de FORMATO: `feira-1.webp`, `oficina-2.webp`

Além das 112 famílias de assunto, há uma segunda gaveta com dois nomes só:
`feira` e `oficina` (a lista vive em `src/historico/formato-acao.js`). Essas
imagens não ilustram **de que** a ação trata, e sim **o que ela é** — barraca,
mesa comprida, cartaz e gente andando, no caso da feira; mão na massa em volta
de uma mesa, no caso da oficina.

O cartão procura nesta gaveta **antes** da gaveta do assunto: numa feira de
entomologia, a lupa sobre a folha estava certa como capa de entomologia e
errada como capa de feira. São 160 das 579 ações da agenda (feira, mostra e
exposição de um lado; oficina do outro).

Valem as mesmas regras de nome e tamanho: `feira-3.webp`, vertical 1024 × 1536.
O indexador as separa das famílias sozinho, em `indice.json`.

## A pasta `campus/`: foto de verdade, não ilustração

`capas/campus/` guarda outra coisa: a **foto real de cada campus da UFRA**, com
o nome `<campus>-<numero>.webp` — `belem-1.webp`, `tome-acu-1.webp`. Ela não
ilustra o assunto da ação; mostra o lugar. O feed usa essas fotos nas ações
**institucionais** (aniversário de campus, semana do calouro, encontro
acadêmico, ENADE), onde o retrato certo é o da própria universidade. O selo do
cartão então diz "Campus Capanema" em vez de "imagem ilustrativa · IA".

Os seis nomes aceitos são `belem`, `capanema`, `capitao-poco`, `paragominas`,
`parauapebas` e `tome-acu`. Campus sem foto não quebra nada: a ação cai para a
imagem da família ou para a capa desenhada.

O formato é o mesmo 1024 × 1536, mas o desenho é diferente: a foto entra como
uma **faixa atravessada** sobre o verde `#04342C`, porque foto de prédio é
deitada e o cartão é em pé. Quanto maior o arquivo de origem, melhor — abaixo
de uns 800 px de largura a foto fica visivelmente mole no celular.

## Quantas gerar por família

**Duas ou três.** Com uma só, rolar o feed mostra a mesma foto repetindo dentro
do mesmo assunto. Nas gavetas de formato o número é maior — **seis** —, porque
cada uma atende dezenas de ações. A escolha de qual variação usar sai do código da ação, então é
sempre a mesma para a mesma ação — varia entre ações, não a cada visita.

## Por onde começar

A lista completa das 112 famílias está em `docs/catalogo-capas.md`, com a
contagem de ações de cada uma. Estas 20 cobrem metade do acervo:

| ações | família | nome do arquivo |
|---:|---|---|
| 160 | Literatura, leitura e sarau | `literatura-sarau-1.webp` |
| 125 | Encontros e eventos acadêmicos | `eventos-academicos-1.webp` |
| 106 | Meio ambiente | `meio-ambiente-geral-1.webp` |
|  76 | Zootecnia | `zootecnia-geral-1.webp` |
|  70 | Educação inclusiva | `educacao-inclusiva-1.webp` |
|  57 | Solos e fertilidade | `solos-fertilidade-1.webp` |
|  56 | Clínica e cirurgia veterinária | `clinica-veterinaria-1.webp` |
|  54 | Escola e educação básica | `educacao-basica-1.webp` |
|  53 | Administração e organizações | `administracao-organizacoes-1.webp` |
|  49 | Agricultura | `agricultura-geral-1.webp` |
|  49 | Educação e ensino | `educacao-geral-1.webp` |
|  47 | Cães e gatos | `caes-gatos-1.webp` |
|  42 | Bovinocultura de corte | `bovinocultura-corte-1.webp` |
|  41 | Engenharia florestal | `engenharia-florestal-1.webp` |
|  40 | Agricultura familiar | `agricultura-familiar-1.webp` |
|  40 | Metodologia científica | `metodologia-cientifica-1.webp` |
|  39 | Currículo Lattes e carreira | `lattes-curriculo-1.webp` |
|  38 | Formação docente | `formacao-docente-1.webp` |
|  37 | Contabilidade e finanças | `contabilidade-financas-1.webp` |
|  33 | Empreendedorismo | `empreendedorismo-1.webp` |

## O que entra aqui e o que não entra

Entra **imagem de assunto** — ilustra o tema, não registra a ação. Por isso todo
card que usa capa daqui leva o selo "imagem ilustrativa".

**Foto real de uma ação específica não entra nesta pasta.** Ela vem do campo
"Lista de Fotos" do próprio SIGAA, e tem precedência sobre qualquer capa daqui
— ver `docs/feed-explore-extensao.md`, seção 6.1.
