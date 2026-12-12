import { ArrowRight, Coffee, HandHeart, Handshake, UsersThree } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { api, connectUrl } from '../api';

const HONEST: [string, string, string][] = [
  ['QR welcome card, storage, vCard', 'Real', 'Visitors scan, fill in the card and are saved to the database with their consent.'],
  ['Group suggestions and messages', 'Real AI', 'AppDeploy AI reads their own words. A named volunteer approves every message.'],
  ['Follow-ups and the weekly list', 'Real', 'Assigned, tracked and closed by volunteers on the welcome desk.'],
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
              Visitors say hello with a QR code. The welcome team gets a calm weekly list of who to reach, and AI
              help that a person always checks.
            </p>
            <div className="row">
              <a className="btn primary big" href="#/desk">
                Open the welcome desk
                <ArrowRight size={18} weight="bold" />
              </a>
              {demoLink && (
                <a className="btn big" href={demoLink}>
                  Try the visitor card
                </a>
              )}
            </div>
          </div>

          <div className="journey-card">
            <h2>The first 30 days at The WaterBrook Church</h2>
            <ol>
              <li>
                <Handshake size={22} weight="duotone" />
                <div>
                  <strong>Sunday: a welcome card in 30 seconds</strong>
                  <span>Scan, say hello, choose what we may do with your details.</span>
                </div>
              </li>
              <li>
                <HandHeart size={22} weight="duotone" />
                <div>
                  <strong>Within 48 hours: a message from a person</strong>
                  <span>Drafted with AI from your own words, checked and sent by a volunteer.</span>
                </div>
              </li>
              <li>
                <Coffee size={22} weight="duotone" />
                <div>
                  <strong>Next Sunday: coffee with the welcome team</strong>
                  <span>A familiar face in the foyer after the 2nd service.</span>
                </div>
              </li>
              <li>
                <UsersThree size={22} weight="duotone" />
                <div>
                  <strong>By day 30: a group near you</strong>
                  <span>Matched on where you live, your stage of life and what you said you hoped for.</span>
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
