// v1.10: bringing a team's existing list into the desk, and taking tables out again.
// Shared by the browser (which reads the file and shows a preview) and the backend (which checks every row again).
// Free of the SDK so the rules are tested directly in test/dataTransfer.test.ts.
//
// Only contact and journey columns come in. Notes, prayer requests and feedback columns are never read, so a care note
// in an old spreadsheet cannot reach the CRM, a model or the leadership sheet through an import.

import { normalizePhone } from './connect';
import { GROUPS, STAGES, type Stage } from './people';

export type ImportField = 'firstName' | 'lastName' | 'fullName' | 'phone' | 'email' | 'area' | 'gender' | 'lifeStage' | 'group' | 'stage' | 'firstVisit' | 'canContact';

export const IMPORT_FIELDS: { id: ImportField; label: string; aliases: string[] }[] = [
  { id: 'firstName', label: 'First name', aliases: ['first name', 'firstname', 'first', 'given name', 'forename', 'first_name'] },
  { id: 'lastName', label: 'Last name', aliases: ['last name', 'lastname', 'surname', 'family name', 'last', 'last_name'] },
  { id: 'fullName', label: 'Full name', aliases: ['name', 'full name', 'fullname', 'guest', 'guest name', 'visitor', 'first timer', 'first-timer', 'member', 'names'] },
  { id: 'phone', label: 'Phone', aliases: ['phone', 'phone number', 'mobile', 'mobile number', 'tel', 'telephone', 'whatsapp', 'whatsapp number', 'cell', 'contact number', 'gsm'] },
  { id: 'email', label: 'Email', aliases: ['email', 'e-mail', 'email address', 'mail'] },
  { id: 'area', label: 'Area of Lagos', aliases: ['area', 'location', 'address', 'area of lagos', 'neighbourhood', 'neighborhood', 'city', 'lga', 'where they live'] },
  { id: 'gender', label: 'Gender', aliases: ['gender', 'sex', 'm/f'] },
  { id: 'lifeStage', label: 'Life stage', aliases: ['life stage', 'lifestage', 'stage of life', 'age group', 'age range'] },
  { id: 'group', label: 'Ministry or group', aliases: ['group', 'ministry', 'department', 'unit', 'community', 'hub', 'interest', 'interests'] },
  { id: 'stage', label: 'Journey stage', aliases: ['journey stage', 'journey', 'status', 'follow-up stage', 'follow up stage', 'stage'] },
  { id: 'firstVisit', label: 'First visit', aliases: ['first visit', 'date', 'first seen', 'date of visit', 'visit date', 'first visited', 'date joined', 'registered', 'first_seen'] },
  { id: 'canContact', label: 'Can contact', aliases: ['can contact', 'consent', 'contact consent', 'ok to contact', 'may we contact', 'can_contact', 'opt in', 'contact'] },
];

/** Columns that are left out on purpose, so the preview can say so. */
const PRIVATE_HEADERS = /prayer|note|comment|feedback|counsel|request|remark/i;

