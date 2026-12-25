// Groups as records (v1.6): leader, meeting time and capacity set by the desk; memberships with history (join,
// leave, transfer; a person can be in several groups); and group sessions with who was there. Free of the SDK,
// tested in test/groups.test.ts.

export interface GroupSettingRec {
  id: string; // group id
  leaderId: string | null; // a team member id
  meets: string | null;
  capacity: number | null;
  open: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface MembershipRec {
  id: string; // derived from person and group, so one row per pair
  personId: string;
  groupId: string;
  active: boolean;
  /** Every spell in the group, oldest first. Leaving closes a spell; rejoining opens a new one. */
  history: { joinedAt: string; leftAt: string | null; by: string; leftBy: string | null }[];
}

export interface GroupSessionRec {
  id: string; // derived from group and date, so one session per group per day
  groupId: string;
  date: string; // YYYY-MM-DD, Lagos
  present: string[]; // person ids
  by: string;
  createdAt: string;
  updatedAt: string;
}

/** Everyone in a group now: active memberships, plus people whose older single "group" field points at it. */
export function rosterOf(groupId: string, memberships: MembershipRec[], people: { id: string; groupId: string | null }[]): string[] {
  const ids = new Set(memberships.filter(m => m.groupId === groupId && m.active).map(m => m.personId));
  const left = new Set(memberships.filter(m => m.groupId === groupId && !m.active).map(m => m.personId));
  for (const p of people) if (p.groupId === groupId && !left.has(p.id)) ids.add(p.id);
  return [...ids];
}

/** All groups a person is in now. */
export function groupsOf(personId: string, primary: string | null, memberships: MembershipRec[]): string[] {
  const out = new Set(memberships.filter(m => m.personId === personId && m.active).map(m => m.groupId));
  const left = new Set(memberships.filter(m => m.personId === personId && !m.active).map(m => m.groupId));
  if (primary && !left.has(primary)) out.add(primary);
  return [...out];
}

export function capacityLeft(count: number, capacity: number | null): number | null {
  return capacity === null ? null : Math.max(0, capacity - count);
}

export type MembershipOp = { op: 'join'; groupId: string } | { op: 'leave'; groupId: string } | { op: 'transfer'; from: string; to: string };

/** Checks a membership change against the roster and capacity before anything is written. */
export function membershipError(
  change: MembershipOp,
  ctx: { personGroups: string[]; rosterSize: (groupId: string) => number; setting: (groupId: string) => GroupSettingRec | undefined; known: (groupId: string) => boolean }
): string | null {
  const joinCheck = (g: string) => {
    if (!ctx.known(g)) return 'That group was not found.';
    if (ctx.personGroups.includes(g)) return 'They are already in that group.';
    const s = ctx.setting(g);
    if (s && !s.open) return 'That group is not taking new members right now.';
    const left = capacityLeft(ctx.rosterSize(g), s?.capacity ?? null);
    if (left === 0) return 'That group is full. Ask its leader, or raise its capacity on the Groups page.';
    return null;
  };
  if (change.op === 'join') return joinCheck(change.groupId);
  if (change.op === 'leave') return ctx.personGroups.includes(change.groupId) ? null : 'They are not in that group.';
  if (change.from === change.to) return 'Choose a different group to move to.';
  if (!ctx.personGroups.includes(change.from)) return 'They are not in the group they are moving from.';
  return joinCheck(change.to);
}

/** The membership row after a join or a leave. */
export function applyMembership(row: MembershipRec | undefined, base: { id: string; personId: string; groupId: string }, op: 'join' | 'leave', by: string, at: string): MembershipRec {
  const history = [...(row?.history ?? [])];
  if (op === 'join') {
    history.push({ joinedAt: at, leftAt: null, by, leftBy: null });
    return { ...base, active: true, history };
  }
  let open = -1;
  for (let i = history.length - 1; i >= 0; i--) if (history[i].leftAt === null) { open = i; break; }
  if (open >= 0) history[open] = { ...history[open], leftAt: at, leftBy: by };
  else history.push({ joinedAt: at, leftAt: at, by, leftBy: by }); // leaving a group known only from the older field
  return { ...base, active: false, history };
}

/** Attendance over a group's sessions: how many met, the average there, and each member's own count. */
export function sessionStats(sessions: GroupSessionRec[], roster: string[]) {
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const per = new Map<string, number>(roster.map(id => [id, 0]));
  for (const s of sorted) for (const id of s.present) if (per.has(id)) per.set(id, (per.get(id) ?? 0) + 1);
  const avg = sorted.length ? sorted.reduce((n, s) => n + s.present.length, 0) / sorted.length : 0;
  return {
    sessions: sorted.length,
    lastDate: sorted.at(-1)?.date ?? null,
    averagePresent: Math.round(avg * 10) / 10,
    rate: sorted.length && roster.length ? Math.round((avg / roster.length) * 100) : null,
    perMember: Object.fromEntries(per),
  };
}
