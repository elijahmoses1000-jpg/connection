// Church games for the member app (v1.9). Shared by the browser and the backend, so both score a game the same
// way and the server never trusts a score the phone sends. Free of the SDK so the rules are tested directly in
// test/games.test.ts.
//
// Ideas taken from ZapX (zapx.verionx.org) and adapted for a church: a maze that is different every day and the
// same for everyone that day, a "beat my run" challenge you send to a friend, team streaks (here, the hub), a season
// cup between crews (here, hubs), live rooms joined with a five-letter code, and play that works with no signal.
// Verses are from the King James Version, which is in the public domain.

export type GameId = 'maze' | 'quiz' | 'bingo' | 'room';

export const GAMES: { id: GameId; name: string; blurb: string; offline: boolean }[] = [
  { id: 'maze', name: 'Verse Maze', blurb: "Collect the words of today's verse in order. Same maze for everyone today: send a friend your time to beat.", offline: true },
  { id: 'quiz', name: 'Sunday Quiz', blurb: 'Five questions on the Bible and life at TWB. A new set every week.', offline: true },
  { id: 'bingo', name: 'Connect Bingo', blurb: 'Nine small ways to know people this week. Tick what you did; a line scores extra for your hub.', offline: true },
  { id: 'room', name: 'Hub Room', blurb: 'A live quiz for your hub meeting or your table at lunch. One phone hosts, everyone joins with a code.', offline: false },
];

export const gameName = (id: string) => GAMES.find(g => g.id === id)?.name ?? id;

// ---------- Seeded randomness ----------

/** A 32-bit seed from any text. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: small, fast and the same on every device. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- Verse Maze ----------

/** Short verses about belonging together (KJV, public domain). Each is split into the pieces the maze hides. */
export const MAZE_VERSES: { ref: string; pieces: string[] }[] = [
  { ref: 'Psalm 133:1', pieces: ['Behold,', 'how good', 'and how pleasant', 'it is for brethren', 'to dwell together', 'in unity!'] },
  { ref: 'Ecclesiastes 4:9', pieces: ['Two', 'are better', 'than one;', 'because they have', 'a good reward', 'for their labour.'] },
  { ref: 'Romans 12:10', pieces: ['Be kindly', 'affectioned', 'one to another', 'with', 'brotherly', 'love;'] },
  { ref: 'Galatians 6:2', pieces: ['Bear ye', "one another's", 'burdens,', 'and so fulfil', 'the law', 'of Christ.'] },
  { ref: 'Hebrews 10:24', pieces: ['And let us', 'consider', 'one another', 'to provoke', 'unto love', 'and to good works:'] },
  { ref: 'John 13:34', pieces: ['A new commandment', 'I give unto you,', 'That ye love', 'one another;', 'as I have', 'loved you,'] },
  { ref: '1 Thessalonians 5:11', pieces: ['Wherefore', 'comfort yourselves', 'together,', 'and edify', 'one another,', 'even as also ye do.'] },
  { ref: 'Romans 15:7', pieces: ['Wherefore', 'receive ye', 'one another,', 'as Christ', 'also received us', 'to the glory of God.'] },
];

export const MAZE_SIZE = 9;

/** Wall bits on each cell. */
export const N = 1, E = 2, S = 4, W = 8;

export interface Maze {
  seed: string;
  size: number;
  /** cells[y * size + x] holds the wall bits still standing. */
  cells: number[];
  verse: { ref: string; pieces: string[] };
  /** Where each piece of the verse lies, in order. */
  pieces: { x: number; y: number }[];
  start: { x: number; y: number };
}

