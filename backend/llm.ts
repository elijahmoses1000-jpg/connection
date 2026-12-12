// One door for every AI call (v1.2). OpenAI when OPENAI_API_KEY is set, AppDeploy's built-in model when it is
// not or when OpenAI fails, and the caller's own rule-based fallback when both fail. Callers never see a key.
//
// Guardrails kept here, so no caller can forget them:
// - Daily caps (OPENAI_DAILY_TEXT_CAP, OPENAI_DAILY_IMAGE_CAP; defaults 400 and 20) counted with atomic increments.
// - Failures are logged with the route and status only, never the prompt (prompts can hold names).
// - Pastoral notes and prayer requests never reach this file: callers build prompts from allowed fields only.
import { ai, db, increment, secrets, storage } from '@appdeploy/sdk';
import {
  CHAT_PREFERENCE,
  IMAGE_PREFERENCE,
  chat,
  image,
  listModels,
  moderate,
  pickModel,
  type ChatMessage,
  type OpenAiOptions,
} from './openai';

export type Provider = 'openai' | 'appdeploy';

interface GenerateInput {
  task: string; // a short label for logs and usage, e.g. "dose"
  system?: string;
  prompt?: string;
  messages?: { role: 'user' | 'assistant'; content: string }[];
  maxTokens: number;
  temperature?: number;
}

async function secret(name: string): Promise<string | undefined> {
  try {
    const v = await secrets.readSecret(name);
    return v ? v.trim() : undefined;
  } catch {
    return undefined;
  }
}

const lagosDay = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

// Models found for this key, kept for the life of the backend instance.
let modelCache: { at: number; chat: string | null; image: string | null; all: string[] } | null = null;

async function openAi(): Promise<{ opts: OpenAiOptions; chatModel: string | null; imageModel: string | null } | null> {
  const apiKey = await secret('OPENAI_API_KEY');
  if (!apiKey) return null;
  const opts: OpenAiOptions = { apiKey };
  if (!modelCache || Date.now() - modelCache.at > 6 * 3600_000) {
    let all: string[] = [];
    try {
      all = await listModels(opts);
    } catch (e) {
      logFail('models', e);
    }
    modelCache = {
      at: Date.now(),
      all,
      chat: pickModel(all, CHAT_PREFERENCE, await secret('OPENAI_MODEL')) ?? (all.length ? null : 'gpt-4o-mini'),
      image: pickModel(all, IMAGE_PREFERENCE, await secret('OPENAI_IMAGE_MODEL')) ?? (all.length ? null : 'gpt-image-1'),
    };
  }
  return { opts, chatModel: modelCache.chat, imageModel: modelCache.image };
}

function logFail(task: string, e: unknown) {
  const status = (e as { status?: number })?.status ?? 0;
  const message = e instanceof Error ? e.message.slice(0, 120) : 'unknown';
  console.error(JSON.stringify({ event: 'ai_provider_failed', task, status, message }));
}

/** Counts one use against today's cap. Returns false when the cap is reached. */
async function underCap(kind: 'text' | 'image'): Promise<boolean> {
  const capName = kind === 'text' ? 'OPENAI_DAILY_TEXT_CAP' : 'OPENAI_DAILY_IMAGE_CAP';
  const cap = Number(await secret(capName)) || (kind === 'text' ? 400 : 20);
  const id = `${kind}-${lagosDay()}`;
  try {
    await db.tx.add('ai_budget', [{ id, used: 0 }]);
    const list = await db.list<{ id: string; used: number }>('ai_budget', { limit: 60 });
    const row = list.items.find(r => r.id === id);
    if (row && row.used >= cap) return false;
    await db.tx.update('ai_budget', [{ id, record: { used: increment(1) } }], { patch: true });
    return true;
  } catch {
    // If the counter cannot be read, stay within budget by not calling the paid provider.
    return false;
  }
}

