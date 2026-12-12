# Test results

## C-G2 validation — 9 December 2026

Validated the C-G2 implementation on macOS arm64 with Node 24.23.0, npm 11.20.0, Wrangler 4.172.1 and Cloudflare Vite plugin 1.72.1. The plugin is pinned to the Wrangler-compatible 1.x line.

- `npm install` succeeded. In a separate clean copy, `npm ci`, all four Workers Vitest tests and the production-profile build passed. Tests applied the migration to isolated D1, read the seed, verified an updated row, and checked JSON 404 and unavailable responses.
- `npm run db:migrate:local` applied the migration on a new local database. A second execution reported no pending migrations.
- Chromium exercised `npm run dev` and `npm run preview` at 375 px and 1440 px. Both served the React shell and rendered the database message returned by the same-origin Hono API. The browser reached the main region with the keyboard skip link, and the mobile layout had no horizontal overflow.
- A local CLI update appeared in both browser contexts after restarting development and when previewing the build. The seed value was restored after validation. Direct API navigation returned JSON 404 where expected, and a simulated API failure rendered the error status in the shell.
- `npm run build` generated Wrangler binding types, passed strict TypeScript and bundled the Worker and assets. A local dry run passed. In the clean copy, `npm run deploy -- --dry-run` packaged the intended production Worker and synthetic D1 UUID. The checked-in placeholders blocked both the production deploy script and the remote migration script before either invoked Wrangler.
- `npm audit --audit-level=low` reported zero known vulnerabilities. npm reported a transitive deprecation and install-script advisories. The local runtime checks passed.
- Remote D1 provisioning and migration, public HTTPS deployment, two physical devices over the public URL and other operating systems remain unverified.

## Connection Matters planning — 12 December 2026

Documentation only. Added `build.md`, `build.pdf` and `proposed-schema.sql`, and updated the product specification, architecture and acceptance criteria. No code, migration or dependency changed, so the C-G2 results above still describe the running app. CM-1 to CM-14 are not yet implemented or validated.

## QR connect flow — 12 December 2026

Environment: Linux x86_64 container, Node 24.22.3 (one patch below the pinned 24.23.0; npm warned about `engines`), npm 11.19.1, Wrangler 4.172.1, Chromium through Playwright.

Implemented CM-1 to CM-7 (QR connect, dedupe, token checks, CRM sync, volunteer scan). Added migration `0003_connection.sql`, dependencies `zod` 4.6.7, `qrcode.react` 4.2.0 and `html5-qrcode` 2.3.9.

- `npm test`: 37 of 37 passed in three files. The original 4 starter tests still pass. `test/shared.test.ts` covers phone normalisation, validation, vCard building and escaping, and vCard 4.0 and MECARD parsing. `test/connect.test.ts` covers signed QR tokens (valid, tampered, other event, other key, expired), storing visitor, consents, attendance and vCard, merging a repeat scan without overwriting, the identical public reply for new and returning visitors, 400, 403 and 413 rejections, volunteer scans with verbal consent, the church vCard, admin access checks, QR issuance and event creation. It also covers Twenty sync against a mocked API: skipped with no CRM, create, update an existing person, failure, then a successful retry. The free-text answer never reached the vCard or the CRM request.
- `npm run build`: types, strict TypeScript and the Vite and Worker bundle passed. `npm audit`: 0 vulnerabilities.
- `npm run db:migrate:local` applied 0003 on the existing local database.
- Browser check on `npm run dev` (desktop 1280 px for the volunteer, Pixel 7 emulation for the visitor): wrong access code refused; QR shown for the seeded event; visitor opened the QR link, empty submit showed three field errors that cleared as each field was fixed, submit showed the thank-you screen; church vCard downloaded; no horizontal overflow on mobile; tampered link refused; volunteer pasted a MECARD on `/scan`, the form prefilled and saved; both visitors listed on `/admin` with "No CRM set up". No page errors.

Not verified: the printed QR decoded by a real phone camera; the live camera scanner on `/scan` (no camera in the container, the paste path was used); the Contact Picker button (Chrome on Android only); sync against a running Twenty instance, whose field names follow Twenty's documented Person object but were only tested against a mock; remote D1 and public deployment.

## AI suggestions and BiblioX features — 12 December 2026

Environment as above. Added migration `0004_suggestions.sql`, the dependency `@anthropic-ai/sdk` 1.20.0, `worker/ai.ts`, `shared/moderation.ts`, the `/review` page, `public/sw.js`, the manifest and icons.

