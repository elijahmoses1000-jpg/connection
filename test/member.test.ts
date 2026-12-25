import { describe, expect, it } from 'vitest';
import { carexRoute, parseReport, postPreCheck } from '../backend/carex-rules';
import { AREA_CENTRES, memberCount, nearestArea, verseFor, weekStreak, words } from '../shared/member';

describe('the neighbourhood map', () => {
  it('finds the nearest neighbourhood from a point on the phone', () => {
    const [lat, lng] = AREA_CENTRES.Yaba;
    expect(nearestArea(lat + 0.002, lng - 0.002).area).toBe('Yaba');
    expect(nearestArea(6.6, 3.35).area).toBe('Ikeja');
  });

  it('says how far away someone outside Lagos is', () => {
    expect(nearestArea(9.06, 7.49).km).toBeGreaterThan(400); // Abuja
  });
});

describe('CareX routing', () => {
  it('keeps prayer and care needs away from the AI', () => {
    expect(carexRoute('Please pray for my mum, she is in hospital')).toBe('care');
    expect(carexRoute('I feel so lonely since I moved')).toBe('care');
  });

  it('sends ordinary questions to the AI', () => {
    expect(carexRoute('What time is the Wednesday service?')).toBe('ai');
    expect(carexRoute('How do I join Creatives? I play keyboard')).toBe('ai');
  });

  it('turns away abusive language without the AI', () => {
    expect(carexRoute('this is sh1t')).toBe('language');
  });
});

describe('hub posts', () => {
  it('never publishes a phone number', () => {
    expect(postPreCheck('call me on 0803 000 0001')?.category).toBe('personal_data');
    expect(postPreCheck('Excited for Sunday!')).toBeNull();
  });
});

describe('the growth report', () => {
  it('reads a complete labelled answer', () => {
    const r = parseReport('HEADLINE|Good week\nSUMMARY|Fine.\nWIN|One\nRISK|Two\nACTION|Three\nEND');
    expect(r?.headline).toBe('Good week');
    expect(r?.actions).toEqual(['Three']);
  });

  it('rejects a cut-off answer so the rules take over', () => {
    expect(parseReport('HEADLINE|Good week\nSUMMARY|Fine.\nWIN|One')).toBeNull();
  });
});

describe('member app basics', () => {
  it('gives everyone the same verse on the same day', () => {
    expect(verseFor('2026-12-13')).toBe(verseFor('2026-12-13'));
    expect(verseFor('2026-12-13')).not.toBe(verseFor('2026-12-14'));
  });

  it('counts a week streak back from this week', () => {
    expect(weekStreak(['2026-11-30', '2026-12-07'], '2026-12-07')).toBe(2);
    expect(weekStreak(['2026-11-23', '2026-12-07'], '2026-12-07')).toBe(1);
    expect(weekStreak([], '2026-12-07')).toBe(0);
  });

  it('falls back to English for words a translation does not have yet', () => {
    expect(words('yo').join).toBe('Darapọ̀');
    expect(words('yo').mapTitle).toBe(words('en').mapTitle);
  });
});

describe('member counts', () => {
  it('says one member, and many members', () => {
    expect(memberCount(1, words('en'))).toBe('1 member');
    expect(memberCount(12, words('en'))).toBe('12 members');
    expect(memberCount(1, { members: 'omo ijo' })).toBe('1 omo ijo');
  });
});
