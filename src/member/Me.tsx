import { BellRinging, Compass, DeviceMobile, Key, SignOut, TextAa } from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent } from 'react';
import { startTour } from '../Tour';
import { canPromptInstall, currentSubscription, isInstalled, promptInstall, pushSupport, turnOffPush, turnOnPush } from './push';
import { AREAS } from '../../shared/connect';
import { LANGUAGES } from '../../shared/member';
import { memberError } from './Shell';
import { mapi, memberLink, prefs, t, type Prefs } from './session';

export function MemberMe() {
  const [p, setP] = useState<Prefs>(prefs.get());
  const [area, setArea] = useState('');
  const [mapVisible, setMapVisible] = useState(false);
  const [hasPin, setHasPin] = useState(true);
  const [demo, setDemo] = useState(false);
  const [pin, setPin] = useState('');
  const [phone, setPhone] = useState('');
  const [pushOn, setPushOn] = useState(false);
  const [pushNote, setPushNote] = useState('');
  const [installable, setInstallable] = useState(canPromptInstall());
  const [saved, setSaved] = useState('');
  const [error, setError] = useState<string>();
  const w = t();

  useEffect(() => {
    mapi<{ member: { area: string | null; language: string; mapVisible: boolean; hasPin: boolean; demo: boolean } }>('/api/member/me')
      .then(r => {
        setArea(r.member.area ?? '');
        setMapVisible(r.member.mapVisible);
        setHasPin(r.member.hasPin);
        setDemo(r.member.demo);
      })
      .catch(e => setError(memberError(e)));
    currentSubscription().then(sub => setPushOn(Boolean(sub)));
    const ready = () => setInstallable(true);
    window.addEventListener('install-ready', ready);
    return () => window.removeEventListener('install-ready', ready);
  }, []);

  async function savePin(e: FormEvent) {
    e.preventDefault();
    try {
      await mapi('/api/member/pin', { pin, phone: phone || undefined });
      setHasPin(true);
      setPin('');
      setSaved('PIN saved. Sign in on any phone with your number and PIN.');
    } catch (err) {
      setError(memberError(err));
    }
  }

  async function togglePush() {
    setPushNote('');
    if (pushOn) {
      await turnOffPush();
      setPushOn(false);
      setPushNote('Notifications are off.');
      return;
    }
    const r = await turnOnPush(true).catch(() => 'unsupported' as const);
    if (r === 'on') {
      setPushOn(true);
      setPushNote('On. A test notification is on its way, then one each morning at 7 when your Daily Dose is ready.');
    } else if (r === 'denied') setPushNote('Notifications are blocked for this site. Allow them in your browser settings, then try again.');
    else setPushNote('This browser cannot show notifications.');
  }

  const support = pushSupport();

  const local = (next: Partial<Prefs>) => setP(prefs.set(next));

  async function server(body: Record<string, unknown>, label: string) {
    try {
      await mapi('/api/member/prefs', body);
      setSaved(label);
    } catch (e) {
      setError(memberError(e));
    }
  }

  return (
    <div className="stack" style={{ ['--gap' as string]: '1.25rem' }}>
      <header className="m-head">
        <h1>{w.settings}</h1>
        <p>Your language, reading comfort, reminders and details. Comfort settings stay on this phone.</p>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-grid">
      <section className="m-card form-grid" aria-labelledby="lang">
        <h2 id="lang">{w.language}</h2>
        <div className="chips" role="radiogroup" aria-labelledby="lang">
          {LANGUAGES.map(l => (
            <button
              key={l.id}
              type="button"
              role="radio"
              className="chip"
              aria-checked={p.lang === l.id}
              lang={l.id === 'pcm' ? 'en-NG' : l.id}
              onClick={() => {
                local({ lang: l.id });
                server({ language: l.id }, 'Language saved. CareX will reply in it too.');
              }}
            >
              {l.name}
            </button>
          ))}
        </div>
        <p className="tiny muted">{w.draftNote}</p>
      </section>

      <section className="m-card form-grid" aria-labelledby="comfort">
        <h2 id="comfort">
          <TextAa size={20} aria-hidden="true" /> Reading comfort
        </h2>
        <div className="field">
          <span className="label" id="size">
            {w.textSize}
          </span>
          <div className="chips" role="radiogroup" aria-labelledby="size">
            {(['md', 'lg', 'xl'] as const).map((s, i) => (
              <button key={s} type="button" role="radio" className="chip" aria-checked={p.text === s} onClick={() => local({ text: s })} style={{ fontSize: `${1 + i * 0.15}rem` }}>
                {['Standard', 'Large', 'Largest'][i]}
              </button>
            ))}
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={p.contrast} onChange={e => local({ contrast: e.target.checked })} />
          <span>{w.contrast}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={p.calm} onChange={e => local({ calm: e.target.checked })} />
          <span>{w.calm}</span>
        </label>
      </section>

      <section className="m-card form-grid" aria-labelledby="mine">
        <h2 id="mine">{w.yourData}</h2>
        <label className="field">
          <span>Neighbourhood</span>
          <select
            value={area}
            onChange={e => {
              setArea(e.target.value);
              server({ area: e.target.value }, 'Neighbourhood saved.');
            }}
          >
            <option value="">Not given</option>
            {AREAS.filter(a => a !== 'Outside Lagos').map(a => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={mapVisible}
            disabled={!area}
            onChange={e => {
              setMapVisible(e.target.checked);
              server({ mapVisible: e.target.checked }, e.target.checked ? 'Your first name now shows in your neighbourhood.' : 'You are hidden on the map.');
            }}
          />
          <span>
            {w.showMe}
            <span className="sub">Only your first name, at the centre of your neighbourhood. Turn it off any time.</span>
          </span>
        </label>
        <p className="small muted">
          Want your details changed or deleted? Tell the Red Carpet team, or read <a href="#/privacy">how we use your details</a>.
        </p>
      </section>

      <section className="m-card form-grid" aria-labelledby="notify">
        <h2 id="notify">
          <BellRinging size={20} aria-hidden="true" /> Morning reminder
        </h2>
        <p className="small muted">A gentle nudge at 7am when your Daily Dose is ready. Nothing private is ever in a notification.</p>
        {support === 'yes' ? (
          <button type="button" className={pushOn ? 'btn quiet' : 'btn primary'} onClick={togglePush} aria-pressed={pushOn}>
            {pushOn ? 'Turn off' : 'Turn on'}
          </button>
        ) : support === 'install-first' ? (
          <p className="small">On iPhone, first add this app to your Home Screen (Share, then Add to Home Screen), then open it from there.</p>
        ) : (
          <p className="small">This browser cannot show notifications.</p>
        )}
        {pushNote && (
          <p className="small" role="status">
            {pushNote}
          </p>
        )}
      </section>

      {!isInstalled() && (
        <section className="m-card form-grid" aria-labelledby="install">
          <h2 id="install">
            <DeviceMobile size={20} aria-hidden="true" /> Add to your home screen
          </h2>
          {installable ? (
            <button type="button" className="btn primary" onClick={() => promptInstall().then(() => setInstallable(false))}>
              Install the TWB app
            </button>
          ) : (
            <p className="small">
              On iPhone: tap Share, then Add to Home Screen. On Android: open the browser menu, then Install app or Add to Home screen.
            </p>
          )}
        </section>
      )}

      {!demo && !hasPin && (
        <form className="m-card form-grid" onSubmit={savePin} aria-labelledby="pin-title">
          <h2 id="pin-title">
            <Key size={20} aria-hidden="true" /> Sign in on other phones
          </h2>
          <p className="small muted">Choose a PIN. Then you can sign in anywhere with your phone number and PIN.</p>
          <label className="field">
            <span>Phone number (if it is not on your welcome card)</span>
            <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
          </label>
          <label className="field">
            <span>PIN (4 to 6 numbers)</span>
            <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} />
          </label>
          <div>
            <button type="submit" className="btn primary" disabled={pin.length < 4}>
              Save PIN
            </button>
          </div>
        </form>
      )}

      </div>

      {saved && (
        <p className="small" role="status">
          {saved}
        </p>
      )}

      <div className="row">
      <button
        type="button"
        className="btn"
        onClick={() => {
          location.hash = '#/app';
          setTimeout(() => startTour('member'), 400);
        }}
      >
        <Compass size={18} aria-hidden="true" />
        Take the tour again
      </button>


      <button
        type="button"
        className="btn quiet"
        onClick={() => {
          memberLink.clear();
          location.hash = '#/';
        }}
      >
        <SignOut size={18} aria-hidden="true" />
        Sign out on this phone
      </button>
      </div>
    </div>
  );
}
