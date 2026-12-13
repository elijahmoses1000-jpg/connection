/* Connection Matters service worker, adapted from BiblioX (public/sw.js).
 * Caches the app shell (page, scripts, styles, fonts) so every screen opens with no signal.
 * Nothing under /api/ is cached here. The app keeps its own scrubbed copy of recent pages (src/offline.ts). */
const VERSION = 'connection-v7';
const SHELL = `${VERSION}-shell`;

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then(cache =>
        cache
          .addAll(['/', '/manifest.webmanifest', '/icon.svg'])
          .catch(() => undefined)
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => !key.startsWith(VERSION))
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL).then(cache => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/').then(hit => hit || Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(hit => {
      const network = fetch(request)
        .then(response => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(SHELL).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit || Response.error());
      return hit || network;
    })
  );
});

// The page lists the files it loaded on its first visit, so the shell works offline from the second open on.
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'cache-shell' || !Array.isArray(data.urls)) return;
  const urls = data.urls
    .filter(u => typeof u === 'string')
    .map(u => new URL(u, self.location.origin))
    .filter(u => u.origin === self.location.origin && !u.pathname.startsWith('/api/'))
    .map(u => u.href)
    .slice(0, 80);
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(urls)).catch(() => undefined));
});

/* Push (v1.0): the server sends an empty push, so nothing personal passes through the push service.
 * The notification text is fixed here, and a tap opens the member app. */
// v1.2: a push may also be a church notice. The push carries nothing, so the phone asks the backend for the
// latest notice title (public, never personal) and falls back to the Daily Dose text.
const API = 'https://api-v2.appdeploy.ai/app/connection-matters-7iek5k';

async function noticeOrDose() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    // v1.6: a team member's phone is known by its push address, and gets the desk reminder (a count, never a name).
    const sub = await self.registration.pushManager.getSubscription().catch(() => null);
    // Only a hash of the address is sent (the same hash the server keeps), never the address itself.
    let q = '';
    if (sub) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint));
      q = `?e=${Array.from(new Uint8Array(digest).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')}`;
    }
    const res = await fetch(`${API}/api/push/latest${q}`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    const data = res.ok ? await res.json() : null;
    if (data && data.title) return { title: data.title, body: data.body || '', tag: data.url ? 'desk' : 'notice', url: data.url ? `/${data.url}` : null };
  } catch {
    // Offline or slow: show the Daily Dose text.
  }
  return { title: 'Your Daily Dose is ready', body: 'A short word for you today, from your TWB family. You are made for more.', tag: 'daily-dose' };
}

self.addEventListener('push', event => {
  event.waitUntil(
    noticeOrDose().then(n =>
      self.registration.showNotification(n.title, {
        body: n.body,
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag: n.tag,
        renotify: false,
        data: { url: n.url || '/#/app' },
      })
    )
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/#/app';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(url).catch(() => undefined);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

/* Background Sync (v1.6): welcome cards saved while offline wait in IndexedDB (src/outbox.ts). When the phone is
 * back online the browser wakes this worker, even with the page closed, and the cards are sent. A card the server
 * refuses is dropped; a card that cannot reach the server stays for the next try. */
const OUTBOX_DB = 'connection-outbox';
const MAX_AGE_MS = 7 * 86400000;

function outboxDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OUTBOX_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('cards', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function outboxDo(db, mode, run) {
  return new Promise((resolve, reject) => {
    const req = run(db.transaction('cards', mode).objectStore('cards'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function sendOutbox() {
  const db = await outboxDb();
  try {
    const rows = await outboxDo(db, 'readonly', s => s.getAll());
    let offline = false;
    for (const r of rows) {
      if (Date.now() - r.queuedAt > MAX_AGE_MS) {
        await outboxDo(db, 'readwrite', s => s.delete(r.id));
        continue;
      }
      try {
        const res = await fetch(`${API}/api/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(r.card),
        });
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
          await outboxDo(db, 'readwrite', s => s.delete(r.id));
        } else {
          offline = true;
        }
      } catch {
        offline = true;
      }
    }
    // Throwing asks the browser to try the sync again later.
    if (offline) throw new Error('outbox not sent');
  } finally {
    db.close();
  }
}

self.addEventListener('sync', event => {
  if (event.tag === 'connection-outbox') event.waitUntil(sendOutbox());
});
