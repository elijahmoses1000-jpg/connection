import { describe, expect, it, vi } from 'vitest';
import {
  attendancePattern,
  simulatedMembers,
  suggestAssignee,
  recentSundays,
} from '../shared/people';
import { checkinFor, parseMessageOnly } from '../backend/logic';

describe('500 fictional members', () => {
  const members = simulatedMembers();

  it('are 500, the same every time, with fictional phone numbers', () => {
    expect(members).toHaveLength(500);
    expect(simulatedMembers()[42]).toEqual(members[42]);
    expect(new Set(members.map(m => m.id)).size).toBe(500);
    expect(members.every(m => m.phoneE164.startsWith('+2347000'))).toBe(true);
  });

  it('include a realistic share who have gone quiet', () => {
    const quiet = members.filter(
      m => attendancePattern(m.attended).quiet
    ).length;
    expect(quiet).toBeGreaterThan(15);
    expect(quiet).toBeLessThan(60);
  });
});

describe('spotting the quiet ones', () => {
  it('flags someone who came regularly and then stopped', () => {
    const p = attendancePattern([
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(p.quiet).toBe(true);
    expect(p.missed).toBe(5);
    expect(p.reason).toMatch(/missed the last 5/);
  });

  it('does not flag an occasional attender or a regular', () => {
    expect(
      attendancePattern([
        true,
        false,
        false,
        true,
        false,
        false,
        true,
        false,
        false,
        false,
        true,
        false,
      ]).quiet
    ).toBe(false);
    expect(attendancePattern(Array(12).fill(true)).quiet).toBe(false);
  });

  it('counts Sundays back from today', () => {
    const s = recentSundays(3, new Date('2026-12-16T12:00:00Z'));
    expect(s).toEqual(['2026-11-29', '2026-12-06', '2026-12-13']);
  });
});

describe('who should follow up', () => {
  it('prefers a volunteer who lives nearby, then the lightest load', () => {
    expect(suggestAssignee('Ikeja', {})).toBe('halima');
    expect(suggestAssignee('Ikeja', { halima: 4 })).not.toBe('halima');
  });

  it('sends care to the pastor', () => {
    expect(suggestAssignee('Lekki', {}, true)).toBe('femi');
  });
});

describe('check-in drafts', () => {
  const p = {
    firstName: 'Nkechi',
    groupName: 'Ikeja Midweek Group',
    missed: 4,
  };

  it('uses a complete AI draft', async () => {
    const ai = vi
      .fn()
      .mockResolvedValue(
        'MESSAGE: Hi Nkechi, we have missed you. How are you? The Welcome Team\nEND'
      );
    const s = await checkinFor(p, 'The WaterBrook Church', ai);
    expect(s.source).toBe('ai');
    expect(s.message).toMatch(/^Hi Nkechi/);
  });

  it('falls back to standard wording when the AI answer is cut off', async () => {
    expect(parseMessageOnly('MESSAGE: Hi Nkechi, we')).toBeNull();
    const s = await checkinFor(
      p,
      'The WaterBrook Church',
      vi.fn().mockResolvedValue('MESSAGE: Hi Nkechi, we')
    );
    expect(s.source).toBe('rules');
    expect(s.message).toContain('Ikeja Midweek Group');
    expect(s.warnings[0]).toMatch(/cut off/);
  });

  it('never keeps a draft the word filter blocks', async () => {
    const s = await checkinFor(
      p,
      'The WaterBrook Church',
      vi.fn().mockResolvedValue('MESSAGE: Hi Nkechi, sh1t week?\nEND')
    );
    expect(s.source).toBe('rules');
  });
});
