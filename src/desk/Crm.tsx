import { DownloadSimple } from '@phosphor-icons/react';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { api, downloadCsv } from '../api';
import { Skeleton } from '../ui';
import { Bars } from './Leaders';
import { deskError } from './Shell';

// three.js loads only when the command centre opens, so the rest of the desk stays light.
const CityMap = lazy(() => import('../three/CityMap'));

type Range = '30d' | '90d' | 'all';

interface Metrics {
  range: Range;
  from: string | null;
  to: string;
  target: number;
  cohort: number;
  registration: { selfQr: number; lounge: number; loungeShare: number | null };
  contact: {
    medianHoursToFirstContact: number | null;
    contactedAtAll: number;
    contactedShare: number | null;
    within36h: number;
    eligible36h: number;
    within36hShare: number | null;
    neverContacted72h: number;
  };
  touches: { attempted: number; successful: number; successRate: number | null; wrongNumbers: number };
  cycles: { total: number; complete: number; completionRate: number | null };
  attendance: { midweekAfterFirstVisit: number; sundayAfterFirstVisit: number; returnRate: number | null; confirmed: number; confirmedThenCame: number };
  pipeline: { integrated: number; secondVisit: number };
  waves: { id: string; label: string; touches: number; successfulTouches: number; peopleAttempted: number; peopleReached: number; peopleConfirmed: number }[];
  outcomes: { id: string; label: string; count: number }[];
  channels: { id: string; label: string; touches: number; successRate: number | null }[];
  volunteers: { id: string; name: string; touches: number; successful: number; people: number }[];
  trend: { week: string; attempted: number; successful: number; registered: number; lounge: number }[];
  areas: { area: string; count: number; reached: number }[];
  definitions: [string, string][];
}

const RANGES: { id: Range; label: string }[] = [
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
];

const rate = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v)}%`);
const share = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);
const hours = (h: number | null) => (h === null ? 'n/a' : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)} days`);
const axis = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

