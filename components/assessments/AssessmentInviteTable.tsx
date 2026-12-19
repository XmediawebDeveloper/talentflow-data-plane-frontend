'use client';

import { Mail, Clock, Users, Eye, Pencil, MoreVertical, Check, Send} from 'lucide-react';
import { formatIST } from '@/lib/utils/dateUtils';
import { isValidEmailFormat } from '@/lib/utils/email';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { TRACKER_DIALOG_PLACEHOLDER_CLASS } from '@/lib/constants/trackerDialog';
import { VersionChip } from '@/components/assessments/AssessmentVersionHistoryPanel';
import AttemptTag from '@/components/attempts/AttemptTag';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { InviteSourceValue, assessmentInviteSource } from '@/components/AIInterviewInviteTable';
import { formatScore, SCORE_CELL_TEXT } from '@/lib/utils/score';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import InviteStatusChip from '@/components/ui/invite-status-chip';
import { TrackerTableSkeleton } from '@/components/ui/tracker-table-skeleton';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import {
  timelineEvents,
  buildInvitationRowActions,
  InvitationActionsMenu,
  isRevocableInvitation,
  canResendInvite,
  ViewFullHistoryLink,
  InvitationHistoryDialog,
  hasMoreTimelineHistory,
} from '@/components/AssessmentInviteActions';
import { useState } from 'react';
import { useAuth } from '@/components/providers/AuthProvider';
import { IconButton } from '@/components/ui/icon-button';
import { useUnitRefund } from '@/components/subscription/unit-disputes/FileDisputeModal';

/**
 * The candidate list for an ASSESSMENT invite tracker.
 *
 * One implementation for both places a recruiter meets it: the Assessments
 * page's "Assessments - Invite Status Tracking" popup, and the Invitation
 * Status tab on an assessment's own page. They were two different renderings
 * of one `listInvitations` payload — a full table in the popup, a five-row
 * summary of stacked cards in the tab — so the columns, the status wording and
 * the action rules a recruiter saw depended on which door they came in through.
 *
 * Moved here verbatim from the popup, which is why the popup is unchanged by
 * it: same shell, same auto-layout table, same sticky header and pinned
 * Actions column, same placeholders, same status vocabulary. Everything that
 * differs between the two hosts is a prop — the version columns are job-scope
 * only, the empty line is worded by whoever knows what the table is scoped to
 * — and nothing that does not differ is.
 *
 * Follows `AIInterviewInviteTable`, which did this for the interview tracker
 * first; the two are deliberately the same shape.
 */

/**
 * Past its configured expiry with no terminal state and no unit consumed: the
 * invite IS expired now, whatever the backend last wrote to `status`. Once a
 * unit has been consumed the candidate actually started, so expiry no longer
 * applies.
 *
 * NOT the interview tracker's `isInviteExpired`, which looks similar and is
 * not the same rule: an assessment invite that failed to send or bounced stays
 * Invite Failed / Bounced however long ago its deadline passed, because the
 * address is the problem and the deadline is beside the point. The interview
 * rule has no such statuses and would relabel both as Expired.
 */
export const isInviteExpired = (inv: any): boolean => {
  const s = inv.status;
  if (['completed', 'failed', 'bounced', 'abandoned', 'expired'].includes(s) || inv.completed_at || inv.bounced_at) return false;
  if (inv.unit_consumed) return false;
  return !!(inv.expires_at && new Date(inv.expires_at) < new Date());
};

/* ── Row rules ─────────────────────────────────────────────────────────
   Exported because the host needs the same rules for its bulk-select bar and
   its stat cards. Two copies is how a row's checkbox and its action menu came
   to disagree about whether it could be resent. */

/** Bulk-selection eligibility: an invite this table's own per-row menu
 *  (below, via buildInvitationRowActions) can revoke or resend. Reuses that
 *  menu's own rules — isRevocableInvitation (Invited/pending) and
 *  canResendInvite (Expired/Failed) — so a row's checkbox and its "..." menu
 *  can never disagree about what clicking that row can do, and the bulk bar
 *  can offer the same action the row itself offers. Matches the Invite
 *  Tracking popup's isBulkRevocable/isBulkResendable/isBulkActionable split. */
