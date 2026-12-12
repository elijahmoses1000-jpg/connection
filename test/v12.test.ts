import { describe, expect, it } from 'vitest';
import { chat, chatBody, chatText, image, isReasoningModel, listModels, moderate, pickModel, CHAT_PREFERENCE } from '../backend/openai';
import { canManage, inQuietHours, recordKey, seesPastoral, signStaff, staffRole, verifyStaff } from '../backend/staff';
import { audienceOf, parseBroadcastDraft } from '../backend/broadcast-rules';

const fakeFetch = (status: number, body: unknown, seen?: { url?: string; init?: RequestInit }) =>
  (async (url: string, init?: RequestInit) => {
    if (seen) Object.assign(seen, { url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;

describe('OpenAI adapter', () => {
  it('picks the cheapest available chat model, and honours an override', () => {
    expect(pickModel(['gpt-4o', 'gpt-4o-mini', 'whisper-1'], CHAT_PREFERENCE)).toBe('gpt-4o-mini');
    expect(pickModel(['gpt-4o', 'gpt-4.1-mini'], CHAT_PREFERENCE, 'gpt-4o')).toBe('gpt-4o');
    expect(pickModel(['whisper-1'], CHAT_PREFERENCE)).toBeNull();
  });

  it('sends no temperature to reasoning models', () => {
    expect(isReasoningModel('gpt-5-mini')).toBe(true);
    expect(chatBody('gpt-5-mini', [], 100, 0.7)).not.toHaveProperty('temperature');
    expect(chatBody('gpt-4o-mini', [], 100, 0.7)).toMatchObject({ temperature: 0.7, max_completion_tokens: 100 });
  });

  it('reads the answer, and treats an empty one as a failure', async () => {
    expect(chatText({ choices: [{ message: { content: '  Hello  ' } }] })).toBe('Hello');
    expect(chatText({ choices: [] })).toBeNull();
    const seen: { url?: string; init?: RequestInit } = {};
    const text = await chat({ apiKey: 'k', fetchImpl: fakeFetch(200, { choices: [{ message: { content: 'Welcome' } }] }, seen) }, 'gpt-4o-mini', [{ role: 'user', content: 'hi' }], 50);
    expect(text).toBe('Welcome');
    expect(seen.url).toMatch(/\/chat\/completions$/);
    expect((seen.init?.headers as Record<string, string>).authorization).toBe('Bearer k');
    await expect(chat({ apiKey: 'k', fetchImpl: fakeFetch(200, { choices: [{ message: { content: '' } }] }) }, 'gpt-4o-mini', [], 50)).rejects.toThrow('empty');
  });

  it("reports the provider's error without the request", async () => {
    await expect(listModels({ apiKey: 'bad', fetchImpl: fakeFetch(401, { error: { message: 'Incorrect API key' } }) })).rejects.toMatchObject({ status: 401, message: 'Incorrect API key' });
  });

  it('returns base64 pictures and moderation categories', async () => {
    expect(await image({ apiKey: 'k', fetchImpl: fakeFetch(200, { data: [{ b64_json: 'QUJD' }] }) }, 'gpt-image-1', 'a garden')).toBe('QUJD');
    const mod = await moderate({ apiKey: 'k', fetchImpl: fakeFetch(200, { results: [{ flagged: true, categories: { harassment: true, violence: false } }] }) }, 'x');
    expect(mod).toEqual({ flagged: true, categories: ['harassment'] });
  });
});

describe('Staff sessions', () => {
  it('signs a session that verifies, and refuses tampered or expired ones', async () => {
    const t = await signStaff('secret', 'bisi', 1_797_000_000_000);
    expect(await verifyStaff('secret', t, 1_797_000_000_001)).toBe('bisi');
    expect(await verifyStaff('other', t, 1_797_000_000_001)).toBeNull();
    expect(await verifyStaff('secret', t.replace('bisi', 'femi'), 1_797_000_000_001)).toBeNull();
    expect(await verifyStaff('secret', t, 1_797_000_000_000 + 13 * 3600_000)).toBeNull();
    expect(await verifyStaff('secret', 42, 0)).toBeNull();
  });

  it('gives pastoral notes and sending only to the lead and the pastor', () => {
    const lead = staffRole({ role: 'Red Carpet lead' });
    const pastor = staffRole({ role: 'Pastoral care', pastoral: true });
    const specialist = staffRole({ role: 'Red Carpet specialist' });
    expect([lead, pastor, specialist]).toEqual(['lead', 'pastor', 'specialist']);
    expect(seesPastoral(specialist)).toBe(false);
    expect(seesPastoral(pastor)).toBe(true);
    expect(canManage(lead)).toBe(true);
    expect(canManage(null)).toBe(false);
  });

  it('makes table-safe, stable record keys', async () => {
    const a = await recordKey('lease', 'person:with spaces/and__underscores');
    expect(a).toMatch(/^lease-[0-9a-f]{32}$/);
    expect(await recordKey('lease', 'person:with spaces/and__underscores')).toBe(a);
  });

  it('keeps quiet hours from 9pm to 7am Lagos time', () => {
    expect(inQuietHours(Date.parse('2026-12-12T20:30:00Z'))).toBe(true); // 21:30 Lagos
    expect(inQuietHours(Date.parse('2026-12-12T05:30:00Z'))).toBe(true); // 06:30 Lagos
    expect(inQuietHours(Date.parse('2026-12-12T09:00:00Z'))).toBe(false); // 10:00 Lagos
  });
});

describe('Broadcasts', () => {
  it('uses only a complete labelled draft', () => {
    const ok = 'TITLE: Breakfast on Saturday\nBODY: Men, join us for breakfast at 8am in the church hall.\nALT: A table set for breakfast\nEND';
    expect(parseBroadcastDraft(ok)).toEqual({ title: 'Breakfast on Saturday', body: 'Men, join us for breakfast at 8am in the church hall.', alt: 'A table set for breakfast' });
    expect(parseBroadcastDraft(ok.replace('\nEND', ''))).toBeNull();
    expect(parseBroadcastDraft('TITLE: Hi\nEND')).toBeNull();
  });

  it('reaches everyone, or only the members of one hub', () => {
    const members = [
      { id: 'a', hubs: ['yaba'] },
      { id: 'b', hubs: [] },
    ];
    expect(audienceOf(members, 'all', null).map(m => m.id)).toEqual(['a', 'b']);
    expect(audienceOf(members, 'hub', 'yaba').map(m => m.id)).toEqual(['a']);
    expect(audienceOf(members, 'hub', null)).toEqual([]);
  });
});
