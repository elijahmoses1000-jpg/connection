/**
 * Offline support for the desk and the member app.
 *
 * Reads: the last answer to each read route is kept in IndexedDB on this phone. When the network is down, the app
 * shows that copy and says when it was saved. Prayer and pastoral notes are never kept: any field whose name mentions
 * them is removed before saving. Copies older than a day are not shown. Signing out of the desk clears everything.
 *
 * Writes: a few everyday actions (a call logged, a follow-up done, a stage change, a lounge note, an RSVP) are queued
 * when the network is down and sent, in order, once it is back. Access codes are not stored in the queue; the desk's
 * current session is added when each item is sent, so nothing is sent after the volunteer signs out.
 */

const DB_NAME = 'connection-offline';
const READS = 'reads';
const QUEUE = 'queue';
const MAX_AGE = 24 * 3600_000;
const SECRET_KEYS = new Set(['access', 'staff', 'token', 'pin', 'qr', 't']);
const PRIVATE_FIELD = /pastoral|prayer|carenote/i;

/** Read routes: their answers can be kept and shown offline. Every GET is a read too. */
const READ_ROUTES = [
  /^\/api\/admin\/(check|overview|people|rotation|ai\/status|broadcasts\/list|duplicates|retention|retention\/review|crm-metrics|audit|team|settings|analytics|groups|events\/list)$/,
  /^\/api\/admin\/person\/[^/]+$/,
  /^\/api\/admin\/groups\/[^/]+$/,
  /^\/api\/member\/(me|hubs|events|notices|map|dose|games)$/,
  /^\/api\/member\/hub\/[^/]+$/,
];

/** Everyday actions that can wait for a signal. Anything else (deleting, merging, sending a broadcast) needs one. */
const QUEUE_ROUTES = [
  /^\/api\/admin\/person\/[^/]+\/(touchpoints|stage|attendance)$/,
  /^\/api\/admin\/followups$/,
  /^\/api\/admin\/followups\/[^/]+\/done$/,
  /^\/api\/admin\/lounge$/,
  /^\/api\/member\/prefs$/,
  /^\/api\/member\/events\/[^/]+\/rsvp$/,
  /^\/api\/member\/hub\/[^/]+\/join$/,
  /^\/api\/member\/games\/play$/,
  /^\/api\/connect\/again$/,
];

export const isReadRoute = (method: string, path: string) => method === 'GET' || READ_ROUTES.some(r => r.test(path));
export const isQueueRoute = (path: string) => QUEUE_ROUTES.some(r => r.test(path));

export interface QueuedItem {
  id?: number;
  path: string;
  body: Record<string, unknown>;
  admin: boolean;
  label: string;
  at: string;
}

/** The cache key: route plus the request without any code or token, so a key never holds a secret. */
export function readKey(path: string, body?: Record<string, unknown>, query?: Record<string, string>): string {
  const keep = (o?: Record<string, unknown>) =>
    Object.keys(o ?? {})
      .filter(k => !SECRET_KEYS.has(k))
      .sort()
      .map(k => [k, (o as Record<string, unknown>)[k]]);
  return JSON.stringify([path, keep(body), keep(query)]);
}

/** Removes prayer and pastoral fields at any depth before an answer is kept on the phone. */
export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PRIVATE_FIELD.test(k)) continue;
      out[k] = scrub(v);
    }
    return out;
  }
  return value;
}

export function withoutSecrets(body: Record<string, unknown>): Record<string, unknown> {
  const out = { ...body };
  delete out.access;
  delete out.staff;
  return out;
}

