import { ArrowsClockwise, LockSimple, Phone } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { CYCLES, type CycleWindow } from '../../shared/people';
import { api, currentRoute, deskVolunteer } from '../api';
import { Avatar, Skeleton, StagePill, TouchBadge, ago, claimLabel, fullName, type PersonRow } from '../ui';
import { deskError } from './Shell';

interface Queue {
  cycle: CycleWindow;
  openWindow: CycleWindow;
  counts: Record<CycleWindow, number>;
  people: PersonRow[];
  total: number;
}

/** Update 001: the rotational follow-up queues. Fewest touchpoints first; one volunteer per person at a time. */
export function RotationPage() {
  const asked = currentRoute().params.get('cycle') as CycleWindow | null;
  const [cycle, setCycle] = useState<CycleWindow | null>(asked);
  const [data, setData] = useState<Queue | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState('');
  const me = deskVolunteer.get();

  useEffect(() => {
    setData(null);
    api<Queue>('/api/admin/rotation', { admin: true, body: cycle ? { cycle } : {} })
      .then(d => {
        setData(d);
        if (!cycle) setCycle(d.cycle);
      })
      .catch(e => setError(deskError(e)));
  }, [cycle]);

  async function claim(p: PersonRow) {
    setBusy(p.id);
    setError(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/claim`, { admin: true });
      location.hash = `#/person?id=${encodeURIComponent(p.id)}&do=touch&cycle=${data?.cycle ?? ''}`;
    } catch (e) {
      setError(deskError(e));
      setBusy('');
    }
  }

  const info = CYCLES.find(c => c.id === (data?.cycle ?? cycle));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Rotation</h1>
          <p>
            Red Carpet follow-up in waves. Mondays and Tuesdays, before the Wednesday 6:30pm midweek service. Saturdays and
            Sundays, before their second Sunday.
          </p>
        </div>
      </header>

      <div className="chips" role="tablist" aria-label="Rotation wave" style={{ marginBottom: '1.25rem' }}>
        {CYCLES.map(c => (
          <button key={c.id} type="button" role="tab" className="chip" aria-selected={cycle === c.id} aria-pressed={cycle === c.id} onClick={() => setCycle(c.id)}>
            {c.label}
            {data && <span className="count">{data.counts[c.id]}</span>}
            {data?.openWindow === c.id && <span className="count">, open today</span>}
          </button>
        ))}
      </div>
      {info && <p className="muted" style={{ marginBottom: '1rem' }}>Goal: {info.goal}.</p>}

      {error && (
        <p className="notice error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}

      {!data ? (
        <Skeleton lines={6} />
      ) : data.people.length === 0 ? (
        <div className="empty">
          <ArrowsClockwise size={32} weight="duotone" />
          <p>Nobody is waiting in this wave. New first-timers join the Mon-Tue wave as soon as they register.</p>
        </div>
      ) : (
        <ul className="list">
          {data.people.map(p => {
            const lock = claimLabel(p.claim, me);
            const lockedByOther = Boolean(p.claim && p.claim.by !== me && lock);
            const t = p.lastTouch;
            return (
              <li className="item" key={p.id}>
                <Avatar first={p.firstName} last={p.lastName} />
                <div>
                  <div className="row" style={{ gap: '0.5rem' }}>
                    <a className="name" href={`#/person?id=${encodeURIComponent(p.id)}`}>
                      {fullName(p)}
                    </a>
                    <TouchBadge n={p.touches[data.cycle]} />
                    <StagePill stage={p.stage} />
                  </div>
                  <p className="meta">{[p.area, p.lifeStage].filter(Boolean).join(', ')}</p>
                  {t ? (
                    <div className="handoff">
                      <p>
                        <strong>Last contact:</strong> {t.channel.replace('_', ' ')} by {t.volunteerName}, {ago(t.createdAt)}
                      </p>
                      <p>
                        <strong>What was discussed:</strong> {t.summary}
                      </p>
                      {t.nextAngle && (
                        <p>
                          <strong>Next angle:</strong> {t.nextAngle}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="why">No contact yet in this rotation.</p>
                  )}
                  {lock && (
                    <p className={lockedByOther ? 'why warn-text' : 'why'}>
                      <LockSimple size={15} style={{ verticalAlign: '-2px' }} /> {lock}
                    </p>
                  )}
                </div>
                <button type="button" className="btn primary act" disabled={busy !== '' || lockedByOther} onClick={() => claim(p)}>
                  <Phone size={18} />
                  {busy === p.id ? 'Claiming' : 'Claim and follow up'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.total > data.people.length && (
        <p className="muted small" style={{ marginTop: '1rem' }}>
          Showing {data.people.length} of {data.total}, fewest touchpoints first.
        </p>
      )}
    </>
  );
}
