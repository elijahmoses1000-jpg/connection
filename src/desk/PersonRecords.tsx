import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { download } from './Records';
import { deskError } from './Shell';

interface P {
  id: string;
  kind: 'visitor' | 'member';
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  area: string | null;
}

interface Child {
  id: string;
  firstName: string;
  ageBand: string;
  careNote: string | null;
  hasNote: boolean;
  consentBy: string;
  consentAt: string;
}

/** Correct a visitor's details. The log records which fields changed, never the values. */
function EditPanel({ p, reload }: { p: P; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/edit`, {
        admin: true,
        body: Object.fromEntries(['firstName', 'lastName', 'phone', 'email', 'area'].map(k => [k, String(f.get(k) ?? '')])),
      });
      setOpen(false);
      await reload();
    } catch (err) {
      setError(deskError(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        Edit details
      </button>
    );
  }
  return (
    <form className="form-grid" onSubmit={submit} noValidate style={{ marginTop: '0.5rem' }}>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="pair">
        <label className="field">
          <span>First name</span>
          <input type="text" name="firstName" defaultValue={p.firstName} required />
        </label>
        <label className="field">
          <span>Last name</span>
          <input type="text" name="lastName" defaultValue={p.lastName ?? ''} />
        </label>
        <label className="field">
          <span>Phone or WhatsApp</span>
          <input type="tel" name="phone" defaultValue={p.phone ?? ''} />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" name="email" defaultValue={p.email ?? ''} />
        </label>
        <label className="field">
          <span>Area</span>
          <input type="text" name="area" defaultValue={p.area ?? ''} />
        </label>
      </div>
      <div className="row">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving' : 'Save changes'}
        </button>
        <button type="button" className="btn quiet" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Children, recorded only with the guardian's consent. Care notes are for the lead and the pastor. */
function ChildrenPanel({ p }: { p: P }) {
  const [kids, setKids] = useState<Child[] | null>(null);
  const [notesVisible, setNotesVisible] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<{ children: Child[]; notesVisible: boolean }>(`/api/admin/person/${encodeURIComponent(p.id)}/children`, { admin: true, body });
      setKids(r.children);
      setNotesVisible(r.notesVisible);
      return true;
    } catch (e) {
      setError(deskError(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void call({ action: 'list' });
  }, [p.id]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await call({
      action: 'add',
      firstName: String(f.get('childName') ?? ''),
      ageBand: String(f.get('ageBand') ?? ''),
      careNote: String(f.get('careNote') ?? ''),
      guardianConsent: f.get('consent') === 'on',
    });
    if (ok) setAdding(false);
  }

  return (
    <section className="panel" aria-labelledby="kids-title">
      <div className="spread">
        <h2 id="kids-title">Children</h2>
        {!adding && (
          <button type="button" className="btn small" onClick={() => setAdding(true)}>
            Add a child
          </button>
        )}
      </div>
      <p className="muted small" style={{ marginTop: '0.35rem' }}>
        Only with {p.firstName}'s consent as parent or guardian. First name and age group only; care notes are seen by
        the lead and the pastor, never by AI, the CRM or the leadership sheet.
      </p>
      {error && (
        <p className="notice error" role="alert" style={{ marginTop: '0.75rem' }}>
          {error}
        </p>
      )}
      {kids && kids.length > 0 && (
        <ul className="list" style={{ marginTop: '0.75rem' }}>
          {kids.map(k => (
            <li key={k.id} className="spread small" style={{ padding: '0.5rem 0', borderTop: '1px solid var(--line)' }}>
              <span>
                <strong>{k.firstName}</strong>, {k.ageBand}
                {notesVisible && k.careNote ? <span className="muted"> ({k.careNote})</span> : k.hasNote ? <span className="muted"> (care note: lead and pastor only)</span> : null}
              </span>
              {notesVisible && (
                <button type="button" className="btn quiet small" disabled={busy} onClick={() => window.confirm(`Remove ${k.firstName}'s record?`) && void call({ action: 'remove', childId: k.id })}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <form className="form-grid" onSubmit={add} noValidate style={{ marginTop: '0.875rem' }}>
          <div className="pair">
            <label className="field">
              <span>Child's first name</span>
              <input type="text" name="childName" required maxLength={40} />
            </label>
            <label className="field">
              <span>Age group</span>
              <select name="ageBand" defaultValue="3-5">
                {['0-2', '3-5', '6-9', '10-12', '13-17'].map(a => (
                  <option key={a} value={a}>
                    {a} years
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Care note (allergies, medical, who may collect)</span>
            <input type="text" name="careNote" maxLength={300} />
          </label>
          <label className="check">
            <input type="checkbox" name="consent" />
            <span>{p.firstName} agrees, as parent or guardian, that we keep this record.</span>
          </label>
          <div className="row">
            <button type="submit" className="btn primary" disabled={busy}>
              Save child
            </button>
            <button type="button" className="btn quiet" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** The person's data rights: a copy of everything, and permanent deletion. Lead and pastor only. */
function RightsPanel({ p }: { p: P }) {
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  async function exportData() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<Record<string, unknown>>(`/api/admin/person/${encodeURIComponent(p.id)}/export`, { admin: true });
      download(`${p.firstName.toLowerCase()}-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r, null, 2), 'application/json');
      setNote(`Downloaded. Send it to ${p.firstName} privately.`);
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(undefined);
    try {
      await api(`/api/admin/person/${encodeURIComponent(p.id)}/delete`, { admin: true, body: { confirm } });
      window.location.hash = '#/people';
    } catch (e) {
      setError(deskError(e));
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="rights-title">
      <h2 id="rights-title">Their data</h2>
      <p className="muted small" style={{ marginTop: '0.35rem' }}>
        When {p.firstName} asks: a copy of everything we hold, or deleting it for good. Lead and pastor only.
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
      <div className="row" style={{ marginTop: '0.875rem' }}>
        <button type="button" className="btn small" disabled={busy} onClick={exportData}>
          Download their data
        </button>
      </div>
      <div className="row" style={{ marginTop: '0.875rem', alignItems: 'end' }}>
        <label className="field" style={{ flex: 1, minWidth: '12rem' }}>
          <span>To delete for good, type {p.firstName}</span>
          <input type="text" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="off" />
        </label>
        <button type="button" className="btn danger" disabled={busy || confirm.trim().toLowerCase() !== p.firstName.trim().toLowerCase()} onClick={remove}>
          Delete permanently
        </button>
      </div>
    </section>
  );
}

/** Record panels for a real visitor. Sample members are fixed, so they get none. */
export function PersonRecords({ person, reload }: { person: P; reload: () => Promise<void> }) {
  if (person.kind !== 'visitor') return null;
  return (
    <>
      <section className="panel" aria-labelledby="details-title">
        <div className="spread">
          <h2 id="details-title">Details</h2>
        </div>
        <p className="muted small" style={{ marginTop: '0.35rem' }}>
          Correct a name, number or area. The timeline notes what changed, not the old values.
        </p>
        <div style={{ marginTop: '0.75rem' }}>
          <EditPanel p={person} reload={reload} />
        </div>
      </section>
      <ChildrenPanel p={person} />
      <RightsPanel p={person} />
    </>
  );
}