/** The journey from card to community, each step drawn against the whole cohort, so drop-off is visible. */
function JourneyFlow({ m }: { m: Metrics }) {
  const reached = Math.max(0, ...m.waves.map(w => w.peopleReached));
  const returned = Math.round(((m.attendance.returnRate ?? 0) * m.cohort) / 100);
  const steps: { label: string; n: number; note: string }[] = [
    { label: 'Registered', n: m.cohort, note: `${m.registration.lounge} in the lounge, ${m.registration.selfQr} on their own phone` },
    { label: 'Contacted', n: m.contact.contactedAtAll, note: 'At least one touchpoint logged, any outcome' },
    { label: 'Spoke with us', n: reached, note: 'A successful touch in their best wave' },
    { label: 'Said they would come', n: m.attendance.confirmed, note: 'A promise, not a visit' },
    { label: 'Came back', n: returned, note: 'A recorded check-in after their first visit' },
    { label: 'Integrated', n: m.pipeline.integrated, note: 'In a ministry or community, confirmed by the team' },
  ];
  return (
    <section className="panel flow" aria-labelledby="flow-title">
      <div className="spread">
        <div>
          <h2 id="flow-title">From card to community</h2>
          <p className="small muted">Each bar is measured against everyone registered in the range.</p>
        </div>
      </div>
      <ol className="flow-steps">
        {steps.map((s, i) => {
          const prev = i ? steps[i - 1].n : s.n;
          const drop = i && prev > s.n ? prev - s.n : 0;
          return (
            <li key={s.label}>
              <div className="flow-head">
                <span className="flow-label">{s.label}</span>
                <span className="flow-n">
                  <strong>{s.n}</strong>
                  <span className="muted"> {m.cohort ? `${share(s.n, m.cohort)}%` : ''}</span>
                </span>
              </div>
              <span className="flow-track" aria-hidden="true">
                <span className="flow-bar" style={{ width: `${m.cohort ? Math.max(s.n ? 1.5 : 0, share(s.n, m.cohort)) : 0}%` }} />
              </span>
              <span className="tiny muted">
                {s.note}
                {drop ? `. ${drop} fewer than the step before.` : ''}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Attempted touches per week, with the successful part drawn solid inside each bar. One hue, two tones. */
function TouchTrend({ trend }: { trend: Metrics['trend'] }) {
  const max = Math.max(1, ...trend.map(w => w.attempted));
  return (
    <figure className="chart panel" aria-labelledby="trend-t">
      <figcaption id="trend-t">
        <h3>Touchpoints per week</h3>
        <p className="small muted">Last 12 weeks. The pale bar is every attempt; the solid part is the successful ones.</p>
      </figcaption>
      <div className="vbars stacked" role="img" aria-label={trend.map(w => `${day(w.week)}: ${w.successful} of ${w.attempted} successful`).join(', ')}>
        {trend.map(w => (
          <div key={w.week} className="vb" title={`Week of ${day(w.week)}: ${w.successful} successful of ${w.attempted}`}>
            <span className="vb-value">{w.attempted || ''}</span>
            <span className="vb-stack" style={{ height: `${Math.max(w.attempted ? 4 : 0, (100 * w.attempted) / max)}%` }}>
              <span className="vb-ok" style={{ height: `${w.attempted ? (100 * w.successful) / w.attempted : 0}%` }} />
            </span>
            <span className="vb-label">{axis(w.week)}</span>
          </div>
        ))}
      </div>
      <p className="legend small muted">
        <span className="key soft" /> Attempted <span className="key" /> Successful
      </p>
      <details>
        <summary className="small">Show as a table</summary>
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Week of</th>
              <th scope="col">Registered</th>
              <th scope="col">Attempted</th>
              <th scope="col">Successful</th>
            </tr>
          </thead>
          <tbody>
            {trend.map(w => (
              <tr key={w.week}>
                <th scope="row">{day(w.week)}</th>
                <td>{w.registered}</td>
                <td>{w.attempted}</td>
                <td>{w.successful}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function CrmPage() {
  const [range, setRange] = useState<Range>('90d');
  const [m, setM] = useState<Metrics | null>(null);
  const mapAreas = useMemo(() => (m ? m.areas.map(a => ({ area: a.area, count: a.count })) : []), [m]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    setM(null);
    setError(undefined);
    api<Metrics>('/api/admin/crm-metrics', { admin: true, body: { range } })
      .then(setM)
      .catch(e => setError(deskError(e)));
  }, [range]);

  function exportCsv() {
    if (!m) return;
    const rows: Record<string, string | number>[] = [
      { measure: 'Range', value: m.from ? `${m.from} to ${m.to}` : `All time to ${m.to}` },
      { measure: 'First-timers registered', value: m.cohort },
      { measure: 'Registered in the lounge', value: m.registration.lounge },
      { measure: 'Registered on their own phone', value: m.registration.selfQr },
      { measure: 'Median hours to first contact', value: m.contact.medianHoursToFirstContact ?? 'n/a' },
      { measure: 'First touch within 36 hours', value: `${m.contact.within36h} of ${m.contact.eligible36h}` },
      { measure: 'Not contacted after 72 hours', value: m.contact.neverContacted72h },
      { measure: 'Touches attempted', value: m.touches.attempted },
      { measure: 'Touches successful', value: m.touches.successful },
      { measure: `Dated cycles complete (${m.target} touches)`, value: `${m.cycles.complete} of ${m.cycles.total}` },
      { measure: 'Came to a later midweek service', value: m.attendance.midweekAfterFirstVisit },
      { measure: 'Came to a later Sunday service', value: m.attendance.sundayAfterFirstVisit },
      { measure: 'Said they would come, then came', value: `${m.attendance.confirmedThenCame} of ${m.attendance.confirmed}` },
      { measure: 'Integrated', value: m.pipeline.integrated },
      ...m.waves.map(w => ({ measure: `${w.label}: people attempted / reached / confirmed`, value: `${w.peopleAttempted} / ${w.peopleReached} / ${w.peopleConfirmed}` })),
    ];
    downloadCsv(`follow-up-measures-${m.to}.csv`, rows);
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Command centre</h1>
          <p>How the Red Carpet follow-up is working: speed, reach, and who came back. Counts from the live records, never names or notes.</p>
        </div>
        <button type="button" className="btn" onClick={exportCsv} disabled={!m}>
          <DownloadSimple size={18} aria-hidden="true" /> Export the numbers
        </button>
      </header>

      <div className="range-tabs" role="tablist" aria-label="Date range">
        {RANGES.map(r => (
          <button key={r.id} type="button" role="tab" className="chip" aria-selected={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
        {m && (
          <span className="small muted">
            {m.from ? `${day(m.from)} to ${day(m.to)}` : `Up to ${day(m.to)}`}, Lagos time
          </span>
        )}
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!m && !error && <Skeleton lines={10} />}

      {m && m.cohort === 0 && (
        <p className="notice info">
          No first-timers registered in this range yet. Try a longer range, or register a guest from Lounge assist or the first-timer card.
        </p>
      )}

      {m && (
        <>
          <section className="tiles six" aria-label="Headline measures">
            <div className="tile">
              <span className="tile-label">First-timers</span>
              <strong className="tile-value">{m.cohort}</strong>
              <span className="small muted">{rate(m.registration.loungeShare)} captured in the lounge</span>
            </div>
            <div className="tile">
              <span className="tile-label">Time to first contact</span>
              <strong className="tile-value">{hours(m.contact.medianHoursToFirstContact)}</strong>
              <span className="small muted">Median, of {m.contact.contactedAtAll} contacted</span>
            </div>
            <div className="tile">
              <span className="tile-label">First touch within 36h</span>
              <strong className="tile-value">{rate(m.contact.within36hShare)}</strong>
              <span className="small muted">
                {m.contact.within36h} of {m.contact.eligible36h} old enough to judge
              </span>
            </div>
            <div className={`tile metric${m.contact.neverContacted72h ? ' alert' : ''}`}>
              <span className="tile-label">Not contacted after 72h</span>
              <strong className="tile-value">{m.contact.neverContacted72h}</strong>
              <span className="small muted">{m.contact.neverContacted72h ? 'Open Rotation to reach them' : 'Nobody waiting'}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Touch success</span>
              <strong className="tile-value">{rate(m.touches.successRate)}</strong>
              <span className="small muted">
                {m.touches.successful} of {m.touches.attempted} attempts spoke or confirmed
              </span>
            </div>
            <div className="tile">
              <span className="tile-label">Cycles complete</span>
              <strong className="tile-value">{rate(m.cycles.completionRate)}</strong>
              <span className="small muted">
                {m.cycles.complete} of {m.cycles.total} reached {m.target} touches
              </span>
            </div>
          </section>

          <div className="crm-grid">
            <JourneyFlow m={m} />

            <section className="panel" aria-labelledby="waves-title">
              <h2 id="waves-title">Waves</h2>
              <p className="small muted">People, not calls. A wave counts once per person however many times they were tried.</p>
              <table className="people-table compact">
                <thead>
                  <tr>
                    <th scope="col">Wave</th>
                    <th scope="col" className="num">Tried</th>
                    <th scope="col" className="num">Spoke</th>
                    <th scope="col" className="num">Confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {m.waves.map(w => (
                    <tr key={w.id}>
                      <th scope="row">
                        {w.label}
                        <span className="tiny muted block">{w.touches} touches</span>
                      </th>
                      <td className="num">{w.peopleAttempted}</td>
                      <td className="num">{w.peopleReached}</td>
                      <td className="num">{w.peopleConfirmed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h3 style={{ marginTop: '1.25rem' }}>Follow-through</h3>
              <p className="small">
                <strong>{m.attendance.confirmedThenCame}</strong> of {m.attendance.confirmed} who said they would come have a recorded visit since.{' '}
                <strong>{m.attendance.midweekAfterFirstVisit}</strong> came to a later midweek service and <strong>{m.attendance.sundayAfterFirstVisit}</strong> to a later
                Sunday.
              </p>
              <p className="tiny muted">This shows what happened after, not that the call caused it.</p>
            </section>
          </div>

          <div className="charts">
            <TouchTrend trend={m.trend} />
            <Bars title="How calls ended" caption="Every logged touchpoint in the range" horizontal rows={m.outcomes.map(o => [o.label, o.count])} />
            <section className="panel" aria-labelledby="channels-title">
              <h3 id="channels-title">Channels</h3>
              <p className="small muted">Which ways of reaching out end in a real conversation.</p>
              <table className="people-table compact">
                <thead>
                  <tr>
                    <th scope="col">Channel</th>
                    <th scope="col" className="num">Touches</th>
                    <th scope="col" className="num">Successful</th>
                  </tr>
                </thead>
                <tbody>
                  {m.channels.map(c => (
                    <tr key={c.id}>
                      <th scope="row">{c.label}</th>
                      <td className="num">{c.touches}</td>
                      <td className="num">{rate(c.successRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="panel" aria-labelledby="team-title">
              <h3 id="team-title">The team</h3>
              <p className="small muted">Touches logged under each person's own PIN.</p>
              {m.volunteers.length === 0 ? (
                <p className="small muted">No touchpoints logged in this range yet.</p>
              ) : (
                <table className="people-table compact">
                  <thead>
                    <tr>
                      <th scope="col">Volunteer</th>
                      <th scope="col" className="num">People</th>
                      <th scope="col" className="num">Touches</th>
                      <th scope="col" className="num">Successful</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.volunteers.map(v => (
                      <tr key={v.id}>
                        <th scope="row">{v.name}</th>
                        <td className="num">{v.people}</td>
                        <td className="num">{v.touches}</td>
                        <td className="num">{v.successful}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <Bars
              title="Neighbourhoods"
              caption="First-timers in the range by area, with how many we have spoken with."
              horizontal
              rows={m.areas.map(a => [`${a.area} (${a.reached} spoke)`, a.count])}
            />
          </div>

          <section className="panel" aria-labelledby="map-title" style={{ marginTop: '1.25rem' }}>
            <div className="spread">
              <h2 id="map-title">Where first-timers come from</h2>
              <span className="small muted">Drag to turn it</span>
            </div>
            <p className="small muted">
              Each pillar is a neighbourhood: taller means more first-timers in the range, and the light runs home to the church.
              A diagram from neighbourhood centres, not a street map. The same numbers are in the Neighbourhoods chart.
            </p>
            <Suspense fallback={<div className="city-map city-map-fallback">Loading the map</div>}>
              <CityMap areas={mapAreas} label={`Map of first-timers by neighbourhood: ${m.areas.map(a => `${a.area} ${a.count}`).join(', ')}`} />
            </Suspense>
          </section>

          <section className="panel definitions" aria-labelledby="defs-title" style={{ marginTop: '1.25rem' }}>
            <h2 id="defs-title">How these are counted</h2>
            <dl>
              {m.definitions.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}
    </>
  );
}
