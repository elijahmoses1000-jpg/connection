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
  return <span className={stage === 'new' ? 'pill warn' : 'pill accent'}>{label}</span>;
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
