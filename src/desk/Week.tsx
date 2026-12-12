import { ChatCircleText, HandHeart, Moon, PresentationChart, Sparkle } from '@phosphor-icons/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { STAGES, volunteerName, type Volunteer } from '../../shared/people';
import { api, deskVolunteer } from '../api';
import { Avatar, Skeleton, dueLabel, fullName, kindLabel, longDate, type Followup, type PersonRow } from '../ui';
import { deskError } from './Shell';

interface Overview {
  today: string;
  weekEnd: string;
  needWelcome: { person: PersonRow; late: boolean; reason: string }[];
  due: { followup: Followup; overdue: boolean; person: PersonRow | null }[];
  quiet: { person: PersonRow; pattern: { reason: string; missed: number } }[];
  quietTotal: number;
  care: { person: PersonRow; pastorAssigned: boolean }[];
  stats: {
    people: number;
    visitors: number;
    demoMembers: boolean;
    welcomedInTime: { done: number; of: number };
    openFollowups: number;
    doneThisWeek: number;
    stageCounts: Record<string, number>;
  };
  team: (Volunteer & { open: number })[];
}

function greeting(): string {
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', hour: 'numeric', hour12: false }));
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

const personLink = (id: string, extra = '') => `#/person?id=${encodeURIComponent(id)}${extra}`;

function Who({ p }: { p: PersonRow }) {
  return (
    <div>
      <a className="name" href={personLink(p.id)}>
        {fullName(p)}
      </a>
      <p className="meta">{[p.area, p.lifeStage, p.groupName].filter(Boolean).join(', ')}</p>
    </div>
  );
}

export function WeekPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<Overview>('/api/admin/overview', { admin: true })
      .then(setData)
      .catch(e => setError(deskError(e)));
  }, []);

  const me = volunteerName(deskVolunteer.get()).replace('Pastor ', '').split(' ')[0];

  if (error)
    return (
      <p className="notice error" role="alert">
        {error}
      </p>
    );
  if (!data) return <Skeleton lines={6} />;

  const nothing =
    !data.needWelcome.length && !data.due.length && !data.quiet.length && !data.care.length && data.stats.people === 0;
  const mine = data.due.filter(d => d.followup.assignee === deskVolunteer.get()).length;
  const maxLoad = Math.max(1, ...data.team.map(t => t.open));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>
            {greeting()}, {me}
          </h1>
          <p>
            Week ending {longDate(data.weekEnd)}.{' '}
            {mine ? `${mine} follow-up${mine === 1 ? ' is' : 's are'} yours.` : 'Nothing is assigned to you yet.'}
          </p>
        </div>
        <a className="btn" href="#/people">
          Everyone
        </a>
      </header>

      <nav className="metrics" aria-label="This week at a glance">
        <a className={`metric${data.needWelcome.some(n => n.late) ? ' alert' : ''}`} href="#welcome">
          <strong>{data.needWelcome.length}</strong>
          <span>Need a welcome</span>
        </a>
        <a className={`metric${data.due.some(d => d.overdue) ? ' alert' : ''}`} href="#due">
          <strong>{data.due.length}</strong>
          <span>Follow-ups this week</span>
        </a>
        <a className="metric" href="#quiet">
          <strong>{data.quietTotal}</strong>
          <span>Have gone quiet</span>
        </a>
        <a className="metric" href="#care">
          <strong>{data.care.length}</strong>
          <span>Need a pastor</span>
        </a>
      </nav>

      {nothing ? (
        <div className="empty">
          <PresentationChart size={36} weight="duotone" />
          <h2>A quiet week so far</h2>
          <p>When visitors fill in the welcome card they appear here. To show the full journey, load the demo data.</p>
          <a className="btn primary" href="#/demo">
            Open the Sunday demo
          </a>
        </div>
      ) : (
        <div className="week">
          <div className="stack" style={{ '--gap': '2.25rem' } as CSSProperties}>
            <section id="welcome" aria-labelledby="welcome-title">
              <div className="section-title">
                <h2 id="welcome-title">New visitors to welcome</h2>
                <p>Aim: a first message within 48 hours</p>
              </div>
              {data.needWelcome.length ? (
                <ul className="list">
                  {data.needWelcome.map(({ person: p, late, reason }) => (
                    <li className="item" key={p.id}>
                      <Avatar first={p.firstName} last={p.lastName} />
                      <div>
                        <Who p={p} />
                        <p className="why">
                          {late && <span className="pill warn">Over 48 hours</span>} {reason}
                        </p>
                      </div>
                      <a className="btn primary act" href={personLink(p.id)}>
                        <Sparkle size={18} />
                        {p.welcomeStatus === 'proposed' ? 'Review' : 'Suggest a group'}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Everyone who visited recently has been welcomed.</p>
              )}
            </section>

            <section id="due" aria-labelledby="due-title">
              <div className="section-title">
                <h2 id="due-title">Follow-ups due this week</h2>
                <p>{data.stats.doneThisWeek} done so far this week</p>
              </div>
              {data.due.length ? (
                <ul className="list">
                  {data.due.map(({ followup: f, person: p }) => {
                    const due = dueLabel(f.dueAt, data.today);
                    return (
                      <li className="item" key={f.id}>
                        <Avatar first={f.personName.split(' ')[0]} last={f.personName.split(' ')[1]} />
                        <div>
                          {p ? <Who p={p} /> : <strong>{f.personName}</strong>}
                          <p className="why">
                            <span className={due.late ? 'pill danger' : 'pill'}>{due.text}</span> {kindLabel(f.kind)}{' '}
                            with {f.assigneeName}
                          </p>
                        </div>
                        <a className="btn act" href={personLink(f.personId)}>
                          Open
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted">No follow-ups are due this week.</p>
              )}
            </section>

            <section id="quiet" aria-labelledby="quiet-title">
              <div className="section-title">
                <h2 id="quiet-title">Gone quiet</h2>
                <p>Came regularly, then stopped. Spotted from attendance.</p>
              </div>
              {data.quiet.length ? (
                <>
                  <ul className="list">
                    {data.quiet.map(({ person: p, pattern }) => (
                      <li className="item" key={p.id}>
                        <Avatar first={p.firstName} last={p.lastName} />
                        <div>
                          <Who p={p} />
                          <p className="why">
                            <Moon size={16} style={{ verticalAlign: '-2px' }} /> {pattern.reason}
                          </p>
                        </div>
                        <a className="btn act" href={personLink(p.id, '&do=checkin')}>
                          <ChatCircleText size={18} />
                          Draft a check-in
                        </a>
                      </li>
                    ))}
                  </ul>
                  {data.quietTotal > data.quiet.length && (
                    <p className="muted small" style={{ marginTop: '0.75rem' }}>
                      Showing the {data.quiet.length} who came most often. <a href="#/people?filter=quiet">See all {data.quietTotal}</a>
                    </p>
                  )}
                </>
              ) : (
                <p className="muted">
                  {data.stats.demoMembers
                    ? 'Nobody has gone quiet without a check-in.'
                    : 'Attendance comes from the 500 simulated members. Load them in the Sunday demo.'}
                </p>
              )}
            </section>

            <section id="care" aria-labelledby="care-title">
              <div className="section-title">
                <h2 id="care-title">Needs a pastor</h2>
                <p>Details stay with people. Never sent to AI.</p>
              </div>
              {data.care.length ? (
                <ul className="list">
                  {data.care.map(({ person: p, pastorAssigned }) => (
                    <li className="item" key={p.id}>
                      <Avatar first={p.firstName} last={p.lastName} />
                      <div>
                        <Who p={p} />
                        <p className="why">
                          <HandHeart size={16} style={{ verticalAlign: '-2px' }} />{' '}
                          {pastorAssigned
                            ? 'A pastor has this. Waiting for them to follow up.'
                            : 'Their own words suggest a personal conversation.'}
                        </p>
                      </div>
                      <a className="btn act" href={personLink(p.id)}>
                        {pastorAssigned ? 'Open' : 'Assign a pastor'}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No care requests are waiting.</p>
              )}
            </section>
          </div>

          <aside className="aside">
            <section className="panel" aria-labelledby="team-title">
              <h2 id="team-title">The team this week</h2>
              <ul className="list team">
                {data.team.map(t => (
                  <li key={t.id}>
                    <span className="avatar sm" aria-hidden="true">
                      {t.name.replace('Pastor ', '')[0]}
                      {t.name.split(' ').pop()![0]}
                    </span>
                    <div>
                      <span className="small">{t.name}</span>
                      {t.open > 0 && <span className="bar" style={{ width: `${(t.open / maxLoad) * 100}%` }} />}
                    </div>
                    <span className="num small muted">{t.open} open</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel" aria-labelledby="funnel-title">
              <h2 id="funnel-title">The first 30 days</h2>
              <ul className="list funnel">
                {STAGES.map(s => (
                  <li key={s.id}>
                    <a href={`#/people?stage=${s.id}`}>{s.label}</a>
                    <strong className="num">{data.stats.stageCounts[s.id] ?? 0}</strong>
                  </li>
                ))}
              </ul>
              {data.stats.welcomedInTime.of > 0 && (
                <p className="muted small" style={{ marginTop: '0.75rem' }}>
                  {data.stats.welcomedInTime.done} of {data.stats.welcomedInTime.of} visitors were welcomed within 48
                  hours.
                </p>
              )}
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
