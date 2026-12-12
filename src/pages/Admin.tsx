import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, adminToken, api, connectUrl } from '../api';

interface EventRow {
  id: string;
  name: string;
  startsAt: string;
  qrExpiresAt: string;
}

interface VisitorRow {
  id: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  area: string | null;
  lifeStage: string | null;
  source: string;
  crmStatus: 'pending' | 'synced' | 'failed' | 'skipped';
  crmError: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  visits: number;
  consentContact: number | null;
  suggestionStatus: 'proposed' | 'approved' | 'rejected' | null;
}

const lagos = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', {
    timeZone: 'Africa/Lagos',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

/** "+2348039464221" -> "+234 803 946 4221", so a number never breaks mid-way. */
const showPhone = (p: string) =>
  /^\+234\d{10}$/.test(p)
    ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 10)} ${p.slice(10)}`
    : p;

const WELCOME = {
  none: { label: 'Suggest a group', tone: 'attention' },
  proposed: { label: 'Ready to review', tone: 'attention' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Rejected, try again', tone: 'bad' },
} as const;

const CRM = {
  pending: { label: 'Sending…', tone: 'quiet' },
  synced: { label: 'In CRM', tone: 'good' },
  failed: { label: 'Not sent', tone: 'bad' },
  skipped: { label: 'No CRM set up', tone: 'quiet' },
} as const;

export function AdminPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [qr, setQr] = useState<{
    url: string;
    eventName: string;
    expiresAt: string;
  } | null>(null);
  const [visitors, setVisitors] = useState<VisitorRow[]>([]);
  const [error, setError] = useState<string>();

  const handle = (e: unknown) => {
    const err = e as ApiError;
    if (err.status === 401) adminToken.clear();
    setError(err.message);
  };

  const loadVisitors = useCallback(() => {
    api<{ visitors: VisitorRow[] }>('/api/admin/visitors/list', { admin: true })
      .then(r => setVisitors(r.visitors))
      .catch(handle);
  }, []);

  const loadEvents = useCallback(() => {
    api<{ events: EventRow[] }>('/api/admin/events/list', { admin: true })
      .then(r => {
        setEvents(r.events);
        setSelected(s => s || r.events[0]?.id || '');
      })
      .catch(handle);
  }, []);

  useEffect(() => {
    loadEvents();
    loadVisitors();
    const timer = setInterval(loadVisitors, 15000);
    return () => clearInterval(timer);
  }, [loadEvents, loadVisitors]);

  useEffect(() => {
    if (!selected) return;
    setQr(null);
    api<{
      eventId: string;
      token: string;
      eventName: string;
      expiresAt: string;
    }>(`/api/admin/events/${encodeURIComponent(selected)}/qr`, { admin: true })
      .then(r =>
        setQr({
          url: connectUrl(r.eventId, r.token),
          eventName: r.eventName,
          expiresAt: r.expiresAt,
        })
      )
      .catch(handle);
  }, [selected]);

  async function retry(id: string) {
    try {
      await api(`/api/admin/crm-sync/${encodeURIComponent(id)}`, {
        admin: true,
      });
    } catch (e) {
      handle(e);
    }
    loadVisitors();
  }

  async function createEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const startsAt = new Date(String(form.get('startsAt')));
    const days = Number(form.get('days') || 1);
    try {
      const { id } = await api<{ id: string }>('/api/admin/events', {
        admin: true,
        body: {
          name: String(form.get('name') ?? ''),
          startsAt: startsAt.toISOString(),
          qrExpiresAt: new Date(
            startsAt.getTime() + days * 86400000
          ).toISOString(),
        },
      });
      e.currentTarget?.reset();
      loadEvents();
      setSelected(id);
    } catch (err) {
      handle(err);
    }
  }

  const today = visitors.filter(
    v =>
      new Date(v.lastSeenAt ?? v.createdAt).toDateString() ===
      new Date().toDateString()
  ).length;
  const waiting = visitors.filter(
    v => v.suggestionStatus !== 'approved'
  ).length;

  return (
    <>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="desk-grid">
        <section className="list" aria-labelledby="visitors-title">
          <div className="list-head">
            <div>
              <h1 id="visitors-title">Visitors</h1>
              <p className="lede">
                {visitors.length === 0
                  ? 'Nobody yet today.'
                  : `${today} today. ${waiting} still ${waiting === 1 ? 'needs' : 'need'} a welcome message approved.`}
              </p>
            </div>
            <a className="button" href="#/scan">
              Scan a visitor’s contact
            </a>
          </div>
          {visitors.length === 0 ? (
            <p className="empty">
              When someone scans the QR code and sends the card, they appear
              here. Try it now with the link under the QR code.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Visitor</th>
                    <th scope="col">Contact</th>
                    <th scope="col">Lives in</th>
                    <th scope="col" className="num">
                      Visits
                    </th>
                    <th scope="col">May contact</th>
                    <th scope="col">Welcome</th>
                    <th scope="col">CRM</th>
                  </tr>
                </thead>
                <tbody>
                  {visitors.map(v => {
                    const welcome = WELCOME[v.suggestionStatus ?? 'none'];
                    const crm = CRM[v.crmStatus];
                    return (
                      <tr key={v.id}>
                        <td>
                          <strong>
                            {v.firstName} {v.lastName}
                          </strong>
                          <span className="sub">
                            {v.source === 'volunteer_scan'
                              ? 'Volunteer scan'
                              : 'QR code'}
                            , {lagos(v.lastSeenAt ?? v.createdAt)}
                          </span>
                        </td>
                        <td className="contact">
                          {v.phone && (
                            <span className="phone">{showPhone(v.phone)}</span>
                          )}
                          {v.email && (
                            <span className="sub email">{v.email}</span>
                          )}
                        </td>
                        <td>
                          {v.area ?? <span className="muted">Not given</span>}
                          {v.lifeStage && (
                            <span className="sub">{v.lifeStage}</span>
                          )}
                        </td>
                        <td className="num">{v.visits}</td>
                        <td>{v.consentContact ? 'Yes' : 'No'}</td>
                        <td>
                          <a
                            href={`#/review?v=${encodeURIComponent(v.id)}`}
                            className={`state ${welcome.tone}`}
                          >
                            {welcome.label}
                          </a>
                        </td>
                        <td>
                          <span
                            className={`state ${crm.tone}`}
                            title={v.crmError ?? undefined}
                          >
                            {crm.label}
                          </span>
                          {v.crmStatus === 'failed' && (
                            <>
                              {' '}
                              <button
                                type="button"
                                className="text"
                                onClick={() => retry(v.id)}
                              >
                                Retry
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="stand-tools" aria-labelledby="qr-title">
          <h2 id="qr-title">QR code for visitors</h2>
          <label>
            Event
            <select
              value={selected}
              onChange={e => setSelected(e.target.value)}
            >
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </label>
          {qr ? (
            <>
              <div className="stand">
                <div className="stand-band">
                  <p className="stand-title">New here? Scan to say hello.</p>
                </div>
                <div className="stand-body">
                  <QRCodeSVG
                    value={qr.url}
                    size={240}
                    level="M"
                    marginSize={2}
                    title={`QR code for ${qr.eventName}`}
                  />
                  <p>{qr.eventName}</p>
                </div>
              </div>
              <p className="hint">Works until {lagos(qr.expiresAt)}.</p>
              <div className="actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => window.print()}
                >
                  Print the QR stand
                </button>
                <a href={qr.url}>Open the visitor card</a>
              </div>
            </>
          ) : (
            <p role="status">
              {selected
                ? 'Making the QR code…'
                : 'Add an event to get a QR code.'}
            </p>
          )}
          <details>
            <summary>Add an event</summary>
            <form onSubmit={createEvent}>
              <label>
                Name
                <input
                  name="name"
                  required
                  minLength={3}
                  placeholder="Newcomers lunch…"
                  autoComplete="off"
                />
              </label>
              <label>
                Starts
                <input name="startsAt" type="datetime-local" required />
              </label>
              <label>
                QR works for (days)
                <input
                  name="days"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={90}
                  defaultValue={1}
                />
              </label>
              <button type="submit">Add event</button>
            </form>
          </details>
        </section>
      </div>
    </>
  );
}
