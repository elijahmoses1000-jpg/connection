# Design: Connection Matters (v1.0.0)

The rules behind the interface. Read before changing any screen.

## Who it is for

- **The visitor**: a first-timer on their phone after service, often in a bright hall, sometimes older, one thumb. They need a short, calm card they trust. Three steps, one question each.
- **The volunteer**: at the welcome desk on a laptop or a phone. They need to know who to reach this week, why, and what to say, without reading a register.

## Feel

Warm and premium, quiet. One accent, generous space, type that reads well, motion only when something changes. Nothing decorative that is not information.

## Tokens (all in `src/styles.css`, light and dark)

| Name | Light | Dark | Use |
|---|---|---|---|
| Ground | `#f4f6f4` | `#0e1412` | Page background (a neutral green-grey, not cream) |
| Surface | `#ffffff` | `#151d1a` | Panels and inputs |
| Ink | `#14201b` | `#e7eeea` | Text |
| Ink 3 | `#56645e` | `#94a29b` | Secondary text (AA on the ground) |
| Forest (the one accent) | `#1d5a46` | `#86c9aa` | Primary buttons, links, focus, selected chips, progress |
| Warn | `#7f4600` on `#fdf0dc` | | Over-48-hours, simulated labels, AI checks |
| Danger | `#a1281c` on `#fbe8e5` | | Errors and late follow-ups only |

**Type.** Outfit (variable) for headings, Atkinson Hyperlegible Next (variable) for reading and forms. Both self-hosted through Fontsource; no font CDN.

**Shape rule.** Buttons and chips are pills. Panels are 18px. Inputs are 12px. The hero journey card and the QR stand are 28px. Nothing else.

**Icons.** Phosphor, regular weight; duotone only for the wordmark and the visitor's next steps.

**Motion.** A 260ms rise-in when a screen or step appears, 100ms press on buttons, colour transitions on chips and the progress bar. All of it switches off with reduced motion.

## Screens

- **Home**: one message, two actions, the first-30-days card, and an honest "real and simulated" list.
- **Rotation** (v0.8): three wave tabs (Mon-Tue, Sat-Sun, Extended care), an x/3 badge per person, the last handoff note in a left-ruled block, and a lock line ("Halima is on this one, 12m left") in the warn colour.
- **Lounge assist** (v0.8): one short form for a specialist's phone, then a card with two big actions: Send WhatsApp welcome, Register next lounge guest.
- **Communities** (v0.8, public): service times, TWB ministries as a two-column list, proposed neighbourhood circles as plain pills.
- **Private pastoral box** (v0.8): prayer requests, lounge notes and feedback sit in their own panel with a warm top rule, labelled private.
- **Visitor card**: four steps (v0.8; was three) with a thin progress bar, labels above inputs, errors under the field, unticked consent boxes, offline save, and a "what happens next" thank-you.
- **This week**: four numbers, then four lists (welcome, follow-ups, gone quiet, needs a pastor), each row saying why the person is there and what to do. The team's load and the first-30-days counts sit beside it.
- **Person**: the journey bar (click to move them on), about and their own words, the AI suggestion to check and approve, follow-ups, and a timeline of everything that happened.
- **Sunday demo**: the brief's five steps with live ticks, demo data controls, how the AI is kept in check, and a typed-confirmation reset.

## Rules kept from the guides

No em dashes in the interface, no fake numbers or testimonials, no three identical cards, one accent, labels above inputs, visible focus, AA contrast, and every AI suggestion labelled as AI or rules.

## Two apps, one church (v0.9 and v1.0)

- **Members** get a warmer room: cream ground (hospitality, safety) and one sunrise amber (`--sun`) used only for things worth celebrating: a streak, your own neighbourhood, the church pin, the Daily Dose line. The forest accent stays everywhere (growth, calm, trust), so both apps read as the same church. Every text pair was measured: amber on cream 4.99:1, forest on cream 7.55:1, dark-mode amber 10.45:1.
- **Leaders** keep the cool, quiet desk palette, because their job is reading numbers. Charts are single-series bars in the accent, with a table view and hover values; no dual axes, no rainbow.
- **Behaviour:** one clear next step per screen; the Daily Dose asks how you feel before it speaks; streaks count weeks, not days, so missing a day never feels like failing; nothing is locked behind sign-up except what needs a name (posts, the map, push). Sharing is one tap, with the picture made on the phone.
- **Comfort:** three text sizes, stronger contrast and calm mode on the Me page; touch targets at least 44px; tab bar and sheets respect the iPhone safe area.
