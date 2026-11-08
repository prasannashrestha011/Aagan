import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('./dist/', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const port = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/newari-house') {
      res.writeHead(308, { Location: '/newari-house/' }).end();
      return;
    }
    const file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
    if (!file.startsWith(root)) { res.writeHead(403).end('Forbidden'); return; }
    const data = await readFile(file);
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': (types[ext] || 'application/octet-stream') + (['.js', '.css', '.html'].includes(ext) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache', 'Content-Length': data.length });
    res.end(data);
  } catch (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 400).end('Not found'); }
}).listen(port, '0.0.0.0', () => console.log('Aangan is ready at http://localhost:' + port));
