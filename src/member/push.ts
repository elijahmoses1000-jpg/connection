import { api } from '../api';
import { mapi } from './session';

/** Can this browser get notifications? iPhone needs the app added to the Home Screen first (iOS 16.4+). */
export function pushSupport(): 'yes' | 'install-first' | 'no' {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    return ios && !(navigator as { standalone?: boolean }).standalone ? 'install-first' : 'no';
  }
  return 'yes';
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'yes') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function turnOnPush(test = false): Promise<'on' | 'denied' | 'unsupported'> {
  if (pushSupport() !== 'yes') return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('./sw.js'));
  await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await mapi('/api/member/push', { endpoint: sub.endpoint, on: true, test });
  return 'on';
}

export async function turnOffPush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await mapi('/api/member/push', { endpoint: sub.endpoint, on: false }).catch(() => undefined);
  await sub.unsubscribe();
}

/** "Add to Home Screen": Chrome and Edge offer a prompt we can show; Safari needs the Share menu. */
let deferred: (Event & { prompt: () => Promise<void> }) | null = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e as typeof deferred;
  window.dispatchEvent(new Event('install-ready'));
});

export const canPromptInstall = () => Boolean(deferred);
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as { standalone?: boolean }).standalone);

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  deferred = null;
  return true;
}
