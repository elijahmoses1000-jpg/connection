// v1.11: installing the app on a phone or computer, from anywhere in it.
// Chrome, Edge and Samsung Internet offer an install prompt we can show from a button. Safari on iPhone and iPad,
// Firefox and Safari on a Mac do not: for those, the button shows the steps for that browser instead.
// Imported first in main.tsx, so the browser's one-time "you can install this" event is never missed.

import { useEffect, useState } from 'react';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: PromptEvent | null = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e as PromptEvent;
  window.dispatchEvent(new Event('install-change'));
});

window.addEventListener('appinstalled', () => {
  deferred = null;
  localStorage.setItem('connection.installed', '1');
  window.dispatchEvent(new Event('install-change'));
});

export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: window-controls-overlay)').matches ||
  Boolean((navigator as { standalone?: boolean }).standalone);

export const canPromptInstall = () => Boolean(deferred);

export type Platform = 'ios' | 'android' | 'mac-safari' | 'desktop' | 'firefox-desktop';

export function platform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; a touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Firefox\//.test(ua)) return 'firefox-desktop';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) return 'mac-safari';
  return 'desktop';
}

/** The steps for browsers that have no install prompt, in plain words. */
export function installSteps(p: Platform): { title: string; steps: string[] } {
  switch (p) {
    case 'ios':
      return {
        title: 'Add TWB to your iPhone or iPad',
        steps: [
          'Tap the Share button (the square with an arrow pointing up) at the bottom or top of Safari.',
          'Scroll down and tap Add to Home Screen.',
          'Tap Add. TWB opens from your Home Screen like any other app.',
          'The first time you open it there, sign in once with your phone number and PIN (the Home Screen app keeps its own sign-in).',
        ],
      };
    case 'android':
      return {
        title: 'Add TWB to your Android phone',
        steps: [
          'Tap the browser menu (three dots, top right in Chrome).',
          'Tap Install app or Add to Home screen.',
          'Tap Install. TWB opens from your home screen like any other app.',
        ],
      };
    case 'mac-safari':
      return {
        title: 'Add TWB to your Mac',
        steps: ['In Safari, open the File menu.', 'Choose Add to Dock.', 'TWB opens from the Dock in its own window.'],
      };
    case 'firefox-desktop':
      return {
        title: 'Install TWB on this computer',
        steps: [
          'Firefox on a computer cannot install web apps.',
          'Open this page in Chrome or Edge, then click the install icon at the right of the address bar.',
          'Or keep using TWB here in the browser: everything works the same.',
        ],
      };
    default:
      return {
        title: 'Install TWB on this computer',
        steps: [
          'Click the install icon at the right of the address bar (a screen with a down arrow).',
          'Or open the browser menu and choose Install TWB Connect (in Edge: Apps, then Install this site as an app).',
          'TWB opens in its own window and from your Start menu, Dock or launcher.',
        ],
      };
  }
}

/** Shows the browser's install prompt. Returns true if the person installed it. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  window.dispatchEvent(new Event('install-change'));
  return outcome === 'accepted';
}

export function useInstall() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const again = () => rerender(n => n + 1);
    const mq = window.matchMedia('(display-mode: standalone)');
    window.addEventListener('install-change', again);
    mq.addEventListener?.('change', again);
    return () => {
      window.removeEventListener('install-change', again);
      mq.removeEventListener?.('change', again);
    };
  }, []);
  return { installed: isInstalled(), canPrompt: canPromptInstall(), platform: platform() };
}
