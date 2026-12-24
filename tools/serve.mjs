// Tiny static server for testing: node tools/serve.mjs [port]
import http from 'node:http'; import { createReadStream, statSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = +process.argv[2] || 8087;
const types = { html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', mjs:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8', json:'application/json; charset=utf-8', wasm:'application/wasm', svg:'image/svg+xml', png:'image/png', txt:'text/plain; charset=utf-8', webmanifest:'application/manifest+json' };
http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || /(^|[\\/])\./.test(path.relative(root, f))) { res.writeHead(403).end(); return; }
  let st; try { st = statSync(f); if (!st.isFile()) throw 0; } catch { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(f).slice(1)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
  if (req.method === 'HEAD') res.end(); else createReadStream(f).pipe(res);
}).listen(port, () => console.log('http://localhost:' + port));
