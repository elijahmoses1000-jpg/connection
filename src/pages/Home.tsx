import { ArrowRight, CalendarCheck, ChartLineUp, HandHeart, Handshake, Phone, UsersThree } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { api, connectUrl } from '../api';

const HONEST: [string, string, string][] = [
  ['QR welcome card, storage, vCard', 'Real', 'Visitors scan, fill in the card and are saved to the database with their consent.'],
  ['Group suggestions and messages', 'Real AI', 'AppDeploy AI reads their own words. A named volunteer approves every message.'],
  ['Member app, hubs and CareX', 'Real', 'Each first-timer gets their own app link: hubs for what they love, CareX to answer questions, a pastor on request.'],
  ['Neighbourhood map', 'Real', 'Counts and opted-in first names per neighbourhood. Exact locations never leave the phone.'],
  ['Insights and growth report', 'Real', 'Analytics for leaders, and a report drafted from counts only, as PowerPoint, Word or PDF.'],
  ['Rotation waves and touchpoints', 'Real', 'Mon-Tue and Sat-Sun waves, 3 touchpoints each, 15-minute claim locks and handoff notes.'],
  ['Red Carpet lounge assist', 'Real', 'Specialists register guests in the lounge and send a WhatsApp welcome from their own phone.'],
  ['Follow-ups and the weekly list', 'Real', 'Assigned, tracked and closed by volunteers on the welcome desk.'],
  ['Leadership Google Sheet', 'Ready', 'Mirrors the desk every 2 hours once TWB connects its sheet. Never includes prayer requests.'],
  ['500 members and attendance', 'Simulated', 'Fictional people with 12 weeks of made-up attendance, for the demo.'],
  ['Sending on WhatsApp', 'By hand', 'The volunteer sends from their own phone. Nothing is sent automatically.'],
  ['CRM sync', 'Optional', 'Twenty CRM sync works when the church connects one. Not connected for the demo.'],
];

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
    <div className="public">
      <header className="topbar">
        <a className="wordmark" href="#/">
          <HandHeart size={26} weight="duotone" />
          Connection
        </a>
        <a className="btn quiet" href="#/desk">
          Welcome desk
        </a>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="hero enter">
          <div>
            <h1>No one stays a stranger.</h1>
            <p className="lede">
              First-timers at The WaterBrook Church say hello with a QR code. The Red Carpet team gets a calm weekly
              list of who to call, and AI help that a person always checks.
            </p>
            <div className="doors">
              <a className="door members" href="#/app">
                <UsersThree size={28} weight="duotone" color="var(--accent)" />
                <strong>I'm part of TWB</strong>
                <span className="muted">Your hubs, CareX, today's word and who lives near you.</span>
                <span className="small">
                  Open the member app <ArrowRight size={14} weight="bold" />
                </span>
              </a>
              <a className="door" href="#/desk">
                <ChartLineUp size={28} weight="duotone" color="var(--accent)" />
                <strong>Church team</strong>
                <span className="muted">Red Carpet desk, rotation, lounge assist, insights and the growth report.</span>
                <span className="small">
                  Open the desk <ArrowRight size={14} weight="bold" />
                </span>
              </a>
            </div>
            {demoLink && (
              <a className="btn big" href={demoLink}>
                Try the first-timer card
              </a>
            )}
          </div>

          <div className="journey-card">
            <h2>A first-timer's first two weeks at TWB</h2>
            <ol>
              <li>
                <Handshake size={22} weight="duotone" />
                <div>
                  <strong>Sunday, 10am: welcomed in the lounge</strong>
                  <span>The pastor prays with them. They scan the QR, or Red Carpet registers them.</span>
                </div>
              </li>
              <li>
                <Phone size={22} weight="duotone" />
                <div>
                  <strong>Monday and Tuesday: three touchpoints</strong>
                  <span>Red Carpet calls in turns, each picking up the last caller's note.</span>
                </div>
              </li>
              <li>
                <CalendarCheck size={22} weight="duotone" />
                <div>
                  <strong>Wednesday 6:30pm, then Sunday 10am</strong>
                  <span>Midweek prayer, then a second Sunday, with a Sat-Sun call in between.</span>
                </div>
              </li>
              <li>
                <UsersThree size={22} weight="duotone" />
                <div>
                  <strong>Then: a ministry or community</strong>
                  <span>Matched on their card and their own words. <a href="#/communities" style={{ color: 'inherit' }}>See the ministries</a></span>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="honest" aria-labelledby="honest-title">
          <h2 id="honest-title">What is real and what is simulated</h2>
          <p className="muted" style={{ marginTop: '0.5rem', maxWidth: '40rem' }}>
            Built for the TWB AI Hackathon 2026, Challenge 02. Only fictional or consented details are used.
          </p>
          <dl>
            {HONEST.map(([what, status, how]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>
                  <span className={status === 'Simulated' ? 'pill warn' : 'pill accent'}>{status}</span>
                </dd>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="footer">
        <span>The WaterBrook Church, Ikoyi</span>
        <a href="#/privacy">How we use your details</a>
        <span role="status">
          {db === 'checking' ? 'Checking the database' : db === 'ok' ? 'Connected to the database' : 'The database did not answer'}
        </span>
      </footer>
    </div>
  );
}