export const isBulkRevocable = isRevocableInvitation;
export const isBulkResendable = canResendInvite;
export const isBulkActionable = (inv: any): boolean => isBulkRevocable(inv) || isBulkResendable(inv);

/** Has a result to open. Only Completed / Auto Completed rows do — every other
 *  status has no attempt behind it, so the row does not navigate. */
export const isTrackedInviteCompleted = (inv: any): boolean =>
  (inv.status === 'completed' || !!inv.completed_at) && !!inv.attempt_id;

/** Proctoring-terminated (or walked out): `abandoned`, with an attempt behind
 *  it and no completion. */
export const isTrackedInviteTerminated = (inv: any): boolean =>
  (inv.status === 'abandoned' || !!inv.terminated_at)
  && !inv.completed_at
  && !!inv.attempt_id;

/** Rows that open the details page. Completed rows open it for the SCORES; a
 *  terminated row has none, but it has the recording and the Integrity Check
 *  evidence — the whole reason a recruiter opens a terminated candidate — and
 *  the details endpoint keys off the attempt, not the result, so it renders
 *  without one (2026-09-30). */
export const opensTrackedInviteDetails = (inv: any): boolean =>
  isTrackedInviteCompleted(inv) || isTrackedInviteTerminated(inv);

/** The bucket a row counts in, for the stat cards above the table. Reads
 *  expiry the way the badge does, so a card's number always matches the rows
 *  that selecting it produces — including clock-expired invites, which
 *  `status` still calls 'sent'. */
export const inviteStatusBucket = (inv: any): string => {
  if (isInviteExpired(inv)) return 'expired';
  if (inv.status === 'completed' || inv.completed_at) return 'completed';
  if (inv.status === 'failed') return 'failed';
  if (inv.status === 'bounced' || inv.bounced_at) return 'bounced';
  if (inv.status === 'expired') return 'expired';
  if (inv.status === 'abandoned') return 'abandoned';
  if (inv.status === 'started' || inv.started_at) return 'started';
  if (inv.status === 'opened' || inv.opened_at) return 'opened';
  if (inv.status === 'sent' || inv.sent_at) return 'sent';
  return 'pending';
};

// Delegates to the one shared, comprehensive format rule (lib/utils/email)
// rather than this file's own regex, so a "Change Email" address can't pass
// here while failing the exact same check on the Edit Invitation dialog or
// the backend that actually saves it.
export const isValidInviteEmail = (email: string) => isValidEmailFormat(email);

/** Badge wording and colours, in one place so a recruiter reads the same
 *  status wherever tracking was opened from. Expiry is resolved first, so a
 *  lapsed invite shows one Expired badge rather than its stale pre-expiry
 *  status with a chip beside it. */
export const InviteStatusBadge = ({ inv }: { inv: any }) => {
  const s = inv.status;
  if (isInviteExpired(inv)) return <InviteStatusChip kind="expired" />;
  if (s === 'completed' || inv.completed_at) {
    const autoCompleted = inv.termination_code === 'TENANT_SESSION_TIMEOUT';
    return <InviteStatusChip kind="completed" auto={autoCompleted} title={autoCompleted ? 'Auto-submitted when the assessment duration elapsed' : undefined} />;
  }
  if (s === 'failed') return <InviteStatusChip kind="invite_failed" />;
  if (s === 'bounced' || inv.bounced_at) return <InviteStatusChip kind="bounced" />;
  if (s === 'expired') return <InviteStatusChip kind="expired" />;
  if (s === 'abandoned') return <InviteStatusChip kind="terminated" title="Ended before completion — the candidate left the assessment" />;
  if (s === 'started' || inv.started_at) return <InviteStatusChip kind="in_progress" />;
  if (s === 'opened' || inv.opened_at) return <InviteStatusChip kind="system_check" title="Consent accepted — the candidate is on the system check step" />;
  if (s === 'sent' || inv.sent_at) return <InviteStatusChip kind="invited" />;
  return <InviteStatusChip kind="link_created" title="Link created — no email sent yet" />;
};

