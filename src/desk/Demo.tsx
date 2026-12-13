import { Check, UsersThree } from '@phosphor-icons/react';
import { startTour } from '../Tour';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { api, connectUrl } from '../api';
import { Skeleton, type PersonRow } from '../ui';
import { deskError } from './Shell';

interface State {
  visitors: PersonRow[];
  openFollowups: number;
  doneThisWeek: number;
  demoMembers: boolean;
  people: number;
}

const CHECKS = [
  'Only a first name, area, stage of life and their note go to the AI. Phone numbers, emails and links are removed first.',
  'A note that may describe harm never goes to the AI. It is marked for a pastor instead.',
  'Every suggested group is checked against the real group list. Made-up groups are removed and flagged.',
  'Drafts are flagged when they skip the name, quote scripture, add a number or link, or miss the chosen group.',
  'Nothing is sent by the app. A named volunteer approves, then sends from their own WhatsApp.',
  'Prayer requests and lounge notes from the pastor never go to the AI, the CRM or the leadership sheet.',
  'If the AI fails or is cut off, simple matching rules take over, and the volunteer is told.',
];

export function DemoPage() {
  const [s, setS] = useState<State | null>(null);
  const [link, setLink] = useState<string>();
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState('');

  const load = useCallback(async () => {
    try {
      const [people, overview] = await Promise.all([
        api<{ people: PersonRow[] }>('/api/admin/people', { admin: true, body: { filter: 'visitors' } }),
        api<{ stats: { openFollowups: number; doneThisWeek: number; demoMembers: boolean; people: number } }>(
          '/api/admin/overview',
          { admin: true }
        ),
      ]);
      setS({ ...overview.stats, visitors: people.people });
    } catch (e) {
      setError(deskError(e));
    }
  }, []);

  useEffect(() => {
    void load();
    api<{ eventId: string; token: string }>('/api/demo/connect-link')
      .then(r => setLink(connectUrl(r.eventId, r.token)))
      .catch(() => undefined);
  }, [load]);

  async function run(action: 'members' | 'samples' | 'reset') {
    setBusy(action);
    setError(undefined);
    setNote(undefined);
    try {
      const r = await api<{ added?: number; removed?: number }>('/api/admin/demo', {
        admin: true,
        body: action === 'reset' ? { action, confirm } : { action },
      });
      setNote(
        action === 'members'
          ? '500 fictional members are loaded, with 12 weeks of attendance.'
          : action === 'samples'
            ? r.added
              ? `Added ${r.added} sample visitor${r.added === 1 ? '' : 's'}: Chidi, Amaka and Tunde.`
              : 'The three sample visitors are already here.'
            : `The demo is reset. ${r.removed ?? 0} records removed.`
      );
      setConfirm('');
      await load();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  if (!s) return error ? <p className="notice error">{error}</p> : <Skeleton lines={6} />;

  const first = s.visitors[0];
  const suggested = s.visitors.find(v => v.welcomeStatus);
  const approved = s.visitors.some(v => v.welcomeStatus === 'approved');
  const target = s.visitors.find(v => v.welcomeStatus !== 'approved') ?? first;
  const steps = [
    {
      title: 'Register a sample visitor',
      text: 'Scan the QR code, or open the visitor card, and say hello as a fictional visitor.',
      done: s.visitors.length > 0,
      action: link ? (
        <a className="btn" href={link} target="_blank" rel="noreferrer">
          Open the visitor card
        </a>
      ) : null,
    },
    {
      title: 'Suggest a group, with reasons',
      text: 'AI reads their own words and picks from the real group list, with reasons a volunteer can check.',
      done: Boolean(suggested),
      action: target ? (
        <a className="btn" href={`#/person?id=${encodeURIComponent(target.id)}`}>
          Open {target.firstName}
        </a>
      ) : null,
    },
    {
      title: 'Draft a welcome message',
      text: 'Edit the draft, approve it under your name, then send it from WhatsApp.',
      done: approved,
      action: null,
    },
    {
      title: 'Assign a follow-up',
      text: 'Claim them in the Rotation, call, and log the touchpoint with a handoff note. Or assign a follow-up to a named volunteer.',
      done: s.openFollowups + s.doneThisWeek > 0,
      action: (
        <a className="btn" href="#/rotation">
          Open the Rotation
        </a>
      ),
    },
    {
      title: 'Show who needs attention this week',
      text: 'New visitors, follow-ups due, people who have gone quiet and care requests, in one list.',
      done: s.demoMembers,
      action: (
        <a className="btn" href="#/desk">
          Open This week
        </a>
      ),
    },
  ];

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Sunday demo</h1>
          <p>The five things the brief asks to show, in order, on fictional data.</p>
        </div>
        <div className="row">
          <button type="button" className="btn quiet" onClick={() => startTour('desk')}>
            Take the tour
          </button>
          <a className="btn" href="#/app">
            Open the member app
          </a>
        </div>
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

      <div className="demo-grid">
        <section aria-labelledby="steps-title">
          <h2 id="steps-title" className="visually-hidden">
            Demo steps
          </h2>
          <ol className="steps">
            {steps.map((st, i) => (
              <li key={st.title}>
                <span className={st.done ? 'tick done' : 'tick'} aria-label={st.done ? 'Done' : 'Not done yet'}>
                  {st.done ? <Check size={16} weight="bold" /> : i + 1}
                </span>
                <div>
                  <h3>{st.title}</h3>
                  <p className="muted small">{st.text}</p>
                </div>
                <div>{st.action}</div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="stack">
          <section className="panel" aria-labelledby="data-title">
            <h2 id="data-title">Demo data</h2>
            <div className="stack" style={{ marginTop: '1rem' }}>
              <div className="spread">
                <div>
                  <strong>The three sample visitors</strong>
                  <p className="muted small">Chidi, Amaka and Tunde from the brief, to explain each match.</p>
                </div>
                <button type="button" className="btn" disabled={busy !== ''} onClick={() => run('samples')}>
                  {busy === 'samples' ? 'Adding' : 'Add them'}
                </button>
              </div>
              <div className="spread">
                <div>
                  <strong>500 fictional members</strong>
                  <p className="muted small">
                    {s.demoMembers ? 'Loaded. ' : ''}12 weeks of simulated attendance, so the quiet ones show up.
                  </p>
                </div>
                <button type="button" className="btn primary" disabled={busy !== '' || s.demoMembers} onClick={() => run('members')}>
                  <UsersThree size={18} />
                  {s.demoMembers ? 'Loaded' : busy === 'members' ? 'Loading' : 'Load them'}
                </button>
              </div>
              <p className="muted small">{s.people} people in the app right now.</p>
            </div>
          </section>

          <section className="panel" aria-labelledby="checks-title">
            <h2 id="checks-title">How the AI is kept in check</h2>
            <ul className="stack small" style={{ '--gap': '0.6rem', paddingLeft: '1.1rem', marginBottom: 0 } as CSSProperties}>
              {CHECKS.map(c => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="reset-title">
            <h2 id="reset-title">Start the demo again</h2>
            <p className="muted small" style={{ marginTop: '0.5rem' }}>
              Removes every visitor, suggestion, follow-up and timeline entry, and unloads the 500 members. Type RESET to
              confirm.
            </p>
            <div className="row" style={{ marginTop: '0.85rem' }}>
              <label className="visually-hidden" htmlFor="reset-confirm">
                Type RESET to confirm
              </label>
              <input
                id="reset-confirm"
                type="text"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="RESET"
                autoComplete="off"
                style={{ maxWidth: '10rem' }}
              />
              <button type="button" className="btn danger" disabled={confirm !== 'RESET' || busy !== ''} onClick={() => run('reset')}>
                {busy === 'reset' ? 'Resetting' : 'Reset demo'}
              </button>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
