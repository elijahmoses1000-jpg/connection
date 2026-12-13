import {
  Armchair,
  ChartLineUp,
  ArrowsClockwise,
  CalendarCheck,
  PresentationChart,
  QrCode,
  Scan,
  Files,
  Gauge,
  ClipboardText,
  List,
  TrendUp,
  Megaphone,
  UserSwitch,
  X,
  SignOut,
  UsersFour,
  UsersThree,
  IdentificationBadge,
  ArrowsDownUp,
} from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { VOLUNTEERS, applyTeam, volunteerName, type Volunteer } from '../../shared/people';
import { ApiError, adminToken, api, deskVolunteer, staffToken } from '../api';
import { clearOffline, queued } from '../offline';
import { DESK_TOUR, Tour } from '../Tour';
import { Avatar, Logo } from '../ui';
import { InstallApp } from '../InstallApp';

/** Sneat's vertical menu, grouped under section headers. */
const MENU = [
  {
    header: 'Follow-up',
    items: [
      { key: 'desk', label: 'This week', icon: CalendarCheck },
      { key: 'rotation', label: 'Rotation', icon: ArrowsClockwise },
      { key: 'lounge', label: 'Lounge assist', icon: Armchair },
    ],
  },
  {
    header: 'People',
    items: [
      { key: 'people', label: 'People', icon: UsersThree },
      { key: 'groups', label: 'Ministries', icon: UsersFour },
      { key: 'records', label: 'Records', icon: Files },
      { key: 'data', label: 'Import and export', icon: ArrowsDownUp },
      { key: 'team', label: 'Team and settings', icon: IdentificationBadge },
    ],
  },
  {
    header: 'Engagement',
    items: [
      { key: 'broadcasts', label: 'Broadcasts', icon: Megaphone },
      { key: 'events', label: 'QR and events', icon: QrCode },
      { key: 'scan', label: 'Scan a contact', icon: Scan },
    ],
  },
  {
    header: 'Leadership',
    items: [
      { key: 'crm', label: 'Command centre', icon: Gauge },
      { key: 'leaders', label: 'Insights', icon: ChartLineUp },
      { key: 'retention', label: 'Retention', icon: TrendUp },
      { key: 'audit', label: 'Audit trail', icon: ClipboardText },
      { key: 'demo', label: 'Sunday demo', icon: PresentationChart },
    ],
  },
];
const NAV = MENU.flatMap(m => m.items);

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
      await api('/api/admin/check', { admin: true, fresh: true });
      onDone();
    } catch (err) {
      adminToken.clear();
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="sneat sneat-auth" tabIndex={-1}>
      <div className="auth-card enter">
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

interface TeamMember extends Volunteer {
  pinSet: boolean;
}

/** v1.9: the team as the server has it (members the lead added, and anyone who left), loaded into VOLUNTEERS. */
export async function syncDeskTeam(): Promise<TeamMember[]> {
  const r = await api<{ volunteers: TeamMember[] }>('/api/admin/check', { admin: true });
  applyTeam(r.volunteers);
  return r.volunteers;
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
    syncDeskTeam()
      .then(setTeam)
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
      <main id="main-content" className="sneat sneat-auth" tabIndex={-1}>
        <div className="auth-card enter">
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
    <main id="main-content" className="sneat sneat-auth" tabIndex={-1}>
      <div className="auth-card enter">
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
          {(team.length ? team : VOLUNTEERS).filter(v => !v.left).map(v => (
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setTeamVersion] = useState(0);

  // v1.9: load the current team once signed in, so names, pickers and assignees include new team members.
  useEffect(() => {
    if (!signedIn) return;
    const again = () => void syncDeskTeam().then(() => setTeamVersion(n => n + 1)).catch(() => undefined);
    again();
    window.addEventListener('desk-team', again);
    return () => window.removeEventListener('desk-team', again);
  }, [signedIn]);

  // The tour renders on <body>, so the body carries the desk theme while the desk is open.
  useEffect(() => {
    document.body.classList.add('sneat-body');
    return () => document.body.classList.remove('sneat-body');
  }, []);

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
  const signOut = async () => {
    const waiting = (await queued()).length;
    if (waiting && !window.confirm(`${waiting} change${waiting === 1 ? ' is' : 's are'} still waiting for a signal. Signing out deletes ${waiting === 1 ? 'it' : 'them'} from this phone. Sign out anyway?`)) return;
    await clearOffline();
    adminToken.clear();
    deskVolunteer.clear();
    setVolunteer('');
    setSignedIn(false);
  };
  const change = () => {
    deskVolunteer.clear();
    setVolunteer('');
  };

  const role = VOLUNTEERS.find(v => v.id === volunteer)?.role ?? '';
  const page = NAV.find(n => n.key === current)?.label ?? (current === 'person' ? 'Person' : 'Desk');
  const close = () => setMenuOpen(false);

  return (
    <div className="sneat layout-wrapper" data-menu={menuOpen ? 'open' : 'closed'}>
      <Tour id="desk" steps={DESK_TOUR} />
      <aside className="layout-menu" aria-label="Welcome desk menu">
        <div className="app-brand">
          <a className="wordmark" href="#/desk" onClick={close}>
            <Logo sub="Red Carpet" />
          </a>
          <button type="button" className="icon-btn menu-close" onClick={close} aria-label="Close the menu">
            <X size={20} />
          </button>
        </div>
        <nav className="menu-inner" aria-label="Welcome desk">
          {MENU.map(group => (
            <div key={group.header}>
              <p className="menu-header">{group.header}</p>
              {group.items.map(n => (
                <a
                  key={n.key}
                  className="menu-link"
                  href={`#/${n.key}`}
                  data-tour={`nav-${n.key}`}
                  aria-current={current === n.key ? 'page' : undefined}
                  onClick={close}
                >
                  <n.icon size={20} weight={current === n.key ? 'fill' : 'regular'} />
                  <span>{n.label}</span>
                </a>
              ))}
            </div>
          ))}
          <p className="menu-foot">Sundays 10:00am, Wednesdays 6:30pm. The WaterBrook Church, Ikoyi.</p>
        </nav>
      </aside>
      <div className="layout-overlay" onClick={close} aria-hidden="true" />

      <div className="layout-page">
        <header className="layout-navbar">
          <button type="button" className="icon-btn menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Open the menu">
            <List size={22} />
          </button>
          <p className="navbar-title">
            <span>Desk / </span>
            {page}
          </p>
          <InstallApp className="btn quiet small" label="Install app" compact />
          <details className="user-menu">
            <summary aria-label={`Signed in as ${name}`}>
              <span className="who-line">
                <strong>{name}</strong>
                <small>{role}</small>
              </span>
              <Avatar first={name.replace('Pastor ', '')} last={name.split(' ').pop()} size="sm" />
            </summary>
            <div className="dropdown-menu">
              <div className="dropdown-head">
                <strong className="small" style={{ color: 'var(--ink)' }}>
                  {name}
                </strong>
                <p className="tiny muted">{role}</p>
              </div>
              <button type="button" className="dropdown-item" onClick={change}>
                <UserSwitch size={18} />
                Not you? Switch person
              </button>
              <button type="button" className="dropdown-item" onClick={() => void signOut()}>
                <SignOut size={18} />
                Sign out
              </button>
            </div>
          </details>
        </header>
        <main id="main-content" className="content-wrapper enter" tabIndex={-1}>
          {children}
        </main>
        <footer className="content-footer">Connection Matters for The WaterBrook Church. Fictional sample data only.</footer>
      </div>
    </div>
  );
}
