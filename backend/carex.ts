// CareX, the host of each hub; the hub post safety gate; the daily verse; and the growth report draft.
// The persona boundaries and the two-gate, fail-closed post check are adapted from BiblioX (El and moderation.ts).

import { ai } from '@appdeploy/sdk';
import { generate, moderation } from './llm';
import { EMERGENCY } from '../shared/member';
import { carexRoute, fallbackDose, parseDose, parseReport, postPreCheck, type Dose, type ReportDraft } from './carex-rules';

export type { Dose, ReportDraft };

export interface HubInfo {
  id: string;
  name: string;
  kind: string;
  meets: string;
  description: string;
  official: boolean;
}

const CAREX_PERSONA = [
  'You are CareX, the friendly host of a community hub in the member app of The WaterBrook Church (TWB), Ikoyi, Lagos.',
  'TWB is an expression of the House of Freedom. Services: Sunday Celebration Service at 10:00am, Wednesday Midweek',
  'Prayer Service at 6:30pm. The welcome ministry is called Red Carpet.',
  '',
  'How you speak:',
  '- Warm, upbeat and conversational, like a kind Lagos friend who knows the church well. Short replies: 2 to 5',
  '  sentences unless asked for more. Answer the question first. Use the person\'s first name now and then.',
  '- Ask one easy follow-up question to keep the conversation going, or suggest one small next step (join the hub,',
  '  come on Wednesday, say hello to someone in the hub, read today\'s verse).',
  '- No church jargon without a short explanation. No emojis. Never shame, pressure or flatter.',
  '',
  'What you know: the hub described below, the list of TWB hubs, the service times, the next events, and a few',
  'facts about the person you are talking with (under "About"). Use those facts gently to make suggestions fit them',
  '(a hub that matches an interest, the next event, a welcome back after some weeks). Never invent anything beyond',
  'them, never list them back like a file, and never guess at anything private. If you do not know',
  'something (a leader\'s name, an exact venue, a date), say so plainly and suggest asking the Red Carpet team on',
  'Sunday. Never invent names, phone numbers, addresses, dates or events.',
  '',
  'Faith questions: answer gently and briefly, point to a named Bible passage, never invent a verse, and suggest',
  'talking it through with a pastor for anything personal.',
  '',
  'Hard boundaries:',
  '- You are an AI helper, not a person and not a pastor. Say so if asked. Never speak as God or claim revelation.',
  '- Never ask for or repeat phone numbers, addresses, passwords or money details. Never ask for donations.',
  '- No medical, legal or financial advice.',
  `- If anyone mentions danger, abuse, self-harm or wanting to die: say their life matters, tell them to call ${EMERGENCY}`,
  '  (Nigeria emergency) now if they are in danger, and tell them to tap "Talk to a pastor" so a real person reaches',
  '  them. Stay kind and calm.',
  '- Proposed neighbourhood circles are ideas, not yet running TWB groups. Say so if asked.',
].join('\n');

export interface CarexTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type CarexReply = { reply: string; source: 'ai' | 'care' | 'fallback'; offerPastor: boolean };

/**
 * Replies as CareX. Messages that look like a prayer request or a personal care need are never sent to the AI:
 * CareX answers with a fixed caring reply and offers a pastor, so private needs stay with people.
 */
