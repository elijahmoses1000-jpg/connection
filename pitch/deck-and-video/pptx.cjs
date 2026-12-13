const pptxgen = require('pptxgenjs');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Connection: Team JETS pitch'; pres.author = 'Team JETS';
const notes = [
`THE PROBLEM (about 50 seconds). Challenge 02: Connection Matters.
Meet Adaora, new in Lagos. She is fictional, but her steps are how TWB follows up today, as a TWB member described it to us.
Sunday: the pastor welcomes her in the lounge and she fills in a paper card. That week: the card is retyped into a sheet, and three callers ring her, each starting from zero. By week six nobody remembers what she shared. She sits at the back, then stops coming.
TWB welcomes new people well. Keeping them requires MORE, and the MORE is the secret to retention and church growth.
The numbers: in a study of 504 church guests, only 24 percent heard anything back within 30 days (Faith Perceptions, Outreach Magazine). Speed matters: a study by James Oldroyd with MIT and InsideSales found sales leads called within 5 minutes were 21 times likelier to qualify than at 30 minutes. That is sales, not church, and we found no MIT study on church follow-up. And 80 percent of churches still use printed guest cards (Lifeway Research, 2025).`,
`OUR SOLUTION (about 45 seconds)
For TWB's Red Carpet team, Connection keeps every first-timer on one shared record, from the welcome card to a group, so no one who walks in stays a stranger.
Nine steps in four stages. First timer: scan the QR, fill a one-minute card, and the pastor adds a private note, typed or spoken. Follow-up: the team sees them straight away, and a person sends the welcome and makes the calls. Retention: a returning guest checks in with one tap, and people who go quiet are flagged. Growth: they join a group, and leaders see growth.
Every step updates the same record. It works online and offline.
Why not a church database? Tools like Planning Center or Breeze store records. Connection runs the week after Sunday: shared call notes, drafts a person approves, and a one-tap return.`,
`HOW AI POWERS IT (about 50 seconds)
AI drafts; a person decides. AI reads the guest's own words on the card, matches them to TWB's real groups with reasons, drafts the welcome and the "we missed you" check-ins, and writes the leaders' report from counts only.
Built with OpenAI GPT models. If OpenAI is down it uses AppDeploy's built-in model, and if both fail it uses plain rules. Voice notes use the browser's on-device speech recognition, with clean-up ported from the open-source Handy app.
Human in the loop: the AI suggests, a volunteer checks, edits, approves or rejects, and the volunteer sends it from their own WhatsApp. Nothing goes out on its own.
Guardrails: prayer and care notes never reach the AI, the CRM, logs or a push. If the AI is unsure or its answer is cut off, the app says so and uses a checked template; groups that do not exist are removed.`,
`IMPACT AND FEASIBILITY (about 40 seconds)
Our goal, once fully running, is 75 to 85 percent more first-timers who stay. It is a goal, not a result yet; we will measure it against TWB's own records during the pilot.
Who benefits: first-timers hear from a person within 36 hours; Red Carpet volunteers stop retyping and see the last caller's note; pastors get care requests privately; leaders see live counts, never names.
Feasibility: tested with 500 fictional members and 12 weeks of attendance. It runs on the phones the team already has: no new hardware, no app store.
How it scales: a four-Sunday pilot with the Red Carpet team, then every service, Sunday and midweek, then more churches with their own groups.`,
`TEAM JETS AND LIVE DEMO (about 30 seconds)
Emmanuel: user testing; a business professional. Joshua: product lead; an embedded and IoT engineer with more than 5 years of experience. Dr. Josephine: research and venture lead; a medical doctor and founder of an eye-care startup. Elijah Moses: builder, AI and full stack; an agentic engineer and business developer with 10 years of experience. Chukwudi: developer; a full-stack developer and IoT engineer.
What we need: feedback, tools, mentors, introductions and church pilots. We are not raising money yet.
Scan the code for the live demo: https://twbconnect.vercel.app`,
];
const alts = ['The problem, challenge 02: the story of Adaora, a fictional first-timer, and three facts: 24 percent of guests heard back within 30 days, leads called within 5 minutes were 21 times likelier to qualify, and 80 percent of churches use printed cards', 'Our solution: for TWB\'s Red Carpet team, Connection keeps every first-timer on one shared record; nine steps in four stages; works online and offline; how it differs from church databases', 'How AI powers it: the group suggestion screen, AI suggests, a person checks, a person sends, and three guardrails', 'Impact and feasibility: goal of 75 to 85 percent more first-timers who stay, who benefits, and how it scales', 'Team JETS with photos of Emmanuel, Joshua, Dr. Josephine and Elijah Moses, and Chukwudi\'s initial, their roles, what we need, and a QR code for the live demo'];
for (let i = 0; i < notes.length; i++) {
  const s = pres.addSlide();
  s.background = { color: '1B1A3F' };
  s.addImage({ path: `${__dirname}/out/slide-${i + 1}.png`, x: 0, y: 0, w: 13.333, h: 7.5, altText: alts[i] });
  s.addNotes(notes[i]);
}
pres.writeFile({ fileName: `${__dirname}/out/deck.pptx` }).then(f => console.log('wrote', f));
