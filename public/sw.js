/* Connection Matters service worker, adapted from BiblioX (public/sw.js).
 * Caches only the app shell so the volunteer screens open on a weak signal.
 * Nothing under /api/ is ever cached: visitor details stay on the server. */
const VERSION = 'connection-v4';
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

/* Push (v1.0): the server sends an empty push, so nothing personal passes through the push service.
 * The notification text is fixed here, and a tap opens the member app. */
// v1.2: a push may also be a church notice. The push carries nothing, so the phone asks the backend for the
// latest notice title (public, never personal) and falls back to the Daily Dose text.
const API = 'https://api-v2.appdeploy.ai/app/connection-matters-7iek5k';

async function noticeOrDose() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${API}/api/push/latest`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    const data = res.ok ? await res.json() : null;
    if (data && data.title) return { title: data.title, body: data.body || '', tag: 'notice' };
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
        data: { url: '/#/app' },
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
