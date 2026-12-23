'use client';

import { Users, Mail, Play, Check, CheckCircle, Clock, Eye, TrendingUp, RefreshCw, Loader2, Ban, Send, FileText, Undo2 } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { MobileRecordCard, MobileStatChip } from '@/components/ui/mobile-record-card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { INVITE_SOURCE_FILTER_OPTIONS, RESULT_FILTER_OPTIONS } from '@/components/ai-interview/ColumnFilterFields';
import { assessmentInviteSource, InviteSourceValue } from '@/components/AIInterviewInviteTable';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTrackerPoll } from '@/lib/hooks/useTrackerPoll';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import api from '@/lib/services/api';
import { formatIST } from '@/lib/utils/dateUtils';
import InviteFilterBar, {
  EMPTY_INVITE_FILTERS,
  ASSESSMENT_INVITE_STATUS_OPTIONS,
  hasActiveInviteFilters,
  type InviteFilterState,
} from '@/components/InviteFilterBar';
import InviteStatCards, { INVITE_CARD_TONES } from '@/components/InviteStatCards';
import ResendLinkModal from '@/components/recruitment/ResendLinkModal';
import { assessmentResendExpiry } from '@/lib/utils/resendExpiry';
import { jdService, type JDLineageVersion } from '@/lib/services/jdService';
import { JobLockBadge, JobLockBanner, JobVersionsLockBanner, JobVersionStatusPill, jobLockKindOf, splitJobVersions } from '@/components/jobs/JobLockNotice';
import { ASSESSMENT_JOB_ARCHIVED_MESSAGE, ASSESSMENT_JOB_DISABLED_MESSAGE } from '@/lib/utils/assessmentJobLock';
import { jobStatusBadgeKind } from '@/components/jobs/JobStatusBadge';
import RevokeLinkModal from '@/components/recruitment/RevokeLinkModal';
import { TRACKER_DIALOG_PANEL_CLASS, TRACKER_DIALOG_PLACEHOLDER_CLASS } from '@/lib/constants/trackerDialog';
import { TrackerTableSkeleton } from '@/components/ui/tracker-table-skeleton';
import { assessmentService, isAssessmentArchived } from '@/lib/services/assessmentService';
import { isJdDisabled } from '@/lib/utils/assessmentJobLock';
import {
  resolveInviteStatus,
  isInviteExpired,
  timelineEvents,
  hasMoreTimelineHistory,
  buildInvitationRowActions,
  InvitationActionsMenu,
  InvitationActionButtons,
  ViewFullHistoryLink,
  InvitationHistoryDialog,
  RevokeInvitationDialog,
  ReshareInvitationDialog,
  SystemIssueBadge,
  EditInvitationModal,
  isRevocableInvitation,
  canResendInvite,
  canReshareInvite,
} from '@/components/AssessmentInviteActions';
import BulkReshareModal, { type BulkResharePreviewItem } from '@/components/recruitment/BulkReshareModal';
import { useBackgroundReshare } from '@/components/bulk-invite/useBackgroundReshare';
import { formatScore, SCORE_CELL_TEXT } from '@/lib/utils/score';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import { isAllowedVersion } from '@/lib/utils/versionLimit';
import InviteStatusChip, { type InviteStatusKind } from '@/components/ui/invite-status-chip';
import { StatusLegend, UpdatedAgo } from '@/components/ui/guided-tracker';
import ListPagination from '@/components/ListPagination';
import { TrackerCheckbox, TrackerSelectAll, TrackerStatusTabs, TrackerTabHint, TrackerTimeline, TrackerScorePill, trackerSelection, TRACKER_LOOK_PANEL_CLASS, TRACKER_LOOK_BODY_CLASS, TrackerBulkBar, type TrackerTab, type TrackerSelectGroup } from '@/components/ui/tracker-look';
import { VersionChip } from '@/components/assessments/AssessmentVersionHistoryPanel';
import AttemptTag from '@/components/attempts/AttemptTag';
import { loadJobAssessmentVersions } from '@/components/talent-match-invite/inviteVersions';
import { useAuth } from '@/components/providers/AuthProvider';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { useUnitRefund } from '@/components/subscription/unit-disputes/FileDisputeModal';

/* Per-row actions: Resend / Copy Link always, plus Revoke (while an invite is
   still unopened) and Edit (name + email, revoked-only, then Save & Send) when
   the host allows changes - the same set, rules and dialogs as the Assessments
   page's Track Invites popup and the AI Interview tracker on this page. Fixing
   a bad address of a failed/bounced invite (Edit Email / Change Email) still
   lives only on the Assessments page. */

interface TrackInvitesModalProps {
  isOpen: boolean;
  onClose: () => void;
  jdId: string;
  jdTitle: string;
  /** The JD's short id and job version — shown as `JD-xxx · title · V1`. The
   *  tracker can span job versions; the JD Version filter narrows it. */
  jdShortId?: string;
  jobVersion?: number | null;
  /** Lets the host open a candidate's result without leaving its page (Job
   *  Details renders the detail view inline). Falls back to navigating to the
   *  standalone results-details route when not supplied. */
  onViewResult?: (invitation: any) => void;
  /** Footer "Invite More" - the host closes this tracker and opens its own
   *  invite flow. Left out, the button is not shown. */
  onInviteMore?: () => void;
  /** Shown (greyed, as the tooltip) when Invite More is not allowed — the
   *  button stays visible (RBAC grey-out rule). */
  inviteMoreDeniedReason?: string;
  /** This JD is disabled — Copy Link / Revoke on an Invited row, Edit on a
   *  Revoked row and Resend on an Expired row stay visible but disabled, the
   *  same lock the Assessments page's own Track Invites popup applies. */
  jdDisabled?: boolean;
  /** Called after a revoke / edit changed invitations, once this popup's own
   *  rows are reloaded - so the host's counts refresh at once. */
  onChanged?: () => void | Promise<void>;
  /** Opens pre-filtered to one candidate (their email) — the bulk-send
   *  popup's per-row "Track status". */
  initialSearch?: string;
  /** Rows a page. Default 5. */
  pageSize?: number;
  /** Paging under the table (the house ListPagination) instead of in the
   *  footer; the footer keeps just Cancel / Invite More. Default: on. */
  paginationBelowTable?: boolean;
  /** First-time-user aids, added on top of everything the tracker has: a
   *  card-filter hint, a status legend, each row's main action as a visible
   *  button, Refresh with "Updated … ago", a clearer Select All, helpful
   *  empty states, a red Revoked card and swipeable cards on phones. Default: on. */
  guided?: boolean;
  /** The assessments to track, when the host has already resolved them — the
   *  Assessments page's Track on one assessment, or on a whole job across all
   *  its job versions (each with `jd_version` set to the version it belongs
   *  to). Left out, the popup reads every assessment of `jdId` itself. */
  assessments?: any[];
  /** Reopened by the host after the user left from inside it (View Result)
   *  and came back: the saved status, search, filters and page come back.
   *  Off, the popup opens fresh as before. */
  restoreView?: boolean;
}


const INVITES_PAGE_SIZE = 5;

/* Paging under the table: the popup, not the table, scrolls on a short
   screen — scrollbar room reserved (no sideways jump), header and footer
   pinned. */
/* Paging under the table: every row at least the height of one whose Timeline
   carries its two events and View full history (69px), so rows with and
   without the link line up the same. A table row's height is its minimum. */
const ROW_MIN_H = 'h-[69px]';
const PAGED_PANEL_CLASS = '!overflow-y-auto [scrollbar-gutter:stable] [&>.tf-tracker-header]:sticky [&>.tf-tracker-header]:top-0 [&>.tf-tracker-header]:z-20 [&>.tf-tracker-footer]:sticky [&>.tf-tracker-footer]:bottom-0 [&>.tf-tracker-footer]:z-20 xl:!max-w-[80rem] 2xl:!max-w-[88rem] h-[min(54rem,calc(100dvh-1.5rem))] sm:h-[min(54rem,calc(100dvh-2rem))] md:h-[min(54rem,calc(100dvh-3rem))]';
/* guided: the Status dropdown in the cards' own keys, so a picked card always
   shows its name there (the default list uses the stored statuses, which
   left the dropdown blank for Invited / In Progress / Terminated / Revoked). */
const ASSESSMENT_CARD_STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'invited', label: 'Invited' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'expired', label: 'Expired' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'revoked', label: 'Revoked' },
  { value: 'failed', label: 'Invite Failed' },
];
const ASSESSMENT_LEGEND: InviteStatusKind[] = ['invited', 'system_check', 'in_progress', 'completed', 'terminated', 'expired', 'revoked', 'invite_failed'];

// Effective status + expiry + timeline milestones now live in
// AssessmentInviteActions (resolveInviteStatus / isInviteExpired /
// timelineEvents) so this surface can't drift from the other two.
const getEffectiveStatus = resolveInviteStatus;

/* The stat cards' buckets — the AI Interview tracker's set. One bucket per
   invite, so the counts add up and a card filters to exactly what it counts.
   Invite Failed / Bounced share the Invite Failed tab (guided). */
type CardBucket = 'invited' | 'in_progress' | 'completed' | 'expired' | 'terminated' | 'revoked' | 'failed';
/* 'failed' too, for the Invite Failed tab — its bucket (Invite Failed + Bounced) is
   what the tab counts, so it filters to the same rows. */
const CARD_KEYS = new Set<string>(['invited', 'in_progress', 'completed', 'expired', 'terminated', 'revoked', 'failed']);
const cardBucketOf = (inv: any): CardBucket => {
  const s = resolveInviteStatus(inv);
  if (s === 'completed') return 'completed';
  if (s === 'revoked') return 'revoked';
  if (s === 'abandoned') return 'terminated';
  if (s === 'expired' || isInviteExpired(inv)) return 'expired';
  if (s === 'failed' || s === 'bounced') return 'failed';
  if (s === 'started' || s === 'opened') return 'in_progress';
  return 'invited';
};

