
# build — Connection Matters

**TWB AI Hackathon 2026 · Challenge 02 · "From first visit to real belonging"**

The WaterBrook Church, Ikoyi · 11–13 December 2026 · Prepared 12 December 2026 (Saturday; demo day is Sunday 13 December)

This file and `build.pdf` are generated from one source list, so the 100 repositories, their numbering and their descriptions are identical in both. Every repository link was checked as reachable on GitHub, and every npm and PyPI install name was checked against the live registries, on 12 December 2026.

## 1. Scope in one page

**Challenge question.** How might we make sure no one who walks through our doors stays a stranger, and that every member is known, connected and cared for as the church grows?

**Who it is for.** First-time visitors like Chidi (new to Lagos, filled in a welcome card, nobody called), and the welcome volunteers who carry follow-up today.

**The problem.** As the church grows, welcome cards pile up, follow-up rests on one busy volunteer, and nobody can tell who has slipped away.

**What must be shown on Sunday (from the brief).**

1. Register a sample visitor. *Here: by scanning a QR code and sharing a vCard.*
2. Suggest a group, with reasons.
3. Draft a welcome message.
4. Assign a follow-up.
5. Show who needs attention this week.

**Guardrails (from the brief), and how this plan meets them.**

| Guardrail | How the build meets it |
|---|---|
| Every recommendation and message is reviewed by a person before it is sent | AI output is stored as `proposed`. Only a signed-in volunteer can move it to `approved`, and only `approved` items are sent, pushed or synced as messages. |
| Show three sample visitors and explain each match | Matches are returned as structured JSON with `reasons[]`, tested by a promptfoo suite built on three fixed sample visitors. |
| Pastoral conversations and sensitive care notes stay human and private | Care notes never go to the LLM, the CRM or a push payload. Free text passes through PII redaction first. Lock-screen push text stays generic. |
| Fictional or consented data only | Demo data comes from Faker (`en_NG`, `yo_NG`). Real sign-ups require explicit consent checkboxes, stored with a timestamp. |
| Be honest about what is real and what is simulated | Section 8 lists both. |

**Judging weights, and where this build scores.**

| Criterion | Points | Where it shows up |
|---|---|---|
| Practical relevance and impact on real people | 25 | QR check-in takes 30 seconds instead of a paper card; nobody gets lost between Sunday and Monday |
| Innovation and meaningful use of AI | 20 | Understands the visitor's own words, matches with reasons, drafts warm messages, spots people going quiet |
| How well the prototype works | 20 | One deployed PWA with a real D1 database, real web push and a real CRM sync |
| User experience and design | 15 | Installable PWA, offline-tolerant form, accessible components |
| Feasibility and room to grow | 10 | Same stack as the starter; open-source CRM; clear next steps |
| Responsible AI, privacy and security | 5 | Consent, redaction, human approval, secrets scanning |
| Presentation and demo | 5 | Scripted Playwright journey on 500 fictional members |

## 2. How this aligns with the full-stack starter

The supplied starter (`fullstack-web-app` v0.1.0) is React 19 + Vite + Hono on one Cloudflare Worker with a D1 database, same-origin `/api`, ordered SQL migrations, Workers Vitest tests and an approval-gated production deploy. **Nothing in this plan replaces that stack.** Every Core repository either is already in the starter or plugs into it.

The starter's `AGENTS.md` defines a five-stage Agentic SDLC. Each stage maps to repositories in this list:

| Agentic SDLC stage (AGENTS.md) | What happens for Connection Matters | Repositories used |
|---|---|---|
| 1. Begin with the problem | Name the user (first-time visitor, welcome volunteer) and the outcome (contact within 48 h, placed in a group within 30 days). Update `docs/product-specification.md`. | github/spec-kit |
| 2. Understand and define requirements | Write the journeys, data, consent rules and acceptance checks. Define Zod schemas and promptfoo cases before any code. | colinhacks/zod, promptfoo/promptfoo, github/spec-kit |
| 3. Implement incrementally | Small migrations (`0003_…sql` onward), one route at a time, same origin, secrets outside git. | honojs/hono, drizzle-team/drizzle-orm, vite-pwa/vite-plugin-pwa, block65/webcrypto-web-push, vercel/ai, OpenHands or Aider |
| 4. Learn and validate | Run migrations, Vitest, Playwright journey, axe, Lighthouse, promptfoo, Semgrep, Gitleaks. Record results in `docs/test-results.md`. | vitest, playwright, axe-core, lighthouse, promptfoo, semgrep, gitleaks, msw |
| 5. Deliver and demonstrate | Deploy only after approval. Demo on Faker data. State what is real and what is simulated. | cloudflare/workers-sdk, faker-js/faker, nektos/act |

The updated starter (`connection-fullstack-web-app-v0.2.0-plan.zip`) carries these changes in its `docs/` folder, alongside this file and the PDF.

## 3. Reference architecture

```text
 Visitor's phone (camera)                    Welcome volunteer's phone (installed PWA)
        |  scans event QR                              |  /queue  /attention  /scan
        v                                              v
 +-------------------------------------------------------------------------+
 |  PWA  (React + Vite + vite-plugin-pwa + Workbox service worker)         |
 |  /connect form -> IndexedDB outbox (idb) -> BackgroundSync retry        |
 |  push + notificationclick handlers in the service worker                 |
 +-----------------------------------+-------------------------------------+
                                     | same-origin /api/*
                                     v
 +-------------------------------------------------------------------------+
 |  Cloudflare Worker (Hono)                                               |
 |  POST /api/connect      validate (Zod) -> consent -> dedupe (Fuse)      |
 |                         -> build vCard -> D1 -> queue CRM sync          |
 |  POST /api/push/*       store/delete subscription (D1)                  |
 |  AI routes              redact -> LLM (AI SDK) -> Zod-checked JSON      |
 |                         -> status "proposed" (never auto-sent)          |
 |  Cron (weekly)          "needs attention" query -> push to volunteers   |
 +------+-------------------------+------------------------+----------------+
        |                         |                        |
        v                         v                        v
   Cloudflare D1           Open-source CRM            Web Push services
   visitors, consents,     Twenty (REST, upsert       (browser vendors),
   matches, messages,      Person) or ChurchCRM;      VAPID-signed with
   follow_ups, push_subs   optional n8n in between    webcrypto-web-push
```

