// Encolhe o retrato que o SIGAA serve, sem biblioteca de imagem.
//
// POR QUE ISTO EXISTE
// O SIGAA guarda o retrato de cada pessoa da equipe em 500x625 e cerca de
// 700 KB — para um círculo de 26 pixels no cartão do feed. Apontar a página
// direto para lá custaria 700 KB do pacote de dados de quem está no celular,
// a cada cartão, porque o SIGAA não manda o navegador guardar nada em cache.
// Então o retrato é copiado uma vez, encolhido para uns 10 KB, e é essa cópia
// pequena que o site serve.
//
// POR QUE ESCRITO À MÃO
// Encolher imagem normalmente pede uma biblioteca (sharp e parentes): 15 MB de
// código de máquina para um recorte redondo. Como TODO retrato do SIGAA vem no
// mesmo formato — PNG de 8 bits por cor, com transparência, sem entrelaçamento —
// dá para fazer isso com o zlib que já vem no Node. Qualquer formato diferente
// deste é RECUSADO em voz alta, em vez de virar uma imagem errada: quem chamar
// trata o erro e fica nas iniciais.
//
// COMO FUNCIONA, em três passos
//   1. ABRIR    o PNG é uma fila de "pedaços"; interessam o IHDR (o tamanho e o
//               formato) e os IDAT (os pixels, comprimidos). Descomprimido,
//               cada linha vem com um byte dizendo como ela foi codificada em
//               relação à linha de cima — desfazer isso é o filtro.
//   2. ENCOLHER a média de cada quadradinho de N por N pixels vira um pixel.
//               Média, e não "pega um de cada N", porque média não serrilha.
//   3. FECHAR   escrever de volta um PNG, agora sem transparência (retrato não
//               usa) e sem filtro, deixando a compressão para o zlib.
//
// As contas daqui não leem arquivo nem rede: entra um Buffer, sai um Buffer.

const zlib = require('zlib');

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CINZA = 0;        // tipos de cor do PNG
const RGB = 2;
const RGBA = 6;
const CINZA_ALFA = 4;
const CANAIS = { [CINZA]: 1, [RGB]: 3, [CINZA_ALFA]: 2, [RGBA]: 4 };

// ── CRC-32, que todo pedaço de PNG carrega no fim ──────────────────────────
const TABELA_CRC = (() => {
  const t = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c;
  }
  return t;
})();

