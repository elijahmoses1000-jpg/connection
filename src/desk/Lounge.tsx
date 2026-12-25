import { Armchair, Plus, QrCode, WhatsappLogo } from '@phosphor-icons/react';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState, type FormEvent } from 'react';
import { AREAS, GENDERS } from '../../shared/connect';
import { GROUPS, volunteerName } from '../../shared/people';
import { ApiError, api, connectUrl, deskVolunteer } from '../api';
import { deskError } from './Shell';
import { DictateArea } from '../components/Dictate';

const empty = { firstName: '', lastName: '', phone: '', area: '', gender: '', pastoralNote: '', consentContact: true, consentStore: false };
const PICKS = GROUPS.filter(g => g.official && g.kind !== 'newcomers');

/**
 * Option 1: the specialist shows the service QR on their own phone. The guest scans it with their camera, fills in the
 * card on their phone, and the card lands on This week straight away. A guest who has done it before taps once.
 */
function ShowWelcomeQr() {
  const [qr, setQr] = useState<{ url: string; name: string } | 'loading' | null>(null);
  const [error, setError] = useState<string>();

  async function show() {
    setQr('loading');
    setError(undefined);
    try {
      const { events } = await api<{ events: { id: string; name: string; startsAt: string; qrExpiresAt: string; cancelled?: boolean }[] }>(
        '/api/admin/events/list',
        { admin: true }
      );
      const nowIso = new Date().toISOString();
      const live = events.filter(e => !e.cancelled && e.qrExpiresAt > nowIso).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      const pick = live.find(e => e.startsAt.slice(0, 10) === nowIso.slice(0, 10)) ?? live[0];
      if (!pick) throw new Error('There is no service with a working QR. Make one on QR and events.');
      const r = await api<{ eventId: string; token: string; eventName: string }>(`/api/admin/events/${encodeURIComponent(pick.id)}/qr`, { admin: true });
      setQr({ url: connectUrl(r.eventId, r.token), name: r.eventName });
    } catch (e) {
      setQr(null);
      setError(e instanceof Error && !(e instanceof ApiError) ? e.message : deskError(e));
    }
  }

  return (
    <section className="panel" style={{ maxWidth: '40rem', marginBottom: '1.5rem' }} aria-labelledby="welcome-qr">
      <h2 id="welcome-qr">Option 1: let the guest scan</h2>
      <p className="muted">
        Show this QR on your phone. The guest scans it with their camera and fills in the card on their own phone. Their details
        come to This week straight away. If they have done it before, they tap once and the visit is counted.
      </p>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {qr && qr !== 'loading' ? (
        <div style={{ marginTop: '1rem' }}>
          <h3>New here? Scan to say hello.</h3>
          <div style={{ background: '#fff', padding: '1rem', borderRadius: 20, display: 'inline-block', marginTop: '0.75rem' }}>
            <QRCodeSVG value={qr.url} size={240} level="M" marginSize={0} title={`Welcome QR for ${qr.name}`} />
          </div>
          <p style={{ margin: '0.5rem 0 0.75rem' }}>{qr.name}</p>
          <button type="button" className="btn quiet" onClick={() => setQr(null)}>
            Hide the QR
          </button>
        </div>
      ) : (
        <button type="button" className="btn primary" onClick={show} disabled={qr === 'loading'} style={{ marginTop: '0.75rem' }}>
          <QrCode size={18} />
          {qr === 'loading' ? 'Getting the QR' : 'Show the welcome QR'}
        </button>
      )}
      <p className="small muted" style={{ marginTop: '0.75rem' }}>
        Option 2: if the guest would rather you type it, fill in the form below. Option 3: if they show their own contact QR,
        use <a href="#/scan">Scan a contact</a>.
      </p>
    </section>
  );
}

