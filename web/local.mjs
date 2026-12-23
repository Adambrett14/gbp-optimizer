import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { handleReview } from './api/review.js';

const assets = /^\/(index\.html|style\.css|mark\.svg|review-whisperer\.png|[a-zA-Z0-9_-]+\.(?:mjs|woff2))$/;
const types = {
  html: 'text/html; charset=utf-8', css: 'text/css', mjs: 'text/javascript',
  svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2',
};

export async function serve(req, res, generate) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  const fail = (code) => { res.statusCode = code; res.end(); };
  const port = req.socket.localPort;
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return fail(403);
  const path = req.url.split('?')[0];
  if (path === '/api/review') return handleReview(req, res, { local: true, generate });
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405);
  const file = path === '/' ? 'index.html' : assets.exec(path)?.[1];
  if (!file) return fail(404);
  try {
    const dir = await realpath(new URL('./public/', import.meta.url));
    const actual = await realpath(join(dir, file));
    if (dirname(actual) !== dir) return fail(404);
    const bytes = await readFile(actual);
    res.setHeader('Content-Type', types[file.split('.').pop()]);
    res.setHeader('Content-Length', bytes.length);
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    fail(404);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createServer((req, res) => serve(req, res));
  server.listen(Number(process.env.PORT || 4387), '127.0.0.1', () => {
    console.log('Review Whisperer at http://127.0.0.1:' + server.address().port);
  });
}
