import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from repos import SECTIONS, all_rows

VERIFIED = "12 December 2026"

def repo_table(rows, start):
    out = ["| # | Repository | Tier | What it does | How it fits Connection Matters | Install |",
           "|---|---|---|---|---|---|"]
    n = start
    for repo, tier, what, fit, inst in rows:
        out.append(f"| {n} | [{repo}](https://github.com/{repo}) | {tier} | {what} | {fit} | {inst} |")
        n += 1
    return "\n".join(out), n

def core_list():
    return ", ".join(f"`{r[0]}`" for _, _, r in all_rows() if r[1] == "Core")

HEAD = f"""
# build — Connection Matters

**TWB AI Hackathon 2026 · Challenge 02 · "From first visit to real belonging"**

The WaterBrook Church, Ikoyi · 11–13 December 2026 · Prepared {VERIFIED} (Saturday; demo day is Sunday 13 December)

This file and `build.pdf` are generated from one source list, so the 100 repositories, their numbering and their descriptions are identical in both. Every repository link was checked as reachable on GitHub, and every npm and PyPI install name was checked against the live registries, on {VERIFIED}.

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

## 5. Feature: push notifications in the PWA

1. **Keys.** Run `npx web-push generate-vapid-keys`. The public key goes in `VITE_VAPID_PUBLIC_KEY`; the private key goes in `wrangler secret put VAPID_PRIVATE_KEY` and never into git (Gitleaks checks).
2. **Service worker.** Use vite-plugin-pwa with `strategies: 'injectManifest'` and a custom `src/sw.ts` that precaches the shell (Workbox), handles `push` (show the notification) and `notificationclick` (open `/queue/:id` or `/connect/thanks`).
3. **Subscribe from a tap.** Ask only after a user gesture, on the thank-you screen or in volunteer settings. Call `registration.pushManager.subscribe({{ userVisibleOnly: true, applicationServerKey }})` and `POST` the result to `/api/push/subscribe`, which stores it in `push_subscriptions` against a visitor or volunteer ID.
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

Saturday is the build day. These **21 Core** repositories are enough for the full Sunday journey: {core_list()}.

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
"""

TAIL = f"""
## 10. Verification notes

- **Links:** all 100 GitHub URLs answered a `git ls-remote` on {VERIFIED}. One candidate (`jhermsmeier/node-vcf`) failed and was left out. Some organisations have renamed (for example OpenHands); GitHub redirects the old URLs.
- **Install names:** every npm and PyPI name in the Install column was checked against registry.npmjs.org and pypi.org on {VERIFIED}. Corrections made: `react-email` replaces the deprecated `@react-email/components`; `nimiq/qr-scanner` was left out because its npm package has not been updated since 2022; the PWABuilder CLI (last release 2024) is pointed to the web tool instead.
- **Not checked:** GitHub star counts and archive status, because the GitHub API was not reachable from the environment that produced this list; and the actual install and run of each project. Run the Sunday-cut install in a clean copy of the starter and record the result in `docs/test-results.md`, as AGENTS.md requires.
"""

def build_md():
    parts = [HEAD]
    n = 1
    for title, rows in SECTIONS:
        t, n = repo_table(rows, n)
        parts.append(f"\n### {title}\n\n{t}\n")
    parts.append(TAIL)
    return "".join(parts)

if __name__ == "__main__":
    md = build_md()
    schema = open(os.path.join(os.path.dirname(__file__), "schema.sql")).read()
    md = md.replace("and has **not** been added to `migrations/` yet, so the starter still runs as it did.\n",
                    "and has **not** been added to `migrations/` yet, so the starter still runs as it did.\n\n```sql\n" + schema.strip() + "\n```\n", 1)
    open(sys.argv[1], "w").write(md)
