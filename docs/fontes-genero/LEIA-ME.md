# Fonte: prenomes do Censo 2010 (IBGE)

`prenomes-censo-2010.csv.gz` — 103.303 prenomes com o **sexo dominante** e a
**dominância** (0 a 1). É o insumo de `src/historico/genero-prenome.js`.

## Procedência

- **Origem primária:** Censo Demográfico 2010, IBGE — frequência de cada
  prenome por sexo.
- **Via:** conjunto `genero-nomes` do Brasil.IO (arquivo `nomes.csv`,
  `data.brasil.io/dataset/genero-nomes/nomes.csv.gz`), baixado em 11/11/2026.
  O arquivo de origem data de 2019 e tem 100.787 linhas e 9 colunas.
- **Redução aplicada:** das 9 colunas sobraram três — `prenome,sexo,dominancia`.
  As grafias alternativas que o Censo agrupa (ALYNE, ALINNE, ALINE…) viraram
  **entradas próprias** apontando para as mesmas frequências. É essa expansão
  que leva as 100.787 linhas a 103.303 e a cobertura sobre nomes reais da UFRA
  de ~80% para ~96%.
- Entradas com símbolos fora de A–Z foram descartadas.

## Por que esta fonte, e não outra

O IBGE é a única fonte de abrangência nacional para prenome × sexo, e é pública.
Consultar a API do IBGE nome a nome foi descartado por dois motivos: enviaria
nomes de servidores e discentes da UFRA para um serviço externo, e exigiria
dezenas de milhares de requisições. O arquivo resolve as duas coisas — o
cruzamento acontece inteiramente na máquina.

## Calibragem — o que este dicionário acerta

Medido contra os **1.060 servidores** da base do RH (`data-privado/`), que têm
nome **e** sexo declarado, portanto gabarito independente:

| régua | cobre | acerta | direção do erro |
|---|---|---|---|
| "termina em A é mulher" | 100% | 83,3% | **175 mulheres** viradas homens · 2 homens virados mulheres |
| este dicionário, sem piso | 95,6% | 99,0% | 5 e 5 |
| **este dicionário, piso 0,90** | **92,8%** | **99,7%** | 1 e 2 |

O piso de 0,90 é o padrão do módulo: custa 2,8 pontos de cobertura e derruba o
erro a um terço, com os dois lados equilibrados. A regra popular não é apenas
menos precisa — ela é **enviesada contra mulheres**, o que num indicador de
equidade é pior do que não medir.

**Ressalva do gabarito:** os 1.060 são servidores, adultos de gerações mais
velhas. Discentes têm nomes de outras safras; na prática a cobertura observada
entre eles ficou em torno de 95%, mas quem usa o módulo deve publicar a taxa de
não classificados ao lado do resultado, sempre.

## O complemento local — `prenomes-ufra.csv`

787 prenomes conferidos a olho por Celso Cardoso Silva — 676 em 11/11/2026 e
mais 111 em 12/11/2026 — varrendo TODOS os prenomes que apareciam na equipe das
ações e que o Censo não resolvia, dos 102 registros de LAÍS até os que apareciam
uma única vez. Não é inferência: é reconhecimento de quem conhece as pessoas.

A 5ª leva (12/11/2026) veio DEPOIS da recoleta que fez o robô ler o nome do
membro externo na "Visualização da Ação": 450 nomes novos entraram só na base de
2025 e trouxeram grafias que o Censo nunca tinha visto. Quatro deles chegaram
GRUDADOS — nome e sobrenome sem espaço, como o SIGAA entregou.

O arquivo tem **precedência** sobre o Censo, e 17 entradas o **corrigem**:

| o Censo diz | na verdade |
|---|---|
| LAÍS, LAYS, ARIELLEN, ARIELY, ARIELI, ADILA, JADE, JADY, JHADE — masculinos | femininos |
| NILMAR, ELIABE, RAYNNER, AQUILA, WILLEN — femininos | masculinos |
| ALAIS, RAENA, WELLIA, NICOLAY — masculinos | femininos |
| CLEO, EVE — masculinos | femininos |
| JOELMA, SUZA, LOAMY — masculinos | femininos |

São nomes comuns aqui em que o agrupamento nacional de grafias do IBGE leva à
conclusão errada. É por isso que o arquivo local ganha do Censo, e não o
contrário. Coberto por teste em `tests/genero-prenome.test.js`.

**Por que nomes comuns caem no "não resolvido":** JOELMA é o caso didático. O
Censo a registra como **masculina com 59% de dominância** — não porque haja
homens chamados Joelma, mas porque a expansão de grafias alternativas a põe num
grupo de raiz masculina e ela herda as frequências do grupo. SUZA (M 51%), WANE
(M 57%), ELI (M 60%) e SALIM (M 51%) têm o mesmo problema. O piso de 0,90 segura
o erro — o módulo se RECUSA a responder em vez de chutar — e o complemento local
desempata. Ou seja: boa parte dos "não resolvidos" não é nome raro, é nome em
que a fonte nacional está num cara-ou-coroa.

Efeito acumulado no cartão de eventos de 2025: os registros sem sexo por falta
de resposta do dicionário caíram de 420 para ZERO em 11/11; a recoleta de 12/11
recuperou 450 nomes que o SIGAA entregava em branco (de 457 sem nome para 7) e
trouxe 36 prenomes novos, resolvidos nesta 5ª leva. Em toda a base restam 34
prenomes que não arrisco — inclusive ALCI, pendente desde a primeira rodada — e
cinco registros cujo prenome vem literalmente vazio.

## O limite que mais importa aqui: nomes indígenas

O dicionário é **estruturalmente cego para nomes indígenas**. A base de prenomes
do IBGE é dominada por nomes de origem portuguesa, e nomes Kayapó, Tembé,
Munduruku ou Wai Wai não têm frequência nacional suficiente para aparecer nela.

O caso que revelou isso: KARANGRE XIKRIN, membro externo de uma ação de 2025.
Xikrin é o povo indígena do Catetê, no sudeste do Pará. O prenome não existe no
Censo e o sobrenome não ajuda — e nenhuma rodada de conferência a mais resolve
isso, porque não é falta de cobertura, é limite do método.

Numa universidade amazônica isso não é detalhe de um registro. A conduta certa é
a que o módulo já tem: mostrar **"não resolvido"** na tela em vez de forçar uma
resposta, e publicar a taxa de não classificados ao lado do resultado.

## O que isto NÃO é

Sexo **associado ao prenome**, não gênero da pessoa. Pessoas trans são erro por
construção; prenome ambíguo ou fora do Censo vira "não classificado" e nunca é
redistribuído. No Observatório o dado aparece sempre rotulado como estimativa,
separado do que vem do registro funcional da UFRA, que é declarado.

## Como refazer

```bash
curl -sL -o nomes.csv.gz https://data.brasil.io/dataset/genero-nomes/nomes.csv.gz
gunzip nomes.csv.gz
# reduzir para prenome,sexo,dominancia e regravar como .csv.gz
```

A redução está descrita acima; o formato final é `prenome,sexo,dominancia` com
cabeçalho, ordenado por prenome.
