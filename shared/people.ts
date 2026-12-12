// The church's people model, shared by the browser and the backend.
// Everything here is fictional demo data: volunteers, groups and the 500 simulated members.

export type Stage = 'new' | 'welcomed' | 'coffee' | 'group' | 'belonging';

/** The first 30 days, from the brief: welcome, coffee chat, a group, then real belonging. */
export const STAGES: { id: Stage; label: string; hint: string }[] = [
  { id: 'new', label: 'First visit', hint: 'Filled in the welcome card' },
  { id: 'welcomed', label: 'Welcomed', hint: 'A volunteer sent a first message' },
  { id: 'coffee', label: 'Coffee chat', hint: 'Met someone from the welcome team' },
  { id: 'group', label: 'In a group', hint: 'Joined a small group or serving team' },
  { id: 'belonging', label: 'Belonging', hint: 'Coming regularly and known by name' },
];

export const stageLabel = (s: Stage) => STAGES.find(x => x.id === s)?.label ?? s;

export interface Volunteer {
  id: string;
  name: string;
  role: string;
  area: string;
  pastoral?: boolean;
}

export const VOLUNTEERS: Volunteer[] = [
  { id: 'bisi', name: 'Bisi Adeyemi', role: 'Welcome team lead', area: 'Lekki' },
  { id: 'kelechi', name: 'Kelechi Nwosu', role: 'Welcome volunteer', area: 'Yaba' },
  { id: 'halima', name: 'Halima Bello', role: 'Welcome volunteer', area: 'Ikeja' },
  { id: 'tobi', name: 'Tobi Ogunleye', role: 'Welcome volunteer', area: 'Victoria Island' },
  { id: 'ngozi', name: 'Ngozi Okonkwo', role: 'Welcome volunteer', area: 'Surulere' },
  { id: 'femi', name: 'Pastor Femi Adebayo', role: 'Pastoral care', area: 'Ikoyi', pastoral: true },
];

export const volunteerName = (id: string | null | undefined) =>
  VOLUNTEERS.find(v => v.id === id)?.name ?? id ?? '';

export interface Group {
  id: string;
  name: string;
  kind: 'small_group' | 'serving_team' | 'newcomers';
  area: string | null;
  side: 'Island' | 'Mainland' | 'Any';
  life_stages: string;
  meets: string;
  leader: string;
  description: string;
  keywords: string;
}

// Fictional groups for the demo.
export const GROUPS: Group[] = [
  {
    id: 'newcomers-coffee',
    name: "Newcomers' Coffee",
    kind: 'newcomers',
    area: 'Ikoyi',
    side: 'Any',
    life_stages: '',
    meets: 'Sundays after the 2nd service, church foyer',
    leader: 'Bisi Adeyemi',
    description:
      'A relaxed 30 minutes with tea, coffee and a few people from the welcome team. The easiest first step for anyone new.',
    keywords: 'new|friends|meet people|coffee|welcome|belong',
  },
  {
    id: 'lekki-young-pros',
    name: 'Lekki Young Professionals',
    kind: 'small_group',
    area: 'Lekki',
    side: 'Island',
    life_stages: 'Young professional|Student',
    meets: 'Thursdays 7pm, Lekki Phase 1',
    leader: 'Dayo Martins',
    description:
      'Bible study and dinner for people in their 20s and 30s working on the Island. Strong on friendship and faith at work.',
    keywords: 'friends|career|work|job|young|bible study|dinner|age',
  },
  {
    id: 'yaba-campus',
    name: 'Yaba Campus Fellowship',
    kind: 'small_group',
    area: 'Yaba',
    side: 'Mainland',
    life_stages: 'Student',
    meets: 'Wednesdays 5pm, near UNILAG',
    leader: 'Ife Akinola',
    description: 'Students from UNILAG, YabaTech and nearby. Study groups, worship and exam-season prayer.',
    keywords: 'student|campus|university|school|exams|study|worship',
  },
  {
    id: 'ikoyi-couples',
    name: 'Ikoyi and VI Couples',
    kind: 'small_group',
    area: 'Ikoyi',
    side: 'Island',
    life_stages: 'Married, no children|Parent of young children',
    meets: 'Second Saturday of the month, 6pm',
    leader: 'Chuka and Ada Obi',
    description: 'Married couples sharing dinner and honest conversation about marriage and faith.',
    keywords: 'marriage|married|couple|husband|wife|spouse',
  },
  {
    id: 'mainland-parents',
    name: 'Mainland Parents',
    kind: 'small_group',
    area: 'Surulere',
    side: 'Mainland',
    life_stages: 'Parent of young children|Parent of teenagers',
    meets: 'Fridays 6:30pm, Surulere (childcare provided)',
    leader: 'Funke Alabi',
    description: 'Parents encouraging each other, with childcare during the meeting.',
    keywords: 'parent|children|kids|family|parenting|teenager',
  },
  {
    id: 'ikeja-midweek',
    name: 'Ikeja Midweek Group',
    kind: 'small_group',
    area: 'Ikeja',
    side: 'Mainland',
    life_stages: 'Young professional|Married, no children|Parent of teenagers|Empty nester',
    meets: 'Tuesdays 7pm, GRA Ikeja',
    leader: 'Musa Ibrahim',
    description: 'A mixed-age group on the Mainland. Bible study, prayer and a shared meal once a month.',
    keywords: 'bible study|prayer|midweek|mixed|meal',
  },
  {
    id: 'golden-years',
    name: 'Golden Years Fellowship',
    kind: 'small_group',
    area: 'Ikoyi',
    side: 'Any',
    life_stages: 'Empty nester|Retired',
    meets: 'Saturdays 10am at church',
    leader: 'Mama Grace Oyelaran',
    description: 'Older members meeting for tea, prayer and visits to members who cannot get out.',
    keywords: 'retired|older|prayer|care|visits|fellowship',
  },
  {
    id: 'hospitality-team',
    name: 'Hospitality Team',
    kind: 'serving_team',
    area: null,
    side: 'Any',
    life_stages: '',
    meets: 'Sundays, on a monthly rota',
    leader: 'Seun Bakare',
    description: 'Welcomes people at the door and serves refreshments. Good for people who love meeting others.',
    keywords: 'serve|serving|volunteer|welcome|hospitality|help|cook|people',
  },
  {
    id: 'worship-team',
    name: 'Worship Team',
    kind: 'serving_team',
    area: null,
    side: 'Any',
    life_stages: '',
    meets: 'Rehearsals Saturdays 4pm',
    leader: 'Ebuka Chukwu',
    description: 'Singers and musicians. A short audition with the music director comes first.',
    keywords: 'music|sing|singer|worship|instrument|choir|guitar|keyboard|drums',
  },
  {
    id: 'media-team',
    name: 'Media and Tech Team',
    kind: 'serving_team',
    area: null,
    side: 'Any',
    life_stages: '',
    meets: 'Sundays, on a rota',
    leader: 'Zainab Yusuf',
    description: 'Cameras, sound, livestream and slides. Training given.',
    keywords: 'media|tech|technology|camera|sound|video|design|livestream|slides',
  },
];

