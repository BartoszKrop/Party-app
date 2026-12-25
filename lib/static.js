'use strict';
// Pliki strony (public/) i /health. Nowy plik w public/ działa od razu, bez dopisywania.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// Pliki strony trzymamy w pamięci, spakowane. Przeglądarka za każdym razem pyta, czy ma aktualną
// wersję (ETag), więc po wdrożeniu nikt nie widzi starej, a niezmienione pliki nie lecą drugi raz.
const FILES = new Map();
(function load(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) { load(file); continue; }
    const ext = path.extname(file);
    const raw = fs.readFileSync(file);
    const packed = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
    FILES.set('/' + path.relative(PUBLIC, file).split(path.sep).join('/'), {
      raw, gz: packed ? zlib.gzipSync(raw, { level: 9 }) : null, br: packed ? zlib.brotliCompressSync(raw) : null,
      tag: crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16),
      type: MIME[ext] || 'application/octet-stream',
      cache: ext === '.woff2' ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
  }
})(PUBLIC);

const server = http.createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); return res.end('400'); }
  if (urlPath === '/health') { res.writeHead(200); return res.end('ok'); }
  const f = FILES.get(urlPath === '/' ? '/index.html' : urlPath);
  if (!f) { res.writeHead(404); return res.end('404'); }
  const accept = String(req.headers['accept-encoding'] || '');
  const enc = f.br && /\bbr\b/.test(accept) ? 'br' : f.gz && /\bgzip\b/.test(accept) ? 'gzip' : '';
  const etag = `"${f.tag}${enc && '-' + enc}"`;
  const head = { 'Content-Type': f.type, 'Cache-Control': f.cache, ETag: etag, Vary: 'Accept-Encoding' };
  if (String(req.headers['if-none-match'] || '').includes(f.tag)) { res.writeHead(304, head); return res.end(); }
  if (enc) head['Content-Encoding'] = enc;
  const body = enc === 'br' ? f.br : enc ? f.gz : f.raw;
  head['Content-Length'] = body.length;
  res.writeHead(200, head);
  res.end(req.method === 'HEAD' ? undefined : body);
});

module.exports = { server };
