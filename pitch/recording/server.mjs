import http from 'node:http';
import { handler } from './backend.mjs';
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let raw = ''; for await (const c of req) raw += c;
  let body = null; try { body = raw ? JSON.parse(raw) : null; } catch {}
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (u.pathname === '/__raw') { const out = {}; for (const [n,t] of globalThis.__tables) out[n] = [...t.entries()]; if (req.method==='POST') { for (const [n, rows] of Object.entries(body)) { const t = globalThis.__tables.get(n) ?? new Map(); globalThis.__tables.set(n, t); t.clear(); for (const [k,v] of rows) t.set(k,v); } } res.writeHead(200, cors); return res.end(JSON.stringify(out)); }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const out = await handler({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body, headers: req.headers, requestContext: { http: { sourceIp: '127.0.0.' + Math.floor(Math.random()*250) } } });
  res.writeHead(out.statusCode, { ...out.headers, ...cors }); res.end(out.body);
}).listen(8787, () => console.log('backend on 8787'));
