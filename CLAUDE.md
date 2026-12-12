# CLAUDE.md

Read these before changing anything:

1. [HANDOFF.md](HANDOFF.md): what is built, what is not, decisions made, and the next steps.
2. [AGENTS.md](AGENTS.md): the working rules and the Connection Matters guardrails.
3. [docs/acceptance-criteria.md](docs/acceptance-criteria.md): the checks each feature must pass.
4. [docs/design.md](docs/design.md): before touching any screen. Use the `frontend-design` and `web-design-guidelines` skills in `.claude/skills/`.

The original hackathon brief is [docs/brief/Connection_TWB_Hackathon.pdf](docs/brief/Connection_TWB_Hackathon.pdf).

The app runs on AppDeploy (app id `connection-matters-7iek5k`). GitHub (`connection`) and the AppDeploy source must stay the same files: deploy changed files to AppDeploy, then commit and push the same change. Do not reformat files locally (no Prettier run): deploy them exactly as they are. If AppDeploy reports a source_normalization change, read those files back with src_read and commit them.

Commands (Node 24):

```sh
npm install
npm test
npm run typecheck
npm run check:repos
VITE_API_BASE=https://api-v2.appdeploy.ai/app/connection-matters-7iek5k npm run dev
```

AppDeploy rules that matter here: use hash routes (no leading-slash routes), call the backend only through `@appdeploy/client`, avoid `db.get` (it fails in the QA sandbox; use `db.list` and find), and keep AI answers in labelled lines rather than JSON (answers can be cut off).

Ask the user before any public deployment, billable resource or paid API call.
