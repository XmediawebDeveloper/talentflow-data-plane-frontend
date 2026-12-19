'use client';

import { useState, useMemo } from 'react';
import { Search, Check, Crown, X } from 'lucide-react';
import { ApiUser } from '@/lib/services/userService';
import NameAvatar from '@/components/ui/name-avatar';
import { TEAM_HELP } from './teamHelpText';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';

/** A user who can't be picked because they're already in another team. */
export interface UnavailableUser {
  user: ApiUser;
  teamName: string;
}

interface MemberSelectorProps {
  availableUsers: ApiUser[];
  /** Users are still loading — show a loader instead of the (stale or empty) list. */
  isLoading?: boolean;
  selectedMemberIds: string[];
  onToggleMember: (userId: string) => void;
  /** Replaces the whole selection (Select all / Clear). */
  onSetMembers: (userIds: string[]) => void;
  teamLeadId?: string;
  onTeamLeadChange?: (userId: string) => void;
  showTeamLeadSelector?: boolean;
  /** Shown greyed under the list with their team, so it's clear why they can't be picked. */
  unavailableUsers?: UnavailableUser[];
}

/** "tenant_admin" → "Tenant Admin". */
const formatRole = (role: string) =>
  role.replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** Name, email or the role shown on the row (case-insensitive, `q` already trimmed + lowercased). */
const matches = (user: ApiUser, q: string) =>
  !q || user.name.toLowerCase().includes(q) || user.email.toLowerCase().includes(q) || (!!user.role && formatRole(user.role).toLowerCase().includes(q));
const byName = (a: ApiUser, b: ApiUser) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

