// The church's people model, shared by the browser and the backend.
// Ministries and service times are The WaterBrook Church's (TWB). Volunteers, neighbourhood circles
// and the 500 simulated members are fictional demo data.

/** The TWB first-timer journey (Update 001): Sunday welcome, the Mon-Tue wave before Wednesday's midweek
 *  service, the Sat-Sun wave before the second Sunday, then integration into a ministry or community. */
export type Stage =
  | 'welcomed'
  | 'mon_tue_active'
  | 'midweek_attended'
  | 'sat_sun_active'
  | 'second_visit_completed'
  | 'integrated';

export const STAGES: { id: Stage; label: string; hint: string }[] = [
  { id: 'welcomed', label: 'Welcomed', hint: 'Registered and welcomed on Sunday' },
  { id: 'mon_tue_active', label: 'Mon-Tue wave', hint: 'Being called before the Wednesday midweek service' },
  { id: 'midweek_attended', label: 'Came midweek', hint: 'Came to the Wednesday 6:30pm midweek service' },
  { id: 'sat_sun_active', label: 'Sat-Sun wave', hint: 'Being called before their second Sunday' },
  { id: 'second_visit_completed', label: 'Second Sunday', hint: 'Came back for a second Sunday' },
  { id: 'integrated', label: 'Integrated', hint: 'Joined a ministry or community' },
];

/** Records saved before the TWB journey used the first-30-days stages. Map them onto the new ones. */
export function normalizeStage(s: string | null | undefined): Stage {
  if (STAGES.some(x => x.id === s)) return s as Stage;
  return ({ new: 'welcomed', welcomed: 'mon_tue_active', coffee: 'midweek_attended', group: 'integrated', belonging: 'integrated' } as Record<string, Stage>)[s ?? ''] ?? 'welcomed';
}

export const stageLabel = (s: Stage) => STAGES.find(x => x.id === s)?.label ?? s;

export const SERVICES = {
  sunday: 'Sunday Celebration Service, 10:00am',
  midweek: 'Wednesday Midweek Prayer Service, 6:30pm',
};

export interface Volunteer {
  id: string;
  name: string;
  role: string;
  area: string;
  pastoral?: boolean;
  /** v1.9: added by the lead on the Team page (not one of the built-in demo team). */
  added?: boolean;
  /** v1.9: no longer on the team. Kept so their past calls and notes still show their name; they cannot sign in. */
  left?: boolean;
}

// Fictional Red Carpet team for the demo.
export const VOLUNTEERS: Volunteer[] = [
  { id: 'bisi', name: 'Bisi Adeyemi', role: 'Red Carpet lead', area: 'Lekki' },
  { id: 'kelechi', name: 'Kelechi Nwosu', role: 'Red Carpet specialist', area: 'Yaba' },
  { id: 'halima', name: 'Halima Bello', role: 'Red Carpet specialist', area: 'Ikeja' },
  { id: 'tobi', name: 'Tobi Ogunleye', role: 'Red Carpet specialist', area: 'Ikorodu' },
  { id: 'ngozi', name: 'Ngozi Okonkwo', role: 'Red Carpet specialist', area: 'Surulere' },
  { id: 'femi', name: 'Pastor Femi Adebayo', role: 'Pastoral care', area: 'Ikoyi', pastoral: true },
];

export const volunteerName = (id: string | null | undefined) =>
  VOLUNTEERS.find(v => v.id === id)?.name ?? id ?? '';

const BUILT_IN = VOLUNTEERS.length;

/** v1.9: the team as the lead has shaped it: members they added (after the built-in six), and anyone who has left.
 *  The server loads it from its own table on every request; the desk gets it from /api/admin/check. The list is
 *  changed in place, so every import sees the same team. */
export function applyTeam(rows: Volunteer[]) {
  for (const b of VOLUNTEERS.slice(0, BUILT_IN)) b.left = rows.some(r => r.id === b.id && r.left);
  const added = rows.filter(v => v.id && !VOLUNTEERS.slice(0, BUILT_IN).some(b => b.id === v.id)).map(v => ({ ...v, added: true }));
  VOLUNTEERS.splice(BUILT_IN, VOLUNTEERS.length - BUILT_IN, ...added);
}

