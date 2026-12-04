# Feed da Extensão — feed vertical de cursos e eventos

Especificação de desenho. Escrita em 03/12/2026; **revista no mesmo dia**, depois
de construída, para registrar a mudança de rumo que vem explicada no §2.

---

## 1. O que é

Uma página nova do Observatório, feita **para celular**, onde cursos e eventos da
extensão da UFRA passam um por tela, de cima para baixo, como um feed de rede
social.

Ela existe porque o Observatório hoje responde bem à pergunta *"o que a extensão
produziu?"* — em painéis, números e séries — e não responde nada à pergunta
*"o que eu posso fazer semana que vem?"*. Quem faz a segunda pergunta é
estudante e comunidade, não gestão, e essa pessoa está no celular.

**Endereço:** `site/observatorio/feed.html`, no menu, numa seção própria chamada
**Agenda** — porque não é uma página de medição como as outras.

---

## 2. A mudança de rumo: o feed é a AGENDA, não o acervo

O primeiro desenho tinha três abas (*Abertas*, *Encerram em breve*, *Encerradas*)
e a terceira era o acervo inteiro: 2.333 cursos e eventos de 2021 a 2026. Foi
construído assim e **abandonado no mesmo dia**, por decisão de quem pediu:

> *"não deve ser tudo isso de ações; o robô deve ir buscar e criar um novo banco
> de dados das ações em execução, buscar todos os dias às 08h e atualizar o feed"*

Está certo, e a razão é de conteúdo, não de técnica. Um feed de 2.333 ações
encerradas é um arquivo morto com cara de rede social: a pessoa desliza quarenta
cartões de coisas que acabaram em 2022 antes de achar uma em que possa entrar.
Um feed é um **convite**, e convite é sobre agora.

Então o feed passou a ter uma base de dados própria — a tabela `agenda_publica` —
varrida todo dia às 8h da manhã, e três abas que falam de tempo, não de prazo:

| Aba | O que mostra | Ordem | Botão |
|---|---|---|---|
| **Inscrições abertas** | O prazo de inscrição ainda não passou | Prazo que vence antes primeiro | Inscrever-se no SIGAA |
| **Em cartaz** | Já começou e não terminou, ou vai começar | Quem começa antes primeiro | Ver no SIGAA |
| **Já aconteceu** | Terminou — o que rolou neste ano | Mais recente primeiro | Ver no SIGAA |

Ação **sem data de fim conhecida** cai em *Em cartaz*, nunca em *Já aconteceu*:
o que não se sabe não vira passado por omissão.

O acervo continua inteiro, intocado, nas outras nove páginas do Observatório. As
duas coisas não competem: uma mede, a outra convida.

---

## 3. De onde vêm os dados

### 3.1 O portal PÚBLICO do SIGAA

É outro caminho, e muito mais leve, do que o resto da coleta deste projeto: **não
há login, não há sessão, não há Playwright e não há disputa pela trava do
SIGAA**. São páginas públicas que respondem a um `fetch` simples. Por isso esta
coleta pode rodar todo dia sem atrapalhar os robôs pesados.

Três telas:

| Tela | O que dá |
|---|---|
| Lista de inscrições abertas | Quem está com inscrição aberta hoje, com prazo e vagas (total, aprovadas, pendentes, restantes) |
| Consulta por tipo e ano | **Todas** as ações do ano, inclusive as que não têm inscrição — 108 cursos e 471 eventos em 2026 |
| Detalhe da ação | Período, área, unidade, município, carga horária, público estimado, resumo, equipe inteira e a lista de fotos (ver §6.1: as imagens não abrem) |

A consulta por tipo e ano é um formulário JSF: precisa devolver o cookie de
sessão e o campo `ViewState` que a própria página serve. Nada de senha — só a
cortesia de mandar de volta o que a página pediu.

O detalhe tem link permanente:
`https://sigaa.ufra.edu.br/sigaa/link/public/extensao/visualizacaoAcaoExtensao/<id>`

### 3.2 A chave é o id interno do SIGAA

O portal público **não mostra o código da ação** (`EV001-2026`). Mostra só o id
interno — o mesmo `sigaa_id` que `bi_acoes` já guarda. É por ele que a agenda e
o acervo se encontram: das 579 ações da primeira varredura, **419 já estavam no
acervo**, e para essas o cartão mostra a participação CONFERIDA no lugar da
expectativa de quem cadastrou.

### 3.3 O que NÃO é lido

O portal mostra **e-mail e telefone do responsável**. O leitor não os lê. O
Observatório segue a régua que já vale nas outras páginas — nome só de quem
exerce função pública, contato não entra — e o jeito mais seguro de não publicar
um contato é não guardá-lo.

As **fotos dos membros da equipe** (`/shared/verFoto`) o leitor guarda — só o
endereço, na tabela privada. Do site sai só o rosto de **quem coordena**; o
resto da equipe aparece em contagem, como sempre. Ver §6.5.

---

## 4. O card, campo por campo

| No card | De onde vem | Observação |
|---|---|---|
| Capa | Oficina de imagens (§6) | Hoje é sempre a desenhada por código; selo obrigatório quando for de IA |
| Avatares da equipe | Equipe da ação | Iniciais em círculo: coordenação e quadro; o resto vira "+N" |
| "Fulana · Coordenação" | Coordenação da lista, ou responsável | |
| "4 pessoas na equipe · 2 estudantes" | Contagem da equipe | Estudante entra na conta, nunca pelo nome |
| Selo de estado | Calculado da data | *encerra hoje* / *faltam 2 dias* / *acontecendo agora* / *começa em 3 dias* / *já aconteceu* |
| "EVENTO · ENCONTRO" | Tipo + tipo do evento ou do curso | |
| Título | Título | |
| Local e carga horária | Município + carga horária | |
| Data | Período de realização | Só o dia; o SIGAA não guarda a hora |
| Prazo de inscrição | Data limite da lista pública | Só na aba *Inscrições abertas* |
| Vagas | Total e restantes, com barra | Só na aba *Inscrições abertas* |
| Participações | `dados.json`, quando a ação já passou pela coleta pesada | Dito como **conferido** |
| Público estimado | Cadastro no SIGAA | Dito como **estimado no cadastro** — não é medição |
| Botão | Link permanente do portal público | A inscrição em si exige login no SIGAA |
| Salvar | `localStorage` do navegador | Não sai do aparelho |
| Compartilhar | `navigator.share`, com o endereço **deste cartão** no feed | Ver abaixo |

**Compartilhar manda o cartão, não o SIGAA** (04/12/2026). Até esta data o
botão mandava o link permanente do portal público — quem recebia caía numa
ficha do SIGAA, fora do feed, e o trabalho do cartão se perdia no caminho.
Agora o endereço é `feed.html?acao=<id>`: quem abre começa o deslize **naquele
cartão**, na aba em que ele está, e segue dali para a frente. O caminho para o
SIGAA continua onde sempre esteve, no botão *Ver no SIGAA* dentro do cartão.

Três detalhes de implementação, cada um por um motivo:

- A fila já sabia começar no meio (§ do deslize contínuo), então o link não
  precisa de rolagem nem de busca: `montarFila()` monta tudo e a lista é
  **cortada** no cartão pedido. Rolar até ele não funcionaria — o feed desenha
  os cartões por lote, e o pedido pode estar no lote que ainda não existe.
- O parâmetro é lido **uma vez só**. Sem isso, qualquer mexida no filtro
  jogaria a pessoa de volta ao cartão compartilhado.
- Ação que saiu do ar, ou que os filtros escondem, simplesmente não é
  encontrada: o feed abre normal em vez de abrir vazio.

Sem `navigator.share` (computador, em geral), o mesmo endereço vai para a área
de transferência.

---