/** Today's maze (or a friend's, from their seed). A recursive backtracker, as in ZapX: long corridors, real dead ends. */
export function makeMaze(seed: string, size = MAZE_SIZE): Maze {
  const rand = rng(seedOf(`maze|${seed}`));
  const cells = new Array<number>(size * size).fill(N | E | S | W);
  const seen = new Array<boolean>(size * size).fill(false);
  const stack: [number, number][] = [[0, 0]];
  seen[0] = true;
  const steps: [number, number, number, number][] = [
    [0, -1, N, S],
    [1, 0, E, W],
    [0, 1, S, N],
    [-1, 0, W, E],
  ];
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const open = steps.filter(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < size && ny < size && !seen[ny * size + nx];
    });
    if (!open.length) {
      stack.pop();
      continue;
    }
    const [dx, dy, wall, back] = open[Math.floor(rand() * open.length)];
    const nx = x + dx;
    const ny = y + dy;
    cells[y * size + x] &= ~wall;
    cells[ny * size + nx] &= ~back;
    seen[ny * size + nx] = true;
    stack.push([nx, ny]);
  }
  // A few extra openings so there is more than one way round (ZapX's "loops everywhere", toned down).
  for (let i = 0; i < Math.floor(size / 2); i++) {
    const x = 1 + Math.floor(rand() * (size - 2));
    const y = 1 + Math.floor(rand() * (size - 2));
    const [dx, dy, wall, back] = steps[Math.floor(rand() * 4)];
    cells[y * size + x] &= ~wall;
    cells[(y + dy) * size + (x + dx)] &= ~back;
  }
  const verse = MAZE_VERSES[seedOf(`verse|${seed}`) % MAZE_VERSES.length];
  const spots = shuffled(
    Array.from({ length: size * size }, (_, i) => ({ x: i % size, y: Math.floor(i / size) })).filter(p => p.x + p.y > 2),
    rand
  ).slice(0, verse.pieces.length);
  return { seed, size, cells, verse, pieces: spots, start: { x: 0, y: 0 } };
}

/** Can the player step from (x, y) in this direction? */
export function canMove(m: Maze, x: number, y: number, dir: 'up' | 'down' | 'left' | 'right'): boolean {
  const wall = { up: N, right: E, down: S, left: W }[dir];
  return (m.cells[y * m.size + x] & wall) === 0;
}

/** The fewest steps that collect every piece in order: the server's floor for an honest time. */
export function shortestRun(m: Maze): number {
  const dist = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const seen = new Map<number, number>([[from.y * m.size + from.x, 0]]);
    const queue = [from];
    while (queue.length) {
      const c = queue.shift()!;
      const d = seen.get(c.y * m.size + c.x)!;
      if (c.x === to.x && c.y === to.y) return d;
      for (const [dir, dx, dy] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]] as const) {
        if (!canMove(m, c.x, c.y, dir)) continue;
        const k = (c.y + dy) * m.size + c.x + dx;
        if (seen.has(k)) continue;
        seen.set(k, d + 1);
        queue.push({ x: c.x + dx, y: c.y + dy });
      }
    }
    return 0;
  };
  let total = 0;
  let at = m.start;
  for (const p of m.pieces) {
    total += dist(at, p);
    at = p;
  }
  return total;
}

/** Faster runs score more, from 5 to 30 points. A run quicker than a person can move scores nothing. */
export function mazePoints(seconds: number, minSteps: number): number {
  if (!Number.isFinite(seconds) || seconds < minSteps * 0.12) return 0;
  return Math.max(5, Math.min(30, Math.round(40 - seconds / 2)));
}

/** Plays a day that count for points. More are welcome; they just score nothing. */
export const MAZE_SCORED_PER_DAY = 3;

// ---------- Sunday Quiz ----------

export interface QuizQuestion {
  id: string;
  q: string;
  options: string[];
  answer: number;
  /** One line shown after answering. */
  note: string;
}

