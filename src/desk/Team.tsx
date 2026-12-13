import { BellRinging, BellSlash, UserPlus } from '@phosphor-icons/react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, deskVolunteer } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface RoleInfo {
  id: string;
  label: string;
  hint: string;
}

interface Member {
  id: string;
  name: string;
  title: string;
  area: string;
  added: boolean;
  left: boolean;
  defaultRole: string;
  role: string;
  groups: string[];
  changedBy: string | null;
  changedAt: string | null;
  pinSet: boolean;
  reminders: boolean;
}

interface Rule {
  id: 'touchTarget' | 'quietWeeks' | 'retentionMonths';
  min: number;
  max: number;
  fallback: number;
  label: string;
}

type Settings = Record<Rule['id'], number>;

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Desk reminders on this phone: Monday and Saturday mornings, a count of people waiting, never a name. */
async function setReminders(on: boolean): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'This browser cannot show reminders. On an iPhone, add the app to the Home Screen first.';
  }
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('./sw.js'));
  await navigator.serviceWorker.ready;
  if (!on) {
    const sub = await reg.pushManager.getSubscription();
    if (sub) await api('/api/admin/staff/push', { admin: true, body: { endpoint: sub.endpoint, off: true } });
    return 'Reminders are off on this phone.';
  }
  if ((await Notification.requestPermission()) !== 'granted') return 'Notifications are blocked for this site. Allow them in the browser settings.';
  const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await api('/api/admin/staff/push', { admin: true, body: { endpoint: sub.endpoint } });
  return 'Reminders are on. This phone hears on Monday and Saturday mornings when people are waiting in the rotation.';
}

