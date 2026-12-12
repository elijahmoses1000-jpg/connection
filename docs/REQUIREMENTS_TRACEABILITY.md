# Requirements traceability (v1.5, 12 December 2026)

Status: **verified** (code, persistence, permission and a test or live check), **partial** (works, with a named gap), **missing**, **blocked** (needs something outside the code, named). Section numbers follow the master prompt. Nothing is marked verified on a passing build alone.

## 5. Roles

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Server-enforced roles, never trust a client-supplied name | partial | `backend/staff.ts` (signed PIN session), `requireAdmin` sets the actor from the token; `test/v12.test.ts` | Roles are fixed per team member in `shared/people.ts`; no role admin screen; no group-leader or read-only-leadership role yet |
| Pastoral notes restricted | verified | person route returns them only for lead/pastor; desk shows "private note exists" otherwise | Needs a live check with two PINs |
| Public guests submit, never browse | verified | only `/api/connect`, `/api/member/*` (own token) are public | |

## 6. QR onboarding, identity, attendance

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Permanent first-timer QR and fast card | verified | `src/pages/Connect.tsx`, signed tokens `backend/qr-token.ts`, QA test "Visitor sends the welcome card" | Under-60-second target not measured on devices |
| vCard sharing with manual fallback | verified | `shared/connect.ts` parse/build, `src/pages/Scan.tsx`, `test/shared.test.ts` | |
| Normalised phone, deterministic match, idempotent submit | partial | `normalizePhone`, merge by phone/email in `saveVisitor`, outbox ids in `src/outbox.ts` | Ambiguous matches merge on phone rather than going to a review queue |
| Attendance per verified service, unique, correctable with audit | verified (code) | `attendance` table with derived ids, desk check-in route, service-QR check-in, correction for lead/pastor, activity log | Live run pending the deploy |
| Offline submissions shown as pending | verified | `src/outbox.ts` | |

## 7. Lounge Assist

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Specialist capture after prayer, authenticated specialist id | verified | `POST /api/admin/lounge`, actor from the PIN session (v1.2) | |
| Restricted prayer notes | verified | stored on the visitor; never sent to AI, CRM, sheet; role-gated on read | |
| Send WhatsApp Welcome (labelled as opening WhatsApp, not delivery) and Register Next | verified | `src/desk/Lounge.tsx` | |

## 8. Rotational follow-up (Update 001)

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Windows `mon_tue_pre_midweek`, `sat_sun_pre_sunday`, `extended_care`; dated cycles | verified | `CYCLES`, `cycleId(window, week)`; counts reset weekly; tests | Service days and target are constants, not yet an admin setting |
| Missed midweek still gets Sat-Sun outreach | verified | `inWindow` includes `mon_tue_active`; test | |
| Opt-out, invalid number suppress contact | verified (code) | `contactable()`, `optouts` table, queue filter, touch route refuses; tests | |
| Lifecycle vocabulary and evidence for transitions | verified | `nextStage` (outreach only) and `attendanceStage` (check-ins only); manual attendance stages need lead/pastor | |
| Touchpoints: channel, outcome, volunteer, summary, next angle, sequence | verified | `touchSchema`, `TouchpointRec` | |
| Unique sequence and idempotent retry | verified (code) | derived touchpoint id + receipt + `db.transact` | Concurrency not load-tested live |
| 15-minute atomic claim, 409 on collision, release, expiry | verified (code) | `takeLease`, `dropLease` (conditional writes) | Two-volunteer live test pending |
| Handoff context and priority order | verified | last touch shown in `Touch.tsx`; queue sorted by fewest touches, then age | |
| Paginated queue with counts | verified | rotation route `offset`, 60 per page, counts per window | UI shows the first page |

## 9. CRM and community

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Searchable directory, unified profile, history, edits, export, deletion | verified (code) | `People.tsx`, `Person.tsx`, `PersonRecords.tsx`; edit/export/delete routes with roles and a deletion tombstone | Live run needs the access code; no archive state short of deletion |
| Visitor-to-member conversion keeps history | partial | stages keep the same record; member app profile links by id | No explicit "convert" action |
| Groups with leaders, schedules, membership | partial | `GROUPS` in `shared/people.ts`, member hubs | Groups are configuration, not editable; no capacity or group attendance |
| Children's records and guardian permission | verified (code) | `children` table, guardian consent required, care notes lead/pastor only, removed with the guardian on deletion | No separate children's-ministry role yet |
| Duplicate review and merge | verified (code) | `backend/records.ts` (tested), Records page, merge for lead/pastor that keeps the careful consent and repoints history | Merge cannot be undone; the folded record is kept as a trail |

