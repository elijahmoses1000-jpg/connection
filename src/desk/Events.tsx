import { Printer, ArrowSquareOut } from '@phosphor-icons/react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, connectUrl } from '../api';
import { longDate } from '../ui';
import { deskError } from './Shell';

interface EventRow {
  id: string;
  name: string;
  startsAt: string;
  qrExpiresAt: string;
  cancelled?: boolean;
  going?: number;
}

export function EventsPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selected, setSelected] = useState('');
  const [qr, setQr] = useState<{ url: string; eventName: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const current = events.find(e => e.id === selected);

  const load = useCallback(() => {
    api<{ events: EventRow[] }>('/api/admin/events/list', { admin: true })
      .then(r => {
        setEvents(r.events);
        setSelected(s => s || r.events[0]?.id || '');
      })
      .catch(e => setError(deskError(e)));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    if (!selected) return;
    setQr(null);
    api<{ eventId: string; token: string; eventName: string; expiresAt: string }>(
      `/api/admin/events/${encodeURIComponent(selected)}/qr`,
      { admin: true }
    )
      .then(r => setQr({ url: connectUrl(r.eventId, r.token), eventName: r.eventName, expiresAt: r.expiresAt }))
      .catch(e => setError(deskError(e)));
  }, [selected]);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const startsAt = new Date(String(data.get('startsAt')));
    if (Number.isNaN(startsAt.getTime())) {
      setError('Choose when the event starts.');
      return;
    }
    const days = Number(data.get('days') || 1);
    setBusy(true);
    setError(undefined);
    try {
      const { id } = await api<{ id: string }>('/api/admin/events', {
        admin: true,
        body: {
          name: String(data.get('name') ?? ''),
          startsAt: startsAt.toISOString(),
          qrExpiresAt: new Date(startsAt.getTime() + days * 86400000).toISOString(),
          weeks: Number(data.get('weeks') || 1),
        },
      });
      form.reset();
      load();
      setSelected(id);
    } catch (err) {
      setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>QR and events</h1>
          <p>Print the stand for the welcome desk, seat cards or the screen. Each code only works for its event.</p>
        </div>
      </header>
      {error && (
        <p className="notice error no-print" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}
      <div className="events">
        <div className="stand-wrap">
          {qr ? (
            <div className="stand">
              <h2>New here? Scan to say hello.</h2>
              <div className="qr">
                <QRCodeSVG value={qr.url} size={256} level="M" marginSize={0} title={`QR code for ${qr.eventName}`} />
              </div>
              <p>{qr.eventName}. The WaterBrook Church.</p>
            </div>
          ) : (
            <div className="skeleton" style={{ height: 420, borderRadius: 28, maxWidth: '22rem' }} />
          )}
        </div>
        <div className="stack no-print">
          <label className="field">
            <span>Event</span>
            <select value={selected} onChange={e => setSelected(e.target.value)}>
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}, {new Date(ev.startsAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}
                  {ev.cancelled ? ' (cancelled)' : ev.going ? `, ${ev.going} going` : ''}
                </option>
              ))}
            </select>
          </label>
          {current && !current.cancelled && current.id !== 'sun-2026-12-13-2nd' && (
            <button
              type="button"
              className="btn small danger"
              onClick={async () => {
                if (!window.confirm(`Cancel ${current.name} on ${new Date(current.startsAt).toLocaleDateString('en-NG')}? Members who said they are going will see it as cancelled.`)) return;
                try {
                  await api(`/api/admin/events/${encodeURIComponent(current.id)}/cancel`, { admin: true });
                  load();
                } catch (err) {
                  setError(deskError(err));
                }
              }}
            >
              Cancel this event
            </button>
          )}
          {qr && (
            <>
              <p className="muted small">Works until {longDate(qr.expiresAt)}.</p>
              <div className="row">
                <button type="button" className="btn primary" onClick={() => window.print()}>
                  <Printer size={18} />
                  Print the stand
                </button>
                <a className="btn" href={qr.url} target="_blank" rel="noreferrer">
                  <ArrowSquareOut size={18} />
                  Open the visitor card
                </a>
              </div>
            </>
          )}
          <form className="panel form-grid" onSubmit={create} style={{ marginTop: '1.5rem' }}>
            <h2>Add an event</h2>
            <label className="field">
              <span>Name</span>
              <input type="text" name="name" required minLength={3} placeholder="Newcomers' lunch" autoComplete="off" />
            </label>
            <div className="pair">
              <label className="field">
                <span>Starts</span>
                <input type="datetime-local" name="startsAt" required />
              </label>
              <label className="field">
                <span>QR works for (days)</span>
                <input type="number" name="days" inputMode="numeric" min={1} max={90} defaultValue={7} />
              </label>
              <label className="field">
                <span>Repeat</span>
                <select name="weeks" defaultValue="1">
                  <option value="1">Once</option>
                  <option value="4">Weekly, 4 weeks</option>
                  <option value="8">Weekly, 8 weeks</option>
                  <option value="12">Weekly, 12 weeks</option>
                </select>
              </label>
            </div>
            <div>
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Adding' : 'Add event'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
