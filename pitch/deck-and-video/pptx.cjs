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
`HOW IT WORKS (about 45 seconds)
One simple flow for the Red Carpet team, start to finish.
1. Show the QR: a Red Carpet member shows the service QR on their phone (Lounge assist, "Show the welcome QR").
2. Guest fills a card: the guest scans it with their camera and fills in a one-minute card on their own phone.
3. Team sees them: the card arrives on the team's This week screen straight away.
4. Welcome and call: the app suggests a group and a message, a team member checks it and sends it. Callers see each other's notes.
5. Comes back: next time, the guest scans the service QR again and taps "I am here again". The visit is counted automatically.
Each guest gets their own record. If the same phone number comes in again, it is the same person, so there are no duplicates.
Prefer typing? The team can fill in the card for the guest, or scan the guest's own contact QR. A person always decides, and prayer requests stay private.`,
`THE IMPACT (about 30 seconds)
Our goal, once fully running, is 75 to 85 percent more first-timers who stay. It is a goal, not a result yet; we will measure it against TWB's own records.
Next: test with the Red Carpet team for four Sundays; then every service, including current members; then more churches, sharing what we learn.`,
`TEAM JETS AND WHAT WE NEED (about 30 seconds)
Emmanuel: user testing. Joshua and Dr. Josephine: product and project leads. Elijah: builds and launches. Chukwudi: design and build.
What we need: feedback, by following TWB as a case study; a few tools to run it for real; mentors; introductions to churches; and permission to try it in more churches.
We are not raising money yet. Scan the code to try it now: https://twbconnect.vercel.app`,
];
const alts = ['The problem: TWB welcomes people well, keeping them requires MORE, and the MORE is the secret to retention and church growth', 'Our solution: one place for the whole welcome team, with the guest card, the team overview, and a note that it works online and offline', 'How it works: the Red Carpet flow in five steps, from showing the QR to a one-tap return visit', 'The impact: goal of 75 to 85 percent more first-timers who stay', 'Team JETS with photos of Emmanuel, Joshua, Dr. Josephine and Elijah, and Chukwudi\'s initial; what we need; and a QR code to try the app'];
for (let i = 0; i < notes.length; i++) {
  const s = pres.addSlide();
  s.background = { color: '1B1A3F' };
  s.addImage({ path: `${__dirname}/out/slide-${i + 1}.png`, x: 0, y: 0, w: 13.333, h: 7.5, altText: alts[i] });
  s.addNotes(notes[i]);
}
pres.writeFile({ fileName: `${__dirname}/out/deck.pptx` }).then(f => console.log('wrote', f));
