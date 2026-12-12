import { ChartBar, FileDoc, FilePdf, FilePpt, Sparkle } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from '../ui';
import { exportDocx, exportPdf, exportPptx, type ReportContent } from './reportExport';
import { deskError } from './Shell';

interface Analytics {
  today: string;
  simulatedMembers: number;
  totals: Record<string, number>;
  firstTimersByWeek: { week: string; count: number }[];
  stages: { id: string; label: string; visitors: number; members: number }[];
  heardFrom: Record<string, number>;
  areas: Record<string, number>;
  visiting: Record<string, number>;
  hubs: { id: string; name: string; official: boolean; members: number; posts: number; carex: number }[];
  teamLoad: { id: string; name: string; open: number }[];
}

interface Draft {
  headline: string;
  summary: string;
  wins: string[];
  risks: string[];
  actions: string[];
  source: 'ai' | 'rules';
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : 'n/a');
const sorted = (o: Record<string, number>, n = 8): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);

/** Single-series bar chart: one hue, thin bars, rounded data end, hover value, and a table view. */
function Bars({ title, rows, horizontal = false, caption }: { title: string; rows: [string, number][]; horizontal?: boolean; caption?: string }) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  const id = title.replace(/\W+/g, '-').toLowerCase();
  return (
    <figure className="chart panel" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`}>
        <h3>{title}</h3>
        {caption && <p className="small muted">{caption}</p>}
      </figcaption>
      {rows.length === 0 ? (
        <p className="muted small">No data yet.</p>
      ) : horizontal ? (
        <ul className="hbars">
          {rows.map(([label, v]) => (
            <li key={label} title={`${label}: ${v}`}>
              <span className="hb-label">{label}</span>
              <span className="hb-track">
                <span className="hb-bar" style={{ width: `${(100 * v) / max}%` }} />
              </span>
              <span className="hb-value">{v}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="vbars" role="img" aria-label={`${title}: ${rows.map(([l, v]) => `${l} ${v}`).join(', ')}`}>
          {rows.map(([label, v]) => (
            <div key={label} className="vb" title={`${label}: ${v}`}>
              <span className="vb-value">{v || ''}</span>
              <span className="vb-bar" style={{ height: `${Math.max(v ? 4 : 0, (100 * v) / max)}%` }} />
              <span className="vb-label">{label}</span>
            </div>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <details>
          <summary className="small">Show as a table</summary>
          <table className="data">
            <tbody>
              {rows.map(([l, v]) => (
                <tr key={l}>
                  <th scope="row">{l}</th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}

export function LeadersPage() {
  const [a, setA] = useState<Analytics | null>(null);
  const [error, setError] = useState<string>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [facts, setFacts] = useState<Record<string, string | number>>({});
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api<Analytics>('/api/admin/analytics', { admin: true })
      .then(setA)
      .catch(e => setError(deskError(e)));
  }, []);

  async function makeDraft() {
    setBusy('draft');
    setError(undefined);
    try {
      const r = await api<{ analytics: Analytics; draft: Draft; facts: Record<string, string | number> }>('/api/admin/report', { admin: true });
      setA(r.analytics);
      setDraft(r.draft);
      setFacts(r.facts);
    } catch (e) {
      setError(deskError(e));
    } finally {
      setBusy('');
    }
  }

  function content(): ReportContent | null {
    if (!a || !draft) return null;
    return {
      title: 'First-timer growth report',
      date: a.today,
      headline: draft.headline,
      summary: draft.summary,
      wins: draft.wins.filter(Boolean),
      risks: draft.risks.filter(Boolean),
      actions: draft.actions.filter(Boolean),
      facts: Object.entries(facts).map(([k, v]) => [k, String(v)]),
      charts: [
        { title: 'First-timers per week', rows: a.firstTimersByWeek.map(w => [w.week.slice(5), w.count]) },
        { title: 'Where first-timers are in the journey', rows: a.stages.map(s => [s.label, s.visitors]) },
        { title: 'Top hubs by members', rows: a.hubs.slice(0, 8).map(h => [h.name, h.members]) },
        { title: 'How first-timers heard about TWB', rows: sorted(a.heardFrom) },
      ],
      note:
        'Drafted by Connection Matters from aggregate numbers only: no names, prayer requests or notes were used. ' +
        (draft.source === 'ai' ? 'Wording drafted with AI and reviewed by a person before sharing. ' : 'Wording from fixed rules. ') +
        (a.simulatedMembers ? `Includes ${a.simulatedMembers} simulated demo members, which are not real people.` : 'No simulated members are included.'),
    };
  }

  async function exportAs(kind: 'pptx' | 'docx' | 'pdf') {
    const c = content();
    if (!c) return;
    setBusy(kind);
    try {
      await (kind === 'pptx' ? exportPptx(c) : kind === 'docx' ? exportDocx(c) : exportPdf(c));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be made.');
    } finally {
      setBusy('');
    }
  }

  const edit = (k: 'wins' | 'risks' | 'actions', i: number, v: string) =>
    setDraft(d => (d ? { ...d, [k]: d[k].map((x, j) => (j === i ? v : x)) } : d));

  if (error && !a) return <p className="notice error">{error}</p>;
  if (!a) return <Skeleton lines={10} />;
  const t = a.totals;

  const tiles: [string, string, string][] = [
    ['First-timers', String(t.firstTimers), `${t.lounge} in the lounge, ${t.selfQr} on their own phone`],
    ['Reached Mon-Tue', pct(t.monTueReached, t.firstTimers), `${t.monTueFull} given all 3 touchpoints`],
    ['Came back', pct(t.secondVisit, t.firstTimers), `${t.secondVisit} for a second Sunday or more`],
    ['Integrated', pct(t.integrated, t.firstTimers), `${t.integrated} in a ministry or community`],
    ['Member app', String(t.appMembers), `${t.carexChats} CareX chats, ${t.posts} hub posts`],
    ['Want membership', String(t.wantsMembership), `${t.pastorAsks} asked for a pastor in the app`],
  ];

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Insights</h1>
          <p>
            For TWB's leaders: how first-timers are welcomed, followed up and integrated. Counts only, never private notes.
            {a.simulatedMembers ? ` Includes ${a.simulatedMembers} simulated members (demo).` : ''}
          </p>
        </div>
        <button type="button" className="btn primary" onClick={makeDraft} disabled={busy !== ''}>
          <Sparkle size={18} aria-hidden="true" />
          {busy === 'draft' ? 'Drafting' : 'Draft the growth report'}
        </button>
      </header>

      {error && (
        <p className="notice error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </p>
      )}

      <section className="tiles" aria-label="Headline numbers">
        {tiles.map(([label, value, sub]) => (
          <div className="tile" key={label}>
            <span className="tile-label">{label}</span>
            <strong className="tile-value">{value}</strong>
            <span className="small muted">{sub}</span>
          </div>
        ))}
      </section>

      {draft && (
        <section className="panel raised report" aria-labelledby="report-title" style={{ margin: '1.5rem 0' }}>
          <div className="spread">
            <h2 id="report-title">
              <ChartBar size={20} aria-hidden="true" /> Growth report draft
            </h2>
            <span className="pill">{draft.source === 'ai' ? 'Drafted with AI, check before sharing' : 'From rules'}</span>
          </div>
          <label className="field" style={{ marginTop: '1rem' }}>
            <span>Headline</span>
            <input type="text" value={draft.headline} onChange={e => setDraft({ ...draft, headline: e.target.value })} />
          </label>
          <label className="field">
            <span>Summary</span>
            <textarea rows={3} value={draft.summary} onChange={e => setDraft({ ...draft, summary: e.target.value })} />
          </label>
          {(['wins', 'risks', 'actions'] as const).map(k => (
            <fieldset key={k} className="field" style={{ border: 0, padding: 0 }}>
              <legend className="label">{k === 'wins' ? 'What went well' : k === 'risks' ? 'What to watch' : 'Next week'}</legend>
              {draft[k].map((v, i) => (
                <input key={i} type="text" value={v} onChange={e => edit(k, i, e.target.value)} aria-label={`${k} ${i + 1}`} style={{ marginTop: '0.35rem' }} />
              ))}
            </fieldset>
          ))}
          <div className="row" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn primary" onClick={() => exportAs('pptx')} disabled={busy !== ''}>
              <FilePpt size={18} aria-hidden="true" /> {busy === 'pptx' ? 'Making' : 'PowerPoint'}
            </button>
            <button type="button" className="btn" onClick={() => exportAs('docx')} disabled={busy !== ''}>
              <FileDoc size={18} aria-hidden="true" /> {busy === 'docx' ? 'Making' : 'Word'}
            </button>
            <button type="button" className="btn" onClick={() => exportAs('pdf')} disabled={busy !== ''}>
              <FilePdf size={18} aria-hidden="true" /> {busy === 'pdf' ? 'Making' : 'PDF'}
            </button>
          </div>
          <p className="small muted" style={{ marginTop: '0.75rem' }}>
            Files are made on this computer. Only counts go into them: no names, prayer requests or notes.
          </p>
        </section>
      )}

      <div className="charts">
        <Bars title="First-timers per week" caption="Last 12 weeks, by the Monday that starts the week" rows={a.firstTimersByWeek.map(w => [w.week.slice(5), w.count])} />
        <Bars title="Where first-timers are" caption="The TWB journey, Update 001 stages" horizontal rows={a.stages.map(s => [s.label, s.visitors])} />
        <Bars title="Hubs by members" caption="App members plus simulated members in each" horizontal rows={a.hubs.slice(0, 8).map(h => [h.official ? h.name : `${h.name} (proposed)`, h.members])} />
        <Bars title="How they heard about TWB" horizontal rows={sorted(a.heardFrom)} />
        <Bars title="Where people live" caption="Neighbourhoods, first-timers and members" horizontal rows={sorted(a.areas)} />
        <Bars title="Open follow-ups by volunteer" horizontal rows={a.teamLoad.map(v => [v.name, v.open])} />
      </div>
    </>
  );
}