## 5. O que o mockup pedia e não existe

Três coisas do desenho original saíram, porque inventá-las seria mentir:

1. **"Gratuito".** O SIGAA não tem campo de preço. Tem fonte de financiamento
   ("ação auto-financiada"), que não quer dizer gratuito. **Trocado por vagas
   restantes**, que é verdadeiro e mais útil para quem vai se inscrever.
2. **A hora ("às 9h").** O período de realização só guarda o dia. A hora às vezes
   aparece solta no texto da programação, sem padrão nenhum. **Fica de fora.**
3. **"PRESENCIAL · ON-LINE".** O portal público não traz, e a agenda é lida do
   portal. O campo `modalidade` existe em `bi_acoes`, mas só para ação já
   coletada — mostrar numas e não noutras confunde mais do que informa. **Fica
   de fora** até o portal dar isso para todas.

---

## 6. As imagens

### 6.1 Ordem de preferência

Para cada ação, a primeira que existir vence:

1. **Foto real cadastrada no SIGAA** — *desligada, e não por escolha nossa.*
   167 das 579 ações têm LINHA de foto na "Lista de Fotos". Mas a imagem **não
   abre**: o próprio SIGAA a serve com `alt="[Foto não Encotrada!]"` e largura
   zero, e o endereço `/sigaa/verArquivo` responde *"Sua sessão foi expirada"*
   mesmo dentro da página pública (conferido no navegador em 03/12/2026, ação
   5618). O gerador grava `foto: null`; se gravasse o endereço, 167 cartões
   mostrariam imagem quebrada. A ordem de preferência fica escrita, pronta para
   o dia em que a STIC consertar o servidor de arquivos.
2. **Foto do campus da ação** — *guardada, não usada* (04/12/2026, fim do dia).
   A chave `USAR_FOTO_DE_CAMPUS` em `site/observatorio/feed.js` está em `false`:
   nenhum cartão usa foto de campus hoje. As cinco fotos continuam em
   `capas/campus/`, a regra abaixo continua escrita e testada, e religar é
   trocar uma palavra. O pedido do Celso foi guardar e olhar com calma noutro
   momento: *"não gostei ainda do uso dessas fotos institucionais; vamos
   guardar ela nas pastas e deixar para outro momento que eu analise melhor"*.
   Enquanto a chave estiver desligada, essas 6 ações caem nos itens seguintes.

   **A regra, para quando voltar.** Entra só quando a ação fala da PRÓPRIA
   universidade: aniversário de campus,
   semana do calouro, dia do calouro, colação de grau, bodas de formatura. Aí o
   retrato certo não é um desenho de máquina sobre o tema — é a foto do lugar,
   e nós a temos. As fotos vivem em `capas/campus/<campus>-<n>` e o selo do
   canto diz "Campus Capanema", não "imagem ilustrativa · IA".
   São **6 ações** das 579, todas com foto.

   A regra nasceu larga e foi cortada no mesmo dia. A primeira versão incluía
   as famílias `eventos-academicos` e `ensino-superior` e pegava 47 ações — um
   workshop de proteômica ganhava a foto do Prédio Central só por ser "evento
   acadêmico". O Celso cortou: *"essas fotos institucionais têm que ser exceção,
   não regra, só em caso de algo muito institucional"*. Quem for alargar de novo
   que se lembre do workshop de proteômica.

   Quem decide é `ehInstitucional()` em `site/observatorio/feed.js`, por dois
   caminhos: a família do título (`FAMILIAS_INSTITUCIONAIS`) e, porque a família
   às vezes erra o alvo — "Semana de Boas Vindas aos Calouros de Enfermagem" cai
   em `enfermagem` —, uma lista curta de expressões no próprio título
   (`TITULOS_INSTITUCIONAIS`). Campus sem foto cai no item seguinte, sem
   quebrar nada.
3. **Imagem de IA do FORMATO** — quando a ação é **feira** ou **oficina**
   (04/12/2026). Numa feira, o que a imagem precisa mostrar é a feira: barraca
   branca, mesa comprida, cartaz, muda em vaso, gente andando entre os
   estandes. São **160 das 579 ações** (114 feiras, mostras e exposições; 46
   oficinas), e elas passam na frente da capa de assunto. O porquê está em
   6.2-b.
4. **Imagem de IA do ASSUNTO**, pela família do título — as outras 419.
5. **Capa desenhada por código** — paleta e formas tiradas do id da ação, sempre
   a mesma para a mesma ação. Não custa nada e nunca falta.

**De onde vieram as fotos de campus.** Das publicações da própria UFRA no
Instagram, recortadas da arte e apoiadas no verde do site como uma faixa
atravessada — foto de prédio é deitada e o cartão é em pé; esticar para
preencher tudo faz o prédio sumir. A origem cobra seu preço na nitidez: Belém
(1.170 px) e Paragominas (1.146 px) estão bons, Capanema (875 px) passa,
**Parauapebas (360 px) e Tomé-Açu (473 px) estão no limite** e merecem o
arquivo original da ASCOM. **Capitão Poço ainda não tem foto**: a arte que
existe tem a palavra "Dia do Estudante" escrita por cima do céu, e o único
pedaço limpo é pequeno demais.

### 6.1-b "Em miúdos": a palavra difícil traduzida

O título que o cartão mostra é o do SIGAA, letra por letra — é o nome oficial da
ação e ninguém tem o direito de reescrevê-lo. Mas *"Workshop em Preparação de
Amostras para Análises Proteômicas"* não diz nada a quem não é da área, e este
feed existe para quem quer PARTICIPAR, não para quem já está dentro. Por isso,
**abaixo** do título entra uma linha curta explicando a palavra:

> **Proteômica** Estudo de todas as proteínas de um ser vivo de uma vez só — as
> peças que fazem o corpo funcionar.

O glossário vive em `site/observatorio/glossario.js`: **115 verbetes**, escritos
a partir de uma varredura dos 578 títulos distintos da agenda. Alcançam **165
das 579 ações**; nos outros cartões não aparece linha nenhuma, que é o certo.

Três regras governam o que entra (e o teste `tests/glossario.test.js` cobra duas
delas):

1. **Só o que alguém de fora não entenderia.** "Seminário", "capacitação" e
   "fruticultura" ficam de fora: a linha extra só se paga se ensinar algo.
2. **Só explicação conferida.** O que eu não sabia de cor foi pesquisado em
   fonte — bula veterinária para a capromorelina, cartilha da Secretaria de
   Saúde do Paraná para a bacia de evapotranspiração, manual de campo do
   RAINFOR, artigos de botânica para a diafanização.
3. **Entre 30 e 170 letras**, para caber em três linhas de celular.

A busca é por pedaço de palavra, sem acento e em minúsculas, e o PRIMEIRO
verbete que casar é o que aparece — por isso a ordem da lista importa, e o termo
raro vem antes do geral (`uveite` antes de `leishmaniose`, `antineoplasic` antes
de `neoplasia`). Pedaço curto demais é armadilha: `ater` casa dentro de
"caráter" e `ods` dentro de outras palavras, então alguns verbetes carregam o
espaço ou a palavra vizinha (`' eso '`, `'de ater'`, `'rede ods'`).

### 6.2 A oficina das capas: um banco que cresce até parar

**Cada imagem nasce de um TÍTULO de verdade e é guardada numa FAMÍLIA.**
"Capacitação em Qualidade de Ovos" rende uma capa de ovos, não uma capa
genérica de administração — mas ela fica guardada na família daquele título e,
dali em diante, serve qualquer ação da mesma família:

```
ação nova chega → a família dela já tem imagem suficiente?
    não → gera UMA a partir do título desta ação, e guarda na família
    sim → usa o que o banco já tem, e não gasta nada
```

