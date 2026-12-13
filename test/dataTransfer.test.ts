import { describe, expect, it } from 'vitest';
import { batches, findHeaderRow, guessField, guessMapping, isPrivateHeader, matchGroup, matchStage, parseCsv, parseDate, parseYesNo, rowProblem, tableToCsv, toImportRow } from '../shared/dataTransfer';

describe('Reading a team list', () => {
  it('reads CSV with quotes, commas inside quotes, semicolons and a byte-order mark', () => {
    expect(parseCsv(String.fromCharCode(0xfeff) + 'Name,Phone\r\n"Okafor, Ada",0803 555 0101\r\n')).toEqual([
      ['Name', 'Phone'],
      ['Okafor, Ada', '0803 555 0101'],
    ]);
    expect(parseCsv('First name;Phone\nTunde;0803\n')).toEqual([
      ['First name', 'Phone'],
      ['Tunde', '0803'],
    ]);
    expect(parseCsv('a,b\n"say ""hi""",2')[1][0]).toBe('say "hi"');
  });

  it('guesses columns from the headings teams actually use', () => {
    expect(guessField('Surname')).toBe('lastName');
    expect(guessField('WhatsApp Number')).toBe('phone');
    expect(guessField('Name of guest')).toBe('fullName');
    expect(guessField('Group name')).toBe('group');
    expect(guessField('Date')).toBe('firstVisit');
    expect(guessField('Favourite colour')).toBe('');
  });

  it('never maps a notes or prayer column, whatever it is called', () => {
    expect(guessField('Prayer request')).toBe('');
    expect(guessField('Follow-up notes')).toBe('');
    expect(isPrivateHeader('Counselling remarks')).toBe(true);
  });

  it('uses each field once and finds the heading row under a title', () => {
    expect(guessMapping(['Phone', 'Mobile', 'Name'])).toEqual(['phone', '', 'fullName']);
    expect(findHeaderRow([['Red Carpet list, December'], [''], ['Name', 'Phone', 'Area'], ['Ada', '0803', 'Lekki']])).toBe(2);
  });

  it('reads Nigerian day-first dates, ISO dates, written dates and Excel serial numbers', () => {
    expect(parseDate('13/12/2026')).toBe('2026-12-13');
    expect(parseDate('2026-12-06')).toBe('2026-12-06');
    expect(parseDate('6th Dec 2026')).toBe('2026-12-06');
    expect(parseDate('December 6, 2026')).toBe('2026-12-06');
    expect(parseDate('46367')).toBe('2026-12-11');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('soon')).toBeNull();
  });

  it('reads yes and no, groups and journey stages, and leaves out what it does not know', () => {
    expect(parseYesNo('Yes')).toBe(true);
    expect(parseYesNo('opted out')).toBe(false);
    expect(parseYesNo('maybe')).toBeNull();
    expect(matchGroup('red carpet')).toBe('red-carpet');
    expect(matchGroup('Made-up group')).toBeNull();
    expect(matchStage('Second Sunday')).toBe('second_visit_completed');
    expect(matchStage('Member')).toBe('integrated');
    expect(matchStage('First timer')).toBe('welcomed');
    expect(matchStage('???')).toBeNull();
  });

  it('splits a full name, drops a title, and flags rows that cannot be imported', () => {
    const r = toImportRow(['Mrs Adaeze Okafor', '0803 555 0101', 'F', 'Yes'], ['fullName', 'phone', 'gender', 'canContact']);
    expect(r).toMatchObject({ firstName: 'Adaeze', lastName: 'Okafor', phone: '0803 555 0101', gender: 'Female', canContact: true });
    expect(rowProblem(r)).toBeNull();
    expect(rowProblem(toImportRow(['Tunde', ''], ['firstName', 'phone']))).toBe('No phone or email');
    expect(rowProblem(toImportRow(['', '0803'], ['firstName', 'phone']))).toBe('No name');
  });

  it('sends rows in batches small enough for the server', () => {
    const rows = Array.from({ length: 55 }, (_, i) => ({ row: i, firstName: 'Ada', phone: '0803 555 0101' }));
    const parts = batches(rows);
    expect(parts.flat()).toHaveLength(55);
    expect(Math.max(...parts.map(p => p.length))).toBeLessThanOrEqual(20);
    expect(Math.max(...parts.map(p => JSON.stringify(p).length))).toBeLessThan(7000);
  });
});

describe('Exports', () => {
  it('writes CSV that spreadsheet apps will not run as a formula', () => {
    const csv = tableToCsv({ title: 't', fileBase: 't', note: '', columns: [{ key: 'a', label: 'Name' }], rows: [{ a: '=HYPERLINK("x")' }, { a: 'Ada' }] });
    expect(csv).toBe('"Name"\r\n"\'=HYPERLINK(""x"")"\r\n"Ada"');
  });
});

describe('Rows that need a second look', () => {
  it('moves an email typed into the phone column, and flags a phone number that is not one', () => {
    const r = toImportRow(['Kemi', 'kemi@example.com'], ['firstName', 'phone']);
    expect(r).toMatchObject({ phone: undefined, email: 'kemi@example.com' });
    expect(rowProblem(r)).toBeNull();
    expect(rowProblem(toImportRow(['Kemi', '12'], ['firstName', 'phone']))).toBe('Phone number does not look right');
  });
});