export const QUIZ_BANK: QuizQuestion[] = [
  { id: 'twb-sunday', q: 'What time does the Sunday Celebration Service start at TWB?', options: ['8:00am', '9:00am', '10:00am', '11:30am'], answer: 2, note: 'Sundays at 10:00am in Ikoyi.' },
  { id: 'twb-midweek', q: 'When is the Midweek Prayer Service?', options: ['Tuesday 6:00pm', 'Wednesday 6:30pm', 'Thursday 7:00pm', 'Friday 6:30pm'], answer: 1, note: 'Wednesdays at 6:30pm.' },
  { id: 'twb-redcarpet', q: 'Which TWB team welcomes first-timers and follows up with them?', options: ['Red Carpet', 'Brook Kids', 'The Choir', 'Ushering'], answer: 0, note: 'Red Carpet calls first-timers within days of their first Sunday.' },
  { id: 'twb-area', q: 'In which part of Lagos is The WaterBrook Church?', options: ['Yaba', 'Ikeja', 'Ikoyi', 'Surulere'], answer: 2, note: 'TWB meets in Ikoyi.' },
  { id: 'b-psalm133', q: '"Behold, how good and how pleasant it is for brethren to dwell together in..." what?', options: ['peace', 'unity', 'love', 'joy'], answer: 1, note: 'Psalm 133:1.' },
  { id: 'b-two', q: 'Ecclesiastes 4:9 says "Two are better than..."', options: ['three', 'none', 'one', 'many'], answer: 2, note: '"...because they have a good reward for their labour."' },
  { id: 'b-acts2', q: 'In Acts 2, the first believers met daily, broke bread from house to house and ate with...', options: ['gladness', 'fear', 'silence', 'strangers'], answer: 0, note: 'Acts 2:46: "with gladness and singleness of heart".' },
  { id: 'b-ruth', q: 'Who said "whither thou goest, I will go; thy people shall be my people"?', options: ['Esther', 'Ruth', 'Naomi', 'Hannah'], answer: 1, note: 'Ruth 1:16, to Naomi.' },
  { id: 'b-barnabas', q: 'Which friend brought Saul (Paul) to the apostles when they were afraid of him?', options: ['Peter', 'Silas', 'Barnabas', 'Timothy'], answer: 2, note: 'Acts 9:27. His name means "son of encouragement".' },
  { id: 'b-zacchaeus', q: 'Jesus invited himself to whose house for a meal?', options: ['Nicodemus', 'Zacchaeus', 'Lazarus', 'Simon the tanner'], answer: 1, note: 'Luke 19:5: "to day I must abide at thy house."' },
  { id: 'b-good-samaritan', q: 'In the parable, who stopped to help the man beaten on the road to Jericho?', options: ['A priest', 'A Levite', 'A Samaritan', 'An innkeeper'], answer: 2, note: 'Luke 10:33.' },
  { id: 'b-hebrews', q: 'Hebrews 10:25 tells us not to forsake what?', options: ['fasting', 'the assembling of ourselves together', 'the law', 'our first love'], answer: 1, note: '"...but exhorting one another."' },
  { id: 'b-david-jonathan', q: 'Whose soul "was knit with the soul of David"?', options: ['Saul', 'Jonathan', 'Samuel', 'Absalom'], answer: 1, note: '1 Samuel 18:1.' },
  { id: 'b-lost-sheep', q: 'How many sheep did the shepherd leave to look for the one that was lost?', options: ['ten', 'forty', 'ninety and nine', 'a thousand'], answer: 2, note: 'Luke 15:4.' },
  { id: 'b-dorcas', q: 'Which woman in Joppa was "full of good works" and made coats for widows?', options: ['Lydia', 'Dorcas', 'Priscilla', 'Phoebe'], answer: 1, note: 'Acts 9:36-39. Also called Tabitha.' },
  { id: 'b-priscilla', q: 'Priscilla and Aquila hosted a church where?', options: ['In their house', 'In a synagogue', 'By a river', 'In a market'], answer: 0, note: 'Romans 16:5.' },
  { id: 'b-love-one-another', q: 'Jesus said all men would know his disciples by what?', options: ['their miracles', 'their love one to another', 'their fasting', 'their clothes'], answer: 1, note: 'John 13:35.' },
  { id: 'b-burdens', q: 'Galatians 6:2: "Bear ye one another\'s..."', options: ['names', 'burdens', 'gifts', 'secrets'], answer: 1, note: '"...and so fulfil the law of Christ."' },
  { id: 'b-hospitality', q: 'Hebrews 13:2: some have entertained whom without knowing it?', options: ['kings', 'prophets', 'angels', 'enemies'], answer: 2, note: '"Be not forgetful to entertain strangers."' },
  { id: 'b-iron', q: 'Proverbs 27:17: iron sharpeneth iron; so a man sharpeneth what?', options: ['his sword', 'the countenance of his friend', 'his mind', 'his tools'], answer: 1, note: 'Friends make each other better.' },
];

