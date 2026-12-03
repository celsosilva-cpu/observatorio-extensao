# Prompts das capas do feed, por área temática

Para gerar fora do Observatório (ChatGPT, Gemini, Midjourney, o que for) e
depois jogar os arquivos na pasta de capas.

---

## Como usar

1. Gere **2 ou 3 variações por área**, para o feed não repetir a mesma foto a
   cada rolagem.
2. Formato **vertical, 1024 × 1536**.
3. Salve como **WebP** (ou JPEG, que eu converto), com no máximo ~150 KB.
4. Nome do arquivo: `<area>-1.webp`, `<area>-2.webp`, …
5. Pasta: `site/observatorio/capas/`

As dez áreas e seus nomes de arquivo:

| Área temática no SIGAA | Nome do arquivo |
|---|---|
| COMUNICAÇÃO | `comunicacao-N.webp` |
| CULTURA | `cultura-N.webp` |
| DANÇA | `danca-N.webp` |
| DIREITOS HUMANOS E JUSTIÇA | `direitos-humanos-N.webp` |
| EDUCAÇÃO | `educacao-N.webp` |
| MEIO AMBIENTE | `meio-ambiente-N.webp` |
| MÚSICA E LITERATURA | `musica-literatura-N.webp` |
| SAÚDE | `saude-N.webp` |
| TECNOLOGIA E PRODUÇÃO | `tecnologia-producao-N.webp` |
| TRABALHO | `trabalho-N.webp` |

> **Oito são oficiais, duas são da casa.** O FORPROEX define oito áreas
> temáticas. `DANÇA` e `MÚSICA E LITERATURA` existem só no SIGAA da UFRA, como
> desdobramento de Cultura. Se um dia forem unificadas, as capas de Cultura
> servem para as três.

---

## Base comum — cole no começo de todos

> Fotografia documental, horizontal de cima para baixo em formato vertical
> 2:3. Universidade pública brasileira na Amazônia, clima quente e úmido, luz
> natural difusa de dia nublado ou sol de fim de tarde. Cores naturais, sem
> filtro, sem saturação exagerada. Profundidade de campo rasa.
> Pessoas aparecem de costas, de lado, à distância ou desfocadas — **nenhum
> rosto reconhecível, nenhum primeiro plano de indivíduo**. Diversidade de
> idade e de cor de pele, roupas simples e cotidianas de região tropical.
> **Sem logotipos, sem marcas, sem bandeiras, sem nenhum texto legível na
> imagem.** Nada de aparência de banco de imagens corporativo, nada de sorriso
> posado. Deixe o terço inferior da imagem mais escuro e sem elemento
> importante, porque vai entrar texto por cima.

---

## As dez cenas

**COMUNICAÇÃO**
> Estúdio improvisado de rádio comunitária montado numa sala simples: microfone
> com espuma, mesa de som pequena, fones pendurados, cabos, cartazes em branco
> na parede. Ao fundo, janela com vegetação tropical. Uma pessoa de costas
> ajustando o equipamento.

**CULTURA**
> Roda de cultura popular num pátio de terra batida à beira de um galpão:
> tambores artesanais apoiados no chão, bancos de madeira em círculo,
> bandeirinhas de papel desbotadas pelo sol, mangueira grande dando sombra.
> Movimento de gente ao longe, desfocada.

**DANÇA**
> Ensaio de dança num galpão amplo de piso de cimento queimado, portões
> abertos para a mata. Corpos em movimento registrados com leve borrão de
> movimento, saias rodadas, pés descalços, poeira suspensa na luz que entra
> pela porta. Caixa de som velha num canto.

**DIREITOS HUMANOS E JUSTIÇA**
> Assembleia comunitária num salão simples de piso frio: cadeiras de plástico
> em semicírculo, mesa com jarra de água, ventilador de parede, cartazes de
> papel pardo em branco. Mãos levantadas vistas de longe, a maioria das pessoas
> de costas para a câmera.

**EDUCAÇÃO**
> Sala de aula de escola pública em cidade pequena da Amazônia: carteiras de
> madeira, quadro verde apagado, livros abertos, cadernos e lápis sobre as
> mesas, ventilador de teto, janelas basculantes com vista para árvores. Alunos
> vistos de costas.

**MEIO AMBIENTE**
> Trabalho de campo em área de floresta e roçado: perfil de solo aberto numa
> trincheira mostrando camadas de terra vermelha e escura, trado e pá fincados,
> amostras em sacos plásticos e tubos, mudas em bandejas. Mata densa ao fundo,
> chão úmido, luz filtrada pelas copas.

**MÚSICA E LITERATURA**
> Sarau numa biblioteca pequena ou varanda: estante de madeira com livros
> gastos, violão encostado numa cadeira, caderno aberto com páginas escritas à
> mão mas ilegíveis, copos sobre a mesa, luz amarelada de fim de tarde. Plateia
> pequena, toda de costas.

**SAÚDE**
> Atendimento de saúde em posto comunitário improvisado: mesa com aparelho de
> pressão, balança antiga, caixa de material, cadeiras de plástico na fila,
> ventilador. Paredes claras e descascadas, corredor com porta aberta para o
> sol. Pessoas de costas ou desfocadas.

**TECNOLOGIA E PRODUÇÃO**
> Oficina ou laboratório de pequeno porte: bancada com ferramentas, placa de
> circuito, multímetro, peças metálicas, caixas plásticas organizadoras,
> impressora 3D barata num canto. Luz fria de lâmpada fluorescente misturada
> com a luz da janela. Mãos trabalhando, sem rosto no quadro.

**TRABALHO**
> Feira de agricultura familiar de manhã cedo: barracas de lona azul, caixas de
> frutas e raízes amazônicas, balança de prato, cadernos de anotação, sacolas.
> Chão molhado de chuva recente, pessoas carregando caixas, todas vistas de
> longe ou de costas.

---

## Depois que os arquivos estiverem na pasta

A capa entra no feed pela regra de preferência já escrita em
`feed-explore-extensao.md` (§6.1): **foto real da ação** vence, depois **a capa
da área**, e por último a **capa desenhada por código**, que continua existindo
como rede de proteção para ação sem área temática registrada.

A escolha de qual variação da área usar é feita a partir do código da ação, de
forma estável: a mesma ação mostra sempre a mesma capa.

**Toda capa de área leva o selo "imagem ilustrativa"** — ela representa o tema,
não registra aquela ação.
