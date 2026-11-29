// Servidor estático só para olhar as páginas do Observatório no navegador.
//
// Por que existe: `npm start` sobe a API inteira e chama agendador.iniciar(),
// que dispara os robôs do SIGAA e escreve no Supabase. Para conferir o visual
// de uma página isso é perigoso e desnecessário — aqui só servimos arquivos.
//
//   node scripts/servir-observatorio.js            → http://localhost:8099
//   PORT=9000 node scripts/servir-observatorio.js  → outra porta
//
// A raiz é site/observatorio, então a URL fica http://localhost:8099/indicadores.html
// (sem o /observatorio do Express em produção).

const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', 'site', 'observatorio');
const PORT = Number(process.env.PORT) || 8099;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const servidor = http.createServer((req, res) => {
  let rel;
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('URL inválida');
    return;
  }
  if (rel === '/' || rel.endsWith('/')) rel += 'index.html';

  // Resolve dentro da raiz: qualquer ".." que escape cai fora e é recusado.
  const alvo = path.resolve(RAIZ, '.' + rel);
  if (alvo !== RAIZ && !alvo.startsWith(RAIZ + path.sep)) {
    res.writeHead(403).end('Fora da pasta do site');
    return;
  }

  fs.readFile(alvo, (erro, conteudo) => {
    if (erro) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Não encontrado: ${rel}\n\nPáginas disponíveis:\n` +
        fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html')).map((f) => '  /' + f).join('\n'));
      return;
    }
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream',
      // Sem cache: editar o arquivo e recarregar tem que mostrar a versão nova.
      'Cache-Control': 'no-store, must-revalidate',
    });
    res.end(conteudo);
  });
});

servidor.listen(PORT, () => {
  console.log(`Observatório servido em http://localhost:${PORT}`);
  console.log(`Pasta: ${RAIZ}`);
  for (const f of fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html')).sort()) {
    console.log(`  http://localhost:${PORT}/${f}`);
  }
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`A porta ${PORT} já está ocupada. Use outra: PORT=9000 node scripts/servir-observatorio.js`);
    process.exit(1);
  }
  throw e;
});
