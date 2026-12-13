import { describe, expect, it } from 'vitest';
import { actionLabel, isQueueRoute, isReadRoute, readKey, scrub, withoutSecrets } from '../src/offline';

describe('offline cache', () => {
  it('never puts a code or token in a cache key', () => {
    const k = readKey('/api/admin/people', { access: 'secret-code', staff: 'signed', q: 'ada' });
    expect(k).not.toContain('secret-code');
    expect(k).not.toContain('signed');
    expect(k).toContain('ada');
    expect(readKey('/api/member/me', { memberId: 'm1', token: 'tok' })).not.toContain('tok');
  });

  it('drops prayer and pastoral fields at any depth before saving', () => {
    const out = scrub({ person: { firstName: 'Chidi', pastoralNote: 'private', notes: [{ prayerRequest: 'x', text: 'ok' }] } }) as {
      person: Record<string, unknown> & { notes: Record<string, unknown>[] };
    };
    expect(out.person.firstName).toBe('Chidi');
    expect(out.person.pastoralNote).toBeUndefined();
    expect(out.person.notes[0].prayerRequest).toBeUndefined();
    expect(out.person.notes[0].text).toBe('ok');
  });

  it('knows reads from writes', () => {
    expect(isReadRoute('POST', '/api/admin/overview')).toBe(true);
    expect(isReadRoute('POST', '/api/admin/person/abc')).toBe(true);
    expect(isReadRoute('POST', '/api/admin/person/abc/delete')).toBe(false);
    expect(isReadRoute('GET', '/api/events/e1')).toBe(true);
    expect(isQueueRoute('/api/admin/person/abc/touchpoints')).toBe(true);
    expect(isQueueRoute('/api/admin/person/abc/delete')).toBe(false);
    expect(isQueueRoute('/api/admin/broadcasts/b1/send')).toBe(false);
    expect(actionLabel('/api/admin/followups/f1/done')).toBe('follow-up done');
  });

  it('keeps the desk code out of the queue', () => {
    expect(withoutSecrets({ access: 'a', staff: 's', note: 'Called' })).toEqual({ note: 'Called' });
  });
});
