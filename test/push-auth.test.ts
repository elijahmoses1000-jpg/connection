import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { checkPin, hashPin, phoneHash } from '../backend/auth';
import { fallbackDose, parseDose } from '../backend/carex-rules';
import { generateVapid, isPushEndpoint, vapidAuth } from '../backend/push';

const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

describe('member PIN', () => {
  it('accepts the right PIN and refuses a wrong one', async () => {
    const stored = await hashPin('2580');
    expect(await checkPin('2580', stored)).toBe(true);
    expect(await checkPin('2581', stored)).toBe(false);
    expect(await checkPin('25', stored)).toBe(false);
  });

  it('salts every PIN, so two people with the same PIN have different hashes', async () => {
    expect(await hashPin('1234')).not.toBe(await hashPin('1234'));
  });

  it('keeps the phone only as a keyed hash', async () => {
    const a = await phoneHash('k1', '+2348030000001');
    expect(a).not.toContain('803');
    expect(await phoneHash('k1', '+2348030000001')).toBe(a);
    expect(await phoneHash('k2', '+2348030000001')).not.toBe(a);
  });
});

describe('web push (VAPID)', () => {
  it('signs a JWT the push service can verify with the public key', async () => {
    const keys = await generateVapid();
    const header = await vapidAuth('https://fcm.googleapis.com/fcm/send/abc', keys, 'https://example.org/', 1_800_000_000);
    const [, t, k] = header.match(/^vapid t=([^,]+), k=(.+)$/) ?? [];
    expect(k).toBe(keys.publicKey);
    const [h, c, sig] = t.split('.');
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(c)));
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    const pub = await webcrypto.subtle.importKey('raw', fromB64url(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(sig), new TextEncoder().encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });

  it('only calls real push services', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushEndpoint('https://evil.example.com/fcm.googleapis.com')).toBe(false);
    expect(isPushEndpoint('http://fcm.googleapis.com/x')).toBe(false);
  });
});

describe('Daily Dose', () => {
  it('reads a complete answer and refuses a cut-off one', () => {
    expect(parseDose('TITLE|You are seen\nWORD|Kind words.\nSTEP|Rest.\nAFFIRM|Ada, you are made for more.\nEND')?.title).toBe('You are seen');
    expect(parseDose('TITLE|You are seen\nWORD|Kind words.')).toBeNull();
  });

  it('always has kind words to fall back on, for every mood', () => {
    expect(fallbackDose('Ada', 'Lonely').affirm).toBe('Ada, you are made for more.');
    expect(fallbackDose('Ada', null).title).toBe('Made for more');
  });
});
