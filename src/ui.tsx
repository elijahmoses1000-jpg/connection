// Small shared pieces of the interface: avatars, stage pills, dates and the types the desk reads.
import { STAGES, type Stage } from '../shared/people';

export interface PersonRow {
  id: string;
  kind: 'visitor' | 'member';
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  area: string | null;
  lifeStage: string | null;
  stage: Stage;
  groupId: string | null;
  groupName: string;
  visits: number;
  consentContact: boolean;
  careFlag: boolean;
  simulated: boolean;
  source: string;
  crmStatus: 'pending' | 'synced' | 'failed' | 'skipped' | null;
  createdAt: string;
  lastSeenAt: string;
  welcomeStatus: 'proposed' | 'approved' | 'rejected' | null;
  quiet: boolean;
  patternReason: string | null;
  openFollowups: number;
  nextFollowup: string | null;
  touches: Record<'mon_tue_pre_midweek' | 'sat_sun_pre_sunday' | 'extended_care', number>;
  lastTouch: Touchpoint | null;
  claim: { by: string; byName: string; expiresAt: string } | null;
}

export interface Touchpoint {
  id: string;
  personId: string;
  cycleWindow: 'mon_tue_pre_midweek' | 'sat_sun_pre_sunday' | 'extended_care';
  touchpointNumber: number;
  channel: string;
  outcome: string;
  volunteer: string;
  volunteerName: string;
  summary: string;
  nextAngle: string | null;
  createdAt: string;
}

/** "Locked by Halima (12m left)", or null when nobody holds the person. */
export function claimLabel(claim: PersonRow['claim'], me: string): string | null {
  if (!claim) return null;
  const mins = Math.max(1, Math.ceil((new Date(claim.expiresAt).getTime() - Date.now()) / 60000));
  if (mins <= 0) return null;
  return claim.by === me ? `You have this one (${mins}m left)` : `${claim.byName.replace('Pastor ', '')} is on this one (${mins}m left)`;
}

/** The x/3 touchpoint badge for a rotation wave. */
export function TouchBadge({ n }: { n: number }) {
  const shown = Math.min(n, 3);
  return (
    <span className={shown >= 3 ? 'pill accent' : shown === 0 ? 'pill warn' : 'pill'} aria-label={`${shown} of 3 touchpoints`}>
      {shown}/3
    </span>
  );
}

export interface Followup {
  id: string;
  personId: string;
  personName: string;
  assignee: string;
  assigneeName: string;
  kind: 'whatsapp' | 'call' | 'coffee' | 'visit' | 'pastoral';
  dueAt: string;
  note: string | null;
  status: 'open' | 'done';
  outcome: 'reached' | 'no_answer' | 'not_needed' | null;
  createdAt: string;
  doneAt: string | null;
}

export const FOLLOWUP_KINDS: { id: Followup['kind']; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'call', label: 'Phone call' },
  { id: 'coffee', label: 'Coffee chat' },
  { id: 'visit', label: 'Visit' },
  { id: 'pastoral', label: 'Pastoral' },
];

export const kindLabel = (k: Followup['kind']) => FOLLOWUP_KINDS.find(x => x.id === k)?.label ?? k;

export const fullName = (p: { firstName: string; lastName: string | null }) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ');

export function Avatar({ first, last, size }: { first: string; last?: string | null; size?: 'sm' | 'lg' }) {
  const initials = `${first[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase();
  return (
    <span className={size ? `avatar ${size}` : 'avatar'} aria-hidden="true">
      {initials}
    </span>
  );
}

export function StagePill({ stage }: { stage: Stage }) {
  const label = STAGES.find(s => s.id === stage)?.label ?? stage;
  return <span className={stage === 'welcomed' ? 'pill warn' : 'pill accent'}>{label}</span>;
}

/** "+2348030000001" becomes "+234 803 000 0001", so a number never breaks mid-way. */
export const showPhone = (p: string) =>
  /^\+234\d{10}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 10)} ${p.slice(10)}` : p;

const lagos = { timeZone: 'Africa/Lagos' } as const;

export const longDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-GB', {
    ...lagos,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

export const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-GB', {
    ...lagos,
    day: 'numeric',
    month: 'short',
  });

export function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} day${days === 1 ? '' : 's'} ago`;
  const weeks = Math.round(days / 7);
  return `${weeks} weeks ago`;
}

/** "Due today", "Due tomorrow", "2 days late". Dates are YYYY-MM-DD in Lagos time. */
export function dueLabel(due: string, today: string): { text: string; late: boolean } {
  const diff = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (diff === 0) return { text: 'Due today', late: false };
  if (diff === 1) return { text: 'Due tomorrow', late: false };
  if (diff > 1) return { text: `Due ${shortDate(due)}`, late: false };
  return { text: `${-diff} day${diff === -1 ? '' : 's'} late`, late: true };
}

export function lagosToday(): string {
  return new Date(Date.now() + 3600000).toISOString().slice(0, 10);
}

export function Skeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: i === 0 ? 28 : 56, width: i === 0 ? '40%' : '100%' }} />
      ))}
    </div>
  );
}

/**
 * The Connection mark: a brook (two flowing lines) inside a rounded square. Drawn here, not an icon-set glyph,
 * so the brand looks deliberate on every screen.
 */
export function Logo({ label = 'Connection', sub }: { label?: string; sub?: string }) {
  return (
    <>
      <span className="mark" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 6.2c2-1.6 4-1.6 6 0s4 1.6 6 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M2 10.4c2-1.6 4-1.6 6 0s4 1.6 6 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
        </svg>
      </span>
      {label}
      {sub && <small>{sub}</small>}
    </>
  );
}
