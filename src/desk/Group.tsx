import { ArrowLeft, CheckSquare } from '@phosphor-icons/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Stage } from '../../shared/people';
import { api, currentRoute, downloadCsv } from '../api';
import { Skeleton, StagePill, lagosToday } from '../ui';
import { KIND_LABEL } from './Groups';
import { deskError } from './Shell';

interface GroupInfo {
  id: string;
  name: string;
  kind: keyof typeof KIND_LABEL;
  area: string | null;
  meets: string;
  leader: string | null;
  leaderId: string | null;
  capacity: number | null;
  open: boolean;
  spaces: number | null;
  description: string;
  official: boolean;
  members: number;
}

interface Detail {
  group: GroupInfo;
  canEdit: boolean;
  canTakeAttendance: boolean;
  stats: { sessions: number; lastDate: string | null; averagePresent: number; rate: number | null };
  roster: { id: string; name: string; stage: Stage; area: string | null; simulated: boolean; attended: number }[];
  sessions: { id: string; date: string; present: number; by: string }[];
  team: { id: string; name: string }[];
}

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });

/** One group: its leader, meeting time and capacity, who is in it, and attendance at its meetings. */
export function GroupPage() {
  const id = currentRoute().params.get('id') ?? '';
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState('');
  const [date, setDate] = useState(lagosToday());
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState({ leaderId: '', meets: '', capacity: '', open: true });

  const load = () =>
    api<Detail>(`/api/admin/groups/${encodeURIComponent(id)}`, { admin: true })
      .then(r => {
        setD(r);
        setForm({ leaderId: r.group.leaderId ?? '', meets: r.group.meets, capacity: r.group.capacity?.toString() ?? '', open: r.group.open });
      })
      .catch(e => setError(deskError(e)));

  useEffect(() => {
    void load();
  }, [id]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (d?.roster ?? []).filter(p => !q || p.name.toLowerCase().includes(q) || (p.area ?? '').toLowerCase().includes(q));
  }, [d, filter]);

  async function act(key: string, run: () => Promise<string>) {
    setBusy(key);
    setError(undefined);
    setNote(undefined);
    try {
      setNote(await run());
      await load();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  function saveSettings(e: FormEvent) {
    e.preventDefault();
    void act('settings', async () => {
      await api(`/api/admin/groups/${encodeURIComponent(id)}/settings`, {
        admin: true,
        body: { leaderId: form.leaderId || null, meets: form.meets, capacity: form.capacity ? Number(form.capacity) : null, open: form.open },
      });
      return 'Group details saved.';
    });
  }

  function saveSession(e: FormEvent) {
    e.preventDefault();
    void act('session', async () => {
      const r = await api<{ present: number; integrated: number; corrected: boolean }>(`/api/admin/groups/${encodeURIComponent(id)}/session`, {
        admin: true,
        body: { date, present: [...present] },
      });
      setPresent(new Set());
      return `${r.corrected ? 'Corrected' : 'Saved'} ${day(date)}: ${r.present} present.${r.integrated ? ` ${r.integrated} moved to Integrated, because they came to the group.` : ''}`;
    });
  }

  if (!d) {
    return (
      <>
        <a className="back" href="#/groups">
          <ArrowLeft size={18} aria-hidden="true" /> Ministries
        </a>
        {error ? (
          <p className="notice error" role="alert">
            {error}
          </p>
        ) : (
          <Skeleton lines={8} />
        )}
      </>
    );
  }

  const g = d.group;
  return (
    <>
      <a className="back" href="#/groups">
        <ArrowLeft size={18} aria-hidden="true" /> Ministries
      </a>
      <header className="page-head">
        <div>
          <h1>{g.name}</h1>
          <p>
            {KIND_LABEL[g.kind]}
            {g.official ? '' : ' (proposed)'}. {g.meets}. {g.leader ? `Led by ${g.leader}.` : 'No leader named yet.'}
          </p>
        </div>
        <button
          type="button"
          className="btn"
          disabled={!d.roster.length}
          onClick={() => downloadCsv(`${g.id}-roster.csv`, d.roster.map(p => ({ name: p.name, area: p.area ?? '', stage: p.stage, sessionsAttended: p.attended })))}
        >
          Export roster
        </button>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className="notice good" role="status">
          {note}
        </p>
      )}
      <section className="tiles" aria-label="Group measures">
        <div className="tile">
          <span className="tile-label">Members</span>
          <strong className="tile-value">{g.members}</strong>
          <span className="small muted">{g.capacity ? `${g.spaces} of ${g.capacity} places free` : 'No capacity set'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Meetings recorded</span>
          <strong className="tile-value">{d.stats.sessions}</strong>
          <span className="small muted">{d.stats.lastDate ? `Last on ${day(d.stats.lastDate)}` : 'None yet'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Average there</span>
          <strong className="tile-value">{d.stats.sessions ? d.stats.averagePresent : '-'}</strong>
          <span className="small muted">{d.stats.rate !== null ? `${d.stats.rate}% of today's roster` : 'Per meeting'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Taking members</span>
          <strong className="tile-value">{g.open ? 'Yes' : 'No'}</strong>
          <span className="small muted">Set by the lead or pastor</span>
        </div>
      </section>

      <div className="crm-grid">
        <section className="panel" aria-labelledby="roster-t">
          <form onSubmit={saveSession}>
            <div className="spread">
              <h2 id="roster-t">Roster</h2>
              <span className="small muted">{present.size ? `${present.size} ticked` : `${d.roster.length} people`}</span>
            </div>
            <p className="small muted">
              {d.canTakeAttendance
                ? 'Tick who came, choose the date, and save. Coming to a group is what moves a newcomer to Integrated.'
                : 'Only this group’s leader, the lead or the pastor can take attendance.'}
            </p>
            <div className="search-row">
              <label className="visually-hidden" htmlFor="roster-filter">
                Find in the roster
              </label>
              <input id="roster-filter" type="search" placeholder="Find by name or area" value={filter} onChange={e => setFilter(e.target.value)} />
            </div>
            {d.roster.length === 0 ? (
              <p className="muted" style={{ marginTop: '1rem' }}>
                Nobody is in this group yet. Add people from their page: People, then a person, then Groups.
              </p>
            ) : (
              <ul className="roster">
                {shown.map(p => (
                  <li key={p.id}>
                    {d.canTakeAttendance && (
                      <input
                        type="checkbox"
                        id={`p-${p.id}`}
                        checked={present.has(p.id)}
                        onChange={e => {
                          const next = new Set(present);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          setPresent(next);
                        }}
                      />
                    )}
                    <label htmlFor={`p-${p.id}`} className="roster-name">
                      <a href={`#/person?id=${encodeURIComponent(p.id)}`}>{p.name}</a>
                      <span className="tiny muted block">
                        {p.area ?? 'Area not given'}, came to {p.attended} meeting{p.attended === 1 ? '' : 's'}
                        {p.simulated ? ', simulated' : ''}
                      </span>
                    </label>
                    <StagePill stage={p.stage} />
                  </li>
                ))}
              </ul>
            )}
            {d.canTakeAttendance && d.roster.length > 0 && (
              <div className="row session-bar">
                <label htmlFor="session-date" className="small">
                  Meeting date
                </label>
                <input id="session-date" type="date" value={date} max={lagosToday()} onChange={e => setDate(e.target.value)} />
                <button type="button" className="btn quiet small" onClick={() => setPresent(new Set(shown.map(p => p.id)))}>
                  <CheckSquare aria-hidden="true" /> Tick all shown
                </button>
                <button type="submit" className="btn primary" disabled={busy !== '' || !present.size}>
                  {busy === 'session' ? 'Saving' : 'Save attendance'}
                </button>
              </div>
            )}
          </form>
        </section>

        <div className="stack">
          <section className="panel" aria-labelledby="sessions-t">
            <h2 id="sessions-t">Meetings</h2>
            {d.sessions.length === 0 ? (
              <p className="small muted">No meetings recorded yet.</p>
            ) : (
              <table className="people-table compact">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">There</th>
                    <th scope="col">Taken by</th>
                  </tr>
                </thead>
                <tbody>
                  {d.sessions.map(s => (
                    <tr key={s.id}>
                      <th scope="row">{day(s.date)}</th>
                      <td className="num">{s.present}</td>
                      <td>{s.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="tiny muted">Saving the same date again corrects that meeting. Each change is in the audit trail.</p>
          </section>

          <section className="panel" aria-labelledby="gset-t">
            <h2 id="gset-t">Group details</h2>
            <form className="form-grid" onSubmit={saveSettings}>
              <div className="field">
                <label htmlFor="g-leader">Leader</label>
                <select id="g-leader" value={form.leaderId} disabled={!d.canEdit} onChange={e => setForm({ ...form, leaderId: e.target.value })}>
                  <option value="">No leader named</option>
                  {d.team.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="g-meets">When it meets</label>
                <input id="g-meets" type="text" maxLength={120} value={form.meets} disabled={!d.canEdit} onChange={e => setForm({ ...form, meets: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="g-cap">Capacity</label>
                <input
                  id="g-cap"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={2000}
                  placeholder="No limit"
                  value={form.capacity}
                  disabled={!d.canEdit}
                  onChange={e => setForm({ ...form, capacity: e.target.value })}
                />
                <span className="hint">Leave empty for no limit. A full group refuses new members.</span>
              </div>
              <label className="check">
                <input type="checkbox" checked={form.open} disabled={!d.canEdit} onChange={e => setForm({ ...form, open: e.target.checked })} />
                Taking new members
              </label>
              {d.canEdit ? (
                <button type="submit" className="btn" disabled={busy !== ''}>
                  {busy === 'settings' ? 'Saving' : 'Save details'}
                </button>
              ) : (
                <p className="small muted">The lead or the pastor can change these.</p>
              )}
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
