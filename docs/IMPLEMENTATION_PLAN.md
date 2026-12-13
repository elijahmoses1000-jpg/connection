# Implementation plan (master prompt, v1.2)

Source: `Connection_Matters_Master_Implementation_Prompt.md` (consolidates `churchman.txt` and Update 001). Status per requirement is in [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md). This file records the discovery, the decisions and the phase order.

## 1. Discovery (12 December 2026)

What the master prompt assumes, and what this repository actually is:

| The prompt expects | What is here | Decision |
|---|---|---|
| Cloudflare Worker + D1 (`worker/index.ts`, `wrangler.json`, migrations 0001 to 0004) | Ported to AppDeploy in v0.6 at the owner's request: `backend/index.ts` (router), AppDeploy key-value tables, `cron.json`. There are no SQL migrations. | Keep AppDeploy (the prompt says not to replace working infrastructure). "Migrations" become additive new tables; no existing record is rewritten. |
| `worker/ai.ts`, `worker/crm.ts`, `shared/connect.ts` | `backend/carex.ts`, `backend/logic.ts`, `backend/crm.ts`, `shared/connect.ts`, `shared/people.ts` | Extended in place. |
| `src/pages/Review.tsx`, `src/pages/Admin.tsx` | Replaced in v0.7 by the desk: `src/desk/*` (This week, Rotation, Person, Lounge, Insights, Events). | Mon-Tue and Sat-Sun tabs live in `src/desk/Rotation.tsx`. |
| Sneat dashboard assets | `sneat-bootstrap-html-admin-template-v3.0.0.zip` is Sneat **Pro** (ThemeSelection, paid, per-purchase licence, Bootstrap 5 + jQuery). No licence file or purchase record is in the zip. | Not copied into the app: the licence cannot be verified, and Bootstrap/jQuery would fight React and the v1.1 design the owner approved. The desk follows Sneat's **layout patterns** (vertical menu, stat-card row, data table with row actions, user view with timeline) in our own CSS. Recorded as a dependency to confirm. |
| AI provider | AppDeploy built-in model only (v1.1). The owner has an OpenAI account. | v1.2 adds an OpenAI adapter with AppDeploy as fallback and rules as the last fallback. |

Baseline before v1.2: `npm run typecheck` clean, `npm test` 70 passed, `npm run build:local` built, AppDeploy QA no errors (v1.1.0).

## 2. Engineering safeguards applied

- **Outreach is not attendance.** A "confirmed attending" call no longer moves anyone to `midweek_attended` or `second_visit_completed` (it did before v1.2). Attendance comes only from a desk check-in for a real Wednesday or Sunday date, or from the service's own signed QR.
- **Atomic claims.** The 15-minute lease is a chosen-id insert plus a conditional patch on the holder and expiry (AppDeploy `db.tx`), so two volunteers cannot both hold it. Logging requires the caller's own unexpired lease.
- **No duplicate touchpoints.** The touchpoint id is derived from person + dated cycle + sequence number, the client sends a request id, and the touchpoint, its receipt and the lease release commit in one `db.transact`. A retry returns the first result.
- **Who acted comes from the server.** Staff sign in with a personal PIN after the desk access code; the server signs a 12-hour session and records every write against it. The name the browser sends is no longer trusted.
- **Pastoral notes by role.** Only the lead and the pastor receive prayer requests and lounge notes; others see that a private note exists.
- **Consent first.** No contact consent, an opt-out or a wrong number takes a person off every call queue.
- **Broadcasts send once, outside quiet hours,** and report "accepted by push services", never "delivered".
- **AI is advisory and bounded:** daily caps, timeouts, logged failures without prompt text, no pastoral data in prompts, and a fallback at every step.

## 3. Phases

| Phase | Scope | State |
|---|---|---|
| 1. Baseline and foundation | Discovery, traceability, staff identity, deployment safety | Done in v1.2 (see matrix) |
| 2. Update 001 | Lounge capture, dated cycles, atomic claims, handoff, attendance separation, queue UI, offline outbox, leadership mirror | Mostly done; the sheet is unverified without a configured endpoint |
| 3. Church CRM | Unified identities, vCard, attendance, lifecycle, groups, permissions | Partial: duplicate review, merge, archival, export/deletion and children's records are next |
| 4. Engagement | Events, broadcasts, Web Push, providers, image notices, delivery tracking | Partial: broadcasts and pictures done; RSVP, recurrence and WhatsApp/SMS providers are not |
| 5. AI and analytics | Matching, drafts, retention insights, cohorts | Partial: OpenAI drafts and matching done; cohort definitions need a write-up |
| 6. Hardening and release | Regression, accessibility, security review, staging | Ongoing; no separate staging environment exists on AppDeploy for this app |