/** Text from the best available model. Throws only when both providers fail, so callers keep their fallback. */
export async function generate(input: GenerateInput): Promise<{ text: string; provider: Provider }> {
  const oa = await openAi();
  if (oa?.chatModel && (await underCap('text'))) {
    const messages: ChatMessage[] = [
      ...(input.system ? [{ role: 'system' as const, content: input.system }] : []),
      ...(input.messages ?? []),
      ...(input.prompt ? [{ role: 'user' as const, content: input.prompt }] : []),
    ];
    try {
      return { text: await chat(oa.opts, oa.chatModel, messages, input.maxTokens, input.temperature), provider: 'openai' };
    } catch (e) {
      logFail(input.task, e);
    }
  }
  const res = await ai.generate({
    system: input.system,
    prompt: input.prompt,
    messages: input.messages,
    maxTokens: input.maxTokens,
    temperature: input.temperature,
    thinkingMode: 'NONE',
  });
  const text = (res.text || '').trim();
  if (!text) throw new Error('empty answer');
  return { text, provider: 'appdeploy' };
}

/** OpenAI's moderation, when a key is set. null means "not checked here": the caller's other gates still run. */
export async function moderation(text: string): Promise<{ flagged: boolean; categories: string[] } | null> {
  const oa = await openAi();
  if (!oa) return null;
  try {
    return await moderate(oa.opts, text);
  } catch (e) {
    logFail('moderation', e);
    return null;
  }
}

/**
 * A picture for a church notice, stored in app storage. Returns the storage path, or a reason it was not made.
 * Only the leader's short brief is sent: never names, phone numbers or pastoral details.
 */
export async function makeImage(brief: string, path: string): Promise<{ path: string } | { error: string }> {
  const oa = await openAi();
  if (!oa) return { error: 'Pictures need the OpenAI key (OPENAI_API_KEY). The notice can go out as text.' };
  if (!oa.imageModel) return { error: 'This OpenAI key has no image model. The notice can go out as text.' };
  if (!(await underCap('image'))) return { error: "Today's picture budget is used up. The notice can go out as text." };
  const prompt =
    'A warm, simple, modern illustration for a church community notice in Lagos, Nigeria. ' +
    'No text, letters, logos or words in the image. No real or recognisable people. Calm colours, plenty of space. ' +
    `Theme: ${brief.slice(0, 300)}`;
  try {
    const b64 = await image(oa.opts, oa.imageModel, prompt);
    const [ok] = await storage.write([{ path, content: b64, contentType: 'image/png' }]);
    return ok ? { path } : { error: 'The picture was made but could not be saved. Try again.' };
  } catch (e) {
    logFail('image', e);
    return { error: 'The picture could not be made just now. The notice can go out as text.' };
  }
}

/** What the desk shows about the AI: which provider, which models, and today's use. No key, ever. */
export async function aiStatus() {
  const oa = await openAi();
  const day = lagosDay();
  let used = { text: 0, image: 0 };
  try {
    const list = await db.list<{ id: string; used: number }>('ai_budget', { limit: 60 });
    used = {
      text: list.items.find(r => r.id === `text-${day}`)?.used ?? 0,
      image: list.items.find(r => r.id === `image-${day}`)?.used ?? 0,
    };
  } catch {
    // No usage yet.
  }
  return {
    provider: oa?.chatModel ? ('openai' as Provider) : ('appdeploy' as Provider),
    openaiConfigured: Boolean(oa),
    chatModel: oa?.chatModel ?? null,
    imageModel: oa?.imageModel ?? null,
    modelsSeen: modelCache?.all.length ?? 0,
    usedToday: used,
    caps: {
      text: Number(await secret('OPENAI_DAILY_TEXT_CAP')) || 400,
      image: Number(await secret('OPENAI_DAILY_IMAGE_CAP')) || 20,
    },
  };
}

/** A small live call, so a leader can see the key works. Costs one short completion. */
export async function aiTest(): Promise<{ ok: boolean; provider: Provider | null; sample: string | null; error?: string }> {
  try {
    const r = await generate({
      task: 'test',
      system: 'Reply with one short, warm sentence welcoming a first-time visitor to church. No emoji.',
      prompt: 'Write it.',
      maxTokens: 60,
      temperature: 0.5,
    });
    return { ok: true, provider: r.provider, sample: r.text.slice(0, 200) };
  } catch (e) {
    return { ok: false, provider: null, sample: null, error: e instanceof Error ? e.message.slice(0, 120) : 'failed' };
  }
}
