import { api as client } from '@appdeploy/client';
import { actionLabel, enqueue, flushQueue, isQueueRoute, isReadRoute, loadRead, markOffline, markOnline, readKey, saveRead, withoutSecrets, type QueuedItem } from './offline';

const ADMIN_KEY = 'connection.adminToken';
const VOLUNTEER_KEY = 'connection.volunteer';
const STAFF_KEY = 'connection.staff';

export const adminToken = {
  get: () => sessionStorage.getItem(ADMIN_KEY) ?? '',
  set: (value: string) => sessionStorage.setItem(ADMIN_KEY, value),
  clear: () => sessionStorage.removeItem(ADMIN_KEY),
};

/** The volunteer at the desk, for display. The server records actions against the signed staff session below. */
export const deskVolunteer = {
  get: () => (sessionStorage.getItem(STAFF_KEY) ? (sessionStorage.getItem(VOLUNTEER_KEY) ?? '') : ''),
  set: (id: string) => sessionStorage.setItem(VOLUNTEER_KEY, id),
  clear: () => {
    sessionStorage.removeItem(VOLUNTEER_KEY);
    sessionStorage.removeItem(STAFF_KEY);
  },
};

/** The signed session from a PIN sign-in (12 hours). Cleared with the volunteer. */
export const staffToken = {
  get: () => sessionStorage.getItem(STAFF_KEY) ?? '',
  set: (token: string) => sessionStorage.setItem(STAFF_KEY, token),
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
    /** True when the action was saved on this phone and will be sent once there is a signal. */
    readonly queued = false
  ) {
    super(message);
  }
}

export const QUEUED_MESSAGE = 'Saved on this phone. It will send by itself when you are back online.';

interface Options {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  query?: Record<string, string>;
  /** Volunteer routes: the access code travels in the request body, never in the address. */
  admin?: boolean;
  /** Network only: never answer from the copy saved on this phone (used to check an access code). */
  fresh?: boolean;
}

/**
 * Calls the backend. Online it behaves as a plain call. When the network is down, a read route answers from the copy
 * saved on this phone (see offline.ts), and an everyday action is queued and reported as ApiError with queued=true.
 */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const method = options.admin ? 'POST' : (options.method ?? 'GET');
  const read = !options.fresh && isReadRoute(method, path);
  const key = read ? readKey(path, options.body, options.query) : '';
  try {
    const data = await send<T>(path, method, options);
    if (read) void saveRead(key, data);
    markOnline();
    return data;
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 0) throw e;
    if (read) {
      const hit = await loadRead(key);
      if (hit) {
        markOffline(hit.at);
        return hit.data as T;
      }
      markOffline(null);
      throw new ApiError('You are offline, and this page has not been opened on this phone before. It will load once you have a signal.', 0);
    }
    if (method === 'POST' && isQueueRoute(path)) {
      await enqueue({ path, body: withoutSecrets(options.body ?? {}), admin: Boolean(options.admin), label: actionLabel(path), at: new Date().toISOString() });
      markOffline(null);
      throw new ApiError(QUEUED_MESSAGE, 0, {}, true);
    }
    markOffline(null);
    throw new ApiError('You are offline. This needs a signal, so try again when you are back online.', 0);
  }
}

/** Sends the actions saved while offline, with the desk's current session added at send time. */
export function sendQueued(): Promise<void> {
  return flushQueue(async (item: QueuedItem) => {
    // A call logged offline: hold the person first, as the desk does online. If someone else holds them, the
    // server refuses the call log and the offline bar says so.
    const person = /^\/api\/admin\/person\/([^/]+)\/touchpoints$/.exec(item.path);
    if (person && item.admin) {
      try {
        await send(`/api/admin/person/${person[1]}/claim`, 'POST', { admin: true, body: {} });
      } catch (e) {
        if ((e as ApiError).status === 0 || (e as ApiError).status === 401) throw e;
      }
    }
    await send(item.path, 'POST', { admin: item.admin, body: item.body });
  });
}

async function send<T>(path: string, method: 'GET' | 'POST', options: Options): Promise<T> {
  try {
    const response =
      method === 'GET'
        ? await client.get(path, options.query ? { params: options.query } : undefined)
        : await client.post(
            path,
            options.admin
              ? {
                  ...(options.body ?? {}),
                  access: adminToken.get(),
                  staff: staffToken.get(),
                }
              : (options.body ?? {})
          );
    return response.data as T;
  } catch (e) {
    const res = (e as { response?: { status?: number; data?: unknown } }).response;
    if (!res) throw new ApiError('We could not reach the server. Check your connection and try again.', 0);
    const data = (res.data ?? {}) as Record<string, unknown>;
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.',
      res.status ?? 0,
      (data.fields as Record<string, string>) ?? {}
    );
  }
}

/** The app uses hash routes (#/admin, #/connect?e=…), so it works from any static host. Paths come back without slashes: 'admin'. */
export function currentRoute(): { path: string; params: URLSearchParams } {
  const raw = location.hash.replace(/^#/, '');
  const [path, query = ''] = raw.split('?');
  return { path: path.replace(/^\/+|\/+$/g, ''), params: new URLSearchParams(query) };
}

/** The full visitor link for an event, as printed on the QR stand. */
export function connectUrl(eventId: string, token: string): string {
  const base = `${location.origin}${location.pathname}`;
  return `${base}#/connect?e=${encodeURIComponent(eventId)}&t=${encodeURIComponent(token)}`;
}

/** People a volunteer has pinned to the top of their lists. Kept on this device only. */
export const pins = {
  key: () => `connection.pins.${deskVolunteer.get() || 'anyone'}`,
  all(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(pins.key()) ?? '[]');
      return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 50) : [];
    } catch {
      return [];
    }
  },
  has: (id: string) => pins.all().includes(id),
  toggle(id: string): boolean {
    const now = pins.all();
    const on = !now.includes(id);
    localStorage.setItem(pins.key(), JSON.stringify(on ? [id, ...now] : now.filter(x => x !== id)));
    return on;
  },
};

/** Download rows as a CSV file. Cells are quoted, and formula-like cells are defused for spreadsheet apps. */
export function downloadCsv(name: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return;
  const cell = (v: string | number) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = Object.keys(rows[0]);
  const csv = [head.map(cell).join(','), ...rows.map(r => head.map(h => cell(r[h])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([String.fromCharCode(0xfeff) + csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
