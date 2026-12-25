# Handoff: Connection Matters

## Play page spacing (v1.16, 25 December 2026)

- The hub streak box had no border and its own line spacing, so it sat 3 to 6px off the two score boxes beside it. All three now match, and on phones the streak box and the "My points go to" list fill the row (`src/styles-zap.css`). Measured at 320, 390, 600, 820, 1024 and 1440px; the 24-screen alignment scan reports nothing.

## Home page without the hackathon wording (v1.15, 25 December 2026)

- The "For the judges" section (the hackathon line and the "What is real and what is simulated" table) and the "fictional data is used for the demo" line are gone from `src/pages/Home.tsx`. The table is in git history before this commit.
- Sample people are still marked inside the app (the desk, Insights, the leaderboard, People near you). Load no sample members once real guests use it.
- `test/privacy.test.ts` fails if the wording comes back to either page.
- **Row alignment** (`src/styles-zap.css`): a card with less text than its neighbours had its lines stretched apart, so headings and numbers in a row did not line up. Fixed for trust cards, desk tiles, game tiles and hub rows; 24 screens checked at 820 and 1440px.

## Privacy page and landscape video (v1.14, 25 December 2026)

- **Privacy page** (`src/pages/Privacy.tsx`): the draft wording and the "[CONFIRM WITH CHURCH]" placeholder are gone. It was rewritten from what the code does: the card, the app, the desk, who sees what, what the AI sees, the companies that run the app, and how to ask for changes (in person at a service). `test/privacy.test.ts` fails if a placeholder comes back.
- **Red tile** (`src/styles-zap.css`): the number of people still waiting was dark red on red on the desk and the Command centre; it is now night on red. The v1.13 check missed it because no one was overdue in its data.
- **Wave columns** (`src/styles-zap.css`): on the desk, a wave with less text than the others had its lines stretched apart; all three now start together.
- When you change what is collected, sent to AI, or shared, change this page in the same commit.
- **Landscape video** (`pitch/deliverables/connection-demo-landscape-1920x1080.mp4`): 2:00, 1920x1080, voice-over and captions. The screens are the v1.16 app with fictional people. The card, the welcome message, the call note and the group visit follow one guest. Rebuild steps are in `pitch/README.md`. The older 3:37 square video is unchanged.
- **Still for TWB:** the church should read and approve the wording, and may want to add a contact email. The code has none.
- **Known gap:** deleting a person's record (`POST /api/admin/person/:id/delete`) does not remove their hub posts or event replies. The page says hub posts are separate. There is no button for the team to take a post down yet.

## Full review: spacing, alignment, contrast (v1.13, 25 December 2026)

Asked for: review everything; no errors, no padding, margin or layout errors, everything in sync.

- **Layout** (`src/styles-zap.css`, v1.13 block): "Open the app" spilled out of the site header at 375px and 1024px; ministry cards sat edge to edge; the thank-you card had no padding; the journey bar cut off "Welcomed"; Sunday demo steps were squeezed on phones; chart week labels printed over "Show as a table"; stacked tables carried desktop padding and stray lines; form labels touched the text or field above; map labels were cut at the edge (`src/three/CityMap.tsx`).
- **Contrast:** plain buttons on the night ground turned white on white on hover (16 buttons); selected tabs were white on yellow; the QR stand caption was dark on dark; smaller AA fixes.
- **Team page on phones:** one block per person, and a group leader's groups can now be chosen (that column was hidden).
- **Words:** "1 member", not "1 members" (`memberCount` in `shared/member.ts`).
- Service worker cache is `connection-v8`.
- **Checked** on a local copy with the in-memory backend: 31 screens at 320 to 1440px with no spills, clipped text, overlaps or page errors; 405 buttons, chips and menu links hovered; the card, desk, lounge, groups, exports, member sign-up, hub, CareX, games pages opened (not played through), sheets and offline journeys. 151 unit tests, typecheck and build pass.
- **Not checked:** live AI answers, real phones, push notifications, and map tiles (blocked on the test network).
- The privacy page placeholder was replaced in v1.14, above.

## Ten church games (13 December 2026)

Asked for: more games, from 4 to 10, well aligned and in sync.

