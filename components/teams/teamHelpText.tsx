'use client';

import { Info } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import type { Team } from '@/lib/services/teamService';

/**
 * One place for the rules that surprise people in Teams, so every screen words
 * them the same way (and a rule change is a one-line edit).
 */
export const TEAM_HELP = {
  oneTeamPerUser: (teamName: string) =>
    `Already in "${teamName}". A user can belong to one team: remove them from that team first, then add them here.`,
  usageAttribution:
    'Units are counted for the team a user was in when they used them. Moving a user to another team does not move their past usage; only their new usage counts for the new team.',
  nonAdminScope: 'You see only the teams you belong to or created.',
  inactiveStillCounted:
    'Deactivated users stay in their team (and count towards its size) until an admin removes them.',
  deleteTeamUsage:
    'Their past usage stays in the usage history. After the team is deleted, their new usage will not count for any team.',
} as const;

/** Number of deactivated users still sitting in a team. */
export function inactiveMemberCount(team: Pick<Team, 'members'>): number {
  return (team.members ?? []).filter((m) => m.is_active === false).length;
}

/** " (1 inactive)" — empty when everyone is active. */
export function inactiveSuffix(team: Pick<Team, 'members'>): string {
  const n = inactiveMemberCount(team);
  return n > 0 ? ` (${n} inactive)` : '';
}

/** Small ⓘ that explains a rule on hover / keyboard focus. */
export function TeamInfoTip({ text, label = 'More info' }: { text: string; label?: string }) {
  return (
    <Tooltip position="bottom" content={<span className="block max-w-64">{text}</span>}>
      <button
        type="button"
        aria-label={label}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full align-middle text-gray-500 transition-colors motion-reduce:transition-none hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-400"
      >
        <Info className="h-4 w-4" aria-hidden />
      </button>
    </Tooltip>
  );
}

/** A one-line muted note with the ⓘ icon, for the top of a tab. */
export function TeamNote({ text, className = '' }: { text: string; className?: string }) {
  return (
    <p className={`mb-3 flex items-start gap-2 text-xs text-gray-600 dark:text-slate-400 ${className}`}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" aria-hidden />
      <span>{text}</span>
    </p>
  );
}
