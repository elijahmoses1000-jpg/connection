const pptxgen = require('pptxgenjs');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Connection: Team JETS pitch'; pres.author = 'Team JETS';
const notes = [
`THE PROBLEM (about 50 seconds). Challenge 02: Connection Matters.
Meet Chidi, the case in TWB's own brief. New to Lagos, he visits, fills in a welcome card and goes home. Nobody calls. He comes twice more, sits in the same seat and leaves early. Six months later he says he never really "got in".
TWB welcomes new people well. Keeping them requires MORE, and the MORE is the secret to retention and church growth.
The numbers. Timing: a visit within 36 hours brings back about 85 percent, within 72 hours 60 percent, after a week 15 percent. This is a practitioner estimate credited to Herb Miller (ChurchLeadership.com), not a controlled study.
Follow-up is rare: in a Faith Perceptions survey of 1,321 first-time guests, 504 left contact details, 359 of them unchurched or de-churched, and only 119, or 24 percent, heard anything 30 days later (Outreach Magazine).
Structure pays: churches with a structured follow-up plan report upwards of 25 percent of visitors joining. This is a practitioner benchmark (REACHRIGHT), not a study.
Discipleship keeps people: a study of 234 congregants and leaders in Uganda found Bible study and discipleship (weekly sessions, mentors, new-convert classes) the strongest predictor of retention, r = 0.702, with a model explaining 65.9 percent (Kasibayo, Nuwatuhaire and Ainomugisha, IJRISS 2025, Kabwohe, Diocese of West Ankole). We could not open the full paper from our network to check these two figures.
Outside church, sales research says the same: responding within an hour beats waiting a day (Oldroyd with MIT and InsideSales; Harvard Business Review 2011). That is sales leads, not church.`,
`OUR SOLUTION (about 45 seconds)
For TWB's Red Carpet team, Connection keeps every first-timer on one shared record, from the welcome card to a group, so no one who walks in stays a stranger.
Nine steps in four stages. First timer: scan the QR, fill a one-minute card, and the pastor adds a private note, typed or spoken. Follow-up: the team sees them straight away, and a person sends the welcome and makes the calls. Retention: a returning guest checks in with one tap, and people who go quiet are flagged. Growth: they join a group, and leaders see growth.
Every step updates the same record. It works online and offline.
Why not a church database? Tools like Planning Center or Breeze store records. Connection runs the week after Sunday: shared call notes, drafts a person approves, and a one-tap return.
Also in the app: the team brings in the list it already keeps (Excel, CSV, Word or PDF) and takes tables out the same ways; the lead adds new team members; and ten church games (six new every day) with a monthly Hub Cup keep members playing together between Sundays.`,
`HOW AI POWERS IT (about 50 seconds)
AI drafts; a person decides. AI reads the guest's own words on the card, matches them to TWB's real groups with reasons, drafts the welcome and the "we missed you" check-ins, and writes the leaders' report from counts only.
Built with OpenAI GPT models. If OpenAI is down it uses AppDeploy's built-in model, and if both fail it uses plain rules. Voice notes use the browser's on-device speech recognition, with clean-up ported from the open-source Handy app.
Human in the loop: the AI suggests, a volunteer checks, edits, approves or rejects, and the volunteer sends it from their own WhatsApp. Nothing goes out on its own.
In the member app, CareX, the hub host, answers each person with what it may know: their hubs, interests, journey stage and the next events. Never prayer notes, gender or marital status.
Guardrails: prayer and care notes never reach the AI, the CRM, logs or a push. If the AI is unsure or its answer is cut off, the app says so and uses a checked template; groups that do not exist are removed.`,
`IMPACT AND FEASIBILITY (about 40 seconds)
Our goal, once fully running, is 75 to 85 percent more first-timers who stay. It is a goal, not a result yet; we will measure it against TWB's own records during the pilot.
Who benefits: first-timers hear from a person within 36 hours; Red Carpet volunteers stop retyping and see the last caller's note; pastors get care requests privately; leaders see live counts, never names.
Feasibility and our test case: a TWB member who knows the follow-up walked us through it as it runs today: lounge, paper card, a Google Sheet, callers ticking a box, and the week after Sunday is where people slip away. We rebuilt each step around that (Mon-Tue and Sat-Sun call waves, handoff notes, lounge assist, a leadership sheet, one-tap return), then ran 500 fictional members through 12 weeks of attendance. It runs on the phones the team already has, online or offline: no new hardware, no app store.
How it scales: a four-Sunday pilot with the Red Carpet team, then every service, Sunday and midweek, then more churches with their own groups.`,
`TEAM JETS AND LIVE DEMO (about 30 seconds)
Emmanuel: user testing; a business professional. Joshua: product lead; an embedded and IoT engineer with more than 5 years of experience. Dr. Josephine: research and venture lead; a medical doctor and founder of an eye-care startup. Elijah Moses: builder, AI and full stack; an agentic engineer and business developer with 10 years of experience. Chukwudi: developer; a full-stack developer and IoT engineer.
What we need: feedback, tools, mentors, introductions and church pilots. We are not raising money yet.
Scan the code for the live demo: https://twbconnect.vercel.app`,
];
const alts = ['The problem, challenge 02: Chidi, the case from the TWB brief, and four facts with sources: 85 percent return when visited within 36 hours, only 24 percent of guests heard back within 30 days, 25 percent or more join with a structured plan, and discipleship best predicts retention (r = 0.70)', 'Our solution: for TWB\'s Red Carpet team, Connection keeps every first-timer on one shared record; nine steps in four stages; works online and offline; how it differs from church databases', 'How AI powers it: the group suggestion screen, AI suggests, a person checks, a person sends, and three guardrails', 'Impact and feasibility: goal of 75 to 85 percent more first-timers who stay, the TWB member test case, who benefits, and how it scales', 'Team JETS with photos of Emmanuel, Joshua, Dr. Josephine and Elijah Moses, and Chukwudi\'s initial, their roles, what we need, and a QR code for the live demo'];
for (let i = 0; i < notes.length; i++) {
  const s = pres.addSlide();
  s.background = { color: '1B1A3F' };
  s.addImage({ path: `${__dirname}/out/slide-${i + 1}.png`, x: 0, y: 0, w: 13.333, h: 7.5, altText: alts[i] });
  s.addNotes(notes[i]);
}
pres.writeFile({ fileName: `${__dirname}/out/deck.pptx` }).then(f => console.log('wrote', f));
