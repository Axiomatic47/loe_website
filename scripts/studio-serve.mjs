// scripts/studio-serve.mjs <port> [dev]: this site for the Studio's SITES window (studio-site.json), with its comment
// tool. It runs `next start` (or `next dev`) on a free port of this Mac and stands before it on <port>: every answer
// passes as it is, and an HTML page also takes the Studio's element picker, the file the Studio names in
// OURSTUDIO_PICK_JS. The Studio shows the page in a frame of its own window, so the two headers that refuse a frame are
// left out of these answers. Only here: Netlify never runs this file, so a published page never carries the picker.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { connect, createServer as probe } from 'node:net';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.argv[2]) || 3301;
const MODE = process.argv[3] === 'dev' ? 'dev' : 'start';
const PICK_JS = process.env.OURSTUDIO_PICK_JS || '';
const HOST = '127.0.0.1';
const NEXT = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const TAG = '<script src="/__studio/pick.js"></script>';
const MAX_PAGE = 32 * 1024 * 1024;
let viewport = null;

const inner = await new Promise((ok) => { const s = probe().listen(0, HOST, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const next = spawn(process.execPath, [NEXT, MODE, '-p', String(inner), '-H', HOST], { stdio: 'inherit', env: { ...process.env, PORT: String(inner) } });
next.on('exit', (code) => process.exit(code ?? 1));
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { next.kill('SIGTERM'); process.exit(0); });
process.on('exit', () => next.kill('SIGTERM'));

const answers = () => new Promise((ok) => { const s = connect(inner, HOST, () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });
while (!(await answers())) await new Promise((r) => setTimeout(r, 150));

// the picker, and the room the owner's own browser gives a page (the window lays the page out at it)
async function studio(req, res, path) {
  const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (path === '/__studio/pick.js') { res.writeHead(200, { ...head, 'content-type': 'text/javascript' }); res.end(await readFile(PICK_JS)); return; }
  if (req.method !== 'POST') {
    if (!viewport) { res.writeHead(204, head); res.end(); return; }
    res.writeHead(200, { ...head, 'content-type': 'application/json' }); res.end(JSON.stringify(viewport)); return;
  }
  if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) { res.writeHead(403); res.end(); return; }
  let raw = ''; for await (const c of req) { raw += c; if (raw.length > 200) break; }
  let v = null; try { v = JSON.parse(raw); } catch { /* refused below */ }
  const ok = (n) => Number.isInteger(n) && n >= 320 && n <= 4000;
  if (!v || !ok(v.w) || !ok(v.h)) { res.writeHead(400); res.end(); return; }
  viewport = { w: v.w, h: v.h }; res.writeHead(204); res.end();
}

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (PICK_JS && (path === '/__studio/pick.js' || path === '/__studio/viewport')) {
    studio(req, res, path).catch(() => { if (!res.headersSent) res.writeHead(404); res.end(); }); return;
  }
  const headers = { ...req.headers };
  const page = PICK_JS && req.method === 'GET' && /text\/html/.test(headers.accept || '');
  // a page is asked for whole and plain: a 304 would leave the browser a copy from before the picker
  if (page) { delete headers['accept-encoding']; delete headers['if-none-match']; delete headers['if-modified-since']; }
  const up = request({ host: HOST, port: inner, path: req.url, method: req.method, headers }, (r) => {
    delete r.headers['x-frame-options'];
    if (r.headers['content-security-policy']) r.headers['content-security-policy'] = r.headers['content-security-policy'].replace(/frame-ancestors [^;]*;? ?/, '');
    if (!page || !/text\/html/.test(r.headers['content-type'] || '') || r.headers['content-encoding']) { res.writeHead(r.statusCode, r.headers); r.pipe(res); return; }
    const parts = []; let size = 0;
    r.on('data', (c) => { parts.push(c); size += c.length; if (size > MAX_PAGE) r.destroy(new Error('page too large')); });
    r.on('error', () => res.destroy());
    r.on('end', () => {
      const html = Buffer.concat(parts).toString('utf8'); const at = html.lastIndexOf('</body>');
      const body = Buffer.from(at < 0 ? html : html.slice(0, at) + TAG + html.slice(at));
      const h = { ...r.headers, 'content-length': body.length, 'cache-control': 'no-store' }; delete h.etag; delete h['transfer-encoding'];
      res.writeHead(r.statusCode, h); res.end(body);
    });
  });
  up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  res.on('close', () => up.destroy());
  req.pipe(up);
}).on('upgrade', (req, sock, first) => {   // next dev's live reload
  const up = connect(inner, HOST, () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + req.rawHeaders.reduce((s, x, i) => s + x + (i % 2 ? '\r\n' : ': '), '') + '\r\n');
    if (first.length) up.write(first);
    up.pipe(sock).pipe(up);
  });
  up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy());
}).on('error', (e) => { console.error(String(e)); process.exit(1); })
  .listen(PORT, () => console.log(`lawsofexistence.com for the Studio: http://localhost:${PORT} (next ${MODE} behind it on ${inner}${PICK_JS ? '; pages carry the comment picker' : ''})`));
