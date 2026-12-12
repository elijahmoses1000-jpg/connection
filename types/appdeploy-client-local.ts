// Local stand-in for @appdeploy/client, used only by `npm run build:local` and `npm run dev`.
// It sends API calls to the deployed backend named in VITE_API_BASE (for example
// https://api-v2.appdeploy.ai/app/<app id>), or to the same origin when unset.
const base = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

async function send(method: string, url: string, data?: unknown, params?: Record<string, unknown>) {
  const query = params ? `?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}` : '';
  const res = await fetch(`${base}${url}${query}`, {
    method,
    headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { response: { status: res.status, data: body } });
  return { data: body };
}

export const api = {
  get: (url: string, config?: { params?: Record<string, unknown> }) => send('GET', url, undefined, config?.params),
  post: (url: string, data?: unknown) => send('POST', url, data ?? {}),
};
