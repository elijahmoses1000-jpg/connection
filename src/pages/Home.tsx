import {
  ArrowRight,
  Armchair,
  ArrowsClockwise,
  ChartLineUp,
  ChatsCircle,
  EyeSlash,
  HandHeart,
  MapPin,
  ShieldCheck,
  SunHorizon,
  UserCheck,
} from '@phosphor-icons/react';
import { InstallApp } from '../InstallApp';
import { Suspense, lazy, useEffect, useState, type MouseEvent } from 'react';
import { GROUPS } from '../../shared/people';
import { api, connectUrl } from '../api';
import { Logo } from '../ui';

const FEATURES = [
  {
    icon: SunHorizon,
    title: 'Daily Dose',
    text: 'A short word each morning, written for the person reading it and shaped by how they feel today.',
    who: 'Members',
  },
  {
    icon: ChatsCircle,
    title: 'Hubs, hosted by CareX',
    text: 'Every ministry and neighbourhood has a hub. CareX answers questions; anything personal goes to a pastor.',
    who: 'Members',
  },
  {
    icon: MapPin,
    title: 'People near you',
    text: 'See how many people from TWB live in your neighbourhood. Only areas are shown, never homes.',
    who: 'Members',
  },
  {
    icon: ArrowsClockwise,
    title: 'Red Carpet rotation',
    text: 'Mon-Tue and Sat-Sun follow-up waves, three touchpoints each, with a handoff note for the next caller.',
    who: 'Church team',
  },
  {
    icon: Armchair,
    title: 'Lounge assist',
    text: 'Register a guest in the lounge in thirty seconds and send their welcome from your own WhatsApp.',
    who: 'Church team',
  },
  {
    icon: ChartLineUp,
    title: 'Insights and reports',
    text: 'The numbers leaders need, and a growth report drafted from counts only, as PowerPoint, Word or PDF.',
    who: 'Leaders',
  },
];

const HONEST: [string, string, string][] = [
  ['First-timer card and storage', 'Real', 'Saved to the database with the visitor’s consent.'],
  ['Matching and welcome drafts', 'Real AI', 'A named volunteer approves every message before it is sent.'],
  ['Member app, hubs and CareX', 'Real', 'Prayer and care requests go to a person, never to the AI.'],
  ['Daily Dose and reminders', 'Real', 'Written each morning; the 7am push carries no personal content.'],
  ['Neighbourhood map', 'Real', 'Area centres only. Exact locations never leave the phone.'],
  ['Rotation, lounge assist, follow-ups', 'Real', 'Claims, touchpoints and handoff notes stored for the team.'],
  ['Insights and growth report', 'Real', 'Counts only; files are made in the browser.'],
  ['Works offline', 'Real', 'Saved pages open with no signal. Calls, lounge cards and check-ins wait on the phone and send when the signal returns.'],
  ['Church games and leaderboard', 'Real', 'Ten games in the member app: Verse Maze, Sunday Quiz, Connect Bingo and live Hub Rooms, plus six new every day (Verse Builder, Who Am I?, Pairs, Books in Order, True or False, Daily Dare). The server scores every game; hubs compete in a monthly Hub Cup. Sample players on the board are marked.'],
  ['Install the app', 'Real', 'An Install button on the site, the member app and the desk. Chrome, Edge and Samsung Internet show their own prompt; iPhone, iPad, Safari on a Mac and Firefox get the steps for that browser. Every screen fits phones from 320px wide.'],
  ['Import and export', 'Real', 'The lead or pastor brings in the team\'s own list from Excel, CSV, Word or PDF (read on the computer, checked like a welcome card, notes and prayer columns left out) and exports people or follow-ups as Excel, CSV, Word or PDF.'],
  ['Adding team members', 'Real', 'The lead adds a new team member on the Team page; they set their own PIN. Someone who leaves keeps their name on past work, and their follow-ups move on.'],
  ['Leadership Google Sheet', 'Ready', 'Mirrors the desk every 2 hours once TWB connects its sheet.'],
  ['500 members and attendance', 'Simulated', 'Fictional people with 12 weeks of made-up attendance, for the demo.'],
  ['Church CRM', 'Connected', 'Built in and live: every card, call, stage change and group join lands in one record (Command centre, People, Records, Audit) as it happens.'],
];

// The live neighbourhood scene beside the front door (three.js, loaded after the page shows).
import { CircleOfPeople } from '../CircleOfPeople';
const CityMap = lazy(() => import('../three/CityMap'));
const HERO_AREAS = GROUPS.filter(g => !g.official && g.area).map(g => ({ area: g.area as string, count: 1 }));

