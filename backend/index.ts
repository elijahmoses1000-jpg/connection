// Connection Matters backend on AppDeploy.
// Every recommendation and message is stored as a proposal; only a signed-in volunteer can approve it.
import { db, increment, isAppDatabaseError, json, router, secrets, storage, type RouterContext } from '@appdeploy/sdk';
import { findDuplicates, mergeFields, retentionCohorts, toCsv, weeklyDates } from './records';
import { RANGES, auditView, crmMetrics, type RangeKey } from './crm-metrics';
import { DESK_SETTINGS, TEAM_ROLES, canWrite, effectiveRole, isRole, leadsGroup, readSettings, roleChangeError, settingsChange, type DeskSettings, type RoleRow } from './team';
import { applyMembership, capacityLeft, groupsOf, membershipError, rosterOf, sessionStats, type GroupSessionRec, type GroupSettingRec, type MembershipOp, type MembershipRec } from './groups';
import { matchVisitor } from './identity';
import { aiStatus, aiTest, generate, makeImage } from './llm';
import { audienceOf, parseBroadcastDraft } from './broadcast-rules';
import { canManage, inQuietHours, recordKey, seesPastoral, signStaff, staffRole, verifyStaff, type StaffRole } from './staff';
import { z } from 'zod';
import { buildVCard, connectSchema, type ConnectData } from '../shared/connect';
import { checkText } from '../shared/moderation';
import {
  CYCLES,
  GROUPS,
  STAGES,
  VOLUNTEERS,
  activeVolunteers,
  applyTeam,
  newVolunteerId,
  attendancePattern,
  cycleFor,
  groupName,
  stageLabel,
  nextStage,
  attendanceStage,
  contactable,
  cycleId,
  type ServiceKind,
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
import { GENDERS, normalizePhone } from '../shared/connect';
import { matchGroup, matchStage, parseDate } from '../shared/dataTransfer';
import {
  MAZE_SCORED_PER_DAY,
  ROOM_HOURS,
  ROOM_QUESTIONS,
  ROOM_SECONDS,
  DAILY_GAMES,
  bingoPoints,
  cupMonth,
  dailyScore,
  gameName,
  hubStreak,
  isRoomCode,
  makeMaze,
  mazePoints,
  quizFor,
  quizScore,
  roomCode,
  roomPoints,
  seedOf,
  shortestRun,
  type GameId,
} from '../shared/games';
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
  seriesId?: string | null;
  cancelled?: boolean;
}

interface Consents {
  store: boolean;
  contact: boolean;
  push: boolean;
  /** v1.10: 'import' means the team brought the person in from their own file and confirmed the consent column. */
  method: 'self' | 'verbal' | 'sample' | 'import';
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
  source: 'qr_connect' | 'volunteer_scan' | 'sample' | 'import';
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
  /** v1.4: set when this record was merged into another; it stays for the trail and is hidden everywhere. */
  mergedInto?: string | null;
  /** v1.6: the record this one shares a phone or email with, under a different first name. Reviewed on Records. */
  possibleMatchOf?: string | null;
  /** v1.6: the date the lead or pastor recorded them as a member of the church. Stages and history are kept. */
  memberSince?: string | null;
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

/** v1.2: the lease row behind a claim. Its id is derived from the person, so one conditional write decides it. */
interface LeaseRec {
  id: string;
  personId: string;
  by: string;
  expiresAt: string;
}

/** v1.2: one row per person per service, recorded at the desk or by a service QR. Never from a phone call. */
interface AttendanceRec {
  id: string;
  personId: string;
  serviceDate: string;
  kind: ServiceKind;
  method: 'desk_checkin' | 'event_qr';
  recordedBy: string | null;
  createdAt: string;
}

interface StaffPinRec {
  id: string; // volunteer id
  pinHash: string;
  failures: number;
  lockedUntil: string | null;
}

/** v1.2: a notice to members' phones and their app. Delivery is counted only as far as the push service says. */
interface BroadcastRec {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'hub';
  hubId: string | null;
  imagePath: string | null;
  imageAlt: string | null;
  status: 'draft' | 'sending' | 'sent';
  aiDrafted: boolean;
  createdBy: string;
  createdAt: string;
  sentBy: string | null;
  sentAt: string | null;
  stats: { targeted: number; accepted: number; failed: number; expired: number; noDevice: number } | null;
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
  /** v1.9: keep my first name off the games leaderboard. My points still count for my hub. */
  hideOnBoard?: boolean;
}

/** v1.9: a team member the lead added on the Team page, or a built-in one marked as having left. */
interface TeamMemberRec {
  id: string; // volunteer id
  name: string;
  title: string;
  area: string;
  pastoral: boolean;
  builtIn: boolean;
  left: boolean;
  addedBy: string;
  addedAt: string;
  leftBy?: string | null;
  leftAt?: string | null;
}

/** v1.9: one finished game. Points are worked out by the server from shared/games.ts, never taken from the phone. */
interface GamePlayRec {
  id: string;
  memberId: string;
  personId: string | null;
  firstName: string;
  hubId: string | null;
  game: GameId;
  points: number;
  /** Lagos date the game was played (a play saved offline keeps its own day). */
  day: string;
  week: string;
  detail: string;
  demo: boolean;
  at: string;
}

/** v1.9: a live Hub Room. Only the host changes this record; players and answers are separate rows. */
interface GameRoomRec {
  id: string; // the five-letter code
  hostId: string;
  hostName: string;
  hubId: string | null;
  seed: string;
  status: 'lobby' | 'question' | 'reveal' | 'done';
  qIndex: number;
  qStartedAt: string | null;
  createdAt: string;
}

interface RoomPlayerRec {
  id: string; // code|memberId
  code: string;
  memberId: string;
  firstName: string;
  hubId: string | null;
  at: string;
}

interface RoomAnswerRec {
  id: string; // code|q|memberId
  code: string;
  q: number;
  memberId: string;
  choice: number;
  ms: number;
  at: string;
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
    | 'push_sent'
    | 'game';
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
  optedOut?: boolean;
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

/** Admin routes that only read. Leadership viewers may use these and nothing else. */
async function requireAdminRead(ctx: RouterContext) {
  return adminCheck(ctx, true);
}

async function requireAdmin(ctx: RouterContext) {
  return adminCheck(ctx, false);
}

async function adminCheck(ctx: RouterContext, readOnly: boolean) {
  await syncTeam();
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
  // v1.2: who is acting comes from a signed staff session (PIN sign-in), never from a name in the request.
  const vid = await verifyStaff(expected, (ctx.body as { staff?: unknown } | null)?.staff);
  const v = VOLUNTEERS.find(x => x.id === vid && !x.left);
  if (v) {
    staffOf.set(ctx, v.id);
    // v1.6: the lead's role assignment, read on every request; the browser never says what role it has.
    const row = (await listAll<RoleRow>('team_roles', 1)).find(r => r.id === v.id);
    roleCache.set(ctx, effectiveRole(staffRole(v), row));
    ledGroups.set(ctx, row?.groups ?? []);
    if (!readOnly && !canWrite(roleCache.get(ctx)!)) {
      return json({ error: 'Leadership viewers can read the desk but cannot change records. Ask the lead.' }, 403);
    }
  }
}

const roleCache = new WeakMap<RouterContext, StaffRole>();
const ledGroups = new WeakMap<RouterContext, string[]>();

let teamLoadedAt = 0;

/** v1.9: loads the team members the lead added (and anyone who left) into VOLUNTEERS. Cached for 15 seconds. */
async function syncTeam(force = false) {
  if (!force && Date.now() - teamLoadedAt < 15_000) return;
  const rows = await listAll<TeamMemberRec>('team_members', 1);
  applyTeam(rows.map(r => ({ id: r.id, name: r.name, role: r.title, area: r.area, pastoral: r.pastoral, left: r.left })));
  teamLoadedAt = Date.now();
}

/** Effective roles for the people still on the team, for the Team page and role-change checks. */
async function teamRoles(): Promise<{ rows: Stored<RoleRow>[]; current: Record<string, StaffRole> }> {
  const rows = await listAll<RoleRow>('team_roles', 1);
  const current = Object.fromEntries(activeVolunteers().map(v => [v.id, effectiveRole(staffRole(v), rows.find(r => r.id === v.id))]));
  return { rows, current };
}

/** The volunteer acting, from the body. Every decision is recorded against a named person. */
function actingVolunteer(ctx: RouterContext): string | null {
  return staffOf.get(ctx) ?? null;
}

const staffOf = new WeakMap<RouterContext, string>();

function roleOf(ctx: RouterContext): StaffRole | null {
  return roleCache.get(ctx) ?? null;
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
  const { access: _access, volunteer: _volunteer, staff: _staff, ...rest } = body as Record<string, unknown>;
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

/** v1.6: a team member's phone, for desk reminders. Kept apart from members' push subscriptions. */
interface StaffPushRec {
  id: string; // hash of the endpoint
  volunteerId: string;
  endpoint: string;
  createdAt: string;
}

const teamAddSchema = z.object({
  name: z.string().trim().min(2, 'Add their full name.').max(60),
  title: z.string().trim().max(40).default(''),
  area: z.string().trim().min(2, 'Add the area of Lagos they live in.').max(40),
  role: z.enum(TEAM_ROLES.map(r => r.id) as [StaffRole, ...StaffRole[]]),
  groups: z.array(z.string().max(60)).max(12).default([]),
});

const DESK_SETTING_RULES = Object.entries(DESK_SETTINGS).map(([id, r]) => ({ id, ...r }));

const groupSettingSchema = z.object({
  leaderId: z.string().max(40).nullable().optional(),
  meets: z.string().trim().max(120).optional(),
  capacity: z.number().int().min(1, 'Capacity is at least 1.').max(2000).nullable().optional(),
  open: z.boolean(),
});

const sessionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the session date.'),
  present: z.array(z.string().max(64)).max(500),
});

const membershipSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('join'), groupId: z.string().max(60) }),
  z.object({ op: z.literal('leave'), groupId: z.string().max(60) }),
  z.object({ op: z.literal('transfer'), from: z.string().max(60), to: z.string().max(60) }),
]);

/** A group as the desk shows it: the configured details with the lead's changes on top. */
function groupJson(g: (typeof GROUPS)[number], setting: GroupSettingRec | undefined, members: number) {
  return {
    id: g.id,
    name: g.name,
    kind: g.kind,
    area: g.area,
    meets: setting?.meets ?? g.meets,
    leader: setting?.leaderId ? volunteerName(setting.leaderId) : g.leader,
    leaderId: setting?.leaderId ?? null,
    capacity: setting?.capacity ?? null,
    open: setting?.open ?? true,
    spaces: capacityLeft(members, setting?.capacity ?? null),
    description: g.description,
    official: g.official,
    members,
  };
}

const QR_MESSAGES = {
  invalid: 'This QR code is not valid. Please ask a welcome volunteer for help.',
  expired: 'This QR code has expired. Please ask a welcome volunteer for the current one.',
} as const;

async function allEvents(): Promise<EventRec[]> {
  const stored = await listAll<EventRec>('events', 1);
  const byId = new Map<string, EventRec>([[DEMO_EVENT.id, DEMO_EVENT]]);
  for (const e of stored) {
    byId.set(e.id, { id: e.id, name: e.name, startsAt: e.startsAt, qrExpiresAt: e.qrExpiresAt, createdAt: e.createdAt, seriesId: e.seriesId ?? null, cancelled: Boolean(e.cancelled) });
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
  settings: DeskSettings;
}

// v1.6 desk settings (follow-up target, quiet threshold, retention review). One row, changed by the lead.
interface DeskConfigRec {
  id: 'desk';
  values: Partial<DeskSettings>;
  updatedBy: string;
  updatedAt: string;
}

/** Weeks away before someone counts as gone quiet; refreshed from the desk settings on every loadWorld. */
let QUIET_AFTER = 3;

async function deskSettings(): Promise<DeskSettings> {
  const row = (await listAll<DeskConfigRec>('desk_config', 1)).find(r => r.id === 'desk');
  const s = readSettings(row?.values);
  QUIET_AFTER = s.quietWeeks;
  return s;
}

/**
 * What CareX may know about a member, so its replies fit them. Only non-private facts: no prayer or pastoral
 * notes, no care flags, no gender, marital status, phone or email. Each line is plain text for the prompt.
 */
async function carexAbout(m: MemberProfileRec): Promise<string[]> {
  const about: string[] = [];
  if (m.profession) about.push(`Works as: ${m.profession}`);
  if (m.interests.length) about.push(`Interested in: ${m.interests.slice(0, 6).join(', ')}`);
  const joined = m.hubs.map(id => GROUPS.find(g => g.id === id)?.name).filter(Boolean);
  about.push(joined.length ? `Hubs joined: ${joined.join(', ')}` : 'Has not joined a hub yet');
  if (m.weeks.length) about.push(`Has opened the app in ${m.weeks.length} week${m.weeks.length === 1 ? '' : 's'}`);
  try {
    const games = gameSummary((await listAll<GamePlayRec>('game_plays', 8)).filter(p => p.memberId === m.id));
    if (games) about.push(`Church games: ${games.plays30} played in the last 30 days, favourite ${games.favourite}`);
  } catch {
    // Games are a nice-to-know, never a blocker.
  }
  try {
    if (m.personId) {
      const w = await loadWorld();
      const p = w.people.find(x => x.id === m.personId);
      if (p) {
        about.push(`Journey so far: ${STAGES.find(s => s.id === p.stage)?.label ?? p.stage}`);
        if (p.visits) about.push(`Has visited TWB ${p.visits} time${p.visits === 1 ? '' : 's'}`);
        if (p.groupId) about.push(`Connected to: ${groupName(p.groupId)}`);
      }
    }
    const events = (await allEvents())
      .filter(e => !e.cancelled && e.id !== DEMO_EVENT.id && e.startsAt > new Date().toISOString())
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 3);
    for (const e of events) {
      const when = new Date(e.startsAt).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      about.push(`Coming up: ${e.name}, ${when}`);
    }
  } catch {
    // CareX still answers without the extra facts.
  }
  return about;
}

/** Everything the desk needs, read once per request. Demo scale: hundreds of records, not millions. */
async function loadWorld(): Promise<World> {
  const [visitors, suggestions, followups, memberStates, touchpoints, claims, demoMembers, optouts, settings] = await Promise.all([
    listAll<VisitorRec>('visitors'),
    listAll<SuggestionRec>('suggestions'),
    listAll<FollowupRec>('followups'),
    listAll<MemberState>('member_state'),
    listAll<TouchpointRec>('touchpoints'),
    loadLeases(),
    demoMembersOn(),
    listAll<{ id: string; personId: string }>('optouts'),
    deskSettings(),
  ]);
  const people = visitors.filter(v => !v.mergedInto).map(visitorPerson);
  if (demoMembers) {
    const states = new Map(memberStates.map(s => [s.id, s]));
    for (const m of simulatedMembers()) people.push(memberPerson(m, states.get(m.id)));
  }
  const out = new Set(optouts.map(o => o.personId));
  for (const p of people) if (out.has(p.id)) p.optedOut = true;
  return { visitors, suggestions, followups, memberStates, touchpoints, claims, people, demoMembers, settings };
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
  const pattern = p.attended ? attendancePattern(p.attended, QUIET_AFTER) : null;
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
  // Missing Wednesday never blocks the Sunday invitation (Update 001).
  if (c === 'sat_sun_pre_sunday') return p.stage === 'mon_tue_active' || p.stage === 'midweek_attended' || p.stage === 'sat_sun_active';
  return p.careFlag || Boolean(p.attended && attendancePattern(p.attended, QUIET_AFTER).quiet);
}

