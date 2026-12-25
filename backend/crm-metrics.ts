// v1.5: the CRM command centre's numbers. Pure functions over stored records, so every figure is testable and
// every definition is stated next to it. Counts only: no names of first-timers, no notes, no phone numbers.
import { CHANNELS, CYCLES, OUTCOMES, TOUCH_TARGET, type CycleWindow, type TouchChannel, type TouchOutcome } from '../shared/people';

export interface MetricVisitor {
  id: string;
  createdAt: string;
  captureMode?: 'self_qr' | 'lounge_assisted';
  source: string;
  stage: string;
  area: string | null;
}

export interface MetricTouch {
  personId: string;
  cycleWindow: CycleWindow;
  weekKey: string;
  outcome: TouchOutcome;
  channel: TouchChannel;
  volunteer: string;
  createdAt: string;
}

export interface MetricAttendance {
  personId: string;
  serviceDate: string;
  kind: 'midweek' | 'sunday';
}

/** A touch where someone actually spoke with the person, or they said they would come. */
export const SUCCESSFUL: ReadonlySet<TouchOutcome> = new Set(['connected_warm', 'connected_needs_prayer', 'confirmed_attending']);

export const RANGES = { '30d': 30, '90d': 90, all: null } as const;
export type RangeKey = keyof typeof RANGES;

