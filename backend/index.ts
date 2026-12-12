// Connection Matters backend on AppDeploy. Same routes and rules as the v0.5.0 Cloudflare Worker,
// with the AppDeploy router, database, secrets and AI in place of Hono, D1, Wrangler secrets and the Claude SDK.
import {
  ai,
  db,
  json,
  router,
  secrets,
  type RouterContext,
} from '@appdeploy/sdk';
import { z } from 'zod';
import { buildVCard, connectSchema, type ConnectData } from '../shared/connect';
import { checkText } from '../shared/moderation';
import { syncVisitor, type CrmConfig } from './crm';
import { GROUPS, suggestFor, type Match } from './logic';
import {
  cryptoApi as crypto,
  safeEqual,
  signQrToken,
  verifyQrToken,
} from './qr-token';

const CHURCH = {
  name: 'The WaterBrook Church',
  locality: 'Ikoyi',
  region: 'Lagos',
  country: 'Nigeria',
};

// The fictional demo service. It always exists, so the visitor card can be tried without setup.
const DEMO_EVENT: EventRec = {
  id: 'sun-2026-12-13-2nd',
  name: 'Sunday 13 December, 2nd service',
  startsAt: '2026-12-13T10:00:00.000Z',
  qrExpiresAt: '2027-01-31T23:59:59.000Z',
  createdAt: '2026-12-12T00:00:00.000Z',
};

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
  method: 'self' | 'verbal';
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
  source: 'qr_connect' | 'volunteer_scan';
  firstEventId: string;
  vcard: string;
  crmId: string | null;
  crmStatus: 'pending' | 'synced' | 'failed' | 'skipped';
  crmAttempts: number;
  crmError: string | null;
  consents: Consents;
  visits: string[];
  lastSeenAt: string;
  createdAt: string;
}

interface SuggestionRec {
  id: string;
  visitorId: string;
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

type Stored<T> = T & { key: string };

// ---------- Store helpers ----------
// Reads use bounded db.list pages (db.get is not available in AppDeploy's QA sandbox).
// Every record carries its own `id`; `key` is the database key used for updates.

async function listAll<T extends { id: string }>(
  table: string,
  maxPages = 4
): Promise<Stored<T>[]> {
  const out: Stored<T>[] = [];
  let nextToken: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const res = await db.list<T>(table, {
      limit: 500,
      nextToken,
      appdeploy_system_id: true,
    });
    for (const item of res.items) {
      const { __appdeploy_ddb_id: key, ...rest } = item as typeof item & {
        __appdeploy_ddb_id: string;
      };
      out.push({ ...(rest as unknown as T), key });
    }
    nextToken = res.nextToken;
    if (!nextToken) break;
  }
  return out;
}

async function insert<T extends { id: string }>(
  table: string,
  record: T
): Promise<void> {
  const [key] = await db.add(table, [
    record as unknown as Record<string, unknown>,
  ]);
  if (!key) throw new Error(`Could not save to ${table}`);
}

async function save<T extends { id: string }>(
  table: string,
  record: Stored<T>
): Promise<void> {
  const { key, ...rest } = record;
  const [ok] = await db.update(table, [
    { id: key, record: rest as unknown as Record<string, unknown> },
  ]);
  if (!ok) throw new Error(`Could not update ${table}`);
}

const now = () => new Date().toISOString();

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
  const pick = (
    rows: Stored<{ id: string; value: string; createdAt: string }>[]
  ) =>
    rows
      .filter(r => r.id === 'qr-key')
      .sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key)
      )[0];
  const existing = pick(
    await listAll<{ id: string; value: string; createdAt: string }>(
      'settings',
      1
    )
  );
  if (existing) return existing.value;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  await insert('settings', {
    id: 'qr-key',
    value: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''),
    createdAt: now(),
  });
  // If two requests raced, both now agree on the oldest key.
  return pick(
    await listAll<{ id: string; value: string; createdAt: string }>(
      'settings',
      1
    )
  ).value;
}

function header(ctx: RouterContext, name: string): string | undefined {
  const headers = (ctx.event?.headers ?? {}) as Record<
    string,
    string | undefined
  >;
  for (const [k, v] of Object.entries(headers))
    if (k.toLowerCase() === name) return v;
  return undefined;
}

