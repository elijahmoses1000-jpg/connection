/** What the app keeps about people, why, and who sees it. Keep this in step with the code when either one changes. */
export function PrivacyPage() {
  return (
    <main id="main-content" className="prose" tabIndex={-1}>
      <a className="back" href="#/">
        Back
      </a>
      <h1>How we use your details</h1>
      <p className="hint">The WaterBrook Church, Ikoyi, Lagos. Last updated 25 December 2026.</p>
      <p>
        This page covers the first-timer card, the TWB app and the desk the Red Carpet team uses to follow up. We ask
        for as little as we can, and you choose what to share.
      </p>

      <h2>What we ask for</h2>
      <ul>
        <li>
          <strong>First-timer card:</strong> your first name, and a phone number or email so we can reach you. The rest
          is up to you: last name, neighbourhood, gender, marital status, birthday (day and month only), work, how you
          heard about us, the ministries you like, what you are hoping to find, a prayer request and feedback.
        </li>
        <li>
          <strong>TWB app:</strong> your first name, phone number, a PIN and, if you like, your neighbourhood. We also
          keep the hubs you join, what you post there, the events you say yes to and your game scores.
        </li>
        <li>
          <strong>After your visit:</strong> the Red Carpet team notes the services you came to and the calls or
          messages you had, so you never have to start again with a new person.
        </li>
        <li>
          <strong>Children:</strong> a child is only added when their parent or guardian agrees. We keep their first
          name, age range and any care note, such as an allergy.
        </li>
      </ul>

      <h2>Why we ask</h2>
      <p>
        So a real person can welcome you, suggest a ministry or community that may suit you, and notice if you have been
        away. We only keep your details if you tick the box that says so, and we only call or message you about your visit
        if you tick that box too. Each choice is saved with its date.
      </p>

      <h2>Who sees your details</h2>
      <ul>
        <li>
          <strong>The church team,</strong> who sign in with their own PIN. Prayer requests, pastoral notes and
          children’s care notes open only for the Red Carpet lead and the pastor.
        </li>
        <li>
          <strong>Other members</strong> see your first name on hub posts and in the games. They see it in your
          neighbourhood on the map only if you turn that on.
        </li>
        <li>
          <strong>Church leaders</strong> may keep a follow-up sheet with your name, phone number, neighbourhood, how
          your follow-up is going and the latest call note. If the church connects a contact system, your name, phone number, email and
          neighbourhood go there. Prayer requests are never sent to either one.
        </li>
        <li>
          <strong>The companies that run the app for us:</strong> AppDeploy stores the information, Vercel serves the
          website, OpenAI and AppDeploy provide the AI, and OpenStreetMap supplies the map pictures.
        </li>
      </ul>

      <h2>What the AI sees</h2>
      <ul>
        <li>
          <strong>To suggest a group and draft a welcome:</strong> your first name, neighbourhood, gender, marital
          status, work, whether you are visiting Lagos, the ministries you ticked and what you are hoping to find. Phone
          numbers, emails and links are taken out first. A person checks every draft before it is sent.
        </li>
        <li>
          <strong>In the app:</strong> your Daily Dose uses your first name, neighbourhood, hubs, how you say you
          feel and where you are in settling in. CareX uses the messages you send it and those details, plus your work,
          interests, visits and coming events. Hub posts are checked for safety before others see them.
        </li>
        <li>
          <strong>Never:</strong> your prayer requests or the team’s pastoral notes. If you tell CareX something that
          sounds painful or urgent, the app looks for that first and points you to a pastor instead.
        </li>
      </ul>

      <h2>On your phone</h2>
      <p>
        If you use your location to find people nearby, your exact position stays on your phone and only the
        neighbourhood name is saved. The app keeps a copy of recent pages on your phone so it works with a weak signal.
        Prayer requests are never part of that copy.
      </p>

      <h2>What we do not do</h2>
      <p>
        We do not sell your details, show adverts or use advertising cookies. We count how often parts of the app are
        used so we can improve it.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Until you ask us to delete it, or the church decides it is no longer needed. The lead can review records of people
        we have not seen or spoken to for a long time.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask to see your details, correct them, stop messages or have your record deleted. Speak to anyone on the
        Red Carpet team at a service, Sundays at 10am or Wednesdays at 6:30pm. Hub posts are kept apart from your record,
        so tell us if you would like those taken down too.
      </p>
    </main>
  );
}
