const pptxgen = require('pptxgenjs');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Connection: Team JETS pitch'; pres.author = 'Team JETS';
const notes = [
`PROBLEM (about 45 seconds)
TWB already has a welcome that works. A first-timer is recognised, taken to the lounge, the pastor talks and prays with them, and the Red Carpet team hands over the welcome pack and the first-timer card.
The leak is in the week after Sunday. The card is paper and gets typed into a Google Sheet later. Volunteers call in two waves, Monday to Tuesday before midweek service and Saturday to Sunday before the next Sunday. A tick in the sheet shows someone called, but not what was said, so each caller starts again.
In our discovery talk with a TWB member who knows the follow-up system, we heard two things: most first-timers live around Ikeja, and first-timer retention is dropping.
Outside TWB the pattern is common: in a Faith Perceptions study of 504 church guests who left their details, only 24 percent got any follow-up within 30 days.
Sources: Faith Perceptions via Outreach Magazine. The 36-hour window is a practitioner rule credited to Herb Miller and Bill Easum; we found no primary study, so we present it as a rule of thumb.`,
`SOLUTION (about 40 seconds)
For TWB's Red Carpet team, Connection joins the welcome card, the Google Sheet and the call rotation in one shared desk, so every first-timer hears from a person within 36 hours and finds a group.
The first-timer fills a one-minute card by QR, or a specialist fills it in the lounge after the pastor prays. The desk shows the whole team who needs a welcome, who is due a call and who has gone quiet. The rotation is TWB's own: Monday-Tuesday and Saturday-Sunday waves, three touchpoints, and a handoff note with every call.
Screens are from the working app with fictional sample data.`,
`SPECIAL FEATURES (about 40 seconds)
One journey from card to community: card, welcome, rotation, attendance, ministries.
The command centre shows speed and reach: time to first contact, first touch within 36 hours, who has not been contacted after 72 hours, and who came back. It counts records only, never names or notes.
The map shows where first-timers live and how many we reached; in the sample data Ikeja leads, which matches what we heard.
It goes beyond first-timers: service attendance, current members who go quiet, and next, members ready to be planted. The Google Sheet stays as a read-only mirror for leaders.`,
`HOW AI HELPS (about 40 seconds)
AI reads what each person hopes to find, suggests a real TWB group with reasons, drafts welcome and check-in notes, and writes the leaders' report.
People approve or edit every message and send it from their own WhatsApp. They call, pray and decide.
Guardrails: AI never sees prayer requests or pastor notes; phone numbers are removed first; any group that does not exist is dropped; if AI fails, rules take over and the screen says so.
Tools: OpenAI when a key is set, AppDeploy's built-in model otherwise, rules as the last fallback.`,
`IMPACT (about 40 seconds)
Who benefits: first-timers hear from a real person within 36 hours; Red Carpet volunteers stop retyping and double-calling; pastors see care needs early; leaders get weekly numbers they trust.
Our target, once fully deployed, is 75 to 85 percent more first-timers retained. That is a goal, not a result. We will measure it against TWB's own Google Sheet baseline: second Sunday, joined a group, still here at 90 days.
Next 30 days: run the live desk with the Red Carpet team for four Sundays, beside the sheet, and report weekly.
Next five versions: v1.8 pilot; v1.9 check-in at every service and volunteer reminders; v2.0 current members; v2.1 plantable members, Ikeja-first circles, local languages; v2.2 more churches.`,
`TEAM AND ASK (about 35 seconds)
Team JETS: Mr. Emmanuel, UX and product testing. Mr. Joshua and Dr. Josephine, product development and technical project management. Elijah, backend, AI and production deployment. Mr. Chukwudi, frontend, AI and system design.
What we need: ongoing evaluation of the TWB use case as a case study; access to a few production APIs (WhatsApp Business, AI, SMS); mentorship; market access; and permission to test with other churches and share the results.
We are in R&D and not raising money yet. Church growth is a long value chain. We need what money would buy: tools, mentors and access. With the right go-to-market we expect to break even and stay liquid.
Then go straight to the live demo.`,
];
const alts = ['Problem: TWB first-timer journey and where it leaks', 'Solution: one shared desk', 'Special features: card to community', 'How AI helps', 'Impact and the next five versions', 'Team JETS and the ask'];
for (let i = 0; i < 6; i++) {
  const s = pres.addSlide();
  s.background = { color: '1B1A3F' };
  s.addImage({ path: `${__dirname}/out/slide-${i + 1}.png`, x: 0, y: 0, w: 13.333, h: 7.5, altText: alts[i] });
  s.addNotes(notes[i]);
}
pres.writeFile({ fileName: `${__dirname}/out/deck.pptx` }).then(f => console.log('wrote', f));
