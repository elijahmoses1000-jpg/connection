// Connection Matters backend on AppDeploy.
// Every recommendation and message is stored as a proposal; only a signed-in volunteer can approve it.
import { ai, db, json, router, secrets, type RouterContext } from '@appdeploy/sdk';
import { z } from 'zod';
import { buildVCard, connectSchema, type ConnectData } from '../shared/connect';
import { checkText } from '../shared/moderation';
import {
  GROUPS,
  STAGES,
  VOLUNTEERS,
  attendancePattern,
  groupName,
  simulatedMembers,
  suggestAssignee,
  volunteerName,
  type Member,
  type Pattern,
  type Stage,
} from '../shared/people';
import { syncVisitor, type CrmConfig } from './crm';
import { checkinFor, suggestFor, type Match } from './logic';
import { cryptoApi as crypto, safeEqual, signQrToken, verifyQrToken } from './qr-token';

const CHURCH = 'The WaterBrook Church';

// The fictional demo service. It always exists, so the visitor card can be tried without setup.
const DEMO_EVENT: EventRec = {
  id: 'sun-2026-12-13-2nd',
  name: 'Sunday 13 December, 2nd service',
  startsAt: '2026-12-13T10:00:00.000Z',
  qrExpiresAt: '2027-01-31T23:59:59.000Z',
  createdAt: '2026-12-12T00:00:00.000Z',
};

// The three sample visitors the brief asks to explain (fictional).
const SAMPLE_VISITORS = [
  {
    firstName: 'Chidi',
    lastName: 'Okafor',
    phone: '0803 000 0001',
    area: 'Lekki',
    lifeStage: 'Young professional',
    hopingToFind: 'I moved to Lagos for work. Friends my age and a midweek group near Lekki.',
  },
  {
    firstName: 'Amaka',
    lastName: 'Eze',
    phone: '0803 000 0002',
    area: 'Surulere',
    lifeStage: 'Parent of young children',
    hopingToFind: 'Somewhere my kids are looked after while I meet other parents.',
  },
  {
    firstName: 'Tunde',
    lastName: 'Bakare',
    phone: '0803 000 0003',
    area: 'Yaba',
    lifeStage: 'Student',
    hopingToFind: 'I play keyboard and would love to serve in music, and meet other students.',
  },
];

// ---------- Records ----------

interface EventRec {
  id: string;
  name: string;
  startsAt: string;
  qrExpiresAt: string;
  createdAt: string;
}

interface Consents {
  store: boolean;
  contact: boolean;
  push: boolean;
  method: 'self' | 'verbal' | 'sample';
  recordedAt: string;
}

interface VisitorRec {
  id: string;
  firstName: string;
  lastName: string | null;
  phoneE164: string | null;
  email: string | null;
  area: string | null;
  lifeStage: string | null;
  hopingToFind: string | null;
  source: 'qr_connect' | 'volunteer_scan' | 'sample';
  firstEventId: string;
  vcard: string;
  stage: Stage;
  groupId: string | null;
  careFlag: boolean;
  crmId: string | null;
  crmStatus: 'pending' | 'synced' | 'failed' | 'skipped';
  crmAttempts: number;
  crmError: string | null;
  consents: Consents;
  visits: string[];
  lastSeenAt: string;
  createdAt: string;
}

interface MemberState {
  id: string; // member id, e.g. m-042
  stage?: Stage;
  groupId?: string | null;
  updatedAt: string;
}

interface SuggestionRec {
  id: string;
  personId: string;
  kind: 'welcome' | 'checkin';
  source: 'ai' | 'rules';
  model: string | null;
  matches: Match[];
  messageDraft: string;
  volunteerNote: string | null;
  sensitive: boolean;
  warnings: string[];
  status: 'proposed' | 'approved' | 'rejected' | 'superseded';
  finalGroupId: string | null;
  finalMessage: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
}

type FollowupKind = 'whatsapp' | 'call' | 'coffee' | 'visit' | 'pastoral';

interface FollowupRec {
  id: string;
  personId: string;
  personName: string;
  assignee: string;
  kind: FollowupKind;
  dueAt: string; // YYYY-MM-DD
  note: string | null;
  status: 'open' | 'done';
  outcome: 'reached' | 'no_answer' | 'not_needed' | null;
  createdBy: string;
  createdAt: string;
  doneAt: string | null;
  doneBy: string | null;
}

interface ActivityRec {
  id: string;
  personId: string;
  at: string;
  by: string | null;
  text: string;
}

type Setting = { id: string; value: string; createdAt: string };

type Stored<T> = T & { key: string };

/** One view of anyone the team cares for: a visitor who filled in a card, or a (simulated) member. */
interface Person {
  id: string;
  kind: 'visitor' | 'member';
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  area: string | null;
  lifeStage: string | null;
  hopingToFind: string | null;
  stage: Stage;
  groupId: string | null;
  consentContact: boolean;
  careFlag: boolean;
  visits: number;
  attended: boolean[] | null;
  source: string;
  crmStatus: VisitorRec['crmStatus'] | null;
  createdAt: string;
  lastSeenAt: string;
  simulated: boolean;
}

// ---------- Store helpers ----------
// Reads use bounded db.list pages (db.get is not available in AppDeploy's QA sandbox).

