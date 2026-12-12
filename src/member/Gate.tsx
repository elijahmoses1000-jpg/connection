import { Check } from '@phosphor-icons/react';
import { Logo } from '../ui';
import { useState, type FormEvent } from 'react';
import { AREAS } from '../../shared/connect';
import { ApiError, api } from '../api';
import { memberLink } from './session';

type Mode = 'signup' | 'signin';

/** Sign up or sign in with a phone number and a short PIN. No email, no password to forget, no code to wait for. */
export function MemberGate({ onReady, startWith = 'signup', invitedBy }: { onReady: () => void; startWith?: Mode; invitedBy?: string | null }) {
  const [mode, setMode] = useState<Mode>(startWith);
  const [v, setV] = useState({ firstName: '', phone: '', area: '', pin: '', consentStore: false, consentContact: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const ref = sessionStorage.getItem('connection.ref') ?? undefined;
  const set = (k: keyof typeof v, value: string | boolean) => setV(p => ({ ...p, [k]: value }));

  async function done(path: string, body: Record<string, unknown>) {
    setBusy(true);
    setErrors({});
    setError(undefined);
    try {
      const r = await api<{ member: { id: string; token: string } }>(path, { method: 'POST', body });
      memberLink.set({ memberId: r.member.id, token: r.member.token });
      sessionStorage.setItem('connection.newMember', path.endsWith('signup') ? '1' : '');
      onReady();
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields ?? {});
      setError(err.message);
      if ((err as { status?: number }).status === 409) setMode('signin');
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'signup') done('/api/member/signup', { ...v, area: v.area || undefined, ref });
    else done('/api/member/signin', { phone: v.phone, pin: v.pin });
  }

  async function sample() {
    setBusy(true);
    try {
      const r = await api<{ member: { id: string; token: string } }>('/api/member/demo', { method: 'POST' });
      memberLink.set({ memberId: r.member.id, token: r.member.token });
      sessionStorage.setItem('connection.newMember', '1');
      onReady();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  }

  return (
    <div className="member-gate">
      <aside className="gate-aside">
        <a className="wordmark" href="#/">
          <Logo label="TWB" sub="Connection" />
        </a>
        <blockquote>There is a place for you here.</blockquote>
        <ul>
          <li>
            <Check size={16} weight="bold" aria-hidden="true" /> A Daily Dose each morning, written for you
          </li>
          <li>
            <Check size={16} weight="bold" aria-hidden="true" /> Hubs for what you love, with CareX to answer questions
          </li>
          <li>
            <Check size={16} weight="bold" aria-hidden="true" /> People from TWB near you, by neighbourhood only
          </li>
        </ul>
      </aside>
    <main id="main-content" className="gate-main enter">
      <div className="gate-box">
      <h1>{mode === 'signup' ? 'Find your place at TWB' : 'Welcome back'}</h1>
      <p className="muted">
        {invitedBy
          ? `${invitedBy} invited you. Join in a minute: your hubs, a Daily Dose made for you, and people from TWB near you.`
          : mode === 'signup'
            ? 'Join in a minute: your hubs, a Daily Dose made for you, CareX for questions, and people from TWB near you.'
            : 'Sign in with your phone number and PIN.'}
      </p>

      <div className="segmented" role="tablist" aria-label="Sign up or sign in">
        <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => setMode('signup')}>
          I'm new
        </button>
        <button type="button" role="tab" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>
          I have an account
        </button>
      </div>

      <form className="form-grid gate-form" onSubmit={submit} noValidate>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {mode === 'signup' && (
          <label className="field">
            <span>First name</span>
            <input type="text" autoComplete="given-name" value={v.firstName} onChange={e => set('firstName', e.target.value)} aria-invalid={Boolean(errors.firstName)} />
            {errors.firstName && <span className="error-text">{errors.firstName}</span>}
          </label>
        )}
        <label className="field">
          <span>Phone or WhatsApp number</span>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 000 0000" value={v.phone} onChange={e => set('phone', e.target.value)} aria-invalid={Boolean(errors.phone)} />
          {errors.phone && <span className="error-text">{errors.phone}</span>}
        </label>
        <label className="field">
          <span>{mode === 'signup' ? 'Choose a PIN (4 to 6 numbers)' : 'PIN'}</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            maxLength={6}
            value={v.pin}
            onChange={e => set('pin', e.target.value.replace(/\D/g, ''))}
            aria-invalid={Boolean(errors.pin)}
          />
          {errors.pin ? <span className="error-text">{errors.pin}</span> : mode === 'signup' && <span className="hint">You will use it to sign in on any phone.</span>}
        </label>
        {mode === 'signup' && (
          <>
            <label className="field">
              <span>Neighbourhood (optional)</span>
              <select value={v.area} onChange={e => set('area', e.target.value)}>
                <option value="">Choose</option>
                {AREAS.map(a => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={v.consentStore} onChange={e => set('consentStore', e.target.checked)} aria-invalid={Boolean(errors.consentStore)} />
              <span>
                Keep my details so I can sign in and the Red Carpet team can get to know me.
                {errors.consentStore && <span className="error-text" style={{ display: 'block' }}>{errors.consentStore}</span>}
              </span>
            </label>
            <label className="check">
              <input type="checkbox" checked={v.consentContact} onChange={e => set('consentContact', e.target.checked)} />
              <span>Someone from the Red Carpet team may message or call me.</span>
            </label>
          </>
        )}
        <button type="submit" className="btn primary big block" disabled={busy}>
          {busy ? 'One moment' : mode === 'signup' ? 'Join TWB app' : 'Sign in'}
        </button>
        <p className="small muted">
          By joining you agree to <a href="#/privacy">how we use your details</a>. Forgot your PIN? Ask the Red Carpet team on Sunday.
        </p>
      </form>

      <div className="gate-or">
        <span>or</span>
      </div>
      <button type="button" className="btn block" onClick={sample} disabled={busy}>
        Look around as Ada, a sample member
      </button>
      </div>
    </main>
    </div>
  );
}