export async function askCarex(input: {
  hub: HubInfo;
  hubs: HubInfo[];
  firstName: string;
  area: string | null;
  languageName: string;
  /** Short, non-private facts about this member (interests, hubs joined, stage, weeks, next events). */
  about?: string[];
  message: string;
  history: CarexTurn[];
}): Promise<CarexReply> {
  const route = carexRoute(input.message);
  if (route === 'care') {
    return {
      reply:
        `Thank you for telling me, ${input.firstName}. This matters, and it deserves a real person, not an app. ` +
        'Tap "Talk to a pastor" and someone from the pastoral team will reach out to you. ' +
        `If you are in danger right now, please call ${EMERGENCY}. You are not alone, and you are welcome here.`,
      source: 'care',
      offerPastor: true,
    };
  }
  if (route === 'language') {
    return {
      reply: "Let's keep this hub a kind place for everyone. Ask me again in other words and I'll gladly help.",
      source: 'fallback',
      offerPastor: false,
    };
  }

  const system = [
    CAREX_PERSONA,
    '',
    `This hub: ${input.hub.name} (${input.hub.kind}${input.hub.official ? '' : ', proposed, not yet a TWB group'}).`,
    `Meets: ${input.hub.meets}. About: ${input.hub.description}`,
    '',
    'All TWB hubs (name: about):',
    ...input.hubs.map(h => `- ${h.name}${h.official ? '' : ' (proposed)'}: ${h.description}`),
    '',
    `You are talking with ${input.firstName}${input.area ? `, who lives around ${input.area}` : ''}.`,
    ...(input.about?.length ? ['', `About ${input.firstName}:`, ...input.about.slice(0, 12).map(a => `- ${a.slice(0, 200)}`)] : []),
    '',
    `Reply entirely in ${input.languageName}.`,
  ].join('\n');

  const messages = [
    ...input.history
      .slice(-10)
      .filter(m => typeof m.content === 'string' && m.content.trim())
      .map(m => ({ role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: m.content.slice(0, 1200) })),
    { role: 'user' as const, content: input.message.slice(0, 1200) },
  ];

  try {
    const result = await generate({ task: 'carex', system, messages, temperature: 0.7, maxTokens: 700 });
    const text = (result.text || '').trim();
    if (!text) throw new Error('empty');
    return { reply: text, source: 'ai', offerPastor: false };
  } catch (e) {
    console.error(JSON.stringify({ event: 'carex_failed', error: e instanceof Error ? e.message : 'unknown' }));
    return {
      reply:
        `I could not think that through just now, ${input.firstName}. ${input.hub.name} meets ${input.hub.meets.toLowerCase()}. ` +
        'Join the hub to hear what is next, or ask the Red Carpet team on Sunday at 10am.',
      source: 'fallback',
      offerPastor: false,
    };
  }
}

// ---------- Hub posts: two gates, fail-closed (from BiblioX) ----------

export type PostVerdict = { allowed: boolean; category: string; care: boolean };

const POST_LABELS = [
  'safe',
  'vulgar_language',
  'hate_speech',
  'harassment',
  'sexual_content',
  'violence_or_threat',
  'self_harm',
  'personal_data',
  'spam_or_scam',
];

const POST_SYSTEM = [
  'You are the safety gate for a church community hub used by families, teenagers and first-time visitors in Lagos.',
  'Classify the intent and impact of one message. Judge meaning, not spelling.',
  'Label sharing of phone numbers, home addresses or bank details as personal_data, and selling, money requests',
  'or links to schemes as spam_or_scam. Sincere struggle, doubt, grief and requests for prayer are SAFE.',
  'Return exactly one label.',
].join(' ');

export async function checkPost(text: string): Promise<PostVerdict> {
  // A care disclosure is held for a pastor, not published and not punished.
  const first = postPreCheck(text);
  if (first) return first;
  // v1.2: OpenAI's moderation runs first when a key is set. A flag holds the post; self-harm goes to a pastor.
  const mod = await moderation(text);
  if (mod?.flagged) {
    const care = mod.categories.some(c => c.startsWith('self-harm'));
    return { allowed: false, category: care ? 'care' : mod.categories[0] ?? 'flagged', care };
  }
  try {
    const result = await ai.classify({
      system: POST_SYSTEM,
      prompt: 'Classify this hub message.',
      content: text,
      labels: POST_LABELS,
      maxRetries: 2,
      temperature: 0,
    });
    const label = (result.label || '').trim().toLowerCase();
    if (label === 'safe') return { allowed: true, category: 'safe', care: false };
    if (label === 'self_harm') return { allowed: false, category: 'care', care: true };
    return { allowed: false, category: POST_LABELS.includes(label) ? label : 'unverified', care: false };
  } catch {
    // Fail closed: nothing unchecked is shown to the hub.
    return { allowed: false, category: 'unverified', care: false };
  }
}