Multi-church deployment stays a proposed future phase.

## 4. Configuration (AppDeploy secrets; names only)

| Secret | Needed for | If missing |
|---|---|---|
| `ADMIN_TOKEN` | The desk access code | The desk is closed (503) |
| `OPENAI_API_KEY` | OpenAI text, moderation and pictures | AppDeploy's built-in model; no pictures |
| `OPENAI_MODEL`, `OPENAI_IMAGE_MODEL` | Optional model overrides | Cheapest available model on the key |
| `OPENAI_DAILY_TEXT_CAP`, `OPENAI_DAILY_IMAGE_CAP` | Optional spend caps (defaults 400 and 20 a day) | Defaults |
| `SHEET_WEBHOOK_URL`, `SHEET_WEBHOOK_SECRET` | Read-only leadership sheet | Sync reports "not configured" |
| `CRM_BASE_URL`, `CRM_API_KEY` | Twenty CRM sync | Skipped, shown on the desk |
| `QR_SIGNING_KEY` | Optional fixed QR key | One is generated and kept in the backend |

Values are entered in AppDeploy's secret form only, never in code, chat or the repository.

## 5. New tables in v1.2 (additive)

`claim_leases`, `touch_receipts`, `attendance`, `optouts`, `staff_pins`, `broadcasts`, `ai_budget`, plus pictures in app storage under `broadcasts/`. The old `claims` table is no longer read; nothing was deleted. Rollback: redeploy v1.1.0. The new tables are ignored by it and existing records are unchanged.

## 6. v1.5 (12 December 2026)

Phase 5 (analytics) and phase 6 (hardening) work: the Command centre answers the master prompt's section 13 list (time to first contact, cycle completion, attempted vs successful touches, verified midweek and second-Sunday attendance, registration modes) with stated denominators, ranges and timezone; an audit view closes the section 15 gap; PNG icons close the PWA icon gap. Hosting: Vercel added as a second front door over the same AppDeploy backend (`docs/deployment.md`), so no second database or sync job exists. Sneat Pro assets are still not copied into the app (licence not verifiable from the zip); the desk keeps the Sneat-style CSS from v1.3.

## 7. v1.6 (12 December 2026)

Scope taken from the traceability gaps: roles, groups, membership, identity review, settings, retention review,
team reminders, Background Sync, CI scanning, and a three.js view.

Decisions:

- **No Next.js or Vue rewrite.** The app is React 19 + Vite on AppDeploy, and the master prompt (section 1) says not
  to replace working infrastructure to match a preferred framework. A second framework would split the codebase and
  break the AppDeploy build. three.js was added inside the existing React app instead.
- **three.js** (`three` from npm, the mrdoob/three.js project) for one feature that earns it: a turnable 3D map of
  neighbourhoods around the church (`src/three/CityMap.tsx`). It is built only from code primitives, following the
  img2threejs approach (procedural, code-only, checked by screenshot); no models or textures are downloaded. It loads
  as a separate chunk only on the two pages that use it, respects reduced motion, falls back to text without WebGL,
  and stops drawing when off screen. Only `three` core and `OrbitControls` are used.
- **Roles live in the database, defaults in code.** The lead assigns roles on `#/team`; the server reads them on every
  request. A leadership viewer is refused on every write route by default (`requireAdmin`); read routes opt in with
  `requireAdminRead`, so a new route is safe unless it is marked read-only.
- **Identity:** same contact under a different first name is never merged automatically (shared family phones).
- **Groups:** coming to a group meeting is the evidence for Integrated; adding someone to a roster is not.
- **Retention:** records are offered for review; nothing is deleted by a timer.

New tables (additive): `team_roles`, `desk_config`, `group_settings`, `memberships`, `group_sessions`, `staff_push`.
New crons: `team-reminders`, `housekeeping`. No existing table changed shape; `visitors` gains two optional fields
(`possibleMatchOf`, `memberSince`).
