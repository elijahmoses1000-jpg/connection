// OpenAI adapter (v1.2). Plain fetch, no SDK, so it runs in the AppDeploy backend and in tests with a fake fetch.
// Nothing here reads secrets or the database: llm.ts passes the key in and decides what to do when this fails.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export interface OpenAiOptions {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  baseUrl?: string;
}

const BASE = 'https://api.openai.com/v1';

/** Chat models we try, cheapest sensible first. OPENAI_MODEL overrides this. */
export const CHAT_PREFERENCE = ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-5-mini', 'gpt-4.1', 'gpt-4o'];
export const IMAGE_PREFERENCE = ['gpt-image-1-mini', 'gpt-image-1', 'dall-e-3'];

export class OpenAiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'OpenAiError';
  }
}

/** Reasoning models take no temperature and spend tokens thinking, so they get a small effort setting. */
export const isReasoningModel = (model: string) => /^(gpt-5|o\d)/.test(model);

export function pickModel(available: string[], preference: string[], override?: string): string | null {
  if (override && (available.length === 0 || available.includes(override))) return override;
  return preference.find(m => available.includes(m)) ?? null;
}

export function chatBody(model: string, messages: ChatMessage[], maxTokens: number, temperature?: number) {
  const body: Record<string, unknown> = { model, messages, max_completion_tokens: maxTokens };
  if (isReasoningModel(model)) body.reasoning_effort = 'minimal';
  else if (typeof temperature === 'number') body.temperature = temperature;
  return body;
}

/** The first choice's text, or null when the answer was empty or cut off before any words. */
export function chatText(data: unknown): string | null {
  const choice = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0];
  const text = typeof choice?.message?.content === 'string' ? choice.message.content.trim() : '';
  return text || null;
}

async function call(path: string, opts: OpenAiOptions, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<unknown> {
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 25000);
  try {
    const res = await f(`${opts.baseUrl ?? BASE}${path}`, {
      method: init.method,
      headers: { authorization: `Bearer ${opts.apiKey}`, 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      // The provider's own message, never the request: requests can hold personal details.
      const msg = (data as { error?: { message?: string } } | null)?.error?.message ?? `HTTP ${res.status}`;
      throw new OpenAiError(msg.slice(0, 200), res.status);
    }
    return data;
  } catch (e) {
    if (e instanceof OpenAiError) throw e;
    throw new OpenAiError(ctrl.signal.aborted ? 'timed out' : 'network error', 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function listModels(opts: OpenAiOptions): Promise<string[]> {
  const data = (await call('/models', opts, { method: 'GET' })) as { data?: { id?: string }[] };
  return (data.data ?? []).map(m => m.id ?? '').filter(Boolean);
}

export async function chat(
  opts: OpenAiOptions,
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
  temperature?: number,
): Promise<string> {
  const text = chatText(await call('/chat/completions', opts, { method: 'POST', body: chatBody(model, messages, maxTokens, temperature) }));
  if (!text) throw new OpenAiError('empty answer', 200);
  return text;
}

/** One square picture as base64 PNG. */
export async function image(opts: OpenAiOptions, model: string, prompt: string): Promise<string> {
  const body: Record<string, unknown> = { model, prompt, n: 1, size: '1024x1024' };
  if (model === 'dall-e-3') body.response_format = 'b64_json';
  else body.quality = 'low';
  const data = (await call('/images/generations', { ...opts, timeoutMs: 90000 }, { method: 'POST', body })) as {
    data?: { b64_json?: string }[];
  };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new OpenAiError('no image returned', 200);
  return b64;
}

/** OpenAI's free moderation check. Returns the flagged category names (empty when clean). */
export async function moderate(opts: OpenAiOptions, text: string): Promise<{ flagged: boolean; categories: string[] }> {
  const data = (await call('/moderations', opts, { method: 'POST', body: { model: 'omni-moderation-latest', input: text } })) as {
    results?: { flagged?: boolean; categories?: Record<string, boolean> }[];
  };
  const r = data.results?.[0];
  const categories = Object.entries(r?.categories ?? {})
    .filter(([, on]) => on)
    .map(([k]) => k);
  return { flagged: Boolean(r?.flagged), categories };
}
