// Connection Matters backend on AppDeploy.
// Every recommendation and message is stored as a proposal; only a signed-in volunteer can approve it.
import { ai, db, json, router, secrets, type RouterContext } from '@appdeploy/sdk';
import { z } from 'zod';
import { buildVCard, connectSchema, type ConnectData } from '../shared/connect';
import { checkText } from '../shared/moderation';
import {
  CYCLES,
  GROUPS,
  STAGES,
  VOLUNTEERS,
  attendancePattern,
  cycleFor,
  groupName,
  nextStage,
  normalizeStage,
  simulatedMembers,
  suggestAssignee,
  volunteerName,
  weekKey,
  type CycleWindow,
  type Member,
  type Pattern,
  type Stage,
  type TouchChannel,
  type TouchOutcome,
} from '../shared/people';
import { syncVisitor, type CrmConfig } from './crm';
import { checkinFor, suggestFor, ruleSuggestion, type Match } from './logic';
import { askCarex, checkPost, dailyDose, draftReport, fetchVerse, type Dose, type HubInfo, type ReportDraft } from './carex';
import { AREA_CENTRES, LANGUAGES, MOODS, languageName, verseFor, weekStreak } from '../shared/member';
import { LOCK_AFTER, LOCK_MS, PIN_RULE, checkPin, hashPin, phoneHash } from './auth';
import { generateVapid, isPushEndpoint, sendPush, type VapidKeys } from './push';
import { normalizePhone } from '../shared/connect';
import { cryptoApi as crypto, safeEqual, signQrToken, verifyQrToken } from './qr-token';

const CHURCH = 'The WaterBrook Church';

// The fictional demo service. It always exists, so the visitor card can be tried without setup.
const DEMO_EVENT: EventRec = {
  id: 'sun-2026-12-13-2nd',
  name: 'Sunday 13 December, Celebration Service',
  startsAt: '2026-12-13T09:00:00.000Z',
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
    gender: 'Male',
    maritalStatus: 'Single',
    profession: 'Professional',
    visiting: 'Staying close by',
    hopingToFind: 'I moved to Lagos for work. Friends my age and a midweek group near Lekki.',
    interests: ['brook-business-alliance'],
  },
  {
    firstName: 'Amaka',
    lastName: 'Eze',
    phone: '0803 000 0002',
    area: 'Surulere',
    gender: 'Female',
    maritalStatus: 'Married',
    profession: 'Professional',
    visiting: 'Staying close by',
    hopingToFind: 'Somewhere my kids are looked after while I meet other parents.',
    interests: ['kidstone'],
  },
  {
    firstName: 'Tunde',
    lastName: 'Bakare',
    phone: '0803 000 0003',
    area: 'Yaba',
    gender: 'Male',
    maritalStatus: 'Single',
    profession: 'Student',
    visiting: 'Staying close by',
    hopingToFind: 'I play keyboard and would love to serve in music, and meet other students.',
    interests: ['creatives'],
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
  gender?: string | null;
  maritalStatus?: string | null;
  birthday?: string | null; // DD-MM
  profession?: string | null;
  heardFrom?: string | null;
  visiting?: string | null;
  interests?: string[];
  hopingToFind: string | null;
  /** Private to the pastoral team. Never sent to AI, the CRM or the leadership sheet. */
  prayerRequest?: string | null;
  feedback?: string | null;
  wantsMembership?: boolean;
  captureMode?: 'self_qr' | 'lounge_assisted';
  capturedBy?: string | null;
  /** The pastor's prayer or context note from the lounge. Private, like prayer requests. */
  pastoralNote?: string | null;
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

interface TouchpointRec {
  id: string;
  personId: string;
  cycleWindow: CycleWindow;
  weekKey: string;
  touchpointNumber: number;
  channel: TouchChannel;
  outcome: TouchOutcome;
  volunteer: string;
  summary: string;
  nextAngle: string | null;
  createdAt: string;
}

/** A 15-minute lock so two Red Carpet volunteers never call the same person at once. */
interface ClaimRec {
  id: string; // the person id
  by: string;
  expiresAt: string;
}

/**
 * A member app profile. Its own id, not the visitor record's, so a link never opens someone else's details:
 * it holds only what was typed on the card that created it. personId links it to the desk record privately.
 */
interface MemberProfileRec {
  id: string;
  personId: string | null;
  firstName: string;
  area: string | null;
  gender: string | null;
  maritalStatus: string | null;
  profession: string | null;
  interests: string[];
  hubs: string[];
  language: string;
  mapVisible: boolean;
  weeks: string[]; // Mondays of weeks the app was opened
  pastorAskedAt: string | null;
  demo: boolean;
  createdAt: string;
  /** Keyed hash of the phone number, for sign-in. The number itself is not kept here. */
  phoneHash?: string | null;
  pinHash?: string | null;
  failedPins?: number;
  lockedUntil?: string | null;
  inviteCode?: string;
  invitedBy?: string | null;
}

interface PushSubRec {
  id: string; // hash of the endpoint
  memberId: string;
  endpoint: string;
  createdAt: string;
}

interface PostRec {
  id: string;
  hubId: string;
  memberId: string;
  firstName: string;
  text: string;
  status: 'published' | 'held';
  category: string;
  createdAt: string;
}

/** Counts only: what was used, never what was said. Feeds the leaders' analytics. */
interface UsageRec {
  id: string;
  kind:
    | 'app_open'
    | 'carex'
    | 'post'
    | 'hub_join'
    | 'map_on'
    | 'pastor_ask'
    | 'report'
    | 'signup'
    | 'signin'
    | 'dose'
    | 'share'
    | 'invite_open'
    | 'push_on'
    | 'push_sent';
  hubId: string | null;
  day: string;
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
  gender: string | null;
  maritalStatus: string | null;
  profession: string | null;
  birthday: string | null;
  heardFrom: string | null;
  visiting: string | null;
  interests: string[];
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
    lifeStage: [v.maritalStatus, v.profession].filter(Boolean).join(', ') || v.lifeStage,
    gender: v.gender ?? null,
    maritalStatus: v.maritalStatus ?? null,
    profession: v.profession ?? null,
    birthday: v.birthday ?? null,
    heardFrom: v.heardFrom ?? null,
    visiting: v.visiting ?? null,
    interests: v.interests ?? [],
    hopingToFind: v.hopingToFind,
    stage: normalizeStage(v.stage),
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
    lifeStage: `${m.maritalStatus}, ${m.profession}`,
    gender: m.gender,
    maritalStatus: m.maritalStatus,
    profession: m.profession,
    birthday: null,
    heardFrom: null,
    visiting: 'Staying close by',
    interests: [],
    hopingToFind: null,
    stage: state?.stage ? normalizeStage(state.stage) : m.stage,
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
  touchpoints: Stored<TouchpointRec>[];
  claims: Stored<ClaimRec>[];
  people: Person[];
  demoMembers: boolean;
}

/** Everything the desk needs, read once per request. Demo scale: hundreds of records, not millions. */
async function loadWorld(): Promise<World> {
  const [visitors, suggestions, followups, memberStates, touchpoints, claims, demoMembers] = await Promise.all([
    listAll<VisitorRec>('visitors'),
    listAll<SuggestionRec>('suggestions'),
    listAll<FollowupRec>('followups'),
    listAll<MemberState>('member_state'),
    listAll<TouchpointRec>('touchpoints'),
    listAll<ClaimRec>('claims'),
    demoMembersOn(),
  ]);
  const people = visitors.map(visitorPerson);
  if (demoMembers) {
    const states = new Map(memberStates.map(s => [s.id, s]));
    for (const m of simulatedMembers()) people.push(memberPerson(m, states.get(m.id)));
  }
  return { visitors, suggestions, followups, memberStates, touchpoints, claims, people, demoMembers };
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
    ...touchState(p.id, w),
  };
}