async function listAll<T extends { id: string }>(table: string, maxPages = 4): Promise<Stored<T>[]> {
  const out: Stored<T>[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const res = await db.list<T>(table, { limit: 500, nextToken, appdeploy_system_id: true });
    for (const item of res.items) {
      const { __appdeploy_ddb_id: key, ...rest } = item as typeof item & { __appdeploy_ddb_id: string };
      out.push({ ...(rest as unknown as T), key });
    }
    nextToken = res.nextToken;
    if (!nextToken) break;
  }
  return out;
}

async function insert<T extends { id: string }>(table: string, record: T): Promise<void> {
  const [key] = await db.add(table, [record as unknown as Record<string, unknown>]);
  if (!key) throw new Error(`Could not save to ${table}`);
}

async function save<T extends { id: string }>(table: string, record: Stored<T>): Promise<void> {
  const { key, ...rest } = record;
  const [ok] = await db.update(table, [{ id: key, record: rest as unknown as Record<string, unknown> }]);
  if (!ok) throw new Error(`Could not update ${table}`);
}

async function clearTable(table: string): Promise<number> {
  const rows = await listAll<{ id: string }>(table);
  for (let i = 0; i < rows.length; i += 400) {
    await db.delete(
      table,
      rows.slice(i, i + 400).map(r => r.key)
    );
  }
  return rows.length;
}

const now = () => new Date().toISOString();

/** Today's date in Lagos (UTC+1), as YYYY-MM-DD. */
function lagosToday(): string {
  return new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
}