export default function TrackInvitesModal({ isOpen, onClose, jdId, jdTitle, jdShortId, jobVersion, onViewResult, onInviteMore, inviteMoreDeniedReason, jdDisabled: jdDisabledProp = false, onChanged, initialSearch, pageSize: initialPageSize = INVITES_PAGE_SIZE, paginationBelowTable = true, guided = true, assessments: scopedAssessments, restoreView = false }: TrackInvitesModalProps) {
  // Resend / Edit / Revoke need Assessments "Invite" (2026-11-10).
  const { isTenantAdmin: isOwnerForInvites, hasPermissionCode: hasCodeForInvites } = useAuth();
  const canInviteRows = isOwnerForInvites || hasCodeForInvites('assessments:invite');
  const router = useRouter();
  /* guided: a Completed or Terminated row opens its result on a click (and
     Enter / Space) — the ⋮ menu's View Results, which needs the attempt. */
  type ResultRow = { attempt_id?: string | null; status?: string };
  const canOpenResult = (inv: ResultRow): boolean =>
    guided && !!inv.attempt_id && ['completed', 'abandoned'].includes(resolveInviteStatus(inv));
  const rowOpenProps = (inv: ResultRow) => canOpenResult(inv) ? {
    onClick: () => openResult(inv),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openResult(inv); } },
    role: 'button' as const,
    tabIndex: 0,
    title: 'View results',
  } : {};

  // One rule for both the mobile cards and the desktop table: stay in place if
  // the host can show the result itself, otherwise fall back to the route.
  const openResult = (invitation: any) => {
    if (onViewResult) {
      onViewResult(invitation);
      return;
    }
    router.push(
      `/recruitment/assessments/${invitation.assessment_id}/results/details`
      + `?candidate_id=${invitation.attempt_id}`
      + `${invitation.candidate_display_id ? `&cid=${encodeURIComponent(invitation.candidate_display_id)}` : ''}`
      + `&from=jd&jd_id=${jdId}`
    );
  };
  const [isLoading, setIsLoading] = useState(true);
  const [invitations, setInvitations] = useState<any[]>([]);
  // Why the last read failed; shown when there are no rows to keep.
  const [loadError, setLoadError] = useState<unknown>(null);
  /* Every assessment the tracker loaded (the opened scope + its job's other versions). */
  const [loadedAssessments, setLoadedAssessments] = useState<{ version?: number; jd_version?: number }[]>([]);
  const [, setStats] = useState({
    total: 0,
    invited: 0,
    expired: 0,
    started: 0,
    completed: 0,
    failed: 0,
    terminated: 0,
    revoked: 0,
  });
  /* The AI tracker's extra filters (no Job Version — this is one job version). */
  /* Opened on one job version (an assessment's Track): the rest of the job's
     versions are loaded too, and the filter starts on the opened one. */
  const [jdVersionFilter, setJdVersionFilter] = useState('');
  /* Set once, on the first load that adds other versions: the filter then
     starts on the opened version, so the first view is what it always was. */
  const jdFilterSeeded = useRef(false);
  const [assessmentVersionFilter, setAssessmentVersionFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  /* Filters run over the merged list rather than being pushed to the API.
     Unlike the per-assessment tracker on the Assessments page, this popup
     aggregates every assessment attached to the JD, and the stat cards are
     computed from that whole set — filtering server-side would silently
     narrow the totals too. */
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState<InviteFilterState>(() => (
    initialSearch ? { ...EMPTY_INVITE_FILTERS, search: initialSearch } : EMPTY_INVITE_FILTERS
  ));
  const [page, setPage] = useState(1);
  // Rows a page: the host's size to start, then the pager's 5 / 10 / 20 / 40 / 100.
  const [pageSize, setPageSize] = useState(initialPageSize);
  /* The view is saved per job as it changes, and put back only when the host
     reopens the popup on the way back from a result (`restoreView`); a fresh
     open drops the old one. Page last, after the filters. Remounts the filter
     bar (its search box reads `filters.search` once). */
  const viewStorageKey = `track-invites:${jdId}`;
  const viewRestored = useListStatePersistence(
    viewStorageKey,
    { filters, jdVersionFilter, assessmentVersionFilter, sourceFilter, resultFilter, pageSize, page },
    (s) => {
      if (!restoreView || initialSearch) {
        try { sessionStorage.removeItem(`listState:${viewStorageKey}`); } catch { /* ignore */ }
        return;
      }
      if (s.filters && typeof s.filters === 'object') setFilters({ ...EMPTY_INVITE_FILTERS, ...s.filters });
      if (typeof s.jdVersionFilter === 'string') {
        // The first load must not re-seed it to the opened version.
        jdFilterSeeded.current = true;
        setJdVersionFilter(s.jdVersionFilter);
      }
      if (typeof s.assessmentVersionFilter === 'string') setAssessmentVersionFilter(s.assessmentVersionFilter);
      if (typeof s.sourceFilter === 'string') setSourceFilter(s.sourceFilter);
      if (typeof s.resultFilter === 'string') setResultFilter(s.resultFilter);
      if (typeof s.pageSize === 'number' && s.pageSize > 0) setPageSize(s.pageSize);
      if (typeof s.page === 'number' && s.page >= 1) setPage(s.page);
    },
  );
  const [resendingId, setResendingId] = useState<string | null>(null);
  /* The row's Resend asks first — the shared resend popup — like the
     Assessments page's own Track Invites popup. */
  const [resendTarget, setResendTarget] = useState<{ id: string; assessment_id?: string; candidate_email?: string; sent_at?: string | null; created_at?: string | null; expires_at?: string | null } | null>(null);
  const [historyTarget, setHistoryTarget] = useState<any | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);
  const [reshareTarget, setReshareTarget] = useState<any | null>(null);
  const [editTarget, setEditTarget] = useState<any | null>(null);
  useEffect(() => {
    if (isOpen && jdId) loadInvitations();
  }, [isOpen, jdId]);

  /* The job versions the host's assessments belong to. Several = a job-wide
     tracker; one = that version (which can differ from `jdId`, e.g. a job
     row whose only assessment is on an older version). */
  const scopeJdIds = new Set((scopedAssessments ?? []).map((a: { jd_id?: string }) => a.jd_id).filter((id): id is string => !!id));
  const jobWide = scopeJdIds.size > 1;
  const statusJdId = scopeJdIds.size === 1 ? [...scopeJdIds][0] : jdId;

  /* That version's own status, read once: a Disabled / Archived job gets its
     badge beside the job name in the header, and a banner. */
  const [jdStatus, setJdStatus] = useState<{ jdId: string; status: string | null } | null>(null);
  useEffect(() => {
    if (!isOpen || !statusJdId || jobWide) return;
    let cancelled = false;
    jdService.get(statusJdId)
      .then((jd) => { if (!cancelled) setJdStatus({ jdId: statusJdId, status: jd.status ?? null }); })
      .catch(() => { /* unknown — no badge */ });
    return () => { cancelled = true; };
  }, [isOpen, statusJdId, jobWide]);
  const jobBadge = !jobWide && jdStatus?.jdId === statusJdId ? jobStatusBadgeKind(jdStatus.status) : null;
  /* Disabled / Archived: badge + banner, and the row actions and Invite More
     turned off here too — whatever the host passed — so the banner is true. */
  const jobLock = jobBadge === 'disabled' || jobBadge === 'archived' ? jobBadge : null;
  const jdDisabled = jdDisabledProp || !!jobLock;
  const jobLockMessage = jobLock === 'archived' ? ASSESSMENT_JOB_ARCHIVED_MESSAGE : ASSESSMENT_JOB_DISABLED_MESSAGE;

  /* Job-wide tracker: each job version's own status (the job's lineage). A
     Disabled / Archived version is named in a banner, and its rows' actions
     and checkboxes are turned off — the other versions keep theirs. */
  const [lineage, setLineage] = useState<{ jdId: string; versions: JDLineageVersion[] } | null>(null);
  useEffect(() => {
    if (!isOpen || !jdId || !jobWide) return;
    let cancelled = false;
    jdService.getLineageVersions(jdId)
      .then((versions) => { if (!cancelled) setLineage({ jdId, versions: versions || [] }); })
      .catch(() => { /* unknown — no banner, host's lock only */ });
    return () => { cancelled = true; };
  }, [isOpen, jdId, jobWide]);
  const scopeVersions = jobWide && lineage?.jdId === jdId ? lineage.versions.filter((v) => scopeJdIds.has(v.id)) : [];
  const versionLocks = splitJobVersions(scopeVersions);
  const lockedJdIds = new Set(scopeVersions.filter((v) => ['disabled', 'archived'].includes(String(v.status).toLowerCase())).map((v) => v.id));
  const rowJdLocked = (inv: { _jd_id?: string }): boolean => !!inv._jd_id && lockedJdIds.has(inv._jd_id);
  /* A Disabled / Archived version's status, for its rows' Job Version cell. */
  const rowJdLockKind = (inv: { _jd_id?: string }) =>
    jobLockKindOf(inv._jd_id ? scopeVersions.find((v) => v.id === inv._jd_id)?.status : null);
  // Auto-refresh so pixel-fired status updates are reflected automatically
  useTrackerPoll(isOpen && !!jdId, () => loadInvitations(true)); // silent = don't show spinner

  const loadInvitations = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      // The host's assessments, or every assessment for this JD
      const baseItems: any[] = scopedAssessments ?? (await api.get('/assessments', {
        params: { jd_id: jdId, page_size: 100 }
      })).data?.items ?? [];
      /* One job version in scope: add the job's other versions' assessments,
         so the JD Version filter can switch to them. */
      const baseJdIds = new Set(baseItems.map((a: any) => a.jd_id).filter(Boolean));
      let siblingItems: any[] = [];
      let openedItems: any[] = baseItems;
      if (baseJdIds.size === 1) {
        const [scopeJdId] = [...baseJdIds] as string[];
        const known = new Set(baseItems.map((a: any) => a.id));
        const jobWideList = await loadJobAssessmentVersions(scopeJdId).catch(() => []);
        siblingItems = jobWideList
          .filter((v) => v.raw && !known.has(v.id) && v.jdId !== scopeJdId)
          .map((v) => ({ ...v.raw, jd_version: v.jobVersion ?? v.raw?.jd_version }));
        const openedVersion = baseItems[0]?.jd_version ?? jobVersion ?? jobWideList.find((v) => v.jdId === scopeJdId)?.jobVersion;
        // The opened version's rows need their number for the filter to match them.
        if (openedVersion != null) openedItems = baseItems.map((a: any) => (a.jd_version == null ? { ...a, jd_version: openedVersion } : a));
        if (siblingItems.length > 0 && openedVersion != null && !jdFilterSeeded.current) {
          jdFilterSeeded.current = true;
          setJdVersionFilter(String(openedVersion));
        }
      }
      const assessmentItems: any[] = [...openedItems, ...siblingItems];
      setLoadedAssessments(assessmentItems);

      if (assessmentItems.length === 0) {
        setInvitations([]);
        setStats({ total: 0, invited: 0, expired: 0, started: 0, completed: 0, failed: 0, terminated: 0, revoked: 0 });
        setIsLoading(false);
        return;
      }

      const allInvitations: any[] = [];
      for (const assessment of assessmentItems) {
        try {
          /* Every page, not just the first 100: a big send would otherwise
             drop candidates from the list and the cards. */
          const PAGE = 200;
          const items: any[] = [];
          for (let p = 1; p <= 50; p++) {
            const res = await api.get(`/assessments/${assessment.id}/invitations`, { params: { page: p, page_size: PAGE } });
            const pageItems: any[] = res.data?.items ?? [];
            items.push(...pageItems);
            if (pageItems.length < PAGE || items.length >= (res.data?.total ?? 0)) break;
          }
          const invitationsResponse = { data: { items } };
          if (invitationsResponse.data?.items) {
            // Carry the source assessment's enabled-round flags onto each
            // invitation row so the table can decide per-row whether to
            // render a Tech Score / Coding Score cell. Without this the
            // popup shows an empty Coding column for tech-only assessments
            // (and vice versa).
            allInvitations.push(...invitationsResponse.data.items.map((inv: any) => ({
              ...inv,
              assessment_title: assessment.title,
              assessment_id: assessment.id,
              assessment_version: assessment.version,
              // Job Version / Assessment Version columns — same fields the
              // Assessments page's job-scoped Track Invites popup stamps
              // (_jd_version / _assessment_version), so VersionChip renders
              // identically here.
              _jd_version: assessment.jd_version ?? jobVersion ?? undefined,
              _assessment_version: assessment.version,
              // Its job version's own id — a Disabled / Archived version's rows lock.
              _jd_id: assessment.jd_id,
              ...assessmentInviteSource(inv),
              assessment_technical_enabled: assessment.technical_enabled,
              assessment_coding_enabled: assessment.coding_enabled,
              assessment_status: assessment.status,
              // The owning job version's own Disabled/Archived status — a
              // whole-job tracker spans several job versions that can each
              // disagree, so this per-row value (not the single `jdDisabled`
              // prop, which only fits a one-JD view) is what actually locks
              // Resend/Revoke/Edit via `buildInvitationRowActions`.
              _jd_status: assessment._jd_status,
            })));
          }
        } catch (err) {
          console.warn(`Failed to load invitations for assessment ${assessment.id}:`, err);
        }
      }

      // Single-bucket classifier so stats stay mutually exclusive — same
      // rule as the assessment-level popup. Every invitation falls into
      // exactly one of completed / failed / expired / started / sent.
      const _now = new Date();
      const _bucket = (inv: any): 'completed' | 'failed' | 'terminated' | 'expired' | 'started' | 'sent' => {
        const s = (inv.status || '').toLowerCase();
        if (s === 'completed' || inv.completed_at) return 'completed';
        // 'abandoned' = candidate walked out mid-assessment. Counted on its own
        // as "Terminated" (AI Interview wording), NOT as an invite failure.
        if (s === 'abandoned') return 'terminated';
        if (['failed', 'bounced'].includes(s)) return 'failed';
        if (s === 'expired') return 'expired';
        if (!inv.started_at && !inv.unit_consumed && inv.expires_at && new Date(inv.expires_at) < _now) {
          return 'expired';
        }
        if (s === 'started' || (inv.started_at && !inv.completed_at)) return 'started';
        return 'sent';
      };
      void _bucket;
      const count = (b: CardBucket) => allInvitations.filter((inv) => cardBucketOf(inv) === b).length;
      const newStats = {
        total: allInvitations.length,
        invited: count('invited'),
        started: count('in_progress'),
        completed: count('completed'),
        expired: count('expired'),
        terminated: count('terminated'),
        revoked: count('revoked'),
        failed: count('failed'),
      };

      setInvitations(allInvitations);
      setLoadError(null);
      setStats(newStats);
      setLoadedAt(Date.now());
    } catch (error) {
      console.error('Failed to load invitations:', error);
      setLoadError(error);
      if (!silent) {
        showErrorToast(error, "Couldn't load invitations", {
          id: 'track-invites-load',
          retry: () => loadInvitations(),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendInvitation = async (invitation: any) => {
    setResendingId(invitation.id);
    try {
      await assessmentService.resendInvitation(invitation.assessment_id, invitation.id);
      await loadInvitations(true);
      toast.success('New invitation link generated and emailed!');
      setSelectedIds(new Set());
    } catch (error: any) {
      console.error('Failed to resend invitation:', error);
      showErrorToast(error, "Couldn't resend invitation");
    } finally {
      setResendingId(null);
      setResendTarget(null);
    }
  };

  // A revoke / edit changed the rows: reload this list, then tell the host.
  const handleInvitesChanged = async () => {
    setSelectedIds(new Set());
    await loadInvitations(true);
    await onChanged?.();
  };

  // Row ⋮ › Request unit refund on a started attempt (billing RBAC, greyed without it).
  const unitRefund = useUnitRefund();

  // Edit / Revoke are wired unconditionally — same as the Assessments page's
  // own Track Invites popup and the AI Interview tracker — so the menu only
  // ever hides an action based on the invite's status (via
  // buildInvitationRowActions), never on a separate permission check. A
  // disabled JD still greys them out via `jdDisabled` below.
  const rowActionOptions = {
    unitRefund,
    onResend: (inv) => setResendTarget(inv),
    onReshare: (inv: any) => setReshareTarget(inv),
    resendingId,
    onEdit: (inv: any) => setEditTarget(inv),
    onRevoke: (inv: any) => setRevokeTarget(inv),
    revokingId: revokeTarget?.id,
    onViewPreviousResult: (row: any) => openResult(row),
  };

  const filtersActive = hasActiveInviteFilters(filters) || !!(jdVersionFilter || assessmentVersionFilter || sourceFilter || resultFilter);
  /* The JD versions that hold an assessment — the Assessments page's Job
     Versions list (a draft JD version with no assessment is left out) — not
     only the ones that already have invites. */
  const scopeAssessmentList: any[] = loadedAssessments.length ? loadedAssessments : (scopedAssessments ?? []);
  const numSort = (a: number, b: number) => b - a;
  const jdVersions = [...new Set<number>([
    ...scopeAssessmentList.map((a) => a.jd_version),
    ...invitations.map((inv: any) => inv._jd_version),
  ].filter((v): v is number => typeof v === 'number'))].sort(numSort);
  /* Assessment versions offered: the picked JD version's own, else every one. */
  const assessmentVersions = [...new Set<number>([
    ...scopeAssessmentList
      .filter((a) => !jdVersionFilter || String(a.jd_version ?? '') === jdVersionFilter)
      .map((a) => a.version),
    ...invitations
      .filter((inv: any) => !jdVersionFilter || String(inv._jd_version ?? '') === jdVersionFilter)
      .map((inv: any) => inv.assessment_version),
  ].filter((v): v is number => typeof v === 'number'))].sort(numSort);
  /* The counts follow the JD Version filter, so a tab counts what it lists. */
  const stats = useMemo(() => {
    const rows = jdVersionFilter ? invitations.filter((inv: any) => String(inv._jd_version ?? '') === jdVersionFilter) : invitations;
    const count = (b: CardBucket) => rows.filter((inv: any) => cardBucketOf(inv) === b).length;
    return {
      total: rows.length,
      invited: count('invited'),
      started: count('in_progress'),
      completed: count('completed'),
      expired: count('expired'),
      terminated: count('terminated'),
      revoked: count('revoked'),
      failed: count('failed'),
    };
  }, [invitations, jdVersionFilter]);
  const completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  /* guided: the count cards as status tabs — same keys and counts. */
  const statusTabs: TrackerTab[] = [
    { key: 'all', label: 'All', value: stats.total },
    { key: 'invited', label: 'Invited', value: stats.invited },
    { key: 'in_progress', label: 'In Progress', value: stats.started },
    { key: 'completed', label: 'Completed', value: stats.completed },
    { key: 'expired', label: 'Expired', value: stats.expired },
    { key: 'terminated', label: 'Terminated', value: stats.terminated },
    { key: 'revoked', label: 'Revoked', value: stats.revoked },
    { key: 'failed', label: 'Invite Failed', value: stats.failed },
  ];

  /* Matches the server-side filter the Assessments page applies, so the same
     search finds the same people from either entry point: free text over
     name / email / candidate id, status over the derived status (not the raw
     field, which can be stale), and an inclusive invite-date range. */
  const filteredInvitations = useMemo(() => {
    const term = filters.search.trim().toLowerCase();
    const from = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`) : null;
    // Inclusive of the whole end day, not midnight at its start.
    const to = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`) : null;

    return invitations.filter((inv: any) => {
      if (term) {
        const haystack = [
          inv.candidate_name,
          inv.candidate_email,
          inv.email,
          inv.candidate_display_id,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      if (filters.status !== 'all') {
        if (CARD_KEYS.has(filters.status)) {
          if (cardBucketOf(inv) !== filters.status) return false;
        } else if (getEffectiveStatus(inv) !== filters.status) return false;
      }
      if (jdVersionFilter && String(inv._jd_version ?? '') !== jdVersionFilter) return false;
      if (assessmentVersionFilter && String(inv.assessment_version ?? '') !== assessmentVersionFilter) return false;
      if (sourceFilter && inv.invite_source !== sourceFilter) return false;
      if (resultFilter) {
        const scored = getEffectiveStatus(inv) === 'completed' && typeof inv.passed === 'boolean';
        if (resultFilter === 'unscored' ? scored : !scored || (resultFilter === 'pass') !== inv.passed) return false;
      }

      if (from || to) {
        const raw = inv.invited_at || inv.sent_at || inv.created_at;
        if (!raw) return false;
        const invitedAt = new Date(raw);
        if (Number.isNaN(invitedAt.getTime())) return false;
        if (from && invitedAt < from) return false;
        if (to && invitedAt > to) return false;
      }

      return true;
    });
  }, [invitations, filters, jdVersionFilter, assessmentVersionFilter, sourceFilter, resultFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredInvitations.length / pageSize));
  // Clamped rather than stored: the list refreshes every 15s and a filter can
  // shrink it under the current page at any moment.
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleInvitations = filteredInvitations.slice(pageStart, pageStart + pageSize);
  /* Row height: tighter when the table grows to its rows (paging under it). */
  const cellY = paginationBelowTable ? 'py-2' : 'py-3';
  const tdY = paginationBelowTable ? '!py-2' : '';
  /* guided: Status and scores right after the candidate, then Timeline, Job
     Version, Assessment, Assessment Version, and Invite Source last before
     Actions. */
  const reorderColumns = guided;
  /* The Timeline cell shows the latest two events; the rest are one click away
     in View full history (every table's Timeline). */
  const timelineLimit = 2;

  /* Bulk selection — same control, wording and rules as the Assessments
     page's own job-scoped Track Invites popup: any row this popup's own
     per-row menu can revoke or resend gets a checkbox, scoped to the rows on
     the current page. Which bulk BUTTON appears depends on the ticked
     selection being uniformly one status-class or the other; a mixed
     Invited+Expired selection shows neither. */
  /* Re-share: Completed / Terminated rows, the same rule as the row's own Re-share action. */
  const isBulkReshareable = (inv: any): boolean => canReshareInvite(inv) && !canResendInvite(inv) && !isRevocableInvitation(inv);
  const isBulkActionable = (inv: any): boolean => isRevocableInvitation(inv) || canResendInvite(inv) || isBulkReshareable(inv);
  const inviteArchived = (inv: any): boolean => isAssessmentArchived(inv.assessment_status);
  /* `jdDisabled` fits a one-JD view; a whole-job tracker spans several job
     versions, so a row's own `_jd_status` (stamped per assessment above) is
     checked too, the same fallback `buildInvitationRowActions` already uses. */
  const inviteJdDisabled = (inv: any): boolean => jdDisabled || isJdDisabled(inv?._jd_status ?? inv?.jd_status);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /* guided: a selection can reach past this page ("Select all pages"), so the
     selected rows and the bulk actions read every filtered row; otherwise this
     page only, as before. */
  const selectionScope = guided ? filteredInvitations : visibleInvitations;
  const isRowSelectable = (inv: (typeof invitations)[number]): boolean => isBulkActionable(inv) && !inviteArchived(inv) && !inviteJdDisabled(inv) && !rowJdLocked(inv);
  const selectableIds = visibleInvitations
    .filter((inv: any) => isBulkActionable(inv) && !inviteArchived(inv) && !inviteJdDisabled(inv) && !rowJdLocked(inv))
    .map((inv: any) => inv.id);
  const selectedRows = selectionScope.filter((inv: any) => selectedIds.has(inv.id));
  /* guided: each bulk button acts on its own kind of the selection. */
  const revocableSelected = selectedRows.filter(isRevocableInvitation);
  const resendableSelected = selectedRows.filter(canResendInvite);
  const reshareableSelected = selectedRows.filter(isBulkReshareable);
  /* "Select all pages": every Invited / Expired row the filters match. */
  const allPagesIds: string[] = filteredInvitations.filter(isRowSelectable).map((inv) => inv.id);
  const allPagesChecked = allPagesIds.length > 0 && allPagesIds.every((id) => selectedIds.has(id));
  const allRevocable = selectedRows.length > 0 && selectedRows.every(isRevocableInvitation);
  const allResendable = selectedRows.length > 0 && selectedRows.every(canResendInvite);
  const allReshareable = selectedRows.length > 0 && selectedRows.every(isBulkReshareable);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id: string) => selectedIds.has(id));
  const toggleSelectAll = () =>
    setSelectedIds(() => (allSelected ? new Set<string>() : new Set<string>(selectableIds)));
  /* guided: Select All picks one kind at a time — Invited (to revoke) or
     Expired (to resend) on this page — so a selection always has an action.
     The pill's checkbox and the header checkbox share the rule. */
  const selectGroups: TrackerSelectGroup[] = [
    { key: 'invited', label: 'Invited', action: 'revoke', ids: visibleInvitations.filter((inv) => selectableIds.includes(inv.id) && isRevocableInvitation(inv)).map((inv) => inv.id) },
    { key: 'expired', label: 'Expired', action: 'resend', ids: visibleInvitations.filter((inv) => selectableIds.includes(inv.id) && canResendInvite(inv)).map((inv) => inv.id) },
    { key: 'reshare', label: 'Completed / Terminated', action: 're-share', ids: visibleInvitations.filter((inv) => selectableIds.includes(inv.id) && isBulkReshareable(inv)).map((inv) => inv.id) },
  ];
  const pageSelection = trackerSelection(selectGroups, selectedIds, setSelectedIds);
  const toggleSelectOne = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  /* Reloads (paging, filtering, the 15s refresh moving a candidate forward)
     can leave selected ids pointing at rows that are gone or no longer
     eligible — drop those so the bulk button's count always matches what an
     action would actually do. */
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(selectionScope.filter(isBulkActionable).map((inv: any) => inv.id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionScope, jdDisabled]);

  const [showBulkResendConfirm, setShowBulkResendConfirm] = useState(false);
  const [bulkReshareRows, setBulkReshareRows] = useState<typeof selectedRows | null>(null);
  const reshareInBackground = useBackgroundReshare('assessment');
  const [isBulkResending, setIsBulkResending] = useState(false);
  const [showBulkRevokeConfirm, setShowBulkRevokeConfirm] = useState(false);
  const [isBulkRevoking, setIsBulkRevoking] = useState(false);

  // Bulk resend — same endpoint as the single-row Resend, called per
  // invitation. Sequential on purpose: a burst of parallel resends is exactly
  // the kind of thing mail rate-limiters punish.
  const handleBulkResend = async () => {
    const targets = selectionScope.filter((inv: any) => selectedIds.has(inv.id) && canResendInvite(inv));
    if (targets.length === 0) {
      setShowBulkResendConfirm(false);
      return;
    }
    setIsBulkResending(true);
    let sent = 0;
    let failedCount = 0;
    const failedIds = new Set<string>();
    for (const inv of targets) {
      try {
        await assessmentService.resendInvitation(inv.assessment_id, inv.id);
        sent++;
      } catch (error) {
        console.error(`Failed to resend invitation ${inv.id}:`, error);
        failedCount++;
        failedIds.add(inv.id);
      }
    }
    if (sent > 0) toast.success(`New invitation link${sent === 1 ? '' : 's'} sent to ${sent} candidate${sent === 1 ? '' : 's'}.`);
    if (failedCount > 0) showErrorToast(null, `Couldn't resend ${failedCount} invitation${failedCount === 1 ? '' : 's'}`);
    setShowBulkResendConfirm(false);
    setIsBulkResending(false);
    /* Any success: reload (clears the selection), then keep only the failed
       rows ticked for a retry. All failed: nothing changed — keep the
       selection as is. */
    if (sent > 0) {
      await handleInvitesChanged();
      setSelectedIds(failedIds);
    }
  };

  // Bulk revoke — offered whenever the selection is revocable, mirroring the
  // per-row Revoke action's own gate.
  const handleBulkRevoke = async () => {
    const targets = selectedRows.filter(isRevocableInvitation);
    if (targets.length === 0) {
      setShowBulkRevokeConfirm(false);
      return;
    }
    setIsBulkRevoking(true);
    let revoked = 0;
    let failedCount = 0;
    const failedIds = new Set<string>();
    for (const inv of targets) {
      try {
        await assessmentService.revokeInvitation(inv.assessment_id, inv.id);
        revoked++;
      } catch (error) {
        console.error(`Failed to revoke invitation ${inv.id}:`, error);
        failedCount++;
        failedIds.add(inv.id);
      }
    }
    if (revoked > 0) toast.success(`Revoked ${revoked} invitation${revoked === 1 ? '' : 's'}.`);
    if (failedCount > 0) showErrorToast(null, `Couldn't revoke ${failedCount} invitation${failedCount === 1 ? '' : 's'}`);
    setShowBulkRevokeConfirm(false);
    setIsBulkRevoking(false);
    /* Any success: reload (clears the selection), then keep only the failed
       rows ticked for a retry. All failed: keep the selection as is. */
    if (revoked > 0) {
      await handleInvitesChanged();
      setSelectedIds(failedIds);
    }
  };

  // "Go to page" input for the footer — buffered locally so a partial edit
  // doesn't get clobbered by currentPage until Enter/blur commits it.
  const [goToPage, setGoToPage] = useState(String(currentPage));
  useEffect(() => {
    setGoToPage(String(currentPage));
  }, [currentPage]);
  const commitGoToPage = () => {
    const target = Math.round(Number(goToPage));
    if (Number.isFinite(target) && target >= 1 && target <= totalPages) {
      setPage(target);
    } else {
      setGoToPage(String(currentPage));
    }
  };

  const resultsLabel = filtersActive
    ? `${filteredInvitations.length} matching invite${filteredInvitations.length === 1 ? '' : 's'}`
    : `Showing ${filteredInvitations.length === 0 ? 0 : pageStart + 1} to ${pageStart + visibleInvitations.length} of ${filteredInvitations.length} invites`;

  const pageBtn =
    'px-2 sm:px-3 py-1 sm:py-1.5 text-sm border border-gray-200 dark:border-slate-700 ' +
    'bg-white dark:bg-slate-900 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed ' +
    'hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue transition-colors';

  if (!isOpen) return null;

  // Status badge labels and styling kept in lockstep with the
  // assessment-level popup (Assessments.tsx) so a recruiter sees the
  // same wording — "System Check" / "Invited" / "Invite Failed" —
  // regardless of which surface they opened the popup from. That wording now
  // mirrors the AI Interview lifecycle (Invited -> System Check -> In Progress
  // -> Completed / Terminated); the underlying status values are unchanged.
  const getStatusBadge = (inv: any) => {
    /* One badge — the status the Timeline ends on, as the Assessments page
       reads it: a link that ran out before the candidate started is Expired,
       whatever step (Invited / System Check) it reached first. */
    if (isInviteExpired(inv)) return <InviteStatusChip kind="expired" title="The link expired before the candidate started" />;
    const effective = getEffectiveStatus(inv);
    if (effective === 'completed') return <InviteStatusChip kind="completed" />;
    if (effective === 'failed') return <InviteStatusChip kind="invite_failed" />;
    if (effective === 'bounced') return <InviteStatusChip kind="bounced" />;
    if (effective === 'revoked') return <InviteStatusChip kind="revoked" />;
    if (effective === 'expired') return <InviteStatusChip kind="expired" />;
    if (effective === 'abandoned') return <InviteStatusChip kind="terminated" title="Ended before completion — the candidate left the assessment" />;
    if (effective === 'started') return <InviteStatusChip kind="in_progress" />;
    if (effective === 'opened') return <InviteStatusChip kind="system_check" title="Consent accepted — the candidate is on the system check step" />;
    if (inv.email_read_at) return <InviteStatusChip kind="read" />;
    if (effective === 'sent') return <InviteStatusChip kind="invited" />;
    return <InviteStatusChip kind="invited" title="Link created — no email sent yet" />;
  };


  return (
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 md:p-6 max-sm:items-end max-sm:p-0 max-sm:[&>*:first-child]:!max-w-full max-sm:[&>*:first-child]:!max-h-[92dvh] max-sm:[&>*:first-child]:!rounded-b-none max-sm:[&>*:first-child]:!rounded-t-2xl max-sm:[&>*:first-child]:!mb-0">
      {/* Height is content-driven with a viewport cap, not a fixed dvh, so a
          short list no longer stretches the dialog down a large monitor. */}
      <div className={`${TRACKER_DIALOG_PANEL_CLASS} ${guided ? TRACKER_LOOK_PANEL_CLASS : paginationBelowTable ? PAGED_PANEL_CLASS : ''}`}>
        {/* Header — the AI Interview tracker's: solid icon tile, title, then
            JD ID · job name · job version. */}
        <div className="tf-tracker-header px-3 sm:px-6 py-2.5 sm:py-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 flex items-center justify-between flex-shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-brand-blue flex items-center justify-center shadow-sm shadow-brand-blue/25 ring-1 ring-white/10 flex-shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="tf-section-title truncate tracking-tight">
                  <span className="hidden sm:inline">Assessment - Invite Status Tracking</span>
                  <span className="sm:hidden">Invite Status</span>
                </h2>
                <p className="flex items-center gap-2 tf-body-muted mt-0.5 min-w-0">
                  {jdShortId && <JobIdBadge className="flex-shrink-0">{jdShortId}</JobIdBadge>}
                  <span className="truncate">{jdTitle}</span>
                  {jobLock && <JobLockBadge kind={jobLock} title={jobLockMessage} />}
                  {jobVersion != null && jobVersion > 0 && (
                    <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/20 flex-shrink-0" title="Job version">V{jobVersion}</span>
                  )}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {guided && (
              <>
                <span className="max-sm:hidden"><UpdatedAgo at={loadedAt} /></span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => { setRefreshing(true); try { await loadInvitations(true); } finally { setRefreshing(false); } }}
                  disabled={refreshing}
                  aria-label="Refresh"
                  title="Refresh the list"
                  icon={<RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />}
                >
                  <span className="max-sm:hidden">Refresh</span>
                </Button>
              </>
            )}
            {/* No ✕: the footer's Cancel (and Esc's absence of a second way
                out) is the one close control. */}
          </div>
        </div>

        {jobLock && <JobLockBanner kind={jobLock} />}
        {versionLocks.locked.length > 0 && (
          <div className="mx-2.5 sm:mx-6 mt-2.5 sm:mt-3 flex-shrink-0">
            <JobVersionsLockBanner locked={versionLocks.locked} active={versionLocks.active} />
          </div>
        )}

        {/* Stat row doubles as the status filter — identical buckets, wording and
            behaviour to the Assessments page popup. Filtering here is client-side
            over the loaded list, and getEffectiveStatus returns exactly these
            keys, so a card and its rows always agree. */}
        {guided ? (
          <TrackerStatusTabs
            tabs={statusTabs}
            active={filters.status}
            onSelect={(status) => { setFilters({ ...filters, status }); setPage(1); }}
          />
        ) : (
        <InviteStatCards
          gridClassName="tf-tracker-stats"
          activeStatus={filters.status}
          onSelect={(status) => {
            setFilters({ ...filters, status });
            setPage(1);
          }}
          cards={[
            { key: 'all', label: 'Total', Icon: Users, value: stats.total, ...INVITE_CARD_TONES.slate },
            { key: 'invited', label: 'Invited', Icon: Mail, value: stats.invited, ...INVITE_CARD_TONES.blue },
            { key: 'in_progress', label: 'In Progress', Icon: Play, value: stats.started, ...INVITE_CARD_TONES.orange },
            { key: 'completed', label: 'Completed', Icon: CheckCircle, value: stats.completed, ...INVITE_CARD_TONES.green },
            { key: 'expired', label: 'Expired', Icon: Clock, value: stats.expired, ...INVITE_CARD_TONES.orange },
            { key: 'terminated', label: 'Terminated', Icon: Ban, value: stats.terminated, ...INVITE_CARD_TONES.red },
            guided
              ? { key: 'revoked', label: 'Revoked', Icon: Undo2, value: stats.revoked, ...INVITE_CARD_TONES.red }
              : { key: 'revoked', label: 'Revoked', Icon: Ban, value: stats.revoked, ...INVITE_CARD_TONES.indigo },
          ]}
        />
        )}

        {/* guided: everything from here to the footer is the one part that
            scrolls; the header, tabs and footer stay put. */}
        <div className={guided ? TRACKER_LOOK_BODY_CLASS : 'contents'}>
        {guided && (
          /* Below lg: the hint and "Status guide" on one line. */
          <div className="flex flex-wrap max-lg:flex-nowrap items-center max-lg:items-start justify-between gap-x-4 max-lg:gap-x-3 gap-y-1 px-2.5 sm:px-6 pt-3 max-lg:pt-2.5 flex-shrink-0 max-lg:[&>p]:text-xs">
            <TrackerTabHint tabs={statusTabs} active={filters.status} />
            <div className="flex items-center gap-3">
              {!isLoading && invitations.length > 0 && (
                <span className="tf-badge gap-1.5 bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/20">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {completionRate}% Completion
                </span>
              )}
              <StatusLegend kinds={ASSESSMENT_LEGEND} />
            </div>
          </div>
        )}

        <InviteFilterBar
          key={viewRestored ? 'restored' : 'initial'}
          filters={filters}
          onChange={(nextFilters) => {
            setFilters(nextFilters);
            // A narrowed list has its own page 1; staying on page 4 would look empty.
            setPage(1);
          }}
          statusOptions={guided ? ASSESSMENT_CARD_STATUS_OPTIONS : ASSESSMENT_INVITE_STATUS_OPTIONS}
          searchPlaceholder="Search by candidate name, email, or CID..."
          moreFilters={guided}
          compact={guided}
          beforeSearch={guided && !isLoading && invitations.length > 0 ? (
            <>
              <TrackerSelectAll
                selected={selectedIds} groups={selectGroups} onChange={setSelectedIds}
                allPages={{ count: allPagesIds.length, checked: allPagesChecked, onSelect: () => setSelectedIds(new Set(allPagesIds)) }}
              />
              <TrackerBulkBar
                inline
                count={selectedIds.size}
                revokeCount={revocableSelected.length}
                resendCount={resendableSelected.length}
                onRevoke={() => setShowBulkRevokeConfirm(true)}
                onResend={() => setShowBulkResendConfirm(true)}
                reshareCount={reshareableSelected.length}
                onReshare={() => setBulkReshareRows(reshareableSelected)}
                revoking={isBulkRevoking}
                resending={isBulkResending}
                onClear={() => setSelectedIds(new Set())}
              />
            </>
          ) : undefined}
          extraSelects={[
            {
              key: 'jd-version', ariaLabel: 'Job Version', anyLabel: 'All Job Versions', value: jdVersionFilter,
              options: jdVersions.filter(isAllowedVersion).map((v: any) => ({ value: String(v), label: `JD V${v}` })),
              // The assessment versions narrow to the JD version's: a pick from another one is dropped.
              onChange: (value) => { setJdVersionFilter(value); setAssessmentVersionFilter(''); setPage(1); },
            },
            {
              key: 'assessment-version', ariaLabel: 'Assessment Version', anyLabel: 'All Assessment Versions', value: assessmentVersionFilter,
              options: assessmentVersions.filter(isAllowedVersion).map((v: any) => ({ value: String(v), label: `Assessment V${v}` })),
              onChange: (value) => { setAssessmentVersionFilter(value); setPage(1); },
            },
            {
              key: 'source', ariaLabel: 'Source', anyLabel: 'All Sources', value: sourceFilter,
              options: INVITE_SOURCE_FILTER_OPTIONS,
              onChange: (value) => { setSourceFilter(value); setPage(1); },
            },
            {
              key: 'result', ariaLabel: 'Result', anyLabel: 'All Results', value: resultFilter,
              options: RESULT_FILTER_OPTIONS,
              onChange: (value) => { setResultFilter(value); setPage(1); },
            },
          ]}
          onClearExtras={() => { setJdVersionFilter(''); setAssessmentVersionFilter(''); setSourceFilter(''); setResultFilter(''); }}
        />

        {/* Select All — same control, wording and placement as the
            Assessments page's own Track Invites popup. Any Invited or
            Expired row counts, regardless of the active stat card. */}

        {!guided && !isLoading && selectableIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-6 pt-2.5 sm:pt-3 flex-shrink-0">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="flex items-center gap-2 text-left text-sm text-gray-600 dark:text-slate-400 hover:text-brand-blue transition-colors"
            >
              <span
                role="checkbox"
                aria-checked={allSelected}
                className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                  allSelected
                    ? 'bg-brand-blue border-brand-blue'
                    : 'bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600'
                }`}
              >
                {allSelected && <Check className="w-3 h-3 text-white" />}
              </span>
              {guided
                ? `Select all ${selectableIds.length} you can resend, revoke or re-share (Invited / Expired / Completed / Terminated)`
                : `Select All (${selectableIds.length})`}
            </button>
            <div className="flex items-center gap-2">
              {/* Paging under the table: the count and completion sit on this
                  row too, so the table gets the height. */}
              {paginationBelowTable && (
                <>
                  <p className="tf-meta max-sm:hidden">{resultsLabel}</p>
                  <span className="tf-badge gap-1.5 bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/20">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {completionRate}% Completion
                  </span>
                </>
              )}
              {/* Uniform selection's bulk action — never both at once. */}
              {allReshareable && (
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setBulkReshareRows(reshareableSelected)}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  {`Re-share (${reshareableSelected.length})`}
                </Button>
              )}
              {allResendable && (
                <Button
                  variant="primary"
                  size="sm"
                  type="button"
                  onClick={() => setShowBulkResendConfirm(true)}
                  disabled={isBulkResending}
                  icon={isBulkResending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                >
                  {isBulkResending ? 'Sending…' : `Resend (${selectedIds.size})`}
                </Button>
              )}
              {allRevocable && (
                <Button
                  variant="destructive"
                  size="sm"
                  type="button"
                  onClick={() => setShowBulkRevokeConfirm(true)}
                  disabled={isBulkRevoking}
                  icon={isBulkRevoking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                >
                  {isBulkRevoking ? 'Revoking…' : `Revoke (${selectedIds.size})`}
                </Button>
              )}
            </div>
          </div>
        )}

        {!guided && !isLoading && invitations.length > 0 && !(paginationBelowTable && selectableIds.length > 0) && (
          <div className="flex items-center justify-between gap-2 px-2.5 sm:px-6 pt-2.5 sm:pt-3 flex-shrink-0">
            <p className="tf-meta">{resultsLabel}</p>
          </div>
        )}

        <div className={`px-2.5 sm:px-6 py-2.5 sm:py-4 flex flex-col ${paginationBelowTable ? 'flex-1' : 'overflow-hidden flex-1 min-h-0'}`}>
          {isLoading ? (
            /* Fills the body rather than sitting in a 200px box - see
               TRACKER_DIALOG_PLACEHOLDER_CLASS. The dialog's min-height
               reserves the space; this occupies it, so the swap to the table
               happens inside a box that does not change size. */
            <TrackerTableSkeleton />
          ) : loadError && invitations.length === 0 ? (
            <div className={TRACKER_DIALOG_PLACEHOLDER_CLASS}>
              <LoadErrorState what="invitations" error={loadError} onRetry={() => { void loadInvitations(); }} />
            </div>
          ) : visibleInvitations.length === 0 ? (
            <div className={`${TRACKER_DIALOG_PLACEHOLDER_CLASS} text-gray-500 dark:text-slate-500`}>
              <Users className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-3 text-gray-300" />
              {/* "None found" is wrong when a filter is what emptied the list —
                  it reads as data loss rather than as a narrowed view. */}
              <p className="text-sm">
                {filtersActive
                  ? 'No invitations match the current filters.'
                  : "No invitations found for this job's assessments."}
              </p>
              {guided && (filtersActive ? (
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => { setFilters(EMPTY_INVITE_FILTERS); setJdVersionFilter(''); setAssessmentVersionFilter(''); setSourceFilter(''); setResultFilter(''); setPage(1); }}>
                  Clear filters
                </Button>
              ) : onInviteMore && !jdDisabled ? (
                <Button variant="primary" size="sm" className="mt-3" onClick={onInviteMore} icon={<Send className="w-3.5 h-3.5" />}>
                  Invite candidates
                </Button>
              ) : null)}
            </div>
          ) : (
            <>
              <div className="tf-record-list lg:hidden flex-1 min-h-0 overflow-y-auto">
                {visibleInvitations.map((invitation: any) => {
                  const effectiveStatus = getEffectiveStatus(invitation);
                  return (
                    <MobileRecordCard
                      key={invitation.id}
                      {...rowOpenProps(invitation)}
                      className={`tf-invite-card${canOpenResult(invitation) ? ' cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40' : ''}`}
                      idBadge={
                        <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 px-2 py-1 rounded whitespace-nowrap">
                          {invitation.candidate_display_id || '-'}
                        </span>
                      }
                      title={
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate max-sm:whitespace-normal max-sm:break-words">{capitalizedCase(invitation.candidate_name)}</span>
                          <AttemptTag reshareCount={invitation.reshare_count} />
                          <SystemIssueBadge inv={invitation} />
                        </span>
                      }
                      badges={
                        <>
                          {getStatusBadge(invitation)}
                        </>
                      }
                      meta={[
                        { icon: <Mail />, label: invitation.candidate_email ? <span className="break-all">{invitation.candidate_email}</span> : null },
                        { icon: <FileText />, label: invitation.assessment_title || null },
                      ]}
                      footer={
                        effectiveStatus === 'completed' ? (
                          <>
                            <MobileStatChip tone={invitation.passed ? 'info' : 'danger'}>
                              Score: {invitation.overall_score != null ? `${formatScore(invitation.overall_score)}%` : 'N/A'}
                            </MobileStatChip>
                            {invitation.passed !== null && (
                              <MobileStatChip tone={invitation.passed ? 'info' : 'danger'}>
                                {invitation.passed ? 'Pass' : 'Fail'}
                              </MobileStatChip>
                            )}
                          </>
                        ) : effectiveStatus === 'started' ? (
                          <MobileStatChip tone="warning">
                            Progress: {invitation.progress_percent != null ? `${invitation.progress_percent}%` : 'In Progress'}
                          </MobileStatChip>
                        ) : undefined
                      }
                      actions={
                        <>
                          {effectiveStatus === 'completed' && invitation.attempt_id && (
                            <IconButton bare label="View"
                              type="button"
                              onClick={(e) => { e.stopPropagation(); openResult(invitation); }}
                              className="tf-icon-btn-outline"
                            >
                              <Eye />
                            </IconButton>
                          )}
                          <InvitationActionButtons
                            actions={buildInvitationRowActions(invitation, {
                              canInvite: canInviteRows,
                              ...rowActionOptions,
                              archived: isAssessmentArchived(invitation.assessment_status),
                              jdDisabled: jdDisabled || rowJdLocked(invitation),
                            })}
                          />
                        </>
                      }
                    >

                      {/* Timeline — a two-column grid rather than a free wrap,
                          so the entries line up instead of staggering by the
                          width of whichever label came before them. */}
                      {timelineEvents(invitation, timelineLimit).length > 0 && (
                        <div className="tf-invite-timeline mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {timelineEvents(invitation, timelineLimit).map(({ label, at, Icon, tone }, i) => (
                            <div key={`${label}-${i}`} className="flex items-center gap-1 min-w-0">
                              <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                              <span className="truncate">{label}: {formatIST(at)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {hasMoreTimelineHistory(invitation, timelineLimit) && (
                        <ViewFullHistoryLink compact onClick={() => setHistoryTarget(invitation)} />
                      )}
                    </MobileRecordCard>
                  );
                })}
              </div>

              {/* Desktop Table View — Tech / Coding columns only render
                  when at least one row in the JD's invitations belongs to
                  an assessment that has that round enabled. Same rule as
                  the Results page: no all-empty columns. */}
              <div
                className={`hidden lg:block tf-table-shell tf-table-shell--compact ${paginationBelowTable ? 'border border-gray-200 dark:border-slate-700 rounded-lg overscroll-y-auto' : 'tf-table-shell--fill flex-1 min-h-0'}`}
                /* overscrollBehaviorY inline, not the utility: globals.css gives every
                   .tf-table-shell in a popup an unlayered `overscroll-behavior: contain`,
                   which beats `overscroll-y-auto`. Once the table scrolls sideways
                   (125% / 150% scale) that kept the wheel over it from scrolling the
                   popup — only the scrollbar moved it. */
                style={paginationBelowTable ? { maxHeight: 'none', overscrollBehaviorY: 'auto' } : undefined}
              >
                {/* Auto layout, not table-fixed. The fixed column widths
                    summed well past the table's min-width, so every column
                    was scaled down and the Actions cell wrapped its two
                    buttons onto a second line. Columns now size to their
                    content, which cannot wrap, and the shell scrolls
                    horizontally instead. */}
                <table className="w-max min-w-full">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-slate-700">
                      <th className="w-8 py-3 pl-3 lg:pl-4 pr-0 tf-sticky-col-left tf-th" aria-label="Select">
                        {/* guided: the same checkbox as the rows — this page. */}
                        {guided && selectableIds.length > 0 && (
                          <TrackerCheckbox
                            checked={pageSelection.full} some={selectedIds.size > 0} disabled={!pageSelection.toggle}
                            title={!pageSelection.toggle ? 'Invited and Expired are mixed — pick one from Select All ▾' : undefined}
                            onChange={() => pageSelection.toggle?.()} aria-label="Select all on this page"
                          />
                        )}
                      </th>
                      <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">CID</th>
                      <th className={`text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap ${reorderColumns ? 'min-w-[11rem]' : ''}`}>Candidate</th>
                      {!reorderColumns && <th className={`text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap ${reorderColumns ? 'min-w-[14rem]' : ''}`}>Assessment</th>}
                      {!reorderColumns && <th className={`text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap ${reorderColumns ? 'min-w-[17rem]' : ''}`}>Timeline</th>}
                      <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Status</th>
                      {reorderColumns && <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Timeline</th>}
                      {invitations.some(inv => inv.assessment_technical_enabled) && (
                        <th className={`tf-th-cell text-center tf-th `}>Tech Score</th>
                      )}
                      {invitations.some(inv => inv.assessment_coding_enabled) && (
                        <th className={`tf-th-cell text-center tf-th `}>Coding Score</th>
                      )}
                      {!reorderColumns && <th className={`text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap ${reorderColumns ? 'min-w-[8.5rem]' : ''}`}>Invite Source</th>}
                      <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Job Version</th>
                      {/* guided: the assessment and its version in one column. */}
                      {reorderColumns && <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Assessment &amp; Version</th>}
                      {!reorderColumns && <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Assessment Version</th>}
                      {reorderColumns && <th className="text-left py-3 px-3 lg:px-4 tf-th whitespace-nowrap">Invite Source</th>}
                      <th className={`py-3 px-3 lg:px-4 tf-th whitespace-nowrap tf-sticky-col ${reorderColumns ? 'text-center' : 'text-left'}`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                    {visibleInvitations.map((invitation: any) => {
                      const assessmentCell = (
                      <td className={`tf-td ${tdY} whitespace-nowrap`}>
                        {reorderColumns ? (
                          <span className="inline-flex items-center gap-2">
                            <span className="tf-body truncate max-w-[200px]" title={invitation.assessment_title}>{invitation.assessment_title}</span>
                            <VersionChip kind="assessment" version={invitation._assessment_version} />
                          </span>
                        ) : (
                          <p className="tf-body truncate max-w-[200px]" title={invitation.assessment_title}>{invitation.assessment_title}</p>
                        )}
                      </td>
                      );
                      /* Every milestone on its own line, oldest first, the
                         way the Assessments page's Invite Status Tracking
                         table shows it. This used to print only the newest
                         with a "+N" counter, which hid the progression
                         behind a tooltip. Centred like the other columns,
                         so a lone "Invited" line is not stuck at the top. */
                      /* Invite Source — how this candidate was actually
                         invited, from the invitation's own resume_id. */
                      const inviteSourceCell = (
                        <td className={`${cellY} px-3 lg:px-4 align-middle tf-td whitespace-nowrap`}>
                          <InviteSourceValue inv={assessmentInviteSource(invitation)} iconClassName="w-3.5 h-3.5" />
                        </td>
                      );
                      const timelineCell = guided ? (
                      <td className={`tf-td ${tdY} align-middle whitespace-nowrap`}>
                        <TrackerTimeline
                          events={timelineEvents(invitation, timelineLimit)}
                          hiddenCount={timelineEvents(invitation, Infinity).length - timelineEvents(invitation, timelineLimit).length}
                          onHistory={hasMoreTimelineHistory(invitation, timelineLimit) ? () => setHistoryTarget(invitation) : undefined}
                        />
                      </td>
                      ) : (
                      <td className={`tf-td ${tdY} align-middle tf-meta whitespace-nowrap`}>
                        {(() => {
                          const events = timelineEvents(invitation, timelineLimit);
                          return (
                            <>
                              {events.length === 0 ? (
                                <span className="text-gray-400 dark:text-slate-500">—</span>
                              ) : (
                                <div className={paginationBelowTable ? 'space-y-0.5' : 'space-y-1'}>
                                  {events.map(({ label, at, Icon, tone }, i) => (
                                    <div key={`${label}-${i}`} className="flex items-center gap-2 whitespace-nowrap">
                                      <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                                      <span className={tone}>
                                        {label}: {formatIST(at)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {hasMoreTimelineHistory(invitation, timelineLimit) && (
                                <ViewFullHistoryLink onClick={() => setHistoryTarget(invitation)} />
                              )}
                            </>
                          );
                        })()}
                      </td>
                      );
                      return (
                        <tr key={invitation.id} {...rowOpenProps(invitation)}
                          className={`${canOpenResult(invitation) ? 'cursor-pointer hover:bg-brand-blue/5 dark:hover:bg-brand-blue/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue/40' : 'hover:bg-gray-50 dark:hover:bg-slate-800'} ${paginationBelowTable ? ROW_MIN_H : ''}`}>
                          {/* stopPropagation: this row has no row-level click
                              handler today, but kept consistent with the
                              Assessments page popup's own checkbox cell. */}
                          <td className={`${cellY} pl-3 lg:pl-4 pr-0 align-middle tf-sticky-col-left`} onClick={(e) => e.stopPropagation()}>
                            {isBulkActionable(invitation) && !inviteArchived(invitation) && !inviteJdDisabled(invitation) && !rowJdLocked(invitation) ? guided ? (
                              <TrackerCheckbox
                                checked={selectedIds.has(invitation.id)}
                                onChange={() => toggleSelectOne(invitation.id)}
                                aria-label={`Select ${invitation.candidate_name || invitation.candidate_email || 'candidate'}`}
                              />
                            ) : (
                              <IconButton bare label={`Select ${invitation.candidate_name || invitation.candidate_email || 'candidate'}`}
                                type="button"
                                role="checkbox"
                                aria-checked={selectedIds.has(invitation.id)}
                                onClick={() => toggleSelectOne(invitation.id)}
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
                          <td className={`tf-td ${tdY} whitespace-nowrap`}>
                            <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 px-2 py-1 rounded whitespace-nowrap">
                              {invitation.candidate_display_id || '-'}
                            </span>
                          </td>
                          <td className={`tf-td ${tdY} whitespace-nowrap`}>
                            <div className="flex items-center gap-2 lg:gap-3">
                              {/* Capped rather than free: with auto layout a single
                                  long email would otherwise set the column width. */}
                              <div className="min-w-0 max-w-[220px]">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <p className="tf-row-name truncate" title={capitalizedCase(invitation.candidate_name)}>{capitalizedCase(invitation.candidate_name)}</p>
                                  <AttemptTag reshareCount={invitation.reshare_count} />
                                </div>
                                <p className="tf-meta truncate" title={invitation.candidate_email}>{invitation.candidate_email}</p>
                                <SystemIssueBadge inv={invitation} />
                              </div>
                            </div>
                          </td>
                          {!reorderColumns && assessmentCell}
                          {!reorderColumns && timelineCell}
                          <td className={`${cellY} px-3 lg:px-4 align-middle whitespace-nowrap`}>
                            {/* Badges stay on one line — the row height is set by
                                the candidate cell, and a wrapping second badge
                                was what pushed neighbouring columns out of line. */}
                            <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden">
                              {getStatusBadge(invitation)}
                            </div>
                          </td>
                          {reorderColumns && timelineCell}
                          {/* Tech Score column body — render the cell only
                              when *some* row has tech enabled (column header
                              is gated identically). For a row whose source
                              assessment doesn't have tech, render '—'. */}
                          {invitations.some(inv => inv.assessment_technical_enabled) && (
                            <td className={`tf-td ${tdY} text-sm text-center whitespace-nowrap`}>
                              {(() => {
                                if (!invitation.assessment_technical_enabled) return guided ? <TrackerScorePill value={null} pass={null} why="This round is not part of this assessment" /> : <span className="text-gray-400 dark:text-slate-500">—</span>;
                                const ready =
                                  invitation.technical_score != null
                                  && invitation.scoring_status !== 'processing'
                                  && invitation.scoring_status !== 'pending';
                                if (!ready) return guided ? <TrackerScorePill value={null} pass={null} why="Not scored yet" /> : <span className="text-gray-400 dark:text-slate-500">—</span>;
                                const v = invitation.technical_score;
                                if (guided) return <TrackerScorePill value={v} pass={v >= 70} />;
                                return (
                                  <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                    <span className={`${SCORE_CELL_TEXT} ${v >= 70 ? 'text-brand-blue' : 'text-red-600'}`}>
                                      {Math.round(v)}%
                                    </span>
                                    <span className={`text-2xs font-medium px-1.5 py-0.5 rounded ring-1 ${v >= 70 ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20' : 'bg-red-50 text-red-600 ring-red-200'}`}>
                                      {v >= 70 ? 'Pass' : 'Fail'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                          )}
                          {invitations.some(inv => inv.assessment_coding_enabled) && (
                            <td className={`tf-td ${tdY} text-sm text-center whitespace-nowrap`}>
                              {(() => {
                                if (!invitation.assessment_coding_enabled) return guided ? <TrackerScorePill value={null} pass={null} why="This round is not part of this assessment" /> : <span className="text-gray-400 dark:text-slate-500">—</span>;
                                const ready =
                                  invitation.coding_score != null
                                  && invitation.scoring_status !== 'processing'
                                  && invitation.scoring_status !== 'pending';
                                if (!ready) return guided ? <TrackerScorePill value={null} pass={null} why="Not scored yet" /> : <span className="text-gray-400 dark:text-slate-500">—</span>;
                                const v = invitation.coding_score;
                                if (guided) return <TrackerScorePill value={v} pass={v >= 70} />;
                                return (
                                  <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                    <span className={`${SCORE_CELL_TEXT} ${v >= 70 ? 'text-brand-blue' : 'text-red-600'}`}>
                                      {Math.round(v)}%
                                    </span>
                                    <span className={`text-2xs font-medium px-1.5 py-0.5 rounded ring-1 ${v >= 70 ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20' : 'bg-red-50 text-red-600 ring-red-200'}`}>
                                      {v >= 70 ? 'Pass' : 'Fail'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                          )}
                          {!reorderColumns && inviteSourceCell}
                          {/* Job Version / Assessment Version — this popup
                              aggregates every assessment attached to the JD,
                              so each row says which job version its
                              assessment belongs to and which version of the
                              assessment itself it is, the same two chips the
                              Assessments page's job-scoped Track Invites
                              popup shows. */}
                          <td className={`${cellY} px-3 lg:px-4 align-middle whitespace-nowrap`}>
                            <span className="inline-flex items-center gap-1.5">
                              <VersionChip kind="job" version={invitation._jd_version} />
                              {rowJdLockKind(invitation) && <JobVersionStatusPill status={rowJdLockKind(invitation)!} />}
                            </span>
                          </td>
                          {reorderColumns && assessmentCell}
                          {!reorderColumns && (
                          <td className={`${cellY} px-3 lg:px-4 align-middle whitespace-nowrap`}>
                            <VersionChip kind="assessment" version={invitation._assessment_version} />
                          </td>
                          )}
                          {reorderColumns && inviteSourceCell}
                          <td className={`${cellY} px-3 lg:px-4 align-middle whitespace-nowrap tf-sticky-col`} onClick={(e) => e.stopPropagation()}>
                            {(() => {
                              const rowActs = buildInvitationRowActions(invitation, {
                                canInvite: canInviteRows,
                                ...rowActionOptions,
                                onViewResult: openResult,
                                archived: isAssessmentArchived(invitation.assessment_status),
                                jdDisabled: jdDisabled || rowJdLocked(invitation),
                              });
                              return guided ? (
                                <div className="flex justify-center"><InvitationActionsMenu actions={rowActs} /></div>
                              ) : (
                                <InvitationActionsMenu actions={rowActs} />
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {!guided && paginationBelowTable && !isLoading && filteredInvitations.length > 0 && (
            <div className="mt-auto pt-3 shrink-0">
              <ListPagination
                currentPage={currentPage}
                itemsPerPage={pageSize}
                totalItems={filteredInvitations.length}
                onPageChange={(p) => setPage(() => p)}
                onItemsPerPageChange={(n) => { setPageSize(n); setPage(() => 1); }}
                itemLabel="invites"
                minimalOnMobile
                compact
                alwaysShow
              />
            </div>
          )}
        </div>
        </div>

        {/* Footer — stacks on phones; First/Last drop out below sm, matching the
            Assessments and AI Interviews trackers. */}
        {/* guided: one footer row from sm — the pager, then Cancel / Invite More
            right after its page buttons; with no pager, a spacer holds them
            right. Stacked on phones. */}
        <div className={`tf-tracker-footer border-t bg-slate-50 shrink-0 ${guided ? 'sm:flex sm:items-center border-gray-200 dark:border-slate-700 dark:bg-slate-800 shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.12)]' : 'border-gray-100 dark:border-slate-700/60 dark:bg-slate-950'}`}>
        {guided && (!isLoading && filteredInvitations.length > 0 ? (
          <div className="px-3 pt-2 sm:flex-1 sm:min-w-0 sm:pl-6 sm:pr-0 sm:py-3">
            <ListPagination
              currentPage={currentPage}
              itemsPerPage={pageSize}
              totalItems={filteredInvitations.length}
              onPageChange={(p) => setPage(() => p)}
              onItemsPerPageChange={(n) => { setPageSize(n); setPage(() => 1); }}
              itemLabel="invites"
              minimalOnMobile
              compact
              alwaysShow
            />
          </div>
        ) : (
          /* No pager (loading, or an empty tab): an empty box in its place, so
             Cancel / Invite More stay right without leaning on ml-auto alone —
             they never jump from the left while the list loads. */
          <div className="hidden sm:block flex-1" aria-hidden="true" />
        ))}
        <div className={`flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-3 ${guided ? `px-3 py-2.5 sm:py-2 sm:pl-4 sm:pr-6 sm:ml-auto shrink-0 ${!isLoading && filteredInvitations.length > 0 ? 'sm:border-l sm:border-gray-200 dark:sm:border-slate-700' : 'sm:py-3'}` : 'px-3 sm:px-6 py-2.5 sm:py-4'}`}>
          {/* Phones show this count above the cards already, so it isn't repeated here. */}
          <p className={`tf-body-muted text-center sm:text-left order-2 sm:order-1 max-sm:hidden ${guided ? '!hidden' : ''}`}>
            {/* The filtered count, not the raw total — the number has to agree
                with the rows actually on screen. Under the table instead when
                the paging is there. */}
            {!paginationBelowTable && resultsLabel}
          </p>
          {/* guided, phones: Cancel / Invite More share the width, side by side. */}
          <div className={`flex items-center justify-center sm:justify-end flex-wrap gap-1.5 sm:gap-2 order-1 sm:order-2 ${guided ? 'max-sm:flex-nowrap max-sm:gap-2 max-sm:[&>button]:flex-1' : ''}`}>
            {totalPages > 1 && !paginationBelowTable && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="tf-body-secondary whitespace-nowrap">Go to</span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={goToPage}
                    onChange={(e) => setGoToPage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                        commitGoToPage();
                      }
                    }}
                    onBlur={commitGoToPage}
                    aria-label="Go to page"
                    className="tf-input w-12 sm:w-14 h-8 px-1.5 sm:px-2 text-center"
                  />
                </div>
                <button onClick={() => setPage(() => Math.max(1, currentPage - 1))} disabled={currentPage === 1} className={pageBtn}>
                  Prev
                </button>
                <span className="px-1 sm:px-2 tf-body-secondary whitespace-nowrap">
                  Page {currentPage} of {totalPages}
                </span>
                <button onClick={() => setPage(() => Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} className={pageBtn}>
                  Next
                </button>
              </>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            {(onInviteMore || inviteMoreDeniedReason) && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => { if (onInviteMore && !jdDisabled) onInviteMore(); }}
                aria-disabled={!onInviteMore || jdDisabled || undefined}
                title={jdDisabled ? (jobLock ? jobLockMessage : ASSESSMENT_JOB_DISABLED_MESSAGE) : !onInviteMore ? inviteMoreDeniedReason : undefined}
                className={`${(!onInviteMore || jdDisabled ? 'opacity-60 cursor-not-allowed' : undefined) ?? ''} disabled:opacity-50`}
                icon={<Send className="w-3.5 h-3.5" />}
              >
                Invite More
              </Button>
            )}
          </div>
        </div>
        </div>
      </div>

      <BulkReshareModal
        kind="assessment"
        rows={bulkReshareRows}
        loadPreview={async () => (await assessmentService.bulkResharePreview(
          (bulkReshareRows || []).map((inv) => ({ assessment_id: inv.assessment_id, invitation_id: inv.id })),
        )).items as BulkResharePreviewItem[]}
        onConfirm={(ids, reason, expiryDays) => reshareInBackground(ids, reason, expiryDays)}
        onDone={async () => { setSelectedIds(new Set()); await handleInvitesChanged(); }}
        onCancel={() => setBulkReshareRows(null)}
      />
      <ReshareInvitationDialog
        target={reshareTarget}
        onClose={() => setReshareTarget(null)}
        getAssessmentId={(inv) => inv.assessment_id}
        onDone={handleInvitesChanged}
      />
      <RevokeInvitationDialog
        target={revokeTarget}
        onClose={() => setRevokeTarget(null)}
        getAssessmentId={(inv) => inv.assessment_id}
        onRevoked={handleInvitesChanged}
      />
      <EditInvitationModal
        target={editTarget}
        onClose={() => setEditTarget(null)}
        getAssessmentId={(inv) => inv.assessment_id}
        onSaved={handleInvitesChanged}
      />
      <InvitationHistoryDialog
        target={historyTarget}
        onClose={() => setHistoryTarget(null)}
        getAssessmentId={(inv) => inv.assessment_id}
      />

      <ResendLinkModal
        isOpen={!!resendTarget}
        kind="assessment"
        email={resendTarget?.candidate_email}
        expiry={resendTarget ? assessmentResendExpiry(resendTarget) : null}
        onCancel={() => { if (resendingId !== resendTarget?.id) setResendTarget(null); }}
        onConfirm={() => resendTarget && handleResendInvitation(resendTarget)}
        isLoading={!!resendTarget && resendingId === resendTarget.id}
      />

      <ResendLinkModal
        isOpen={showBulkResendConfirm}
        kind="assessment"
        bulk={{ count: guided ? resendableSelected.length : selectedIds.size }}
        targets={selectionScope.filter((inv) => selectedIds.has(inv.id) && canResendInvite(inv)).map((inv) => ({ jobCode: jdShortId, jobTitle: jdTitle, version: inv._assessment_version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkResending) setShowBulkResendConfirm(false); }}
        onConfirm={handleBulkResend}
        isLoading={isBulkResending}
      />

      <RevokeLinkModal
        isOpen={showBulkRevokeConfirm}
        kind="assessment"
        bulk={{ scope: 'selected', count: guided ? revocableSelected.length : selectedRows.length }}
        targets={selectedRows.filter(isRevocableInvitation).map((inv) => ({ jobCode: jdShortId, jobTitle: jdTitle, version: inv._assessment_version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkRevoking) setShowBulkRevokeConfirm(false); }}
        onConfirm={handleBulkRevoke}
        isLoading={isBulkRevoking}
      />
      {unitRefund.modal}
    </div></ModalA11y>
  );
}