function givenCode(ctx: RouterContext): string | undefined {
  const fromBody = (ctx.body as { access?: unknown } | null)?.access;
  if (typeof fromBody === 'string' && fromBody) return fromBody;
  const auth = header(ctx, 'authorization');
  return auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
}

async function isAdmin(ctx: RouterContext): Promise<boolean> {
  const expected = await readSecret('ADMIN_TOKEN');
  const given = givenCode(ctx);
  return Boolean(expected && given && safeEqual(given, expected));
}

async function requireAdmin(ctx: RouterContext) {
  if (!(await readSecret('ADMIN_TOKEN'))) {
    return json(
      {
        error:
          'The welcome desk is not set up yet. Ask the team lead to set the access code (ADMIN_TOKEN).',
      },
      503
    );
  }
  if (!(await isAdmin(ctx)))
    return json(
      {
        error:
          'That access code is not right. Check it with the welcome team lead.',
      },
      401
    );
}

function tooLarge(ctx: RouterContext) {
  if (JSON.stringify(ctx.body ?? {}).length > 8 * 1024)
    return json({ error: 'That request is too large.' }, 413);
}

async function crmConfig(): Promise<CrmConfig | null> {
  const baseUrl = await readSecret('CRM_BASE_URL');
  const apiKey = await readSecret('CRM_API_KEY');
  return baseUrl && apiKey ? { baseUrl, apiKey } : null;
}

// ---------- Domain helpers ----------

const QR_MESSAGES = {
  invalid:
    'This QR code is not valid. Please ask a welcome volunteer for help.',
  expired:
    'This QR code has expired. Please ask a welcome volunteer for the current one.',
} as const;

async function allEvents(): Promise<EventRec[]> {
  const stored = await listAll<EventRec>('events', 1);
  const byId = new Map<string, EventRec>([[DEMO_EVENT.id, DEMO_EVENT]]);
  for (const e of stored)
    byId.set(e.id, {
      id: e.id,
      name: e.name,
      startsAt: e.startsAt,
      qrExpiresAt: e.qrExpiresAt,
      createdAt: e.createdAt,
    });
  return [...byId.values()].sort((a, b) =>
    b.startsAt.localeCompare(a.startsAt)
  );
}

async function getEvent(id: string) {
  return (await allEvents()).find(e => e.id === id) ?? null;
}

function visitorVCard(
  v: Pick<
    VisitorRec,
    'firstName' | 'lastName' | 'phoneE164' | 'email' | 'area'
  >,
  note: string
): string {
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
        ? {
            ...v,
            crmStatus: 'synced',
            crmId: result.crmId,
            crmError: null,
            crmAttempts: v.crmAttempts + 1,
          }
        : {
            ...v,
            crmStatus: 'failed',
            crmError: result.error,
            crmAttempts: v.crmAttempts + 1,
          };
  await save('visitors', next);
  return next;
}

function suggestionJson(s: SuggestionRec) {
  return {
    id: s.id,
    source: s.source,
    model: s.model,
    matches: s.matches,
    messageDraft: s.messageDraft,
    volunteerNote: s.volunteerNote,
    sensitive: s.sensitive,
    warnings: s.warnings,
    status: s.status,
    finalGroupId: s.finalGroupId,
    finalMessage: s.finalMessage,
    decidedBy: s.decidedBy,
    decidedAt: s.decidedAt,
    createdAt: s.createdAt,
  };
}

function latestFor(all: SuggestionRec[], visitorId: string) {
  return (
    all
      .filter(s => s.visitorId === visitorId && s.status !== 'superseded')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
  );
}

/** A WhatsApp link the volunteer opens to send the approved message themselves. Only with contact consent. */
function whatsappUrl(v: VisitorRec, s: SuggestionRec | null): string | null {
  if (
    !s ||
    s.status !== 'approved' ||
    !s.finalMessage ||
    !v.consents.contact ||
    !v.phoneE164
  )
    return null;
  return `https://wa.me/${v.phoneE164.slice(1)}?text=${encodeURIComponent(s.finalMessage)}`;
}

