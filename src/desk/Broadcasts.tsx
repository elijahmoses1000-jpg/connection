import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { api } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface Broadcast {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'hub';
  hubId: string | null;
  hubName: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  status: 'draft' | 'sending' | 'sent';
  aiDrafted: boolean;
  createdBy: string;
  createdAt: string;
  sentBy: string | null;
  sentAt: string | null;
  stats: { targeted: number; accepted: number; failed: number; expired: number; noDevice: number } | null;
}

interface AiStatus {
  provider: 'openai' | 'appdeploy';
  openaiConfigured: boolean;
  chatModel: string | null;
  imageModel: string | null;
  usedToday: { text: number; image: number };
  caps: { text: number; image: number };
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';

/**
 * Notices to members' phones and their app. Draft (yourself or with AI), add a picture if you like, then the lead
 * or the pastor sends it once, outside quiet hours. The counts say what the push services accepted; a push
 * service accepting a message is not proof that a person read it, so the page never says "delivered".
 */
export function BroadcastsPage() {
  const [list, setList] = useState<Broadcast[] | null>(null);
  const [hubs, setHubs] = useState<{ id: string; name: string }[]>([]);
  const [quiet, setQuiet] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState('');

  const [brief, setBrief] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'hub'>('all');
  const [hubId, setHubId] = useState('');
  const [aiDrafted, setAiDrafted] = useState(false);
  const [theme, setTheme] = useState<Record<string, string>>({});

  async function load() {
    try {
      const [r, s] = await Promise.all([
        api<{ broadcasts: Broadcast[]; hubs: { id: string; name: string }[]; quietHours: boolean }>('/api/admin/broadcasts/list', { admin: true }),
        api<AiStatus>('/api/admin/ai/status', { admin: true }),
      ]);
      setList(r.broadcasts);
      setHubs(r.hubs);
      setQuiet(r.quietHours);
      setAi(s);
    } catch (e) {
      setError(deskError(e));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function run<T>(key: string, fn: () => Promise<T>, done?: string): Promise<T | undefined> {
    setBusy(key);
    setError(undefined);
    setNote(undefined);
    try {
      const out = await fn();
      if (done) setNote(done);
      return out;
    } catch (e) {
      setError(deskError(e));
      return undefined;
    } finally {
      setBusy('');
    }
  }

  async function draft() {
    const r = await run('draft', () => api<{ title: string; body: string; alt: string; provider: string }>('/api/admin/broadcasts/draft', { admin: true, body: { brief } }));
    if (r) {
      setTitle(r.title);
      setBody(r.body);
      setAiDrafted(true);
      setNote(`Drafted by ${r.provider === 'openai' ? 'OpenAI' : 'the built-in model'}. Read it and change anything before saving.`);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const r = await run(
      'save',
      () => api('/api/admin/broadcasts', { admin: true, body: { title, body, audience, hubId: audience === 'hub' ? hubId : null, aiDrafted } }),
      'Saved as a draft. Add a picture or send it below.'
    );
    if (r) {
      setTitle('');
      setBody('');
      setBrief('');
      setAiDrafted(false);
      await load();
    }
  }

  const sent = (list ?? []).filter(b => b.status === 'sent');
  const reached = sent.reduce((n, b) => n + (b.stats?.accepted ?? 0), 0);
  const targeted = sent.reduce((n, b) => n + (b.stats?.targeted ?? 0), 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Broadcasts</h1>
          <p>Notices to members' phones and to the Notices card in their app.</p>
        </div>
        {quiet && <span className="pill warn">Quiet hours in Lagos: sending opens at 7am</span>}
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

      <div className="tiles" style={{ marginBottom: '1.25rem' }}>
        <div className="tile">
          <span className="tile-label">Notices sent</span>
          <span className="tile-value">{list ? sent.length : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Members targeted</span>
          <span className="tile-value">{list ? targeted : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Accepted by push services</span>
          <span className="tile-value">{list ? reached : '-'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">AI provider</span>
          <span className="tile-value" style={{ fontSize: '1.125rem' }}>
            {ai ? (ai.provider === 'openai' ? `OpenAI` : 'Built-in') : '-'}
          </span>
          {ai && (
            <span className="small muted">
              {ai.openaiConfigured ? `${ai.chatModel ?? 'no chat model'}; ${ai.usedToday.text}/${ai.caps.text} today` : 'Add OPENAI_API_KEY to use OpenAI'}
            </span>
          )}
        </div>
      </div>

      <div className="demo-grid">
        <form className="panel raised form-grid" onSubmit={save} noValidate aria-labelledby="new-title">
          <h2 id="new-title">New notice</h2>
          <label className="field">
            <span>What is it about? (for an AI first draft)</span>
            <textarea rows={2} value={brief} maxLength={600} onChange={e => setBrief(e.target.value)} placeholder="Men's fellowship breakfast this Saturday at 8am in the church hall. Everyone welcome." />
            <span className="hint">Only this brief is sent to the AI. Never put names, phone numbers or prayer needs here.</span>
          </label>
          <div>
            <button type="button" className="btn" disabled={busy !== '' || brief.trim().length < 10} onClick={draft}>
              {busy === 'draft' ? 'Drafting' : 'Draft it for me'}
            </button>
          </div>
          <label className="field">
            <span>Title</span>
            <input type="text" value={title} maxLength={80} onChange={e => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Message</span>
            <textarea rows={4} value={body} maxLength={500} onChange={e => setBody(e.target.value)} />
            <span className="hint">{body.length}/500</span>
          </label>
          <div className="pair">
            <label className="field">
              <span>Who gets it</span>
              <select value={audience} onChange={e => setAudience(e.target.value as 'all' | 'hub')}>
                <option value="all">Every member</option>
                <option value="hub">One hub</option>
              </select>
            </label>
            {audience === 'hub' && (
              <label className="field">
                <span>Hub</span>
                <select value={hubId} onChange={e => setHubId(e.target.value)}>
                  <option value="">Choose</option>
                  {hubs.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <button className="btn primary" type="submit" disabled={busy !== ''}>
            {busy === 'save' ? 'Saving' : 'Save draft'}
          </button>
        </form>

        <section className="panel" aria-labelledby="how-title">
          <h2 id="how-title">How sending works</h2>
          <ul className="stack small" style={{ '--gap': '0.5rem', margin: '0.75rem 0 0', paddingLeft: '1.1rem', color: 'var(--ink-2)' } as CSSProperties}>
            <li>Only members who turned on notifications get a push. Everyone in the audience sees it in their app's Notices.</li>
            <li>The push itself carries no personal data. The phone asks for the notice title when it arrives.</li>
            <li>The lead or the pastor sends. A notice goes once; a double tap cannot send it twice.</li>
            <li>No sending from 9pm to 7am Lagos time.</li>
            <li>"Accepted" means the phone's push service took it. Nobody can see whether it was read.</li>
          </ul>
        </section>
      </div>

      <section style={{ marginTop: '2rem' }} aria-labelledby="hist-title">
        <div className="section-title">
          <h2 id="hist-title">Notices</h2>
        </div>
        {!list ? (
          <Skeleton lines={4} />
        ) : list.length === 0 ? (
          <p className="muted">No notices yet. Write the first one above.</p>
        ) : (
          <table className="people-table">
            <thead>
              <tr>
                <th>Notice</th>
                <th className="hide-sm">Audience</th>
                <th>Status</th>
                <th className="hide-sm">Result</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {list.map(b => (
                <tr key={b.id}>
                  <td>
                    <div className="who-cell">
                      {b.imageUrl && <img src={b.imageUrl} alt={b.imageAlt ?? ''} width={44} height={44} style={{ borderRadius: 8, objectFit: 'cover' }} />}
                      <div>
                        <strong>{b.title}</strong>
                        <p className="small muted" style={{ maxWidth: '34rem' }}>
                          {b.body}
                        </p>
                        <p className="tiny muted">
                          {b.aiDrafted ? 'AI first draft, edited by ' : 'Written by '}
                          {b.createdBy}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="hide-sm small">{b.audience === 'all' ? 'Every member' : (b.hubName ?? 'Hub')}</td>
                  <td>
                    <span className={b.status === 'sent' ? 'pill accent' : 'pill'}>{b.status === 'sent' ? `Sent ${when(b.sentAt)}` : b.status === 'sending' ? 'Sending' : 'Draft'}</span>
                  </td>
                  <td className="hide-sm small">
                    {b.stats
                      ? `${b.stats.accepted} accepted of ${b.stats.targeted}; ${b.stats.noDevice} without notifications${b.stats.failed ? `; ${b.stats.failed} failed` : ''}${b.stats.expired ? `; ${b.stats.expired} expired` : ''}`
                      : ''}
                  </td>
                  <td>
                    {b.status === 'draft' && (
                      <div className="stack" style={{ '--gap': '0.4rem' } as CSSProperties}>
                        <div className="row" style={{ gap: '0.4rem' }}>
                          <input
                            type="text"
                            aria-label={`Picture idea for ${b.title}`}
                            placeholder="Picture idea"
                            value={theme[b.id] ?? ''}
                            maxLength={300}
                            onChange={e => setTheme(t => ({ ...t, [b.id]: e.target.value }))}
                            style={{ minHeight: '2rem', padding: '0.3rem 0.6rem', fontSize: '0.875rem', width: '10rem' }}
                          />
                          <button
                            type="button"
                            className="btn small"
                            disabled={busy !== '' || (theme[b.id] ?? '').trim().length < 3}
                            onClick={async () => {
                              const r = await run(`img-${b.id}`, () => api(`/api/admin/broadcasts/${b.id}/image`, { admin: true, body: { theme: theme[b.id] } }), 'Picture added.');
                              if (r) await load();
                            }}
                          >
                            {busy === `img-${b.id}` ? 'Making' : 'Add picture'}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="btn primary small"
                          disabled={busy !== '' || quiet}
                          onClick={async () => {
                            if (!window.confirm(`Send "${b.title}" to ${b.audience === 'all' ? 'every member' : (b.hubName ?? 'this hub')} now? It cannot be unsent.`)) return;
                            const r = await run(`send-${b.id}`, () => api<{ stats: Broadcast['stats'] }>(`/api/admin/broadcasts/${b.id}/send`, { admin: true }));
                            if (r?.stats) setNote(`Sent. ${r.stats.accepted} of ${r.stats.targeted} accepted by push services; the rest see it in their app.`);
                            await load();
                          }}
                        >
                          {busy === `send-${b.id}` ? 'Sending' : 'Send'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
