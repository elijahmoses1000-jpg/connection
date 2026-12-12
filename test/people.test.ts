import { describe, expect, it, vi } from 'vitest';
import {
  attendancePattern,
  cycleFor,
  nextStage,
  attendanceStage,
  outreachComplete,
  cycleId,
  contactable,
  normalizeStage,
  weekKey,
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
    expect(suggestAssignee('Ikorodu', {})).toBe('tobi');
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

describe('the TWB rotation', () => {
  it('opens the right wave for the day', () => {
    expect(cycleFor('2026-12-14')).toBe('mon_tue_pre_midweek'); // Monday
    expect(cycleFor('2026-12-16')).toBe('extended_care'); // Wednesday
    expect(cycleFor('2026-12-19')).toBe('sat_sun_pre_sunday'); // Saturday
    expect(weekKey('2026-12-20')).toBe('2026-12-14');
  });

  it('moves outreach stages only, never attendance (a promise is not a visit)', () => {
    expect(nextStage('welcomed', 'mon_tue_pre_midweek', 1, 'voicemail_no_answer')).toBe('mon_tue_active');
    expect(nextStage('mon_tue_active', 'mon_tue_pre_midweek', 2, 'confirmed_attending')).toBe('mon_tue_active');
    expect(nextStage('mon_tue_active', 'mon_tue_pre_midweek', 3, 'connected_warm')).toBe('mon_tue_active');
    expect(nextStage('midweek_attended', 'sat_sun_pre_sunday', 1, 'connected_warm')).toBe('sat_sun_active');
    expect(nextStage('sat_sun_active', 'sat_sun_pre_sunday', 3, 'confirmed_attending')).toBe('sat_sun_active');
  });

  it('lets someone who missed midweek still get Saturday-Sunday outreach', () => {
    expect(nextStage('mon_tue_active', 'sat_sun_pre_sunday', 1, 'whatsapp_sent')).toBe('sat_sun_active');
  });

  it('advances the journey only on a recorded check-in', () => {
    expect(attendanceStage('mon_tue_active', 'midweek', true)).toBe('midweek_attended');
    expect(attendanceStage('sat_sun_active', 'sunday', true)).toBe('second_visit_completed');
    expect(attendanceStage('welcomed', 'sunday', false)).toBe('welcomed');
    expect(attendanceStage('integrated', 'sunday', true)).toBe('integrated');
  });

  it('completes outreach at three touches per dated cycle, and keeps opted-out people off the queue', () => {
    expect(outreachComplete(2)).toBe(false);
    expect(outreachComplete(3)).toBe(true);
    expect(cycleId('mon_tue_pre_midweek', '2026-W50')).not.toBe(cycleId('mon_tue_pre_midweek', '2026-W51'));
    expect(contactable({ consentContact: true }, null)).toBe(true);
    expect(contactable({ consentContact: false }, null)).toBe(false);
    expect(contactable({ consentContact: true }, 'wrong_number')).toBe(false);
    expect(contactable({ consentContact: true, optedOut: true }, 'connected_warm')).toBe(false);
  });

  it('maps stages saved before the TWB journey', () => {
    expect(normalizeStage('new')).toBe('welcomed');
    expect(normalizeStage('belonging')).toBe('integrated');
    expect(normalizeStage('sat_sun_active')).toBe('sat_sun_active');
  });
});
