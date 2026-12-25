import { describe, expect, it } from 'vitest';
import { canWrite, effectiveRole, leadsGroup, readSettings, roleChangeError, settingsChange } from '../backend/team';
import { applyMembership, groupsOf, membershipError, rosterOf, sessionStats, type MembershipRec } from '../backend/groups';
import { matchVisitor, sameFirstName } from '../backend/identity';
import { attendancePattern } from '../shared/people';

describe('team roles (v1.6)', () => {
  const current = { bisi: 'lead', kelechi: 'specialist', femi: 'pastor' } as const;

  it('uses the lead’s assignment over the default', () => {
    expect(effectiveRole('specialist', undefined)).toBe('specialist');
    expect(effectiveRole('specialist', { id: 'k', role: 'viewer', groups: [], updatedBy: 'bisi', updatedAt: '' })).toBe('viewer');
  });

  it('only the lead changes roles, never their own, and one lead always stays', () => {
    const base = { current: { ...current }, next: 'viewer' as const };
    expect(roleChangeError({ ...base, actor: null, actorRole: null, target: 'kelechi' })).toMatch(/PIN/);
    expect(roleChangeError({ ...base, actor: 'femi', actorRole: 'pastor', target: 'kelechi' })).toMatch(/Only the lead/);
    expect(roleChangeError({ ...base, actor: 'bisi', actorRole: 'lead', target: 'bisi' })).toMatch(/own role/);
    expect(roleChangeError({ ...base, actor: 'bisi', actorRole: 'lead', target: 'nobody' })).toMatch(/not found/);
    expect(roleChangeError({ ...base, actor: 'bisi', actorRole: 'lead', target: 'kelechi' })).toBeNull();
    // Two leads: one cannot demote the other if that would leave none.
    const two = { bisi: 'lead', kelechi: 'lead' } as const;
    expect(roleChangeError({ current: { ...two }, next: 'viewer', actor: 'bisi', actorRole: 'lead', target: 'kelechi' })).toBeNull();
  });

  it('viewers read only; group leaders take attendance for their own groups only', () => {
    expect(canWrite('viewer')).toBe(false);
    expect(canWrite('specialist')).toBe(true);
    expect(canWrite(null)).toBe(false);
    expect(leadsGroup('group_leader', 'kidstone', ['kidstone'])).toBe(true);
    expect(leadsGroup('group_leader', 'brook-ladies', ['kidstone'])).toBe(false);
    expect(leadsGroup('specialist', 'kidstone', ['kidstone'])).toBe(false);
    expect(leadsGroup('pastor', 'kidstone', [])).toBe(true);
  });

  it('settings fall back to safe defaults and refuse out-of-range values', () => {
    expect(readSettings(undefined)).toEqual({ touchTarget: 3, quietWeeks: 3, retentionMonths: 18 });
    expect(readSettings({ touchTarget: 99, quietWeeks: 4 })).toEqual({ touchTarget: 3, quietWeeks: 4, retentionMonths: 18 });
    expect(settingsChange({ touchTarget: 4 })).toEqual({ ok: true, value: { touchTarget: 4 } });
    expect(settingsChange({ touchTarget: 0 }).ok).toBe(false);
    expect(settingsChange({ touchTarget: 2.5 }).ok).toBe(false);
    expect(settingsChange({ unknown: 3 }).ok).toBe(false);
  });

  it('the quiet threshold is a setting', () => {
    const came = [true, true, true, true, true, true, true, true, true, false, false, false];
    expect(attendancePattern(came).quiet).toBe(true);
    expect(attendancePattern(came, 4).quiet).toBe(false);
  });
});

