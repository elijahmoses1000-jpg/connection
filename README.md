# Connection

**Connection Matters**, TWB AI Hackathon 2026, Challenge 02: "From first visit to real belonging". The WaterBrook Church, Ikoyi.

A first-time visitor scans a QR code and says hello in a three-step welcome card on their phone. The welcome team works from **This week**: new visitors to welcome, follow-ups due, people who have gone quiet and care requests for a pastor. For each person, AI suggests a group with reasons and drafts a message in their own words; a named volunteer edits and approves it, sends it themselves on WhatsApp, and assigns the next follow-up. Nothing reaches a visitor without a person approving it.

- **Live app:** https://connection-matters-7iek5k.v2.appdeploy.ai/ (AppDeploy app `connection-matters-7iek5k`)
- **Try the visitor card:** open the live app and click **Try the visitor card**. Use fictional details only.
- **Welcome desk:** **Open the welcome desk**, enter the access code the team lead set (`ADMIN_TOKEN`), and choose who is at the desk. **Sunday demo** walks through the five things the brief asks to show, and loads the three sample visitors and 500 fictional members.

The build plan and supporting open-source tools are in [docs/build.md](docs/build.md) and [docs/build.pdf](docs/build.pdf). Status and next steps are in [HANDOFF.md](HANDOFF.md). Design rules are in [docs/design.md](docs/design.md).

## How the code is laid out

| Folder | What is in it |
|---|---|
| `src/` | React app. Public: `#/`, `#/connect`, `#/privacy`. Welcome desk (`src/desk/`): `#/desk` (This week), `#/people`, `#/person`, `#/groups`, `#/events`, `#/scan`, `#/demo` |
| `backend/` | AppDeploy backend: routes (`index.ts`), group matching and AI answer checks (`logic.ts`), Twenty CRM sync (`crm.ts`), signed QR links (`qr-token.ts`) |
| `shared/` | Used by both: the connect-card schema, phone normalising, vCard builder and parser, the word filter, and `people.ts` (volunteers, groups, the first-30-days stages, the 500 simulated members and how "gone quiet" is spotted) |
| `tests/tests.json` | AppDeploy's browser QA tests |
| `test/` | Local Vitest unit tests (three sample visitors, AI answer parsing, check-ins, privacy of the prompt, quiet detection, assignment, CRM mapping, QR tokens, word filter) |
| `docs/` | Brief, plan, design rules, acceptance criteria, test results, and `repositories.json` (the 100 repositories and how this app uses each) |

The `backend/realtime*.ts` files come from the AppDeploy template and are not used by the app yet.

## Run locally

Node 24. The AppDeploy backend runs only on AppDeploy, so local development points the frontend at the deployed backend.

```sh
npm install
npm test                 # unit tests
npm run typecheck
VITE_API_BASE=https://api-v2.appdeploy.ai/app/connection-matters-7iek5k npm run dev
npm run check:repos      # checks all 100 repositories in docs/build.md still exist
```

`npm run build` is what AppDeploy runs. `npm run build:local` builds with a local stand-in for `@appdeploy/client` (`types/appdeploy-client-local.ts`).

## Configuration (AppDeploy secrets)

| Secret | Needed for | Without it |
|---|---|---|
| `ADMIN_TOKEN` | The welcome desk access code | The desk says it is not set up yet |
| `QR_SIGNING_KEY` | Signing QR links | A random key is made once and kept in the backend-only `settings` table |
| `CRM_BASE_URL`, `CRM_API_KEY` | Twenty CRM sync (https only) | CRM shows "No CRM set up" |
| (none) | Web push: VAPID keys are made once and kept in the backend-only `settings` table | |
| `SHEET_WEBHOOK_URL` | The read-only leadership Google Sheet, refreshed every 2 hours (a `script.google.com` web app; see `docs/leadership-sheet.md`) | The sync is skipped |

AI suggestions use AppDeploy's built-in AI, so no AI key is held by the app. If the AI fails or its answer is cut off, simple matching rules take over and the volunteer is told.

## Deploying

The source on AppDeploy and this repository are the same files, byte for byte. Do not reformat files locally. Deploy changed files to AppDeploy exactly as they are in the repository; if AppDeploy reports a `source_normalization` change, read those files back with `src_read` and commit them, so the two never drift.
