// Clean-up for spoken notes. Ported from Handy (github.com/cjpais/handy,
// MIT licence, src-tauri/src/audio_toolkit/text.rs): custom-word correction,
// filler-word removal and stutter collapsing. The speech itself is turned into
// text by the browser, on the device; this file only tidies that text.

/** Church words the recogniser often gets wrong. Kept short: each extra word is another chance of a false match. */
export const CHURCH_WORDS = ['TWB', 'WaterBrook', 'Red Carpet', 'Ikoyi', 'Oniru'];

/** Handy's default similarity threshold (0 is an exact match). */
export const WORD_THRESHOLD = 0.18;

const isAsciiAlnum = (s: string) => s.length > 0 && /^[a-z0-9]+$/i.test(s);
const isAsciiAlpha = (s: string) => s.length > 0 && /^[a-z]+$/i.test(s);
const matchKey = (word: string) => word.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

const SOUNDEX: Record<string, string> = {
  b: '1', f: '1', p: '1', v: '1',
  c: '2', g: '2', j: '2', k: '2', q: '2', s: '2', x: '2', z: '2',
  d: '3', t: '3', l: '4', m: '5', n: '5', r: '6',
};

/** American Soundex: first letter plus three digits. */
export function soundex(word: string): string {
  const w = word.toLowerCase();
  let code = w[0].toUpperCase();
  let last = SOUNDEX[w[0]] ?? '';
  for (let i = 1; i < w.length && code.length < 4; i++) {
    const c = w[i];
    const d = SOUNDEX[c];
    if (d && d !== last) code += d;
    if (c !== 'h' && c !== 'w') last = d ?? '';
  }
  return code.padEnd(4, '0');
}

interface Key { word: string; key: string }

function keysFor(words: string[]): Key[] {
  const keys: Key[] = [];
  for (const word of words) {
    const key = matchKey(word);
    if (isAsciiAlnum(key)) keys.push({ word, key });
    if (word.includes('&')) {
      const expanded = matchKey(word.replace(/&/g, ' and '));
      if (isAsciiAlnum(expanded) && expanded !== key) keys.push({ word, key: expanded });
    }
  }
  return keys;
}

function bestAt(words: string[], i: number, keys: Key[], threshold: number) {
  let best: { n: number; word: string; score: number } | null = null;
  for (let n = 3; n >= 1; n--) {
    if (i + n > words.length) continue;
    const gram = words.slice(i, i + n);
    // Never join words across a comma or full stop.
    if (gram.slice(0, -1).some(w => splitPunctuation(w)[2] !== '')) continue;
    const hit = bestMatch(gram.map(matchKey).join(''), keys, threshold);
    if (hit && (!best || hit.score < best.score)) best = { n, ...hit };
  }
  return best;
}

function bestMatch(candidate: string, keys: Key[], threshold: number): { word: string; score: number } | null {
  if (!isAsciiAlnum(candidate) || candidate.length > 50) return null;
  let best: { word: string; score: number } | null = null;
  for (const { word, key } of keys) {
    const maxLen = Math.max(candidate.length, key.length);
    // Short words ("tub", "tab") are too easy to mistake: they must match exactly. (Added; not in Handy.)
    if (Math.min(candidate.length, key.length) < 5 && candidate !== key) continue;
    // Lengths more than 25% apart (at least 2 letters) never match.
    if (Math.abs(candidate.length - key.length) > Math.max(maxLen * 0.25, 2)) continue;
    const distance = maxLen > 0 ? levenshtein(candidate, key) / maxLen : 1;
    const sameSound = isAsciiAlpha(candidate) && isAsciiAlpha(key) && soundex(candidate) === soundex(key);
    const score = sameSound ? distance * 0.3 : distance;
    if (score < threshold && (!best || score < best.score)) best = { word, score };
  }
  return best;
}

function splitPunctuation(word: string): [string, string, string] {
  const start = word.search(/[\p{L}\p{N}]/u);
  if (start < 0) return [word, '', ''];
  let end = word.length;
  while (end > start && !/[\p{L}\p{N}]/u.test(word[end - 1])) end--;
  return [word.slice(0, start), word.slice(start, end), word.slice(end)];
}

function keepCase(original: string, replacement: string): string {
  const letters = original.replace(/[^\p{L}]/gu, '');
  if (letters.length > 1 && letters === letters.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

/** Swaps near-misses ("water brook", "red copper") for the exact church word, keeping punctuation. */
export function applyCustomWords(text: string, custom: string[] = CHURCH_WORDS, threshold = WORD_THRESHOLD): string {
  if (!custom.length) return text;
  const keys = keysFor(custom);
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    let best = bestAt(words, i, keys, threshold);
    // Do not swallow a word in front ("at water brook"): if the match starting
    // one word later is closer, keep this word as it is. (Added; not in Handy.)
    if (best && best.n > 1 && splitPunctuation(words[i])[2] === '') {
      const next = bestAt(words, i + 1, keys, threshold);
      if (next && next.score < best.score) best = null;
    }
    if (best) {
      const prefix = splitPunctuation(words[i])[0];
      const suffix = splitPunctuation(words[i + best.n - 1])[2];
      out.push(prefix + keepCase(splitPunctuation(words[i])[1], best.word) + suffix);
      i += best.n;
    } else {
      out.push(words[i]);
      i += 1;
    }
  }
  return out.join(' ');
}

const FILLERS = ['uh', 'uhm', 'umm', 'uhh', 'uhhh', 'ehh', 'ehm', 'ahm', 'hmm', 'hm', 'mmm', 'um', 'ah', 'eh'];

/** Drops English fillers ("um", "uh", "hmm"); a capital at the start of a sentence moves to the next word. */
export function removeFillers(text: string): string {
  let result = text;
  for (const filler of FILLERS) {
    const pattern = new RegExp(`\\b${filler}\\b[,.]?`, 'gi');
    let kept = '';
    let resume = 0;
    let owed = false;
    const push = (segment: string) => {
      if (owed) {
        const at = segment.search(/[\p{L}\p{N}]/u);
        if (at >= 0) {
          owed = false;
          kept += segment.slice(0, at) + segment[at].toUpperCase() + segment.slice(at + 1);
          return;
        }
      }
      kept += segment;
    };
    for (const m of result.matchAll(pattern)) {
      push(result.slice(resume, m.index));
      const opensSentence = /(^|[.!?…])$/.test(kept.trimEnd());
      if (/^\p{Lu}/u.test(m[0]) && opensSentence) owed = true;
      resume = m.index + m[0].length;
    }
    push(result.slice(resume));
    result = kept;
  }
  return result;
}

/** "I I I I think" becomes "I think" (three or more repeats only). */
export function collapseStutters(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const lower = words[i].toLowerCase();
    let count = 1;
    if (/^\p{L}+$/u.test(lower)) while (i + count < words.length && words[i + count].toLowerCase() === lower) count++;
    out.push(words[i]);
    i += count >= 3 ? count : 1;
  }
  return out.join(' ');
}

/** The whole clean-up, in Handy's order: fillers, stutters and spaces, then church words. */
export function cleanSpoken(text: string, custom: string[] = CHURCH_WORDS): string {
  const tidy = collapseStutters(removeFillers(text)).replace(/\s{2,}/g, ' ').trim();
  return applyCustomWords(tidy, custom);
}