const HOUR = 3600_000;
const pct = (n: number, d: number): number | null => (d ? Math.round((1000 * n) / d) / 10 : null);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function mondayOf(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lagos is UTC+1 all year, so a UTC timestamp's Lagos date is one hour on. */
const lagosDate = (iso: string) => new Date(new Date(iso).getTime() + HOUR).toISOString().slice(0, 10);

/**
 * The cohort is the first-timers registered in the range (by Lagos date). Their touches and attendance are counted
 * whenever they happened, so a range never cuts a person's story in half. Sample visitors are left out.
 */
export function crmMetrics(input: {
  visitors: MetricVisitor[];
  touches: MetricTouch[];
  attendance: MetricAttendance[];
  volunteers: { id: string; name: string }[];
  today: string; // Lagos date, YYYY-MM-DD
  nowMs: number;
  range: RangeKey;
  target?: number;
}) {
  const target = input.target ?? TOUCH_TARGET;
  const days = RANGES[input.range];
  const from = days === null ? null : addDays(input.today, -(days - 1));
  const cohort = input.visitors.filter(v => v.source !== 'sample' && (!from || lagosDate(v.createdAt) >= from));
  const ids = new Set(cohort.map(v => v.id));
  const touches = input.touches.filter(t => ids.has(t.personId));
  const attendance = input.attendance.filter(a => ids.has(a.personId));
  const n = cohort.length;

  // Registration modes.
  const lounge = cohort.filter(v => v.captureMode === 'lounge_assisted').length;

  // Follow-up funnel per wave: people attempted, people successfully reached, people who confirmed.
  const people = (ts: MetricTouch[]) => new Set(ts.map(t => t.personId)).size;
  const waves = CYCLES.map(c => {
    const ts = touches.filter(t => t.cycleWindow === c.id);
    const ok = ts.filter(t => SUCCESSFUL.has(t.outcome));
    return {
      id: c.id,
      label: c.label,
      touches: ts.length,
      successfulTouches: ok.length,
      peopleAttempted: people(ts),
      peopleReached: people(ok),
      peopleConfirmed: people(ts.filter(t => t.outcome === 'confirmed_attending')),
    };
  });

  // Dated cycles: one per person, wave and week. Complete when it reached the target number of touches.
  const cycles = new Map<string, number>();
  for (const t of touches) {
    const k = `${t.personId}|${t.cycleWindow}@${t.weekKey}`;
    cycles.set(k, (cycles.get(k) ?? 0) + 1);
  }
  const cycleCount = cycles.size;
  const cyclesComplete = [...cycles.values()].filter(c => c >= target).length;

  // Time to first contact: hours from registration to the first logged touch of any outcome.
  const firstTouch = new Map<string, number>();
  for (const t of touches) {
    const at = Date.parse(t.createdAt);
    const prev = firstTouch.get(t.personId);
    if (prev === undefined || at < prev) firstTouch.set(t.personId, at);
  }
  const lags: number[] = [];
  let within36 = 0;
  let eligible36 = 0;
  for (const v of cohort) {
    const reg = Date.parse(v.createdAt);
    const ft = firstTouch.get(v.id);
    if (ft !== undefined) lags.push(Math.max(0, (ft - reg) / HOUR));
    // Only people registered at least 36 hours ago can be judged on the 36-hour mark.
    if (input.nowMs - reg >= 36 * HOUR) {
      eligible36++;
      if (ft !== undefined && ft - reg <= 36 * HOUR) within36++;
    }
  }
  const neverContacted = cohort.filter(v => !firstTouch.has(v.id) && input.nowMs - Date.parse(v.createdAt) >= 72 * HOUR).length;

  // Verified attendance after the first visit: a check-in on a later date than registration.
  const later = attendance.filter(a => {
    const v = cohort.find(x => x.id === a.personId);
    return v ? a.serviceDate > lagosDate(v.createdAt) : false;
  });
  const midweekPeople = new Set(later.filter(a => a.kind === 'midweek').map(a => a.personId)).size;
  const sundayPeople = new Set(later.filter(a => a.kind === 'sunday').map(a => a.personId)).size;

  // Did a confirmation turn into a visit? Confirmed people who later have a verified check-in.
  const confirmed = new Set(touches.filter(t => t.outcome === 'confirmed_attending').map(t => t.personId));
  const confirmedThenCame = [...confirmed].filter(id => later.some(a => a.personId === id)).length;

  const outcomes = OUTCOMES.map(o => ({ id: o.id, label: o.label, count: touches.filter(t => t.outcome === o.id).length }));
  const channels = CHANNELS.map(c => {
    const ts = touches.filter(t => t.channel === c.id);
    return { id: c.id, label: c.label, touches: ts.length, successRate: pct(ts.filter(t => SUCCESSFUL.has(t.outcome)).length, ts.length) };
  });

  const volunteers = input.volunteers
    .map(v => {
      const ts = touches.filter(t => t.volunteer === v.id);
      return { id: v.id, name: v.name, touches: ts.length, successful: ts.filter(t => SUCCESSFUL.has(t.outcome)).length, people: people(ts) };
    })
    .filter(v => v.touches > 0)
    .sort((a, b) => b.touches - a.touches);

  // Twelve weeks of touches, attempted against successful, by the Monday of the Lagos week.
  const weeks: string[] = [];
  for (let i = 11; i >= 0; i--) weeks.push(mondayOf(addDays(input.today, -7 * i)));
  const trend = weeks.map(w => {
    const ts = touches.filter(t => mondayOf(lagosDate(t.createdAt)) === w);
    const regs = cohort.filter(v => mondayOf(lagosDate(v.createdAt)) === w);
    return {
      week: w,
      attempted: ts.length,
      successful: ts.filter(t => SUCCESSFUL.has(t.outcome)).length,
      registered: regs.length,
      lounge: regs.filter(v => v.captureMode === 'lounge_assisted').length,
    };
  });

  const areaCounts: Record<string, number> = {};
  for (const v of cohort) {
    const k = v.area || 'Not given';
    areaCounts[k] = (areaCounts[k] ?? 0) + 1;
  }
  const areas = Object.entries(areaCounts)
    .map(([area, count]) => ({ area, count, reached: cohort.filter(v => (v.area || 'Not given') === area && touches.some(t => t.personId === v.id && SUCCESSFUL.has(t.outcome))).length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    range: input.range,
    from,
    to: input.today,
    timezone: 'Africa/Lagos',
    target,
    cohort: n,
    registration: { selfQr: n - lounge, lounge, loungeShare: pct(lounge, n) },
    contact: {
      medianHoursToFirstContact: median(lags) === null ? null : Math.round((median(lags) as number) * 10) / 10,
      contactedAtAll: firstTouch.size,
      contactedShare: pct(firstTouch.size, n),
      within36h: within36,
      eligible36h: eligible36,
      within36hShare: pct(within36, eligible36),
      neverContacted72h: neverContacted,
    },
    touches: {
      attempted: touches.length,
      successful: touches.filter(t => SUCCESSFUL.has(t.outcome)).length,
      successRate: pct(touches.filter(t => SUCCESSFUL.has(t.outcome)).length, touches.length),
      wrongNumbers: touches.filter(t => t.outcome === 'wrong_number').length,
    },
    cycles: { total: cycleCount, complete: cyclesComplete, completionRate: pct(cyclesComplete, cycleCount) },
    attendance: {
      midweekAfterFirstVisit: midweekPeople,
      sundayAfterFirstVisit: sundayPeople,
      returnRate: pct(new Set(later.map(a => a.personId)).size, n),
      confirmed: confirmed.size,
      confirmedThenCame,
    },
    pipeline: {
      integrated: cohort.filter(v => v.stage === 'integrated').length,
      secondVisit: cohort.filter(v => v.stage === 'second_visit_completed' || v.stage === 'integrated').length,
    },
    waves,
    outcomes,
    channels,
    volunteers,
    trend,
    areas,
    definitions: [
      ['Cohort', 'First-timers who registered in the chosen range, by Lagos date. Sample visitors are left out. Their touches and visits count whenever they happened.'],
      ['Attempted touch', 'Any logged touchpoint, whatever the outcome.'],
      ['Successful touch', 'Spoke and it went well, spoke and they need prayer, or they confirmed they are coming.'],
      ['Dated cycle', 'One person in one wave in one week. Complete when it reached the target number of touches. Last week never counts toward this week.'],
      ['Time to first contact', 'Hours from registration to the first logged touch. The median is over people contacted at all.'],
      ['Within 36 hours', 'Share of people registered at least 36 hours ago who had a first touch within 36 hours.'],
      ['Came back', 'A desk check-in or service QR scan on a later date than registration. A promise on a call is never counted as a visit.'],
      ['Confirmed, then came', 'People who said they were coming and later have a recorded check-in. This shows follow-through, not cause.'],
    ] as [string, string][],
  };
}

export type CrmMetrics = ReturnType<typeof crmMetrics>;

/** The audit trail as staff may see it: who did what, when, to whom (first name only). */
export interface AuditRow {
  at: string;
  by: string | null;
  personId: string;
  text: string;
}

export function auditView(rows: AuditRow[], names: Map<string, string>, staff: (id: string) => string, limit = 200, query = '') {
  const q = query.trim().toLowerCase();
  return rows
    .map(r => ({
      at: r.at,
      by: r.by ? staff(r.by) : 'System',
      person: names.get(r.personId) ?? 'Removed record',
      // v1.6: team, group and settings changes are logged under a label, not a person, so they have no link.
      personId: names.has(r.personId) && !/^(team|group|desk)-/.test(r.personId) ? r.personId : null,
      text: r.text,
    }))
    .filter(r => !q || `${r.by} ${r.person} ${r.text}`.toLowerCase().includes(q))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