export const groupName = (id: string | null | undefined) => GROUPS.find(g => g.id === id)?.name ?? '';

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
export function attendancePattern(attended: boolean[]): Pattern {
  let missed = 0;
  for (let i = attended.length - 1; i >= 0 && !attended[i]; i--) missed++;
  const window = attended.slice(Math.max(0, attended.length - missed - 8), attended.length - missed);
  const before = window.filter(Boolean).length;
  const quiet = missed >= 3 && before >= 5;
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
  ['Ikeja', 13], ['Gbagada', 8], ['Maryland', 6], ['Mainland (other)', 4], ['Island (other)', 2],
];
const STAGES_W: [string, number][] = [
  ['Student', 10], ['Young professional', 30], ['Married, no children', 12], ['Parent of young children', 18],
  ['Parent of teenagers', 12], ['Empty nester', 10], ['Retired', 8],
];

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
  lifeStage: string;
  groupId: string | null;
  stage: Stage;
  attended: boolean[]; // the last 12 Sundays, oldest first
  joinedWeeksAgo: number;
  simulated: true;
}

function groupFor(rand: () => number, area: string, lifeStage: string): string | null {
  const fits = GROUPS.filter(
    g => g.kind === 'small_group' && (g.life_stages.split('|').includes(lifeStage) || g.area === area)
  );
  if (rand() < 0.08) return ['hospitality-team', 'worship-team', 'media-team'][Math.floor(rand() * 3)];
  return fits.length ? fits[Math.floor(rand() * fits.length)].id : null;
}

/** 500 fictional members with 12 weeks of attendance. Deterministic, so nothing needs storing. */
export function simulatedMembers(count = 500): Member[] {
  const rand = mulberry32(20261213);
  const out: Member[] = [];
  for (let i = 0; i < count; i++) {
    const area = weighted(rand, AREAS_W);
    const lifeStage = weighted(rand, STAGES_W);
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
    const groupId = kind === 'new' ? null : rand() < 0.62 ? groupFor(rand, area, lifeStage) : null;
    const stage: Stage =
      kind === 'new' ? (rand() < 0.5 ? 'new' : 'welcomed') : groupId ? (rand() < 0.7 ? 'belonging' : 'group') : rand() < 0.5 ? 'coffee' : 'welcomed';
    out.push({
      id: `m-${String(i + 1).padStart(3, '0')}`,
      firstName: FIRST[Math.floor(rand() * FIRST.length)],
      lastName: LAST[Math.floor(rand() * LAST.length)],
      // Fictional numbers in a range not issued to real Nigerian subscribers in this demo.
      phoneE164: `+2347000${String(100000 + i * 37).slice(-6)}`,
      area,
      lifeStage,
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
  if (care) return VOLUNTEERS.find(v => v.pastoral)!.id;
  const team = VOLUNTEERS.filter(v => !v.pastoral);
  // Lower is better: each open follow-up counts 1; living in the same area is worth 1.5.
  const score = (v: Volunteer) => (openLoad[v.id] ?? 0) - (v.area === area ? 1.5 : 0);
  const sorted = [...team].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
  return sorted[0].id;
}