/* A score column as a phone-card footer chip: the same readiness rule and the
   same 70% mark (and blue-for-pass colouring) as the table's score cells. */
const InviteScoreChip = ({ label, score, scoringStatus }: { label: string; score: any; scoringStatus?: string }) => {
  const ready = score != null && scoringStatus !== 'processing' && scoringStatus !== 'pending';
  if (!ready) return <MobileStatChip tone="neutral">{label}: —</MobileStatChip>;
  const passed = score >= 70;
  return (
    <MobileStatChip tone={passed ? 'info' : 'danger'}>
      {label}: {formatScore(score)}% · {passed ? 'Pass' : 'Fail'}
    </MobileStatChip>
  );
};

/* The popup's own value for this class, kept beside the markup that uses it. */
const assessmentDropdownMenuItemClass = 'group';

export interface AssessmentInviteTableProps {
  invitations: any[];
  /** Nothing on screen yet — the spinner IS the body. A refresh over rows that
   *  are already there is the host's own veil, not this. */
  isInitialLoading: boolean;
  /** Drives the empty-state wording: filtered-to-nothing is not "none sent". */
  hasActiveFilters: boolean;
  /** What the empty state says when nothing is filtered — the host is what
   *  knows the scope the table was built for. */
  emptyMessage: string;
  /** Job Version / Assessment Version columns. Job scope only: with invites
   *  from several assessments in one table a row has to say which version it
   *  belongs to, and reading one assessment there is nothing to disambiguate. */
  showVersionColumns?: boolean;
  techEnabled: boolean;
  codingEnabled: boolean;

  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;

  /** This table's assessment is archived (its own status) — Copy Link,
   *  Resend, Edit and Revoke stay visible but disabled. Mirrors
   *  `AIInterviewInviteTable`'s `configArchived`. */
  archived?: boolean;
  /** This table's JD is disabled — same lock as `archived`. Mirrors
   *  `AIInterviewInviteTable`'s `jdDisabled`. */
  jdDisabled?: boolean;

  canOpenResult: (inv: any) => boolean;
  onOpenResult: (inv: any) => void;
  onResend: (inv: any) => void;
  /** Revoke / Edit (revoked → Save & Send). Optional: a host that does not
   *  wire them simply does not offer those actions. Copy Link needs no prop. */
  onRevoke?: (inv: any) => void;
  onEdit?: (inv: any) => void;
  revokingId?: string | null;

  /** The inline email editor. Held by the host, because the request it sends
   *  and the toasts it raises belong with the rest of that flow. */
  editingEmailId: string | null;
  newEmailValue: string;
  onNewEmailChange: (value: string) => void;
  onStartEditEmail: (inv: any) => void;
  onCancelEditEmail: () => void;
  onSubmitEmail: (inv: any) => void;
  isSendingChangeEmail: boolean;
  /** The invitation's assessment — enables "View full history" under each Timeline. */
  getAssessmentId?: (inv: AssessmentInviteTableProps['invitations'][number]) => string;
}

