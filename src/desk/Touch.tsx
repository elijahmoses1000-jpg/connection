import { HandHeart, LockSimple, LockSimpleOpen } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { CHANNELS, CYCLES, OUTCOMES, type CycleWindow, type TouchChannel, type TouchOutcome } from '../../shared/people';
import { api, deskVolunteer, type ApiError } from '../api';
import { TouchBadge, ago, claimLabel, type PersonRow, type Touchpoint } from '../ui';
import { deskError } from './Shell';
import { DictateArea } from '../components/Dictate';

interface Props {
  person: PersonRow;
  touchpoints: Touchpoint[];
  openWindow: CycleWindow;
  startWith?: CycleWindow | null;
  reload: () => Promise<void>;
}

/** Quick starts for the handoff note, so every volunteer writes the same useful shape. */
const TEMPLATES = [
  { label: 'Warm chat', summary: 'Warm chat. Thanked them for coming on Sunday.', next: 'Invite to Wednesday midweek prayer, 6:30pm.' },
  { label: 'Confirmed midweek', summary: 'Confirmed they plan to come on Wednesday.', next: 'Greet them at the door on Wednesday.' },
  { label: 'No answer', summary: 'No answer. Left a short voicemail.', next: 'Try WhatsApp in the evening.' },
  { label: 'Wants a ministry', summary: 'Asked about joining a ministry.', next: 'Introduce them to the ministry lead on Sunday.' },
  { label: 'Second Sunday', summary: 'Confirmed they plan to come on Sunday at 10am.', next: 'Meet them in the lounge after service.' },
];

/** Claim, read the last handoff, call or message, then log the touchpoint and leave a note for the next volunteer. */
export function TouchPanel({ person: p, touchpoints, openWindow, startWith, reload }: Props) {
  const me = deskVolunteer.get();
  const [cycle, setCycle] = useState<CycleWindow>(startWith ?? openWindow);
  const [channel, setChannel] = useState<TouchChannel>('phone_call');
  const [outcome, setOutcome] = useState<TouchOutcome>('connected_warm');
  const [summary, setSummary] = useState('');
  const [nextAngle, setNextAngle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();
  // One id per log attempt: a retry after a dropped connection is recognised and never saved twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const lock = claimLabel(p.claim, me);
  const mine = p.claim?.by === me && Boolean(lock);
  const blocked = Boolean(p.claim && p.claim.by !== me && lock);
  const last = touchpoints[0];

  async function claim(release = false) {
    setBusy(true);
    setError(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/claim`, { admin: true, body: release ? { release: true } : {} });
      await reload();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy(false);
    }
  }

  async function log(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    setSaved(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/touchpoints`, {
        admin: true,
        body: { cycleWindow: cycle, channel, outcome, summary, nextAngle, requestId },
      });
      setRequestId(crypto.randomUUID());
      setSummary('');
      setNextAngle('');
      await reload();
    } catch (err) {
      if ((err as ApiError).queued) {
        setRequestId(crypto.randomUUID());
        setSummary('');
        setNextAngle('');
        setSaved((err as ApiError).message);
      } else setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel raised" aria-labelledby="touch-title">
      <div className="spread">
        <h2 id="touch-title">Rotation follow-up</h2>
        <div className="row" style={{ gap: '0.5rem' }}>
          {CYCLES.slice(0, 2).map(c => (
            <span key={c.id} className="small muted">
              {c.label} <TouchBadge n={p.touches[c.id]} />
            </span>
          ))}
        </div>
      </div>
      {error && (
        <p className="notice error" role="alert" style={{ marginTop: '1rem' }}>
          {error}
        </p>
      )}
      {saved && (
        <p className="notice" role="status" style={{ marginTop: '1rem' }}>
          Call logged. {saved}
        </p>
      )}

      {last && (
        <div className="handoff" style={{ marginTop: '1rem' }}>
          <p>
            <strong>Last contact:</strong> {last.channel.replace('_', ' ')} by {last.volunteerName}, {ago(last.createdAt)}
          </p>
          <p>
            <strong>What was discussed:</strong> {last.summary}
          </p>
          {last.nextAngle && (
            <p>
              <strong>Recommended next angle:</strong> {last.nextAngle}
            </p>
          )}
        </div>
      )}

      <div className="row" style={{ marginTop: '1rem' }}>
        {blocked ? (
          <p className="notice warn" style={{ margin: 0 }}>
            <LockSimple size={18} />
            {lock}. Wait for their handoff note before calling.
          </p>
        ) : mine ? (
          <>
            <span className="pill accent">
              <LockSimple size={14} /> {lock}
            </span>
            <button type="button" className="btn quiet" disabled={busy} onClick={() => claim(true)}>
              <LockSimpleOpen size={18} />
              Release
            </button>
          </>
        ) : (
          <button type="button" className="btn" disabled={busy} onClick={() => claim()}>
            <LockSimple size={18} />
            Claim for 15 minutes
          </button>
        )}
      </div>

      {!blocked && (
        <form className="form-grid fu" onSubmit={log}>
          <h3>Log a touchpoint</h3>
          <div className="chips" role="radiogroup" aria-label="Wave">
            {CYCLES.map(c => (
              <button key={c.id} type="button" role="radio" className="chip" aria-checked={cycle === c.id} onClick={() => setCycle(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="chips" role="radiogroup" aria-label="How">
            {CHANNELS.map(c => (
              <button key={c.id} type="button" role="radio" className="chip" aria-checked={channel === c.id} onClick={() => setChannel(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>What happened</span>
            <select value={outcome} onChange={e => setOutcome(e.target.value as TouchOutcome)}>
              {OUTCOMES.map(o => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {outcome === 'connected_needs_prayer' && (
            <p className="notice warn small">
              <HandHeart size={18} />
              Keep the prayer details out of this note. Assign a pastoral follow-up below so a pastor can reach them.
            </p>
          )}
          <div className="chips" aria-label="Start from a template">
            {TEMPLATES.map(t => (
              <button
                key={t.label}
                type="button"
                className="chip"
                onClick={() => {
                  setSummary(t.summary);
                  setNextAngle(t.next);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>What was discussed</span>
            <DictateArea rows={2} maxLength={500} value={summary} onChange={setSummary} placeholder="Warm chat, new to Ikeja, works in banking" />
          </label>
          <label className="field">
            <span>Next angle, for the next volunteer (optional)</span>
            <input type="text" maxLength={300} value={nextAngle} onChange={e => setNextAngle(e.target.value)} placeholder="Invite to Wednesday midweek prayer" />
            <span className="hint">Seen by the Red Carpet team only. Never sent to AI.</span>
          </label>
          <div>
            <button type="submit" className="btn primary" disabled={busy || summary.trim().length < 3}>
              {busy ? 'Saving' : 'Log touchpoint'}
            </button>
          </div>
        </form>
      )}

      {touchpoints.length > 1 && (
        <details style={{ marginTop: '0.75rem' }}>
          <summary>All {touchpoints.length} touchpoints</summary>
          <ol className="timeline" style={{ marginTop: '0.75rem' }}>
            {touchpoints.map(t => (
              <li key={t.id}>
                <div>
                  <p>
                    {CYCLES.find(c => c.id === t.cycleWindow)?.label} {Math.min(t.touchpointNumber, 3)}/3,{' '}
                    {t.channel.replace('_', ' ')}: {t.summary}
                  </p>
                  <p className="when">
                    {ago(t.createdAt)}, {t.volunteerName}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
