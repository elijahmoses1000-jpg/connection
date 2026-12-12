import { describe, expect, it } from 'vitest';
import { auditView, crmMetrics, type MetricTouch, type MetricVisitor } from '../backend/crm-metrics';

const NOW = Date.parse('2026-12-12T12:00:00Z');
const v = (id: string, createdAt: string, extra: Partial<MetricVisitor> = {}): MetricVisitor => ({
  id,
  createdAt,
  source: 'qr_connect',
  stage: 'welcomed',
  area: 'Lekki',
  captureMode: 'self_qr',
  ...extra,
});
const t = (personId: string, createdAt: string, outcome: MetricTouch['outcome'], extra: Partial<MetricTouch> = {}): MetricTouch => ({
  personId,
  createdAt,
  outcome,
  cycleWindow: 'mon_tue_pre_midweek',
  weekKey: '2026-12-07',
  channel: 'phone_call',
  volunteer: 'bisi',
  ...extra,
});
const base = { volunteers: [{ id: 'bisi', name: 'Bisi' }, { id: 'kelechi', name: 'Kelechi' }], today: '2026-12-12', nowMs: NOW };

describe('CRM metrics', () => {
  it('separates attempted, successful and confirmed touches, and counts people not rows', () => {
    const m = crmMetrics({
      ...base,
      range: 'all',
      visitors: [v('a', '2026-12-06T10:00:00Z'), v('b', '2026-12-06T10:00:00Z', { captureMode: 'lounge_assisted' })],
      touches: [
        t('a', '2026-12-07T09:00:00Z', 'voicemail_no_answer'),
        t('a', '2026-12-07T15:00:00Z', 'connected_warm'),
        t('a', '2026-12-08T09:00:00Z', 'confirmed_attending', { volunteer: 'kelechi' }),
        t('b', '2026-12-08T09:00:00Z', 'wrong_number'),
      ],
      attendance: [],
    });
    expect(m.cohort).toBe(2);
    expect(m.registration).toEqual({ selfQr: 1, lounge: 1, loungeShare: 50 });
    expect(m.touches).toMatchObject({ attempted: 4, successful: 2, successRate: 50, wrongNumbers: 1 });
    const monTue = m.waves.find(w => w.id === 'mon_tue_pre_midweek')!;
    expect(monTue).toMatchObject({ touches: 4, peopleAttempted: 2, peopleReached: 1, peopleConfirmed: 1 });
    expect(m.volunteers.map(x => x.name)).toEqual(['Bisi', 'Kelechi']);
  });

  it('completes a dated cycle only at the target, and never across weeks', () => {
    const m = crmMetrics({
      ...base,
      range: 'all',
      visitors: [v('a', '2026-11-29T10:00:00Z')],
      touches: [
        t('a', '2026-11-30T09:00:00Z', 'voicemail_no_answer', { weekKey: '2026-11-30' }),
        t('a', '2026-11-30T12:00:00Z', 'voicemail_no_answer', { weekKey: '2026-11-30' }),
        t('a', '2026-12-07T09:00:00Z', 'voicemail_no_answer', { weekKey: '2026-12-07' }),
      ],
      attendance: [],
    });
    expect(m.cycles).toEqual({ total: 2, complete: 0, completionRate: 0 });
  });

  it('a promise is not a visit: only a later check-in counts as coming back', () => {
    const m = crmMetrics({
      ...base,
      range: 'all',
      visitors: [v('a', '2026-12-06T10:00:00Z'), v('b', '2026-12-06T10:00:00Z')],
      touches: [t('a', '2026-12-07T09:00:00Z', 'confirmed_attending'), t('b', '2026-12-07T09:00:00Z', 'confirmed_attending')],
      attendance: [
        { personId: 'a', serviceDate: '2026-12-06', kind: 'sunday' }, // the first visit itself
        { personId: 'b', serviceDate: '2026-12-09', kind: 'midweek' },
      ],
    });
    expect(m.attendance).toMatchObject({ midweekAfterFirstVisit: 1, sundayAfterFirstVisit: 0, confirmed: 2, confirmedThenCame: 1, returnRate: 50 });
  });

  it('measures time to first contact and the 36-hour mark only for people old enough to judge', () => {
    const m = crmMetrics({
      ...base,
      range: 'all',
      visitors: [
        v('fast', '2026-12-06T10:00:00Z'),
        v('slow', '2026-12-06T10:00:00Z'),
        v('none', '2026-12-06T10:00:00Z'),
        v('new', '2026-12-12T09:00:00Z'),
      ],
      touches: [t('fast', '2026-12-06T20:00:00Z', 'connected_warm'), t('slow', '2026-12-09T10:00:00Z', 'whatsapp_sent')],
      attendance: [],
    });
    expect(m.contact.medianHoursToFirstContact).toBe(41); // (10 + 72) / 2
    expect(m.contact).toMatchObject({ within36h: 1, eligible36h: 3, contactedAtAll: 2, neverContacted72h: 1 });
  });

  it('limits the cohort to the range and leaves sample visitors out', () => {
    const m = crmMetrics({
      ...base,
      range: '30d',
      visitors: [v('old', '2026-09-01T10:00:00Z'), v('in', '2026-12-01T10:00:00Z'), v('sample', '2026-12-01T10:00:00Z', { source: 'sample' })],
      touches: [t('old', '2026-12-01T10:00:00Z', 'connected_warm')],
      attendance: [],
    });
    expect(m.cohort).toBe(1);
    expect(m.from).toBe('2026-11-13');
    expect(m.touches.attempted).toBe(0);
  });

  it('returns empty, honest numbers with no data (no divide by zero)', () => {
    const m = crmMetrics({ ...base, range: '90d', visitors: [], touches: [], attendance: [] });
    expect(m.touches.successRate).toBeNull();
    expect(m.contact.medianHoursToFirstContact).toBeNull();
    expect(m.trend).toHaveLength(12);
    expect(m.trend.every(w => w.attempted === 0)).toBe(true);
  });
});

describe('Audit view', () => {
  const rows = [
    { at: '2026-12-10T10:00:00Z', by: 'bisi', personId: 'a', text: 'Checked in at the Sunday service' },
    { at: '2026-12-11T10:00:00Z', by: null, personId: 'gone', text: 'Filled in the welcome card' },
  ];
  it('shows newest first, staff names, first names only, and marks removed records', () => {
    const out = auditView(rows, new Map([['a', 'Ada']]), id => (id === 'bisi' ? 'Bisi Adeyemi' : id));
    expect(out[0]).toMatchObject({ by: 'System', person: 'Removed record', personId: null });
    expect(out[1]).toMatchObject({ by: 'Bisi Adeyemi', person: 'Ada', personId: 'a' });
  });
  it('filters by a search word', () => {
    expect(auditView(rows, new Map([['a', 'Ada']]), x => x, 10, 'sunday')).toHaveLength(1);
  });
});
