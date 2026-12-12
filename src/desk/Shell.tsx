import {
  Armchair,
  ChartLineUp,
  ArrowsClockwise,
  CalendarCheck,
  PresentationChart,
  QrCode,
  Scan,
  Megaphone,
  SignOut,
  UsersFour,
  UsersThree,
} from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { VOLUNTEERS, volunteerName } from '../../shared/people';
import { ApiError, adminToken, api, deskVolunteer, staffToken } from '../api';
import { DESK_TOUR, Tour } from '../Tour';
import { Avatar, Logo } from '../ui';

const NAV = [
  { key: 'desk', label: 'This week', icon: CalendarCheck },
  { key: 'rotation', label: 'Rotation', icon: ArrowsClockwise },
  { key: 'lounge', label: 'Lounge assist', icon: Armchair },
  { key: 'people', label: 'People', icon: UsersThree },
  { key: 'groups', label: 'Ministries', icon: UsersFour },
  { key: 'leaders', label: 'Insights', icon: ChartLineUp },
  { key: 'broadcasts', label: 'Broadcasts', icon: Megaphone },
  { key: 'events', label: 'QR and events', icon: QrCode },
  { key: 'scan', label: 'Scan a contact', icon: Scan },
  { key: 'demo', label: 'Sunday demo', icon: PresentationChart },
];

/** Call from any desk page when a request fails: a wrong or missing code sends the volunteer back to sign in. */
export function deskError(e: unknown): string {
  const err = e as ApiError;
  if (err.status === 401 && /PIN/.test(err.message ?? '')) {
    deskVolunteer.clear();
    window.dispatchEvent(new Event('desk-restaff'));
  } else if (err.status === 401) {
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
          <Logo />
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

interface TeamMember {
  id: string;
  pinSet: boolean;
}

/** Who is at the desk, proved with their own 4 to 6 digit PIN. The first sign-in sets it. */
function WhoIsHere({ onPick }: { onPick: (id: string) => void }) {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [who, setWho] = useState<string>();
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<{ volunteers: TeamMember[] }>('/api/admin/check', { admin: true })
      .then(r => setTeam(r.volunteers))
      .catch(e => setError(deskError(e)));
  }, []);

  const firstTime = who ? !team.find(t => t.id === who)?.pinSet : false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!who) return;
    if (!/^\d{4,6}$/.test(pin)) return setError('Your PIN is 4 to 6 digits.');
    if (firstTime && pin !== again) return setError('The two PINs do not match.');
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<{ token: string }>('/api/admin/staff/signin', { admin: true, body: { who, pin } });
      staffToken.set(r.token);
      onPick(who);
    } catch (err) {
      setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  if (who) {
    const name = volunteerName(who);
    return (
      <main id="main-content" className="gate" tabIndex={-1}>
        <div className="gate-card enter">
          <h1>{firstTime ? `Set your PIN, ${name.split(' ')[0]}` : `Welcome back, ${name.split(' ')[0]}`}</h1>
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            {firstTime
              ? 'Choose 4 to 6 digits only you know. Everything you do at the desk is recorded under your name.'
              : 'Enter your PIN. Five wrong tries lock it for 15 minutes.'}
          </p>
          <form onSubmit={submit} noValidate className="form-grid">
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            <label className="field">
              <span>{firstTime ? 'New PIN' : 'PIN'}</span>
              <input type="password" inputMode="numeric" autoComplete={firstTime ? 'new-password' : 'current-password'} maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} autoFocus />
            </label>
            {firstTime && (
              <label className="field">
                <span>Type it again</span>
                <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={again} onChange={e => setAgain(e.target.value.replace(/\D/g, ''))} />
              </label>
            )}
            <button className="btn primary big" type="submit" disabled={busy}>
              {busy ? 'Checking' : firstTime ? 'Set PIN and continue' : 'Continue'}
            </button>
            <button className="btn quiet" type="button" onClick={() => { setWho(undefined); setPin(''); setAgain(''); setError(undefined); }}>
              Not {name.split(' ')[0]}? Choose again
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" className="gate" tabIndex={-1}>
      <div className="gate-card enter">
        <h1>Who is at the desk?</h1>
        <p className="muted" style={{ marginTop: '0.5rem' }}>
          Sign in as yourself. Calls, check-ins and notes are recorded under your name.
        </p>
        {error && (
          <p className="notice error" role="alert" style={{ marginTop: '1rem' }}>
            {error}
          </p>
        )}
        <div className="who">
          {VOLUNTEERS.map(v => (
            <button key={v.id} type="button" onClick={() => setWho(v.id)}>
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
    const restaff = () => setVolunteer('');
    window.addEventListener('desk-signout', out);
    window.addEventListener('desk-restaff', restaff);
    return () => {
      window.removeEventListener('desk-signout', out);
      window.removeEventListener('desk-restaff', restaff);
    };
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
            <Logo sub="Red Carpet" />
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
