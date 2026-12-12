import { MagnifyingGlass } from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, downloadCsv } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface Row {
  at: string;
  by: string;
  person: string;
  personId: string | null;
  text: string;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });

/** Every recorded action across all records: who, when, what. Lead and pastor only, enforced by the server. */
export function AuditPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [asked, setAsked] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    setRows(null);
    setError(undefined);
    api<{ rows: Row[]; total: number }>('/api/admin/audit', { admin: true, body: { query: asked } })
      .then(r => {
        setRows(r.rows);
        setTotal(r.total);
      })
      .catch(e => {
        setError(deskError(e));
        setRows([]);
      });
  }, [asked]);

  function search(e: FormEvent) {
    e.preventDefault();
    setAsked(query.trim());
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Audit trail</h1>
          <p>Every check-in, call, approval, correction, export and merge, with who did it. Notes and prayer requests are never written here.</p>
        </div>
        <button
          type="button"
          className="btn"
          disabled={!rows?.length}
          onClick={() => rows && downloadCsv('audit-trail.csv', rows.map(r => ({ when: r.at, by: r.by, person: r.person, action: r.text })))}
        >
          Export these rows
        </button>
      </header>

      <form className="search-row" role="search" onSubmit={search}>
        <label className="field grow">
          <span className="visually-hidden">Search the audit trail</span>
          <input type="search" placeholder="Search by volunteer, first name or action" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <button type="submit" className="btn primary">
          <MagnifyingGlass size={18} aria-hidden="true" /> Search
        </button>
      </form>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!rows ? (
        <Skeleton lines={8} />
      ) : rows.length === 0 ? (
        !error && <p className="notice info">{asked ? `Nothing matches "${asked}".` : 'Nothing has been recorded yet.'}</p>
      ) : (
        <>
          <p className="small muted" style={{ margin: '0 0 0.75rem' }}>
            Showing the latest {rows.length} of {total} recorded actions{asked ? ` that match "${asked}"` : ''}. Times are Lagos time.
          </p>
          <table className="people-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">Person</th>
                <th scope="col">What happened</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.at}-${i}`}>
                  <td className="nowrap">{when(r.at)}</td>
                  <td>{r.by}</td>
                  <td>{r.personId ? <a href={`#/person?id=${encodeURIComponent(r.personId)}`}>{r.person}</a> : <span className="muted">{r.person}</span>}</td>
                  <td>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