/** The Sunday that ends this week in Lagos, as YYYY-MM-DD. */
function endOfWeek(): string {
  const d = new Date(`${lagosToday()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function log(personId: string, text: string, by: string | null) {
  await insert<ActivityRec>('activity', { id: crypto.randomUUID(), personId, at: now(), by, text });
}

// ---------- Secrets and access ----------

async function readSecret(name: string): Promise<string | undefined> {
  try {
    const value = await secrets.readSecret(name);
    return value ? value : undefined;
  } catch {
    return undefined;
  }
}

/** QR_SIGNING_KEY if set; otherwise one random key, made once and kept in the backend-only settings table. */
async function qrKey(): Promise<string> {
  const fromSecret = await readSecret('QR_SIGNING_KEY');
  if (fromSecret) return fromSecret;
  const pick = (rows: Stored<Setting>[]) =>
    rows
      .filter(r => r.id === 'qr-key')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key))[0];
  const existing = pick(await listAll<Setting>('settings', 1));
  if (existing) return existing.value;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  await insert<Setting>('settings', {
    id: 'qr-key',
    value: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''),
    createdAt: now(),
  });
  // If two requests raced, both now agree on the oldest key.
  return pick(await listAll<Setting>('settings', 1)).value;
}

async function demoMembersOn(): Promise<boolean> {
  return (await listAll<Setting>('settings', 1)).some(r => r.id === 'demo-members' && r.value === 'on');
}

function header(ctx: RouterContext, name: string): string | undefined {
  const headers = (ctx.event?.headers ?? {}) as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === name) return v;
  return undefined;
}

function givenCode(ctx: RouterContext): string | undefined {
  const fromBody = (ctx.body as { access?: unknown } | null)?.access;
  if (typeof fromBody === 'string' && fromBody) return fromBody;
  const auth = header(ctx, 'authorization');
  return auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
}

async function requireAdmin(ctx: RouterContext) {
  const expected = await readSecret('ADMIN_TOKEN');
  if (!expected) {
    return json(
      { error: 'The welcome desk is not set up yet. Ask the team lead to set the access code (ADMIN_TOKEN).' },
      503
    );
  }
  const given = givenCode(ctx);
  if (!given || !safeEqual(given, expected)) {
    return json({ error: 'That access code is not right. Check it with the welcome team lead.' }, 401);
  }
}

/** The volunteer acting, from the body. Every decision is recorded against a named person. */
function actingVolunteer(ctx: RouterContext): string | null {
  const id = (ctx.body as { volunteer?: unknown } | null)?.volunteer;
  return typeof id === 'string' && VOLUNTEERS.some(v => v.id === id) ? id : null;
}

function tooLarge(ctx: RouterContext) {
  if (JSON.stringify(ctx.body ?? {}).length > 8 * 1024) return json({ error: 'That request is too large.' }, 413);
}

async function crmConfig(): Promise<CrmConfig | null> {
  const baseUrl = await readSecret('CRM_BASE_URL');
  const apiKey = await readSecret('CRM_API_KEY');
  return baseUrl && apiKey ? { baseUrl, apiKey } : null;
}

function withoutAccess(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const { access: _access, volunteer: _volunteer, ...rest } = body as Record<string, unknown>;
  return rest;
}

/** Turns an unexpected failure into a plain message, and logs only the route, never personal details. */
function safe(route: string, handler: (ctx: RouterContext) => Promise<ReturnType<typeof json>>) {
  return async (ctx: RouterContext) => {
    try {
      return await handler(ctx);
    } catch (e) {
      console.error(JSON.stringify({ event: 'request_failed', route, kind: e instanceof Error ? e.name : 'unknown' }));
      return json({ error: 'Something went wrong on our side. Please try again.' }, 503);
    }
  };
}

// ---------- Domain helpers ----------

const QR_MESSAGES = {
  invalid: 'This QR code is not valid. Please ask a welcome volunteer for help.',
  expired: 'This QR code has expired. Please ask a welcome volunteer for the current one.',
} as const;

async function allEvents(): Promise<EventRec[]> {
  const stored = await listAll<EventRec>('events', 1);
  const byId = new Map<string, EventRec>([[DEMO_EVENT.id, DEMO_EVENT]]);
  for (const e of stored) {
    byId.set(e.id, { id: e.id, name: e.name, startsAt: e.startsAt, qrExpiresAt: e.qrExpiresAt, createdAt: e.createdAt });
  }
  return [...byId.values()].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

async function getEvent(id: string) {
  return (await allEvents()).find(e => e.id === id) ?? null;
}

function visitorVCard(v: Pick<VisitorRec, 'firstName' | 'lastName' | 'phoneE164' | 'email' | 'area'>, note: string) {
  return buildVCard({
    firstName: v.firstName,
    lastName: v.lastName ?? undefined,
    phone: v.phoneE164,
    email: v.email ?? undefined,
    locality: v.area ?? undefined,
    region: v.area ? 'Lagos' : undefined,
    country: v.area ? 'Nigeria' : undefined,
    note,
    categories: ['first-timer'],
    rev: now().replace(/\.\d{3}Z$/, 'Z'),
  });
}

async function runCrmSync(v: Stored<VisitorRec>): Promise<Stored<VisitorRec>> {
  const result = await syncVisitor(await crmConfig(), {
    firstName: v.firstName,
    lastName: v.lastName,
    phoneE164: v.phoneE164,
    email: v.email,
    area: v.area,
    crmId: v.crmId,
  });
  const next: Stored<VisitorRec> =
    result.status === 'skipped'
      ? { ...v, crmStatus: 'skipped' }
      : result.status === 'synced'
        ? { ...v, crmStatus: 'synced', crmId: result.crmId, crmError: null, crmAttempts: v.crmAttempts + 1 }
        : { ...v, crmStatus: 'failed', crmError: result.error, crmAttempts: v.crmAttempts + 1 };
  await save('visitors', next);
  return next;
}

function visitorPerson(v: VisitorRec): Person {
  return {
    id: v.id,
    kind: 'visitor',
    firstName: v.firstName,
    lastName: v.lastName,
    phone: v.phoneE164,
    email: v.email,
    area: v.area,
    lifeStage: v.lifeStage,
    hopingToFind: v.hopingToFind,
    stage: v.stage ?? 'new',
    groupId: v.groupId ?? null,
    consentContact: v.consents.contact,
    careFlag: Boolean(v.careFlag),
    visits: v.visits.length,
    attended: null,
    source: v.source,
    crmStatus: v.crmStatus,
    createdAt: v.createdAt,
    lastSeenAt: v.lastSeenAt,
    simulated: v.source === 'sample',
  };
}

function memberPerson(m: Member, state: MemberState | undefined): Person {
  const weeksAgo = (w: number) => new Date(Date.now() - w * 7 * 86400_000).toISOString();
  const lastIdx = m.attended.lastIndexOf(true);
  return {
    id: m.id,
    kind: 'member',
    firstName: m.firstName,
    lastName: m.lastName,
    phone: m.phoneE164,
    email: null,
    area: m.area,
    lifeStage: m.lifeStage,
    hopingToFind: null,
    stage: state?.stage ?? m.stage,
    groupId: state && 'groupId' in state ? (state.groupId ?? null) : m.groupId,
    consentContact: true,
    careFlag: false,
    visits: m.attended.filter(Boolean).length,
    attended: m.attended,
    source: 'simulated',
    crmStatus: null,
    createdAt: weeksAgo(m.joinedWeeksAgo),
    lastSeenAt: weeksAgo(lastIdx < 0 ? 12 : 11 - lastIdx),
    simulated: true,
  };
}

interface World {
  visitors: Stored<VisitorRec>[];
  suggestions: Stored<SuggestionRec>[];
  followups: Stored<FollowupRec>[];
  memberStates: Stored<MemberState>[];
  people: Person[];
  demoMembers: boolean;
}

/** Everything the desk needs, read once per request. Demo scale: hundreds of records, not millions. */
async function loadWorld(): Promise<World> {
  const [visitors, suggestions, followups, memberStates, demoMembers] = await Promise.all([
    listAll<VisitorRec>('visitors'),
    listAll<SuggestionRec>('suggestions'),
    listAll<FollowupRec>('followups'),
    listAll<MemberState>('member_state'),
    demoMembersOn(),
  ]);
  const people = visitors.map(visitorPerson);
  if (demoMembers) {
    const states = new Map(memberStates.map(s => [s.id, s]));
    for (const m of simulatedMembers()) people.push(memberPerson(m, states.get(m.id)));
  }
  return { visitors, suggestions, followups, memberStates, people, demoMembers };
}

function latestSuggestion(all: SuggestionRec[], personId: string, kind?: SuggestionRec['kind']) {
  return (
    all
      .filter(s => s.personId === personId && s.status !== 'superseded' && (!kind || s.kind === kind))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
  );
}

function suggestionJson(s: SuggestionRec) {
  const { key: _key, ...rest } = s as Stored<SuggestionRec>;
  return { ...rest, decidedByName: rest.decidedBy ? volunteerName(rest.decidedBy) : null };
}

function followupJson(f: FollowupRec) {
  const { key: _key, ...rest } = f as Stored<FollowupRec>;
  return { ...rest, assigneeName: volunteerName(f.assignee) };
}

/** A WhatsApp link the volunteer opens to send the approved message themselves. Only with contact consent. */
function whatsappUrl(p: Person, s: SuggestionRec | null): string | null {
  if (!s || s.status !== 'approved' || !s.finalMessage || !p.consentContact || !p.phone) return null;
  return `https://wa.me/${p.phone.slice(1)}?text=${encodeURIComponent(s.finalMessage)}`;
}

function openLoad(followups: FollowupRec[]): Record<string, number> {
  const load: Record<string, number> = {};
  for (const f of followups) if (f.status === 'open') load[f.assignee] = (load[f.assignee] ?? 0) + 1;
  return load;
}

function personRow(p: Person, w: World) {
  const welcome = latestSuggestion(w.suggestions, p.id, 'welcome');
  const pattern = p.attended ? attendancePattern(p.attended) : null;
  const open = w.followups.filter(f => f.personId === p.id && f.status === 'open');
  return {
    id: p.id,
    kind: p.kind,
    firstName: p.firstName,
    lastName: p.lastName,
    phone: p.phone,
    email: p.email,
    area: p.area,
    lifeStage: p.lifeStage,
    stage: p.stage,
    groupId: p.groupId,
    groupName: groupName(p.groupId),
    visits: p.visits,
    consentContact: p.consentContact,
    careFlag: p.careFlag,
    simulated: p.simulated,
    source: p.source,
    crmStatus: p.crmStatus,
    createdAt: p.createdAt,
    lastSeenAt: p.lastSeenAt,
    welcomeStatus: welcome?.status ?? null,
    quiet: pattern?.quiet ?? false,
    patternReason: pattern?.reason ?? null,
    openFollowups: open.length,
    nextFollowup: open.sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0]?.dueAt ?? null,
  };
}

