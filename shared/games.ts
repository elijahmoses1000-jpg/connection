// Church games for the member app (v1.9). Shared by the browser and the backend, so both score a game the same
// way and the server never trusts a score the phone sends. Free of the SDK so the rules are tested directly in
// test/games.test.ts.
//
// Ideas taken from ZapX (zapx.verionx.org) and adapted for a church: a maze that is different every day and the
// same for everyone that day, a "beat my run" challenge you send to a friend, team streaks (here, the hub), a season
// cup between crews (here, hubs), live rooms joined with a five-letter code, and play that works with no signal.
// Verses are from the King James Version, which is in the public domain.

export type GameId = 'maze' | 'quiz' | 'bingo' | 'room' | 'builder' | 'who' | 'pairs' | 'books' | 'truefalse' | 'dare';

export const GAMES: { id: GameId; name: string; blurb: string; offline: boolean }[] = [
  { id: 'maze', name: 'Verse Maze', blurb: "Collect the words of today's verse in order. Same maze for everyone today: send a friend your time to beat.", offline: true },
  { id: 'quiz', name: 'Sunday Quiz', blurb: 'Five questions on the Bible and life at TWB. A new set every week.', offline: true },
  { id: 'bingo', name: 'Connect Bingo', blurb: 'Nine small ways to know people this week. Tick what you did; a line scores extra for your hub.', offline: true },
  { id: 'room', name: 'Hub Room', blurb: 'A live quiz for your hub meeting or your table at lunch. One phone hosts, everyone joins with a code.', offline: false },
  // v1.12: six daily games. Each is new every day and the same for everyone that day, so a hub can compare notes.
  { id: 'builder', name: 'Verse Builder', blurb: "Put today's verse back together, piece by piece. Learn it on the way.", offline: true },
  { id: 'who', name: 'Who Am I?', blurb: 'Guess the Bible person from their clues. Fewer clues, more points.', offline: true },
  { id: 'pairs', name: 'Pairs', blurb: 'Flip cards to match the people who stood by each other: Ruth and Naomi, David and Jonathan.', offline: true },
  { id: 'books', name: 'Books in Order', blurb: 'Put six books of the Bible in the order they come. A new six every day.', offline: true },
  { id: 'truefalse', name: 'True or False', blurb: 'Eight quick statements on the Bible and TWB, sixty seconds on the clock.', offline: true },
  { id: 'dare', name: 'Daily Dare', blurb: 'One small, real way to reach someone today. Do it, then tick it.', offline: true },
];

/** v1.12: games that change every day; the first go each day scores. */
export const DAILY_GAMES = ['builder', 'who', 'pairs', 'books', 'truefalse', 'dare'] as const;
export type DailyGameId = (typeof DAILY_GAMES)[number];
export const isDailyGame = (id: unknown): id is DailyGameId => typeof id === 'string' && (DAILY_GAMES as readonly string[]).includes(id);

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

// ---------- v1.12: the six daily games ----------
// Each game is built from the day (YYYY-MM-DD), so everyone gets the same one that day and the server can rebuild it
// to score what the phone sends. Facts are from the King James Version; TWB times match the Sunday Quiz.

/** Puts a list into an order that is never already right, so there is always something to do. */
function scrambled<T>(list: readonly T[], rand: () => number): number[] {
  const idx = list.map((_, i) => i);
  for (let tries = 0; tries < 10; tries++) {
    const s = shuffled(idx, rand);
    if (s.some((v, i) => v !== i)) return s;
  }
  return [...idx].reverse();
}

/** Scores an ordering: `order[i]` is the index (in the right order) of what the player put in place i. */
export function orderScore(length: number, order: unknown, perPiece: number, bonus: number): { right: number; points: number } {
  const list = Array.isArray(order) ? order : [];
  const valid = list.length === length && new Set(list).size === length && list.every(v => Number.isInteger(v) && v >= 0 && v < length);
  if (!valid) return { right: 0, points: 0 };
  const right = list.filter((v, i) => v === i).length;
  return { right, points: right * perPiece + (right === length ? bonus : 0) };
}

// Verse Builder

