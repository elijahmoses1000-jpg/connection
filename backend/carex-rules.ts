// The parts of CareX, the hub post check and the report draft that need no AI, so they can be tested locally.
import { checkText } from '../shared/moderation';

const PRAYER_OR_CARE = /\b(pray|prayer|praying|depress|suicid|abuse|grief|griev|bereave|died|death|divorce|sick|hospital|lonely|anxious|anxiety|panic|hurt|afraid|scared|struggl)/i;

/** Where a CareX message goes: a person (care), a gentle refusal (language), or the AI. */
export function carexRoute(message: string): 'care' | 'language' | 'ai' {
  const hit = checkText(message);
  if (hit?.category === 'care' || PRAYER_OR_CARE.test(message)) return 'care';
  if (hit?.category === 'language') return 'language';
  return 'ai';
}

/** The first gate for hub posts. null means: ask the AI classifier next. */
export function postPreCheck(text: string): { allowed: false; category: string; care: boolean } | null {
  const hit = checkText(text);
  if (hit?.category === 'language') return { allowed: false, category: 'vulgar_language', care: false };
  if (hit?.category === 'care') return { allowed: false, category: 'care', care: true };
  if (/(\+?234|0)[789][01]\d{8}\b/.test(text.replace(/[\s-]/g, ''))) return { allowed: false, category: 'personal_data', care: false };
  return null;
}

export interface ReportDraft {
  headline: string;
  summary: string;
  wins: string[];
  risks: string[];
  actions: string[];
  source: 'ai' | 'rules';
}

/** Reads the labelled-line report answer. A cut-off or incomplete answer returns null, so the rules take over. */
export function parseReport(text: string): ReportDraft | null {
  const out: ReportDraft = { headline: '', summary: '', wins: [], risks: [], actions: [], source: 'ai' };
  let ended = false;
  for (const line of text.split('\n')) {
    const [tag, ...rest] = line.split('|');
    const key = tag.trim().toUpperCase();
    const value = rest.join('|').trim();
    if (key === 'END') ended = true;
    else if (key === 'HEADLINE') out.headline = value;
    else if (key === 'SUMMARY') out.summary = value;
    else if (key === 'WIN' && value) out.wins.push(value);
    else if (key === 'RISK' && value) out.risks.push(value);
    else if (key === 'ACTION' && value) out.actions.push(value);
  }
  if (!ended || !out.headline || !out.summary || out.wins.length === 0 || out.actions.length === 0) return null;
  return { ...out, wins: out.wins.slice(0, 4), risks: out.risks.slice(0, 3), actions: out.actions.slice(0, 4) };
}

export interface Dose {
  title: string;
  word: string;
  step: string;
  affirm: string;
  source: 'ai' | 'rules';
}

/** Reads the labelled-line Daily Dose. Incomplete answers return null so the fixed words are used. */
export function parseDose(text: string): Dose | null {
  const out: Dose = { title: '', word: '', step: '', affirm: '', source: 'ai' };
  let ended = false;
  for (const line of text.split('\n')) {
    const [tag, ...rest] = line.split('|');
    const key = tag.trim().toUpperCase();
    const value = rest.join('|').trim();
    if (key === 'END') ended = true;
    else if (key === 'TITLE') out.title = value;
    else if (key === 'WORD') out.word = value;
    else if (key === 'STEP') out.step = value;
    else if (key === 'AFFIRM') out.affirm = value;
  }
  if (!ended || !out.title || !out.word || !out.affirm) return null;
  if (out.affirm.length > 90) out.affirm = `${out.affirm.slice(0, 87).trim()}...`;
  return out;
}

const DOSE_FALLBACK: Record<string, { title: string; word: string; step: string }> = {
  Grateful: { title: 'Gratitude grows', word: 'What you thank God for, you begin to see more of. Your thankful heart is already changing the room around you.', step: 'Tell one person today why you are grateful for them.' },
  Hopeful: { title: 'Hold on to that hope', word: 'Hope is not wishful thinking; it is leaning forward into what God has promised. Keep leaning.', step: 'Write down one thing you are trusting God for this week.' },
  Joyful: { title: 'Share the joy', word: 'Joy grows when it is shared. Someone near you needs the light you are carrying today.', step: 'Send an encouraging message to someone who came to mind.' },
  Tired: { title: 'Rest is holy too', word: 'You do not have to earn your worth by being busy. Even on a slow day, you are deeply valued and still made for more.', step: 'Take ten quiet minutes today and breathe slowly.' },
  Stretched: { title: 'One thing at a time', word: 'You are carrying a lot, and that is not a sign of failure. Grace meets you in the next small step, not the whole staircase.', step: 'Pick the one task that matters most and start there.' },
  Anxious: { title: 'You are held', word: 'Worry tells you everything depends on you. It does not. You are held, and you do not walk this road alone.', step: 'Name what worries you, then hand it to God in one sentence.' },
  Lonely: { title: 'You belong here', word: 'Feeling alone does not mean you are alone. There is a family at TWB that is glad you exist.', step: 'Open a hub and say hello to someone today.' },
  Unsure: { title: 'Clarity comes as you walk', word: 'You do not need every answer to take the next faithful step. Direction often shows up on the way.', step: 'Ask CareX or a friend one honest question today.' },
};

export function fallbackDose(firstName: string, mood: string | null): Dose {
  const pick = DOSE_FALLBACK[mood ?? ''] ?? {
    title: 'Made for more',
    word: 'You are not here by accident. God sees you, knows your name, and has more for you than you can see today.',
    step: 'Do one kind thing for someone without being asked.',
  };
  return { ...pick, affirm: `${firstName}, you are made for more.`, source: 'rules' };
}