## 10. Events

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Create services/events with QR | verified | `src/desk/Events.tsx` | |
| Recurrence, RSVP, cancellations | verified (code) | weekly series up to 12, cancel for lead/pastor, member sign-ups one per member per event | Event reminders by push are not built yet |
| Disengagement indicators with human review | verified | "gone quiet" list from attendance patterns, transparent rule | Threshold not configurable in the UI |

## 11. Broadcasts and push

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Audience, preview, approval, once-only send | verified (code) | `src/desk/Broadcasts.tsx`, send by lead/pastor, conditional draft-to-sending | Scheduling for later is not built; quiet hours block instead |
| Quiet hours, consent, dedupe, delivery states | verified (code) | `inQuietHours`, push only to members who turned it on, counts accepted/failed/expired/no device | |
| Real Web Push | partial | VAPID push since v1.0; notice text fetched by the service worker | Not yet seen arriving on a physical phone |
| AI-generated images with review, storage, alt text, caps, text fallback | verified (code) | `makeImage` in `backend/llm.ts`, storage `broadcasts/`, daily cap | **Blocked** until `OPENAI_API_KEY` is entered |
| WhatsApp/SMS automation | blocked | manual `wa.me` links only | Needs an approved provider and templates |

## 12. AI layer

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Provider adapter, timeouts, caps, fallback | verified (code) | `backend/openai.ts`, `backend/llm.ts`, `test/v12.test.ts` | **Blocked** for live OpenAI until the key is entered; AppDeploy model works now |
| Matching validated against real groups | verified | `backend/logic.ts` refuses unknown group ids; rule fallback | |
| Drafts, handoff angles, insights | verified | welcome drafts, Daily Dose, growth report, broadcast drafts | |
| No pastoral data to AI; prompt-injection care | verified | prompts built from allowed fields; notes redacted (`checkText`); labelled-line outputs | |
| OpenAI moderation for hub posts | verified (code) | `checkPost` runs it first when a key is set | Live once the key is set |

## 13. Analytics and Sheets

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Role-scoped dashboards from real queries | verified (code) | `Leaders.tsx`, `analytics()`, Retention page; v1.5 Command centre `src/desk/Crm.tsx` over `backend/crm-metrics.ts`: time to first contact, 36h and 72h marks, attempted vs successful vs confirmed, cycle completion, verified later attendance, channels, team, areas, ranges in Lagos time, definitions on the page; `test/crm-metrics.test.ts` | Live run with a PIN session pending |
| Read-only Sheets mirror every 2 hours, no pastoral fields | blocked | `syncLeadershipSheet`, `cron.json` | Needs `SHEET_WEBHOOK_URL`; untested against a real sheet |

## 14. PWA

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Manifest, icons, service worker updates | verified (code) | `public/manifest.webmanifest`, `public/sw.js` (cache v4), PNG icons 192, 512, maskable and apple-touch in `public/resources/` (v1.5) | Install not yet tried on a real phone |
| IndexedDB outbox with idempotency and states | verified | `src/outbox.ts` | Background Sync not used; foreground retry only |

## 15. Security and privacy

| Requirement | Status | Evidence | Gap |
|---|---|---|---|
| Secrets in the secret store | verified | AppDeploy secrets; none in the repo | |
| Rate limits and abuse protection | verified | per-address limits on the card, member sign-up/sign-in and staff PIN routes (live: 429 on the 11th try), PIN lockouts, size limits | Limits fail open if the counter is unavailable, by design |
| Audit of sensitive changes | verified (code) | activity log per person; v1.5 Audit trail `src/desk/Audit.tsx`, `POST /api/admin/audit` (lead and pastor only, searchable, CSV), `auditView` tested | Reads of sensitive records are not yet logged, only changes |
| NDPA notices, retention, deletion | partial | `src/pages/Privacy.tsx` | Retention jobs and deletion workflow missing; legal review needed |
