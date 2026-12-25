import { describe, expect, it } from 'vitest';
import { applyCustomWords, cleanSpoken, collapseStutters, removeFillers, soundex } from '../shared/dictation';
import { SPEECH_LANGS, noModelNote, openHours, speechLang } from '../shared/speech-data';
import { LANGUAGES } from '../shared/member';

describe('spoken-note clean-up (ported from Handy)', () => {
  it('fixes church words, keeping punctuation and case', () => {
    expect(applyCustomWords('she came with the red carpet team at water brook, then left')).toBe(
      'she came with the Red Carpet team at WaterBrook, then left',
    );
    expect(applyCustomWords('Twb welcomed her')).toBe('TWB welcomed her');
    expect(applyCustomWords('she lives in icky oh i.')).toBe('she lives in Ikoyi.');
  });

  it('leaves ordinary words alone', () => {
    const plain = 'the tub and the tab were by the lake near the market with tea and a baby carriage';
    expect(applyCustomWords(plain)).toBe(plain);
  });

  it('removes fillers and passes a capital on', () => {
    expect(removeFillers('Um, so we prayed for her.').trim()).toBe('So we prayed for her.');
    expect(cleanSpoken('she uh lives in hmm Ikeja')).toBe('she lives in Ikeja');
    expect(cleanSpoken('um she came')).toBe('she came');
  });

  it('collapses stutters of three or more', () => {
    expect(collapseStutters('I I I I think so so')).toBe('I think so so');
  });

  it('computes American Soundex', () => {
    expect(soundex('Robert')).toBe('R163');
    expect(soundex('Ashcraft')).toBe('A261');
    expect(soundex('Tymczak')).toBe('T522');
  });
});


describe('voice-note languages (AfriSpeech Selector catalogue)', () => {
  it('covers every app language and tries Nigerian English first', () => {
    for (const l of LANGUAGES) expect(SPEECH_LANGS.some(s => s.id === l.id)).toBe(true);
    expect(speechLang('en').tags[0]).toBe('en-NG');
    expect(speechLang('nope').id).toBe('en');
  });
  it('states the open data honestly', () => {
    expect(openHours(speechLang('ig'))).toBe(169);
    expect(noModelNote(speechLang('yo'))).toContain('126 hours');
    expect(noModelNote(speechLang('en'))).not.toContain('hours');
  });
});