export const BUILDER_VERSES: { ref: string; pieces: string[] }[] = [
  ...MAZE_VERSES,
  { ref: 'Proverbs 17:17', pieces: ['A friend', 'loveth', 'at all times,', 'and a brother', 'is born', 'for adversity.'] },
  { ref: 'Philippians 2:4', pieces: ['Look not', 'every man', 'on his own things,', 'but every man', 'also on the things', 'of others.'] },
  { ref: 'Colossians 3:13', pieces: ['Forbearing one another,', 'and forgiving', 'one another,', 'if any man', 'have a quarrel', 'against any:'] },
  { ref: 'Acts 2:46', pieces: ['And they,', 'continuing daily', 'with one accord', 'in the temple,', 'and breaking bread', 'from house to house,'] },
  { ref: '1 John 4:7', pieces: ['Beloved,', 'let us love', 'one another:', 'for love', 'is', 'of God;'] },
  { ref: 'Matthew 18:20', pieces: ['For where', 'two or three', 'are gathered together', 'in my name,', 'there am I', 'in the midst of them.'] },
];
export const BUILDER_PER_PIECE = 3;
export const BUILDER_BONUS = 7;

/** Today's verse and the order its pieces are shown in. Never the same verse as today's maze. */
export function builderFor(day: string): { ref: string; pieces: string[]; shown: number[] } {
  const maze = MAZE_VERSES[seedOf(`verse|${day}`) % MAZE_VERSES.length].ref;
  let n = seedOf(`builder|${day}`) % BUILDER_VERSES.length;
  if (BUILDER_VERSES[n].ref === maze) n = (n + 1) % BUILDER_VERSES.length;
  const verse = BUILDER_VERSES[n];
  return { ...verse, shown: scrambled(verse.pieces, rng(seedOf(`builder-order|${day}`))) };
}

export const builderScore = (day: string, order: unknown) => orderScore(builderFor(day).pieces.length, order, BUILDER_PER_PIECE, BUILDER_BONUS);

// Who Am I?

export const WHO_BANK: { id: string; clues: [string, string, string]; options: [string, string, string, string]; answer: number; ref: string }[] = [
  { id: 'ruth', clues: ['I was a widow from Moab.', 'I gleaned barley in the fields of Boaz.', 'I told my mother-in-law: "thy people shall be my people".'], options: ['Esther', 'Ruth', 'Naomi', 'Rahab'], answer: 1, ref: 'Ruth 1-2' },
  { id: 'barnabas', clues: ['I sold land and laid the money at the apostles’ feet.', 'The apostles called me "the son of consolation".', 'I brought Saul to the apostles when they were afraid of him.'], options: ['Silas', 'Stephen', 'Barnabas', 'Timothy'], answer: 2, ref: 'Acts 4:36-37; 9:27' },
  { id: 'dorcas', clues: ['I lived in Joppa.', 'I made coats and garments for the widows.', 'Peter prayed, and I opened my eyes again.'], options: ['Lydia', 'Martha', 'Phoebe', 'Dorcas'], answer: 3, ref: 'Acts 9:36-41' },
  { id: 'zacchaeus', clues: ['I was chief among the publicans, and rich.', 'I was little of stature.', 'I climbed a sycomore tree to see Jesus pass.'], options: ['Zacchaeus', 'Matthew', 'Nicodemus', 'Bartimaeus'], answer: 0, ref: 'Luke 19:1-6' },
  { id: 'lydia', clues: ['I was a seller of purple, from Thyatira.', 'I heard Paul speak by a river outside Philippi.', 'I said: "come into my house, and abide there".'], options: ['Priscilla', 'Lydia', 'Dorcas', 'Mary'], answer: 1, ref: 'Acts 16:14-15' },
  { id: 'jonathan', clues: ['My father was the first king of Israel.', 'I gave my friend my robe, my sword and my bow.', 'My soul was knit with the soul of David.'], options: ['Absalom', 'Solomon', 'Jonathan', 'Samuel'], answer: 2, ref: '1 Samuel 18:1-4' },
  { id: 'nehemiah', clues: ['I was cupbearer to the king of Persia.', 'I wept when I heard the wall of Jerusalem was broken down.', 'The people built the wall together in fifty and two days.'], options: ['Ezra', 'Daniel', 'Joseph', 'Nehemiah'], answer: 3, ref: 'Nehemiah 1:1-4; 6:15' },
  { id: 'joseph', clues: ['I had eleven brothers.', 'My brothers sold me, and I was taken to Egypt.', 'Years later I forgave them and fed their families.'], options: ['Joseph', 'Benjamin', 'Moses', 'Jacob'], answer: 0, ref: 'Genesis 37; 45; 50' },
  { id: 'priscilla', clues: ['My husband and I made tents.', 'Paul lived and worked with us in Corinth.', 'A church met in our house.'], options: ['Phoebe', 'Lydia', 'Priscilla', 'Eunice'], answer: 2, ref: 'Acts 18:2-3; Romans 16:3-5' },
  { id: 'andrew', clues: ['I was a fisherman.', 'I brought my brother Simon to Jesus.', 'I found a lad with five barley loaves and two small fishes.'], options: ['Philip', 'Andrew', 'James', 'John'], answer: 1, ref: 'John 1:40-42; 6:8-9' },
  { id: 'hannah', clues: ['I prayed so long at the temple that Eli thought I was drunk.', 'I asked the Lord for a son.', 'I lent my son Samuel to the Lord as long as he lived.'], options: ['Sarah', 'Rachel', 'Elisabeth', 'Hannah'], answer: 3, ref: '1 Samuel 1' },
  { id: 'elisha', clues: ['I was ploughing with twelve yoke of oxen when I was called.', 'I asked for a double portion of my master’s spirit.', 'I took up the mantle of Elijah.'], options: ['Elisha', 'Gehazi', 'Jonah', 'Isaiah'], answer: 0, ref: '1 Kings 19:19; 2 Kings 2' },
];
export const WHO_POINTS = [25, 15, 10] as const;

