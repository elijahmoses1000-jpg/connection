import {
  ArrowLeft,
  ChatCircleText,
  CheckCircle,
  Copy,
  HandHeart,
  ShieldCheck,
  WarningCircle,
  WhatsappLogo,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { GROUPS, STAGES, VOLUNTEERS, groupName, type Stage } from '../../shared/people';
import { api, currentRoute, pins, type ApiError } from '../api';
import { PushPin } from '@phosphor-icons/react';
import {
  Avatar,
  FOLLOWUP_KINDS,
  Skeleton,
  StagePill,
  ago,
  dueLabel,
  fullName,
  kindLabel,
  lagosToday,
  showPhone,
  type Followup,
  type PersonRow,
} from '../ui';
import { deskError } from './Shell';
import { DictateArea } from '../components/Dictate';
import { TouchPanel } from './Touch';
import { PersonGroups } from './PersonGroups';
import { PersonRecords } from './PersonRecords';
import type { Touchpoint } from '../ui';
import type { CycleWindow } from '../../shared/people';

interface Suggestion {
  id: string;
  kind: 'welcome' | 'checkin';
  source: 'ai' | 'rules';
  matches: { groupId: string; reasons: string[] }[];
  messageDraft: string;
  volunteerNote: string | null;
  sensitive: boolean;
  warnings: string[];
  status: 'proposed' | 'approved' | 'rejected';
  finalGroupId: string | null;
  finalMessage: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
}

interface Detail {
  person: PersonRow & {
    hopingToFind: string | null;
    attended: boolean[] | null;
    gender: string | null;
    maritalStatus: string | null;
    profession: string | null;
    birthday: string | null;
    heardFrom: string | null;
    visiting: string | null;
    interests: string[];
    wantsMembership: boolean;
    captureMode: 'self_qr' | 'lounge_assisted' | null;
    source?: string;
    capturedByName: string | null;
    prayerRequest: string | null;
    pastoralNote: string | null;
    feedback: string | null;
    pastoralHidden?: boolean;
    optedOut?: boolean;
    memberSince?: string | null;
    possibleMatch?: { id: string; name: string } | null;
  };
  groups: { id: string; name: string }[];
  groupHistory: { groupId: string; groupName: string; joinedAt: string; leftAt: string | null }[];
  role: string | null;
  touchpoints: Touchpoint[];
  attendance?: { id: string; serviceDate: string; kind: 'midweek' | 'sunday'; method: 'desk_checkin' | 'event_qr'; by: string | null }[];
  openWindow: CycleWindow;
  pattern: { quiet: boolean; reason: string; missed: number } | null;
  suggestion: Suggestion | null;
  whatsappUrl: string | null;
  followups: Followup[];
  activity: { id: string; at: string; text: string; by: string | null }[];
  suggestedAssignee: string;
  defaultDue: string;
  /** v1.9: church games in the member app: counts and points only. */
  games?: { plays30: number; points30: number; total: number; favourite: string; hubs: string[]; last: string } | null;
}

/** The most recent date (today or before) that falls on the given weekday, in Lagos. */
function lastDay(weekday: number): string {
  const d = new Date(Date.now() + 3600_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - weekday + 7) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Attendance is recorded here, from a real check-in, and only here (or by the service QR). A promise on a call
 * never counts. Opting out takes the person off every call queue.
 */
function AttendancePanel({ d, reload }: { d: Detail; reload: () => Promise<void> }) {
  const p = d.person;
  const [kind, setKind] = useState<'sunday' | 'midweek'>('sunday');
  const [date, setDate] = useState(lastDay(0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  async function send(path: string, body: Record<string, unknown>, done: string) {
    setBusy(true);
    setError(undefined);
    setNote(undefined);
    try {
      const r = await api<{ duplicate?: boolean }>(`/api/admin/person/${encodeURIComponent(p.id)}/${path}`, { admin: true, body });
      setNote(r.duplicate ? 'Already recorded for that service.' : done);
      await reload();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="att-title">
      <h2 id="att-title">Attendance and contact</h2>
      <p className="muted small" style={{ marginTop: '0.35rem' }}>
        Record a service only when {p.firstName} was there. A promise on a call is not a visit.
      </p>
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
      <div className="row" style={{ marginTop: '0.875rem', alignItems: 'end' }}>
        <label className="field" style={{ minWidth: '9rem' }}>
          <span>Service</span>
          <select
            value={kind}
            onChange={e => {
              const k = e.target.value as 'sunday' | 'midweek';
              setKind(k);
              setDate(lastDay(k === 'sunday' ? 0 : 3));
            }}
          >
            <option value="sunday">Sunday 10am</option>
            <option value="midweek">Wednesday 6:30pm</option>
          </select>
        </label>
        <label className="field" style={{ minWidth: '10rem' }}>
          <span>Date</span>
          <input type="date" value={date} max={lastDay(new Date().getUTCDay())} onChange={e => setDate(e.target.value)} />
        </label>
        <button type="button" className="btn primary" disabled={busy} onClick={() => send('attendance', { serviceDate: date, kind }, 'Check-in recorded.')}>
          Record check-in
        </button>
      </div>
      {d.attendance && d.attendance.length > 0 && (
        <ul className="list" style={{ marginTop: '0.875rem' }}>
          {d.attendance.map(a => (
            <li key={a.id} className="spread small" style={{ padding: '0.4rem 0', borderTop: '1px solid var(--line)' }}>
              <span>
                {a.kind === 'sunday' ? 'Sunday' : 'Midweek'}, {a.serviceDate}
              </span>
              <span className="muted">{a.method === 'event_qr' ? 'service QR' : `desk, ${a.by ?? 'team'}`}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="spread" style={{ marginTop: '1rem', paddingTop: '0.875rem', borderTop: '1px solid var(--line)' }}>
        <span className="small">
          {p.optedOut ? <strong className="warn-text">Asked not to be contacted. Off every call queue.</strong> : 'Can be contacted.'}
        </span>
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => send('opt-out', { optOut: !p.optedOut }, p.optedOut ? 'Contact is back on.' : 'Taken off every call queue.')}
        >
          {p.optedOut ? 'Turn contact back on' : 'They asked not to be contacted'}
        </button>
      </div>
    </section>
  );
}

function SuggestionPanel({ d, reload, autoCheckin }: { d: Detail; reload: () => Promise<void>; autoCheckin: boolean }) {
  const p = d.person;
  const s = d.suggestion;
  const [groupId, setGroupId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'' | 'suggest' | 'approve' | 'reject'>('');
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (s?.status === 'proposed') {
      setGroupId(s.matches[0]?.groupId ?? '');
      setMessage(s.messageDraft);
    }
  }, [s?.id, s?.status]);

  const suggest = useCallback(
    async (kind: 'welcome' | 'checkin') => {
      setBusy('suggest');
      setError(undefined);
      try {
        await api(`/api/admin/person/${encodeURIComponent(p.id)}/suggest`, { admin: true, body: { kind } });
        await reload();
      } catch (e) {
        setError(deskError(e));
      } finally {
        setBusy('');
      }
    },
    [p.id, reload]
  );

  useEffect(() => {
    if (autoCheckin && !started.current && s?.status !== 'proposed') {
      started.current = true;
      void suggest('checkin');
    }
  }, [autoCheckin, s?.status, suggest]);

  async function decide(decision: 'approve' | 'reject') {
    if (!s) return;
    setBusy(decision);
    setError(undefined);
    try {
      await api(`/api/admin/suggestions/${s.id}/decision`, {
        admin: true,
        body: decision === 'approve' ? { decision, groupId: s.kind === 'welcome' ? groupId : undefined, message } : { decision },
      });
      await reload();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  const suggestedIds = new Set(s?.matches.map(m => m.groupId));
  const [logged, setLogged] = useState(false);

  async function logSent() {
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/touchpoints`, {
        admin: true,
        body: {
          channel: 'whatsapp',
          outcome: 'whatsapp_sent',
          summary: s?.kind === 'checkin' ? 'Sent the approved check-in message.' : 'Sent the approved welcome message.',
        },
      });
      setLogged(true);
      await reload();
    } catch (e) {
      if ((e as ApiError).queued) setLogged(true);
      else setError(deskError(e));
    }
  }

  return (
    <section className="panel raised" aria-labelledby="suggest-title">
      <h2 id="suggest-title">
        {s?.kind === 'checkin' ? 'Check-in message' : 'Group and welcome message'}
      </h2>
      {error && (
        <p className="notice error" role="alert" style={{ marginTop: '1rem' }}>
          <WarningCircle size={18} />
          {error}
        </p>
      )}

      {busy === 'suggest' ? (
        <div style={{ marginTop: '1rem' }}>
          <p className="muted" role="status">
            Reading what {p.firstName} wrote and checking the group list
          </p>
          <div className="skeleton" style={{ height: 110, marginTop: '0.75rem' }} />
        </div>
      ) : !s || s.status === 'rejected' ? (
        <div className="stack" style={{ marginTop: '1rem' }}>
          {s?.status === 'rejected' && <p className="muted">{s.decidedByName} rejected the last draft.</p>}
          <p className="muted">
            You get a suggestion with reasons and a draft to edit. Nothing is sent until you approve it and send it yourself.
          </p>
          <div className="row">
            {p.kind === 'visitor' || !p.groupName ? (
              <button type="button" className="btn primary" onClick={() => suggest('welcome')}>
                Suggest a group
              </button>
            ) : null}
            {(p.quiet || p.kind === 'member') && (
              <button type="button" className="btn" onClick={() => suggest('checkin')}>
                <ChatCircleText size={18} />
                Draft a check-in
              </button>
            )}
          </div>
        </div>
      ) : s.status === 'proposed' ? (
        <form
          className="form-grid"
          style={{ marginTop: '1rem' }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void decide('approve');
          }}
        >
          <p className="muted small">
            {s.source === 'ai'
              ? 'Drafted by AI from what they told us, then checked against the group list. Check it before approving.'
              : 'Drafted from matching rules and standard wording. No AI was used.'}
          </p>
          {s.warnings.length > 0 && (
            <div className="notice warn" role="note">
              <WarningCircle size={18} />
              <ul style={{ margin: 0, paddingLeft: '1rem' }}>
                {s.warnings.map(w => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {s.volunteerNote && <p className="notice info">Tip: {s.volunteerNote}</p>}

          {s.kind === 'welcome' && (
            <fieldset className="form-grid" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: '0.6rem' }}>
                Suggested group
              </legend>
              {s.matches.map((m, i) => {
                const g = GROUPS.find(x => x.id === m.groupId);
                return (
                  <label key={m.groupId} className="match">
                    <input type="radio" name="group" checked={groupId === m.groupId} onChange={() => setGroupId(m.groupId)} />
                    <span>
                      <strong>
                        {i === 0 ? 'Best fit: ' : 'Also good: '}
                        {g?.name ?? m.groupId}
                      </strong>
                      {g && <span className="muted small"> {g.meets}</span>}
                      <ul>
                        {m.reasons.map(r => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </span>
                  </label>
                );
              })}
              <label className="field">
                <span className="small">Or choose another group</span>
                <select value={suggestedIds.has(groupId) ? '' : groupId} onChange={e => e.target.value && setGroupId(e.target.value)}>
                  <option value="">Choose</option>
                  {GROUPS.filter(g => !suggestedIds.has(g.id)).map(g => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
          )}

          <label className="field">
            <span>Message to {p.firstName}</span>
            <textarea rows={6} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} />
            {s.kind === 'welcome' && groupId && !message.toLowerCase().includes(groupName(groupId).toLowerCase()) && (
              <span className="error-text">This message does not name {groupName(groupId)}. Edit it if that is the group you chose.</span>
            )}
          </label>
          <div className="row">
            <button type="submit" className="btn primary" disabled={busy !== ''}>
              <CheckCircle size={18} />
              {busy === 'approve' ? 'Approving' : 'Approve message'}
            </button>
            <button type="button" className="btn" onClick={() => decide('reject')} disabled={busy !== ''}>
              Reject
            </button>
            <button type="button" className="btn quiet" onClick={() => suggest(s.kind)} disabled={busy !== ''}>
              Try again
            </button>
          </div>
        </form>
      ) : (
        <div className="stack" style={{ marginTop: '1rem' }}>
          <p className="notice good">
            <ShieldCheck size={18} />
            Approved by {s.decidedByName}
            {s.finalGroupId ? `, suggesting ${groupName(s.finalGroupId)}` : ''}
          </p>
          <p className="message">{s.finalMessage}</p>
          <div className="row">
            {d.whatsappUrl ? (
              <a className="btn primary" href={d.whatsappUrl} target="_blank" rel="noreferrer">
                <WhatsappLogo size={18} />
                Send on WhatsApp
              </a>
            ) : (
              <p className="muted small">
                {p.consentContact ? 'There is no phone number on file.' : `${p.firstName} did not agree to be contacted.`} Share
                it in person instead.
              </p>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => navigator.clipboard.writeText(s.finalMessage ?? '').then(() => setCopied(true))}
            >
              <Copy size={18} />
              {copied ? 'Copied' : 'Copy message'}
            </button>
            <button type="button" className="btn quiet" onClick={logSent} disabled={logged}>
              {logged ? 'Logged as a touchpoint' : 'Sent it? Log the touchpoint'}
            </button>
            {(p.quiet || p.kind === 'member') && (
              <button type="button" className="btn quiet" onClick={() => suggest('checkin')}>
                Draft a check-in
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function FollowupPanel({ d, reload }: { d: Detail; reload: () => Promise<void> }) {
  const p = d.person;
  const care = p.careFlag || Boolean(d.suggestion?.sensitive);
  const [assignee, setAssignee] = useState(d.suggestedAssignee);
  const [kind, setKind] = useState<Followup['kind']>(care ? 'pastoral' : p.stage === 'welcomed' ? 'coffee' : 'whatsapp');
  const [dueAt, setDueAt] = useState(d.defaultDue);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [closing, setClosing] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'reached' | 'no_answer' | 'not_needed'>('reached');
  const [nextStage, setNextStage] = useState<Stage | ''>('');
  const open = d.followups.filter(f => f.status === 'open');
  const done = d.followups.filter(f => f.status === 'done');
  const today = lagosToday();
  const suggested = VOLUNTEERS.find(v => v.id === d.suggestedAssignee);

  async function assign(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api('/api/admin/followups', { admin: true, body: { personId: p.id, assignee, kind, dueAt, note } });
      setNote('');
      await reload();
    } catch (err) {
      setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  async function close(id: string) {
    setBusy(true);
    setError(undefined);
    try {
      await api(`/api/admin/followups/${id}/done`, {
        admin: true,
        body: { outcome, ...(nextStage ? { stage: nextStage } : {}) },
      });
      setClosing(null);
      setNextStage('');
      await reload();
    } catch (err) {
      setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="fu-title">
      <h2 id="fu-title">Follow-up</h2>
      {error && (
        <p className="notice error" role="alert" style={{ marginTop: '1rem' }}>
          {error}
        </p>
      )}
      {care && (
        <p className="notice warn" style={{ marginTop: '1rem' }}>
          <HandHeart size={18} />
          Their words suggest a personal conversation with a pastor. Keep details off messages and out of notes.
        </p>
      )}

      {open.map(f => {
        const due = dueLabel(f.dueAt, today);
        return (
          <div className="fu" key={f.id}>
            <div className="spread">
              <div>
                <strong>{kindLabel(f.kind)}</strong> with {f.assigneeName}{' '}
                <span className={due.late ? 'pill danger' : 'pill'}>{due.text}</span>
                {f.note && <p className="muted small">{f.note}</p>}
              </div>
              {closing !== f.id && (
                <button type="button" className="btn" onClick={() => setClosing(f.id)}>
                  Mark as done
                </button>
              )}
            </div>
            {closing === f.id && (
              <div className="form-grid">
                <div className="chips" role="radiogroup" aria-label="How did it go?">
                  {(
                    [
                      ['reached', 'Reached them'],
                      ['no_answer', 'No answer'],
                      ['not_needed', 'Not needed'],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" role="radio" className="chip" aria-checked={outcome === id} onClick={() => setOutcome(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                <label className="field">
                  <span className="small">Move them on? (optional)</span>
                  <select value={nextStage} onChange={e => setNextStage(e.target.value as Stage | '')}>
                    <option value="">Keep at {STAGES.find(s => s.id === p.stage)?.label}</option>
                    {STAGES.filter(s => s.id !== p.stage).map(s => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <button type="button" className="btn primary" disabled={busy} onClick={() => close(f.id)}>
                    Save
                  </button>
                  <button type="button" className="btn quiet" onClick={() => setClosing(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <form className="form-grid fu" onSubmit={assign}>
        <h3>Assign a follow-up</h3>
        <div className="chips" role="radiogroup" aria-label="What kind">
          {FOLLOWUP_KINDS.map(k => (
            <button
              key={k.id}
              type="button"
              role="radio"
              className="chip"
              aria-checked={kind === k.id}
              onClick={() => {
                setKind(k.id);
                if (k.id === 'pastoral') setAssignee((VOLUNTEERS.find(v => v.pastoral && !v.left) ?? VOLUNTEERS.find(v => v.pastoral)!).id);
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
        <div className="pair">
          <label className="field">
            <span>Who</span>
            <select value={assignee} onChange={e => setAssignee(e.target.value)}>
              {VOLUNTEERS.filter(v => !v.left && (kind === 'pastoral' ? v.pastoral : true)).map(v => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.id === d.suggestedAssignee ? ' (suggested)' : ''}
                </option>
              ))}
            </select>
            {suggested && (
              <span className="hint">
                Suggested: {suggested.name.replace('Pastor ', '')},{' '}
                {suggested.pastoral ? 'on pastoral care' : suggested.area === p.area ? `also in ${p.area}` : 'lightest load this week'}.
              </span>
            )}
          </label>
          <label className="field">
            <span>By</span>
            <input type="date" value={dueAt} min={today} onChange={e => setDueAt(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Note for the team (optional)</span>
          <DictateArea rows={2} maxLength={300} value={note} onChange={setNote} placeholder="Prefers a call after 6pm" />
          <span className="hint">Seen only by the welcome team. Never sent to AI or the CRM.</span>
        </label>
        <div>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving' : 'Assign follow-up'}
          </button>
        </div>
      </form>

      {done.length > 0 && (
        <p className="muted small" style={{ marginTop: '0.5rem' }}>
          {done.length} earlier follow-up{done.length === 1 ? '' : 's'} done. See the timeline below.
        </p>
      )}
    </section>
  );
}

export function PersonPage() {
  const params = currentRoute().params;
  const id = params.get('id') ?? '';
  const [isPinned, setPinned] = useState(() => pins.has(params.get('id') ?? ''));
  const autoCheckin = params.get('do') === 'checkin';
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string>();
  const [stageBusy, setStageBusy] = useState(false);
  const [askGroup, setAskGroup] = useState(false);
  const [groupChoice, setGroupChoice] = useState('');

  const reload = useCallback(async () => {
    try {
      const detail = await api<Detail>(`/api/admin/person/${encodeURIComponent(id)}`, { admin: true });
      setD(detail);
      setError(undefined);
    } catch (e) {
      setError(deskError(e));
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function moveTo(stage: Stage, groupId?: string) {
    if (!d) return;
    if (stage === 'integrated' && !groupId) {
      setGroupChoice(d.suggestion?.finalGroupId ?? d.person.groupId ?? '');
      setAskGroup(true);
      return;
    }
    setStageBusy(true);
    try {
      await api(`/api/admin/person/${encodeURIComponent(d.person.id)}/stage`, {
        admin: true,
        body: { stage, ...(groupId ? { groupId } : {}) },
      });
      setAskGroup(false);
      await reload();
    } catch (e) {
      setError(deskError(e));
    } finally {
      setStageBusy(false);
    }
  }

  if (error && !d)
    return (
      <>
        <a className="back" href="#/people">
          <ArrowLeft size={18} /> People
        </a>
        <p className="notice error" role="alert">
          {error}
        </p>
      </>
    );
  if (!d) return <Skeleton lines={7} />;

  const p = d.person;
  const stageIndex = STAGES.findIndex(s => s.id === p.stage);

  return (
    <>
      <a className="back" href="#/people">
        <ArrowLeft size={18} /> People
      </a>
      {error && (
        <p className="notice error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}

      <header className="person-head">
        <Avatar first={p.firstName} last={p.lastName} size="lg" />
        <div>
          <div className="row" style={{ gap: '0.75rem' }}>
            <h1>{fullName(p)}</h1>
            <button
              type="button"
              className="btn quiet small"
              aria-pressed={isPinned}
              onClick={() => setPinned(pins.toggle(p.id))}
              title="Pinned people stay at the top of your People list, on this device"
            >
              <PushPin size={16} weight={isPinned ? 'fill' : 'regular'} />
              {isPinned ? 'Pinned' : 'Pin'}
            </button>
          </div>
          <p className="meta">
            {[p.area, p.lifeStage].filter(Boolean).join(', ') || 'No area or stage of life given'}
            {p.simulated && (
              <>
                {' '}
                <span className="pill">{p.kind === 'member' ? 'Simulated member' : 'Sample visitor'}</span>
              </>
            )}
          </p>
        </div>
      </header>

      {p.possibleMatch && (
        <p className="notice warn" role="status" style={{ marginBottom: '1rem' }}>
          This record shares a phone number or email with{' '}
          <a href={`#/person?id=${encodeURIComponent(p.possibleMatch.id)}`}>{p.possibleMatch.name}</a> under a different first name. It was not merged.
          Check both, then merge on the <a href="#/records">Records</a> page if they are one person.
        </p>
      )}

      <div className="journey" role="group" aria-label="Where they are in the first 30 days">
        {STAGES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            className={i < stageIndex ? 'done' : i === stageIndex ? 'current' : undefined}
            aria-current={i === stageIndex ? 'step' : undefined}
            disabled={stageBusy}
            title={s.hint}
            onClick={() => i !== stageIndex && moveTo(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {askGroup && (
        <div className="panel" style={{ marginBottom: '1.5rem' }}>
          <div className="row">
            <label className="field" style={{ flex: 1, minWidth: '14rem' }}>
              <span>Which group did {p.firstName} join?</span>
              <select value={groupChoice} onChange={e => setGroupChoice(e.target.value)}>
                <option value="">Choose</option>
                {GROUPS.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn primary" disabled={!groupChoice || stageBusy} onClick={() => moveTo('integrated', groupChoice)}>
              Save
            </button>
            <button type="button" className="btn quiet" onClick={() => setAskGroup(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="person-grid">
        <div className="stack" style={{ '--gap': '1.25rem' } as CSSProperties}>
          <section className="panel" aria-labelledby="about-title">
            <h2 id="about-title">About</h2>
            <dl className="facts">
              <dt>Stage</dt>
              <dd>
                <StagePill stage={p.stage} />
              </dd>
              <dt>Group</dt>
              <dd>{p.groupName || 'None yet'}</dd>
              {p.phone && (
                <>
                  <dt>Phone</dt>
                  <dd className="num">{showPhone(p.phone)}</dd>
                </>
              )}
              {p.email && (
                <>
                  <dt>Email</dt>
                  <dd style={{ overflowWrap: 'anywhere' }}>{p.email}</dd>
                </>
              )}
              <dt>May contact</dt>
              <dd>{p.consentContact ? 'Yes' : 'No'}</dd>
              <dt>First seen</dt>
              <dd>{ago(p.createdAt)}</dd>
              {p.gender && (
                <>
                  <dt>Gender</dt>
                  <dd>{p.gender}</dd>
                </>
              )}
              {p.maritalStatus && (
                <>
                  <dt>Marital status</dt>
                  <dd>{p.maritalStatus}</dd>
                </>
              )}
              {p.profession && (
                <>
                  <dt>Work</dt>
                  <dd>{p.profession}</dd>
                </>
              )}
              {p.birthday && (
                <>
                  <dt>Birthday</dt>
                  <dd>{new Date(`2026-${p.birthday.slice(3)}-${p.birthday.slice(0, 2)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</dd>
                </>
              )}
              {p.visiting && (
                <>
                  <dt>Here</dt>
                  <dd>{p.visiting}</dd>
                </>
              )}
              {p.heardFrom && (
                <>
                  <dt>Heard about TWB</dt>
                  <dd>{p.heardFrom}</dd>
                </>
              )}
              {p.kind === 'visitor' && (
                <>
                  <dt>Membership</dt>
                  <dd>{p.memberSince ? `Member since ${p.memberSince}` : p.wantsMembership ? 'Would like to become a member' : 'Not yet'}</dd>
                  <dt>Registered</dt>
                  <dd>{p.source === 'import' ? 'Imported from the team\'s own list' : p.captureMode === 'lounge_assisted' ? `In the lounge, by ${p.capturedByName ?? 'Red Carpet'}` : 'Own phone, QR code'}</dd>
                </>
              )}
              {d.games && (
                <>
                  <dt>Church games</dt>
                  <dd>
                    {d.games.plays30} played in the last 30 days ({d.games.points30} points), {d.games.total} in all. Favourite: {d.games.favourite}.
                    {d.games.hubs.length > 0 && ` Plays for ${d.games.hubs.join(', ')}.`} Last played {d.games.last}.
                  </dd>
                </>
              )}
            </dl>
            {p.interests.length > 0 && (
              <>
                <h3 style={{ marginTop: '1.5rem' }}>Ticked on the card</h3>
                <div className="chips" style={{ marginTop: '0.5rem' }}>
                  {p.interests.map(i => (
                    <span key={i} className="pill accent">
                      {groupName(i)}
                    </span>
                  ))}
                </div>
              </>
            )}
            {p.hopingToFind && (
              <>
                <h3 style={{ marginTop: '1.5rem' }}>In their own words</h3>
                <p className="words">{p.hopingToFind}</p>
              </>
            )}
            {p.attended && d.pattern && (
              <>
                <h3 style={{ marginTop: '1.5rem' }}>Last 12 Sundays</h3>
                <div className="sundays" aria-label={`Came ${p.visits} of the last 12 Sundays`}>
                  {p.attended.map((a, i) => (
                    <span key={i} className={a ? 'yes' : undefined} />
                  ))}
                </div>
                <p className={d.pattern.quiet ? 'notice warn small' : 'muted small'} style={{ marginTop: '0.75rem' }}>
                  {d.pattern.reason}
                </p>
              </>
            )}
            {p.kind === 'visitor' && !p.simulated && p.crmStatus && (
              <p className="muted small" style={{ marginTop: '1rem' }}>
                CRM:{' '}
                {{ pending: 'saved in the church CRM', synced: 'saved in the church CRM', failed: 'saved in the church CRM', skipped: 'saved in the church CRM' }[
                  p.crmStatus
                ]}
              </p>
            )}
          </section>
          <PersonGroups d={d} reload={reload} />
        </div>

        <div className="stack" style={{ '--gap': '1.25rem' } as CSSProperties}>
          <SuggestionPanel d={d} reload={reload} autoCheckin={autoCheckin} />
          {(p.prayerRequest || p.pastoralNote || p.feedback) && (
            <section className="panel private" aria-labelledby="private-title">
              <h2 id="private-title">For the pastoral team</h2>
              <p className="muted small" style={{ marginTop: '0.35rem' }}>
                Private. Never sent to AI, the CRM, a notification or the leadership sheet.
              </p>
              <dl className="facts" style={{ marginTop: '1rem' }}>
                {p.prayerRequest && (
                  <>
                    <dt>Prayer request</dt>
                    <dd style={{ fontWeight: 400 }}>{p.prayerRequest}</dd>
                  </>
                )}
                {p.pastoralNote && (
                  <>
                    <dt>Lounge note</dt>
                    <dd style={{ fontWeight: 400 }}>{p.pastoralNote}</dd>
                  </>
                )}
                {p.feedback && (
                  <>
                    <dt>Feedback</dt>
                    <dd style={{ fontWeight: 400 }}>{p.feedback}</dd>
                  </>
                )}
              </dl>
            </section>
          )}
          {p.pastoralHidden && (
            <p className="notice info small">There is a private note for the pastoral team. Only the lead and the pastor can read it.</p>
          )}
          <AttendancePanel d={d} reload={reload} />
          <PersonRecords person={p} reload={reload} />
          <TouchPanel
            person={p}
            touchpoints={d.touchpoints}
            openWindow={d.openWindow}
            startWith={(params.get('cycle') as CycleWindow | null) || null}
            reload={reload}
          />
          <FollowupPanel key={d.followups.length} d={d} reload={reload} />
          <section className="panel" aria-labelledby="tl-title">
            <h2 id="tl-title">Timeline</h2>
            {d.activity.length ? (
              <ol className="timeline">
                {d.activity.map(a => (
                  <li key={a.id}>
                    <div>
                      <p>{a.text}</p>
                      <p className="when">
                        {ago(a.at)}
                        {a.by ? `, ${a.by}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">
                {p.kind === 'member' ? 'Nothing recorded yet for this simulated member.' : 'Nothing recorded yet.'}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