- **Six new daily games** (`shared/games.ts`, v1.12 section; screens in `src/member/Play.tsx`): Verse Builder (rebuild a KJV verse, never the same verse as that day's maze), Who Am I? (Bible person from up to three clues: 25, 15 or 10 points), Pairs (12 cards, 6 pairs of people who stood by each other; 30 points in 6 turns, minus 2 per extra turn), Books in Order (six books of the Bible), True or False (8 statements, 60 seconds, 3 points each) and Daily Dare (one real-life act, 10 points; nothing about who was reached is saved).
- **Same rules as the first four.** Each game is built from the Lagos date, so everyone has the same one that day. The phone sends what happened (an order, a guess and clues shown, the cards turned, the answers); the server rebuilds the day's game and scores it (`dailyScore`). Pairs is replayed turn by turn, and a finish faster than 0.6s a turn scores nothing. Only the first go each day scores; later goes are saved with 0. Plays saved with no signal go through the same offline queue. Points feed the Hub Cup, the streaks and the leaderboard as before. CareX and the desk still see only counts and the favourite game.
- **Play page.** Ten tiles in two groups, "New every day" and "Weekly and live". Each daily tile says "Played today: +N" or "New today, works offline". `GamesView.me.daily` carries the first go of each daily game today.
- **Checked.** 8 new tests (150 in all). Played every new game in Chromium at 390px against the local backend: scores 25, 16, 15, 28, 24 and 10 matched the rules, the week total was 118, a second go scored 0. No page scrolls sideways at 320, 390, 768 or 1280px.
- **Deck and video.** Slide 2 and its notes say ten church games, six new every day; PDF and PPTX rebuilt. The video's "Also in the app" scene has a new Play page tile, the caption "Ten church games and the Hub Cup" and a new voice line; the video is now 3:37. Narration script regenerated.
- **Facts.** Verses and Bible facts are KJV with the reference shown; TWB facts match the Sunday Quiz (Sundays 10:00am, Wednesdays 6:30pm, Ikoyi).

## Fits every phone, Install app button, demo video scene (13 December 2026)

Asked for: the app did not fit phone screens properly (Android, iPhone, desktop); fit any phone layout, add an install function, keep everything in sync; and the updated demo video.

- **Install app** (`src/install.ts`, `src/InstallApp.tsx`). `install.ts` is imported first in `main.tsx`, so the browser's one-time `beforeinstallprompt` event is never missed (it used to be caught only once `member/push.ts` loaded). Buttons: site header (icon only on phones), member app top bar and sidebar, desk navbar, and the card on the member Me page. Chrome, Edge and Samsung Internet show their own prompt; iPhone and iPad, Safari on a Mac and Firefox open a sheet with that browser's steps. The iPhone steps say to sign in once with phone number and PIN, because a Home Screen app on iOS keeps its own storage. Hidden once installed (`display-mode: standalone`, `navigator.standalone`, `appinstalled`). `push.ts` re-exports from `install.ts`. Service worker cache bumped to `connection-v7`.
- **Fit fixes** (`src/styles-zap.css`, v1.11 blocks), found with a Playwright sweep of 29 routes at 320, 360, 375, 390, 414, 768 and 1280 px, signed in as desk lead and as a member:
  - Text fields were 15px (`.sneat` theme), so Safari on iPhone zoomed in on every tap and the page then overflowed the screen. On touch screens and under 48rem every field is 16px.
  - A white strip above the top bar on every phone page: the floating bars' top margin escaped the page, and the page root was white. `body` and `.member-body` are `flow-root`; the root is night blue (also removes the white flash when a page is pulled down on iOS).
  - The member sign-up box was 340px wide on a 320px phone (the grid column grew to its widest line): column is now `minmax(0, 1fr)`.
  - The site header's buttons spilled off the right edge under 375px: one row, "Church team" moves to the page below it under 30rem, the logo mark alone under 375px.
  - The desk menu's close button showed 4px at the left edge while the menu was closed: the closed menu is now `visibility: hidden` (also keeps keyboard focus off it).
  - `html, body { overflow-x: clip }` so nothing can push a page sideways (clip, not hidden, so sticky bars still work); long words wrap.
- **Demo video.** New scene "Also in the app: built to grow with the church" after the command centre, with four real screens (add a team member, games and Hub Cup, import and export, the iPhone install steps) and its own Kokoro voice line (`pitch/voice/lines.py`, `v_more.wav`). Tiles in `pitch/deck-and-video/img/more/`. Narration script regenerated. The video is now 3:35.
- **Not verified:** a real iPhone or Android install (checked in Playwright's iPhone 13 and desktop Chromium only). Chrome's own prompt cannot be triggered in a headless test, so the prompt path is untested; the steps sheet path is tested.

## Import and export for the follow-up team (13 December 2026)

Asked for: let the church team upload its existing data as DOCX, Excel, CSV or PDF and start using the system, export as PDF, DOCX, Excel or CSV, put the relevant updates in the deck, and keep everything in sync.

- **Page.** Desk menu, People, **Import and export** (`#/data`, `src/desk/Data.tsx`). Lead or pastor only (the server checks `canManage`).
- **Reading files** (`src/desk/fileRead.ts`, in the browser; the file is never uploaded): CSV and text directly; Excel `.xlsx` and Word `.docx` with JSZip (first sheet; the largest table in the document, or one person per line); PDF with PDF.js (`pdfjs-dist`, lazy-loaded with its worker), lining words up under the header row's columns. Old `.xls` and `.doc` files get a plain "save it as .xlsx/.docx" message. Up to 2,000 rows and 8 MB.
- **Rules** (`shared/dataTransfer.ts`, tested in `test/dataTransfer.test.ts`): column guessing from the headings teams use (the longest alias wins, so "Group name" is a group), header row found under a title, full names split and titles dropped, day-first Nigerian dates, written dates and Excel serial dates, yes/no consent, TWB groups and journey stages by name. Any heading with prayer, note, comment, feedback, counsel, request or remark is locked to "Leave out".
- **Saving** (`POST /api/admin/people/import`, 25 rows a call, sent in batches under the 8 KB request limit): each row goes through `connectSchema`, then `saveVisitor` with source `import` and consent method `import`. A person already on the desk (same phone or email, same first name) is left exactly as they are: no visit added, consent unchanged. Same contact details under a different first name go to Records for review, as with a welcome card. New records keep the file's first-visit date and stage (default chosen on the page; "Welcomed" puts them in the Mon-Tue calls). Consent to contact comes from the file's column, or the page's checkbox for blanks, default off. No AI runs on imported rows. One audit line per import with the totals. The person page says "Imported from the team's own list".
- **Exports** (`POST /api/admin/data/export`, `src/desk/tableExport.ts`): People or Follow-ups as Excel (written by hand as OOXML, header row frozen and filtered), CSV (formula cells defused), Word (`docx`) or PDF (`jspdf`, landscape for wide tables, header repeated on each page). First names only; no phone numbers, emails, notes or prayer requests. Each export is in the audit log.
- **Deck.** Slide 2 gains one line (imports and exports in four formats, the lead adds team members, church games and a Hub Cup) and its speaker notes say the same. `pitch/deliverables` has the rebuilt PDF and PPTX.
- **Checked:** 142 unit tests, typecheck; in a local browser the same six-row fictional list as .xlsx (real Excel dates), .docx, .pdf and .csv read the same, imported 3, matched 1 and skipped the row with no contact details; re-importing changed nothing; prayer column not stored; the matched person's consent unchanged; all eight exports open in openpyxl, python-docx and pdftotext; the Excel template imports back; page checked at 1280 and 420 px.
- **Not done:** the imported records do not push to the outside CRM until someone syncs them (their CRM state is "pending"); scanned PDFs (pictures of text) cannot be read, only PDFs with real text.

## Church games, leaderboard and adding team members (13 December 2026)

Asked for: a way to add a new member to the church team; four church games drawing on ZapX (zapx.verionx.org), in the TWB member app only, that connect people and grow the community; and a leaderboard.

- **Adding team members.** `shared/people.ts` keeps the six built-in team members and adds `applyTeam()`, which loads members the lead added (table `team_members`) into `VOLUNTEERS` in place. The backend calls `syncTeam()` (15-second cache) on every desk request, member request and the reminder cron; the desk loads the team from `/api/admin/check`. New routes: `POST /api/admin/team/add` and `POST /api/admin/team/leave` (lead only; never yourself; the desk keeps a lead and a pastor). Leaving removes the PIN, refuses sign-in, keeps the name on past work and moves open follow-ups with a log line on each person. Team page: an "Add a team member" form, "Left the team" and "Bring back".
- **Games.** `shared/games.ts` holds the rules both sides use: Verse Maze (seeded recursive-backtracker maze, KJV verses, `shortestRun` as the floor for an honest time, 3 scoring runs a day), Sunday Quiz (20-question bank, 5 a week, first go scores), Connect Bingo (9 acts, lines score extra; points are the difference from what was already saved that week), Hub Room (5-character codes without confusable letters, 20 seconds a question, quick answers score more, at most 50 points a room). Tables `game_plays`, `game_rooms`, `room_players`, `room_answers` (players and answers are insert-only, so players never overwrite each other). Rooms are cleared by Sunday housekeeping once a day old.
- **Leaderboard and Hub Cup.** `POST /api/member/games` returns the member's points, their hubs' streaks, the monthly Hub Cup and the players board (this week and this month, first names only, top 10 plus your own row). `hideOnBoard` (in `/api/member/prefs`) keeps a name off the players board. While the demo members are on, 36 fictional players fill the board, worked out from the week and never stored, each marked "sample".
- **Synced.** Plays carry the member's linked person, so the desk's person page shows "Church games" (counts, points, favourite, hubs) and CareX gets one line. Data requests include game plays; deleting a person deletes them; the demo reset clears the game tables. With no signal, maze, quiz and bingo results queue (`src/offline.ts`) and score when the signal returns; Hub Room needs a signal and says so.
- **Checked:** 132 unit tests, typecheck, and in a local browser: add, duplicate, lead-only, leave (follow-up moved), sign-in refused after leaving, bring back; quiz, bingo and maze scored by the server; a two-phone Hub Room; the leaderboard; layout at 420 px and on the desk.
- **Not done:** the quiz questions are a fixed bank (no desk editor yet); no tests on a real phone.

## Offline, personalised CareX, voice-note languages, Chidi in the deck and video (13 December 2026)

- **Works offline.** `src/offline.ts` keeps a scrubbed copy of each read route in IndexedDB (`connection-offline`): no access codes, tokens, or fields named pastoral, prayer or care note. Copies older than a day are not shown, and signing out clears them (the desk asks first if changes are still waiting). When the network is down, `api()` answers reads from that copy, and queues everyday writes (touchpoints, follow-ups, stage, attendance, lounge, member prefs, RSVP, hub join, one-tap return). A queued call log claims the person first when it is sent. Codes are added at send time, so nothing sends after sign-out; a locked desk (401) waits for the PIN. `src/components/OfflineBar.tsx` shows what is saved and waiting. `public/sw.js` (v6) caches the whole app shell. The access-code check never uses the saved copy (`fresh: true`), so a locked desk cannot be opened offline. Tested in Chromium: an offline reload, saved pages, a queued call sent on reconnect, and no codes or private fields in the saved copy. Not tested on a real phone.
- **CareX personalised.** `carexAbout()` in `backend/index.ts` gives CareX the member's work, interests, hubs joined, journey stage, visits, weeks in the app and the next 3 events. Never prayer or pastoral notes, gender, marital status, phone or email. The persona tells it to use these gently and invent nothing beyond them. Checked locally with a captured prompt.
- **Voice-note languages.** `shared/speech-data.ts` maps the app languages to device speech tags (English tries `en-NG` first) and lists open speech hours from the [AfriSpeech Selector](https://github.com/AfriSpeech/afrispeech-selector) catalogue (CC-BY-4.0; each dataset has its own licence): Yorùbá about 126 hours, Igbo 169, Hausa 124, Naija Pidgin 33 (AfriSpeech, WAXAL, Open Bible). The selector itself is a Python tool that downloads from Hugging Face, which this environment's network does not allow, so nothing was downloaded. Next step for a Nigerian speech model: run `afrispeech-select` for `yor`, `ibo`, `hau`, `pcm` and fine-tune a small on-device model.
- **Church CRM.** The homepage now says the built-in CRM (Command centre, People, Records, Audit) is **Connected**, which is true: every action lands in the same record live. The outside copy to Twenty still needs `CRM_BASE_URL` and `CRM_API_KEY`; it is not mentioned on the homepage, deck or video.
- **Deck.** Slide 1 tells Chidi's story from the brief, with four sourced stats: 85/60/15% by 36 hours, 72 hours and a week (Herb Miller, a practitioner estimate); Faith Perceptions, 119 of 504 guests (24%) followed up at 30 days out of 1,321 surveyed (Outreach Magazine); 25%+ joining with a structured plan (REACHRIGHT, a practitioner benchmark); Uganda study of 234, r = 0.702, model explains 65.9% (Kasibayo, Nuwatuhaire and Ainomugisha, IJRISS 9(14), 2025, DOI 10.47772/IJRISS.2025.914MG00223). The full Uganda paper and the Outreach and REACHRIGHT pages could not be opened from this network, so these figures are as given by the team and the search results, not checked against the full text. Slide 4 names the TWB member walkthrough as the practical test case. Slide 3 mentions personalised CareX.
- **Video.** Re-recorded the card and welcome clips with Chidi Okafor (sample data), new stats scenes and narration, offline in the closing scene, current team roles, and new sources. Fixed the card clip: the phone recording only filled a quarter of its frame (grey elsewhere, also in the earlier video), now cropped to the screen. The video is 3:20.

## Deck rebuilt to the judging outline (13 December 2026)

The 5 slides now follow the organisers' outline:
1. **Problem**: Adaora's story (fictional, based on TWB's current process), Challenge 02, and three sourced facts: Faith Perceptions 24%, the MIT-linked Oldroyd 21× (sales leads, said on the slide), Lifeway 80%.
2. **Solution**: a one-line value statement ("For TWB's Red Carpet team, Connection…"), the nine steps as four stages, online and offline badges, and how it differs from church databases (Planning Center, Breeze).
3. **AI**: the real suggestion screen, "AI suggests, a person checks, a person sends", the tools named (OpenAI GPT live, AppDeploy model and rules as backups, on-device speech with Handy clean-up), and three guardrails.
4. **Impact and feasibility**: the 75–85% goal (marked as a goal), who benefits, and pilot, then every service, then more churches.
5. **Team and live demo**: new roles and backgrounds, team photos with backgrounds removed (rembg, BiRefNet portrait model) on yellow discs, and the QR code.

There is still no photo of Chukwudi. We have no TWB first-timer counts, so the deck gives none.

## Voice notes on the device, from Handy (13 December 2026)

Asked for: bring in the important features of [Handy](https://github.com/cjpais/handy) (MIT), and update the deck. Handy is a desktop app (Tauri and Rust, local Whisper or Parakeet models), so it cannot run inside this web app. Its main ideas were brought in instead:

- **Speak a note, kept on the device** (`src/components/Dictate.tsx`, `DictateArea`): a Speak button under the call summary (Touch), the pastor's note (Lounge) and the team note (Person). Hold to talk and let go to stop, or tap to start and tap again to stop. Ctrl+Space in the box does the same, like Handy's shortcut. Speech becomes text in the browser with `processLocally = true`, so notes never go to a speech server. If the browser cannot do on-device speech, it says so and typing works as usual. It offers a one-time voice-pack download when the browser has one.
- **Text clean-up** (`shared/dictation.ts`, ported from Handy's `audio_toolkit/text.rs`, with credit): church words corrected by Levenshtein and Soundex over groups of up to three words (TWB, WaterBrook, Red Carpet, Ikoyi, Oniru); English fillers removed ("um", "uh", "hmm"); repeated words collapsed. Two changes from Handy: words under five letters must match exactly ("tub" no longer becomes TWB), and a short word in front is not swallowed ("at water brook" keeps "at"). Lekki was left out because "leaky" and "leak" matched it.
- Checked: 5 new unit tests (113 in total) and the typecheck pass. On the local harness, with a stand-in speech engine, the button works for available, downloadable and unavailable. **Not checked on a real phone or computer microphone.** On-device speech needs a recent Chrome or Edge; Safari and Firefox do not show the button.
- **Deck slide 3** now shows nine steps in four stages (first timer; follow-up and engagement; retention; growth), all on one record per person. It is still 5 slides.

## Red Carpet flow (13 December 2026)

Asked for: a clear end-to-end flow for the Red Carpet team, a new record for every new guest, and an automatic record when a first-timer comes back. Done:

- **Lounge assist, "Show the welcome QR"** (`src/desk/Lounge.tsx`): a Red Carpet member shows the current service QR on their own phone. The guest scans it, fills in the card on their phone, and the card lands on This week straight away. The same page still lets the team type the card, and links to Scan a contact for a guest's own contact QR.
- **One-tap return** (`POST /api/connect/again`, `src/pages/Connect.tsx`): a phone that filled in the card before shows "Welcome back! I am here again". One tap records the visit, the service attendance (Sunday or midweek) and the stage change. A second tap for the same service says "already checked in". If the phone's link is gone, the guest fills in the card and is matched by phone number.
- **No duplicate links**: a returning visitor who fills in the card again keeps their one personal link (before, each card made a new member profile). New guests still get their own new record; the same phone number or email is the same person.
- Checked end to end on the local harness: Lounge QR decodes, card arrives on This week, one tap on the midweek QR adds a visit and a `event_qr` attendance row, a second phone with the same number makes no new record or profile, and a new guest gets their own record.
- Deck slide 3 is now this five-step flow.

## Scan fix (13 December 2026)

- `#/scan` (Scan a contact): the camera started but never read a QR code. The reader box was hidden until `html5-qrcode` finished starting, so it sized its video at zero width. The box now shows from the moment the camera starts (`src/pages/Scan.tsx`). Checked end to end with a fake camera showing a vCard QR: the form fills in, "Save visitor" adds the person, and they appear on People and in the This week counts. Not yet tried with a real phone camera.
- Deployed to AppDeploy and to twbconnect.vercel.app (production).

## v1.8.0 (12 December 2026): circle of people, layout clean-up, scan-to-try QR

Asked for: an animation of people coming together, no clashing boxes anywhere, and a QR code for https://twbconnect.vercel.app on the deck. Done:

- `src/CircleOfPeople.tsx`: a new home section ("One circle around every first-timer"). Ten roles fly in and the links between them draw one by one. It then walks through each person in turn; hover, focus or tap shows that person's part. Reduced motion and calm mode show the finished circle with no movement. Styles are at the end of `src/styles-zap.css`.
- Home hero: the map labels now avoid each other (`placeLabels` in `src/three/CityMap.tsx`), and the preview card sits below the map instead of over it.
- Desk: the sidebar footer now scrolls with the menu, so it no longer covers the last links. Form fields stay inside their grid column (date inputs were spilling 4px). On phones, wide tables scroll inside their card, and the People, Command centre and Team pages no longer overflow sideways.
- Fixed a real bug on `#/demo`: the overview's `stats.visitors` (a number) overwrote the visitors list (`e.visitors.find is not a function`).
- twbconnect.vercel.app is the Vercel project's main domain; connection-sepia.vercel.app redirects to it.

Pitch pack, now in `pitch/` (see `pitch/README.md`; also shared as `connection-project.zip`, which is not committed): the deck is now 5 simple slides (mentor feedback: fewer colours and words, no technical terms) with the QR code and https://twbconnect.vercel.app on slide 5; the 3:17 demo video now has a voice-over made locally with the open-source Kokoro voice (no paid service), timed to each scene. The zip holds the app source at v1.8.0, the deck, the video, the narration script, the QR code and the scripts that rebuild them.

Checked: an overlap and overflow audit (Playwright, every route, 1440px and 390px) against the local full-stack harness came back clean with no page errors; the home hero and circle were checked by eye on desktop and phone.

## v1.7.0 (12 December 2026): one Zap theme across the whole app

Asked for: a more engaging, consistent interface, learning from ZapX. Done: `src/styles-zap.css` (indigo ground, bone paper cards with a solid lip, pressable buttons, tilted signal-colour tickets, Bricolage Grotesque and Azeret Mono), loaded last and switched on by `body.zap` in `index.html`. The home hero now has ZapX-style tickets (app, first-timer card, ministries, desk) beside the live three.js neighbourhood map; the map uses the theme palette. Theme colour and manifest moved to indigo. Rules in docs/design.md ("v1.7").

Checked with Playwright on desktop and phone: home, communities, first-timer card (live demo link), member join, desk sign-in, and the desk Team, Ministries, Group and Command centre pages with mocked data; no page errors. Not checked: signed-in member screens and the other desk pages with live data (they use the same classes).

## v1.6.0 (12 December 2026): roles, groups as records, membership, settings, 3D map

- **Team and settings** (`#/team`): five roles (lead, pastor, Red Carpet specialist, group leader, leadership viewer). The lead assigns them; the server reads them on every request (`backend/team.ts`, `team_roles`). Viewers can read the desk but every write is refused. The lead cannot change their own role and one lead always remains. Desk settings: touches per wave (default 3), weeks away before "gone quiet" (3), months before a record is offered for review (18).
- **Groups as records** (`#/group?id=`): leader, meeting time, capacity, open or closed; several groups per person with join, leave and move history; group meetings with who came (`backend/groups.ts`). Coming to a group meeting moves a newcomer to Integrated; being added to a roster does not.
- **Membership**: the lead or pastor records "member since" on the same record (`PersonGroups.tsx`); nothing is lost.
- **Identity review**: same phone or email with a different first name makes a new record flagged for review instead of merging (`backend/identity.ts`).
- **Retention review** on Records, and a weekly `housekeeping` cron for spent rate counters and old claim leases. Nothing about a person is deleted automatically.
- **Desk reminders**: team members can turn on reminders on their phone (Team page). Monday and Saturday mornings, if people wait in the rotation, they get "N people to call today". Never a name.
- **Background Sync**: offline welcome cards now wait in IndexedDB and the service worker sends them when the phone is back online (Chrome, Edge); other browsers send on next open as before. Cache v5.
- **3D neighbourhood map** (three.js, `src/three/CityMap.tsx`) on the command centre (counts) and the public Communities page (names only).
- **CI** (`.github/workflows/ci.yml`): typecheck, tests, both builds, Gitleaks, Semgrep.

Deployed: AppDeploy snapshots 1797114848468 (backend) and 1797115105437 (frontend), both ready with no QA errors; Vercel production `dpl_2F5VYtUQoQ4HTT3tXvGq6X8Qqzfk` from branch commit 6b5ecf9 (https://connection-sepia.vercel.app; `/api/push/latest` and the v5 service worker checked through it). The branch is not merged into main yet. A source ZIP can be rebuilt with `git archive --format=zip --prefix=connection-matters-v1.6.0/ -o exports/connection-matters-v1.6.0.zip HEAD` (exports/ is ignored).

Not verified in v1.6: role changes, group attendance and reminders against the live database with real PINs; Background Sync and reminders on a physical phone; the first GitHub Actions run. Known: `npm audit` reports `image-size` (via `pptxgenjs`, used only to build report files in the browser); the only fix downgrades pptxgenjs, so it is left and noted.

Decisions: no Next.js or Vue rewrite (the master prompt says keep working infrastructure; AppDeploy builds React + Vite). See `docs/IMPLEMENTATION_PLAN.md` section 7.

## v1.5.0 (12 December 2026): command centre, audit trail, Vercel

- **Command centre** (`#/crm`, Leadership menu): the follow-up measured from live records. Time to first contact (median), first touch within 36 hours, people not contacted after 72 hours, attempted against successful touches, dated-cycle completion against the 3-touch target, a card-to-community flow (registered, contacted, spoke, promised, came back, integrated), waves by people not calls, outcomes, channels, the team, neighbourhoods, a 12-week trend, a 30-day, 90-day or all-time range, CSV export, and every definition on the page. A promise on a call is never counted as a visit. Logic: `backend/crm-metrics.ts` (pure, tested in `test/crm-metrics.test.ts`); route `POST /api/admin/crm-metrics`; page `src/desk/Crm.tsx`; styles `src/styles-crm.css`.
- **Audit trail** (`#/audit`): every logged action across records, searchable and exportable, lead and pastor only (enforced by the server, `POST /api/admin/audit`). Log lines never hold note text (checked for every `log(` call).
- **PNG app icons** for iPhone and Android home screens under `public/resources/` (rendered from the existing SVG brand icon), in the manifest and `apple-touch-icon`. Service worker cache bumped to v4.
- **Vercel**: the same frontend at https://connection-sepia.vercel.app (project `connection`), proxying `/api/*` to the AppDeploy backend. One database. Checked through the proxy: `/api/_healthcheck` and `/api/demo-status` ("Connected to the database."). See `docs/deployment.md`.

Not verified in v1.5: the command centre and audit trail against live records with a real PIN session (the routes need `ADMIN_TOKEN`); a phone home-screen install with the new icons.

Status on 12 December 2026, version 1.4.0 (Sneat design across the app; records: duplicates and merge, edit, export, deletion, children; weekly events, cancellation and sign-ups; retention; rate limits; see docs/REQUIREMENTS_TRACEABILITY.md): two access points. **Members** (`#/app`): sign up or sign in with phone and PIN, a personal Daily Dose, interest hubs with CareX, a neighbourhood map, sharing and invites, a 7am push reminder, and a guided tour. **Church team** (`#/desk`): the Red Carpet desk plus **Insights** (`#/leaders`) with analytics and a growth report as PowerPoint, Word or PDF. See "v0.9 and v1.0" below.

Before that, version 0.8.0: aligned with TWB's real first-timer card, ministries and service times, the PRD (`Connection_matters.docx`) and Update 001 (rotational follow-up, Red Carpet Lounge Assist, leadership sheet). See `docs/twb-alignment.md` for what came from which document and what is still a draft to confirm with TWB. Same AppDeploy app and GitHub repo; the guardrails from 0.5.0 are kept.

## The project

The TWB AI Hackathon 2026, Challenge 02, "Connection Matters", at The WaterBrook Church, Ikoyi, from 11 to 13 December 2026. Demo day is Sunday 13 December. The goal is that no first-time visitor stays a stranger. They scan a QR code and share their contact. A volunteer gets a suggested group and a welcome message, approves it, and follows up.

Rules from the brief, which the code keeps:

- A person reviews every recommendation and message before it is sent.
- Show three sample visitors and explain each match (`test/fixtures/sample-visitors.json`).
- Pastoral and care notes stay human and private.
- Use fictional or consented data only. Say plainly what is real and what is simulated.

## What is built and tested

Live at https://connection-matters-7iek5k.v2.appdeploy.ai/ (AppDeploy app `connection-matters-7iek5k`). Source on GitHub as `connection`; both hold the same files. 52 unit tests and the typecheck pass. Evidence is in `docs/test-results.md`.

The five things the brief asks to show on Sunday, and where:

| Brief step | Where |
|---|---|
| Register a sample visitor | TWB first-timer card `#/connect` (four steps, consent, offline save), **Lounge assist** `#/lounge` for Red Carpet specialists, volunteer scan `#/scan`, or **Sunday demo > Add them** for Chidi, Amaka and Tunde |
| Suggest a group, with reasons | Person page: AI reads their own words, picks from the real group list, reasons shown; rules as the fallback |
| Draft a welcome message | Same panel: edit, approve under your name, send yourself on WhatsApp |
| Assign a follow-up | **Rotation** `#/rotation`: claim (15-minute lock), call, log the touchpoint with a handoff note. Person page: kind, who (suggested: nearby volunteer with the lightest load; care goes to the pastor), date, private note |
| Who needs attention this week | **This week** (`#/desk`): new visitors to welcome, follow-ups due, people gone quiet (from attendance), care requests |

Push further: **Sunday demo > Load them** adds 500 fictional members with 12 weeks of attendance (generated in `shared/people.ts`, nothing stored), so the quiet ones and the team's load show up. AI drafts "we have missed you" check-ins for them, also approved by a person.

| Area | Where |
|---|---|
| Backend routes | `backend/index.ts` (one `loadWorld` read per request, demo scale) |
| Matching, drafts, checks | `backend/logic.ts`; labelled-line AI answers with an END marker |
| People model | `shared/people.ts`: volunteers, groups, stages, 500 members, quiet detection, assignee suggestion |
| Desk screens | `src/desk/`: Shell (sign-in, who is at the desk, 15-minute idle lock), Week, Rotation, Touch (touchpoint panel), Lounge, People, Person, Groups, Events, Demo |
| Public | `src/pages/Communities.tsx` (`#/communities`): service times, ministries, proposed neighbourhood circles, socials |
| Leadership sheet | `syncLeadershipSheet` in `backend/index.ts`, cron in `cron.json` (every 2 hours), Apps Script in `docs/leadership-sheet.md` |
| Visitor | `src/pages/Connect.tsx`, offline outbox `src/outbox.ts` |
| Design | `src/styles.css` and `docs/design.md` |

## v0.9 and v1.0: member app, CareX, map, insights, Daily Dose, push

| Feature | Where | Guardrail |
|---|---|---|
| Member sign-up and sign-in | `src/member/Gate.tsx`; `/api/member/signup`, `/signin`, `/pin` (`backend/auth.ts`) | Phone kept only as a keyed hash; PIN as salted PBKDF2; 5 wrong PINs lock for 15 minutes. Sign-up also registers a first-timer for the desk. |
| Member link | First-timer card thank-you screen and the lounge WhatsApp welcome | Each link opens its own profile, never another person's record |
| Daily Dose | `dailyDose` in `backend/carex.ts`, home card | Uses first name, stage, hubs, area and today's mood (not stored). Never prayer requests or notes. Fixed words per mood if AI fails. |
| Hubs and CareX | `src/member/Hubs.tsx`, `Hub.tsx`; `askCarex` | Prayer and care messages never reach the AI (`carexRoute`): a fixed caring reply and a "Talk to a pastor" button that creates a pastoral follow-up with no message content. Persona boundaries adapted from BiblioX's El. |
| Hub posts | `checkPost` | Two gates from BiblioX: word filter, then `ai.classify`, fail-closed. Phone numbers never published. |
| Neighbourhood map | `src/member/Near.tsx` (Leaflet + OpenStreetMap) | GPS stays on the phone and only finds the nearest neighbourhood. Dots at area centres; first names only for members who opt in. |
| Insights and growth report | `src/desk/Leaders.tsx`, `reportExport.ts`; `/api/admin/analytics`, `/report` | Counts only. AI drafts the narrative from aggregates; a leader edits it; files are made in the browser. |
| Sharing and invites | `src/member/Share.tsx`, `#/join` | Picture made on the phone; invite link carries a short code, never a phone number |
| Push | `backend/push.ts`, `public/sw.js`, `daily-dose-push` cron (7am Lagos) | Empty pushes (no payload); VAPID keys generated once into the `settings` table |
| Tours | `src/Tour.tsx` | Shown once per device; replay from Me or the Sunday demo page |
| Inclusive design | Me page | Five languages (drafts to check with native speakers), three text sizes, stronger contrast, calm mode; WCAG AA colour pairs |

## Not built yet

Listed in priority order; IDs are from `docs/acceptance-criteria.md`.

0. **PNG app icons** for iPhone home screens (iOS ignores SVG icons) and a PIN reset flow the Red Carpet team can run.
1. **CM-4 offline outbox** is now built in a simple form (the card waits on the phone and sends when back online). A service-worker Background Sync is still to do.
2. **CM-10 and CM-11 push notifications** are built for members (v1.0, Daily Dose reminder). Still to do: reminders for volunteers about due follow-ups.
3. Follow-ups and the "needs attention" list are built. Still to do: a weekly reminder (AppDeploy cron) to the team lead.
4. **CM-14** Gitleaks and Semgrep in CI.
5. Rate limiting on `/api/connect`, and per-volunteer sign-in in place of the shared code.
6. Optional: Yoruba, Hausa and Igbo audio for the welcome card. See `docs/speech-languages.md`.

## Not verified

- **The welcome desk on the live app until `ADMIN_TOKEN` is set** in AppDeploy. The desk flow (suggest, approve, WhatsApp link) is covered by unit tests of the same logic, not yet by a live run.
- **A live AI answer.** The parser and fallback are tested with mocked answers.
- **A real phone.** No real phone camera scan, no Contact Picker (Chrome on Android only), and no PWA install on a phone.
- **A live Twenty CRM.** Tests use the field mapping only.

## Decisions already made

- **AppDeploy hosting** (v0.6.0) in place of the starter's Cloudflare Worker and D1, at the user's request. Routes and rules are unchanged; the Cloudflare version is v0.5.0 in the handoff zip.
- **Twenty is the CRM.**
- **WhatsApp:** the volunteer sends the message through a `wa.me` link; there is no automatic sending.
- **Data sent to the AI:** only the first name, area, gender, marital status, work, visiting or local, the ministries ticked, and the redacted note. Never prayer requests, lounge notes or feedback; those are not sent to the CRM or the leadership sheet either.
- **Home address** on TWB's paper card is asked as a neighbourhood only (PRD privacy rule, NDPA 2023).
- **Journey stages** follow Update 001: welcomed, Mon-Tue wave, came midweek, Sat-Sun wave, second Sunday, integrated. Older records are mapped by `normalizeStage`.
- **StoryPad** (GPL-3.0, Flutter) was read for ideas only; no code was copied. Adopted: pinned people, "on this day" visit anniversaries, note templates, a privacy-safe export and an idle lock. See `docs/twb-alignment.md`.
- **BiblioX:** v0.6 reused the word filter and PWA shell. v0.9 added, at the user's request: hubs, the fail-closed two-gate post check, the El persona boundaries (as CareX), and the verified daily verse from bible-api.com.
- **Map precision:** neighbourhood level only, chosen by the user on 12 December 2026 over approximate or live locations (PRD and NDPA 2023).
- **AfriSpeech:** `africa-tts` is a later option as pre-recorded audio. `afrispeech-selector` is reference only (see `docs/speech-languages.md`).

## Files worth knowing

- `docs/build.md` and `docs/build.pdf` hold the full plan and the 100 open-source repositories. To regenerate both after editing `docs/source/repos.py` or `build.py`, run `bash docs/source/render.sh`. It needs Python 3, pandoc and Playwright.
- `docs/proposed-schema.sql` is the full data design. The migrations implement part of it.
- `docs/brief/Connection_TWB_Hackathon.pdf` is the original hackathon brief.
- `docs/design.md` holds the interface rules. `.claude/skills/` holds two design skills that Claude Code loads automatically.
- `scripts/check-repos.mjs` (`npm run check:repos`) checks that the 100 repositories in build.md still exist and writes `docs/repositories.json`: each one with its tier, install command and how this app uses it.

## Setting up in a new account

1. Clone `connection` and open it in Claude Code. It reads `CLAUDE.md` automatically.
2. Run `npm install`, `npm test` and `npm run typecheck`.
3. To deploy elsewhere on AppDeploy, create an app from the react-vite template with these files, then set `ADMIN_TOKEN` (and optionally `QR_SIGNING_KEY`, `CRM_BASE_URL`, `CRM_API_KEY`) as secrets.

No secrets, API keys or personal details are in this repository.