- `npm test`: 54 of 54 passed in five files. `test/suggest.test.ts` covers the three sample visitors (`test/fixtures/sample-visitors.json`), each with a reason for its match. It also covers redaction of numbers, emails and links; output checks; and the exact Claude request against a mocked API: model, structured-output schema, `effort: medium`, refusal fallbacks, and no last name, phone or email sent. It covers fallback to rules after an API error and after a refusal, the sensitive flag, approval by a named volunteer before any WhatsApp link appears, no link without contact consent, reject then suggest again, and the access-code check. `test/moderation.test.ts` covers evasions, no false positives on words such as "Hancock" and "Scunthorpe", a harm note kept away from Claude and marked sensitive, and refusal to approve an offensive message.
- `npm run build`: passed. `npm run db:migrate:local` applied 0004.
- Browser check on `npm run dev`: signed in, opened a visitor, asked for a suggestion, chose a group and approved it as "Bisi". The WhatsApp link appeared and the visitor list showed "Approved". No page errors.
- Browser check on `vite preview` (production build): the service worker registered; the cache held only `/`, the manifest, the icon and hashed assets, with nothing under `/api/`. No page errors.

Not verified: a live Claude call. No API key was used, and each call is billed, so the request shape was tested against a mock. Also not verified: installing the PWA on a real phone. The word list is English only and will miss things, so volunteers still read every note.

## Handoff package — 12 December 2026

Documentation only: added `HANDOFF.md`, `CLAUDE.md`, `docs/speech-languages.md` (review of two AfriSpeech repositories; nothing installed) and `docs/source/` (the scripts that generate `build.md` and `build.pdf`). `.gitignore` now keeps `.dev.vars.example` in Git. The code is unchanged and the results above still apply.

## Interface redesign and handoff files — 12 December 2026

Redesigned every screen to the rules in `docs/design.md`. Added the self-hosted font `@fontsource-variable/atkinson-hyperlegible-next` 5.3.1 (OFL). Removed the visitor's "reminders" checkbox until push exists. Added `scripts/e2e/journey.cjs`, `scripts/check-repos.sh`, `docs/brief/`, `docs/screenshots/` and `.claude/skills/`.

- `npm test`: 54 of 54 passed. `npm run build`: passed.
- `npm run e2e` against `npm run dev`, desktop 1280 px and Pixel 7, after clearing local test visitors: all 10 checks passed.
  - a wrong access code is refused;
  - the QR stand shows a signed link;
  - an empty card shows what to fix, and focus moves to the first field;
  - the thank-you badge appears;
  - nothing scrolls sideways on the phone;
  - a group is suggested with reasons;
  - the WhatsApp link appears only after approval;
  - a pasted MECARD fills the scan form;
  - no page errors.
- Print preview: only the QR stand prints.
- Contrast: every text and control pairing in the palette meets WCAG AA. The placeholder grey was darkened to pass.
- `bash scripts/check-repos.sh`: 100 of 100 repositories reachable.

Not verified: a screen reader pass (VoiceOver or NVDA), a real phone, and the camera scanner.

## Record future changes

Record the revision, environment, commands, observations and outstanding checks. Use synthetic data in all demonstration evidence.

## v0.6.0 on AppDeploy (12 December 2026)

Checks actually run for the move from Cloudflare to AppDeploy:

| Check | Result |
|---|---|
| `npm test` (Vitest: three sample visitors, AI answer parsing and fallback, prompt redaction, CRM mapping, QR tokens, word filter) | 37 passed |
| `npm run typecheck` | No errors |
| `npm run build:local` | Built |
| AppDeploy deploy of `connection-matters-7iek5k` | Ready, no frontend or backend errors in the QA snapshot |
| Live `GET /api/demo-status` | "The database is connected and ready." |
| Live demo QR link, then `GET /api/events/:id` with its token | Event returned |
| Live `GET /api/events/:id` with a forged token | 403, "This QR code is not valid…" |
| Live `POST /api/connect` with a fictional visitor (Chidi, Lekki) | 201, `received` |
| Live `POST /api/connect` with no name and no consent | 400 with both field errors |
| Live `POST /api/admin/check` before `ADMIN_TOKEN` is set | 503, "The welcome desk is not set up yet…" |
| `npm run check:repos` | 100 of 100 repositories reachable |

Not yet run live: the volunteer desk (needs `ADMIN_TOKEN`), a real AI answer, a phone camera scan, a Twenty CRM.

## v0.7.0 rebuild (12 December 2026)

| Check | Result |
|---|---|
| `npm test` (adds: 500 members are deterministic, quiet detection, assignee suggestion, check-in drafts and their fallbacks) | 47 passed |
| `npm run typecheck` and `npm run build:local` | No errors, built |
| AppDeploy deploy of `connection-matters-7iek5k` | Ready, no frontend or backend errors in the QA snapshot |
| Live visitor card on a 375px screen: empty first name | "Please tell us your first name." shown, stays on step 1 |
| Live visitor card: fictional visitor Kemi, phone, stage of life, note, consent | "Thank you, Kemi." with the What happens next list |
| Live `POST /api/admin/overview` before `ADMIN_TOKEN` is set | 503, the desk says it is not set up yet |
| Deployed source against this repository | Same bytes for every file (restored from the deploy payloads, line counts checked) |