export default function MemberSelector({
  availableUsers,
  isLoading = false,
  selectedMemberIds,
  onToggleMember,
  onSetMembers,
  teamLeadId = '',
  onTeamLeadChange,
  showTeamLeadSelector = true,
  unavailableUsers = [],
}: MemberSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const q = searchQuery.trim().toLowerCase();
  const canPickLead = showTeamLeadSelector && !!onTeamLeadChange;

  // A–Z, so a long list is scannable whatever order the API returned.
  const filteredUsers = useMemo(() => availableUsers.filter((u) => matches(u, q)).sort(byName), [availableUsers, q]);
  const filteredUnavailable = useMemo(
    () => unavailableUsers.filter(({ user }) => matches(user, q)).sort((a, b) => byName(a.user, b.user)),
    [unavailableUsers, q],
  );
  const selectedMembers = useMemo(
    () => availableUsers.filter((user) => selectedMemberIds.includes(user.id)),
    [availableUsers, selectedMemberIds],
  );
  const lead = selectedMembers.find((m) => m.id === teamLeadId);
  const allFilteredSelected = filteredUsers.length > 0 && filteredUsers.every((u) => selectedMemberIds.includes(u.id));

  // Select all = every user matching the search (keeps anyone already picked).
  const selectAllFiltered = () =>
    onSetMembers(Array.from(new Set([...selectedMemberIds, ...filteredUsers.map((u) => u.id)])));

  return (
    <div className="space-y-3">
      {/* The section heading above names this; here just the running count. */}
      <div className="flex items-center gap-2">
        <span className="sr-only">Team Members</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
            selectedMemberIds.length > 0
              ? 'bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 dark:bg-brand-blue/20 dark:text-blue-300'
              : 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          {selectedMemberIds.length} selected
        </span>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search users by name, email or role..."
          aria-label="Search users"
          className="tf-input pl-10 pr-9"
        />
        {searchQuery && (
          <IconButton bare label="Clear search" tooltip="Clear search"
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue dark:text-slate-400"
          >
            <X className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>

      {!isLoading && availableUsers.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-gray-500 dark:text-slate-500">
            {q ? `${filteredUsers.length} of ${availableUsers.length} users` : `${availableUsers.length} users`}
          </span>
          <span className="flex items-center gap-3">
            {filteredUsers.length > 0 && !allFilteredSelected && (
              <button type="button" onClick={selectAllFiltered} className="font-semibold text-brand-blue hover:underline">
                {q ? 'Select matching' : 'Select all'}
              </button>
            )}
            {selectedMemberIds.length > 0 && (
              <button
                type="button"
                onClick={() => onSetMembers([])}
                className="font-semibold text-gray-500 hover:text-gray-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </span>
        </div>
      )}

      <div className="tf-panel max-h-60 overflow-y-auto">
        {isLoading ? (
          <div aria-busy="true" aria-label="Loading users">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 border-b border-gray-100 dark:border-slate-700/60 px-3 py-2.5 last:border-b-0">
                <Skeleton className="h-5 w-5 shrink-0" />
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className={`h-3.5 ${i % 2 ? 'w-28' : 'w-36'}`} />
                  <Skeleton className="h-3 w-48 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredUsers.length === 0 && filteredUnavailable.length === 0 ? (
          <div className="p-6 text-center text-gray-500 dark:text-slate-500">
            <p className="text-sm">
              {q ? <>No users match &ldquo;{searchQuery.trim()}&rdquo;</> : 'No users available'}
            </p>
            {q && (
              <button type="button" onClick={() => setSearchQuery('')} className="mt-1 text-xs font-semibold text-brand-blue hover:underline">
                Clear search
              </button>
            )}
          </div>
        ) : (
          <>
            {filteredUsers.map((user) => {
              const isSelected = selectedMemberIds.includes(user.id);
              const isLead = user.id === teamLeadId;
              return (
                <div
                  key={user.id}
                  onClick={() => onToggleMember(user.id)}
                  role="checkbox"
                  aria-checked={isSelected}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleMember(user.id);
                    }
                  }}
                  className={`flex cursor-pointer items-center gap-3 border-b border-gray-100 dark:border-slate-700/60 px-3 py-2.5 transition-colors last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue/40 ${
                    isSelected
                      ? 'bg-brand-blue/[0.05] shadow-[inset_3px_0_0_0_var(--brand-blue)] dark:bg-brand-blue/10'
                      : 'hover:bg-gray-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                      isSelected ? 'border-brand-blue bg-brand-blue' : 'border-gray-300 dark:border-slate-600'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <NameAvatar name={user.name} fallback={user.email} src={user.avatar_url} userId={user.id} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate tf-row-name">{user.name}</p>
                    <p className="truncate tf-meta">{user.email}</p>
                  </div>
                  {user.role && (
                    <span className="tf-badge hidden shrink-0 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 sm:inline">
                      {formatRole(user.role)}
                    </span>
                  )}
                  {/* The lead is picked right on the row (selected members only). */}
                  {canPickLead && isSelected && (
                    <IconButton bare label={isLead ? `Remove ${user.name} as team lead` : `Make ${user.name} team lead`} tooltip={isLead ? 'Team lead — click to remove' : 'Make team lead'}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTeamLeadChange!(isLead ? '' : user.id);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-pressed={isLead}
                      className={`shrink-0 rounded-md p-1.5 transition-colors ${
                        isLead
                          ? 'bg-brand-blue text-white'
                          : 'text-gray-300 hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-600'
                      }`}
                    >
                      <Crown className="h-4 w-4" />
                    </IconButton>
                  )}
                </div>
              );
            })}
            {/* Already in another team — listed greyed, so it's clear why they can't be picked. */}
            {filteredUnavailable.map(({ user, teamName }) => (
              <div
                key={user.id}
                aria-disabled="true"
                title={TEAM_HELP.oneTeamPerUser(teamName)}
                className="flex cursor-not-allowed items-center gap-3 border-b border-gray-100 p-3 opacity-60 last:border-b-0 dark:border-slate-700/60"
              >
                <div className="h-5 w-5 shrink-0 rounded border-2 border-gray-200 bg-gray-100 dark:border-slate-700 dark:bg-slate-800" />
                <NameAvatar name={user.name} fallback={user.email} src={user.avatar_url} userId={user.id} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate tf-label">{user.name}</p>
                  <p className="truncate tf-meta">{user.email}</p>
                </div>
                <span className="tf-badge max-w-[40%] shrink-0 truncate bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400">
                  In {teamName}
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Lead summary, plus a nudge when there's exactly one member and no lead. */}
      {canPickLead && selectedMembers.length > 0 && (
        <p className="tf-meta">
          {lead ? (
            <>
              <Crown className="mr-1 inline h-3 w-3 text-brand-blue" />
              Team lead: <span className="font-medium text-gray-800 dark:text-slate-200">{lead.name}</span>
            </>
          ) : selectedMembers.length === 1 ? (
            <>
              No team lead yet.{' '}
              <button
                type="button"
                onClick={() => onTeamLeadChange!(selectedMembers[0].id)}
                className="font-semibold text-brand-blue hover:underline"
              >
                Make {selectedMembers[0].name} the lead
              </button>
            </>
          ) : (
            <>
              Team lead is optional — use <Crown className="mx-0.5 inline h-3 w-3" /> on a selected member.
            </>
          )}
        </p>
      )}
    </div>
  );
}