/** In-page links: the app uses hash routes, so scroll in code instead of changing the hash. */
const jump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

export function HomePage() {
  const [demoLink, setDemoLink] = useState<string>();
  const [db, setDb] = useState<'checking' | 'ok' | 'down'>('checking');

  useEffect(() => {
    let live = true;
    api<{ eventId: string; token: string }>('/api/demo/connect-link')
      .then(r => live && setDemoLink(connectUrl(r.eventId, r.token)))
      .catch(() => undefined);
    api('/api/demo-status')
      .then(() => live && setDb('ok'))
      .catch(() => live && setDb('down'));
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <header className="site-nav">
        <div className="inner">
          <a className="wordmark" href="#/" aria-label="Connection, home">
            <Logo />
          </a>
          <nav className="nav-links" aria-label="Site">
            <a href="#/" onClick={jump('features')}>
              Features
            </a>
            <a href="#/" onClick={jump('journey')}>
              How it works
            </a>
            <a href="#/communities">Ministries</a>
            <a href="#/privacy">Privacy</a>
          </nav>
          <div className="row nav-actions" style={{ gap: '0.5rem' }}>
            <InstallApp compact />
            <a className="btn quiet hide-narrow" href="#/desk">
              Church team
            </a>
            <a className="btn ink" href="#/app">
              Open the app
            </a>
          </div>
        </div>
      </header>

      <div className="public">
        <main id="main-content" tabIndex={-1}>
          <section className="hero enter">
            <div>
              <span className="badge">
                <span>New</span> The WaterBrook Church, Ikoyi
              </span>
              <h1 className="display">
                No one stays a <span className="z-word">stranger.</span>
              </h1>
              <p className="lede">
                First-timers say hello with a QR code and get their own app: a Daily Dose, hubs for what they love, and
                people from TWB who live nearby. The Red Carpet team gets a calm list of who to call, and AI help that a
                person always checks.
              </p>
              <nav className="tickets" aria-label="Where to start">
                <a className="ticket t1" href="#/app">
                  <b>Join the TWB app</b>
                  <em>members</em>
                  <i>Daily Dose, hubs, people near you, and CareX for questions.</i>
                </a>
                {demoLink && (
                  <a className="ticket t2" href={demoLink}>
                    <b>First-timer card</b>
                    <em>1 minute</em>
                    <i>What a guest fills in after scanning the QR code at church.</i>
                  </a>
                )}
                <a className="ticket t3" href="#/communities">
                  <b>Ministries and circles</b>
                  <em>public</em>
                  <i>Service times, TWB ministries and the neighbourhood circles.</i>
                </a>
                <a className="ticket t4" href="#/desk">
                  <b>Church team desk</b>
                  <em>staff</em>
                  <i>Rotation, lounge assist, people, groups and insights.</i>
                </a>
              </nav>
              <div className="meta">
                <span>Sundays 10:00am</span>
                <span>Wednesdays 6:30pm</span>
                <span>Five languages</span>
              </div>
            </div>

            <div className="hero-stage">
              <Suspense fallback={<div className="city-map city-map-fallback" style={{ height: 380 }}>Loading the map</div>}>
                <CityMap
                  areas={HERO_AREAS}
                  showCounts={false}
                  height={380}
                  label={`TWB in Ikoyi and the neighbourhood circles around it: ${HERO_AREAS.map(a => a.area).join(', ')}`}
                />
              </Suspense>
              <div className="preview" aria-label="A preview of the member app">
                <div className="preview-bar" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="preview-body">
                  <div className="preview-card tall">
                    <span className="eyebrow">Daily Dose</span>
                    <h3>Room at the table</h3>
                    <p>
                      New places take time, Ada. You do not have to have it all figured out to belong here. Someone saved
                      you a seat on Wednesday.
                    </p>
                    <p className="affirm">Ada, you are made for more.</p>
                  </div>
                  <div className="preview-card">
                    <span className="eyebrow">Next service</span>
                    <h3>Midweek Prayer</h3>
                    <p>Wednesday, 6:30pm. Ikoyi.</p>
                  </div>
                  <div className="preview-card">
                    <span className="eyebrow">Picked for you</span>
                    <ul>
                      <li>
                        <b>Creatives</b> <span>Join</span>
                      </li>
                      <li>
                        <b>Yaba Circle</b> <span>Join</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="section" id="features" aria-labelledby="features-title">
            <div className="section-head">
              <span className="eyebrow">Two apps, one church</span>
              <h2 id="features-title">Everything a first-timer needs, and everything the team needs to follow up.</h2>
              <p>Members get a warm, personal app. The Red Carpet team and leaders get a calm desk with the full picture.</p>
            </div>
            <div className="feature-grid">
              {FEATURES.map(f => (
                <article className="feature" key={f.title}>
                  <f.icon size={22} aria-hidden="true" />
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                  <span className="who">{f.who}</span>
                </article>
              ))}
            </div>
          </section>

          <section className="section" id="circle" aria-labelledby="circle-title">
            <div className="circle-section">
              <div className="section-head">
                <span className="eyebrow">Everyone in the loop</span>
                <h2 id="circle-title">One circle around every first-timer.</h2>
                <p className="muted" style={{ marginTop: '0.75rem' }}>
                  TWB already has the people: Red Carpet, pastors, callers, group leaders and friends. Connection keeps them joined up, so
                  each one knows what the last one did. Tap a person to see their part.
                </p>
              </div>
              <CircleOfPeople />
            </div>
          </section>

          <section className="section" id="journey" aria-labelledby="journey-title">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 id="journey-title">A first-timer’s first two weeks at TWB.</h2>
            </div>
            <ol className="timeline4">
              <li>
                <strong>Sunday, 10am</strong>
                <span>Welcomed in the lounge. They scan the QR code, or Red Carpet registers them in thirty seconds.</span>
              </li>
              <li>
                <strong>Monday and Tuesday</strong>
                <span>Three touchpoints. Each caller picks up the last caller’s note, so nobody repeats a question.</span>
              </li>
              <li>
                <strong>Wednesday, then Sunday</strong>
                <span>Midweek prayer at 6:30pm, a Saturday call, and a second Sunday that feels familiar.</span>
              </li>
              <li>
                <strong>A place to belong</strong>
                <span>
                  A ministry or community, matched on their card and their own words. <a href="#/communities">See the ministries</a>
                </span>
              </li>
            </ol>
          </section>

          <section className="section" aria-labelledby="trust-title">
            <div className="section-head">
              <span className="eyebrow">Care, kept human</span>
              <h2 id="trust-title">Built for trust from the first hello.</h2>
            </div>
            <div className="trust">
              <div>
                <UserCheck size={22} color="var(--accent)" aria-hidden="true" />
                <h3>A person approves every message</h3>
                <p>AI drafts; a named volunteer reads, edits and sends from their own phone. Nothing goes out on its own.</p>
              </div>
              <div>
                <HandHeart size={22} color="var(--accent)" aria-hidden="true" />
                <h3>Prayer stays with people</h3>
                <p>Prayer requests and pastoral notes never reach the AI, the CRM or any report. A pastor follows up.</p>
              </div>
              <div>
                <EyeSlash size={22} color="var(--accent)" aria-hidden="true" />
                <h3>Neighbourhoods, never homes</h3>
                <p>Location stays on the phone. Consent is asked plainly, and fictional data is used for the demo.</p>
              </div>
            </div>
          </section>

          <section className="honest" aria-labelledby="honest-title">
            <div className="section-head">
              <span className="eyebrow">For the judges</span>
              <h2 id="honest-title">What is real and what is simulated.</h2>
              <p>Built for the TWB AI Hackathon 2026, Challenge 02. Only fictional or consented details are used.</p>
            </div>
            <dl>
              {HONEST.map(([what, status, how]) => (
                <div key={what}>
                  <dt>{what}</dt>
                  <dd>
                    <span className={status === 'Simulated' ? 'pill warn' : status === 'Optional' || status === 'Ready' ? 'pill' : 'pill accent'}>
                      {status}
                    </span>
                  </dd>
                  <dd>{how}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="section" aria-labelledby="cta-title">
            <div className="cta-band">
              <div>
                <h2 id="cta-title">There is a place for you here.</h2>
                <p className="muted" style={{ marginTop: '0.5rem' }}>
                  Join in a minute with your phone number. No password to remember.
                </p>
              </div>
              <div className="row">
                <a className="btn primary big" href="#/app">
                  Join the TWB app <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </a>
                <a className="btn big" href="#/desk">
                  <ShieldCheck size={18} aria-hidden="true" /> Church team sign in
                </a>
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <a className="wordmark" href="#/">
            <Logo sub="The WaterBrook Church" />
          </a>
          <nav aria-label="Footer">
            <a href="#/communities">Ministries</a>
            <a href="#/privacy">How we use your details</a>
            <a href="#/desk">Church team</a>
          </nav>
          <span role="status" className={`status-dot ${db === 'ok' ? 'ok' : db === 'down' ? 'down' : ''}`}>
            {db === 'checking' ? 'Checking the service' : db === 'ok' ? 'All systems normal' : 'The service did not answer'}
          </span>
        </footer>
      </div>
    </>
  );
}
