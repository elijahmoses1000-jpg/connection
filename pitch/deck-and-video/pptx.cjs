const pptxgen = require('pptxgenjs');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Connection: Team JETS pitch'; pres.author = 'Team JETS';
const notes = [
`THE PROBLEM (about 40 seconds)
TWB already welcomes new people well: the lounge, the pastor's prayer, the Red Carpet team and the welcome card.
Keeping them requires MORE, and the MORE is the secret to retention and church growth. The gap is the week after. The paper card is typed in later, and callers don't see each other's notes, so each one starts from zero. A TWB member who knows the follow-up system told us fewer first-timers are coming back.
It is common: in one study of 504 church guests, only 1 in 4 heard back within a month (Faith Perceptions, reported by Outreach Magazine).`,
`OUR SOLUTION (about 30 seconds)
Connection is one place for the whole welcome team. Guests fill a one-minute card on their phone. The team's overview shows, every week, who still needs a welcome, who to call next and who needs a pastor.
It works online and offline: with no signal, the guest's card waits on the phone and sends itself when the signal comes back.
These are real screens from the working app, with sample names.`,
`HOW IT WORKS (about 60 seconds)
From first visit to growth, in nine steps. Every step updates the same record, so everyone sees the same thing.
FIRST TIMER
1. Show the QR: a Red Carpet member shows the service QR on their phone (Lounge assist, "Show the welcome QR"). The guest scans it.
2. Guest fills a card: a one-minute card on their own phone. Or the team fills it in for them, or scans the guest's own contact QR.
3. Pastor's welcome: the pastor can add a private note, typed or spoken. Speech is turned into text on the device itself, never sent to a server.
FOLLOW-UP AND ENGAGEMENT
4. Team sees them: the guest appears on the team's This week screen straight away.
5. Welcome and calls: the app suggests a message; a person checks and sends it. Callers aim for three calls before the Wednesday midweek service and see each other's notes.
RETENTION
6. Comes back: next time, the guest scans the service QR again and taps "I am here again". The visit is counted.
7. Gone quiet: people who stop coming are flagged from attendance, so someone checks in.
GROWTH
8. Joins a group: the app suggests a group or ministry and says why. A person decides.
9. Leaders see growth: live counts and a report for TWB leaders.
One record per person: the same phone number is the same person, so there are no duplicates. A person always decides, prayer requests stay private, and with no signal it saves on the phone and syncs later.`,
`THE IMPACT (about 30 seconds)
Our goal, once fully running, is 75 to 85 percent more first-timers who stay. It is a goal, not a result yet; we will measure it against TWB's own records.
Next: test with the Red Carpet team for four Sundays; then every service, including current members; then more churches, sharing what we learn.`,
`TEAM JETS AND WHAT WE NEED (about 30 seconds)
Emmanuel: user testing. Joshua and Dr. Josephine: product and project leads. Elijah: builds and launches. Chukwudi: design and build.
What we need: feedback, by following TWB as a case study; a few tools to run it for real; mentors; introductions to churches; and permission to try it in more churches.
We are not raising money yet. Scan the code to try it now: https://twbconnect.vercel.app`,
];
const alts = ['The problem: TWB welcomes people well, keeping them requires MORE, and the MORE is the secret to retention and church growth', 'Our solution: one place for the whole welcome team, with the guest card, the team overview, and a note that it works online and offline', 'How it works: nine steps in four stages, first timer, follow-up and engagement, retention and growth, all synced to one record per person', 'The impact: goal of 75 to 85 percent more first-timers who stay', 'Team JETS with photos of Emmanuel, Joshua, Dr. Josephine and Elijah, and Chukwudi\'s initial; what we need; and a QR code to try the app'];
for (let i = 0; i < notes.length; i++) {
  const s = pres.addSlide();
  s.background = { color: '1B1A3F' };
  s.addImage({ path: `${__dirname}/out/slide-${i + 1}.png`, x: 0, y: 0, w: 13.333, h: 7.5, altText: alts[i] });
  s.addNotes(notes[i]);
}
pres.writeFile({ fileName: `${__dirname}/out/deck.pptx` }).then(f => console.log('wrote', f));