function touchJson(t: TouchpointRec) {
  const { key: _key, ...rest } = t as Stored<TouchpointRec>;
  return { ...rest, volunteerName: volunteerName(t.volunteer) };
}

/** Where a person stands in the rotation: touches per window this week, the last handoff, and any lock. */
function touchState(personId: string, w: World) {
  const today = lagosToday();
  const week = weekKey(today);
  const mine = w.touchpoints
    .filter(t => t.personId === personId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const count = (c: CycleWindow) => mine.filter(t => t.cycleWindow === c && t.weekKey === week).length;
  const claim = w.claims.find(c => c.id === personId && c.expiresAt > now());
  return {
    touches: {
      mon_tue_pre_midweek: count('mon_tue_pre_midweek'),
      sat_sun_pre_sunday: count('sat_sun_pre_sunday'),
      extended_care: count('extended_care'),
    },
    lastTouch: mine[0] ? touchJson(mine[0]) : null,
    claim: claim ? { by: claim.by, byName: volunteerName(claim.by), expiresAt: claim.expiresAt } : null,
  };
}

/** Who belongs in each rotation queue. */
function inWindow(p: Person, c: CycleWindow): boolean {
  if (c === 'mon_tue_pre_midweek') return p.stage === 'welcomed' || p.stage === 'mon_tue_active';
  if (c === 'sat_sun_pre_sunday') return p.stage === 'midweek_attended' || p.stage === 'sat_sun_active';
  return p.careFlag || Boolean(p.attended && attendancePattern(p.attended).quiet);
}

function rotationQueue(w: World, c: CycleWindow) {
  return w.people
    .filter(p => inWindow(p, c))
    .map(p => personRow(p, w))
    .sort((a, b) => a.touches[c] - b.touches[c] || a.lastSeenAt.localeCompare(b.lastSeenAt));
}

/** Birthday (DD-MM) in the next 7 days, counting from today in Lagos. */
function birthdayThisWeek(birthday: string | null): boolean {
  if (!birthday) return false;
  const today = new Date(`${lagosToday()}T12:00:00Z`);
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + i);
    const key = `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (key === birthday) return true;
  }
  return false;
}

/** "Who needs attention this week": the list a volunteer works from on Monday morning. */
function attention(w: World) {
  const today = lagosToday();
  const weekEnd = endOfWeek();
  const recent = Date.now() - 21 * 86400_000;
  const byId = new Map(w.people.map(p => [p.id, p]));

  const needWelcome = w.people
    .filter(p => p.kind === 'visitor' && p.stage === 'welcomed' && new Date(p.createdAt).getTime() > recent)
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

  const rotation = CYCLES.map(c => {
    const q = rotationQueue(w, c.id);
    return { id: c.id, label: c.label, goal: c.goal, people: q.length, needTouches: q.filter(r => r.touches[c.id] < 3).length };
  });
  const prayer = w.visitors
    .filter(v => v.prayerRequest || v.pastoralNote)
    .filter(v => !w.followups.some(f => f.personId === v.id && f.kind === 'pastoral' && f.status === 'done'))
    .map(v => personRow(visitorPerson(v), w));
  const birthdays = w.people
    .filter(p => birthdayThisWeek(p.birthday))
    .map(p => ({ person: personRow(p, w), birthday: p.birthday }));
  const membership = w.visitors.filter(v => v.wantsMembership).length;
  // "On this day": first-timers reaching 1 month, 3 months or 1 year since their first visit, within the next 7 days.
  const marks = [
    { months: 1, label: 'One month since their first visit' },
    { months: 3, label: 'Three months since their first visit' },
    { months: 12, label: 'One year since their first visit' },
  ];
  const milestones = w.visitors.flatMap(v => {
    const first = v.createdAt.slice(0, 10);
    const hit = marks.find(m => {
      const d = new Date(`${first}T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + m.months);
      const key = d.toISOString().slice(0, 10);
      return key >= today && key <= weekEnd;
    });
    return hit ? [{ person: personRow(visitorPerson(v), w), label: hit.label }] : [];
  });

  return {
    today,
    weekEnd,
    openWindow: cycleFor(today),
    rotation,
    prayer,
    birthdays,
    membership,
    milestones,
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

const STAGE_IDS = [
  'welcomed',
  'mon_tue_active',
  'midweek_attended',
  'sat_sun_active',
  'second_visit_completed',
  'integrated',
] as const;

const touchSchema = z.object({
  cycleWindow: z.enum(['mon_tue_pre_midweek', 'sat_sun_pre_sunday', 'extended_care']).optional(),
  channel: z.enum(['whatsapp', 'phone_call', 'sms', 'in_person']),
  outcome: z.enum([
    'connected_warm',
    'connected_needs_prayer',
    'voicemail_no_answer',
    'whatsapp_sent',
    'confirmed_attending',
    'wrong_number',
  ]),
  summary: z.string().trim().min(3, 'Say briefly what happened, for the next volunteer.').max(500),
  nextAngle: z.string().trim().max(300).optional(),
});

const loungeSchema = z.object({
  firstName: z.string().trim().min(1, 'Add their first name.').max(60),
  lastName: z.string().trim().max(60).optional(),
  phone: z.string().trim().min(7, 'Add their phone or WhatsApp number.').max(30),
  area: z.string().trim().max(60).optional(),
  gender: z.enum(['Male', 'Female']).optional(),
  interests: z.array(z.string().max(40)).max(8).optional(),
  pastoralNote: z.string().trim().max(600).optional(),
  consentContact: z.boolean(),
  consentStore: z.literal(true, 'They need to agree that we keep their details.'),
});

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
  method: Consents['method'],
  extra: { captureMode?: VisitorRec['captureMode']; capturedBy?: string; pastoralNote?: string } = {}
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
      gender: existing.gender ?? data.gender ?? null,
      maritalStatus: existing.maritalStatus ?? data.maritalStatus ?? null,
      birthday: existing.birthday ?? data.birthday ?? null,
      profession: existing.profession ?? data.profession ?? null,
      heardFrom: existing.heardFrom ?? data.heardFrom ?? null,
      visiting: data.visiting ?? existing.visiting ?? null,
      interests: [...new Set([...(existing.interests ?? []), ...(data.interests ?? [])])],
      hopingToFind: existing.hopingToFind ?? data.hopingToFind ?? null,
      prayerRequest: data.prayerRequest ?? existing.prayerRequest ?? null,
      feedback: data.feedback ?? existing.feedback ?? null,
      wantsMembership: Boolean(existing.wantsMembership) || data.wantsMembership,
      pastoralNote: extra.pastoralNote ?? existing.pastoralNote ?? null,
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
    extra.captureMode === 'lounge_assisted'
      ? `Red Carpet lounge, with ${volunteerName(extra.capturedBy)}`
      : source === 'volunteer_scan'
        ? 'volunteer scan'
        : source === 'sample'
          ? 'sample visitor'
          : 'QR first-timer card';
  const base: VisitorRec = {
    id: crypto.randomUUID(),
    firstName: data.firstName,
    lastName: data.lastName ?? null,
    phoneE164: data.phoneE164,
    email: data.email ?? null,
    area: data.area ?? null,
    lifeStage: data.lifeStage ?? null,
    gender: data.gender ?? null,
    maritalStatus: data.maritalStatus ?? null,
    birthday: data.birthday ?? null,
    profession: data.profession ?? null,
    heardFrom: data.heardFrom ?? null,
    visiting: data.visiting ?? null,
    interests: (data.interests ?? []).filter(id => GROUPS.some(g => g.id === id)),
    hopingToFind: data.hopingToFind ?? null,
    prayerRequest: data.prayerRequest ?? null,
    feedback: data.feedback ?? null,
    wantsMembership: data.wantsMembership,
    captureMode: extra.captureMode ?? 'self_qr',
    capturedBy: extra.capturedBy ?? null,
    pastoralNote: extra.pastoralNote ?? null,
    source,
    firstEventId: event.id,
    vcard: '',
    stage: 'welcomed',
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

// ---------- Member app (v0.9) ----------

const MEMBER_LINK_DAYS = 365;
const APP_URL = 'https://connection-matters-7iek5k.v2.appdeploy.ai/';

async function memberToken(memberId: string): Promise<string> {
  return signQrToken(await qrKey(), `member:${memberId}`, new Date(Date.now() + MEMBER_LINK_DAYS * 86400000));
}

async function newMemberProfile(
  data: Pick<ConnectData, 'firstName' | 'area' | 'gender' | 'maritalStatus' | 'profession' | 'interests'> & {
    phoneE164?: string | null;
  },
  personId: string | null,
  demo = false,
  extra: { pinHash?: string; invitedBy?: string | null } = {}
): Promise<{ id: string; token: string }> {
  const rec: MemberProfileRec = {
    phoneHash: data.phoneE164 ? await phoneHash(await qrKey(), data.phoneE164) : null,
    pinHash: extra.pinHash ?? null,
    failedPins: 0,
    lockedUntil: null,
    inviteCode: crypto.randomUUID().replace(/-/g, '').slice(0, 8),
    invitedBy: extra.invitedBy ?? null,
    id: crypto.randomUUID(),
    personId,
    firstName: data.firstName,
    area: data.area ?? null,
    gender: data.gender ?? null,
    maritalStatus: data.maritalStatus ?? null,
    profession: data.profession ?? null,
    interests: (data.interests ?? []).filter(id => GROUPS.some(g => g.id === id)),
    hubs: ['red-carpet'],
    language: 'en',
    mapVisible: false,
    weeks: [],
    pastorAskedAt: null,
    demo,
    createdAt: now(),
  };
  await insert('member_profiles', rec);
  return { id: rec.id, token: await memberToken(rec.id) };
}

/** Checks the member link from the body: { memberId, token }. */
async function memberFrom(ctx: RouterContext): Promise<Stored<MemberProfileRec> | null> {
  const body = (ctx.body ?? {}) as { memberId?: unknown; token?: unknown };
  if (typeof body.memberId !== 'string' || typeof body.token !== 'string' || body.memberId.length > 64) return null;
  const check = await verifyQrToken(await qrKey(), `member:${body.memberId}`, body.token);
  if (check !== 'valid') return null;
  const all = await listAll<MemberProfileRec>('member_profiles');
  return all.find(m => m.id === body.memberId) ?? null;
}

function requireMember(handler: (ctx: RouterContext, m: Stored<MemberProfileRec>) => Promise<ReturnType<typeof json>>) {
  return async (ctx: RouterContext) => {
    const m = await memberFrom(ctx);
    if (!m) return json({ error: 'This link has expired or is not valid. Ask the Red Carpet team for a new one.' }, 401);
    return handler(ctx, m);
  };
}

async function usage(kind: UsageRec['kind'], hubId: string | null = null) {
  try {
    await insert<UsageRec>('usage', { id: crypto.randomUUID(), kind, hubId, day: lagosToday() });
  } catch {
    // Counting never blocks the member.
  }
}

const hubInfo = (g: (typeof GROUPS)[number]): HubInfo => ({
  id: g.id,
  name: g.name,
  kind: g.kind,
  meets: g.meets,
  description: g.description,
  official: g.official,
});

/** The next service from now, in Lagos time: Sunday 10:00 or Wednesday 18:30. */
function nextService(): { name: string; at: string } {
  const lagos = new Date(Date.now() + 3600000); // UTC+1
  for (let i = 0; i < 8; i++) {
    const d = new Date(lagos);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.getUTCDay();
    const slot = day === 0 ? { h: 10, m: 0, name: 'Sunday Celebration Service' } : day === 3 ? { h: 18, m: 30, name: 'Midweek Prayer Service' } : null;
    if (!slot) continue;
    const at = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), slot.h - 1, slot.m));
    if (at.getTime() > Date.now()) return { name: slot.name, at: at.toISOString() };
  }
  return { name: 'Sunday Celebration Service', at: now() };
}

