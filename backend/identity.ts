// Identity matching at sign-up (v1.6). A phone or email match with the same first name is the same person and is
// merged as before. A match on contact details with a different first name (a shared family phone, a typo, or a
// different person) is not merged: a new record is made and flagged for the desk to review on the Records page.

const first = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/** True when two first names plausibly belong to one person: equal, or one a short form of the other (Tobi, Tobiloba). */
export function sameFirstName(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = first(a);
  const y = first(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 3 && long.startsWith(short);
}

export type MatchDecision<T> = { kind: 'new' } | { kind: 'same'; record: T } | { kind: 'review'; record: T };

export function matchVisitor<T extends { firstName: string; phoneE164: string | null; email: string | null }>(
  incoming: { firstName: string; phoneE164: string | null; email?: string | null },
  existing: T[]
): MatchDecision<T> {
  const email = incoming.email?.trim().toLowerCase() || null;
  const hits = existing.filter(
    v => (incoming.phoneE164 && v.phoneE164 === incoming.phoneE164) || (email && v.email?.trim().toLowerCase() === email)
  );
  if (!hits.length) return { kind: 'new' };
  const same = hits.find(v => sameFirstName(v.firstName, incoming.firstName));
  return same ? { kind: 'same', record: same } : { kind: 'review', record: hits[0] };
}