É isso que faz o gasto **parar sozinho**. Uma imagem por ação seriam 579 e mais
algumas todo dia, para sempre. Assim o teto é `teto × família`: com o teto em 4,
no máximo 448 — e na prática menos, porque 19 das 112 famílias não têm nenhuma
ação na agenda. Hoje a fila tem **264 imagens**; depois dela, zero.

**A ordem da fila é a ordem de quem precisa**: inscrição aberta, depois em
cartaz, depois o que vai acontecer, e só então o que já passou. Se o dinheiro
acabar no meio, acabou no lugar certo.

**Qual das imagens da família cada cartão usa** quem decide é a página, pelo
código da ação: sempre a mesma para a mesma ação, diferente entre ações.

**De onde veio cada imagem** fica escrito em `capas/banco.json`: família, título
que a gerou, código da ação, estilo e data. Serve para não refazer o mesmo
título e para saber, daqui a um ano, por que a capa de agroecologia tem abelhas.
A VERDADE, porém, são os arquivos: se o `banco.json` se perder, as imagens
continuam valendo.

#### A receita

`src/historico/prompt-capa.js`, versionado, porque é o texto do pedido que faz
as imagens parecerem uma coleção. Três partes:

| Parte | O que é | Muda? |
|---|---|---|
| Estilo | fotografia documental **ou** ilustração editorial | igual para todas |
| Cena da família | "mãos segurando terra escura sobre um perfil de solo" | por família |
| Dica do título | o assunto exato daquela ação | por imagem |
| Regras | enquadramento e o que não pode entrar | igual para todas |

O título é limpo antes de virar dica: sai rótulo de modalidade ("MINICURSO:"),
número de edição ("II"), ano — nada disso vira imagem. O número romano só sai
quando é número romano: o "C" de "Capacitação" já foi comido uma vez.

**O enquadramento não é gosto, é necessidade.** O cartão tem letra **em cima e
embaixo**: no alto flutuam a busca e as abas, e de baixo sobe o véu verde com o
nome de quem coordena, o título, as datas e o botão. Sobra uma faixa no meio
alto — mais ou menos entre **20% e 55% da altura** — e é ali que o pedido manda
centrar o assunto, com os 15% de cima e os 40% de baixo calmos.

Dizer só "metade de cima", como estava, não bastou: as mãos da primeira capa de
solos saíram coladas na borda de cima e ficaram atrás da barra de busca. O alto
precisa ser tão calmo quanto o pé.

**O rosto pode aparecer (04/12/2026).** Até esta data a receita proibia rosto
reconhecível: as pessoas apareciam de costas, de longe ou só pelas mãos. A trava
caiu por pedido do Celso — *"essas imagens são geradas por IA e eu pago, então
pode aparecer; quero imagens melhores"* — e o motivo técnico é o mesmo: numa
feira, uma roda de gente **de costas** não é uma feira, é um aglomerado. O que a
cena precisa mostrar é alguém **explicando** e alguém **ouvindo**, e isso passa
pelo rosto.

Quem garante a honestidade agora é o **selo**: todo cartão com capa de banco traz
*"imagem ilustrativa · IA"* escrito em cima dela. A imagem não se faz passar por
registro da ação. As pessoas desenhadas são inventadas, não retrato de ninguém:
o pedido diz isso com todas as letras, ninguém posa nem olha para a câmera, e
nenhuma figura aparece sozinha e centrada ocupando o quadro — o que sairia dali
seria um retrato, e retrato só de quem coordena (§6.5).

**Texto, logotipo e marca continuam proibidos**, e não por honestidade: por
qualidade. Letra gerada por máquina sai torta e inventada, e um brasão falso da
UFRA numa faixa de estande é pior que faixa nenhuma.

**O lugar precisou ser dito duas vezes (04/12/2026).** A receita original dizia
só "a Amazônia paraense, lugares simples e honestos", e o gerador entendeu
*aldeia*: escola de tábua, casa de palha, beira de rio. Nomeamos então o campus
— arcada branca, esquadria verde, telha de barro, gramado, o lago na frente.
**Não bastou.** Com 31 capas prontas, o Celso olhou e disse que ainda estavam
*"com coisas ribeirinhas"*, e estava certo: a pipeta da capa de biologia
molecular, que o pedido mandava ser um LABORATÓRIO, saiu numa mesa à beira
d'água; o caderno da metodologia científica, idem; a agricultura familiar virou
um barraco de tábua.

Duas causas, duas correções:

| O que estava errado | O que passou a valer |
|---|---|
| O pedido descrevia o campus **visto de fora** para todas as cenas, laboratório incluído | Cena de dentro de prédio recebe outro lugar: paredes, teto, piso, janela de esquadria verde, e a frase *"a imagem fica dentro da sala"*. Quais são elas está em `CENAS_INTERNAS` — 59 das 112 |
| O texto do lugar citava "o lago" logo no começo | O lago saiu. Ele existe no campus, mas é ímã de rio |
| A proibição de construção precária tinha uma válvula de escape ("a não ser que o assunto seja…") | A válvula fechou, e entrou uma frase direta: **não há água nesta imagem** — nem rio, nem lago, nem barco, nem ao fundo, nem pela janela. Só escapam as 8 famílias em que a água É o assunto (`CENAS_COM_AGUA`): pesca, aquicultura, recursos hídricos, búfalo… |

Três cenas também pediam o que não deviam e foram reescritas: a agricultura
familiar pedia *"uma casa simples de madeira"*, os povos tradicionais pediam
*"chão de terra batida"* e a escola do campo pedia *"terreiro de terra"*. Há
teste varrendo todas as cenas atrás dessas palavras.

**E apareceu um terceiro lugar: o sítio.** Com o campus no texto, a capa da
agricultura familiar virou uma horta bem cuidada na frente do Prédio Central —
parecia o campus, não um sítio de família. Antes era um barraco de tábua,
agora era um canteiro institucional; nenhum dos dois é o que a agricultura
familiar é. Extensão rural acontece **fora** do campus, na propriedade de quem
produz, e essas quatro cenas (`CENAS_RURAIS`: agricultura familiar, extensão
rural, escola do campo e saúde única) ganharam lugar próprio: casa de alvenaria
simples com telha e varanda, terreiro varrido, fruteiras, roçado, alguma
criação — *modesto, nunca miserável*. São, então, **três lugares**: o sítio, o
campus e a sala de dentro.

Das 31 capas, **19 foram refeitas** com a receita nova; as 12 que já se
passavam ao ar livre por bom motivo — silo, drone sobre a lavoura, perfil de
solo, trilha na mata — ficaram como estavam.

**O nome do grupo não é o assunto (04/12/2026).** Um sítio ilustrava a
palestra *"IX Ciclo de Palestras do GERFAM: métricas de qualidade e estratégias
de escolha de periódicos"*: a sigla **GERFAM** estava escrita na regra da
agricultura familiar. Pior — olhando os títulos do grupo na base (2021-2023:
silagem, gado de leite, ruminantes, genômica, boi gordo), o GERFAM nem é de
agricultura familiar. Sigla de grupo diz **quem organiza**, não sobre o que é:
saiu da regra.

Na mesma passada, oito outras ações trocaram de família, e o padrão se repete
duas vezes: **pedaço de palavra pegando a palavra errada** (como "artesanal" já
caíra em arte). "e-LEITORA-l" levava uma palestra de contabilidade eleitoral
para a literatura, e "leitura **de mercado**" levava outra. As demais eram
buracos de vocabulário: "produtos **apícolas**" não casava com `apicult`,
"Exposição **Tecnológica** de Alimentos" não casava com "tecnologia de
alimentos", "**educação financeira**" ia para ensino em vez de finanças, e
"**educação básica**" não casava com a família da escola. Cada um desses virou
teste em `tests/familias-capa.test.js`.

