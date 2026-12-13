import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Broadcast, Crown, Fire, GridNine, Lightning, Path, Question, ShareNetwork, Trophy } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentRoute, type ApiError } from '../api';
import { Skeleton } from '../ui';
import { BINGO_LINE_POINTS, BINGO_TILE_POINTS, GAMES, ROOM_SECONDS, bingoCard, bingoPoints, canMove, makeMaze, quizFor, type GameId } from '../../shared/games';
import { memberError } from './Shell';
import { mapi } from './session';

// v1.9: church games. Ideas from ZapX (a maze that is the same for everyone today, "beat my time" links, team
// streaks, a season cup, live rooms with a code, play with no signal), turned towards knowing each other.
// The phone never decides the points: it sends what happened and the server scores it.

interface BoardRow {
  rank: number;
  name: string;
  hub: string;
  points: number;
  me: boolean;
  sample: boolean;
}

interface Board {
  top: BoardRow[];
  me: BoardRow | null;
  players: number;
}

export interface GamesView {
  today: string;
  week: string;
  month: string;
  hubs: { id: string; name: string; streak: number; playedToday: boolean }[];
  me: {
    week: number;
    month: number;
    plays: number;
    mazeToday: number;
    mazeScoredPerDay: number;
    quiz: { correct: number } | null;
    bingoTicks: string[];
    hideOnBoard: boolean;
  };
  cup: { id: string; name: string; points: number; players: number; streak: number; mine: boolean; rank: number }[];
  board: { week: Board; month: Board };
  sample: boolean;
}

const ICONS: Record<GameId, typeof Path> = { maze: Path, quiz: Question, bingo: GridNine, room: Broadcast };
const HUB_KEY = 'connection.gameHub';

const lagosToday = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const mondayOf = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** Sends a finished game. With no signal, it waits on the phone (src/offline.ts) and the points count later. */
async function sendPlay(body: Record<string, unknown>): Promise<{ points: number; note?: string | null; correct?: number; view?: GamesView; queued?: boolean }> {
  try {
    return await mapi('/api/member/games/play', { ...body, day: lagosToday() });
  } catch (e) {
    if ((e as ApiError).queued) return { points: 0, queued: true };
    throw e;
  }
}

function Result({ points, note, queued }: { points: number; note?: string | null; queued?: boolean }) {
  return (
    <p className={queued ? 'notice' : 'notice good'} role="status">
      {queued ? 'No signal. Your game is saved on this phone; the points count for your hub when you are back online.' : `+${points} points for your hub.`}
      {note ? ` ${note}` : ''}
    </p>
  );
}

// ---------- Verse Maze ----------