/** A short, plain name for a queued action, for the offline bar. */
export function actionLabel(path: string): string {
  if (/touchpoints$/.test(path)) return 'call logged';
  if (/stage$/.test(path)) return 'stage change';
  if (/attendance$/.test(path)) return 'attendance';
  if (/followups\/[^/]+\/done$/.test(path)) return 'follow-up done';
  if (/followups$/.test(path)) return 'follow-up';
  if (/lounge$/.test(path)) return 'lounge note';
  if (/rsvp$/.test(path)) return 'event reply';
  if (/join$/.test(path)) return 'hub join';
  if (/games\/play$/.test(path)) return 'game score';
  if (/prefs$/.test(path)) return 'settings';
  if (/connect\/again$/.test(path)) return 'check-in';
  return 'change';
}

// ---------- IndexedDB ----------

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no-idb'));
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(READS)) db.createObjectStore(READS);
      if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveRead(key: string, data: unknown): Promise<void> {
  try {
    await run(READS, 'readwrite', s => s.put({ data: scrub(data), at: new Date().toISOString() }, key));
  } catch {
    // Private browsing or a full disk: the app still works online.
  }
}

export async function loadRead(key: string): Promise<{ data: unknown; at: string } | null> {
  try {
    const hit = (await run(READS, 'readonly', s => s.get(key))) as { data: unknown; at: string } | undefined;
    if (!hit || Date.now() - new Date(hit.at).getTime() > MAX_AGE) return null;
    return hit;
  } catch {
    return null;
  }
}

export async function enqueue(item: Omit<QueuedItem, 'id'>): Promise<void> {
  await run(QUEUE, 'readwrite', s => s.add(item));
  announce();
}

export async function queued(): Promise<QueuedItem[]> {
  try {
    return (await run(QUEUE, 'readonly', s => s.getAll())) as QueuedItem[];
  } catch {
    return [];
  }
}

async function drop(id: number): Promise<void> {
  await run(QUEUE, 'readwrite', s => s.delete(id));
}

/** Signing out of the desk: nothing about people stays on the phone. */
export async function clearOffline(): Promise<void> {
  try {
    await run(READS, 'readwrite', s => s.clear());
    await run(QUEUE, 'readwrite', s => s.clear());
  } catch {
    // Nothing kept.
  }
  announce();
}

// ---------- Status for the offline bar ----------

export interface OfflineState {
  online: boolean;
  /** When the copy on screen was saved, if the app is showing a saved copy. */
  savedAt: string | null;
  pending: number;
  /** Actions the server refused when they were sent later (for example, someone else already did it). */
  refused: string[];
}

const state: OfflineState = { online: typeof navigator === 'undefined' ? true : navigator.onLine, savedAt: null, pending: 0, refused: [] };
const listeners = new Set<(s: OfflineState) => void>();

export function subscribe(fn: (s: OfflineState) => void): () => void {
  listeners.add(fn);
  fn({ ...state });
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn({ ...state });
}

export function markOffline(savedAt: string | null) {
  state.online = false;
  if (savedAt && (!state.savedAt || savedAt < state.savedAt)) state.savedAt = savedAt;
  emit();
}

export function markOnline() {
  if (state.online && !state.savedAt) return;
  state.online = true;
  state.savedAt = null;
  emit();
}

export function announce() {
  void queued().then(q => {
    state.pending = q.length;
    emit();
  });
}

export function dismissRefused() {
  state.refused = [];
  emit();
}

// ---------- Sending the queue ----------

type Sender = (item: QueuedItem) => Promise<void>;
let flushing = false;

/**
 * Sends queued actions in order. Stops at the first network failure (still offline) or when the desk is locked
 * (401: it waits for the PIN). Other refusals (4xx) are dropped and listed, so one bad item never blocks the rest.
 */
export async function flushQueue(send: Sender): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (const item of await queued()) {
      try {
        await send(item);
        await drop(item.id as number);
        markOnline();
      } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        if (status === 0 || status === 401 || status >= 500) break;
        state.refused = [...state.refused, `${item.label}: ${(e as Error).message}`].slice(-5);
        await drop(item.id as number);
      }
    }
  } finally {
    flushing = false;
    announce();
  }
}
