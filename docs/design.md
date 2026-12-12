# Design: Connection Matters

The rules behind the interface. Read before changing any screen. Screenshots of every screen are in [screenshots/](screenshots/).

## Who it is for

- **The visitor**: a first-timer on their phone after service, often in a bright hall or car park, sometimes older, using one thumb. They need a short card they trust.
- **The volunteer**: at a welcome desk with a laptop or tablet, working through a list. They need density, clear status and no surprises.

## The one memorable thing

The visitor card is a **"Hello, my first name is" name badge**, the sticker churches give first-timers. The first-name field is the badge's write-in strip. The thank-you screen shows the same badge with their name written in. The printed QR stand uses the same yellow band, so the paper stand and the phone screen look like one thing.

Everything else stays quiet. Do not add a second showpiece.

## Tokens

All tokens are in `src/styles.css`, under `:root`.

| Name | Value | Use |
|---|---|---|
| Ink | `#0f2f33` | Text, the desk header bar |
| Lagoon | `#0b5d66` | Primary buttons, links, focus ring, selected options |
| Sun | `#ffd447` | Only the name badge, the QR stand and the current-page marker |
| Paper | `#f4f7f6` | Page background |
| Edge | `#5e7775` | Form control borders (4.8:1 on white) |
| Error | `#a3241a` | Errors only |

Every text pairing meets WCAG AA. The contrast check was run on 12 December 2026; rerun it if a colour changes.

**Type.** One family: **Atkinson Hyperlegible Next**, made by the Braille Institute for low-vision readers. It is self-hosted through `@fontsource-variable/atkinson-hyperlegible-next`, so no font request leaves the app and it works offline.
- Weights: 400 for body, 700 for labels and headings, 800 for the badge and page titles.
- Body size: 17px.
- Its slashed zero is deliberate: it keeps phone numbers unambiguous.
- Yoruba letters with a dot below (ẹ, ọ) are not in its character set and fall back to the system font.

**Shape.**
- Controls and buttons: 6px radius.
- The badge and stand: 14px. They are physical objects.
- No pills, no shadows, no gradients.

## Rules

1. **No card stack.** Sections are separated by space and, where needed, one rule line. Only real objects (the badge, the stand, a selectable option) get a border.
2. **No tracked capitals labels or eyebrows** above headings.
3. **No middle dots joining text.** Use a comma, a new line, or a separate column.
4. **Status is words, not colour alone.** For example "Ready to review" in amber, "Approved" in lagoon, "Not sent" in red.
5. **Sentence case everywhere.** Buttons say what happens: "Send my details", "Approve message", "Print the QR stand".
6. **Copy is plain and specific.** Errors say how to fix the problem. Do not use "Submit", "Continue", "Oops" or exclamation marks.
7. **Forms follow the same rules.**
   - Every field has a visible label.
   - `autocomplete` and `inputMode` are set.
   - After a failed send, focus moves to the first field to fix.
   - Touch targets are at least 48px tall on the visitor card.
8. **Motion: none, except a short colour change on hover.** It is turned off under reduced motion.
9. **Say what is real.** The review page states whether Claude or simple rules made the suggestion. Do not ask for consent to a feature that does not exist yet: the "reminders" checkbox was removed until push notifications are built.

## Checking a change

- **Before writing.** Use the two project skills in `.claude/skills/`:
  - `frontend-design`: visual direction, and the list of common signs of generated design.
  - `web-design-guidelines`: an accessibility, form and copy checklist.
- **After a change.**
  1. Run `npm run e2e`. It walks the full journey and saves new screenshots to `docs/screenshots/`.
  2. Look at the screenshots.
  3. Run the guidelines review on the changed files.

## Sources

The skills.sh and prompts.chat websites could not be reached from the build environment. Both publish their material on GitHub, so it was taken from there on 12 December 2026:

- [anthropics/skills](https://github.com/anthropics/skills), `skills/frontend-design` (Apache 2.0). This is the skill skills.sh lists as frontend-design. It is copied into `.claude/skills/frontend-design`. Its list of common signs of generated design led to replacing the first version's cream-and-terracotta palette, rounded card stack and capitals eyebrows.
- [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills), `skills/web-design-guidelines` (MIT). It is copied into `.claude/skills/web-design-guidelines`. It led to the autocomplete attributes, focus on the first error, tabular numbers, balanced headings, curly quotes, `…` in placeholders and loading text, and explicit colours on select menus.
- [f/prompts.chat](https://github.com/f/prompts.chat), `prompts.csv` (CC0). Three prompts were used as checklists, not copied into the app:
  - "Web Accessibility taste": label, focus, contrast and touch-target rules;
  - "Design System taste": purpose-named tokens and an automated contrast check;
  - "Design System Consistency Auditor": one button family and one radius scale.

One guideline was not followed on purpose. Vercel's list asks for Title Case on headings and buttons. This app uses sentence case, which reads more naturally to its Nigerian, British-English-speaking audience and is easier to scan.