/** "Who needs attention this week": the list a volunteer works from on Monday morning. */
function attention(w: World) {
  const today = lagosToday();
  const weekEnd = endOfWeek();
  const recent = Date.now() - 21 * 86400_000;
  const byId = new Map(w.people.map(p => [p.id, p]));

  const needWelcome = w.people
    .filter(p => p.kind === 'visitor' && p.stage === 'new' && new Date(p.createdAt).getTime() > recent)
    .filter(p => latestSuggestion(w.suggestions, p.id, 'welcome')?.status !== 'approved')
    .map(p => {
      const hours = Math.round((Date.now() - new Date(p.createdAt).getTime()) / 3600_000);
      const status = latestSuggestion(w.suggestions, p.id, 'welcome')?.status ?? null;
      const days = Math.max(1, Math.round(hours / 24));
      return {
        person: personRow(p, w),
        late: hours > 48,
        reason:
          status === 'proposed'
            ? 'A welcome message is drafted and waiting for a volunteer to check it.'
            : hours < 24
              ? 'Filled in the welcome card today. No message yet.'
              : `Filled in the welcome card ${days} day${days === 1 ? '' : 's'} ago. No message yet.`,
      };
    });

  const due = w.followups
    .filter(f => f.status === 'open' && f.dueAt <= weekEnd)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map(f => {
      const p = byId.get(f.personId);
      return { followup: followupJson(f), overdue: f.dueAt < today, person: p ? personRow(p, w) : null };
    });

  const recentlyContacted = (id: string) =>
    w.followups.some(
      f =>
        f.personId === id &&
        (f.status === 'open' || (f.doneAt && Date.now() - new Date(f.doneAt).getTime() < 14 * 86400_000))
    );

  const quietAll = w.people
    .filter(p => p.attended && attendancePattern(p.attended).quiet && !recentlyContacted(p.id))
    .map(p => ({ person: personRow(p, w), pattern: attendancePattern(p.attended!) as Pattern }))
    .sort((a, b) => b.pattern.before - a.pattern.before || b.pattern.missed - a.pattern.missed);

  const care = w.people
    .filter(p => p.careFlag || latestSuggestion(w.suggestions, p.id)?.sensitive)
    .filter(p => !w.followups.some(f => f.personId === p.id && f.kind === 'pastoral' && f.status === 'done'))
    .map(p => ({
      person: personRow(p, w),
      pastorAssigned: w.followups.some(f => f.personId === p.id && f.kind === 'pastoral' && f.status === 'open'),
    }));

  // Was each new visitor sent an approved welcome within 48 hours?
  const old = w.people.filter(
    p => p.kind === 'visitor' && Date.now() - new Date(p.createdAt).getTime() > 48 * 3600_000
  );
  const inTime = old.filter(p => {
    const s = w.suggestions.find(x => x.personId === p.id && x.kind === 'welcome' && x.status === 'approved');
    return s?.decidedAt && new Date(s.decidedAt).getTime() - new Date(p.createdAt).getTime() <= 48 * 3600_000;
  }).length;

  const weekStart = addDays(weekEnd, -6);
  const doneThisWeek = w.followups.filter(
    f => f.status === 'done' && f.doneAt && f.doneAt.slice(0, 10) >= weekStart
  ).length;
  const load = openLoad(w.followups);

  return {
    today,
    weekEnd,
    needWelcome,
    due,
    quiet: quietAll.slice(0, 15),
    quietTotal: quietAll.length,
    care,
    stats: {
      people: w.people.length,
      visitors: w.visitors.length,
      demoMembers: w.demoMembers,
      welcomedInTime: { done: inTime, of: old.length },
      openFollowups: w.followups.filter(f => f.status === 'open').length,
      doneThisWeek,
      stageCounts: Object.fromEntries(STAGES.map(s => [s.id, w.people.filter(p => p.stage === s.id).length])),
    },
    team: VOLUNTEERS.map(v => ({ ...v, open: load[v.id] ?? 0 })),
  };
}

// ---------- Validation ----------

