import { ArrowLeft, Coffee, CloudArrowUp, HandHeart, ChatCircleText, UsersThree, AddressBook } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { AREAS, LIFE_STAGES, buildVCard } from '../../shared/connect';
import { ApiError, api, currentRoute } from '../api';
import { checkContact, emptyContact, toPayload, type ContactValues } from '../components/ContactForm';
import { flushOutbox, queueCard } from '../outbox';

interface EventInfo {
  id: string;
  name: string;
  startsAt: string;
}

type ContactsManager = {
  select: (props: string[], options?: { multiple?: boolean }) => Promise<{ name?: string[]; email?: string[]; tel?: string[] }[]>;
};

function contactPicker(): ContactsManager | null {
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return 'contacts' in navigator && 'ContactsManager' in window && nav.contacts ? nav.contacts : null;
}

/** The church's own contact card, built in the browser so the visitor can save it to their phone. */
function churchVCardHref(): string {
  const vcard = buildVCard({
    firstName: 'The WaterBrook Church',
    organization: 'The WaterBrook Church',
    locality: 'Ikoyi',
    region: 'Lagos',
    country: 'Nigeria',
  });
  return `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`;
}

// Which step each field lives on, so a server error sends the visitor back to the right place.
const FIELD_STEP: Record<string, number> = { firstName: 0, lastName: 0, phone: 1, email: 1, area: 1, 'consents.store': 2 };

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {error ? (
        <span className="error-text" id={`${id}-error`}>
          {error}
        </span>
      ) : hint ? (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function ConnectPage() {
  const { params } = currentRoute();
  const eventId = params.get('e') ?? '';
  const token = params.get('t') ?? '';
  const [event, setEvent] = useState<{ state: 'loading' } | { state: 'ready'; info: EventInfo } | { state: 'error'; message: string }>({
    state: 'loading',
  });
  const [step, setStep] = useState(0);
  const [v, setV] = useState<ContactValues>(emptyContact);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; offline: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = contactPicker();

  useEffect(() => {
    if (!eventId || !token) {
      setEvent({ state: 'error', message: 'This page opens from the QR code at church. Please scan it again or ask a welcome volunteer.' });
      return;
    }
    api<EventInfo>(`/api/events/${encodeURIComponent(eventId)}`, { query: { t: token } })
      .then(info => setEvent({ state: 'ready', info }))
      .catch((e: ApiError) => setEvent({ state: 'error', message: e.message }));
  }, [eventId, token]);

  useEffect(() => {
    heading.current?.focus();
  }, [step, done]);

  // A card saved while offline goes as soon as the phone is back online.
  useEffect(() => {
    const send = () =>
      void flushOutbox().then(sent => {
        if (sent) setDone(d => (d ? { ...d, offline: false } : d));
      });
    window.addEventListener('online', send);
    return () => window.removeEventListener('online', send);
  }, []);

  const set = <K extends keyof ContactValues>(key: K, value: ContactValues[K]) => {
    setV(prev => ({ ...prev, [key]: value }));
    setErrors(prev => {
      const next = { ...prev };
      delete next[key];
      if (key === 'phone' || key === 'email') delete next.phone;
      if (key === 'consentStore') delete next['consents.store'];
      return next;
    });
  };

  async function useMyContact() {
    if (!picker) return;
    try {
      const [contact] = await picker.select(['name', 'email', 'tel'], { multiple: false });
      if (!contact) return;
      const [first = '', ...rest] = (contact.name?.[0] ?? '').trim().split(/\s+/);
      setV(prev => ({
        ...prev,
        firstName: first || prev.firstName,
        lastName: rest.join(' ') || prev.lastName,
        phone: contact.tel?.[0] ?? prev.phone,
        email: contact.email?.[0] ?? prev.email,
      }));
    } catch {
      // The visitor closed the picker.
    }
  }

  function stepErrors(n: number): Record<string, string> {
    const all = checkContact(v);
    return Object.fromEntries(Object.entries(all).filter(([k]) => (FIELD_STEP[k] ?? 2) === n));
  }

  async function next(e: FormEvent) {
    e.preventDefault();
    const found = stepErrors(step);
    setErrors(found);
    setFormError(undefined);
    if (Object.keys(found).length) return;
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    const card = { eventId, token, source: 'qr_connect', ...toPayload(v) };
    setBusy(true);
    try {
      const result = await api<{ firstName: string }>('/api/connect', { method: 'POST', body: card });
      setDone({ name: result.firstName, offline: false });
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.status === 0) {
        queueCard(card);
        setDone({ name: v.firstName.trim(), offline: true });
      } else {
        setErrors(apiErr.fields);
        setFormError(apiErr.message);
        const first = Object.keys(apiErr.fields)[0];
        if (first && FIELD_STEP[first] !== undefined && FIELD_STEP[first] < step) setStep(FIELD_STEP[first]);
      }
    } finally {
      setBusy(false);
    }
  }

  const head = (
    <header className="visitor-head">
      <span className="wordmark">
        <HandHeart size={24} weight="duotone" />
        The WaterBrook Church
      </span>
      {event.state === 'ready' && <span className="event">{event.info.name}</span>}
    </header>
  );

  if (event.state === 'loading')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <p role="status" className="muted" style={{ marginTop: '3rem' }}>
          Opening the welcome card
        </p>
      </main>
    );

  if (event.state === 'error')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <div className="step">
          <h1>Welcome. We are glad you are here.</h1>
          <p className="notice error" role="alert">
            {event.message}
          </p>
        </div>
      </main>
    );

  if (done)
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <div className="thanks enter">
          <h1 ref={heading} tabIndex={-1}>
            Thank you, {done.name}.
          </h1>
          <p className="muted" style={{ marginTop: '0.75rem', fontSize: '1.125rem' }}>
            We are really glad you came today.
          </p>
          {done.offline && (
            <p className="notice info" role="status" style={{ marginTop: '1.25rem' }}>
              <CloudArrowUp size={18} />
              Your card is saved on this phone. It will send by itself as soon as you are back online.
            </p>
          )}
          <h2 style={{ marginTop: '2rem' }}>What happens next</h2>
          <ul className="next-steps">
            <li>
              <ChatCircleText size={26} weight="duotone" color="var(--accent)" />
              <div>
                <span className="when">This week</span>
                {v.consentContact
                  ? 'Someone from the welcome team will send you a short message. A real person, not a robot.'
                  : 'You chose not to be contacted, so we will not message you. Say hello to us any Sunday.'}
              </div>
            </li>
            <li>
              <Coffee size={26} weight="duotone" color="var(--accent)" />
              <div>
                <span className="when">Next Sunday</span>
                Newcomers' Coffee after the 2nd service, in the church foyer. Come as you are.
              </div>
            </li>
            <li>
              <UsersThree size={26} weight="duotone" color="var(--accent)" />
              <div>
                <span className="when">When you are ready</span>
                A small group near you, with people at a similar stage of life.
              </div>
            </li>
          </ul>
          <a className="btn primary big block" href={churchVCardHref()} download="the-waterbrook-church.vcf" style={{ marginTop: '2rem' }}>
            <AddressBook size={20} />
            Save the church's contact
          </a>
          <p className="hint" style={{ marginTop: '0.6rem', textAlign: 'center' }}>
            Then you will know it is us when we get in touch.
          </p>
        </div>
      </main>
    );

  const titles = ['What should we call you?', 'How can we reach you?', 'What brings you here?'];

  return (
    <main id="main-content" className="visitor" tabIndex={-1}>
      {head}
      <div className="progress" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <span key={i} className={i <= step ? 'on' : undefined} />
        ))}
      </div>
      <form className="step enter" key={step} onSubmit={next} noValidate>
        <p className="step-count">Step {step + 1} of 3</p>
        <h1 ref={heading} tabIndex={-1}>
          {step === 0 ? 'Welcome. ' : ''}
          {titles[step]}
        </h1>
        {step === 0 && <p className="lede">It takes about 30 seconds. Only the welcome team sees what you write.</p>}

        {formError && (
          <p className="notice error" role="alert">
            {formError}
          </p>
        )}

        {step === 0 && (
          <>
            {picker && (
              <button type="button" className="btn" onClick={useMyContact}>
                <AddressBook size={18} />
                Fill in from my contacts
              </button>
            )}
            <Field id="firstName" label="First name" error={errors.firstName}>
              <input
                id="firstName"
                type="text"
                name="firstName"
                autoComplete="given-name"
                autoCapitalize="words"
                value={v.firstName}
                onChange={e => set('firstName', e.target.value)}
                aria-invalid={Boolean(errors.firstName)}
                aria-describedby={errors.firstName ? 'firstName-error' : undefined}
              />
            </Field>
            <Field id="lastName" label="Last name (optional)">
              <input
                id="lastName"
                type="text"
                name="lastName"
                autoComplete="family-name"
                autoCapitalize="words"
                value={v.lastName}
                onChange={e => set('lastName', e.target.value)}
              />
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <Field id="phone" label="Phone or WhatsApp" error={errors.phone} hint="Give a phone number or an email, so we can reach you.">
              <input
                id="phone"
                type="tel"
                name="phone"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0803 000 0000"
                value={v.phone}
                onChange={e => set('phone', e.target.value)}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'phone-error' : 'phone-hint'}
              />
            </Field>
            <Field id="email" label="Email (optional)" error={errors.email}>
              <input
                id="email"
                type="email"
                name="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                value={v.email}
                onChange={e => set('email', e.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
            </Field>
            <Field id="area" label="Area you live in (optional)">
              <select id="area" name="area" value={v.area} onChange={e => set('area', e.target.value)}>
                <option value="">Choose</option>
                {AREAS.map(a => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <div className="field">
              <span className="label" id="stage-label">
                Stage of life (optional)
              </span>
              <div className="chips" role="radiogroup" aria-labelledby="stage-label">
                {LIFE_STAGES.map(s => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    className="chip"
                    aria-checked={v.lifeStage === s}
                    onClick={() => set('lifeStage', v.lifeStage === s ? '' : s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <Field id="hoping" label="What are you hoping to find here? (optional)" hint="A volunteer reads this to suggest a group.">
              <textarea
                id="hoping"
                name="hopingToFind"
                rows={3}
                maxLength={500}
                placeholder="Friends my age, a group near Lekki, a way to serve"
                value={v.hopingToFind}
                onChange={e => set('hopingToFind', e.target.value)}
                aria-describedby="hoping-hint"
              />
            </Field>
            <div className="stack" style={{ '--gap': '0.6rem' } as CSSProperties}>
              <label className="check">
                <input
                  type="checkbox"
                  name="consentStore"
                  checked={v.consentStore}
                  onChange={e => set('consentStore', e.target.checked)}
                  aria-invalid={Boolean(errors['consents.store'])}
                  aria-describedby={errors['consents.store'] ? 'store-error' : undefined}
                />
                <span>
                  Keep my details so the welcome team can get to know me.
                  <span className="sub">Needed to send this card.</span>
                  {errors['consents.store'] && (
                    <span className="error-text" id="store-error" style={{ display: 'block', marginTop: '0.25rem' }}>
                      {errors['consents.store']}
                    </span>
                  )}
                </span>
              </label>
              <label className="check">
                <input type="checkbox" name="consentContact" checked={v.consentContact} onChange={e => set('consentContact', e.target.checked)} />
                <span>Someone from the welcome team may message or call me this week.</span>
              </label>
              <p className="hint">
                <a href="#/privacy">How we use your details</a>
              </p>
            </div>
          </>
        )}

        <div className="step-actions">
          {step > 0 && (
            <button type="button" className="btn big" onClick={() => setStep(step - 1)} aria-label="Back">
              <ArrowLeft size={18} />
            </button>
          )}
          <button type="submit" className="btn primary big" disabled={busy}>
            {step < 2 ? 'Continue' : busy ? 'Sending' : 'Send my details'}
          </button>
        </div>
      </form>
    </main>
  );
}