function visitorDetail(v: VisitorRec, s: SuggestionRec | null) {
  return {
    visitor: {
      id: v.id,
      firstName: v.firstName,
      lastName: v.lastName,
      phone: v.phoneE164,
      email: v.email,
      area: v.area,
      lifeStage: v.lifeStage,
      hopingToFind: v.hopingToFind,
      createdAt: v.createdAt,
      consentContact: v.consents.contact,
    },
    suggestion: s ? suggestionJson(s) : null,
    whatsappUrl: whatsappUrl(v, s),
  };
}

const newEventSchema = z.object({
  name: z.string().trim().min(3).max(120),
  startsAt: z.iso.datetime({ offset: true }),
  qrExpiresAt: z.iso.datetime({ offset: true }),
});

const decisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    volunteer: z
      .string()
      .trim()
      .min(2, 'Add your name so the team knows who approved it.')
      .max(60),
    groupId: z.string().min(1),
    message: z.string().trim().min(10, 'The message is too short.').max(1000),
  }),
  z.object({
    decision: z.literal('reject'),
    volunteer: z
      .string()
      .trim()
      .min(2, 'Add your name so the team knows who rejected it.')
      .max(60),
  }),
]);

function withoutAccess(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const { access: _access, ...rest } = body as Record<string, unknown>;
  return rest;
}

/** Turns an unexpected failure into a plain message, and logs only the route, never visitor details. */
function safe(
  route: string,
  handler: (ctx: RouterContext) => Promise<ReturnType<typeof json>>
) {
  return async (ctx: RouterContext) => {
    try {
      return await handler(ctx);
    } catch (e) {
      console.error(
        JSON.stringify({
          event: 'request_failed',
          route,
          kind: e instanceof Error ? e.name : 'unknown',
        })
      );
      return json(
        { error: 'Something went wrong on our side. Please try again.' },
        503
      );
    }
  };
}

// ---------- Routes ----------

