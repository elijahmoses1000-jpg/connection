import { ArrowLeft, CalendarCheck, CloudArrowUp, ChatCircleText, UsersThree, AddressBook } from '@phosphor-icons/react';
import { Logo } from '../ui';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { AREAS, GENDERS, HEARD_FROM, MARITAL, PROFESSIONS, VISITING, buildVCard } from '../../shared/connect';
import { GROUPS } from '../../shared/people';
import { ApiError, api, currentRoute } from '../api';
import { checkContact, emptyContact, toPayload, type ContactValues } from '../components/ContactForm';
import { flushOutbox, queueCard } from '../outbox';
import { memberLink } from '../member/session';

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
const FIELD_STEP: Record<string, number> = { firstName: 0, lastName: 0, phone: 1, email: 1, area: 1, birthday: 2, 'consents.store': 3 };
const STEPS = 4;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MINISTRIES = GROUPS.filter(g => g.official && g.kind !== 'newcomers');

/** The extra questions on TWB's first-timer card. All optional. */
const emptyCard = {
  gender: '',
  maritalStatus: '',
  profession: '',
  birthDay: '',
  birthMonth: '',
  heardFrom: '',
  visiting: '',
  interests: [] as string[],
  prayerRequest: '',
  feedback: '',
  wantsMembership: false,
};

