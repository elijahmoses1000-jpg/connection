/**
 * Voice-note languages, and how much open speech data exists for each, from the AfriSpeech Selector catalogue
 * (github.com/AfriSpeech/afrispeech-selector, CC-BY-4.0; each dataset keeps its own licence).
 *
 * The hours are the Nigerian-language rows of afrispeech_selector/data/catalog.tsv (AfriSpeech, Google WAXAL and
 * Open Bible). They are what a team could use to train or fine-tune an on-device model for these languages; the app
 * does not download any of it. The browser's own on-device speech decides what works today.
 */
export interface SpeechLang {
  /** The app's language code (shared/member.ts LANGUAGES). */
  id: 'en' | 'pcm' | 'yo' | 'ig' | 'ha';
  name: string;
  /** Speech tags to try on the device, best first. */
  tags: string[];
  /** Open speech data in the catalogue, in hours, by dataset. Empty when the catalogue has none. */
  data: { dataset: string; hours: number }[];
}

export const SPEECH_LANGS: SpeechLang[] = [
  { id: 'en', name: 'English', tags: ['en-NG', 'en-GB', 'en-US'], data: [] },
  {
    id: 'pcm',
    name: 'Naija Pidgin',
    tags: ['pcm-NG', 'en-NG'],
    data: [
      { dataset: 'AfriSpeech', hours: 21.09 },
      { dataset: 'WAXAL', hours: 12.29 },
    ],
  },
  {
    id: 'yo',
    name: 'Yorùbá',
    tags: ['yo-NG', 'yo'],
    data: [
      { dataset: 'Open Bible', hours: 95.84 },
      { dataset: 'WAXAL', hours: 16.1 },
      { dataset: 'AfriSpeech', hours: 14.19 },
    ],
  },
  {
    id: 'ig',
    name: 'Igbo',
    tags: ['ig-NG', 'ig'],
    data: [
      { dataset: 'Open Bible', hours: 119.02 },
      { dataset: 'AfriSpeech', hours: 38.07 },
      { dataset: 'WAXAL', hours: 11.78 },
    ],
  },
  {
    id: 'ha',
    name: 'Hausa',
    tags: ['ha-NG', 'ha'],
    data: [
      { dataset: 'Open Bible', hours: 83.64 },
      { dataset: 'AfriSpeech', hours: 28.37 },
      { dataset: 'WAXAL', hours: 12.15 },
    ],
  },
];

export const speechLang = (id: string | null | undefined): SpeechLang => SPEECH_LANGS.find(l => l.id === id) ?? SPEECH_LANGS[0];

/** Total open hours for a language, rounded to whole hours. */
export const openHours = (l: SpeechLang) => Math.round(l.data.reduce((n, d) => n + d.hours, 0));

/** The note shown when the phone has no on-device model for a language yet. */
export function noModelNote(l: SpeechLang): string {
  if (l.id === 'en' || !l.data.length) return 'This browser cannot turn speech into text on the device, so voice notes are off. Typing works as usual.';
  return (
    `This phone has no on-device ${l.name} voice model yet, so voice notes are off for ${l.name}. ` +
    `About ${openHours(l)} hours of open ${l.name} speech (${l.data.map(d => d.dataset).join(', ')}) could train one. Typing works as usual.`
  );
}