export default function AssessmentInviteTable({
  invitations,
  isInitialLoading,
  hasActiveFilters,
  emptyMessage,
  showVersionColumns = false,
  techEnabled,
  codingEnabled,
  selectedIds,
  onToggleSelect,
  archived = false,
  jdDisabled = false,
  canOpenResult,
  onOpenResult,
  onResend,
  onRevoke,
  onEdit,
  revokingId,
  editingEmailId,
  newEmailValue,
  onNewEmailChange,
  onStartEditEmail,
  onCancelEditEmail,
  onSubmitEmail,
  isSendingChangeEmail,
  getAssessmentId,
}: AssessmentInviteTableProps) {
  // "View full history": the invitation whose whole trail is open.
  const [historyTarget, setHistoryTarget] = useState<AssessmentInviteTableProps['invitations'][number] | null>(null);
  // Resend / Edit / Revoke need Assessments "Invite" (2026-11-10).
  const { isTenantAdmin: isOwnerForInvites, hasPermissionCode: hasCodeForInvites } = useAuth();
  const canInviteRows = isOwnerForInvites || hasCodeForInvites('assessments:invite');
  // Row ⋮ › Request unit refund on a started attempt (billing RBAC, greyed without it).
  const unitRefund = useUnitRefund();
  return (
    <>
      {unitRefund.modal}
      {getAssessmentId && (
        <InvitationHistoryDialog target={historyTarget} onClose={() => setHistoryTarget(null)} getAssessmentId={getAssessmentId} />
      )}
      {isInitialLoading ? (
        /* Nothing to show yet, so the skeleton IS the body - and it
           FILLS it, rather than collapsing the dialog to a 200px box
           that then jumps to table height when the rows land. The
           dialog's min-height reserves the space; this occupies it. */
        <TrackerTableSkeleton />
      ) : invitations.length === 0 ? (
        <div className={`${TRACKER_DIALOG_PLACEHOLDER_CLASS} text-gray-500 dark:text-slate-500`}>
          <Users className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-3 text-brand-blue/40" />
          <p className="text-sm">
            {hasActiveFilters ? 'No invitations match the current filters.' : emptyMessage}
          </p>
        </div>
      ) : (
        /* Outer border on the scroll shell rather than the table: the
           shell is what stays put, so a border on the table itself would
           scroll away with the content. Deliberately no overflow-hidden —
           the shell's overflow:auto is what lets the wide auto-layout
           table scroll sideways. */
        <>
        <div className={`${DESKTOP_TABLE_ONLY} tf-table-shell tf-table-shell--compact tf-table-shell--fill flex-1 min-h-0 border border-gray-200 dark:border-slate-700 rounded-lg`}>
          {/* Auto layout, not table-fixed. The colgroup widths summed
              past the table's min-width, so every column was scaled
              down; combined with the shell's white-space: nowrap the
              content overflowed its cell instead of reflowing, and the
              sticky header stopped lining up with the rows. Columns now
              size to their own content and the shell scrolls sideways.
              px-4 on every cell gives the consistent column gutter. */}
          <table className="w-max min-w-full">
            <thead>
              <tr className="border-b border-gray-200 dark:border-slate-700">
                <th className="tf-th-cell w-8 pl-4 pr-0 tf-sticky-col-left tf-th" aria-label="Select" />
                <th className="tf-th-cell text-left tf-th">Candidate</th>
                {/* hidden md:table-cell mirrors this column's <td>. Without
                    it the header carried one more cell than the body between
                    sm and md, shifting every heading after Timeline off its
                    column. */}
                <th className="tf-th-cell text-left tf-th hidden md:table-cell">Timeline</th>
                <th className="tf-th-cell text-left tf-th">Status</th>
                {/* Tech / Coding Score columns are conditional on the
                    assessment having that round enabled — same rule as
                    the Results page. Showing a "Coding Score" column
                    for a JD without a coding round produced a
                    permanent "—" column that confused recruiters. */}
                {techEnabled && (
                  <th className="tf-th-cell text-center tf-th">Tech Score</th>
                )}
                {codingEnabled && (
                  <th className="tf-th-cell text-center tf-th">Coding Score</th>
                )}
                <th className="tf-th-cell text-left tf-th">Invite Source</th>
                <th className="tf-th-cell text-left tf-th">CID</th>
                {/* Job scope only: with invites from several
                    assessments in one table, the row has to say which
                    job version its assessment belongs to - that is the
                    whole point of tracking a job rather than an
                    assessment. Reading one assessment there is nothing
                    to disambiguate, so neither column is there.

                    TWO columns, not one compound cell: a job version
                    and an assessment version are separate facts about
                    the row - the job was republished, the assessment
                    was re-authored - and they do not move together.
                    Side by side in this order they still read as the
                    relationship they are: this assessment version, on
                    that job version. */}
                {showVersionColumns && (
                  <th className="tf-th-cell text-left tf-th">Job Version</th>
                )}
                {showVersionColumns && (
                  <th className="tf-th-cell text-left tf-th">Assessment Version</th>
                )}
                <th className="tf-th-cell text-left tf-th tf-sticky-col">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
              {invitations.map((invitation: any) => {
  
                /* Only Completed / Auto Completed rows are interactive —
                   other statuses have no Result Details to open, so the
                   row carries no click handler, button role, or pointer
                   cursor. */
                const rowOpensDetails = canOpenResult(invitation);

                return (
                  <tr
                    key={invitation.id}
                    onClick={rowOpensDetails ? () => onOpenResult(invitation) : undefined}
                    onKeyDown={rowOpensDetails ? (e: React.KeyboardEvent) => {
                      // The row is exposed as a button to assistive tech,
                      // so it has to answer to the button keys too.
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      onOpenResult(invitation);
                    } : undefined}
                    role={rowOpensDetails ? 'button' : undefined}
                    tabIndex={rowOpensDetails ? 0 : undefined}
                    title={rowOpensDetails ? 'View result details' : undefined}
                    className={rowOpensDetails
                      ? 'transition-colors cursor-pointer hover:bg-brand-blue/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue/40'
                      : 'transition-colors hover:bg-gray-50 dark:hover:bg-slate-800'}
                  >
                    {/* stopPropagation: Complete rows navigate on click —
                        ticking a checkbox must never also open the row.
                        Only bulk-actionable rows (Invited/Expired/Failed) get
                        a checkbox; the rest keep a fixed-width slot so the
                        columns stay aligned. */}
                    <td className="tf-td pl-4 pr-0 align-top tf-sticky-col-left" onClick={(e) => e.stopPropagation()}>
                      {isBulkActionable(invitation) && !archived && !jdDisabled ? (
                        <IconButton bare label={`Select ${invitation.candidate_name || invitation.candidate_email || 'candidate'}`}
                          type="button"
                          role="checkbox"
                          aria-checked={selectedIds.has(invitation.id)}
                          onClick={() => onToggleSelect(invitation.id)}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                            selectedIds.has(invitation.id)
                              ? 'bg-brand-blue border-brand-blue'
                              : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600 hover:border-brand-blue/50'
                          }`}
                        >
                          {selectedIds.has(invitation.id) && <Check className="w-3 h-3 text-white" />}
                        </IconButton>
                      ) : (
                        <span className="inline-block w-5" />
                      )}
                    </td>
                    <td className="tf-td align-top">
                      <div className="flex items-center gap-3">
                        {/* Capped rather than free: under auto layout a
                            single long email would otherwise set the
                            column width for the whole table. */}
                        <div className="min-w-0 max-w-[180px] sm:max-w-[240px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <p className="tf-row-name truncate" title={capitalizedCase(invitation.candidate_name)}>{capitalizedCase(invitation.candidate_name)}</p>
                            <AttemptTag reshareCount={invitation.reshare_count} />
                          </div>
                          <p className="tf-meta truncate" title={invitation.candidate_email}>{invitation.candidate_email}</p>
                        </div>
                      </div>
                    </td>
                        <td className="tf-td align-top tf-meta hidden md:table-cell">
                          <div className="space-y-1">
                            {timelineEvents(invitation).length === 0 ? (
                              <div className="flex items-center gap-2 whitespace-nowrap">
                                <Clock className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                <span>Created: {formatIST(invitation.created_at)}</span>
                              </div>
                            ) : (
                              timelineEvents(invitation).map(({ label, at, Icon, tone }, i) => (
                                <div key={`${label}-${i}`} className="flex items-center gap-2 whitespace-nowrap">
                                  <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                                  <span className={tone}>{label}: {formatIST(at)}</span>
                                </div>
                              ))
                            )}
                            {getAssessmentId && hasMoreTimelineHistory(invitation) && (
                              <ViewFullHistoryLink onClick={() => setHistoryTarget(invitation)} />
                            )}
                          </div>
                        </td>
                    <td className="tf-td align-top">
                      {/* Status is the badge alone. Expiry is resolved inside
                          renderInviteStatusBadge, so a lapsed invite renders one Expired
                          badge — not its old status with a chip beside it — and
                          the failed row's "Incorrect Email" note now lives only
                          in the Edit Email flow. */}
                      {<InviteStatusBadge inv={invitation} />}
                    </td>
                    {/* Tech Score / Coding Score columns. Same pattern
                        as the Results page: percent number on top, small
                        Pass/Fail tag below, both colored against the 70%
                        threshold. Rounded so the value matches every
                        other surface (Results list, Detail view, PDF).
                        Show "—" until AI scoring is finished — surfacing
                        0% / Fail mid-evaluation was misleading because
                        the candidate's answers haven't been judged yet.
                        Cells are gated on the round being enabled for
                        this assessment so a Tech-only JD doesn't carry
                        an empty Coding column. */}
                    {/* Score is shown when a numeric value is on the
                        row. Earlier the gate also required
                        scoring_status === 'completed', but the
                        listInvitations endpoint didn't include that
                        field — which silently hid every score. The
                        backend now ships scoring_status; we still
                        treat its absence as "show the score if it
                        exists" so the popup keeps parity with the
                        Results page. */}
                    {techEnabled && (() => {
                      const techReady =
                        invitation.technical_score != null
                        && invitation.scoring_status !== 'processing'
                        && invitation.scoring_status !== 'pending';
                      return (
                        <td className="tf-td align-top text-sm text-center">
                          {techReady ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className={`${SCORE_CELL_TEXT} ${invitation.technical_score >= 70 ? 'text-brand-blue' : 'text-destructive'}`}>
                                {formatScore(invitation.technical_score)}%
                              </span>
                              <span className={`text-2xs font-medium px-1.5 py-0.5 rounded ring-1 ${invitation.technical_score >= 70 ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20' : 'bg-destructive-subtle text-destructive ring-destructive-line'}`}>
                                {invitation.technical_score >= 70 ? 'Pass' : 'Fail'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      );
                    })()}
                    {codingEnabled && (() => {
                      const codingReady =
                        invitation.coding_score != null
                        && invitation.scoring_status !== 'processing'
                        && invitation.scoring_status !== 'pending';
                      return (
                        <td className="tf-td align-top text-sm text-center">
                          {codingReady ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className={`${SCORE_CELL_TEXT} ${invitation.coding_score >= 70 ? 'text-brand-blue' : 'text-destructive'}`}>
                                {formatScore(invitation.coding_score)}%
                              </span>
                              <span className={`text-2xs font-medium px-1.5 py-0.5 rounded ring-1 ${invitation.coding_score >= 70 ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20' : 'bg-destructive-subtle text-destructive ring-destructive-line'}`}>
                                {invitation.coding_score >= 70 ? 'Pass' : 'Fail'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      );
                    })()}
                    {/* Invite Source — how this candidate was actually
                        invited, from the invitation's own resume_id. */}
                    <td className="tf-td align-top tf-body whitespace-nowrap">
                      <InviteSourceValue inv={assessmentInviteSource(invitation)} iconClassName="w-3.5 h-3.5" />
                    </td>
                    <td className="tf-td align-top">
                      <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                        {invitation.candidate_display_id || '-'}
                      </span>
                    </td>
                    {/* The job version this invite's assessment was
                        built against - the version panel's own blue
                        chip, so V2 reads the same wherever a recruiter
                        meets it. */}
                    {showVersionColumns && (
                      <td className="tf-td align-top">
                        <VersionChip kind="job" version={invitation._jd_version} />
                      </td>
                    )}
                    {/* The assessment version, in the panel's cyan -
                        the version and nothing else. The assessment's
                        own id sat under it and was noise in a column
                        asked for a version; the assessment is named in
                        the row's actions and on the page it opens. */}
                    {showVersionColumns && (
                      <td className="tf-td align-top">
                        <VersionChip kind="assessment" version={invitation._assessment_version} />
                      </td>
                    )}
                    <td className="tf-td align-top tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                      {/* Actions collapse into a kebab menu. This uses Radix's
                          DropdownMenu rather than the hand-rolled absolute
                          dropdown the cards above use, because this table sits
                          inside tf-table-shell (overflow: auto) — an absolutely
                          positioned menu would be clipped by the scroll
                          container. Radix portals the menu out of it. */}
                      {editingEmailId === invitation.id ? (
                        /* The email editor stays inline in the cell rather than
                           living in the menu: a text input inside a menu fights
                           the menu's own keyboard handling. Choosing "Edit Email"
                           closes the menu and swaps the cell to this form. Held
                           once here — it used to be duplicated across the bounced
                           and resendable branches. */
                        <div className="flex flex-col gap-1.5 min-w-[190px]">
                          <input
                            type="email"
                            value={newEmailValue}
                            onChange={e => onNewEmailChange(e.target.value)}
                            placeholder="new@email.com"
                            aria-invalid={newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue) ? 'true' : undefined}
                            className={`text-xs border rounded px-2 py-1 focus:outline-none focus:ring-2 w-full ${
                              newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue)
                                ? 'border-destructive focus:ring-destructive/40 focus:border-destructive'
                                : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/40 focus:border-brand-blue'
                            }`}
                            autoFocus
                          />
                          {newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue) && (
                            <p className="text-2xs text-destructive">Please enter a valid email address.</p>
                          )}
                          <div className="flex gap-1">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onSubmitEmail(invitation)}
                              disabled={!isValidInviteEmail(newEmailValue) || isSendingChangeEmail || newEmailValue.trim().toLowerCase() === (invitation.candidate_email || '').trim().toLowerCase()}
                              icon={<Send className="w-3 h-3" />}
                            >
                              {isSendingChangeEmail ? 'Sending…' : 'Send'}
                            </Button>
                            <Button variant="secondary" size="sm" onClick={onCancelEditEmail}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (() => {
                        /* The same toolkit — and so the same rules — as the
                           Invite Status Tracking popup: Copy Link, View
                           Results/Details, Resend, Edit Email, Edit, Revoke. */
                        const actions = buildInvitationRowActions(invitation, {
                          canInvite: canInviteRows,
                          unitRefund,
                          onResend,
                          onEditEmail: onStartEditEmail,
                          onEdit,
                          onRevoke,
                          revokingId,
                          onViewPreviousResult: (inv, attemptId) => onOpenResult({ ...inv, attempt_id: attemptId }),
                          onViewResult: canOpenResult(invitation) || invitation.status === 'completed' || !!invitation.completed_at
                            ? onOpenResult
                            : undefined,
                          archived,
                          jdDisabled,
                        });
                        // Nothing actionable — no trigger rather than an empty menu.
                        if (actions.length === 0) return null;
                        return <InvitationActionsMenu actions={actions} />;
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MobileRecordList className="flex-1 min-h-0 overflow-y-auto">
          {invitations.map((invitation: any) => {
            const rowOpensDetails = canOpenResult(invitation);
            const isSelected = selectedIds.has(invitation.id);
            const actions = editingEmailId === invitation.id ? [] : buildInvitationRowActions(invitation, {
              canInvite: canInviteRows,
              unitRefund,
              onResend,
              onEditEmail: onStartEditEmail,
              onEdit,
              onRevoke,
              revokingId,
              onViewPreviousResult: (inv, attemptId) => onOpenResult({ ...inv, attempt_id: attemptId }),
              onViewResult: canOpenResult(invitation) || invitation.status === 'completed' || !!invitation.completed_at
                ? onOpenResult
                : undefined,
              archived,
              jdDisabled,
            });
            return (
              <MobileRecordCard
                key={invitation.id}
                selected={isSelected}
                onClick={rowOpensDetails ? () => onOpenResult(invitation) : undefined}
                select={isBulkResendable(invitation) && !archived && !jdDisabled ? (
                  <IconButton bare label={`Select ${invitation.candidate_name || invitation.candidate_email || 'candidate'}`}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => onToggleSelect(invitation.id)}
                    className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-brand-blue border-brand-blue'
                        : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600 hover:border-brand-blue/50'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 text-white" />}
                  </IconButton>
                ) : undefined}
                idBadge={
                  <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                    {invitation.candidate_display_id || '-'}
                  </span>
                }
                badges={<InviteStatusBadge inv={invitation} />}
                title={
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate" title={capitalizedCase(invitation.candidate_name)}>{capitalizedCase(invitation.candidate_name)}</span>
                    <AttemptTag reshareCount={invitation.reshare_count} />
                  </span>
                }
                actions={actions.length > 0 ? <InvitationActionsMenu actions={actions} /> : undefined}
                meta={[
                  { icon: <Mail className="w-3.5 h-3.5" />, label: invitation.candidate_email },
                  { label: <InviteSourceValue inv={assessmentInviteSource(invitation)} iconClassName="w-3.5 h-3.5" /> },
                ]}
                fields={showVersionColumns ? [
                  { label: 'Job Version', value: <VersionChip kind="job" version={invitation._jd_version} /> },
                  { label: 'Assessment Version', value: <VersionChip kind="assessment" version={invitation._assessment_version} /> },
                ] : undefined}
                footer={(techEnabled || codingEnabled) ? (
                  <>
                    {techEnabled && <InviteScoreChip label="Tech" score={invitation.technical_score} scoringStatus={invitation.scoring_status} />}
                    {codingEnabled && <InviteScoreChip label="Coding" score={invitation.coding_score} scoringStatus={invitation.scoring_status} />}
                  </>
                ) : undefined}
              >
                <div className="mt-3 tf-meta space-y-1">
                  {timelineEvents(invitation).length === 0 ? (
                    <div className="flex items-center gap-2">
                      <Clock className="w-3 h-3 text-gray-500 flex-shrink-0" />
                      <span>Created: {formatIST(invitation.created_at)}</span>
                    </div>
                  ) : (
                    timelineEvents(invitation).map(({ label, at, Icon, tone }, i) => (
                      <div key={`${label}-${i}`} className="flex items-center gap-2">
                        <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                        <span className={tone}>{label}: {formatIST(at)}</span>
                      </div>
                    ))
                  )}
                  {getAssessmentId && hasMoreTimelineHistory(invitation) && (
                    <ViewFullHistoryLink onClick={() => setHistoryTarget(invitation)} />
                  )}
                </div>
                {editingEmailId === invitation.id && (
                  <div className="mt-3 flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="email"
                      value={newEmailValue}
                      onChange={e => onNewEmailChange(e.target.value)}
                      placeholder="new@email.com"
                      aria-invalid={newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue) ? 'true' : undefined}
                      className={`text-xs border rounded px-2 py-1 focus:outline-none focus:ring-2 w-full ${
                        newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue)
                          ? 'border-destructive focus:ring-destructive/40 focus:border-destructive'
                          : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/40 focus:border-brand-blue'
                      }`}
                      autoFocus
                    />
                    {newEmailValue.trim().length > 0 && !isValidInviteEmail(newEmailValue) && (
                      <p className="text-2xs text-destructive">Please enter a valid email address.</p>
                    )}
                    <div className="flex gap-1">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onSubmitEmail(invitation)}
                        disabled={!isValidInviteEmail(newEmailValue) || isSendingChangeEmail || newEmailValue.trim().toLowerCase() === (invitation.candidate_email || '').trim().toLowerCase()}
                        icon={<Send className="w-3 h-3" />}
                      >
                        {isSendingChangeEmail ? 'Sending…' : 'Send'}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={onCancelEditEmail}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </MobileRecordCard>
            );
          })}
        </MobileRecordList>
        </>
      )}
    </>
  );
}