/** Red Carpet Lounge Assist: a specialist registers guests on their own phone after the pastor has prayed with them. */
export function LoungePage() {
  const [v, setV] = useState(empty);
  const [interests, setInterests] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; id: string; whatsapp: string | null; merged: boolean; queued?: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const first = useRef<HTMLInputElement>(null);
  const me = volunteerName(deskVolunteer.get());
  const set = (k: keyof typeof empty, value: string | boolean) => setV(prev => ({ ...prev, [k]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setFormError(undefined);
    try {
      const r = await api<{ status: string; visitorId: string; whatsappWelcomeUrl: string | null }>('/api/admin/lounge', {
        admin: true,
        body: { ...v, gender: v.gender || undefined, area: v.area || undefined, interests },
      });
      setDone({ name: v.firstName.trim(), id: r.visitorId, whatsapp: r.whatsappWelcomeUrl, merged: r.status === 'merged' });
      setCount(c => c + 1);
    } catch (err) {
      if ((err as ApiError).queued) {
        setDone({ name: v.firstName.trim(), id: '', whatsapp: null, merged: false, queued: true });
        setCount(c => c + 1);
        return;
      }
      setErrors((err as ApiError).fields ?? {});
      setFormError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  function next() {
    setV(empty);
    setInterests([]);
    setDone(null);
    setTimeout(() => first.current?.focus(), 0);
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Lounge assist</h1>
          <p>
            For the Red Carpet team in the lounge, after the pastor has prayed with a first-timer. About 30 seconds a guest.
            Signed in as {me}.
          </p>
        </div>
        {count > 0 && <span className="pill accent">{count} registered this session</span>}
      </header>

      <ShowWelcomeQr />

      {done ? (
        <section className="panel raised enter" style={{ maxWidth: '40rem' }} aria-live="polite">
          <h2>
            {done.queued ? `${done.name} is saved on this phone` : `${done.name} is ${done.merged ? 'already known. The visit is recorded' : 'registered'}`}.
          </h2>
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            {done.queued
              ? 'There is no signal right now. The card sends by itself once you are back online, and they join the Mon-Tue wave then.'
              : "They are in the Mon-Tue wave, ready for the first call before Wednesday's midweek service."}
          </p>
          <div className="row" style={{ marginTop: '1.25rem' }}>
            {done.queued ? null : done.whatsapp ? (
              <a className="btn primary big" href={done.whatsapp} target="_blank" rel="noreferrer">
                <WhatsappLogo size={20} />
                Send WhatsApp welcome
              </a>
            ) : (
              <p className="muted small">They did not agree to be messaged, so there is no WhatsApp welcome.</p>
            )}
            <button type="button" className="btn big" onClick={next}>
              <Plus size={20} />
              Register next lounge guest
            </button>
          </div>
          {done.id && (
            <p className="small" style={{ marginTop: '1rem' }}>
              <a href={`#/person?id=${encodeURIComponent(done.id)}`}>Open {done.name}'s page</a>
            </p>
          )}
        </section>
      ) : (
        <form className="panel form-grid" style={{ maxWidth: '40rem' }} onSubmit={submit} noValidate>
          {formError && (
            <p className="notice error" role="alert">
              {formError}
            </p>
          )}
          <div className="pair">
            <label className="field">
              <span>First name</span>
              <input ref={first} type="text" autoComplete="off" value={v.firstName} onChange={e => set('firstName', e.target.value)} aria-invalid={Boolean(errors.firstName)} />
              {errors.firstName && <span className="error-text">{errors.firstName}</span>}
            </label>
            <label className="field">
              <span>Last name</span>
              <input type="text" autoComplete="off" value={v.lastName} onChange={e => set('lastName', e.target.value)} />
            </label>
          </div>
          <div className="pair">
            <label className="field">
              <span>Phone or WhatsApp</span>
              <input type="tel" inputMode="tel" autoComplete="off" placeholder="0803 000 0000" value={v.phone} onChange={e => set('phone', e.target.value)} aria-invalid={Boolean(errors.phone)} />
              {errors.phone && <span className="error-text">{errors.phone}</span>}
            </label>
            <label className="field">
              <span>Neighbourhood</span>
              <select value={v.area} onChange={e => set('area', e.target.value)}>
                <option value="">Choose</option>
                {AREAS.map(a => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="field">
            <span className="label" id="g-label">
              Gender
            </span>
            <div className="chips" role="radiogroup" aria-labelledby="g-label">
              {GENDERS.map(g => (
                <button key={g} type="button" role="radio" className="chip" aria-checked={v.gender === g} onClick={() => set('gender', v.gender === g ? '' : g)}>
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label" id="i-label">
              Interested in
            </span>
            <div className="chips" role="group" aria-labelledby="i-label">
              {PICKS.map(g => (
                <button
                  key={g.id}
                  type="button"
                  className="chip"
                  aria-pressed={interests.includes(g.id)}
                  onClick={() => setInterests(x => (x.includes(g.id) ? x.filter(i => i !== g.id) : [...x, g.id]))}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Pastor's prayer or context note (optional)</span>
            <DictateArea rows={3} maxLength={600} value={v.pastoralNote} onChange={t => set('pastoralNote', t)} placeholder="Prayed for a new job; just moved from Abuja" />
            <span className="hint">Private to the pastoral team. Never sent to AI, the CRM or the leadership sheet.</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={v.consentStore} onChange={e => set('consentStore', e.target.checked)} aria-invalid={Boolean(errors.consentStore)} />
            <span>
              They agreed, out loud, that we keep their details.
              <span className="sub">Needed to save them.</span>
              {errors.consentStore && <span className="error-text" style={{ display: 'block' }}>{errors.consentStore}</span>}
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={v.consentContact} onChange={e => set('consentContact', e.target.checked)} />
            <span>They are happy for the Red Carpet team to message or call them this week.</span>
          </label>
          <div>
            <button type="submit" className="btn primary big" disabled={busy}>
              <Armchair size={20} />
              {busy ? 'Saving' : 'Register guest'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
