// Shared by the browser (connect form, volunteer scan) and the backend (validation, vCard).
import { z } from 'zod';

export const LIFE_STAGES = [
  'Student',
  'Young professional',
  'Married, no children',
  'Parent of young children',
  'Parent of teenagers',
  'Empty nester',
  'Retired',
  'Prefer not to say',
] as const;

export const AREAS = [
  'Ikoyi',
  'Victoria Island',
  'Lekki',
  'Ajah',
  'Yaba',
  'Surulere',
  'Ikeja',
  'Gbagada',
  'Maryland',
  'Agege',
  'Ikorodu',
  'Igando',
  'Mainland (other)',
  'Island (other)',
  'Outside Lagos',
] as const;

// The TWB first-timer card (Red Carpet). Home address is asked as a neighbourhood only, for privacy.
export const GENDERS = ['Male', 'Female'] as const;
export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'] as const;
export const PROFESSIONS = ['Student', 'Entrepreneur', 'Professional', 'Other'] as const;
export const HEARD_FROM = ['Website', 'Social media', 'Friends and family', 'Upper Room'] as const;
export const VISITING = ['Visiting Lagos', 'Staying close by'] as const;

/** Normalises a phone number to E.164. Local Nigerian formats (080…, 80…, 234…) become +234…. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.startsWith('00') && digits.length >= 10 && digits.length <= 17)
    return `+${digits.slice(2)}`;
  if (digits.startsWith('234') && digits.length === 13) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11)
    return `+234${digits.slice(1)}`;
  if (/^[789]\d{9}$/.test(digits)) return `+234${digits}`;
  return null;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform(value => (value ? value : undefined));

export const connectSchema = z
  .object({
    eventId: z.string().trim().min(1).max(64),
    token: z.string().max(200).optional(),
    source: z.enum(['qr_connect', 'volunteer_scan']).default('qr_connect'),
    firstName: z
      .string()
      .trim()
      .min(1, 'Please tell us your first name.')
      .max(60),
    lastName: optionalText(60),
    phone: optionalText(30),
    email: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform(value => (value ? value.toLowerCase() : undefined))
      .pipe(z.email('That email address does not look right.').optional()),
    area: optionalText(60),
    lifeStage: optionalText(60),
    gender: z.enum(GENDERS).optional().or(z.literal('').transform(() => undefined)),
    maritalStatus: z.enum(MARITAL).optional().or(z.literal('').transform(() => undefined)),
    birthday: z
      .string()
      .regex(/^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])$/, 'Choose a day and month.')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    profession: z.enum(PROFESSIONS).optional().or(z.literal('').transform(() => undefined)),
    heardFrom: z.enum(HEARD_FROM).optional().or(z.literal('').transform(() => undefined)),
    visiting: z.enum(VISITING).optional().or(z.literal('').transform(() => undefined)),
    interests: z.array(z.string().max(40)).max(8).optional(),
    hopingToFind: optionalText(500),
    // Prayer requests go to the pastoral team only. Never to AI, the CRM or the leadership sheet.
    prayerRequest: optionalText(600),
    feedback: optionalText(600),
    wantsMembership: z.boolean().default(false),
    consents: z.object({
      store: z.literal(true, 'We can only keep your details if you agree.'),
      contact: z.boolean().default(false),
      push: z.boolean().default(false),
    }),
  })
  .transform((value, ctx) => {
    const phoneE164 = value.phone ? normalizePhone(value.phone) : null;
    if (value.phone && !phoneE164) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'That phone number does not look right.',
      });
      return z.NEVER;
    }
    if (!phoneE164 && !value.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'Please give a phone number or an email address.',
      });
      return z.NEVER;
    }
    return { ...value, phoneE164 };
  });

export type ConnectInput = z.input<typeof connectSchema>;
export type ConnectData = z.output<typeof connectSchema>;

/** Escapes a vCard 3.0 text value (RFC 2426 section 4). */
export function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

export interface VCardFields {
  firstName: string;
  lastName?: string;
  organization?: string;
  phone?: string | null;
  email?: string;
  locality?: string;
  region?: string;
  country?: string;
  url?: string;
  note?: string;
  categories?: string[];
  rev?: string;
}