/** Team members who can still sign in and be given follow-ups. */
export const activeVolunteers = () => VOLUNTEERS.filter(v => !v.left);

/** A short id for a new team member, from their name, that no one else has. */
export function newVolunteerId(name: string, taken: string[]): string {
  const base = name.toLowerCase().replace(/^pastor\s+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '').split('-')[0].slice(0, 16) || 'team';
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}${n}`;
  return id;
}

export interface Group {
  id: string;
  name: string;
  kind: 'newcomers' | 'fellowship' | 'ministry' | 'prayer' | 'neighbourhood';
  area: string | null;
  side: 'Island' | 'Mainland' | 'Any';
  /** Card answers this community is made for: gender, marital status or profession, separated by "|". */
  fits: string;
  meets: string;
  leader: string | null;
  description: string;
  keywords: string;
  /** False for anything this demo made up rather than took from TWB. */
  official: boolean;
}

const N = (area: string, side: 'Island' | 'Mainland'): Group => ({
  id: `${area.toLowerCase()}-circle`,
  name: `${area} Neighbourhood Circle`,
  kind: 'neighbourhood',
  area,
  side,
  fits: '',
  meets: 'Monthly, at a member\'s home (proposed)',
  leader: null,
  description: `Members who live in and around ${area}, for rides, meals and support during the week. Proposed in the product requirements; not yet a TWB group.`,
  keywords: `near|close|neighbour|neighbourhood|${area.toLowerCase()}|rides|friends`,
  official: false,
});

// TWB's ministries (from the TWB media card), the prayer community, and proposed neighbourhood circles.
// Descriptions are short drafts to confirm with TWB; leaders are left blank until TWB names them.
export const GROUPS: Group[] = [
  {
    id: 'red-carpet', name: 'Red Carpet', kind: 'newcomers', area: 'Ikoyi', side: 'Any', fits: '',
    meets: 'Sundays after the 10am service, in the lounge', leader: null,
    description: 'The welcome ministry. Meets first-timers in the lounge and walks with them through their first weeks. The easiest first step.',
    keywords: 'new|welcome|friends|meet people|belong|first',
    official: true,
  },
  {
    id: 'prayer-community', name: 'Prayer Community', kind: 'prayer', area: 'Ikoyi', side: 'Any', fits: '',
    meets: 'Wednesdays 6:30pm, Midweek Prayer Service', leader: null,
    description: 'Prayer as a cornerstone of the Christian life, to stay consistent and thrive. Gathers at the midweek prayer service.',
    keywords: 'prayer|pray|praying|intercession|midweek|spiritual',
    official: true,
  },
  {
    id: 'brook-brothers', name: 'Brook Brothers', kind: 'fellowship', area: null, side: 'Any', fits: 'Male',
    meets: 'Meeting times to confirm with TWB', leader: null,
    description: 'The men of TWB, growing together in faith and friendship.',
    keywords: 'men|man|brothers|husband|father|fellowship',
    official: true,
  },
  {
    id: 'brook-ladies', name: 'Brook Ladies', kind: 'fellowship', area: null, side: 'Any', fits: 'Female',
    meets: 'Meeting times to confirm with TWB', leader: null,
    description: 'The women of TWB, growing together in faith and friendship.',
    keywords: 'women|woman|ladies|sisters|wife|mother|fellowship',
    official: true,
  },
  {
    id: 'brook-business-alliance', name: 'Brook Business Alliance', kind: 'fellowship', area: null, side: 'Any', fits: 'Entrepreneur|Professional',
    meets: 'Meeting times to confirm with TWB', leader: null,
    description: 'Entrepreneurs and professionals bringing faith into work and business.',
    keywords: 'business|work|career|job|entrepreneur|startup|professional|network',
    official: true,
  },
  {
    id: 'kidstone', name: 'Kidstone', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'Sundays during the 10am service', leader: null,
    description: 'The children\'s ministry, for parents who want their children looked after and taught on Sundays.',
    keywords: 'kids|children|child|parent|family|son|daughter|looked after',
    official: true,
  },
  {
    id: 'brookstone', name: 'Brookstone', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'To confirm with TWB', leader: null,
    description: 'A TWB ministry. Description to confirm with TWB.',
    keywords: 'brookstone',
    official: true,
  },
  {
    id: 'brook-academy', name: 'Brook Academy', kind: 'ministry', area: null, side: 'Any', fits: 'Student',
    meets: 'To confirm with TWB', leader: null,
    description: 'A TWB ministry for learning and growth. Description to confirm with TWB.',
    keywords: 'learn|learning|class|study|grow|academy|teach',
    official: true,
  },
  {
    id: 'brookkeepers', name: 'Brookkeepers', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'Sundays and Wednesdays, on a rota', leader: null,
    description: 'Ushers, protocol and hospitality. For people who love serving and making others feel at home.',
    keywords: 'serve|serving|usher|ushering|protocol|hospitality|help|volunteer|people',
    official: true,
  },
  {
    id: 'concierge', name: 'Concierge', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'Sundays, on a rota', leader: null,
    description: 'Guest services on Sundays. Description to confirm with TWB.',
    keywords: 'guests|service|help|organise|coordination',
    official: true,
  },
  {
    id: 'media', name: 'Media', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'Sundays and Wednesdays, on a rota', leader: null,
    description: 'Cameras, sound, livestream and slides for services.',
    keywords: 'media|camera|sound|video|livestream|slides|tech|technology|photography',
    official: true,
  },
  {
    id: 'communications', name: 'Communications', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'To confirm with TWB', leader: null,
    description: 'Church communications and social media (@TWB_media).',
    keywords: 'writing|social media|communications|content|marketing|instagram',
    official: true,
  },
  {
    id: 'creatives', name: 'Creatives', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'To confirm with TWB', leader: null,
    description: 'Creative gifts in the service of the church. Scope (music, design, drama) to confirm with TWB.',
    keywords: 'music|sing|keyboard|guitar|drums|art|design|creative|drama|dance|worship',
    official: true,
  },
  {
    id: 'evangelism', name: 'Evangelism', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'To confirm with TWB', leader: null,
    description: 'Sharing the love of Christ beyond the church walls.',
    keywords: 'evangelism|share|gospel|witness|mission',
    official: true,
  },
  {
    id: 'outreaches', name: 'Outreaches', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'Community service outreaches, dates announced', leader: null,
    description: 'Community service: serving society and showing love through action.',
    keywords: 'outreach|community|serve|volunteer|charity|help|give',
    official: true,
  },
  {
    id: 'welfare', name: 'Welfare', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'To confirm with TWB', leader: null,
    description: 'Practical care for members in need.',
    keywords: 'welfare|care|support|help',
    official: true,
  },
  {
    id: 'counseling', name: 'Counseling', kind: 'ministry', area: null, side: 'Any', fits: '',
    meets: 'By appointment', leader: null,
    description: 'Confidential counselling. A pastor or counsellor arranges this in person, never by message.',
    keywords: 'counsel|counseling|counselling|advice|marriage support',
    official: true,
  },
  N('Lekki', 'Island'),
  N('Ikeja', 'Mainland'),
  N('Yaba', 'Mainland'),
  N('Surulere', 'Mainland'),
  N('Ikorodu', 'Mainland'),
  N('Agege', 'Mainland'),
  N('Igando', 'Mainland'),
];

export const groupName = (id: string | null | undefined) => GROUPS.find(g => g.id === id)?.name ?? '';

// ---------- Rotation windows (Update 001) ----------

export type CycleWindow = 'mon_tue_pre_midweek' | 'sat_sun_pre_sunday' | 'extended_care';

export const CYCLES: { id: CycleWindow; label: string; goal: string }[] = [
  { id: 'mon_tue_pre_midweek', label: 'Mon-Tue wave', goal: '3 touchpoints before the Wednesday midweek service' },
  { id: 'sat_sun_pre_sunday', label: 'Sat-Sun wave', goal: 'Bring them back for a second Sunday' },
  { id: 'extended_care', label: 'Extended care', goal: 'Anyone still not settled, and people who have gone quiet' },
];

/** The window that is open on a given Lagos date (YYYY-MM-DD). Wednesday to Friday is extended care. */
export function cycleFor(date: string): CycleWindow {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (day === 1 || day === 2) return 'mon_tue_pre_midweek';
  if (day === 6 || day === 0) return 'sat_sun_pre_sunday';
  return 'extended_care';
}

/** The Monday that starts the rotation week holding this Lagos date, so each wave counts its own touchpoints. */
export function weekKey(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

export type TouchChannel = 'whatsapp' | 'phone_call' | 'sms' | 'in_person';
export type TouchOutcome =
  | 'connected_warm'
  | 'connected_needs_prayer'
  | 'voicemail_no_answer'
  | 'whatsapp_sent'
  | 'confirmed_attending'
  | 'wrong_number';

export const CHANNELS: { id: TouchChannel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'phone_call', label: 'Phone call' },
  { id: 'sms', label: 'SMS' },
  { id: 'in_person', label: 'In person' },
];

export const OUTCOMES: { id: TouchOutcome; label: string }[] = [
  { id: 'connected_warm', label: 'Spoke, went well' },
  { id: 'connected_needs_prayer', label: 'Spoke, needs prayer' },
  { id: 'voicemail_no_answer', label: 'No answer' },
  { id: 'whatsapp_sent', label: 'WhatsApp sent' },
  { id: 'confirmed_attending', label: 'Confirmed coming' },
  { id: 'wrong_number', label: 'Wrong number' },
];

/** Where a person moves after a touchpoint: a wave starts on the first touch, and ends after 3 or a confirmation. */
/**
 * Outreach moves only the outreach stages. A call, a WhatsApp or even "I'll be there" never marks a service as
 * attended (Update 001, engineering safeguard): attendance comes only from attendanceStage, on a recorded check-in.
 */
export function nextStage(current: Stage, window: CycleWindow, _number: number, _outcome: TouchOutcome): Stage {
  if (window === 'mon_tue_pre_midweek') return current === 'welcomed' ? 'mon_tue_active' : current;
  if (window === 'sat_sun_pre_sunday') {
    return current === 'mon_tue_active' || current === 'midweek_attended' ? 'sat_sun_active' : current;
  }
  return current;
}

export type ServiceKind = 'midweek' | 'sunday';

/** The journey after a verified check-in. A return Sunday is the second visit; the first Sunday is the welcome. */
export function attendanceStage(current: Stage, kind: ServiceKind, isReturnVisit: boolean): Stage {
  if (kind === 'midweek') return current === 'welcomed' || current === 'mon_tue_active' ? 'midweek_attended' : current;
  if (!isReturnVisit) return current;
  return current === 'welcomed' || current === 'mon_tue_active' || current === 'midweek_attended' || current === 'sat_sun_active'
    ? 'second_visit_completed'
    : current;
}

/** Outreach for this dated cycle is complete at the target (3 by default). Complete is not the same as attended. */
export const TOUCH_TARGET = 3;
export const outreachComplete = (touchesThisCycle: number, target = TOUCH_TARGET) => touchesThisCycle >= target;

/** The dated cycle a touch belongs to: the window plus its week, so last week's touches never count again. */
export const cycleId = (window: CycleWindow, week: string) => `${window}@${week}`;

/**
 * Who may be called. No contact consent, a wrong number or an opt-out takes a person off every queue: a touch
 * target is never permission to override consent.
 */
export function contactable(p: { consentContact: boolean; optedOut?: boolean }, lastOutcome: TouchOutcome | null): boolean {
  return p.consentContact && !p.optedOut && lastOutcome !== 'wrong_number';
}

// ---------- Sundays ----------

/** The most recent Sunday on or before `now`, as YYYY-MM-DD (Lagos is UTC+1, so a UTC date is close enough). */
export function lastSunday(now = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d;
}

/** The last `count` Sundays, oldest first. */
export function recentSundays(count = 12, now = new Date()): string[] {
  const end = lastSunday(now);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - 7 * i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

// ---------- Attendance patterns ----------

export interface Pattern {
  quiet: boolean;
  missed: number; // Sundays missed in a row, most recent first
  before: number; // Sundays attended in the weeks before the gap
  reason: string;
}

/** Someone who came regularly and then stopped. A person would only spot this by reading every register. */
/** `quietAfter`: weeks away before someone counts as gone quiet (a desk setting since v1.6, default 3). */
export function attendancePattern(attended: boolean[], quietAfter = 3): Pattern {
  let missed = 0;
  for (let i = attended.length - 1; i >= 0 && !attended[i]; i--) missed++;
  const window = attended.slice(Math.max(0, attended.length - missed - 8), attended.length - missed);
  const before = window.filter(Boolean).length;
  const quiet = missed >= quietAfter && before >= 5;
  return {
    quiet,
    missed,
    before,
    reason: quiet
      ? `Came ${before} of ${window.length} Sundays, then missed the last ${missed}.`
      : missed === 0
        ? 'Here last Sunday.'
        : `Missed the last ${missed} Sunday${missed === 1 ? '' : 's'}.`,
  };
}

// ---------- 500 fictional members ----------

const FIRST = [
  'Adaeze', 'Babajide', 'Chiamaka', 'Damilola', 'Ebere', 'Folake', 'Gbenga', 'Hadiza', 'Ifeoma', 'Jide',
  'Kemi', 'Ladi', 'Mobolaji', 'Nkechi', 'Obinna', 'Pelumi', 'Rotimi', 'Sade', 'Temitope', 'Uche',
  'Victor', 'Wale', 'Yewande', 'Zara', 'Aisha', 'Bolaji', 'Chinedu', 'Dami', 'Efe', 'Fisayo',
  'Godwin', 'Ibukun', 'Jumoke', 'Kunle', 'Lola', 'Mariam', 'Nnamdi', 'Oluwaseun', 'Precious', 'Ruth',
  'Simi', 'Tolu', 'Uzoma', 'Yemi', 'Amara', 'Bukola', 'Chisom', 'Deji', 'Esther', 'Funmi',
];
const LAST = [
  'Abiodun', 'Bankole', 'Chukwuemeka', 'Danjuma', 'Eze', 'Fashola', 'Garba', 'Ibekwe', 'Johnson', 'Kalu',
  'Lawal', 'Mbah', 'Nwachukwu', 'Ojo', 'Popoola', 'Quadri', 'Raji', 'Salami', 'Taiwo', 'Udoh',
  'Williams', 'Yakubu', 'Ajayi', 'Balogun', 'Coker', 'Durojaiye', 'Egbe', 'Falana', 'Gambo', 'Idowu',
  'Okafor', 'Onyeka', 'Adewale', 'Ogundipe', 'Nwankwo', 'Olatunji', 'Uba', 'Akande', 'Ekpo', 'Ilori',
];
const AREAS_W: [string, number][] = [
  ['Lekki', 18], ['Ikoyi', 9], ['Victoria Island', 8], ['Ajah', 9], ['Yaba', 11], ['Surulere', 12],
  ['Ikeja', 13], ['Gbagada', 8], ['Maryland', 6], ['Agege', 5], ['Ikorodu', 6], ['Igando', 4],
  ['Mainland (other)', 3], ['Island (other)', 2],
];
const MARITAL_W: [string, number][] = [['Single', 45], ['Married', 46], ['Divorced', 4], ['Widowed', 5]];
const PROFESSION_W: [string, number][] = [['Student', 14], ['Entrepreneur', 26], ['Professional', 50], ['Other', 10]];

/** A small seeded random generator, so every load of the demo gives the same 500 people. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted(rand: () => number, items: [string, number][]): string {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) if ((r -= w) < 0) return v;
  return items[items.length - 1][0];
}

export interface Member {
  id: string;
  firstName: string;
  lastName: string;
  phoneE164: string;
  area: string;
  gender: 'Male' | 'Female';
  maritalStatus: string;
  profession: string;
  groupId: string | null;
  stage: Stage;
  attended: boolean[]; // the last 12 Sundays, oldest first
  joinedWeeksAgo: number;
  simulated: true;
}

function groupFor(rand: () => number, area: string, tags: string[]): string | null {
  const fits = GROUPS.filter(
    g =>
      (g.kind === 'fellowship' && g.fits.split('|').some(t => tags.includes(t))) ||
      (g.kind === 'neighbourhood' && g.area === area)
  );
  if (rand() < 0.3) {
    const serving = ['brookkeepers', 'media', 'creatives', 'outreaches', 'prayer-community', 'evangelism'];
    return serving[Math.floor(rand() * serving.length)];
  }
  return fits.length ? fits[Math.floor(rand() * fits.length)].id : null;
}

/** 500 fictional members with 12 weeks of attendance. Deterministic, so nothing needs storing. */
export function simulatedMembers(count = 500): Member[] {
  const rand = mulberry32(20261213);
  const out: Member[] = [];
  for (let i = 0; i < count; i++) {
    const area = weighted(rand, AREAS_W);
    const gender: Member['gender'] = rand() < 0.52 ? 'Female' : 'Male';
    const maritalStatus = weighted(rand, MARITAL_W);
    const profession = weighted(rand, PROFESSION_W);
    const roll = rand();
    // Most members are steady; some are new, some drifting, some have gone quiet.
    const kind = roll < 0.07 ? 'quiet' : roll < 0.13 ? 'new' : roll < 0.22 ? 'occasional' : 'steady';
    const attended: boolean[] = [];
    for (let w = 0; w < 12; w++) {
      if (kind === 'quiet') attended.push(w < 8 ? rand() < 0.85 : w < 8 + Math.floor(rand() * 2) ? rand() < 0.3 : false);
      else if (kind === 'new') attended.push(w >= 9 ? rand() < 0.8 : false);
      else if (kind === 'occasional') attended.push(rand() < 0.4);
      else attended.push(rand() < 0.82);
    }
    if (kind === 'quiet') for (let w = 9; w < 12; w++) attended[w] = false;
    if (kind === 'new') attended[11] = true;
    const groupId = kind === 'new' ? null : rand() < 0.62 ? groupFor(rand, area, [gender, maritalStatus, profession]) : null;
    const stage: Stage =
      kind === 'new'
        ? (['welcomed', 'mon_tue_active', 'midweek_attended', 'sat_sun_active'] as Stage[])[Math.floor(rand() * 4)]
        : groupId
          ? 'integrated'
          : rand() < 0.5
            ? 'second_visit_completed'
            : 'sat_sun_active';
    out.push({
      id: `m-${String(i + 1).padStart(3, '0')}`,
      firstName: FIRST[Math.floor(rand() * FIRST.length)],
      lastName: LAST[Math.floor(rand() * LAST.length)],
      // Fictional numbers in a range not issued to real Nigerian subscribers in this demo.
      phoneE164: `+2347000${String(100000 + i * 37).slice(-6)}`,
      area,
      gender,
      maritalStatus,
      profession,
      groupId,
      stage,
      attended,
      joinedWeeksAgo: kind === 'new' ? 1 + Math.floor(rand() * 3) : 12 + Math.floor(rand() * 150),
      simulated: true,
    });
  }
  return out;
}

/** Suggests who should follow up: a volunteer near them, with the lightest load. Care goes to the pastor. */
export function suggestAssignee(area: string | null, openLoad: Record<string, number>, care = false): string {
  if (care) return (VOLUNTEERS.find(v => v.pastoral && !v.left) ?? VOLUNTEERS.find(v => v.pastoral)!).id;
  const team = VOLUNTEERS.filter(v => !v.pastoral && !v.left);
  // Lower is better: each open follow-up counts 1; living in the same area is worth 1.5.
  const score = (v: Volunteer) => (openLoad[v.id] ?? 0) - (v.area === area ? 1.5 : 0);
  const sorted = [...team].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
  return sorted[0].id;
}
