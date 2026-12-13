import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Books,
  Broadcast,
  Cards,
  Crown,
  Fire,
  GridNine,
  HandHeart,
  IdentificationCard,
  Lightning,
  ListChecks,
  Path,
  Question,
  ShareNetwork,
  TextAa,
  Trophy,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentRoute, type ApiError } from '../api';
import { Skeleton } from '../ui';
import {
  BINGO_LINE_POINTS,
  BINGO_TILE_POINTS,
  BOOKS_BONUS,
  BOOKS_PER_PIECE,
  BUILDER_BONUS,
  BUILDER_PER_PIECE,
  DARE_POINTS,
  GAMES,
  PAIRS_COUNT,
  ROOM_SECONDS,
  TF_POINTS,
  TF_SECONDS,
  WHO_POINTS,
  bingoCard,
  bingoPoints,
  booksFor,
  builderFor,
  canMove,
  dareFor,
  isDailyGame,
  makeMaze,
  pairsFor,
  quizFor,
  truefalseFor,
  whoFor,
  type DailyGameId,
  type GameId,
} from '../../shared/games';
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
    /** v1.12: the first go at each daily game today, if any. */
    daily?: Partial<Record<DailyGameId, ({ points: number } & Record<string, number | boolean>) | null>>;
    hideOnBoard: boolean;
  };
  cup: { id: string; name: string; points: number; players: number; streak: number; mine: boolean; rank: number }[];
  board: { week: Board; month: Board };
  sample: boolean;
}

const ICONS: Record<GameId, typeof Path> = {
  maze: Path,
  quiz: Question,
  bingo: GridNine,
  room: Broadcast,
  builder: TextAa,
  who: IdentificationCard,
  pairs: Cards,
  books: Books,
  truefalse: ListChecks,
  dare: HandHeart,
};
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

// ---------- v1.12: the six daily games ----------
// Each is built from today's date, the same for everyone, and works with no signal. The server rebuilds the game
// from the day and scores what the phone sends; only the first go each day counts.

interface GameProps {
  hubId: string | null;
  view: GamesView | null;
  onDone: (v?: GamesView) => void;
}

type Outcome = { points: number; note?: string | null; queued?: boolean };

/** Sends a finished daily game and keeps the result for the screen. */
function useDaily(game: DailyGameId, { hubId, onDone }: GameProps) {
  const [result, setResult] = useState<Outcome | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const send = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setError(undefined);
      try {
        const r = await sendPlay({ game, hubId, ...body });
        setResult({ points: r.points, note: r.note, queued: r.queued });
        if (r.view) onDone(r.view);
      } catch (e) {
        setError(memberError(e));
      } finally {
        setBusy(false);
      }
    },
    [game, hubId, onDone]
  );
  return { result, error, busy, send };
}

function PlayedToday({ view, game }: { view: GamesView | null; game: DailyGameId }) {
  const first = view?.me.daily?.[game];
  if (!first) return null;
  return <p className="small muted">You played today (+{first.points}). Play again for fun; only the first go each day scores.</p>;
}

function DailyEnd({ result, error }: { result: Outcome | null; error?: string }) {
  return (
    <>
      {result && <Result points={result.points} note={result.note} queued={result.queued} />}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <a className="btn" href="#/app/play">
          Back to games
        </a>
      )}
    </>
  );
}

