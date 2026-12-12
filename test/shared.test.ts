import { describe, expect, it } from 'vitest';
import {
  buildVCard,
  connectSchema,
  normalizePhone,
  parseContactQr,
} from '../shared/connect';

describe('normalizePhone', () => {
  it.each([
    ['0803 000 0000', '+2348030000000'],
    ['08030000000', '+2348030000000'],
    ['8030000000', '+2348030000000'],
    ['2348030000000', '+2348030000000'],
    ['+234 803 000 0000', '+2348030000000'],
    ['+44 20 7946 0000', '+442079460000'],
    ['0044 20 7946 0000', '+442079460000'],
  ])('%s -> %s', (input, expected) =>
    expect(normalizePhone(input)).toBe(expected)
  );

  it.each(['', '12345', '0803000000', 'abc'])('rejects %j', input =>
    expect(normalizePhone(input)).toBeNull()
  );
});

describe('connectSchema', () => {
  const base = { eventId: 'e1', firstName: 'Chidi', consents: { store: true } };

  it('accepts a phone-only card and normalises it', () => {
    const r = connectSchema.parse({ ...base, phone: '0803 000 0000' });
    expect(r.phoneE164).toBe('+2348030000000');
    expect(r.source).toBe('qr_connect');
    expect(r.consents).toEqual({ store: true, contact: false, push: false });
  });

  it('lower-cases email and turns blanks into undefined', () => {
    const r = connectSchema.parse({
      ...base,
      email: ' Chidi@Example.com ',
      lastName: '  ',
    });
    expect(r.email).toBe('chidi@example.com');
    expect(r.lastName).toBeUndefined();
  });

  it('needs store consent, a name and a way to reach the visitor', () => {
    expect(
      connectSchema.safeParse({
        ...base,
        phone: '08030000000',
        consents: { store: false },
      }).success
    ).toBe(false);
    expect(
      connectSchema.safeParse({ ...base, firstName: ' ', phone: '08030000000' })
        .success
    ).toBe(false);
    expect(connectSchema.safeParse(base).success).toBe(false);
    expect(connectSchema.safeParse({ ...base, phone: '123' }).success).toBe(
      false
    );
    expect(
      connectSchema.safeParse({ ...base, email: 'not-an-email' }).success
    ).toBe(false);
  });
});

describe('buildVCard', () => {
  it('builds vCard 3.0 with CRLF and escapes special characters', () => {
    const card = buildVCard({
      firstName: 'Chidi',
      lastName: 'Okafor',
      phone: '+2348030000000',
      email: 'chidi@example.com',
      locality: 'Lekki',
      region: 'Lagos',
      country: 'Nigeria',
      note: 'First visit; 2nd service, Ikoyi',
      categories: ['first-timer'],
    });
    expect(card).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Okafor;Chidi;;;',
        'FN:Chidi Okafor',
        'TEL;TYPE=CELL:+2348030000000',
        'EMAIL;TYPE=INTERNET:chidi@example.com',
        'ADR;TYPE=HOME:;;;Lekki;Lagos;;Nigeria',
        'NOTE:First visit\\; 2nd service\\, Ikoyi',
        'CATEGORIES:first-timer',
        'END:VCARD',
        '',
      ].join('\r\n')
    );
  });

  it('round-trips through the scanner parser', () => {
    const card = buildVCard({
      firstName: 'Ada',
      lastName: 'Bello, Jr',
      phone: '+2348091112222',
      locality: 'Yaba',
    });
    expect(parseContactQr(card)).toEqual({
      firstName: 'Ada',
      lastName: 'Bello, Jr',
      phone: '+2348091112222',
      area: 'Yaba',
    });
  });
});

describe('parseContactQr', () => {
  it('reads a vCard 4.0 with folded lines and tel: URIs', () => {
    const raw =
      'BEGIN:VCARD\nVERSION:4.0\nFN:Tunde Ade\nTEL;VALUE=uri;TYPE=cell:tel:+234-802-\n 111-2222\nEMAIL:tunde@example.com\nEND:VCARD';
    expect(parseContactQr(raw)).toEqual({
      firstName: 'Tunde',
      lastName: 'Ade',
      phone: '+234-802-111-2222',
      email: 'tunde@example.com',
    });
  });

  it('reads a MECARD', () => {
    expect(
      parseContactQr(
        'MECARD:N:Okafor,Chidi;TEL:08030000000;EMAIL:chidi@example.com;;'
      )
    ).toEqual({
      firstName: 'Chidi',
      lastName: 'Okafor',
      phone: '08030000000',
      email: 'chidi@example.com',
    });
  });

  it('ignores codes that are not contacts', () => {
    expect(parseContactQr('https://example.com')).toBeNull();
    expect(parseContactQr('BEGIN:VCARD\nVERSION:3.0\nEND:VCARD')).toBeNull();
  });
});