## 4. Feature: scan a QR code, share a vCard, land in the CRM

### 4.1 Two flows

**Flow A, the main one: the visitor scans.** The visitor needs no app and no account.

1. **The church shows a QR.** The admin screen (`/admin/events`) renders a QR with `qrcode.react` for the projector, seat cards or the welcome desk. It encodes `https://<app>/connect?e=<eventId>&t=<token>`, where `t` is an HMAC the Worker signs over the event ID and an expiry date. Stale or forged codes are rejected.
2. **The visitor scans it with the phone's own camera.** The PWA opens at `/connect` in the browser.
3. **The visitor shares their contact.** Two ways in:
   - **"Use my contact"**: the Contact Picker API (`navigator.contacts.select(['name','email','tel'])`) fills the form from the visitor's own contact card. It works in Chrome on Android. Elsewhere the button is hidden.
   - **The short form**: first name, last name, phone or WhatsApp, email (optional), area of Lagos, life stage, and one open question: *"What are you hoping to find here?"* The AI reads this answer.
   Separate, unticked consent boxes: *keep my details*, *contact me this week*, *send me notifications*.
4. **Submit.** The browser saves the card to the IndexedDB outbox first, then sends `POST /api/connect`. If the venue signal drops, Workbox BackgroundSync resends it later.
5. **The Worker does the work.** It validates with Zod, checks the token, rate-limits by IP, normalises the phone to E.164 (`+234…`), checks for duplicates (Fuse.js over name, phone and email), builds a **vCard 3.0**, and writes `visitors` and `consents` rows to D1.
6. **The visitor gets something back.** A thank-you screen with the church's own vCard (`GET /api/vcard/church.vcf`), so the church is saved in their phone; an *Add to Home Screen* prompt; and a *Turn on notifications* button.
7. **CRM sync.** The Worker queues the sync (`ctx.waitUntil` for the demo, Cloudflare Queues later). It **upserts** a Person in Twenty through its REST API, using an API key held as a Worker secret, matching on email or phone. It stores the returned `crm_id` and sync status in D1. Failures retry with backoff and show on the volunteer board. To route to several systems (Twenty, ChurchCRM, Google Sheets) without code, point the Worker at an n8n or Activepieces webhook instead.
8. **AI and people take over.** The AI proposes a group with reasons and drafts a welcome message. The assigned volunteer gets a push: *"New visitor at 2nd service. Draft ready for review."*

