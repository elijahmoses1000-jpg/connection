# Acceptance criteria

- A clean copy installs, migrates its local D1 database, runs the app, passes its tests and builds without Cloudflare credentials.
- The browser shell displays the seeded status, shows readable feedback if the API fails and can be navigated by keyboard.
- Local requests to the API return the expected JSON from D1. Unknown API routes and unsupported writes return a JSON 404.
- The built app can be packaged as one Worker plus static assets. Its production scripts require an explicit remote binding and Worker name.
- After authorization, two devices see the same updated synthetic status at the approved HTTPS URL.

## Connection Matters

Implemented and tested: CM-1 to CM-3 and CM-5 to CM-9, plus CM-13 as a Vitest suite on the three sample visitors (promptfoo is not set up). Planned: CM-4 (offline outbox), CM-10 to CM-12 and CM-14. Earlier versions of this file wrongly listed CM-4 as done. See [test results](test-results.md).

| # | Starting state | User action | Expected outcome |
|---|---|---|---|
| CM-1 | Event exists with a valid signed QR | Visitor scans and submits the connect form with consent | Visitor and consents stored in D1; vCard 3.0 built; thank-you screen offers the church vCard |
| CM-2 | Visitor already exists with the same phone or email | Visitor scans again | No duplicate visitor; attendance recorded |
| CM-3 | QR token expired or altered | Visitor opens the link | Readable error; nothing stored |
| CM-4 | No network at the venue | Visitor submits | Card kept in the IndexedDB outbox and delivered once online |
| CM-5 | CRM reachable | A visitor is stored | Person upserted in the CRM; `crm_id` saved; status `synced` |
| CM-6 | CRM unreachable | A visitor is stored | Status `failed`, shown on the volunteer board; retry succeeds later |
| CM-7 | Volunteer opens `/scan` | Scans a vCard or MECARD QR and confirms consent | Same result as CM-1, with `source=volunteer_scan` |
| CM-8 | Visitor stored | Volunteer requests a suggestion | A group with at least one reason and a welcome draft, both `proposed`; nothing sent |
| CM-9 | Proposed draft | Volunteer edits and approves | Final text stored; only now can it be sent |
| CM-10 | Push consent given, PWA installed | Volunteer is assigned a follow-up | Push arrives with a generic title; tapping opens the follow-up after sign-in |
| CM-11 | Push subscription is expired | Worker sends a push | Push service returns 404 or 410; subscription deleted |
| CM-12 | 500 fictional members loaded | Volunteer opens `/attention` | Lists people with no follow-up, overdue follow-ups, or 3+ weeks absent |
| CM-13 | Three fixed sample visitors | Suggestion tests run (`test/suggest.test.ts`) | Every match has reasons; no draft includes care notes or invented facts |
| CM-15 | A visitor's note may describe harm | Volunteer requests a suggestion | Note is not sent to AI; suggestion is rule-based and marked sensitive for a pastor |
| CM-16 | Volunteer's edited message contains offensive language | Volunteer approves | Refused with a request to reword; nothing approved |
| CM-14 | Any | Gitleaks and Semgrep run | No secrets in git; no high-severity findings |

Record the starting state, user action and expected outcome for any further requirement. Record evidence in [test results](test-results.md).
