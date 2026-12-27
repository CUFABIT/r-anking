// Servidor local para ver la web mientras se trabaja en ella.
// Uso: node pruebas/servidor.mjs [puerto] [--podio]
// Con --podio la web cree que hay un Supabase en /falso; las respuestas las da pruebas/podio.js.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const puerto = Number(process.argv[2]) || 4173;
const podio = process.argv.includes('--podio');
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.R': 'text/plain; charset=utf-8', '.sql': 'text/plain; charset=utf-8',
};

createServer(async (pide, da) => {
  const ruta = normalize(decodeURIComponent(new URL(pide.url, 'http://x').pathname)).replace(/^([/\\]|\.\.)+/, '');
  try {
    let cuerpo = await readFile(join(raiz, ruta || 'index.html'));
    if (podio && /config\.js$/.test(ruta)) {
      cuerpo = String(cuerpo).replace(/url: '[^']*'/, "url: '/falso'").replace(/clave: '[^']*'/, "clave: 'prueba'");
    }
    da.writeHead(200, { 'Content-Type': tipos[extname(ruta || 'index.html')] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    da.end(cuerpo);
  } catch {
    da.writeHead(404, { 'Content-Type': 'text/plain' });
    da.end('No está');
  }
}).listen(puerto, '127.0.0.1', () => console.log(`http://localhost:${puerto}`));
