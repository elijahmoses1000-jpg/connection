// Signed QR tokens: t = '<expiry unix seconds>.<base64url HMAC-SHA256(key, eventId + '.' + expiry)>'.
import { webcrypto } from 'node:crypto';

/** Web Crypto, from the global where the runtime has one, otherwise from node:crypto. */
export const cryptoApi = (globalThis.crypto ?? webcrypto) as Crypto;

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = '';
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function importKey(key: string): Promise<CryptoKey> {
  return cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signQrToken(
  key: string,
  eventId: string,
  expiresAt: Date
): Promise<string> {
  const exp = Math.floor(expiresAt.getTime() / 1000);
  const sig = await cryptoApi.subtle.sign(
    'HMAC',
    await importKey(key),
    encoder.encode(`${eventId}.${exp}`)
  );
  return `${exp}.${toBase64Url(sig)}`;
}

export type TokenCheck = 'valid' | 'invalid' | 'expired';

export async function verifyQrToken(
  key: string,
  eventId: string,
  token: string,
  now = new Date()
): Promise<TokenCheck> {
  const match = /^(\d{1,12})\.([A-Za-z0-9_-]{20,100})$/.exec(token);
  if (!match) return 'invalid';
  const sig = fromBase64Url(match[2]);
  if (!sig) return 'invalid';
  const ok = await cryptoApi.subtle.verify(
    'HMAC',
    await importKey(key),
    sig,
    encoder.encode(`${eventId}.${match[1]}`)
  );
  if (!ok) return 'invalid';
  return Number(match[1]) * 1000 < now.getTime() ? 'expired' : 'valid';
}

/** Compares two strings without leaking where they differ. */
export function safeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.byteLength ^ y.byteLength;
  for (let i = 0; i < Math.max(x.byteLength, y.byteLength); i++)
    diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
