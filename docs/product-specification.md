# Product specification: Connection Matters

TWB AI Hackathon 2026, Challenge 02: "From first visit to real belonging". The full plan, the 100 supporting open-source repositories and the feature designs are in [build.md](build.md) and [build.pdf](build.pdf), both generated from the same source.

## Begin with the problem

**Users.** First-time visitors to The WaterBrook Church, Ikoyi, and the welcome volunteers who follow up with them.

**Current problem.** Welcome cards pile up, follow-up rests on one busy volunteer, and nobody can tell who has slipped away. Chidi filled in a card, nobody called, and six months later he says he never "got in".

**Outcome to demonstrate on Sunday.** Register a sample visitor by QR scan, suggest a group with reasons, draft a welcome message, assign a follow-up, and show who needs attention this week.

## Understand and define requirements

### Primary journey: QR connect card (flow A)

1. The visitor scans the event QR with their phone camera; the PWA opens at `/connect`.
2. The visitor shares their contact through the Contact Picker (Chrome on Android) or a short form, and ticks the consent boxes they choose.
3. The Worker validates the card, removes duplicates, builds a vCard 3.0, stores the visitor and consents in D1, and queues a CRM upsert (Twenty by default).
4. The visitor receives the church's vCard and can install the PWA and turn on notifications.
5. The AI proposes a group with reasons and a welcome draft. A volunteer approves, edits or rejects each one before anything is sent.
6. A follow-up is assigned. The volunteer is notified by web push.

### Secondary journey: volunteer scan (flow B)

A volunteer scans a visitor's own vCard or MECARD QR at `/scan`, confirms verbal consent, and submits to the same endpoint with `source=volunteer_scan`.

### Weekly journey: needs attention

A Monday Cron Trigger lists visitors with no follow-up, overdue follow-ups, or no attendance for three or more weeks, and pushes a summary to the volunteer lead.

### Data and access rules

- Shared across devices (D1): events, visitors, consents, groups, matches, messages, follow-ups, attendance, push subscriptions. Draft schema: [proposed-schema.sql](proposed-schema.sql).
- Server-side checks: signed QR token, Zod validation, rate limit, volunteer authentication on every non-public route, HMAC on CRM webhooks.
- The AI never sends anything. Only `approved` matches and messages are delivered.
- Care and prayer notes are never sent to the LLM, the CRM or a push payload. Free text is redacted before any model call.
- Secrets (VAPID private key, CRM API key, AI key) are Worker secrets, never in git.
- Demo data is fictional (Faker `en_NG`, `yo_NG`). Real sign-ups need explicit consent.

### Out of scope for Sunday

Native app store packaging, SMS or WhatsApp sending, the neighbourhood map, and two-way CRM sync beyond receiving webhooks.

Status: built so far are the QR connect flow (steps 1 to 4 and CRM sync), AI suggestions with volunteer approval (step 5, sent by the volunteer through WhatsApp), an installable app shell, and a word filter. Follow-ups, push, the offline outbox and the weekly attention list are next. The home page still shows the starter's database status row.
