import { useEffect, useState } from 'react';
import { ApiError, adminToken, api, currentRoute } from '../api';

interface Group {
  id: string;
  name: string;
  kind: string;
  area: string | null;
  meets: string;
  description: string;
}

interface Suggestion {
  id: string;
  source: 'ai' | 'rules';
  model: string | null;
  matches: { groupId: string; reasons: string[] }[];
  messageDraft: string;
  volunteerNote: string | null;
  sensitive: boolean;
  warnings: string[];
  status: 'proposed' | 'approved' | 'rejected';
  finalGroupId: string | null;
  finalMessage: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
}

interface Detail {
  visitor: {
    id: string;
    firstName: string;
    lastName: string | null;
    phone: string | null;
    email: string | null;
    area: string | null;
    lifeStage: string | null;
    hopingToFind: string | null;
    consentContact: boolean;
  };
  suggestion: Suggestion | null;
  whatsappUrl: string | null;
}

const NAME_KEY = 'connection.volunteerName';

/** A volunteer reviews the suggested group and welcome draft, edits it, and approves or rejects it. */
export function ReviewPage() {
  const visitorId = currentRoute().params.get('v') ?? '';
  const [detail, setDetail] = useState<Detail | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState('');
  const [message, setMessage] = useState('');
  const [volunteer, setVolunteer] = useState(
    localStorage.getItem(NAME_KEY) ?? ''
  );
  const [busy, setBusy] = useState<'' | 'suggest' | 'approve' | 'reject'>('');
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);

  const fail = (e: unknown) => {
    const err = e as ApiError;
    if (err.status === 401) adminToken.clear();
    setError(err.message);
  };

  function show(d: Detail) {
    setDetail(d);
    if (d.suggestion?.status === 'proposed') {
      setGroupId(d.suggestion.matches[0].groupId);
      setMessage(d.suggestion.messageDraft);
    }
  }

  useEffect(() => {
    api<Detail>(`/api/admin/visitor/${encodeURIComponent(visitorId)}`, {
      admin: true,
    })
      .then(show)
      .catch(fail);
    api<{ groups: Group[] }>('/api/admin/groups', { admin: true })
      .then(r => setGroups(r.groups))
      .catch(fail);
  }, [visitorId]);

  async function suggest() {
    setBusy('suggest');
    setError(undefined);
    try {
      await api(`/api/admin/visitor/${encodeURIComponent(visitorId)}/suggest`, {
        admin: true,
      });
      show(
        await api<Detail>(
          `/api/admin/visitor/${encodeURIComponent(visitorId)}`,
          { admin: true }
        )
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }

  async function decide(decision: 'approve' | 'reject') {
    if (!detail?.suggestion) return;
    setBusy(decision);
    setError(undefined);
    localStorage.setItem(NAME_KEY, volunteer.trim());
    try {
      await api(`/api/admin/suggestions/${detail.suggestion.id}/decision`, {
        admin: true,
        body:
          decision === 'approve'
            ? { decision, volunteer, groupId, message }
            : { decision, volunteer },
      });
      show(
        await api<Detail>(
          `/api/admin/visitor/${encodeURIComponent(visitorId)}`,
          { admin: true }
        )
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }

  if (!detail)
    return error ? (
      <p className="notice error" role="alert">
        {error}
      </p>
    ) : (
      <p role="status">Loading…</p>
    );

  const { visitor: v, suggestion: s } = detail;
  const groupName = (id: string | null) =>
    groups.find(g => g.id === id)?.name ?? id ?? '';
  const suggestedIds = new Set(s?.matches.map(m => m.groupId));

  return (
    <>
      <a className="back" href="#/admin">
        Back to visitors
      </a>
      <div className="review-grid">
        <section className="profile" aria-labelledby="visitor-title">
          <h1 id="visitor-title">
            {v.firstName} {v.lastName}
          </h1>
          <dl className="facts">
            <dt>Lives in</dt>
            <dd>{v.area ?? 'Not given'}</dd>
            <dt>Stage of life</dt>
            <dd>{v.lifeStage ?? 'Not given'}</dd>
            <dt>May contact</dt>
            <dd>{v.consentContact ? 'Yes, this week' : 'No'}</dd>
          </dl>
          <h2>In their own words</h2>
          <p className="their-words">
            {v.hopingToFind || (
              <span className="muted">They left this blank.</span>
            )}
          </p>
        </section>

        <div className="decision">
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}

          {(!s || s.status === 'rejected') && (
            <section aria-labelledby="suggest-title">
              <h2 id="suggest-title">Find a group for {v.firstName}</h2>
              {s?.status === 'rejected' && (
                <p className="source">
                  {s.decidedBy} rejected the last suggestion.
                </p>
              )}
              <p>
                You get a suggested group with the reasons for it, and a first
                message to edit. Nothing is sent until you approve it and send
                it yourself.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="primary"
                  onClick={suggest}
                  disabled={busy !== ''}
                >
                  {busy === 'suggest' ? 'Finding a group…' : 'Suggest a group'}
                </button>
              </div>
            </section>
          )}

          {s?.status === 'proposed' && (
            <section aria-labelledby="proposal-title">
              <h2 id="proposal-title">Check the suggestion</h2>
              <p className="source">
                {s.source === 'ai'
                  ? 'Suggested by AI from what they wrote, then checked against the church’s group list.'
                  : 'Suggested by simple matching rules. No AI was used.'}
              </p>

              {s.warnings.length > 0 && (
                <div
                  className="checks"
                  role="note"
                  aria-labelledby="checks-title"
                >
                  <h3 id="checks-title">Before you approve</h3>
                  <ul>
                    {s.warnings.map(w => (
                      <li
                        key={w}
                        className={
                          w.startsWith('Sensitive') ? 'sensitive' : undefined
                        }
                      >
                        {w}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {s.volunteerNote && <p>Tip: {s.volunteerNote}</p>}

              <fieldset className="matches">
                <legend>Group</legend>
                {s.matches.map((m, i) => {
                  const g = groups.find(x => x.id === m.groupId);
                  return (
                    <label key={m.groupId} className="match">
                      <input
                        type="radio"
                        name="group"
                        checked={groupId === m.groupId}
                        onChange={() => setGroupId(m.groupId)}
                      />
                      <span>
                        <strong>
                          {i === 0 ? 'Best fit: ' : 'Also good: '}
                          {g?.name ?? m.groupId}
                        </strong>
                        {g && <span className="meets">{g.meets}</span>}
                        <ul>
                          {m.reasons.map(r => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </span>
                    </label>
                  );
                })}
                <label className="other-group">
                  Or choose another group
                  <select
                    value={suggestedIds.has(groupId) ? '' : groupId}
                    onChange={e => e.target.value && setGroupId(e.target.value)}
                  >
                    <option value="">Choose…</option>
                    {groups
                      .filter(g => !suggestedIds.has(g.id))
                      .map(g => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </label>
              </fieldset>

              <form onSubmit={e => (e.preventDefault(), decide('approve'))}>
                <label>
                  Message to {v.firstName}
                  <textarea
                    rows={6}
                    maxLength={1000}
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                  />
                  {!message
                    .toLowerCase()
                    .includes(groupName(groupId).toLowerCase()) && (
                    <span className="field-error">
                      This message does not name {groupName(groupId)}. Edit it
                      if that is the group you chose.
                    </span>
                  )}
                </label>
                <label>
                  Your name
                  <input
                    name="volunteer"
                    value={volunteer}
                    onChange={e => setVolunteer(e.target.value)}
                    autoComplete="name"
                    placeholder="So the team knows who approved it…"
                  />
                </label>
                <div className="actions">
                  <button
                    type="submit"
                    className="primary"
                    disabled={busy !== ''}
                  >
                    {busy === 'approve' ? 'Approving…' : 'Approve message'}
                  </button>
                  <button
                    type="button"
                    onClick={() => decide('reject')}
                    disabled={busy !== ''}
                  >
                    {busy === 'reject' ? 'Rejecting…' : 'Reject'}
                  </button>
                  <button
                    type="button"
                    className="text"
                    onClick={suggest}
                    disabled={busy !== ''}
                  >
                    {busy === 'suggest'
                      ? 'Finding…'
                      : 'Suggest a different group'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {s?.status === 'approved' && (
            <section aria-labelledby="approved-title">
              <h2 id="approved-title">Approved by {s.decidedBy}</h2>
              <p>
                Group: <strong>{groupName(s.finalGroupId)}</strong>
              </p>
              <p className="final-message">{s.finalMessage}</p>
              <div className="actions">
                {detail.whatsappUrl ? (
                  <a
                    className="button primary"
                    href={detail.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open WhatsApp to send
                  </a>
                ) : (
                  <p className="hint">
                    {v.consentContact
                      ? 'There is no phone number on file.'
                      : `${v.firstName} did not agree to be contacted.`}{' '}
                    Share this in person instead.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(s.finalMessage ?? '')
                      .then(() => setCopied(true))
                  }
                >
                  {copied ? 'Copied' : 'Copy message'}
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