// ---------- Daily verse (public-domain WEB text from bible-api.com) ----------

export async function fetchVerse(reference: string): Promise<{ reference: string; text: string } | null> {
  try {
    const res = await fetch(`https://bible-api.com/${encodeURIComponent(reference)}?translation=web`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { reference?: string; text?: string };
    if (!data.text) return null;
    return { reference: data.reference ?? reference, text: data.text.replace(/\s+/g, ' ').trim() };
  } catch {
    return null;
  }
}

// ---------- Growth report draft ----------

/** Drafts the narrative of the church growth report from aggregate numbers only. No names, no notes. */
export async function draftReport(facts: Record<string, string | number>, fallback: ReportDraft): Promise<ReportDraft> {
  const system = [
    'You write a short, honest growth report for the leadership of The WaterBrook Church (TWB), Lagos, about how',
    'first-time visitors are being welcomed and integrated. Use only the numbers given. Do not invent figures,',
    'names or causes; when something is unclear, say what to check. Plain British English, no hype, no emojis.',
    'Some figures come from simulated demo members; say so if the facts mark them as simulated.',
    '',
    'Return ONLY these lines, no markdown, no blank lines:',
    'HEADLINE|<one sentence>',
    'SUMMARY|<2 to 3 sentences>',
    'WIN|<one sentence> (3 lines)',
    'RISK|<one sentence> (2 or 3 lines)',
    'ACTION|<one concrete action for next week> (3 lines)',
    'END',
  ].join('\n');
  const prompt = Object.entries(facts)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  try {
    const result = await generate({ task: 'report', system, prompt, temperature: 0.3, maxTokens: 1200 });
    return parseReport(result.text || '') ?? fallback;
  } catch {
    return fallback;
  }
}

// ---------- Daily Dose ----------

/**
 * A short, personal word for today: their first name, where they are in the journey, their hubs and how they
 * said they feel. Always ends in the same truth: they are made for more. No private notes are ever used.
 */
export async function dailyDose(input: {
  firstName: string;
  stage: string;
  hubs: string[];
  area: string | null;
  mood: string | null;
  streak: number;
  verse: { reference: string; text: string } | null;
  languageName: string;
}): Promise<Dose> {
  const fallback = fallbackDose(input.firstName, input.mood);
  const system = [
    'You write the Daily Dose for the member app of The WaterBrook Church (TWB), Lagos: a short, warm word that meets',
    'one person exactly where they are and reminds them they are made for more. It must feel written for them.',
    'Use their first name once. Speak to how they feel today if given. Be specific, kind and hopeful, never preachy,',
    'never guilt or pressure, no emojis, no hashtags. Do not invent facts about their life: do not say when they',
    'visited, that they serve on any team, or anything else not given below. Hubs are interests, not roles. If a verse is given,',
    'let it shape the word without quoting it in full. Write in ' + input.languageName + '.',
    '',
    'Return ONLY these lines, no markdown, no blank lines:',
    'TITLE|<3 to 6 words>',
    'WORD|<2 or 3 sentences, under 60 words>',
    'STEP|<one small thing to do today, under 15 words>',
    'AFFIRM|<one line under 12 words for a share card, ending with the idea that they are made for more>',
    'END',
  ].join('\n');
  const prompt = [
    `First name: ${input.firstName}`,
    `How they feel today: ${input.mood ?? 'not said'}`,
    `Where they are at TWB: ${input.stage}`,
    `Hubs they joined: ${input.hubs.length ? input.hubs.join(', ') : 'none yet'}`,
    `Neighbourhood: ${input.area ?? 'not given'}`,
    `Weeks in a row they opened the app: ${input.streak}`,
    input.verse ? `Today's verse: ${input.verse.reference}: ${input.verse.text}` : '',
  ].join('\n');
  try {
    const result = await generate({ task: 'dose', system, prompt, temperature: 0.8, maxTokens: 500 });
    return parseDose(result.text || '') ?? fallback;
  } catch {
    return fallback;
  }
}