function rotationQueue(w: World, c: CycleWindow) {
  const lastOutcome = new Map<string, TouchpointRec>();
  for (const t of w.touchpoints) {
    const prev = lastOutcome.get(t.personId);
    if (!prev || prev.createdAt < t.createdAt) lastOutcome.set(t.personId, t);
  }
  return w.people
    .filter(p => inWindow(p, c) && contactable(p, lastOutcome.get(p.id)?.outcome ?? null))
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
    .filter(p => p.attended && attendancePattern(p.attended, QUIET_AFTER).quiet && !recentlyContacted(p.id))
    .map(p => ({ person: personRow(p, w), pattern: attendancePattern(p.attended!, QUIET_AFTER) as Pattern }))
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
    team: activeVolunteers().map(v => ({ ...v, open: load[v.id] ?? 0 })),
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
  requestId: z.string().uuid().optional(),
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
  assignee: z.string().refine(id => activeVolunteers().some(v => v.id === id), 'Choose who will follow up.'),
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
  const visitors = (await listAll<VisitorRec>('visitors')).filter(v => !v.mergedInto);
  // v1.6: same contact details under a different first name is not merged; it goes to review on the Records page.
  const match = matchVisitor(data, visitors);
  const existing = match.kind === 'same' ? match.record : undefined;
  const reviewOf = match.kind === 'review' ? match.record : undefined;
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
          : source === 'import'
            ? `imported from ${event.name.replace(/^Imported from /, '')}`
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
    possibleMatchOf: reviewOf?.id ?? null,
    lastSeenAt: at,
    createdAt: at,
  };
  base.vcard = visitorVCard(base, `First visit ${event.startsAt.slice(0, 10)} (${event.name}). Source: ${label}.`);
  await insert('visitors', base);
  await log(base.id, `Filled in the welcome card: ${event.name}`, null);
  if (reviewOf) {
    await log(base.id, 'Shares a phone number or email with another record under a different first name. Check it on the Records page.', null);
    await log(reviewOf.id, 'Another record was made with the same phone number or email and a different first name. Check it on the Records page.', null);
  }
  const saved = (await listAll<VisitorRec>('visitors')).find(v => v.id === base.id);
  return { record: saved ?? { ...base, key: '' }, created: true };
}

// ---------- v1.2: claim leases, attendance, broadcasts ----------

const LEASE_MS = 15 * 60000;
const EPOCH = '1970-01-01T00:00:00.000Z';

async function loadLeases(): Promise<Stored<ClaimRec>[]> {
  return (await listAll<LeaseRec>('claim_leases')).map(l => ({ id: l.personId, by: l.by, expiresAt: l.expiresAt, key: l.key }));
}

async function readLease(id: string): Promise<LeaseRec | null> {
  const [rec] = await db.get<LeaseRec>('claim_leases', [id], { consistent: true });
  return rec ?? null;
}

/**
 * Takes the 15-minute lease. The first claim is a chosen-id insert and a takeover is a conditional patch on the
 * holder and expiry it saw, so two volunteers pressing Claim together cannot both win.
 */
async function takeLease(personId: string, by: string): Promise<{ ok: true; expiresAt: string } | { ok: false; holder: LeaseRec }> {
  const id = await recordKey('lease', personId);
  const expiresAt = new Date(Date.now() + LEASE_MS).toISOString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const [added] = await db.tx.add('claim_leases', [{ id, personId, by, expiresAt }]);
    if (added) return { ok: true, expiresAt };
    const cur = await readLease(id);
    if (!cur) continue;
    if (cur.by !== by && cur.expiresAt > now()) return { ok: false, holder: cur };
    const [took] = await db.tx.update('claim_leases', [{ id, record: { by, expiresAt }, if: { by: cur.by, expiresAt: cur.expiresAt } }], {
      patch: true,
    });
    if (took) return { ok: true, expiresAt };
  }
  throw new Error('lease contention');
}

/** Lets go of a lease the caller holds. Expiring it (not deleting it) keeps the release conditional too. */
async function dropLease(personId: string, by: string): Promise<void> {
  const id = await recordKey('lease', personId);
  const cur = await readLease(id);
  if (cur && cur.by === by) {
    await db.tx.update('claim_leases', [{ id, record: { expiresAt: EPOCH }, if: { by, expiresAt: cur.expiresAt } }], { patch: true });
  }
}

const serviceKindOn = (date: string): ServiceKind | null => {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 ? 'sunday' : day === 3 ? 'midweek' : null;
};

/** A returning person scanning a service's own signed QR. Unique per person and service. */
async function eventAttendance(personId: string, startsAt: string): Promise<void> {
  const date = new Date(new Date(startsAt).getTime() + 3600_000).toISOString().slice(0, 10);
  const kind = serviceKindOn(date);
  if (!kind) return;
  const id = await recordKey('att', `${personId}|${date}|${kind}`);
  const [added] = await db.tx.add('attendance', [
    { id, personId, serviceDate: date, kind, method: 'event_qr', recordedBy: null, createdAt: now() },
  ]);
  if (!added) return;
  const w = await loadWorld();
  const p = w.people.find(x => x.id === personId);
  if (!p) return;
  const stage = attendanceStage(p.stage, kind, date > p.createdAt.slice(0, 10));
  if (stage !== p.stage) await setStage(w, p, stage, undefined, 'service-qr');
  await log(personId, `Checked in at the ${kind === 'sunday' ? 'Sunday' : 'midweek'} service on ${date} with the service QR`, null);
}

const attendanceSchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the service date.'),
  kind: z.enum(['midweek', 'sunday']),
  remove: z.boolean().optional(),
});

const broadcastSchema = z
  .object({
    title: z.string().trim().min(3, 'Add a short title.').max(80),
    body: z.string().trim().min(10, 'Write a little more.').max(500),
    audience: z.enum(['all', 'hub']),
    hubId: z.string().max(40).nullable().optional(),
    aiDrafted: z.boolean().optional(),
  })
  .refine(b => b.audience === 'all' || GROUPS.some(g => g.id === b.hubId), { message: 'Choose a hub.', path: ['hubId'] });

const BROADCAST_SYSTEM = [
  "You write short notices from The WaterBrook Church (TWB) Red Carpet team to members' phones, in Lagos, Nigeria.",
  'Warm, plain English. No emoji, no hashtags, at most one exclamation mark.',
  'Never invent dates, times, places, names or numbers that are not in the brief.',
  'Answer in exactly these lines and nothing else:',
  'TITLE: (at most 60 characters)',
  'BODY: (at most 300 characters)',
  "ALT: (one sentence describing a fitting picture, with no people's names)",
  'END',
].join('\n');

async function broadcastJson(b: BroadcastRec) {
  let imageUrl: string | null = null;
  if (b.imagePath) {
    try {
      imageUrl = (await storage.url([b.imagePath]))[0]?.url ?? null;
    } catch {
      imageUrl = null;
    }
  }
  return {
    id: b.id,
    title: b.title,
    body: b.body,
    audience: b.audience,
    hubId: b.hubId,
    hubName: b.hubId ? (GROUPS.find(g => g.id === b.hubId)?.name ?? null) : null,
    imageUrl,
    imageAlt: b.imageAlt,
    status: b.status,
    aiDrafted: b.aiDrafted,
    createdBy: volunteerName(b.createdBy),
    createdAt: b.createdAt,
    sentBy: b.sentBy ? volunteerName(b.sentBy) : null,
    sentAt: b.sentAt,
    stats: b.stats,
  };
}

// ---------- v1.4: rate limits, children, records, events ----------

/** The caller's address, for rate limits only (hashed, never stored as-is). */
function clientIp(ctx: RouterContext): string {
  const e = ctx.event as { requestContext?: { http?: { sourceIp?: string }; identity?: { sourceIp?: string } }; headers?: Record<string, string> } | undefined;
  const fwd = e?.headers?.['x-forwarded-for'] ?? e?.headers?.['X-Forwarded-For'];
  return e?.requestContext?.http?.sourceIp ?? e?.requestContext?.identity?.sourceIp ?? fwd?.split(',')[0]?.trim() ?? 'unknown';
}

/**
 * At most `max` requests a minute from one address to one route. Counted with an atomic increment; if the
 * counter cannot be read the request is allowed (a broken counter must never lock a first-timer out on Sunday).
 */
function rateLimit(route: string, max: number) {
  return async (ctx: RouterContext) => {
    try {
      const minute = new Date().toISOString().slice(0, 16);
      const id = await recordKey('rl', `${clientIp(ctx)}|${route}|${minute}`);
      const [row] = await db.get<{ n: number }>('rate', [id], { consistent: true });
      if (row && row.n >= max) return json({ error: 'Too many tries in a minute. Please wait a moment and try again.' }, 429);
      if (row) await db.tx.update('rate', [{ id, record: { n: increment(1) } }], { patch: true });
      else await db.tx.add('rate', [{ id, n: 1, at: now() }]);
    } catch {
      // Allow: see above.
    }
  };
}

interface ChildRec {
  id: string;
  guardianId: string;
  firstName: string;
  ageBand: '0-2' | '3-5' | '6-9' | '10-12' | '13-17';
  /** Allergies, medical or pick-up notes. Lead and pastor only; never sent to AI, the CRM or the sheet. */
  careNote: string | null;
  consentBy: string;
  consentAt: string;
}

const childSchema = z.object({
  firstName: z.string().trim().min(1, "Add the child's first name.").max(40),
  ageBand: z.enum(['0-2', '3-5', '6-9', '10-12', '13-17']),
  careNote: z.string().trim().max(300).optional(),
  guardianConsent: z.literal(true, 'The parent or guardian has to agree before a child is recorded.'),
});

const editSchema = z.object({
  firstName: z.string().trim().min(1, 'Add a first name.').max(60),
  lastName: z.string().trim().max(60).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.literal(''), z.string().trim().email('Check the email address.').max(120)]).optional(),
  area: z.string().trim().max(60).optional(),
});

interface RsvpRec {
  id: string;
  eventId: string;
  memberId: string;
  at: string;
}

/** Moves every record that points at one person to another. Used by merge; each move is logged. */
async function repoint(fromId: string, toId: string) {
  const move = async <T extends { id: string }>(table: string, field: keyof T) => {
    for (const r of (await listAll<T>(table)).filter(x => (x as Record<string, unknown>)[field as string] === fromId)) {
      await save(table, { ...r, [field]: toId } as Stored<T>);
    }
  };
  await move<TouchpointRec>('touchpoints', 'personId');
  await move<FollowupRec>('followups', 'personId');
  await move<ActivityRec>('activity', 'personId');
  await move<ChildRec>('children', 'guardianId');
  await move<MemberProfileRec>('member_profiles', 'personId');
  // Attendance ids are derived from the person, so moved rows get new ids (a duplicate service is dropped).
  for (const a of (await listAll<AttendanceRec>('attendance')).filter(x => x.personId === fromId)) {
    const id = await recordKey('att', `${toId}|${a.serviceDate}|${a.kind}`);
    await db.tx.add('attendance', [{ ...a, key: undefined, id, personId: toId }]);
    await db.tx.delete('attendance', [a.key]);
  }
  const optId = await recordKey('opt', fromId);
  const opts = await listAll<{ id: string; personId: string }>('optouts');
  if (opts.some(o => o.personId === fromId)) {
    await db.tx.add('optouts', [{ id: await recordKey('opt', toId), personId: toId, by: 'merge', at: now() }]);
    await db.tx.delete('optouts', [optId]);
  }
}

/** Every record about one person, for a data request (NDPA access right). */
async function personData(id: string) {
  const [visitors, touchpoints, attendance, followups, activity, children, profiles, games] = await Promise.all([
    listAll<VisitorRec>('visitors'),
    listAll<TouchpointRec>('touchpoints'),
    listAll<AttendanceRec>('attendance'),
    listAll<FollowupRec>('followups'),
    listAll<ActivityRec>('activity'),
    listAll<ChildRec>('children'),
    listAll<MemberProfileRec>('member_profiles'),
    listAll<GamePlayRec>('game_plays', 8),
  ]);
  const strip = <T extends { key?: string }>(r: T) => {
    const { key: _key, ...rest } = r;
    return rest;
  };
  return {
    visitor: visitors.filter(v => v.id === id).map(strip)[0] ?? null,
    touchpoints: touchpoints.filter(t => t.personId === id).map(strip),
    attendance: attendance.filter(a => a.personId === id).map(strip),
    followups: followups.filter(f => f.personId === id).map(strip),
    activity: activity.filter(a => a.personId === id).map(strip),
    children: children.filter(c => c.guardianId === id).map(strip),
    memberProfiles: profiles.filter(m => m.personId === id).map(m => ({ id: m.id, firstName: m.firstName, area: m.area, hubs: m.hubs, language: m.language })),
    gamePlays: games.filter(g => g.personId === id).map(g => ({ game: g.game, hub: g.hubId, points: g.points, day: g.day })),
  };
}

const aiCall = async (system: string, prompt: string) => {
  // Only a first name, area, life stage, group and a redacted note ever reach the model.
  const res = await generate({ task: 'suggest', system, prompt, maxTokens: 2000, temperature: 0.4 });
  return res.text;
};


// ---------- v1.9: church games, the Hub Cup and the leaderboard ----------

const dayRe = /^\d{4}-\d{2}-\d{2}$/;

/** A day a play may be saved for: today, or up to two days back (a play saved on a phone with no signal). */
function playDay(raw: unknown): string {
  const today = lagosToday();
  if (typeof raw !== 'string' || !dayRe.test(raw)) return today;
  return raw <= today && raw >= addDays(today, -2) ? raw : today;
}

const hubLabel = (id: string | null) => (id ? (GROUPS.find(g => g.id === id)?.name ?? id) : 'No hub');

/** Fictional players for the leaderboard while the demo members are on, so the board is not empty in a demo.
 *  Worked out from the week, never stored, and marked as samples on screen. */
function samplePlayers(week: string): { name: string; hubId: string; week: number; month: number }[] {
  const rand = (n: number) => (seedOf(`${week}|${n}`) % 1000) / 1000;
  return simulatedMembers(500)
    .filter(m => m.groupId)
    .slice(0, 36)
    .map((m, i) => ({ name: m.firstName, hubId: m.groupId!, week: Math.round(15 + rand(i) * 120), month: Math.round(60 + rand(i + 99) * 380) }));
}