function crc32(buffer) {
  let c = -1;
  for (let i = 0; i < buffer.length; i++) c = TABELA_CRC[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

// ── 1. ABRIR ───────────────────────────────────────────────────────────────
function pedacos(buffer) {
  if (buffer.length < 8 || !buffer.slice(0, 8).equals(ASSINATURA)) {
    throw new Error('não é um PNG (a assinatura do arquivo não bate)');
  }
  const lista = [];
  let p = 8;
  while (p + 8 <= buffer.length) {
    const tamanho = buffer.readUInt32BE(p);
    const tipo = buffer.slice(p + 4, p + 8).toString('latin1');
    const dados = buffer.slice(p + 8, p + 8 + tamanho);
    if (p + 12 + tamanho > buffer.length) throw new Error(`o pedaço ${tipo} está cortado`);
    lista.push({ tipo, dados });
    p += 12 + tamanho;
    if (tipo === 'IEND') break;
  }
  return lista;
}

// Desfaz o filtro de uma linha. São os cinco tipos do PNG; "anterior" é a linha
// de cima já desfeita, e "passo" é quantos bytes tem um pixel.
function desfiltrar(tipo, linha, anterior, passo) {
  const n = linha.length;
  switch (tipo) {
    case 0: break;                                              // nada a desfazer
    case 1: for (let i = passo; i < n; i++) linha[i] = (linha[i] + linha[i - passo]) & 0xff; break;
    case 2: for (let i = 0; i < n; i++) linha[i] = (linha[i] + anterior[i]) & 0xff; break;
    case 3: for (let i = 0; i < n; i++) {
      const a = i >= passo ? linha[i - passo] : 0;
      linha[i] = (linha[i] + ((a + anterior[i]) >> 1)) & 0xff;
    } break;
    case 4: for (let i = 0; i < n; i++) {                       // Paeth
      const a = i >= passo ? linha[i - passo] : 0;
      const b = anterior[i];
      const c = i >= passo ? anterior[i - passo] : 0;
      const palpite = a + b - c;
      const da = Math.abs(palpite - a), db = Math.abs(palpite - b), dc = Math.abs(palpite - c);
      linha[i] = (linha[i] + (da <= db && da <= dc ? a : db <= dc ? b : c)) & 0xff;
    } break;
    default: throw new Error(`filtro de linha desconhecido: ${tipo}`);
  }
  return linha;
}

// Abre o PNG e devolve os pixels crus, sempre em quatro canais (RGBA).
function abrir(buffer) {
  const lista = pedacos(buffer);
  const ihdr = lista.find((c) => c.tipo === 'IHDR');
  if (!ihdr || ihdr.dados.length < 13) throw new Error('PNG sem cabeçalho IHDR');

  const largura = ihdr.dados.readUInt32BE(0);
  const altura = ihdr.dados.readUInt32BE(4);
  const bits = ihdr.dados[8];
  const cor = ihdr.dados[9];
  const entrelacado = ihdr.dados[12];

  if (!largura || !altura) throw new Error('PNG de tamanho zero');
  if (bits !== 8) throw new Error(`só sei ler 8 bits por cor, e este tem ${bits}`);
  if (!CANAIS[cor]) throw new Error(`formato de cor ${cor} (com paleta, provavelmente) não é lido aqui`);
  if (entrelacado) throw new Error('PNG entrelaçado não é lido aqui');

  const canais = CANAIS[cor];
  const bytesDeLinha = largura * canais;
  const comprimido = Buffer.concat(lista.filter((c) => c.tipo === 'IDAT').map((c) => c.dados));
  if (!comprimido.length) throw new Error('PNG sem pedaços de imagem (IDAT)');
  const cru = zlib.inflateSync(comprimido);
  if (cru.length < altura * (bytesDeLinha + 1)) {
    throw new Error(`faltam pixels: esperava ${altura * (bytesDeLinha + 1)} bytes e vieram ${cru.length}`);
  }

  const pixels = Buffer.alloc(largura * altura * 4);
  let anterior = Buffer.alloc(bytesDeLinha);
  for (let y = 0; y < altura; y++) {
    const inicio = y * (bytesDeLinha + 1);
    const linha = Buffer.from(cru.slice(inicio + 1, inicio + 1 + bytesDeLinha));
    desfiltrar(cru[inicio], linha, anterior, canais);
    for (let x = 0; x < largura; x++) {
      const de = x * canais;
      const para = (y * largura + x) * 4;
      if (cor === RGB || cor === RGBA) {
        pixels[para] = linha[de]; pixels[para + 1] = linha[de + 1]; pixels[para + 2] = linha[de + 2];
      } else {
        pixels[para] = pixels[para + 1] = pixels[para + 2] = linha[de];
      }
      pixels[para + 3] = cor === RGBA ? linha[de + 3] : cor === CINZA_ALFA ? linha[de + 1] : 255;
    }
    anterior = linha;
  }
  return { largura, altura, pixels };
}

// ── 2. ENCOLHER ────────────────────────────────────────────────────────────
// Cada pixel novo é a média de um quadrado de "fator" por "fator" do original.
// Onde há transparência, o pixel transparente não entra na média (senão a borda
// de um retrato recortado puxaria a cor para o preto).
function encolherPixels({ largura, altura, pixels }, fator) {
  if (!Number.isInteger(fator) || fator < 1) throw new Error('o fator tem que ser inteiro e pelo menos 1');
  const nova = Math.max(1, Math.floor(largura / fator));
  const novaAltura = Math.max(1, Math.floor(altura / fator));
  const saida = Buffer.alloc(nova * novaAltura * 3);

  for (let y = 0; y < novaAltura; y++) {
    for (let x = 0; x < nova; x++) {
      let r = 0, g = 0, b = 0, peso = 0;
      for (let dy = 0; dy < fator; dy++) {
        const oy = y * fator + dy;
        if (oy >= altura) break;
        for (let dx = 0; dx < fator; dx++) {
          const ox = x * fator + dx;
          if (ox >= largura) break;
          const i = (oy * largura + ox) * 4;
          const a = pixels[i + 3];
          if (!a) continue;
          r += pixels[i] * a; g += pixels[i + 1] * a; b += pixels[i + 2] * a; peso += a;
        }
      }
      const j = (y * nova + x) * 3;
      if (peso) {
        saida[j] = Math.round(r / peso); saida[j + 1] = Math.round(g / peso); saida[j + 2] = Math.round(b / peso);
      } else {
        saida[j] = saida[j + 1] = saida[j + 2] = 255;   // só transparência: branco
      }
    }
  }
  return { largura: nova, altura: novaAltura, pixels: saida };
}

// ── 3. FECHAR ──────────────────────────────────────────────────────────────
function pedaco(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

function fechar({ largura, altura, pixels }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; ihdr[9] = RGB; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const comLinhas = Buffer.alloc(altura * (largura * 3 + 1));
  for (let y = 0; y < altura; y++) {
    comLinhas[y * (largura * 3 + 1)] = 0;   // filtro "nenhum": o zlib resolve
    pixels.copy(comLinhas, y * (largura * 3 + 1) + 1, y * largura * 3, (y + 1) * largura * 3);
  }
  const idat = zlib.deflateSync(comLinhas, { level: 9 });
  return Buffer.concat([ASSINATURA, pedaco('IHDR', ihdr), pedaco('IDAT', idat), pedaco('IEND', Buffer.alloc(0))]);
}

// ── a porta de entrada ─────────────────────────────────────────────────────
// Entra o PNG do SIGAA, sai um PNG de mais ou menos "larguraAlvo" de largura.
// O fator é inteiro, então a largura final cai no divisor mais próximo — 500
// com alvo 100 dá 100; com alvo 90 dá 83 (fator 6).
function encolher(buffer, { larguraAlvo = 100 } = {}) {
  const original = abrir(buffer);
  const fator = Math.max(1, Math.floor(original.largura / larguraAlvo));
  const pequena = encolherPixels(original, fator);
  return { png: fechar(pequena), largura: pequena.largura, altura: pequena.altura, fator, deOndeVeio: { largura: original.largura, altura: original.altura } };
}

module.exports = { encolher, abrir, encolherPixels, fechar, crc32, pedacos };
