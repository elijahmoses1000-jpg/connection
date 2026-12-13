// Staff sessions (v1.2). The desk access code proves "someone from the team"; a personal PIN proves who.
// The server signs a short session token after the PIN check, and every write is recorded against the person
// in that token, never against a name the browser sends.
import { b64url } from './push';
import { cryptoApi as crypto, safeEqual } from './qr-token';

const enc = new TextEncoder();
export const STAFF_SESSION_MS = 12 * 3600_000;

/** v1.6 adds group leaders (their own groups' rosters and attendance) and read-only leadership viewers. */
export type StaffRole = 'lead' | 'pastor' | 'specialist' | 'group_leader' | 'viewer';

/** Role by team member. The lead runs the desk and broadcasts; the pastor sees pastoral notes. */
export function staffRole(v: { role: string; pastoral?: boolean }): StaffRole {
  if (v.pastoral) return 'pastor';
  return /lead/i.test(v.role) ? 'lead' : 'specialist';
}

/** Pastoral notes and prayer requests: lead and pastor only. */
export const seesPastoral = (role: StaffRole | null) => role === 'lead' || role === 'pastor';
/** Broadcasts, attendance corrections and opt-out reversal: lead and pastor only. */
export const canManage = (role: StaffRole | null) => role === 'lead' || role === 'pastor';

async function hmac(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(`staff:${key}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

export async function signStaff(key: string, volunteerId: string, nowMs = Date.now()): Promise<string> {
  const exp = nowMs + STAFF_SESSION_MS;
  const body = `${volunteerId}.${exp}`;
  return `${body}.${await hmac(key, body)}`;
}

/** The volunteer id in a valid, unexpired token, or null. */
export async function verifyStaff(key: string, token: unknown, nowMs = Date.now()): Promise<string | null> {
  if (typeof token !== 'string' || token.length > 300) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !/^\d{10,16}$/.test(exp) || Number(exp) <= nowMs) return null;
  return safeEqual(await hmac(key, `${id}.${exp}`), sig) ? id : null;
}

/** A table-safe record id from any text (AppDeploy ids allow letters, digits, _ . - and no "__"). */
export async function recordKey(prefix: string, text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return `${prefix}-${Array.from(new Uint8Array(digest).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Lagos quiet hours for broadcasts: nothing between 21:00 and 07:00. */
export function inQuietHours(nowMs = Date.now()): boolean {
  const h = new Date(nowMs + 3600_000).getUTCHours();
  return h >= 21 || h < 7;
}