export const whoFor = (day: string) => WHO_BANK[seedOf(`who|${day}`) % WHO_BANK.length];

/** A right guess scores more with fewer clues shown; a wrong guess scores nothing. */
export function whoScore(day: string, guess: unknown, clues: unknown): { right: boolean; points: number } {
  const p = whoFor(day);
  const used = typeof clues === 'number' && Number.isInteger(clues) ? Math.min(3, Math.max(1, clues)) : 3;
  const right = guess === p.answer;
  return { right, points: right ? WHO_POINTS[used - 1] : 0 };
}

// Pairs

export const PAIR_BANK: [string, string][] = [
  ['Ruth', 'Naomi'],
  ['David', 'Jonathan'],
  ['Paul', 'Barnabas'],
  ['Priscilla', 'Aquila'],
  ['Mary', 'Martha'],
  ['Moses', 'Aaron'],
  ['Elijah', 'Elisha'],
  ['Peter', 'Andrew'],
  ['Abraham', 'Sarah'],
  ['Esther', 'Mordecai'],
  ['Jacob', 'Esau'],
  ['Elisabeth', 'Zacharias'],
];
export const PAIRS_COUNT = 6;

/** Today's twelve cards. `pair` says which pair a card belongs to. */
export function pairsFor(day: string): { name: string; pair: number }[] {
  const rand = rng(seedOf(`pairs|${day}`));
  const chosen = shuffled(PAIR_BANK, rand).slice(0, PAIRS_COUNT);
  return shuffled(
    chosen.flatMap((p, i) => [
      { name: p[0], pair: i },
      { name: p[1], pair: i },
    ]),
    rand
  );
}

/** Replays the cards turned, two at a time. Every pair found in the fewest turns scores 30; each extra turn costs 2. */
export function pairsScore(day: string, flips: unknown, seconds: unknown): { done: boolean; turns: number; points: number } {
  const cards = pairsFor(day);
  const list = Array.isArray(flips) ? flips : [];
  const found = new Set<number>();
  let turns = 0;
  for (let i = 0; i + 1 < list.length; i += 2) {
    const a = list[i];
    const b = list[i + 1];
    if (![a, b].every(v => Number.isInteger(v) && v >= 0 && v < cards.length) || a === b || found.has(a) || found.has(b)) return { done: false, turns, points: 0 };
    turns++;
    if (cards[a].pair === cards[b].pair) found.add(a).add(b);
  }
  const done = found.size === cards.length;
  const secs = typeof seconds === 'number' ? seconds : 0;
  if (!done || secs < turns * 0.6) return { done, turns, points: 0 };
  return { done, turns, points: Math.max(5, 30 - 2 * (turns - PAIRS_COUNT)) };
}

// Books in Order