### 6.2-b A segunda gaveta: feira e oficina têm capa própria

**04/12/2026.** O Celso mandou quatro cartões em sequência:

| cartão | cadastro | o que a capa mostrava |
|---|---|---|
| Oficina de Redação Científica | CURSO · MINICURSO | uma mesa de estudo vazia |
| V Feira Vocacional de Capanema | EVENTO · FEIRA | um currículo em cima da mesa |
| Oficina de Coleta de Dados (RREO/SIOPE) | EVENTO · OFICINA | sala de aula de quadro vazio |
| Feira de Ciência e Extensão — Entomologia | EVENTO · FEIRA | uma lupa sobre uma folha |

**O assunto estava certo nas quatro.** O que faltava era a ação acontecendo:
*"esses outros casos são de feiras e oficinas; eu mandei alguns exemplos sobre
isso que estava no Instagram da UFRA"*. E as fotos da UFRA mostram o que é uma:
barraca branca, mesa comprida, cartaz, muda em vaso, gente andando entre os
estandes.

Então a capa passou a ter **duas perguntas, e não uma**:

```
DE QUE TRATA → a família do título      (src/historico/familias-capa.js)
O QUE É      → o formato da ação        (src/historico/formato-acao.js)
```

Feira e oficina ganham **gaveta própria** no banco de imagens — `feira-1.webp`,
`oficina-3.webp` —, e o cartão procura nela **antes** da gaveta do assunto. São
**160 ações das 579**, contra uma gaveta de família que atende duas ou três: por
isso a gaveta de formato também **fura a fila** do gerador.

**O título é que manda, não o campo do SIGAA.** "Oficina de Redação Científica"
está cadastrada como MINICURSO e todo mundo a chama de oficina. Lemos primeiro o
título e só depois o tipo específico.

**O que NÃO entrou, de propósito:** minicurso, capacitação, palestra, encontro,
seminário e dia de campo continuam ilustrados pelo assunto — ali a cena do
assunto é tão boa quanto uma plateia genérica. E **"workshop" também ficou de
fora**: na universidade brasileira a palavra virou sinônimo de encontro com
palestras, e dos cinco títulos com ela no feed só um é mão na massa.

**Por que o assunto não entra junto na imagem.** A tentação era pedir "uma feira
cujos estandes mostram *a cena da família*". Mas as cenas de família são cenas
inteiras, não objetos: "vacas leiteiras numa sala de ordenha com baldes de aço"
não cabe em cima de uma mesa de feira — daria vaca no estande. Quem dá
especificidade à capa de formato é o **título** da ação, que continua entrando
no pedido: é ele que põe insetos na bancada e fruta na mesa.

**A feira NÃO é no campus** (corrigido no mesmo dia). A primeira leva saiu toda
igual: barraca branca no gramado com o Prédio Central ao fundo, meio-dia, quase
ninguém. O Celso mandou então duas fotos de feira de verdade da UFRA, e são
outra coisa: **praça à noite, luzinha no varal, mesa comprida com bicho
taxidermizado e folheto, criança debruçada olhando, gente se amontoando,
camiseta do grupo de estudos** — *"aqui pode retirar esse padrão UFRA com o
prédio central e etc"*.

Os próprios títulos já diziam isso: "O museu vai à praça", "GEAS vai à escola",
"Fitopatologia na Praça", "Feira de Profissões do Colégio Santa Rosa", "UFRA na
Feira de Ciências". A feira da extensão quase nunca acontece no campus — ela vai
até onde as pessoas estão. Por isso a cena de feira ganhou um **quarto lugar**
(`LUGAR_PRACA`, ao lado de campus, interior e sítio): praça, pátio de escola ou
pavilhão de mercado numa cidade do Pará, chão de pedra ou de terra varrida,
casas baixas na borda, e a luz solta de propósito — dia claro sob as árvores
**ou** fim de tarde com luzinha acesa, que é o que dá variedade entre as capas
da mesma gaveta.

**E numa feira sempre tem alguém expondo e alguém perguntando** (corrigido no
mesmo dia, 04/12/2026). A segunda leva já estava na praça, mas continuava sem o
principal: mesa posta, ninguém explicando nada. O Celso mandou uma terceira foto
— dia claro, um estudante de camiseta do grupo mostrando um pote com amostra,
uma menina debruçada na mesa olhando de perto, visitantes perguntando — e disse
a regra em uma linha: *"essas imagens de feiras devem ser assim: sempre um aluno
expondo e pessoas olhando e perguntando"*.

A cena passou a dizer exatamente isso: **o estudante no meio do quadro, com a
coisa na mão, falando**; em volta, de lado e de costas, a criança debruçada, a
senhora que pergunta, os colegas de camiseta esperando a vez. É o que distingue
uma feira de uma banca de mesa posta. Na mesma hora caiu a trava do rosto
(§6.2), que era justamente o que impedia essa cena de existir: gente de costas
não pergunta.

A oficina ganhou a mesma correção, por coerência: antes era um semicírculo de
pessoas trabalhando; agora **uma delas se inclina para mostrar às outras como
se faz**, e as outras olham as mãos dela.

**E o título tem que combinar com o que está na mesa** (04/12/2026, quarta
correção do mesmo dia). O Celso mandou o cartão da *"2ª Feira Científica de
Álgebra Linear e o Mundo da Tecnologia"* ilustrado com um vidro de serpente:
*"além da feira, veja que o título precisa ter a ver com o que está sendo
apresentado — tecnologia, floresta etc"*.

A causa é de contagem, não de receita. A gaveta de formato **casa assunto com
assunto** quando pode (`indice.assuntoDaCapa`), mas com **sete** feiras no banco
e **44 famílias** entre as 114 ações de feira, quase toda ação caía no sorteio.
Álgebra Linear é `engenharia-geral`, e não havia nenhuma feira de engenharia.

Mas a contagem era só metade. A outra metade estava **dentro da cena**: ela
listava o que havia na mesa — *"petri dishes, jars, seedlings, trays of
produce"* — e essa lista vencia o título, que entrava em voz baixa
(*"the scene should evoke…"*). Mesmo a feira gerada a partir do título da
álgebra linear saiu com folha em vidro de laboratório. Agora a cena **não diz
o que está na mesa**: diz que o que está na mesa e na mão vem inteiramente do
assunto daquela feira, dá exemplos de tradução (computação → placa, protótipo,
notebook; madeira → tábua e amostra serrada; alimento → bandeja de comida) e
recusa o vidro de laboratório quando o assunto não pede. E a dica do título,
**só nas capas de formato**, passou a entrar em voz alta: *"THE SUBJECT OF THIS
FAIR IS: …"*. Na capa de assunto ela continua em voz baixa — ali a cena já é
do assunto certo, e o título só tempera.

A correção da contagem foi **encher a gaveta por assunto**: 24 feiras, uma por família, a
começar pelas que têm mais ações — que cobrem **85 das 105** feiras com família
(81%). Cada uma nasce do título daquela família que melhor se deixa fotografar
num estande: maquetes para instalações rurais, protótipos para o ExpoFluxo,
peças de barro para a Feira Criativa Mulheres de Barro, tábuas para madeira. O
que sobra — 16 famílias com uma ação cada — continua no sorteio, e aí o
estande genérico serve.

