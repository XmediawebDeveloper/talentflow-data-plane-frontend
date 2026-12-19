'use client';

import { useState } from 'react';
import { Tooltip } from '@/components/ui/tooltip';
import { Users, Shield, Pencil, Trash2, Crown, BarChart3, Clock, Search, X } from 'lucide-react';
import AppModal, { AppModalAction } from '@/components/ui/app-modal';
import { Team } from '@/lib/services/teamService';
import NameAvatar from '@/components/ui/name-avatar';
import { TeamUnitsSummary, LeadDeactivatedBadge, formatTeamDateTime, type TeamUnits } from './TeamCard';
import { TEAM_HELP, TeamInfoTip, inactiveMemberCount, inactiveSuffix } from './teamHelpText';
import { IconButton } from '@/components/ui/icon-button';
import LastActive from './LastActive';

/** The member list gets a search box from this many members. */
const MEMBER_SEARCH_FROM = 8;

/** Width of the Team popup in both modes (details + edit form): ~25% wider than `md`. */
export const TEAM_MODAL_WIDTH = 'sm:max-w-[840px]';

interface TeamDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  team: Team | null;
  userRole?: string;
  /** Switches the popup to the edit form. Omit to hide the button. */
  onEdit?: () => void;
  /** false = no teams:update — Edit stays visible but greyed with a tooltip. */
  canEdit?: boolean;
  onDelete?: () => void;
  /** false = no teams:delete — Delete stays visible but greyed with a tooltip. */
  canDelete?: boolean;
  /** True while the edit form is loading its user list. */
  isPreparingEdit?: boolean;
  /** This team's units over `unitsPeriod`; omitted when the user can't see usage. */
  units?: TeamUnits;
  /** What the units cover: "billing period", or "last 30 days" without one. */
  unitsPeriod?: string;
  /** Shows the units box even with no data for this team (`units` undefined → "—"). */
  showUnits?: boolean;
  /** Name of whoever created the team, when known. */
  createdByName?: string;
  /** Admin only: remove a (deactivated) member from this team. Omit to hide the button. */
  onRemoveMember?: (memberId: string) => Promise<void> | void;
  /** Admin only: clears a deactivated lead. Omit to hide the action. */
  onClearLead?: () => Promise<void> | void;
  /** User id → last sign-in (null = never). Omit / null to leave the line out;
   *  a member not in the map (e.g. deactivated) gets no line. */
  lastLoginById?: Map<string, string | null> | null;
}

