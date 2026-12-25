import { Camera } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { parseContactQr, type ScannedContact } from '../../shared/connect';
import { ApiError, api } from '../api';
import { ContactForm, checkContact, emptyContact, toPayload, type ContactValues } from '../components/ContactForm';
import { deskError } from '../desk/Shell';

type Scanner = { start: (...args: unknown[]) => Promise<unknown>; stop: () => Promise<void>; isScanning: boolean };

function fromScan(c: ScannedContact): ContactValues {
  return {
    ...emptyContact,
    firstName: c.firstName ?? '',
    lastName: c.lastName ?? '',
    phone: c.phone ?? '',
    email: c.email ?? '',
    area: c.area ?? '',
  };
}

/** Flow B: read a visitor's own contact QR (vCard or MECARD), confirm verbal consent, save. */
export function ScanPage() {
  const [events, setEvents] = useState<{ id: string; name: string }[]>([]);
  const [eventId, setEventId] = useState('');
  const [camera, setCamera] = useState<'off' | 'starting' | 'on' | 'error'>('off');
  const [cameraError, setCameraError] = useState<string>();
  const [pasted, setPasted] = useState('');
  const [values, setValues] = useState<ContactValues | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; id: string }>();
  const scanner = useRef<Scanner | null>(null);

  useEffect(() => {
    api<{ events: { id: string; name: string }[] }>('/api/admin/events/list', { admin: true })
      .then(r => {
        setEvents(r.events);
        setEventId(r.events[0]?.id ?? '');
      })
      .catch(e => setFormError(deskError(e)));
    return () => {
      if (scanner.current?.isScanning) void scanner.current.stop();
    };
  }, []);

  function accept(text: string): boolean {
    const contact = parseContactQr(text);
    if (!contact) {
      setCameraError('That QR code is not a contact card. Try the visitor’s contact QR, or type their details below.');
      return false;
    }
    setCameraError(undefined);
    setResult(undefined);
    setValues(fromScan(contact));
    return true;
  }

  async function startCamera() {
    setCamera('starting');
    setCameraError(undefined);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const s = new Html5Qrcode('qr-reader') as unknown as Scanner;
      scanner.current = s;
      await s.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 240 },
        (text: string) => {
          if (accept(text)) void s.stop().then(() => setCamera('off'));
        },
        () => undefined
      );
      setCamera('on');
    } catch {
      setCamera('error');
      setCameraError('The camera could not start. Allow camera access, or paste or type the details instead.');
    }
  }

  async function submit() {
    if (!values) return;
    const found = checkContact(values);
    setErrors(found);
    setFormError(undefined);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const r = await api<{ status: 'created' | 'merged'; visitorId: string }>('/api/connect', {
        admin: true,
        body: { eventId, source: 'volunteer_scan', ...toPayload(values) },
      });
      setResult({
        id: r.visitorId,
        text:
          r.status === 'created'
            ? `${values.firstName} has been added.`
            : `${values.firstName} was already known. The visit is recorded and any missing details were filled in.`,
      });
      setValues(null);
      setPasted('');
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields ?? {});
      setFormError(deskError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Scan a contact</h1>
          <p>For visitors who would rather show their own contact QR than fill in the card. Ask first, and tick only what they agree to.</p>
        </div>
      </header>
      <div className="stack" style={{ maxWidth: '42rem' }}>
        {result && (
          <p className="notice good" role="status">
            {result.text} <a href={`#/person?id=${encodeURIComponent(result.id)}`}>Open their page</a>
          </p>
        )}
        <label className="field">
          <span>Event</span>
          <select value={eventId} onChange={e => setEventId(e.target.value)}>
            {events.map(ev => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
        </label>

        {/* Visible while starting too: html5-qrcode sizes its video from this box, and a hidden box gives it zero width. */}
        <div id="qr-reader" className={camera === 'starting' || camera === 'on' ? 'reader on' : 'reader'} />
        {camera !== 'on' && (
          <div>
            <button type="button" className="btn primary" onClick={startCamera} disabled={camera === 'starting'}>
              <Camera size={18} />
              {camera === 'starting' ? 'Starting the camera' : 'Start the camera'}
            </button>
          </div>
        )}
        {cameraError && (
          <p className="notice error" role="alert">
            {cameraError}
          </p>
        )}

        <details>
          <summary>No camera? Paste the QR text or type the details</summary>
          <label className="field" style={{ marginTop: '1rem' }}>
            <span>QR text, starting with BEGIN:VCARD or MECARD:</span>
            <textarea rows={4} spellCheck={false} value={pasted} onChange={e => setPasted(e.target.value)} />
          </label>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="btn" onClick={() => accept(pasted)} disabled={!pasted.trim()}>
              Read pasted text
            </button>
            <button
              type="button"
              className="btn quiet"
              onClick={() => {
                setValues({ ...emptyContact });
                setResult(undefined);
              }}
            >
              Type the details instead
            </button>
          </div>
        </details>

        {values && (
          <section className="panel" aria-labelledby="check-title">
            <h2 id="check-title">Check the details with them</h2>
            <ContactForm values={values} onChange={setValues} onSubmit={submit} busy={busy} errors={errors} formError={formError} submitLabel="Save visitor" />
          </section>
        )}
        {!values && formError && (
          <p className="notice error" role="alert">
            {formError}
          </p>
        )}
      </div>
    </>
  );
}
