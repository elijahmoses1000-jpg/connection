import { useEffect, useState } from 'react';
import { api, connectUrl, currentRoute } from './api';
import { AdminPage } from './pages/Admin';
import { AdminGate } from './pages/AdminGate';
import { ConnectPage } from './pages/Connect';
import { PrivacyPage } from './pages/Privacy';
import { ReviewPage } from './pages/Review';
import { ScanPage } from './pages/Scan';

type Status =
  | { state: 'loading' }
  | { state: 'ready'; message: string }
  | { state: 'error' };

function HomePage() {
  const [status, setStatus] = useState<Status>({ state: 'loading' });
  const [demoLink, setDemoLink] = useState<string>();

  useEffect(() => {
    let live = true;
    api<{ message: string }>('/api/demo-status')
      .then(r => live && setStatus({ state: 'ready', message: r.message }))
      .catch(() => live && setStatus({ state: 'error' }));
    api<{ eventId: string; token: string }>('/api/demo/connect-link')
      .then(r => live && setDemoLink(connectUrl(r.eventId, r.token)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <header className="deskbar">
        <div className="deskbar-inner">
          <p className="brand">
            Welcome desk<span>The WaterBrook Church</span>
          </p>
        </div>
      </header>
      <main id="main-content" className="desk narrow home" tabIndex={-1}>
        <h1>Help every first-time visitor feel known</h1>
        <p>
          Visitors open the welcome card by scanning the QR code at church. The
          welcome team uses this desk to see who came, agree a group for each
          person and send a first message.
        </p>
        <p className="actions">
          <a className="button primary" href="#/admin">
            Open the welcome desk
          </a>
          {demoLink && (
            <a className="button" href={demoLink}>
              Try the visitor card
            </a>
          )}
        </p>
        <p className="hint">
          The visitor card opens for the demo service, Sunday 13 December. Use
          fictional details only.
        </p>
        <p className="system" role="status">
          {status.state === 'loading' && 'Checking the database…'}
          {status.state === 'ready' && status.message}
          {status.state === 'error' &&
            'The database did not answer. Reload the page to try again.'}
        </p>
        <p className="footer-links">
          <a href="#/privacy">How we use your details</a>
        </p>
      </main>
    </>
  );
}

function route(path: string) {
  switch (path) {
    case 'connect':
      return <ConnectPage />;
    case 'privacy':
      return <PrivacyPage />;
    case 'admin':
      return (
        <AdminGate current="admin">
          <AdminPage />
        </AdminGate>
      );
    case 'review':
      return (
        <AdminGate current="admin" narrow={false}>
          <ReviewPage />
        </AdminGate>
      );
    case 'scan':
      return (
        <AdminGate current="scan" narrow>
          <ScanPage />
        </AdminGate>
      );
    default:
      return <HomePage />;
  }
}

export function App() {
  const [route_, setRoute] = useState(() => currentRoute());

  useEffect(() => {
    const onChange = () => {
      setRoute(currentRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={e => (
          e.preventDefault(),
          document.getElementById('main-content')?.focus()
        )}
      >
        Skip to main content
      </a>
      <div key={`${route_.path}?${route_.params.toString()}`}>
        {route(route_.path)}
      </div>
    </>
  );
}