Not yet run live: the welcome desk screens (they need `ADMIN_TOKEN`), a real AI answer, a phone camera scan.

## v0.8.0 TWB alignment (12 December 2026)

- `npm run typecheck`: clean. `npm test`: 52 passed (new: rotation windows, the 3-touchpoint and confirmation transitions, old-stage mapping, visiting-never-gets-a-circle, card-driven matches for Chidi, Amaka and Tunde).
- `npm run build:local`: built.
- Deployed to AppDeploy in six staged calls (intents marked v0.8.0), then one sync fix. AppDeploy validation passed; QA reported no frontend, network or backend errors. The `leadership-sheet-sync` cron is registered (every 2 hours, Africa/Lagos).
- Byte sync: every file sent was rebuilt from the deploy inputs, starting from the v0.7.0 commit, and compared with the repository. 24 files, 0 differences. (A literal byte-order mark was stripped in transit once; the CSV export now builds it with `String.fromCharCode(0xfeff)`.)
- Live: `/api/admin/rotation` and `/api/admin/lounge` answer 401 to a wrong access code; the demo QR link works; `#/communities` lists the services and ministries; the card shows Step 1 of 4 on a 375px screen.
- Not verified live: the desk's new screens with the real access code (the user holds it), a live Google Sheet (no `SHEET_WEBHOOK_URL` yet), and the 15-minute claim with two volunteers at once (covered by the route logic, not by an automated test).

## v0.9.0 and v1.0.0 (12 December 2026)

- `npm run typecheck`: clean. `npm test`: 70 passed (new: CareX routing keeps prayer and care away from the AI, phone numbers never published, report and Daily Dose parsers refuse cut-off answers, PIN hashing and salting, keyed phone hashes, a VAPID JWT verified with the public key, push endpoints limited to real push services, neighbourhood lookup, week streaks, language fallback).
- `npm run build:local`: built. Export libraries (pptxgenjs, docx, jsPDF) and Leaflet load only when used.
- Deployed in nine staged calls (intents marked v0.9.0 and v1.0.0). AppDeploy validation passed; QA reported no frontend, network or backend errors. Crons registered: `leadership-sheet-sync` (every 2 hours) and `daily-dose-push` (7am Lagos).
- Byte sync: every file sent was rebuilt from the deploy inputs and compared with the repository. 32 files, 0 differences.
- Local preview against the live API: sample member sign-in, Daily Dose drawn by the AI, the share picture, the neighbourhood map with OpenStreetMap, and a CareX conversation that used the member's neighbourhood and called the circles "proposed". Found and fixed: newer Chrome returns a Promise from `scrollIntoView`, which crashed the CareX page when returned from an effect; the share sheet now renders on `body` above the tab bar.
- Live: the invite page and the member sign-up screen load on a 375px screen.
- Not verified live: a real sign-up and PIN sign-in (it would create an account on the live app; left for the user), a push arriving on a real phone, the Insights page and report files with the real access code, and the translations with native speakers.

## v1.1.0 redesign (12 December 2026)

- Why: the user found the app looked odd and did not fit a laptop. Redesigned after measuring resend.com and stripe.com (see `docs/design.md`). Removed AI sparkle and robot icons, duotone icons and the old wordmark; new drawn brook mark.
- `npm run typecheck`: clean. `npm test`: 70 passed. `npm run build:local`: built.
- Found and fixed: the Daily Dose AI said a sample member "visited this past Sunday" and served on the Red Carpet team (the default hub was passed as an interest). The prompt now forbids facts that were not given, the default hub is left out, and the cache key moved to `v2` so old answers are not served.
- Deployed in five staged calls (intent v1.1.0). AppDeploy validation passed; QA reported no frontend, network or backend errors.
- Byte sync: every file sent was rebuilt from the deploy inputs and compared with the repository. 26 files, 0 differences.
- Live at 1280x720: the homepage fits with no sideways scroll, Inter and Instrument Serif load, the member home shows the sidebar and two columns (564px and 364px), and the new Daily Dose names only the member's neighbourhood. Live at 375x812: no sideways scroll, bottom tab bar shown.
- The Claude app's built-in browser refuses service workers ("unknown error when fetching the script") although `/sw.js` serves 200 as JavaScript; the app catches it, and AppDeploy QA in Chrome reported no error. Offline mode and push still need a check on a real phone.

