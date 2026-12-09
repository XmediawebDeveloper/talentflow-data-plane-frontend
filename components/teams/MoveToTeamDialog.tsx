'use client';

import { useState } from 'react';
import { ArrowRightLeft, Search, Users, X } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import type { Team } from '@/lib/services/teamService';
import { TeamAvatar } from './TeamCard';
import { IconButton } from '@/components/ui/icon-button';

/** A search box appears above the list from this many teams. */
const SEARCH_FROM = 8;

interface MoveToTeamDialogProps {
  open: boolean;
  onClose: () => void;
  /** "Move to team" (members already in a team) or "Add to team" (unassigned users). */
  mode: 'move' | 'add';
  /** Who is being moved — "Priya Sharma" or "3 users". */
  subject: string;
  /** How many people join the picked team (for the size check). */
  count: number;
  teams: Team[];
  /** The team they are in now (left out of the list). Undefined for unassigned users. */
  fromTeamId?: string;
  /** The plan's largest team size; null = unlimited. */
  maxTeamSize?: number | null;
  onConfirm: (teamId: string) => Promise<void>;
}

/** Picks the team to move / add people to. Teams that would go over the plan's size are disabled. */
export default function MoveToTeamDialog({
  open,
  onClose,
  mode,
  subject,
  count,
  teams,
  fromTeamId,
  maxTeamSize = null,
  onConfirm,
}: MoveToTeamDialogProps) {
  const [teamId, setTeamId] = useState('');
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const verb = mode === 'move' ? 'Move' : 'Add';

  const options = teams
    .filter((t) => t.id !== fromTeamId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const q = query.trim().toLowerCase();
  // The picked team stays listed even when the search no longer matches it.
  const shown = q ? options.filter((t) => t.id === teamId || t.name.toLowerCase().includes(q)) : options;
  const wouldOverflow = (t: Team) => maxTeamSize != null && (t.member_count || 0) + count > maxTeamSize;

  const close = () => {
    if (saving) return;
    setTeamId('');
    onClose();
  };

  const confirm = async () => {
    if (!teamId || saving) return;
    setSaving(true);
    try {
      await onConfirm(teamId);
      setTeamId('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      mobileSheet
      tone="plain"
      open={open}
      onCancel={close}
      cancelDisabled={saving}
      size="sm"
      zIndexClass="z-50"
      icon={<ArrowRightLeft />}
      title={`${verb} to team`}
      subtitle={subject}
      actions={[
        {
          label: saving ? `${verb === 'Move' ? 'Moving' : 'Adding'}…` : verb,
          onClick: confirm,
          disabled: !teamId || saving,
          loading: saving,
          title: !teamId ? 'Pick a team first' : undefined,
        },
      ]}
    >
      {options.length === 0 ? (
        <p className="tf-body-muted">There is no other team to {verb.toLowerCase()} {count === 1 ? 'this user' : 'these users'} to. Create a team first.</p>
      ) : (
        <fieldset>
          <legend className="mb-2 tf-meta">
            {mode === 'move'
              ? 'They leave their current team. Their past usage stays with the old team.'
              : 'Pick the team they should join.'}
          </legend>
          {options.length >= SEARCH_FROM && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" aria-hidden />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search teams..."
                aria-label="Search teams"
                className="tf-input pl-10 pr-9"
              />
              {query && (
                <IconButton bare label="Clear search" tooltip="Clear search"
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue dark:text-slate-400"
                >
                  <X className="h-3.5 w-3.5" />
                </IconButton>
              )}
            </div>
          )}
          {shown.length === 0 && (
            <p className="rounded-xl border border-gray-100 px-3 py-6 text-center tf-body-muted dark:border-slate-700/60">
              No teams match &ldquo;{query.trim()}&rdquo;.{' '}
              <button type="button" onClick={() => setQuery('')} className="font-semibold text-brand-blue hover:underline">Clear search</button>
            </p>
          )}
          <ul className="max-h-72 divide-y empty:hidden divide-gray-100 overflow-y-auto rounded-xl border border-gray-100 dark:divide-slate-700/60 dark:border-slate-700/60">
            {shown.map((t) => {
              const full = wouldOverflow(t);
              const size = maxTeamSize != null ? `${t.member_count || 0} / ${maxTeamSize} members` : `${t.member_count || 0} members`;
              return (
                <li key={t.id}>
                  <label
                    title={full ? `Team full (${t.member_count || 0} / ${maxTeamSize}) — your plan allows up to ${maxTeamSize} members per team` : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 ${full ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-brand-blue/[0.04]'} ${teamId === t.id ? 'bg-brand-blue/[0.06]' : ''}`}
                  >
                    <input
                      type="radio"
                      name="move-to-team"
                      value={t.id}
                      checked={teamId === t.id}
                      disabled={full || saving}
                      onChange={() => setTeamId(t.id)}
                      className="tf-radio"
                    />
                    <TeamAvatar team={t} className="h-8 w-8 rounded-lg text-xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate tf-row-name" title={t.name}>{t.name}</span>
                      <span className="flex items-center gap-1 tf-meta tabular-nums">
                        <Users className="h-3 w-3 shrink-0" aria-hidden />
                        {size}
                        {full && <span className="font-medium text-destructive"> · Team full</span>}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </AppModal>
  );
}
