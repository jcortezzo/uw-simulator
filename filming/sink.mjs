// Saves what the game page sends (pictures, results) into one folder. This PC only.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; let n = 0;
http.createServer((q, r) => {
  r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', '*'); if (q.method === 'OPTIONS') { r.end(); return; }
  const j = /^\/([\w-]{1,40}\.js)(?:\?.*)?$/.exec(q.url ?? ''); if (q.method === 'GET' && j) { const f = path.join(import.meta.dirname, j[1]); if (!fs.existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader('Content-Type', 'text/javascript'); r.setHeader('Cache-Control', 'no-store'); r.end(fs.readFileSync(f)); return; }
  const m = /^\/(?:([\w-]{1,40})\/)?([\w.-]{1,60})$/.exec(q.url ?? ''); if (q.method !== 'POST' || !m || m[2].includes('..')) { r.statusCode = q.method === 'GET' ? 200 : 400; r.end(`saved ${n}`); return; }
  const d = path.join(dir, m[1] ?? ''); fs.mkdirSync(d, { recursive: true }); const f = fs.createWriteStream(path.join(d, m[2])); q.pipe(f); f.on('finish', () => { n++; r.end('ok'); });
}).listen(5221, '127.0.0.1', () => console.log('ready'));