## v1.2.0 master prompt, phase 1 and 2 (12 December 2026)

- Scope and status per requirement: `docs/IMPLEMENTATION_PLAN.md` and `docs/REQUIREMENTS_TRACEABILITY.md`.
- `npm run typecheck`: clean. `npm test`: 83 passed (new: outreach never marks attendance, missed midweek still gets Sat-Sun outreach, check-ins advance the journey, dated cycles, opt-out and wrong-number suppression, OpenAI adapter with a fake fetch (model choice, reasoning models, empty answers, provider errors, pictures, moderation), staff session signing and expiry, roles, table-safe keys, quiet hours, broadcast draft parsing and audiences). `npm run build:local`: built.
- Found and fixed: a "confirmed attending" call moved people to "midweek attended" and "second visit completed"; claims were read-then-write (two volunteers could both claim); a touchpoint retry could save twice; the acting volunteer was whatever name the browser sent; every desk user could read pastoral notes.
- Deployed in five staged calls (intent v1.2.0). One stage failed AppDeploy's type check (its compiler did not narrow `!r.ok`); fixed with an `in` check. Final validation passed; QA reported no frontend, network or backend errors.
- Byte sync: every file sent was rebuilt from the deploy inputs and compared with the repository. 17 files, 0 differences.
- Live: `GET /api/push/latest` 200 with no notice; staff sign-in, AI status and claim all 401 without the access code (a forged volunteer name gets nowhere); member notices 401 without a member token and 200 (empty) for the sample member.
- Not verified live (needs the owner): staff PIN sign-in, claims, touchpoints, check-ins and broadcasts behind the access code; OpenAI calls (the `OPENAI_API_KEY` form was created and not yet filled); a push arriving on a phone.

## v1.3.0 Sneat admin (12 December 2026)

- The owner confirmed TWB holds a Sneat Pro licence. The church-team desk now uses Sneat v3.0.0's design: Public Sans, primary #696cff, its vertical menu with section headers (Follow-up, People, Engagement, Leadership), detached navbar with breadcrumb title and avatar menu, cards, stat cards, uppercase table heads, label badges, form controls and the basic auth card for sign-in and PIN. Light and dark themes use Sneat's own values. Sneat's compiled CSS (about 800 KB of Bootstrap) was not shipped: its values and structure were ported into `src/styles-sneat.css` (16 KB), scoped to the desk.
- `npm test`: 83 passed. Typecheck clean. Build OK.
- Browser check at 1366x768 (light and dark) and 375x812: access code, person and PIN screens, then the Broadcasts page with fake, empty responses in the test tab only (the access code is the owner's). Menu, navbar, stat cards, table and the slide-in phone menu worked; no console errors; no sideways scroll on the phone. Fixed during the check: tour button colour outside the desk wrapper, tile line order, brand wrapping.
- Deployed as one call (intent v1.3.0); 4 files, byte-identical to the repository.

## v1.4.0 whole app in Sneat, records, children, events, retention, hardening (12 December 2026)

- Sneat now covers the whole app: `<body class="sneat">` carries Sneat's tokens; the homepage follows Sneat's front pages (floating navbar, feature cards with tinted icons, primary buttons) and the member app Sneat's layout (white menu, card shadows, primary highlights). Theme colour #696cff in the page and manifest.
- New: possible-duplicate review and merge (lead/pastor; more careful consent wins; merged record kept as a trail), editing a visitor (the log names fields, not values), a person's data export and permanent deletion (lead/pastor; typed-name confirmation; hashed tombstone), children with guardian consent (care notes lead/pastor only), leadership CSV export (no phones, emails or notes; formula-safe), weekly event series (up to 12), event cancellation, member "I'm going" sign-ups (one per member per event), first-timer retention cohorts, and per-address rate limits on the card, member sign-up/sign-in and staff PIN routes.
- `npm test`: 88 passed (new: duplicate pairing, merge consent, weekly dates, retention counting only recorded visits, CSV formula safety). Typecheck clean. Build OK.
- Local check: homepage at 1366x768 and member app at 1366x768 and 375x812, no sideways scroll, Public Sans throughout.
- Deployed in three staged calls (intent v1.4.0); 14 files, byte-identical to the repository. AppDeploy QA: no frontend, network or backend errors.
- Live: member events 200 (none planned yet), unknown event sign-up 404, duplicates/retention/delete 401 without the access code, 12 quick wrong sign-ins ended in 429 "Too many tries". One request in that burst got a 503 from AppDeploy's platform ("runtime capacity temporarily unavailable", retry after 1 second), not from the app.
- Not verified live (needs the access code): merge, edit, export, delete, children, series creation, cancel and the retention numbers.
