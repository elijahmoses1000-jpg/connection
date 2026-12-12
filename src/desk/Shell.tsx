import {
  Armchair,
  ChartLineUp,
  ArrowsClockwise,
  CalendarCheck,
  HandHeart,
  PresentationChart,
  QrCode,
  Scan,
  SignOut,
  UsersFour,
  UsersThree,
} from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { VOLUNTEERS, volunteerName } from '../../shared/people';
import { ApiError, adminToken, api, deskVolunteer } from '../api';
import { DESK_TOUR, Tour } from '../Tour';
import { Avatar } from '../ui';

const NAV = [
  { key: 'desk', label: 'This week', icon: CalendarCheck },
  { key: 'rotation', label: 'Rotation', icon: ArrowsClockwise },
  { key: 'lounge', label: 'Lounge assist', icon: Armchair },
  { key: 'people', label: 'People', icon: UsersThree },
  { key: 'groups', label: 'Ministries', icon: UsersFour },
  { key: 'leaders', label: 'Insights', icon: ChartLineUp },
  { key: 'events', label: 'QR and events', icon: QrCode },
  { key: 'scan', label: 'Scan a contact', icon: Scan },
  { key: 'demo', label: 'Sunday demo', icon: PresentationChart },
];

/** Call from any desk page when a request fails: a wrong or missing code sends the volunteer back to sign in. */
export function deskError(e: unknown): string {
  const err = e as ApiError;
  if (err.status === 401) {
    adminToken.clear();
    window.dispatchEvent(new Event('desk-signout'));
  }
  return err.message ?? 'Something went wrong. Please try again.';
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) {
      setError('Enter the access code.');
      return;
    }
    setBusy(true);
    setError(undefined);
    adminToken.set(code.trim());
    sessionStorage.removeItem('connection.locked');
    try {
      await api('/api/admin/check', { admin: true });
      onDone();
    } catch (err) {
      adminToken.clear();
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="gate" tabIndex={-1}>
      <div className="gate-card enter">
        <a className="wordmark" href="#/">
          <HandHeart size={26} weight="duotone" />
          Connection
        </a>
        <h1>Sign in to the welcome desk</h1>
        <p className="muted" style={{ marginTop: '0.5rem' }}>
          {sessionStorage.getItem('connection.locked')
            ? 'The desk locked itself after 15 quiet minutes, to keep first-timers\' details safe. Enter the access code again.'
            : 'Use the access code from the Red Carpet team lead.'}
        </p>
        <form onSubmit={submit} noValidate className="form-grid">
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <label className="field">
            <span>Access code</span>
            <input
              type="password"
              name="access-code"
              autoComplete="current-password"
              value={code}
              onChange={e => setCode(e.target.value)}
            />
          </label>
          <button className="btn primary big" type="submit" disabled={busy}>
            {busy ? 'Checking' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}

function WhoIsHere({ onPick }: { onPick: (id: string) => void }) {
  return (
    <main id="main-content" className="gate" tabIndex={-1}>
      <div className="gate-card enter">
        <h1>Who is at the desk?</h1>
        <p className="muted" style={{ marginTop: '0.5rem' }}>
          Approvals and follow-ups are recorded under your name.
        </p>
        <div className="who">
          {VOLUNTEERS.map(v => (
            <button key={v.id} type="button" onClick={() => onPick(v.id)}>
              <Avatar first={v.name.replace('Pastor ', '')} last={v.name.split(' ').pop()} />
              <span>
                <strong>{v.name}</strong>
                <span className="role">
                  {v.role}, {v.area}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

export function DeskShell({ current, children }: { current: string; children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(Boolean(adminToken.get()));
  const [volunteer, setVolunteer] = useState(deskVolunteer.get());

  useEffect(() => {
    const out = () => setSignedIn(false);
    window.addEventListener('desk-signout', out);
    return () => window.removeEventListener('desk-signout', out);
  }, []);

  // Lounge phones get passed around: lock the desk after 15 quiet minutes. The access code is asked for again.
  useEffect(() => {
    if (!signedIn) return;
    let last = Date.now();
    const touch = () => {
      last = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'scroll'] as const;
    events.forEach(e => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - last > 15 * 60000) {
        adminToken.clear();
        sessionStorage.setItem('connection.locked', '1');
        setSignedIn(false);
      }
    }, 30000);
    return () => {
      events.forEach(e => window.removeEventListener(e, touch));
      window.clearInterval(timer);
    };
  }, [signedIn]);

  if (!signedIn) return <SignIn onDone={() => setSignedIn(true)} />;
  if (!volunteer)
    return (
      <WhoIsHere
        onPick={id => {
          deskVolunteer.set(id);
          setVolunteer(id);
        }}
      />
    );

  const name = volunteerName(volunteer);
  const signOut = () => {
    adminToken.clear();
    deskVolunteer.clear();
    setVolunteer('');
    setSignedIn(false);
  };
  const change = () => {
    deskVolunteer.clear();
    setVolunteer('');
  };

  return (
    <div className="desk">
      <Tour id="desk" steps={DESK_TOUR} />
      <aside className="side">
        <div className="spread">
          <a className="wordmark" href="#/desk">
            <HandHeart size={24} weight="duotone" />
            Connection
          </a>
          <div className="me-mobile">
            <button type="button" className="btn quiet small" onClick={change} title="Change who is at the desk">
              {name.split(' ')[0]}
            </button>
          </div>
        </div>
        <nav aria-label="Welcome desk">
          {NAV.map(n => (
            <a key={n.key} href={`#/${n.key}`} data-tour={`nav-${n.key}`} aria-current={current === n.key ? 'page' : undefined}>
              <n.icon size={20} weight={current === n.key ? 'fill' : 'regular'} />
              {n.label}
            </a>
          ))}
        </nav>
        <div className="me">
          <div className="row">
            <Avatar first={name.replace('Pastor ', '')} last={name.split(' ').pop()} size="sm" />
            <div>
              <strong className="small">{name}</strong>
              <button type="button" className="btn quiet small" onClick={change} style={{ minHeight: 0, padding: 0 }}>
                Not you?
              </button>
            </div>
          </div>
          <button type="button" className="btn small" onClick={signOut}>
            <SignOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <main id="main-content" className="main enter" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