describe('groups as records (v1.6)', () => {
  const at = '2026-12-12T10:00:00.000Z';
  const mem = (personId: string, groupId: string, active: boolean): MembershipRec => ({
    id: `${personId}|${groupId}`,
    personId,
    groupId,
    active,
    history: [{ joinedAt: at, leftAt: active ? null : at, by: 'bisi', leftBy: active ? null : 'bisi' }],
  });

  it('a roster joins memberships with the older single group field, and leaving wins', () => {
    const people = [
      { id: 'a', groupId: 'kidstone' },
      { id: 'b', groupId: 'kidstone' },
      { id: 'c', groupId: null },
    ];
    const ms = [mem('b', 'kidstone', false), mem('c', 'kidstone', true)];
    expect(rosterOf('kidstone', ms, people).sort()).toEqual(['a', 'c']);
    expect(groupsOf('c', null, [...ms, mem('c', 'brook-ladies', true)]).sort()).toEqual(['brook-ladies', 'kidstone']);
  });

  it('joining checks the group exists, is open, has room, and is not a repeat', () => {
    const ctx = (over: Partial<Parameters<typeof membershipError>[1]> = {}) => ({
      personGroups: ['kidstone'],
      rosterSize: () => 2,
      setting: () => undefined,
      known: (g: string) => g !== 'nope',
      ...over,
    });
    expect(membershipError({ op: 'join', groupId: 'nope' }, ctx())).toMatch(/not found/);
    expect(membershipError({ op: 'join', groupId: 'kidstone' }, ctx())).toMatch(/already/);
    expect(membershipError({ op: 'join', groupId: 'brook-ladies' }, ctx())).toBeNull();
    const full = ctx({ setting: () => ({ id: 'x', leaderId: null, meets: null, capacity: 2, open: true, updatedBy: '', updatedAt: '' }) });
    expect(membershipError({ op: 'join', groupId: 'brook-ladies' }, full)).toMatch(/full/);
    const closed = ctx({ setting: () => ({ id: 'x', leaderId: null, meets: null, capacity: null, open: false, updatedBy: '', updatedAt: '' }) });
    expect(membershipError({ op: 'join', groupId: 'brook-ladies' }, closed)).toMatch(/not taking/);
    expect(membershipError({ op: 'leave', groupId: 'brook-ladies' }, ctx())).toMatch(/not in/);
    expect(membershipError({ op: 'transfer', from: 'kidstone', to: 'kidstone' }, ctx())).toMatch(/different/);
    expect(membershipError({ op: 'transfer', from: 'kidstone', to: 'brook-ladies' }, ctx())).toBeNull();
  });

  it('leaving and rejoining keeps every spell as history', () => {
    const base = { id: 'm', personId: 'a', groupId: 'kidstone' };
    const joined = applyMembership(undefined, base, 'join', 'bisi', '2026-01-01');
    const left = applyMembership(joined, base, 'leave', 'femi', '2026-02-01');
    const back = applyMembership(left, base, 'join', 'bisi', '2026-03-01');
    expect(back.active).toBe(true);
    expect(back.history).toEqual([
      { joinedAt: '2026-01-01', leftAt: '2026-02-01', by: 'bisi', leftBy: 'femi' },
      { joinedAt: '2026-03-01', leftAt: null, by: 'bisi', leftBy: null },
    ]);
  });

  it('session stats count only people on the roster', () => {
    const s = (date: string, present: string[]) => ({ id: date, groupId: 'g', date, present, by: 'bisi', createdAt: '', updatedAt: '' });
    const stats = sessionStats([s('2026-12-06', ['a', 'b']), s('2026-11-29', ['a', 'z'])], ['a', 'b', 'c']);
    expect(stats.sessions).toBe(2);
    expect(stats.lastDate).toBe('2026-12-06');
    expect(stats.averagePresent).toBe(2);
    expect(stats.perMember).toEqual({ a: 2, b: 1, c: 0 });
    expect(sessionStats([], ['a']).rate).toBeNull();
  });
});

describe('identity match at sign-up (v1.6)', () => {
  const existing = [
    { id: '1', firstName: 'Tobiloba', phoneE164: '+2348030000001', email: null },
    { id: '2', firstName: 'Amaka', phoneE164: '+2348030000002', email: 'amaka@example.com' },
  ];

  it('same contact and same or short first name is the same person', () => {
    expect(sameFirstName('Tobi', 'Tobiloba')).toBe(true);
    expect(sameFirstName('Ámaka', 'amaka')).toBe(true);
    expect(sameFirstName('Jo', 'John')).toBe(false);
    expect(matchVisitor({ firstName: 'Tobi', phoneE164: '+2348030000001' }, existing)).toEqual({ kind: 'same', record: existing[0] });
    expect(matchVisitor({ firstName: 'AMAKA', phoneE164: null, email: 'Amaka@Example.com' }, existing).kind).toBe('same');
  });

  it('same phone under a different first name goes to review, not a merge', () => {
    const r = matchVisitor({ firstName: 'Chidi', phoneE164: '+2348030000002' }, existing);
    expect(r).toEqual({ kind: 'review', record: existing[1] });
  });

  it('no shared contact is a new person', () => {
    expect(matchVisitor({ firstName: 'Amaka', phoneE164: '+2348039999999' }, existing).kind).toBe('new');
  });
});
