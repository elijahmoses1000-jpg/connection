import { useEffect, useState, type CSSProperties } from 'react';
import { api } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface Card {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  area: string | null;
  firstVisit: string;
  visits: number;
}

interface Pair {
  a: Card;
  b: Card;
  reasons: string[];
}

/** Saves text as a file on this device. */
export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Side({ c }: { c: Card }) {
  return (
    <div>
      <a href={`#/person?id=${encodeURIComponent(c.id)}`}>
        <strong>{c.name}</strong>
      </a>
      <p className="small muted">
        {[c.area, c.phone, c.email].filter(Boolean).join(', ') || 'No contact details'}
      </p>
      <p className="tiny muted">
        First seen {c.firstVisit.slice(0, 10)}, {c.visits} visit{c.visits === 1 ? '' : 's'}
      </p>
    </div>
  );
}

/** Possible duplicates to review, and the leadership export. Nothing merges on its own. */
export function RecordsPage() {
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState('');
  const [review, setReview] = useState<{ months: number; rows: { id: string; name: string; firstVisit: string; lastContact: string }[] } | null>(null);
  const [reviewError, setReviewError] = useState<string>();

  const load = () =>
    api<{ pairs: Pair[] }>('/api/admin/duplicates', { admin: true })
      .then(r => setPairs(r.pairs))
      .catch(e => setError(deskError(e)));

  useEffect(() => {
    api<{ months: number; rows: { id: string; name: string; firstVisit: string; lastContact: string }[] }>('/api/admin/retention/review', { admin: true })
      .then(setReview)
      .catch(e => setReviewError((e as Error).message));
  }, []);

  useEffect(() => {
    void load();
  }, []);

  async function merge(keep: Card, drop: Card) {
    if (!window.confirm(`Keep ${keep.name} (first seen ${keep.firstVisit.slice(0, 10)}) and fold ${drop.name}'s record into it? This cannot be undone.`)) return;
    setBusy(`${keep.id}|${drop.id}`);
    setError(undefined);
    try {
      await api('/api/admin/duplicates/merge', { admin: true, body: { keepId: keep.id, mergeId: drop.id } });
      setNote(`Merged. ${keep.name}'s record now holds both histories.`);
      await load();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  async function exportPeople() {
    setBusy('export');
    setError(undefined);
    try {
      const r = await api<{ filename: string; csv: string }>('/api/admin/people/export', { admin: true });
      download(r.filename, r.csv, 'text/csv;charset=utf-8');
      setNote('Downloaded. It has no phone numbers, emails, notes or prayer requests.');
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Records</h1>
          <p>Possible duplicates to review, and the list for leaders.</p>
        </div>
        <button type="button" className="btn" disabled={busy !== ''} onClick={exportPeople}>
          {busy === 'export' ? 'Preparing' : 'Export people (CSV)'}
        </button>
      </header>
      {error && (
        <p className="notice error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}
      {note && (
        <p className="notice good" role="status" style={{ marginBottom: '1rem' }}>
          {note}
        </p>
      )}
      <section className="panel" aria-labelledby="dup-title">
        <h2 id="dup-title">Possible duplicates</h2>
        <p className="small muted" style={{ marginTop: '0.35rem' }}>
          Same phone, same email or same full name. A shared family phone can be two real people, so check before you
          merge. Merging keeps the more careful consent and joins both histories. Only the lead or the pastor can merge.
        </p>
        {!pairs ? (
          <Skeleton lines={3} />
        ) : pairs.length === 0 ? (
          <p className="muted" style={{ marginTop: '1rem' }}>
            No possible duplicates right now.
          </p>
        ) : (
          <ul className="list" style={{ marginTop: '0.75rem' }}>
            {pairs.map(p => (
              <li key={`${p.a.id}|${p.b.id}`} className="item" style={{ gridTemplateColumns: '1fr 1fr auto', alignItems: 'start' }}>
                <Side c={p.a} />
                <Side c={p.b} />
                <div className="stack" style={{ '--gap': '0.4rem' } as CSSProperties}>
                  <span className="pill warn">{p.reasons.join(', ')}</span>
                  <button type="button" className="btn small" disabled={busy !== ''} onClick={() => merge(p.a, p.b)}>
                    Keep left
                  </button>
                  <button type="button" className="btn small" disabled={busy !== ''} onClick={() => merge(p.b, p.a)}>
                    Keep right
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel" aria-labelledby="keep-title" style={{ marginTop: '1.25rem' }}>
        <h2 id="keep-title">Records to review for deletion</h2>
        <p className="small muted" style={{ marginTop: '0.35rem' }}>
          People who are not members and have had no visit or contact for {review?.months ?? 18} months (the lead sets this on Team and
          settings). Nothing is deleted on its own: open the person and use "Delete this record" if they should go. Lead and pastor only.
        </p>
        {reviewError ? (
          <p className="small muted" style={{ marginTop: '0.75rem' }}>
            {reviewError}
          </p>
        ) : !review ? (
          <Skeleton lines={2} />
        ) : review.rows.length === 0 ? (
          <p className="muted" style={{ marginTop: '0.75rem' }}>
            Nothing to review.
          </p>
        ) : (
          <table className="people-table compact" style={{ marginTop: '0.75rem' }}>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">First visit</th>
                <th scope="col">Last visit or contact</th>
              </tr>
            </thead>
            <tbody>
              {review.rows.map(r => (
                <tr key={r.id}>
                  <th scope="row">
                    <a href={`#/person?id=${encodeURIComponent(r.id)}`}>{r.name}</a>
                  </th>
                  <td>{r.firstVisit}</td>
                  <td>{r.lastContact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

interface Cohort {
  week: string;
  firstTimers: number;
  returned: number;
  midweek: number;
  integrated: number;
}

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '-');

/** First-timer retention by week of first visit, from recorded visits only. */
export function RetentionPage() {
  const [rows, setRows] = useState<Cohort[] | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<{ cohorts: Cohort[] }>('/api/admin/retention', { admin: true })
      .then(r => setRows(r.cohorts))
      .catch(e => setError(deskError(e)));
  }, []);

  const total = (rows ?? []).reduce(
    (t, r) => ({ f: t.f + r.firstTimers, r: t.r + r.returned, m: t.m + r.midweek, i: t.i + r.integrated }),
    { f: 0, r: 0, m: 0, i: 0 }
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Retention</h1>
          <p>Do first-timers come back? Eight weeks, grouped by the week of their first visit.</p>
        </div>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="tiles">
        <div className="tile">
          <span className="tile-label">First-timers</span>
          <span className="tile-value">{rows ? total.f : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Came back within 28 days</span>
          <span className="tile-value">{rows ? pct(total.r, total.f) : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">At a midweek service</span>
          <span className="tile-value">{rows ? pct(total.m, total.f) : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">In a group now</span>
          <span className="tile-value">{rows ? pct(total.i, total.f) : '-'}</span>
        </div>
      </div>
      {!rows ? (
        <Skeleton lines={5} />
      ) : (
        <table className="people-table compact">
          <thead>
            <tr>
              <th>Week of first visit</th>
              <th>First-timers</th>
              <th>Came back</th>
              <th className="hide-sm">Midweek</th>
              <th className="hide-sm">In a group</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.week}>
                <td>{new Date(`${r.week}T12:00:00Z`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}</td>
                <td className="num">{r.firstTimers}</td>
                <td className="num">
                  {r.returned} <span className="muted">({pct(r.returned, r.firstTimers)})</span>
                </td>
                <td className="num hide-sm">
                  {r.midweek} <span className="muted">({pct(r.midweek, r.firstTimers)})</span>
                </td>
                <td className="num hide-sm">
                  {r.integrated} <span className="muted">({pct(r.integrated, r.firstTimers)})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="small muted" style={{ marginTop: '1rem', maxWidth: '48rem' }}>
        How this is counted: each first-timer belongs to the week (Monday to Sunday) of their first visit. "Came back"
        needs a recorded visit on a later date within 28 days, by service QR or desk check-in; a call or a promise
        never counts. "In a group" is their stage today. Sample records are left out. Recent weeks have had less
        time to come back, so read them as early numbers, and treat these as patterns, not causes.
      </p>
    </>
  );
}