export const BIBLE_BOOKS = [
  'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel', '1 Kings', '2 Kings',
  '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah',
  'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah',
  'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians',
  'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews',
  'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation',
] as const;
export const BOOKS_COUNT = 6;
export const BOOKS_PER_PIECE = 4;
export const BOOKS_BONUS = 6;

/** Today's six books, in Bible order, and the order they are shown in. */
export function booksFor(day: string): { books: string[]; shown: number[] } {
  const rand = rng(seedOf(`books|${day}`));
  const picked = shuffled(BIBLE_BOOKS.map((_, i) => i), rand)
    .slice(0, BOOKS_COUNT)
    .sort((a, b) => a - b);
  const books = picked.map(i => BIBLE_BOOKS[i]);
  return { books, shown: scrambled(books, rand) };
}

/** Every day has six books, so the day is only needed to keep the call the same as the other games. */
export const booksScore = (_day: string, order: unknown) => orderScore(BOOKS_COUNT, order, BOOKS_PER_PIECE, BOOKS_BONUS);

// True or False

export const TF_BANK: { id: string; s: string; t: boolean; note: string }[] = [
  { id: 'jonah', s: 'Jonah was swallowed by a great fish.', t: true, note: 'Jonah 1:17.' },
  { id: 'ararat', s: "Noah's ark came to rest on the mountains of Ararat.", t: true, note: 'Genesis 8:4.' },
  { id: 'bethlehem', s: 'Jesus was born in Nazareth.', t: false, note: 'He was born in Bethlehem and grew up in Nazareth (Luke 2).' },
  { id: 'sling', s: 'David brought Goliath down with a sling and a stone.', t: true, note: '1 Samuel 17:49.' },
  { id: 'psalms', s: 'The Book of Psalms is in the New Testament.', t: false, note: 'Psalms is in the Old Testament.' },
  { id: 'philemon', s: 'Paul wrote to Philemon asking him to welcome Onesimus back.', t: true, note: 'Philemon 1:10-17.' },
  { id: 'five-thousand', s: 'Jesus fed about five thousand men with five loaves and two fishes.', t: true, note: 'Matthew 14:17-21.' },
  { id: 'lazarus', s: 'Lazarus was the brother of Mary and Martha.', t: true, note: 'John 11:1-2.' },
  { id: 'cana', s: 'Jesus turned water into wine at a wedding in Cana.', t: true, note: 'John 2:1-11.' },
  { id: 'peter', s: 'Peter denied knowing Jesus three times.', t: true, note: 'Luke 22:54-62.' },
  { id: 'exodus-first', s: 'The first book of the Bible is Exodus.', t: false, note: 'It is Genesis.' },
  { id: 'samson', s: "Samson's strength was in his sandals.", t: false, note: 'It was tied to his uncut hair (Judges 16:17).' },
  { id: 'matthew', s: 'Matthew was a publican (a tax collector) before he followed Jesus.', t: true, note: 'Matthew 9:9; 10:3.' },
  { id: 'samaritan', s: 'The parable of the Good Samaritan is in the Book of Acts.', t: false, note: 'It is in Luke 10.' },
  { id: 'rebekah', s: "Abraham's wife was called Rebekah.", t: false, note: 'It was Sarah. Rebekah married Isaac.' },
  { id: 'nt-27', s: 'The New Testament has 27 books.', t: true, note: 'Matthew to Revelation.' },
  { id: 'ruth-david', s: 'Ruth was the great-grandmother of King David.', t: true, note: 'Ruth 4:17: Obed, father of Jesse, father of David.' },
  { id: 'solomon', s: 'Solomon built the temple in Jerusalem.', t: true, note: '1 Kings 6.' },
  { id: 'thomas', s: 'Thomas said he would not believe until he saw the print of the nails.', t: true, note: 'John 20:25.' },
  { id: 'melita', s: 'Paul was shipwrecked on the island of Melita (Malta).', t: true, note: 'Acts 28:1.' },
  { id: 'elijah', s: 'Elijah went up by a whirlwind into heaven.', t: true, note: '2 Kings 2:11.' },
  { id: 'revelation', s: 'The Book of Revelation was written by Peter.', t: false, note: 'It was written by John (Revelation 1:1).' },
  { id: 'jordan', s: 'John baptised Jesus in the river Jordan.', t: true, note: 'Mark 1:9.' },
  { id: 'sycomore', s: 'Zacchaeus climbed a palm tree to see Jesus.', t: false, note: 'A sycomore tree (Luke 19:4).' },
  { id: 'three-days', s: 'Mary and Joseph found the boy Jesus in the temple after one day.', t: false, note: 'After three days (Luke 2:46).' },
  { id: 'sinai', s: 'Moses received the Ten Commandments on Mount Carmel.', t: false, note: 'On Mount Sinai (Exodus 19-20).' },
  { id: 'saul', s: "Paul's name before he followed Jesus was Simon.", t: false, note: 'It was Saul (Acts 13:9).' },
  { id: 'prodigal', s: 'In the parable, the prodigal son was the older brother.', t: false, note: 'It was the younger son (Luke 15:12-13).' },
  { id: 'wept', s: '"Jesus wept" is the shortest verse in the King James Bible.', t: true, note: 'John 11:35.' },
  { id: 'twb-sunday', s: 'The Sunday Celebration Service at TWB starts at 10:00am.', t: true, note: 'Sundays at 10:00am in Ikoyi.' },
  { id: 'twb-midweek', s: 'The TWB Midweek Prayer Service is on Fridays.', t: false, note: 'It is on Wednesdays at 6:30pm.' },
  { id: 'twb-area', s: 'The WaterBrook Church meets in Yaba.', t: false, note: 'TWB meets in Ikoyi.' },
];
export const TF_LENGTH = 8;
export const TF_POINTS = 3;
export const TF_SECONDS = 60;

