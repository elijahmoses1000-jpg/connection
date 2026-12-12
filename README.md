# Connection

**Connection Matters**, TWB AI Hackathon 2026, Challenge 02: "From first visit to real belonging". The WaterBrook Church, Ikoyi.

A first-time visitor scans a QR code and fills in a "Hello, my first name is" welcome card. A welcome volunteer sees them on the desk, gets a suggested group with reasons and a draft welcome message, edits it, approves it, and sends it themselves on WhatsApp. Nothing reaches a visitor without a named person approving it.

- **Live app:** https://connection-matters-7iek5k.v2.appdeploy.ai/ (AppDeploy app `connection-matters-7iek5k`)
- **Try the visitor card:** open the live app and click **Try the visitor card**. Use fictional details only.
- **Welcome desk:** **Open the welcome desk**, then the access code the team lead set (`ADMIN_TOKEN`).

The build plan and the 100 supporting open-source repositories are in [docs/build.md](docs/build.md) and [docs/build.pdf](docs/build.pdf). Status and next steps are in [HANDOFF.md](HANDOFF.md). Design rules are in [docs/design.md](docs/design.md).

## How the code is laid out

| Folder | What is in it |
|---|---|
| `src/` | React app. Hash routes: `#/connect`, `#/admin`, `#/review`, `#/scan`, `#/privacy` |
| `backend/` | AppDeploy backend: routes (`index.ts`), group matching and AI answer checks (`logic.ts`), Twenty CRM sync (`crm.ts`), signed QR links (`qr-token.ts`) |
| `shared/` | Used by both: the connect-card schema, phone normalising, vCard builder and parser, and the word filter |
| `tests/tests.json` | AppDeploy's browser QA tests |
| `test/` | Local Vitest unit tests (three sample visitors, AI answer parsing, privacy of the prompt, CRM mapping, QR tokens, word filter) |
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

AI suggestions use AppDeploy's built-in AI, so no AI key is held by the app. If the AI fails or its answer is cut off, simple matching rules take over and the volunteer is told.

## Deploying

The source on AppDeploy and this repository are the same files (AppDeploy formats code with Prettier: single quotes, `arrowParens: avoid`, `trailingComma: es5`). After changing code, deploy the changed files with AppDeploy and push the same commit here.