const clean = (s: string) => s.toLowerCase().replace(/[_*:.#()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Which field a column header most likely holds, or '' to leave it out. */
export function guessField(header: string): ImportField | '' {
  const h = clean(header);
  if (!h || PRIVATE_HEADERS.test(h)) return '';
  for (const f of IMPORT_FIELDS) if (f.aliases.includes(h)) return f.id;
  // Otherwise the longest alias inside the header wins, so "Group name" is a group and not a person's name.
  let best: { id: ImportField; n: number } | null = null;
  for (const f of IMPORT_FIELDS) {
    for (const a of f.aliases) if (a.length > 3 && h.includes(a) && (!best || a.length > best.n)) best = { id: f.id, n: a.length };
  }
  return best?.id ?? '';
}

export const isPrivateHeader = (header: string) => PRIVATE_HEADERS.test(clean(header));

/** Guesses every column at once; a field is only used once, by its first column. */
export function guessMapping(headers: string[]): (ImportField | '')[] {
  const used = new Set<ImportField>();
  return headers.map(h => {
    const f = guessField(h);
    if (!f || used.has(f)) return '';
    used.add(f);
    return f;
  });
}

/** A CSV or tab-separated file as rows of cells. Handles quotes, doubled quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  // A byte-order mark at the start (Excel adds one to CSV) is not part of the first heading.
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = [',', ';', '\t'].map(d => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}

/** Finds the header row: the first of the first ten rows in which at least two columns are recognised. */
export function findHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    if (rows[i].filter(c => guessField(c)).length >= 2) return i;
  }
  return 0;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function ymd(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** A date as YYYY-MM-DD. Nigerian files write day first (13/12/2026); Excel stores days since 1900. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial < 20000 || serial > 80000) return null;
    return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  }
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s);
  if (m) return ymd(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?,?[\s-]+(\d{2,4})$/i.exec(s);
  if (m && MONTHS.includes(m[2].toLowerCase())) return ymd(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return ymd(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  return null;
}

export function parseYesNo(raw: string): boolean | null {
  const s = clean(raw);
  if (!s) return null;
  if (/^(y|yes|true|1|ok|okay|agreed|consented|x|✓|✔)$/.test(s)) return true;
  if (/^(n|no|false|0|declined|do not contact|don't contact|opted out)$/.test(s)) return false;
  return null;
}

export function parseGender(raw: string): 'Male' | 'Female' | undefined {
  const s = clean(raw);
  if (/^(m|male|man|boy|brother|mr)$/.test(s)) return 'Male';
  if (/^(f|female|woman|girl|sister|mrs|ms|miss)$/.test(s)) return 'Female';
  return undefined;
}

/** A ministry or group by its TWB name or id. Unknown names are left out rather than guessed. */
export function matchGroup(raw: string): string | null {
  const s = clean(raw);
  if (!s) return null;
  return (GROUPS.find(g => g.id === s || clean(g.name) === s) ?? GROUPS.find(g => s.length > 3 && clean(g.name).includes(s)))?.id ?? null;
}

/** A journey stage by its label, its id, or the words a team's own sheet tends to use. */
export function matchStage(raw: string): Stage | null {
  const s = clean(raw);
  if (!s) return null;
  const hit = STAGES.find(x => x.id === s.replace(/ /g, '_') || clean(x.label) === s);
  if (hit) return hit.id;
  if (/member|integrated|joined|serving|settled|in a group/.test(s)) return 'integrated';
  if (/second|2nd|came back|returned/.test(s)) return 'second_visit_completed';
  if (/midweek|wednesday/.test(s)) return 'midweek_attended';
  if (/new|first|welcom|visitor/.test(s)) return 'welcomed';
  return null;
}

export interface ImportRow {
  firstName: string;
  lastName?: string;
  phone?: string;
  email?: string;
  area?: string;
  gender?: 'Male' | 'Female';
  lifeStage?: string;
  group?: string | null;
  stage?: Stage | null;
  firstVisit?: string | null;
  canContact?: boolean | null;
}

/** One row of the file, through the column mapping, as the fields the desk keeps. */
export function toImportRow(cells: string[], mapping: (ImportField | '')[]): ImportRow {
  const get = (f: ImportField) => {
    const i = mapping.indexOf(f);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };
  let firstName = get('firstName');
  let lastName = get('lastName');
  const full = get('fullName');
  if (!firstName && full) {
    const parts = full.replace(/^(mr|mrs|ms|miss|dr|pastor|bro|sis)\.?\s+/i, '').split(/\s+/);
    firstName = parts[0] ?? '';
    if (!lastName) lastName = parts.slice(1).join(' ');
  }
  const opt = (s: string, max: number) => (s ? s.slice(0, max) : undefined);
  // An email typed into the phone column is still an email.
  let phone = get('phone');
  let email = get('email');
  if (phone.includes('@') && !email) [phone, email] = ['', phone];
  return {
    firstName: firstName.slice(0, 60),
    lastName: opt(lastName, 60),
    phone: opt(phone, 30),
    email: opt(email.toLowerCase(), 120),
    area: opt(get('area'), 60),
    gender: parseGender(get('gender')),
    lifeStage: opt(get('lifeStage'), 60),
    group: matchGroup(get('group')),
    stage: matchStage(get('stage')),
    firstVisit: parseDate(get('firstVisit')),
    canContact: parseYesNo(get('canContact')),
  };
}

/** What is wrong with a row before it is sent, in plain words, or null. The server checks again. */
export function rowProblem(r: ImportRow): string | null {
  if (!r.firstName) return 'No name';
  if (!r.phone && !r.email) return 'No phone or email';
  if (r.phone && !normalizePhone(r.phone)) return 'Phone number does not look right';
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return 'Email does not look right';
  return null;
}

/** Splits rows into batches that stay under the server's request size limit. */
export function batches<T>(rows: T[], maxBytes = 6500, maxRows = 20): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length + 1;
    if (cur.length && (cur.length >= maxRows || size + n > maxBytes)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(r);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

// ---------- Exports ----------

export interface TableExport {
  title: string;
  fileBase: string;
  note: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number>[];
}

/** Spreadsheet apps run a cell that starts with = + - @ as a formula. Exports prefix those with a quote. */
export const defuse = (v: string | number) => {
  const s = String(v ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

export function tableToCsv(t: TableExport): string {
  const cell = (v: string | number) => `"${defuse(v).replace(/"/g, '""')}"`;
  return [t.columns.map(c => cell(c.label)).join(','), ...t.rows.map(r => t.columns.map(c => cell(r[c.key] ?? '')).join(','))].join('\r\n');
}
