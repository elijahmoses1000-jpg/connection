# Deployment: AppDeploy and Vercel, one system

Connection Matters runs as **one backend and one database** with **two front doors**:

```
                 GitHub: elijahmoses1000-jpg/connection  (source of truth for code)
                        │                              │
          deploy_app (same files)               git push (Vercel Git integration)
                        ▼                              ▼
   AppDeploy app connection-matters-7iek5k      Vercel project "connection"
   ├─ frontend  connection-matters-7iek5k       └─ frontend only (static Vite build)
   │            .v2.appdeploy.ai                    /api/*  ── rewrite (proxy) ──┐
   └─ backend   backend/index.ts, database,                                      │
                secrets, AI, crons  ◄────────────────────────────────────────────┘
```

- **The backend lives only on AppDeploy.** It uses AppDeploy's database, secrets, AI, storage and cron (`@appdeploy/sdk`), which do not exist on Vercel. There is no second database and nothing to sync between hosts: both front doors read and write the same records.
- **Vercel serves the same frontend**, built with `npm run build:local`, which swaps `@appdeploy/client` for `types/appdeploy-client-local.ts`. That stand-in calls `/api/...` on its own origin, and `vercel.json` rewrites `/api/:path*` to `https://api-v2.appdeploy.ai/app/connection-matters-7iek5k/api/:path*`. The browser never makes a cross-origin call.
- **The service worker never caches `/api/`**, so no visitor data sits in a cache on either host.

## Live addresses

| Front door | URL | Notes |
|---|---|---|
| Vercel (production) | https://connection-sepia.vercel.app | Project `connection` (`prj_l4WDsZhMlc6zDVejVc76zveTR82k`), linked to GitHub. Node 24. Protection: production domain public; previews and per-deployment URLs need a Vercel login. |
| AppDeploy | https://connection-matters-7iek5k.v2.appdeploy.ai | Also serves the backend at `https://api-v2.appdeploy.ai/app/connection-matters-7iek5k` |

Vercel's production branch is `main`. v1.5.0 was deployed to production from `claude/relaxed-babbage-ksb0r6` on request; once that branch is merged into `main`, every push to `main` deploys production and every other branch push makes a protected preview.

## Release order (keep both in step)

1. `npm test`, `npm run typecheck`, `npm run build:local` pass locally.
2. Deploy the changed app files to AppDeploy (`deploy_app` with the same bytes; binary files go under `public/resources/` through `upload_resources` and `set_app_resources`). Wait for status `ready` with no QA errors.
3. Commit and push the same change to GitHub. Vercel builds every push: a branch push makes a preview; the production branch makes production.
4. Check `/api/_healthcheck` through the Vercel URL answers `{"message":"Success"}`.

Docs, tests and scripts live in GitHub only; AppDeploy holds the app files (`backend/`, `shared/`, `src/`, `public/`, config).

## Known limits of the Vercel front door

| Area | Effect | Mitigation |
|---|---|---|
| Rate limits | The backend counts tries per caller address. Through the proxy it may see Vercel's address, not the visitor's, so many visitors can share one bucket. | Watch for 429s on Sunday; if seen, use the AppDeploy URL on the QR stand, or have the backend trust `x-forwarded-for` from the proxy. Not changed yet. |
| Push notifications | Members who turned push on in one front door are subscribed for that origin only. | Print one URL on the QR stand and in WhatsApp welcomes. |
| Crons | Run on AppDeploy only (`cron.json`). Vercel has none. | Intended. |
| Secrets | Set in AppDeploy only. Vercel needs no secrets. | Intended. |
