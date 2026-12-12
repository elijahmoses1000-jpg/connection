import { describe, expect, it } from 'vitest';
import samples from './fixtures/sample-visitors.json';
import { checkText, normalizePhrase } from '../shared/moderation';

describe('word filter (adapted from BiblioX)', () => {
  it('undoes common evasions', () => {
    expect(normalizePhrase('Ñ1ce  W0RK')).toBe('nice work');
    expect(checkText('f u c k this')?.category).toBe('language');
    expect(checkText('sh1t')?.category).toBe('language');
    expect(checkText('fuuuuck')?.category).toBe('language');
  });

  it('does not flag ordinary words that contain a blocked root', () => {
    for (const ok of [
      'Hancock Road',
      'grape juice',
      'Scunthorpe',
      'I love worship and the keyboard',
      'Dickson from Yaba',
      '',
      null,
    ]) {
      expect(checkText(ok)).toBeNull();
    }
    for (const s of samples)
      expect(checkText(s.visitor.hopingToFind)).toBeNull();
  });

  it('treats harm words as a care concern, not bad language', () => {
    expect(checkText('Some days I want to end my life')?.category).toBe('care');
    expect(checkText('He said I will kill you')?.category).toBe('care');
  });
});
