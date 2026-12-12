import { api as client } from '@appdeploy/client';

const ADMIN_KEY = 'connection.adminToken';
const VOLUNTEER_KEY = 'connection.volunteer';

export const adminToken = {
  get: () => sessionStorage.getItem(ADMIN_KEY) ?? '',
  set: (value: string) => sessionStorage.setItem(ADMIN_KEY, value),
  clear: () => sessionStorage.removeItem(ADMIN_KEY),
};

/** The volunteer at the desk. Every approval and follow-up is recorded against them. */
export const deskVolunteer = {
  get: () => sessionStorage.getItem(VOLUNTEER_KEY) ?? '',
  set: (id: string) => sessionStorage.setItem(VOLUNTEER_KEY, id),
  clear: () => sessionStorage.removeItem(VOLUNTEER_KEY),
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {}
  ) {
    super(message);
  }
}

interface Options {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  query?: Record<string, string>;
  /** Volunteer routes: the access code travels in the request body, never in the address. */
  admin?: boolean;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const method = options.admin ? 'POST' : (options.method ?? 'GET');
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
                  volunteer: deskVolunteer.get(),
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