export const QUIZ_LENGTH = 5;
export const QUIZ_POINTS = 10;

/** This week's five questions: the same for everyone, different each week. */
export function quizFor(seed: string, length = QUIZ_LENGTH): QuizQuestion[] {
  return shuffled(QUIZ_BANK, rng(seedOf(`quiz|${seed}`))).slice(0, length);
}

/** Scores answers against the week's questions. Unknown or missing answers score nothing. */
export function quizScore(seed: string, answers: unknown): { correct: number; points: number } {
  const qs = quizFor(seed);
  const list = Array.isArray(answers) ? answers : [];
  const correct = qs.filter((q, i) => list[i] === q.answer).length;
  return { correct, points: correct * QUIZ_POINTS };
}

// ---------- Connect Bingo ----------

export const BINGO_TILES: { id: string; text: string }[] = [
  { id: 'hello-new', text: 'Said hello to someone new on Sunday' },
  { id: 'name', text: "Learned the name of someone you didn't know" },
  { id: 'midweek', text: 'Came to the Wednesday midweek service' },
  { id: 'invite', text: 'Invited a friend to church or to a hub' },
  { id: 'sit-with', text: 'Sat with someone sitting alone' },
  { id: 'meal', text: 'Shared a meal or a drink with church people' },
  { id: 'serve', text: 'Served on a team this week' },
  { id: 'check-on', text: 'Checked on someone who missed Sunday' },
  { id: 'hub-post', text: 'Encouraged someone in your hub' },
];

export const BINGO_TILE_POINTS = 5;
export const BINGO_LINE_POINTS = 10;

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** This week's card: the same nine acts, in a fresh order each week. */
export function bingoCard(seed: string): { id: string; text: string }[] {
  return shuffled(BINGO_TILES, rng(seedOf(`bingo|${seed}`)));
}

/** Points for the tiles ticked on this week's card, and how many full lines they make. */
export function bingoPoints(seed: string, ticks: unknown): { tiles: number; lines: number; points: number } {
  const ids = new Set((Array.isArray(ticks) ? ticks : []).filter((t): t is string => typeof t === 'string' && BINGO_TILES.some(b => b.id === t)));
  const card = bingoCard(seed);
  const on = card.map(t => ids.has(t.id));
  const lines = LINES.filter(l => l.every(i => on[i])).length;
  return { tiles: ids.size, lines, points: ids.size * BINGO_TILE_POINTS + lines * BINGO_LINE_POINTS };
}

// ---------- Hub Room (live) ----------

/** Letters and digits that are hard to mix up when read aloud across a room. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function roomCode(rand: () => number = Math.random): string {
  return Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]).join('');
}

const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{5}$`);

export const isRoomCode = (s: unknown): s is string => typeof s === 'string' && CODE_RE.test(s);

export const ROOM_QUESTIONS = 5;
export const ROOM_SECONDS = 20;
export const ROOM_HOURS = 3;

/** A quick answer scores more: 10 points, down to 4 at the buzzer. */
export function roomPoints(correct: boolean, msTaken: number): number {
  if (!correct) return 0;
  const left = Math.max(0, ROOM_SECONDS * 1000 - Math.max(0, msTaken));
  return 4 + Math.round((6 * left) / (ROOM_SECONDS * 1000));
}

// ---------- Hub Cup and streaks ----------

/** Days in a row, ending today or yesterday, on which someone in the hub played. */
export function hubStreak(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  const back = (d: string, n: number) => {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - n);
    return t.toISOString().slice(0, 10);
  };
  let start = set.has(today) ? 0 : set.has(back(today, 1)) ? 1 : -1;
  if (start < 0) return 0;
  let n = 0;
  while (set.has(back(today, start + n))) n++;
  return n;
}

/** The month a play counts towards in the Hub Cup, as YYYY-MM. */
export const cupMonth = (day: string) => day.slice(0, 7);