async function todaysVerse(): Promise<{ reference: string; text: string } | null> {
  const reference = verseFor(lagosToday());
  const cache = await listAll<{ id: string; text: string; reference: string }>('verses', 1);
  const hit = cache.find(v => v.id === reference);
  if (hit) return { reference: hit.reference, text: hit.text };
  const fresh = await fetchVerse(reference);
  if (fresh) {
    try {
      await insert('verses', { id: reference, ...fresh });
    } catch {
      // Cached next time.
    }
  }
  return fresh;
}

const memberJson = (m: MemberProfileRec) => ({
  id: m.id,
  hasPin: Boolean(m.pinHash),
  inviteCode: m.inviteCode ?? m.id.slice(0, 8),
  firstName: m.firstName,
  area: m.area,
  hubs: m.hubs,
  language: m.language,
  mapVisible: m.mapVisible,
  demo: m.demo,
});

const memberPrefsSchema = z.object({
  language: z.enum(LANGUAGES.map(l => l.id) as [string, ...string[]]).optional(),
  mapVisible: z.boolean().optional(),
  area: z.string().max(60).optional(),
});

const carexSchema = z.object({
  hubId: z.string().max(60),
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(2000) }))
    .max(20)
    .default([]),
});

const pinSchema = z.string().regex(PIN_RULE, 'Choose a PIN of 4 to 6 numbers.');

const signupSchema = z.object({
  firstName: z.string().trim().min(1, 'Please tell us your first name.').max(60),
  phone: z.string().trim().min(7, 'Add your phone or WhatsApp number.').max(30),
  area: z.string().max(60).optional(),
  pin: pinSchema,
  consentStore: z.literal(true, 'Please agree that we keep your details, so you can sign in.'),
  consentContact: z.boolean().default(false),
  ref: z.string().max(16).optional(),
});

const signinSchema = z.object({ phone: z.string().trim().min(7).max(30), pin: z.string().max(6) });

const SIGNIN_FAIL = 'That phone number and PIN do not match. Check them, or ask the Red Carpet team to help.';

async function profileByPhone(e164: string): Promise<Stored<MemberProfileRec> | null> {
  const hash = await phoneHash(await qrKey(), e164);
  const all = await listAll<MemberProfileRec>('member_profiles');
  return all.filter(m => m.phoneHash === hash && !m.demo).sort((a, b) => Number(Boolean(b.pinHash)) - Number(Boolean(a.pinHash)))[0] ?? null;
}

