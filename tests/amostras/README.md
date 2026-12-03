# Amostras: telas gravadas, para testar sem rede

Páginas que o SIGAA serviu em **03/12/2026**, guardadas como estão para que os
testes dos leitores rodem offline e continuem valendo quando o SIGAA estiver
fora do ar.

| Arquivo | Tela |
|---|---|
| `agenda-lista.html` | Lista pública de inscrições abertas |
| `agenda-detalhe.html` | Ficha pública de uma ação (id 5831) |
| `agenda-busca.html` | Consulta pública por tipo e ano (CURSO, 2026) |

## O que foi trocado nelas

Este repositório é **público**. A ficha da ação mostra, no SIGAA, o **e-mail e o
telefone celular de quem a coordena**. Esses dois valores foram substituídos por
valores falsos antes de o arquivo entrar aqui:

- e-mail → `ninguem@exemplo.invalido`
- celular → `(91) 90000-0000`

O telefone `(91) 3210-5208` continua: é o número institucional que o SIGAA
imprime no rodapé de todas as páginas, não o de uma pessoa.

Trocar por valores falsos — e não apagar — é de propósito: o teste
*"o detalhe NÃO carrega contato de ninguém"* (em `tests/agenda-publica.test.js`)
precisa que os campos existam na tela para provar que o leitor **não os lê**.
Apagá-los faria o teste passar por não haver o que achar.

Nomes de equipe e de coordenação foram mantidos: são de quem exerce função
pública numa ação de extensão registrada, e já aparecem nas páginas abertas do
Observatório.
