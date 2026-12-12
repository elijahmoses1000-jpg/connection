import { describe, expect, it } from 'vitest';
import { findDuplicates, mergeFields, retentionCohorts, toCsv, weeklyDates } from '../backend/records';

const p = (id: string, first: string, last: string | null, phone: string | null, email: string | null) => ({ id, firstName: first, lastName: last, phoneE164: phone, email });

describe('Duplicates and merging', () => {
  it('pairs people who share a phone, an email or a full name, with the reasons', () => {
    const d = findDuplicates([
      p('1', 'Ada', 'Okafor', '+2348000000001', 'ada@example.com'),
      p('2', 'ada', 'okafor ', '+2348000000001', null),
      p('3', 'Tunde', null, null, 'ADA@example.com'),
      p('4', 'Bola', 'Ade', '+2348000000009', null),
    ]);
    expect(d).toContainEqual({ a: '1', b: '2', reasons: ['same phone', 'same name'] });
    expect(d).toContainEqual({ a: '1', b: '3', reasons: ['same email'] });
    expect(d.some(x => x.a === '4' || x.b === '4')).toBe(false);
  });

  it('keeps gaps filled, history joined and the more careful consent', () => {
    const base = { firstName: 'Ada', lastName: null, phoneE164: '+234', email: null, area: null, interests: ['Choir'], visits: ['2026-12-06T10:00:00Z'], createdAt: '2026-12-06T10:00:00Z', lastSeenAt: '2026-12-06T10:00:00Z', consents: { store: true, contact: true, push: true }, careFlag: false, prayerRequest: null as string | null };
    const other = { ...base, lastName: 'Okafor', email: 'a@x.com', interests: ['Media'], visits: ['2026-11-29T10:00:00Z'], createdAt: '2026-11-29T10:00:00Z', consents: { store: true, contact: false, push: true }, prayerRequest: 'Private' };
    const m = mergeFields(base, other);
    expect(m.lastName).toBe('Okafor');
    expect(m.interests).toEqual(['Choir', 'Media']);
    expect(m.visits).toHaveLength(2);
    expect(m.createdAt).toBe('2026-11-29T10:00:00Z');
    expect(m.consents.contact).toBe(false);
    expect(m.prayerRequest).toBe('Private');
  });
});

describe('Events and retention', () => {
  it('makes a weekly series of at most 12', () => {
    const d = weeklyDates('2026-12-13T09:00:00.000Z', 3);
    expect(d).toEqual(['2026-12-13T09:00:00.000Z', '2026-12-20T09:00:00.000Z', '2026-12-27T09:00:00.000Z']);
    expect(weeklyDates('2026-12-13T09:00:00.000Z', 50)).toHaveLength(12);
  });

  it('counts a return only from a recorded visit within 28 days', () => {
    const rows = retentionCohorts(
      [
        { id: 'a', createdAt: '2026-11-29T10:00:00Z', visits: ['2026-11-29T10:00:00Z', '2026-12-06T10:00:00Z'], stage: 'second_visit_completed' },
        { id: 'b', createdAt: '2026-11-29T11:00:00Z', visits: ['2026-11-29T11:00:00Z'], stage: 'integrated' },
        { id: 'c', createdAt: '2026-11-30T09:00:00Z', visits: [], stage: 'mon_tue_active' },
      ],
      [{ personId: 'c', serviceDate: '2026-12-02', kind: 'midweek' }],
      4,
      '2026-12-12'
    );
    const wk = rows.find(r => r.week === '2026-11-23')!;
    expect(wk).toEqual({ week: '2026-11-23', firstTimers: 2, returned: 1, midweek: 0, integrated: 1 });
    expect(rows.find(r => r.week === '2026-11-30')).toEqual({ week: '2026-11-30', firstTimers: 1, returned: 1, midweek: 1, integrated: 0 });
  });

  it('writes CSV that a spreadsheet cannot run as a formula', () => {
    expect(toCsv([{ name: '=HYPERLINK("x")', n: 2 }])).toBe('"name","n"\r\n"\'=HYPERLINK(""x"")","2"');
  });
});
