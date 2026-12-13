// In-memory stand-in for @appdeploy/sdk, for local screenshots only.
const tables = (globalThis.__tables ??= new Map());
const T = n => { if (!tables.has(n)) tables.set(n, new Map()); return tables.get(n); };
let seq = 0;
const clone = x => JSON.parse(JSON.stringify(x));
function applyRec(old, rec, patch) {
  const base = patch ? { ...old } : {};
  for (const [k, v] of Object.entries(rec)) {
    if (v && typeof v === 'object' && v.__increment) base[k] = (old?.[k] ?? 0) + v.amount;
    else if (v === undefined) delete base[k];
    else base[k] = v;
  }
  return base;
}
const ops = {
  add(table, records) { const t = T(table); return records.map(r => { const key = r.id ?? `k${++seq}`; if (t.has(key)) return null; t.set(key, clone(r)); return key; }); },
  update(table, items, options = {}) { const t = T(table); return items.map(({ id, record, if: cond }) => {
    const old = t.get(id); if (!old) return false;
    if (cond && !Object.entries(cond).every(([k, v]) => JSON.stringify(old[k] ?? null) === JSON.stringify(v ?? null))) return false;
    t.set(id, applyRec(old, record, options.patch)); return true; }); },
  delete(table, ids) { const t = T(table); return ids.map(id => t.delete(id)); },
};
export const db = {
  async add(t, r) { return ops.add(t, r); },
  async update(t, i) { return ops.update(t, i, { patch: false }); },
  async delete(t, ids) { return ops.delete(t, ids); },
  async get(table, ids) { const t = T(table); return ids.map(id => (t.has(id) ? { ...clone(t.get(id)), id } : null)); },
  async list(table, { limit = 500, nextToken } = {}) {
    const all = [...T(table).entries()]; const start = nextToken ? Number(nextToken) : 0;
    const items = all.slice(start, start + limit).map(([key, v]) => ({ ...clone(v), id: v.id ?? key, __appdeploy_ddb_id: key }));
    return { items, nextToken: start + limit < all.length ? String(start + limit) : undefined };
  },
  tx: {
    add: (t, r) => Promise.resolve(ops.add(t, r)),
    update: (t, i, o) => Promise.resolve(ops.update(t, i, o)),
    delete: (t, ids) => Promise.resolve(ops.delete(t, ids)),
  },
  async transact(list) { return Promise.all(list); },
};
export const increment = amount => ({ __increment: true, amount });
export const isAppDatabaseError = () => false;
const files = new Map();
export const storage = {
  async write(items) { items.forEach(i => files.set(i.path, i)); return items.map(() => true); },
  async read(paths) { return paths.map(p => ({ path: p, content: files.get(p)?.content ?? null })); },
  async url(paths) { return paths.map(p => ({ path: p, url: `data:,${p}` })); },
  async delete(paths) { return paths.map(p => files.delete(p)); },
};
const SECRETS = { ADMIN_TOKEN: 'demo-desk' };
export const secrets = { async readSecret(n) { return SECRETS[n] ?? ''; }, async listSecretNames() { return Object.keys(SECRETS); } };
export const ai = {
  async generate() { throw new Error('no ai locally'); },
  async classify() { throw new Error('no ai locally'); },
};
export function json(data, status = 200) { return { statusCode: status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }; }
export function error(message, status = 500) { return json({ error: message }, status); }
export function router(routes) {
  const table = Object.entries(routes).map(([k, mw]) => { const [method, path] = k.split(' ');
    const names = []; const re = new RegExp('^' + path.replace(/:([a-zA-Z_]+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
    return { method, re, names, mw }; });
  return async event => {
    for (const r of table) {
      if (r.method !== event.method) continue; const m = r.re.exec(event.path); if (!m) continue;
      const params = Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
      const ctx = { body: event.body, query: event.query, params, event };
      for (const fn of r.mw) { const res = await fn(ctx); if (res) return res; }
      return json({}, 204);
    }
    return json({ error: 'not found' }, 404);
  };
}