/** v1.9: what the desk and CareX see of someone's games: counts and points, never answers or times. */
function gameSummary(plays: GamePlayRec[]) {
  if (!plays.length) return null;
  const since = addDays(lagosToday(), -30);
  const recent = plays.filter(p => p.day >= since);
  const counts = new Map<string, number>();
  for (const p of plays) counts.set(p.game, (counts.get(p.game) ?? 0) + 1);
  const favourite = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return {
    plays30: recent.length,
    points30: recent.reduce((n, p) => n + p.points, 0),
    total: plays.length,
    favourite: gameName(favourite),
    hubs: [...new Set(plays.map(p => p.hubId).filter((h): h is string => Boolean(h)))].map(hubLabel),
    last: plays.map(p => p.day).sort().pop()!,
  };
}

async function gamesView(m: Stored<MemberProfileRec>) {
  const today = lagosToday();
  const week = weekKey(today);
  const month = cupMonth(today);
  const [plays, profiles, sample] = await Promise.all([listAll<GamePlayRec>('game_plays', 8), listAll<MemberProfileRec>('member_profiles'), demoMembersOn()]);
  const live = plays.filter(p => p.demo === m.demo);
  const mine = live.filter(p => p.memberId === m.id);
  const sum = (list: GamePlayRec[]) => list.reduce((n, p) => n + p.points, 0);
  const hidden = new Set(profiles.filter(p => p.hideOnBoard).map(p => p.id));

  // Players: points this week and this month, first names only.
  const byPlayer = new Map<string, { name: string; hubId: string | null; week: number; month: number; me: boolean; sample: boolean }>();
  for (const p of live.filter(x => cupMonth(x.day) === month || x.week === week)) {
    const row = byPlayer.get(p.memberId) ?? { name: p.firstName, hubId: p.hubId, week: 0, month: 0, me: p.memberId === m.id, sample: false };
    if (p.week === week) row.week += p.points;
    if (cupMonth(p.day) === month) row.month += p.points;
    if (p.hubId) row.hubId = p.hubId;
    byPlayer.set(p.memberId, row);
  }
  const players = [...byPlayer.entries()].filter(([id]) => id === m.id || !hidden.has(id)).map(([, r]) => r);
  if (sample) for (const s of samplePlayers(week)) players.push({ ...s, me: false, sample: true });
  const board = (key: 'week' | 'month') => {
    const ranked = players.filter(p => p[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
    const rows = ranked.map((p, i) => ({ rank: i + 1, name: p.me ? `${p.name} (you)` : p.name, hub: hubLabel(p.hubId), points: p[key], me: p.me, sample: p.sample }));
    const meRow = rows.find(r => r.me);
    return { top: rows.slice(0, 10), me: meRow && meRow.rank > 10 ? meRow : null, players: rows.length };
  };

  // Hub Cup: every hub's points this month, and its streak of days with someone playing.
  const cupRows = new Map<string, { points: number; players: Set<string>; days: Set<string> }>();
  for (const p of live) {
    if (!p.hubId) continue;
    const row = cupRows.get(p.hubId) ?? { points: 0, players: new Set<string>(), days: new Set<string>() };
    row.days.add(p.day);
    if (cupMonth(p.day) === month) {
      row.points += p.points;
      row.players.add(p.memberId);
    }
    cupRows.set(p.hubId, row);
  }
  if (sample) {
    for (const s of samplePlayers(week)) {
      const row = cupRows.get(s.hubId) ?? { points: 0, players: new Set<string>(), days: new Set<string>() };
      row.points += s.month;
      row.players.add(`sample-${s.name}`);
      cupRows.set(s.hubId, row);
    }
  }
  const cup = [...cupRows.entries()]
    .map(([id, r]) => ({ id, name: hubLabel(id), points: r.points, players: r.players.size, streak: hubStreak(r.days, today), mine: m.hubs.includes(id) }))
    .filter(r => r.points > 0 || r.mine)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const myHubs = m.hubs
    .filter(id => GROUPS.some(g => g.id === id))
    .map(id => {
      const r = cupRows.get(id);
      return { id, name: hubLabel(id), streak: r ? hubStreak(r.days, today) : 0, playedToday: Boolean(r?.days.has(today)) };
    });

  const quiz = mine.find(p => p.game === 'quiz' && p.week === week);
  const bingo = mine.filter(p => p.game === 'bingo' && p.week === week).sort((a, b) => b.at.localeCompare(a.at))[0];
  return {
    today,
    week,
    month,
    hubs: myHubs,
    me: {
      week: sum(mine.filter(p => p.week === week)),
      month: sum(mine.filter(p => cupMonth(p.day) === month)),
      plays: mine.length,
      mazeToday: mine.filter(p => p.game === 'maze' && p.day === today).length,
      mazeScoredPerDay: MAZE_SCORED_PER_DAY,
      quiz: quiz ? JSON.parse(quiz.detail) as { correct: number } : null,
      bingoTicks: bingo ? (JSON.parse(bingo.detail) as { ticks: string[] }).ticks : [],
      // v1.12: which daily games I have played today, with what I kept of the first go.
      daily: Object.fromEntries(
        DAILY_GAMES.map(g => {
          const first = mine.filter(p => p.game === g && p.day === today).sort((a, b) => a.at.localeCompare(b.at))[0];
          return [g, first ? { points: first.points, ...(JSON.parse(first.detail) as Record<string, number | boolean>) } : null];
        })
      ),
      hideOnBoard: Boolean(m.hideOnBoard),
    },
    cup: cup.slice(0, 12),
    board: { week: board('week'), month: board('month') },
    sample,
  };
}

async function savePlay(m: Stored<MemberProfileRec>, game: GameId, hubId: string | null, day: string, points: number, detail: unknown) {
  await insert<GamePlayRec>('game_plays', {
    id: crypto.randomUUID(),
    memberId: m.id,
    personId: m.personId,
    firstName: m.firstName,
    hubId,
    game,
    points,
    day,
    week: weekKey(day),
    detail: JSON.stringify(detail).slice(0, 600),
    demo: m.demo,
    at: now(),
  });
  await usage('game', hubId);
}

const playSchema = z.object({
  game: z.enum(['maze', 'quiz', 'bingo', ...DAILY_GAMES]),
  hubId: z.string().max(60).nullable().optional(),
  day: z.string().max(10).optional(),
  seed: z.string().max(10).optional(),
  seconds: z.number().min(0).max(3600).optional(),
  answers: z.array(z.number().int().min(-1).max(3)).max(10).optional(),
  ticks: z.array(z.string().max(30)).max(9).optional(),
  // v1.12: the daily games. Orders, guesses and cards turned; the server rebuilds the day's game and scores them.
  order: z.array(z.number().int().min(0).max(20)).max(12).optional(),
  guess: z.number().int().min(-1).max(3).optional(),
  clues: z.number().int().min(1).max(3).optional(),
  flips: z.array(z.number().int().min(0).max(23)).max(240).optional(),
});

/** A live room, if the code is open: made in the last few hours. */
async function openRoom(code: unknown): Promise<Stored<GameRoomRec> | null> {
  if (!isRoomCode(code)) return null;
  const since = new Date(Date.now() - ROOM_HOURS * 3600_000).toISOString();
  return (await listAll<GameRoomRec>('game_rooms', 2)).filter(r => r.id === code && r.createdAt >= since).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

const roomQuestions = (r: GameRoomRec) => quizFor(`room|${r.seed}`, ROOM_QUESTIONS);

/** The room as everyone in it sees it. Who answered what stays hidden until the reveal; scores come from answers. */
async function roomView(r: Stored<GameRoomRec>, me: string) {
  const [players, answers] = await Promise.all([listAll<RoomPlayerRec>('room_players', 2), listAll<RoomAnswerRec>('room_answers', 4)]);
  const here = [...new Map(players.filter(p => p.code === r.id).map(p => [p.memberId, p])).values()];
  const mine = new Map<string, RoomAnswerRec>();
  for (const a of answers.filter(a => a.code === r.id).sort((a, b) => a.at.localeCompare(b.at))) {
    const k = `${a.q}|${a.memberId}`;
    if (!mine.has(k)) mine.set(k, a);
  }
  const qs = roomQuestions(r);
  const elapsed = r.qStartedAt ? Date.now() - Date.parse(r.qStartedAt) : 0;
  const status = r.status === 'question' && elapsed > ROOM_SECONDS * 1000 ? 'reveal' : r.status;
  const scoreOf = (memberId: string) => {
    let n = 0;
    for (let q = 0; q < qs.length; q++) {
      if (q > r.qIndex || (q === r.qIndex && status === 'question')) break;
      const a = mine.get(`${q}|${memberId}`);
      if (a) n += roomPoints(a.choice === qs[q].answer, a.ms);
    }
    return n;
  };
  const q = qs[r.qIndex];
  const showQ = status === 'question' || status === 'reveal';
  return {
    code: r.id,
    host: r.hostId === me,
    hostName: r.hostName,
    hub: r.hubId ? hubLabel(r.hubId) : null,
    status,
    qIndex: r.qIndex,
    total: qs.length,
    seconds: ROOM_SECONDS,
    secondsLeft: status === 'question' ? Math.max(0, Math.ceil(ROOM_SECONDS - elapsed / 1000)) : 0,
    question: showQ && q ? { q: q.q, options: q.options, answer: status === 'reveal' ? q.answer : null, note: status === 'reveal' ? q.note : null } : null,
    myChoice: mine.get(`${r.qIndex}|${me}`)?.choice ?? null,
    answered: here.filter(p => mine.has(`${r.qIndex}|${p.memberId}`)).length,
    players: here
      .map(p => ({ name: p.firstName, score: scoreOf(p.memberId), me: p.memberId === me }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
    joined: here.some(p => p.memberId === me),
    /** Not sent to phones: used to award Hub Cup points when the room ends. */
    scores: here.map(p => ({ memberId: p.memberId, hubId: p.hubId, score: scoreOf(p.memberId) })),
  };
}

const roomJson = ({ scores: _scores, ...rest }: Awaited<ReturnType<typeof roomView>>) => rest;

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
  await syncTeam().catch(() => undefined);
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
  hideOnBoard: Boolean(m.hideOnBoard),
  demo: m.demo,
});

const memberPrefsSchema = z.object({
  language: z.enum(LANGUAGES.map(l => l.id) as [string, ...string[]]).optional(),
  mapVisible: z.boolean().optional(),
  area: z.string().max(60).optional(),
  hideOnBoard: z.boolean().optional(),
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
  const quiet = members.filter(p => p.attended && attendancePattern(p.attended, QUIET_AFTER).quiet).length;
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
    teamLoad: activeVolunteers().map(v => ({ id: v.id, name: v.name, open: load[v.id] ?? 0 })),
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
    rateLimit('connect', 20),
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
      // A returning person scanning this service's signed QR is a real check-in for that service.
      if (!created) await eventAttendance(record.id, event.startsAt).catch(() => undefined);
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
      // One personal link per person: a returning visitor who fills in the card again keeps their existing one.
      const mine = created ? null : (await listAll<MemberProfileRec>('member_profiles')).find(m => m.personId === record.id && !m.demo);
      const member = mine ? { id: mine.id, token: await memberToken(mine.id) } : await newMemberProfile(data, record.id);
      return json({ status: 'received', firstName: data.firstName, member }, 201);
    }),
  ],

  // A returning visitor on the same phone: scan this service's QR, tap once, and the visit is recorded.
  'POST /api/connect/again': [
    rateLimit('connect-again', 20),
    tooLarge,
    safe('connect-again', async ctx => {
      const body = (ctx.body ?? {}) as { eventId?: unknown; qr?: unknown };
      if (typeof body.eventId !== 'string' || typeof body.qr !== 'string' || body.eventId.length > 80) {
        return json({ error: QR_MESSAGES.invalid, code: 'invalid' }, 403);
      }
      const check = await verifyQrToken(await qrKey(), body.eventId, body.qr);
      if (check !== 'valid') return json({ error: QR_MESSAGES[check], code: check }, 403);
      const unknown = json({ error: 'We could not find your card from this phone. Please fill in the card.', code: 'unknown' }, 404);
      const m = await memberFrom(ctx);
      if (!m?.personId) return unknown;
      const event = await getEvent(body.eventId);
      if (!event) return json({ error: 'That event was not found.' }, 404);
      const p = (await listAll<VisitorRec>('visitors')).find(v => v.id === m.personId);
      if (!p) return unknown;
      const fresh = !p.visits.includes(event.id);
      if (fresh) {
        const updated = { ...p, visits: [...p.visits, event.id], lastSeenAt: now(), crmStatus: 'pending' as const };
        await save('visitors', updated);
        await log(p.id, `Came again: ${event.name} (checked in with one tap)`, null);
        try {
          await runCrmSync(updated);
        } catch {
          // The visit is saved; the desk shows the CRM state and offers a retry.
        }
      }
      await eventAttendance(p.id, event.startsAt).catch(() => undefined);
      return json({ status: fresh ? 'checked_in' : 'already', firstName: p.firstName });
    }),
  ],

  // ---------- Volunteers ----------

  'POST /api/admin/check': [
    requireAdminRead,
    safe('check', async ctx => {
      const [pins, team] = await Promise.all([listAll<StaffPinRec>('staff_pins'), teamRoles()]);
      const me = VOLUNTEERS.find(v => v.id === actingVolunteer(ctx));
      return json({
        ok: true,
        volunteers: VOLUNTEERS.map(v => ({ ...v, staffRole: team.current[v.id], pinSet: pins.some(p => p.id === v.id) })),
        me: me ? { id: me.id, name: me.name, role: team.current[me.id] } : null,
      });
    }),
  ],

  'POST /api/admin/overview': [requireAdminRead, safe('overview', async () => json(attention(await loadWorld())))],

  'POST /api/admin/people': [
    requireAdminRead,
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
    requireAdminRead,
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
      const pastoralOk = seesPastoral(roleOf(ctx));
      const memberships = await listAll<MembershipRec>('memberships', 8);
      const myGroups = groupsOf(p.id, p.groupId, memberships);
      const groupHistory = memberships
        .filter(m => m.personId === p.id)
        .flatMap(m => m.history.map(h => ({ groupId: m.groupId, groupName: groupName(m.groupId), joinedAt: h.joinedAt, leftAt: h.leftAt })))
        .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
      const possible = v?.possibleMatchOf ? w.visitors.find(x => x.id === v.possibleMatchOf && !x.mergedInto) : undefined;
      const attendance = (await listAll<AttendanceRec>('attendance'))
        .filter(a => a.personId === p.id)
        .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))
        .map(a => ({ id: a.id, serviceDate: a.serviceDate, kind: a.kind, method: a.method, by: a.recordedBy ? volunteerName(a.recordedBy) : null }));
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
          // Private to the pastoral team: the lead and the pastor only. Never sent to AI, the CRM or the sheet.
          prayerRequest: pastoralOk ? (v?.prayerRequest ?? null) : null,
          pastoralNote: pastoralOk ? (v?.pastoralNote ?? null) : null,
          pastoralHidden: !pastoralOk && Boolean(v?.prayerRequest || v?.pastoralNote),
          optedOut: Boolean(p.optedOut),
          feedback: v?.feedback ?? null,
          memberSince: v?.memberSince ?? null,
          possibleMatch: possible ? { id: possible.id, name: [possible.firstName, possible.lastName].filter(Boolean).join(' ') } : null,
        },
        groups: myGroups.map(id => ({ id, name: groupName(id) })),
        groupHistory,
        role: roleOf(ctx),
        touchpoints,
        attendance,
        openWindow: cycleFor(lagosToday()),
        pattern: p.attended ? attendancePattern(p.attended, QUIET_AFTER) : null,
        suggestion: suggestion ? suggestionJson(suggestion) : null,
        whatsappUrl: whatsappUrl(p, suggestion),
        followups,
        activity,
        suggestedAssignee: suggestAssignee(p.area, openLoad(w.followups), care),
        defaultDue: addDays(lagosToday(), 2),
        games: gameSummary((await listAll<GamePlayRec>('game_plays', 8)).filter(g => g.personId === p.id && !g.demo)),
      });
    }),
  ],

  'POST /api/admin/person/:id/suggest': [
    requireAdmin,
    safe('suggest', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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
                missed: p.attended ? attendancePattern(p.attended, QUIET_AFTER).missed : 0,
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
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = stageSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: 'Choose a stage.' }, 400);
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const { stage, groupId } = parsed.data;
      if (groupId && !GROUPS.some(g => g.id === groupId)) return json({ error: 'That group does not exist.' }, 400);
      // Attendance stages come from check-ins, and integration from a confirmed group. Setting them by hand is a
      // correction, which is for the lead or the pastor.
      const evidence = stage === 'midweek_attended' || stage === 'second_visit_completed' || (stage === 'integrated' && !groupId);
      if (evidence && !canManage(roleOf(ctx))) {
        return json({ error: 'Record a check-in for that service instead (or ask the lead or the pastor to correct it).' }, 403);
      }
      await setStage(w, p, stage, groupId, by);
      return json({ ok: true });
    }),
  ],

  // ---------- Rotational follow-up (Update 001) ----------

  'POST /api/admin/rotation': [
    requireAdminRead,
    safe('rotation', async ctx => {
      const asked = (ctx.body as { cycle?: string } | null)?.cycle;
      const offset = Math.max(0, Math.min(5000, Number((ctx.body as { offset?: unknown } | null)?.offset) || 0));
      const today = lagosToday();
      const cycle = (CYCLES.some(c => c.id === asked) ? asked : cycleFor(today)) as CycleWindow;
      const w = await loadWorld();
      const queue = rotationQueue(w, cycle);
      return json({
        cycle,
        openWindow: cycleFor(today),
        counts: Object.fromEntries(CYCLES.map(c => [c.id, rotationQueue(w, c.id).length])),
        people: queue.slice(offset, offset + 60),
        total: queue.length,
        offset,
        target: w.settings.touchTarget,
        cycleId: cycleId(cycle, weekKey(today)),
      });
    }),
  ],

  'POST /api/admin/person/:id/claim': [
    requireAdmin,
    safe('claim', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const personId = ctx.params.id;
      if (!personId || personId.length > 64) return json({ error: 'That person was not found.' }, 404);
      if ((ctx.body as { release?: boolean } | null)?.release === true) {
        await dropLease(personId, by);
        return json({ ok: true });
      }
      const r = await takeLease(personId, by);
      if ('holder' in r) {
        const mins = Math.max(1, Math.ceil((new Date(r.holder.expiresAt).getTime() - Date.now()) / 60000));
        return json(
          {
            error: `${volunteerName(r.holder.by)} is on this one right now (${mins} minutes left).`,
            claim: { by: r.holder.by, byName: volunteerName(r.holder.by), expiresAt: r.holder.expiresAt },
          },
          409
        );
      }
      return json({ claim: { by, byName: volunteerName(by), expiresAt: r.expiresAt } });
    }),
  ],

  'POST /api/admin/person/:id/touchpoints': [
    requireAdmin,
    safe('touchpoint', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = touchSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the touchpoint.' }, 400);
      const d = parsed.data;
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      if (!contactable(p, null)) return json({ error: 'This person has not agreed to be contacted, or has opted out.' }, 409);

      // A retry of the same log (same volunteer, same request id) returns the first result instead of a second touch.
      const requestId = d.requestId ?? crypto.randomUUID();
      const receiptId = await recordKey('rcpt', `${by}|${requestId}`);
      const findReceipt = async () => (await db.get<{ touchId: string }>('touch_receipts', [receiptId], { consistent: true }))[0];
      const replay = async (touchId: string) => {
        const t = (await listAll<TouchpointRec>('touchpoints')).find(x => x.id === touchId);
        return json({ touchpoint: t ? touchJson(t) : null, stage: p.stage, duplicate: true });
      };
      const prior = await findReceipt();
      if (prior) return replay(prior.touchId);

      // The log needs the caller's own, unexpired lease.
      const leaseId = await recordKey('lease', p.id);
      const lease = await readLease(leaseId);
      if (!lease || lease.by !== by || lease.expiresAt <= now()) {
        const other = lease && lease.by !== by && lease.expiresAt > now();
        return json(
          { error: other ? `${volunteerName(lease!.by)} is on this one right now. Wait for their handoff note.` : 'Claim this person first, so no one else calls them at the same time.' },
          409
        );
      }

      const today = lagosToday();
      const cycleWindow = d.cycleWindow ?? cycleFor(today);
      const week = weekKey(today);
      const cycle = cycleId(cycleWindow, week);
      for (let attempt = 0; attempt < 3; attempt++) {
        const existing = (await listAll<TouchpointRec>('touchpoints')).filter(
          t => t.personId === p.id && t.cycleWindow === cycleWindow && t.weekKey === week
        );
        const number = existing.length + 1;
        // The id is the person, the dated cycle and the sequence number: a second touch 2 for the same cycle cannot exist.
        const id = await recordKey('tp', `${p.id}|${cycle}|${number}`);
        const rec: TouchpointRec = {
          id,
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
        try {
          await db.transact([
            db.tx.add('touchpoints', [rec as unknown as Record<string, unknown>]),
            db.tx.add('touch_receipts', [{ id: receiptId, touchId: id, personId: p.id, by }]),
            db.tx.update('claim_leases', [{ id: leaseId, record: { expiresAt: EPOCH }, if: { by, expiresAt: lease.expiresAt } }], { patch: true }),
          ]);
        } catch (e) {
          if (!isAppDatabaseError(e)) throw e;
          if (e.code === 'AppDatabaseConditionFailed') {
            return json({ error: 'Your 15 minutes ran out and someone else may be calling. Claim again, then log it.' }, 409);
          }
          if (e.code === 'AppDatabaseDuplicateId' || e.code === 'AppDatabaseUnknownOutcome' || e.code === 'AppDatabaseConflict') {
            const done = await findReceipt();
            if (done) return replay(done.touchId);
            continue; // Another log took this sequence number first: count again.
          }
          throw e;
        }
        const label = CYCLES.find(c => c.id === cycleWindow)!.label;
        await log(p.id, `${label} touchpoint ${Math.min(number, w.settings.touchTarget)}/${w.settings.touchTarget}: ${d.channel.replace('_', ' ')}, ${d.outcome.replace(/_/g, ' ')}`, by);
        // Outreach only: "confirmed attending" is a promise, so the journey moves on a check-in, not here.
        const stage = nextStage(p.stage, cycleWindow, number, d.outcome);
        if (stage !== p.stage) await setStage(w, p, stage, undefined, by);
        return json({ touchpoint: touchJson(rec), stage, outreachComplete: number >= w.settings.touchTarget }, 201);
      }
      return json({ error: 'Several people logged at once. Please try again.' }, 409);
    }),
  ],

  // Attendance: a check-in at the desk for a real service date. Corrections are for the lead or the pastor.
  'POST /api/admin/person/:id/attendance': [
    requireAdmin,
    safe('attendance', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = attendanceSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the service.' }, 400);
      const d = parsed.data;
      if (d.serviceDate > lagosToday()) return json({ error: 'That service has not happened yet.' }, 400);
      if (serviceKindOn(d.serviceDate) !== d.kind) {
        return json({ error: d.kind === 'sunday' ? 'That date is not a Sunday.' : 'That date is not a Wednesday.' }, 400);
      }
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const id = await recordKey('att', `${p.id}|${d.serviceDate}|${d.kind}`);
      const label = d.kind === 'sunday' ? 'Sunday service' : 'midweek service';
      if (d.remove) {
        if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can correct attendance.' }, 403);
        await db.tx.delete('attendance', [id]);
        await log(p.id, `Corrected: removed the ${label} on ${d.serviceDate}. The journey stage was left as it was.`, by);
        return json({ ok: true, stage: p.stage });
      }
      const [added] = await db.tx.add('attendance', [
        { id, personId: p.id, serviceDate: d.serviceDate, kind: d.kind, method: 'desk_checkin', recordedBy: by, createdAt: now() },
      ]);
      if (!added) return json({ duplicate: true, stage: p.stage });
      const stage = attendanceStage(p.stage, d.kind, d.serviceDate > p.createdAt.slice(0, 10));
      if (stage !== p.stage) await setStage(w, p, stage, undefined, by);
      await log(p.id, `Checked in at the ${label} on ${d.serviceDate}`, by);
      return json({ stage, attendanceId: id }, 201);
    }),
  ],

  // Opt-out: off every call queue at once. Only the lead or the pastor can turn contact back on.
  'POST /api/admin/person/:id/opt-out': [
    requireAdmin,
    safe('opt-out', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const optOut = (ctx.body as { optOut?: unknown } | null)?.optOut !== false;
      const w = await loadWorld();
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const id = await recordKey('opt', p.id);
      if (optOut) {
        await db.tx.add('optouts', [{ id, personId: p.id, by, at: now() }]);
        await log(p.id, 'Asked not to be contacted. Taken off every call queue.', by);
      } else {
        if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can turn contact back on.' }, 403);
        await db.tx.delete('optouts', [id]);
        await log(p.id, 'Contact turned back on, at their request.', by);
      }
      await dropLease(p.id, by);
      return json({ ok: true, optedOut: optOut });
    }),
  ],

  // Red Carpet Lounge Assist: a specialist registers a guest in the lounge after the pastor has prayed with them.
  'POST /api/admin/lounge': [
    requireAdmin,
    tooLarge,
    safe('lounge', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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

  // ---------- Staff sign-in (v1.2) ----------

  // First use sets the person's PIN; after that it checks it. Five wrong PINs lock that person for 15 minutes.
  'POST /api/admin/staff/signin': [
    rateLimit('staff-signin', 10),
    requireAdminRead,
    tooLarge,
    safe('staff-signin', async ctx => {
      const body = (ctx.body ?? {}) as { who?: unknown; pin?: unknown };
      const v = VOLUNTEERS.find(x => x.id === body.who && !x.left);
      if (!v) return json({ error: 'Choose who you are.' }, 400);
      const pin = typeof body.pin === 'string' ? body.pin : '';
      if (!PIN_RULE.test(pin)) return json({ error: 'Your PIN is 4 to 6 digits.' }, 400);
      const [rec] = await db.get<StaffPinRec>('staff_pins', [v.id], { consistent: true });
      let created = false;
      if (!rec) {
        const [ok] = await db.tx.add('staff_pins', [{ id: v.id, pinHash: await hashPin(pin), failures: 0, lockedUntil: null }]);
        if (!ok) return json({ error: 'Someone set this PIN a moment ago. Sign in with it.' }, 409);
        created = true;
      } else {
        if (rec.lockedUntil && rec.lockedUntil > now()) {
          return json({ error: 'Too many wrong PINs. Try again in 15 minutes, or ask the lead to reset it.' }, 429);
        }
        if (!(await checkPin(pin, rec.pinHash))) {
          const failures = (rec.failures ?? 0) + 1;
          const lockedUntil = failures >= LOCK_AFTER ? new Date(Date.now() + LOCK_MS).toISOString() : null;
          await db.tx.update('staff_pins', [{ id: v.id, record: { failures: lockedUntil ? 0 : failures, lockedUntil } }], { patch: true });
          return json({ error: 'That PIN is not right.' }, 401);
        }
        if (rec.failures || rec.lockedUntil) {
          await db.tx.update('staff_pins', [{ id: v.id, record: { failures: 0, lockedUntil: null } }], { patch: true });
        }
      }
      const token = await signStaff((await readSecret('ADMIN_TOKEN'))!, v.id);
      const role = (await teamRoles()).current[v.id];
      return json({ token, staff: { id: v.id, name: v.name, role }, created });
    }),
  ],

  // The lead or the pastor clears a forgotten PIN; that person sets a new one at their next sign-in.
  'POST /api/admin/staff/reset': [
    requireAdmin,
    safe('staff-reset', async ctx => {
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can reset a PIN.' }, 403);
      const who = (ctx.body as { who?: unknown } | null)?.who;
      const v = VOLUNTEERS.find(x => x.id === who);
      if (!v) return json({ error: 'Choose whose PIN to reset.' }, 400);
      await db.tx.delete('staff_pins', [v.id]);
      return json({ ok: true });
    }),
  ],

  // ---------- AI provider (v1.2) ----------

  'POST /api/admin/ai/status': [requireAdminRead, safe('ai-status', async () => json(await aiStatus()))],

  'POST /api/admin/ai/test': [
    requireAdmin,
    safe('ai-test', async ctx => {
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can run the AI check.' }, 403);
      return json(await aiTest());
    }),
  ],

  // ---------- Broadcasts (v1.2) ----------

  'POST /api/admin/broadcasts/list': [
    requireAdminRead,
    safe('broadcasts', async () => {
      const all = (await listAll<BroadcastRec>('broadcasts')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
      return json({ broadcasts: await Promise.all(all.map(broadcastJson)), quietHours: inQuietHours(), hubs: GROUPS.map(g => ({ id: g.id, name: g.name })) });
    }),
  ],

  // An AI first draft from the leader's brief. Nothing is saved or sent: the leader edits it first.
  'POST /api/admin/broadcasts/draft': [
    requireAdmin,
    tooLarge,
    safe('broadcast-draft', async ctx => {
      if (!actingVolunteer(ctx)) return json({ error: 'Sign in with your PIN first.' }, 401);
      const brief = String((ctx.body as { brief?: unknown } | null)?.brief ?? '').trim();
      if (brief.length < 10) return json({ error: 'Say in a sentence or two what the notice is about.' }, 400);
      if (brief.length > 600) return json({ error: 'Keep the brief under 600 characters.' }, 400);
      try {
        const r = await generate({ task: 'broadcast', system: BROADCAST_SYSTEM, prompt: `Brief from the team:\n${brief}`, maxTokens: 400, temperature: 0.6 });
        const draft = parseBroadcastDraft(r.text);
        if (!draft) return json({ error: 'The draft came back incomplete. Try again, or write it yourself.' }, 502);
        return json({ ...draft, provider: r.provider });
      } catch {
        return json({ error: 'The AI could not draft this just now. Write it yourself; nothing is lost.' }, 503);
      }
    }),
  ],

  'POST /api/admin/broadcasts': [
    requireAdmin,
    tooLarge,
    safe('broadcast-save', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = broadcastSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the notice.' }, 400);
      const d = parsed.data;
      const rec: BroadcastRec = {
        id: crypto.randomUUID(),
        title: d.title,
        body: d.body,
        audience: d.audience,
        hubId: d.audience === 'hub' ? (d.hubId ?? null) : null,
        imagePath: null,
        imageAlt: null,
        status: 'draft',
        aiDrafted: Boolean(d.aiDrafted),
        createdBy: by,
        createdAt: now(),
        sentBy: null,
        sentAt: null,
        stats: null,
      };
      await insert('broadcasts', rec);
      return json({ broadcast: await broadcastJson(rec) }, 201);
    }),
  ],

  // A picture for a draft, made by OpenAI from a short theme (never names or personal details) and kept in storage.
  'POST /api/admin/broadcasts/:id/image': [
    requireAdmin,
    tooLarge,
    safe('broadcast-image', async ctx => {
      if (!actingVolunteer(ctx)) return json({ error: 'Sign in with your PIN first.' }, 401);
      const theme = String((ctx.body as { theme?: unknown } | null)?.theme ?? '').trim();
      if (theme.length < 3 || theme.length > 300) return json({ error: 'Describe the picture in a few words.' }, 400);
      const rec = (await listAll<BroadcastRec>('broadcasts')).find(b => b.id === ctx.params.id);
      if (!rec) return json({ error: 'That notice was not found.' }, 404);
      if (rec.status !== 'draft') return json({ error: 'This notice has already gone out.' }, 409);
      const made = await makeImage(theme, `broadcasts/${rec.id}.png`);
      if ('error' in made) return json({ error: made.error }, 503);
      const next = { ...rec, imagePath: made.path, imageAlt: theme };
      await save('broadcasts', next);
      return json({ broadcast: await broadcastJson(next) });
    }),
  ],

  // Send: lead or pastor, outside quiet hours, once. Counts are what the push services accepted, not "delivered".
  'POST /api/admin/broadcasts/:id/send': [
    requireAdmin,
    safe('broadcast-send', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can send a notice.' }, 403);
      if (inQuietHours()) return json({ error: 'It is quiet hours in Lagos (9pm to 7am). Send it after 7am.' }, 409);
      const rec = (await listAll<BroadcastRec>('broadcasts')).find(b => b.id === ctx.params.id);
      if (!rec) return json({ error: 'That notice was not found.' }, 404);
      // Only one send can move it out of draft, so a double tap never sends twice.
      const [mine] = await db.tx.update('broadcasts', [{ id: rec.key, record: { status: 'sending', sentBy: by, sentAt: now() }, if: { status: 'draft' } }], {
        patch: true,
      });
      if (!mine) return json({ error: 'This notice has already gone out.' }, 409);
      const profiles = await listAll<MemberProfileRec>('member_profiles');
      const targeted = audienceOf(profiles, rec.audience, rec.hubId);
      const ids = new Set(targeted.map(m => m.id));
      const subs = (await listAll<PushSubRec>('push_subs', 8)).filter(s => ids.has(s.memberId));
      const keys = await vapidKeys();
      const stats = { targeted: targeted.length, accepted: 0, failed: 0, expired: 0, noDevice: 0 };
      const gone: string[] = [];
      for (const s of subs) {
        const r = await sendPush(s.endpoint, keys, APP_URL);
        if (r === 'sent') stats.accepted++;
        else if (r === 'gone') {
          stats.expired++;
          gone.push(s.key);
        } else stats.failed++;
      }
      stats.noDevice = targeted.filter(m => !subs.some(s => s.memberId === m.id)).length;
      if (gone.length) await db.delete('push_subs', gone);
      await db.tx.update('broadcasts', [{ id: rec.key, record: { status: 'sent', stats } }], { patch: true });
      return json({ ok: true, stats });
    }),
  ],

  // Members: notices for everyone and for the hubs they joined, from the last 30 days.
  'POST /api/member/notices': [
    safe(
      'member-notices',
      requireMember(async (_ctx, m) => {
        const since = new Date(Date.now() - 30 * 86400_000).toISOString();
        const mine = (await listAll<BroadcastRec>('broadcasts'))
          .filter(b => b.status === 'sent' && (b.sentAt ?? '') > since)
          .filter(b => b.audience === 'all' || (b.hubId !== null && m.hubs.includes(b.hubId)))
          .sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''))
          .slice(0, 10);
        const out = await Promise.all(mine.map(broadcastJson));
        return json({ notices: out.map(n => ({ id: n.id, title: n.title, body: n.body, imageUrl: n.imageUrl, imageAlt: n.imageAlt, hubName: n.hubName, sentAt: n.sentAt })) });
      })
    ),
  ],

  // What a push notification says. Pushes carry no data, so the phone asks here; nothing personal is returned.
  'GET /api/push/latest': [
    safe('push-latest', async ctx => {
      // v1.6: a team member's phone gets the desk reminder: a count, never a name.
      // The phone sends only a hash of its push address, the same hash kept as the subscription's id.
      const e = ctx.query?.e;
      if (typeof e === 'string' && /^[0-9a-f]{32}$/.test(e) && (await listAll<StaffPushRec>('staff_push', 2)).some(r => r.id === e)) {
        return json(await deskReminder());
      }
      const since = new Date(Date.now() - 3 * 3600_000).toISOString();
      const last = (await listAll<BroadcastRec>('broadcasts'))
        .filter(b => b.status === 'sent' && (b.sentAt ?? '') > since)
        .sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''))[0];
      if (!last) return json({ title: null });
      return last.audience === 'all'
        ? json({ title: last.title, body: last.body.slice(0, 140) })
        : json({ title: 'A new message in your hub', body: 'Open the TWB app to read it.' });
    }),
  ],


  // ---------- Records (v1.4): duplicates, editing, export, deletion, children ----------

  'POST /api/admin/duplicates': [
    requireAdminRead,
    safe('duplicates', async () => {
      const w = await loadWorld();
      const active = w.visitors.filter(v => !v.mergedInto);
      const byId = new Map(active.map(v => [v.id, v]));
      const card = (v: VisitorRec) => ({
        id: v.id,
        name: [v.firstName, v.lastName].filter(Boolean).join(' '),
        phone: v.phoneE164 ? `${v.phoneE164.slice(0, 7)}...${v.phoneE164.slice(-3)}` : null,
        email: v.email,
        area: v.area,
        firstVisit: v.createdAt,
        visits: v.visits.length,
      });
      const pairs = findDuplicates(active).map(d => ({ a: card(byId.get(d.a)!), b: card(byId.get(d.b)!), reasons: d.reasons }));
      return json({ pairs });
    }),
  ],

  // Merge: the lead or the pastor keeps one record and folds the other into it. The folded record is kept, marked
  // as merged, so the step can be traced; everything that pointed at it now points at the kept one.
  'POST /api/admin/duplicates/merge': [
    requireAdmin,
    safe('merge', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can merge records.' }, 403);
      const { keepId, mergeId } = (ctx.body ?? {}) as { keepId?: unknown; mergeId?: unknown };
      if (typeof keepId !== 'string' || typeof mergeId !== 'string' || keepId === mergeId) return json({ error: 'Choose two different records.' }, 400);
      const visitors = await listAll<VisitorRec>('visitors');
      const keep = visitors.find(v => v.id === keepId && !v.mergedInto);
      const drop = visitors.find(v => v.id === mergeId && !v.mergedInto);
      if (!keep || !drop) return json({ error: 'One of those records was not found, or was already merged.' }, 404);
      await save('visitors', mergeFields(keep, drop));
      await save('visitors', { ...drop, mergedInto: keep.id });
      await repoint(drop.id, keep.id);
      await log(keep.id, `Merged a duplicate record into this one (${drop.firstName}, first seen ${drop.createdAt.slice(0, 10)}).`, by);
      return json({ ok: true, keptId: keep.id });
    }),
  ],

  'POST /api/admin/person/:id/edit': [
    requireAdmin,
    tooLarge,
    safe('edit', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = editSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the details.' }, 400);
      const v = (await listAll<VisitorRec>('visitors')).find(x => x.id === ctx.params.id && !x.mergedInto);
      if (!v) return json({ error: 'Only real visitor records can be edited (sample members are fixed).' }, 404);
      const d = parsed.data;
      const phoneE164 = d.phone ? normalizePhone(d.phone) : null;
      if (d.phone && !phoneE164) return json({ error: 'Check the phone number.' }, 400);
      const next = {
        ...v,
        firstName: d.firstName,
        lastName: d.lastName || null,
        phoneE164,
        email: d.email || null,
        area: d.area || null,
      };
      const changed = (['firstName', 'lastName', 'phoneE164', 'email', 'area'] as const).filter(k => (v[k] ?? null) !== (next[k] ?? null));
      if (!changed.length) return json({ ok: true, changed: [] });
      await save('visitors', next);
      // The log names the fields, never the old or new values.
      const label: Record<string, string> = { firstName: 'first name', lastName: 'last name', phoneE164: 'phone', email: 'email', area: 'area' };
      await log(v.id, `Details corrected: ${changed.map(k => label[k]).join(', ')}.`, by);
      return json({ ok: true, changed });
    }),
  ],

  'POST /api/admin/person/:id/export': [
    requireAdmin,
    safe('export', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can export a person\'s data.' }, 403);
      const data = await personData(ctx.params.id);
      if (!data.visitor) return json({ error: 'That visitor was not found.' }, 404);
      await log(ctx.params.id, 'Their data was exported, at their request.', by);
      return json({ exportedAt: now(), church: 'The WaterBrook Church', ...data });
    }),
  ],

  // Permanent deletion at the person's request. Everything about them goes; a hashed tombstone records that a
  // deletion happened, by whom and when, with nothing that identifies the person.
  'POST /api/admin/person/:id/delete': [
    requireAdmin,
    safe('delete', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can delete a record.' }, 403);
      const id = ctx.params.id;
      const visitors = await listAll<VisitorRec>('visitors');
      const v = visitors.find(x => x.id === id);
      if (!v) return json({ error: 'Only real visitor records can be deleted (sample members are fixed).' }, 404);
      const confirm = String((ctx.body as { confirm?: unknown } | null)?.confirm ?? '').trim().toLowerCase();
      if (confirm !== v.firstName.trim().toLowerCase()) return json({ error: `Type ${v.firstName} to confirm.` }, 400);
      const gone = async <T extends { id: string }>(table: string, match: (r: Stored<T>) => boolean) => {
        const keys = (await listAll<T>(table)).filter(match).map(r => r.key);
        for (let i = 0; i < keys.length; i += 400) await db.delete(table, keys.slice(i, i + 400));
        return keys.length;
      };
      const profiles = (await listAll<MemberProfileRec>('member_profiles')).filter(m => m.personId === id).map(m => m.id);
      const counts = {
        touchpoints: await gone<TouchpointRec>('touchpoints', r => r.personId === id),
        attendance: await gone<AttendanceRec>('attendance', r => r.personId === id),
        followups: await gone<FollowupRec>('followups', r => r.personId === id),
        suggestions: await gone<SuggestionRec>('suggestions', r => r.personId === id),
        activity: await gone<ActivityRec>('activity', r => r.personId === id),
        children: await gone<ChildRec>('children', r => r.guardianId === id),
        optouts: await gone<{ id: string; personId: string }>('optouts', r => r.personId === id),
        pushSubs: await gone<PushSubRec>('push_subs', r => profiles.includes(r.memberId)),
        gamePlays: await gone<GamePlayRec>('game_plays', r => profiles.includes(r.memberId) || r.personId === id),
        memberProfiles: await gone<MemberProfileRec>('member_profiles', r => r.personId === id),
        visitor: await gone<VisitorRec>('visitors', r => r.id === id || r.mergedInto === id),
      };
      await db.tx.add('deletions', [{ id: await recordKey('del', id), by, at: now(), counts }]);
      return json({ ok: true, counts });
    }),
  ],

  // Leadership export: no phone numbers, emails, notes or prayer requests.
  'POST /api/admin/people/export': [
    requireAdmin,
    safe('people-export', async ctx => {
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can export the list.' }, 403);
      const w = await loadWorld();
      const rows = w.people.map(p => ({
        id: p.id,
        first_name: p.firstName,
        area: p.area ?? '',
        kind: p.kind,
        stage: p.stage,
        group: p.groupId ? groupName(p.groupId) : '',
        can_contact: p.consentContact && !p.optedOut,
        first_seen: p.createdAt.slice(0, 10),
        last_seen: p.lastSeenAt.slice(0, 10),
      }));
      return json({ filename: `twb-people-${lagosToday()}.csv`, csv: toCsv(rows) });
    }),
  ],

  // v1.10: the follow-up team brings in its existing list (CSV, Excel, Word or PDF, read in the browser).
  // Every row goes through the same checks as the welcome card; someone already on the desk is matched and left as they
  // are, not added twice. Notes and prayer columns are never sent. No AI runs on imported rows.
  'POST /api/admin/people/import': [
    requireAdmin,
    tooLarge,
    safe('people-import', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can import people.' }, 403);
      const body = (ctx.body ?? {}) as { rows?: unknown; fileName?: unknown; stage?: unknown; canContact?: unknown; last?: unknown; totals?: unknown };
      const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]).slice(0, 25) : [];
      if (!rows.length) return json({ error: 'There are no rows to import.' }, 400);
      const fileName = String(body.fileName ?? 'a file').replace(/[^\w .()-]/g, '').slice(0, 60) || 'a file';
      const defaultStage = matchStage(String(body.stage ?? '')) ?? 'welcomed';
      const defaultContact = body.canContact === true;
      const today = lagosToday();
      const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
      const results: { row: number; status: 'added' | 'matched' | 'skipped'; reason?: string; name?: string }[] = [];
      const known = (await listAll<VisitorRec>('visitors')).filter(v => !v.mergedInto);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i] ?? {};
        const gender = text(r.gender, 10);
        const group = matchGroup(String(r.group ?? ''));
        const contact = typeof r.canContact === 'boolean' ? r.canContact : defaultContact;
        const card = connectSchema.safeParse({
          eventId: 'import',
          source: 'volunteer_scan',
          firstName: text(r.firstName, 60) ?? '',
          lastName: text(r.lastName, 60),
          phone: text(r.phone, 30),
          email: text(r.email, 120),
          area: text(r.area, 60),
          gender: GENDERS.includes(gender as (typeof GENDERS)[number]) ? gender : undefined,
          lifeStage: text(r.lifeStage, 60),
          interests: group ? [group] : [],
          consents: { store: true, contact },
        });
        if (!card.success) {
          results.push({ row: Number(r.row) || i + 1, status: 'skipped', reason: card.error.issues[0]?.message ?? 'Check this row.' });
          continue;
        }
        // Someone already on the desk is left exactly as they are: an import is not a visit, and never changes consent.
        if (matchVisitor(card.data, known).kind === 'same') {
          results.push({ row: Number(r.row) || i + 1, status: 'matched', name: card.data.firstName });
          continue;
        }
        const raw = parseDate(String(r.firstVisit ?? ''));
        const day = raw && raw <= today ? raw : today;
        const event: EventRec = { id: `import-${day}`, name: `Imported from ${fileName}`, startsAt: `${day}T09:00:00.000Z`, qrExpiresAt: `${day}T09:00:00.000Z`, createdAt: now() };
        const { record, created } = await saveVisitor(card.data, event, 'import', 'import');
        known.push(record);
        if (created && record.key) {
          const stage = matchStage(String(r.stage ?? '')) ?? defaultStage;
          const at = `${day}T09:00:00.000Z`;
          await save('visitors', { ...record, stage, groupId: stage === 'integrated' ? group : null, createdAt: at, lastSeenAt: at });
          if (stage !== 'welcomed') await log(record.id, `Journey stage from the import: ${stageLabel(stage)}`, by);
        }
        results.push({ row: Number(r.row) || i + 1, status: created ? 'added' : 'matched', name: card.data.firstName });
      }
      if (body.last === true) {
        // The browser sends the totals of the earlier batches; this batch is counted here.
        const t = (body.totals ?? {}) as { added?: unknown; matched?: unknown; skipped?: unknown };
        const n = (v: unknown, s: string) => Math.max(0, Math.min(100000, Number(v) || 0)) + results.filter(x => x.status === s).length;
        await log('import', `Imported people from ${fileName}: ${n(t.added, 'added')} added, ${n(t.matched, 'matched')} already on the desk, ${n(t.skipped, 'skipped')} skipped`, by);
      }
      return json({ results });
    }),
  ],

  // v1.10: tables for the desk's exports (CSV, Excel, Word, PDF). Never phone numbers, emails, notes or prayer requests.
  'POST /api/admin/data/export': [
    requireAdmin,
    safe('data-export', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can export.' }, 403);
      const dataset = (ctx.body as { dataset?: unknown } | null)?.dataset;
      const w = await loadWorld();
      const date = lagosToday();
      if (dataset === 'followups') {
        const names = new Map(w.people.map(p => [p.id, p.firstName]));
        const rows = [...w.followups]
          .sort((a, b) => (a.status === b.status ? a.dueAt.localeCompare(b.dueAt) : a.status === 'open' ? -1 : 1))
          .map(f => ({
            person: names.get(f.personId) ?? f.personName.split(' ')[0],
            kind: KIND_LABEL[f.kind],
            assignee: volunteerName(f.assignee),
            due: f.dueAt,
            status: f.status === 'open' ? 'Open' : 'Done',
            outcome: f.outcome ? { reached: 'Reached', no_answer: 'No answer', not_needed: 'Not needed' }[f.outcome] : '',
            done: f.doneAt ? f.doneAt.slice(0, 10) : '',
          }));
        await log('export', `Exported the follow-up list (${rows.length} rows)`, by);
        return json({
          title: 'TWB follow-ups',
          fileBase: `twb-follow-ups-${date}`,
          note: `The WaterBrook Church, Ikoyi. Exported ${date}. First names only; no phone numbers, notes or prayer requests.`,
          columns: [
            { key: 'person', label: 'Person' },
            { key: 'kind', label: 'Follow-up' },
            { key: 'assignee', label: 'Assigned to' },
            { key: 'due', label: 'Due' },
            { key: 'status', label: 'Status' },
            { key: 'outcome', label: 'Outcome' },
            { key: 'done', label: 'Done on' },
          ],
          rows,
        });
      }
      const rows = w.people.map(p => ({
        name: p.firstName,
        area: p.area ?? '',
        kind: p.kind === 'visitor' ? 'First-timer' : 'Member',
        stage: stageLabel(p.stage),
        group: p.groupId ? groupName(p.groupId) : '',
        contact: p.consentContact && !p.optedOut ? 'Yes' : 'No',
        first: p.createdAt.slice(0, 10),
        last: p.lastSeenAt.slice(0, 10),
      }));
      await log('export', `Exported the people list (${rows.length} rows)`, by);
      return json({
        title: 'TWB people',
        fileBase: `twb-people-${date}`,
        note: `The WaterBrook Church, Ikoyi. Exported ${date}. First names only; no phone numbers, emails, notes or prayer requests.`,
        columns: [
          { key: 'name', label: 'First name' },
          { key: 'area', label: 'Area' },
          { key: 'kind', label: 'Type' },
          { key: 'stage', label: 'Journey stage' },
          { key: 'group', label: 'Group' },
          { key: 'contact', label: 'Can contact' },
          { key: 'first', label: 'First seen' },
          { key: 'last', label: 'Last seen' },
        ],
        rows,
      });
    }),
  ],

  'POST /api/admin/person/:id/children': [
    requireAdmin,
    tooLarge,
    safe('children', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const body = (ctx.body ?? {}) as { action?: unknown; childId?: unknown };
      const guardianId = ctx.params.id;
      const w = await loadWorld();
      if (!w.people.some(p => p.id === guardianId)) return json({ error: 'That person was not found.' }, 404);
      const notesOk = seesPastoral(roleOf(ctx));
      if (body.action === 'add') {
        const parsed = childSchema.safeParse(withoutAccess({ ...(ctx.body as object), action: undefined }));
        if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the details.' }, 400);
        const d = parsed.data;
        await insert<ChildRec>('children', {
          id: crypto.randomUUID(),
          guardianId,
          firstName: d.firstName,
          ageBand: d.ageBand,
          careNote: d.careNote || null,
          consentBy: by,
          consentAt: now(),
        });
        await log(guardianId, `Added a child (${d.ageBand}) with the guardian's consent.`, by);
      } else if (body.action === 'remove') {
        if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can remove a child record.' }, 403);
        const c = (await listAll<ChildRec>('children')).find(x => x.id === body.childId && x.guardianId === guardianId);
        if (c) {
          await db.delete('children', [c.key]);
          await log(guardianId, 'Removed a child record.', by);
        }
      }
      const kids = (await listAll<ChildRec>('children'))
        .filter(c => c.guardianId === guardianId)
        .map(c => ({ id: c.id, firstName: c.firstName, ageBand: c.ageBand, careNote: notesOk ? c.careNote : null, hasNote: Boolean(c.careNote), consentBy: volunteerName(c.consentBy), consentAt: c.consentAt }));
      return json({ children: kids, notesVisible: notesOk });
    }),
  ],

  // ---------- Retention (v1.4) ----------

  'POST /api/admin/retention': [
    requireAdminRead,
    safe('retention', async () => {
      const [visitors, attendance] = await Promise.all([listAll<VisitorRec>('visitors'), listAll<AttendanceRec>('attendance')]);
      const people = visitors
        .filter(v => !v.mergedInto && v.source !== 'sample')
        .map(v => ({ id: v.id, createdAt: v.createdAt, visits: v.visits, stage: normalizeStage(v.stage) }));
      return json({ cohorts: retentionCohorts(people, attendance, 8, lagosToday()) });
    }),
  ],

  // ---------- v1.5: CRM command centre and audit trail ----------

  // Aggregates only: counts, rates and staff names. No first-timer names, numbers or notes leave this route.
  'POST /api/admin/crm-metrics': [
    requireAdminRead,
    safe('crm-metrics', async ctx => {
      const asked = String((ctx.body as { range?: unknown } | null)?.range ?? '90d');
      const range: RangeKey = asked in RANGES ? (asked as RangeKey) : '90d';
      const [visitors, touches, attendance, settings] = await Promise.all([
        listAll<VisitorRec>('visitors'),
        listAll<TouchpointRec>('touchpoints'),
        listAll<AttendanceRec>('attendance'),
        deskSettings(),
      ]);
      return json(
        crmMetrics({
          visitors: visitors
            .filter(v => !v.mergedInto)
            .map(v => ({ id: v.id, createdAt: v.createdAt, captureMode: v.captureMode, source: v.source, stage: normalizeStage(v.stage), area: v.area })),
          touches,
          attendance,
          volunteers: VOLUNTEERS.map(v => ({ id: v.id, name: v.name })),
          today: lagosToday(),
          nowMs: Date.now(),
          range,
          target: settings.touchTarget,
        })
      );
    }),
  ],

  // Who did what and when, across every record. Lead and pastor only. Log lines never hold note text.
  'POST /api/admin/audit': [
    requireAdminRead,
    safe('audit', async ctx => {
      if (!actingVolunteer(ctx)) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can read the audit trail.' }, 403);
      const query = String((ctx.body as { query?: unknown } | null)?.query ?? '').slice(0, 80);
      const [rows, visitors] = await Promise.all([listAll<ActivityRec>('activity', 8), listAll<VisitorRec>('visitors')]);
      const names = new Map(visitors.map(v => [v.id, v.firstName]));
      for (const m of simulatedMembers()) names.set(m.id, m.firstName);
      names.set('desk-settings', 'Desk settings');
      for (const v of VOLUNTEERS) names.set(`team-${v.id}`, `Team: ${v.name}`);
      for (const g of GROUPS) names.set(`group-${g.id}`, `Group: ${g.name}`);
      return json({ rows: auditView(rows, names, volunteerName, 300, query), total: rows.length });
    }),
  ],

  // ---------- v1.6: team roles, desk settings, groups as records, membership, retention review ----------

  'POST /api/admin/team': [
    requireAdminRead,
    safe('team', async () => {
      const [{ rows, current }, pins, subs] = await Promise.all([teamRoles(), listAll<StaffPinRec>('staff_pins'), listAll<StaffPushRec>('staff_push', 2)]);
      return json({
        roles: TEAM_ROLES,
        groups: GROUPS.map(g => ({ id: g.id, name: g.name })),
        team: VOLUNTEERS.map(v => {
          const row = rows.find(r => r.id === v.id);
          return {
            id: v.id,
            name: v.name,
            title: v.role,
            area: v.area,
            added: Boolean(v.added),
            left: Boolean(v.left),
            defaultRole: staffRole(v),
            role: current[v.id] ?? effectiveRole(staffRole(v), row),
            groups: row?.groups ?? [],
            changedBy: row ? volunteerName(row.updatedBy) : null,
            changedAt: row?.updatedAt ?? null,
            pinSet: pins.some(p => p.id === v.id),
            reminders: subs.some(s => s.volunteerId === v.id),
          };
        }),
      });
    }),
  ],

  'POST /api/admin/team/role': [
    requireAdmin,
    tooLarge,
    safe('team-role', async ctx => {
      const body = (ctx.body ?? {}) as { who?: unknown; role?: unknown; groups?: unknown };
      if (typeof body.who !== 'string' || !isRole(body.role)) return json({ error: 'Choose a team member and a role.' }, 400);
      const { rows, current } = await teamRoles();
      const by = actingVolunteer(ctx);
      const error = roleChangeError({ actor: by, actorRole: roleOf(ctx), target: body.who, next: body.role, current });
      if (error) return json({ error }, by ? 403 : 401);
      const groups = body.role === 'group_leader' && Array.isArray(body.groups) ? body.groups.filter((g): g is string => typeof g === 'string' && GROUPS.some(x => x.id === g)).slice(0, 12) : [];
      if (body.role === 'group_leader' && !groups.length) return json({ error: 'Choose at least one group for a group leader.' }, 400);
      const record = { id: body.who, role: body.role, groups, updatedBy: by!, updatedAt: now() };
      const existing = rows.find(r => r.id === body.who);
      if (existing) await save('team_roles', { ...record, key: existing.key });
      else await insert<RoleRow>('team_roles', record);
      const label = TEAM_ROLES.find(r => r.id === body.role)!.label;
      await log(`team-${body.who}`, `${volunteerName(body.who)} is now ${label}${groups.length ? ` for ${groups.map(groupName).join(', ')}` : ''}`, by);
      return json({ ok: true });
    }),
  ],

  // v1.9: the lead adds a new team member. They choose their own PIN the first time they sign in at the desk.
  'POST /api/admin/team/add': [
    requireAdmin,
    tooLarge,
    safe('team-add', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (roleOf(ctx) !== 'lead') return json({ error: 'Only the lead can add team members.' }, 403);
      const parsed = teamAddSchema.safeParse(ctx.body);
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the details.' }, 400);
      const d = parsed.data;
      await syncTeam(true);
      if (activeVolunteers().some(v => v.name.toLowerCase() === d.name.toLowerCase())) return json({ error: `${d.name} is already on the team.` }, 409);
      if (activeVolunteers().length >= 60) return json({ error: 'The desk holds up to 60 team members.' }, 400);
      const groups = d.role === 'group_leader' ? d.groups.filter(g => GROUPS.some(x => x.id === g)).slice(0, 12) : [];
      if (d.role === 'group_leader' && !groups.length) return json({ error: 'Choose at least one group for a group leader.' }, 400);
      const id = newVolunteerId(d.name, VOLUNTEERS.map(v => v.id));
      const label = TEAM_ROLES.find(r => r.id === d.role)!.label;
      await insert<TeamMemberRec>('team_members', {
        id,
        name: d.name,
        title: d.title || label,
        area: d.area,
        pastoral: d.role === 'pastor',
        builtIn: false,
        left: false,
        addedBy: by,
        addedAt: now(),
      });
      await insert<RoleRow>('team_roles', { id, role: d.role, groups, updatedBy: by, updatedAt: now() });
      await syncTeam(true);
      await log(`team-${id}`, `${d.name} joined the team as ${label}${groups.length ? ` for ${groups.map(groupName).join(', ')}` : ''}`, by);
      return json({ ok: true, id });
    }),
  ],

  // v1.9: someone leaves the team (or comes back). Their name stays on past work; their open follow-ups move on.
  'POST /api/admin/team/leave': [
    requireAdmin,
    tooLarge,
    safe('team-leave', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (roleOf(ctx) !== 'lead') return json({ error: 'Only the lead can change who is on the team.' }, 403);
      const body = (ctx.body ?? {}) as { who?: unknown; back?: unknown };
      const v = VOLUNTEERS.find(x => x.id === body.who);
      if (!v) return json({ error: 'That team member was not found.' }, 404);
      if (v.id === by) return json({ error: 'Ask another lead to take you off the team.' }, 403);
      const back = body.back === true;
      const { current } = await teamRoles();
      if (!back) {
        const leads = Object.entries(current).filter(([id, r]) => r === 'lead' && id !== v.id).length;
        if (!leads) return json({ error: 'The desk needs at least one lead.' }, 400);
        if (v.pastoral && !activeVolunteers().some(x => x.pastoral && x.id !== v.id)) {
          return json({ error: 'Add another pastor first: pastoral follow-ups need someone to go to.' }, 400);
        }
      }
      const rows = await listAll<TeamMemberRec>('team_members', 1);
      const row = rows.find(r => r.id === v.id);
      const change = { left: !back, leftBy: back ? null : by, leftAt: back ? null : now() };
      if (row) await save('team_members', { ...row, ...change });
      else await insert<TeamMemberRec>('team_members', { id: v.id, name: v.name, title: v.role, area: v.area, pastoral: Boolean(v.pastoral), builtIn: true, addedBy: by, addedAt: now(), ...change });
      await syncTeam(true);
      let moved = 0;
      if (!back) {
        const followups = await listAll<FollowupRec>('followups');
        const load = openLoad(followups);
        for (const f of followups.filter(x => x.status === 'open' && x.assignee === v.id)) {
          const to = suggestAssignee(null, load, f.kind === 'pastoral');
          load[to] = (load[to] ?? 0) + 1;
          await save('followups', { ...f, assignee: to });
          await log(f.personId, `${KIND_LABEL[f.kind]} moved from ${v.name} to ${volunteerName(to)} (left the team)`, by);
          moved++;
        }
        const pins = (await listAll<StaffPinRec>('staff_pins')).filter(p => p.id === v.id).map(p => p.key);
        if (pins.length) await db.delete('staff_pins', pins);
      }
      await log(`team-${v.id}`, back ? `${v.name} is back on the team` : `${v.name} left the team${moved ? `; ${moved} open follow-up${moved === 1 ? '' : 's'} moved on` : ''}`, by);
      return json({ ok: true, moved });
    }),
  ],

  'POST /api/admin/settings': [requireAdminRead, safe('settings', async () => json({ settings: await deskSettings(), rules: DESK_SETTING_RULES }))],

  'POST /api/admin/settings/save': [
    requireAdmin,
    tooLarge,
    safe('settings-save', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (roleOf(ctx) !== 'lead') return json({ error: 'Only the lead can change desk settings.' }, 403);
      const change = settingsChange((ctx.body as { settings?: unknown } | null)?.settings);
      if ('error' in change) return json({ error: change.error }, 400);
      const rows = await listAll<DeskConfigRec>('desk_config', 1);
      const existing = rows.find(r => r.id === 'desk');
      const values = { ...(existing?.values ?? {}), ...change.value };
      const record: DeskConfigRec = { id: 'desk', values, updatedBy: by, updatedAt: now() };
      if (existing) await save('desk_config', { ...record, key: existing.key });
      else await insert('desk_config', record);
      await log('desk-settings', `Changed desk settings: ${Object.entries(change.value).map(([k, v]) => `${k} ${v}`).join(', ')}`, by);
      return json({ settings: await deskSettings() });
    }),
  ],

  // One group: its settings, roster (names, stage and sessions attended) and past sessions.
  'POST /api/admin/groups/:id': [
    requireAdminRead,
    safe('group', async ctx => {
      const g = GROUPS.find(x => x.id === ctx.params.id);
      if (!g) return json({ error: 'That group was not found.' }, 404);
      const [w, memberships, sessions, settings] = await Promise.all([
        loadWorld(),
        listAll<MembershipRec>('memberships', 8),
        listAll<GroupSessionRec>('group_sessions', 4),
        listAll<GroupSettingRec>('group_settings', 1),
      ]);
      const roster = rosterOf(g.id, memberships, w.people);
      const mine = sessions.filter(s => s.groupId === g.id).sort((a, b) => b.date.localeCompare(a.date));
      const stats = sessionStats(mine, roster);
      const setting = settings.find(s => s.id === g.id);
      const byId = new Map(w.people.map(p => [p.id, p]));
      const role = roleOf(ctx);
      return json({
        group: groupJson(g, setting, roster.length),
        canEdit: canManage(role),
        canTakeAttendance: leadsGroup(role, g.id, ledGroups.get(ctx) ?? []) || setting?.leaderId === actingVolunteer(ctx),
        stats: { sessions: stats.sessions, lastDate: stats.lastDate, averagePresent: stats.averagePresent, rate: stats.rate },
        roster: roster
          .map(id => byId.get(id))
          .filter((p): p is Person => Boolean(p))
          .map(p => ({ id: p.id, name: [p.firstName, p.lastName].filter(Boolean).join(' '), stage: p.stage, area: p.area, simulated: p.simulated, attended: stats.perMember[p.id] ?? 0 }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        sessions: mine.slice(0, 20).map(s => ({ id: s.id, date: s.date, present: s.present.length, by: volunteerName(s.by) })),
        team: activeVolunteers().map(v => ({ id: v.id, name: v.name })),
      });
    }),
  ],

  'POST /api/admin/groups/:id/settings': [
    requireAdmin,
    tooLarge,
    safe('group-settings', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can change a group.' }, 403);
      const g = GROUPS.find(x => x.id === ctx.params.id);
      if (!g) return json({ error: 'That group was not found.' }, 404);
      const parsed = groupSettingSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the group details.' }, 400);
      const d = parsed.data;
      if (d.leaderId && !activeVolunteers().some(v => v.id === d.leaderId)) return json({ error: 'Choose a leader from the team.' }, 400);
      const rows = await listAll<GroupSettingRec>('group_settings', 1);
      const existing = rows.find(r => r.id === g.id);
      const record: GroupSettingRec = { id: g.id, leaderId: d.leaderId ?? null, meets: d.meets || null, capacity: d.capacity ?? null, open: d.open, updatedBy: by, updatedAt: now() };
      if (existing) await save('group_settings', { ...record, key: existing.key });
      else await insert('group_settings', record);
      await log(`group-${g.id}`, `Updated ${g.name}: leader ${d.leaderId ? volunteerName(d.leaderId) : 'none'}, capacity ${d.capacity ?? 'open'}, ${d.open ? 'taking members' : 'closed to new members'}`, by);
      return json({ ok: true });
    }),
  ],

  // A group session and who was there. Being present at a group is the evidence that moves someone to Integrated.
  'POST /api/admin/groups/:id/session': [
    requireAdmin,
    tooLarge,
    safe('group-session', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const g = GROUPS.find(x => x.id === ctx.params.id);
      if (!g) return json({ error: 'That group was not found.' }, 404);
      const setting = (await listAll<GroupSettingRec>('group_settings', 1)).find(s => s.id === g.id);
      if (!leadsGroup(roleOf(ctx), g.id, ledGroups.get(ctx) ?? []) && setting?.leaderId !== by) {
        return json({ error: 'Only this group’s leader, the lead or the pastor can take its attendance.' }, 403);
      }
      const parsed = sessionSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Check the session.' }, 400);
      const { date, present } = parsed.data;
      if (date > lagosToday()) return json({ error: 'A session cannot be in the future.' }, 400);
      const [w, memberships] = await Promise.all([loadWorld(), listAll<MembershipRec>('memberships', 8)]);
      const roster = new Set(rosterOf(g.id, memberships, w.people));
      const unknown = present.filter(id => !roster.has(id));
      if (unknown.length) return json({ error: 'Some of those people are not in this group. Add them to the group first.' }, 400);
      const id = await recordKey('gs', `${g.id}|${date}`);
      const at = now();
      const [added] = await db.tx.add('group_sessions', [{ id, groupId: g.id, date, present, by, createdAt: at, updatedAt: at }]);
      if (!added) await db.tx.update('group_sessions', [{ id, record: { present, by, updatedAt: at } }], { patch: true });
      let integrated = 0;
      for (const pid of present) {
        const p = w.people.find(x => x.id === pid);
        if (!p) continue;
        if (p.stage !== 'integrated') {
          await setStage(w, p, 'integrated', p.groupId ?? g.id, by);
          integrated++;
        }
        await log(pid, `Came to ${g.name} on ${date}`, by);
      }
      await log(`group-${g.id}`, `${added ? 'Took' : 'Corrected'} attendance for ${g.name} on ${date}: ${present.length} present`, by);
      return json({ ok: true, corrected: !added, present: present.length, integrated });
    }),
  ],

  // Join, leave or move between groups. A person can be in several groups; each spell is kept as history.
  'POST /api/admin/person/:id/groups': [
    requireAdmin,
    tooLarge,
    safe('person-groups', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const parsed = membershipSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success) return json({ error: 'Choose what to change.' }, 400);
      const change = parsed.data as MembershipOp;
      const [w, memberships, settings] = await Promise.all([loadWorld(), listAll<MembershipRec>('memberships', 8), listAll<GroupSettingRec>('group_settings', 1)]);
      const p = w.people.find(x => x.id === ctx.params.id);
      if (!p) return json({ error: 'That person was not found.' }, 404);
      const personGroups = groupsOf(p.id, p.groupId, memberships);
      const error = membershipError(change, {
        personGroups,
        rosterSize: gid => rosterOf(gid, memberships, w.people).length,
        setting: gid => settings.find(s => s.id === gid),
        known: gid => GROUPS.some(g => g.id === gid),
      });
      if (error) return json({ error }, 409);
      const at = now();
      const write = async (groupId: string, op: 'join' | 'leave') => {
        const id = await recordKey('mem', `${p.id}|${groupId}`);
        const row = memberships.find(m => m.id === id);
        const next = applyMembership(row, { id, personId: p.id, groupId }, op, by, at);
        if (row) await save('memberships', { ...next, key: (row as Stored<MembershipRec>).key });
        else await insert('memberships', next);
      };
      if (change.op === 'join') await write(change.groupId, 'join');
      if (change.op === 'leave') await write(change.groupId, 'leave');
      if (change.op === 'transfer') {
        await write(change.from, 'leave');
        await write(change.to, 'join');
      }
      // Keep the older single "group" field pointing at a group they are still in.
      const after = groupsOf(p.id, null, (await listAll<MembershipRec>('memberships', 8)));
      const primary = p.groupId && after.includes(p.groupId) ? p.groupId : (after[0] ?? null);
      if (primary !== p.groupId) await setStage(w, p, p.stage, primary, by);
      const text =
        change.op === 'join' ? `Joined ${groupName(change.groupId)}` : change.op === 'leave' ? `Left ${groupName(change.groupId)}` : `Moved from ${groupName(change.from)} to ${groupName(change.to)}`;
      await log(p.id, text, by);
      return json({ ok: true, groups: after });
    }),
  ],

  // Visitor to member: the lead or the pastor records it. The same record keeps every visit, call and stage.
  'POST /api/admin/person/:id/membership': [
    requireAdmin,
    safe('membership', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can record membership.' }, 403);
      const body = (ctx.body ?? {}) as { member?: unknown; since?: unknown };
      const v = (await listAll<VisitorRec>('visitors')).find(x => x.id === ctx.params.id && !x.mergedInto);
      if (!v) return json({ error: 'Only a visitor record can be made a member here.' }, 404);
      if (body.member === false) {
        await save('visitors', { ...v, memberSince: null });
        await log(v.id, 'Membership record removed', by);
        return json({ memberSince: null });
      }
      const since = typeof body.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.since) ? body.since : lagosToday();
      if (since > lagosToday() || since < v.createdAt.slice(0, 10)) return json({ error: 'Choose a date between their first visit and today.' }, 400);
      await save('visitors', { ...v, memberSince: since });
      await log(v.id, `Became a member of the church on ${since}`, by);
      return json({ memberSince: since });
    }),
  ],

  // Records with no visit or contact for the set number of months and no membership, for the lead to review.
  // Nothing is deleted automatically: deletion stays a person's decision on the person's page.
  'POST /api/admin/retention/review': [
    requireAdminRead,
    safe('retention-review', async ctx => {
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can review old records.' }, 403);
      const [visitors, touches, settings] = await Promise.all([listAll<VisitorRec>('visitors'), listAll<TouchpointRec>('touchpoints'), deskSettings()]);
      const lastTouch = new Map<string, string>();
      for (const t of touches) if ((lastTouch.get(t.personId) ?? '') < t.createdAt) lastTouch.set(t.personId, t.createdAt);
      const cutoff = new Date(Date.now() - settings.retentionMonths * 30.44 * 86400_000).toISOString();
      const rows = visitors
        .filter(v => !v.mergedInto && v.source !== 'sample' && !v.memberSince)
        .map(v => ({ v, last: [v.lastSeenAt, lastTouch.get(v.id) ?? ''].sort().at(-1)! }))
        .filter(r => r.last < cutoff)
        .sort((a, b) => a.last.localeCompare(b.last))
        .slice(0, 200)
        .map(r => ({ id: r.v.id, name: [r.v.firstName, r.v.lastName].filter(Boolean).join(' '), firstVisit: r.v.createdAt.slice(0, 10), lastContact: r.last.slice(0, 10) }));
      return json({ months: settings.retentionMonths, rows });
    }),
  ],

  // Desk reminders on a team member's own phone: they say how many people wait in the rotation, never who.
  'POST /api/admin/staff/push': [
    requireAdmin,
    tooLarge,
    safe('staff-push', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      const body = (ctx.body ?? {}) as { endpoint?: unknown; off?: unknown };
      if (typeof body.endpoint !== 'string' || !isPushEndpoint(body.endpoint)) return json({ error: 'That push address is not valid.' }, 400);
      const id = await endpointId(body.endpoint);
      const rows = await listAll<StaffPushRec>('staff_push', 2);
      const existing = rows.filter(r => r.id === id);
      if (existing.length) await db.delete('staff_push', existing.map(r => r.key));
      if (body.off === true) return json({ ok: true, on: false });
      await insert<StaffPushRec>('staff_push', { id, volunteerId: by, endpoint: body.endpoint, createdAt: now() });
      return json({ ok: true, on: true });
    }),
  ],

  // ---------- Event series, cancellation and member sign-ups (v1.4) ----------

  'POST /api/admin/events/:id/cancel': [
    requireAdmin,
    safe('event-cancel', async ctx => {
      const by = actingVolunteer(ctx);
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
      if (!canManage(roleOf(ctx))) return json({ error: 'Only the lead or the pastor can cancel an event.' }, 403);
      const e = (await listAll<EventRec>('events')).find(x => x.id === ctx.params.id);
      if (!e) return json({ error: 'That event was not found (the demo service cannot be cancelled).' }, 404);
      await save('events', { ...e, cancelled: true });
      return json({ ok: true });
    }),
  ],

  'POST /api/member/events': [
    safe(
      'member-events',
      requireMember(async (_ctx, m) => {
        const since = new Date(Date.now() - 3 * 3600_000).toISOString();
        const [events, rsvps] = await Promise.all([allEvents(), listAll<RsvpRec>('rsvps')]);
        const upcoming = events
          .filter(e => e.startsAt > since && e.id !== DEMO_EVENT.id)
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
          .slice(0, 8)
          .map(e => ({
            id: e.id,
            name: e.name,
            startsAt: e.startsAt,
            cancelled: Boolean(e.cancelled),
            going: rsvps.filter(r => r.eventId === e.id).length,
            me: rsvps.some(r => r.eventId === e.id && r.memberId === m.id),
          }));
        return json({ events: upcoming });
      })
    ),
  ],

  // One sign-up per member per event (the id is derived from both), so a double tap never counts twice.
  'POST /api/member/events/:id/rsvp': [
    safe(
      'member-rsvp',
      requireMember(async (ctx, m) => {
        const e = (await allEvents()).find(x => x.id === ctx.params.id);
        if (!e || e.id === DEMO_EVENT.id) return json({ error: 'That event was not found.' }, 404);
        if (e.cancelled) return json({ error: 'This event was cancelled.' }, 409);
        const id = await recordKey('rsvp', `${e.id}|${m.id}`);
        const going = (ctx.body as { going?: unknown } | null)?.going !== false;
        if (going) await db.tx.add('rsvps', [{ id, eventId: e.id, memberId: m.id, at: now() }]);
        else await db.tx.delete('rsvps', [id]);
        return json({ ok: true, going });
      })
    ),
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
    rateLimit('signup', 10),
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
    rateLimit('signin', 10),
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
          about: await carexAbout(m),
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
        if (d.hideOnBoard !== undefined) m.hideOnBoard = d.hideOnBoard;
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


  // ---------- v1.9: church games, the Hub Cup and the leaderboard ----------

  'POST /api/member/games': [safe('member-games', requireMember(async (_ctx, m) => json(await gamesView(m))))],

  'POST /api/member/games/play': [
    tooLarge,
    safe(
      'member-play',
      requireMember(async (ctx, m) => {
        const parsed = playSchema.safeParse(ctx.body);
        if (!parsed.success) return json({ error: 'That game could not be saved. Try again.' }, 400);
        const d = parsed.data;
        const hubId = d.hubId && m.hubs.includes(d.hubId) && GROUPS.some(g => g.id === d.hubId) ? d.hubId : null;
        const day = playDay(d.day);
        const week = weekKey(day);
        const mine = (await listAll<GamePlayRec>('game_plays', 8)).filter(p => p.memberId === m.id);
        if (d.game === 'maze') {
          const seed = d.seed && dayRe.test(d.seed) && d.seed <= lagosToday() && d.seed >= addDays(lagosToday(), -7) ? d.seed : day;
          const maze = makeMaze(seed);
          const scored = mine.filter(p => p.game === 'maze' && p.day === day && p.points > 0).length;
          const earned = mazePoints(d.seconds ?? 0, shortestRun(maze));
          const points = scored < MAZE_SCORED_PER_DAY ? earned : 0;
          await savePlay(m, 'maze', hubId, day, points, { seed, seconds: Math.round(d.seconds ?? 0) });
          return json({ points, note: earned && !points ? `Only ${MAZE_SCORED_PER_DAY} runs a day count for points. Play on for fun.` : null, view: await gamesView(m) });
        }
        if (d.game !== 'quiz' && d.game !== 'bingo') {
          // v1.12: a daily game. Built from the day it was played; only the first go that day scores.
          const { points, detail } = dailyScore(d.game, day, d);
          const done = mine.some(p => p.game === d.game && p.day === day);
          await savePlay(m, d.game, hubId, day, done ? 0 : points, detail);
          return json({ points: done ? 0 : points, note: done ? 'Only your first go each day counts for points. A new one comes tomorrow.' : null, view: await gamesView(m) });
        }
        if (d.game === 'quiz') {
          const { correct, points } = quizScore(week, d.answers);
          const done = mine.some(p => p.game === 'quiz' && p.week === week);
          await savePlay(m, 'quiz', hubId, day, done ? 0 : points, { correct });
          return json({ points: done ? 0 : points, correct, note: done ? 'Only your first go each week counts for points.' : null, view: await gamesView(m) });
        }
        const total = bingoPoints(week, d.ticks).points;
        const before = mine.filter(p => p.game === 'bingo' && p.week === week).reduce((n, p) => n + p.points, 0);
        const points = Math.max(0, total - before);
        await savePlay(m, 'bingo', hubId, day, points, { ticks: (d.ticks ?? []).slice(0, 9) });
        return json({ points, view: await gamesView(m) });
      })
    ),
  ],

  'POST /api/member/room/new': [
    tooLarge,
    rateLimit('room-new', 10),
    safe(
      'room-new',
      requireMember(async (ctx, m) => {
        const hub = (ctx.body as { hubId?: unknown } | null)?.hubId;
        const hubId = typeof hub === 'string' && m.hubs.includes(hub) ? hub : null;
        const taken = new Set((await listAll<GameRoomRec>('game_rooms', 2)).map(r => r.id));
        let code = roomCode();
        for (let i = 0; i < 10 && taken.has(code); i++) code = roomCode();
        const room: GameRoomRec = { id: code, hostId: m.id, hostName: m.firstName, hubId, seed: crypto.randomUUID().slice(0, 8), status: 'lobby', qIndex: 0, qStartedAt: null, createdAt: now() };
        await insert('game_rooms', room);
        await insert<RoomPlayerRec>('room_players', { id: `${code}|${m.id}`, code, memberId: m.id, firstName: m.firstName, hubId, at: now() });
        const r = await openRoom(code);
        return json({ room: roomJson(await roomView(r!, m.id)) });
      })
    ),
  ],

  'POST /api/member/room/join': [
    tooLarge,
    rateLimit('room-join', 30),
    safe(
      'room-join',
      requireMember(async (ctx, m) => {
        const code = String((ctx.body as { code?: unknown } | null)?.code ?? '').trim().toUpperCase();
        const r = await openRoom(code);
        if (!r) return json({ error: 'No open room has that code. Check the five letters with the host.' }, 404);
        if (r.status === 'done') return json({ error: 'That room has finished. Ask the host to start a new one.' }, 410);
        const players = (await listAll<RoomPlayerRec>('room_players', 2)).filter(p => p.code === r.id);
        if (!players.some(p => p.memberId === m.id)) {
          if (players.length >= 60) return json({ error: 'That room is full (60 players).' }, 400);
          await insert<RoomPlayerRec>('room_players', { id: `${r.id}|${m.id}`, code: r.id, memberId: m.id, firstName: m.firstName, hubId: m.hubs.includes(r.hubId ?? '') ? r.hubId : null, at: now() });
        }
        return json({ room: roomJson(await roomView(r, m.id)) });
      })
    ),
  ],

  'POST /api/member/room/state': [
    safe(
      'room-state',
      requireMember(async (ctx, m) => {
        const r = await openRoom((ctx.body as { code?: unknown } | null)?.code);
        if (!r) return json({ error: 'That room has closed.' }, 404);
        return json({ room: roomJson(await roomView(r, m.id)) });
      })
    ),
  ],

  'POST /api/member/room/answer': [
    tooLarge,
    safe(
      'room-answer',
      requireMember(async (ctx, m) => {
        const body = (ctx.body ?? {}) as { code?: unknown; choice?: unknown };
        const r = await openRoom(body.code);
        if (!r) return json({ error: 'That room has closed.' }, 404);
        const choice = Number(body.choice);
        if (!Number.isInteger(choice) || choice < 0 || choice > 3) return json({ error: 'Choose an answer.' }, 400);
        const ms = r.qStartedAt ? Date.now() - Date.parse(r.qStartedAt) : Infinity;
        if (r.status !== 'question' || ms > ROOM_SECONDS * 1000 + 1500) return json({ error: 'Time is up for that question.' }, 409);
        const players = await listAll<RoomPlayerRec>('room_players', 2);
        if (!players.some(p => p.code === r.id && p.memberId === m.id)) return json({ error: 'Join the room first.' }, 403);
        const answers = await listAll<RoomAnswerRec>('room_answers', 4);
        if (!answers.some(a => a.code === r.id && a.q === r.qIndex && a.memberId === m.id)) {
          await insert<RoomAnswerRec>('room_answers', { id: `${r.id}|${r.qIndex}|${m.id}`, code: r.id, q: r.qIndex, memberId: m.id, choice, ms, at: now() });
        }
        return json({ room: roomJson(await roomView(r, m.id)) });
      })
    ),
  ],

  'POST /api/member/room/next': [
    tooLarge,
    safe(
      'room-next',
      requireMember(async (ctx, m) => {
        const r = await openRoom((ctx.body as { code?: unknown } | null)?.code);
        if (!r) return json({ error: 'That room has closed.' }, 404);
        if (r.hostId !== m.id) return json({ error: 'Only the host moves the room on.' }, 403);
        const total = roomQuestions(r).length;
        const view = await roomView(r, m.id);
        if (r.status === 'lobby') Object.assign(r, { status: 'question', qIndex: 0, qStartedAt: now() });
        else if (view.status === 'question') Object.assign(r, { status: 'reveal' });
        else if (r.qIndex + 1 < total) Object.assign(r, { status: 'question', qIndex: r.qIndex + 1, qStartedAt: now() });
        else if (r.status !== 'done') {
          r.status = 'done';
          // Points go to each player's hub in the Hub Cup, once per room.
          const final = await roomView({ ...r, qIndex: total - 1, status: 'reveal' }, m.id);
          const [profiles, plays] = await Promise.all([listAll<MemberProfileRec>('member_profiles'), listAll<GamePlayRec>('game_plays', 8)]);
          const day = lagosToday();
          for (const p of final.scores) {
            const who = profiles.find(x => x.id === p.memberId);
            if (!who || plays.some(x => x.memberId === p.memberId && x.detail.includes(`"room":"${r.id}"`))) continue;
            await savePlay(who, 'room', p.hubId, day, Math.min(50, p.score), { room: r.id, score: p.score });
          }
        }
        await save('game_rooms', r);
        return json({ room: roomJson(await roomView(r, m.id)) });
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

  'POST /api/admin/analytics': [requireAdminRead, safe('analytics', async () => json(await analytics()))],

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
    requireAdminRead,
    safe('groups', async () => {
      const [w, memberships, settings] = await Promise.all([loadWorld(), listAll<MembershipRec>('memberships', 8), listAll<GroupSettingRec>('group_settings', 1)]);
      const byId = new Map(w.people.map(p => [p.id, p]));
      return json({
        groups: GROUPS.map(g => {
          const members = rosterOf(g.id, memberships, w.people).map(id => byId.get(id)).filter((p): p is Person => Boolean(p));
          return {
            ...groupJson(g, settings.find(s => s.id === g.id), members.length),
            quiet: members.filter(p => p.attended && attendancePattern(p.attended, QUIET_AFTER).quiet).length,
            joining: w.suggestions.filter(s => s.status === 'approved' && s.finalGroupId === g.id).length,
          };
        }),
      });
    }),
  ],

  'POST /api/admin/events/list': [
    requireAdminRead,
    safe('events-list', async () => {
      const rsvps = await listAll<RsvpRec>('rsvps');
      const events = (await allEvents()).slice(0, 50).map(e => ({ ...e, going: rsvps.filter(r => r.eventId === e.id).length }));
      return json({ events });
    }),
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
      // v1.4: a weekly series makes one event (and one QR) per week, up to 12, linked by a series id.
      const weeks = Math.max(1, Math.min(12, Number((ctx.body as { weeks?: unknown } | null)?.weeks) || 1));
      const seriesId = weeks > 1 ? crypto.randomUUID() : null;
      const qrSpan = new Date(qrExpiresAt).getTime() - new Date(startsAt).getTime();
      let firstId = '';
      for (const start of weeklyDates(new Date(startsAt).toISOString(), weeks)) {
        const id = `${slug}-${crypto.randomUUID().slice(0, 6)}`;
        firstId ||= id;
        await insert<EventRec>('events', {
          id,
          name,
          startsAt: start,
          qrExpiresAt: new Date(new Date(start).getTime() + qrSpan).toISOString(),
          createdAt: now(),
          seriesId,
          cancelled: false,
        });
      }
      return json({ id: firstId, created: weeks }, 201);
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
      if (!by) return json({ error: 'Sign in with your PIN first.' }, 401);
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
        for (const t of ['visitors', 'suggestions', 'followups', 'activity', 'member_state', 'touchpoints', 'claims', 'claim_leases', 'touch_receipts', 'attendance', 'optouts', 'broadcasts', 'children', 'rsvps', 'member_profiles', 'posts', 'usage', 'game_plays', 'game_rooms', 'room_players', 'room_answers']) {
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

/** What a desk reminder says: how many people wait in today's follow-up wave. Counts only. */
async function deskReminder(): Promise<{ title: string; body: string; url: string }> {
  const w = await loadWorld();
  const c = cycleFor(lagosToday());
  const waiting = rotationQueue(w, c).length;
  const label = CYCLES.find(x => x.id === c)?.label ?? 'follow-up';
  return {
    title: waiting ? `${waiting} ${waiting === 1 ? 'person' : 'people'} to call today` : 'The follow-up list is clear',
    body: waiting ? `${label}: open the rotation to claim the next person.` : 'Nobody is waiting in the rotation right now.',
    url: '#/rotation',
  };
}

// Monday and Saturday mornings (cron.json): a nudge to team members who turned reminders on, when people wait.
export const teamReminders = async () => {
  try {
    await syncTeam(true);
    const { title } = await deskReminder();
    if (/clear/.test(title)) return { statusCode: 200 };
    const keys = await vapidKeys();
    const subs = await listAll<StaffPushRec>('staff_push', 2);
    const gone: string[] = [];
    for (const s of subs) if ((await sendPush(s.endpoint, keys, APP_URL)) === 'gone') gone.push(s.key);
    if (gone.length) await db.delete('staff_push', gone);
  } catch (e) {
    console.error(JSON.stringify({ event: 'team_reminders_failed', kind: e instanceof Error ? e.name : 'unknown' }));
  }
  return { statusCode: 200 };
};

// Sunday night (cron.json): clears working data that has done its job. Never touches a person's record.
export const housekeeping = async () => {
  try {
    const dayAgo = new Date(Date.now() - 86400_000).toISOString();
    const rate = (await listAll<{ id: string; at?: string }>('rate', 8)).filter(r => (r.at ?? '') < dayAgo).map(r => r.key);
    const leases = (await listAll<LeaseRec>('claim_leases', 4)).filter(l => l.expiresAt < dayAgo).map(l => l.key);
    for (let i = 0; i < rate.length; i += 400) await db.delete('rate', rate.slice(i, i + 400));
    for (let i = 0; i < leases.length; i += 400) await db.delete('claim_leases', leases.slice(i, i + 400));
    // v1.9: live rooms last a few hours; their players and answers are cleared once the room is a day old.
    const rooms = (await listAll<GameRoomRec>('game_rooms', 2)).filter(r => r.createdAt < dayAgo);
    const codes = new Set(rooms.map(r => r.id));
    const roomRows = async <T extends { id: string; code: string }>(table: string) => (await listAll<T>(table, 4)).filter(r => codes.has(r.code)).map(r => r.key);
    for (const [table, keys] of [['game_rooms', rooms.map(r => r.key)], ['room_players', await roomRows<RoomPlayerRec>('room_players')], ['room_answers', await roomRows<RoomAnswerRec>('room_answers')]] as const) {
      for (let i = 0; i < keys.length; i += 400) await db.delete(table, keys.slice(i, i + 400));
    }
    console.log(JSON.stringify({ event: 'housekeeping', rate: rate.length, leases: leases.length, rooms: rooms.length }));
  } catch (e) {
    console.error(JSON.stringify({ event: 'housekeeping_failed', kind: e instanceof Error ? e.name : 'unknown' }));
  }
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
