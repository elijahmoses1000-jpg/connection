import { ArrowRight, CalendarCheck, ChatsCircle, HandHeart, ShareNetwork, UserPlus } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { memberCount, MOODS } from '../../shared/member';
import { ShareSheet, type ShareContent } from './Share';
import { Skeleton } from '../ui';
import { memberError } from './Shell';
import { mapi, t } from './session';
import { UpcomingEvents } from './Events';

interface Notice {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  imageAlt: string | null;
  hubName: string | null;
  sentAt: string;
}

interface Me {
  member: { firstName: string; area: string | null; hubs: string[]; demo: boolean; inviteCode: string };
  stage: string;
  stages: { id: string; label: string; hint: string }[];
  streak: number;
  nextService: { name: string; at: string };
  verse: { reference: string; text: string } | null;
  pastorAsked: boolean;
}

interface Dose {
  title: string;
  word: string;
  step: string;
  affirm: string;
}

export interface HubCard {
  id: string;
  name: string;
  kind: string;
  meets: string;
  description: string;
  official: boolean;
  area: string | null;
  members: number;
  posts: number;
  joined: boolean;
  why: string | null;
}

function countdown(at: string): string {
  const ms = new Date(at).getTime() - Date.now();
  if (ms <= 0) return 'happening now';
  const h = Math.floor(ms / 3600000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `in ${d} day${d === 1 ? '' : 's'}, ${h % 24} hour${h % 24 === 1 ? '' : 's'}`;
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `in ${h} hour${h === 1 ? '' : 's'}, ${m} min` : `in ${m} minutes`;
}

export function MemberHome() {
  const [me, setMe] = useState<Me | null>(null);
  const [hubs, setHubs] = useState<HubCard[] | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [pastor, setPastor] = useState<'idle' | 'busy' | 'done'>('idle');
  const [mood, setMood] = useState<string | null>(() => sessionStorage.getItem('connection.mood'));
  const [dose, setDose] = useState<Dose | null>(null);
  const [doseBusy, setDoseBusy] = useState(true);
  const [share, setShare] = useState<ShareContent | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const w = t();

  useEffect(() => {
    setDoseBusy(true);
    mapi<{ dose: Dose }>('/api/member/dose', { mood })
      .then(r => setDose(r.dose))
      .catch(() => undefined)
      .finally(() => setDoseBusy(false));
  }, [mood]);

  function pickMood(m: string) {
    const next = mood === m ? null : m;
    if (next) sessionStorage.setItem('connection.mood', next);
    else sessionStorage.removeItem('connection.mood');
    setMood(next);
  }

  useEffect(() => {
    mapi<Me>('/api/member/me').then(setMe).catch(e => setError(memberError(e)));
    mapi<{ hubs: HubCard[]; picks: string[] }>('/api/member/hubs')
      .then(r => {
        setHubs(r.hubs);
        setPicks(r.picks);
      })
      .catch(() => setHubs([]));
    mapi<{ notices: Notice[] }>('/api/member/notices')
      .then(r => setNotices(r.notices))
      .catch(() => setNotices([]));
  }, []);

  async function askPastor() {
    setPastor('busy');
    try {
      await mapi('/api/member/pastor');
      setPastor('done');
    } catch (e) {
      setError(memberError(e));
      setPastor('idle');
    }
  }

  if (error) return <p className="notice error">{error}</p>;
  if (!me) return <Skeleton lines={8} />;
  const at = me.stages.findIndex(s => s.id === me.stage);
  const forYou = (hubs ?? []).filter(h => picks.includes(h.id) && !h.joined).slice(0, 3);
  const when = new Date(me.nextService.at);

  const doseCard = (
    <section className="m-card dose" aria-labelledby="dose-title" data-tour="dose" aria-busy={doseBusy}>
      <span className="eyebrow">Daily Dose</span>
      {dose ? (
        <>
          <h2 id="dose-title">{dose.title}</h2>
          <p className="dose-word">{dose.word}</p>
          {dose.step && (
            <p className="dose-step">
              <b>Today:</b> {dose.step}
            </p>
          )}
          <p className="dose-affirm">{dose.affirm}</p>
        </>
      ) : (
        <>
          <h2 id="dose-title">Made for more</h2>
          <Skeleton lines={3} />
        </>
      )}
      <div className="row" style={{ marginTop: '1.25rem' }} data-tour="share">
        <button
          type="button"
          className="btn primary"
          disabled={!dose}
          onClick={() =>
            dose &&
            setShare({
              kicker: 'Daily Dose',
              headline: dose.affirm,
              body: dose.word,
              footnote: me.verse ? `Inspired by ${me.verse.reference}` : 'A word for today',
              inviteCode: me.member.inviteCode,
            })
          }
        >
          <ShareNetwork size={18} aria-hidden="true" />
          Share today's dose
        </button>
        <button
          type="button"
          className="btn"
          onClick={() =>
            setShare({
              kicker: "You're invited",
              headline: 'There is a place for you at The WaterBrook Church.',
              body: `${me.member.firstName} would love to see you there. Come as you are.`,
              footnote: 'An expression of the House of Freedom',
              inviteCode: me.member.inviteCode,
            })
          }
        >
          <UserPlus size={18} aria-hidden="true" />
          Invite a friend
        </button>
      </div>
      <div className="mood">
        <span className="label" id="mood-label">
          How are you today?
        </span>
        <div className="chips" role="radiogroup" aria-labelledby="mood-label">
          {MOODS.map(m => (
            <button key={m} type="button" role="radio" className="chip" aria-checked={mood === m} onClick={() => pickMood(m)} disabled={doseBusy}>
              {m}
            </button>
          ))}
        </div>
        <p className="hint" style={{ marginTop: '0.5rem' }}>
          Your answer only shapes today's words. It is not saved.
        </p>
      </div>
    </section>
  );

  return (
    <>
      {share && <ShareSheet content={share} onClose={() => setShare(null)} />}
      <div className="m-hello">
        <div>
          <p className="eyebrow">{w.welcomeBack}</p>
          <h1>
            {me.member.firstName}
            {me.member.demo ? <span className="muted"> (sample)</span> : null}
          </h1>
          <p>{w.youBelong}</p>
        </div>
        {me.streak > 0 && (
          <span className="streak">
            <b>{me.streak}</b> {me.streak === 1 ? 'week' : 'weeks'} in a row
          </span>
        )}
      </div>

      <div className="m-grid">
        <div className="m-col">
          {doseCard}
          <section className="m-card" aria-labelledby="journey-title">
            <h2 id="journey-title">{w.yourJourney}</h2>
            <ol className="m-journey">
              {me.stages.map((s, i) => (
                <li key={s.id} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
                  <span className="dot" aria-hidden="true" />
                  <span>
                    <strong>{s.label}</strong>
                    {i === at && <span className="muted small"> {s.hint}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="m-col">
          {notices.length > 0 && (
            <section className="m-card" aria-labelledby="notices-title">
              <span className="eyebrow" id="notices-title">
                Notices
              </span>
              <ul className="m-notices">
                {notices.slice(0, 3).map(n => (
                  <li key={n.id}>
                    {n.imageUrl && <img src={n.imageUrl} alt={n.imageAlt ?? ''} loading="lazy" />}
                    <div>
                      <strong>{n.title}</strong>
                      <p>{n.body}</p>
                      <span className="tiny muted">
                        {n.hubName ? `${n.hubName}, ` : ''}
                        {new Date(n.sentAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <UpcomingEvents />
          <section className="m-card service" aria-labelledby="next-title">
            <CalendarCheck size={22} aria-hidden="true" />
            <div>
              <span className="eyebrow" id="next-title">
                {w.nextService}
              </span>
              <h2>{me.nextService.name}</h2>
              <p>
                {when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' })},{' '}
                {when.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' })}
              </p>
              <p className="small muted">{countdown(me.nextService.at)}, at The WaterBrook Church, Ikoyi</p>
            </div>
          </section>

          {me.verse && (
            <section className="m-card word" aria-labelledby="word-title">
              <span className="eyebrow" id="word-title">
                {w.todaysWord}
              </span>
              <blockquote>{me.verse.text}</blockquote>
              <p className="small muted">{me.verse.reference}, World English Bible</p>
            </section>
          )}

          <section className="m-card" aria-labelledby="foryou-title">
            <div className="spread">
              <h2 id="foryou-title">{w.forYou}</h2>
              <a className="small" href="#/app/hubs">
                {w.exploreHubs} <ArrowRight size={13} aria-hidden="true" />
              </a>
            </div>
            {!hubs ? (
              <Skeleton lines={3} />
            ) : forYou.length === 0 ? (
              <p className="muted small" style={{ marginTop: '0.5rem' }}>
                You have joined the hubs picked for you. <a href="#/app/hubs">See all hubs</a>.
              </p>
            ) : (
              <ul className="m-hubs">
                {forYou.map(h => (
                  <li key={h.id}>
                    <a href={`#/app/hub?id=${encodeURIComponent(h.id)}`} className="m-hub">
                      <strong>{h.name}</strong>
                      {h.why && <span>{h.why}</span>}
                      <span className="tiny muted">{h.members ? memberCount(h.members, w) : 'Be one of the first to join'}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="m-card" aria-labelledby="help-title">
            <h2 id="help-title">Questions, or need someone?</h2>
            <p className="small muted" style={{ marginTop: '0.25rem' }}>
              CareX answers questions about TWB. For anything personal, a pastor will reach out.
            </p>
            <div className="row" style={{ marginTop: '0.875rem' }}>
              <a className="btn" href="#/app/hub?id=red-carpet&chat=1">
                <ChatsCircle size={18} aria-hidden="true" />
                {w.askCarex}
              </a>
              <button type="button" className="btn" onClick={askPastor} disabled={pastor !== 'idle' || me.pastorAsked}>
                <HandHeart size={18} aria-hidden="true" />
                {w.talkToPastor}
              </button>
            </div>
            {(pastor === 'done' || me.pastorAsked) && (
              <p className="small" role="status" style={{ marginTop: '0.75rem' }}>
                {w.pastorAsked}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
