# Agent instructions

Use the approved [product specification](docs/product-specification.md) and [acceptance criteria](docs/acceptance-criteria.md) as the source of truth. Keep the starter independently runnable.

- **Begin with the problem.** Identify the user and outcome.
- **Understand and define requirements.** Confirm the workflow, data and acceptance checks.
- **Implement incrementally.** Make small, recoverable changes. Keep the browser on hash routes and call the backend only through `@appdeploy/client`. Keep database records small and read them with bounded `db.list` pages.
- **Learn and validate.** Run the unit tests, the typecheck and the AppDeploy QA tests. Exercise the browser-to-backend-to-database path and record results from actual checks.
- **Deliver and demonstrate.** Use synthetic data and report the verified revision and remaining checks.

Keep credentials outside source control. Obtain explicit approval before public deployment or creating any billable resources.

## Connection Matters guardrails

The plan is in [docs/build.md](docs/build.md). When implementing it:

- AI output is stored as `proposed`. Never send, push or sync a message or match that a volunteer has not approved.
- Never send care or prayer notes to a model, the CRM, logs or a push payload. Redact free text before any model call.
- Store consent with a timestamp before storing anything else about a visitor.
- Keep VAPID, CRM, QR-signing and AI keys in AppDeploy secrets, never in code. Scan for secrets before each commit.
- New tables go in a new numbered migration (the next is `0005`). `docs/proposed-schema.sql` is the reviewed design; `0003` and `0004` already implement parts of it.
- Run the word filter (`shared/moderation.ts`) on any new free text that reaches AI or is approved for sending.
- Status, decisions and next steps are in [HANDOFF.md](HANDOFF.md). Update it at the end of each piece of work.