function VerseMaze({ hubId, view, onDone }: { hubId: string | null; view: GamesView | null; onDone: (v?: GamesView) => void }) {
  const params = currentRoute().params;
  const today = view?.today ?? lagosToday();
  const challengeSeed = params.get('seed');
  const seed = challengeSeed && /^\d{4}-\d{2}-\d{2}$/.test(challengeSeed) ? challengeSeed : today;
  const beat = Number(params.get('beat')) || null;
  const by = (params.get('by') ?? '').slice(0, 30);
  const maze = useMemo(() => makeMaze(seed), [seed]);
  const [pos, setPos] = useState(maze.start);
  const [got, setGot] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [finished, setFinished] = useState<{ seconds: number; points: number; note?: string | null; queued?: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const board = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!startedAt || finished) return;
    const id = window.setInterval(() => setTick(n => n + 1), 250);
    return () => window.clearInterval(id);
  }, [startedAt, finished]);

  const move = useCallback(
    (dir: 'up' | 'down' | 'left' | 'right') => {
      if (finished || !canMove(maze, pos.x, pos.y, dir)) return;
      const next = { x: pos.x + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0), y: pos.y + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0) };
      const start = startedAt ?? Date.now();
      if (!startedAt) setStartedAt(start);
      setPos(next);
      const target = maze.pieces[got];
      if (target && target.x === next.x && target.y === next.y) {
        const n = got + 1;
        setGot(n);
        if (n === maze.pieces.length) {
          const seconds = Math.round((Date.now() - start) / 100) / 10;
          setFinished({ seconds, points: 0 });
          sendPlay({ game: 'maze', hubId, seed, seconds })
            .then(r => {
              setFinished({ seconds, points: r.points, note: r.note, queued: r.queued });
              if (r.view) onDone(r.view);
            })
            .catch(e => setError(memberError(e)));
        }
      }
    },
    [finished, maze, pos, startedAt, got, hubId, seed, onDone]
  );

  useEffect(() => {
    const keys: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const onKey = (e: KeyboardEvent) => {
      const dir = keys[e.key];
      if (!dir || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const seconds = finished?.seconds ?? (startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0);
  void tick;
  const challengeLink = finished
    ? `${location.origin}${location.pathname}#/app/play?g=maze&seed=${seed}&beat=${finished.seconds}&by=${encodeURIComponent((view?.board.week.top.find(r => r.me)?.name ?? 'A friend').replace(' (you)', ''))}`
    : '';

  async function challenge() {
    const text = `I found today's verse in the TWB Verse Maze in ${finished!.seconds}s. Can you beat me?`;
    try {
      if (navigator.share) await navigator.share({ text, url: challengeLink });
      else window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${challengeLink}`)}`, '_blank', 'noopener');
    } catch {
      // Closed the share sheet.
    }
  }

  return (
    <section className="m-card game-card" aria-labelledby="maze-t">
      <h2 id="maze-t">Verse Maze</h2>
      {beat ? (
        <p className="notice">
          {by || 'A friend'} found this verse in {beat}s. Can you beat it?
        </p>
      ) : (
        <p className="small muted">Walk to the glowing words in order. Arrow keys, a swipe on the maze, or the buttons below. The timer starts on your first step.</p>
      )}
      <p className="verse-line" aria-live="polite">
        {maze.verse.pieces.map((w, i) => (
          <span key={i} className={i < got ? 'got' : i === got ? 'next' : ''}>
            {i < got ? w : '·'.repeat(Math.min(6, w.length))}{' '}
          </span>
        ))}
        <span className="tiny muted block">{maze.verse.ref}, KJV</span>
      </p>
      <div className="maze-meta">
        <span className="mono">{seconds.toFixed(finished ? 1 : 0)}s</span>
        <span className="mono">
          {got}/{maze.pieces.length} words
        </span>
      </div>
      <div
        ref={board}
        className="maze-board"
        style={{ ['--n' as string]: maze.size }}
        role="img"
        aria-label={`Maze. You are at column ${pos.x + 1}, row ${pos.y + 1}. ${got} of ${maze.pieces.length} words found.`}
        onTouchStart={e => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={e => {
          const t = touch.current;
          if (!t) return;
          const dx = e.changedTouches[0].clientX - t.x;
          const dy = e.changedTouches[0].clientY - t.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }}
      >
        {maze.cells.map((walls, i) => {
          const x = i % maze.size;
          const y = Math.floor(i / maze.size);
          const piece = maze.pieces.findIndex(p => p.x === x && p.y === y);
          return (
            <div
              key={i}
              className={`cell${walls & 1 ? ' n' : ''}${walls & 2 ? ' e' : ''}${walls & 4 ? ' s' : ''}${walls & 8 ? ' w' : ''}`}
            >
              {pos.x === x && pos.y === y ? <span className="me-dot" aria-hidden="true" /> : piece >= got ? <span className={piece === got ? 'word next' : 'word'}>{piece + 1}</span> : null}
            </div>
          );
        })}
      </div>
      <div className="dpad" aria-label="Move">
        <button type="button" className="btn" onClick={() => move('up')} aria-label="Up">
          <ArrowUp size={22} />
        </button>
        <button type="button" className="btn" onClick={() => move('left')} aria-label="Left">
          <ArrowLeft size={22} />
        </button>
        <button type="button" className="btn" onClick={() => move('down')} aria-label="Down">
          <ArrowDown size={22} />
        </button>
        <button type="button" className="btn" onClick={() => move('right')} aria-label="Right">
          <ArrowRight size={22} />
        </button>
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {finished && (
        <>
          <p className="notice good" role="status">
            Found it in {finished.seconds}s{beat ? (finished.seconds < beat ? `: you beat ${by || 'your friend'}!` : `: ${by || 'your friend'} holds on, for now.`) : '.'}
          </p>
          {(finished.points > 0 || finished.queued || finished.note) && <Result points={finished.points} note={finished.note} queued={finished.queued} />}
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn primary" onClick={() => void challenge()}>
              <ShareNetwork aria-hidden="true" /> Challenge a friend
            </button>
            <a className="btn" href="#/app/play">
              Back to games
            </a>
          </div>
        </>
      )}
    </section>
  );
}

// ---------- Sunday Quiz ----------

function SundayQuiz({ hubId, view, onDone }: { hubId: string | null; view: GamesView | null; onDone: (v?: GamesView) => void }) {
  const week = view?.week ?? mondayOf(lagosToday());
  const qs = useMemo(() => quizFor(week), [week]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ points: number; correct?: number; note?: string | null; queued?: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const q = qs[i];
  const picked = answers[i];

  async function finish(all: number[]) {
    try {
      const r = await sendPlay({ game: 'quiz', hubId, answers: all });
      setResult({ points: r.points, correct: r.correct ?? all.filter((a, n) => a === qs[n].answer).length, note: r.note, queued: r.queued });
      if (r.view) onDone(r.view);
    } catch (e) {
      setError(memberError(e));
    }
  }

  if (result) {
    return (
      <section className="m-card game-card" aria-labelledby="quiz-t">
        <h2 id="quiz-t">Sunday Quiz</h2>
        <p className="big-score">
          {result.correct} / {qs.length}
        </p>
        <Result points={result.points} note={result.note} queued={result.queued} />
        <p className="small muted">A new set of questions arrives on Monday. Compare answers at your next hub meeting.</p>
        <a className="btn" href="#/app/play">
          Back to games
        </a>
      </section>
    );
  }

  return (
    <section className="m-card game-card" aria-labelledby="quiz-t">
      <h2 id="quiz-t">Sunday Quiz</h2>
      {view?.me.quiz && <p className="small muted">You played this week ({view.me.quiz.correct} right). Play again for fun; only the first go scores.</p>}
      <p className="tiny muted mono">
        Question {i + 1} of {qs.length}
      </p>
      <h3 className="quiz-q">{q.q}</h3>
      <div className="quiz-options" role="group" aria-label="Answers">
        {q.options.map((o, n) => (
          <button
            key={o}
            type="button"
            className={`btn quiz-option${picked !== undefined ? (n === q.answer ? ' right' : n === picked ? ' wrong' : '') : ''}`}
            disabled={picked !== undefined}
            aria-pressed={picked === n}
            onClick={() => setAnswers(a => Object.assign([...a], { [i]: n }))}
          >
            {o}
          </button>
        ))}
      </div>
      {picked !== undefined && (
        <>
          <p className={picked === q.answer ? 'notice good' : 'notice'} role="status">
            {picked === q.answer ? 'Right. ' : `It was "${q.options[q.answer]}". `}
            {q.note}
          </p>
          <button type="button" className="btn primary" onClick={() => (i + 1 < qs.length ? setI(i + 1) : void finish(answers))}>
            {i + 1 < qs.length ? 'Next question' : 'See my score'}
          </button>
        </>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------- Connect Bingo ----------

function ConnectBingo({ hubId, view, onDone }: { hubId: string | null; view: GamesView | null; onDone: (v?: GamesView) => void }) {
  const week = view?.week ?? mondayOf(lagosToday());
  const card = useMemo(() => bingoCard(week), [week]);
  const storeKey = `connection.bingo.${week}`;
  const [ticks, setTicks] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null');
      return Array.isArray(saved) ? saved : (view?.me.bingoTicks ?? []);
    } catch {
      return view?.me.bingoTicks ?? [];
    }
  });
  const [result, setResult] = useState<{ points: number; queued?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const score = bingoPoints(week, ticks);

  useEffect(() => {
    if (view?.me.bingoTicks.length && !localStorage.getItem(storeKey)) setTicks(view.me.bingoTicks);
  }, [view, storeKey]);

  function toggle(id: string) {
    setResult(null);
    const next = ticks.includes(id) ? ticks.filter(t => t !== id) : [...ticks, id];
    setTicks(next);
    localStorage.setItem(storeKey, JSON.stringify(next));
  }

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await sendPlay({ game: 'bingo', hubId, ticks });
      setResult({ points: r.points, queued: r.queued });
      if (r.view) onDone(r.view);
    } catch (e) {
      setError(memberError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="m-card game-card" aria-labelledby="bingo-t">
      <h2 id="bingo-t">Connect Bingo</h2>
      <p className="small muted">
        This week's card. Tick what you really did. Each tile is {BINGO_TILE_POINTS} points for your hub; a full line (across, down or corner to corner) adds{' '}
        {BINGO_LINE_POINTS}. A fresh card every Monday.
      </p>
      <div className="bingo-board" role="group" aria-label="Bingo card">
        {card.map(t => (
          <button key={t.id} type="button" className="bingo-tile" aria-pressed={ticks.includes(t.id)} onClick={() => toggle(t.id)}>
            {t.text}
          </button>
        ))}
      </div>
      <p className="small">
        {score.tiles} ticked, {score.lines} line{score.lines === 1 ? '' : 's'}: <strong>{score.points} points</strong> this week.
      </p>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving' : 'Save my card'}
      </button>
      {result && <Result points={result.points} queued={result.queued} note={result.points === 0 && !result.queued ? 'Nothing new since you last saved.' : null} />}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------- Hub Room (live) ----------

interface RoomView {
  code: string;
  host: boolean;
  hostName: string;
  hub: string | null;
  status: 'lobby' | 'question' | 'reveal' | 'done';
  qIndex: number;
  total: number;
  secondsLeft: number;
  question: { q: string; options: string[]; answer: number | null; note: string | null } | null;
  myChoice: number | null;
  answered: number;
  players: { name: string; score: number; me: boolean }[];
  joined: boolean;
}

function HubRoom({ hubId }: { hubId: string | null }) {
  const [code, setCode] = useState(() => (currentRoute().params.get('code') ?? '').toUpperCase());
  const [room, setRoom] = useState<RoomView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const call = useCallback(async (path: string, body: Record<string, unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await mapi<{ room: RoomView }>(path, body);
      setRoom(r.room);
    } catch (e) {
      setError((e as ApiError).status === 0 ? 'Rooms need a connection. Every other game works offline.' : memberError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // Everyone polls every 1.5 seconds while the room is open, like ZapX's live rooms.
  useEffect(() => {
    if (!room || room.status === 'done') return;
    const id = window.setInterval(() => {
      mapi<{ room: RoomView }>('/api/member/room/state', { code: room.code })
        .then(r => setRoom(r.room))
        .catch(() => undefined);
    }, 1500);
    return () => window.clearInterval(id);
  }, [room?.code, room?.status]);

  if (!room) {
    return (
      <section className="m-card game-card" aria-labelledby="room-t">
        <h2 id="room-t">Hub Room</h2>
        <p className="small muted">
          For your hub night, a Sunday lunch table or the lounge. One phone hosts and reads the code out; everyone joins on their own phone. Five
          questions, {ROOM_SECONDS} seconds each. Quick right answers score more.
        </p>
        <form
          className="row room-join"
          onSubmit={e => {
            e.preventDefault();
            void call('/api/member/room/join', { code: code.trim().toUpperCase() });
          }}
        >
          <label className="field">
            <span>Room code</span>
            <input type="text" value={code} maxLength={5} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={e => setCode(e.target.value.toUpperCase())} className="mono" />
          </label>
          <button type="submit" className="btn primary" disabled={busy || code.trim().length !== 5}>
            Join
          </button>
        </form>
        <p className="small muted">or</p>
        <button type="button" className="btn" disabled={busy} onClick={() => void call('/api/member/room/new', { hubId })}>
          <Broadcast aria-hidden="true" /> Host a new room
        </button>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  const q = room.question;
  return (
    <section className="m-card game-card" aria-labelledby="room-t">
      <h2 id="room-t">
        Hub Room <span className="room-code mono">{room.code}</span>
      </h2>
      <p className="small muted">
        Hosted by {room.host ? 'you' : room.hostName}
        {room.hub ? `, for ${room.hub}` : ''}. {room.players.length} in the room.
      </p>
      {room.status === 'lobby' && (
        <>
          <p className="notice">{room.host ? `Read out the code: ${room.code.split('').join(' ')}. Start when everyone is in.` : 'You are in. The host starts soon.'}</p>
          <ul className="room-players">
            {room.players.map((p, i) => (
              <li key={i} className={p.me ? 'me' : ''}>
                {p.name}
              </li>
            ))}
          </ul>
        </>
      )}
      {q && (
        <>
          <p className="tiny muted mono">
            Question {room.qIndex + 1} of {room.total}
            {room.status === 'question' ? `, ${room.secondsLeft}s left, ${room.answered} answered` : ''}
          </p>
          <h3 className="quiz-q">{q.q}</h3>
          <div className="quiz-options" role="group" aria-label="Answers">
            {q.options.map((o, n) => (
              <button
                key={o}
                type="button"
                className={`btn quiz-option${q.answer !== null ? (n === q.answer ? ' right' : n === room.myChoice ? ' wrong' : '') : ''}`}
                aria-pressed={room.myChoice === n}
                disabled={busy || room.status !== 'question' || room.myChoice !== null}
                onClick={() => void call('/api/member/room/answer', { code: room.code, choice: n })}
              >
                {o}
              </button>
            ))}
          </div>
          {q.note && <p className="small muted">{q.note}</p>}
        </>
      )}
      {(room.status === 'reveal' || room.status === 'done') && (
        <ol className="room-scores">
          {room.players.map((p, i) => (
            <li key={i} className={p.me ? 'me' : ''}>
              <span>{i === 0 && room.status === 'done' ? <Crown aria-label="Winner" weight="fill" /> : null} {p.name}</span>
              <span className="mono">{p.score}</span>
            </li>
          ))}
        </ol>
      )}
      {room.status === 'done' && <p className="notice good">Room finished. Everyone's points went to their hub in the Hub Cup.</p>}
      {room.host && room.status !== 'done' && (
        <button type="button" className="btn primary" disabled={busy} onClick={() => void call('/api/member/room/next', { code: room.code })}>
          {room.status === 'lobby' ? 'Start' : room.status === 'question' ? 'Show the answer' : room.qIndex + 1 < room.total ? 'Next question' : 'Finish'}
        </button>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {room.status === 'done' && (
        <a className="btn" href="#/app/play">
          Back to games
        </a>
      )}
    </section>
  );
}

// ---------- Leaderboard ----------

function Leaderboard({ view, onHide }: { view: GamesView; onHide: (hide: boolean) => void }) {
  const [tab, setTab] = useState<'cup' | 'week' | 'month'>('cup');
  const board = tab === 'cup' ? null : view.board[tab];
  return (
    <section className="m-card" aria-labelledby="board-t">
      <h2 id="board-t">
        <Trophy aria-hidden="true" /> Leaderboard
      </h2>
      <div className="chips" role="tablist" aria-label="Leaderboard">
        {(
          [
            ['cup', 'Hub Cup'],
            ['week', 'Players this week'],
            ['month', 'Players this month'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" className="chip" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'cup' ? (
        view.cup.length ? (
          <ol className="board">
            {view.cup.map(h => (
              <li key={h.id} className={h.mine ? 'me' : ''}>
                <span className="rank mono">{h.rank}</span>
                <span className="who">
                  <strong>{h.name}</strong>
                  <span className="tiny muted">
                    {h.players} player{h.players === 1 ? '' : 's'}
                    {h.streak ? `, ${h.streak}-day streak` : ''}
                  </span>
                </span>
                <span className="pts mono">{h.points}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="small muted">No hub has scored yet this month. Play a game and put yours on the board.</p>
        )
      ) : board && board.top.length ? (
        <ol className="board">
          {[...board.top, ...(board.me ? [board.me] : [])].map(r => (
            <li key={`${r.rank}-${r.name}`} className={r.me ? 'me' : ''}>
              <span className="rank mono">{r.rank}</span>
              <span className="who">
                <strong>{r.name}</strong>
                <span className="tiny muted">
                  {r.hub}
                  {r.sample ? ', sample' : ''}
                </span>
              </span>
              <span className="pts mono">{r.points}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="small muted">Nobody has played yet. Be the first.</p>
      )}
      <p className="tiny muted">
        First names only. The Hub Cup resets on the first of each month.
        {view.sample ? ' Rows marked "sample" are fictional demo players.' : ''}
      </p>
      <label className="small" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginTop: '0.75rem' }}>
        <input type="checkbox" checked={view.me.hideOnBoard} onChange={e => onHide(e.target.checked)} />
        Keep my name off the players board (my points still count for my hub)
      </label>
    </section>
  );
}

// ---------- The Play page ----------

export function MemberPlay() {
  const game = currentRoute().params.get('g') as GameId | null;
  const [view, setView] = useState<GamesView | null>(null);
  const [error, setError] = useState<string>();
  const [hubId, setHubId] = useState<string | null>(() => localStorage.getItem(HUB_KEY));

  const load = useCallback(
    () =>
      mapi<GamesView>('/api/member/games')
        .then(v => {
          setView(v);
          setHubId(h => (h && v.hubs.some(x => x.id === h) ? h : (v.hubs.find(x => x.id !== 'red-carpet')?.id ?? v.hubs[0]?.id ?? null)));
        })
        .catch(e => setError(memberError(e))),
    []
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (hubId) localStorage.setItem(HUB_KEY, hubId);
  }, [hubId]);

  const onDone = useCallback((v?: GamesView) => (v ? setView(v) : void load()), [load]);

  async function hide(on: boolean) {
    setView(v => (v ? { ...v, me: { ...v.me, hideOnBoard: on } } : v));
    try {
      await mapi('/api/member/prefs', { hideOnBoard: on });
      void load();
    } catch (e) {
      setError(memberError(e));
    }
  }

  const hubPicker = view && view.hubs.length > 0 && (
    <label className="field hub-pick">
      <span>My points go to</span>
      <select value={hubId ?? ''} onChange={e => setHubId(e.target.value || null)}>
        {view.hubs.map(h => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </select>
    </label>
  );

  if (game && GAMES.some(g => g.id === game)) {
    return (
      <div className="stack" style={{ ['--gap' as string]: '1rem' }}>
        <header className="m-head">
          <a href="#/app/play" className="small">
            &larr; All games
          </a>
        </header>
        {game !== 'room' && hubPicker}
        {game === 'maze' && <VerseMaze hubId={hubId} view={view} onDone={onDone} />}
        {game === 'quiz' && <SundayQuiz hubId={hubId} view={view} onDone={onDone} />}
        {game === 'bingo' && <ConnectBingo hubId={hubId} view={view} onDone={onDone} />}
        {game === 'room' && <HubRoom hubId={hubId} />}
      </div>
    );
  }

  const myHub = view?.hubs.find(h => h.id === hubId);
  return (
    <div className="stack" style={{ ['--gap' as string]: '1rem' }}>
      <header className="m-head">
        <h1>Play</h1>
        <p>Four short games that bring TWB closer: play on your own, with a friend, or with your whole hub. Every game scores for your hub in the Hub Cup.</p>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!view && !error ? (
        <Skeleton lines={6} />
      ) : (
        <>
          {view && (
            <div className="play-stats">
              <div>
                <span className="mono big">{view.me.week}</span>
                <span className="tiny muted">my points this week</span>
              </div>
              <div>
                <span className="mono big">{view.me.month}</span>
                <span className="tiny muted">this month</span>
              </div>
              {myHub && (
                <div className={myHub.playedToday ? 'streak on' : 'streak'}>
                  <span className="mono big">
                    <Fire aria-hidden="true" weight="fill" /> {myHub.streak}
                  </span>
                  <span className="tiny muted">{myHub.playedToday ? `${myHub.name}: played today, streak safe` : `${myHub.name}: play today to keep the streak`}</span>
                </div>
              )}
            </div>
          )}
          {hubPicker}
          {view && !view.hubs.length && (
            <p className="notice">
              Join a hub to score for it. <a href="#/app/hubs">Find your hub</a>
            </p>
          )}
          <ul className="game-grid">
            {GAMES.map(g => {
              const Icon = ICONS[g.id];
              const done =
                g.id === 'quiz' && view?.me.quiz
                  ? `Played this week: ${view.me.quiz.correct} right`
                  : g.id === 'maze' && view
                    ? `${Math.max(0, view.me.mazeScoredPerDay - view.me.mazeToday)} scoring run${view.me.mazeScoredPerDay - view.me.mazeToday === 1 ? '' : 's'} left today`
                    : g.id === 'bingo' && view?.me.bingoTicks.length
                      ? `${view.me.bingoTicks.length} of 9 ticked this week`
                      : null;
              return (
                <li key={g.id}>
                  <a className={`game-tile ${g.id}`} href={`#/app/play?g=${g.id}`}>
                    <Icon size={28} aria-hidden="true" />
                    <strong>{g.name}</strong>
                    <span className="small">{g.blurb}</span>
                    <span className="tiny mono">{done ?? (g.offline ? 'Works offline' : 'Live, needs a signal')}</span>
                  </a>
                </li>
              );
            })}
          </ul>
          {view && <Leaderboard view={view} onHide={on => void hide(on)} />}
          <p className="tiny muted">
            <Lightning aria-hidden="true" /> Ideas from ZapX: a maze that is the same for everyone today, links to beat a friend's time, team streaks, a monthly
            cup and live rooms with a code. Verses are from the King James Version.
          </p>
        </>
      )}
    </div>
  );
}
