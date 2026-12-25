// Welcome cards that could not be sent (no signal in the hall) wait on the phone and go when it is back online.
// Only the card the visitor just filled in is kept, and it is removed as soon as it is sent or refused.
// v1.6: the cards wait in IndexedDB, so the service worker can send them with Background Sync even after the page
// is closed (Chrome and Edge). Other browsers send them when the app is next open and online, as before.
import { ApiError, api } from './api';

const LEGACY_KEY = 'connection.outbox';
const DB = 'connection-outbox';
const STORE = 'cards';
export const SYNC_TAG = 'connection-outbox';

type Card = Record<string, unknown>;
interface Row {
  id: string;
  card: Card;
  queuedAt: number;
}

/** Cards older than this are dropped unsent: a week-old card is not worth a surprise follow-up call. */
const MAX_AGE_MS = 7 * 86400_000;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const all = () => tx<Row[]>('readonly', s => s.getAll() as IDBRequest<Row[]>);
const remove = (id: string) => tx('readwrite', s => s.delete(id));

/** Cards saved by older versions in localStorage move into IndexedDB once. */
async function migrate() {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) return;
  try {
    const cards = JSON.parse(raw);
    if (Array.isArray(cards)) for (const card of cards) await put(card);
  } catch {
    // A broken old entry is dropped.
  }
  localStorage.removeItem(LEGACY_KEY);
}

async function put(card: Card) {
  const row: Row = { id: crypto.randomUUID(), card, queuedAt: Date.now() };
  await tx('readwrite', s => s.put(row));
  // Keep at most five waiting cards.
  const rows = (await all()).sort((a, b) => a.queuedAt - b.queuedAt);
  for (const r of rows.slice(0, Math.max(0, rows.length - 5))) await remove(r.id);
}

export async function queueCard(card: Card) {
  try {
    await put(card);
    const reg = await navigator.serviceWorker?.ready;
    await (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } })?.sync?.register(SYNC_TAG);
  } catch {
    // No IndexedDB (private mode in some browsers): fall back to the old store.
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]');
    localStorage.setItem(LEGACY_KEY, JSON.stringify([...(Array.isArray(old) ? old : []), card].slice(-5)));
  }
}

export async function waitingCards(): Promise<number> {
  try {
    return (await all()).length;
  } catch {
    return 0;
  }
}

/** Sends waiting cards. Returns how many were sent. A refused card (4xx) is dropped, not retried forever. */
export async function flushOutbox(): Promise<number> {
  let rows: Row[];
  try {
    await migrate();
    rows = await all();
  } catch {
    return 0;
  }
  let sent = 0;
  for (const r of rows) {
    if (Date.now() - r.queuedAt > MAX_AGE_MS) {
      await remove(r.id);
      continue;
    }
    try {
      await api('/api/connect', { method: 'POST', body: r.card });
      await remove(r.id);
      sent++;
    } catch (e) {
      if ((e as ApiError).status !== 0) await remove(r.id);
    }
  }
  return sent;
}
