import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, adminToken, api } from '../api';

const NAV = [
  { href: '#/admin', label: 'Visitors' },
  { href: '#/scan', label: 'Scan a contact' },
];

function DeskBar({
  current,
  onSignOut,
}: {
  current?: string;
  onSignOut?: () => void;
}) {
  return (
    <header className="deskbar no-print">
      <div className="deskbar-inner">
        <p className="brand">
          Welcome desk<span>The WaterBrook Church</span>
        </p>
        {onSignOut && (
          <>
            <nav aria-label="Welcome desk">
              {NAV.map(n => (
                <a
                  key={n.href}
                  href={n.href}
                  aria-current={
                    current === n.href.slice(2) ? 'page' : undefined
                  }
                >
                  {n.label}
                </a>
              ))}
            </nav>
            <button type="button" className="text" onClick={onSignOut}>
              Sign out
            </button>
          </>
        )}
      </div>
    </header>
  );
}

/** Asks for the volunteer access code once per browser tab. The server checks it on every request. */
export function AdminGate({
  children,
  current,
  narrow = false,
}: {
  children: ReactNode;
  current?: string;
  narrow?: boolean;
}) {
  const [token, setToken] = useState(adminToken.get());
  const [draft, setDraft] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();

  if (token)
    return (
      <>
        <DeskBar
          current={current}
          onSignOut={() => (adminToken.clear(), setToken(''))}
        />
        <main
          id="main-content"
          className={narrow ? 'desk narrow' : 'desk'}
          tabIndex={-1}
        >
          {children}
        </main>
      </>
    );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const code = draft.trim();
    if (!code) {
      setError('Enter the access code.');
      return;
    }
    setChecking(true);
    setError(undefined);
    adminToken.set(code);
    try {
      await api('/api/admin/check', { admin: true });
      setToken(code);
    } catch (err) {
      adminToken.clear();
      setError((err as ApiError).message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <DeskBar />
      <main id="main-content" className="desk narrow" tabIndex={-1}>
        <h1>Sign in to the welcome desk</h1>
        <p className="lede">
          Use the access code the welcome team lead gave you.
        </p>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={submit} noValidate>
          <label>
            Access code
            <input
              type="password"
              name="access-code"
              autoComplete="current-password"
              value={draft}
              onChange={e => setDraft(e.target.value)}
            />
          </label>
          <button className="primary" type="submit" disabled={checking}>
            {checking ? 'Checking…' : 'Sign in'}
          </button>
        </form>
      </main>
    </>
  );
}
