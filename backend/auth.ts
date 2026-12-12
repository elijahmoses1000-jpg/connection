// Member sign-in: phone number plus a 4 to 6 digit PIN. The phone is kept only as a keyed hash for finding the
// account, and the PIN as a salted PBKDF2 hash. Five wrong PINs lock the account for 15 minutes.
import { b64url } from './push';
import { cryptoApi as crypto, safeEqual } from './qr-token';

const enc = new TextEncoder();
export const PIN_RULE = /^\d{4,6}$/;
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60000;

export async function phoneHash(key: string, e164: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(`phone:${key}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(e164)));
}

export async function hashPin(pin: string, salt = b64url(crypto.getRandomValues(new Uint8Array(16)))): Promise<string> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, base, 256);
  return `${salt}.${b64url(bits)}`;
}

export async function checkPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || !PIN_RULE.test(pin)) return false;
  const [salt] = stored.split('.');
  return safeEqual(await hashPin(pin, salt), stored);
}