const STAGE_IDS = ['new', 'welcomed', 'coffee', 'group', 'belonging'] as const;

const newEventSchema = z.object({
  name: z.string().trim().min(3).max(120),
  startsAt: z.iso.datetime({ offset: true }),
  qrExpiresAt: z.iso.datetime({ offset: true }),
});

const decisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    groupId: z.string().min(1).optional(),
    message: z.string().trim().min(10, 'The message is too short.').max(1000),
  }),
  z.object({ decision: z.literal('reject') }),
]);

const followupSchema = z.object({
  personId: z.string().min(1).max(64),
  assignee: z.string().refine(id => VOLUNTEERS.some(v => v.id === id), 'Choose who will follow up.'),
  kind: z.enum(['whatsapp', 'call', 'coffee', 'visit', 'pastoral']),
  dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.'),
  note: z.string().trim().max(300).optional(),
});

const doneSchema = z.object({
  outcome: z.enum(['reached', 'no_answer', 'not_needed']),
  note: z.string().trim().max(300).optional(),
  stage: z.enum(STAGE_IDS).optional(),
});

const stageSchema = z.object({
  stage: z.enum(STAGE_IDS),
  groupId: z.string().nullable().optional(),
});

const KIND_LABEL: Record<FollowupKind, string> = {
  whatsapp: 'WhatsApp message',
  call: 'Phone call',
  coffee: 'Coffee chat',
  visit: 'Home or hospital visit',
  pastoral: 'Pastoral conversation',
};

/** Sets a person's journey stage, on the visitor record or the member overlay. */
async function setStage(w: World, p: Person, stage: Stage, groupId: string | null | undefined, by: string) {
  if (p.kind === 'visitor') {
    const v = w.visitors.find(x => x.id === p.id)!;
    await save('visitors', { ...v, stage, groupId: groupId !== undefined ? groupId : (v.groupId ?? null) });
  } else {
    const existing = w.memberStates.find(s => s.id === p.id);
    const next: MemberState = { id: p.id, stage, updatedAt: now() };
    if (groupId !== undefined) next.groupId = groupId;
    else if (existing && 'groupId' in existing) next.groupId = existing.groupId;
    if (existing) await save('member_state', { ...next, key: existing.key });
    else await insert('member_state', next);
  }
  const label = STAGES.find(s => s.id === stage)!.label;
  await log(p.id, groupId ? `Moved to ${label}: ${groupName(groupId)}` : `Moved to ${label}`, by);
}

/** Creates or merges a visitor. Shared by the public card, the volunteer scan and the sample visitors. */
async function saveVisitor(
  data: ConnectData,
  event: EventRec,
  source: VisitorRec['source'],
  method: Consents['method']
) {
  const at = now();
  const consents: Consents = {
    store: data.consents.store,
    contact: data.consents.contact,
    push: false,
    method,
    recordedAt: at,
  };
  const visitors = await listAll<VisitorRec>('visitors');
  const existing = visitors.find(
    v => (data.phoneE164 && v.phoneE164 === data.phoneE164) || (data.email && v.email === data.email)
  );
  const care = checkText(data.hopingToFind)?.category === 'care';
  if (existing) {
    // Merge: fill only missing fields, so a repeat or mistaken scan never overwrites what is already known.
    const merged: Stored<VisitorRec> = {
      ...existing,
      lastName: existing.lastName ?? data.lastName ?? null,
      phoneE164: existing.phoneE164 ?? data.phoneE164,
      email: existing.email ?? data.email ?? null,
      area: existing.area ?? data.area ?? null,
      lifeStage: existing.lifeStage ?? data.lifeStage ?? null,
      hopingToFind: existing.hopingToFind ?? data.hopingToFind ?? null,
      careFlag: Boolean(existing.careFlag) || care,
      consents,
      visits: existing.visits.includes(event.id) ? existing.visits : [...existing.visits, event.id],
      lastSeenAt: at,
      crmStatus: 'pending',
    };
    const firstNote = /NOTE:(.*)\r\n/.exec(existing.vcard)?.[1]?.replace(/\\([\\,;])/g, '$1') ?? '';
    merged.vcard = visitorVCard(merged, firstNote);
    await save('visitors', merged);
    await log(existing.id, `Came again: ${event.name}`, null);
    return { record: merged, created: false };
  }
  const label =
    source === 'volunteer_scan' ? 'volunteer scan' : source === 'sample' ? 'sample visitor' : 'QR welcome card';
  const base: VisitorRec = {
    id: crypto.randomUUID(),
    firstName: data.firstName,
    lastName: data.lastName ?? null,
    phoneE164: data.phoneE164,
    email: data.email ?? null,
    area: data.area ?? null,
    lifeStage: data.lifeStage ?? null,
    hopingToFind: data.hopingToFind ?? null,
    source,
    firstEventId: event.id,
    vcard: '',
    stage: 'new',
    groupId: null,
    careFlag: care,
    crmId: null,
    crmStatus: 'pending',
    crmAttempts: 0,
    crmError: null,
    consents,
    visits: [event.id],
    lastSeenAt: at,
    createdAt: at,
  };
  base.vcard = visitorVCard(base, `First visit ${event.startsAt.slice(0, 10)} (${event.name}). Source: ${label}.`);
  await insert('visitors', base);
  await log(base.id, `Filled in the welcome card: ${event.name}`, null);
  const saved = (await listAll<VisitorRec>('visitors')).find(v => v.id === base.id);
  return { record: saved ?? { ...base, key: '' }, created: true };
}

