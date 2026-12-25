# Design: Connection Matters (v1.1.0)

The rules behind the interface. Read before changing any screen.

## Who it is for

- **The visitor**: a first-timer on their phone after service, often in a bright hall, sometimes older, one thumb. They need a short, calm card they trust. Three steps, one question each.
- **The volunteer**: at the welcome desk on a laptop or a phone. They need to know who to reach this week, why, and what to say, without reading a register.

## Feel

Quiet and exact, in the school of Resend and Stripe: a neutral canvas, one accent, hairline borders, a serif only for the few lines that should feel human. Nothing decorative that is not information, no AI sparkles or robot icons, no emoji.

## What we took from Resend and Stripe (v1.1)

Measured from the live sites with computed styles, not guessed:

- **Resend**: near-black ground, soft-white text, a grey for secondary text, a large serif display line (weight 400) over a 16px sans body, ghost buttons with a faint border, cells divided by single hairlines, sections about 1024px wide.
- **Stripe**: white ground, navy ink, slate secondary text, headings with tight negative tracking (about -0.02em), one solid button colour, small radii.

So: light mode reads like Stripe, dark mode like Resend, and both share one emerald accent and one type system.

## Tokens (in `src/styles.css`, light and dark)

| Name | Light | Dark | Use |
|---|---|---|---|
| Ground (`--bg`) | `#ffffff` | `#0a0a0b` | Page |
| Ground 2 (`--bg-2`) | `#f7f8fa` | `#0e0e10` | Sidebars, previews, the call-to-action band |
| Surface | `#ffffff` | `#111113` | Panels, cards, inputs |
| Ink | `#0b1220` | `#f2f2f3` | Text |
| Ink 2 / Ink 3 | `#3f4b5b` / `#5f6b78` | `#b4b4bc` / `#8d8d96` | Body copy / labels (AA on the ground) |
| Line | `#e6e8eb` | `#202024` | Hairlines |
| Accent | `#0b7a5c` | `#3ddc97` (ink `#03140d`) | Primary buttons, links, focus, selected chips, progress |
| Warn / Danger | `#8a5300` / `#b42318` | `#f5b45c` / `#f87171` | Late follow-ups, private notes, errors only |

**Type.** Inter Variable for everything; Instrument Serif (400) only for display lines: the homepage headline, the member greeting, hub titles, the Daily Dose affirmation, the sign-in quote. Both self-hosted through Fontsource; no font CDN. Sizes are fluid (`clamp()`), so a 13-inch laptop and a 27-inch screen both fit without zooming.

**Shape rule.** Buttons and inputs 10px, panels 14px, chips and pills fully round, the product preview and CTA band 20px. Nothing else.

**Icons.** Phosphor, regular weight only. The brand mark is a small drawn brook (two wavy strokes) in an accent square, from `Logo` in `src/ui.tsx`.

**Motion.** A 240ms rise-in when a screen appears, a 90ms press on buttons, colour transitions on chips. All of it switches off with reduced motion or calm mode.

**Layout.** Page width is `min(72rem, 100% - gutters)`. The member app is one column with a bottom tab bar on phones, and from 64rem (1024px) a left sidebar with a two-column page, so nothing floats in a thin strip on a laptop. Sign-in is a split screen on laptops. The hub page shows posts and CareX side by side on laptops and as two tabs on phones.

**Sneat (v1.3).** TWB holds a Sneat Pro licence. The church-team desk uses Sneat v3.0.0's design system (Public Sans, #696cff, vertical menu with section headers, detached navbar, cards, stat cards, tables, label badges, auth card), ported into `src/styles-sneat.css` and scoped under `.sneat`. Next: the public site and member app move to the same system.

**Stylesheets.** `styles-sneat.css` (the desk, Sneat), `styles.css` (tokens, base, buttons, forms, public site), `styles-desk.css` (first-timer card and welcome desk), `styles-member.css` (member app, insights, share sheet, tour).

## v1.7: the Zap theme (learned from ZapX)

The whole app (public site, first-timer card, member app and church-team desk) now shares one look, in `src/styles-zap.css`, switched on by `<body class="sneat zap">`. Removing `zap` brings back the v1.6 Sneat look.

Measured from zapx.verionx.org (computed styles and its stylesheet), then adapted, not copied:

- **Ground and paper.** Indigo ground `#1b1a3f` with bone text `#f2ebdd`; cards are bone paper `#fbf7ee` with indigo ink `#12112b`. Two token sets do it: ground tokens on the page, paper tokens re-declared on every card, so text is never dark-on-dark.
- **The lip.** Cards sit on a solid shadow (`0 6px 0`), not a blur. Buttons have a 2px ink border and a 4px ink lip, and sink 4px when pressed.
- **Tickets.** Stat tiles, home-page choices and the active menu item are tickets in signal colours: volt `#ffc914`, bone, bio `#3fe0c5`, lilac `#a99bff`, each tilted under one degree. Vermilion `#f2472b` is for the brand shadow and alerts only.
- **Type.** Bricolage Grotesque (800, tight tracking) for headings and body; Azeret Mono for eyebrows, table heads, status chips and the map labels. Both self-hosted through Fontsource.
- **Motion.** A rise-in with a slight turn when a screen appears; tiles and tickets lift on hover. Reduced motion and calm mode remove the tilts and motion.
- **3D.** The three.js neighbourhood map uses the same palette and now sits beside the home page tickets, the way ZapX puts its live maze beside its menu.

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

- **Members and leaders** share one palette since v1.1 (the v0.9 cream ground and amber were retired: two grounds made the product look like two products). Warmth now comes from the serif lines and the words, not from colour. Amber (`--sun`) is kept only for the church pin on the map.
- **Leaders** keep the cool, quiet desk palette, because their job is reading numbers. Charts are single-series bars in the accent, with a table view and hover values; no dual axes, no rainbow.
- **Behaviour:** one clear next step per screen; the Daily Dose asks how you feel before it speaks; streaks count weeks, not days, so missing a day never feels like failing; nothing is locked behind sign-up except what needs a name (posts, the map, push). Sharing is one tap, with the picture made on the phone.
- **Comfort:** three text sizes, stronger contrast and calm mode on the Me page; touch targets at least 44px; tab bar and sheets respect the iPhone safe area.

## v1.8: circle of people and spacing rules

- The home "Everyone in the loop" circle (`src/CircleOfPeople.tsx`) is the one place the people in follow-up are drawn together. Keep its names short (two words), on a dark halo so lines never cut through them.
- Nothing in the hero sits on top of the map: map labels avoid each other, and the preview card goes below the map.
- Grid children get `min-width: 0` so their content cannot push the page sideways. On phones, wide tables scroll inside their card.
- The desk sidebar footer scrolls with the menu; it never covers a link.
