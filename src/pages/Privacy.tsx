/** What the welcome card collects and who sees it. A plain-language starting draft, not legal advice. */
export function PrivacyPage() {
  return (
    <main id="main-content" className="desk narrow prose" tabIndex={-1}>
      <a className="back" href="#/">
        Back
      </a>
      <h1>How we use your details</h1>
      <p className="hint">
        A starting draft for the hackathon demo. The church should review it
        before real use. It is not legal advice.
      </p>

      <h2>What the welcome card asks for</h2>
      <p>
        Your first name, and a phone number or email so we can reach you. If you
        choose, your last name, the area of Lagos you live in, your stage of
        life, and a few words about what you are hoping to find.
      </p>

      <h2>Why</h2>
      <p>
        So someone from the welcome team can say hello this week, if you ticked
        that box, and suggest a group that might suit you. We only keep your
        details if you tick “Keep my details”. Each choice is saved with the
        date you made it.
      </p>

      <h2>Who sees it</h2>
      <ul>
        <li>
          The church’s welcome volunteers, who sign in with an access code.
        </li>
        <li>
          An AI helper suggests a group and drafts a first message. It sees only
          your first name, area, stage of life and your note, with any phone
          numbers, emails and links removed. A volunteer checks every suggestion
          before anything is sent.
        </li>
        <li>
          If the church connects its contact system (CRM), your name, phone,
          email and area are copied there. Your note is not.
        </li>
      </ul>
      <p>
        If your note mentions something painful or private, it is not sent to
        the AI. A person reads it and a pastor may follow up.
      </p>

      <h2>What we do not do</h2>
      <p>
        No advertising, no tracking cookies, and no sharing with anyone outside
        the church.
      </p>

      <h2>Changing your mind</h2>
      <p>
        Ask any welcome volunteer to correct or delete your details. [CONFIRM
        WITH CHURCH: a contact email for requests.]
      </p>
    </main>
  );
}
