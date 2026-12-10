'use strict';
/* Local runner: serves index.html, the fonts and /api/* through the same
 * handlers Vercel runs, so the whole flow can be exercised on a laptop.
 *
 * No credentials are needed to see the form. Without GOOGLE_SERVICE_ACCOUNT_JSON
 * and ERCV_SOURCE_ID the API answers with the Arabic "unavailable" message,
 * which is also the fastest way to check that error path.
 *
 *   node scripts/dev-server.js      # http://localhost:3000
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY = 1024 * 1024;

const handlers = {
  bootstrap: require('../api/bootstrap'),
  begin: require('../api/begin'),
  submit: require('../api/submit'),
  health: require('../api/health'),
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function serveStatic(res, relative) {
  const target = path.resolve(ROOT, relative || 'index.html');
  if (!target.startsWith(ROOT)) return sendJson(res, 403, { ok: false, message: 'Forbidden' });
  fs.readFile(target, (error, data) => {
    if (error) return sendJson(res, 404, { ok: false, message: 'Not found' });
    res.statusCode = 200;
    res.setHeader('content-type', TYPES[path.extname(target)] || 'application/octet-stream');
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const name = url.pathname.replace(/^\/+/, '');

  if (name.startsWith('api/')) {
    const handler = handlers[name.slice(4).replace(/\/+$/, '')];
    if (!handler) return sendJson(res, 404, { ok: false, message: 'Not found' });
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', async () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (text) {
        try { req.body = JSON.parse(text); } catch (error) { req.body = {}; }
      } else {
        req.body = {};
      }
      if (!req.headers['x-forwarded-for']) req.headers['x-forwarded-for'] = '127.0.0.1';
      try {
        await handler(req, res);
      } catch (error) {
        if (!res.writableEnded) sendJson(res, 500, { ok: false, message: 'Internal error' });
      }
    });
    return;
  }

  serveStatic(res, name);
});

server.listen(PORT, () => {
  console.log('ERCV form on http://localhost:' + PORT);
  console.log('API routes: /api/bootstrap, /api/begin, /api/submit, /api/health');
});
