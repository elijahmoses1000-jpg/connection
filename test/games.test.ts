import { describe, expect, it } from 'vitest';
import {
  BINGO_TILES,
  QUIZ_BANK,
  bingoCard,
  bingoPoints,
  canMove,
  hubStreak,
  isRoomCode,
  makeMaze,
  mazePoints,
  quizFor,
  quizScore,
  roomCode,
  roomPoints,
  shortestRun,
} from '../shared/games';
import { VOLUNTEERS, activeVolunteers, applyTeam, newVolunteerId, suggestAssignee, volunteerName } from '../shared/people';

describe('Verse Maze', () => {
  it('is the same maze for everyone on the same day, and different the next day', () => {
    expect(makeMaze('2026-12-13')).toEqual(makeMaze('2026-12-13'));
    expect(makeMaze('2026-12-14').cells).not.toEqual(makeMaze('2026-12-13').cells);
  });

  it('reaches every cell, so every word can be collected', () => {
    const m = makeMaze('2026-12-13');
    const seen = new Set(['0,0']);
    const queue = [{ x: 0, y: 0 }];
    while (queue.length) {
      const c = queue.shift()!;
      for (const [dir, dx, dy] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]] as const) {
        const k = `${c.x + dx},${c.y + dy}`;
        if (canMove(m, c.x, c.y, dir) && !seen.has(k)) {
          seen.add(k);
          queue.push({ x: c.x + dx, y: c.y + dy });
        }
      }
    }
    expect(seen.size).toBe(m.size * m.size);
    expect(m.pieces).toHaveLength(m.verse.pieces.length);
    expect(shortestRun(m)).toBeGreaterThan(m.pieces.length);
  });

  it('never lets you walk off the edge', () => {
    const m = makeMaze('2026-12-13');
    expect(canMove(m, 0, 0, 'up')).toBe(false);
    expect(canMove(m, 0, 0, 'left')).toBe(false);
  });

  it('scores faster runs higher, and a run quicker than a person can move scores nothing', () => {
    expect(mazePoints(20, 40)).toBeGreaterThan(mazePoints(50, 40));
    expect(mazePoints(400, 40)).toBe(5);
    expect(mazePoints(1, 40)).toBe(0);
    expect(mazePoints(Number.NaN, 40)).toBe(0);
  });
});

describe('Sunday Quiz', () => {
  it('asks five different questions, the same for everyone that week', () => {
    const qs = quizFor('2026-12-07');
    expect(qs).toHaveLength(5);
    expect(new Set(qs.map(q => q.id)).size).toBe(5);
    expect(quizFor('2026-12-07')).toEqual(qs);
  });

  it('scores on the server from the answers, not from a score the phone sends', () => {
    const qs = quizFor('2026-12-07');
    expect(quizScore('2026-12-07', qs.map(q => q.answer))).toEqual({ correct: 5, points: 50 });
    expect(quizScore('2026-12-07', [9, 9, 9])).toEqual({ correct: 0, points: 0 });
    expect(quizScore('2026-12-07', 'all right')).toEqual({ correct: 0, points: 0 });
  });

  it('has one right answer among four options for every question', () => {
    for (const q of QUIZ_BANK) {
      expect(q.options).toHaveLength(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
    }
  });
});

describe('Connect Bingo', () => {
  it('scores tiles and full lines, and ignores tiles that are not on the card', () => {
    const card = bingoCard('2026-12-07');
    expect(card).toHaveLength(9);
    expect(bingoPoints('2026-12-07', [card[0].id, card[1].id, card[2].id])).toEqual({ tiles: 3, lines: 1, points: 25 });
    expect(bingoPoints('2026-12-07', ['made-up', card[4].id])).toEqual({ tiles: 1, lines: 0, points: 5 });
    expect(bingoPoints('2026-12-07', BINGO_TILES.map(t => t.id)).lines).toBe(8);
  });
});

describe('Hub Room', () => {
  it('makes five-character codes that are easy to read aloud', () => {
    for (let i = 0; i < 50; i++) {
      const c = roomCode();
      expect(isRoomCode(c)).toBe(true);
      expect(c).not.toMatch(/[01ILO]/);
    }
    expect(isRoomCode('ab12')).toBe(false);
  });

  it('gives quick right answers more points', () => {
    expect(roomPoints(true, 1000)).toBeGreaterThan(roomPoints(true, 15000));
    expect(roomPoints(false, 500)).toBe(0);
  });
});

describe('Hub streaks', () => {
  it('counts days in a row ending today or yesterday', () => {
    expect(hubStreak(['2026-12-11', '2026-12-12', '2026-12-13'], '2026-12-13')).toBe(3);
    expect(hubStreak(['2026-12-11', '2026-12-12'], '2026-12-13')).toBe(2);
    expect(hubStreak(['2026-12-10'], '2026-12-13')).toBe(0);
  });
});

describe('Adding a team member', () => {
  it('adds new members after the built-in team, marks who left, and keeps their name on past work', () => {
    applyTeam([{ id: 'zainab', name: 'Zainab Musa', role: 'Red Carpet specialist', area: 'Lekki' }, { id: 'tobi', name: 'Tobi Ogunleye', role: 'Red Carpet specialist', area: 'Ikorodu', left: true }]);
    expect(volunteerName('zainab')).toBe('Zainab Musa');
    expect(activeVolunteers().some(v => v.id === 'tobi')).toBe(false);
    expect(volunteerName('tobi')).toBe('Tobi Ogunleye');
    expect(suggestAssignee('Ikorodu', {})).not.toBe('tobi');
    applyTeam([]);
    expect(VOLUNTEERS.some(v => v.id === 'zainab')).toBe(false);
    expect(activeVolunteers().some(v => v.id === 'tobi')).toBe(true);
  });

  it('gives a new member an id no one else has', () => {
    expect(newVolunteerId('Pastor Ọlá Bankole', ['bisi'])).toBe('ola');
    expect(newVolunteerId('Bisi Okoro', ['bisi', 'bisi2'])).toBe('bisi3');
  });
});
