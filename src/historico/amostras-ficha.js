// Guarda amostras do texto que o leitor da ficha recebe (parsear-impressao.js).
//
// POR QUE: os testes do leitor usam textos escritos à mão, imitando o SIGAA.
// Eles travam as regras contra regressão, mas não provam que a TELA do SIGAA
// continua igual — se ela mudar, todos passam e a coleta vem vazia. Com
// amostras de verdade guardadas durante uma coleta, dá para conferir isso.
//
// COMO USAR: definir AMOSTRAS_FICHA_DIR apontando para uma pasta dentro de
// data-privado e rodar uma coleta pequena. Ao fim, a pasta terá alguns
// arquivos `<CÓDIGO>.txt`. Sem a variável, nada é gravado.
//
// CUIDADO: o texto sai como o leitor o recebe, com nome de coordenação,
// e-mail e resumo — gente de verdade. Por isso só grava dentro de
// data-privado (que não vai para o git) e para num punhado de arquivos. A
// anonimização é feita depois, à mão, ao transformar a amostra em teste.

const fs = require('fs');
const path = require('path');

// Um punhado basta: o que se quer é o FORMATO da tela, não a base.
const LIMITE_PADRAO = Number(process.env.AMOSTRAS_FICHA_LIMITE) || 12;

// Só o que o SIGAA usa em código de ação: letras, números e hífen.
const CODIGO_OK = /^[A-Za-z]{2,}[A-Za-z0-9]*-?\d{0,4}$/;

// O ÍNDICE (11/12/2026). A validação por amostra compara o que foi publicado
// com a página do SIGAA — e o SIGAA muda: uma ação "em execução" hoje está
// "concluída" amanhã. Para a comparação valer, é preciso saber QUANDO cada
// página foi guardada. Com `indice` ligado, cada gravação acrescenta uma linha
// a `_indice.jsonl` (código e hora). É opcional porque quem só quer o formato
// da tela, para virar teste, não precisa dele.
function guardarAmostra(codigo, texto, {
  destino = process.env.AMOSTRAS_FICHA_DIR,
  limite = Number(process.env.AMOSTRAS_FICHA_LIMITE) || LIMITE_PADRAO,
  indice = process.env.AMOSTRAS_FICHA_INDICE === '1',
  agora = () => new Date(),
} = {}) {
  if (!destino) return { gravou: false, motivo: 'desligado' };

  const cod = String(codigo ?? '').trim();
  if (!cod || !CODIGO_OK.test(cod)) return { gravou: false, motivo: 'codigo-invalido' };

  // A pasta precisa estar dentro de data-privado: é o que o .gitignore
  // protege. path.resolve normaliza os separadores do sistema, e path.sep
  // evita depender de como a barra invertida do Windows escapa.
  const pastas = path.resolve(destino).split(path.sep);
  if (!pastas.includes('data-privado')) return { gravou: false, motivo: 'fora-de-data-privado' };

  try {
    const jaTem = fs.readdirSync(destino).filter((n) => n.endsWith('.txt'));
    if (jaTem.includes(`${cod}.txt`)) return { gravou: false, motivo: 'ja-tem' };
    if (jaTem.length >= limite) return { gravou: false, motivo: 'limite' };
    fs.writeFileSync(path.join(destino, `${cod}.txt`), String(texto ?? ''), 'utf8');
    if (indice) {
      fs.appendFileSync(path.join(destino, '_indice.jsonl'), JSON.stringify({ codigo: cod, capturadoEm: agora().toISOString() }) + '\n', 'utf8');
    }
    return { gravou: true, motivo: null };
  } catch (err) {
    // Guardar amostra é conveniência: nunca derruba uma coleta.
    return { gravou: false, motivo: 'erro', erro: err.message };
  }
}

module.exports = { guardarAmostra, LIMITE_PADRAO };
