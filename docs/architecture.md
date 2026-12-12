# Architecture

React renders the shell. The Cloudflare Vite plugin runs the assets and Hono Worker under one local origin and bundles both for a single Cloudflare Worker deployment. Requests to `/api` and `/api/*` run the Worker. Other paths are handled by static assets and the SPA fallback.

`GET /api/demo-status` reads one seeded record from the typed `DB` binding using a prepared statement. Results are uncached. Migration SQL is versioned under `migrations/`. Test writes use isolated D1 storage. The production binding uses a separately approved UUID and migrations target it explicitly.

## Built: QR connect flow

- **Front-end routes** (`src/App.tsx`, no router library): `/connect` for visitors, `/admin` (event QR, new events, recent visitors with CRM status and retry) and `/scan` (camera or pasted vCard or MECARD) for volunteers. Volunteer pages ask for the access code once per tab and send it as a bearer token; the Worker checks it on every request.
- **Shared module** `shared/connect.ts`: the Zod schema, Nigerian phone normalisation to E.164, the vCard 3.0 builder and the QR contact parser, used by both the browser and the Worker.
- **Worker routes**: `GET /api/events/:id?t=` (checks the QR token), `POST /api/connect` (8 KB limit), `GET /api/vcard/church.vcf`, `GET|POST /api/admin/events`, `GET /api/admin/events/:id/qr`, `GET /api/admin/visitors`, `POST /api/crm/sync/:id`.
- **QR tokens** (`worker/qr-token.ts`): `t = <expiry>.<HMAC-SHA256(QR_SIGNING_KEY, eventId.expiry)>`, verified with WebCrypto.
- **Deduplication**: a visitor matching an existing phone or email is merged. Merging only fills empty fields, and the public reply is the same either way, so the form cannot be used to edit someone's record or to check whether a number attends.
- **CRM** (`worker/crm.ts`): after the reply, `waitUntil` upserts a Person in Twenty (find by email or phone, then PATCH or POST). Without `CRM_BASE_URL` and `CRM_API_KEY` the status is `skipped`. The "hoping to find" text is never sent.
- **Secrets**: `QR_SIGNING_KEY`, `ADMIN_TOKEN`, optional `CRM_BASE_URL` and `CRM_API_KEY`. See `.dev.vars.example`. Church details for the church vCard are plain `vars` in `wrangler.json`.

## Built: AI suggestions with volunteer approval

- **Data** (`migrations/0004_suggestions.sql`): `groups` (10 fictional groups and teams) and `suggestions` (`proposed`, `approved`, `rejected`, `superseded`), with who decided and when.
- **Worker** (`worker/ai.ts`): sends Claude only the first name, area, life stage and the redacted "hoping to find" text. It calls `claude-opus-5-5` through `@anthropic-ai/sdk` with a Zod structured-output schema, `effort: medium`, and server-side refusal fallbacks (`fallbacks: "default"`). The output is checked: unknown groups are dropped, and Bible references, contact details or a missing name raise a warning. With no key, an API error or a refusal, a rule-based matcher answers instead and says so.
- **Routes**: `GET /api/admin/groups`, `GET /api/admin/visitors/:id`, `POST /api/admin/visitors/:id/suggest`, `POST /api/admin/suggestions/:id/decision`. A WhatsApp `wa.me` link is returned only for an approved message to a visitor who agreed to contact. Nothing is sent automatically.
- **Front end**: `/review?v=<id>`.

## Adapted from BiblioX

Two small pieces from the BiblioX app (an earlier project) were reused:

- **Word filter** (`shared/moderation.ts`, from BiblioX's lexicon gate). It undoes l33t, spacing, repeated letters and accents before matching. A visitor note that may describe harm is never sent to AI, and the suggestion is marked sensitive for a pastor. A welcome message with offensive language cannot be approved. Visitor forms are never rejected. BiblioX's second gate, an AI classifier, depends on its hosting SDK and was not ported.
- **PWA shell** (`public/sw.js`, `public/manifest.webmanifest`, icons). Install, cache cleanup on update, network-first pages, and never caching `/api/`. Registered in `src/main.tsx` for production builds only.

Left out on purpose: BiblioX's AI counsellor (pastoral care stays human), Bible reading, hubs and sprints. Its Yoruba, Igbo and Hausa interface translations do not cover the welcome form, and consent wording needs a native speaker's review, so the form stays in English for now.

Known gaps: no rate limiting on `/api/connect` yet (add a Workers Rate Limiting binding); the shared access code is a stand-in for per-volunteer sign-in; consent choices on a merged record take the latest answer.

## Planned: the rest of Connection Matters

The full design is in [build.md](build.md), sections 3 to 6.

- **PWA layer, next steps.** The manifest and an app-shell service worker are built (above). Still planned: `push` and `notificationclick` handlers, and an IndexedDB outbox (`idb`) that replays connect cards made offline.
- **Worker routes.** `POST /api/connect`, `GET /api/vcard/church.vcf`, `POST|DELETE /api/push/subscribe`, `GET /api/admin/events/:id/qr`, `POST /api/visitors/:id/suggest`, `POST /api/matches/:id/decision`, `POST /api/messages/:id/decision`, `POST /api/follow-ups`, `GET /api/attention`, `POST /api/crm/sync/:visitorId`, `POST /api/webhooks/crm`. Unknown routes keep returning JSON 404.
- **Data flow, QR to CRM.** Browser outbox → `/api/connect` → Zod validation, token check, dedupe → vCard 3.0 → D1 `visitors` and `consents` → `ctx.waitUntil` (later Cloudflare Queues) → Twenty REST upsert → `crm_id` and status stored in D1.
- **Push.** VAPID public key in `VITE_VAPID_PUBLIC_KEY`. Private key via `wrangler secret put VAPID_PRIVATE_KEY`. Sending uses `@block65/webcrypto-web-push` (WebCrypto, Workers-compatible). Subscriptions that return 404 or 410 are deleted.
- **Schedules.** A Cron Trigger (`0 7 * * 1`, 08:00 Lagos) builds the needs-attention summary.
- **New bindings and secrets** (run `npm run types` after adding them): `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRM_BASE_URL`, `CRM_API_KEY`, `CRM_WEBHOOK_SECRET`, `QR_SIGNING_KEY`, `ANTHROPIC_API_KEY` (built), and a `triggers.crons` entry in `wrangler.json`.

[Cloudflare React SPA with API](https://developers.cloudflare.com/workers/vite-plugin/tutorial/) · [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/) · [Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/)