// ---------- Push (no payload) ----------

async function vapidKeys(): Promise<VapidKeys> {
  const rows = await listAll<Setting>('settings', 1);
  const pick = () => rows.filter(r => r.id === 'vapid').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const found = pick();
  if (found) return JSON.parse(found.value) as VapidKeys;
  const keys = await generateVapid();
  await insert<Setting>('settings', { id: 'vapid', value: JSON.stringify(keys), createdAt: now() });
  const again = (await listAll<Setting>('settings', 1)).filter(r => r.id === 'vapid').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return JSON.parse(again.value) as VapidKeys;
}

async function endpointId(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(digest).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
}

async function pushAll(onlyMember?: string): Promise<{ sent: number; removed: number }> {
  const keys = await vapidKeys();
  const subs = (await listAll<PushSubRec>('push_subs', 8)).filter(s => !onlyMember || s.memberId === onlyMember);
  let sent = 0;
  const gone: string[] = [];
  for (const s of subs) {
    const r = await sendPush(s.endpoint, keys, APP_URL);
    if (r === 'sent') sent++;
    if (r === 'gone') gone.push(s.key);
  }
  if (gone.length) await db.delete('push_subs', gone);
  if (sent) await usage('push_sent');
  return { sent, removed: gone.length };
}

const doseSchema = z.object({ mood: z.enum(MOODS).nullable().optional() });

const postSchema = z.object({ text: z.string().trim().min(2, 'Write a little more.').max(600) });

// ---------- Leaders: analytics ----------

