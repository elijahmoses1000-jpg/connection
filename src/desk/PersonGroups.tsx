import { useState } from 'react';
import { GROUPS } from '../../shared/people';
import { api } from '../api';
import { shortDate } from '../ui';
import { deskError } from './Shell';

export interface GroupsInfo {
  groups: { id: string; name: string }[];
  groupHistory: { groupId: string; groupName: string; joinedAt: string; leftAt: string | null }[];
  role: string | null;
  person: { id: string; firstName: string; kind: 'visitor' | 'member'; memberSince?: string | null; createdAt: string };
}

/**
 * Groups (several at once, with history) and church membership. Joining a roster is not integration: coming to the
 * group's meeting is, and the group leader records that on the group's page.
 */
export function PersonGroups({ d, reload }: { d: GroupsInfo; reload: () => Promise<void> }) {
  const p = d.person;
  const [add, setAdd] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [since, setSince] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 10));
  const manages = d.role === 'lead' || d.role === 'pastor';
  const reads = d.role === 'viewer';

  async function send(key: string, path: string, body: Record<string, unknown>, done: string) {
    setBusy(key);
    setError(undefined);
    setNote(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/${path}`, { admin: true, body });
      setNote(done);
      setAdd('');
      await reload();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  const name = (id: string) => GROUPS.find(g => g.id === id)?.name ?? id;
  const free = GROUPS.filter(g => !d.groups.some(x => x.id === g.id));

  return (
    <section className="panel" aria-labelledby="groups-title">
      <h2 id="groups-title">Groups and membership</h2>
      {error && (
        <p className="notice error" role="alert" style={{ marginTop: '0.75rem' }}>
          {error}
        </p>
      )}
      {note && (
        <p className="notice good" role="status" style={{ marginTop: '0.75rem' }}>
          {note}
        </p>
      )}
      {d.groups.length === 0 ? (
        <p className="small muted" style={{ marginTop: '0.5rem' }}>
          Not in a group yet.
        </p>
      ) : (
        <ul className="group-chips">
          {d.groups.map(g => (
            <li key={g.id}>
              <a href={`#/group?id=${encodeURIComponent(g.id)}`}>{g.name}</a>
              {!reads && (
                <button
                  type="button"
                  className="btn quiet small"
                  disabled={busy !== ''}
                  aria-label={`Take ${p.firstName} out of ${g.name}`}
                  onClick={() => window.confirm(`Take ${p.firstName} out of ${g.name}? Their history stays.`) && send(`leave-${g.id}`, 'groups', { op: 'leave', groupId: g.id }, `Left ${g.name}.`)}
                >
                  Leave
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!reads && (
        <div className="row" style={{ marginTop: '0.75rem', alignItems: 'end' }}>
          <label className="field" style={{ flex: 1, minWidth: '12rem' }}>
            <span>Add to a group</span>
            <select value={add} onChange={e => setAdd(e.target.value)}>
              <option value="">Choose a group</option>
              {free.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn" disabled={!add || busy !== ''} onClick={() => send('join', 'groups', { op: 'join', groupId: add }, `Added to ${name(add)}.`)}>
            Add
          </button>
          {d.groups.length === 1 && add && (
            <button
              type="button"
              className="btn quiet"
              disabled={busy !== ''}
              onClick={() => send('move', 'groups', { op: 'transfer', from: d.groups[0].id, to: add }, `Moved from ${d.groups[0].name} to ${name(add)}.`)}
            >
              Move instead
            </button>
          )}
        </div>
      )}
      {d.groupHistory.length > 0 && (
        <details style={{ marginTop: '0.75rem' }}>
          <summary className="small">Group history</summary>
          <ul className="small muted plain">
            {d.groupHistory.map((h, i) => (
              <li key={i}>
                {h.groupName}: joined {shortDate(h.joinedAt)}
                {h.leftAt ? `, left ${shortDate(h.leftAt)}` : ', still in it'}
              </li>
            ))}
          </ul>
        </details>
      )}

      {p.kind === 'visitor' && (
        <div className="membership">
          <h3>Church membership</h3>
          {p.memberSince ? (
            <p className="small">
              <span className="pill accent">Member</span> since {shortDate(`${p.memberSince}T12:00:00Z`)}. Their visits, calls and stages stay on this record.
            </p>
          ) : (
            <p className="small muted">Not recorded as a member. Becoming a member keeps this record and all its history.</p>
          )}
          {manages && !p.memberSince && (
            <div className="row" style={{ alignItems: 'end' }}>
              <label className="field">
                <span>Member since</span>
                <input type="date" value={since} min={p.createdAt.slice(0, 10)} onChange={e => setSince(e.target.value)} />
              </label>
              <button type="button" className="btn primary" disabled={busy !== ''} onClick={() => send('member', 'membership', { member: true, since }, `${p.firstName} is recorded as a member.`)}>
                Record as a member
              </button>
            </div>
          )}
          {manages && p.memberSince && (
            <button
              type="button"
              className="btn quiet small"
              disabled={busy !== ''}
              onClick={() => window.confirm('Remove the membership record? Their history stays.') && send('unmember', 'membership', { member: false }, 'Membership record removed.')}
            >
              Remove membership record
            </button>
          )}
          {!manages && !reads && <p className="tiny muted">The lead or the pastor records membership.</p>}
        </div>
      )}
    </section>
  );
}
