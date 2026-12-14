/**
 * Sirve la web compilada (apps/web/dist) como la sirve nginx en produccion, para medir la
 * carga real en el perfil del celular barato: gzip en lo que es texto, cache larga para
 * /assets/ (con hash), index.html sin cache, la SPA para cualquier otra ruta y /api hacia la
 * API de la prueba. Sin dependencias: node:http y node:zlib.
 *
 *   npx tsx e2e/servidor-estatico.ts <puerto> <puertoApi>
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const [puerto = '5175', puertoApi = '4100'] = process.argv.slice(2);
const RAIZ = fileURLToPath(new URL('../apps/web/dist', import.meta.url));

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
};
// Lo mismo que gzip_types en infra/nginx/nginx.conf.
const COMPRIMIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://local');

  if (url.pathname.startsWith('/api/')) {
    const destino = request(
      {
        host: 'localhost',
        port: Number(puertoApi),
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (respuesta) => {
        res.writeHead(respuesta.statusCode ?? 502, respuesta.headers);
        respuesta.pipe(res);
      },
    );
    destino.on('error', () => {
      res.writeHead(502).end();
    });
    req.pipe(destino);
    return;
  }

  const pedido = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  let archivo = join(RAIZ, pedido);
  const existe = existsSync(archivo) && statSync(archivo).isFile();
  if (!existe) archivo = join(RAIZ, 'index.html');
  const extension = extname(archivo);

  const cabeceras: Record<string, string> = {
    'Content-Type': TIPOS[extension] ?? 'application/octet-stream',
    'Cache-Control': pedido.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  };
  const gzip = COMPRIMIBLE.has(extension) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (gzip) {
    cabeceras['Content-Encoding'] = 'gzip';
    cabeceras.Vary = 'Accept-Encoding';
  }
  res.writeHead(200, cabeceras);
  const lectura = createReadStream(archivo);
  // Nivel 5, como gzip_comp_level de nginx.
  (gzip ? lectura.pipe(createGzip({ level: 5 })) : lectura).pipe(res);
}).listen(Number(puerto), () => {
  console.log(`web compilada en http://localhost:${puerto} (api en ${puertoApi})`);
});