const aiCall = async (system: string, prompt: string) => {
  // Only a first name, area, life stage, group and a redacted note ever reach the model.
  const res = await ai.generate({ system, prompt, maxTokens: 2000, thinkingMode: 'NONE', temperature: 0.4 });
  return res.text;
};

// ---------- Routes ----------

export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],

  'GET /api/demo-status': [
    safe('demo-status', async () => {
      await listAll('events', 1);
      return json({ message: 'Connected to the database.' });
    }),
  ],

  // The demo service's visitor link. It is the same link the printed QR stand shows in church,
  // so judges and testers can try the visitor card without the volunteer access code.
  'GET /api/demo/connect-link': [
    safe('demo-link', async () => {
      const token = await signQrToken(await qrKey(), DEMO_EVENT.id, new Date(DEMO_EVENT.qrExpiresAt));
      return json({ eventId: DEMO_EVENT.id, token, eventName: DEMO_EVENT.name });
    }),
  ],

  'GET /api/events/:id': [
    safe('event', async ctx => {
      const id = ctx.params.id;
      const check = await verifyQrToken(await qrKey(), id, ctx.query.t ?? '');
      if (check !== 'valid') return json({ error: QR_MESSAGES[check], code: check }, 403);
      const event = await getEvent(id);
      if (!event) return json({ error: QR_MESSAGES.invalid, code: 'invalid' }, 403);
      return json({ id: event.id, name: event.name, startsAt: event.startsAt });
    }),
  ],

  'POST /api/connect': [
    tooLarge,
    safe('connect', async ctx => {
      const parsed = connectSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join('.') || 'form';
          fields[key] ??= issue.message;
        }
        return json({ error: 'Please check the highlighted fields.', fields }, 400);
      }
      const data: ConnectData = parsed.data;
      const byVolunteer = data.source === 'volunteer_scan';
      if (byVolunteer) {
        const denied = await requireAdmin(ctx);
        if (denied) return denied;
      } else {
        const check = await verifyQrToken(await qrKey(), data.eventId, data.token ?? '');
        if (check !== 'valid') return json({ error: QR_MESSAGES[check], code: check }, 403);
      }
      const event = await getEvent(data.eventId);
      if (!event) return json({ error: 'That event was not found.' }, 404);

      const { record, created } = await saveVisitor(data, event, data.source, byVolunteer ? 'verbal' : 'self');
      if (record.key) {
        try {
          await runCrmSync(record);
        } catch {
          // The visitor is saved; the desk shows the CRM state and offers a retry.
        }
      }
      // The public answer is the same for new and returning visitors, so a phone number cannot be used
      // to find out whether someone attends.
      if (byVolunteer) {
        return json({ status: created ? 'created' : 'merged', visitorId: record.id }, created ? 201 : 200);
      }
      return json({ status: 'received', firstName: data.firstName }, 201);
    }),
  ],

  // ---------- Volunteers ----------

  'POST /api/admin/check': [requireAdmin, async () => json({ ok: true, volunteers: VOLUNTEERS })],

  'POST /api/admin/overview': [requireAdmin, safe('overview', async () => json(attention(await loadWorld())))],

  'POST /api/admin/people': [
    requireAdmin,
    safe('people', async ctx => {
      const body = (ctx.body ?? {}) as { stage?: string; q?: string; filter?: string };
      const w = await loadWorld();
      const q = (body.q ?? '').trim().toLowerCase();
      let rows = w.people.map(p => personRow(p, w));
      if (body.stage && STAGES.some(s => s.id === body.stage)) rows = rows.filter(r => r.stage === body.stage);
      if (body.filter === 'visitors') rows = rows.filter(r => r.kind === 'visitor');
      if (body.filter === 'quiet') rows = rows.filter(r => r.quiet);
      if (body.filter === 'care') rows = rows.filter(r => r.careFlag);
      if (q) {
        rows = rows.filter(r =>
          [r.firstName, r.lastName, r.area, r.groupName, r.phone].some(x => x && x.toLowerCase().includes(q))
        );
      }
      rows.sort(
        (a, b) =>
          Number(b.kind === 'visitor') - Number(a.kind === 'visitor') || b.lastSeenAt.localeCompare(a.lastSeenAt)
      );
      return json({
        total: rows.length,
        people: rows.slice(0, 150),
        stageCounts: Object.fromEntries(STAGES.map(s => [s.id, w.people.filter(p => p.stage === s.id).length])),
      });
    }),
  ],

  'POST /api/admin/person/:id': [
    requireAdmin,
    safe('person', async ctx => {
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const activity = (await listAll<ActivityRec>('activity'))
        .filter(a => a.personId === p.id)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 40)
        .map(a => ({ id: a.id, at: a.at, text: a.text, by: a.by ? volunteerName(a.by) : null }));
      const suggestion = latestSuggestion(w.suggestions, p.id);
      const followups = w.followups
        .filter(f => f.personId === p.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(followupJson);
      const care = p.careFlag || Boolean(suggestion?.sensitive);
      return json({
        person: { ...personRow(p, w), hopingToFind: p.hopingToFind, attended: p.attended },
        pattern: p.attended ? attendancePattern(p.attended) : null,
        suggestion: suggestion ? suggestionJson(suggestion) : null,
        whatsappUrl: whatsappUrl(p, suggestion),
        followups,
        activity,
        suggestedAssignee: suggestAssignee(p.area, openLoad(w.followups), care),
        defaultDue: addDays(lagosToday(), 2),
      });
    }),
  ],

  'POST /api/admin/person/:id/suggest': [
    requireAdmin,
    safe('suggest', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const kind = (ctx.body as { kind?: string } | null)?.kind === 'checkin' ? 'checkin' : 'welcome';
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      if (kind === 'welcome' && latestSuggestion(w.suggestions, p.id, 'welcome')?.status === 'approved') {
        return json({ error: 'A welcome message for this person is already approved.' }, 409);
      }
      const s =
        kind === 'checkin'
          ? await checkinFor(
              {
                firstName: p.firstName,
                groupName: groupName(p.groupId) || null,
                missed: p.attended ? attendancePattern(p.attended).missed : 0,
              },
              CHURCH,
              aiCall
            )
          : await suggestFor(
              { firstName: p.firstName, area: p.area, lifeStage: p.lifeStage, hopingToFind: p.hopingToFind },
              GROUPS,
              CHURCH,
              aiCall
            );
      for (const old of w.suggestions.filter(x => x.personId === p.id && x.status === 'proposed')) {
        await save('suggestions', { ...old, status: 'superseded' as const });
      }
      const rec: SuggestionRec = {
        id: crypto.randomUUID(),
        personId: p.id,
        kind,
        source: s.source,
        model: s.model,
        matches: s.matches,
        messageDraft: s.message,
        volunteerNote: s.volunteerNote || null,
        sensitive: s.sensitive,
        warnings: s.warnings,
        status: 'proposed',
        finalGroupId: null,
        finalMessage: null,
        decidedBy: null,
        decidedAt: null,
        createdAt: now(),
      };
      await insert('suggestions', rec);
      await log(
        p.id,
        kind === 'checkin'
          ? `Check-in drafted (${s.source === 'ai' ? 'AI' : 'standard wording'}), waiting for review`
          : `Group and welcome drafted (${s.source === 'ai' ? 'AI' : 'matching rules'}), waiting for review`,
        by
      );
      return json({ suggestion: suggestionJson(rec) }, 201);
    }),
  ],

  'POST /api/admin/suggestions/:id/decision': [
    requireAdmin,
    safe('decision', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = decisionSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Approve or reject.' }, 400);
      const w = await loadWorld();
      const row = w.suggestions.find(s => s.id === ctx.params.id);
      if (!row) return json({ error: 'That suggestion was not found.' }, 404);
      if (row.status !== 'proposed') return json({ error: `This suggestion is already ${row.status}.` }, 409);
      const p = w.people.find(x => x.id === row.personId);
      if (!p) return json({ error: 'That person was not found.' }, 404);

      const d = parsed.data;
      let updated: Stored<SuggestionRec>;
      if (d.decision === 'approve') {
        if (checkText(d.message)) {
          return json(
            { error: 'The message contains wording the filter blocks. Please reword it before approving.' },
            400
          );
        }
        if (row.kind === 'welcome' && (!d.groupId || !GROUPS.some(g => g.id === d.groupId))) {
          return json({ error: 'Choose a group for the welcome message.' }, 400);
        }
        updated = {
          ...row,
          status: 'approved',
          finalGroupId: row.kind === 'welcome' ? d.groupId! : null,
          finalMessage: d.message,
          decidedBy: by,
          decidedAt: now(),
        };
        await save('suggestions', updated);
        await log(
          p.id,
          row.kind === 'welcome'
            ? `Approved the welcome message, suggesting ${groupName(d.groupId)}`
            : 'Approved the check-in message',
          by
        );
        if (row.kind === 'welcome' && p.stage === 'new') await setStage(w, p, 'welcomed', undefined, by);
      } else {
        updated = { ...row, status: 'rejected', decidedBy: by, decidedAt: now() };
        await save('suggestions', updated);
        await log(p.id, row.kind === 'welcome' ? 'Rejected the suggestion' : 'Rejected the check-in draft', by);
      }
      return json({ suggestion: suggestionJson(updated), whatsappUrl: whatsappUrl(p, updated) });
    }),
  ],

  'POST /api/admin/followups': [
    requireAdmin,
    safe('followup-create', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = followupSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the follow-up.' }, 400);
      const d = parsed.data;
      const w = await loadWorld();
      const p = w.people.find(x => x.id === d.personId);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      if (d.kind === 'pastoral' && !VOLUNTEERS.find(v => v.id === d.assignee)?.pastoral) {
        return json({ error: 'A pastoral conversation goes to the pastor on duty.' }, 400);
      }
      const rec: FollowupRec = {
        id: crypto.randomUUID(),
        personId: p.id,
        personName: `${p.firstName} ${p.lastName ?? ''}`.trim(),
        assignee: d.assignee,
        kind: d.kind,
        dueAt: d.dueAt,
        // Notes are for the team only. They never go to AI, the CRM or a notification.
        note: d.note || null,
        status: 'open',
        outcome: null,
        createdBy: by,
        createdAt: now(),
        doneAt: null,
        doneBy: null,
      };
      await insert('followups', rec);
      await log(p.id, `${KIND_LABEL[d.kind]} assigned to ${volunteerName(d.assignee)}, due ${d.dueAt}`, by);
      return json({ followup: followupJson(rec) }, 201);
    }),
  ],

  'POST /api/admin/followups/:id/done': [
    requireAdmin,
    safe('followup-done', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = doneSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: 'Say how it went.' }, 400);
      const w = await loadWorld();
      const f = w.followups.find(x => x.id === ctx.params.id);
      if (!f) return json({ error: 'That follow-up was not found.' }, 404);
      if (f.status === 'done') return json({ error: 'This follow-up is already done.' }, 409);
      const d = parsed.data;
      const next: Stored<FollowupRec> = { ...f, status: 'done', outcome: d.outcome, doneAt: now(), doneBy: by };
      if (d.note) next.note = f.note ? `${f.note}\n${d.note}` : d.note;
      await save('followups', next);
      const outcome = { reached: 'reached them', no_answer: 'no answer yet', not_needed: 'not needed' }[d.outcome];
      await log(f.personId, `${KIND_LABEL[f.kind]} done: ${outcome}`, by);
      const p = w.people.find(x => x.id === f.personId);
      if (p && d.stage && d.stage !== p.stage) await setStage(w, p, d.stage, undefined, by);
      return json({ followup: followupJson(next) });
    }),
  ],

  'POST /api/admin/person/:id/stage': [
    requireAdmin,
    safe('stage', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = stageSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: 'Choose a stage.' }, 400);
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const { stage, groupId } = parsed.data;
      if (groupId && !GROUPS.some(g => g.id === groupId)) return json({ error: 'That group does not exist.' }, 400);
      await setStage(w, p, stage, groupId, by);
      return json({ ok: true });
    }),
  ],

  'POST /api/admin/groups': [
    requireAdmin,
    safe('groups', async () => {
      const w = await loadWorld();
      return json({
        groups: GROUPS.map(g => {
          const members = w.people.filter(p => p.groupId === g.id);
          return {
            id: g.id,
            name: g.name,
            kind: g.kind,
            area: g.area,
            meets: g.meets,
            leader: g.leader,
            description: g.description,
            members: members.length,
            quiet: members.filter(p => p.attended && attendancePattern(p.attended).quiet).length,
            joining: w.suggestions.filter(s => s.status === 'approved' && s.finalGroupId === g.id).length,
          };
        }),
      });
    }),
  ],

  'POST /api/admin/events/list': [
    requireAdmin,
    safe('events-list', async () => json({ events: (await allEvents()).slice(0, 50) })),
  ],

  'POST /api/admin/events': [
    requireAdmin,
    safe('events-create', async ctx => {
      const parsed = newEventSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: 'Give a name, start time and QR expiry.' }, 400);
      const { name, startsAt, qrExpiresAt } = parsed.data;
      if (new Date(qrExpiresAt) <= new Date(startsAt)) {
        return json({ error: 'The QR code must expire after the event starts.' }, 400);
      }
      const slug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40) || 'event';
      const id = `${slug}-${crypto.randomUUID().slice(0, 6)}`;
      await insert<EventRec>('events', {
        id,
        name,
        startsAt: new Date(startsAt).toISOString(),
        qrExpiresAt: new Date(qrExpiresAt).toISOString(),
        createdAt: now(),
      });
      return json({ id }, 201);
    }),
  ],

  'POST /api/admin/events/:id/qr': [
    requireAdmin,
    safe('events-qr', async ctx => {
      const event = await getEvent(ctx.params.id);
      if (!event) return json({ error: 'That event was not found.' }, 404);
      const expiresAt = new Date(event.qrExpiresAt);
      if (expiresAt.getTime() <= Date.now()) return json({ error: "This event's QR code has expired." }, 410);
      const token = await signQrToken(await qrKey(), event.id, expiresAt);
      // The browser turns this into the full link, because only it knows the address the app is served from.
      return json({ eventId: event.id, token, eventName: event.name, expiresAt: event.qrExpiresAt });
    }),
  ],

  'POST /api/admin/crm-sync/:id': [
    requireAdmin,
    safe('crm-sync', async ctx => {
      const v = (await listAll<VisitorRec>('visitors')).find(x => x.id === ctx.params.id);
      if (!v) return json({ error: 'That visitor was not found.' }, 404);
      return json({ status: (await runCrmSync(v)).crmStatus });
    }),
  ],

  // Demo controls. Only fictional data exists in this app, and reset needs the word RESET typed in.
  'POST /api/admin/demo': [
    requireAdmin,
    safe('demo', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const body = (ctx.body ?? {}) as { action?: string; confirm?: string };
      if (body.action === 'members') {
        if (!(await demoMembersOn())) {
          await insert<Setting>('settings', { id: 'demo-members', value: 'on', createdAt: now() });
        }
        return json({ ok: true, members: 500 });
      }
      if (body.action === 'samples') {
        let added = 0;
        for (const s of SAMPLE_VISITORS) {
          const data = connectSchema.parse({
            eventId: DEMO_EVENT.id,
            source: 'qr_connect',
            ...s,
            consents: { store: true, contact: true },
          });
          const { created } = await saveVisitor(data, DEMO_EVENT, 'sample', 'sample');
          if (created) added++;
        }
        return json({ ok: true, added });
      }
      if (body.action === 'reset') {
        if (body.confirm !== 'RESET') return json({ error: 'Type RESET to confirm.' }, 400);
        let removed = 0;
        for (const t of ['visitors', 'suggestions', 'followups', 'activity', 'member_state']) {
          removed += await clearTable(t);
        }
        const flags = (await listAll<Setting>('settings', 1)).filter(s => s.id === 'demo-members').map(s => s.key);
        if (flags.length) await db.delete('settings', flags);
        return json({ ok: true, removed });
      }
      return json({ error: 'Unknown demo action.' }, 400);
    }),
  ],
});
