# Connection

**Connection Matters**, TWB AI Hackathon 2026, Challenge 02: "From first visit to real belonging". The WaterBrook Church, Ikoyi.

Team JETS: Emmanuel, Joshua, Dr. Josephine, Elijah Moses and Chukwudi.

**The problem**, from the brief: Chidi visits after moving to Lagos, fills in a welcome card and goes home. Nobody calls. He visits twice more, sits in the same seat and leaves early. Six months later he says he never really "got in". Connection makes sure the week after Sunday does not lose people like Chidi.

**What it does.** For TWB's Red Carpet team, Connection keeps every first-timer on one shared record, from the welcome card to a group. A first-timer scans a QR code and fills a one-minute card (or a volunteer fills it in the lounge). The team works the Mon–Tue and Sat–Sun call waves, claims a person so no one calls twice, and leaves a handoff note for the next caller. AI suggests a real TWB group with reasons and drafts the welcome; a named volunteer edits, approves and sends it from their own WhatsApp. Nothing reaches a visitor without a person approving it.

- **Live app:** https://twbconnect.vercel.app (frontend) and https://connection-matters-7iek5k.v2.appdeploy.ai/ (AppDeploy app `connection-matters-7iek5k`, which also runs the backend)
- **Try the visitor card:** open the live app and click **Try the visitor card**. Use fictional details only.
- **Welcome desk:** **Open the welcome desk**, enter the access code (`ADMIN_TOKEN`), and sign in with a volunteer PIN. **Sunday demo** loads sample visitors and 500 fictional members with 12 weeks of made-up attendance.

## What is in the app