export default function TeamDetailsModal({
  isOpen,
  onClose,
  team,
  onEdit,
  canEdit = false,
  onDelete,
  canDelete = false,
  isPreparingEdit = false,
  units,
  showUnits = false,
  createdByName,
  onRemoveMember,
  onClearLead,
  lastLoginById,
  unitsPeriod = 'last 30 days',
}: TeamDetailsModalProps) {
  // Two-step remove: first click arms "Confirm", second click removes.
  const [armedId, setArmedId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [clearingLead, setClearingLead] = useState(false);
  // Member search, remembered with the team it was typed for (the popup is reused across teams).
  const [memberSearch, setMemberSearch] = useState({ teamId: '', q: '' });
  if (!isOpen || !team) return null;
  const memberQuery = memberSearch.teamId === team.id ? memberSearch.q : '';
  const setMemberQuery = (q: string) => setMemberSearch({ teamId: team.id, q });

  const removeMember = async (memberId: string) => {
    if (!onRemoveMember) return;
    setRemovingId(memberId);
    try {
      await onRemoveMember(memberId);
    } finally {
      setRemovingId(null);
      setArmedId(null);
    }
  };

  const clearLead = async () => {
    if (!onClearLead) return;
    setClearingLead(true);
    try {
      await onClearLead();
    } finally {
      setClearingLead(false);
    }
  };

  const actions: AppModalAction[] = [];
  if (onDelete) {
    actions.push({
      label: 'Delete Team',
      onClick: canDelete ? onDelete : () => {},
      variant: 'destructive',
      icon: <Trash2 className="h-4 w-4" />,
      disabled: !canDelete || isPreparingEdit,
      title: !canDelete ? 'You do not have permission to delete teams' : undefined,
    });
  }
  if (onEdit) {
    actions.push({
      label: 'Edit Team',
      onClick: canEdit ? onEdit : () => {},
      icon: <Pencil className="h-4 w-4" />,
      disabled: !canEdit,
      loading: isPreparingEdit,
      title: !canEdit ? 'You do not have permission to edit teams' : undefined,
    });
  }


  const leadId = team.team_lead?.id;
  const members = [...(team.members ?? [])].sort((a, b) =>
    a.id === leadId ? -1 : b.id === leadId ? 1 : (a.name || a.email || '').localeCompare(b.name || b.email || '', undefined, { sensitivity: 'base' }),
  );
  // Name, email or role as shown on the row; trimmed, case-insensitive.
  const mq = memberQuery.trim().toLowerCase();
  const shownMembers = mq
    ? members.filter((m) => [m.name, m.email, m.role?.replace(/_/g, ' ')].some((v) => v?.toLowerCase().includes(mq)))
    : members;
  const initials = (team.name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  const statTile = 'rounded-xl border border-gray-100 bg-gray-50/60 p-3 dark:border-slate-700/60 dark:bg-slate-800/40';
  const statLabel = 'flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400';

  return (
    <AppModal
      mobileSheet
      tone="plain"
      open={isOpen}
      onCancel={onClose}
      // Shared with the edit form, so switching modes doesn't resize the popup.
      widthClassName={TEAM_MODAL_WIDTH}
      zIndexClass="z-50"
      closeButton
      // The header is the team itself: its initials and name.
      icon={<span className="text-sm font-bold tracking-wide">{initials || <Shield />}</span>}
      title={team.name}
      subtitle={`Team · ${team.member_count.toLocaleString()} ${team.member_count === 1 ? 'member' : 'members'}${inactiveSuffix(team)}`}
      ariaLabel={`Team details: ${team.name}`}
      actions={actions}
      footerStart={
        <span className="flex items-center gap-1.5 text-xs">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Created {formatTeamDateTime(team.created_at)}{createdByName ? ` by ${createdByName}` : ''} · Updated {formatTeamDateTime(team.updated_at)}
          </span>
        </span>
      }
    >
      <div className="space-y-5">
        {team.description && (
          <p className="whitespace-pre-line break-words border-l-2 border-brand-blue/30 pl-3 text-sm text-gray-600 dark:text-slate-400">
            {team.description}
          </p>
        )}

        {/* Summary strip — who leads it, how many people, what it used. */}
        <dl className={`grid grid-cols-1 gap-2 sm:gap-3 ${showUnits ? 'sm:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,1fr)]' : 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'}`}>
          <div className={statTile}>
            <dt className={statLabel}>
              <Crown className="h-3.5 w-3.5 text-brand-orange-deep" />
              Team Lead
            </dt>
            <dd className="mt-2">
              {team.team_lead ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <NameAvatar name={team.team_lead.name} fallback={team.team_lead.email} userId={team.team_lead.id} size="sm" />
                  <div className="min-w-0">
                    <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-slate-50">
                      <span className="truncate" title={team.team_lead.name}>{team.team_lead.name}</span>
                      {team.lead_is_active === false && <LeadDeactivatedBadge />}
                    </p>
                    <p className="truncate text-xs text-gray-500 dark:text-slate-400">{team.team_lead.email}</p>
                    {team.lead_is_active === false && onClearLead && (
                      <button
                        type="button"
                        onClick={clearLead}
                        disabled={clearingLead}
                        className="mt-1 rounded text-xs font-semibold text-brand-blue hover:underline disabled:opacity-50"
                      >
                        {clearingLead ? 'Clearing…' : 'Clear lead'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Not assigned
                  {onEdit && canEdit && <span className="block text-xs text-gray-500 dark:text-slate-500">Pick one with Edit Team.</span>}
                </p>
              )}
            </dd>
          </div>
          <div className={statTile}>
            <dt className={statLabel}>
              <Users className="h-3.5 w-3.5 text-brand-blue" />
              Members
            </dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-slate-50">
              {team.member_count.toLocaleString()}
            </dd>
          </div>
          {showUnits && (
            <div className={statTile}>
              <dt className={statLabel}>
                <BarChart3 className="h-3.5 w-3.5 text-brand-blue" />
                Units · {unitsPeriod}
              </dt>
              <dd className="mt-1.5">
                <TeamUnitsSummary units={units} />
              </dd>
            </div>
          )}
        </dl>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-slate-50">Members</h4>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium tabular-nums text-gray-600 dark:bg-slate-800 dark:text-slate-400">
              {members.length}
            </span>
            {inactiveMemberCount(team) > 0 && <TeamInfoTip text={TEAM_HELP.inactiveStillCounted} label="Why are inactive users still listed?" />}
          </div>
          {members.length >= MEMBER_SEARCH_FROM && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" aria-hidden />
              <input
                type="text"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="Search members..."
                aria-label="Search members"
                className="tf-input pl-10 pr-9"
              />
              {memberQuery && (
                <IconButton bare label="Clear search" tooltip="Clear search"
                  type="button"
                  onClick={() => setMemberQuery('')}
                  className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue dark:text-slate-400"
                >
                  <X className="h-3.5 w-3.5" />
                </IconButton>
              )}
            </div>
          )}
          {members.length > 0 && shownMembers.length === 0 ? (
            <p className="rounded-xl border border-gray-100 px-3 py-6 text-center tf-body-muted dark:border-slate-700/60">
              No members match &ldquo;{memberQuery.trim()}&rdquo;.{' '}
              <button type="button" onClick={() => setMemberQuery('')} className="font-semibold text-brand-blue hover:underline">Clear search</button>
            </p>
          ) : members.length > 0 ? (
            <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-100 dark:divide-slate-700/60 dark:border-slate-700/60">
              {shownMembers.map((member) => {
                const isLead = member.id === leadId;
                return (
                  <li
                    key={member.id}
                    className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 ${isLead ? 'bg-brand-orange/[0.04] dark:bg-orange-500/[0.06]' : ''}`}
                  >
                    <NameAvatar name={member.name} fallback={member.email} src={member.avatar_url} userId={member.id} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-slate-50">{member.name}</p>
                      <p className="truncate text-xs text-gray-500 dark:text-slate-400">{member.email}</p>
                      {lastLoginById?.has(member.id) && (
                        <p className="truncate"><LastActive inline at={lastLoginById.get(member.id) ?? null} /></p>
                      )}
                    </div>
                    {/* Badges take at most half the row (wrapping, the role
                        cut with its full text on hover): a long role
                        ("Hiring Manager Copy 12 …") squeezed the member's
                        name and email to "J…" on phones. */}
                    <div className="flex min-w-0 max-w-[50%] flex-wrap items-center justify-end gap-1.5">
                      {isLead && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange/10 px-2 py-0.5 text-xs font-medium text-brand-orange-deep ring-1 ring-brand-orange/20">
                          <Crown className="h-3 w-3" />
                          Lead
                        </span>
                      )}
                      {member.is_active === false && (
                        <Tooltip content="Deactivated user. Still counts towards the team size until an admin removes them.">
                          <span
                            tabIndex={0}
                            className="rounded-full bg-destructive-subtle px-2 py-0.5 text-xs font-medium text-destructive ring-1 ring-destructive-line"
                          >
                            Inactive
                          </span>
                        </Tooltip>
                      )}
                      {member.is_active === false && onRemoveMember && (
                        <button
                          type="button"
                          disabled={removingId === member.id}
                          onClick={() => (armedId === member.id ? removeMember(member.id) : setArmedId(member.id))}
                          onBlur={() => setArmedId((cur) => (cur === member.id ? null : cur))}
                          className="rounded-full border border-destructive-line px-2 py-0.5 text-xs font-medium text-destructive hover:bg-destructive-subtle disabled:opacity-50"
                        >
                          {removingId === member.id ? 'Removing…' : armedId === member.id ? 'Confirm remove' : 'Remove'}
                        </button>
                      )}
                      {member.role && (
                        <span title={member.role.replace(/_/g, ' ')} className="max-w-full truncate rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium capitalize text-gray-600 dark:bg-slate-800 dark:text-slate-400">
                          {member.role.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-200 bg-gray-50 py-8 text-center text-gray-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
              <Users className="h-5 w-5" />
              <p className="text-sm font-medium">No members yet</p>
              {onEdit && canEdit && <p className="text-xs text-gray-500 dark:text-slate-500">Add people with Edit Team.</p>}
            </div>
          )}
        </div>
      </div>
    </AppModal>
  );
}
