import { memberCount } from '../../shared/member';
import { ArrowLeft, ChatsCircle, HandHeart, PaperPlaneRight, UsersThree } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { currentRoute } from '../api';
import { Skeleton, ago } from '../ui';
import { memberError } from './Shell';
import { mapi, t } from './session';

interface HubDetail {
  hub: { id: string; name: string; kind: string; meets: string; description: string; official: boolean; members: number };
  joined: boolean;
  posts: { id: string; firstName: string; text: string; status: 'published' | 'held'; mine: boolean; createdAt: string }[];
}

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  offerPastor?: boolean;
}

function CareX({ hubId, hubName }: { hubId: string; hubName: string }) {
  const w = t();
  const [turns, setTurns] = useState<Turn[]>([{ role: 'assistant', content: w.carexHello }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [pastor, setPastor] = useState<'idle' | 'done'>('idle');
  const end = useRef<HTMLDivElement>(null);
  const SUGGESTED = [`What happens in ${hubName}?`, 'How do I join a ministry?', 'What time is Wednesday service?', 'I am new in Lagos'];

  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollIntoView, and an effect must not return one.
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [turns.length]);

  async function send(message: string) {
    if (!message.trim() || busy) return;
    const history = turns.slice(1).map(({ role, content }) => ({ role, content }));
    setTurns(x => [...x, { role: 'user', content: message }]);
    setText('');
    setBusy(true);
    try {
      const r = await mapi<{ reply: string; offerPastor: boolean }>('/api/member/carex', { hubId, message, history });
      setTurns(x => [...x, { role: 'assistant', content: r.reply, offerPastor: r.offerPastor }]);
    } catch (e) {
      setTurns(x => [...x, { role: 'assistant', content: memberError(e) }]);
    } finally {
      setBusy(false);
    }
  }

  async function askPastor() {
    try {
      await mapi('/api/member/pastor');
      setPastor('done');
      setTurns(x => [...x, { role: 'assistant', content: w.pastorAsked }]);
    } catch (e) {
      setTurns(x => [...x, { role: 'assistant', content: memberError(e) }]);
    }
  }

  return (
    <section className="carex" aria-labelledby="carex-title">
      <div className="carex-head">
        <div>
          <strong id="carex-title">CareX</strong>
          <p className="tiny muted">Answers questions about {hubName} and TWB</p>
        </div>
        <span className="pill">AI helper</span>
      </div>
      <div className="carex-log" role="log" aria-live="polite">
        {turns.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <p>{m.content}</p>
            {m.offerPastor && pastor === 'idle' && (
              <button type="button" className="btn primary small" onClick={askPastor}>
                <HandHeart size={16} aria-hidden="true" />
                {w.talkToPastor}
              </button>
            )}
          </div>
        ))}
        {busy && (
          <div className="bubble assistant typing" aria-label="CareX is typing">
            <span />
            <span />
            <span />
          </div>
        )}
        <div ref={end} />
      </div>
      {turns.length === 1 && (
        <div className="chips" aria-label="Try asking">
          {SUGGESTED.map(s => (
            <button key={s} type="button" className="chip" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label className="visually-hidden" htmlFor="carex-input">
          {w.typeMessage}
        </label>
        <input id="carex-input" type="text" maxLength={1000} placeholder={w.typeMessage} value={text} onChange={e => setText(e.target.value)} autoComplete="off" />
        <button type="submit" className="btn primary" disabled={busy || !text.trim()} aria-label={w.send}>
          <PaperPlaneRight size={20} weight="fill" aria-hidden="true" />
        </button>
      </form>
      <p className="tiny muted">CareX is not a person. Prayer and personal needs go to a pastor, never to the AI.</p>
    </section>
  );
}

export function MemberHub() {
  const params = currentRoute().params;
  const id = params.get('id') ?? '';
  const [d, setD] = useState<HubDetail | null>(null);
  const [tab, setTab] = useState<'chat' | 'posts'>(params.get('chat') ? 'chat' : 'posts');
  const [text, setText] = useState('');
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const w = t();

  const load = () =>
    mapi<HubDetail>(`/api/member/hub/${encodeURIComponent(id)}`)
      .then(setD)
      .catch(e => setError(memberError(e)));
  useEffect(() => {
    load();
  }, [id]);

  async function join() {
    if (!d) return;
    setBusy(true);
    try {
      await mapi(`/api/member/hub/${encodeURIComponent(id)}/join`, { join: !d.joined });
      await load();
    } catch (e) {
      setError(memberError(e));
    } finally {
      setBusy(false);
    }
  }

  async function post(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote(undefined);
    try {
      const r = await mapi<{ status: string; care: boolean }>(`/api/member/hub/${encodeURIComponent(id)}/post`, { text });
      setText('');
      setNote(r.care ? w.pastorAsked : r.status === 'held' ? w.postHeld : undefined);
      if (r.care) await mapi('/api/member/pastor').catch(() => undefined);
      await load();
    } catch (err) {
      setError(memberError(err));
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="notice error">{error}</p>;
  if (!d) return <Skeleton lines={8} />;

  const posts = (
    <section className="stack hub-posts" style={{ ['--gap' as string]: '0.75rem' }} aria-labelledby="posts-title">
      <h2 id="posts-title">Conversation</h2>
      {d.joined ? (
        <form className="m-card form-grid" onSubmit={post}>
          <label className="field">
            <span>{w.shareWithHub}</span>
            <textarea rows={2} maxLength={600} value={text} onChange={e => setText(e.target.value)} placeholder="Say hello, or share what you are looking forward to" />
            <span className="hint">Posts are checked for safety first. Never share phone numbers or addresses here.</span>
          </label>
          <div>
            <button type="submit" className="btn primary" disabled={busy || text.trim().length < 2}>
              {w.post}
            </button>
          </div>
          {note && (
            <p className="small" role="status">
              {note}
            </p>
          )}
        </form>
      ) : (
        <p className="muted small">Join the hub to post. Anyone can read and ask CareX.</p>
      )}
      {d.posts.length === 0 ? (
        <p className="muted small">No posts yet. Be the first to say hello.</p>
      ) : (
        <ul className="m-feed">
          {d.posts.map(p => (
            <li key={p.id} className={p.status === 'held' ? 'held' : undefined}>
              <div className="spread">
                <strong>{p.firstName}</strong>
                <span className="tiny muted">{ago(p.createdAt)}</span>
              </div>
              <p>{p.text}</p>
              {p.status === 'held' && <p className="tiny muted">Only you can see this until it passes the safety check.</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="stack" style={{ ['--gap' as string]: '1.25rem' }}>
      <a className="small" href="#/app/hubs">
        <ArrowLeft size={14} aria-hidden="true" /> {w.hubs}
      </a>
      <header className="m-hub-head">
        <span className="eyebrow">{d.hub.official ? 'TWB hub' : 'Proposed circle'}</span>
        <h1>{d.hub.name}</h1>
        <p className="muted">{d.hub.description}</p>
        <p className="small muted">
          {d.hub.meets}. <UsersThree size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} />{' '}
          {d.hub.members ? memberCount(d.hub.members, w) : 'Be one of the first to join'}
        </p>
        {!d.hub.official && <p className="small notice warn">A proposed circle from the plan, not yet a running TWB group.</p>}
        <button type="button" className={d.joined ? 'btn' : 'btn primary'} onClick={join} disabled={busy}>
          {d.joined ? `${w.joined}. ${w.leave}?` : `${w.join} ${d.hub.name}`}
        </button>
      </header>

      <div className="chips hub-tabs" role="tablist" aria-label="Hub">
        <button type="button" role="tab" className="chip" aria-selected={tab === 'posts'} onClick={() => setTab('posts')}>
          <UsersThree size={16} aria-hidden="true" /> Conversation
        </button>
        <button type="button" role="tab" className="chip" aria-selected={tab === 'chat'} onClick={() => setTab('chat')}>
          <ChatsCircle size={16} aria-hidden="true" /> {w.askCarex}
        </button>
      </div>

      <div className="hub-layout" data-tab={tab}>
        {posts}
        <CareX hubId={d.hub.id} hubName={d.hub.name} />
      </div>
    </div>
  );
}
