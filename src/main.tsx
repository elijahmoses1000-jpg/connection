// First, so the browser's one-time install event is never missed.
import './install';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/instrument-serif/400.css';
import { App } from './App';
import { OfflineBar } from './components/OfflineBar';
import { flushOutbox } from './outbox';
import './styles.css';
import './styles-desk.css';
import './styles-member.css';
import '@fontsource-variable/public-sans/wght.css';
import './styles-sneat.css';
import './styles-crm.css';
import './styles-v16.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource/azeret-mono/400.css';
import '@fontsource/azeret-mono/500.css';
import './styles-zap.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('The application root is missing.');
}

createRoot(container).render(
  <StrictMode>
    <App />
    <OfflineBar />
  </StrictMode>
);

// A welcome card saved while offline is sent the next time the app opens with a signal.
void flushOutbox();

// Offline app shell (adapted from BiblioX). Only in production builds, so dev reloads stay fresh.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    // Hand the worker the files this page loaded, so the whole app opens offline next time.
    navigator.serviceWorker.ready
      .then(reg => {
        const urls = performance
          .getEntriesByType('resource')
          .map(e => e.name)
          .filter(u => u.startsWith(location.origin));
        reg.active?.postMessage({ type: 'cache-shell', urls: [location.origin + '/', ...urls] });
      })
      .catch(() => undefined);
  });
}
