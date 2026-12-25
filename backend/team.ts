// Team roles (v1.6). Each team member has a default role from shared/people.ts; the lead can change it on the
// Team page. Roles are read by the server on every request, never taken from the browser. Free of the SDK so the
// rules are tested directly in test/team.test.ts.
import type { StaffRole } from './staff';

export const TEAM_ROLES: { id: StaffRole; label: string; hint: string }[] = [
  { id: 'lead', label: 'Lead', hint: 'Runs the desk: roles, settings, broadcasts, merges and corrections' },
  { id: 'pastor', label: 'Pastor', hint: 'Everything the lead can do, and reads pastoral notes' },
  { id: 'specialist', label: 'Red Carpet specialist', hint: 'Welcomes, calls and logs follow-ups' },
  { id: 'group_leader', label: 'Group leader', hint: 'Their own groups: roster and attendance, plus follow-ups' },
  { id: 'viewer', label: 'Leadership viewer', hint: 'Reads dashboards and records; cannot change anything' },
];

export const isRole = (r: unknown): r is StaffRole => TEAM_ROLES.some(x => x.id === r);

export interface RoleRow {
  id: string; // volunteer id
  role: StaffRole;
  /** Groups this person leads (group leaders). */
  groups: string[];
  updatedBy: string;
  updatedAt: string;
}

/** The role in force: the lead's assignment if there is one, otherwise the default. */
export function effectiveRole(defaultRole: StaffRole, row: RoleRow | undefined): StaffRole {
  return row && isRole(row.role) ? row.role : defaultRole;
}

/** Viewers read; nobody else is limited by this check (each write still checks its own rule). */
export const canWrite = (role: StaffRole | null) => role !== null && role !== 'viewer';

/** Role changes: the lead only, never their own, and the desk always keeps at least one lead. */
export function roleChangeError(input: {
  actor: string | null;
  actorRole: StaffRole | null;
  target: string;
  next: StaffRole;
  current: Record<string, StaffRole>;
}): string | null {
  if (!input.actor) return 'Sign in with your PIN first.';
  if (input.actorRole !== 'lead') return 'Only the lead can change roles.';
  if (!(input.target in input.current)) return 'That team member was not found.';
  if (input.target === input.actor) return 'Ask another lead to change your own role.';
  const leadsAfter = Object.entries(input.current).filter(([id, r]) => (id === input.target ? input.next : r) === 'lead').length;
  if (leadsAfter === 0) return 'The desk needs at least one lead.';
  return null;
}

/** Can this person take attendance or manage the roster for a group? */
export function leadsGroup(role: StaffRole | null, groupId: string, ledGroups: string[]): boolean {
  if (role === 'lead' || role === 'pastor') return true;
  return role === 'group_leader' && ledGroups.includes(groupId);
}

/** Desk settings the lead can change, with the bounds the server enforces. */
export const DESK_SETTINGS = {
  touchTarget: { min: 1, max: 5, fallback: 3, label: 'Touches per follow-up wave' },
  quietWeeks: { min: 2, max: 8, fallback: 3, label: 'Weeks away before someone shows as gone quiet' },
  retentionMonths: { min: 6, max: 60, fallback: 18, label: 'Months without contact before a record is offered for review' },
} as const;

export type DeskSettings = { -readonly [K in keyof typeof DESK_SETTINGS]: number };

export function readSettings(raw: Partial<Record<keyof DeskSettings, unknown>> | undefined): DeskSettings {
  const out = {} as DeskSettings;
  for (const k of Object.keys(DESK_SETTINGS) as (keyof DeskSettings)[]) {
    const rule = DESK_SETTINGS[k];
    const n = Number(raw?.[k]);
    out[k] = Number.isInteger(n) && n >= rule.min && n <= rule.max ? n : rule.fallback;
  }
  return out;
}

/** A change to the settings, or the reason it is refused. */
export function settingsChange(raw: unknown): { ok: true; value: Partial<DeskSettings> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Nothing to change.' };
  const value: Partial<DeskSettings> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k in DESK_SETTINGS)) continue;
    const rule = DESK_SETTINGS[k as keyof DeskSettings];
    const n = Number(v);
    if (!Number.isInteger(n) || n < rule.min || n > rule.max) return { ok: false, error: `${rule.label}: choose a whole number from ${rule.min} to ${rule.max}.` };
    value[k as keyof DeskSettings] = n;
  }
  if (!Object.keys(value).length) return { ok: false, error: 'Nothing to change.' };
  return { ok: true, value };
}
