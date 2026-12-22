import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from './worker.mjs';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.TRIM_PKGVAR || path.join(process.cwd(), 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const PORT = parseInt(process.env.TRIM_SERVICE_PORT || '18128', 10) || 18128;
const HOST = process.env.TRIM_SERVICE_HOST || '0.0.0.0';
const MAX_BODY = 1024 * 1024;

await fs.mkdir(DATA_DIR, { recursive: true });

const kv = {
  async get(key, opts) {
    try {
      const raw = await fs.readFile(CONFIG_PATH, 'utf8');
      if (opts && opts.type === 'json') return JSON.parse(raw);
      return raw;
    } catch (e) {
      if (e && e.code === 'ENOENT') return null;
      throw e;
    }
  },
  async put(key, val) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = CONFIG_PATH + '.' + process.pid + '.tmp';
    await fs.writeFile(tmp, String(val), { mode: 0o600 });
    await fs.rename(tmp, CONFIG_PATH);
    try { await fs.chmod(CONFIG_PATH, 0o600); } catch (e) { /* ignore */ }
  },
};

const server = http.createServer(async function (req, res) {
  try {
    const method = (req.method || 'GET').toUpperCase();
    const reqPath = (req.url || '/').split('?')[0];
    if ((method === 'GET' || method === 'HEAD') && reqPath.endsWith('/sdk.js')) {
      try {
        const js = await fs.readFile(path.join(APP_DIR, 'sdk.js'));
        res.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        });
        res.end(method === 'HEAD' ? undefined : js);
      } catch (e) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      }
      return;
    }
    const chunks = [];
    let size = 0;
    if (method !== 'GET' && method !== 'HEAD') {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) {
          res.writeHead(413, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Payload Too Large');
          return;
        }
        chunks.push(chunk);
      }
    }
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const proto = (String(req.headers['x-forwarded-proto'] || '').toLowerCase().indexOf('https') === 0) ? 'https' : 'http';
    const host = req.headers.host || ('127.0.0.1:' + PORT);
    const url = proto + '://' + host + (req.url || '/');

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (k.toLowerCase() === 'host') continue;
      if (Array.isArray(v)) {
        for (const x of v) headers.append(k, x);
      } else {
        headers.set(k, v);
      }
    }

    const init = { method: method, headers: headers };
    if (body !== undefined) init.body = body;
    const request = new Request(url, init);
    const response = await worker.fetch(request, { CFDNS_KV: kv }, {});

    res.statusCode = response.status;
    response.headers.forEach(function (value, key) {
      if (key.toLowerCase() === 'set-cookie') return;
      res.setHeader(key, value);
    });
    let cookies = null;
    if (typeof response.headers.getSetCookie === 'function') {
      cookies = response.headers.getSetCookie();
    }
    if (cookies && cookies.length) {
      res.setHeader('Set-Cookie', cookies);
    } else {
      const sc = response.headers.get('set-cookie');
      if (sc) res.setHeader('Set-Cookie', sc);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    res.end(buf);
  } catch (err) {
    console.error(new Date().toISOString(), 'request failed:', err && err.stack ? err.stack : err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    }
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, function () {
  console.log(new Date().toISOString(), 'CFDNS Admin fnOS app listening on http://' + HOST + ':' + PORT);
  console.log('Data directory:', DATA_DIR);
});

function shutdown() {
  server.close(function () { process.exit(0); });
  setTimeout(function () { process.exit(0); }, 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