**Flow B, the fallback: a volunteer scans the visitor.** Some visitors already have a QR for their own contact (a phone's share-contact QR or a business card). A volunteer opens `/scan` (html5-qrcode, with zxing-wasm for dense codes), reads `BEGIN:VCARD…` or `MECARD:…`, parses it on the device, shows a preview, ticks *consent given verbally*, and submits to the same `POST /api/connect` with `source=volunteer_scan`.

> **Honest limit.** No web API lets a page silently read the visitor's own contact card. The Contact Picker needs a tap and is Android-only, so the short form is always there as the reliable path.

### 4.2 Sample vCard (built by the Worker; fictional data)

```text
BEGIN:VCARD
VERSION:3.0
N:Okafor;Chidi;;;
FN:Chidi Okafor
TEL;TYPE=CELL:+2348030000000
EMAIL;TYPE=INTERNET:chidi.okafor@example.com
ADR;TYPE=HOME:;;;Lekki;Lagos;;Nigeria
NOTE:First visit 2026-12-13 (2nd service). Source: QR connect card.
CATEGORIES:first-timer,young-professional
REV:2026-12-13T10:42:00Z
END:VCARD
```

### 4.3 Field mapping to the CRM (Twenty Person)

| Connect form / vCard | Twenty Person field | Notes |
|---|---|---|
| First name, last name (`N`) | `name.firstName`, `name.lastName` | |
| Phone (`TEL`) | `phones.primaryPhoneNumber` + country code | Normalised to E.164 |
| Email (`EMAIL`) | `emails.primaryEmail` | Upsert key with phone |
| Area (`ADR` locality) | `city` | Area only, never a street address |
| Life stage, interests | custom fields `lifeStage`, `interests` | Create in Twenty: Settings > Data model |
| First visit, service, source | custom fields `firstVisitAt`, `firstService`, `source` | `source` = `qr_connect` or `volunteer_scan` |
| Consent flags and timestamp | custom fields `consentContact`, `consentPush`, `consentAt` | The D1 `consents` table stays the system of record |
| "What are you hoping to find?" | **not synced** | Kept in D1 for matching; redacted before the LLM |
| Care or prayer notes | **never synced** | Stay human and private (guardrail) |

Field names follow Twenty's standard Person object. Confirm them in your instance's API playground (Settings > APIs & Webhooks) before the demo. If you choose ChurchCRM instead, the same table maps onto Person and Family records.

### 4.4 API surface (added to the starter's Hono Worker)

| Method and route | Who | Purpose |
|---|---|---|
| `POST /api/connect` | public, signed token | Create or merge a visitor from the form or a scanned vCard |
| `GET /api/vcard/church.vcf` | public | The church's contact card |
| `POST /api/push/subscribe`, `DELETE /api/push/subscribe` | visitor or volunteer | Save or remove a push subscription |
| `GET /api/admin/events/:id/qr` | admin | Issue a signed QR URL for an event |
| `POST /api/visitors/:id/suggest` | volunteer | AI proposes a group and a draft (status `proposed`) |
| `POST /api/matches/:id/decision`, `POST /api/messages/:id/decision` | volunteer | Approve, edit or reject. This is the only path to "send". |
| `POST /api/follow-ups` | volunteer | Assign a follow-up with a due date |
| `GET /api/attention?week=current` | volunteer | Who needs attention this week |
| `POST /api/crm/sync/:visitorId` | volunteer | Retry a failed CRM sync |
| `POST /api/webhooks/crm` | CRM, HMAC-verified | Changes coming back from the CRM |

### 4.5 Draft D1 schema

A starting point for the next migration (`migrations/0003_connection.sql`). It is in `docs/proposed-schema.sql` in the updated starter and has **not** been added to `migrations/` yet, so the starter still runs as it did.

```sql
-- Draft only: copy into migrations/0003_connection.sql once reviewed.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  qr_expires_at TEXT NOT NULL
);

CREATE TABLE visitors (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT,
  phone_e164 TEXT,
  email TEXT,
  area TEXT,
  life_stage TEXT,
  hoping_to_find TEXT,
  source TEXT NOT NULL CHECK (source IN ('qr_connect', 'volunteer_scan', 'manual')),
  first_event_id TEXT REFERENCES events(id),
  vcard TEXT NOT NULL,
  crm_id TEXT,
  crm_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (crm_sync_status IN ('pending', 'synced', 'failed', 'skipped')),
  crm_sync_attempts INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX visitors_phone ON visitors(phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE UNIQUE INDEX visitors_email ON visitors(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE consents (
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('store', 'contact', 'push')),
  granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (visitor_id, kind)
);

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  area TEXT,
  life_stage TEXT,
  meets TEXT
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES groups(id),
  reasons_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected')),
  decided_by TEXT,
  decided_at TEXT
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email', 'push')),
  ai_draft TEXT NOT NULL,
  final_text TEXT,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected', 'sent')),
  decided_by TEXT,
  sent_at TEXT
);

CREATE TABLE follow_ups (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  assignee TEXT NOT NULL,
  due_at TEXT NOT NULL,
  done_at TEXT
);

CREATE TABLE attendance (
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES events(id),
  PRIMARY KEY (visitor_id, event_id)
);

CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('visitor', 'volunteer')),
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
```

## 5. Feature: push notifications in the PWA

1. **Keys.** Run `npx web-push generate-vapid-keys`. The public key goes in `VITE_VAPID_PUBLIC_KEY`; the private key goes in `wrangler secret put VAPID_PRIVATE_KEY` and never into git (Gitleaks checks).
2. **Service worker.** Use vite-plugin-pwa with `strategies: 'injectManifest'` and a custom `src/sw.ts` that precaches the shell (Workbox), handles `push` (show the notification) and `notificationclick` (open `/queue/:id` or `/connect/thanks`).
3. **Subscribe from a tap.** Ask only after a user gesture, on the thank-you screen or in volunteer settings. Call `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` and `POST` the result to `/api/push/subscribe`, which stores it in `push_subscriptions` against a visitor or volunteer ID.
4. **Send from the Worker.** `@block65/webcrypto-web-push` signs and encrypts with WebCrypto, which works on Workers. Delete a subscription when the push service answers 404 or 410.
5. **When pushes go out.**
   - Volunteer: *new visitor assigned*, *draft ready for review*, *follow-up due today*.
   - Volunteer lead, Monday 08:00 Lagos time (a Cron Trigger, `0 7 * * 1` in UTC): *"5 people need attention this week."*
   - Visitor, only with push consent and only after a volunteer approves: *coffee-chat reminder*, *your group meets Thursday*.
6. **Privacy.** Lock screens are public. Payloads carry a generic title and an ID; the app loads details only after the phone is unlocked and the user is signed in. Care or prayer content never goes in a push.
7. **Platform facts.** Web push works in Chrome, Edge and Firefox, including on Android. On iPhone and iPad it works only on iOS/iPadOS 16.4 or later **and** only once the PWA has been added to the Home Screen, so show an install hint to iOS users before the notification button.

## 6. Feature: the PWA itself

- **Manifest:** name, short name, theme colour, `display: standalone`, `start_url: /`, and icons from pwa-asset-generator, including maskable and Apple touch icons.
- **Offline:** precache the app shell. Use network-first for `/api/attention`. Send `/api/connect` through an IndexedDB outbox with BackgroundSync. The starter's `Cache-Control: no-store` on API responses stays.
- **Updates:** use the plugin's prompt-to-reload flow so volunteers are never stuck on an old build.
- **Install:** a custom *Install app* button on Android (`beforeinstallprompt`) and a short visual guide on iOS (Share > Add to Home Screen).
- **Accessibility:** keep the starter's skip link and keyboard navigation. Use shadcn/Radix components and run axe in Playwright.

## 7. Sunday cut: what to install today

Saturday is the build day. These **21 Core** repositories are enough for the full Sunday journey: `honojs/hono`, `facebook/react`, `vitejs/vite`, `cloudflare/workers-sdk`, `vitest-dev/vitest`, `microsoft/TypeScript`, `colinhacks/zod`, `honojs/middleware`, `vite-pwa/vite-plugin-pwa`, `GoogleChrome/workbox`, `jakearchibald/idb`, `block65/webcrypto-web-push`, `web-push-libs/web-push`, `zpao/qrcode.react`, `twentyhq/twenty`, `vercel/ai`, `promptfoo/promptfoo`, `krisk/Fuse`, `faker-js/faker`, `microsoft/playwright`, `gitleaks/gitleaks`.

```bash
npm i zod @hono/zod-validator idb workbox-window qrcode.react vcards-js fuse.js ai @block65/webcrypto-web-push
```

```bash
npm i -D vite-plugin-pwa web-push @faker-js/faker @playwright/test
```

```bash
npx promptfoo@latest init
```

Twenty runs separately, with Docker Compose following its self-hosting docs. If no server is available on the day, put an `msw` mock of the Twenty API behind the same function and **say so in the demo**.

Then add from the **Add** tier as time allows. **Option** entries are alternatives (a different CRM, automation tool or vector store) or post-hackathon growth.

## 8. Real versus simulated (fill in before presenting)

| Part | Plan for Sunday |
|---|---|
| QR scan, connect form, D1 storage, vCard | Real |
| Push notifications | Real on Android and desktop; iOS only if installed to the Home Screen |
| CRM sync | Real if a Twenty instance is running; otherwise an msw mock, disclosed |
| AI matching and drafts | Real model call, human-approved; three fixed sample visitors in the promptfoo suite |
| 500 members and attendance history | Simulated with Faker (`en_NG`, `yo_NG`) |
| Volunteer interview | Real if it happened; record the one thing you changed |

## 9. The 100 repositories

**Tier key.** **Core**: install for the Sunday demo. **Add**: recommended next. **Option**: an alternative or a post-hackathon extension.

Licences differ. Most are OSI open source (MIT, Apache-2.0, AGPL-3.0 and others). Exceptions are flagged in their rows: n8n is fair-code and Rock RMS has its own community licence. Read each licence before production use.

### A. Core stack (already in the full-stack starter, or a direct extension of it)

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 1 | [honojs/hono](https://github.com/honojs/hono) | Core | Small, fast web framework built on Web Standards. Runs on Cloudflare Workers. | Already the starter's API layer. Hosts /api/connect, push subscription, CRM sync and AI endpoints on the same origin as the PWA. | in starter (`npm i hono`) |
| 2 | [facebook/react](https://github.com/facebook/react) | Core | UI library for building interfaces from components. | The starter's front end. Renders the connect card, the volunteer review queue and the 'needs attention this week' board. | in starter |
| 3 | [vitejs/vite](https://github.com/vitejs/vite) | Core | Front-end build tool and dev server. | The starter's bundler. vite-plugin-pwa hooks into it to emit the web manifest and service worker. | in starter |
| 4 | [cloudflare/workers-sdk](https://github.com/cloudflare/workers-sdk) | Core | Wrangler CLI, local Workers runtime, D1 migrations, secrets and deploys. | Deploys Worker plus assets, runs the D1 migrations for visitors, consents and push subscriptions, schedules the weekly Cron Trigger and stores VAPID, CRM and AI keys as secrets. | in starter (`wrangler`) |
| 5 | [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | Core | Vite-native test runner. | The starter already runs Workers Vitest tests against isolated D1. Extend them to /api/connect validation, the vCard builder and the CRM field mapping. | in starter |
| 6 | [microsoft/TypeScript](https://github.com/microsoft/TypeScript) | Core | Typed superset of JavaScript. | Shared types (Visitor, Match, FollowUp, PushSubscription) between the PWA and the Worker. | in starter |
| 7 | [colinhacks/zod](https://github.com/colinhacks/zod) | Core | TypeScript-first schema validation. | One schema validates the connect form in the browser and again in the Worker. Also validates the AI's structured output (group match and reasons) before anyone sees it. | `npm i zod` |
| 8 | [honojs/middleware](https://github.com/honojs/middleware) | Core | Official third-party middleware for Hono, including the Zod validator. | Server-side validation of every write route, which the starter's acceptance criteria ask for. | `npm i @hono/zod-validator` |
| 9 | [drizzle-team/drizzle-orm](https://github.com/drizzle-team/drizzle-orm) | Add | TypeScript ORM with Cloudflare D1 support; drizzle-kit generates SQL migrations. | Typed queries for visitors, groups and follow-ups. drizzle-kit writes ordered SQL files, which keeps the starter's 'schema changes as ordered SQL migrations' rule. | `npm i drizzle-orm` and `npm i -D drizzle-kit` |
| 10 | [TanStack/query](https://github.com/TanStack/query) | Add | Server-state fetching, caching and retries for React. | Keeps volunteer dashboards fresh and retries failed calls on weak church Wi-Fi. | `npm i @tanstack/react-query` |
| 11 | [TanStack/router](https://github.com/TanStack/router) | Add | Type-safe client-side router. | Routes /connect, /scan, /queue, /attention and /admin/events. The Worker's SPA fallback already serves these paths. | `npm i @tanstack/react-router` |

### B. Progressive Web App and offline

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 12 | [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | Core | Zero-config PWA for Vite: manifest, service worker, update prompt. | Turns the starter into an installable PWA. Use the injectManifest strategy so your own service worker can handle push and notificationclick. | `npm i -D vite-plugin-pwa` |
| 13 | [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) | Core | Service-worker libraries: precaching, runtime caching, background sync. | Offline app shell for the venue. A BackgroundSync queue replays connect-card submissions when the signal returns (Chromium only; retry on next open elsewhere). | `npm i workbox-window` (the rest comes with vite-plugin-pwa) |
| 14 | [jakearchibald/idb](https://github.com/jakearchibald/idb) | Core | Tiny promise wrapper around IndexedDB. | Stores pending connect cards and the volunteer's draft queue on the device until they reach the Worker. | `npm i idb` |
| 15 | [dexie/Dexie.js](https://github.com/dexie/Dexie.js) | Option | Fuller IndexedDB wrapper with live queries. | Use instead of idb if volunteers need offline search across the 500-member demo set. | `npm i dexie` |
| 16 | [pwa-builder/PWABuilder](https://github.com/pwa-builder/PWABuilder) | Option | Audits a PWA and packages it for Google Play, Microsoft Store and iOS. | After the hackathon, ship the same PWA to the Play Store as a Trusted Web Activity. Use the pwabuilder.com web tool; the npm CLI has not been updated since 2024. | web tool at pwabuilder.com |
| 17 | [elegantapp/pwa-asset-generator](https://github.com/elegantapp/pwa-asset-generator) | Add | Generates manifest icons and iOS splash screens from one logo. | Produces the icons and splash images for 'Add to Home Screen', which iOS needs before it allows web push. | `npx pwa-asset-generator logo.svg public/icons` |

### C. Push notifications

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 18 | [block65/webcrypto-web-push](https://github.com/block65/webcrypto-web-push) | Core | Web Push (VAPID signing and payload encryption) using only WebCrypto. | Sends push messages from the Cloudflare Worker, where Node-specific crypto libraries may not run. | `npm i @block65/webcrypto-web-push` |
| 19 | [web-push-libs/web-push](https://github.com/web-push-libs/web-push) | Core | Reference Node.js Web Push library and CLI. | Generates the VAPID key pair (`npx web-push generate-vapid-keys`) and sends test pushes from a laptop. | `npm i -D web-push` |
| 20 | [novuhq/novu](https://github.com/novuhq/novu) | Option | Notification infrastructure: workflows, in-app inbox, email, SMS, push, digests. | For when notifications go beyond web push: SMS or WhatsApp providers, a volunteer inbox, digests. | self-host with Docker; SDK `npm i @novu/api` |
| 21 | [binwiederhier/ntfy](https://github.com/binwiederhier/ntfy) | Option | Simple HTTP pub/sub push notifications to phone or desktop. | Zero-setup alerts to the welcome-team lead ('3 new first-timers at 2nd service') during the demo. | `docker run -p 80:80 binwiederhier/ntfy serve` |
| 22 | [firebase/firebase-js-sdk](https://github.com/firebase/firebase-js-sdk) | Option | Firebase JavaScript SDK, including Cloud Messaging. | Fallback channel if the PWA is later wrapped as a native app. The SDK is open source but FCM is a Google service, so disclose it. | `npm i firebase` |

### D. QR code and vCard

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 23 | [zpao/qrcode.react](https://github.com/zpao/qrcode.react) | Core | React component that renders QR codes as SVG or canvas. | The admin screen renders the signed event QR for print, slides or the projector. | `npm i qrcode.react` |
| 24 | [soldair/node-qrcode](https://github.com/soldair/node-qrcode) | Add | QR generator for Node and browser: PNG, SVG, data URL, terminal. | Batch-generates printable QR files for flyers, seat cards and banners, server-side if needed. | `npm i qrcode` |
| 25 | [kozakdenys/qr-code-styling](https://github.com/kozakdenys/qr-code-styling) | Option | Styled QR codes with logo, colours and dot shapes. | Branded TWB QR for banners. Keep error-correction level H when you add a logo. | `npm i qr-code-styling` |
| 26 | [mebjas/html5-qrcode](https://github.com/mebjas/html5-qrcode) | Add | Camera QR and barcode scanner for the browser. | The /scan page where a volunteer reads a visitor's own vCard QR (flow B). | `npm i html5-qrcode` |
| 27 | [yudielcurbelo/react-qr-scanner](https://github.com/yudielcurbelo/react-qr-scanner) | Option | React scanner component using the native BarcodeDetector with a fallback. | React-friendly alternative to html5-qrcode for /scan. | `npm i @yudiel/react-qr-scanner` |
| 28 | [zxing-js/library](https://github.com/zxing-js/library) | Option | TypeScript port of the ZXing barcode library. | Decodes a QR from an uploaded photo, such as a business card. | `npm i @zxing/library` |
| 29 | [Sec-ant/zxing-wasm](https://github.com/Sec-ant/zxing-wasm) | Option | ZXing-C++ compiled to WebAssembly; reads and writes codes. | Faster, more robust decoding of dense vCard QRs in poor light. | `npm i zxing-wasm` |
| 30 | [enesser/vCards-js](https://github.com/enesser/vCards-js) | Add | Builds vCard (.vcf) strings. | Builds the visitor's vCard that goes to the CRM and the church's vCard the visitor saves to their phone. vCard 3.0 is also short enough to hand-roll if the library gives trouble on Workers. | `npm i vcards-js` |

### E. Open-source CRM (where visitor records land)

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 31 | [twentyhq/twenty](https://github.com/twentyhq/twenty) | Core | Modern open-source CRM with custom objects, REST and GraphQL APIs, webhooks and workflows. | Recommended target CRM. The Worker upserts each consented visitor as a Person with source, first-visit date and consent flags; Twenty webhooks send changes back. | self-host with Docker Compose (see repo docs) |
| 32 | [ChurchCRM/CRM](https://github.com/ChurchCRM/CRM) | Add | Church management: people, families, groups, Sunday school, event check-in. | Church-native alternative. Maps straight onto families, groups and attendance. PHP and MySQL. | Docker or PHP hosting (see repo docs) |
| 33 | [SparkDevNetwork/Rock](https://github.com/SparkDevNetwork/Rock) | Option | Rock RMS: church relationship management with connection requests, groups and workflows. | Closest match to connection-ministry processes. Heavier (.NET, SQL Server, Windows/IIS) and under the Rock Community License, so check the terms. | Windows/IIS installer (see rockrms.com) |
| 34 | [civicrm/civicrm-core](https://github.com/civicrm/civicrm-core) | Option | Nonprofit CRM: contacts, events, memberships, mailings, case management. | Strong on events and follow-up 'cases'. Runs inside WordPress, Drupal, Backdrop or Standalone. | via WordPress/Drupal or CiviCRM Standalone |
| 35 | [monicahq/monica](https://github.com/monicahq/monica) | Option | Personal relationship manager: notes, reminders, life events. | A model for being known, not just seen. Suits a small-group leader's view of their people. | Docker |
| 36 | [espocrm/espocrm](https://github.com/espocrm/espocrm) | Option | Lightweight CRM with REST API, workflows and an entity manager. | PHP alternative to Twenty with a good API and role permissions. | Docker |
| 37 | [krayin/laravel-crm](https://github.com/krayin/laravel-crm) | Option | Laravel CRM with a leads pipeline, web forms and email parsing. | Treats first-timers as a pipeline (new, contacted, coffee, group) on a Kanban board. | `composer create-project krayin/laravel-crm` |
| 38 | [frappe/crm](https://github.com/frappe/crm) | Option | Frappe CRM: leads, notes, tasks, calls, WhatsApp and Twilio integrations. | Task assignment for follow-ups, with call and WhatsApp hooks built in. | `bench get-app crm` |
| 39 | [marmelab/atomic-crm](https://github.com/marmelab/atomic-crm) | Option | CRM built with react-admin and Supabase. | A React codebase to fork if you would rather own the CRM UI in the same stack. | clone and follow the README |
| 40 | [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot) | Option | Omnichannel shared inbox: web chat, email, WhatsApp and more. | Volunteers reply to visitors from a shared inbox instead of personal phones, so conversations survive volunteer turnover. | Docker |
| 41 | [mautic/mautic](https://github.com/mautic/mautic) | Option | Marketing automation: segments, campaigns, email journeys. | Automates the first-30-days journey (day 1 welcome, day 7 coffee invite, day 21 group nudge), with content approved by a person. | Docker |

### F. Integration, workflow and backend

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 42 | [n8n-io/n8n](https://github.com/n8n-io/n8n) | Add | Workflow automation with hundreds of integrations and AI nodes. | No-code bridge from a Worker webhook to Twenty, ChurchCRM or Google Sheets, so non-developers can change routing. Fair-code (Sustainable Use License), not OSI open source. | `npx n8n` or Docker |
| 43 | [activepieces/activepieces](https://github.com/activepieces/activepieces) | Option | Open-source (MIT core) automation builder with MCP support. | OSI-licensed alternative to n8n for the same QR-to-CRM bridge. | Docker |
| 44 | [inngest/inngest](https://github.com/inngest/inngest) | Option | Durable step functions with retries, waits and schedules. | Reliable multi-step follow-up: sync to CRM, draft with AI, wait for approval, remind if nobody follows up in 48 hours. | `npm i inngest`; dev server `npx inngest-cli@latest dev` |
| 45 | [triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) | Option | Background jobs and AI tasks in TypeScript with retries and observability. | Long-running batch jobs such as re-matching all 500 demo members. | `npx trigger.dev@latest init` |
| 46 | [nocodb/nocodb](https://github.com/nocodb/nocodb) | Option | Spreadsheet interface over SQL databases. | Gives welcome volunteers a familiar grid of visitors without you building admin screens. | Docker |
| 47 | [supabase/supabase](https://github.com/supabase/supabase) | Option | Postgres platform: auth, storage, realtime, pgvector. | For when you outgrow D1 or want realtime volunteer boards and vector search in one place. | `npx supabase init` |
| 48 | [pocketbase/pocketbase](https://github.com/pocketbase/pocketbase) | Option | Single-binary backend: SQLite, auth, realtime, admin UI. | Self-hosted backend for a church with no cloud budget. | download the binary from Releases |
| 49 | [formbricks/formbricks](https://github.com/formbricks/formbricks) | Option | Open-source surveys and forms. | Post-visit 'how was your first Sunday?' pulse and a 30-day belonging survey to measure impact. | Docker |

### G. AI layer (matching, understanding people's own words, drafting)

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 50 | [vercel/ai](https://github.com/vercel/ai) | Core | Provider-agnostic AI SDK for TypeScript: text, structured output, tool calls. | generateObject with a Zod schema returns group matches with reasons, and welcome drafts, from inside the Worker. Swap model providers without a rewrite. | `npm i ai` |
| 51 | [anthropics/anthropic-sdk-typescript](https://github.com/anthropics/anthropic-sdk-typescript) | Add | Official TypeScript SDK for the Claude API. | Direct model access for match reasoning and warm message drafting. The key lives in a Worker secret. | `npm i @anthropic-ai/sdk` |
| 52 | [cloudflare/agents](https://github.com/cloudflare/agents) | Add | Agents SDK for stateful agents on Workers and Durable Objects, with scheduling. | A follow-up agent per visitor that schedules check-ins and pauses for human approval, on the same platform as the starter. | `npm i agents` |
| 53 | [mastra-ai/mastra](https://github.com/mastra-ai/mastra) | Option | TypeScript agent framework: workflows, memory, evals, RAG. | Models match, draft and approve as an explicit workflow with evals built in. | `npm create mastra@latest` |
| 54 | [langchain-ai/langchainjs](https://github.com/langchain-ai/langchainjs) | Option | LLM application framework for JavaScript. | Retrieval over group descriptions and summaries of a visitor's own words. | `npm i langchain` |
| 55 | [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | Option | Build Model Context Protocol servers and clients. | Exposes read-only tools (list groups, who needs attention) so an AI assistant can query the system safely. | `npm i @modelcontextprotocol/sdk` |
| 56 | [ollama/ollama](https://github.com/ollama/ollama) | Option | Run open models locally. | Privacy-first mode: matching and drafting on a church laptop, so visitor text never leaves the building. Also good for offline demos. | installer from ollama.com |
| 57 | [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | Option | Run Transformer models in the browser or Node. | Computes embeddings of 'what are you hoping to find?' on the device, without sending the text to a third party. | `npm i @huggingface/transformers` |

### H. Responsible AI, evaluation and privacy

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 58 | [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) | Core | Test and red-team LLM prompts with assertions. | Proves 'show three sample visitors and explain each match'. Regression tests check that drafts never invent facts, misquote scripture or leak care notes. | `npx promptfoo@latest init` |
| 59 | [langfuse/langfuse](https://github.com/langfuse/langfuse) | Add | LLM observability: traces, prompt versions, evals, human scores. | Logs every AI suggestion with the volunteer's approve, edit or reject decision. That log is your evidence for 'how you checked it is right'. | Docker; SDK `npm i langfuse` |
| 60 | [microsoft/presidio](https://github.com/microsoft/presidio) | Add | Detects and anonymises PII in text. | Strips names, phone numbers and addresses before text reaches an LLM or a log, enforcing the 'care notes stay private' guardrail. | `pip install presidio-analyzer presidio-anonymizer` |

### I. Search, matching and deduplication

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 61 | [krisk/Fuse](https://github.com/krisk/Fuse) | Core | Lightweight fuzzy search in JavaScript. | Catches duplicates when the same visitor scans twice or a volunteer re-enters them, before a second CRM record is created. | `npm i fuse.js` |
| 62 | [meilisearch/meilisearch](https://github.com/meilisearch/meilisearch) | Add | Typo-tolerant search engine. | Volunteers find 'Chidi from Lekki' instantly despite spelling variants of names. | Docker |
| 63 | [pgvector/pgvector](https://github.com/pgvector/pgvector) | Option | Vector similarity search inside Postgres. | Stores member and group embeddings for semantic matching once you move to Postgres or Supabase. Cloudflare Vectorize is the equivalent next to D1. | `CREATE EXTENSION vector;` on Postgres |
| 64 | [qdrant/qdrant](https://github.com/qdrant/qdrant) | Option | Vector database with payload filtering. | Semantic matching with hard filters such as area, life stage and meeting day. | `docker run -p 6333:6333 qdrant/qdrant` |

### J. Messaging and human-reviewed follow-up

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 65 | [ueberdosis/tiptap](https://github.com/ueberdosis/tiptap) | Add | Headless rich-text editor framework. | Volunteers edit the AI's welcome draft before sending. This is the human-review guardrail made visible. | `npm i @tiptap/react @tiptap/pm @tiptap/starter-kit` |
| 66 | [resend/react-email](https://github.com/resend/react-email) | Add | Build emails with React components. | Welcome and coffee-chat emails built from the same components as the PWA. | `npm i react-email` (the old `@react-email/components` package is deprecated) |
| 67 | [knadh/listmonk](https://github.com/knadh/listmonk) | Option | Self-hosted newsletter and mailing-list manager. | An opt-in newcomers' newsletter without paid email tools. | Docker or single binary |

### K. Neighbourhood map (the far-out direction)

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 68 | [Leaflet/Leaflet](https://github.com/Leaflet/Leaflet) | Option | Mobile-friendly interactive maps. | Shows clusters of members near Ikoyi, Lekki or Yaba for rides, meals and support. | `npm i leaflet` |
| 69 | [PaulLeCam/react-leaflet](https://github.com/PaulLeCam/react-leaflet) | Option | React components for Leaflet. | Drop-in map component for the React PWA. | `npm i react-leaflet` |
| 70 | [maplibre/maplibre-gl-js](https://github.com/maplibre/maplibre-gl-js) | Option | WebGL vector maps. | Smoother vector maps as the map grows; works with open tiles and no paid token. | `npm i maplibre-gl` |
| 71 | [uber/h3-js](https://github.com/uber/h3-js) | Add | Hexagonal geospatial index. | Privacy-preserving neighbourhoods: store an H3 cell instead of a home address, then match people in the same or adjacent cells. | `npm i h3-js` |

### L. Events, scheduling and check-in

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 72 | [calcom/cal.com](https://github.com/calcom/cal.com) | Add | Open scheduling infrastructure. | The welcome message links to a coffee-chat booking with a host, embedded in the PWA. | self-host, or embed with `npm i @calcom/embed-react` |
| 73 | [HiEventsDev/hi.events](https://github.com/HiEventsDev/hi.events) | Option | Event management and ticketing with QR check-in. | Registration for a newcomers' lunch or discovery class, with check-in and attendee export to the CRM. | Docker |
| 74 | [pretix/pretix](https://github.com/pretix/pretix) | Option | Mature ticketing system with check-in apps. | Large events such as conferences and retreats, with offline check-in. | Docker or pip |

### M. UI, UX and accessibility

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 75 | [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | Add | Utility-first CSS framework. | Fast, consistent mobile-first UI. | `npm i -D tailwindcss @tailwindcss/vite` |
| 76 | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | Add | Accessible React components you copy into your codebase. | Cards, dialogs, forms and data tables for the volunteer dashboard. You own the code. | `npx shadcn@latest init` |
| 77 | [radix-ui/primitives](https://github.com/radix-ui/primitives) | Option | Unstyled, accessible UI primitives. | Keyboard and screen-reader support, which the starter's acceptance criteria require. shadcn/ui is built on these. | `npm i radix-ui` |
| 78 | [react-hook-form/react-hook-form](https://github.com/react-hook-form/react-hook-form) | Add | Fast form state and validation for React. | The 30-second connect form, using the Zod resolver; light enough for low-end Android phones. | `npm i react-hook-form @hookform/resolvers` |
| 79 | [TanStack/table](https://github.com/TanStack/table) | Add | Headless table and datagrid logic. | Sortable, filterable 'needs attention this week' list across 500 members. | `npm i @tanstack/react-table` |
| 80 | [recharts/recharts](https://github.com/recharts/recharts) | Add | Charting library for React. | Shows the team's week getting easier: time to first contact, follow-ups done, visitors returning. | `npm i recharts` |
| 81 | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | Option | Consistent open-source icon set. | Icons for the connect card, queue and dashboard. | `npm i lucide-react` |
| 82 | [i18next/react-i18next](https://github.com/i18next/react-i18next) | Option | Internationalisation for React. | Welcome text in English plus Yoruba, Igbo, Hausa or Pidgin. | `npm i react-i18next i18next` |

### N. Auth, sample data, analytics and monitoring

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 83 | [better-auth/better-auth](https://github.com/better-auth/better-auth) | Add | TypeScript auth framework: email OTP, passkeys, roles. | Volunteer and staff sign-in with roles (welcome volunteer, group leader, pastor). Visitors need no account. Check the adapter docs for D1. | `npm i better-auth` |
| 84 | [faker-js/faker](https://github.com/faker-js/faker) | Core | Generates realistic fake data. | Creates the 500 fictional members for 'Push further' with Nigerian locales (`en_NG`, `yo_NG`), meeting the 'fictional data only' rule. | `npm i -D @faker-js/faker` |
| 85 | [PostHog/posthog](https://github.com/PostHog/posthog) | Option | Product analytics: funnels, feature flags, session replay. | Funnel from scan to submit to push opt-in to follow-up. Turn session replay off on forms with personal data. | `npm i posthog-js` |
| 86 | [umami-software/umami](https://github.com/umami-software/umami) | Option | Privacy-focused, cookie-free web analytics. | A lighter way to count QR scans per service. | Docker |
| 87 | [getsentry/sentry-javascript](https://github.com/getsentry/sentry-javascript) | Option | Error-monitoring SDKs, including Cloudflare Workers and React. | Catches failed CRM syncs and push errors in production. Scrub PII before sending. | `npm i @sentry/cloudflare @sentry/react` |

### O. Testing and validation

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 88 | [microsoft/playwright](https://github.com/microsoft/playwright) | Core | End-to-end browser testing and automation. | Automates the Sunday journey (register, match, draft, assign, attention list) on mobile viewports, including permission prompts. | `npm i -D @playwright/test` |
| 89 | [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | Add | Accessibility testing engine. | Automated accessibility checks inside the Playwright suite. | `npm i -D @axe-core/playwright` |
| 90 | [GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse) | Add | Audits performance, accessibility, best practices and SEO. | Evidence for the UX score. Lighthouse 12 dropped the PWA category, so check installability in Chrome DevTools > Application. | `npx lighthouse <url>` |
| 91 | [testing-library/react-testing-library](https://github.com/testing-library/react-testing-library) | Add | Tests React components the way users use them. | Tests the connect form and its consent checkboxes. | `npm i -D @testing-library/react` |
| 92 | [mswjs/msw](https://github.com/mswjs/msw) | Add | API mocking for browser and Node. | Simulates CRM and AI outages in tests and demos, and makes clear what is simulated. | `npm i -D msw` |

### P. Agentic SDLC, quality and DevOps

| # | Repository | Tier | What it does | How it fits Connection Matters | Install |
|---|---|---|---|---|---|
| 93 | [github/spec-kit](https://github.com/github/spec-kit) | Add | Spec-driven development toolkit for AI coding agents (specify, plan, tasks, implement). | Drives stages 1 and 2 of the starter's Agentic SDLC: problem, then requirements. | `uvx --from git+https://github.com/github/spec-kit.git specify init <name>` |
| 94 | [All-Hands-AI/OpenHands](https://github.com/All-Hands-AI/OpenHands) | Option | Open-source AI software-engineering agent. | Stage 3: implement in small, reviewable changes while following AGENTS.md. | Docker or CLI (see repo docs) |
| 95 | [Aider-AI/aider](https://github.com/Aider-AI/aider) | Option | AI pair programming in the terminal; commits each change to git. | Small, recoverable commits, matching 'implement incrementally'. | `python -m pip install aider-install && aider-install` |
| 96 | [biomejs/biome](https://github.com/biomejs/biome) | Add | Fast formatter and linter in one tool. | Keeps agent-written and human-written code consistent. | `npm i -D @biomejs/biome` |
| 97 | [nektos/act](https://github.com/nektos/act) | Option | Runs GitHub Actions locally. | Tests the credential-free install, test and build CI that the starter README recommends, before you push. | `brew install act` or the Releases page |
| 98 | [renovatebot/renovate](https://github.com/renovatebot/renovate) | Option | Automated dependency-update pull requests. | The starter pins exact versions; Renovate keeps them current through reviewed PRs. | GitHub App or `npx renovate` |
| 99 | [semgrep/semgrep](https://github.com/semgrep/semgrep) | Add | Fast static analysis for security bugs. | Catches injection, volunteer routes missing auth checks, and PII written to logs. | `pip install semgrep` |
| 100 | [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | Core | Scans git history for secrets. | Keeps the VAPID private key and the CRM and AI keys out of git, as AGENTS.md requires. | `brew install gitleaks` or Docker |

## 10. Verification notes

- **Links:** all 100 GitHub URLs answered a `git ls-remote` on 12 December 2026. One candidate (`jhermsmeier/node-vcf`) failed and was left out. Some organisations have renamed (for example OpenHands); GitHub redirects the old URLs.
- **Install names:** every npm and PyPI name in the Install column was checked against registry.npmjs.org and pypi.org on 12 December 2026. Corrections made: `react-email` replaces the deprecated `@react-email/components`; `nimiq/qr-scanner` was left out because its npm package has not been updated since 2022; the PWABuilder CLI (last release 2024) is pointed to the web tool instead.
- **Not checked:** GitHub star counts and archive status, because the GitHub API was not reachable from the environment that produced this list; and the actual install and run of each project. Run the Sunday-cut install in a clean copy of the starter and record the result in `docs/test-results.md`, as AGENTS.md requires.