export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],

  'GET /api/demo-status': [
    safe('demo-status', async () => {
      await listAll('events', 1);
      return json({ message: 'The database is connected and ready.' });
    }),
  ],

  // The demo service's visitor link. It is the same link the printed QR stand shows in church,
  // so judges and testers can try the visitor card without the volunteer access code.
  'GET /api/demo/connect-link': [
    safe('demo-link', async () => {
      const token = await signQrToken(
        await qrKey(),
        DEMO_EVENT.id,
        new Date(DEMO_EVENT.qrExpiresAt)
      );
      return json({
        eventId: DEMO_EVENT.id,
        token,
        eventName: DEMO_EVENT.name,
      });
    }),
  ],

  'GET /api/events/:id': [
    safe('event', async ctx => {
      const id = ctx.params.id;
      const check = await verifyQrToken(await qrKey(), id, ctx.query.t ?? '');
      if (check !== 'valid')
        return json({ error: QR_MESSAGES[check], code: check }, 403);
      const event = await getEvent(id);
      if (!event)
        return json({ error: QR_MESSAGES.invalid, code: 'invalid' }, 403);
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
        return json(
          { error: 'Please check the highlighted fields.', fields },
          400
        );
      }
      const data: ConnectData = parsed.data;
      const byVolunteer = data.source === 'volunteer_scan';

      if (byVolunteer) {
        const denied = await requireAdmin(ctx);
        if (denied) return denied;
      } else {
        const check = await verifyQrToken(
          await qrKey(),
          data.eventId,
          data.token ?? ''
        );
        if (check !== 'valid')
          return json({ error: QR_MESSAGES[check], code: check }, 403);
      }

      const event = await getEvent(data.eventId);
      if (!event) return json({ error: 'That event was not found.' }, 404);

      const at = now();
      const consents: Consents = {
        store: data.consents.store,
        contact: data.consents.contact,
        push: data.consents.push,
        method: byVolunteer ? 'verbal' : 'self',
        recordedAt: at,
      };
      const visitors = await listAll<VisitorRec>('visitors');
      const existing = visitors.find(
        v =>
          (data.phoneE164 && v.phoneE164 === data.phoneE164) ||
          (data.email && v.email === data.email)
      );

      let record: Stored<VisitorRec>;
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
          consents,
          visits: existing.visits.includes(event.id)
            ? existing.visits
            : [...existing.visits, event.id],
          lastSeenAt: at,
          crmStatus: 'pending',
        };
        const firstNote =
          /NOTE:(.*)\r\n/
            .exec(existing.vcard)?.[1]
            ?.replace(/\\([\\,;])/g, '$1') ?? '';
        merged.vcard = visitorVCard(merged, firstNote);
        await save('visitors', merged);
        record = merged;
      } else {
        const sourceLabel = byVolunteer ? 'volunteer scan' : 'QR connect card';
        const base: VisitorRec = {
          id: crypto.randomUUID(),
          firstName: data.firstName,
          lastName: data.lastName ?? null,
          phoneE164: data.phoneE164,
          email: data.email ?? null,
          area: data.area ?? null,
          lifeStage: data.lifeStage ?? null,
          hopingToFind: data.hopingToFind ?? null,
          source: data.source,
          firstEventId: event.id,
          vcard: '',
          crmId: null,
          crmStatus: 'pending',
          crmAttempts: 0,
          crmError: null,
          consents,
          visits: [event.id],
          lastSeenAt: at,
          createdAt: at,
        };
        base.vcard = visitorVCard(
          base,
          `First visit ${event.startsAt.slice(0, 10)} (${event.name}). Source: ${sourceLabel}.`
        );
        await insert('visitors', base);
        const saved = (await listAll<VisitorRec>('visitors')).find(
          v => v.id === base.id
        );
        record = saved ?? { ...base, key: '' };
      }

      if (record.key) {
        try {
          await runCrmSync(record);
        } catch {
          // The visitor is saved; the desk shows the CRM state and offers a retry.
        }
      }

      // The public answer is the same for new and returning visitors, so a phone number cannot be used
      // to find out whether someone attends. Volunteers see whether the record was created or merged.
      if (byVolunteer)
        return json(
          { status: existing ? 'merged' : 'created', visitorId: record.id },
          existing ? 200 : 201
        );
      return json({ status: 'received', firstName: data.firstName }, 201);
    }),
  ],

  // ---------- Volunteers ----------

  'POST /api/admin/check': [requireAdmin, async () => json({ ok: true })],

  'POST /api/admin/events/list': [
    requireAdmin,
    safe('events-list', async () =>
      json({ events: (await allEvents()).slice(0, 50) })
    ),
  ],

  'POST /api/admin/events': [
    requireAdmin,
    safe('events-create', async ctx => {
      const parsed = newEventSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success)
        return json(
          { error: 'Give a name, start time and QR expiry as ISO dates.' },
          400
        );
      const { name, startsAt, qrExpiresAt } = parsed.data;
      if (new Date(qrExpiresAt) <= new Date(startsAt))
        return json(
          { error: 'The QR code must expire after the event starts.' },
          400
        );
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
      if (expiresAt.getTime() <= Date.now())
        return json({ error: "This event's QR code has expired." }, 410);
      const token = await signQrToken(await qrKey(), event.id, expiresAt);
      // The browser turns this into the full link, because only it knows the address the app is served from.
      return json({
        eventId: event.id,
        token,
        eventName: event.name,
        expiresAt: event.qrExpiresAt,
      });
    }),
  ],

  'POST /api/admin/visitors/list': [
    requireAdmin,
    safe('visitors-list', async () => {
      const [visitors, suggestions] = await Promise.all([
        listAll<VisitorRec>('visitors'),
        listAll<SuggestionRec>('suggestions'),
      ]);
      const rows = visitors
        .sort((a, b) =>
          (b.lastSeenAt ?? b.createdAt).localeCompare(
            a.lastSeenAt ?? a.createdAt
          )
        )
        .slice(0, 100)
        .map(v => ({
          id: v.id,
          firstName: v.firstName,
          lastName: v.lastName,
          phone: v.phoneE164,
          email: v.email,
          area: v.area,
          lifeStage: v.lifeStage,
          source: v.source,
          crmStatus: v.crmStatus,
          crmError: v.crmError,
          createdAt: v.createdAt,
          lastSeenAt: v.lastSeenAt,
          visits: v.visits.length,
          consentContact: v.consents.contact ? 1 : 0,
          suggestionStatus: latestFor(suggestions, v.id)?.status ?? null,
        }));
      return json({ visitors: rows });
    }),
  ],

  'POST /api/admin/groups': [
    requireAdmin,
    async () =>
      json({
        groups: GROUPS.map(g => ({
          id: g.id,
          name: g.name,
          kind: g.kind,
          area: g.area,
          meets: g.meets,
          description: g.description,
        })),
      }),
  ],

  'POST /api/admin/visitor/:id': [
    requireAdmin,
    safe('visitor', async ctx => {
      const v = (await listAll<VisitorRec>('visitors')).find(
        x => x.id === ctx.params.id
      );
      if (!v) return json({ error: 'Visitor not found.' }, 404);
      return json(
        visitorDetail(
          v,
          latestFor(await listAll<SuggestionRec>('suggestions'), v.id)
        )
      );
    }),
  ],

  'POST /api/admin/visitor/:id/suggest': [
    requireAdmin,
    safe('suggest', async ctx => {
      const v = (await listAll<VisitorRec>('visitors')).find(
        x => x.id === ctx.params.id
      );
      if (!v) return json({ error: 'Visitor not found.' }, 404);
      const all = await listAll<SuggestionRec>('suggestions');
      if (latestFor(all, v.id)?.status === 'approved')
        return json(
          { error: 'A suggestion for this visitor is already approved.' },
          409
        );

      const s = await suggestFor(
        {
          firstName: v.firstName,
          area: v.area,
          lifeStage: v.lifeStage,
          hopingToFind: v.hopingToFind,
        },
        GROUPS,
        CHURCH.name,
        async (system, prompt) => {
          // Only the first name, area, life stage and redacted note are in the prompt. Never a phone, email or surname.
          const res = await ai.generate({
            system,
            prompt,
            maxTokens: 2000,
            thinkingMode: 'NONE',
            temperature: 0.4,
          });
          return res.text;
        }
      );

      for (const old of all.filter(
        x => x.visitorId === v.id && x.status === 'proposed'
      )) {
        await save('suggestions', { ...old, status: 'superseded' as const });
      }
      const rec: SuggestionRec = {
        id: crypto.randomUUID(),
        visitorId: v.id,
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
      return json({ suggestion: suggestionJson(rec) }, 201);
    }),
  ],

  'POST /api/admin/suggestions/:id/decision': [
    requireAdmin,
    safe('decision', async ctx => {
      const parsed = decisionSchema.safeParse(withoutAccess(ctx.body));
      if (!parsed.success)
        return json(
          {
            error:
              parsed.error.issues[0]?.message ??
              'Approve or reject, with your name.',
          },
          400
        );
      const row = (await listAll<SuggestionRec>('suggestions')).find(
        s => s.id === ctx.params.id
      );
      if (!row) return json({ error: 'Suggestion not found.' }, 404);
      if (row.status !== 'proposed')
        return json(
          { error: `This suggestion is already ${row.status}.` },
          409
        );

      const d = parsed.data;
      let updated: Stored<SuggestionRec>;
      if (d.decision === 'approve') {
        if (checkText(d.message))
          return json(
            {
              error:
                'The message contains wording the filter blocks. Please reword it before approving.',
            },
            400
          );
        if (!GROUPS.some(g => g.id === d.groupId))
          return json({ error: 'That group does not exist.' }, 400);
        updated = {
          ...row,
          status: 'approved',
          finalGroupId: d.groupId,
          finalMessage: d.message,
          decidedBy: d.volunteer,
          decidedAt: now(),
        };
      } else {
        updated = {
          ...row,
          status: 'rejected',
          decidedBy: d.volunteer,
          decidedAt: now(),
        };
      }
      await save('suggestions', updated);
      const v = (await listAll<VisitorRec>('visitors')).find(
        x => x.id === row.visitorId
      );
      return json({
        suggestion: suggestionJson(updated),
        whatsappUrl: v ? whatsappUrl(v, updated) : null,
      });
    }),
  ],

  'POST /api/admin/crm-sync/:id': [
    requireAdmin,
    safe('crm-sync', async ctx => {
      const v = (await listAll<VisitorRec>('visitors')).find(
        x => x.id === ctx.params.id
      );
      if (!v) return json({ error: 'Visitor not found.' }, 404);
      return json({ status: (await runCrmSync(v)).crmStatus });
    }),
  ],
});