**E o personagem muda a cada capa** (mesmo dia, mesmo pedido: *"varie um pouco
o personagem"*). As sete primeiras feiras com rosto saíram com a **mesma**
estudante de cabelo cacheado e camiseta verde, mudando só a luz e o que estava
na mesa — numa fila de cartões, isso denuncia a máquina. A cena ganhou a marca
`{QUEM}`, e `prompt-capa.js` passou a ter um **elenco** de doze pessoas por
formato: homem e mulher, de vinte e de quarenta, toda cor do Pará, camiseta de
cor variada. Quem entra é escolhido pelo **número do arquivo** — `feira-3` pega
sempre a terceira pessoa —, então é rodízio e não sorteio: refazer uma capa
devolve a mesma pessoa, e sete capas seguidas nunca repetem rosto.

**Variedade.** Cada imagem da gaveta nasce de uma ação de **assunto diferente** —
seis feiras geradas a partir de seis títulos de agronomia sairiam seis vezes a
mesma feira. O teto é separado do das famílias (`--teto-formato`, padrão 6; a
gaveta está com **sete de cada**), e quem escolhe qual das imagens cada cartão
usa continua sendo o código da ação.

**Refazer uma gaveta** exige dois gestos, e não um: apagar os arquivos **e** as
linhas deles em `capas/banco.json`. O gerador nunca repete um título que o banco
já registrou — proteção contra gastar duas vezes a mesma imagem —, e por isso um
`rm` solitário não faz nada: a fila volta vazia.

**E essa trava é por gaveta, não pelo banco inteiro** (corrigido em 04/12/2026).
Era global, e cobrou caro: cinco famílias de feira — engenharia, solos,
agronegócio, pragas e genética — ficaram sem capa própria só porque o título
já tinha virado capa de *assunto*. Era justamente o caso da feira de álgebra
linear. Mas a capa de assunto e a de formato nascidas do mesmo título são
imagens **diferentes**: uma é um laboratório, a outra é um estande na praça.
Agora cada gaveta tem a sua trava — e, dentro de **uma mesma rodada**, um
título continua rendendo uma imagem só: quem pode abrir as duas gavetas abre a
de formato, que vem primeiro, e o assunto fica com a ação seguinte.

#### Como rodar

```
node scripts/gerar-capas.js --listar          o que geraria, de graça
node scripts/gerar-capas.js --limite=4        gera quatro e para
node scripts/gerar-capas.js --teto=6          quantas imagens cada família guarda
node scripts/gerar-capas.js --teto-formato=6  quantas por formato (feira, oficina)
node scripts/gerar-capas.js --sem-formatos    só as capas de assunto
node scripts/indexar-capas.js                 escreve o índice que a página lê
```

Modelo padrão `gpt-image-2`, webp vertical 1024 x 1536. A chave vive em
`CAPAS_API_KEY`, no ambiente, e **não entra no repositório**. Isto roda à mão,
não na publicação automática: gasto some sob supervisão.

### 6.2-c Duas regras novas: a realidade e o uniforme (04/12/2026)

**A capa não pode mostrar coisa que não acontece.** O Celso abriu o cartão do
Dia Mundial do Solo e viu a pessoa com um punhado de terra solta na mão aberta:
"isso não existe, não pode gerar imagem fora da realidade". Tem razão, e o
estrago é maior do que parece — uma imagem assim desmente tudo o que o cartão
diz ao lado dela. A receita passou a exigir que cada coisa apareça **no
recipiente em que ela é mesmo guardada**: pote, bandeja, saco de amostra, placa
de Petri, vaso, prancha, caixa de monólito. E, com todas as letras: *ninguém
segura terra solta, pó solto, grão solto ou líquido na mão aberta*, nada flutua
e nada é segurado de um jeito que não sobreviveria ao segundo seguinte.

**Aluno da UFRA aparece de verde.** A segunda regra é de identidade: quando a
cena tem equipe, a camiseta é o verde da UFRA, o mesmo verde em todo mundo. Os
doze personagens do elenco de feira foram reescritos para isso. No elenco de
oficina **só os alunos** vestem o verde — professor, técnico de laboratório,
mestre de ofício e gente da comunidade não são a equipe, e vesti-los de uniforme
seria outra mentira pequena.

**A folha é a única marca permitida, e não pode ter letra.** A camiseta leva
*uma folhinha simples no peito*, do tamanho de uma palma, sem letra, sem
palavra, sem sigla e sem nada escrito em volta. Fora essa folha continua
proibido qualquer texto, placa, logomarca ou marca d'água em qualquer canto da
imagem. O motivo é o de sempre: gerador de imagem escreve errado, e **marca
falsa da UFRA é pior que marca nenhuma**. A marca de verdade entra onde dá para
garantir que é a de verdade — no cartão e na imagem de prévia (§6.6), que são
HTML nosso, não desenho de máquina.

#### A folha da UFRA, descrita forma por forma

O Celso mandou o arquivo oficial (`UFRA_Logo_oficial.svg`) e insistiu: a folha
da UFRA, na camisa. Foi avisado do limite e manteve a decisão, que é dele.

O limite é este: **o gerador não cola arquivo, ele desenha.** Então a única
saída é descrever o desenho com precisão suficiente para ele chegar perto. A
regra hoje diz, forma por forma: uma folha só, chapada, sem contorno, sem
nervura e sem círculo ou escudo em volta; esguia e inclinada, **pelo menos três
vezes mais alta que larga**, nunca gota bojuda nem oval gordo; ponta de cima
puxada num fio fino que vira para o lado como chama; corpo alargando para baixo
até um bico curto e arredondado; e **UM furo redondo** logo acima do bico, como
um olho. Nenhuma letra ao lado, embaixo ou em volta.

A primeira tentativa saiu **gota bojuda** — foi preciso acrescentar a proporção
e o "nunca uma gota" para a forma virar a folha. Vale guardar: com descrição de
forma, o gerador obedece ao que é **proibido** melhor do que ao que é pedido.

O que NÃO entrou: a palavra "Ufra" em mostarda ao lado da folha. Letra é onde o
gerador erra sempre, e "Ufro" escrito numa camiseta seria pior que folha
nenhuma. E a folha gerada **não é o vetor oficial**: a curva não fecha igual e
varia um pouco de capa para capa. Em tamanho de cartão não se nota; ao lado do
manual da marca, nota-se.

Existe um caminho para a marca EXATA, barato e já provado, caso um dia se
queira: colar o SVG oficial por cima da foto pronta, como camada no cartão e na
imagem de prévia (§6.6) — nunca gravado dentro do `.webp`, para poder mudar de
ideia sem refazer imagem nenhuma. Foram feitas duas amostras, uma com o logo da
UFRA em plaqueta branca (a plaqueta porque o verde e o mostarda somem em foto
clara, e recolorir marca oficial não se faz) e outra com a assinatura branca da
PROEX direto na foto.

### 6.2-d O classificador foi alargado, e ganhou mineração

No mesmo dia, 30 ações que apareciam com capa desenhada passaram a ter assunto,
e 3 trocaram para um assunto melhor — entre elas a "II Trilhas Amazônicas", que
foi o cartão sem imagem do print. Foram palavras que faltavam no classificador
(`src/historico/familias-capa.js`): *nematologia*, *Língua Brasileira de
Sinais*, *fécula*, *Earth Engine*, *suficiência*, *trilha*, *InterUFRA*,
*mexilhão*, *neoplasia*, *data science*, *orquídea*, *formiga*, *admissibilidade*,
*EBSCO*, *banco de trocas*, *Redeteca*, *Macunaíma*, *formação profissional*,
*sistemas produtivos*, entre outras. Nasceu também a família **mineração**
(`mineracao`), que o Carajás pedia havia tempo.

Duas cautelas que valem para a próxima vez:

- **Compare as 579 classificações antes e depois.** Foi assim que apareceu que
  `agronom` era ganancioso demais: ele levava "Semana do Calouro de Agronomia"
  e "Bodas de Prata de Formatura em Agronomia" para *agricultura geral*. Virou
  `agronomo`, e aí só mudou o que devia mudar.
- **Família nova sem capa é cartão que PERDE a foto.** A `mineracao` tirou uma
  ação de `eventos-academicos`, que tinha capa, e a jogou numa gaveta vazia.
  Gerar a capa da família nova faz parte do mesmo serviço, não é passo para
  depois.

Sobraram 11 ações sem assunto, e nenhuma delas é descuido: são sigla de grupo
(NEPOPUNI, GESAM, LAPECafé, ExpoISPA) ou título que não diz do que trata
("Ação única integrada").

### 6.3 O movimento da capa

A capa é uma imagem parada, mas **cresce devagar enquanto o cartão está na
tela** — de 1,02 a 1,15 em 16 segundos. O olho lê isso como vídeo. É o truque
do protetor de tela da Apple, e aqui ele resolve um problema de verdade.

**Vídeo foi descartado por peso, não por gosto.** Uma capa tem 130 KB; um clipe
de 6 a 8 segundos tem de 2 a 4 MB. Vinte e cinco cartões com vídeo levariam o
feed de 3 MB para quase 100 MB, e quem abre isso é gente no celular, muitas
vezes em rede de interior. (A API da OpenAI também não oferece vídeo para esta
conta — nenhum modelo, nenhuma linha na tabela de preços.) O movimento custa
**zero byte**, vale para as 579 capas e funciona também nas desenhadas.

Três cuidados, todos por um motivo:

- **Só o cartão visível se mexe.** Um `IntersectionObserver` põe a classe
  `.vendo` em quem ocupa metade da tela ou mais. 579 capas crescendo ao mesmo
  tempo torrariam bateria sem ninguém ver.
- **Quatro movimentos, sorteados pelo código da ação** (`movimentoDaCapa`):
  três crescem a partir de pontos diferentes do terço de cima, onde o assunto
  mora, e o quarto recua. Sempre o mesmo para a mesma ação. Dez cartões
  seguidos crescendo igual viram tique nervoso, não vida.
- **Quem pediu menos animação não ganha nenhuma.** Tudo vive dentro de
  `@media (prefers-reduced-motion: no-preference)`. Movimento na tela dá enjoo
  em parte das pessoas, e o sistema delas já avisa isso.

A escala de descanso é 1,04 e a animação começa em 1,02: a diferença é
pequena demais para virar solavanco quando o cartão entra ou sai de cena.

### 6.4 Honestidade na tela

Todo card com imagem de IA leva um selo gravado: **"imagem ilustrativa · IA"**.
Sem isso o feed vira notícia falsa sem querer — o Observatório vale pelo que tem
de fiel ao registro, e uma foto inventada ao lado de uma ação real destrói
exatamente isso. Foto real do SIGAA não leva selo. Capa desenhada leva "capa
desenhada".

---

### 6.5 O rosto de quem coordena

O círculo da esquerda, no pé do cartão, mostra o **rosto de quem coordena**.

**A régua.** Nome e rosto de quem exerce **função pública**; do resto da equipe,
só contagem. Estudante bolsista e membro de equipe **não** têm rosto no site,
ainda que o SIGAA sirva a foto deles do mesmo jeito. A PROEX autorizou o uso dos
retratos de perfil do SIGAA em **03/12/2026**; antes disso, só apareciam as 15
pessoas que haviam mandado foto (07/11/2026).

**Duas fontes, nesta ordem:**

1. **`site/observatorio/fotos-coordenacao.js`** — as fotos escolhidas e
   recortadas à mão que a PROEX mandou, e que as outras nove páginas usam. São
   melhores que a do cadastro, então ganham sempre.
2. **O retrato de perfil do SIGAA**, copiado pelo robô (campo `rosto` do
   `feed.json`). Cobre quem não está na lista acima.

Quem não tem nenhuma das duas fica com as **iniciais**, no mesmo círculo e do
mesmo tamanho — a ausência de foto não vira destaque involuntário.

#### Quem é "quem coordena"

A ficha traz a função de cada pessoa, e a comparação é **exata**:
`COORDENADOR(A)` é a coordenação, `COORDENADOR(A) ADJUNTO(A)` não é — e em 225
das 579 ações há os dois. Com mais de uma pessoa na função exata, desempata
quem for o(a) responsável declarado(a) no alto da página
(`src/agenda/retrato.js`).

#### Por que copiar, em vez de apontar para o SIGAA

O retrato que o SIGAA serve tem 500 x 625 e cerca de **700 KB** — para um
círculo de 32 pixels. E o SIGAA **não manda o navegador guardar nada em cache**:
cada cartão cobraria os 700 KB de novo do pacote de dados de quem está no
celular. Copiado e encolhido, fica em 83 x 104 e uns **20 KB**.

**O encolhedor é escrito à mão** (`src/agenda/foto-png.js`), sem biblioteca de
imagem. Todo retrato do SIGAA vem no mesmo formato — PNG de 8 bits, com
transparência, sem entrelaçamento — e isso o zlib que já vem no Node resolve em
11 ms; nenhuma dependência nova entrou no projeto por causa disto. Qualquer
formato diferente é **recusado em voz alta** — inclusive uma página de erro
disfarçada de imagem — e a pessoa fica nas iniciais.

**Nome do arquivo:** o número que o SIGAA dá à foto (`retratos/559720.png`). É
estável, então quem coordena dez ações é baixado uma vez só.

**Na publicação**, `retratos/*.png` é a única coisa fora dos `.json` que pode ser
gravada no repositório, e o molde é estreito de propósito: pasta fixa, nome só
de algarismos, extensão `.png`.

**Se a foto faltar**, o cartão cai nas iniciais em três camadas: o gerador só
escreve `rosto` se o arquivo já estiver no site; as iniciais ficam **debaixo** da
imagem; e, se mesmo assim ela não carregar, a página a retira e elas reaparecem.

**O que ninguém apaga.** Quando uma ação sai da agenda, o retrato de quem a
coordenou fica no site até alguém tirar à mão. `scripts/baixar-retratos.js` diz
quantos estão nessa situação a cada passada.

---

### 6.6 A prévia do compartilhamento (04/12/2026)

O botão **Compartilhar** manda o cartão, não a ficha do SIGAA — isso já estava
resolvido. Mas, colado no WhatsApp, o link chegava **sem foto e sem o nome da
ação**: só uma caixinha cinza com o endereço do site. O Celso mandou o print:
"aqui eu queria que aparecesse a imagem na pré-visualização de compartilhamento".

**Por que não aparecia.** Quem monta aquela caixinha não é o WhatsApp do celular
de quem recebe: é um robô do WhatsApp que vai no endereço e lê o ARQUIVO. E
`feed.html?acao=5845` é sempre o MESMO arquivo — o que muda é o pedaço depois
do "?", e esse pedaço só o navegador da pessoa enxerga, quando já é tarde. O
robô leu feed.html, achou o título do site inteiro e foi embora. Não é defeito
do nosso código: é o limite de um site sem servidor, como o GitHub Pages.

**A saída: um arquivo por ação.** `scripts/gerar-paginas-acao.js` escreve, para
cada uma das ações do feed, uma página mínima em `site/observatorio/a/<sid>.html`
com quatro coisas no cabeçalho — título da ação, uma linha de resumo (modalidade,
data, município, carga horária, prazo de inscrição), o endereço da imagem e o
endereço canônico. É isso que o robô lê. Gente nenhuma fica ali: a primeira
linha do corpo troca a página pelo cartão no feed, e quem estiver sem JavaScript
vê um link clicável em vez de uma tela morta. Robô não executa o desvio, então
ele fica com o cabeçalho, que é o que ele queria.

Dentro do feed **nada muda**: quem chega por `feed.html?acao=5845` continua
caindo no cartão certo. O que mudou foi o endereço que SAI pelo botão
Compartilhar, que agora é `a/5845.html`.

**A imagem da prévia é outro arquivo.** A capa não serve como está: ela é um
retrato em pé de 1024×1536 em `.webp`, e a prévia pede imagem deitada em
`.jpg`, que é o que todo aplicativo de mensagem sabe abrir. Então cada capa
ganha uma versão deitada de 800×420 em `site/observatorio/share/`, recortada na
faixa entre 20% e 55% da altura — que é exatamente onde a receita das capas
manda o assunto ficar —, com a **marca da PROEX** no pé e, quando a capa é de
IA, o mesmo selo "imagem ilustrativa · IA" que aparece no cartão. O selo
acompanha a imagem para fora de casa: quem recebe no WhatsApp precisa saber
disso tanto quanto quem abre o feed.

É **uma imagem por CAPA, não por ação**: as 579 ações dividem 130 capas, então
são 130 arquivos, cerca de 6,8 MB ao todo. Ação cujo cartão usa capa desenhada
recebe um fundo verde liso, sem selo — dizer "imagem ilustrativa · IA" num fundo
liso seria chamar de foto falsa uma coisa que nem foto é.

A montagem da imagem é feita pelo Chromium (Playwright), fotografando um molde
HTML — o mesmo caminho que o resto do projeto já usa para virar imagem, e sem
depender de mais uma biblioteca só para recortar um retângulo. O molde é gravado
DENTRO da pasta do site e aberto como arquivo: montá-lo pela memória deixava o
navegador sem endereço de origem, e ele recusava abrir as capas — saíam 129
retângulos verdes iguais, todos com 7 KB.

**Quando rodar:** depois de `indexar-capas.js` e antes de publicar. O script
apaga sozinho a página de ação que saiu do feed e a imagem que nenhuma ação usa
mais, para não ficar link no ar apontando para cartão que não existe.

---

## 7. Formato de celular

- **Um card por tela**, altura cheia, com `scroll-snap` travando um de cada vez.
- Deslizar com o dedo para cima e para baixo; seta do teclado no computador.
- A página fica **fora do sistema de escala do Observatório**
  (`escala-painel.js`), que foi feito para painel em tela grande.
- No computador não vira grade: abre uma **coluna centralizada com proporção de
  celular**, no máximo 430 px de largura, como player de reels.
- Imagem carregada só quando chega perto (`loading="lazy"`), e os cards são
  desenhados de doze em doze, senão o feed puxa megabytes à toa no 4G de quem
  está no campus.

---

## 8. As peças de software

| Peça | Arquivo | O que faz |
|---|---|---|
| Leitor do portal | `src/historico/agenda-publica.js` | Lê as três telas públicas. Funções puras + a ida à rede |
| Robô da agenda | `scripts/coletar-agenda.js` | A varredura: lista, catálogo, fichas, gravação |
| Despertador | `src/agenda/diaria.js` | 8h de Belém, todo dia, com recuperação de horário perdido |
| Passada completa | `src/agenda/passada.js` | Varre + publica, e deixa rastro no livro de atividades |
| Cálculo do feed | `site/observatorio/feed.js` | Funções puras: recebe ações, devolve as abas. Sem DOM |
| Tela | `site/observatorio/feed.html` | Só desenha |
| Gerador do dado | `scripts/gerar-feed.js` | Escreve `site/observatorio/feed.json` |
| Famílias de capa | `src/historico/familias-capa.js` | 112 famílias lidas do título |
| Índice de capas | `scripts/indexar-capas.js` | Varre a pasta de capas e escreve `capas/indice.json` |
| Receita das capas | `src/historico/prompt-capa.js` | O pedido: estilo, cena da família, dica do título e regras |
| Oficina das capas | `scripts/gerar-capas.js` | A fila por urgência, o teto por família e o banco |
| Páginas de ação | `scripts/gerar-paginas-acao.js` | Uma página e uma imagem deitada por ação, para a prévia do WhatsApp (§6.6) |
| Fotos à mão | `site/observatorio/fotos-coordenacao.js` | Nome → arquivo, as fotos que a PROEX mandou |
| Quem coordena | `src/agenda/retrato.js` | De quem é o rosto que vai ao ar |
| Encolhedor de PNG | `src/agenda/foto-png.js` | Abre, encolhe e fecha o retrato, sem biblioteca de imagem |
| Copiador de retratos | `scripts/baixar-retratos.js` | Copia do SIGAA o que falta em `retratos/` |

O molde é o que a casa já usa: cálculo puro num arquivo, testado em Node, e o
HTML só desenhando.

### 8.1 `feed.json`, arquivo próprio

O feed **não** entra no `dados.json`. Aquele arquivo já tem 2,3 MB e é carregado
pelas outras nove páginas.

`feed.json` tem **307 KB** para as 579 ações da agenda. O resumo e o espaço de
realização ficam de fora de propósito: o cartão de celular não tem linha para
eles, e os 579 resumos sozinhos dobravam o arquivo (de 307 KB para 921 KB). Eles
continuam na tabela, à espera de quem precise.

O arquivo carrega também o **dia de referência** (`hoje`), calculado no horário
de Belém. A página usa esse dia, e não o relógio de quem lê: para quem abrisse de
outro fuso, as abas mudariam de conteúdo sozinhas.

### 8.2 A tabela nova

`agenda_publica` (`sql/migration-014-agenda-publica.sql`), aplicada em
03/12/2026. Uma linha por ação, chaveada pelo `sigaa_id`, com o que o portal diz
e três carimbos que contam a vida dela: `visto_em` (apareceu numa lista),
`detalhe_em` (a ficha foi lida) e `saiu_do_ar_em` (o portal deixou de mostrar).

É tabela **privada**, como `acao_pessoa`: guarda a equipe com nome, inclusive de
estudantes. Do feed sai o nome de quem coordena e de quem é docente ou servidor;
do resto, só contagem.

Se esta tabela for apagada inteira, **nada do Observatório se perde**: ela se
refaz na próxima passada.

### 8.3 Quantas páginas por dia

O robô não baixa 579 fichas todo dia. Ele relê a ficha de quem:

- **nunca foi lido** — falta a ficha inteira;
- **está com inscrição aberta** — todo dia, porque as vagas restantes mudam;
- **está em cartaz e a ficha passou de uma semana**.

Quem já terminou não é relido: o que aconteceu não muda mais. A primeira passada
leu 574 fichas em cerca de nove minutos, a 0,4 s por página; as seguintes leem
algumas dezenas.

### 8.4 A ficha que abre ao toque

O cartão é um anúncio: diz o essencial e cabe numa tela. Quem quer saber mais
abre a **folha**, um painel que sobe por cima do cartão e fecha deixando a
pessoa onde estava. São duas fichas, no mesmo painel:

**A ficha da AÇÃO**, no botão *Detalhes* — que antes jogava a pessoa no SIGAA e
fazia perder o lugar. Traz modalidade, campus, município, área temática,
quando, carga horária, equipe, situação, público-alvo declarado, ODS e o resumo
que o SIGAA guarda. Onde houve lista de participantes, traz também as
participações registradas e quantas foram de público externo — medição, não
estimativa. Onde não houve, diz *sem lista de participantes* com todas as
letras, em vez de mostrar um zero que pareceria resultado.

**A ficha de QUEM COORDENA**, no retrato ou no nome. Traz a pessoa, o vínculo,
quantas ações já coordenou, em que período, em que campus e de que tipo, mais a
lista do que coordenou — e cada linha da lista abre a ficha daquela ação, com
uma seta para voltar. Esta ficha existe **só para a coordenação**: membro de
equipe e estudante continuam em contagem, nunca em nome, que é a régua do site
inteiro (ver §6.5).

De onde vem: **`site/observatorio/feed-detalhes.json`**, escrito por
`scripts/gerar-feed-detalhes.js`. É uma cópia magra de `dados.json` — as 2.996
ações do acervo e as 452 pessoas que as coordenam, só com os campos que a folha
mostra e com as chaves curtas. Não há número novo nenhum aqui: tudo sai do
acervo já conferido. O script não fala com o SIGAA nem com o banco, então pode
rodar quantas vezes quiser.

**Por que um arquivo separado, e não `dados.json`.** O acervo tem 2,3 MB. Baixar
aquilo no telefone, no 4G, só para o caso de alguém tocar em *Detalhes*, seria
cobrar o preço de todo mundo pelo uso de poucos. A ficha tem 194 KB pela rede e
**só é baixada quando a primeira folha abre**; os resumos vêm depois, um arquivo
por ano, pelo mesmo motivo.

**O que a folha mostra quando o acervo ainda não sabe.** 419 das 579 ações da
agenda já têm código e cruzam com o acervo; as outras 160 são cadastros novos
que ainda não ganharam número. Para essas a folha ainda abre — com o que o
portal público anuncia — e diz em uma linha que aquela ação ainda não passou
pela coleta detalhada. O mesmo vale para a pessoa: 172 das 217 coordenações da
agenda têm histórico no acervo; as demais veem o cartão de identificação e a
explicação, não um painel vazio.

### 8.5 A equipe, ao toque no maço de círculos

Os círculos ao pé do cartão eram só enfeite: diziam quantos, não quem. Agora
abrem a **lista nominal da equipe** daquela ação — nome, categoria e função,
agrupados em docentes, estudantes, técnicos e participação externa. O primeiro
círculo, o de quem coordena, continua abrindo a ficha da pessoa (§8.4).

**O que mudou na régua.** Até 03/12/2026 o feed mostrava a equipe só em
contagem, e as iniciais apenas de quem exerce função pública; a lista nominal
vivia atrás do login da área restrita. Em **04/12/2026** o Celso informou que a
PROEX autoriza mostrar as pessoas da equipe, e a lista passou a sair com nome
no site aberto. Se a autorização mudar, a volta é simples: tirar
`gerar-feed-equipes.js` da fila de publicação e apagar
`site/observatorio/feed-equipes.json` — sem o arquivo, o cartão volta sozinho a
mostrar só a contagem.

**Como a folha abre (ajustado em 04/12/2026).** No alto dela fica a **capa da
ação**, a mesma do cartão — antes havia ali um círculo com o número da equipe,
que repetia o que a linha de baixo já diz por extenso ("13 pessoas na equipe").
E a lista começa por **quem coordena**, com o rosto um pouco maior que o dos
demais: numa equipe de treze pessoas, todas as linhas do mesmo tamanho não
dizem quem responde pela ação. "Coordenador(a) adjunto(a)" vem logo atrás, e
não empata com a coordenação — adjunto não é coordenação. Em **54 das 579**
ações quem coordena é técnico(a) e não docente; por isso é o GRUPO de quem
coordena que sobe para o alto, senão a folha abriria por docentes que só
integram a equipe.

**De onde vem:** `scripts/gerar-feed-equipes.js` lê `agenda_publica.equipe`, a
mesma tabela que alimenta o feed, onde o robô já guarda a lista que o SIGAA
mostra na tela de membros. São **10.403 pessoas nas 579 ações** (1.509
docentes, 7.914 estudantes, 294 técnicos, 686 externos), 427 KB, e o arquivo
**só é baixado quando a primeira lista abre**.

**O rosto.** A tabela guarda também o endereço do retrato de cada pessoa no
SIGAA — 5.904 das 10.403 linhas têm um, 2.621 retratos distintos. Mas o site só
mostra o rosto que **já foi copiado para cá**, e hoje `baixar-retratos.js`
copia apenas os de quem coordena: 972 das linhas saem com foto, o resto com as
iniciais. Copiar os 2.621 é uma rodada do robô à parte e cerca de 8 MB a mais
no repositório.

---

## 9. Testes

- `tests/feed.test.js` — a separação das três abas, a ordenação de cada uma, o
  selo de tempo, a escolha de capa e os rótulos de data.
- `tests/agenda-publica.test.js` — leitura das três telas a partir de HTML
  gravado em `tests/amostras/`, sem rede. Inclui a prova de que **nenhum e-mail
  e nenhum telefone atravessam o leitor**.
- `tests/coletar-agenda.test.js` — de quem vale reler a ficha, que anos procurar,
  e a regra de que **vazio nunca sobrescreve dado bom**.
- `tests/agenda-diaria.test.js` — a hora de Belém, o horário perdido, e a passada
  que explode sem derrubar o serviço.
- `tests/retrato.test.js` — que adjunto(a) **não** é a coordenação, e que o rosto
  publicado nunca é o de quem está ao lado na lista.
- `tests/foto-png.test.js` — os cinco filtros de linha do PNG, a média do
  quadrado ao encolher, e a recusa em voz alta de formato que não seja o do
  SIGAA.
- `tests/prompt-capa.test.js` — que **toda família tem cena escrita** (família
  nova sem cena derruba o teste), que nenhuma cena pede marca, letra ou nome, e
  que as regras continuam dizendo que as pessoas são inventadas e que ninguém
  posa para a câmera.
- `tests/gerar-capas.test.js` — a oficina sem rede e sem gastar: a ordem da fila
  (aberta, em cartaz, passada), o teto por família, o título que nunca é
  refeito, a chave que só viaja no cabeçalho e a imagem que falha sem derrubar
  a fila.
- Rodar **por arquivo**, nunca `node --test` com pasta.

---

## 10. Como roda, todo dia

1. **8h da manhã de Belém.** O despertador dentro do próprio serviço do Railway
   acorda. Se o serviço tiver subido depois das 8h e a agenda não tiver sido
   varrida hoje, ele roda assim que sobe, em vez de esperar amanhã.
2. **Varredura.** Lista de inscrições abertas → catálogo do ano → fichas de quem
   precisa → grava.
3. **Publicação.** A mesma publicação automática que já existe: roda os
   geradores (o copiador de retratos e o do feed entraram na fila deles, nessa
   ordem), compara com o que está no repositório e grava **um commit só com o
   que mudou**. Se nada mudou, não publica nada. Quem coordena uma ação nova
   ganha o retrato sozinho, na passada do dia seguinte.
4. **Rastro.** Varredura e publicação ficam no livro de atividades da área
   restrita, em nome do servidor.

`AGENDA_DIARIA=0` desliga o despertador — serve para rodar o servidor na máquina
de quem programa sem sair varrendo o SIGAA.

---

## 11. Riscos conhecidos

- **O portal público pode mudar de forma.** É HTML do SIGAA, sem contrato. O robô
  falha alto: se a varredura não devolver ação nenhuma, ele **não grava nada** e
  levanta erro, em vez de esvaziar a tabela em silêncio. E só marca "saiu do ar"
  quando a passada foi completa — sem `--limite` e sem erro no catálogo.
- **Ação sem número definitivo** (código provisório `EVxxx-2026`) não identifica
  nada. No feed isso não atrapalha: a identidade é o `sigaa_id`.
- **Modelo de imagem.** Confirmar modelo e preço antes de escrever a oficina de
  imagens, que ainda não existe.
- **O servidor de arquivos do SIGAA não entrega as fotos das ações.** 167 ações
  da agenda têm linha de foto cadastrada e nenhuma imagem abre — nem na própria
  página pública do SIGAA. Isso é assunto para a STIC: tem gente que subiu foto
  da sua ação e o sistema perdeu. Enquanto não voltar, foto real está fora do
  feed. **Vale a visita à STIC**, porque foto de verdade é melhor do que
  qualquer imagem gerada.
