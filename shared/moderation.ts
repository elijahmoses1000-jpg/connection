/**
 * Word filter adapted from BiblioX (backend/moderation.ts, lexicon gate only).
 *
 * BiblioX runs this deterministic gate before an AI classifier. Connection
 * Matters keeps only the deterministic part:
 *   - "language": profanity, after undoing common evasions (l33t, s p a c i n g,
 *     repeated letters, accents). Used to stop an approved welcome message
 *     from containing it.
 *   - "care": threats, self-harm or abuse words. In a visitor's own note these
 *     are a possible disclosure, not misconduct: the note is kept away from AI
 *     and the suggestion is marked sensitive so a person reads it first.
 * It never rejects a visitor's form. A word list misses things; people still review.
 */

export type FilterHit = { category: 'language' | 'care'; reason: string };

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
  '+': 't',
};

function collapseRuns(value: string): string {
  return value.replace(/(.)\1+/g, '$1');
}

export function normalizePhrase(input: string): string {
  let value = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  value = value.replace(/[013456789@$!|+]/g, c => LEET[c] ?? c);
  value = value.replace(/[^a-z\s]/g, ' ');
  // "f u c k" -> "fuck"
  value = value.replace(/\b(?:[a-z]\s){2,}[a-z]\b/g, run =>
    run.replace(/\s+/g, '')
  );
  return value.replace(/\s+/g, ' ').trim();
}

const LANGUAGE_ROOTS = [
  'fuck',
  'fuk',
  'shit',
  'bullshit',
  'bitch',
  'bastard',
  'cunt',
  'asshole',
  'arsehole',
  'dickhead',
  'motherfucker',
  'wanker',
  'twat',
  'slut',
  'whore',
  'jackass',
  'douchebag',
  'nigga',
  'faggot',
  'retard',
];

const LANGUAGE_PATTERNS = LANGUAGE_ROOTS.map(
  root =>
    new RegExp(`\\b${collapseRuns(root)}(?:s|es|ed|er|ers|ing|in|y|z)?\\b`)
);

const CARE_PATTERNS = [
  /\brape[ds]?\b/,
  /\bkys\b/,
  /\bkill (?:your|him|her|them|these|those)\b/,
  /\bi will (?:kill|hurt|destroy|end) you\b/,
  /\byou should (?:die|kill yourself)\b/,
  /\bgo (?:and )?die\b/,
  /\bkill (?:my|your)self\b/,
  /\b(?:end|take) my (?:own )?life\b/,
  /\bsuicid/,
];

export function checkText(text: string | null | undefined): FilterHit | null {
  if (!text) return null;
  const phrase = normalizePhrase(text);
  if (!phrase) return null;
  if (CARE_PATTERNS.some(p => p.test(phrase))) {
    return {
      category: 'care',
      reason: 'may describe harm or a safety concern',
    };
  }
  const collapsed = collapseRuns(phrase);
  if (LANGUAGE_PATTERNS.some(p => p.test(collapsed))) {
    return { category: 'language', reason: 'contains offensive language' };
  }
  return null;
}
