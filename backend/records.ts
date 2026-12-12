// Record-keeping rules (v1.4): duplicates, merging, repeating events and retention cohorts. Free of the SDK so
// every rule is tested directly in test/records.test.ts.

export interface DupInput {
  id: string;
  firstName: string;
  lastName: string | null;
  phoneE164: string | null;
  email: string | null;
}

export type DupReason = 'same phone' | 'same email' | 'same name';

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Possible duplicates, for a person to review. Nothing is merged automatically: a shared family phone or a common
 * name can belong to two real people, so the desk decides (master prompt 6, "route ambiguous matches to review").
 */
export function findDuplicates(people: DupInput[]): { a: string; b: string; reasons: DupReason[] }[] {
  const pairs = new Map<string, { a: string; b: string; reasons: Set<DupReason> }>();
  const add = (key: string, reason: DupReason) => (ids: string[]) => {
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]].sort();
        const k = `${a}|${b}`;
        const pair = pairs.get(k) ?? { a, b, reasons: new Set<DupReason>() };
        pair.reasons.add(reason);
        pairs.set(k, pair);
      }
    void key;
  };
  const group = (keyOf: (p: DupInput) => string, reason: DupReason) => {
    const by = new Map<string, string[]>();
    for (const p of people) {
      const k = keyOf(p);
      if (!k) continue;
      by.set(k, [...(by.get(k) ?? []), p.id]);
    }
    for (const [k, ids] of by) if (ids.length > 1 && ids.length <= 6) add(k, reason)(ids);
  };
  group(p => p.phoneE164 ?? '', 'same phone');
  group(p => norm(p.email), 'same email');
  group(p => (p.lastName ? `${norm(p.firstName)} ${norm(p.lastName)}` : ''), 'same name');
  return [...pairs.values()].map(p => ({ a: p.a, b: p.b, reasons: [...p.reasons] }));
}

export interface MergeInput {
  firstName: string;
  lastName: string | null;
  phoneE164: string | null;
  email: string | null;
  area: string | null;
  interests?: string[];
  visits: string[];
  createdAt: string;
  lastSeenAt: string;
  consents: { store: boolean; contact: boolean; push: boolean };
  prayerRequest?: string | null;
  pastoralNote?: string | null;
  careFlag: boolean;
  wantsMembership?: boolean;
}

/**
 * The kept record after a merge. Gaps are filled from the other record, history is joined, and consent takes the
 * more careful answer: if either record said "do not contact", the merged person is not contacted.
 */
export function mergeFields<T extends MergeInput>(keep: T, drop: MergeInput): T {
  const joinNote = (a?: string | null, b?: string | null) => (a && b && a !== b ? `${a}\n---\n${b}` : (a ?? b ?? null));
  return {
    ...keep,
    lastName: keep.lastName ?? drop.lastName,
    phoneE164: keep.phoneE164 ?? drop.phoneE164,
    email: keep.email ?? drop.email,
    area: keep.area ?? drop.area,
    interests: [...new Set([...(keep.interests ?? []), ...(drop.interests ?? [])])],
    visits: [...new Set([...keep.visits, ...drop.visits])].sort(),
    createdAt: keep.createdAt < drop.createdAt ? keep.createdAt : drop.createdAt,
    lastSeenAt: keep.lastSeenAt > drop.lastSeenAt ? keep.lastSeenAt : drop.lastSeenAt,
    consents: {
      ...keep.consents,
      store: keep.consents.store && drop.consents.store,
      contact: keep.consents.contact && drop.consents.contact,
      push: keep.consents.push && drop.consents.push,
    },
    prayerRequest: joinNote(keep.prayerRequest, drop.prayerRequest),
    pastoralNote: joinNote(keep.pastoralNote, drop.pastoralNote),
    careFlag: keep.careFlag || drop.careFlag,
    wantsMembership: Boolean(keep.wantsMembership || drop.wantsMembership),
  };
}

/** Start times for a weekly series: the first one plus count - 1 more, a week apart (same local time). */
export function weeklyDates(firstIso: string, count: number): string[] {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  const start = new Date(firstIso).getTime();
  return Array.from({ length: n }, (_, i) => new Date(start + i * 7 * 86400_000).toISOString());
}

export interface CohortPerson {
  id: string;
  createdAt: string;
  visits: string[]; // ISO times of service QR scans
  stage: string;
}

export interface CohortRow {
  week: string; // Monday of the first visit, YYYY-MM-DD
  firstTimers: number;
  returned: number; // came back to any service within 28 days (scan or desk check-in)
  midweek: number; // checked in at a Wednesday service within 28 days
  integrated: number; // in a group now (stage integrated)
}

const monday = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/**
 * First-timer cohorts by week of first visit. Denominator: first-timers whose first visit fell in that week.
 * "Returned" needs a recorded visit on a later date within 28 days: a call or a promise never counts.
 */
export function retentionCohorts(
  people: CohortPerson[],
  attendance: { personId: string; serviceDate: string; kind: 'midweek' | 'sunday' }[],
  weeks = 8,
  today = new Date().toISOString().slice(0, 10)
): CohortRow[] {
  const thisWeek = monday(today);
  const starts = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(`${thisWeek}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (weeks - 1 - i) * 7);
    return d.toISOString().slice(0, 10);
  });
  const byPerson = new Map<string, { date: string; kind: string }[]>();
  for (const a of attendance) byPerson.set(a.personId, [...(byPerson.get(a.personId) ?? []), { date: a.serviceDate, kind: a.kind }]);
  return starts.map(week => {
    const cohort = people.filter(p => monday(p.createdAt) === week);
    const within = (p: CohortPerson, date: string) => {
      const first = p.createdAt.slice(0, 10);
      const limit = new Date(`${first}T12:00:00Z`);
      limit.setUTCDate(limit.getUTCDate() + 28);
      return date > first && date <= limit.toISOString().slice(0, 10);
    };
    const returned = cohort.filter(
      p => p.visits.some(v => within(p, v.slice(0, 10))) || (byPerson.get(p.id) ?? []).some(a => within(p, a.date))
    ).length;
    const midweek = cohort.filter(p => (byPerson.get(p.id) ?? []).some(a => a.kind === 'midweek' && within(p, a.date))).length;
    const integrated = cohort.filter(p => p.stage === 'integrated').length;
    return { week, firstTimers: cohort.length, returned, midweek, integrated };
  });
}

/** CSV with every field quoted, and formula-looking cells neutralised so a spreadsheet never runs them. */
export function toCsv(rows: Record<string, string | number | boolean | null>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [cols.map(cell).join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
}
