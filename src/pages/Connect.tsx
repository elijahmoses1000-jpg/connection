import { useEffect, useState } from 'react';
import { ApiError, api, currentRoute } from '../api';
import { buildVCard } from '../../shared/connect';
import {
  ContactForm,
  checkContact,
  emptyContact,
  toPayload,
  type ContactValues,
} from '../components/ContactForm';

interface EventInfo {
  id: string;
  name: string;
  startsAt: string;
}

type ContactsManager = {
  select: (
    props: string[],
    options?: { multiple?: boolean }
  ) => Promise<{ name?: string[]; email?: string[]; tel?: string[] }[]>;
};

function contactPicker(): ContactsManager | null {
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return 'contacts' in navigator && 'ContactsManager' in window && nav.contacts
    ? nav.contacts
    : null;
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

export function ConnectPage() {
  const { params } = currentRoute();
  const eventId = params.get('e') ?? '';
  const token = params.get('t') ?? '';
  const [event, setEvent] = useState<
    | { state: 'loading' }
    | { state: 'ready'; info: EventInfo }
    | { state: 'error'; message: string }
  >({ state: 'loading' });
  const [values, setValues] = useState<ContactValues>(emptyContact);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const picker = contactPicker();

  useEffect(() => {
    if (!eventId || !token) {
      setEvent({
        state: 'error',
        message:
          'This page opens from the QR code at church. Please scan it again or ask a welcome volunteer.',
      });
      return;
    }
    api<EventInfo>(`/api/events/${encodeURIComponent(eventId)}`, {
      query: { t: token },
    })
      .then(info => setEvent({ state: 'ready', info }))
      .catch((e: ApiError) => setEvent({ state: 'error', message: e.message }));
  }, [eventId, token]);

  async function useMyContact() {
    if (!picker) return;
    try {
      const [contact] = await picker.select(['name', 'email', 'tel'], {
        multiple: false,
      });
      if (!contact) return;
      const [first = '', ...rest] = (contact.name?.[0] ?? '')
        .trim()
        .split(/\s+/);
      setValues(v => ({
        ...v,
        firstName: first || v.firstName,
        lastName: rest.join(' ') || v.lastName,
        phone: contact.tel?.[0] ?? v.phone,
        email: contact.email?.[0] ?? v.email,
      }));
    } catch {
      // The visitor closed the picker; nothing to do.
    }
  }

  async function submit() {
    const found = checkContact(values);
    setErrors(found);
    setFormError(undefined);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const result = await api<{ firstName: string }>('/api/connect', {
        method: 'POST',
        body: { eventId, token, source: 'qr_connect', ...toPayload(values) },
      });
      setDone(result.firstName);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields);
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const where = 'Welcome to The WaterBrook Church';

  if (event.state === 'loading')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        <p role="status">Opening the welcome card…</p>
      </main>
    );

  if (event.state === 'error')
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        <div className="badge">
          <div className="badge-band">
            <h1 className="badge-hello">Hello</h1>
            <p className="badge-where">{where}</p>
          </div>
        </div>
        <p className="notice error intro" role="alert">
          {event.message}
        </p>
      </main>
    );

  if (done !== null)
    return (
      <main id="main-content" className="visitor" tabIndex={-1}>
        <div className="badge">
          <div className="badge-band">
            <h1 className="badge-hello">Hello</h1>
            <p className="badge-where">{where}</p>
            <p className="badge-when">{event.info.name}</p>
            <p className="badge-label">my first name is</p>
          </div>
          <div className="badge-strip">
            <p className="written">{done}</p>
          </div>
        </div>
        <h2 className="intro" tabIndex={-1} ref={el => el?.focus()}>
          Thank you, {done}. We are glad you came.
        </h2>
        <p>
          If you said we may, someone from the welcome team will message or call
          you this week.
        </p>
        <div className="after">
          <a
            className="button primary"
            href={churchVCardHref()}
            download="the-waterbrook-church.vcf"
          >
            Save the church’s contact
          </a>
          <p className="hint">
            Then you will know it is us when we get in touch.
          </p>
        </div>
      </main>
    );

  return (
    <main id="main-content" className="visitor" tabIndex={-1}>
      <ContactForm
        values={values}
        onChange={setValues}
        onSubmit={submit}
        busy={busy}
        errors={errors}
        formError={formError}
        submitLabel="Send my details"
        consentMode="self"
        badge={{ where, when: event.info.name }}
        intro={
          <p className="intro">
            It takes about 30 seconds. Only the welcome team sees what you
            write. <a href="#/privacy">How we use your details</a>
          </p>
        }
        before={
          picker && (
            <button type="button" onClick={useMyContact}>
              Fill in from my phone’s contacts
            </button>
          )
        }
      />
    </main>
  );
}
