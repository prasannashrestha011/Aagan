import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm', '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT ?? 4173);

http.createServer(async (request, response) => {
  try {
    const url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const asset = url === '/newari_heritage_house.glb'
      ? path.resolve(root, '../exports/newari_heritage_house.glb')
      : path.resolve(root, '.' + (url === '/' ? '/index.html' : url));
    if (url !== '/newari_heritage_house.glb' && !asset.startsWith(root)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const file = await stat(asset);
    if (!file.isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': types[path.extname(asset)] ?? 'application/octet-stream',
      'Content-Length': file.size,
    });
    createReadStream(asset).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Newa Chén is available at http://127.0.0.1:${port}`));