/** Team roles and desk settings. Everyone can read them; the server lets only the lead change them. */
export function TeamPage() {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [draft, setDraft] = useState<Record<string, { role: string; groups: string[] }>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [adding, setAdding] = useState({ name: '', title: '', area: '', role: 'specialist', groups: [] as string[] });
  const me = deskVolunteer.get();
  const myRole = team?.find(m => m.id === me)?.role;
  const isLead = myRole === 'lead';

  const load = () =>
    Promise.all([
      api<{ team: Member[]; roles: RoleInfo[]; groups: { id: string; name: string }[] }>('/api/admin/team', { admin: true }),
      api<{ settings: Settings; rules: Rule[] }>('/api/admin/settings', { admin: true }),
    ])
      .then(([t, s]) => {
        setTeam(t.team);
        setRoles(t.roles);
        setGroups(t.groups);
        setSettings(s.settings);
        setRules(s.rules);
        setDraft(Object.fromEntries(t.team.map(m => [m.id, { role: m.role, groups: m.groups }])));
      })
      .catch(e => setError(deskError(e)));

  useEffect(() => {
    void load();
  }, []);

  async function act(key: string, run: () => Promise<string | void>) {
    setBusy(key);
    setError(undefined);
    setNote(undefined);
    try {
      const msg = await run();
      if (msg) setNote(msg);
      await load();
      window.dispatchEvent(new Event('desk-team'));
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  const saveRole = (m: Member) =>
    act(`role-${m.id}`, async () => {
      const d = draft[m.id];
      await api('/api/admin/team/role', { admin: true, body: { who: m.id, role: d.role, groups: d.groups } });
      return `${m.name} is now ${roles.find(r => r.id === d.role)?.label ?? d.role}.`;
    });

  function addMember(e: FormEvent) {
    e.preventDefault();
    void act('add', async () => {
      await api('/api/admin/team/add', { admin: true, body: adding });
      const name = adding.name.trim();
      setAdding({ name: '', title: '', area: '', role: 'specialist', groups: [] });
      return `${name} is on the team. On this desk, choose "${name}" at "Who is at the desk?" and they set their own PIN the first time.`;
    });
  }

  const leave = (m: Member, back: boolean) => {
    if (!back && !window.confirm(`Take ${m.name} off the team? They can no longer sign in. Their name stays on past calls and notes, and their open follow-ups move to others.`)) return;
    void act(`leave-${m.id}`, async () => {
      const r = await api<{ moved: number }>('/api/admin/team/leave', { admin: true, body: { who: m.id, back } });
      if (back) return `${m.name} is back on the team. They set a new PIN the next time they sign in.`;
      return `${m.name} has left the team.${r.moved ? ` ${r.moved} open follow-up${r.moved === 1 ? '' : 's'} moved to others.` : ''}`;
    });
  };

  function saveSettings(e: FormEvent) {
    e.preventDefault();
    void act('settings', async () => {
      await api('/api/admin/settings/save', { admin: true, body: { settings } });
      return 'Desk settings saved. The rotation and dashboards use them from now on.';
    });
  }

  const mine = team?.find(m => m.id === me);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Team and settings</h1>
          <p>Who can do what at the desk, and the numbers the follow-up runs on. Only the lead can change them; the server checks every request.</p>
        </div>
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
      {!team || !settings ? (
        <Skeleton lines={6} />
      ) : (
        <div className="crm-grid">
          <section className="panel span-2" aria-labelledby="team-t">
            <h2 id="team-t">Roles</h2>
            <dl className="role-key small">
              {roles.map(r => (
                <div key={r.id}>
                  <dt>{r.label}</dt>
                  <dd className="muted">{r.hint}</dd>
                </div>
              ))}
            </dl>
            <table className="people-table compact team-table">
              <thead>
                <tr>
                  <th scope="col">Team member</th>
                  <th scope="col">Role</th>
                  <th scope="col" className="hide-sm">Groups led</th>
                  <th scope="col">
                    <span className="visually-hidden">Save</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {team.filter(m => !m.left).map(m => {
                  const d = draft[m.id] ?? { role: m.role, groups: m.groups };
                  const changed = d.role !== m.role || d.groups.join() !== m.groups.join();
                  const locked = !isLead || m.id === me;
                  return (
                    <tr key={m.id}>
                      <th scope="row">
                        <strong>{m.name}</strong>
                        <span className="tiny muted block">
                          {m.title}, {m.area}
                          {m.pinSet ? '' : ', no PIN yet'}
                          {m.reminders ? ', reminders on' : ''}
                        </span>
                        {m.changedBy && <span className="tiny muted block">Changed by {m.changedBy}</span>}
                      </th>
                      <td>
                        <label className="visually-hidden" htmlFor={`role-${m.id}`}>
                          Role for {m.name}
                        </label>
                        <select
                          id={`role-${m.id}`}
                          value={d.role}
                          disabled={locked}
                          onChange={e => setDraft({ ...draft, [m.id]: { ...d, role: e.target.value } })}
                        >
                          {roles.map(r => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="hide-sm">
                        {d.role === 'group_leader' ? (
                          <fieldset className="chip-set" disabled={locked}>
                            <legend className="visually-hidden">Groups {m.name} leads</legend>
                            {groups.map(g => (
                              <label key={g.id} className="chip small">
                                <input
                                  type="checkbox"
                                  checked={d.groups.includes(g.id)}
                                  onChange={e =>
                                    setDraft({
                                      ...draft,
                                      [m.id]: { ...d, groups: e.target.checked ? [...d.groups, g.id] : d.groups.filter(x => x !== g.id) },
                                    })
                                  }
                                />
                                {g.name}
                              </label>
                            ))}
                          </fieldset>
                        ) : (
                          <span className="muted small">-</span>
                        )}
                      </td>
                      <td>
                        {!locked && (
                          <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                            <button type="button" className="btn small" disabled={!changed || busy !== ''} onClick={() => saveRole(m)}>
                              {busy === `role-${m.id}` ? 'Saving' : 'Save'}
                            </button>
                            <button type="button" className="btn small quiet" disabled={busy !== ''} onClick={() => leave(m, false)} aria-label={`${m.name} has left the team`}>
                              Left the team
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {team.some(m => m.left) && (
              <>
                <h3 style={{ marginTop: '1.25rem' }}>No longer on the team</h3>
                <ul className="plain-list small">
                  {team.filter(m => m.left).map(m => (
                    <li key={m.id} className="row" style={{ justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span>
                        <strong>{m.name}</strong> <span className="muted">{m.title}, {m.area}. Their name stays on past work.</span>
                      </span>
                      {isLead && (
                        <button type="button" className="btn small" disabled={busy !== ''} onClick={() => leave(m, true)}>
                          Bring back
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!isLead && <p className="small muted">You are signed in as {roles.find(r => r.id === myRole)?.label ?? 'a team member'}. Ask the lead to change roles.</p>}
            {isLead && <p className="small muted">You cannot change your own role, and the desk always keeps one lead.</p>}
          </section>

          {isLead && (
            <section className="panel span-2" aria-labelledby="add-t">
              <h2 id="add-t">
                <UserPlus aria-hidden="true" /> Add a team member
              </h2>
              <p className="small muted">
                For a new Red Carpet specialist, a group leader, a pastor or a leadership viewer. They appear at "Who is at the desk?" straight away and
                choose their own PIN the first time they sign in. Only the lead can add people; it is recorded in the audit log.
              </p>
              <form className="form-grid team-add" onSubmit={addMember}>
                <div className="pair">
                  <label className="field">
                    <span>Full name</span>
                    <input type="text" value={adding.name} maxLength={60} autoComplete="off" onChange={e => setAdding({ ...adding, name: e.target.value })} required />
                  </label>
                  <label className="field">
                    <span>Area of Lagos</span>
                    <input type="text" value={adding.area} maxLength={40} placeholder="For example, Lekki" onChange={e => setAdding({ ...adding, area: e.target.value })} required />
                  </label>
                </div>
                <div className="pair" style={{ alignItems: 'start' }}>
                  <label className="field">
                    <span>Desk role</span>
                    <select value={adding.role} onChange={e => setAdding({ ...adding, role: e.target.value, groups: [] })}>
                      {roles.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    <span className="hint">{roles.find(r => r.id === adding.role)?.hint}</span>
                  </label>
                  <label className="field">
                    <span>Title on the team (optional)</span>
                    <input type="text" value={adding.title} maxLength={40} placeholder="For example, Red Carpet specialist" onChange={e => setAdding({ ...adding, title: e.target.value })} />
                  </label>
                </div>
                {adding.role === 'group_leader' && (
                  <fieldset className="chip-set">
                    <legend className="small">Groups they lead</legend>
                    {groups.map(g => (
                      <label key={g.id} className="chip small">
                        <input
                          type="checkbox"
                          checked={adding.groups.includes(g.id)}
                          onChange={e => setAdding({ ...adding, groups: e.target.checked ? [...adding.groups, g.id] : adding.groups.filter(x => x !== g.id) })}
                        />
                        {g.name}
                      </label>
                    ))}
                  </fieldset>
                )}
                <div>
                  <button type="submit" className="btn primary" disabled={busy !== '' || adding.name.trim().length < 2 || adding.area.trim().length < 2}>
                    {busy === 'add' ? 'Adding' : 'Add to the team'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="panel" aria-labelledby="set-t">
            <h2 id="set-t">Follow-up settings</h2>
            <form className="form-grid" onSubmit={saveSettings}>
              {rules.map(r => (
                <div className="field" key={r.id}>
                  <label htmlFor={`set-${r.id}`}>{r.label}</label>
                  <input
                    id={`set-${r.id}`}
                    type="number"
                    inputMode="numeric"
                    min={r.min}
                    max={r.max}
                    value={settings[r.id]}
                    disabled={!isLead}
                    onChange={e => setSettings({ ...settings, [r.id]: Number(e.target.value) })}
                  />
                  <span className="hint">
                    {r.min} to {r.max}. Default {r.fallback}.
                  </span>
                </div>
              ))}
              {isLead && (
                <button type="submit" className="btn primary" disabled={busy !== ''}>
                  {busy === 'settings' ? 'Saving' : 'Save settings'}
                </button>
              )}
            </form>
          </section>

          <section className="panel" aria-labelledby="rem-t">
            <h2 id="rem-t">Reminders on this phone</h2>
            <p className="small muted">
              On Monday and Saturday mornings, when people are waiting in the rotation, this phone gets a notification with the
              number waiting. It never names anyone.
            </p>
            <div className="row" style={{ marginTop: '0.75rem' }}>
              <button type="button" className="btn" disabled={busy !== '' || !me} onClick={() => act('push-on', () => setReminders(true))}>
                <BellRinging aria-hidden="true" /> Turn on
              </button>
              <button type="button" className="btn quiet" disabled={busy !== '' || !mine?.reminders} onClick={() => act('push-off', () => setReminders(false))}>
                <BellSlash aria-hidden="true" /> Turn off
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