function Choice({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void }) {
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="field">
      <span className="label" id={id}>
        {label}
      </span>
      <div className="chips" role="radiogroup" aria-labelledby={id}>
        {options.map(o => (
          <button key={o} type="button" role="radio" className="chip" aria-checked={value === o} onClick={() => onChange(value === o ? '' : o)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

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
  const [card, setCard] = useState(emptyCard);
  const setC = <K extends keyof typeof emptyCard>(k: K, value: (typeof emptyCard)[K]) => setCard(prev => ({ ...prev, [k]: value }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ name: string; offline: boolean; member?: { id: string; token: string } } | null>(null);
  // A phone that filled in the card before keeps its personal link, so a return visit is one tap.
  const [again, setAgain] = useState<'ask' | 'busy' | 'card' | { name: string; already: boolean }>(() => (memberLink.get() ? 'ask' : 'card'));
  const [againError, setAgainError] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = contactPicker();

  async function checkInAgain() {
    const link = memberLink.get();
    if (!link) return setAgain('card');
    setAgain('busy');
    setAgainError(undefined);
    try {
      const r = await api<{ status: 'checked_in' | 'already'; firstName: string }>('/api/connect/again', {
        method: 'POST',
        body: { eventId, qr: token, memberId: link.memberId, token: link.token },
      });
      setAgain({ name: r.firstName, already: r.status === 'already' });
    } catch (err) {
      const e = err as ApiError;
      if (e.status === 404 || e.status === 401) {
        memberLink.clear();
        setAgain('card');
        setAgainError('We could not find your card from this phone, so please fill it in once more.');
      } else if (e.queued) {
        setAgain('ask');
        setAgainError('No signal right now. Your check-in is saved on this phone and will send by itself once you are back online.');
      } else {
        setAgain('ask');
        setAgainError(e.status === 0 ? 'You seem to be offline. Try again when you have a signal, or fill in the card.' : e.message);
      }
    }
  }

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
    if (n === 2 && Boolean(card.birthDay) !== Boolean(card.birthMonth)) all.birthday = 'Choose both the day and the month, or leave both empty.';
    return Object.fromEntries(Object.entries(all).filter(([k]) => (FIELD_STEP[k] ?? 3) === n));
  }

  async function next(e: FormEvent) {
    e.preventDefault();
    const found = stepErrors(step);
    setErrors(found);
    setFormError(undefined);
    if (Object.keys(found).length) return;
    if (step < STEPS - 1) {
      setStep(step + 1);
      return;
    }
    const payload = {
      eventId,
      token,
      source: 'qr_connect',
      ...toPayload(v),
      gender: card.gender,
      maritalStatus: card.maritalStatus,
      profession: card.profession,
      birthday: card.birthDay && card.birthMonth ? `${card.birthDay.padStart(2, '0')}-${card.birthMonth.padStart(2, '0')}` : '',
      heardFrom: card.heardFrom,
      visiting: card.visiting,
      interests: card.interests,
      prayerRequest: card.prayerRequest,
      feedback: card.feedback,
      wantsMembership: card.wantsMembership,
    };
    setBusy(true);
    try {
      const result = await api<{ firstName: string; member?: { id: string; token: string } }>('/api/connect', { method: 'POST', body: payload });
      if (result.member) memberLink.set({ memberId: result.member.id, token: result.member.token });
      setDone({ name: result.firstName, offline: false, member: result.member });
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.status === 0) {
        void queueCard(payload);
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
        <Logo label="The WaterBrook Church" />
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

  if (typeof again === 'object')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <div className="thanks enter">
          <h1 ref={heading} tabIndex={-1}>
            Welcome back, {again.name}!
          </h1>
          <p className="muted" style={{ marginTop: '0.75rem', fontSize: '1.125rem' }}>
            {again.already
              ? 'You are already checked in for this service. Enjoy it.'
              : 'Your visit today is recorded. The Red Carpet team will see that you came back.'}
          </p>
          <a className="btn primary big block" style={{ marginTop: '1.5rem' }} href="#/app">
            Open your TWB app
          </a>
        </div>
      </main>
    );

  if (again === 'ask' || again === 'busy')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <div className="step">
          <h1 ref={heading} tabIndex={-1}>
            Welcome back!
          </h1>
          <p className="muted" style={{ marginTop: '0.75rem', fontSize: '1.125rem' }}>
            You have filled in the card on this phone before. Tap once to tell us you are here today.
          </p>
          {againError && (
            <p className="notice error" role="alert" style={{ marginTop: '1rem' }}>
              {againError}
            </p>
          )}
          <button type="button" className="btn primary big block" style={{ marginTop: '1.5rem' }} onClick={checkInAgain} disabled={again === 'busy'}>
            <CalendarCheck size={20} />
            {again === 'busy' ? 'Checking you in' : 'I am here again'}
          </button>
          <button type="button" className="btn quiet block" style={{ marginTop: '0.75rem' }} onClick={() => setAgain('card')}>
            Not you? Fill in the welcome card
          </button>
        </div>
      </main>
    );

  if (done)
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        {head}
        <div className="thanks enter">
          <h1 ref={heading} tabIndex={-1}>
            You're welcome, {done.name}!
          </h1>
          <p className="muted" style={{ marginTop: '0.75rem', fontSize: '1.125rem' }}>
            We're so glad you joined us today. We hope you felt at home. There's a place for you here, and we look forward to
            seeing you again.
          </p>
          {done.offline && (
            <p className="notice info" role="status" style={{ marginTop: '1.25rem' }}>
              <CloudArrowUp size={18} />
              Your card is saved on this phone. It will send by itself as soon as you are back online.
            </p>
          )}
          {done.member && (
            <a
              className="btn primary big block"
              style={{ marginTop: '1.5rem' }}
              href={`#/app?m=${encodeURIComponent(done.member.id)}&k=${encodeURIComponent(done.member.token)}`}
            >
              Open your TWB app
            </a>
          )}
          {done.member && (
            <p className="small muted" style={{ marginTop: '0.5rem' }}>
              Find hubs for what you love, ask CareX anything, and see who from TWB lives near you. Bookmark it or add it to
              your home screen.
            </p>
          )}
          <h2 style={{ marginTop: '2rem' }}>What happens next</h2>
          <ul className="next-steps">
            <li>
              <ChatCircleText size={26} color="var(--accent)" />
              <div>
                <span className="when">This week</span>
                {v.consentContact
                  ? 'Someone from the Red Carpet team will send you a short message. A real person, not a robot.'
                  : 'You chose not to be contacted, so we will not message you. Say hello to us any Sunday.'}
              </div>
            </li>
            <li>
              <CalendarCheck size={26} color="var(--accent)" />
              <div>
                <span className="when">Wednesday, 6:30pm</span>
                Midweek Prayer Service. Come as you are. Then Sunday's Celebration Service at 10am.
              </div>
            </li>
            <li>
              <UsersThree size={26} color="var(--accent)" />
              <div>
                <span className="when">When you are ready</span>
                A ministry or community where you belong. <a href="#/communities">Explore TWB's ministries</a>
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

  const titles = ['What should we call you?', 'How can we reach you?', 'Tell us a little about you', 'Anything we can pray about?'];

  return (
    <main id="main-content" className="visitor" tabIndex={-1}>
      {head}
      <div className="progress" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={i <= step ? 'on' : undefined} />
        ))}
      </div>
      <form className="step enter" key={step} onSubmit={next} noValidate>
        <p className="step-count">
          Step {step + 1} of {STEPS}
        </p>
        <h1 ref={heading} tabIndex={-1}>
          {step === 0 ? 'Welcome. ' : ''}
          {titles[step]}
        </h1>
        {step === 0 && <p className="lede">About a minute. Only the Red Carpet team sees what you write, and most questions are optional.</p>}

        {formError && (
          <p className="notice error" role="alert">
            {formError}
          </p>
        )}
        {step === 0 && againError && !formError && (
          <p className="notice info" role="status">
            {againError}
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
            <Choice label="Gender (optional)" options={GENDERS} value={card.gender} onChange={x => setC('gender', x)} />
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
            <Field id="area" label="Neighbourhood (optional)" hint="Just the area, never your full home address.">
              <select id="area" name="area" value={v.area} onChange={e => set('area', e.target.value)}>
                <option value="">Choose</option>
                {AREAS.map(a => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Choice label="Are you visiting, or staying close by? (optional)" options={VISITING} value={card.visiting} onChange={x => setC('visiting', x)} />
          </>
        )}

        {step === 2 && (
          <>
            <Choice label="Marital status (optional)" options={MARITAL} value={card.maritalStatus} onChange={x => setC('maritalStatus', x)} />
            <Choice label="Work (optional)" options={PROFESSIONS} value={card.profession} onChange={x => setC('profession', x)} />
            <div className="field">
              <span className="label">Birthday (optional)</span>
              <div className="pair" style={{ gridTemplateColumns: '1fr 2fr' }}>
                <select aria-label="Day" value={card.birthDay} onChange={e => setC('birthDay', e.target.value)} aria-invalid={Boolean(errors.birthday)}>
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i} value={String(i + 1)}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                <select aria-label="Month" value={card.birthMonth} onChange={e => setC('birthMonth', e.target.value)} aria-invalid={Boolean(errors.birthday)}>
                  <option value="">Month</option>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i + 1)}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              {errors.birthday ? <span className="error-text">{errors.birthday}</span> : <span className="hint">So we can celebrate with you. No year needed.</span>}
            </div>
            <Choice label="How did you hear about us? (optional)" options={HEARD_FROM} value={card.heardFrom} onChange={x => setC('heardFrom', x)} />
            <div className="field">
              <span className="label" id="int-label">
                Anything you would like to be part of? (optional)
              </span>
              <div className="chips" role="group" aria-labelledby="int-label">
                {MINISTRIES.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    className="chip"
                    aria-pressed={card.interests.includes(g.id)}
                    onClick={() => setC('interests', card.interests.includes(g.id) ? card.interests.filter(i => i !== g.id) : [...card.interests, g.id])}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </div>
            <Field id="hoping" label="What are you hoping to find here? (optional)" hint="A volunteer reads this to suggest a ministry or community.">
              <textarea
                id="hoping"
                name="hopingToFind"
                rows={3}
                maxLength={500}
                placeholder="Friends my age, a way to serve, a community near Ikeja"
                value={v.hopingToFind}
                onChange={e => set('hopingToFind', e.target.value)}
                aria-describedby="hoping-hint"
              />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field id="prayer" label="Prayer request (optional)" hint="Read only by the pastoral team. Never shared, and never sent to AI.">
              <textarea id="prayer" rows={3} maxLength={600} value={card.prayerRequest} onChange={e => setC('prayerRequest', e.target.value)} aria-describedby="prayer-hint" />
            </Field>
            <Field id="feedback" label="Feedback or comments (optional)">
              <textarea id="feedback" rows={2} maxLength={600} value={card.feedback} onChange={e => setC('feedback', e.target.value)} />
            </Field>
            <label className="check">
              <input type="checkbox" checked={card.wantsMembership} onChange={e => setC('wantsMembership', e.target.checked)} />
              <span>I would like to become a member of TWB.</span>
            </label>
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
                  Keep my details so the Red Carpet team can get to know me.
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
                <span>Someone from the Red Carpet team may message or call me this week.</span>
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
            {step < STEPS - 1 ? 'Continue' : busy ? 'Sending' : 'Send my details'}
          </button>
        </div>
      </form>
    </main>
  );
}