function weekStart(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

async function analytics() {
  const [w, profiles, posts, use] = await Promise.all([
    loadWorld(),
    listAll<MemberProfileRec>('member_profiles'),
    listAll<PostRec>('posts'),
    listAll<UsageRec>('usage', 8),
  ]);
  const visitors = w.visitors;
  const today = lagosToday();
  const weeks: string[] = [];
  for (let i = 11; i >= 0; i--) weeks.push(weekStart(addDays(today, -7 * i)));
  const count = <T,>(xs: T[], f: (x: T) => string | null | undefined) => {
    const out: Record<string, number> = {};
    for (const x of xs) {
      const k = f(x) || 'Not given';
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  const firstTimersByWeek = weeks.map(wk => ({ week: wk, count: visitors.filter(v => weekStart(v.createdAt) === wk).length }));
  const stages = STAGES.map(s => ({
    id: s.id,
    label: s.label,
    visitors: w.people.filter(p => p.kind === 'visitor' && p.stage === s.id).length,
    members: w.people.filter(p => p.kind === 'member' && p.stage === s.id).length,
  }));
  const reached = (wave: CycleWindow) =>
    visitors.filter(v => w.touchpoints.some(t => t.personId === v.id && t.cycleWindow === wave)).length;
  const fullWave = (wave: CycleWindow) =>
    visitors.filter(v => w.touchpoints.filter(t => t.personId === v.id && t.cycleWindow === wave).length >= 3).length;
  const second = w.people.filter(p => p.kind === 'visitor' && ['second_visit_completed', 'integrated'].includes(p.stage)).length;
  const integrated = w.people.filter(p => p.kind === 'visitor' && p.stage === 'integrated').length;
  const members = w.people.filter(p => p.kind === 'member');
  const quiet = members.filter(p => p.attended && attendancePattern(p.attended).quiet).length;
  const hubCounts = GROUPS.map(g => ({
    id: g.id,
    name: g.name,
    official: g.official,
    members: profiles.filter(m => m.hubs.includes(g.id)).length + members.filter(p => p.groupId === g.id).length,
    posts: posts.filter(p => p.hubId === g.id && p.status === 'published').length,
    carex: use.filter(u => u.kind === 'carex' && u.hubId === g.id).length,
  })).sort((a, b) => b.members - a.members);
  const usageByKind = count(use, u => u.kind);
  const activeWeek = new Set(use.filter(u => u.day >= addDays(today, -6)).map(u => u.kind + u.hubId)).size;
  const load = openLoad(w.followups);
  return {
    today,
    simulatedMembers: w.demoMembers ? members.length : 0,
    totals: {
      firstTimers: visitors.length,
      lounge: visitors.filter(v => v.captureMode === 'lounge_assisted').length,
      selfQr: visitors.filter(v => v.captureMode !== 'lounge_assisted').length,
      wantsMembership: visitors.filter(v => v.wantsMembership).length,
      monTueReached: reached('mon_tue_pre_midweek'),
      monTueFull: fullWave('mon_tue_pre_midweek'),
      satSunReached: reached('sat_sun_pre_sunday'),
      secondVisit: second,
      integrated,
      touchpoints: w.touchpoints.length,
      followupsOpen: w.followups.filter(f => f.status === 'open').length,
      followupsDone: w.followups.filter(f => f.status === 'done').length,
      quietMembers: quiet,
      appMembers: profiles.filter(m => !m.demo).length,
      mapVisible: profiles.filter(m => m.mapVisible).length,
      posts: posts.filter(p => p.status === 'published').length,
      postsHeld: posts.filter(p => p.status === 'held').length,
      carexChats: usageByKind.carex ?? 0,
      pastorAsks: usageByKind.pastor_ask ?? 0,
      signups: usageByKind.signup ?? 0,
      doses: usageByKind.dose ?? 0,
      shares: usageByKind.share ?? 0,
      inviteOpens: usageByKind.invite_open ?? 0,
      invitedMembers: profiles.filter(m => m.invitedBy).length,
      pushOn: usageByKind.push_on ?? 0,
      activeThisWeek: activeWeek,
    },
    firstTimersByWeek,
    stages,
    heardFrom: count(visitors, v => v.heardFrom),
    areas: count([...visitors.map(v => v.area), ...members.map(m => m.area)], a => a),
    visiting: count(visitors, v => v.visiting),
    hubs: hubCounts,
    teamLoad: VOLUNTEERS.map(v => ({ id: v.id, name: v.name, open: load[v.id] ?? 0 })),
  };
}

type Analytics = Awaited<ReturnType<typeof analytics>>;

function reportFacts(a: Analytics): Record<string, string | number> {
  const t = a.totals;
  const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : 'n/a');
  return {
    'Report date': a.today,
    'First-timers registered (all time)': t.firstTimers,
    'Registered in the lounge by Red Carpet': t.lounge,
    'Registered on their own phone': t.selfQr,
    'First-timers reached in the Mon-Tue wave': `${t.monTueReached} (${pct(t.monTueReached, t.firstTimers)})`,
    'Given all 3 Mon-Tue touchpoints': t.monTueFull,
    'Reached in the Sat-Sun wave': t.satSunReached,
    'Came back for a second Sunday or more': `${t.secondVisit} (${pct(t.secondVisit, t.firstTimers)})`,
    'Integrated into a ministry or community': `${t.integrated} (${pct(t.integrated, t.firstTimers)})`,
    'Would like to become members': t.wantsMembership,
    'Follow-ups open / done': `${t.followupsOpen} / ${t.followupsDone}`,
    'Simulated demo members loaded': a.simulatedMembers,
    'Simulated members gone quiet': t.quietMembers,
    'Member app profiles': t.appMembers,
    'Hub posts published / held for safety': `${t.posts} / ${t.postsHeld}`,
    'CareX conversations': t.carexChats,
    'Asked for a pastor from the app': t.pastorAsks,
    'Daily Doses opened': t.doses,
    'Shares from the app / invite links opened': `${t.shares} / ${t.inviteOpens}`,
    'Members who joined from an invite': t.invitedMembers,
    'Top hubs by members': a.hubs.slice(0, 3).map(h => `${h.name} (${h.members})`).join(', '),
    'How first-timers heard about TWB': Object.entries(a.heardFrom).map(([k, v]) => `${k} ${v}`).join(', '),
  };
}

function ruleReport(a: Analytics): ReportDraft {
  const t = a.totals;
  const rate = t.firstTimers ? Math.round((100 * t.secondVisit) / t.firstTimers) : 0;
  return {
    headline: `${t.firstTimers} first-timers welcomed; ${rate}% have come back for a second Sunday or more.`,
    summary: `Red Carpet registered ${t.lounge} guests in the lounge and ${t.selfQr} registered on their own phone. ${t.monTueReached} were reached in the Mon-Tue wave and ${t.integrated} have joined a ministry or community.`,
    wins: [
      `${t.touchpoints} follow-up touchpoints logged with handoff notes.`,
      `${t.wantsMembership} first-timers said they would like to become members.`,
      `${t.appMembers} people are using the member app, with ${t.posts} hub posts.`,
    ],
    risks: [
      `${Math.max(0, t.firstTimers - t.monTueReached)} first-timers have not yet been reached in the Mon-Tue wave.`,
      `${t.followupsOpen} follow-ups are still open.`,
    ],
    actions: [
      'Give every first-timer from Sunday their first Mon-Tue touchpoint by Tuesday evening.',
      'Invite those who would like membership to the next membership class.',
      'Ask hub leaders to welcome new hub members in person on Sunday.',
    ],
    source: 'rules',
  };
}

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
      const member = await newMemberProfile(data, record.id);
      return json({ status: 'received', firstName: data.firstName, member }, 201);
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
      const v = w.visitors.find(x => x.id === p.id);
      const touchpoints = w.touchpoints
        .filter(t => t.personId === p.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(touchJson);
      return json({
        person: {
          ...personRow(p, w),
          hopingToFind: p.hopingToFind,
          attended: p.attended,
          gender: p.gender,
          maritalStatus: p.maritalStatus,
          profession: p.profession,
          birthday: p.birthday,
          heardFrom: p.heardFrom,
          visiting: p.visiting,
          interests: p.interests,
          wantsMembership: Boolean(v?.wantsMembership),
          captureMode: v?.captureMode ?? (p.kind === 'member' ? null : 'self_qr'),
          capturedByName: v?.capturedBy ? volunteerName(v.capturedBy) : null,
          // Private to the pastoral team: shown on the desk, never sent to AI, the CRM or the sheet.
          prayerRequest: v?.prayerRequest ?? null,
          pastoralNote: v?.pastoralNote ?? null,
          feedback: v?.feedback ?? null,
        },
        touchpoints,
        openWindow: cycleFor(lagosToday()),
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
              {
                firstName: p.firstName,
                area: p.area,
                gender: p.gender,
                maritalStatus: p.maritalStatus,
                profession: p.profession,
                visiting: p.visiting,
                interests: p.interests,
                hopingToFind: p.hopingToFind,
              },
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

  // ---------- Rotational follow-up (Update 001) ----------

  'POST /api/admin/rotation': [
    requireAdmin,
    safe('rotation', async ctx => {
      const asked = (ctx.body as { cycle?: string } | null)?.cycle;
      const today = lagosToday();
      const cycle = (CYCLES.some(c => c.id === asked) ? asked : cycleFor(today)) as CycleWindow;
      const w = await loadWorld();
      const queue = rotationQueue(w, cycle);
      return json({
        cycle,
        openWindow: cycleFor(today),
        counts: Object.fromEntries(CYCLES.map(c => [c.id, rotationQueue(w, c.id).length])),
        people: queue.slice(0, 120),
        total: queue.length,
      });
    }),
  ],

  'POST /api/admin/person/:id/claim': [
    requireAdmin,
    safe('claim', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const release = (ctx.body as { release?: boolean } | null)?.release === true;
      const claims = await listAll<ClaimRec>('claims');
      const current = claims.find(c => c.id === ctx.params.id);
      if (release) {
        if (current && current.by === by) await db.delete('claims', [current.key]);
        return json({ ok: true });
      }
      if (current && current.expiresAt > now() && current.by !== by) {
        const mins = Math.max(1, Math.ceil((new Date(current.expiresAt).getTime() - Date.now()) / 60000));
        return json(
          { error: `${volunteerName(current.by)} is on this one right now (${mins} minutes left).`, claim: { by: current.by, byName: volunteerName(current.by), expiresAt: current.expiresAt } },
          409
        );
      }
      const rec: ClaimRec = { id: ctx.params.id, by, expiresAt: new Date(Date.now() + 15 * 60000).toISOString() };
      if (current) await save('claims', { ...rec, key: current.key });
      else await insert('claims', rec);
      return json({ claim: { by, byName: volunteerName(by), expiresAt: rec.expiresAt } });
    }),
  ],

  'POST /api/admin/person/:id/touchpoints': [
    requireAdmin,
    safe('touchpoint', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = touchSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the touchpoint.' }, 400);
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const claim = w.claims.find(c => c.id === p.id && c.expiresAt > now());
      if (claim && claim.by !== by) {
        return json({ error: `${volunteerName(claim.by)} is on this one right now. Wait for their handoff note.` }, 409);
      }
      const d = parsed.data;
      const today = lagosToday();
      const cycleWindow = d.cycleWindow ?? cycleFor(today);
      const week = weekKey(today);
      const number = w.touchpoints.filter(t => t.personId === p.id && t.cycleWindow === cycleWindow && t.weekKey === week).length + 1;
      const rec: TouchpointRec = {
        id: crypto.randomUUID(),
        personId: p.id,
        cycleWindow,
        weekKey: week,
        touchpointNumber: number,
        channel: d.channel,
        outcome: d.outcome,
        volunteer: by,
        // Handoff notes are for the next Red Carpet volunteer. Keep pastoral details out of them.
        summary: d.summary,
        nextAngle: d.nextAngle || null,
        createdAt: now(),
      };
      await insert('touchpoints', rec);
      if (claim) await db.delete('claims', [claim.key]);
      const label = CYCLES.find(c => c.id === cycleWindow)!.label;
      await log(p.id, `${label} touchpoint ${Math.min(number, 3)}/3: ${d.channel.replace('_', ' ')}, ${d.outcome.replace(/_/g, ' ')}`, by);
      const stage = nextStage(p.stage, cycleWindow, number, d.outcome);
      if (stage !== p.stage) await setStage(w, p, stage, undefined, by);
      return json({ touchpoint: touchJson(rec), stage }, 201);
    }),
  ],

  // Red Carpet Lounge Assist: a specialist registers a guest in the lounge after the pastor has prayed with them.
  'POST /api/admin/lounge': [
    requireAdmin,
    tooLarge,
    safe('lounge', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Choose who is at the desk first.' }, 400);
      const parsed = loungeSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
        return json({ error: parsed.error.issues[0]?.message ?? 'Check the details.', fields }, 400);
      }
      const d = parsed.data;
      const card = connectSchema.safeParse({
        eventId: DEMO_EVENT.id,
        source: 'volunteer_scan',
        firstName: d.firstName,
        lastName: d.lastName,
        phone: d.phone,
        area: d.area,
        gender: d.gender,
        interests: d.interests,
        consents: { store: true, contact: d.consentContact },
      });
      if (!card.success) {
        const fields: Record<string, string> = {};
        for (const issue of card.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
        return json({ error: 'Please check the highlighted fields.', fields }, 400);
      }
      const events = await allEvents();
      const event = events.find(e => e.startsAt.slice(0, 10) === lagosToday()) ?? DEMO_EVENT;
      const { record, created } = await saveVisitor(card.data, event, 'volunteer_scan', 'verbal', {
        captureMode: 'lounge_assisted',
        capturedBy: by,
        pastoralNote: d.pastoralNote,
      });
      if (record.key) {
        try {
          await runCrmSync(record);
        } catch {
          // Saved; the CRM state shows on the desk.
        }
      }
      // Their own member app link: hubs, CareX and what is next at TWB.
      const member = await newMemberProfile(card.data, record.id);
      const appLink = `${APP_URL}#/app?m=${encodeURIComponent(member.id)}&k=${encodeURIComponent(member.token)}`;
      // A fixed, warm welcome the specialist sends from their own WhatsApp. Not AI, and only with consent.
      const welcome =
        `Hi ${d.firstName}, you're welcome to The WaterBrook Church! It was lovely to meet you in the lounge today. ` +
        'We would love to see you at our Wednesday midweek prayer service at 6:30pm, and again on Sunday at 10am. ' +
        `Here is your own TWB app, to find your people and your place: ${appLink} The Red Carpet Team`;
      const whatsappWelcomeUrl =
        d.consentContact && record.phoneE164
          ? `https://wa.me/${record.phoneE164.slice(1)}?text=${encodeURIComponent(welcome)}`
          : null;
      return json({ status: created ? 'created' : 'merged', visitorId: record.id, whatsappWelcomeUrl }, created ? 201 : 200);
    }),
  ],

  // Read-only leadership sheet: the same push the 2-hourly cron makes, on demand.
  'POST /api/admin/sheet-sync': [requireAdmin, safe('sheet-sync', async () => json(await syncLeadershipSheet()))],

  // ---------- Member app (v0.9) ----------

  // A demo member for judges and staff: no visitor record behind it.
  'POST /api/member/demo': [
    safe('member-demo', async () => {
      const member = await newMemberProfile(
        { firstName: 'Ada', area: 'Yaba', gender: 'Female', maritalStatus: 'Single', profession: 'Professional', interests: ['creatives'] },
        null,
        true
      );
      return json({ member }, 201);
    }),
  ],

  // Sign up in the app: also registers them as a first-timer for the Red Carpet desk, so nobody is missed.
  'POST /api/member/signup': [
    tooLarge,
    safe('member-signup', async ctx => {
      const parsed = signupSchema.safeParse(ctx.body);
      if (!parsed.success) {
        const fields: Record<string, string> = {};
        for (const issue of parsed.error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
        return json({ error: parsed.error.issues[0]?.message ?? 'Check the details.', fields }, 400);
      }
      const d = parsed.data;
      const e164 = normalizePhone(d.phone);
      if (!e164) return json({ error: 'That phone number does not look right.', fields: { phone: 'Check the number.' } }, 400);
      const existing = await profileByPhone(e164);
      if (existing?.pinHash) {
        return json({ error: 'You already have an account. Sign in with your phone and PIN.', code: 'exists' }, 409);
      }
      const card = connectSchema.safeParse({
        eventId: DEMO_EVENT.id,
        source: 'qr_connect',
        firstName: d.firstName,
        phone: d.phone,
        area: d.area || undefined,
        consents: { store: true, contact: d.consentContact },
      });
      if (!card.success) return json({ error: 'Please check your details.' }, 400);
      const events = await allEvents();
      const event = events.find(e => e.startsAt.slice(0, 10) === lagosToday()) ?? DEMO_EVENT;
      const { record } = await saveVisitor(card.data, event, 'qr_connect', 'self');
      const all = await listAll<MemberProfileRec>('member_profiles');
      const inviter = d.ref ? all.find(m => (m.inviteCode ?? m.id.slice(0, 8)) === d.ref) : undefined;
      const pinHash = await hashPin(d.pin);
      let member: { id: string; token: string };
      if (existing) {
        existing.pinHash = pinHash;
        existing.firstName = d.firstName;
        await save('member_profiles', existing);
        member = { id: existing.id, token: await memberToken(existing.id) };
      } else {
        member = await newMemberProfile({ ...card.data, phoneE164: e164 }, record.id, false, { pinHash, invitedBy: inviter?.id ?? null });
      }
      await usage('signup');
      return json({ member }, 201);
    }),
  ],

  'POST /api/member/signin': [
    safe('member-signin', async ctx => {
      const parsed = signinSchema.safeParse(ctx.body);
      if (!parsed.success) return json({ error: SIGNIN_FAIL }, 401);
      const e164 = normalizePhone(parsed.data.phone);
      const m = e164 ? await profileByPhone(e164) : null;
      if (!m || !m.pinHash) return json({ error: SIGNIN_FAIL }, 401);
      if (m.lockedUntil && m.lockedUntil > now()) {
        return json({ error: 'Too many tries. Wait 15 minutes, or ask the Red Carpet team to help you.' }, 429);
      }
      if (!(await checkPin(parsed.data.pin, m.pinHash))) {
        m.failedPins = (m.failedPins ?? 0) + 1;
        if (m.failedPins >= LOCK_AFTER) {
          m.failedPins = 0;
          m.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
        }
        await save('member_profiles', m);
        return json({ error: SIGNIN_FAIL }, 401);
      }
      m.failedPins = 0;
      m.lockedUntil = null;
      await save('member_profiles', m);
      await usage('signin');
      return json({ member: { id: m.id, token: await memberToken(m.id) } });
    }),
  ],

  // Set or change the PIN, so a link-based member can sign in on another phone.
  'POST /api/member/pin': [
    safe(
      'member-pin',
      requireMember(async (ctx, m) => {
        const body = (ctx.body ?? {}) as { pin?: unknown; phone?: unknown };
        const pin = pinSchema.safeParse(body.pin);
        if (!pin.success) return json({ error: pin.error.issues[0]?.message }, 400);
        if (m.demo) return json({ error: 'The sample member cannot set a PIN. Sign up with your own number.' }, 400);
        if (!m.phoneHash) {
          const e164 = typeof body.phone === 'string' ? normalizePhone(body.phone) : null;
          if (!e164) return json({ error: 'Add the phone number you will sign in with.', fields: { phone: 'Check the number.' } }, 400);
          m.phoneHash = await phoneHash(await qrKey(), e164);
        }
        m.pinHash = await hashPin(pin.data);
        await save('member_profiles', m);
        return json({ member: memberJson(m) });
      })
    ),
  ],

  'POST /api/member/dose': [
    safe(
      'member-dose',
      requireMember(async (ctx, m) => {
        const parsed = doseSchema.safeParse(ctx.body ?? {});
        const mood = parsed.success ? (parsed.data.mood ?? null) : null;
        const day = lagosToday();
        const id = `v2:${m.id}:${day}:${mood ?? '-'}`;
        const cached = (await listAll<Dose & { id: string }>('doses', 8)).find(x => x.id === id);
        if (cached) return json({ dose: { title: cached.title, word: cached.word, step: cached.step, affirm: cached.affirm, source: cached.source }, verse: await todaysVerse() });
        const w = await loadWorld();
        const person = m.personId ? w.people.find(p => p.id === m.personId) : null;
        const verse = await todaysVerse();
        const dose = await dailyDose({
          firstName: m.firstName,
          // Only what we know: the journey stage label, and hubs they chose (everyone starts in the Red Carpet welcome hub).
          stage: person ? (STAGES.find(s => s.id === person.stage)?.label ?? 'New at TWB') : 'New to the TWB app',
          hubs: m.hubs.filter(h => h !== 'red-carpet').map(h => GROUPS.find(g => g.id === h)?.name ?? h),
          area: m.area,
          mood,
          streak: weekStreak(m.weeks, weekStart(day)),
          verse,
          languageName: languageName(m.language),
        });
        try {
          await insert('doses', { id, ...dose });
        } catch {
          // Made again next time.
        }
        await usage('dose');
        return json({ dose, verse });
      })
    ),
  ],

  'POST /api/member/share': [
    safe(
      'member-share',
      requireMember(async () => {
        await usage('share');
        return json({ ok: true });
      })
    ),
  ],

  // Someone opened an invite link. Counted, nothing else: no details about them or the inviter are shown.
  'POST /api/invite/open': [
    safe('invite-open', async ctx => {
      const ref = (ctx.body as { ref?: unknown } | null)?.ref;
      if (typeof ref !== 'string' || ref.length > 16) return json({ ok: true });
      const all = await listAll<MemberProfileRec>('member_profiles');
      const inviter = all.find(m => (m.inviteCode ?? m.id.slice(0, 8)) === ref);
      if (inviter) await usage('invite_open');
      return json({ ok: true, firstName: inviter && !inviter.demo ? inviter.firstName : null });
    }),
  ],

  'GET /api/push/key': [safe('push-key', async () => json({ publicKey: (await vapidKeys()).publicKey }))],

  'POST /api/member/push': [
    safe(
      'member-push',
      requireMember(async (ctx, m) => {
        const body = (ctx.body ?? {}) as { endpoint?: unknown; on?: unknown; test?: unknown };
        if (typeof body.endpoint !== 'string' || !isPushEndpoint(body.endpoint)) return json({ error: 'That is not a push address this app accepts.' }, 400);
        const id = await endpointId(body.endpoint);
        const subs = await listAll<PushSubRec>('push_subs', 8);
        const mine = subs.filter(s => s.id === id);
        if (body.on === false) {
          if (mine.length) await db.delete('push_subs', mine.map(s => s.key));
          return json({ ok: true, on: false });
        }
        if (!mine.length) {
          await insert<PushSubRec>('push_subs', { id, memberId: m.id, endpoint: body.endpoint, createdAt: now() });
          await usage('push_on');
        }
        if (body.test === true) return json({ ok: true, on: true, ...(await pushAll(m.id)) });
        return json({ ok: true, on: true });
      })
    ),
  ],

  'POST /api/member/me': [
    safe(
      'member-me',
      requireMember(async (_ctx, m) => {
        const week = weekStart(lagosToday());
        if (!m.weeks.includes(week)) {
          m.weeks = [...m.weeks, week].slice(-60);
          await save('member_profiles', m);
        }
        await usage('app_open');
        const w = await loadWorld();
        const person = m.personId ? w.people.find(p => p.id === m.personId) : null;
        const stage = person?.stage ?? 'welcomed';
        return json({
          member: memberJson(m),
          stage,
          stages: STAGES.map(s => ({ id: s.id, label: s.label, hint: s.hint })),
          streak: weekStreak(m.weeks, week),
          nextService: nextService(),
          verse: await todaysVerse(),
          pastorAsked: Boolean(m.pastorAskedAt),
        });
      })
    ),
  ],

  'POST /api/member/hubs': [
    safe(
      'member-hubs',
      requireMember(async (_ctx, m) => {
        const [profiles, posts] = await Promise.all([listAll<MemberProfileRec>('member_profiles'), listAll<PostRec>('posts')]);
        const picks = ruleSuggestion(
          {
            firstName: m.firstName,
            area: m.area,
            gender: m.gender,
            maritalStatus: m.maritalStatus,
            profession: m.profession,
            interests: m.interests,
            hopingToFind: null,
          },
          GROUPS,
          'The WaterBrook Church'
        ).matches;
        const hubs = GROUPS.map(g => ({
          ...hubInfo(g),
          area: g.area,
          members: profiles.filter(p => p.hubs.includes(g.id)).length,
          posts: posts.filter(p => p.hubId === g.id && p.status === 'published').length,
          joined: m.hubs.includes(g.id),
          why: picks.find(x => x.groupId === g.id)?.reasons[0] ?? null,
        }));
        return json({ hubs, picks: picks.map(p => p.groupId) });
      })
    ),
  ],

  'POST /api/member/hub/:id': [
    safe(
      'member-hub',
      requireMember(async (ctx, m) => {
        const g = GROUPS.find(x => x.id === ctx.params.id);
        if (!g) return json({ error: 'That hub was not found.' }, 404);
        const [profiles, posts] = await Promise.all([listAll<MemberProfileRec>('member_profiles'), listAll<PostRec>('posts')]);
        const feed = posts
          .filter(p => p.hubId === g.id && (p.status === 'published' || p.memberId === m.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 40)
          .map(p => ({ id: p.id, firstName: p.firstName, text: p.text, status: p.status, mine: p.memberId === m.id, createdAt: p.createdAt }));
        return json({
          hub: { ...hubInfo(g), area: g.area, members: profiles.filter(p => p.hubs.includes(g.id)).length },
          joined: m.hubs.includes(g.id),
          posts: feed,
        });
      })
    ),
  ],

  'POST /api/member/hub/:id/join': [
    safe(
      'member-join',
      requireMember(async (ctx, m) => {
        if (!GROUPS.some(g => g.id === ctx.params.id)) return json({ error: 'That hub was not found.' }, 404);
        const join = (ctx.body as { join?: boolean } | null)?.join !== false;
        m.hubs = join ? [...new Set([...m.hubs, ctx.params.id])] : m.hubs.filter(h => h !== ctx.params.id);
        await save('member_profiles', m);
        if (join) await usage('hub_join', ctx.params.id);
        return json({ member: memberJson(m) });
      })
    ),
  ],

  'POST /api/member/hub/:id/post': [
    tooLarge,
    safe(
      'member-post',
      requireMember(async (ctx, m) => {
        if (!GROUPS.some(g => g.id === ctx.params.id)) return json({ error: 'That hub was not found.' }, 404);
        if (!m.hubs.includes(ctx.params.id)) return json({ error: 'Join the hub to post in it.' }, 403);
        const parsed = postSchema.safeParse(ctx.body);
        if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check your post.' }, 400);
        const verdict = await checkPost(parsed.data.text);
        const rec: PostRec = {
          id: crypto.randomUUID(),
          hubId: ctx.params.id,
          memberId: m.id,
          firstName: m.firstName,
          text: parsed.data.text,
          status: verdict.allowed ? 'published' : 'held',
          category: verdict.category,
          createdAt: now(),
        };
        await insert('posts', rec);
        await usage('post', ctx.params.id);
        return json({ status: rec.status, care: verdict.care, category: verdict.category }, 201);
      })
    ),
  ],

  'POST /api/member/carex': [
    tooLarge,
    safe(
      'carex',
      requireMember(async (ctx, m) => {
        const parsed = carexSchema.safeParse(ctx.body);
        if (!parsed.success) return json({ error: 'Type a message first.' }, 400);
        const g = GROUPS.find(x => x.id === parsed.data.hubId) ?? GROUPS[0];
        const out = await askCarex({
          hub: hubInfo(g),
          hubs: GROUPS.map(hubInfo),
          firstName: m.firstName,
          area: m.area,
          languageName: languageName(m.language),
          message: parsed.data.message,
          history: parsed.data.history,
        });
        await usage('carex', g.id);
        return json(out);
      })
    ),
  ],

  // "Talk to a pastor": creates a pastoral follow-up with no message content, so private words stay private.
  'POST /api/member/pastor': [
    safe(
      'member-pastor',
      requireMember(async (_ctx, m) => {
        if (m.pastorAskedAt && Date.now() - new Date(m.pastorAskedAt).getTime() < 24 * 3600000) {
          return json({ ok: true, already: true });
        }
        m.pastorAskedAt = now();
        await save('member_profiles', m);
        await usage('pastor_ask');
        if (m.personId) {
          const w = await loadWorld();
          const p = w.people.find(x => x.id === m.personId);
          if (p) {
            const rec: FollowupRec = {
              id: crypto.randomUUID(),
              personId: p.id,
              personName: `${p.firstName} ${p.lastName ?? ''}`.trim(),
              assignee: 'femi',
              kind: 'pastoral',
              dueAt: addDays(lagosToday(), 1),
              note: 'Asked for a pastor in the member app. No details were shared in the app; please call them.',
              status: 'open',
              outcome: null,
              createdBy: 'member-app',
              createdAt: now(),
              doneAt: null,
              doneBy: null,
            };
            await insert('followups', rec);
            await log(p.id, 'Asked for a pastor in the member app', null);
          }
        }
        return json({ ok: true });
      })
    ),
  ],

  'POST /api/member/prefs': [
    safe(
      'member-prefs',
      requireMember(async (ctx, m) => {
        const parsed = memberPrefsSchema.safeParse(ctx.body);
        if (!parsed.success) return json({ error: 'Check your settings.' }, 400);
        const d = parsed.data;
        if (d.language) m.language = d.language;
        if (d.area !== undefined && (d.area === '' || d.area in AREA_CENTRES)) m.area = d.area || null;
        if (d.mapVisible !== undefined) {
          if (d.mapVisible && !m.mapVisible) await usage('map_on');
          m.mapVisible = d.mapVisible;
        }
        await save('member_profiles', m);
        return json({ member: memberJson(m) });
      })
    ),
  ],

  // Neighbourhood map: counts per area, and first names of members who chose to show themselves. No locations.
  'POST /api/member/map': [
    safe(
      'member-map',
      requireMember(async (_ctx, m) => {
        const [w, profiles] = await Promise.all([loadWorld(), listAll<MemberProfileRec>('member_profiles')]);
        const areas = Object.keys(AREA_CENTRES).map(area => {
          const people = w.people.filter(p => p.area === area && !(p.kind === 'visitor' && p.visiting === 'Visiting Lagos')).length;
          const shown = profiles.filter(p => p.mapVisible && p.area === area && p.id !== m.id).map(p => p.firstName).slice(0, 12);
          const circle = GROUPS.find(g => g.kind === 'neighbourhood' && g.area === area);
          return { area, centre: AREA_CENTRES[area], people, shown, circleId: circle?.id ?? null };
        });
        return json({ areas, myArea: m.area, mapVisible: m.mapVisible, simulated: w.demoMembers });
      })
    ),
  ],

  // ---------- Leaders (v0.9) ----------

  'POST /api/admin/analytics': [requireAdmin, safe('analytics', async () => json(await analytics()))],

  'POST /api/admin/report': [
    requireAdmin,
    safe('report', async () => {
      const a = await analytics();
      const draft = await draftReport(reportFacts(a), ruleReport(a));
      await usage('report');
      return json({ analytics: a, draft, facts: reportFacts(a) });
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
            official: g.official,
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
        for (const t of ['visitors', 'suggestions', 'followups', 'activity', 'member_state', 'touchpoints', 'claims', 'member_profiles', 'posts', 'usage']) {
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

// ---------- Read-only leadership Google Sheet (Update 001) ----------
// Every 2 hours (cron.json) the desk's status is posted to a Google Apps Script web app that rewrites the
// leadership sheet. Volunteers never type into the sheet. Prayer requests, pastoral notes and feedback are
// never sent. Without SHEET_WEBHOOK_URL the sync is skipped.

async function syncLeadershipSheet(): Promise<{ status: 'sent' | 'skipped' | 'failed'; rows: number; error?: string }> {
  const url = await readSecret('SHEET_WEBHOOK_URL');
  const w = await loadWorld();
  const rows = w.visitors.map(v => {
    const p = visitorPerson(v);
    const t = touchState(v.id, w);
    return {
      'Visitor Name': `${v.firstName} ${v.lastName ?? ''}`.trim(),
      Phone: v.phoneE164 ?? '',
      Neighbourhood: v.area ?? '',
      'Captured By': v.capturedBy ? volunteerName(v.capturedBy) : v.captureMode === 'lounge_assisted' ? 'Red Carpet' : 'Self (QR)',
      'Mon-Tue Touchpoints': `${Math.min(t.touches.mon_tue_pre_midweek, 3)}/3`,
      'Sat-Sun Touchpoints': `${Math.min(t.touches.sat_sun_pre_sunday, 3)}/3`,
      'Latest Handoff Note': t.lastTouch?.nextAngle ?? t.lastTouch?.summary ?? '',
      'Current Stage': STAGES.find(s => s.id === p.stage)?.label ?? p.stage,
      'Wants Membership': v.wantsMembership ? 'Yes' : 'No',
      'First Visit': v.createdAt.slice(0, 10),
    };
  });
  if (!url) return { status: 'skipped', rows: rows.length };
  if (!/^https:\/\/script\.google\.com\//.test(url)) {
    return { status: 'failed', rows: rows.length, error: 'SHEET_WEBHOOK_URL must be a script.google.com web app address.' };
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sentAt: now(), rows }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`The sheet answered ${res.status}`);
    return { status: 'sent', rows: rows.length };
  } catch (e) {
    const error = e instanceof Error ? e.message.slice(0, 120) : 'Unknown error';
    console.error(JSON.stringify({ event: 'sheet_sync_failed', error }));
    return { status: 'failed', rows: rows.length, error };
  }
}

export const leadershipSheetSync = async () => {
  await syncLeadershipSheet();
  return { statusCode: 200 };
};

// Every morning at 7 (cron.json): a quiet nudge that today's Daily Dose is ready. No content in the push itself.
export const dailyDosePush = async () => {
  try {
    await pushAll();
  } catch (e) {
    console.error(JSON.stringify({ event: 'daily_dose_push_failed', error: e instanceof Error ? e.message : 'unknown' }));
  }
  return { statusCode: 200 };
};