export const truefalseFor = (day: string) => shuffled(TF_BANK, rng(seedOf(`tf|${day}`))).slice(0, TF_LENGTH);

/** answers[i] is 1 for true, 0 for false, -1 for no answer in time. */
export function truefalseScore(day: string, answers: unknown): { correct: number; points: number } {
  const list = Array.isArray(answers) ? answers : [];
  const correct = truefalseFor(day).filter((q, i) => list[i] === (q.t ? 1 : 0)).length;
  return { correct, points: correct * TF_POINTS };
}

// Daily Dare

export const DARES: string[] = [
  'Send someone in your hub a voice note saying you are glad they are there.',
  'Ask someone at church how their week really went, and listen to the answer.',
  'Pray for one person in your hub by name today.',
  'Learn one new name at church or in your hub.',
  'Thank a volunteer on any TWB team for what they do.',
  'Invite someone to sit with you on Sunday.',
  "Message a church friend you haven't seen in a while.",
  "Share today's Verse Builder verse with a friend.",
  'Offer a lift, or walk with someone, after a service or hub night.',
  'Tell a first-timer one thing you love about TWB.',
  'Check on someone who missed last Sunday.',
  'Share a drink or a snack with someone after service.',
  'Ask an older member to tell you how they came to TWB.',
  'Invite a friend to your next hub meeting.',
];
export const DARE_POINTS = 10;

export const dareFor = (day: string) => DARES[seedOf(`dare|${day}`) % DARES.length];

// Scoring any daily game from what the phone sends

export interface DailyInput {
  order?: unknown;
  guess?: unknown;
  clues?: unknown;
  flips?: unknown;
  answers?: unknown;
  seconds?: unknown;
}

/** Points for a daily game, and a short summary to keep (never the answers themselves). */
export function dailyScore(game: DailyGameId, day: string, d: DailyInput): { points: number; detail: Record<string, number | boolean> } {
  switch (game) {
    case 'builder': {
      const r = builderScore(day, d.order);
      return { points: r.points, detail: { right: r.right } };
    }
    case 'books': {
      const r = booksScore(day, d.order);
      return { points: r.points, detail: { right: r.right } };
    }
    case 'who': {
      const r = whoScore(day, d.guess, d.clues);
      return { points: r.points, detail: { right: r.right } };
    }
    case 'pairs': {
      const r = pairsScore(day, d.flips, d.seconds);
      return { points: r.points, detail: { turns: r.turns, done: r.done } };
    }
    case 'truefalse': {
      const r = truefalseScore(day, d.answers);
      return { points: r.points, detail: { correct: r.correct } };
    }
    case 'dare':
      return { points: DARE_POINTS, detail: { done: true } };
  }
}
