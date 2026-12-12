import { CalendarPlus } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { mapi } from './session';

interface Ev {
  id: string;
  name: string;
  startsAt: string;
  cancelled: boolean;
  going: number;
  me: boolean;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Upcoming church events with a one-tap "I'm going". Hidden when nothing is planned. */
export function UpcomingEvents() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [busy, setBusy] = useState('');

  const load = () =>
    mapi<{ events: Ev[] }>('/api/member/events')
      .then(r => setEvents(r.events))
      .catch(() => setEvents([]));

  useEffect(() => {
    void load();
  }, []);

  async function toggle(e: Ev) {
    setBusy(e.id);
    try {
      await mapi(`/api/member/events/${encodeURIComponent(e.id)}/rsvp`, { going: !e.me });
      await load();
    } finally {
      setBusy('');
    }
  }

  if (!events.length) return null;
  return (
    <section className="m-card" aria-labelledby="events-title">
      <span className="eyebrow" id="events-title">
        Coming up
      </span>
      <ul className="m-notices">
        {events.slice(0, 4).map(e => (
          <li key={e.id}>
            <div>
              <strong>{e.name}</strong>
              <p>{e.cancelled ? 'Cancelled' : when(e.startsAt)}</p>
              {!e.cancelled && (
                <div className="row" style={{ marginTop: '0.4rem' }}>
                  <button type="button" className={e.me ? 'btn primary small' : 'btn small'} aria-pressed={e.me} disabled={busy === e.id} onClick={() => toggle(e)}>
                    <CalendarPlus size={16} />
                    {e.me ? "You're going" : "I'm going"}
                  </button>
                  <span className="tiny muted">{e.going} going</span>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