/** Builds a vCard 3.0 string with CRLF line endings. */
export function buildVCard(f: VCardFields): string {
  const e = escapeVCard;
  const full = [f.firstName, f.lastName].filter(Boolean).join(' ');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${e(f.lastName ?? '')};${e(f.firstName)};;;`,
    `FN:${e(full)}`,
  ];
  if (f.organization) lines.push(`ORG:${e(f.organization)}`);
  if (f.phone) lines.push(`TEL;TYPE=CELL:${e(f.phone)}`);
  if (f.email) lines.push(`EMAIL;TYPE=INTERNET:${e(f.email)}`);
  if (f.locality || f.region || f.country) {
    lines.push(
      `ADR;TYPE=HOME:;;;${e(f.locality ?? '')};${e(f.region ?? '')};;${e(f.country ?? '')}`
    );
  }
  if (f.url) lines.push(`URL:${e(f.url)}`);
  if (f.note) lines.push(`NOTE:${e(f.note)}`);
  if (f.categories?.length)
    lines.push(`CATEGORIES:${f.categories.map(e).join(',')}`);
  if (f.rev) lines.push(`REV:${f.rev}`);
  lines.push('END:VCARD');
  return lines.join('\r\n') + '\r\n';
}

export interface ScannedContact {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  area?: string;
}

function unescapeValue(value: string): string {
  return value.replace(/\\([\\,;:nN])/g, (_m, c: string) =>
    c === 'n' || c === 'N' ? '\n' : c
  );
}

function splitUnescaped(value: string, sep: string): string[] {
  const parts: string[] = [];
  let current = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '\\' && i + 1 < value.length) {
      current += ch + value[i + 1];
      i++;
    } else if (ch === sep) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

/** Reads a contact from a scanned QR payload (vCard 2.1/3.0/4.0 or MECARD). Returns null for anything else. */
export function parseContactQr(raw: string): ScannedContact | null {
  const text = raw.trim();
  if (/^BEGIN:VCARD/i.test(text)) {
    const lines = text
      .replace(/\r\n[ \t]/g, '')
      .replace(/\n[ \t]/g, '')
      .split(/\r?\n/);
    const out: ScannedContact = {};
    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const name = line
        .slice(0, colon)
        .split(';')[0]
        .split('.')
        .pop()!
        .toUpperCase();
      const value = line.slice(colon + 1);
      if (name === 'N') {
        const [last, first] = splitUnescaped(value, ';').map(unescapeValue);
        if (first) out.firstName = first;
        if (last) out.lastName = last;
      } else if (name === 'FN' && !out.firstName) {
        const [first, ...rest] = unescapeValue(value).split(' ');
        out.firstName = first;
        if (rest.length && !out.lastName) out.lastName = rest.join(' ');
      } else if (name === 'TEL' && !out.phone) {
        out.phone = unescapeValue(value).replace(/^tel:/i, '');
      } else if (name === 'EMAIL' && !out.email) {
        out.email = unescapeValue(value);
      } else if (name === 'ADR' && !out.area) {
        const locality = splitUnescaped(value, ';').map(unescapeValue)[3];
        if (locality) out.area = locality;
      }
    }
    return out.firstName || out.phone || out.email ? out : null;
  }
  if (/^MECARD:/i.test(text)) {
    const out: ScannedContact = {};
    for (const field of splitUnescaped(text.slice(7), ';')) {
      const colon = field.indexOf(':');
      if (colon < 0) continue;
      const key = field.slice(0, colon).toUpperCase();
      const value = field.slice(colon + 1);
      if (key === 'N') {
        const [last, first] = splitUnescaped(value, ',').map(unescapeValue);
        if (first) out.firstName = first;
        if (last) out.lastName = last;
        if (!first && last) {
          out.firstName = last;
          delete out.lastName;
        }
      } else if (key === 'TEL' && !out.phone) {
        out.phone = unescapeValue(value);
      } else if (key === 'EMAIL' && !out.email) {
        out.email = unescapeValue(value);
      }
    }
    return out.firstName || out.phone || out.email ? out : null;
  }
  return null;
}
