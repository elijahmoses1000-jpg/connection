import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@fontsource/instrument-serif/400.css';
import { App } from './App';
import { flushOutbox } from './outbox';
import './styles.css';
import './styles-desk.css';
import './styles-member.css';
import '@fontsource-variable/public-sans/wght.css';
import './styles-sneat.css';
import './styles-crm.css';
import './styles-v16.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('The application root is missing.');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// A welcome card saved while offline is sent the next time the app opens with a signal.
void flushOutbox();

// Offline app shell (adapted from BiblioX). Only in production builds, so dev reloads stay fresh.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
