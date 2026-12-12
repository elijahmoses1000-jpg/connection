import { describe, expect, it, vi } from 'vitest';
import samples from './fixtures/sample-visitors.json';
import {
  GROUPS,
  checkSuggestion,
  parseAiAnswer,
  redact,
  ruleSuggestion,
  suggestFor,
  userPrompt,
} from '../backend/logic';
import { personBody, firstId } from '../backend/crm';
import { signQrToken, verifyQrToken, safeEqual } from '../backend/qr-token';

const CHURCH = 'The WaterBrook Church';
const profile = (v: (typeof samples)[number]['visitor']) => ({
  firstName: v.firstName,
  area: v.area,
  gender: v.gender,
  maritalStatus: v.maritalStatus,
  profession: v.profession,
  visiting: v.visiting,
  interests: v.interests,
  hopingToFind: v.hopingToFind,
});

describe('three sample visitors (brief: explain each match)', () => {
  for (const s of samples) {
    it(`${s.name}: the rules pick an acceptable group, with reasons`, () => {
      const out = checkSuggestion(
        ruleSuggestion(profile(s.visitor), GROUPS, CHURCH),
        profile(s.visitor),
        GROUPS
      );
      expect(s.acceptable).toContain(out.matches[0].groupId);
      expect(out.matches[0].reasons.length).toBeGreaterThan(0);
      expect(out.message).toContain(s.visitor.firstName);
    });
  }

  it('Tunde gets Creatives first, from his card and his own words', () => {
    const out = ruleSuggestion(profile(samples[2].visitor), GROUPS, CHURCH);
    expect(out.matches[0].groupId).toBe('creatives');
  });

  it('never suggests a neighbourhood circle to someone visiting Lagos', () => {
    const out = ruleSuggestion({ ...profile(samples[0].visitor), visiting: 'Visiting Lagos' }, GROUPS, CHURCH);
    expect(out.matches.some(m => m.groupId.endsWith('-circle'))).toBe(false);
  });
});

describe('privacy of the AI prompt', () => {
  it('removes phone numbers, emails and links', () => {
    expect(redact('call 0803 000 0000 or a@b.com, see https://x.y')).toBe(
      'call [number removed] or [email removed], see [link removed]'
    );
  });
  it('sends no surname, phone or email to the model', () => {
    const p = userPrompt({
      firstName: 'Chidi',
      area: 'Lekki',
      hopingToFind: 'text me on 08030000001',
    });
    expect(p).not.toMatch(/Okafor|0803/);
    expect(p).toContain('[number removed]');
  });
});

describe('reading the AI answer', () => {
  const good = [
    'SENSITIVE: no',
    'GROUP: brook-business-alliance',
    'REASON: Meets in Lekki.',
    'REASON: For young professionals.',
    'GROUP: lekki-circle',
    'REASON: Midweek.',
    'MESSAGE: Hi Chidi, Brook Business Alliance meets Thursdays 7pm. Would you like to come? The Welcome Team',
    'NOTE:',
    'END',
  ].join('\n');

  it('parses groups, reasons and the message', () => {
    const a = parseAiAnswer(good);
    expect(a.matches).toHaveLength(2);
    expect(a.matches[0].reasons).toHaveLength(2);
    expect(a.message).toMatch(/^Hi Chidi/);
    expect(a.sensitive).toBe(false);
  });

  it('drops the message when the answer was cut off before END', () => {
    expect(parseAiAnswer(good.replace('\nEND', '')).message).toBeNull();
  });

  it('removes groups that do not exist', () => {
    const v = profile(samples[0].visitor);
    const out = checkSuggestion(
      {
        source: 'ai',
        model: 'x',
        matches: [
          { groupId: 'made-up', reasons: ['x'] },
          { groupId: 'brook-business-alliance', reasons: [] },
        ],
        message: 'Hi Chidi, Brook Business Alliance',
        volunteerNote: '',
        sensitive: false,
        warnings: [],
      },
      v,
      GROUPS
    );
    expect(out.matches.map(m => m.groupId)).toEqual(['brook-business-alliance']);
    expect(out.warnings.join(' ')).toMatch(/does not exist/);
  });
});

describe('suggestFor', () => {
  it('uses the AI answer when it is complete', async () => {
    const ai = vi
      .fn()
      .mockResolvedValue(
        'SENSITIVE: no\nGROUP: kidstone\nREASON: Childcare provided.\nMESSAGE: Hi Amaka, Kidstone meets Fridays. The Welcome Team\nNOTE:\nEND'
      );
    const out = await suggestFor(
      profile(samples[1].visitor),
      GROUPS,
      CHURCH,
      ai
    );
    expect(out.source).toBe('ai');
    expect(out.matches[0].groupId).toBe('kidstone');
  });

  it('falls back to rules, with a warning, when the AI fails', async () => {
    const out = await suggestFor(
      profile(samples[0].visitor),
      GROUPS,
      CHURCH,
      vi.fn().mockRejectedValue(new Error('down'))
    );
    expect(out.source).toBe('rules');
    expect(out.warnings[0]).toMatch(/rule-based/);
  });

  it('keeps a note that may describe harm away from the AI and marks it sensitive', async () => {
    const ai = vi.fn();
    const out = await suggestFor(
      {
        ...profile(samples[0].visitor),
        hopingToFind: 'Some days I want to end my life',
      },
      GROUPS,
      CHURCH,
      ai
    );
    expect(ai).not.toHaveBeenCalled();
    expect(out).toMatchObject({ source: 'rules', sensitive: true });
    expect(out.warnings[0]).toMatch(/not sent to AI/);
  });
});

describe('CRM field mapping (Twenty Person)', () => {
  it('sends only name, phone, email and area', () => {
    const body = personBody({
      firstName: 'Chidi',
      lastName: 'Okafor',
      phoneE164: '+2348030000001',
      email: 'c@example.com',
      area: 'Lekki',
      crmId: null,
    });
    expect(body).toEqual({
      name: { firstName: 'Chidi', lastName: 'Okafor' },
      emails: { primaryEmail: 'c@example.com' },
      phones: {
        primaryPhoneNumber: '8030000001',
        primaryPhoneCountryCode: 'NG',
        primaryPhoneCallingCode: '+234',
      },
      city: 'Lekki',
    });
  });
  it('reads the person id from list and create answers', () => {
    expect(firstId({ data: { people: [{ id: 'p1' }] } })).toBe('p1');
    expect(firstId({ data: { createPerson: { id: 'p2' } } })).toBe('p2');
  });
});

describe('signed QR links', () => {
  it('accepts its own token, rejects forged and expired ones', async () => {
    const t = await signQrToken('key', 'e1', new Date(Date.now() + 60000));
    expect(await verifyQrToken('key', 'e1', t)).toBe('valid');
    expect(await verifyQrToken('other', 'e1', t)).toBe('invalid');
    expect(await verifyQrToken('key', 'e2', t)).toBe('invalid');
    const old = await signQrToken('key', 'e1', new Date(Date.now() - 1000));
    expect(await verifyQrToken('key', 'e1', old)).toBe('expired');
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
  });
});
