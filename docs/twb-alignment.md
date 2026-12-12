# TWB alignment (v0.8.0)

What each source document asked for, and where it is in the app.

## TWB overview and first-timer card (from the user)

| Item | Where |
|---|---|
| Sunday Celebration Service 10:00am, Wednesday Midweek Prayer Service 6:30pm | `SERVICES` in `shared/people.ts`; welcome messages, home, communities page |
| Ministries: Brook Brothers, Brook Ladies, Welfare, Counseling, Brookstone, Communications, Creatives, Brook Academy, Brookkeepers, Concierge, Media, Brook Business Alliance, Red Carpet, Kidstone, Evangelism, Outreaches; plus the prayer community | `GROUPS` in `shared/people.ts` (`official: true`) |
| Card fields: gender, first and last name, marital status, birthday (day and month), mobile, email, profession, how you heard, visiting or staying close by, prayer request, feedback, membership interest | `connectSchema` in `shared/connect.ts`; the four-step card in `src/pages/Connect.tsx` |
| Home address | Asked as a neighbourhood only (PRD privacy rule, NDPA 2023) |
| Social media: Facebook @TheWaterbrook, Instagram and X @TWB_media, YouTube The Waterbrook | Communities page |

Still to confirm with TWB: each ministry's description, meeting times and leader (left blank, never invented), and what Brookstone, Brook Academy and Concierge do.

## PRD (Connection_matters.docx)

| Module | Where |
|---|---|
| 1. Registration (QR, name, phone, neighbourhood, interests, consent) | The first-timer card |
| 2. Instant welcome | Thank-you screen; Lounge assist's WhatsApp welcome; the approved AI or rules message |
| 3. Communities | Public `#/communities`; matching in `backend/logic.ts` |
| 4. Neighbourhood connections (Igando, Ikeja, Yaba, Surulere, Lekki, Ikorodu, Agege) | Proposed neighbourhood circles (`official: false`), never suggested to someone visiting Lagos |
| 5. Engagement | Rotation waves, touchpoints, birthdays, visit anniversaries |
| 6. Admin dashboard | This week, People (with export), Ministries, leadership sheet |

## Update 001 (rotational follow-up, Lounge Assist, sheet)

| Item | Where |
|---|---|
| Mon-Tue and Sat-Sun waves, 3 touchpoints each | `CYCLES`, `cycleFor`, `nextStage` in `shared/people.ts`; `#/rotation` |
| 15-minute claim lock, 409 with the claimer's name | `POST /api/admin/person/:id/claim` |
| Handoff notes (what was discussed, next angle) | `POST /api/admin/person/:id/touchpoints`; shown on the queue and the person page |
| Stages welcomed to integrated | `STAGES`; old records mapped by `normalizeStage` |
| Red Carpet Lounge Assist, pastoral note, one-tap WhatsApp welcome, register next guest | `#/lounge`, `POST /api/admin/lounge` |
| Read-only leadership Google Sheet every 2 hours | `cron.json`, `leadershipSheetSync`; set `SHEET_WEBHOOK_URL` (see `docs/leadership-sheet.md`) |

## StoryPad (github.com/theachoem/storypad)

A Flutter journaling app under GPL-3.0, cloned for reference outside this repository (`~/refs/storypad`). This project is a private React and TypeScript app, so no StoryPad code was copied; only ideas that fit a welcome team were adopted:

| StoryPad idea | Here |
|---|---|
| Pinned notes | Pin a person; pinned people stay at the top of People (kept on the device, per volunteer) |
| Throwback "on this day" | This week shows first-timers reaching one month, three months or one year since their first visit |
| Templates | One-tap starts for the touchpoint handoff note |
| App lock | The desk locks after 15 quiet minutes, for lounge phones that get passed around |
| Export | People list as CSV, with the same columns as the leadership sheet and no private notes |

Left out: moods, fonts, themes, sounds, period calendar and voice journals do not fit a church welcome desk.

## BiblioX (the user's own app)

| BiblioX feature | Here |
|---|---|
| Hubs | TWB ministries, the prayer community and neighbourhood circles as member hubs |
| El, the counsellor persona | CareX: the same boundaries (not God, not a clinician, crisis to emergency services and a person), tuned for welcome questions |
| Two-gate, fail-closed moderation | Hub posts: word filter, then `ai.classify`; unchecked posts stay hidden |
| Verified Scripture from bible-api.com | Today's verse and the Daily Dose's anchor |
| Streaks | Week streaks, gentler than daily ones |
| Translations | Five interface languages; CareX and the Daily Dose reply in the chosen one |