/** Put things in order by tapping them: used by Verse Builder and Books in Order. */
function OrderPuzzle({
  items,
  shown,
  done,
  busy,
  onCheck,
  label,
}: {
  items: string[];
  shown: number[];
  done: boolean;
  busy: boolean;
  onCheck: (order: number[]) => void;
  label: string;
}) {
  const [placed, setPlaced] = useState<number[]>([]);
  const left = shown.filter(i => !placed.includes(i));
  return (
    <>
      <ol className="order-line" aria-label={`Your ${label}`}>
        {items.map((_, slot) => {
          const v = placed[slot];
          const state = done && v !== undefined ? (v === slot ? ' right' : ' wrong') : '';
          return (
            <li key={slot}>
              {v === undefined ? (
                <span className="order-slot" aria-hidden="true">
                  {slot + 1}
                </span>
              ) : (
                <button type="button" className={`order-piece placed${state}`} disabled={done} onClick={() => setPlaced(p => p.filter(x => x !== v))} aria-label={`${items[v]}, place ${slot + 1}. Tap to take back`}>
                  {items[v]}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {!done && (
        <div className="order-pool" role="group" aria-label="Pieces to place">
          {left.map(i => (
            <button key={i} type="button" className="order-piece" onClick={() => setPlaced(p => [...p, i])}>
              {items[i]}
            </button>
          ))}
        </div>
      )}
      {!done && (
        <button type="button" className="btn primary" disabled={busy || placed.length !== items.length} onClick={() => onCheck(placed)}>
          {placed.length === items.length ? 'Check my order' : `Place ${items.length - placed.length} more`}
        </button>
      )}
      {done && placed.some((v, i) => v !== i) && (
        <p className="small">
          The right order: <strong>{items.join(' → ')}</strong>
        </p>
      )}
    </>
  );
}

function VerseBuilder(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const verse = useMemo(() => builderFor(day), [day]);
  const { result, error, busy, send } = useDaily('builder', props);
  const [checked, setChecked] = useState(false);
  return (
    <section className="m-card game-card" aria-labelledby="builder-t">
      <h2 id="builder-t">Verse Builder</h2>
      <PlayedToday view={props.view} game="builder" />
      <p className="small muted">
        Tap the pieces in order to rebuild today's verse, {verse.ref}. Tap a placed piece to take it back. {BUILDER_PER_PIECE} points for each piece in the right place,{' '}
        {BUILDER_BONUS} more for the whole verse.
      </p>
      <OrderPuzzle
        label="verse"
        items={verse.pieces}
        shown={verse.shown}
        done={checked}
        busy={busy}
        onCheck={order => {
          setChecked(true);
          void send({ order });
        }}
      />
      {checked && <p className="verse-line">{verse.pieces.join(' ')} <span className="tiny muted block">{verse.ref}, KJV</span></p>}
      <DailyEnd result={result} error={error} />
    </section>
  );
}

function BooksInOrder(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const set = useMemo(() => booksFor(day), [day]);
  const { result, error, busy, send } = useDaily('books', props);
  const [checked, setChecked] = useState(false);
  return (
    <section className="m-card game-card" aria-labelledby="books-t">
      <h2 id="books-t">Books in Order</h2>
      <PlayedToday view={props.view} game="books" />
      <p className="small muted">
        Tap these six books in the order they come in the Bible, Genesis first. {BOOKS_PER_PIECE} points for each one in the right place, {BOOKS_BONUS} more for all six.
      </p>
      <OrderPuzzle
        label="order"
        items={set.books}
        shown={set.shown}
        done={checked}
        busy={busy}
        onCheck={order => {
          setChecked(true);
          void send({ order });
        }}
      />
      <DailyEnd result={result} error={error} />
    </section>
  );
}

function WhoAmI(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const person = useMemo(() => whoFor(day), [day]);
  const { result, error, busy, send } = useDaily('who', props);
  const [clues, setClues] = useState(1);
  const [guess, setGuess] = useState<number | null>(null);
  return (
    <section className="m-card game-card" aria-labelledby="who-t">
      <h2 id="who-t">Who Am I?</h2>
      <PlayedToday view={props.view} game="who" />
      <p className="small muted">
        A right guess scores {WHO_POINTS[0]} after one clue, {WHO_POINTS[1]} after two and {WHO_POINTS[2]} after three. A wrong guess scores nothing.
      </p>
      <ol className="who-clues" aria-live="polite">
        {person.clues.slice(0, clues).map(c => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {guess === null && clues < 3 && (
        <button type="button" className="btn" onClick={() => setClues(c => c + 1)}>
          Show another clue
        </button>
      )}
      <div className="quiz-options" role="group" aria-label="Who am I?">
        {person.options.map((o, n) => (
          <button
            key={o}
            type="button"
            className={`btn quiz-option${guess !== null ? (n === person.answer ? ' right' : n === guess ? ' wrong' : '') : ''}`}
            disabled={guess !== null || busy}
            aria-pressed={guess === n}
            onClick={() => {
              setGuess(n);
              void send({ guess: n, clues });
            }}
          >
            {o}
          </button>
        ))}
      </div>
      {guess !== null && (
        <p className={guess === person.answer ? 'notice good' : 'notice'} role="status">
          {guess === person.answer ? 'Right. ' : `It was ${person.options[person.answer]}. `}
          Read it in {person.ref}.
        </p>
      )}
      <DailyEnd result={result} error={error} />
    </section>
  );
}

function PairsGame(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const cards = useMemo(() => pairsFor(day), [day]);
  const { result, error, busy, send } = useDaily('pairs', props);
  const [flips, setFlips] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const turns = Math.floor(flips.length / 2);
  const done = found.length === cards.length;

  function flip(i: number) {
    if (done || busy || found.includes(i) || open.includes(i) || open.length === 2) return;
    const start = startedAt ?? Date.now();
    if (!startedAt) setStartedAt(start);
    const nextFlips = [...flips, i];
    setFlips(nextFlips);
    if (open.length === 0) {
      setOpen([i]);
      return;
    }
    const a = open[0];
    setOpen([a, i]);
    if (cards[a].pair === cards[i].pair) {
      const nextFound = [...found, a, i];
      setFound(nextFound);
      setOpen([]);
      if (nextFound.length === cards.length) void send({ flips: nextFlips, seconds: Math.round((Date.now() - start) / 100) / 10 });
    } else {
      window.setTimeout(() => setOpen([]), 900);
    }
  }

  return (
    <section className="m-card game-card" aria-labelledby="pairs-t">
      <h2 id="pairs-t">Pairs</h2>
      <PlayedToday view={props.view} game="pairs" />
      <p className="small muted">
        Turn two cards at a time to match people who stood by each other. All {PAIRS_COUNT} pairs in {PAIRS_COUNT} turns scores 30; each extra turn costs 2.
      </p>
      <p className="maze-meta">
        <span className="mono">
          {turns} turn{turns === 1 ? '' : 's'}
        </span>
        <span className="mono">
          {found.length / 2}/{PAIRS_COUNT} pairs
        </span>
      </p>
      <div className="pairs-board" role="group" aria-label="Cards">
        {cards.map((c, i) => {
          const up = found.includes(i) || open.includes(i);
          return (
            <button
              key={i}
              type="button"
              className={`pair-card${up ? ' up' : ''}${found.includes(i) ? ' found' : ''}`}
              aria-label={up ? c.name : `Card ${i + 1}, face down`}
              aria-pressed={up}
              disabled={found.includes(i)}
              onClick={() => flip(i)}
            >
              {up ? c.name : '?'}
            </button>
          );
        })}
      </div>
      {done && (
        <p className="notice good" role="status">
          All {PAIRS_COUNT} pairs in {turns} turns.
        </p>
      )}
      <DailyEnd result={result} error={error} />
    </section>
  );
}

function TrueOrFalse(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const qs = useMemo(() => truefalseFor(day), [day]);
  const { result, error, send } = useDaily('truefalse', props);
  const [answers, setAnswers] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [over, setOver] = useState(false);
  const left = startedAt ? Math.max(0, TF_SECONDS - Math.floor((now - startedAt) / 1000)) : TF_SECONDS;
  const i = answers.length;

  const finish = useCallback(
    (all: number[]) => {
      setOver(true);
      void send({ answers: qs.map((_, n) => all[n] ?? -1) });
    },
    [qs, send]
  );

  useEffect(() => {
    if (!startedAt || over) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt, over]);

  useEffect(() => {
    if (startedAt && !over && left === 0) finish(answers);
  }, [left, startedAt, over, answers, finish]);

  function answer(v: number) {
    const next = [...answers, v];
    setAnswers(next);
    if (next.length === qs.length) finish(next);
  }

  const correct = qs.filter((q, n) => answers[n] === (q.t ? 1 : 0)).length;
  return (
    <section className="m-card game-card" aria-labelledby="tf-t">
      <h2 id="tf-t">True or False</h2>
      <PlayedToday view={props.view} game="truefalse" />
      {!startedAt ? (
        <>
          <p className="small muted">
            {qs.length} statements, {TF_SECONDS} seconds. {TF_POINTS} points for each right answer. Ready?
          </p>
          <button type="button" className="btn primary" onClick={() => setStartedAt(Date.now())}>
            Start the clock
          </button>
        </>
      ) : !over ? (
        <>
          <p className="maze-meta">
            <span className="mono">{left}s left</span>
            <span className="mono">
              {i + 1}/{qs.length}
            </span>
          </p>
          <h3 className="quiz-q">{qs[i].s}</h3>
          <div className="tf-buttons">
            <button type="button" className="btn tf-true" onClick={() => answer(1)}>
              True
            </button>
            <button type="button" className="btn tf-false" onClick={() => answer(0)}>
              False
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="big-score">
            {correct} / {qs.length}
          </p>
          <ol className="tf-review">
            {qs.map((q, n) => (
              <li key={q.id} className={answers[n] === (q.t ? 1 : 0) ? 'right' : 'wrong'}>
                <strong>{q.t ? 'True' : 'False'}:</strong> {q.s} <span className="tiny muted">{q.note}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <DailyEnd result={result} error={error} />
    </section>
  );
}

function DailyDare(props: GameProps) {
  const day = props.view?.today ?? lagosToday();
  const dare = dareFor(day);
  const { result, error, busy, send } = useDaily('dare', props);
  const did = Boolean(props.view?.me.daily?.dare) || Boolean(result);
  return (
    <section className="m-card game-card" aria-labelledby="dare-t">
      <h2 id="dare-t">Daily Dare</h2>
      <p className="dare-text">{dare}</p>
      <p className="small muted">The same dare for everyone at TWB today. Do it for real, then tick it: {DARE_POINTS} points for your hub. Nothing about who you reached is saved.</p>
      {did && !result ? (
        <p className="notice good">Done today. A new dare comes tomorrow.</p>
      ) : (
        !result && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => void send({})}>
            <HandHeart aria-hidden="true" /> I did it
          </button>
        )
      )}
      <DailyEnd result={result} error={error} />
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
        {game === 'builder' && <VerseBuilder hubId={hubId} view={view} onDone={onDone} />}
        {game === 'who' && <WhoAmI hubId={hubId} view={view} onDone={onDone} />}
        {game === 'pairs' && <PairsGame hubId={hubId} view={view} onDone={onDone} />}
        {game === 'books' && <BooksInOrder hubId={hubId} view={view} onDone={onDone} />}
        {game === 'truefalse' && <TrueOrFalse hubId={hubId} view={view} onDone={onDone} />}
        {game === 'dare' && <DailyDare hubId={hubId} view={view} onDone={onDone} />}
      </div>
    );
  }

  const myHub = view?.hubs.find(h => h.id === hubId);
  return (
    <div className="stack" style={{ ['--gap' as string]: '1rem' }}>
      <header className="m-head">
        <h1>Play</h1>
        <p>Ten short games that bring TWB closer: play on your own, with a friend, or with your whole hub. Six are new every day. Every game scores for your hub in the Hub Cup.</p>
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
          {(
            [
              ['New every day', GAMES.filter(g => isDailyGame(g.id))],
              ['Weekly and live', GAMES.filter(g => !isDailyGame(g.id))],
            ] as const
          ).map(([title, list]) => (
            <section key={title} className="game-group" aria-label={title}>
              <h2 className="game-group-t">{title}</h2>
              <ul className="game-grid">
                {list.map(g => {
                  const Icon = ICONS[g.id];
                  const done =
                    g.id === 'quiz' && view?.me.quiz
                      ? `Played this week: ${view.me.quiz.correct} right`
                      : g.id === 'maze' && view
                        ? `${Math.max(0, view.me.mazeScoredPerDay - view.me.mazeToday)} scoring run${view.me.mazeScoredPerDay - view.me.mazeToday === 1 ? '' : 's'} left today`
                        : g.id === 'bingo' && view?.me.bingoTicks.length
                          ? `${view.me.bingoTicks.length} of 9 ticked this week`
                          : isDailyGame(g.id) && view?.me.daily?.[g.id]
                            ? `Played today: +${view.me.daily[g.id]!.points}`
                            : isDailyGame(g.id)
                              ? 'New today, works offline'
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
            </section>
          ))}
          {view && <Leaderboard view={view} onHide={on => void hide(on)} />}
          <p className="tiny muted">
            <Lightning aria-hidden="true" /> Ideas from ZapX: a maze that is the same for everyone today, links to beat a friend's time, team streaks, a monthly
            cup, live rooms with a code and daily puzzles everyone shares. Verses and facts are from the King James Version.
          </p>
        </>
      )}
    </div>
  );
}
