import { HandHeart, MagnifyingGlass, Moon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { STAGES } from '../../shared/people';
import { api, currentRoute } from '../api';
import { Avatar, Skeleton, StagePill, ago, fullName, shortDate, type PersonRow } from '../ui';
import { deskError } from './Shell';

const FILTERS = [
  { id: '', label: 'Everyone' },
  { id: 'visitors', label: 'Visitors' },
  { id: 'quiet', label: 'Gone quiet' },
  { id: 'care', label: 'Care' },
];

export function PeoplePage() {
  const initial = currentRoute().params;
  const [stage, setStage] = useState(initial.get('stage') ?? '');
  const [filter, setFilter] = useState(initial.get('filter') ?? '');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ total: number; people: PersonRow[]; stageCounts: Record<string, number> } | null>(
    null
  );
  const [error, setError] = useState<string>();

  useEffect(() => {
    const t = setTimeout(() => {
      api<typeof data>('/api/admin/people', { admin: true, body: { stage, filter, q } })
        .then(d => {
          setData(d);
          setError(undefined);
        })
        .catch(e => setError(deskError(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [stage, filter, q]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>People</h1>
          <p>Everyone the welcome team is walking with, from first visit to belonging.</p>
        </div>
        <a className="btn" href="#/scan">
          Add from a contact QR
        </a>
      </header>

      <div className="toolbar">
        <label className="search">
          <span className="visually-hidden">Search people</span>
          <MagnifyingGlass size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by name, area or group"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </label>
        <div className="chips" role="group" aria-label="Show">
          {FILTERS.map(f => (
            <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Stage of the first 30 days">
          <button type="button" className="chip" aria-pressed={stage === ''} onClick={() => setStage('')}>
            All stages
          </button>
          {STAGES.map(s => (
            <button key={s.id} type="button" className="chip" aria-pressed={stage === s.id} onClick={() => setStage(s.id)}>
              {s.label}
              {data && <span className="count">{data.stageCounts[s.id] ?? 0}</span>}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!data ? (
        <Skeleton lines={8} />
      ) : data.people.length === 0 ? (
        <div className="empty">
          <p>Nobody matches that yet.</p>
          {data.total === 0 && !q && !stage && !filter && (
            <a className="btn primary" href="#/demo">
              Load the demo data
            </a>
          )}
        </div>
      ) : (
        <>
          <table className="people-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Stage</th>
                <th scope="col" className="hide-sm">
                  Group
                </th>
                <th scope="col" className="hide-sm">
                  Last seen
                </th>
                <th scope="col" className="hide-sm">
                  Next follow-up
                </th>
              </tr>
            </thead>
            <tbody>
              {data.people.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="who-cell">
                      <Avatar first={p.firstName} last={p.lastName} size="sm" />
                      <div>
                        <a className="name" href={`#/person?id=${encodeURIComponent(p.id)}`}>
                          <strong>{fullName(p)}</strong>
                        </a>
                        <div className="muted small">
                          {p.area ?? 'Area not given'}
                          {p.kind === 'visitor' && !p.simulated && ', visitor'}
                          {p.quiet && (
                            <>
                              {' '}
                              <Moon size={14} aria-label="Gone quiet" style={{ verticalAlign: '-2px' }} />
                            </>
                          )}
                          {p.careFlag && (
                            <>
                              {' '}
                              <HandHeart size={14} aria-label="Needs a pastor" style={{ verticalAlign: '-2px' }} />
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <StagePill stage={p.stage} />
                  </td>
                  <td className="hide-sm">{p.groupName || <span className="muted">None yet</span>}</td>
                  <td className="hide-sm muted">{ago(p.lastSeenAt)}</td>
                  <td className="hide-sm">{p.nextFollowup ? shortDate(p.nextFollowup) : <span className="muted">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.total > data.people.length && (
            <p className="muted small" style={{ marginTop: '1rem' }}>
              Showing {data.people.length} of {data.total}. Search or choose a stage to narrow it down.
            </p>
          )}
        </>
      )}
    </>
  );
}
