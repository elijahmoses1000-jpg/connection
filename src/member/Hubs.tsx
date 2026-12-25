import { memberCount } from '../../shared/member';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Skeleton } from '../ui';
import type { HubCard } from './Home';
import { memberError } from './Shell';
import { mapi, t } from './session';

const KINDS = [
  { id: '', label: 'All' },
  { id: 'fellowship', label: 'Fellowships' },
  { id: 'ministry', label: 'Serve' },
  { id: 'prayer', label: 'Prayer' },
  { id: 'neighbourhood', label: 'Near you' },
];

export function HubCardView({ h, onJoin, busy }: { h: HubCard; onJoin: (h: HubCard) => void; busy: boolean }) {
  const w = t();
  return (
    <li className="m-hub-row">
      <a href={`#/app/hub?id=${encodeURIComponent(h.id)}`} className="m-hub-link">
        <strong>{h.name}</strong>
        {!h.official && <span className="pill warn">proposed</span>}
        <span className="small muted">{h.description}</span>
        {h.why && <span className="small why-line">{h.why}</span>}
        <span className="tiny muted">
          {h.members ? memberCount(h.members, w) : 'Be one of the first to join'}
          {h.posts ? `, ${h.posts} posts` : ''}
        </span>
      </a>
      <button type="button" className={h.joined ? 'btn small' : 'btn primary small'} onClick={() => onJoin(h)} disabled={busy} aria-pressed={h.joined}>
        {h.joined ? w.joined : w.join}
      </button>
    </li>
  );
}

export function MemberHubs() {
  const [hubs, setHubs] = useState<HubCard[] | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string>();
  const w = t();

  useEffect(() => {
    mapi<{ hubs: HubCard[]; picks: string[] }>('/api/member/hubs')
      .then(r => {
        setHubs(r.hubs);
        setPicks(r.picks);
      })
      .catch(e => setError(memberError(e)));
  }, []);

  async function toggle(h: HubCard) {
    setBusy(h.id);
    try {
      await mapi(`/api/member/hub/${encodeURIComponent(h.id)}/join`, { join: !h.joined });
      setHubs(list => list?.map(x => (x.id === h.id ? { ...x, joined: !h.joined, members: x.members + (h.joined ? -1 : 1) } : x)) ?? null);
    } catch (e) {
      setError(memberError(e));
    } finally {
      setBusy('');
    }
  }

  const needle = q.trim().toLowerCase();
  const shown = (hubs ?? []).filter(
    h => (!kind || h.kind === kind) && (!needle || `${h.name} ${h.description} ${h.area ?? ''}`.toLowerCase().includes(needle))
  );
  const forYou = shown.filter(h => picks.includes(h.id));
  const rest = shown.filter(h => !picks.includes(h.id));

  return (
    <div className="stack" style={{ ['--gap' as string]: '1rem' }}>
      <header className="m-head">
        <h1>{w.hubs}</h1>
        <p>Find your people: fellowships, ways to serve, prayer and neighbours. Each hub has CareX to answer questions.</p>
      </header>
      <label className="search">
        <span className="visually-hidden">Search hubs</span>
        <MagnifyingGlass size={18} aria-hidden="true" />
        <input type="search" placeholder="Music, business, kids, Lekki..." value={q} onChange={e => setQ(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="Kind of hub">
        {KINDS.map(k => (
          <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!hubs ? (
        <Skeleton lines={6} />
      ) : (
        <>
          {forYou.length > 0 && (
            <section aria-labelledby="picked">
              <h2 id="picked">{w.forYou}</h2>
              <ul className="m-list two">
                {forYou.map(h => (
                  <HubCardView key={h.id} h={h} onJoin={toggle} busy={busy === h.id} />
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="all">
            <h2 id="all">{w.allHubs}</h2>
            {rest.length === 0 ? (
              <p className="muted">No hubs match that yet. Try another word.</p>
            ) : (
              <ul className="m-list two">
                {rest.map(h => (
                  <HubCardView key={h.id} h={h} onJoin={toggle} busy={busy === h.id} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