| Area | What it does |
|---|---|
| Welcome card and lounge assist | QR card on the guest's phone, or a volunteer registers a lounge guest. Returning guests check in with one tap. |
| Rotation | Mon–Tue and Sat–Sun waves with 3 touchpoints each, claims, handoff notes and a recommended next angle. |
| Church CRM (built in, connected) | People, Records, duplicates and merge, Audit, CSV exports and the **Command centre**: time to first contact, first touch within 36 hours, card-to-community flow, waves, outcomes, team load, neighbourhoods and a 12-week trend. Every card, call, stage change and group join lands in the same record as it happens. A copy to [Twenty CRM](https://github.com/twentyhq/twenty) starts once `CRM_BASE_URL` and `CRM_API_KEY` are set. |
| AI with a person in the loop | Group suggestions with reasons, welcome and check-in drafts, broadcast drafts and the leaders' report from counts. OpenAI when `OPENAI_API_KEY` is set, then AppDeploy's model, then plain rules; answers in labelled lines, checked before use. |
| Member app | Hubs, CareX (the hub host), Daily Dose, events and RSVPs, church notices, neighbourhood map (area centres only), "Talk to a pastor", web push. Languages: English, Naija Pidgin, Yorùbá, Igbo, Hausa. |
| CareX, personalised | Each reply knows the member's interests, work, hubs joined, journey stage, visits, weeks in the app and the next events. Prayer and care messages go to a person, never to the AI. |
| Voice notes | Hold to talk in note boxes. Speech turns into text on the device (no speech server), with clean-up ported from [Handy](https://github.com/cjpais/handy) (MIT). English tries Nigerian English first; for Pidgin, Yorùbá, Igbo and Hausa the app shows how much open speech data exists, from the [AfriSpeech Selector](https://github.com/AfriSpeech/afrispeech-selector) catalogue (CC-BY-4.0), when the phone has no on-device model yet. |
| Works offline | The service worker keeps the whole app shell. Recent pages are saved on the phone without codes, tokens or prayer and pastoral fields, and open with no signal. Calls, follow-ups, stage changes, lounge cards, RSVPs and check-ins wait on the phone and send when the signal returns. Signing out clears it. |
| Church games and leaderboard | A **Play** tab in the member app with ten games, ideas from [ZapX](https://zapx.verionx.org): **Verse Maze** (collect today's verse in order; the same maze for everyone that day; send a friend your time to beat), **Sunday Quiz** (five questions a week on the Bible and life at TWB), **Connect Bingo** (nine real ways to know people this week) and **Hub Room** (a live quiz for a hub meeting: one phone hosts, everyone joins with a five-letter code), plus six that are new every day and the same for everyone that day: **Verse Builder**, **Who Am I?**, **Pairs** (people who stood by each other), **Books in Order**, **True or False** (sixty seconds) and **Daily Dare** (one small real-life act; nothing about who you reached is saved). The first go at a daily game each day scores. The server scores every game. Points go to the player's hub in a monthly **Hub Cup**, with hub streaks, and a **leaderboard** of players this week and this month (first names only; anyone can hide their name). Every game but Hub Room works offline. Game counts show on the person's CRM record and help CareX; answers and times stay out. |
| Import and export | **Import and export** on the desk (`#/data`). The lead or the pastor brings in the list the follow-up team already keeps, from **Excel (.xlsx), CSV, Word (.docx) or PDF**. The file is read in the browser and never uploaded; the desk guesses each column (changeable), shows a preview with any problem rows, and each row goes through the same checks as the welcome card. Someone already on the desk with the same phone or email is left as they are. Notes and prayer columns are never imported. Exports of people or follow-ups come out as **Excel, CSV, Word or PDF**, first names only, with no phone numbers, emails, notes or prayer requests, and each import and export is written in the audit log. A ready-made Excel or CSV template is on the page. |
| Install the app | An **Install app** button on the site, the member app and the desk. Chrome, Edge and Samsung Internet show their own install prompt; on iPhone, iPad, Safari on a Mac and Firefox it shows that browser's steps. Every screen fits phones from 320 px wide, with no sideways scrolling and no zoom when a field is tapped on iPhone. |
| Team members | The lead adds a new team member on the Team page (name, area, desk role, groups for a group leader). They choose their own PIN the first time they sign in. When someone leaves, their name stays on past work, their PIN is removed and their open follow-ups move to others. They can be brought back. |
| Leadership sheet | A read-only Google Sheet refreshed every 2 hours, counts only. |

**What is simulated:** the 500 members and their attendance, and the sample visitors. The Twenty copy and the leadership sheet need TWB's own keys.

**Practical test case:** a TWB member who knows the follow-up system walked us through it as it runs today (lounge, paper card, Google Sheet, callers ticking a box). Waves, handoff notes, lounge assist, the leadership sheet and one-tap return were built from that. See [docs/twb-alignment.md](docs/twb-alignment.md).

**Pitch:** the 5-slide deck and the demo video are in [pitch/deliverables](pitch/deliverables), with sources in [pitch/deliverables/narration-script.md](pitch/deliverables/narration-script.md).

The build plan and supporting open-source tools are in [docs/build.md](docs/build.md) and [docs/build.pdf](docs/build.pdf). Status and next steps are in [HANDOFF.md](HANDOFF.md). Design rules are in [docs/design.md](docs/design.md).

## How the code is laid out

| Folder | What is in it |
|---|---|
| `src/` | React app with hash routes. Public: `#/`, `#/connect`, `#/privacy`, `#/join`. Desk (`src/desk/`): `#/desk`, `#/rotation`, `#/lounge`, `#/people`, `#/person`, `#/groups`, `#/events`, `#/crm`, `#/records`, `#/audit`, `#/leaders`, `#/broadcasts`, `#/team`. Member app (`src/member/`): `#/app`, games at `#/app/play`. Offline layer: `src/offline.ts`, `src/components/OfflineBar.tsx`, `public/sw.js`. Voice notes: `src/components/Dictate.tsx` |
| `backend/` | AppDeploy backend: routes (`index.ts`), AI with fallbacks (`llm.ts`), group matching and answer checks (`logic.ts`), CareX and post checks (`carex.ts`), Command centre numbers (`crm-metrics.ts`), Twenty CRM copy (`crm.ts`), signed QR links (`qr-token.ts`), push (`push.ts`) |
| `shared/` | Used by both: the connect-card schema, phone normalising, vCard builder and parser, the word filter, `people.ts` (volunteers, groups, journey stages, call waves, the 500 simulated members), `member.ts` (languages, areas), `dictation.ts` (voice-note clean-up) and `speech-data.ts` (voice-note languages) and `games.ts` (the ten games, their scoring and the Hub Cup) |
| `tests/tests.json` | AppDeploy's browser QA tests |
| `test/` | Local Vitest unit tests (142): sample visitors, AI answer parsing, privacy of prompts, waves, Command centre numbers, CRM mapping, QR tokens, push auth, word filter, voice-note clean-up, the offline cache, game scoring and adding team members |
| `pitch/` | Deck and video sources (`deck-and-video/`) and the finished files (`deliverables/`) |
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
| `OPENAI_API_KEY` | OpenAI for suggestions, drafts and CareX | AppDeploy's built-in model, then plain rules |
| `CRM_BASE_URL`, `CRM_API_KEY` | The copy to Twenty CRM (https only) | Records stay in the built-in church CRM only |
| (none) | Web push: VAPID keys are made once and kept in the backend-only `settings` table | |
| `SHEET_WEBHOOK_URL` | The read-only leadership Google Sheet, refreshed every 2 hours (a `script.google.com` web app; see `docs/leadership-sheet.md`) | The sync is skipped |

If the AI fails or its answer is cut off, simple matching rules take over and the volunteer is told. Prayer and care notes are never sent to a model, the CRM, logs or a push.

## Deploying

The source on AppDeploy and this repository are the same files, byte for byte. Do not reformat files locally. Deploy changed files to AppDeploy exactly as they are in the repository; if AppDeploy reports a `source_normalization` change, read those files back with `src_read` and commit them, so the two never drift.
