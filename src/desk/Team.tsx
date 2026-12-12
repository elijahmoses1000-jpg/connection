import { BellRinging, BellSlash } from '@phosphor-icons/react';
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
                {team.map(m => {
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
                          <button type="button" className="btn small" disabled={!changed || busy !== ''} onClick={() => saveRole(m)}>
                            {busy === `role-${m.id}` ? 'Saving' : 'Save'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!isLead && <p className="small muted">You are signed in as {roles.find(r => r.id === myRole)?.label ?? 'a team member'}. Ask the lead to change roles.</p>}
            {isLead && <p className="small muted">You cannot change your own role, and the desk always keeps one lead.</p>}
          </section>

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
