# Single source of truth for the 100 repositories. build.md and build.pdf are both generated from this file.
# Tier: Core = install for the Sunday demo; Add = recommended next; Option = alternative or stretch.
# Fields: (repo, tier, what it does, how it fits the Connection scope, install)

SECTIONS = [
("A. Core stack (already in the full-stack starter, or a direct extension of it)", [
("honojs/hono","Core","Small, fast web framework built on Web Standards. Runs on Cloudflare Workers.","Already the starter's API layer. Hosts /api/connect, push subscription, CRM sync and AI endpoints on the same origin as the PWA.","in starter (`npm i hono`)"),
("facebook/react","Core","UI library for building interfaces from components.","The starter's front end. Renders the connect card, the volunteer review queue and the 'needs attention this week' board.","in starter"),
("vitejs/vite","Core","Front-end build tool and dev server.","The starter's bundler. vite-plugin-pwa hooks into it to emit the web manifest and service worker.","in starter"),
("cloudflare/workers-sdk","Core","Wrangler CLI, local Workers runtime, D1 migrations, secrets and deploys.","Deploys Worker plus assets, runs the D1 migrations for visitors, consents and push subscriptions, schedules the weekly Cron Trigger and stores VAPID, CRM and AI keys as secrets.","in starter (`wrangler`)"),
("vitest-dev/vitest","Core","Vite-native test runner.","The starter already runs Workers Vitest tests against isolated D1. Extend them to /api/connect validation, the vCard builder and the CRM field mapping.","in starter"),
("microsoft/TypeScript","Core","Typed superset of JavaScript.","Shared types (Visitor, Match, FollowUp, PushSubscription) between the PWA and the Worker.","in starter"),
("colinhacks/zod","Core","TypeScript-first schema validation.","One schema validates the connect form in the browser and again in the Worker. Also validates the AI's structured output (group match and reasons) before anyone sees it.","`npm i zod`"),
("honojs/middleware","Core","Official third-party middleware for Hono, including the Zod validator.","Server-side validation of every write route, which the starter's acceptance criteria ask for.","`npm i @hono/zod-validator`"),
("drizzle-team/drizzle-orm","Add","TypeScript ORM with Cloudflare D1 support; drizzle-kit generates SQL migrations.","Typed queries for visitors, groups and follow-ups. drizzle-kit writes ordered SQL files, which keeps the starter's 'schema changes as ordered SQL migrations' rule.","`npm i drizzle-orm` and `npm i -D drizzle-kit`"),
("TanStack/query","Add","Server-state fetching, caching and retries for React.","Keeps volunteer dashboards fresh and retries failed calls on weak church Wi-Fi.","`npm i @tanstack/react-query`"),
("TanStack/router","Add","Type-safe client-side router.","Routes /connect, /scan, /queue, /attention and /admin/events. The Worker's SPA fallback already serves these paths.","`npm i @tanstack/react-router`"),
]),
("B. Progressive Web App and offline", [
("vite-pwa/vite-plugin-pwa","Core","Zero-config PWA for Vite: manifest, service worker, update prompt.","Turns the starter into an installable PWA. Use the injectManifest strategy so your own service worker can handle push and notificationclick.","`npm i -D vite-plugin-pwa`"),
("GoogleChrome/workbox","Core","Service-worker libraries: precaching, runtime caching, background sync.","Offline app shell for the venue. A BackgroundSync queue replays connect-card submissions when the signal returns (Chromium only; retry on next open elsewhere).","`npm i workbox-window` (the rest comes with vite-plugin-pwa)"),
("jakearchibald/idb","Core","Tiny promise wrapper around IndexedDB.","Stores pending connect cards and the volunteer's draft queue on the device until they reach the Worker.","`npm i idb`"),
("dexie/Dexie.js","Option","Fuller IndexedDB wrapper with live queries.","Use instead of idb if volunteers need offline search across the 500-member demo set.","`npm i dexie`"),
("pwa-builder/PWABuilder","Option","Audits a PWA and packages it for Google Play, Microsoft Store and iOS.","After the hackathon, ship the same PWA to the Play Store as a Trusted Web Activity. Use the pwabuilder.com web tool; the npm CLI has not been updated since 2024.","web tool at pwabuilder.com"),
("elegantapp/pwa-asset-generator","Add","Generates manifest icons and iOS splash screens from one logo.","Produces the icons and splash images for 'Add to Home Screen', which iOS needs before it allows web push.","`npx pwa-asset-generator logo.svg public/icons`"),
]),
("C. Push notifications", [
("block65/webcrypto-web-push","Core","Web Push (VAPID signing and payload encryption) using only WebCrypto.","Sends push messages from the Cloudflare Worker, where Node-specific crypto libraries may not run.","`npm i @block65/webcrypto-web-push`"),
("web-push-libs/web-push","Core","Reference Node.js Web Push library and CLI.","Generates the VAPID key pair (`npx web-push generate-vapid-keys`) and sends test pushes from a laptop.","`npm i -D web-push`"),
("novuhq/novu","Option","Notification infrastructure: workflows, in-app inbox, email, SMS, push, digests.","For when notifications go beyond web push: SMS or WhatsApp providers, a volunteer inbox, digests.","self-host with Docker; SDK `npm i @novu/api`"),
("binwiederhier/ntfy","Option","Simple HTTP pub/sub push notifications to phone or desktop.","Zero-setup alerts to the welcome-team lead ('3 new first-timers at 2nd service') during the demo.","`docker run -p 80:80 binwiederhier/ntfy serve`"),
("firebase/firebase-js-sdk","Option","Firebase JavaScript SDK, including Cloud Messaging.","Fallback channel if the PWA is later wrapped as a native app. The SDK is open source but FCM is a Google service, so disclose it.","`npm i firebase`"),
]),
("D. QR code and vCard", [
("zpao/qrcode.react","Core","React component that renders QR codes as SVG or canvas.","The admin screen renders the signed event QR for print, slides or the projector.","`npm i qrcode.react`"),
("soldair/node-qrcode","Add","QR generator for Node and browser: PNG, SVG, data URL, terminal.","Batch-generates printable QR files for flyers, seat cards and banners, server-side if needed.","`npm i qrcode`"),
("kozakdenys/qr-code-styling","Option","Styled QR codes with logo, colours and dot shapes.","Branded TWB QR for banners. Keep error-correction level H when you add a logo.","`npm i qr-code-styling`"),
("mebjas/html5-qrcode","Add","Camera QR and barcode scanner for the browser.","The /scan page where a volunteer reads a visitor's own vCard QR (flow B).","`npm i html5-qrcode`"),
("yudielcurbelo/react-qr-scanner","Option","React scanner component using the native BarcodeDetector with a fallback.","React-friendly alternative to html5-qrcode for /scan.","`npm i @yudiel/react-qr-scanner`"),
("zxing-js/library","Option","TypeScript port of the ZXing barcode library.","Decodes a QR from an uploaded photo, such as a business card.","`npm i @zxing/library`"),
("Sec-ant/zxing-wasm","Option","ZXing-C++ compiled to WebAssembly; reads and writes codes.","Faster, more robust decoding of dense vCard QRs in poor light.","`npm i zxing-wasm`"),
("enesser/vCards-js","Add","Builds vCard (.vcf) strings.","Builds the visitor's vCard that goes to the CRM and the church's vCard the visitor saves to their phone. vCard 3.0 is also short enough to hand-roll if the library gives trouble on Workers.","`npm i vcards-js`"),
]),
("E. Open-source CRM (where visitor records land)", [
("twentyhq/twenty","Core","Modern open-source CRM with custom objects, REST and GraphQL APIs, webhooks and workflows.","Recommended target CRM. The Worker upserts each consented visitor as a Person with source, first-visit date and consent flags; Twenty webhooks send changes back.","self-host with Docker Compose (see repo docs)"),
("ChurchCRM/CRM","Add","Church management: people, families, groups, Sunday school, event check-in.","Church-native alternative. Maps straight onto families, groups and attendance. PHP and MySQL.","Docker or PHP hosting (see repo docs)"),
("SparkDevNetwork/Rock","Option","Rock RMS: church relationship management with connection requests, groups and workflows.","Closest match to connection-ministry processes. Heavier (.NET, SQL Server, Windows/IIS) and under the Rock Community License, so check the terms.","Windows/IIS installer (see rockrms.com)"),
("civicrm/civicrm-core","Option","Nonprofit CRM: contacts, events, memberships, mailings, case management.","Strong on events and follow-up 'cases'. Runs inside WordPress, Drupal, Backdrop or Standalone.","via WordPress/Drupal or CiviCRM Standalone"),
("monicahq/monica","Option","Personal relationship manager: notes, reminders, life events.","A model for being known, not just seen. Suits a small-group leader's view of their people.","Docker"),
("espocrm/espocrm","Option","Lightweight CRM with REST API, workflows and an entity manager.","PHP alternative to Twenty with a good API and role permissions.","Docker"),
("krayin/laravel-crm","Option","Laravel CRM with a leads pipeline, web forms and email parsing.","Treats first-timers as a pipeline (new, contacted, coffee, group) on a Kanban board.","`composer create-project krayin/laravel-crm`"),
("frappe/crm","Option","Frappe CRM: leads, notes, tasks, calls, WhatsApp and Twilio integrations.","Task assignment for follow-ups, with call and WhatsApp hooks built in.","`bench get-app crm`"),
("marmelab/atomic-crm","Option","CRM built with react-admin and Supabase.","A React codebase to fork if you would rather own the CRM UI in the same stack.","clone and follow the README"),
("chatwoot/chatwoot","Option","Omnichannel shared inbox: web chat, email, WhatsApp and more.","Volunteers reply to visitors from a shared inbox instead of personal phones, so conversations survive volunteer turnover.","Docker"),
("mautic/mautic","Option","Marketing automation: segments, campaigns, email journeys.","Automates the first-30-days journey (day 1 welcome, day 7 coffee invite, day 21 group nudge), with content approved by a person.","Docker"),
]),
("F. Integration, workflow and backend", [
("n8n-io/n8n","Add","Workflow automation with hundreds of integrations and AI nodes.","No-code bridge from a Worker webhook to Twenty, ChurchCRM or Google Sheets, so non-developers can change routing. Fair-code (Sustainable Use License), not OSI open source.","`npx n8n` or Docker"),
("activepieces/activepieces","Option","Open-source (MIT core) automation builder with MCP support.","OSI-licensed alternative to n8n for the same QR-to-CRM bridge.","Docker"),
("inngest/inngest","Option","Durable step functions with retries, waits and schedules.","Reliable multi-step follow-up: sync to CRM, draft with AI, wait for approval, remind if nobody follows up in 48 hours.","`npm i inngest`; dev server `npx inngest-cli@latest dev`"),
("triggerdotdev/trigger.dev","Option","Background jobs and AI tasks in TypeScript with retries and observability.","Long-running batch jobs such as re-matching all 500 demo members.","`npx trigger.dev@latest init`"),
("nocodb/nocodb","Option","Spreadsheet interface over SQL databases.","Gives welcome volunteers a familiar grid of visitors without you building admin screens.","Docker"),
("supabase/supabase","Option","Postgres platform: auth, storage, realtime, pgvector.","For when you outgrow D1 or want realtime volunteer boards and vector search in one place.","`npx supabase init`"),
("pocketbase/pocketbase","Option","Single-binary backend: SQLite, auth, realtime, admin UI.","Self-hosted backend for a church with no cloud budget.","download the binary from Releases"),
("formbricks/formbricks","Option","Open-source surveys and forms.","Post-visit 'how was your first Sunday?' pulse and a 30-day belonging survey to measure impact.","Docker"),
]),
("G. AI layer (matching, understanding people's own words, drafting)", [
("vercel/ai","Core","Provider-agnostic AI SDK for TypeScript: text, structured output, tool calls.","generateObject with a Zod schema returns group matches with reasons, and welcome drafts, from inside the Worker. Swap model providers without a rewrite.","`npm i ai`"),
("anthropics/anthropic-sdk-typescript","Add","Official TypeScript SDK for the Claude API.","Direct model access for match reasoning and warm message drafting. The key lives in a Worker secret.","`npm i @anthropic-ai/sdk`"),
("cloudflare/agents","Add","Agents SDK for stateful agents on Workers and Durable Objects, with scheduling.","A follow-up agent per visitor that schedules check-ins and pauses for human approval, on the same platform as the starter.","`npm i agents`"),
("mastra-ai/mastra","Option","TypeScript agent framework: workflows, memory, evals, RAG.","Models match, draft and approve as an explicit workflow with evals built in.","`npm create mastra@latest`"),
("langchain-ai/langchainjs","Option","LLM application framework for JavaScript.","Retrieval over group descriptions and summaries of a visitor's own words.","`npm i langchain`"),
("modelcontextprotocol/typescript-sdk","Option","Build Model Context Protocol servers and clients.","Exposes read-only tools (list groups, who needs attention) so an AI assistant can query the system safely.","`npm i @modelcontextprotocol/sdk`"),
("ollama/ollama","Option","Run open models locally.","Privacy-first mode: matching and drafting on a church laptop, so visitor text never leaves the building. Also good for offline demos.","installer from ollama.com"),
("huggingface/transformers.js","Option","Run Transformer models in the browser or Node.","Computes embeddings of 'what are you hoping to find?' on the device, without sending the text to a third party.","`npm i @huggingface/transformers`"),
]),
("H. Responsible AI, evaluation and privacy", [
("promptfoo/promptfoo","Core","Test and red-team LLM prompts with assertions.","Proves 'show three sample visitors and explain each match'. Regression tests check that drafts never invent facts, misquote scripture or leak care notes.","`npx promptfoo@latest init`"),
("langfuse/langfuse","Add","LLM observability: traces, prompt versions, evals, human scores.","Logs every AI suggestion with the volunteer's approve, edit or reject decision. That log is your evidence for 'how you checked it is right'.","Docker; SDK `npm i langfuse`"),
("microsoft/presidio","Add","Detects and anonymises PII in text.","Strips names, phone numbers and addresses before text reaches an LLM or a log, enforcing the 'care notes stay private' guardrail.","`pip install presidio-analyzer presidio-anonymizer`"),
]),
("I. Search, matching and deduplication", [
("krisk/Fuse","Core","Lightweight fuzzy search in JavaScript.","Catches duplicates when the same visitor scans twice or a volunteer re-enters them, before a second CRM record is created.","`npm i fuse.js`"),
("meilisearch/meilisearch","Add","Typo-tolerant search engine.","Volunteers find 'Chidi from Lekki' instantly despite spelling variants of names.","Docker"),
("pgvector/pgvector","Option","Vector similarity search inside Postgres.","Stores member and group embeddings for semantic matching once you move to Postgres or Supabase. Cloudflare Vectorize is the equivalent next to D1.","`CREATE EXTENSION vector;` on Postgres"),
("qdrant/qdrant","Option","Vector database with payload filtering.","Semantic matching with hard filters such as area, life stage and meeting day.","`docker run -p 6333:6333 qdrant/qdrant`"),
]),
("J. Messaging and human-reviewed follow-up", [
("ueberdosis/tiptap","Add","Headless rich-text editor framework.","Volunteers edit the AI's welcome draft before sending. This is the human-review guardrail made visible.","`npm i @tiptap/react @tiptap/pm @tiptap/starter-kit`"),
("resend/react-email","Add","Build emails with React components.","Welcome and coffee-chat emails built from the same components as the PWA.","`npm i react-email` (the old `@react-email/components` package is deprecated)"),
("knadh/listmonk","Option","Self-hosted newsletter and mailing-list manager.","An opt-in newcomers' newsletter without paid email tools.","Docker or single binary"),
]),
("K. Neighbourhood map (the far-out direction)", [
("Leaflet/Leaflet","Option","Mobile-friendly interactive maps.","Shows clusters of members near Ikoyi, Lekki or Yaba for rides, meals and support.","`npm i leaflet`"),
("PaulLeCam/react-leaflet","Option","React components for Leaflet.","Drop-in map component for the React PWA.","`npm i react-leaflet`"),
("maplibre/maplibre-gl-js","Option","WebGL vector maps.","Smoother vector maps as the map grows; works with open tiles and no paid token.","`npm i maplibre-gl`"),
("uber/h3-js","Add","Hexagonal geospatial index.","Privacy-preserving neighbourhoods: store an H3 cell instead of a home address, then match people in the same or adjacent cells.","`npm i h3-js`"),
]),
("L. Events, scheduling and check-in", [
("calcom/cal.com","Add","Open scheduling infrastructure.","The welcome message links to a coffee-chat booking with a host, embedded in the PWA.","self-host, or embed with `npm i @calcom/embed-react`"),
("HiEventsDev/hi.events","Option","Event management and ticketing with QR check-in.","Registration for a newcomers' lunch or discovery class, with check-in and attendee export to the CRM.","Docker"),
("pretix/pretix","Option","Mature ticketing system with check-in apps.","Large events such as conferences and retreats, with offline check-in.","Docker or pip"),
]),
("M. UI, UX and accessibility", [
("tailwindlabs/tailwindcss","Add","Utility-first CSS framework.","Fast, consistent mobile-first UI.","`npm i -D tailwindcss @tailwindcss/vite`"),
("shadcn-ui/ui","Add","Accessible React components you copy into your codebase.","Cards, dialogs, forms and data tables for the volunteer dashboard. You own the code.","`npx shadcn@latest init`"),
("radix-ui/primitives","Option","Unstyled, accessible UI primitives.","Keyboard and screen-reader support, which the starter's acceptance criteria require. shadcn/ui is built on these.","`npm i radix-ui`"),
("react-hook-form/react-hook-form","Add","Fast form state and validation for React.","The 30-second connect form, using the Zod resolver; light enough for low-end Android phones.","`npm i react-hook-form @hookform/resolvers`"),
("TanStack/table","Add","Headless table and datagrid logic.","Sortable, filterable 'needs attention this week' list across 500 members.","`npm i @tanstack/react-table`"),
("recharts/recharts","Add","Charting library for React.","Shows the team's week getting easier: time to first contact, follow-ups done, visitors returning.","`npm i recharts`"),
("lucide-icons/lucide","Option","Consistent open-source icon set.","Icons for the connect card, queue and dashboard.","`npm i lucide-react`"),
("i18next/react-i18next","Option","Internationalisation for React.","Welcome text in English plus Yoruba, Igbo, Hausa or Pidgin.","`npm i react-i18next i18next`"),
]),
("N. Auth, sample data, analytics and monitoring", [
("better-auth/better-auth","Add","TypeScript auth framework: email OTP, passkeys, roles.","Volunteer and staff sign-in with roles (welcome volunteer, group leader, pastor). Visitors need no account. Check the adapter docs for D1.","`npm i better-auth`"),
("faker-js/faker","Core","Generates realistic fake data.","Creates the 500 fictional members for 'Push further' with Nigerian locales (`en_NG`, `yo_NG`), meeting the 'fictional data only' rule.","`npm i -D @faker-js/faker`"),
("PostHog/posthog","Option","Product analytics: funnels, feature flags, session replay.","Funnel from scan to submit to push opt-in to follow-up. Turn session replay off on forms with personal data.","`npm i posthog-js`"),
("umami-software/umami","Option","Privacy-focused, cookie-free web analytics.","A lighter way to count QR scans per service.","Docker"),
("getsentry/sentry-javascript","Option","Error-monitoring SDKs, including Cloudflare Workers and React.","Catches failed CRM syncs and push errors in production. Scrub PII before sending.","`npm i @sentry/cloudflare @sentry/react`"),
]),
("O. Testing and validation", [
("microsoft/playwright","Core","End-to-end browser testing and automation.","Automates the Sunday journey (register, match, draft, assign, attention list) on mobile viewports, including permission prompts.","`npm i -D @playwright/test`"),
("dequelabs/axe-core","Add","Accessibility testing engine.","Automated accessibility checks inside the Playwright suite.","`npm i -D @axe-core/playwright`"),
("GoogleChrome/lighthouse","Add","Audits performance, accessibility, best practices and SEO.","Evidence for the UX score. Lighthouse 12 dropped the PWA category, so check installability in Chrome DevTools > Application.","`npx lighthouse <url>`"),
("testing-library/react-testing-library","Add","Tests React components the way users use them.","Tests the connect form and its consent checkboxes.","`npm i -D @testing-library/react`"),
("mswjs/msw","Add","API mocking for browser and Node.","Simulates CRM and AI outages in tests and demos, and makes clear what is simulated.","`npm i -D msw`"),
]),
("P. Agentic SDLC, quality and DevOps", [
("github/spec-kit","Add","Spec-driven development toolkit for AI coding agents (specify, plan, tasks, implement).","Drives stages 1 and 2 of the starter's Agentic SDLC: problem, then requirements.","`uvx --from git+https://github.com/github/spec-kit.git specify init <name>`"),
("All-Hands-AI/OpenHands","Option","Open-source AI software-engineering agent.","Stage 3: implement in small, reviewable changes while following AGENTS.md.","Docker or CLI (see repo docs)"),
("Aider-AI/aider","Option","AI pair programming in the terminal; commits each change to git.","Small, recoverable commits, matching 'implement incrementally'.","`python -m pip install aider-install && aider-install`"),
("biomejs/biome","Add","Fast formatter and linter in one tool.","Keeps agent-written and human-written code consistent.","`npm i -D @biomejs/biome`"),
("nektos/act","Option","Runs GitHub Actions locally.","Tests the credential-free install, test and build CI that the starter README recommends, before you push.","`brew install act` or the Releases page"),
("renovatebot/renovate","Option","Automated dependency-update pull requests.","The starter pins exact versions; Renovate keeps them current through reviewed PRs.","GitHub App or `npx renovate`"),
("semgrep/semgrep","Add","Fast static analysis for security bugs.","Catches injection, volunteer routes missing auth checks, and PII written to logs.","`pip install semgrep`"),
("gitleaks/gitleaks","Core","Scans git history for secrets.","Keeps the VAPID private key and the CRM and AI keys out of git, as AGENTS.md requires.","`brew install gitleaks` or Docker"),
]),
]

def all_rows():
    n = 0
    for title, rows in SECTIONS:
        for r in rows:
            n += 1
            yield n, title, r

assert sum(len(r) for _, r in SECTIONS) == 100, sum(len(r) for _, r in SECTIONS)
assert len({r[0].lower() for _, rows in SECTIONS for r in rows}) == 100
