'use client';

import JobIdBadge, { JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import { InviteSourceValue, assessmentInviteSource, inviteSourceLabel } from '@/components/AIInterviewInviteTable';
import { Plus, Clock, Calendar, Users, CheckCircle, FileText, ArrowDown, ArrowRight, FileCheck, MoreVertical, Play, Eye, Edit2, BarChart, Mail, Trash2, Copy, Archive, ArchiveRestore, Download, Link2, Share2, PauseCircle, Monitor, Brain, Code, ClipboardList, Globe, Pencil, Shield, Video, X, Info, CheckCircle2, Check, MonitorOff, Clipboard, Lock, TrendingUp, Loader2, ClipboardCheck, ChevronRight, ListFilter, FilterX, FileDown, FileSpreadsheet, CheckSquare, Square, FileSearch } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { StatsCard, StatsCardGrid } from '@/components/ui/stats-card';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { Fragment, useState, useEffect, useRef, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useBackgroundWorkRefresh } from '@/lib/backgroundWorkEvents';
import { useDialogHeightLock } from '@/lib/hooks/useDialogHeightLock';
import { useTrackerPoll } from '@/lib/hooks/useTrackerPoll';
import { TRACKER_DIALOG_PANEL_CLASS, TRACKER_DIALOG_PLACEHOLDER_CLASS } from '@/lib/constants/trackerDialog';
import { createPortal } from 'react-dom';
import { readListSnapshot, writeListSnapshot, perfNote } from '@/lib/utils/listSnapshot';
import { mapLimit } from '@/lib/utils/mapLimit';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import dynamic from 'next/dynamic';
/* Create / Results / Details are separate screens of this page that open on a
   click; loading them on demand keeps ~700 KB of source out of the landing. */
/* While a screen's chunk loads, a skeleton in the screens' shared frame
   (tf-page > 1400px column > tf-page-sheet) stands in for it, not a blank page. */
const ScreenSkeleton = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="tf-page" aria-busy="true" aria-label={label}>
    <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <HeaderSkeleton actions={0} />
        {children}
      </div>
    </div>
  </div>
);
const AssessmentCreation = dynamic(() => import('./AssessmentCreation'), {
  ssr: false,
  loading: () => <ScreenSkeleton label="Loading assessment creation"><FormSkeleton /></ScreenSkeleton>,
});
import ListPagination from './ListPagination';
const AssessmentResults = dynamic(() => import('./AssessmentResults'), {
  ssr: false,
  loading: () => <ScreenSkeleton label="Loading assessment results"><ToolbarSkeleton showTabs={false} /><TableSkeleton toolbar={false} columns={6} /></ScreenSkeleton>,
});
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import AssessmentAuditTrail from './AssessmentAuditTrail';
import ConsentLogs from './compliance/ConsentLogs';
import AssessmentPreviewModal from './AssessmentPreviewModal';
import AssessmentConfigureModal from './AssessmentConfigureModal';
import AssessmentEditModal from './AssessmentEditModal';
import JDVersionHistoryModal from '@/components/JDVersionHistoryModal';
const AssessmentDetailsView = dynamic(() => import('./AssessmentDetailsView'), {
  ssr: false,
  /* The details view: tab rail on the left from lg (a wrapping tab row below lg), the tab's content on the right. */
  loading: () => (
    <ScreenSkeleton label="Loading assessment details">
      <div className="space-y-3 sm:space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="tf-card-soft p-2 sm:p-3">
          <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-lg lg:w-full" />
            ))}
          </div>
        </div>
        <TableSkeleton toolbar={false} />
      </div>
    </ScreenSkeleton>
  ),
});
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import InviteFilterBar, { EMPTY_INVITE_FILTERS, ASSESSMENT_INVITE_STATUS_OPTIONS, type InviteFilterState } from './InviteFilterBar';
import InviteStatCards, { INVITE_CARD_TONES } from './InviteStatCards';
import AssessmentInviteTable, {
  InviteStatusBadge,
  isTrackedInviteCompleted,
  opensTrackedInviteDetails,
  isValidInviteEmail,
} from '@/components/assessments/AssessmentInviteTable';
import ListToolbar from '@/components/ui/list-toolbar';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
/* The one position every tab's search row lands in. See the note on the
   component: the toolbar itself was already shared, but each tab drew it
   somewhere else, so switching tabs moved the search box. */
import {
  ListToolbarSlot,
  ListToolbarSlotProvider,
  ListBulkActions,
  useListSortSlot,
  ListToolbarPortal,
  useListToolbarSlot,
} from '@/components/ui/list-toolbar-slot';
import { Skeleton, CardGridSkeleton, HeaderSkeleton, FormSkeleton, ToolbarSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import GridCardSelect, { gridCardSelectedClass } from '@/components/ui/grid-card-select';
import ExportColumnsModal from '@/components/ExportColumnsModal';
import { isPhoneWidth } from '@/components/ai-interview/ResultRowActions';
import ListCountBadge from '@/components/ui/list-count-badge';
import ListViewToggle, { type ListDisplayMode } from '@/components/ui/list-view-toggle';
import CandidateResultCard from '@/components/assessments/CandidateResultCard';
import AttemptTag from '@/components/attempts/AttemptTag';
/* The two shared empty states. ListEmptyState covers a LIST in its two
   flavours — narrowed to nothing by a search/filter (keep the controls, offer
   a reset) versus no records at all; TabEmptyState covers a tab that has no
   records at all and no filters of its own. Both are documented at their
   definitions, and this page had been hand-rolling four variants of them. */
import ListEmptyState from '@/components/ui/list-empty-state';
import TabEmptyState from '@/components/ui/tab-empty-state';
/* The Candidate Results Job filter's control. The same SearchableSelect the
   All Assessments table uses for its Job filter — a plain <select> stops
   working once the option list is drawn from data, which a tenant's job list is. */
import SearchableSelect, { type SearchableSelectOption } from '@/components/ui/searchable-select';
import FilterSelect from '@/components/ui/filter-select';
import { useListSearch } from '@/lib/hooks/useListSearch';
import { FilterNumberRange, rangeLabel, rangeNumber } from '@/components/assessments/FilterNumberRange';
import { FilterSelect as ColumnFilterSelect, INVITE_SOURCE_FILTER_OPTIONS } from '@/components/ai-interview/ColumnFilterFields';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import type { AssessmentAttemptResponse, InvitationStatusStats, InvitationStatusPageQuery } from '@/lib/services/assessmentService';
import { isAssessmentArchived, ASSESSMENT_PAGE_INCLUDE, SYSTEM_CREATOR } from '@/lib/services/assessmentService';
import { istDayKey } from '@/lib/utils/timezone';

import { Job } from '@/lib/types/types';
import { assessmentService } from '@/lib/services';
import {
  buildInvitationRowActions,
  InvitationActionsMenu,
  InvitationActionButtons,
  ViewFullHistoryLink,
  hasMoreTimelineHistory,
  EditInvitationModal,
  RevokeInvitationDialog,
  ReshareInvitationDialog,
  SystemIssueBadge,
  NO_INVITE_PERMISSION_MESSAGE,
  InvitationHistoryDialog,
  timelineEvents,
  latestTimelineStatus,
  isRevocableInvitation,
  canResendInvite,
} from '@/components/AssessmentInviteActions';

/* Bulk-selection eligibility for the Invite Tracking popup and the
   Invitation Status tab — the two surfaces whose per-row menu comes from
   AssessmentInviteActions (buildInvitationRowActions), so their bulk rule has
   to match ITS status split, not the simpler Invited-is-directly-resendable
   rule the Assessment Details page's own invite table uses (Scenario 4:
   bulk action must match the row action, and a mixed-status selection gets
   neither). */
const isBulkRevocable = isRevocableInvitation;
const isBulkResendable = canResendInvite;
const isBulkActionable = (inv: any): boolean => isBulkRevocable(inv) || isBulkResendable(inv);
/* Resume versions live on the scoring records — see the join in
   loadAllCompletedCandidates. */
import { scoringService } from '@/lib/services/scoringService';
import api from '@/lib/services/api';
import { proctoringService, ProctoringSettings, ProctoringEvent } from '@/lib/services/proctoringService';
import { AlertTriangle, RefreshCw, Send, Ban, Layers, Briefcase, ChevronDown, Radar, Search, ChevronLeft, ArrowUpDown, Timer, History, Settings as SettingsIcon } from 'lucide-react';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import DownloadConfirmDialog from '@/components/ui/download-confirm-dialog';
import { BulkItemInfo, bulkSkipInfo } from '@/components/ui/bulk-item-info';
import { stripVersionFromTitle, isAssessmentRevoked } from '@/lib/utils/assessmentUtils';
import TrackInvitesModal from '@/components/TrackInvitesModal';
import InviteProgressDialog from '@/components/bulk-invite/InviteProgressDialog';
import { formatIST, formatISTDate, parseIST } from '@/lib/utils/dateUtils';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import { toast } from 'sonner';
import { useBackgroundResend } from '@/components/bulk-invite/useBackgroundResend';
import { showErrorToast } from '@/lib/utils/errorToast';
import { exportRows } from '@/lib/utils/exportUtils';
import { assessmentJobLockMessage, loadJobVersionLineages, jobVersionStatusesFrom, checkAssessmentJobLock, isJdDisabled } from '@/lib/utils/assessmentJobLock';
import JobStatusBadge, { jobLockBadgeFor, type JobStatusBadgeKind } from '@/components/jobs/JobStatusBadge';
import { Tooltip } from '@/components/ui/tooltip';
import { useJobStatusRefresh } from '@/lib/hooks/useJobStatusRefresh';
import type { JDLineageVersion } from '@/lib/services/jdService';
import ResendLinkModal from '@/components/recruitment/ResendLinkModal';
import { assessmentResendExpiry } from '@/lib/utils/resendExpiry';
import RevokeLinkModal from '@/components/recruitment/RevokeLinkModal';
import { IS_PRODUCTION_ENV } from '@/lib/utils/env';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { UnitsBadge, UNITS_BADGE_AS_BUTTON, UnitsNotice, unitState, noUnitsReason, unitsToast } from '@/components/ui/units';
import { useModuleQuota } from '@/contexts/QuotaContext';
import Dropdown from '@/components/ui/filter-select';
import { PhoneSortMenu } from '@/components/ui/select-all-menu';
import AllAssessmentsTable, { VersionPill, type AssessmentRowAction } from '@/components/assessments/AllAssessmentsTable';
import type { AssessmentListFilterParams, AssessmentStatsResponse } from '@/lib/services/assessmentService';
import type { AssessmentResponse, AssessmentPageParams, AssessmentResultsPageFilters, AssessmentResultsPageQuery, AssessmentResultsPageStats } from '@/lib/services/assessmentService';
import { usePagedList } from '@/lib/hooks/usePagedList';
import DraftAssessmentExistsModal from '@/components/assessments/DraftAssessmentExistsModal';
import AssessmentVersionHistoryPanel, { type AssessmentVersionRow, VersionChip, jobVersionDisplayStatus, assessmentStatusLabel } from '@/components/assessments/AssessmentVersionHistoryPanel';
import { useJobVersionLineage } from '@/lib/hooks/useJobVersionLineage';
import { latestVersionNumber } from '@/lib/utils/jobOpeningDisplay';
/* The Job Opening → Job Version → Assessment retrieval, as one implementation
   shared with every surface that reports on a whole job. It owns both halves
   this page kept getting wrong on its own: one request PER JOB VERSION (a
   single `jd_id` request answers only for the version it named), and resolving
   an assessment's job version from the JD ROW it points at rather than from its
   own `jd_version` snapshot. See the module header. */
import {
  loadJobAssessmentHierarchy,
  resolveJobVersionsByJdId,
  jobVersionOfAssessment,
  listAllAssessments,
  listAssessmentsBatched,
  MAX_ASSESSMENT_VERSIONS,
  type JobAssessmentHierarchy,
} from '@/lib/utils/jobAssessmentHierarchy';
import { TABLE_EMPTY_PANEL_CLASS } from '@/lib/constants/tableEmptyPanel';
import { formatScore, SCORE_CELL_TEXT } from '@/lib/utils/score';
import { useArchiveAssessmentConfirm } from '@/components/assessments/ArchiveAssessmentModal';
import { useDeleteRecordConfirm } from '@/components/recruitment/DeleteRecordModal';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import InviteStatusChip from '@/components/ui/invite-status-chip';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { jobLineageKey, collapseByLineage as collapseJobLineages, orderTotalJobs } from '@/lib/utils/assessmentJobOrder';
import { FolderIconIllustration } from '@/components/ui/illustrated-empty-state';
import { clickableProps, clickableRowProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { useUnitRefund, assessmentRefundTarget } from '@/components/subscription/unit-disputes/FileDisputeModal';
import { SlidingTabIndicator } from '@/components/ui/sliding-tab-indicator';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP, HELP_TEXT } from '@/lib/help/recruitmentGuides';
import InfoHint from '@/components/help/InfoHint';


/** What the version-history helpers below read off an assessment row — the
 *  rows themselves are the untyped shape `mapAssessmentFromApi` returns, so
 *  this names the three fields rather than widening to `any`. */
type AssessmentLineageRef = { id: string; jd_id?: string };

/** A locked job's badge in words, shown on its Configured Jobs row. */
const JOB_LOCK_HINT: Record<JobStatusBadgeKind, string> = {
  disabled: 'Job is disabled — enable it in Jobs to send or edit.',
  archived: 'Job is archived — its assessments are view only.',
  draft: 'Job is in draft — publish the job to send assessments.',
};

/** The canonical "Go to [input] · Previous · page/total · Next" control from
 *  components/Pagination.tsx, reused inline for this file's popup footers
 *  (Tracking Invitations, Completed Candidates, Invite Status Tracking) which
 *  don't otherwise fit that component's items-per-page/"Showing X-Y" shape. */
function InlinePageNav({ page, totalPages, onPageChange }: { page: number; totalPages: number; onPageChange: (page: number) => void }) {
  const [goToPage, setGoToPage] = useState(String(page));
  useEffect(() => {
    setGoToPage(String(page));
  }, [page]);

  const commitGoToPage = () => {
    const target = Math.round(Number(goToPage));
    if (Number.isFinite(target) && target >= 1 && target <= totalPages) {
      onPageChange(target);
    } else {
      setGoToPage(String(page));
    }
  };

  const navBtnClass =
    "inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-[var(--surface)] disabled:hover:border-gray-200 dark:disabled:hover:border-[var(--border)] disabled:hover:text-gray-700 transition-colors";

  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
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
          className="tf-input w-14 h-8 sm:h-9 px-2 text-center"
        />
      </div>

      <IconButton bare label="Previous page"
        onClick={() => onPageChange(page - 1)}
        disabled={page === 1}
        className={navBtnClass}
      >
        <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </IconButton>

      <span className="tf-label px-1 whitespace-nowrap">
        <span className="text-brand-blue font-semibold">{page}</span> / {totalPages}
      </span>

      <IconButton bare label="Next page"
        onClick={() => onPageChange(page + 1)}
        disabled={page === totalPages}
        className={navBtnClass}
      >
        <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </IconButton>
    </div>
  );
}


/* ── Send Invite: the job list, shared with Total Jobs ─────────────────────
   The dialog used to own a job list of its own: assessments grouped into a
   block per job, one row per job version, each row printing its job version
   and its assessment version. That whole implementation is gone. Send Invite
   now renders the Total Jobs rows themselves, through `renderJobListRow` and
   `collapseByLineage` inside the component — one job list on this page, drawn
   once, so the picker cannot drift from the list it sits in front of.

   What survives here is the lineage key, because the collapse and the per-job
   totals both bucket on it.

   `jd_short_id` ("JD-014") is that key: it is `Job.job_id` under the name the
   assessment endpoint gives it (see `mapJDToJob` and `lineageKey` in
   lib/utils/jobOpeningDisplay.ts), so it is the one field every version of a
   job shares. `jd_id` is NOT that field — it identifies the single JD version
   an assessment was built against, which is the thing a job's versions differ
   by, not the thing they collapse on. A row with neither falls back to its own
   id, so it stays a job of one rather than piling into a shared "no job"
   bucket where unrelated rows would look like versions of one another.

   The key, the collapse and the Total Jobs order now live in
   lib/utils/assessmentJobOrder, shared with the assessment details page's
   Prev / Next so its "X / N" is this list's position. */

/**
 * Counts the completed candidates of the assessments it is handed, and reports
 * them back — one request for the whole set (`/assessments/completed-counts`),
 * which tallies the candidate records themselves, not a request per assessment.
 *
 * A component rather than an effect inside the page, because the page returns
 * early (Creation, Results, Details) above every derivation these ids come
 * from, so an effect there would be a hook after a conditional return. It
 * renders nothing; it is mounted by the Job List, which is the one surface
 * these figures are drawn on, so no other tab pays for them.
 *
 * `ids` arrives already narrowed to what the page does not know yet. The
 * in-flight set is this mount's own: an id is released again when its request
 * fails, so a failure retries rather than caching itself as "no completed
 * candidates", and the page remounts this loader (by `key`) when it wants
 * everything recounted.
 */
function JobCompletedCandidateCounts({
  ids,
  onCounted,
  onUncounted,
}: {
  ids: string[];
  /* The page's own setter, passed as-is because React keeps it stable — an
     inline callback would be a new dependency on every render. */
  onCounted: Dispatch<SetStateAction<Record<string, number>>>;
  /* Ids this mount could not get a count for (a failed batch, or an id the
     answer left out) — the page's setter again. Without it the row would wait
     on a figure that is never coming. */
  onUncounted: Dispatch<SetStateAction<Set<string>>>;
}) {
  const requestedRef = useRef<Set<string>>(new Set());
  /* False once this mount is gone. A recount remounts the loader (by `key`),
     and a request the old mount left in flight must not land on top of the
     new mount's fresher answer. Set in the effect, not the initializer, so a
     Strict Mode remount turns it back on. */
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  /* One dependency that changes exactly when there is new work, rather than on
     every render that mints a new array. */
  const idsKey = ids.join(',');

  useEffect(() => {
    const pending = (idsKey ? idsKey.split(',') : []).filter((id) => !requestedRef.current.has(id));
    if (pending.length === 0) return;
    for (const id of pending) requestedRef.current.add(id);
    /* One request per COUNT_BATCH assessments — `/assessments/completed-counts`
       answers for all of them at once, where this used to ask once per
       assessment. The backend caps a request at 200 ids, hence the batch. */
    const COUNT_BATCH = 200;
    void (async () => {
      for (let start = 0; start < pending.length; start += COUNT_BATCH) {
        const batch = pending.slice(start, start + COUNT_BATCH);
        try {
          const counts = await assessmentService.getCompletedCounts(batch);
          if (!aliveRef.current) return;
          if (Object.keys(counts).length > 0) {
            onCounted((previous) => ({ ...previous, ...counts }));
          }
          const missing = batch.filter((id) => counts[id] === undefined);
          if (missing.length > 0) {
            onUncounted((previous) => new Set([...previous, ...missing]));
          }
        } catch (error) {
          /* A failed batch must not stop the others, and must not be remembered
             as a zero — the rows keep the listed figure and the ids are
             released, so paging to another set of jobs and back, or a refresh,
             asks again rather than being told no. */
          console.log('[TalentFlow] Failed to count completed candidates for assessments:', error);
          if (!aliveRef.current) return;
          for (const id of batch) requestedRef.current.delete(id);
          onUncounted((previous) => new Set([...previous, ...batch]));
        }
      }
    })();
  }, [idsKey, onCounted, onUncounted]);

  return null;
}

const INVITATIONS_PAGE_SIZE = 10;
/**
 * Page size for the cross-job fan-outs (the Candidate Results and Invitation
 * Status tabs). Unchanged from the single fixed page they used to ask for, so
 * an assessment under this size still costs exactly one request — what is new
 * is that a bigger one is now followed to the end rather than truncated.
 */
const CROSS_JOB_FETCH_SIZE = 1000;

/**
 * Every page of a paged assessment endpoint, merged.
 *
 * `listAllAssessments` does this for the assessment LIST; this is the same rule
 * for the per-assessment fan-outs beneath it, which asked for one fixed page
 * and dropped whatever did not fit — the candidates of a heavily-invited
 * assessment, silently, with the tab's counts short by the same number.
 *
 * Stops on a short page, on reaching the reported total, and at a hard cap so a
 * server that ignores `page` cannot loop forever — the three guards
 * `listAllAssessments` already uses.
 */
async function collectAllPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<{ items?: T[]; total?: number }>,
  pageSize: number = CROSS_JOB_FETCH_SIZE,
): Promise<T[]> {
  const collected: T[] = [];
  let page = 1;
  for (;;) {
    const response = await fetchPage(page, pageSize);
    const items = response.items || [];
    collected.push(...items);
    const total = response.total ?? collected.length;
    if (items.length < pageSize || collected.length >= total) break;
    page++;
    if (page > 50) break;
  }
  return collected;
}
/** How many versions one assessment lineage may hold. Duplicate mints the
 *  next sequential version until the lineage sits at this many, then the
 *  action reports the cap rather than creating another. */
const assessmentDropdownMenuItemClass = 'group';
interface AssessmentsProps {
  jobs: Job[];
  onOpenCandidateView?: () => void;
  onNavigateToJDCreation?: () => void;
  autoOpenCreate?: boolean;
  preSelectedJdId?: string;
  preSelectedJdTitle?: string;
  /**
   * Open straight into the LIST on this tab, instead of on the summary cards.
   *
   * For arrivals that already know which cut of the list the recruiter wants —
   * "Go to Assessments" off the Publish step lands on All Assessments, beside
   * the assessment just published. Read from the URL by the route and applied
   * as the INITIAL state of `activeTab`/`pageView` rather than through an
   * effect, so the list and its highlighted card are what the first paint
   * shows: an effect would flash the cards view for a frame first.
   */
  initialListTab?: AssessmentPageTab;
  /** Open the Total Jobs tab (`jobs`) on this assessment: its job row's versions
   *  expanded with it selected, on the right page, scrolled to. Used for a
   *  draft just saved from the standalone create route. */
  initialFocusAssessmentId?: string;
}

type AssessmentPageTab =
  | 'jobs'
  | 'all'
  | 'active'
  | 'draft'
  | 'completed'
  | 'completed-candidates'
  | 'invitation-status'
  | 'archived'
  | 'settings';

/* The tabs that list ASSESSMENTS, one row each, in `AllAssessmentsTable`.

   Archived joins them. It used to be the odd one out: it drew the page's own
   job-grouped list — one row per JOB, versions folded in behind View Versions
   — while Draft, the tab it sits next to and is read against, drew a flat
   table of assessments. Same page, same kind of question ("what is in this
   state?"), two different answers with different rows, different columns,
   different actions and a count in a different noun.

   Nothing about archiving changes here, and no new list is introduced: the
   Archived tab now asks `AllAssessmentsTable` for `status: 'archived'`
   exactly as Draft asks it for `status: 'draft'`. */
type FlatAssessmentTab = Extract<AssessmentPageTab, 'all' | 'active' | 'draft' | 'archived'>;

const FLAT_ASSESSMENT_TABS = ['all', 'active', 'draft', 'archived'] as const;

/* The Total Jobs Status filter: the words the job row's status pill shows
   (`renderJobStatusPill`), sent as the raw status the list endpoint reads. */
/** The rounds an assessment has switched on, as the row's Type label:
 *  "Technical", "Coding", "Technical + Coding", "HR" … — the round names the
 *  backend uses (question_load_review._ROUND_LABELS). The Type filter
 *  (Technical / Coding) matches a row whose label lists that round. */
const assessmentRoundsLabel = (a: { technical_enabled?: boolean; coding_enabled?: boolean; hr_enabled?: boolean }) =>
  [a.technical_enabled && 'Technical', a.coding_enabled && 'Coding', a.hr_enabled && 'HR']
    .filter(Boolean).join(' + ') || '—';

/** The list's one search box, in the browser: Job ID, Job Name ("General
 *  Assessment" for no-job rows), assessment title and AS-N ("AS-7", "as7",
 *  "AS-007") — the same fields GET /assessments matches with
 *  search_scope='all'. `term` is lower-cased and trimmed. */
const AS_NUMBER_TERM = /^as\s*-?\s*(\d+)$/;
const matchesAssessmentSearch = (
  a: { jd_short_id?: string; jd_title?: string; title?: string; short_id?: string; sequence_number?: number },
  term: string,
) => {
  if (!term) return true;
  const asNumber = AS_NUMBER_TERM.exec(term);
  if (asNumber && a.sequence_number === Number(asNumber[1])) return true;
  return `${a.jd_short_id || ''} ${a.jd_title || 'General Assessment'} ${a.title || ''} ${a.short_id || ''}`
    .toLowerCase()
    .includes(term);
};

const TOTAL_JOBS_STATUS_OPTIONS = [
  { value: 'published', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'closed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

const isFlatAssessmentTab = (tab: AssessmentPageTab): tab is FlatAssessmentTab =>
  (FLAT_ASSESSMENT_TABS as readonly AssessmentPageTab[]).includes(tab);

/* Which cut of the assessment list each flat tab asks for — and nothing else.
   It used to carry a title and a description per tab too, which
   `AllAssessmentsTable` drew as a heading over a paragraph. Both are gone:
   embedded, that table is a tab, and the pill above it already says "All
   Assessments" / "Active" / "Draft", so the heading repeated the pill and the
   paragraph repeated the heading. The table's own route still draws the pair
   from its own defaults, where there is no pill to have named the list. */
const FLAT_ASSESSMENT_TABLE_CONFIG = {
  all: { fixedStatus: undefined },
  active: { fixedStatus: 'published' },
  draft: { fixedStatus: 'draft' },
  archived: { fixedStatus: 'archived' },
} satisfies Record<FlatAssessmentTab, { fixedStatus?: 'published' | 'draft' | 'archived' }>;

/** What the Send Invite picker's preview needs of an assessment: its id, and
 *  the job the Configure form lays itself out from. */
type PickerPreviewAssessment = { id: string; jd_id?: string; [key: string]: unknown };

/** A completed attempt, tagged with the assessment it belongs to. */
type CandidateResultRow = AssessmentAttemptResponse & {
  _assessment_id: string;
  _assessment_short_id?: string;
  _assessment_title?: string;
  /* The three version columns. None is on AssessmentAttemptResponse - an
     attempt records the candidate and the scores, not the job version it was
     built against, nor which version of the assessment they sat, nor which
     resume got them the invite - so all three are joined on during the load
     and carried here.

       _jd_version         the JOB VERSION the parent assessment was authored
                           against (`AssessmentResponse.jd_version`). Free: the
                           load already walks those assessments.
       _assessment_version the version of the ASSESSMENT ITSELF that this
                           attempt was sat against, which increments on each
                           edit/publish. Free for the same reason - it is
                           `AssessmentResponse.version`, already on the record
                           the fan-out holds - and named to match the identical
                           field the Invitation Status rows carry, so one
                           reading of "assessment version" serves both tabs.
       _resume_version     the RESUME VERSION scored for this candidate against
                           that same job (`ScoringResponse.resume_version`).
                           Undefined when the candidate has no scoring record
                           for the job - a manually invited candidate has none -
                           and the column shows a dash rather than inventing a
                           v1. */
  /* The human-readable Job ID, e.g. JD-014 — the identifier the Job ID column
     shows. Not on the attempt either (it records the candidate, not the job's
     id), so it is joined from the parent assessment during the load, under the
     same name the Invitation Status rows give it. */
  _jd_short_id?: string;
  _jd_id?: string;
  _jd_version?: number;
  _assessment_version?: number;
  _resume_version?: number;
};

/** Session key holding the Total Jobs page a job's Results was opened from. */
const RESULTS_RETURN_PAGE_KEY = 'assessments:resultsReturnPage';
/** Session key set when a result is opened from inside the Track Invites
 *  popup: the assessment (and whether it was the whole job) to reopen it on
 *  when this page mounts again. A normal close clears it. */
const TRACK_INVITES_REOPEN_KEY = 'reopenTrackInvites:assessments';

/** Distinct candidates in a set of results: one per email (trimmed, lowercased);
 *  rows with no email are left out. */
const countCandidateEmails = (rows: { candidate_email?: string | null }[]): number =>
  new Set(rows.map((r) => (r.candidate_email || '').trim().toLowerCase()).filter(Boolean)).size;

export default function Assessments({ jobs, onOpenCandidateView, onNavigateToJDCreation, autoOpenCreate, preSelectedJdId, preSelectedJdTitle, initialListTab, initialFocusAssessmentId }: AssessmentsProps) {
  const router = useRouter();
  const dialog = useGlobalDialog();
  const { confirmArchive, archiveConfirmModal } = useArchiveAssessmentConfirm();
  const { confirmDelete, deleteConfirmModal } = useDeleteRecordConfirm('Assessment');
  const { user, isTenantAdmin, hasPermissionCode } = useAuth();

  // Permission checks for CRUD operations (bypass for tenant admin)
  const canCreateAssessment = isTenantAdmin || (user?.permissions?.canCreateAssessments ?? false);
  const canUpdateAssessment = isTenantAdmin || (user?.permissions?.canUpdateAssessments ?? false);
  // Archive / Unarchive = Edit (what the server checks).
  const canArchiveAssessment = isTenantAdmin || hasPermissionCode('assessments:update');
  const canDeleteAssessment = isTenantAdmin || (user?.permissions?.canDeleteAssessments ?? false);
  const canDownloadAssessmentPDF = isTenantAdmin || hasPermissionCode('assessments:download_report');
  const canBatchDownloadAssessmentPDF = isTenantAdmin || hasPermissionCode('assessments:batch_download');
  /* Download Report on an invitation row — gated on its own permission code only
     (a generic canDownloadAssessmentPDF/canExport fallback would default this on
     for most roles and defeat the specific toggle). */
  const canDownloadInviteReport = isTenantAdmin || hasPermissionCode('assessments:download_report');
  // HR Question Bank is reached via a quick link here (moved out of the sidebar)
  const canAccessHRQuestionBank = isTenantAdmin || !!(user?.permissions?.canViewHRQuestionBank || user?.permissions?.canCreateHRQuestionBank || user?.permissions?.canUpdateHRQuestionBank || user?.permissions?.canDeleteHRQuestionBank);

  /* 'jobs' is the Total Jobs tab, which replaced the summary card of that name.
     It needs no branch anywhere: `getAssessmentStatusFilter` returns undefined
     for it (so the request carries no status), `filteredAssessments` has no
     status test for it, and none of the "does this tab list rows" gates exclude
     it — so it lists the Job List exactly as the card's drill-in did, with the
     same data, filters and pagination.

     It is also the tab the page opens on from the menu. */
  const [activeTab, setActiveTab] = useState<AssessmentPageTab>(initialListTab ?? 'jobs');
  /* Lands on the Total card with the list open (all modules do — see Resume
     Scoring / AI Talent Match). Set as initial state rather than in an effect
     so the first paint is the list with its tab pill and summary card already
     highlighted — `isOverviewCardActive` reads exactly this pair. 'cards' stays
     in the type only so an old persisted snapshot still parses. */
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  const listSectionRef = useRef<HTMLDivElement | null>(null);
  const [listScrollRequest, setListScrollRequest] = useState(0);
  /* The list below the toolbar. A tab pill keeps it at least as tall as the
     part of the screen it fills right now, so a shorter tab (or its loading
     state) can't shrink the page and pull the scroll - and the toolbar - up:
     only the table changes. The stat cards' jump to the list clears it. */
  const listBodyRef = useRef<HTMLDivElement | null>(null);
  const holdListHeight = (hold: boolean) => {
    const el = listBodyRef.current;
    if (!el) return;
    const visible = Math.round(window.innerHeight - el.getBoundingClientRect().top);
    el.style.minHeight = hold && visible > 0 ? `${visible}px` : '';
  };
  /* The single slot every tab's search / More Filters / count badge row is
     drawn in — directly above the tab pills, where the Total Jobs tab has
     always put it. Tabs whose content is a component of its own (All / Active /
     Draft, Activity Logs, Consent Logs) portal their existing toolbar up into
     it; nothing about what those toolbars filter or how moves with them. */
  const toolbarSlot = useListToolbarSlot();
  /* The pill row's Select all slot: the tab on screen (All / Active / Draft /
     Archived / Results / Invitation Status) draws its own Select all there. */
  const [selectAllSlotEl, setSelectAllSlotEl] = useState<HTMLDivElement | null>(null);
  const toolbarSlotNode = toolbarSlot.node;
  const sortSlotEl = useListSortSlot(toolbarSlotNode);
  // Proctoring settings are a staging-only testing menu — in production it's
  // hidden, so land on Topics instead.
  /* Activity Logs and Consent Logs sit here, beside Proctoring & Security and
     Topics, rather than as page tabs of their own. */
  const [settingsSubTab, setSettingsSubTab] = useState<'proctoring' | 'topics' | 'activity' | 'consent'>(IS_PRODUCTION_ENV ? 'topics' : 'proctoring');
  const [showCreation, setShowCreation] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedAssessmentForResults, setSelectedAssessmentForResults] = useState<any>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [selectedAssessmentForPreview, setSelectedAssessmentForPreview] = useState<any>(null);
  /* The Send Invite picker's eye: the Configure Assessment form, read-only —
     the view the assessment details page's own version preview opens. A popup
     there because the picker is itself a dialog mid-choice, and navigating
     away would throw the choice away. Everywhere else, View opens the
     assessment details page (see `openAssessmentDetailsPage`). */
  const [configurePreviewAssessment, setConfigurePreviewAssessment] = useState<PickerPreviewAssessment | null>(null);
  /** Preview inside the Send Invite picker. The Configure form is scoped to a
   *  job, so an assessment with no `jd_id` keeps the older preview modal,
   *  which needs none. */
  const previewAssessmentInPicker = (mapped: PickerPreviewAssessment) => {
    if (mapped?.jd_id) {
      setConfigurePreviewAssessment(mapped);
      return;
    }
    setSelectedAssessmentForPreview(mapped);
    setShowPreviewModal(true);
  };
  /** View, from the list: the assessment details page — the complete reading
   *  of an assessment, with its actions. The Total Jobs list saves which job
   *  had View Versions open and which version was picked
   *  (`useListStatePersistence`), so Back lands where the reader left. */
  const openAssessmentDetailsPage = (assessmentId: string) => {
    router.push(`/recruitment/assessments/${assessmentId}`);
  };
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedAssessmentForEdit, setSelectedAssessmentForEdit] = useState<any>(null);
  /* The ASSESSMENT version picked inside the Job Versions panel, per JOB.
   *
   * Keyed by `jd_id` rather than held as one id, so the answer survives
   * closing the panel and opening it again - and so two jobs remember their
   * own choices instead of the second inheriting the first's. That is the
   * "correctly identified after reopen" half of the behaviour; the panel
   * itself keeps no copy.
   *
   * Seeded on open with the row's own representative assessment (the one the
   * Job List row stands for, which the panel already highlights as
   * `currentAssessmentId`), so the table opens on a sensible answer rather
   * than on nothing selected.
   *
   * One id per job and no more, so "one assessment version at a time" is a
   * property of the state here, not only of the radio group in the markup. */
  const [selectedAssessmentVersionByJob, setSelectedAssessmentVersionByJob] =
    useState<Record<string, string>>({});
  /**
   * Which JOB VERSIONS have their assessment table open inside that panel,
   * per JOB.
   *
   * Held here rather than inside `AssessmentVersionHistoryPanel` because the
   * panel does not outlive the reading: opening an assessment version from it
   * navigates to that assessment's own page, and the panel is unmounted with
   * the whole list. Owning the set here is what lets it be persisted beside
   * `openVersionsFor` and restored on the way back, so Back returns the
   * recruiter to Job → V2 expanded rather than to a collapsed table they have
   * to walk down again.
   *
   * Keyed by `jd_id` for the same reason as `selectedAssessmentVersionByJob`
   * beside it: one job's reading position is not another's, and the answer has
   * to survive closing the panel and opening it again. Version NUMBERS, which
   * is what the panel groups by.
   */
  const [expandedJobVersionsByJob, setExpandedJobVersionsByJob] =
    useState<Record<string, number[]>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  /* ⋯ View Progress: the version whose invite sends are shown. */
  const [progressFor, setProgressFor] = useState<any | null>(null);
  // The open ⋮ dropdown. Only one exists at a time (grid and list views never
  // render together), so a single ref covers both.
  const openMenuRef = useRef<HTMLDivElement | null>(null);
  // Flip the ⋮ dropdown upward when there isn't enough room below the
  // trigger (rows near the bottom of the list), same rule AIInterview.tsx
  // uses — otherwise a menu with several items overlaps the row underneath.
  const [menuDropUp, setMenuDropUp] = useState(false);
  /** The open trigger's viewport rect, for placing the portalled dropdown. */
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; bottom: number; right: number } | null>(null);

  /**
   * Dismiss the ⋮ menu on any interaction outside it.
   *
   * This replaces the full-screen `fixed inset-0` overlay each menu used to
   * render. That overlay sat at z-10, below the page's sticky chrome, so a
   * click on anything stacked above it left the menu hanging open — and while
   * it was up it swallowed the first click on every other control. A
   * document-level listener closes the menu whatever the click lands on, and
   * lets that click through to do its job.
   *
   * Scroll closes it too: the dropdown is absolutely positioned, so a scrolled
   * list leaves it floating away from the row it belongs to.
   */
  useEffect(() => {
    if (!openMenuId) return;

    const close = () => setOpenMenuId(null);

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && openMenuRef.current?.contains(target)) return;
      // The trigger toggles itself — closing here first would let its own
      // click reopen the menu, so it never appears to shut.
      if (target instanceof Element && target.closest('[data-assessment-menu-trigger]')) return;
      close();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    // Capture phase catches scrolling inside the list container, not just the
    // page. Scrolling the menu's OWN option list is not a reason to close it —
    // the Assessment Versions menu is height-capped and scrolls internally.
    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && openMenuRef.current?.contains(target)) return;
      close();
    };
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [openMenuId]);
  const [showDetailsView, setShowDetailsView] = useState(false);
  const [selectedAssessmentForDetails, setSelectedAssessmentForDetails] = useState<any>(null);
  const [showTrackInvitesModal, setShowTrackInvitesModal] = useState(false);
  /* Set when the tracking popup was opened from a Job List row's Track rather
     than from one assessment: the SAME popup, scoped to every assessment of
     the job instead of one.

     It holds the job's assessments rather than looking them up as it goes,
     because every load in the popup fans out across them and a list resolved
     once at open time cannot change under a page turn. `selectedAssessmentForTracking`
     is still set alongside it - to the row's own representative - so every
     existing read of that (the Refresh guard, the result-details fallback) keeps
     working unchanged. */
  const [trackingJob, setTrackingJob] = useState<{
    jobId?: string;
    jobTitle: string;
    jdId: string;
    assessments: any[];
    /** JD row id → job version number, resolved with the assessments above so
     *  every row can be stamped with the version it actually belongs to rather
     *  than with the `jd_version` snapshot on the record. */
    jobVersionByJdId: Map<string, number>;
  } | null>(null);
  const [selectedAssessmentForTracking, setSelectedAssessmentForTracking] = useState<any>(null);
  /* True when the tracker was reopened on the way back from a result opened
     inside it (`TRACK_INVITES_REOPEN_KEY`): it then restores its saved view. */
  const [trackingRestoreView, setTrackingRestoreView] = useState(false);
  const [trackingInvitations, setTrackingInvitations] = useState<any[]>([]);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(false);
  /* Bumped by every tracking-popup list / summary load, and on close, so an
     older answer (the previous page or filter, a poll that started before
     them, a popup already closed or opened on another job) is dropped when it
     lands instead of overwriting the newer one. */
  const trackingListSeqRef = useRef(0);
  const trackingSummarySeqRef = useRef(0);
  const [isRefreshingTracking, setIsRefreshingTracking] = useState(false);
  /* Holds the tracking dialog's height while a manual Refresh runs, so the
     content-driven box cannot move under the pointer. Shared with every other
     popup that carries a Refresh button - see the hook for why. */
  const trackingHeightLock = useDialogHeightLock<HTMLDivElement>();
  const [invitationStats, setInvitationStats] = useState({
    total: 0,
    expired: 0,
    started: 0,
    completed: 0,
    failed: 0,
    terminated: 0,
    invited: 0,
    revoked: 0,
  });
  const [editingEmailId, setEditingEmailId] = useState<string | null>(null);
  const [newEmailValue, setNewEmailValue] = useState('');
  const [isSendingChangeEmail, setIsSendingChangeEmail] = useState(false);
  const [resendTargetInvitation, setResendTargetInvitation] = useState<any | null>(null);
  const [isResending, setIsResending] = useState(false);
  // Single-invitation Revoke / Edit ("Save & Send") / full-history state —
  // shared by the Track Invites popup and the Invitation Status tab, since
  // both surfaces get the full action set and only one is ever visible.
  const [revokeInviteTarget, setRevokeInviteTarget] = useState<any | null>(null);
  const [reshareInviteTarget, setReshareInviteTarget] = useState<any | null>(null);
  const [editInviteTarget, setEditInviteTarget] = useState<any | null>(null);
  const [historyInviteTarget, setHistoryInviteTarget] = useState<any | null>(null);
  /* Clear Sort for the All / Active / Draft / Archived tables: the button
     (beside the Settings tab) bumps the signal, and the mounted table reports
     whether its sort is off the default. Recorded as WHICH tab is sorted, not
     a bare flag, so moving to another tab hides the button at once instead of
     showing it until the new table reports in. */
  const [clearAssessmentSortSignal, setClearAssessmentSortSignal] = useState(0);
  /* The pill row's Sort by, shared by Total Jobs and the flat tabs. */
  const [listSortBy, setListSortBy] = useState<'newest' | 'oldest' | 'active' | 'draft'>('newest');
  const [sortedAssessmentTab, setSortedAssessmentTab] = useState<string | null>(null);
  // Clone confirmation state — simple confirm-only modal. The recruiter
  // invites V2 candidates manually via the normal invite flow.
  const [cloneTargetAssessment, setCloneTargetAssessment] = useState<any | null>(null);
  const [isCloning, setIsCloning] = useState(false);
  // Draft-conflict modal — shown instead of the clone confirmation when the
  // lineage already has an unfinished draft; offers to open it directly.
  const [pendingDraftConflict, setPendingDraftConflict] = useState<{
    target: any;
    draft: AssessmentVersionRow;
  } | null>(null);
  const [revokeTargetAssessment, setRevokeTargetAssessment] = useState<any | null>(null);
  const [revokeCount, setRevokeCount] = useState<number | null>(null);
  /* The one pending candidate's email when only one link is pending — the
     revoke popup then reads as that candidate's own (three-dot) revoke. */
  const [revokeOneEmail, setRevokeOneEmail] = useState<string | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  // Set of assessment IDs revoked in THIS browser tab. We use a ref (not
  // state) because setState is async — if we set the state and then
  // immediately call reloadAssessments, the mapper closure inside
  // reloadAssessments still sees the OLD set, so the seal gets wiped by
  // the refetch. A ref is mutated synchronously.
  //
  // We also persist to sessionStorage so the seal survives component
  // unmount/remount (the user navigating away and back to Assessments).
  // Without persistence, navigating away wipes the ref and the next
  // fetch from a not-yet-redeployed backend re-enables Share / Revoke
  // a few minutes later. sessionStorage clears on tab close, so it's a
  // safe in-session cache that doesn't pollute other browser sessions.
  const REVOKED_IDS_STORAGE_KEY = 'tf:assessments:revoked-ids';
  const locallyRevokedIdsRef = useRef<Set<string>>(
    (() => {
      if (typeof window === 'undefined') return new Set<string>();
      try {
        const raw = window.sessionStorage.getItem(REVOKED_IDS_STORAGE_KEY);
        if (!raw) return new Set<string>();
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? new Set<string>(parsed) : new Set<string>();
      } catch {
        return new Set<string>();
      }
    })()
  );
  // Persist the ref to sessionStorage whenever we mutate it (called from
  // handleConfirmRevoke after adding the id).
  const persistLocallyRevokedIds = () => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        REVOKED_IDS_STORAGE_KEY,
        JSON.stringify(Array.from(locallyRevokedIdsRef.current)),
      );
    } catch {
    }
  };
  // A counter that we bump whenever the ref changes, to trigger re-renders
  // of components that need to re-evaluate based on the ref.
  const [revokedTick, setRevokedTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  /* Why the last list read failed; the list shows it instead of "no assessments". */
  const [assessmentsLoadError, setAssessmentsLoadError] = useState<unknown>(null);
  /* Bumped by every `loadAssessmentsPage` run, so a slower earlier run (the
     tab the recruiter just left, say) is dropped when it lands instead of
     replacing the newer list, and only the latest run clears `isLoading`. */
  const assessmentsFetchSeqRef = useRef(0);
  const [apiAssessments, setApiAssessments] = useState<any[]>([]);
  /* Each linked job version's live status, by its JD id: Duplicate is off on
     an Archived / Disabled one (the AI Interview rule, for Create / Duplicate
     only). Read in one batch for the jobs the loaded assessments point at. */
  const [jobVersionStatusById, setJobVersionStatusById] = useState<Record<string, string>>({});
  /* Every version of each linked job, from the same read — the Job Name badge
     is judged on the whole job (jobLockBadgeFor), as on AI Interview. */
  const [jobLineageById, setJobLineageById] = useState<Record<string, JDLineageVersion[]>>({});
  useEffect(() => {
    const missing = Array.from(new Set(
      apiAssessments.map((a: any) => a?.jd_id).filter((id: any) => id && !(id in jobVersionStatusById)),
    )) as string[];
    if (missing.length === 0) return;
    let cancelled = false;
    loadJobVersionLineages(missing)
      .then((lineages) => {
        if (cancelled) return;
        setJobVersionStatusById((prev) => ({ ...prev, ...jobVersionStatusesFrom(lineages) }));
        setJobLineageById((prev) => ({ ...prev, ...lineages }));
      })
      .catch(() => { /* the click-time check still blocks */ });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiAssessments]);
  /* Keep those statuses live: a job disabled / archived (or re-enabled) on
     Job Openings — this tab, another tab, or another user — re-reads every
     linked job at once, so the badge and the locks follow without a reload. */
  useJobStatusRefresh(() => {
    const ids = Array.from(new Set(apiAssessments.map((a: any) => a?.jd_id).filter(Boolean))) as string[];
    if (ids.length === 0) return;
    loadJobVersionLineages(ids, { fresh: true })
      .then((lineages) => {
        setJobVersionStatusById((prev) => ({ ...prev, ...jobVersionStatusesFrom(lineages) }));
        setJobLineageById((prev) => ({ ...prev, ...lineages }));
      })
      .catch(() => { /* keep what is shown; the next trigger tries again */ });
  });
  /** Why Duplicate / Share / Revoke / Archive is off for this assessment's
   *  job version, or null. */
  const jobLockReason = (assessment: { jd_id?: string } | null | undefined): string | null =>
    assessment?.jd_id ? assessmentJobLockMessage(jobVersionStatusById[assessment.jd_id]) : null;
  /* THE invite popup (VersionInviteDialog, via the dashboard-level provider) —
     the one AI Interviews and every other invite button open. Share/Invite
     opens from many places (row menus, details page, Track's Invite More);
     whichever one did, the job version is read fresh first and a locked one
     shows the message instead of the popup. */
  const { open: openInviteDialog } = useInviteDialog();
  const resendInBackground = useBackgroundResend('assessment');
  /** Reopen the tracking popup on the assessment / job Invite More left. */
  const reopenTracking = (ret: { assessment: typeof selectedAssessmentForTracking; job: typeof trackingJob }) => {
    /* Back from Invite More: the popup comes back with the filters, search
       and page it was left on (TrackInvitesModal's saved view). */
    setTrackingRestoreView(true);
    setIsLoadingInvitations(true);
    setTrackingJob(ret.job);
    setSelectedAssessmentForTracking(ret.assessment);
    setTrackingFilters(EMPTY_INVITE_FILTERS);
    setTrackingCurrentPage(1);
    setShowTrackInvitesModal(true);
  };
  const openAssessmentInvite = async (
    assessment: any,
    returnTo?: { assessment: typeof selectedAssessmentForTracking; job: typeof trackingJob },
  ) => {
    if (!assessment?.id) return;
    if (assessment.jd_id) {
      const lock = await checkAssessmentJobLock(assessment.jd_id);
      if (lock) {
        toast.error(lock);
        if (returnTo) reopenTracking(returnTo);
        return;
      }
    }
    const jdTitle = assessment.jd_title || assessment.job?.title || stripVersionFromTitle(assessment.title || '') || '';
    const versionNumber = jobVersionOfAssessment(assessment, jobVersionByJdIdRef.current) ?? assessment.jd_version ?? assessment.job?.version;
    openInviteDialog({
      kind: 'assessment',
      job: assessment.jd_id
        ? { jdId: assessment.jd_id, jdTitle, jdCode: assessment.jd_short_id || undefined, versionNumber: typeof versionNumber === 'number' ? versionNumber : undefined }
        : undefined,
      /* Invite More from a whole job's tracker (Configured Jobs' Track) opens
         on step 1, Select assessment version; everywhere else on this version. */
      versionId: returnTo?.job ? undefined : assessment.id,
      onSent: () => {
        void reloadAssessments();
        void refreshInviteSurfaces();
      },
      onClose: () => {
        /* Opened from the tracking popup's Invite More: reopen that popup, on
           the same assessment and (for a job-wide Track) the same job. Its
           effect refetches the invitations, so the ones just sent are listed. */
        if (returnTo) reopenTracking(returnTo);
      },
    });
  };
  const [assessmentCurrentPage, setAssessmentCurrentPage] = useState(1);
  const [assessmentItemsPerPage, setAssessmentItemsPerPage] = useState(10);

  /* ── Assessment version history ────────────────────────────────────────
     The list is flat: an assessment duplicated to V2 and V3 puts three
     separate cards on the page with nothing tying them together. Each card
     that belongs to a multi-version lineage gets a View Versions toggle
     expanding the whole lineage in place, the way the Job Openings list
     does it.

     Keyed by JD id, not by assessment id: an assessment's versions ARE the
     other assessments sharing its JD (that is what the version cap counts,
     and what the details view's own "New Versions" tab fetches), so all three
     cards of one lineage read and fill the same cache entry — expanding V2
     after V1 costs no second request. */
  const [openVersionsFor, setOpenVersionsFor] = useState<string | null>(null);
  /** Bumped by `reloadAssessments`, so the flat tables (Active …) refetch
   *  after a share, duplicate or revoke started from their menus. */
  const [flatTableReloadSignal, setFlatTableReloadSignal] = useState(0);
  /** An assessment the Total Jobs list should open on once it is loaded (a
   *  draft just saved) — see the focus effect near `collapsedAssessments`. */
  const [pendingFocusAssessmentId, setPendingFocusAssessmentId] = useState<string | null>(initialFocusAssessmentId ?? null);
  /** The focused draft's JOB version still to expand in its row's panel —
   *  waits for the job's lineage, the only reliable source of the number. */
  const [pendingFocusExpand, setPendingFocusExpand] = useState<{ rowJdId: string; draftJdId: string; fallback?: number } | null>(null);
  /* The job the Version History popup is open on, and which version of it the
     popup should land on.

     `versionNumber` is held here rather than read off `jdId` because the two
     answer different questions: the id fetches the lineage, the number picks a
     version inside it. Null opens the popup on the LIST of versions - which is
     what the Job List row's eye wants, since that eye is about the job - while
     a number opens straight onto that version, which is what each Job Versions
     row's own eye wants.

     Same popup, same props, as the Create Assessment picker's eye
     (`versionHistoryFor` / `versionHistoryVersion` in AssessmentCreation) and
     as the Job Details page's own Version History, so a job version reads the
     same wherever it is opened from. */
  const [jobDetailsPopup, setJobDetailsPopup] = useState<{
    jdId: string;
    jdTitle: string;
    versionNumber: number | null;
  } | null>(null);
  const openJobDetails = (jdId: string, jdTitle: string, versionNumber: number | null = null) =>
    setJobDetailsPopup({ jdId, jdTitle, versionNumber });
  /* The JOB half of the history. Same hook the Job Openings list and the Apply
     to Job dialog use, so the job versions a recruiter reads here are the ones
     they read there, from the same endpoints - lineage plus the per-version JD
     record the Job Title, Experience / Industry, Location and Work
     Mode / Type columns need. */
  const jdLineage = useJobVersionLineage();
  const [assessmentLineages, setAssessmentLineages] = useState<Record<string, AssessmentVersionRow[]>>({});
  const [loadingLineages, setLoadingLineages] = useState<Record<string, boolean>>({});

  /**
   * Completed candidates per ASSESSMENT, counted from the candidate records
   * themselves — `completed_count` off `/assessments/{id}/results`, which is
   * the tally that endpoint takes over the attempts it is reporting on, and
   * the same figure the Results page's own Completed card shows.
   *
   * Read INSTEAD OF the counter carried on the assessment list row, which is
   * what the Job List's Completed metric used to be summed from. Two different
   * numbers were being called the same thing: a recruiter who opened a job's
   * results and counted the completed candidates there did not get the number
   * the list printed beside that job.
   *
   * Keyed by assessment id — never by job or by version — so the job-wide
   * total is a sum over the job's assessments and a value is reusable by every
   * surface that asks about the same assessment. Filled in by
   * `JobCompletedCandidateCounts`, which the Job List mounts and which only
   * ever asks about the jobs on screen.
   */
  const [completedCandidatesByAssessment, setCompletedCandidatesByAssessment] = useState<Record<string, number>>({});
  /* The counts from before the last recount, still drawn while it is in
     flight — a reload swaps each figure for its fresh one as it lands, rather
     than blanking every row and redrawing it. Never asked about again: what
     is fetched is decided by `completedCandidatesByAssessment` alone. */
  const [previousCompletedCandidates, setPreviousCompletedCandidates] = useState<Record<string, number>>({});
  /* Ids the loader could not count (see `JobCompletedCandidateCounts`). Only
     these fall back to the assessment row's own `completed_count`; an id
     merely not counted YET shows a placeholder instead. */
  const [uncountedCompletedIds, setUncountedCompletedIds] = useState<Set<string>>(() => new Set());
  /* Bumped to recount from scratch. It is the loader's `key`, so a bump
     remounts it and every count is asked for again — see `reloadAssessments`,
     where a refresh is exactly the moment a candidate may have finished. */
  const [completedCandidatesGeneration, setCompletedCandidatesGeneration] = useState(0);

  /**
   * Which JD VERSIONS already have an assessment, straight from the backend
   * (`/assessments/jds-with-assessments` — every JD row holding a non-archived
   * assessment, so a Draft counts exactly as a Published one does).
   *
   * This is what makes each job version's Create Assessment / View Assessment
   * action survive a refresh: the answer is a server fact keyed on the
   * version's own JD id, not a flag this component sets when the recruiter
   * happens to create something. Fetched once per mount and refreshed
   * alongside the lineages whenever an assessment is added.
   *
   * The SAME index the Create Assessment picker gates its per-version "+" on
   * (`jdsWithAssessments` in AssessmentCreation), so the two entry points
   * cannot disagree about whether a version is spoken for.
   */
  const [jdsWithAssessments, setJdsWithAssessments] = useState<Set<string>>(new Set());

  const loadJdsWithAssessments = async () => {
    try {
      const ids = await assessmentService.getJDsWithAssessments();
      setJdsWithAssessments(new Set(ids));
    } catch (error) {
      /* Left as it was rather than emptied: an empty set reads as "no version
         has an assessment", which would offer Create on versions that are
         already taken. The lineage rows still answer on their own. */
      console.log('[TalentFlow] Failed to load JDs with assessments:', error);
    }
  };

  /* Once per mount. Re-entering the Assessment Module remounts and refetches,
     which is what makes each version's action right on the way back in. */
  /* Read only on Total Jobs, whose version panels are its one reader. */
  const jdsWithAssessmentsLoadedRef = useRef(false);
  useEffect(() => {
    if (activeTab !== 'jobs' || jdsWithAssessmentsLoadedRef.current) return;
    jdsWithAssessmentsLoadedRef.current = true;
    void loadJdsWithAssessments();
  }, [activeTab]);

  /**
   * JD row id → job version number, accumulated from every lineage this page
   * has resolved.
   *
   * The answer to "which job version does this assessment belong to". An
   * assessment names the JD ROW it was authored against (`jd_id`), and that row
   * is one job version exactly — while the `jd_version` number on the record is
   * a snapshot the backend stamps at creation that comes back as 1 for
   * assessments authored against later versions. Reading the number first is
   * what put every row under Job v1.
   *
   * A ref, not state: it is read while a load is building its rows (each row is
   * stamped with its version as it is merged), never during render, so filling
   * it must not schedule one. It only ever grows — a JD row's version number
   * does not change — so a hit is always as good as a fetch.
   */
  const jobVersionByJdIdRef = useRef<Map<string, number>>(new Map());

  const rememberJobVersions = (resolved: Map<string, number>) => {
    for (const [id, version] of resolved) jobVersionByJdIdRef.current.set(id, version);
    return jobVersionByJdIdRef.current;
  };

  /**
   * The last resolved Job Opening → Job Version → Assessment hierarchy per job,
   * keyed by EVERY JD row of that job rather than only the one it was requested
   * for.
   *
   * Keyed that way because the assessments list collapses a job's lineage down
   * to one representative row, and which version that is changes with the sort
   * and the filters. A hierarchy is about the whole job, so a request made
   * under any of its versions must be answerable from the entry another version
   * already filled — otherwise the same job is fetched once per version anyone
   * happens to click.
   *
   * Alongside `assessmentLineages` (the rows, which are state because the
   * version panel renders them) and written in the same place, so the two
   * cannot disagree. This half is a ref: only event handlers read it.
   */
  const jobHierarchyRef = useRef<Map<string, JobAssessmentHierarchy>>(new Map());

  /**
   * Every assessment authored against ANY version of this job.
   *
   * ONE REQUEST PER JOB VERSION, merged and deduped by assessment id — not
   * one request for the card's own `jd_id`.
   *
   * That single request was the bug behind a Draft going missing. The card is
   * whichever version the list collapsed the lineage down to, so the fetch
   * asked `list({ jd_id: <that version's JD row> })` and the panel rendered
   * the reply as if it were the whole job's assessments. It is only the whole
   * job's assessments if the endpoint widens a `jd_id` filter to the JD's
   * lineage. Where it matches the id exactly instead — one JD row, one
   * answer — every assessment authored against a DIFFERENT version of the
   * same job is simply absent from the reply. A Draft created against V1
   * while the card sits on V2 then vanishes from the table, V1 goes on
   * offering Create Assessment because nothing was returned for it, and the
   * Job List's own count still includes it because that count is summed from
   * the page's full assessment fetch and never went through here. Count says
   * two, table shows one.
   *
   * Asking per version removes the assumption rather than betting on it. The
   * JD lineage names every version of the job — each its own JD row with its
   * own id — and each is asked about itself, so the reply cannot be narrower
   * than the question. If the endpoint does widen a `jd_id` filter to the
   * lineage the extra copies arrive as duplicates, which the dedupe drops; if
   * it does not, this is the only way the siblings are ever seen. Either way
   * the panel gets the same complete list.
   *
   * Deduped by ASSESSMENT id, the record's own unique key — never by job,
   * version number or title. Two assessments against one job version are two
   * records and both survive the merge, which is what lets a Draft and a
   * Published assessment coexist on the same version.
   *
   * `force` re-reads a lineage the cache already holds. Anything that adds an
   * assessment needs it: the record exists on the server the moment the call
   * returns, but this cache is what the Assessment Versions table renders, so
   * a cache hit would show the versions from before the click until the page
   * was reloaded. Nothing else forces — the cache is still what makes
   * reopening a panel, or opening a sibling row of the same JD, free.
   */
  const loadAssessmentLineage = async (jdId: string, force = false) => {
    /* Already fetched, or in flight — the cache is the guard. A failed fetch
       leaves no entry, so reopening retries rather than caching the failure
       as "this assessment has no other versions". */
    if (loadingLineages[jdId]) return assessmentLineages[jdId];
    if (assessmentLineages[jdId] && !force) return assessmentLineages[jdId];
    setLoadingLineages(prev => ({ ...prev, [jdId]: true }));
    try {
      /* The retrieval itself lives in `loadJobAssessmentHierarchy` — the
         lineage lookup, the one-request-per-version fan-out, the dedupe by
         assessment id and the job-version resolution, in one place shared with
         every other surface that reports on a whole job. What stays here is
         this page's caching of the result.
         A lineage that fails to load degrades to the card's own JD row, which
         is exactly the single-request behaviour this replaces — never worse
         than it was. */
      const hierarchy = await loadJobAssessmentHierarchy(jdId);
      /* Learned once, reused by everything that has to name a row's job
         version: the tracking popup, the Invitation Status tab, the Candidate
         Results tab. */
      rememberJobVersions(hierarchy.jobVersionByJdId);
      /* Under every version of the job, not just the one asked about — see the
         ref's own note. */
      for (const versionJdId of [jdId, ...hierarchy.jdIds]) {
        jobHierarchyRef.current.set(versionJdId, hierarchy);
      }
      const rows = hierarchy.assessments as unknown as AssessmentVersionRow[];
      setAssessmentLineages(prev => ({ ...prev, [jdId]: rows }));
      /* Returned as well as cached. `setAssessmentLineages` is not visible to
         the caller until the next render, and the duplicate flow has to read
         the count it just fetched inside the same click handler. */
      return rows;
    } catch (error) {
      console.log('[TalentFlow] Failed to load assessment versions:', error);
      return undefined;
    } finally {
      setLoadingLineages(prev => ({ ...prev, [jdId]: false }));
    }
  };

  /**
   * Re-read everything that answers "does this job version have an
   * assessment": every lineage this page has cached, plus one more by id, plus
   * the backend's own index.
   *
   * Called after anything that ADDS an assessment — creating one for a job
   * version, duplicating one into a new version. A stale answer here is not a
   * cosmetic lag: a job version whose new assessment is missing goes on
   * offering Create Assessment for an assessment that already exists.
   *
   * Every cached key, not just the new assessment's own `jd_id`, because the
   * two are not the same thing. The cache is keyed by the JD row a fetch was
   * made under, one entry covers that JD's WHOLE lineage, and a new assessment
   * is authored against whichever job version the recruiter picked — so
   * refreshing only its `jd_id` can mint a second entry for the same lineage
   * and leave the one an open panel is reading untouched.
   *
   * Refreshed rather than dropped: clearing the entries would leave an open
   * panel with nothing to render and no fetch to bring it back, since the
   * fetch is triggered by opening the panel.
   */
  const refreshAssessmentExistence = async (alsoLoad?: string) => {
    const keys = new Set(Object.keys(assessmentLineages));
    if (alsoLoad) keys.add(alsoLoad);
    await Promise.all([
      loadJdsWithAssessments(),
      ...[...keys].map(key => loadAssessmentLineage(key, true)),
    ]);
  };

  /**
   * How many versions this assessment's lineage already holds — the number
   * the duplicate cap is read against.
   *
   * Two sources, in order of authority:
   *
   *   1. The fetched lineage (`assessmentLineages[jd_id]`). Unfiltered, and
   *      it is the very list the Assessment Versions table renders, so the
   *      cap and the table can never disagree about how many versions exist.
   *   2. The loaded list, as a fallback before any panel has been opened.
   *      This one is tab-filtered — the Active tab never loaded the drafts —
   *      so it can only undercount, never over-, which is why it is second.
   *
   * Archived versions count too (same as Create on the job page and the
   * Create / Send Assessment popup).
   */
  const countAssessmentVersions = (
    assessment: { jd_id?: string },
    lineage?: AssessmentVersionRow[],
  ) => jobVersionRows(assessment, lineage).length;

  /** The versions of THIS assessment's job version (its JD row) — what the
   *  cap, the latest-version rule and the one-draft rule are judged on, as on
   *  Job Details and its Create / Send Assessment popup. The fetched lineage
   *  holds every job version of the job, and assessment version numbers
   *  restart per job version, so it is narrowed to the row first. */
  const jobVersionRows = (
    assessment: { jd_id?: string },
    lineage?: AssessmentVersionRow[],
  ): AssessmentVersionRow[] => {
    if (!assessment.jd_id) return [];
    const fetched = (lineage ?? assessmentLineages[assessment.jd_id])
      ?.filter((x) => x.jd_id === assessment.jd_id);
    return fetched?.length
      ? fetched
      : (apiAssessments.filter((x: any) => x.jd_id === assessment.jd_id) as AssessmentVersionRow[]);
  };

  /** Why this version is not the one to duplicate, or null when it is. Only the
   *  LATEST version (highest number, archived included) can be duplicated, and
   *  an archived one must be unarchived first. */
  const latestVersionBlockedReason = (
    assessment: { id?: string; jd_id?: string; version?: number; status?: string },
    lineage?: AssessmentVersionRow[],
  ): string | null => {
    if (!assessment.jd_id) return null;
    const rows: any[] = jobVersionRows(assessment, lineage);
    const mine = assessment.version || 1;
    const latest = rows.reduce((best: any, v: any) => ((v.version || 1) > (best?.version || 0) ? v : best), null);
    const latestVersion = latest?.version || 1;
    const archivedSelf = String(assessment.status || '').toLowerCase() === 'archived';
    if (mine >= latestVersion) {
      return archivedSelf ? 'Unarchive this version to duplicate it.' : null;
    }
    const latestArchived = String(latest?.status || '').toLowerCase() === 'archived';
    return `Only the latest version (V${latestVersion}) can be duplicated.${latestArchived ? ' It is archived — unarchive it to duplicate.' : ''}`;
  };

  /** At the cap — Duplicate must not mint another version. */
  const isVersionCapReached = (
    assessment: { jd_id?: string },
    lineage?: AssessmentVersionRow[],
  ) => countAssessmentVersions(assessment, lineage) >= MAX_ASSESSMENT_VERSIONS;

  /**
   * A lineage may only hold one unpublished version at a time — creating a
   * second draft while one is already sitting unfinished just buries the
   * first. Finds that sibling draft (if any) so Duplicate can point the
   * recruiter at it instead of minting another one. Excludes `assessment`
   * itself so duplicating a row that IS the draft isn't mistaken for a
   * conflicting sibling (that case is already blocked separately, since the
   * Duplicate button is disabled on a draft row).
   */
  const findPendingDraftVersion = (
    assessment: { id?: string; jd_id?: string },
    lineage?: AssessmentVersionRow[],
  ): AssessmentVersionRow | undefined => {
    if (!assessment.jd_id) return undefined;
    return jobVersionRows(assessment, lineage).find(
      v => String(v.status || '').toLowerCase() === 'draft' && v.id !== assessment.id,
    );
  };

  /* mapAssessmentFromApi (below) turns the backend's raw status into a
     display word for the rest of the page. AssessmentVersionRow.status is
     documented as "straight off assessmentService.list" — i.e. the RAW word —
     so reusing apiAssessments for the optimistic paint below has to translate
     back, or `assessmentStatusLabel` (which expects 'published'/'draft'/...)
     would read "Active" as an unrecognised status and render it as Draft. */
  const DISPLAY_TO_RAW_ASSESSMENT_STATUS: Record<string, string> = {
    Active: 'published', Completed: 'closed', Archived: 'archived', Draft: 'draft',
  };

  /**
   * Best-effort assessment rows for the version panel's FIRST paint, read
   * from the full assessment list (`apiAssessments`) this page already has in
   * memory — filtered to this job's known version ids, straight off
   * `jdLineage.lineages` if that lineage happens to already be cached (e.g.
   * from the "LATEST badge" prefetch), else just this row's own JD id.
   *
   * Complete and correct whenever the page has no status/search filter active
   * (the default "Total Jobs" view — see `getAssessmentStatusFilter`), and
   * merely a head start otherwise: `loadAssessmentLineage`'s own per-version
   * fetch still runs regardless and overwrites `assessmentLineages[jdId]` the
   * moment it resolves, so a filtered tab or an unknown lineage self-corrects
   * rather than getting stuck on a guess.
   */
  const getOptimisticAssessmentRows = (jdId: string): AssessmentVersionRow[] => {
    const knownVersionIds = new Set<string>([jdId, ...(jdLineage.lineages[jdId] || []).map(v => v.id)]);
    return apiAssessments
      .filter(a => a.jd_id && knownVersionIds.has(a.jd_id))
      .map(a => ({ ...a, status: DISPLAY_TO_RAW_ASSESSMENT_STATUS[a.status] || a.status })) as AssessmentVersionRow[];
  };

  const toggleAssessmentVersions = (assessment: AssessmentLineageRef) => {
    const opening = openVersionsFor !== assessment.id;
    setOpenVersionsFor(opening ? assessment.id : null);
    if (opening && assessment.jd_id) {
      /* First open of this job seeds the pick with the row's own assessment -
         the one the panel highlights as current. Reopening leaves an existing
         pick alone, which is what makes the choice survive a close. */
      const jdId = assessment.jd_id;
      setSelectedAssessmentVersionByJob((current) =>
        current[jdId] ? current : { ...current, [jdId]: assessment.id },
      );
      /* Both halves of the history: the JD's job versions, and the assessments
         authored against them. Each caches independently, so reopening - or
         opening a sibling row of the same JD - costs no second request. */
      void loadAssessmentLineage(assessment.jd_id);
      jdLineage.ensureLoaded(assessment.jd_id, assessment.jd_id);
    }
  };

  /**
   * This row's JOB version history — the rows the LATEST badge is decided
   * from. The panel's own fetch wins where it exists (card and open table then
   * read one identical list); the badge prefetch below covers every other row.
   * An empty cache entry is a failed fetch, not a one-version job, so it falls
   * through rather than being read as the history.
   */
  const getJobLineageRows = (assessment: { jd_id?: string; jd_short_id?: string }) => {
    const opened = assessment.jd_id ? jdLineage.lineages[assessment.jd_id] : undefined;
    if (opened?.length) return opened;
    const prefetched = jdLineage.filterLineages[assessment.jd_short_id || assessment.jd_id || ''];
    return prefetched?.length ? prefetched : undefined;
  };

  /**
   * The live job version of this row's lineage — the ONE number every "latest"
   * question on this page is answered from: the LATEST badge, which version of
   * a lineage the list collapses down to, and the row the Job Version History
   * table beneath it badges LATEST (it is handed this number, see
   * `latestJobVersion` on `AssessmentVersionHistoryPanel`). Card and table
   * naming different versions is only possible if they resolve it separately,
   * so they don't.
   *
   * SEQUENCE decides it, exactly as on the Job Openings page (`byLatestVersion`
   * / `latestVersionNumber`): the highest version number in the lineage is the
   * latest one. Not its status — a Draft v2 over a Published v1 is the latest
   * version, and the page reads that lineage as being re-drafted rather than
   * falling back to the published v1. Not `is_latest_version` either: that flag
   * names a row already counted below, so consulting it separately could only
   * ever LOWER the answer onto a superseded version.
   *
   * Every source of version numbers the page holds is reduced to their maximum,
   * so the badge tracks the data instead of one lookup that can miss:
   *
   *   1. the JD's own lineage — the authority, and the same rows the
   *      version-history table marks up, so card and table cannot disagree;
   *   2. the published JDs this page already loaded, matched by the lineage's
   *      human-readable Job ID (`job_id` / `jd_short_id`) rather than by row
   *      id — a republish mints a NEW JD row, so matching on `jd_id` finds
   *      nothing for exactly the older versions the badge has to rule out;
   *   3. the other assessments loaded from the same lineage, which name the
   *      job versions they were authored against;
   *   4. the lineage fetch behind an open version panel, which is that panel's
   *      other source of job versions — counting it here is what stops the
   *      panel from ever knowing a version this number does not.
   *
   * The row's own version is the floor, so a lineage nothing else knows about
   * still reads as the newest version known here rather than dropping to 1.
   *
   * This replaces a comparison against `currentVersion`, which is the JD's
   * REPUBLISH COUNTER and not its lineage version at all — two different
   * numberings — and the lookup that fed it (`jobs.find(j => j.id === jd_id)`)
   * missed on every non-current version, so the guard fell through to
   * `return true` and the card claimed LATEST whatever version it was on.
   */
  const getLatestJobVersion = (assessment: { jd_id?: string; jd_short_id?: string; jd_version?: number }) => {
    const own = assessment.jd_version ?? 1;

    let latest = latestVersionNumber(getJobLineageRows(assessment), own);

    for (const job of jobs) {
      const sameLineage = assessment.jd_short_id
        ? job.job_id === assessment.jd_short_id
        : job.id === assessment.jd_id;
      if (sameLineage) latest = Math.max(latest, job.versionNumber ?? 1);
    }

    for (const row of apiAssessments) {
      const sameLineage = assessment.jd_short_id
        ? row.jd_short_id === assessment.jd_short_id
        : row.jd_id === assessment.jd_id;
      if (sameLineage) latest = Math.max(latest, row.jd_version ?? 1);
    }

    for (const row of assessmentLineages[assessment.jd_id ?? ''] ?? []) {
      latest = Math.max(latest, row.jd_version ?? 1);
    }

    return latest;
  };

  /**
   * Fetch every listed job's lineage, so the LATEST badge is answered from the
   * JD itself rather than from what the assessments happen to reveal.
   *
   * The rows only name the job version they were authored against: a JD
   * republished to v3 whose newest assessment is still on v1 looks, from the
   * list alone, exactly like a JD that only ever had a v1. Nothing on the row
   * can tell those apart, so the badge is fetched rather than inferred.
   *
   * This is `ensureFilterLineages` — the same batch path the Job Openings list
   * uses to resolve its status pills. One lineage request per JOB (not per
   * assessment), cached in the hook, never refetched, and every write lands in
   * a promise callback, so a landing lineage re-renders the badge and nothing
   * else.
   */
  const { ensureFilterLineages: ensureJobLineages, ensureVersionCounts } = jdLineage;
  useEffect(() => {
    /* Keyed by the lineage, not the row: every version of a job resolves to
       the same history, so JD-080 is fetched once however many of its
       assessments are loaded. */
    const targets = new Map<string, string>();
    for (const row of apiAssessments) {
      if (!row?.jd_id) continue;
      const key = row.jd_short_id || row.jd_id;
      if (!targets.has(key)) targets.set(key, row.jd_id);
    }
    if (targets.size === 0) return;

    // Deferred by one tick, deliberately. This effect is declared earlier in
    // the component than the one that loads the four stat cards
    // (`loadAllData`, further down) and React fires mount effects in
    // declaration order — so on a tenant with dozens of jobs, this used to
    // dispatch a LINEAGE REQUEST PER JOB (real traffic: ~90 concurrent
    // `GET /jd/{id}/lineage` calls, one per distinct job behind this page's
    // assessments) before the three small, critical stats/quota/topics
    // requests had even been sent. The browser's own per-host connection cap
    // then queued those critical calls behind the lineage flood, which is
    // what actually made the stat cards "take too long to load" — the stats
    // endpoint itself answers in well under a second once it's allowed to
    // run. Nothing here needs to be first paint: the LATEST-version badges
    // these lineages feed are below the fold and unaffected by a ~0-tick
    // delay, so yielding once is enough to let whatever the mount phase
    // already queued (the stats call) claim a connection slot first.
    const timer = setTimeout(() => {
      ensureJobLineages([...targets].map(([key, jobId]) => ({ key, jobId })));
      /* ONE request for every job on the page, not one per job — the count the
         row prints comes from here rather than from whichever lineage happened
         to have landed. Same deferred tick, for the reason above. */
      ensureVersionCounts([...targets.values()]);
    }, 0);
    return () => clearTimeout(timer);
  }, [apiAssessments, ensureJobLineages]);

  /**
   * Whether this row can open a version history — every job entry can.
   *
   * The control used to appear only where the row itself already proved a
   * second version existed (job v2+, or a second assessment on the same JD).
   * With one row per Job ID the row no longer carries that proof: the other
   * versions are exactly what has been collapsed out of the list, so hiding
   * the button on a row showing "Job v1" would hide the only way to reach
   * them. Every job now gets it, in both views; a job that genuinely has one
   * version opens onto that one version, which is an answer rather than a
   * dead end.
   *
   * A row with no JD has no job history to open, and gets no button — it is
   * not a job entry.
   */
  const hasVersionHistory = (assessment: AssessmentLineageRef) => !!assessment.jd_id;
  // Assessment list search + filters. `assessmentSearch` is what the user types;
  // `assessmentSearchQuery` is the debounced value. Search matches the Job ID and
  // the Job Name only, so it runs in the browser over the full set the loader
  // already pulls (the API's own `search` matches other fields too), alongside
  // the filters — the list endpoint takes no filters beyond search.

  const [showAssessmentFilters, setShowAssessmentFilters] = useState(false);
  // True once the user confirms the More Filters panel with "Done" — mirrors
  // job-openings, so Clear appears only after filters are applied.
  // Search + filters in the shared hook. Search is SERVER-side here, so
  // `appliedQuery` is what the request is built from; the four filters are
  // applied in the browser (see the full-set fetch in loadAssessmentsPage).
  const assessmentListSearch = useListSearch({
    initialFilters: {
      /* Type = a round the assessment has: Technical round on / Coding round
         on (both on → both match). */
      type: 'all' as 'all' | 'Technical' | 'Coding',
      status: 'all',
      createdBy: 'all',
      createdFrom: '',
      createdTo: '',
      /* Count-column ranges (strings, '' = open), served by the backend. On
         Total Jobs they bound the JOB's totals, as that row shows them. */
      invitationsMin: '',
      invitationsMax: '',
      completedMin: '',
      completedMax: '',
      jobVersionsMin: '',
      jobVersionsMax: '',
    },
    /* A min/max pair reads as ONE filter, like the date range. */
    countFilters: (f, i) => (
      (f.type !== i.type ? 1 : 0) + (f.status !== i.status ? 1 : 0) + (f.createdBy !== i.createdBy ? 1 : 0)
      + (f.createdFrom || f.createdTo ? 1 : 0)
      + (f.invitationsMin || f.invitationsMax ? 1 : 0)
      + (f.completedMin || f.completedMax ? 1 : 0)
      + (f.jobVersionsMin || f.jobVersionsMax ? 1 : 0)
    ),
    debounceMs: 350,
    onChange: () => setAssessmentCurrentPage(1),
  });
  const assessmentSearch = assessmentListSearch.query;
  const assessmentSearchQuery = assessmentListSearch.appliedQuery;
  const {
    type: filterType,
    status: filterStatus,
    createdBy: filterCreatedBy,
    createdFrom: filterCreatedFrom,
    createdTo: filterCreatedTo,
    invitationsMin: filterInvitationsMin,
    invitationsMax: filterInvitationsMax,
    completedMin: filterCompletedMin,
    completedMax: filterCompletedMax,
    jobVersionsMin: filterJobVersionsMin,
    jobVersionsMax: filterJobVersionsMax,
  } = assessmentListSearch.filters;
  // AS units from the shared QuotaContext — the same fetch as the header and AI
  // Interview, kept live by the units-consumed event. (This page used to fetch
  // /usage/quota-status itself, start at a made-up 10, and invent a 10-unit
  // limit when the plan reported none.)
  const {
    availableUnits,
    totalUnits,
    isUnlimited,
    isActivePlan: isQuotaPlanActive,
    refresh: refreshQuota,
  } = useModuleQuota('AS');
  // Out of assessment units: a real limit, nothing left, plan active.
  const asUnitsExhausted =
    isQuotaPlanActive && !isUnlimited && totalUnits > 0 && availableUnits !== null && availableUnits <= 0;
  const [trackingCurrentPage, setTrackingCurrentPage] = useState(1);
  const [trackingTotalItems, setTrackingTotalItems] = useState(0);
  const [trackingTotalPages, setTrackingTotalPages] = useState(1);
  const [trackingFilters, setTrackingFilters] = useState<InviteFilterState>(EMPTY_INVITE_FILTERS);

  // Cross-assessment "Candidate Results" tab — aggregates every completed
  // attempt across all assessments by fanning out listResults() calls (no
  // global endpoint exists yet). Client-side paginated.
  /* Both cross-assessment tabs start from the last set this page loaded, so a
     return from a details page (or reopening the tab) shows rows at once; their
     loads below still run and replace them. */
  /* Candidates assessed, one per email, counted from the completed results
     when the stats endpoint does not send `total_unique_candidates`. */
  const [uniqueEmailsAssessed, setUniqueEmailsAssessed] = useState<number | undefined>(undefined);
  /* Candidate Results rows seen so far, by row key — the tab pages on the
     server, so ticked rows (and Select all) are kept here for Export /
     Download PDF Reports. */
  const [knownResultRows, setKnownResultRows] = useState<Record<string, CandidateResultRow>>({});
  const [completedCandidatesPage, setCompletedCandidatesPage] = useState(1);
  /* Candidate Results' own search and filters, in the shared hook every other
     tab on this page already uses. The tab had neither: it listed every
     completed attempt across every assessment with no way to narrow them, so
     the only tool for finding one candidate among hundreds was the browser's
     own Find. Both are client-side, because the rows are already merged here
     (see the fan-out in `loadAllCompletedCandidates`) — a server-side filter
     would have to be re-fanned out to be correct.

     Four controls, matching the Total Jobs panel's shape: the widest cut of
     the list first, then the outcome, then the date range. */
  const [showCompletedCandidateFilters, setShowCompletedCandidateFilters] = useState(false);
  const completedCandidatesSearch = useListSearch({
    initialFilters: {
      /* '' rather than 'all' — SearchableSelect's contract for "nothing
         picked", same as the Position filter on Total Jobs. */
      job: '',
      outcome: 'all' as 'all' | 'pass' | 'fail',
      completedFrom: '',
      completedTo: '',
      /* Column filters served by the backend: score ranges (strings, '' =
         open), the invite source and the version numbers. */
      techMin: '',
      techMax: '',
      codingMin: '',
      codingMax: '',
      inviteSource: '',
      jobVersion: '',
      assessmentVersion: '',
    },
    /* A min/max pair reads as ONE filter, like the date range. */
    countFilters: (f, i) => (
      (f.job !== i.job ? 1 : 0) + (f.outcome !== i.outcome ? 1 : 0)
      + (f.completedFrom || f.completedTo ? 1 : 0)
      + (f.techMin || f.techMax ? 1 : 0) + (f.codingMin || f.codingMax ? 1 : 0)
      + (f.inviteSource ? 1 : 0) + (f.jobVersion ? 1 : 0) + (f.assessmentVersion ? 1 : 0)
    ),
    debounceMs: 350,
    onChange: () => setCompletedCandidatesPage(1),
  });

  /* Candidate Results' page size, on Total Jobs' pagination — the same
     ListPagination and the same starting size (see assessmentItemsPerPage). */
  const [completedCandidatesPageSize, setCompletedCandidatesPageSize] = useState(10);
  /* ONE List / Card choice for every list tab (Total Jobs, All / Active /
     Draft / Archived, Candidate Results, Invitation Status) — display only,
     the same rows, page, search and filters feed both. Switching on one tab
     switches them all, as on the AI Interviews page. Phones start on cards
     (tables only scroll sideways there); the restore below wins elsewhere. */
  const [listDisplayMode, setListDisplayMode] = useState<ListDisplayMode>('list');
  /* Candidate Results' ticked rows, keyed by assessment + invitation (rows span
     assessments). Ticks from the table and from the cards feed the same set;
     the toolbar's Actions (N) menu acts on it. */
  const [selectedResultKeys, setSelectedResultKeys] = useState<Set<string>>(() => new Set());
  const [showResultsExportModal, setShowResultsExportModal] = useState(false);
  const [resultsExportFormat, setResultsExportFormat] = useState<'csv' | 'xls'>('csv');
  const [downloadingResultPdfs, setDownloadingResultPdfs] = useState(false);
  useEffect(() => {
    if (isPhoneWidth()) setListDisplayMode('grid');
  }, []);

  /* Cross-assessment "Invitation Status" tab — the Track Invites popup's view
     widened to the whole page: every invitation of every assessment, not one
     assessment at a time. Same fan-out shape as Candidate Results above (no
     global invitations endpoint exists either), and the same stat row, filter
     bar and status badges the popup uses, so the two cannot read differently.
     Filtering and paging are client-side because the rows are already merged
     here — a per-request filter would have to be re-fanned out to be correct. */
  const [inviteStatusRows, setInviteStatusRows] = useState<any[]>(() => readListSnapshot<any[]>('assessments-invite-status:rows') ?? []);
  const inviteStatusRowsRef = useRef(inviteStatusRows);
  inviteStatusRowsRef.current = inviteStatusRows;
  const [isLoadingInviteStatus, setIsLoadingInviteStatus] = useState(false);
  /* False until the first read settles (rows from a snapshot count), so the
     tab opens on its skeleton rather than a one-frame "No Invitations Sent Yet". */
  const [inviteStatusSettled, setInviteStatusSettled] = useState(() => inviteStatusRows.length > 0);
  const [inviteStatusError, setInviteStatusError] = useState<string | null>(null);
  const [inviteStatusPage, setInviteStatusPage] = useState(1);
  const [inviteStatusFilters, setInviteStatusFilters] = useState<InviteFilterState>(EMPTY_INVITE_FILTERS);
  /* Whether this tab's More Filters panel is open. The FILTER VALUES stay in
     `inviteStatusFilters` above and are read by exactly the same code as
     before — what changed is only which controls write them: the toolbar's
     search box and the panel's status/date fields, in place of the
     `InviteFilterBar` row that used to sit inside the card. Same four fields,
     same `EMPTY_INVITE_FILTERS` reset; the panel's fields now commit on the
     popup's Apply (`inviteStatusDraft` below). */
  const [showInviteStatusFilters, setShowInviteStatusFilters] = useState(false);
  /* The More Filters popup's working copy — copied in on open, written back to
     `inviteStatusFilters` on Apply. */
  const [inviteStatusDraft, setInviteStatusDraft] = useState<InviteFilterState>(EMPTY_INVITE_FILTERS);

  /* Rows per page — the pagination bar's Per Page select. */
  const [inviteStatusPageSize, setInviteStatusPageSize] = useState(10);

  /* Row selection on the Invitation Status tab, and the export it feeds.
     Selection is by invitation id and survives paging, because the export acts
     on the whole selection rather than the page in front of you. It is dropped
     on a reload, where those ids may no longer exist. */
  const [selectedInviteIds, setSelectedInviteIds] = useState<Set<string>>(new Set());

  /* Server-paged mode (GET /assessments/all-invitations?view=status). Non-null
     stats = the server answered: `inviteStatusRows` then holds ONE page, the
     chips read these counts (whole set), and `inviteServerTotal` is the
     filtered total. Null = the browser still holds every row (an older
     backend, or before the first answer), and everything below works as it
     always did. */
  const [inviteServerStats, setInviteServerStats] = useState<InvitationStatusStats | null>(null);
  const [inviteServerTotal, setInviteServerTotal] = useState(0);
  /* Set once an answer came back without stats: this backend has no server
     mode, so the tab stays on the full read for the session. */
  const inviteServerUnsupportedRef = useRef(false);
  /* Every server row seen, by id, so ticks survive paging and bulk Resend /
     Revoke / Export act on rows from other pages. */
  const [knownInviteRows, setKnownInviteRows] = useState<Record<string, any>>({});
  /* How many rows "Select all" ticked (null = it has not run for these
     filters), so the header box reads as all-selected only then. */
  const [inviteMatchingSelectable, setInviteMatchingSelectable] = useState<number | null>(null);
  const [selectingAllInvites, setSelectingAllInvites] = useState(false);
  /* The search the server is asked for — the box's value, 300 ms after the
     last keystroke. */
  const [inviteAppliedSearch, setInviteAppliedSearch] = useState('');
  const lastInviteFilterKeyRef = useRef<string | null>(null);
  const lastInvitePageKeyRef = useRef<string | null>(null);
  const [showInviteExportModal, setShowInviteExportModal] = useState(false);
  const [inviteExportFormat, setInviteExportFormat] = useState<'csv' | 'xls'>('csv');

  /* Every export on this page is behind `assessments:export`, read as the RBAC
     code itself. It used to read the legacy `canExport` flag, which
     `internal_db:export` also sets — so an Internal DB exporter could export
     assessments with this permission switched off. Without it, Export controls
     stay listed but greyed with this reason (grey out + tooltip, never hide). */
  const canExportAssessments = isTenantAdmin || hasPermissionCode('assessments:export');
  const EXPORT_DENIED_REASON = 'You do not have permission to export assessments';

  /* Which summary card reads as the active one: the one whose tab and in-page
     list are currently showing. */
  const isOverviewCardActive = (tab: typeof activeTab) => pageView === 'list' && activeTab === tab;

  /* `scroll`: the stat cards jump down to the list; the tab pills, which sit
     right above it, switch the table in place and leave the page where it is. */
  const openAssessmentsList = (tab: AssessmentPageTab = 'all', scroll = true) => {
    try {
      window.sessionStorage.removeItem('listScroll:assessments');
    } catch {
    }
    setActiveTab(tab);
    setAssessmentCurrentPage(1);
    setCompletedCandidatesPage(1);
    setPageView('list');
    holdListHeight(!scroll);
    if (scroll) setListScrollRequest((request) => request + 1);
  };

  /** Open a job's Results from the Total Jobs list, noting the list page so
   *  coming back lands on it again — see `RESULTS_RETURN_PAGE_KEY` below. */
  const openJobResults = (href: string) => {
    try {
      window.sessionStorage.setItem(RESULTS_RETURN_PAGE_KEY, String(assessmentCurrentPage));
    } catch {
    }
    router.push(href);
  };


  const [proctoringSettings, setProctoringSettings] = useState<ProctoringSettings | null>(null);
  const [isLoadingProctoring, setIsLoadingProctoring] = useState(false);
  // Tracks which individual setting key(s) are currently being saved, so only
  // the toggle/input the user actually touched shows a disabled/busy state
  // instead of every control in the section.
  const [savingProctoringKeys, setSavingProctoringKeys] = useState<Set<string>>(new Set());
  const [proctoringError, setProctoringError] = useState<string | null>(null);
  const [proctoringEvents, setProctoringEvents] = useState<ProctoringEvent[]>([]);
  const [proctoringEventsTotal, setProctoringEventsTotal] = useState(0);
  const [isLoadingProctoringEvents, setIsLoadingProctoringEvents] = useState(false);
  const [flaggedCount, setFlaggedCount] = useState(0);

  interface TopicSettings {
    hr_enabled: boolean;
    hr_scoring_type: 'informational' | 'scored';
    technical_enabled: boolean;
    technical_scoring_type: 'informational' | 'scored';
    coding_enabled: boolean;
    coding_scoring_type: 'informational' | 'scored';
  }
  const [topicSettings, setTopicSettings] = useState<TopicSettings>({
    hr_enabled: true,
    hr_scoring_type: 'informational',
    technical_enabled: true,
    technical_scoring_type: 'scored',
    coding_enabled: true,
    coding_scoring_type: 'scored',
  });
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  // Tracks which individual topic key(s) are currently being saved, so only
  // the toggle the user actually touched shows a disabled/busy state instead
  // of every toggle in the section.
  const [savingTopicsKeys, setSavingTopicsKeys] = useState<Set<string>>(new Set());
  const [topicsError, setTopicsError] = useState<string | null>(null);

  const [stats, setStats] = useState(() => {
    const defaults = {
    total_assessments: 0,
    total_jobs_with_assessments: 0,
    total_ever_created: 0,
    total_deleted: 0,
    active_assessments: 0,
    draft_assessments: 0,
    archived_assessments: 0,
    /* The two shapes of "how many candidates have been assessed" the stats
       endpoint can answer with. `total_candidates_tested` is declared required
       on AssessmentStatsResponse and is what /assessments/stats actually
       sends; `total_candidates_completed` is the dashboard view's
       completion-only breakdown and is optional, so it arrives as undefined
       here. Both are kept and read in that order of preference below
       (`candidatesAssessed`), which is why the Total Assessed card is not
       stuck on 0 the way reading the optional field alone left it. */
    total_candidates_tested: 0,
    /* People behind those attempts — one per candidate email — when the
       stats endpoint sends it (`total_unique_candidates`). */
    total_unique_candidates: undefined as number | undefined,
    total_invitations: 0,
    total_candidates_completed: 0,
    average_pass_rate: null as number | null,
    average_score: null as number | null,
    units_consumed: 0,
    };
    // The last stats this page loaded, so a return visit shows real numbers at once.
    return { ...defaults, ...(readListSnapshot<Partial<typeof defaults>>('assessments:stats') ?? {}) };
  });
  /* Starts true when nothing is remembered: the mount effect (`loadAllData`) is
     what fills `stats`, and until it has run the five cards would otherwise
     print their 0 defaults for a frame. Remembered stats skip that placeholder
     and the load refreshes them quietly. Its `finally` always clears this, on
     every path. */
  const [isLoadingStats, setIsLoadingStats] = useState(() => readListSnapshot('assessments:stats') === null);

  // Persist scroll position + view state so returning from a detail/results
  // page lands the user exactly where they left off. Re-detect the scroll
  // container when the two-step view flips (cards overview vs. full list —
  // its height changes drastically).
  const rootRef = useScrollRestoration('assessments', !isLoading, [pageView]);
  /**
   * The JOB whose card the recruiter is to be put back in front of, set by the
   * restore below and consumed once by the effect further down.
   *
   * A ref, not state: it is a one-shot instruction for this mount, and nothing
   * renders from it. Null the rest of the time, which is also how the effect
   * knows a fresh visit from a return — a fresh visit scrolls nowhere.
   */
  const restoreScrollTargetRef = useRef<string | null>(null);
  /**
   * Coming back from a job's Results page onto the Total Jobs page it was
   * opened from. The Results buttons (`openJobResults`) store the page number
   * under `RESULTS_RETURN_PAGE_KEY`; the restore below reads it once and puts
   * that page back.
   *
   * The "back to page 1" reset on `pageResetKey` further down waits for
   * `listStateRestored` (`useResetPageOnChange`), so putting the saved tab and
   * rows-per-page back does not throw the returned page away.
   */
  const pageResetKey = `${activeTab}|${preSelectedJdId ?? ''}|${assessmentItemsPerPage}`;
  /* True from the render carrying the restored state — the server-paged lists
     wait for it so landing fetches once, with the restored tab / filters. */
  const listStateRestored = useListStatePersistence(
    'assessments',
    {
      activeTab,
      settingsSubTab,
      assessmentCurrentPage,
      assessmentItemsPerPage,
      assessmentSearch,
      filterType,
      filterStatus,
      filterCreatedBy,
      filterCreatedFrom,
      filterCreatedTo,
      filterInvitationsMin,
      filterInvitationsMax,
      filterCompletedMin,
      filterCompletedMax,
      filterJobVersionsMin,
      filterJobVersionsMax,
      // The cards<->list drill-in. Everything else here was already restored,
      // but pageView reset to 'cards' on every remount, so returning from a
      // detail/results page hid the whole list behind the stat tiles.
      pageView,
      /* Which row has its Job Version History open. Restored for the same
         reason as pageView: creating an assessment from a job-version row
         leaves the page and comes back, and the point of returning is to see
         that row now carrying the assessment - which a collapsed panel hides. */
      openVersionsFor,
      /* And how far INTO that panel the recruiter had read: which job versions
         they had expanded, and which assessment version they were on. Opening
         an assessment version leaves this page, so without these three saved
         together Back reopened the job row onto a collapsed table — the
         recruiter's Job → V2 → Assessment V3 position gone, to be walked down
         again. Keyed per job, so several jobs keep their own place. */
      expandedJobVersionsByJob,
      selectedAssessmentVersionByJob,
      listDisplayMode,
      /* The pill row's Sort by, and the two cross-assessment tabs' own
         search, filters, page and page size — so Back from a candidate's
         Result Details lands on the same narrowed page of the tab it left. */
      listSortBy,
      completedCandidatesQuery: completedCandidatesSearch.query,
      completedCandidatesFilters: completedCandidatesSearch.filters,
      completedCandidatesPage,
      completedCandidatesPageSize,
      inviteStatusFilters,
      inviteStatusPage,
      inviteStatusPageSize,
    },
    (s) => {
      /* An arrival that NAMED its tab (`initialListTab`, from `?tab=`) selects
         that tab. When it is the tab the recruiter was last on (Result
         Details' crumb / Back go to `?tab=completed-candidates` /
         `?tab=invitation-status`), it is a return, and everything is kept —
         search, filters, sort, page, view. Any other named tab is a fresh
         arrival there, and only display preference restores (rows per page,
         the settings sub-tab, List / Card). */
      const restoreView = !initialListTab || s.activeTab === initialListTab;
      if (restoreView) {
        if (s.pageView === 'list') setPageView(s.pageView);
        // Consent Logs and Activity Logs both live inside Settings now.
        if ((s.activeTab as string) === 'consent' || (s.activeTab as string) === 'audit') setActiveTab('settings');
        else if (typeof s.activeTab === 'string') setActiveTab(s.activeTab as typeof activeTab);
        if (typeof s.openVersionsFor === 'string') {
          setOpenVersionsFor(s.openVersionsFor);
          /* Restoring the open card is only half of putting the recruiter
             back: the card may be anywhere down a long list. Note it here,
             where we know this mount is a RETURN rather than a fresh visit,
             and let the effect below scroll to it once it has actually
             rendered and expanded. */
          restoreScrollTargetRef.current = s.openVersionsFor;
        }
        /* The reading position inside that panel, restored with it. Both are
           read defensively down to their element types: a snapshot is
           whatever was in sessionStorage, and a malformed one must not put a
           string into a set of version numbers the panel compares with
           `has`. */
        if (s.expandedJobVersionsByJob && typeof s.expandedJobVersionsByJob === 'object') {
          const restored: Record<string, number[]> = {};
          for (const [jdId, versions] of Object.entries(s.expandedJobVersionsByJob)) {
            if (Array.isArray(versions)) {
              restored[jdId] = versions.filter((version): version is number => typeof version === 'number');
            }
          }
          setExpandedJobVersionsByJob(restored);
        }
        if (s.selectedAssessmentVersionByJob && typeof s.selectedAssessmentVersionByJob === 'object') {
          const restored: Record<string, string> = {};
          for (const [jdId, assessmentId] of Object.entries(s.selectedAssessmentVersionByJob)) {
            if (typeof assessmentId === 'string') restored[jdId] = assessmentId;
          }
          setSelectedAssessmentVersionByJob(restored);
        }
        if (typeof s.assessmentSearch === 'string') assessmentListSearch.setQuery(s.assessmentSearch);
        assessmentListSearch.setFilters({
          type:
            s.filterType === 'Technical' || s.filterType === 'Coding'
              ? s.filterType
              : 'all',
          status: TOTAL_JOBS_STATUS_OPTIONS.some((o) => o.value === s.filterStatus) ? String(s.filterStatus) : 'all',
          /* '__system__' = a state saved before the sentinel became 'system'. */
          createdBy: typeof s.filterCreatedBy === 'string'
            ? (s.filterCreatedBy === '__system__' ? SYSTEM_CREATOR : s.filterCreatedBy) : 'all',
          createdFrom: typeof s.filterCreatedFrom === 'string' ? s.filterCreatedFrom : '',
          createdTo: typeof s.filterCreatedTo === 'string' ? s.filterCreatedTo : '',
          invitationsMin: typeof s.filterInvitationsMin === 'string' ? s.filterInvitationsMin : '',
          invitationsMax: typeof s.filterInvitationsMax === 'string' ? s.filterInvitationsMax : '',
          completedMin: typeof s.filterCompletedMin === 'string' ? s.filterCompletedMin : '',
          completedMax: typeof s.filterCompletedMax === 'string' ? s.filterCompletedMax : '',
          jobVersionsMin: typeof s.filterJobVersionsMin === 'string' ? s.filterJobVersionsMin : '',
          jobVersionsMax: typeof s.filterJobVersionsMax === 'string' ? s.filterJobVersionsMax : '',
        });
        /* After the search and filters: restoring them fires their "back to
           page 1" `onChange`, and the page update queued last is the one kept. */
        if (typeof s.assessmentCurrentPage === 'number') setAssessmentCurrentPage(s.assessmentCurrentPage);
        if (s.listSortBy === 'newest' || s.listSortBy === 'oldest' || s.listSortBy === 'active' || s.listSortBy === 'draft') {
          setListSortBy(s.listSortBy);
        }
        /* Candidate Results: search and filters first (their `onChange` sends
           the page back to 1), then the page. */
        if (typeof s.completedCandidatesQuery === 'string') completedCandidatesSearch.setQuery(s.completedCandidatesQuery);
        const cf = s.completedCandidatesFilters;
        if (cf && typeof cf === 'object') {
          completedCandidatesSearch.setFilters({
            job: typeof cf.job === 'string' ? cf.job : '',
            outcome: cf.outcome === 'pass' || cf.outcome === 'fail' ? cf.outcome : 'all',
            completedFrom: typeof cf.completedFrom === 'string' ? cf.completedFrom : '',
            completedTo: typeof cf.completedTo === 'string' ? cf.completedTo : '',
            techMin: typeof cf.techMin === 'string' ? cf.techMin : '',
            techMax: typeof cf.techMax === 'string' ? cf.techMax : '',
            codingMin: typeof cf.codingMin === 'string' ? cf.codingMin : '',
            codingMax: typeof cf.codingMax === 'string' ? cf.codingMax : '',
            inviteSource: cf.inviteSource === 'email' || cf.inviteSource === 'resume' ? cf.inviteSource : '',
            jobVersion: typeof cf.jobVersion === 'string' ? cf.jobVersion : '',
            assessmentVersion: typeof cf.assessmentVersion === 'string' ? cf.assessmentVersion : '',
          });
        }
        if (typeof s.completedCandidatesPageSize === 'number' && s.completedCandidatesPageSize > 0) {
          setCompletedCandidatesPageSize(s.completedCandidatesPageSize);
        }
        if (typeof s.completedCandidatesPage === 'number' && s.completedCandidatesPage >= 1) {
          setCompletedCandidatesPage(s.completedCandidatesPage);
        }
        /* Invitation Status: the applied search is set with the box, not 300 ms
           later, so the tab's first read already asks for the restored set. */
        if (s.inviteStatusFilters && typeof s.inviteStatusFilters === 'object') {
          const restoredInviteFilters = { ...EMPTY_INVITE_FILTERS, ...s.inviteStatusFilters };
          setInviteStatusFilters(restoredInviteFilters);
          if (typeof restoredInviteFilters.search === 'string') setInviteAppliedSearch(restoredInviteFilters.search);
        }
        if (typeof s.inviteStatusPageSize === 'number' && s.inviteStatusPageSize > 0) setInviteStatusPageSize(s.inviteStatusPageSize);
        if (typeof s.inviteStatusPage === 'number' && s.inviteStatusPage >= 1) setInviteStatusPage(s.inviteStatusPage);
      }
      if (restoreView && (s.activeTab as string) === 'consent') {
        setSettingsSubTab('consent');
      } else if (restoreView && (s.activeTab as string) === 'audit') {
        // Activity Logs is a Settings sub-tab again (it was its own page tab).
        setSettingsSubTab('activity');
      } else if (
        s.settingsSubTab === 'proctoring' || s.settingsSubTab === 'topics'
        || s.settingsSubTab === 'consent' || s.settingsSubTab === 'activity'
      ) {
        setSettingsSubTab(s.settingsSubTab);
      }
      if (typeof s.assessmentItemsPerPage === 'number') setAssessmentItemsPerPage(s.assessmentItemsPerPage);
      // Display preference, like rows per page — restored even on a tab-named arrival.
      if ((s.listDisplayMode === 'list' || s.listDisplayMode === 'grid') && !isPhoneWidth()) setListDisplayMode(s.listDisplayMode);

      /* Back from Results: the page the recruiter opened it from. Set LAST —
         restoring the search and filters above fires their "back to page 1"
         `onChange`, and whichever page update is queued last is the one kept. */
      let resultsReturnPage: number | null = null;
      try {
        const raw = window.sessionStorage.getItem(RESULTS_RETURN_PAGE_KEY);
        window.sessionStorage.removeItem(RESULTS_RETURN_PAGE_KEY);
        const page = Number(raw);
        if (raw && Number.isInteger(page) && page >= 1) resultsReturnPage = page;
      } catch {
      }
      if (resultsReturnPage !== null && restoreView) {
        setAssessmentCurrentPage(resultsReturnPage);
      }
    },
  );

  /* The other half of that override: the saved SCROLL offset, which
     `useScrollRestoration` above would otherwise apply and drop the recruiter
     into the middle of the list they were just sent to the top of. Cleared on
     mount, before that hook's restore effect can run (it waits on `!isLoading`
     — this does not), and only for a tab-named arrival to a tab other than
     the one last left, so returning from a detail page (including Result
     Details' `?tab=` crumb / Back) still lands where it left off. Same key,
     same reason, as `openAssessmentsList`. */
  useEffect(() => {
    if (!initialListTab) return;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('listState:assessments') || 'null');
      if (saved?.activeTab === initialListTab) return;
      window.sessionStorage.removeItem('listScroll:assessments');
    } catch {
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A version history that is open because it was RESTORED (the recruiter left
     to create an assessment for one of its job versions and came back) has no
     click behind it to have loaded its lineage, and the caches are per-mount.
     This fills them once the assessments themselves have landed - which is also
     what makes an assessment created while away appear on the row. Both loaders
     no-op on a cache hit, so this is safe to re-run. */
  useEffect(() => {
    if (!openVersionsFor || apiAssessments.length === 0) return;
    const row = apiAssessments.find((a) => a.id === openVersionsFor);
    if (!row?.jd_id) return;
    /* Both loaders flip a loading flag before their first await, which is a
       setState during this effect - the thing the rule guards against. Here it
       is the point: this effect exists to kick off a fetch for a row that was
       restored rather than clicked, and the flag is what renders its spinner. */
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAssessmentLineage(row.jd_id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    jdLineage.ensureLoaded(row.jd_id, row.jd_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openVersionsFor, apiAssessments]);

  /**
   * Put the recruiter back in front of the card they left from.
   *
   * The snapshot already restores WHICH job row is open, which job versions
   * are expanded inside it and which assessment version was being read - but
   * that card can be the ninth of ten on the page, so the restored state was
   * landing off-screen and the recruiter had to go looking for it. This is the
   * other half: once the card is really on screen, scroll to it.
   *
   * AFTER the restore, never racing it. The panel's rows arrive from two
   * fetches (`loadAssessmentLineage` and the JD lineage), so the element to
   * scroll to does not exist on the first paint - and a scroll aimed at a card
   * that is still a spinner lands on the wrong offset and stays there. So this
   * polls for the target and scrolls only when it finds one, which is also
   * what makes it safe: no target, no scroll, and the page behaves exactly as
   * it did before.
   *
   * Three targets, finest first, because "where I was" gets more specific the
   * further in the reader had got:
   *   1. the picked ASSESSMENT version's row,
   *   2. the expanded JOB VERSION's row,
   *   3. the job card itself.
   * Each is found through a marker the panel sets from the same value it
   * renders the highlight from, so the row scrolled to is the row that looks
   * selected. The lookup is scoped INSIDE the card, so a job's markers can
   * never be answered by another job's rows.
   *
   * Starts after `useScrollRestoration`'s own saved-offset restore has had its
   * last go (300ms), rather than fighting it: that restore usually lands close
   * already, so this refines the position instead of replacing it - and if the
   * target never appears, the offset it left in place is still the right
   * fallback.
   */
  useEffect(() => {
    if (!restoreScrollTargetRef.current || pageView !== 'list' || isLoading) return;
    const jobId = restoreScrollTargetRef.current;

    /* Long enough for the panel's two fetches on a cold cache, short enough
       that a job whose lineage never loads is not still lurching under a
       recruiter who has started reading something else. */
    const DEADLINE_MS = 3000;
    const RETRY_MS = 120;
    const startedAt = Date.now();
    let timer = 0;

    /* `center` for a row, which is small enough to sit in the middle of the
       viewport with its neighbours around it for context; `start` for the job
       card, which is taller than the viewport once its panel is open and would
       be centred by its middle, pushing its heading off the top. */
    const scrollTo = (element: Element, block: ScrollLogicalPosition) => {
      element.scrollIntoView({ behavior: 'smooth', block });
      /* One shot per mount. Cleared before the scroll settles on purpose: the
         recruiter may scroll away mid-animation, and a second attempt would
         drag them back. */
      restoreScrollTargetRef.current = null;
    };

    const attempt = () => {
      /* `CSS.escape` because the id goes into a selector; ids here are UUIDs,
         but a selector built from data is a selector that has to be escaped. */
      const card = document.querySelector(
        `[data-tf-job-row="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(jobId) : jobId}"]`,
      );
      /* The version panel draws its rows twice — the table from md, phone
         cards below it — and only one copy is displayed, so take the first
         match that is actually rendered (a display:none one has no
         offsetParent and would scroll nowhere). */
      const firstShown = (selector: string) =>
        Array.from(card?.querySelectorAll(selector) ?? []).find((el) => (el as HTMLElement).offsetParent !== null);
      const precise =
        firstShown('[data-tf-assessment-selected="true"]')
        ?? firstShown('[data-tf-job-version-open="true"]');
      if (precise) {
        scrollTo(precise, 'center');
        return;
      }
      /* Nothing finer to wait for. A recruiter who opened the job's panel but
         never expanded a version inside it has the CARD as their position, so
         waiting out the deadline for a row that is never coming would just
         leave them looking at the wrong part of the list for three seconds. */
      const jdId = card?.getAttribute('data-tf-job-jd');
      const awaitsExpandedVersion = !!jdId && (expandedJobVersionsByJob[jdId]?.length ?? 0) > 0;
      if (card && !awaitsExpandedVersion) {
        scrollTo(card, 'start');
        return;
      }
      if (Date.now() - startedAt >= DEADLINE_MS) {
        /* Out of time. The card alone is still better than leaving the
           recruiter wherever the saved offset put them; nothing at all, and we
           simply stop. */
        if (card) scrollTo(card, 'start');
        else restoreScrollTargetRef.current = null;
        return;
      }
      timer = window.setTimeout(attempt, RETRY_MS);
    };

    timer = window.setTimeout(attempt, 350);
    return () => window.clearTimeout(timer);
    /* `openVersionsFor` and `activeTab` are listed although the body does not
       read them: they are what a restore CHANGES, so re-running on them is how
       a snapshot that lands after this effect's first pass gets one. The ref
       guard at the top makes every re-run after the scroll free. Deliberately
       NOT listed: anything that changes as the panel's fetches land, which
       would restart the wait each time the thing being waited for got closer. */
  }, [pageView, isLoading, openVersionsFor, activeTab, expandedJobVersionsByJob]);

  useEffect(() => {
    if (listScrollRequest === 0 || pageView !== 'list') return;

    let nestedFrame = 0;
    const frame = window.requestAnimationFrame(() => {
      nestedFrame = window.requestAnimationFrame(() => {
        listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    return () => {
      window.cancelAnimationFrame(frame);
      if (nestedFrame) window.cancelAnimationFrame(nestedFrame);
    };
  }, [listScrollRequest, pageView]);

  const getAssessmentStatusFilter = (tab: typeof activeTab) => {
    if (tab === 'active') return 'published';
    if (tab === 'draft') return 'draft';
    if (tab === 'completed') return 'closed';
    if (tab === 'archived') return 'archived';
    return undefined;
  };

  const mapAssessmentFromApi = (a: any, index: number) => {
    const rawStatus = (a.status || 'draft').toLowerCase();
    const shortId = a.short_id || `AS-${String(a.sequence_number || index + 1).padStart(3, '0')}`;
    return {
      id: a.id,
      short_id: shortId,
      sequence_number: a.sequence_number,
      title: a.title,
      description: a.description,
      type: assessmentRoundsLabel(a),
      duration: `${a.duration_minutes} min`,
      duration_minutes: a.duration_minutes,
      questions: (a.hr_enabled ? 10 : 0) + (a.technical_enabled ? 10 : 0) + (a.coding_enabled ? 5 : 0),
      candidates: a.invitations_count || 0,
      invitations_count: a.invitations_count || 0,
      completed_count: a.completed_count || 0,
      passed_count: a.passed_count || 0,
      average_score: a.average_score,
      pass_rate: a.pass_rate,
      status: rawStatus === 'published' ? 'Active' : rawStatus === 'closed' ? 'Completed' : rawStatus === 'archived' ? 'Archived' : 'Draft',
      passRate: a.completed_count > 0 ? `${Math.round((a.passed_count / a.completed_count) * 100)}%` : 'N/A',
      // created_at is the app's IST wall clock, so its date part is the IST day.
      created: a.created_at?.split('T')[0] || istDayKey(),
      created_at: a.created_at,
      updated_at: a.updated_at,
      /* When the assessment was published (AssessmentResponse.published_at) —
         what the Total Jobs list orders its jobs by, see `orderTotalJobs`. */
      published_at: a.published_at,
      created_by: a.created_by,
      created_by_name: a.created_by_name || 'System',
      version: a.version || 1,
      // The backend's own clone verdicts, carried through unchanged.
      //
      // They no longer GATE the Duplicate action: each encodes a rule this
      // flow has replaced — `clone_button_disabled` folds in "only version 1
      // can be cloned", and `clone_cap_reached` counts to a cap of 3, where
      // MAX_ASSESSMENT_VERSIONS is 5. The gate is computed in the menu, from
      // the lineage this page has loaded (see `isVersionCapReached`). These
      // stay mapped so nothing else that reads them breaks, and so a backend
      // that later reports the new rules is one line from being trusted again.
      can_clone: a.can_clone !== undefined ? a.can_clone : true,
      clone_button_disabled: a.clone_button_disabled === true,
      clone_cap_reached: a.clone_cap_reached === true,
      jd_assessment_count: a.jd_assessment_count,
      // Once invites are revoked the assessment is sealed: Share + Revoke
      // both get disabled. The recruiter clones a new version if they
      // want to start a fresh invite round. We OR the backend flag with
      // the session-local ref so the seal sticks on backends that don't
      // yet return has_revoked_invites — and survives reloadAssessments
      // because the ref is mutated synchronously (state would be stale).
      has_revoked_invites: a.has_revoked_invites === true || locallyRevokedIdsRef.current.has(a.id),
      jd_id: a.jd_id,
      jd_short_id: a.jd_short_id,
      jd_version: a.jd_version,
      /* Carried flat as well as inside `job`. ShareAssessmentModal declares
         `jd_title` on its own prop type and prints it beside the JD id, but
         nothing ever set it - the mapper folded the title into `job.title`
         only - so that line has always rendered empty. */
      jd_title: a.jd_title,
      job: { title: a.jd_title || 'General Assessment', department: 'Engineering', version: a.jd_version },
      hr_enabled: a.hr_enabled,
      hr_percentage: a.hr_percentage,
      hr_topics: a.hr_topics,
      technical_enabled: a.technical_enabled,
      technical_percentage: a.technical_percentage,
      technical_topics: a.technical_topics,
      coding_enabled: a.coding_enabled,
      coding_percentage: a.coding_percentage,
      coding_topics: a.coding_topics,
      coding_languages: a.coding_languages,
      proctoring_enabled: a.proctoring_enabled,
      average_time_seconds: a.average_time_seconds,
      hr_score: a.hr_score,
      technical_score: a.technical_score,
      coding_score: a.coding_score,
    };
  };

  /* Completed, Auto Completed and Terminated invites open the Result Details
     page. Auto Completed is a completed invite whose attempt was auto-submitted
     on session timeout (termination_code TENANT_SESSION_TIMEOUT), so the same
     completed_at/attempt_id check covers both. Terminated rows carry no scores,
     but they do carry the recording and the Integrity Check evidence, which is
     exactly what a recruiter opens a terminated candidate to see (2026-09-30).
     Every other status — In Progress, System Check, Expired, Invited, ... —
     stays on the tracking popup: there is no attempt to show. */

  const opensTrackedDetails = (invitation: any): boolean =>
    opensTrackedInviteDetails(invitation);

  const openTrackedInviteResult = (invitation: any) => {
    if (!selectedAssessmentForTracking) return;
    if (!opensTrackedDetails(invitation)) return;
    /* The invite's OWN assessment where the row carries one - in job scope the
       table holds invites from several, and the representative's id would open
       the wrong assessment's result. */
    const resultAssessmentId = invitation._assessment_id || selectedAssessmentForTracking.id;
    const base = `/recruitment/assessments/${resultAssessmentId}/results/details`;
    const cid = invitation.candidate_display_id ? `&cid=${encodeURIComponent(invitation.candidate_display_id)}` : '';
    const name = invitation.candidate_name ? `&candidate_name=${encodeURIComponent(invitation.candidate_name)}` : '';
    // Coming back to this page reopens the tracker on the same assessment / job.
    try {
      sessionStorage.setItem(TRACK_INVITES_REOPEN_KEY, JSON.stringify({ assessment: selectedAssessmentForTracking, job: !!trackingJob }));
    } catch { /* ignore */ }
    router.push(`${base}?candidate_id=${invitation.attempt_id}${cid}${name}`);
  };

  /* Past its configured expiry with no terminal state and no unit consumed: the
     invite IS expired now, whatever the backend last wrote to `status`. Once a
     unit has been consumed the candidate actually started, so expiry no longer
     applies. */
  const isInviteExpired = (inv: any): boolean => {
    const s = inv.status;
    if (['completed', 'failed', 'bounced', 'abandoned', 'expired', 'revoked'].includes(s) || inv.completed_at || inv.bounced_at) return false;
    if (inv.unit_consumed) return false;
    return !!(inv.expires_at && new Date(inv.expires_at) < new Date());
  };

  /* The invite status badge, one copy for both readers of it — the Track
     Invites popup and the page-level Invitation Status tab. It used to be
     declared inside the popup's row map, which is exactly how the two would
     have drifted. Base comes from the AI Interviews tracker's
     AIInviteStatusBadge so all three trackers read the same.

     Colours for the four lifecycle statuses are the `--status-*` tokens in
     globals.css (see the block beside --score-*), not literal Tailwind
     palette classes: the Invitation Status tab's filter segments wear the same
     tokens, so a badge and the segment that filters to it cannot disagree, and
     each token's dark value lives with the token instead of in a `dark:`
     variant on every badge. In Progress and System Check share
     --status-progress because they always shared the same cyan.

     The terminal failure states (Invite Failed / Bounced / Terminated) and
     Pending keep their per-component red and slate — nothing else draws them
     yet, so there is nothing for them to stay in step with. */
  /* Drawing is split from deciding: `renderInviteBadgeForStatus` draws one
     status key in its house badge; `currentInviteStatus` decides it from the
     row's Timeline (both the Track Invites popup and the Invitation Status
     tab), with `resolveInviteFieldStatus` — the row's own fields — only as
     its fallback. */
  const renderInviteBadgeForStatus = (status: string, inv: { termination_code?: string | null }) => {
    switch (status) {
      case 'expired':
        return <InviteStatusChip kind="expired" />;
      case 'completed': {
        const autoCompleted = inv.termination_code === 'TENANT_SESSION_TIMEOUT';
        return <InviteStatusChip kind="completed" auto={autoCompleted} title={autoCompleted ? 'Auto-submitted when the assessment duration elapsed' : undefined} />;
      }
      case 'failed':
        return <InviteStatusChip kind="invite_failed" />;
      case 'bounced':
        return <InviteStatusChip kind="bounced" />;
      case 'revoked':
        return <InviteStatusChip kind="revoked" />;
      case 'abandoned':
        return <InviteStatusChip kind="terminated" title="Ended before completion — the candidate left the assessment" />;
      case 'started':
        return <InviteStatusChip kind="in_progress" />;
      case 'opened':
        return <InviteStatusChip kind="system_check" title="Consent accepted — the candidate is on the system check step" />;
      case 'sent':
        return <InviteStatusChip kind="invited" />;
      default:
        return <InviteStatusChip kind="invited" title="Link created — no email sent yet" />;
    }
  };

  /* The status the row's own fields say, in the precedence this badge has
     always used. Expiry is resolved first so a lapsed invite shows only the
     Expired badge — never the stale pre-expiry status. */
  const resolveInviteFieldStatus = (inv: any): string => {
    const s = inv.status;
    if (isInviteExpired(inv)) return 'expired';
    if (s === 'completed' || inv.completed_at) return 'completed';
    if (s === 'failed') return 'failed';
    if (s === 'bounced' || inv.bounced_at) return 'bounced';
    if (s === 'revoked') return 'revoked';
    if (s === 'expired') return 'expired';
    if (s === 'abandoned') return 'abandoned';
    if (s === 'started' || inv.started_at) return 'started';
    if (s === 'opened' || inv.opened_at) return 'opened';
    if (s === 'sent' || inv.sent_at) return 'sent';
    return 'pending';
  };

  /* The Invitation Status tab's one status rule: the latest status in the
     row's Timeline (`latestTimelineStatus`, which reads the same trail the
     Timeline column prints). Its Status badge, tab counts, tab filter, bulk
     Resend eligibility and exported Status all go through here, so none of
     them can disagree with the Timeline or with each other. The row's own
     fields are only the fallback for a trail with no status in it. */
  const currentInviteStatus = (inv: any): string =>
    latestTimelineStatus(inv) ?? resolveInviteFieldStatus(inv);

  /* The mark a round is passed at. Shared by the Candidate Results table and
     the two score cells below — the popup spelled 70 into each of its own. */
  const RESULT_PASS_MARK = 70;

  /* One round's score for an invite row — the Tech Score and Coding Score
     cells of the Invitation Status tab, which are the same two cells the Track
     Invites popup draws from the same `listInvitations` records: percentage
     over a Pass/Fail chip, brand blue at or above the pass mark and red below.
     Written once for both rounds so they cannot drift apart.

     A score shows as soon as a numeric value is on the row. The scoring_status
     guard is the popup's: while the backend is still scoring ('pending' /
     'processing') the number on the record is not final, so the cell waits.

     A dash covers every reason there is no score — the round is not enabled on
     that assessment, the candidate has not sat it, or scoring has not finished
     — and `title` says which, because this table spans assessments with
     different rounds enabled and a blank cell would otherwise be a puzzle. */
  const renderInviteScoreCell = (inv: any, round: 'technical' | 'coding') => {
    const score = round === 'technical' ? inv.technical_score : inv.coding_score;
    const roundEnabled = round === 'technical'
      ? (inv._technical_enabled ?? true)
      : !!inv._coding_enabled;
    const scoring = inv.scoring_status === 'pending' || inv.scoring_status === 'processing';
    const ready = score != null && !scoring;

    if (!ready) {
      const why = !roundEnabled
        ? `This assessment has no ${round === 'technical' ? 'technical' : 'coding'} round`
        : scoring
          ? 'Scoring in progress'
          : 'Not scored yet';
      return (
        <td className="tf-td text-sm text-center">
          <span className="text-gray-500" title={why}>&mdash;</span>
        </td>
      );
    }

    const passed = score >= RESULT_PASS_MARK;
    return (
      <td className="tf-td text-sm text-center">
        <div className="flex flex-col items-center gap-0.5">
          <span className={`${SCORE_CELL_TEXT} ${passed ? 'text-success' : 'text-destructive'}`}>
            {formatScore(score)}%
          </span>
          <span className={`text-2xs font-medium px-1.5 py-0.5 rounded ring-1 ${passed ? 'bg-success-subtle text-success ring-success-line' : 'bg-destructive-subtle text-destructive ring-destructive-line'}`}>
            {passed ? 'Pass' : 'Fail'}
          </span>
        </div>
      </td>
    );
  };

  /* The phone card's version of `renderInviteScoreCell`: the same score, the
     same readiness rule and the same pass mark, drawn as a footer chip. */
  const renderInviteScoreChip = (inv: any, round: 'technical' | 'coding') => {
    const score = round === 'technical' ? inv.technical_score : inv.coding_score;
    const label = round === 'technical' ? 'Tech' : 'Coding';
    const scoring = inv.scoring_status === 'pending' || inv.scoring_status === 'processing';
    if (score == null || scoring) {
      return <MobileStatChip tone="neutral">{label}: &mdash;</MobileStatChip>;
    }
    const passed = score >= RESULT_PASS_MARK;
    return (
      <MobileStatChip tone={passed ? 'success' : 'danger'}>
        {label}: {formatScore(score)}% · {passed ? 'Pass' : 'Fail'}
      </MobileStatChip>
    );
  };

  /* The bucket a row counts in. The Invitation Status tab's stat cards, its
     status dropdown and its badges all read this one function, so a card's
     number always matches the rows selecting it produces — including for
     clock-expired invites, which `status` still calls 'sent'. */

  /* Bulk Resend on the Invitation Status tab — the popup's control, for the
     rows ticked there. Its own confirm state because the dialog names its own
     count; everything that does the work is shared. */
  const [showInviteBulkResendConfirm, setShowInviteBulkResendConfirm] = useState(false);

  /* Eligibility for a resend: Expired, and not already started or completed.
     Read off the bucket, so a link that lapsed on the clock counts — the same
     row the Status column shows as Expired, and the same test the per-row
     Resend item uses. */
  const isInviteResendable = (inv: any): boolean =>
    currentInviteStatus(inv) === 'expired' && !inv.started_at && !inv.completed_at && !inviteJobLock(inv);

  /* Eligibility for a bulk revoke: Invited ('sent'), same rule as the per-row
     Revoke action (isRevocableInvitation). Scenario 4's "all selected are
     Invited -> Revoke" case, mirrored for this tab. */
  const isInviteRevocable = (inv: any): boolean => isRevocableInvitation(inv) && !inviteJobLock(inv);

  /* A row whose job version is Disabled/Archived can't be ticked or acted on —
     the same lock Share/Invite reads (jobLockReason), addressed by the row's job. */
  const inviteJobLock = (inv: any): string | null => jobLockReason({ jd_id: inv._jd_id });
  /* Resend and Revoke email or cut off a candidate — the module's Invite
     permission, as on the AI Interviews Invitation Status tab. */
  const canInviteFromStatusTab = isTenantAdmin || hasPermissionCode('assessments:invite');

  /* The rows a selection is read from: every row seen when the server pages
     the tab (ticks reach across pages), else the full set the browser holds. */
  const inviteSelectionPool: any[] = inviteServerStats !== null
    ? Object.values(knownInviteRows)
    : inviteStatusRows;

  /* The count the confirm dialog shows. Derived here rather than in the tab's
     render scope, because the dialog is a page-level sibling of it — same
     filter-and-tick rule the button applies. */
  const inviteBulkResendCount = inviteSelectionPool.filter(
    (inv: any) => selectedInviteIds.has(inv.id) && isInviteResendable(inv)
  ).length;
  const inviteBulkRevokeCount = inviteSelectionPool.filter(
    (inv: any) => selectedInviteIds.has(inv.id) && isInviteRevocable(inv)
  ).length;

  const handleInviteBulkResend = async () => {
    /* Re-derived at send time rather than trusting what was ticked — a status
       can have moved since, which is the popup's reasoning too. */
    const targets = inviteSelectionPool.filter(
      (inv: any) => selectedInviteIds.has(inv.id) && isInviteResendable(inv)
    );
    if (targets.length === 0) {
      setShowInviteBulkResendConfirm(false);
      return;
    }
    setIsBulkResending(true);
    const { sent } = await resendInvitationsSequentially(targets);
    setShowInviteBulkResendConfirm(false);
    setIsBulkResending(false);
    /* Queued → clear the selection and reload. Nothing queued (the send
       failed) → keep the selection so the recruiter can retry. */
    if (sent > 0) {
      setSelectedInviteIds(new Set());
      await loadAllInviteStatuses();
    }
  };

  const handleInviteBulkRevoke = async () => {
    const targets = inviteSelectionPool.filter(
      (inv: any) => selectedInviteIds.has(inv.id) && isInviteRevocable(inv)
    );
    if (targets.length === 0) {
      setShowInviteBulkRevokeConfirm(false);
      return;
    }
    setIsBulkRevoking(true);
    const { revoked, failedIds } = await revokeInvitationsSequentially(targets);
    setShowInviteBulkRevokeConfirm(false);
    setIsBulkRevoking(false);
    /* Any success: reload (it clears the selection), then keep only the
       failed rows ticked for a retry. All failed: keep the selection. */
    if (revoked > 0) {
      await loadAllInviteStatuses();
      setSelectedInviteIds(failedIds);
    }
  };

  /* Which row's report is being fetched, so its menu item can show progress
     and a second click cannot start a second download. */
  const [downloadingInviteReportId, setDownloadingInviteReportId] = useState<string | null>(null);

  /* A completed invite with an attempt behind it is the only kind with a result
     to open, and the report is a rendering of that result, so both actions rest
     on this. Same test as isTrackedInviteCompleted, which the popup's row
     navigation uses — kept separate only because it reads a row's own
     assessment rather than the one assessment that popup is pinned to. */
  /* Row ⋮ › Request unit refund on a started attempt (Candidate Results and
     Invitation Status) — billing RBAC: greyed with a tooltip, never hidden. */
  const unitRefund = useUnitRefund();
  const resultRefundItem = (result: CandidateResultRow) => result.id && result.candidate_email ? (
    <DropdownMenuItem
      className={`${assessmentDropdownMenuItemClass} ${!unitRefund.canFile ? 'text-gray-400 cursor-not-allowed opacity-60' : ''}`}
      aria-disabled={!unitRefund.canFile}
      title={unitRefund.deniedReason || 'Ask for the unit back if the assessment failed because of a platform problem'}
      onSelect={(e) => {
        if (!unitRefund.canFile) { e.preventDefault(); return; }
        unitRefund.request(assessmentRefundTarget(result.id, result.candidate_email, result.candidate_name, result._assessment_title));
      }}
    >
      <Shield className={`w-3.5 h-3.5 ${unitRefund.canFile ? 'text-menu-icon-secondary' : 'text-gray-500'}`} />
      <span className={MENU_ITEM_SCALE_CLASS}>Request unit refund</span>
    </DropdownMenuItem>
  ) : null;

  /* Re-share from a Results row: the dialog and endpoint address the INVITATION,
     so the row is handed over as one (id = invitation_id), as View full history does. */
  const resultReshareItem = (result: CandidateResultRow) => result.invitation_id ? (
    <DropdownMenuItem
      className={`${assessmentDropdownMenuItemClass} ${!canInviteFromStatusTab ? 'text-gray-400 cursor-not-allowed opacity-60' : ''}`}
      aria-disabled={!canInviteFromStatusTab}
      title={!canInviteFromStatusTab ? NO_INVITE_PERMISSION_MESSAGE : 'Give this candidate a new invitation with new questions'}
      onSelect={(e) => {
        if (!canInviteFromStatusTab) { e.preventDefault(); return; }
        setReshareInviteTarget({ ...result, id: result.invitation_id });
      }}
    >
      <RefreshCw className="w-3.5 h-3.5 text-menu-icon-share" />
      <span className={MENU_ITEM_SCALE_CLASS}>Re-share</span>
    </DropdownMenuItem>
  ) : null;

  const inviteHasResult = (inv: any): boolean =>
    (inv.status === 'completed' || !!inv.completed_at) && !!inv.attempt_id && !!inv._assessment_id;

  /* View Result — the same Result Details route the popup and the Candidate
     Results tab open, addressed with the ROW's assessment: these rows span
     every assessment, so there is no single "current" one to fall back on. */
  const openInviteResult = (inv: any) => {
    if (!inviteHasResult(inv)) return;
    const cid = inv.candidate_display_id ? `&cid=${encodeURIComponent(inv.candidate_display_id)}` : '';
    const name = inv.candidate_name ? `&candidate_name=${encodeURIComponent(inv.candidate_name)}` : '';
    // `from` marks the cross-assessment origin, as the Candidate Results tab
    // does: a flat trail, and "Assessments" / Back return to this tab.
    router.push(`/recruitment/assessments/${inv._assessment_id}/results/details?candidate_id=${inv.attempt_id}${cid}${name}&from=invitation-status`);
  };

  /* Download Report — assessmentService.exportPDF, the same call (and the same
     blob-to-<a download> handling and filename shape) the Assessment Results
     page's per-candidate PDF uses, so a report downloaded from here is the
     report downloaded from there. Scoring must have finished: the PDF renders
     scores, and a half-scored attempt would render an empty one. */
  const downloadInviteReport = async (inv: any) => {
    if (downloadingInviteReportId) return;
    if (!inviteHasResult(inv) || inv.scoring_status === 'pending' || inv.scoring_status === 'processing') {
      toast.error('The report is available once scoring is completed.');
      return;
    }
    setDownloadingInviteReportId(inv.id);
    try {
      const blob = await assessmentService.exportPDF(inv._assessment_id, inv.attempt_id);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeId = inv.candidate_display_id?.replace(/[^a-zA-Z0-9]/g, '_')
        || `CID_${String(inv.attempt_id).replace(/[^a-zA-Z0-9]/g, '_')}`;
      const safeJob = inv._jd_title?.replace(/[^a-zA-Z0-9]/g, '_') || 'Assessment';
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.download = `${safeId}_${safeJob}_${stamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download invitation report:', error);
      showErrorToast(error, "Couldn't download the report", { retry: () => downloadInviteReport(inv) });
    } finally {
      setDownloadingInviteReportId(null);
    }
  };

  /* Bulk Download PDF Reports on the Invitation Status tab — the Candidate
     Results tab's handleDownloadResultPdfs, read off invitation rows: a row's
     report is its attempt (`attempt_id`) under its own assessment, and only a
     completed, fully scored attempt has one. One PDF for one row; several go
     as one ZIP per assessment (the bulk endpoint takes one assessment's ids). */
  const [downloadingInvitePdfs, setDownloadingInvitePdfs] = useState(false);
  /* Asked first, like Results' Download PDF Reports; progress in a toast. */
  const [confirmInvitePdfsOpen, setConfirmInvitePdfsOpen] = useState(false);
  const inviteHasReport = (inv: any): boolean =>
    inviteHasResult(inv) && inv.scoring_status !== 'pending' && inv.scoring_status !== 'processing';
  const handleDownloadInviteReportPdfs = async (rows: any[]) => {
    if (downloadingInvitePdfs) return;
    const eligible = rows.filter(inviteHasReport);
    if (eligible.length === 0) {
      toast.warning('No scored results to download — reports are available once scoring is completed.');
      return;
    }
    const skipped = rows.length - eligible.length;
    setDownloadingInvitePdfs(true);
    toast.loading(`Preparing ${eligible.length} PDF report${eligible.length === 1 ? '' : 's'}…`, {
      id: 'invite-pdfs',
      description: 'You can keep working — the download starts when ready.',
    });
    try {
      const save = (blob: Blob, filename: string) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      };
      const stamp = inviteExportFileDate(new Date());
      if (eligible.length === 1) {
        const inv = eligible[0];
        const blob = await assessmentService.exportPDF(inv._assessment_id, inv.attempt_id);
        const who = (inv.candidate_display_id || inv.candidate_name || 'Candidate').replace(/[^a-zA-Z0-9]/g, '_');
        const job = (inv._jd_title || inv._assessment_title || 'Assessment').replace(/[^a-zA-Z0-9]/g, '_');
        save(blob, `${who}_${job}_${stamp}.pdf`);
      } else {
        const byAssessment = new Map<string, any[]>();
        for (const inv of eligible) {
          const list = byAssessment.get(inv._assessment_id) ?? [];
          list.push(inv);
          byAssessment.set(inv._assessment_id, list);
        }
        for (const [assessmentId, group] of byAssessment) {
          const blob = await assessmentService.exportResultsBulkPDFs(assessmentId, group.map((inv) => String(inv.attempt_id)));
          const name = (group[0]._assessment_short_id || group[0]._assessment_title || 'Assessment').replace(/[^a-zA-Z0-9]/g, '_');
          save(blob, `${name}_Invitation_Reports_${stamp}.zip`);
        }
      }
      toast.success(
        `Downloaded ${eligible.length} report${eligible.length === 1 ? '' : 's'}`
        + (skipped > 0 ? `. ${skipped} invitation${skipped === 1 ? ' has' : 's have'} no report yet.` : '.'),
        { id: 'invite-pdfs', description: undefined },
      );
      // Download done — clear the selection (hides the Actions bar); no reload.
      setSelectedInviteIds(new Set());
    } catch (error) {
      console.error('Failed to download invitation report PDFs:', error);
      showErrorToast(error, "Couldn't download the reports", { id: 'invite-pdfs', retry: () => handleDownloadInviteReportPdfs(rows) });
    } finally {
      setDownloadingInvitePdfs(false);
    }
  };

  /* The status a row reads as, in words — the same vocabulary the badge draws,
     for the file where a coloured chip cannot go. */
  const inviteStatusText = (inv: any): string => {
    const labels: Record<string, string> = {
      expired: 'Expired',
      completed: 'Completed',
      failed: 'Invite Failed',
      bounced: 'Bounced',
      abandoned: 'Terminated',
      started: 'In Progress',
      opened: 'System Check',
      sent: 'Invited',
      revoked: 'Revoked',
      pending: 'Invited',
    };
    return labels[currentInviteStatus(inv)] || 'Invited';
  };

  /* The exported sheet's columns, in table order: what is on screen, with the
     Candidate cell's two lines and the Timeline cell's stamps split into
     columns of their own — a spreadsheet has no room for a stacked cell, and a
     date is worth more in its own column anyway.

     One list feeding both formats, the way ScoredResumesTable's
     `enabledColumns` + `getCellValue` do, so CSV and Excel cannot disagree
     about either the columns or their order. */
  const INVITE_EXPORT_COLUMNS: { label: string; value: (inv: any) => string }[] = [
    { label: 'CID', value: (inv) => inv.candidate_display_id || '' },
    { label: 'Candidate', value: (inv) => inv.candidate_name || '' },
    { label: 'Email', value: (inv) => inv.candidate_email || '' },
    { label: 'JD ID', value: (inv) => inv._jd_short_id || '' },
    { label: 'Job Name', value: (inv) => inv._jd_title || '' },
    { label: 'Job Version', value: (inv) => (inv._jd_version ? `v${inv._jd_version}` : '') },
    { label: 'Assessment Version', value: (inv) => (inv._assessment_version ? `v${inv._assessment_version}` : '') },
    { label: 'Assessment', value: (inv) => inv._assessment_title || '' },
    { label: 'Invite Source', value: (inv) => (inv.resume_id ? 'From Resume' : 'From Email') },
    { label: 'Status', value: (inv) => inviteStatusText(inv) },
    { label: 'Invited On', value: (inv) => (inv.sent_at || inv.created_at ? formatIST(inv.sent_at || inv.created_at) : '') },
    { label: 'Started At', value: (inv) => (inv.started_at ? formatIST(inv.started_at) : '') },
    { label: 'Completed At', value: (inv) => (inv.completed_at ? formatIST(inv.completed_at) : '') },
    /* Scores follow the table's own rule for showing one: a number that the
       backend has finished scoring. Anything else is blank rather than 0, which
       would read as a candidate who scored nothing. */
    {
      label: 'Tech Score',
      value: (inv) => (inv.technical_score != null && inv.scoring_status !== 'pending' && inv.scoring_status !== 'processing'
        ? `${formatScore(inv.technical_score)}%`
        : ''),
    },
    {
      label: 'Coding Score',
      value: (inv) => (inv.coding_score != null && inv.scoring_status !== 'pending' && inv.scoring_status !== 'processing'
        ? `${formatScore(inv.coding_score)}%`
        : ''),
    },
  ];

  /* DD-MM-YYYY for filenames — the same helper (and reason) as the Resume
     Scoring export: formatISTDate's "31 Aug 2026" carries spaces and no fixed
     width, so it does not belong in a filename. */
  const inviteExportFileDate = (date: Date): string => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    return `${dd}-${mm}-${date.getFullYear()}`;
  };

  /* The audit row is written FIRST and is the export's authorisation: a 403
     or a network failure aborts before any file is built. Then the shared
     writer (formula-safe cells; Excel is a real .xlsx). Returns whether the
     file was written. */
  const writeAuditedExport = async (
    audit: Parameters<typeof assessmentService.logListExport>[0],
    format: 'csv' | 'xls',
    headers: string[],
    data: string[][],
    baseName: string,
    retry: () => void,
  ): Promise<boolean> => {
    try {
      await assessmentService.logListExport(audit, { strict: true });
      await exportRows(format === 'csv' ? 'csv' : 'xlsx', headers, data, baseName);
    } catch (error) {
      showErrorToast(error, "Couldn't export", { retry });
      return false;
    }
    toast.success(`Exported ${data.length} record${data.length === 1 ? '' : 's'} to ${format === 'csv' ? 'CSV' : 'Excel'}`);
    return true;
  };

  /* `cols` — the columns picked in the Export popup (all by default). */
  const exportInvites = async (rows: any[], cols = INVITE_EXPORT_COLUMNS) => {
    const ok = await writeAuditedExport(
      {
        format: inviteExportFormat,
        record_count: rows.length,
        export_type: 'assessment_invitation_status',
        tab: `invitation-status:${inviteStatusFilters.status}`,
        ids: rows.map((inv: any) => String(inv.id ?? '')).filter(Boolean),
      },
      inviteExportFormat,
      cols.map((col) => col.label),
      rows.map((inv) => cols.map((col) => col.value(inv))),
      `Completed_Invitations_${inviteExportFileDate(new Date())}`,
      () => { void exportInvites(rows, cols); },
    );
    if (!ok) return;
    setShowInviteExportModal(false);
    // Export done — clear the selection (hides the Actions bar); no reload.
    setSelectedInviteIds(new Set());
  };

  /* ── Candidate Results: Actions (N) — Export and Download PDF Reports ──
     The Resume Scoring pattern: both act on the ticked rows only. */
  /* One row per ATTEMPT: a re-shared candidate's rows share an invitation, so the key is the attempt id. */
  const resultRowKey = (row: CandidateResultRow) => `${row._assessment_id}-${row.id || row.invitation_id}`;
  const toggleResultSelected = (row: CandidateResultRow) =>
    setSelectedResultKeys((prev) => {
      const next = new Set(prev);
      const key = resultRowKey(row);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const selectedResultRows = [...selectedResultKeys]
    .map((key) => knownResultRows[key])
    .filter((row): row is CandidateResultRow => !!row);

  /* Export columns, in the table's order. Timeline splits into its three parts
     so each lands in its own spreadsheet column. */
  const resultStatusLabel = (row: CandidateResultRow) =>
    row.status === 'completed' ? 'Completed' : row.status === 'in_progress' ? 'In Progress' : 'Pending';
  const resultScoreText = (value?: number) => (typeof value === 'number' ? `${formatScore(value)}%` : '');
  const RESULT_EXPORT_COLUMNS: { id: string; label: string; headers: string[]; cells: (row: CandidateResultRow) => string[] }[] = [
    { id: 'candidate', label: 'Candidate', headers: ['Candidate'], cells: (r) => [`${r.candidate_name || ''}${r.attempt_number ? ` (Attempt ${r.attempt_number})` : ''}`] },
    { id: 'email', label: 'Email', headers: ['Email'], cells: (r) => [r.candidate_email || ''] },
    { id: 'resultStatus', label: 'Status', headers: ['Status'], cells: (r) => [resultStatusLabel(r)] },
    { id: 'techScore', label: 'Tech Score', headers: ['Tech Score'], cells: (r) => [resultScoreText(r.technical_score)] },
    { id: 'codingScore', label: 'Coding Score', headers: ['Coding Score'], cells: (r) => [resultScoreText(r.coding_score)] },
    {
      id: 'timeline', label: 'Timeline', headers: ['Started At', 'Completed At', 'Duration'],
      cells: (r) => [
        r.started_at ? formatIST(r.started_at) : '',
        r.completed_at ? formatIST(r.completed_at) : '',
        formatTimeSpent(r.time_spent_seconds) !== '-' ? formatTimeSpent(r.time_spent_seconds) : '',
      ],
    },
    { id: 'completed', label: 'Completed', headers: ['Completed'], cells: (r) => [r.completed_at ? formatISTDate(r.completed_at) : ''] },
    { id: 'inviteSource', label: 'Invite Source', headers: ['Invite Source'], cells: (r) => [inviteSourceLabel(assessmentInviteSource(r)) || ''] },
    { id: 'phone', label: 'Phone', headers: ['Phone'], cells: (r) => [r.candidate_phone || ''] },
    { id: 'cid', label: 'CID', headers: ['CID'], cells: (r) => [r.candidate_display_id || ''] },
    { id: 'jobId', label: 'JD ID', headers: ['JD ID'], cells: (r) => [r._jd_short_id || ''] },
    { id: 'jdTitle', label: 'JD Title', headers: ['JD Title'], cells: (r) => [r.jd_title || r._assessment_title || ''] },
    { id: 'jobVersion', label: 'Job Version', headers: ['Job Version'], cells: (r) => [r._jd_version ? `V${r._jd_version}` : ''] },
    { id: 'assessmentVersion', label: 'Assessment Version', headers: ['Assessment Version'], cells: (r) => [r._assessment_version ? `V${r._assessment_version}` : ''] },
    { id: 'resumeVersion', label: 'Resume Version', headers: ['Resume Version'], cells: (r) => [r._resume_version ? `V${r._resume_version}` : ''] },
  ];

  const handleResultsExport = async (ids: string[]) => {
    if (!canExportAssessments) return;
    const rows = selectedResultRows;
    if (rows.length === 0) {
      toast.warning('No candidates to export');
      return;
    }
    const cols = RESULT_EXPORT_COLUMNS.filter((col) => ids.includes(col.id));
    const headers = cols.flatMap((col) => col.headers);
    const data = rows.map((row) => cols.flatMap((col) => col.cells(row)));
    const baseName = `Assessment_Candidate_Results_${inviteExportFileDate(new Date())}`;
    const ok = await writeAuditedExport(
      {
        format: resultsExportFormat,
        record_count: rows.length,
        export_type: 'assessment_candidate_results',
        tab: 'completed-candidates',
        ids: rows.map((row) => String(row.id ?? '')).filter(Boolean),
      },
      resultsExportFormat,
      headers,
      data,
      baseName,
      () => { void handleResultsExport(ids); },
    );
    if (!ok) return;
    setShowResultsExportModal(false);
    // Export done — clear the selection (hides the Actions bar); no reload.
    setSelectedResultKeys(new Set());
  };

  /* The per-result report PDF the assessment Results page downloads
     (AssessmentResults' handleDownloadPDF / handleDownloadBulkPDFs): only a
     completed, fully scored attempt has one. One eligible row saves its PDF;
     several go as one ZIP per assessment, since the bulk endpoint takes the
     result ids of a single assessment. */
  /* Asked first (the Resume Database ZIP's confirm); Continue closes it and
     the progress runs in a toast, not in the Actions button. */
  const [confirmResultPdfsOpen, setConfirmResultPdfsOpen] = useState(false);
  const isReportableResult = (row: CandidateResultRow) =>
    !!row.id && row.status === 'completed' && (row as any).scoring_status === 'completed';
  const openResultPdfsConfirm = () => {
    if (downloadingResultPdfs || !canDownloadInviteReport) return;
    const eligibleCount = selectedResultRows.filter(isReportableResult).length;
    if (eligibleCount === 0) {
      toast.warning('No scored results to download — reports are available once scoring is completed.');
      return;
    }
    setConfirmResultPdfsOpen(true);
  };
  const handleDownloadResultPdfs = async () => {
    setConfirmResultPdfsOpen(false);
    if (downloadingResultPdfs || !canDownloadInviteReport) return;
    const eligible = selectedResultRows.filter(isReportableResult);
    if (eligible.length === 0) {
      toast.warning('No scored results to download — reports are available once scoring is completed.');
      return;
    }
    const skipped = selectedResultRows.length - eligible.length;
    setDownloadingResultPdfs(true);
    toast.loading(`Preparing ${eligible.length} PDF report${eligible.length === 1 ? '' : 's'}…`, {
      id: 'result-pdfs',
      description: 'You can keep working — the download starts when ready.',
    });
    try {
      const save = (blob: Blob, filename: string) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      };
      const stamp = inviteExportFileDate(new Date());
      if (eligible.length === 1) {
        const row = eligible[0];
        const blob = await assessmentService.exportPDF(row._assessment_id, row.id);
        const who = (row.candidate_display_id || row.candidate_name || 'Candidate').replace(/[^a-zA-Z0-9]/g, '_');
        const job = (row.jd_title || row._assessment_title || 'Assessment').replace(/[^a-zA-Z0-9]/g, '_');
        save(blob, `${who}_${job}_${stamp}.pdf`);
      } else {
        const byAssessment = new Map<string, CandidateResultRow[]>();
        for (const row of eligible) {
          const list = byAssessment.get(row._assessment_id) ?? [];
          list.push(row);
          byAssessment.set(row._assessment_id, list);
        }
        for (const [assessmentId, rows] of byAssessment) {
          const blob = await assessmentService.exportResultsBulkPDFs(assessmentId, rows.map((row) => row.id as string));
          const name = (rows[0]._assessment_short_id || rows[0]._assessment_title || 'Assessment').replace(/[^a-zA-Z0-9]/g, '_');
          save(blob, `${name}_Reports_${stamp}.zip`);
        }
      }
      toast.success(
        `Downloaded ${eligible.length} report${eligible.length === 1 ? '' : 's'}`
        + (skipped > 0 ? `. ${skipped} result${skipped === 1 ? ' has' : 's have'} no report yet.` : '.'),
        { id: 'result-pdfs', description: undefined },
      );
      // Download done — clear the selection (hides the Actions bar); no reload.
      setSelectedResultKeys(new Set());
    } catch (error) {
      console.error('Failed to download result PDFs:', error);
      showErrorToast(error, "Couldn't download the reports", { id: 'result-pdfs', retry: handleDownloadResultPdfs });
    } finally {
      setDownloadingResultPdfs(false);
    }
  };

  /* Bulk selection for the tracking popup — same control and semantics as the
     AI Interviews tracker's Select All bar, targeting the rows on the CURRENT
     page. Any row a bulk Revoke OR a bulk Resend can act on gets a checkbox:
     Invited ('sent'), and Expired/Failed rows that haven't started or
     completed. In Progress ('started'), System Check ('opened'), Completed,
     bounced and Revoked rows get no checkbox — their per-row actions (or lack
     of one) already say what can be done with them.

     Which bulk BUTTON appears depends on the selection being uniformly one
     status-class or the other — see allTrackingRevocable/allTrackingResendable
     below. A mixed Invited+Expired selection shows neither: an action valid
     for one status must never be applied to the other (Scenario 4). */
  /* The assessment this row's Track popup is archived for — job scope reads
     each row's own assessment (several versions, several statuses, stamped by
     stampJobScopedInvite above); single-assessment scope is the one assessment
     the popup is open on. Archived keeps every row visible but greys Copy
     Link / Revoke / Edit / Resend, the same way `configArchived` does for the
     AI Interview tracker. */
  const trackingInviteArchived = (inv: any): boolean =>
    isAssessmentArchived(trackingJob ? inv._assessment_status : selectedAssessmentForTracking?.status);
  /** The JD behind this row's assessment is disabled — same lock as
   *  `trackingInviteArchived`, just keyed off the JD rather than the
   *  assessment. Job scope: each row can belong to a different job VERSION
   *  (a different JD row), read via the row's own `_jd_id`. Single-assessment
   *  scope: the one JD the popup is open on. Reads the same
   *  `jobVersionStatusById` cache Duplicate/Share/Revoke already use for this
   *  list, rather than a separate lineage fetch. */
  const trackingInviteJdDisabled = (inv: any): boolean => {
    const jdId = trackingJob ? inv._jd_id : selectedAssessmentForTracking?.jd_id;
    return isJdDisabled(jobVersionStatusById[jdId || '']);
  };
  const [trackingSelectedIds, setTrackingSelectedIds] = useState<Set<string>>(new Set());
  const trackingSelectableIds = trackingInvitations
    .filter((inv: any) => isBulkActionable(inv) && !trackingInviteArchived(inv) && !trackingInviteJdDisabled(inv))
    .map((inv: any) => inv.id);
  const trackingSelectedRows = trackingInvitations.filter((inv: any) => trackingSelectedIds.has(inv.id));
  const allTrackingRevocable = trackingSelectedRows.length > 0 && trackingSelectedRows.every(isBulkRevocable);
  const allTrackingResendable = trackingSelectedRows.length > 0 && trackingSelectedRows.every(isBulkResendable);
  const allTrackingSelected =
    trackingSelectableIds.length > 0 && trackingSelectableIds.every((id: string) => trackingSelectedIds.has(id));
  const toggleTrackingSelectAll = () =>
    setTrackingSelectedIds(() => (allTrackingSelected ? new Set<string>() : new Set<string>(trackingSelectableIds)));
  const toggleTrackingSelectOne = (id: string) =>
    setTrackingSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  /* Reloads (paging, filtering, a resend/revoke flipping a status) can leave
     selected ids pointing at rows that are gone or no longer eligible — drop
     those so the bulk button's count always matches what an action would
     actually do. */
  useEffect(() => {
    setTrackingSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(trackingInvitations.filter(isBulkActionable).map((inv: any) => inv.id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingInvitations]);

  /* Which score columns the tracking table carries.
     In job scope the answer is "any assessment of this job runs that round":
     dropping a column because the row's representative has no coding round
     would hide the coding scores of a sibling version that does. Reading one
     assessment, it is that assessment's own rule, unchanged. */
  const trackingTechEnabled = trackingJob
    ? trackingJob.assessments.some((scoped) => scoped.technical_enabled ?? true)
    : (selectedAssessmentForTracking?.technical_enabled ?? true);
  const trackingCodingEnabled = trackingJob
    ? trackingJob.assessments.some((scoped) => !!scoped.coding_enabled)
    : !!selectedAssessmentForTracking?.coding_enabled;

  const closeTrackInvitesModal = () => {
    trackingListSeqRef.current += 1;
    trackingSummarySeqRef.current += 1;
    /* The load just invalidated cannot clear its own spinner any more. */
    setIsLoadingInvitations(false);
    setShowTrackInvitesModal(false);
    setTrackingRestoreView(false);
    try { sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY); } catch { /* ignore */ }
    setSelectedAssessmentForTracking(null);
    setTrackingJob(null);
    setTrackingInvitations([]);
    setTrackingCurrentPage(1);
    setTrackingTotalItems(0);
    setTrackingTotalPages(1);
    setTrackingFilters(EMPTY_INVITE_FILTERS);
    setEditingEmailId(null);
    setNewEmailValue('');
    setTrackingSelectedIds(new Set());
  };

  /** Every assessment matching `filters`, fetched in batches of 100 to the end
   *  of the set (`listAssessmentsBatched`, through the shared list cache —
   *  `fresh` always asks the server). */
  const fetchAllAssessments = async (filters: any, fresh: boolean) => {
    // Batched rather than one page_size=total request, matching how the AI
    // Interviews list pulls its full set.
    const collected: any[] = await listAssessmentsBatched(filters, fresh ? { fresh } : { reuseRecent: true });
    /* Offset paging over a list that can change between batches can hand the
       same assessment back on two pages — one row per id. */
    const seen = new Set<string>();
    return collected
      .filter((a) => !seen.has(a.id) && !!seen.add(a.id))
      .map((a: any, index: number) => mapAssessmentFromApi(a, index));
  };

  /* The whole-set answers this page has already fetched, per filter set. A tab
     click reuses a fresh one (and refreshes a stale one quietly behind it)
     instead of downloading every assessment again behind a skeleton; anything
     that changes data reloads for real and clears them. */
  const [initialAssessmentsCache] = useState(
    () => new Map(readListSnapshot<[string, { rows: any[]; at: number }][]>('assessments:page-cache') ?? []),
  );
  const assessmentsCacheRef = useRef(initialAssessmentsCache);
  const ASSESSMENTS_FRESH_MS = 60_000;
  const loadAssessmentsPage = async (page: number, mode: 'reload' | 'tab' = 'reload') => {
    const seq = ++assessmentsFetchSeqRef.current;
    const isStale = () => seq !== assessmentsFetchSeqRef.current;
    const filters: any = {};
    if (preSelectedJdId) {
      filters.jd_id = preSelectedJdId;
    }
    const status = getAssessmentStatusFilter(activeTab);
    if (status) {
      filters.status = status;
    }
    const cacheKey = JSON.stringify(filters);
    const cached = mode === 'tab' ? assessmentsCacheRef.current.get(cacheKey) : undefined;
    if (mode === 'reload') {
      assessmentsCacheRef.current.clear();
      writeListSnapshot('assessments:page-cache', []);
    }
    if (cached) {
      setApiAssessments(cached.rows);
      setAssessmentsLoadError(null);
      setIsLoading(false);
      if (Date.now() - cached.at < ASSESSMENTS_FRESH_MS) return;
    } else {
      setIsLoading(true);
    }
    try {
      /* No `search` param: the search box matches Job ID and Job Name only,
         in `filteredAssessments`, over this full set. */

      /* The whole result set, always — never one server page.

         Two reasons, and each one alone would be enough.

         Type / Created by / Created date are applied in the browser: the
         /assessments endpoint takes only jd_id, status, search and paging. Over
         a single server page that silently scoped them to the rows on screen —
         "Created by Priya" on page 1 of 5 never saw pages 2-5, and the match
         count was page-local too.

         And the list now collapses an assessment's versions into ONE row (see
         `collapsedAssessments`), which means it has to see every version to
         know which is the latest and how many there are. A lineage that
         straddled a page boundary would show up as two separate rows, and the
         footer would be counting versions where it claims to count
         assessments. */
      {
        /* A tab click may share a recent read (its own 60 s cache aside);
           a reload — after a change, or Refresh — always asks the server. */
        const collected = await fetchAllAssessments(filters, mode === 'reload');
        if (isStale()) return;
        assessmentsCacheRef.current.set(cacheKey, { rows: collected, at: Date.now() });
        writeListSnapshot('assessments:page-cache', Array.from(assessmentsCacheRef.current.entries()));
        setApiAssessments(collected);
        setAssessmentsLoadError(null);
        /* The count of everything that matched, before the browser-side
           filters and the version collapse narrow it further. What the footer
           actually counts is `assessmentResultCount`, derived below from the
           collapsed list. */
        /* A page that no longer exists after a reload — everything on it
           deleted, or a filter narrowed the set — falls back to the first
           rather than rendering an empty list with a pager pointing at
           nothing. */
        if (page > 1 && collected.length === 0) {
          setAssessmentCurrentPage(1);
        }
      }
    } catch (error) {
      if (isStale()) return;
      console.log('[TalentFlow] Failed to load assessments:', error);
      showErrorToast(error, "Couldn't load assessments", {
        id: 'assessments-load',
        retry: () => loadAssessmentsPage(page, 'reload'),
      });
      setApiAssessments([]);
      setAssessmentsLoadError(error);
    } finally {
      if (!isStale()) setIsLoading(false);
    }
  };

  /* The flat tables' visible rows, and every version of THEIR jobs — one
     request (GET /assessments?job=JD-1,JD-2,…) per page of rows — merged into
     the page's loaded set. That is what the row menus' gates read (version
     cap, latest-version rule, sibling draft, job lock), so they answer for the
     rows on screen without the whole tenant's list. */
  const loadedVisibleJobsRef = useRef(new Set<string>());
  const mergeLoadedAssessments = (incoming: any[], replaceJobs?: Set<string>) => {
    if (incoming.length === 0 && !replaceJobs?.size) return;
    setApiAssessments((prev) => {
      /* A job read afresh replaces what was held for it, so a deleted or
         archived version does not linger in the gates. */
      const kept = replaceJobs?.size ? prev.filter((a) => !replaceJobs.has(a.jd_short_id)) : prev;
      const byId = new Map(kept.map((a) => [a.id, a]));
      for (const raw of incoming) byId.set(raw.id, mapAssessmentFromApi(raw, byId.size));
      return Array.from(byId.values());
    });
  };
  const loadAssessmentsForVisibleJobs = async (rows: AssessmentResponse[]) => {
    mergeLoadedAssessments(rows);
    const jobs = Array.from(new Set(rows.map((r) => r.jd_short_id).filter((j): j is string => !!j)))
      .filter((j) => !loadedVisibleJobsRef.current.has(j));
    if (jobs.length === 0) return;
    jobs.forEach((j) => loadedVisibleJobsRef.current.add(j));
    try {
      /* Usually no request: the page that listed these rows carried every
         version of their jobs (`include=job_versions`). */
      const versions = await assessmentService.listJobVersions(jobs);
      mergeLoadedAssessments(versions, new Set(jobs));
    } catch (error) {
      jobs.forEach((j) => loadedVisibleJobsRef.current.delete(j));
      console.log('[TalentFlow] Failed to load assessments for the visible jobs:', error);
    }
  };

  /* ── Total Jobs on the server ──────────────────────────────────────────
     One row per job, paged: GET /assessments?collapse=lineage with the tab's
     search and filters (the Total Jobs order — latest publish first — and the
     draft-never-represents rule, moved to SQL). The versions behind each row
     are read for the jobs on screen (`loadAssessmentsForVisibleJobs`), which
     is what the row figures, version panels and menu gates read. */
  const serverTotalJobs = activeTab === 'jobs';
  const totalJobsQuery: AssessmentPageParams = {
    collapse: 'lineage',
    jd_id: preSelectedJdId || undefined,
    search: assessmentSearchQuery.trim() || undefined,
    search_scope: assessmentSearchQuery.trim() ? 'all' : undefined,
    type: filterType !== 'all' ? filterType : undefined,
    status: filterStatus !== 'all' ? filterStatus : undefined,
    created_by: filterCreatedBy !== 'all' ? filterCreatedBy : undefined,
    created_from: filterCreatedFrom || undefined,
    created_to: filterCreatedTo || undefined,
    invitations_min: rangeNumber(filterInvitationsMin),
    invitations_max: rangeNumber(filterInvitationsMax),
    completed_min: rangeNumber(filterCompletedMin),
    completed_max: rangeNumber(filterCompletedMax),
    job_versions_min: rangeNumber(filterJobVersionsMin),
    job_versions_max: rangeNumber(filterJobVersionsMax),
    sort_dir: listSortBy === 'oldest' ? 'asc' : undefined,
    status_first: listSortBy === 'active' ? 'published' : listSortBy === 'draft' ? 'draft' : undefined,
    page: assessmentCurrentPage,
    page_size: assessmentItemsPerPage,
  };
  const totalJobsPaged = usePagedList<AssessmentResponse, unknown, AssessmentPageParams>({
    name: 'assessments:total-jobs',
    errorToast: "Couldn't load configured jobs",
    query: totalJobsQuery,
    /* The versions, lineages and version counts of the page's jobs ride along
       (`include`), so the reads that followed every page need no round trip. */
    fetchPage: (q) => assessmentService.listPage({ ...q, include: ASSESSMENT_PAGE_INCLUDE }),
    /* After the restore, and once a restored search has settled: one page
       request on landing, for the state actually on screen. */
    enabled: serverTotalJobs && listStateRestored && assessmentSearch === assessmentSearchQuery,
  });
  /* Still waiting for the first page (or held for the restore / search to
     settle): the skeleton, not a one-render "no jobs" flash. */
  const totalJobsWaiting = totalJobsPaged.loading
    || (totalJobsPaged.items.length === 0 && (!listStateRestored || assessmentSearch !== assessmentSearchQuery));
  const totalJobsRows = totalJobsPaged.items.map((a, index) => mapAssessmentFromApi(a, index));
  useEffect(() => {
    if (!serverTotalJobs || totalJobsPaged.items.length === 0) return;
    void loadAssessmentsForVisibleJobs(totalJobsPaged.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverTotalJobs, totalJobsPaged.items]);

  /* ── Tab badges follow the search + filters ────────────────────────────
     While the list on screen is narrowed, the tab pills count what matches
     the SAME search / filters (GET /assessments/stats takes the list's whole
     filter set). The overview stat cards above stay tenant-wide. A flat tab
     reports its own filters (`onListFiltersChange`); its pinned status is
     dropped so the other tabs' pills count their own status. */
  const [flatTabListFilters, setFlatTabListFilters] = useState<AssessmentListFilterParams | null>(null);
  const tabBadgeFilters: (AssessmentListFilterParams & { job_level?: boolean }) | null = (() => {
    if (activeTab === 'jobs') {
      if (!assessmentListSearch.isNarrowed) return null;
      const q = totalJobsQuery;
      return {
        jd_id: q.jd_id, status: q.status, search: q.search, search_scope: q.search_scope, type: q.type,
        created_by: q.created_by, created_from: q.created_from, created_to: q.created_to,
        invitations_min: q.invitations_min, invitations_max: q.invitations_max,
        completed_min: q.completed_min, completed_max: q.completed_max,
        job_versions_min: q.job_versions_min, job_versions_max: q.job_versions_max,
        /* Count ranges on each JOB's totals, as the Total Jobs list reads
           them, so Configured Jobs equals the list's total. */
        job_level: true,
      };
    }
    if (isFlatAssessmentTab(activeTab) && flatTabListFilters) {
      const pinned = FLAT_ASSESSMENT_TABLE_CONFIG[activeTab].fixedStatus;
      return { ...flatTabListFilters, status: flatTabListFilters.status === pinned ? undefined : flatTabListFilters.status };
    }
    return null;
  })();
  const tabBadgeKey = tabBadgeFilters ? JSON.stringify(tabBadgeFilters) : '';
  /* `stats: null` = that key's request failed: the pills fall back to the
     tenant-wide counts instead of pulsing forever. */
  const [filteredTabStats, setFilteredTabStats] = useState<{ key: string; stats: AssessmentStatsResponse | null } | null>(null);
  useEffect(() => {
    if (!tabBadgeKey) return;
    /* A newer key flips `alive` off, so an older key's late answer (success
       or failure) can never overwrite the newer one's. */
    let alive = true;
    const timer = window.setTimeout(() => {
      assessmentService.getFilteredStats(JSON.parse(tabBadgeKey) as AssessmentListFilterParams & { job_level?: boolean })
        .then((result) => { if (alive) setFilteredTabStats({ key: tabBadgeKey, stats: result }); })
        .catch(() => { if (alive) setFilteredTabStats({ key: tabBadgeKey, stats: null }); });
    }, 300);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [tabBadgeKey]);
  const tabBadgeSettled = !!tabBadgeKey && filteredTabStats?.key === tabBadgeKey;
  const tabBadgeStats = tabBadgeSettled ? filteredTabStats?.stats ?? null : null;
  const tabBadgesPending = !!tabBadgeKey && !tabBadgeSettled;
  /* The Invitation Status tab's version filters: the job / assessment version
     numbers that exist, read once when its filter panel first opens. */
  const [inviteVersionOptions, setInviteVersionOptions] = useState<{ job: number[]; assessment: number[] } | null>(null);
  useEffect(() => {
    if (!showInviteStatusFilters || inviteVersionOptions) return;
    assessmentService.getFilterOptions()
      .then((opts) => setInviteVersionOptions({ job: opts.job_versions || [], assessment: opts.versions || [] }))
      .catch(() => { /* the selects keep their "All versions" choice */ });
  }, [showInviteStatusFilters, inviteVersionOptions]);
  /* The Created By filter's authors: every author, from the server, as
     { value: user id | SYSTEM_CREATOR, label: the name rows show } — read
     when the panel opens, or when a restored filter needs its label. */
  const [serverCreators, setServerCreators] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if ((!showAssessmentFilters && filterCreatedBy === 'all') || serverCreators.length) return;
    assessmentService.getFilterOptions()
      .then((opts) => setServerCreators(
        opts.creator_options ?? (opts.creators || []).map((name) => ({ value: name, label: name })),
      ))
      .catch(() => { /* the loaded rows' authors still show */ });
  }, [showAssessmentFilters, filterCreatedBy, serverCreators.length]);

  /* Which assessment - and so which JOB VERSION - one invite belongs to.
     Stamped on the row because a job-scoped table holds invites from several
     assessments and the record itself does not say which. `_assessment_id` is
     the field the row actions already read (resend, revoke, edit email, open
     result), so stamping it is what makes them act on the invite's own
     assessment rather than on the row the popup was opened from.

     The job version comes from the JD ROW the assessment points at, resolved
     when the popup's scope was built (`trackingJob.jobVersionByJdId`), and only
     then from `scoped.jd_version`. That field is a creation-time snapshot which
     comes back as 1 for assessments authored against a later version, so
     reading it first filed every candidate of every version under Job v1 —
     the same precedence `jobVersionOf` follows in the version panel. */
  const stampJobScopedInvite = (invitation: any, scoped: any, jobVersionByJdId: Map<string, number>) => ({
    ...invitation,
    _assessment_id: scoped.id,
    _assessment_short_id: scoped.short_id,
    _assessment_title: scoped.title,
    _assessment_version: scoped.version ?? 1,
    _assessment_status: scoped.status,
    _jd_id: scoped.jd_id,
    _jd_version: jobVersionOfAssessment(scoped, jobVersionByJdId) ?? 1,
  });

  /* Newest invite first, across assessments - the order the single-assessment
     endpoint returns, kept after the merge so a job-scoped page reads the same
     way round. */
  const inviteRecency = (invitation: any) =>
    new Date(invitation.sent_at || invitation.created_at || 0).getTime();

  /* Every invitation of every assessment of the job, paged through in
     batches of this size (`collectAllPages`) — one page per assessment
     silently dropped everything past the 200th — and the merged list is then
     paged in the browser at the popup's own page size. */
  const JOB_TRACKING_FETCH_SIZE = 200;

  const loadTrackingInvitationSummary = async (assessment: any) => {
    const seq = ++trackingSummarySeqRef.current;
    const isStale = () => seq !== trackingSummarySeqRef.current;
    try {
      if (trackingJob) {
        /* Job scope: the same summary call per assessment, added up. The
           endpoint has no job-wide mode, and the cards must describe every
           version the popup is showing. */
        const summaries = await Promise.all(
          trackingJob.assessments.map(async (scoped) => {
            try {
              return await assessmentService.listInvitations(scoped.id, { page: 1, page_size: 1 });
            } catch {
              return null;
            }
          }),
        );
        if (isStale()) return;
        const sum = (read: (response: any) => number) =>
          summaries.reduce((total, response) => total + (response ? read(response) : 0), 0);
        setInvitationStats({
          total: sum((r) => r.total || 0),
          expired: sum((r) => r.expired || 0),
          started: sum((r) => r.started || 0),
          completed: sum((r) => r.completed || 0),
          failed: sum((r) => r.failed || 0),
          terminated: sum((r) => r.terminated || 0),
          invited: sum((r) => r.invited || 0),
          revoked: sum((r) => r.revoked || 0),
        });
        return;
      }
      const response = await assessmentService.listInvitations(assessment.id, {
        page: 1,
        page_size: 1,
      });
      if (isStale()) return;
      setInvitationStats({
        total: response.total || 0,
        expired: response.expired || 0,
        started: response.started || 0,
        completed: response.completed || 0,
        failed: response.failed || 0,
        terminated: response.terminated || 0,
        invited: response.invited || 0,
        revoked: response.revoked || 0,
      });
    } catch (error) {
      if (isStale()) return;
      console.error('Failed to load invitation summary:', error);
      setInvitationStats({
        total: 0,
        expired: 0,
        started: 0,
        completed: 0,
        failed: 0,
        terminated: 0,
        invited: 0,
        revoked: 0,
      });
    }
  };

  const loadTrackingInvitations = async (assessment: any, page: number, filters: InviteFilterState, silent = false) => {
    const seq = ++trackingListSeqRef.current;
    const isStale = () => seq !== trackingListSeqRef.current;
    if (!silent) setIsLoadingInvitations(true);
    try {
      const query = {
        status: filters.status !== 'all' ? filters.status : undefined,
        search: filters.search.trim() || undefined,
        invite_date_from: filters.dateFrom || undefined,
        invite_date_to: filters.dateTo || undefined,
      };
      if (trackingJob) {
        /* Job scope: one request per assessment of the job, merged into one
           list. Every filter still goes to the server - the endpoint applies
           them per assessment exactly as it does for one - so only the paging
           happens here, over the merged result. A failed request for one
           assessment contributes nothing rather than emptying the table. */
        const perAssessment = await Promise.all(
          trackingJob.assessments.map(async (scoped) => {
            try {
              const scopedItems = await collectAllPages(
                (scopedPage, page_size) => assessmentService.listInvitations(scoped.id, {
                  ...query,
                  page: scopedPage,
                  page_size,
                }),
                JOB_TRACKING_FETCH_SIZE,
              );
              return scopedItems.map((invitation: any) =>
                stampJobScopedInvite(invitation, scoped, trackingJob.jobVersionByJdId),
              );
            } catch (error) {
              console.error('Failed to load invitations for assessment', scoped.id, error);
              return [];
            }
          }),
        );
        if (isStale()) return;
        const merged = perAssessment.flat().sort((a, b) => inviteRecency(b) - inviteRecency(a));
        const totalPages = Math.max(1, Math.ceil(merged.length / INVITATIONS_PAGE_SIZE));
        const currentPage = Math.min(Math.max(1, page), totalPages);
        setTrackingInvitations(
          merged.slice((currentPage - 1) * INVITATIONS_PAGE_SIZE, currentPage * INVITATIONS_PAGE_SIZE),
        );
        setTrackingTotalItems(merged.length);
        setTrackingTotalPages(totalPages);
        /* A filter that empties the last page pulls the popup back onto a page
           that exists, as the single-assessment path does below. */
        if (currentPage !== page) setTrackingCurrentPage(currentPage);
        return;
      }
      const response = await assessmentService.listInvitations(assessment.id, {
        ...query,
        page,
        page_size: INVITATIONS_PAGE_SIZE,
      });
      if (isStale()) return;
      const invitations = response.items || [];
      setTrackingInvitations(invitations);
      setTrackingTotalItems(response.total || 0);
      const totalPages = Math.max(1, response.total_pages || Math.ceil((response.total || 0) / INVITATIONS_PAGE_SIZE));
      setTrackingTotalPages(totalPages);

      if (invitations.length === 0 && (response.total || 0) > 0 && page > 1) {
        setTrackingCurrentPage(Math.min(page - 1, totalPages));
      }
    } catch (error) {
      if (isStale()) return;
      console.error('Failed to load invitations:', error);
      if (!silent) {
        showErrorToast(error, "Couldn't load invitations", {
          id: 'tracking-invitations-load',
          retry: () => loadTrackingInvitations(assessment, page, filters),
        });
      }
      /* The summary cards are not touched here: they have their own request
         (`loadTrackingInvitationSummary`), which may well have succeeded, and
         zeroing them on a failed LIST put the popup's counts at 0. */
      setTrackingInvitations([]);
      setTrackingTotalItems(0);
      setTrackingTotalPages(1);
    } finally {
      /* Only the latest run clears the spinner — a superseded load must not
         end the newer one's — and a silent latest run may clear the spinner
         a load it superseded had set. */
      if (!isStale()) setIsLoadingInvitations(false);
    }
  };

  /* Manual Refresh in the tracking popup — refetches the row list and the
     stat-card summary in place, no page reload. Guarded so rapid clicks (or a
     click while the popup's own load is still in flight) can't stack
     duplicate API calls. */
  const refreshTrackingInvitations = async () => {
    if (!selectedAssessmentForTracking || isRefreshingTracking || isLoadingInvitations) return;
    setIsRefreshingTracking(true);
    try {
      /* The dialog holds the height it had for the whole request - see
         `useDialogHeightLock`. The rows staying mounted underneath (the veil,
         below) is the other half of it; the pin alone would have nothing to
         hold up once released. */
      await trackingHeightLock.run(() => Promise.all([
        loadTrackingInvitations(selectedAssessmentForTracking, trackingCurrentPage, trackingFilters),
        loadTrackingInvitationSummary(selectedAssessmentForTracking),
      ]));
    } finally {
      setIsRefreshingTracking(false);
    }
  };

  // Aggregate all "Completed" invitations across every assessment.
  // No backend endpoint for this yet — we list assessments, then fan out a
  // listInvitations(id, {status:'completed'}) call per assessment in parallel
  // and merge. Stamps each invitation with its assessment title/id so the
  // table can show which assessment each completion belongs to.
  // Rounds are optional per assessment, so a missing score is "not run" rather
  // than zero. Pass/fail colouring follows the assessment pass mark.

  const formatTimeSpent = (seconds?: number) => {
    if (typeof seconds !== 'number' || seconds <= 0) return '-';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  // Row click opens that candidate's result view. The detail route builds its
  // own breadcrumb (Dashboard > Assessments > assessment > candidate) and pages
  // through `assessmentResultNavList`, so seed it with EVERY row of this tab's
  // current list (search and filters applied, every page), in its order - so
  // its "X / N" counts Candidate Results records. Each entry carries its own
  // assessment (`aid`): this tab spans assessments, and the details route is
  // keyed on the result's assessment, so the neighbour may live under another.
  // The list is paged on the server, so its order comes from one light ids
  // call (GET /assessments/results-page/ids); the page on screen if that fails.
  const openCandidateResult = async (result: CandidateResultRow, pageRows: CandidateResultRow[]) => {
    const attemptId = result.id;
    if (!attemptId) {
      toast.error('No result record for this candidate yet');
      return;
    }
    let navList = pageRows
      .filter(row => row.id && row._assessment_id)
      .map(row => ({ id: row.id, cid: row.candidate_display_id || '', aid: row._assessment_id }));
    try {
      const refs = await assessmentService.getResultsPageIds({ ...completedResultsFilters, sort_by: completedResultsSort });
      if (refs.length) navList = refs.map(r => ({ id: r.id, cid: r.candidate_display_id || '', aid: r.assessment_id }));
    } catch { /* keep the page's rows */ }
    try {
      sessionStorage.setItem('assessmentResultNavList', JSON.stringify(navList));
    } catch { /* ignore quota errors */ }

    const cid = result.candidate_display_id ? `&cid=${encodeURIComponent(result.candidate_display_id)}` : '';
    // `from` marks the cross-assessment origin so the details breadcrumb stays
    // flat instead of inserting an assessment crumb the recruiter never visited.
    router.push(`/recruitment/assessments/${result._assessment_id}/results/details?candidate_id=${attemptId}${cid}&from=candidate-results`);
  };

  /* ── Candidate Results: ONE page from the server, plus the counts ──────
     GET /assessments/results-page (+ /stats) with the tab's search, filters
     and sort, in parallel; the server builds both from one filter function and
     each row with the same code as GET /{assessment_id}/results. The tab used
     to walk every assessment, resolve every job's versions and download every
     completed result (/all-results) before drawing, all in series.

     The page's own extras, for its rows only and in parallel: the Job Version
     resolved from each row's JD (`/jd/version-map`) — `_jd_version` from the
     server is the assessment's creation-time snapshot, kept as the fallback —
     and the Resume Version (`/scoring/resume-versions`, keyed jd + email). */
  const {
    job: completedFilterJob,
    outcome: completedFilterOutcome,
    completedFrom: completedFilterFrom,
    completedTo: completedFilterTo,
    techMin: completedFilterTechMin,
    techMax: completedFilterTechMax,
    codingMin: completedFilterCodingMin,
    codingMax: completedFilterCodingMax,
    inviteSource: completedFilterSource,
    jobVersion: completedFilterJobVersion,
    assessmentVersion: completedFilterAsVersion,
  } = completedCandidatesSearch.filters;
  const completedResultsFilters: AssessmentResultsPageFilters = {
    search: completedCandidatesSearch.appliedQuery.trim() || undefined,
    job: completedFilterJob || undefined,
    outcome: completedFilterOutcome !== 'all' ? completedFilterOutcome : undefined,
    completed_from: completedFilterFrom || undefined,
    completed_to: completedFilterTo || undefined,
    technical_score_min: rangeNumber(completedFilterTechMin),
    technical_score_max: rangeNumber(completedFilterTechMax),
    coding_score_min: rangeNumber(completedFilterCodingMin),
    coding_score_max: rangeNumber(completedFilterCodingMax),
    invite_source: completedFilterSource === 'email' || completedFilterSource === 'resume' ? completedFilterSource : undefined,
    jd_version: rangeNumber(completedFilterJobVersion),
    assessment_version: rangeNumber(completedFilterAsVersion),
  };
  const completedResultsSort: 'newest' | 'oldest' = listSortBy === 'oldest' ? 'oldest' : 'newest';
  const completedResultsQuery: AssessmentResultsPageQuery = {
    ...completedResultsFilters,
    sort_by: completedResultsSort,
    page: completedCandidatesPage,
    page_size: completedCandidatesPageSize,
  };
  const withResultVersions = async (rows: CandidateResultRow[]): Promise<CandidateResultRow[]> => {
    const jdIds = [...new Set(rows.map((row) => row._jd_id).filter(Boolean))] as string[];
    if (jdIds.length === 0) return rows;
    const [versionsRes, resumeRes] = await Promise.allSettled([
      resolveJobVersionsByJdId(jdIds),
      scoringService.getResumeVersions(jdIds),
    ]);
    const jobVersionByJdId = versionsRes.status === 'fulfilled' ? rememberJobVersions(versionsRes.value) : new Map<string, number>();
    const resumeByJd = resumeRes.status === 'fulfilled' ? resumeRes.value : {};
    return rows.map((row) => {
      const byEmail = row._jd_id ? resumeByJd[row._jd_id] : undefined;
      const email = (row.candidate_email || '').trim().toLowerCase();
      return {
        ...row,
        _jd_version: jobVersionOfAssessment({ jd_id: row._jd_id, jd_version: row._jd_version }, jobVersionByJdId),
        /* A failed lookup, or a candidate never scored against this job,
           leaves it undefined — the column draws a dash, not a made-up v1. */
        _resume_version: byEmail ? byEmail[email] : undefined,
      };
    });
  };
  const completedResultsPaged = usePagedList<CandidateResultRow, AssessmentResultsPageStats, AssessmentResultsPageQuery>({
    name: 'assessment-candidate-results',
    query: completedResultsQuery,
    fetchPage: async (q) => {
      const res = await assessmentService.listResultsPage(q);
      return { items: await withResultVersions(res.items as CandidateResultRow[]), total: res.total };
    },
    fetchStats: (filters) => assessmentService.getResultsPageStats(filters),
    enabled: activeTab === 'completed-candidates'
      && listStateRestored
      && completedCandidatesSearch.query === completedCandidatesSearch.appliedQuery,
  });
  /* Every row seen is remembered, so ticks survive paging and Export /
     Download act on the rows themselves. */
  useEffect(() => {
    const rows = completedResultsPaged.items;
    if (rows.length === 0) return;
    setKnownResultRows((prev) => {
      const next = { ...prev };
      for (const row of rows) next[resultRowKey(row)] = row;
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedResultsPaged.items]);
  /* "Select all N": every row matching the search / filters, across pages —
     their keys from /results-page/ids, the rows not seen yet by id. */
  const [selectingAllResults, setSelectingAllResults] = useState(false);
  const selectAllMatchingResults = async () => {
    setSelectingAllResults(true);
    try {
      const refs = await assessmentService.getResultsPageIds({ ...completedResultsFilters, sort_by: completedResultsSort });
      const keyOf = (r: { assessment_id: string; id: string }) => `${r.assessment_id}-${r.id}`;
      const missing = refs.filter((r) => !knownResultRows[keyOf(r)]).map((r) => r.id);
      const fetched = missing.length
        ? await withResultVersions(await assessmentService.getResultsPageByInvitationIds(missing) as CandidateResultRow[])
        : [];
      setKnownResultRows((prev) => {
        const next = { ...prev };
        for (const row of fetched) next[resultRowKey(row)] = row;
        return next;
      });
      setSelectedResultKeys(new Set(refs.map(keyOf)));
    } catch (err) {
      showErrorToast(err, "Couldn't select every result");
    } finally {
      setSelectingAllResults(false);
    }
  };
  /* Refresh / Retry: re-read the page and counts from the server. */
  const loadAllCompletedCandidates = async () => {
    completedResultsPaged.refresh();
  };
  /* The Job filter's options — the JD titles that occur in the result rows,
     from the server when the panel first opens (not on landing), so the
     control never offers a value that selects nothing. */
  const [resultJobTitles, setResultJobTitles] = useState<string[] | null>(null);
  const [resultVersionOptions, setResultVersionOptions] = useState<{ job: number[]; assessment: number[] }>({ job: [], assessment: [] });
  useEffect(() => {
    if (!showCompletedCandidateFilters || resultJobTitles) return;
    let alive = true;
    assessmentService.getResultsPageFilterOptions()
      .then((opts) => {
        if (!alive) return;
        setResultJobTitles(opts.jobs || []);
        setResultVersionOptions({ job: opts.jd_versions || [], assessment: opts.assessment_versions || [] });
      })
      .catch(() => { /* the control keeps its "All jobs" choice */ });
    return () => { alive = false; };
  }, [showCompletedCandidateFilters, resultJobTitles]);
  /* A page past the end (rows gone, or a stale page) steps back once the
     total is known. */
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(completedResultsPaged.total / completedCandidatesPageSize));
    if (!completedResultsPaged.refreshing && completedResultsPaged.total > 0 && completedCandidatesPage > lastPage) {
      setCompletedCandidatesPage(lastPage);
    }
  }, [completedResultsPaged.refreshing, completedResultsPaged.total, completedCandidatesPage, completedCandidatesPageSize]);

  /* Every invitation of every assessment, for the Invitation Status tab. Same
     fan-out as the results aggregation above — list the assessments, then one
     listInvitations() per assessment in parallel — with each row stamped with
     the assessment it belongs to so the table can name it. Unfiltered on the
     request: the tab's stat cards must keep counting the whole set while the
     table is narrowed, so narrowing happens client-side over these rows. */
  /* Bumped by every load, so only the latest one's rows land — the full
     fan-out takes long enough for a 15s poll, a Refresh or a status action's
     reload to overlap it. `inviteStatusInFlightRef` counts the loads still
     running, and the poll skips a tick while it is non-zero rather than
     stacking another fan-out on top. */
  const inviteStatusSeqRef = useRef(0);
  const inviteStatusInFlightRef = useRef(0);

  /* What the server is asked for: the page, its size and the filters on
     screen. Kept in a ref (written every render) so a poll or a reload after
     a bulk action asks for what is on screen NOW, not what was there when the
     callback was made. */
  const inviteFilterKey = [
    inviteStatusFilters.status, inviteAppliedSearch.trim(), inviteStatusFilters.dateFrom,
    inviteStatusFilters.dateTo, listSortBy === 'oldest' ? 'asc' : 'desc',
    inviteStatusFilters.techMin, inviteStatusFilters.techMax, inviteStatusFilters.codingMin,
    inviteStatusFilters.codingMax, inviteStatusFilters.inviteSource, inviteStatusFilters.jdVersion,
    inviteStatusFilters.assessmentVersion,
  ].join('|');
  const inviteQueryRef = useRef({ page: 1, pageSize: 10, filterKey: '' });
  inviteQueryRef.current = { page: inviteStatusPage, pageSize: inviteStatusPageSize, filterKey: inviteFilterKey };
  const inviteServerQuery = (extra: Partial<InvitationStatusPageQuery> = {}): InvitationStatusPageQuery => ({
    page: inviteQueryRef.current.page,
    page_size: inviteQueryRef.current.pageSize,
    search: inviteAppliedSearch.trim() || undefined,
    status: inviteStatusFilters.status !== 'all' ? inviteStatusFilters.status : undefined,
    invite_date_from: inviteStatusFilters.dateFrom || undefined,
    invite_date_to: inviteStatusFilters.dateTo || undefined,
    technical_score_min: rangeNumber(inviteStatusFilters.techMin ?? ''),
    technical_score_max: rangeNumber(inviteStatusFilters.techMax ?? ''),
    coding_score_min: rangeNumber(inviteStatusFilters.codingMin ?? ''),
    coding_score_max: rangeNumber(inviteStatusFilters.codingMax ?? ''),
    invite_source: inviteStatusFilters.inviteSource === 'email' || inviteStatusFilters.inviteSource === 'resume' ? inviteStatusFilters.inviteSource : undefined,
    jd_version: rangeNumber(inviteStatusFilters.jdVersion ?? ''),
    assessment_version: rangeNumber(inviteStatusFilters.assessmentVersion ?? ''),
    sort_dir: listSortBy === 'oldest' ? 'asc' : undefined,
    ...extra,
  });

  /* The job version column for server rows: resolved from the JD rows of the
     jobs on the page, the same rule the full read applied to every row. */
  const withInviteJobVersions = async (rows: any[]): Promise<any[]> => {
    const jdIds = [...new Set(rows.map((row) => row._jd_id).filter(Boolean))] as string[];
    if (jdIds.length === 0) return rows;
    const jobVersionByJdId = rememberJobVersions(await resolveJobVersionsByJdId(jdIds));
    return rows.map((row) => ({
      ...row,
      _jd_version: jobVersionOfAssessment({ jd_id: row._jd_id, jd_version: row._jd_version }, jobVersionByJdId),
    }));
  };
  const rememberInviteRows = (rows: any[]) => {
    if (rows.length === 0) return;
    setKnownInviteRows((prev) => {
      const next = { ...prev };
      for (const row of rows) if (row?.id) next[row.id] = row;
      return next;
    });
  };

  /* One page of the tab from the server, with the chip counts. Returns false
     when this backend has no server mode (no `stats` in the answer), and the
     caller then does the full read. */
  const loadInviteStatusPage = async (silent: boolean): Promise<boolean> => {
    const seq = ++inviteStatusSeqRef.current;
    const isStale = () => seq !== inviteStatusSeqRef.current;
    inviteStatusInFlightRef.current += 1;
    const startedAt = performance.now();
    const query = inviteServerQuery({ include_stats: true });
    lastInviteFilterKeyRef.current = inviteQueryRef.current.filterKey;
    lastInvitePageKeyRef.current = `${inviteQueryRef.current.filterKey}|${query.page}|${query.page_size}`;
    if (!silent && inviteStatusRowsRef.current.length === 0) setIsLoadingInviteStatus(true);
    if (!silent) setInviteStatusError(null);
    try {
      const res = await assessmentService.listInvitationStatusPage(query);
      if (isStale()) return true;
      if (!res?.stats) {
        inviteServerUnsupportedRef.current = true;
        return false;
      }
      const rows = await withInviteJobVersions(res.items ?? []);
      if (isStale()) return true;
      setInviteServerStats(res.stats);
      setInviteServerTotal(res.total ?? 0);
      setInviteStatusRows(rows);
      rememberInviteRows(rows);
      perfNote('Assessments / Invitation Status — page loaded', startedAt);
      return true;
    } catch (err: any) {
      if (silent || isStale()) return true;
      console.error('Failed to load invitation statuses:', err);
      setInviteStatusError(err?.message || 'Failed to load invitation statuses');
      return true;
    } finally {
      inviteStatusInFlightRef.current -= 1;
      if (!isStale()) {
        setIsLoadingInviteStatus(false);
        // An unsupported server hands over to the full read, which settles it.
        if (!inviteServerUnsupportedRef.current) setInviteStatusSettled(true);
      }
    }
  };

  /* Select all: every row matching the filters, across pages — their ids
     (and jobs, for the job lock) from the server, the rows not seen yet
     fetched by id so Resend / Revoke / Export can read them. */
  const selectAllMatchingInvites = async () => {
    setSelectingAllInvites(true);
    try {
      const res = await assessmentService.listInvitationStatusPage(inviteServerQuery({ page: 1, page_size: 1, id_list: true }));
      const refs = (res.ids ?? []).filter((r) => !jobLockReason({ jd_id: r.jd_id ?? undefined }));
      const missing = refs.map((r) => r.id).filter((id) => !knownInviteRows[id]);
      for (let i = 0; i < missing.length; i += 500) {
        const chunk = missing.slice(i, i + 500);
        const got = await assessmentService.listInvitationStatusPage({ page: 1, page_size: chunk.length, ids: chunk.join(',') });
        rememberInviteRows(await withInviteJobVersions(got.items ?? []));
      }
      setSelectedInviteIds(new Set(refs.map((r) => r.id)));
      setInviteMatchingSelectable(refs.length);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not select every invitation');
    } finally {
      setSelectingAllInvites(false);
    }
  };

  /* `fromCache`: only the tab-open effect passes true (see
     loadAllCompletedCandidates). */
  const loadAllInviteStatuses = async (silent = false, fromCache = false) => {
    if (!inviteServerUnsupportedRef.current && await loadInviteStatusPage(silent)) return;
    const seq = ++inviteStatusSeqRef.current;
    const isStale = () => seq !== inviteStatusSeqRef.current;
    inviteStatusInFlightRef.current += 1;
    const startedAt = performance.now();
    // Rows already on screen: refresh behind them rather than back to a skeleton.
    if (!silent && inviteStatusRowsRef.current.length === 0) setIsLoadingInviteStatus(true);
    if (!silent) setInviteStatusError(null);
    try {
      /* The one-request invitation read goes out NOW, beside the assessment
         list below, instead of after it and the job-version resolve (it used
         to be the third serial round trip of this tab). Settled into a value
         so an early return below never leaves an unhandled rejection. */
      const allInvitesRequest = assessmentService.getAllInvitations().then(
        (rows) => ({ ok: true as const, rows }),
        () => ({ ok: false as const, rows: [] as any[] }),
      );
      /* Every assessment of every job version, paged to the end — see the same
         call in `loadAllCompletedCandidates`. */
      const items = await listAllAssessments({}, fromCache ? { reuseRecent: true } : { fresh: true });
      if (isStale()) return;
      if (items.length === 0) {
        setInviteStatusRows([]);
        return;
      }
      /* Job versions resolved from the JD rows, once for the whole set. */
      const jobVersionByJdId = rememberJobVersions(
        await resolveJobVersionsByJdId(items.map((a) => a.jd_id)),
      );
      /* Stamps an invitation with the assessment it belongs to. Used by both the
         one-request path and the per-assessment fallback below, so the rows
         are identical either way. */
      const stampInvite = (inv: any, a: any) => ({
            ...inv,
            _assessment_id: a.id,
            _assessment_short_id: a.short_id,
            _assessment_title: a.title,
            /* The job and version columns. An invitation record carries none
               of this — it knows its candidate and its assessment — but the
               fan-out is already holding the parent assessment, which has
               all four on it (AssessmentResponse), so the columns cost no
               request of their own and cannot disagree with the assessment
               they came from.

                 _jd_short_id        the human-readable Job ID, e.g. JD-014.
                 _jd_title           the job's name.
                 _jd_version         the job version the assessment was
                                     authored against — resolved from its JD
                                     ROW, since the `jd_version` number on the
                                     record is a creation-time snapshot that
                                     reads 1 for assessments authored against
                                     later versions.
                 _assessment_version the assessment's own version, which
                                     increments on each edit/publish. */
            _jd_id: a.jd_id,
            _jd_short_id: a.jd_short_id,
            _jd_title: a.jd_title,
            _jd_version: jobVersionOfAssessment(a, jobVersionByJdId),
            _assessment_version: a.version,
            /* Which rounds this assessment has. Only the score cells' "why
               is this blank" tooltip reads them — the columns themselves
               stay put, because rows here span assessments and a column
               cannot come and go per row the way the popup's can. */
            _technical_enabled: a.technical_enabled,
            _coding_enabled: a.coding_enabled,
      });
      /* ONE request for every invitation of every assessment (rows carry their
         `assessment_id`); a failure or an older backend falls through to the
         per-assessment path below, unchanged. */
      let fastRows: any[] | null = null;
      try {
        const assessmentById = new Map<string, any>(items.map((a: any) => [a.id, a]));
        const allInvites = await allInvitesRequest;
        if (isStale()) return;
        if (!allInvites.ok) throw new Error('all-invitations unavailable');
        fastRows = allInvites.rows
          .filter((inv: any) => inv.assessment_id && assessmentById.has(inv.assessment_id))
          .map((inv: any) => stampInvite(inv, assessmentById.get(inv.assessment_id)));
      } catch {
        fastRows = null;
      }

      const perAssessment = fastRows ? [fastRows] : await mapLimit(
        // Fewer in flight for a background/silent run (warm-up, poll) so a click
        // made meanwhile is not queued behind it.
        items, silent ? 3 : 6, async (a: any) => {
          /* The list already says how many invitations each assessment has (the
             same table `listInvitations` reads), so one with none costs no
             request. Most assessments are in that group. */
          if (typeof a.invitations_count === 'number' && a.invitations_count === 0) return [];
          try {
            const invitations = await collectAllPages((page, page_size) =>
              assessmentService.listInvitations(a.id, { page, page_size }),
            );
            return invitations.map((inv: any) => stampInvite(inv, a));
          } catch {
            /* One assessment's invitations being unavailable must not empty the
               tab — the rest still list. */
            return [];
          }
        },
      );
      /* One row per invitation: paging that shifts while it is being walked
         can hand the same record back twice, and it would list as two rows. */
      const seenInviteIds = new Set<string>();
      const merged = perAssessment.flat().filter((inv: any) => {
        if (!inv.id) return true;
        if (seenInviteIds.has(inv.id)) return false;
        seenInviteIds.add(inv.id);
        return true;
      });
      // Newest invite first: sent_at is the moment the recruiter cares about,
      // created_at covers a row that never made it out of the queue.
      merged.sort((x: any, y: any) => {
        const tx = new Date(x.sent_at || x.created_at || 0).getTime();
        const ty = new Date(y.sent_at || y.created_at || 0).getTime();
        return ty - tx;
      });
      if (isStale()) return;
      setInviteStatusRows(merged);
      writeListSnapshot('assessments-invite-status:rows', merged);
      perfNote('Assessments / Invitation Status — loaded', startedAt);
      /* A background poll must not yank the recruiter back to page 1 or drop
         their selection — only an explicit load does. Opening the tab
         (`fromCache`) keeps the page too: it may be the one restored on a
         return, and only a filter / search change sends it back to 1. */
      if (!silent) {
        if (!fromCache) setInviteStatusPage(1);
        // The ids just went stale; a selection pointing at them would export rows
        // the recruiter can no longer see.
        setSelectedInviteIds(new Set());
      }
    } catch (err: any) {
      if (silent || isStale()) return;
      console.error('Failed to load invitation statuses:', err);
      setInviteStatusError(err?.message || 'Failed to load invitation statuses');
      setInviteStatusRows([]);
    } finally {
      inviteStatusInFlightRef.current -= 1;
      /* Only the latest load clears the spinner; a superseded one must not
         end the newer load's, and a silent latest one may clear what a load
         it superseded had set. */
      if (!isStale()) {
        setIsLoadingInviteStatus(false);
        setInviteStatusSettled(true);
      }
    }
  };

  /* No background warm-up of the other tabs: it re-read the assessment list
     four more times (all / published / draft / archived) plus every result and
     every invitation on each visit, whether or not those tabs were opened.
     Each tab loads its own data when opened (and shows its remembered
     snapshot meanwhile). */

  /* Waits for the restore, so a return's first read asks for the restored
     page, search and filters (and records them as the baseline the
     filter-change effect below compares with) rather than the defaults. */
  useEffect(() => {
    if (activeTab !== 'invitation-status' || !listStateRestored) return;
    loadAllInviteStatuses(false, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, listStateRestored]);
  /* The search box asks the server 300 ms after the last keystroke. */
  useEffect(() => {
    const t = window.setTimeout(() => setInviteAppliedSearch(inviteStatusFilters.search), 300);
    return () => window.clearTimeout(t);
  }, [inviteStatusFilters.search]);
  /* Server mode: a new page, page size or filter asks for that page. A filter
     change goes back to page 1 and drops the selection (it may tick rows the
     new filter hides) before asking. */
  useEffect(() => {
    if (activeTab !== 'invitation-status' || inviteServerStats === null) return;
    if (inviteFilterKey !== lastInviteFilterKeyRef.current) {
      lastInviteFilterKeyRef.current = inviteFilterKey;
      setSelectedInviteIds(new Set());
      setInviteMatchingSelectable(null);
      if (inviteStatusPage !== 1) {
        setInviteStatusPage(1);
        return;
      }
    }
    if (`${inviteFilterKey}|${inviteStatusPage}|${inviteStatusPageSize}` === lastInvitePageKeyRef.current) return;
    void loadInviteStatusPage(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, inviteServerStats === null, inviteFilterKey, inviteStatusPage, inviteStatusPageSize]);
  /* Candidates open, start and finish on their own, so the tab polls quietly
     instead of waiting for a page refresh. Skipped while the browser tab is
     hidden. */
  useTrackerPoll(activeTab === 'invitation-status', () => {
    if (inviteStatusInFlightRef.current === 0) return loadAllInviteStatuses(true);
  });

  /* Topic settings (which sections Create offers) — read the first time the
     Create view opens rather than on every landing. */
  const topicsLoadedRef = useRef(false);
  useEffect(() => {
    if (!showCreation || topicsLoadedRef.current) return;
    topicsLoadedRef.current = true;
    api.get('/assessments/settings/topics', { timeout: 20000 })
      .then((res) => { if (res.data) setTopicSettings(res.data); })
      .catch((error) => {
        topicsLoadedRef.current = false;
        console.log('[TalentFlow] Failed to load topic settings:', error);
      });
  }, [showCreation]);

  // FIX-004: Auto-open creation view inline if requested via props
  useEffect(() => {
    if (autoOpenCreate) {
      // Open inline creation view instead of navigating
      setShowCreation(true);
      console.log('[TalentFlow] Auto-opening assessment creation for JD:', preSelectedJdId, preSelectedJdTitle);
    }
  }, [autoOpenCreate, preSelectedJdId, preSelectedJdTitle]);

  /* The create flow is inline (no route of its own), so `?create=true` names
     it on the URL while it is open — a refresh reopens it instead of landing
     on the list — and comes off (with its jd_id / jd_title) when it closes, so
     a later refresh doesn't reopen it. Until a flow requested by the URL has
     actually opened, its params are left alone. Only the address changes. */
  const creationShownRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (showCreation) creationShownRef.current = true;
    const url = new URL(window.location.href);
    if (url.pathname !== '/recruitment/assessments') return;
    const inUrl = url.searchParams.get('create') === 'true';
    if (showCreation && !inUrl) {
      url.searchParams.set('create', 'true');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    } else if (!showCreation && inUrl && (creationShownRef.current || !autoOpenCreate)) {
      ['create', 'jd_id', 'jd_title'].forEach((k) => url.searchParams.delete(k));
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, [showCreation, autoOpenCreate]);

  // Load all data in parallel on mount (faster than 3 separate useEffects)
  useEffect(() => {
    const loadAllData = async () => {
      // Remembered stats are already on screen: refresh without the placeholder.
      if (readListSnapshot('assessments:stats') === null) setIsLoadingStats(true);

      // Everything below reads `.value` off three settled results and writes
      // several pieces of state, ending in `setIsLoadingStats(false)`. That
      // final call used to sit bare at the end of the function: an unexpected
      // shape from any one of the three responses (e.g. `getStats()`
      // resolving with an empty body) threw synchronously, and since nothing
      // called this with a `.catch()`, the throw silently aborted the whole
      // function — leaving the four stat cards on "..." and the quota pill on
      // "Loading..." forever, with only an "Uncaught (in promise)" console
      // warning to show for it. try/finally guarantees the loading state
      // always clears, however any individual branch below behaves.
      try {
        // Run all API calls in parallel for faster loading. `Promise.allSettled`
        // only ever resolves once every one of these has settled — the shared
        // axios client (lib/services/api.ts) carries no default timeout, so a
        // single leg that stalls on the server (a slow DB session, a stuck
        // external quota lookup) left the whole page waiting forever with no
        // way to recover short of a manual reload. A bounded timeout on each
        // call turns "hangs forever" into "fails after 20s", which the
        // existing per-branch fallbacks below already handle correctly.
        const STATS_TIMEOUT_MS = 20000;
        /* Stats only. The topic settings are read when Create opens (below):
           nothing on the list landing shows them. */
        const [statsResult] = await Promise.allSettled([
          assessmentService.getStats({ timeout: STATS_TIMEOUT_MS }),
        ]);

        // Process stats. Guarded against a fulfilled-but-empty/malformed body
        // (`response` falsy) — the fields below used to be read off it
        // unconditionally, which crashed this function before it ever reached
        // the quota block or the final `setIsLoadingStats(false)`.
        if (statsResult.status === 'fulfilled' && statsResult.value) {
          const response = statsResult.value;
          const freshStats = {
            total_assessments: response.total_assessments,
            total_jobs_with_assessments: response.total_jobs_with_assessments || 0,
            total_ever_created: response.total_ever_created || response.total_assessments,
            total_deleted: response.total_deleted || 0,
            active_assessments: response.active_assessments,
            draft_assessments: response.draft_assessments || 0,
            archived_assessments: response.archived_assessments || 0,
            total_candidates_tested: response.total_candidates_tested || 0,
            total_unique_candidates: response.total_unique_candidates,
            total_invitations: response.total_invitations || 0,
            total_candidates_completed: response.total_candidates_completed || 0,
            average_pass_rate: response.average_pass_rate,
            average_score: response.average_score,
            units_consumed: response.units_consumed || 0,
          };
          setStats(freshStats);
          writeListSnapshot('assessments:stats', freshStats);
          /* No people count from the server: count them here, one per
             candidate email across every completed result (one request). */
          if (response.total_unique_candidates == null) {
            assessmentService.getAllResults()
              .then((rows) => setUniqueEmailsAssessed(countCandidateEmails(rows)))
              .catch(() => setUniqueEmailsAssessed(undefined));
          }
          console.log('[TalentFlow] Loaded assessment stats from API');
        } else {
          console.log(
            '[TalentFlow] Failed to load stats:',
            statsResult.status === 'rejected' ? statsResult.reason : 'empty response'
          );
        }

        // Quota (AS units) comes from the shared QuotaContext via useModuleQuota.

      } catch (error) {
        console.error('[TalentFlow] loadAllData failed unexpectedly:', error);
      } finally {
        // Always clears, whatever happened above — see the comment at the top
        // of this function for why that used to not be guaranteed.
        setIsLoadingStats(false);
      }
    };

    loadAllData();
  }, []);

  useEffect(() => {
    if (activeTab === 'invitation-status' || activeTab === 'settings') {
      return;
    }
    /* All / Active / Draft / Archived page on the server (AllAssessmentsTable,
       one page per request); what their row menus need is read for the jobs on
       screen (`loadAssessmentsForVisibleJobs`), not by downloading every
       assessment on landing. */
    /* Results pages its own rows on the server (GET /assessments/results-page)
       with every label it shows — it needs no assessment list either. */
    if (isFlatAssessmentTab(activeTab) || activeTab === 'jobs' || activeTab === 'completed-candidates') {
      setIsLoading(false);
      return;
    }
    loadAssessmentsPage(assessmentCurrentPage, 'tab');
    // The advanced filters belong here too: turning one on switches the loader
    // between "one server page" and "the whole result set", and without the
    // dependency that switch never happened.
    // Not the page or the page size: the loader always fetches the whole set
    // and the list pages it in the browser (`visibleAssessments`), so paging
    // used to refetch everything just to slice it differently.
  }, [activeTab, preSelectedJdId,
      filterType, filterCreatedBy, filterCreatedFrom, filterCreatedTo]);

  // The hook's `onChange` covers query/filter changes; this handles the rest.
  /* Not when the restore puts the saved tab / rows-per-page back (back from a
     detail page or from Results), so the returned page stands; the first real
     change resets to page 1 as usual. */
  useResetPageOnChange([pageResetKey], () => setAssessmentCurrentPage(1), listStateRestored);


  useEffect(() => {
    if (activeTab === 'settings') {
      if (settingsSubTab === 'proctoring') {
        loadProctoringData();
      } else if (settingsSubTab === 'topics') {
        loadTopicSettings();
      }
    }
  }, [activeTab, settingsSubTab]);

  const loadTopicSettings = async () => {
    setIsLoadingTopics(true);
    setTopicsError(null);
    try {
      const response = await api.get('/assessments/settings/topics');
      if (response.data) {
        setTopicSettings(response.data);
      }
    } catch (error: any) {
      console.error('Failed to load topic settings:', error);
      // Use defaults if API fails (settings might not exist yet)
      if (error.response?.status !== 404) {
        setTopicsError('Failed to load topic settings');
      }
    } finally {
      setIsLoadingTopics(false);
    }
  };

  const updateTopicSettings = async (updates: Partial<TopicSettings>) => {
    const keys = Object.keys(updates);
    setSavingTopicsKeys(prev => new Set([...prev, ...keys]));
    setTopicsError(null);

    const previousSettings = topicSettings;
    setTopicSettings({ ...topicSettings, ...updates });

    try {
      const response = await api.put('/assessments/settings/topics', { ...topicSettings, ...updates });
      if (response.data) {
        setTopicSettings(response.data);
      }
    } catch (error) {
      console.error('Failed to update topic settings:', error);
      setTopicsError('Failed to save settings');
      setTopicSettings(previousSettings);
    } finally {
      setSavingTopicsKeys(prev => {
        const next = new Set(prev);
        keys.forEach(k => next.delete(k));
        return next;
      });
    }
  };

  // Load proctoring settings and events from API.
  // Settings and events load independently so the toggles paint as soon as
  // the (fast) settings call returns; the recent-events list is the slow
  // part and fills in afterwards.
  const loadProctoringData = async () => {
    setIsLoadingProctoring(true);
    setProctoringError(null);
    try {
      const settings = await proctoringService.getSettings();
      setProctoringSettings(settings);
    } catch (error) {
      console.error('Failed to load proctoring settings:', error);
      setProctoringError('Failed to load proctoring settings');
    } finally {
      setIsLoadingProctoring(false);
    }

    setIsLoadingProctoringEvents(true);
    try {
      const events = await proctoringService.getEvents({ page_size: 10 });
      setProctoringEvents(events.items);
      setProctoringEventsTotal(events.total);
      setFlaggedCount(events.flagged_attempts);
    } catch (error) {
      console.error('Failed to load proctoring events:', error);
    } finally {
      setIsLoadingProctoringEvents(false);
    }
  };

  const updateProctoringSettings = async (updates: Partial<ProctoringSettings>) => {
    // Proctoring is an assessment setting: Assessments "Edit" (2026-11-10;
    // the toggles were open to every role, Viewer included).
    if (!proctoringSettings || !canUpdateAssessment) return;

    const keys = Object.keys(updates);
    setSavingProctoringKeys(prev => new Set([...prev, ...keys]));
    setProctoringError(null);

    const previousSettings = proctoringSettings;
    setProctoringSettings({ ...proctoringSettings, ...updates });

    try {
      const updated = await proctoringService.updateSettings(updates);
      setProctoringSettings(updated);
    } catch (error) {
      console.error('Failed to update proctoring settings:', error);
      setProctoringError('Failed to save settings');
      setProctoringSettings(previousSettings);
    } finally {
      setSavingProctoringKeys(prev => {
        const next = new Set(prev);
        keys.forEach(k => next.delete(k));
        return next;
      });
    }
  };

  // Use API assessments only (no local state needed - all assessments are saved to DB)
  const assessments = apiAssessments;

  // Handle edit assessment - redirect to config page instead of modal
  const handleEditAssessment = (assessment: any) => {
    // Block edits once the assessment is published AND candidates have
    // been invited. Editing after invites would diverge questions across
    // candidates and break fairness. Buttons are also visually disabled
    // in the dropdowns for this case; this is the last-line defence for
    // any caller that bypasses the dropdown (e.g. AssessmentDetailsView's
    // onEdit callback or future code paths).
    const inviteCount = assessment.invitations_count || assessment.candidates || 0;
    if (assessment.status === 'Active' && inviteCount > 0) {
      toast.warning(`Cannot edit — assessment is published and ${inviteCount} candidate(s) have been invited. Please clone it as a new draft instead.`);
      return;
    }
    // A Disabled / Archived job version takes no edits — the menu's job lock.
    const editJobLock = jobLockReason(assessment);
    if (editJobLock) {
      toast.error(editJobLock);
      return;
    }

    // Redirect to the assessment creation page with edit mode
    router.push(`/recruitment/assessments/create?step=configure&jd_id=${assessment.jd_id}&edit=${assessment.id}`);
  };

  /**
   * Open ONE assessment on the page its OWN status calls for.
   *
   * A Draft opens the draft page — the configure form it was left in, ready to
   * be finished and published. Anything else opens the details page.
   *
   * One helper because the rule was previously written into the grid card's
   * click handler alone, and the version panel's rows pushed straight at
   * `/recruitment/assessments/<id>` for every row they carried. A Draft
   * clicked there landed on the published details page: invitations, analytics
   * and results for an assessment that has none of them, and no way to carry
   * on editing it. Status is read per ROW, never from the card or the lineage
   * it sits in, so a Draft and a Published assessment on the same job version
   * open their own pages.
   */
  const openAssessment = (assessment: { id: string; status?: string; jd_id?: string }) => {
    if (assessment.status === 'Draft') {
      if (!canUpdateAssessment) {
        toast.error('You do not have permission to edit assessments');
        return;
      }
      /* No `jd_id`, no draft page to open — the configure form is scoped to a
         job. Falls through to the details page rather than pushing a URL that
         cannot resolve. */
      if (assessment.jd_id) {
        handleEditAssessment(assessment);
        return;
      }
    }
    router.push(`/recruitment/assessments/${assessment.id}`);
  };

  // Refresh the shared quota (header, this page and AI Interview update together).
  const reloadQuota = async () => {
    try {
      await refreshQuota();
    } catch {
    }
  };

  const reloadStats = async () => {
    try {
      const statsResponse = await assessmentService.getStats();
      setStats({
        total_assessments: statsResponse.total_assessments,
        total_jobs_with_assessments: statsResponse.total_jobs_with_assessments || 0,
        total_ever_created: statsResponse.total_ever_created || statsResponse.total_assessments,
        total_deleted: statsResponse.total_deleted || 0,
        active_assessments: statsResponse.active_assessments,
        draft_assessments: statsResponse.draft_assessments || 0,
        archived_assessments: statsResponse.archived_assessments || 0,
        total_candidates_tested: statsResponse.total_candidates_tested || 0,
        total_unique_candidates: statsResponse.total_unique_candidates,
        total_invitations: statsResponse.total_invitations || 0,
        total_candidates_completed: statsResponse.total_candidates_completed || 0,
        average_pass_rate: statsResponse.average_pass_rate,
        average_score: statsResponse.average_score,
        units_consumed: statsResponse.units_consumed || 0,
      });
      // As on the first load: no people count from the server, count emails here.
      if (statsResponse.total_unique_candidates == null) {
        assessmentService.getAllResults()
          .then((rows) => setUniqueEmailsAssessed(countCandidateEmails(rows)))
          .catch(() => setUniqueEmailsAssessed(undefined));
      }
    } catch (error) {
      console.log('[TalentFlow] Failed to reload stats:', error);
    }
  };

  const reloadAssessments = async () => {
    // The Active tab's table keeps its own rows — have it refetch too.
    setFlatTableReloadSignal((n) => n + 1);
    try {
      /* The Completed metric is counted from candidate records, so a reload has
         to recount rather than redraw what it counted last time: a candidate
         finishing an assessment is exactly the change this refresh is for, and
         it moves no field on the assessment rows themselves. Dropping the cache
         and remounting the loader is what makes it ask again. The dropped
         counts stay on screen until their recount lands. */
      setPreviousCompletedCandidates((previous) => ({ ...previous, ...completedCandidatesByAssessment }));
      setCompletedCandidatesByAssessment({});
      setUncountedCompletedIds(new Set());
      setCompletedCandidatesGeneration((generation) => generation + 1);
      if (isFlatAssessmentTab(activeTab) || activeTab === 'jobs') {
        /* The paged list re-reads its page (the write cleared the list cache;
           the flat table also gets the signal above) and reports its rows
           again; their jobs are then re-read rather than every assessment. */
        loadedVisibleJobsRef.current.clear();
        if (activeTab === 'jobs') totalJobsPaged.refresh();
      } else {
        await loadAssessmentsPage(assessmentCurrentPage);
      }
      await Promise.all([reloadStats(), reloadQuota()]);
    } catch (error) {
      console.log('[TalentFlow] Failed to reload assessments:', error);
    }
  };


  /**
   * After a status action SUCCEEDS (Activate, Unarchive, Archive, Pause,
   * Delete): put the outcome on screen at once, then re-read.
   *
   * `reloadAssessments` alone left the Assessment Versions table behind: that
   * table renders the lineage cache (`assessmentLineages`), which is only ever
   * forced after an ADD, so an unarchived version kept its Archived badge and
   * its Unarchive menu until the page was reloaded. So the record is patched,
   * from the API's own reply, in both places it lives — every cached lineage
   * row and the list row — and then the list, its counts and every cached
   * lineage (plus the jds-with-assessments index, which ignores archived ones)
   * are re-read from the server, as the clone flow does. Called only after the
   * request resolves, so a failed action leaves the screen as it was.
   */
  const syncAssessmentAfterStatusChange = async (
    assessmentId: string,
    /** The API's reply to the status write, or `null` when the record is gone. */
    updated: { status?: string } | null,
  ) => {
    if (updated === null) {
      setAssessmentLineages(prev => Object.fromEntries(
        Object.entries(prev).map(([key, rows]) => [key, rows.filter(row => row.id !== assessmentId)]),
      ));
      setApiAssessments(prev => prev.filter(a => a.id !== assessmentId));
    } else if (updated.status) {
      const rawStatus = updated.status;
      setAssessmentLineages(prev => Object.fromEntries(
        Object.entries(prev).map(([key, rows]) => [
          key,
          rows.map(row => (row.id === assessmentId ? { ...row, status: rawStatus } : row)),
        ]),
      ));
      /* The list holds MAPPED records, so the reply's status goes through the
         list's own mapper rather than a second copy of its wording. */
      const status = mapAssessmentFromApi({ status: rawStatus }, 0).status;
      setApiAssessments(prev => prev.map(a => (a.id === assessmentId ? { ...a, status } : a)));
    }
    await Promise.all([reloadAssessments(), refreshAssessmentExistence()]);
  };

  // FIX-004: Check quota before opening creation view (inline instead of navigation)
  const handleOpenCreation = async () => {
    if (isUnlimited) {
      setShowCreation(true);
      return;
    }

    // Check if quota is available (use availableUnits from API)
    if (availableUnits !== null && availableUnits <= 0) {
      unitsToast.refused('No Assessment units left — add units to create or send assessments.', { navigate: router.push });
      return;
    }

    // FIX-004: Open inline creation view instead of navigating
    setShowCreation(true);
  };

  const handleCreateAssessment = async (assessment: any) => {
    // Don't add to local list - assessment is already saved to DB
    // Just close the creation view and reload from API
    setShowCreation(false);

    /* Land on the tab that actually LISTS what was just saved, not on the
       summary cards the flow was opened from. The recruiter has just made a
       thing and the next question is "where is it".

       A publish goes to All Assessments — the same state the Total Assessments
       card selects, so that card reads as active too.

       A DRAFT goes to Total Jobs — the job list, one row per job with View
       Versions. A draft loses to any non-draft version of the same job
       (`collapseByLineage`), so it can sit behind its job's row rather than
       be one; the focus effect finds that row, opens its View Versions with
       the draft selected and its job version expanded, moves to its page and
       scrolls to it.

       The standalone /assessments/create route arrives at the same place by
       URL (`?tab=jobs&focus=<id>`) since it navigates rather than closing in
       place. */
    const isDraft = String(assessment?.status || '').toLowerCase() === 'draft';
    /* A publish opens All Assessments fresh (no saved search / filters / page
       from an earlier visit) so the new assessment is in view. */
    if (!isDraft) {
      try { window.sessionStorage.removeItem('listState:assessments-table:all'); } catch { /* ignore */ }
    }
    openAssessmentsList(isDraft ? 'jobs' : 'all');
    if (isDraft && assessment?.id) {
      setPendingFocusAssessmentId(String(assessment.id));
    }

    /* Reload the list to pick up the new assessment — and, with it, everything
       that decides a job version's action. The new assessment is what turns
       its version from Create Assessment to View Assessment, so leaving those
       sources stale would keep offering Create for a version that now has one. */
    await Promise.all([
      reloadAssessments(),
      refreshAssessmentExistence(assessment?.jd_id),
    ]);

    // No charge here. Assessment units are charged by the backend, one per
    // candidate start ("assessment_start"). Recording another unit at creation
    // billed every assessment one extra AS unit.
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    // Find the assessment to check if candidates have started
    const assessment = assessments.find((a: any) => a.id === assessmentId);
    if (assessment && (assessment.completed_count > 0 || assessment.invitations_count > 0)) {
      toast.error('Cannot delete — candidates have already been invited to this assessment');
      setOpenMenuId(null);
      return;
    }
    const deleteJobLock = await checkAssessmentJobLock(
      apiAssessments.find((a) => a.id === assessmentId)?.jd_id ?? assessment?.jd_id,
    );
    if (deleteJobLock) {
      toast.error(deleteJobLock);
      setOpenMenuId(null);
      return;
    }

    if (!await confirmDelete({
      jobShortId: assessment?.jd_short_id,
      jobTitle: assessment?.jd_title || assessment?.title || 'Untitled',
      jobVersion: assessment?.jd_version,
      version: assessment?.version,
      createdAt: assessment?.created_at,
      createdBy: assessment?.created_by_name,
    })) return;

    try {
      await assessmentService.delete(assessmentId);
      setOpenMenuId(null);
      // Off the screen at once, then reload from API
      await syncAssessmentAfterStatusChange(assessmentId, null);
    } catch (error) {
      console.error('Failed to delete assessment:', error);
      showErrorToast(error, "Couldn't delete assessment");
      setOpenMenuId(null);
    }
  };

  const handlePauseAssessment = async (assessmentId: string) => {
    if (!await dialog.confirm({ title: 'Pause Assessment', message: 'Are you sure you want to pause this assessment?', variant: 'warning', confirmText: 'Pause' })) return;

    try {
      const updated = await assessmentService.update(assessmentId, { status: 'closed' as any });
      setOpenMenuId(null);
      await syncAssessmentAfterStatusChange(assessmentId, updated);
    } catch (error) {
      console.error('Failed to pause assessment:', error);
      showErrorToast(error, "Couldn't pause assessment");
      setOpenMenuId(null);
    }
  };

  // Open the clone confirmation modal. The recruiter then publishes and
  // invites the new version's candidates manually via the normal invite flow.
  // If the lineage is already at MAX_ASSESSMENT_VERSIONS, show a max-reached
  // popup instead of opening the duplicate confirmation.
  const handleOpenCloneModal = async (assessment: any) => {
    /* First: the linked job version, read fresh — an Archived / Disabled one
       takes no new version, whatever the menu could see when it opened. */
    const jobLock = await checkAssessmentJobLock(assessment.jd_id);
    if (jobLock) {
      await dialog.alert({ title: 'Cannot duplicate this assessment', message: jobLock, variant: 'warning' });
      return;
    }
    /* Re-read the lineage before deciding, rather than trusting whatever the
       menu's own gate could see.

       The menu greys Duplicate out from the same count, but that count can be
       short: with no panel yet opened for this JD it falls back to the loaded
       list, which is filtered by the active tab — on the Active tab the
       drafts were never fetched, so a lineage sitting at the cap can still
       look like it has room. This fetch is the unfiltered lineage, so the cap
       is checked against every version that actually exists at the moment of
       the click. It also lands the rows the versions table will render, so
       the duplicate that follows has nothing left to load. */
    const lineage = assessment.jd_id
      ? await loadAssessmentLineage(assessment.jd_id, true)
      : undefined;
    if (isVersionCapReached(assessment, lineage)) {
      await dialog.alert({
        title: 'Maximum versions reached',
        message: `All ${MAX_ASSESSMENT_VERSIONS} versions are used (the maximum allowed): ${
          jobVersionRows(assessment, lineage)
            .slice()
            .sort((a: any, b: any) => (Number(a.version) || 1) - (Number(b.version) || 1))
            .map((v: any) => `V${Number(v.version) || 1} (${assessmentStatusLabel(v.status)})`)
            .join(', ')
        }. Archived versions count too — delete a version before duplicating again.`,
        variant: 'warning',
      });
      return;
    }
    const versionBlocked = latestVersionBlockedReason(assessment, lineage);
    if (versionBlocked) {
      await dialog.alert({ title: 'Cannot duplicate this version', message: versionBlocked, variant: 'warning' });
      return;
    }
    // Only one draft may exist per lineage at a time — offer to open the
    // existing one instead of minting a second (the backend blocks this
    // too, but checking here avoids the round trip and gives the recruiter
    // a direct way into the draft they should be using).
    const pendingDraft = findPendingDraftVersion(assessment, lineage);
    if (pendingDraft) {
      setPendingDraftConflict({ target: assessment, draft: pendingDraft });
      return;
    }
    setCloneTargetAssessment(assessment);
  };

  const handleConfirmClone = async () => {
    if (!cloneTargetAssessment || isCloning) return;
    setIsCloning(true);
    /* Read off the target BEFORE the await: `setCloneTargetAssessment(null)`
       below clears the state, and the lineage refresh needs the JD the clone
       was made under. */
    const clonedFromJdId: string | undefined = cloneTargetAssessment.jd_id;
    try {
      const response = await assessmentService.clone(cloneTargetAssessment.id);
      /* Both halves of what is on screen, refreshed together and awaited, so
         the new version is there before the toast says it was created:

           - the lineage cache, FORCED past its cache hit, because that cache
             is what the open Assessment Versions table renders. Without the
             force the table kept its pre-click rows and only a page reload
             showed the new one.
           - the list itself, which owns the version counts the cap is read
             against and the totals on each card.

         The Main Assessment List row is unaffected by design: the clone is a
         Draft, and `collapsedAssessments` keeps a lineage represented by its
         non-draft version, so the row keeps its name, stage and Active
         status, and the panel it has open stays keyed to the same id. */
      await Promise.all([
        refreshAssessmentExistence(clonedFromJdId),
        reloadAssessments(),
      ]);
      toast.success(`Assessment duplicated: "${response.cloned_title}"`);
      setCloneTargetAssessment(null);
      // Take the recruiter straight into the new draft's edit form instead
      // of leaving them to find it themselves in the JD's version panel.
      handleEditAssessment({
        id: response.cloned_id,
        jd_id: clonedFromJdId,
        status: 'Draft',
        invitations_count: 0,
      });
    } catch (error: any) {
      console.error('Failed to duplicate assessment:', error);
      showErrorToast(error, "Couldn't duplicate assessment");
    } finally {
      setIsCloning(false);
    }
  };

  // Open the revoke confirmation modal. Fetch eligible count so the
  // recruiter sees exactly how many links will be invalidated.
  const handleOpenRevokeModal = async (assessment: any) => {
    const jobLock = await checkAssessmentJobLock(assessment?.jd_id);
    if (jobLock) {
      await dialog.alert({ title: 'Cannot revoke invites', message: jobLock, variant: 'warning' });
      return;
    }
    /* Count (and, for one link, whose it is) BEFORE opening: opening first
       drew the many-links popup and then swapped it for the one-candidate
       popup when the email landed — a visible flash. */
    let count: number | null = null;
    let oneEmail: string | null = null;
    try {
      count = await assessmentService.getRevokableInvitationsCount(assessment.id);
      if (count === 1) {
        /* Which candidate: the one invite the revoke would take — same rule. */
        const res = await assessmentService.listInvitations(assessment.id, { page: 1, page_size: 200 }).catch(() => null);
        oneEmail = res?.items?.find(isBulkRevocable)?.candidate_email || null;
      }
    } catch (err) {
      console.error('Failed to fetch revokable count:', err);
      count = null;
    }
    setRevokeCount(count);
    setRevokeOneEmail(oneEmail);
    setRevokeTargetAssessment(assessment);
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTargetAssessment || isRevoking) return;
    setIsRevoking(true);
    const revokedId = revokeTargetAssessment.id;
    try {
      const result = await assessmentService.revokePendingInvitations(revokedId);
      // SYNCHRONOUSLY add to the ref before the await so the mapper inside
      // reloadAssessments() sees it. Then bump the tick to force a re-render.
      // This guarantees the seal survives the upcoming refetch even when the
      // backend hasn't been redeployed with the has_revoked_invites flag.
      // Persist to sessionStorage so the seal also survives component
      // unmount/remount (user navigating away to another module and back).
      locallyRevokedIdsRef.current.add(revokedId);
      persistLocallyRevokedIds();
      setRevokedTick(t => t + 1);
      // Also patch the current state directly so the seal flips BEFORE the
      // refetch round-trip completes.
      setApiAssessments(prev => prev.map(a =>
        a.id === revokedId
          ? { ...a, has_revoked_invites: true }
          : a
      ));
      await Promise.all([reloadAssessments(), refreshInviteSurfaces(true)]);
      toast.success(
        result.revoked_count > 0
          ? `Revoked ${result.revoked_count} pending invite link(s).`
          : 'No pending invites to revoke.'
      );
      setRevokeTargetAssessment(null);
    } catch (error) {
      console.error('Failed to revoke pending invites:', error);
      showErrorToast(error, "Couldn't revoke pending invites");
    } finally {
      setIsRevoking(false);
    }
  };

  const handleActivateAssessment = async (assessmentId: string) => {
    try {
      const updated = await assessmentService.publish(assessmentId);
      setOpenMenuId(null);
      await syncAssessmentAfterStatusChange(assessmentId, updated);
    } catch (error) {
      console.error('Failed to activate assessment:', error);
      showErrorToast(error, "Couldn't activate assessment");
      setOpenMenuId(null);
    }
  };

  /* Unarchive — the All Assessments table's and the details page's, as is:
     the dedicated /{id}/unarchive endpoint, which restores the status the
     assessment held right before it was archived, gated on the Archive
     permission, same toast. Archived rows get this instead of Activate. */
  const handleUnarchiveAssessment = async (assessmentId: string) => {
    if (!canArchiveAssessment) {
      toast.error('You do not have permission to unarchive assessments');
      return;
    }
    const unarchiveJobLock = await checkAssessmentJobLock(apiAssessments.find((a) => a.id === assessmentId)?.jd_id);
    if (unarchiveJobLock) {
      toast.error(unarchiveJobLock);
      setOpenMenuId(null);
      return;
    }
    try {
      const updated = await assessmentService.unarchive(assessmentId);
      toast.success('Assessment restored to Active');
      setOpenMenuId(null);
      await syncAssessmentAfterStatusChange(assessmentId, updated);
    } catch (error) {
      console.error('Failed to unarchive assessment:', error);
      showErrorToast(error, "Couldn't unarchive assessment");
      setOpenMenuId(null);
    }
  };

  const handleArchiveAssessment = async (assessmentId: string) => {
    const target = apiAssessments.find((a) => a.id === assessmentId);
    const jobLock = await checkAssessmentJobLock(target?.jd_id);
    if (jobLock) {
      await dialog.alert({ title: 'Cannot archive this assessment', message: jobLock, variant: 'warning' });
      return;
    }
    if (!await confirmArchive({
      title: `${target?.jd_title || target?.title || 'Untitled'} - Assessment`,
      version: target?.version,
      createdAt: target?.created_at,
      durationMinutes: target?.duration_minutes,
    })) return;

    try {
      const updated = await assessmentService.archive(assessmentId);
      setOpenMenuId(null);
      await syncAssessmentAfterStatusChange(assessmentId, updated);
    } catch (error) {
      console.error('Failed to archive assessment:', error);
      showErrorToast(error, "Couldn't archive assessment");
      setOpenMenuId(null);
    }
  };

  const handleTrackInvites = async (assessment: any) => {
    /* Loading from the very first paint. The popup opens with no rows (the
       close handler clears them), and the effect that fetches them runs AFTER
       that paint - so for one frame the body rendered "No invitations found",
       which is both wrong and a third height for the dialog to pass through on
       the way in: empty state, then spinner, then table. Declaring the load
       here collapses that to one. */
    setIsLoadingInvitations(true);
    // One assessment - the popup's original scope. Cleared explicitly so a
    // per-assessment Track after a job-wide one is not still job-scoped.
    setTrackingJob(null);
    setSelectedAssessmentForTracking({ ...assessment, _job_version: jobVersionOfAssessment(assessment, jobVersionByJdIdRef.current) });
    setShowTrackInvitesModal(true);
    setTrackingFilters(EMPTY_INVITE_FILTERS);
    setTrackingCurrentPage(1);
  };

  /**
   * Track for a whole JOB, from a Job List row — the same popup, reading every
   * assessment of the job rather than one, with each row stating which job
   * version its assessment belongs to.
   *
   * The job's assessments are resolved here, once, before the popup opens, by
   * the SAME retrieval the version panel uses — the full Job Opening → Job
   * Version → Assessment walk, one request per job version, deduped by
   * assessment id. The row's own assessment stands in if that comes back empty,
   * so Track always opens on something.
   *
   * It used to fall back to `list({ jd_id })` for the row's own JD row whenever
   * the lineage cache was cold — which is the normal case, since Track can be
   * clicked without ever expanding the row's version panel. That request answers
   * for ONE job version, so every assessment authored against a sibling version
   * was missing from the popup, and with it every candidate invited from those
   * assessments. The cache is still consulted first, but a miss now loads the
   * whole hierarchy rather than a slice of it.
   */
  const handleTrackJob = async (assessment: any) => {
    const jdId = assessment?.jd_id;
    if (!jdId) return;
    /* Same reason as `handleTrackInvites`: the popup must open on its loader,
       not on a momentary "No invitations found". */
    setIsLoadingInvitations(true);
    /* The hierarchy, from the cache or freshly walked. `loadAssessmentLineage`
       fills both caches, so reopening Track — or expanding the row's version
       panel afterwards — is free and shows the same set. */
    if (!jobHierarchyRef.current.has(jdId)) await loadAssessmentLineage(jdId);
    const hierarchy = jobHierarchyRef.current.get(jdId);
    const rows: any[] = hierarchy?.assessments ?? assessmentLineages[jdId] ?? [];
    /* Which version each row belongs to. The hierarchy already resolved it; a
       hierarchy that failed to load leaves the accumulated map, and one lineage
       lookup for the rows we do have is enough to fill it — the popup must
       never fall back to the rows' own `jd_version`, which reads 1 for every
       assessment authored against a later version. */
    if (!hierarchy) {
      rememberJobVersions(
        await resolveJobVersionsByJdId([jdId, ...rows.map((row) => row?.jd_id)]),
      );
    }
    /* Each job version's own Disabled/Archived status, so a sibling version
       never shown on this page's own assessment list still locks its rows'
       Resend/Revoke correctly — `jobVersionStatusById` is otherwise only
       filled for the jd_ids `apiAssessments` itself points at. */
    const jdIdsInScope = Array.from(new Set(
      [jdId, ...rows.map((row) => row?.jd_id)].filter(Boolean),
    )) as string[];
    const missingStatusIds = jdIdsInScope.filter((id) => !(id in jobVersionStatusById));
    if (missingStatusIds.length > 0) {
      try {
        const lineages = await loadJobVersionLineages(missingStatusIds);
        setJobVersionStatusById((prev) => ({ ...prev, ...jobVersionStatusesFrom(lineages) }));
      } catch {
        // best effort — the per-row lock falls back to whatever is cached
      }
    }
    setTrackingJob({
      jobId: assessment.jd_short_id,
      jobTitle: assessment.job?.title || stripVersionFromTitle(assessment.title),
      jdId,
      assessments: rows.length ? rows : [assessment],
      /* A snapshot, so a later job's lineage landing in the shared ref cannot
         change what this popup is showing under the user. */
      jobVersionByJdId: new Map(
        hierarchy ? [...jobVersionByJdIdRef.current, ...hierarchy.jobVersionByJdId] : jobVersionByJdIdRef.current,
      ),
    });
    setSelectedAssessmentForTracking(assessment);
    setTrackingFilters(EMPTY_INVITE_FILTERS);
    setTrackingCurrentPage(1);
    setTrackingSelectedIds(new Set());
    setShowTrackInvitesModal(true);
  };

  /* Back from a result opened inside the tracker: reopen it on the same
     assessment (or the whole job), with the view it was left in. */
  useEffect(() => {
    let saved: { assessment?: { id?: string }; job?: boolean } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(TRACK_INVITES_REOPEN_KEY) || 'null');
      sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY);
    } catch { /* ignore */ }
    const assessment = saved?.assessment;
    if (!assessment?.id) return;
    // Once, on mount: reopen the popup the user left from.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTrackingRestoreView(true);
    if (saved?.job) {
      void handleTrackJob(assessment);
      return;
    }
    setIsLoadingInvitations(true);
    setTrackingJob(null);
    setSelectedAssessmentForTracking(assessment);
    setShowTrackInvitesModal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // Revoke current link and resend with a freshly generated link.
  // The backend regenerates invitation_token and refreshes expires_at using
  // the original configured duration. Confirmation dialog handles user intent.
  /* Resend, for both callers: the Track Invites popup (pinned to one
     assessment) and the page-level Invitation Status tab (whose rows span
     every assessment and each carry their own `_assessment_id`). Same
     endpoint, same confirmation dialog, same toasts — only which assessment
     the row belongs to, and which list is refetched afterwards, differ. */
  const handleResendInvitation = async (invitation: any) => {
    const assessmentId = invitation._assessment_id || selectedAssessmentForTracking?.id;
    if (!assessmentId) {
      showErrorToast(null, "Couldn't find the assessment for this invitation");
      setResendTargetInvitation(null);
      return;
    }
    setIsResending(true);
    try {
      await api.post(
        `/assessments/${assessmentId}/invitations/${invitation.id}/resend`
      );
      toast.success('New invitation link generated and emailed!');
      setTrackingSelectedIds(new Set());
      await refreshInviteSurfaces();
    } catch (error: any) {
      console.error('Failed to resend invitation:', error);
      showErrorToast(error, "Couldn't resend invitation");
    } finally {
      setIsResending(false);
      setResendTargetInvitation(null);
    }
  };

  /* The bulk resend, shared by both bulk callers — the Track Invites
     popup's Bulk Resend and the Invitation Status tab's. It runs as a
     background send (bulk invite job, mode resend, one per assessment
     version among the rows): it carries on when this page closes, goes out
     at the account's email pace, and shows in the round progress icon. The
     caller keeps what only it knows — which selection to clear, which dialog
     to close, which list to refetch. */
  const resendInvitationsSequentially = (targets: { id: string }[]): Promise<{ sent: number; failedCount: number }> =>
    resendInBackground(targets);

  /* The revoke loop itself, shared by both bulk callers (Scenario 4's "all
     selected are Invited -> Revoke" case) — same shape as
     resendInvitationsSequentially, calling the existing single-row revoke
     endpoint (assessmentService.revokeInvitation) per invitation. Revoking
     carries no send-rate concern, but it stays sequential anyway so a
     mid-batch failure is attributable to one row rather than lost in a
     Promise.allSettled fan-out. */
  const revokeInvitationsSequentially = async (targets: any[]): Promise<{ revoked: number; failedCount: number; failedIds: Set<string> }> => {
    let revoked = 0;
    let failedCount = 0;
    // The rows that failed, so the callers can leave just those ticked.
    const failedIds = new Set<string>();
    for (const inv of targets) {
      const assessmentId = getInviteAssessmentId(inv);
      if (!assessmentId) {
        console.error(`No assessment for invitation ${inv.id}; skipped.`);
        failedCount++;
        failedIds.add(inv.id);
        continue;
      }
      try {
        await assessmentService.revokeInvitation(assessmentId, inv.id);
        revoked++;
      } catch (error) {
        console.error(`Failed to revoke invitation ${inv.id}:`, error);
        failedCount++;
        failedIds.add(inv.id);
      }
    }
    if (revoked > 0) {
      toast.success(`Revoked ${revoked} invitation${revoked === 1 ? '' : 's'}.`);
    }
    if (failedCount > 0) {
      showErrorToast(null, `Couldn't revoke ${failedCount} invitation${failedCount === 1 ? '' : 's'}`);
    }
    return { revoked, failedCount, failedIds };
  };

  // Bulk resend for the selected Invited/Expired candidates — same endpoint as
  // the single-row Resend, called per invitation. Sequential on purpose: the
  // selection is at most one page of rows, and a burst of parallel resends is
  // exactly the kind of thing mail rate-limiters punish.
  const [showBulkResendConfirm, setShowBulkResendConfirm] = useState(false);
  const [isBulkResending, setIsBulkResending] = useState(false);

  // Bulk revoke — shown only when every selected row is currently Invited
  // ('sent'); shares its loading flag across both surfaces the same way the
  // resend confirms already do.
  const [showTrackingBulkRevokeConfirm, setShowTrackingBulkRevokeConfirm] = useState(false);
  const [showInviteBulkRevokeConfirm, setShowInviteBulkRevokeConfirm] = useState(false);
  const [isBulkRevoking, setIsBulkRevoking] = useState(false);

  const handleBulkResend = async () => {
    if (!selectedAssessmentForTracking) return;
    // Re-derive eligibility at send time — a status can have moved since the
    // row was ticked, and only Invited/Expired rows may be resent.
    const targets = trackingInvitations.filter(
      (inv: any) => trackingSelectedIds.has(inv.id) && isBulkResendable(inv)
    );
    if (targets.length === 0) {
      setShowBulkResendConfirm(false);
      return;
    }
    setIsBulkResending(true);
    const { sent } = await resendInvitationsSequentially(targets);
    setShowBulkResendConfirm(false);
    setIsBulkResending(false);
    /* Queued → clear the selection and refresh. Nothing queued → keep the
       selection so the recruiter can retry. */
    if (sent > 0) {
      setTrackingSelectedIds(new Set());
      await refreshInviteSurfaces();
    }
  };

  // Bulk revoke for the Track Invites popup — mirrors handleBulkResend, only
  // for the selected candidates that are all still Invited ('sent').
  const handleTrackingBulkRevoke = async () => {
    if (!selectedAssessmentForTracking) return;
    const targets = trackingInvitations.filter(
      (inv: any) => trackingSelectedIds.has(inv.id) && isBulkRevocable(inv)
    );
    if (targets.length === 0) {
      setShowTrackingBulkRevokeConfirm(false);
      return;
    }
    setIsBulkRevoking(true);
    const { revoked, failedIds } = await revokeInvitationsSequentially(targets);
    setShowTrackingBulkRevokeConfirm(false);
    setIsBulkRevoking(false);
    /* Any success: keep only the failed rows ticked (retry) and refresh.
       All failed: keep the selection as is. */
    if (revoked > 0) {
      setTrackingSelectedIds(failedIds);
      await refreshInviteSurfaces();
    }
  };

  const handleUpdateEmail = async (invitation: any) => {
    if (!isValidInviteEmail(newEmailValue)) return;
    setIsSendingChangeEmail(true);
    try {
      /* The invite's own assessment where the row carries one, the pinned one
         otherwise - the same rule resend and revoke follow, and what keeps this
         correct when the popup is scoped to a whole job. */
      const assessmentId = invitation._assessment_id || selectedAssessmentForTracking?.id;
      await api.patch(
        `/assessments/${assessmentId}/invitations/${invitation.id}/update-email`,
        { new_email: newEmailValue.trim() }
      );
      setEditingEmailId(null);
      setNewEmailValue('');
      toast.success('Email updated and invitation resent!');
      await refreshInviteSurfaces();
    } catch (error: any) {
      console.error('Failed to update email:', error);
      showErrorToast(error, "Couldn't update email");
    } finally {
      setIsSendingChangeEmail(false);
    }
  };

  /** Which invitation an invite-management action targets — the row's own
   *  assessment where it carries one, else the popup's pinned one. */
  const getInviteAssessmentId = (invitation: any): string | undefined =>
    invitation?._assessment_id || invitation?.assessment_id || selectedAssessmentForTracking?.id;

  /** Refetch whatever invitation surface is on screen after ANY invite action
   *  (resend, revoke, edit, change email, bulk resend).
   *
   *  It keys off which surface is open, never off the row. The old check was
   *  `if (row._assessment_id) reload the Invitation Status tab`, but the
   *  job-wide Track Invites popup stamps `_assessment_id` on its rows too
   *  (stampJobScopedInvite) — so an action taken in that popup reloaded the
   *  hidden tab and left the popup's own rows (and stat cards) frozen on the
   *  pre-action data until a full page reload. The tab needs no refetch while
   *  hidden: it reloads on activation. */
  const refreshInviteSurfaces = async (silent = false) => {
    const pending: Promise<unknown>[] = [];
    if (activeTab === 'invitation-status') {
      pending.push(loadAllInviteStatuses(silent));
    }
    // Cards and list rows carry per-assessment invitation counts. The silent
    // path (fired the instant an invite is minted) leaves this to the modal's
    // onClose reload so the page behind the popup does not flash.
    if (!silent) pending.push(reloadAssessments());
    await Promise.all(pending);
  };
  /* Invites go out in the background after onSent: re-read the counts as they
     actually go out, and once more when the send finishes. */
  useBackgroundWorkRefresh(() => {
    void reloadAssessments();
    void refreshInviteSurfaces(true);
  }, ['invite']);

  /* The Total Jobs list's rows (filter → one row per job), computed ABOVE the
     early returns below so the focus effect that reads them is a hook called
     on every render. Pure computations — their position changes nothing else. */
  /* The key every version of one job collapses onto. Extracted because the
     per-job totals below have to bucket by exactly the same rule the rows are
     built with — two copies of `jd_short_id || jd_id || __unlinked__` would be
     one edit away from a row whose counts belong to a different job.

     Declared HERE, above `filteredAssessments`; it is a pure helper, so its
     position is the only thing about it that matters to the row collapse below.

     The rule itself now lives at module scope as `jobLineageKey`, because the
     Send Invite picker groups its jobs by it too and a second copy of the
     expression was exactly the drift this comment warns about. */
  const lineageKeyOf = jobLineageKey;

  const jobSearchTerm = assessmentSearchQuery.trim().toLowerCase();
  const filteredAssessments = assessments.filter((assessment) => {
    /* Search: Job ID, Job Name, title or AS-N — as the server matches it. */
    if (!matchesAssessmentSearch(assessment, jobSearchTerm)) return false;
    if (activeTab === 'active' && assessment.status !== 'Active') return false;
    if (activeTab === 'draft' && assessment.status !== 'Draft') return false;
    if (activeTab === 'completed' && assessment.status !== 'Completed') return false;
    if (activeTab === 'archived' && assessment.status !== 'Archived') return false;

    if (filterType === 'Technical' && !assessment.technical_enabled) return false;
    if (filterType === 'Coding' && !assessment.coding_enabled) return false;
    /* Created by: the author's user id (SYSTEM_CREATOR = shown as "System");
       an older saved name still matches its exact display name. */
    if (filterCreatedBy !== 'all'
      && String(assessment.created_by ?? '') !== filterCreatedBy
      && !(filterCreatedBy === SYSTEM_CREATOR && assessment.created_by_name === 'System')
      && assessment.created_by_name !== filterCreatedBy) return false;
    // `created` is the YYYY-MM-DD date, so the range compares as plain strings.
    if (filterCreatedFrom && assessment.created < filterCreatedFrom) return false;
    if (filterCreatedTo && assessment.created > filterCreatedTo) return false;

    /* Count columns: per assessment on these tabs (Total Jobs, which bounds
       the job's totals, is filtered on the server). */
    if (!serverTotalJobs) {
      const within = (value: number, lo: string, hi: string) => {
        const min = rangeNumber(lo);
        const max = rangeNumber(hi);
        return (min === undefined || value >= min) && (max === undefined || value <= max);
      };
      if (!within(assessment.invitations_count ?? 0, filterInvitationsMin, filterInvitationsMax)) return false;
      if (!within(assessment.completed_count ?? 0, filterCompletedMin, filterCompletedMax)) return false;
    }

    return true;
  });

  /* One row per job, picked and ordered by the Total Jobs rules in
     lib/utils/assessmentJobOrder (`collapseByLineage`: a draft never
     represents a job with a non-draft version; `orderTotalJobs`: latest
     publish first, stable otherwise). Shared with the assessment details
     page's Prev / Next, so the two cannot drift into different orders.
     `collapseByLineage` stays a local name for the Send Invite picker's
     call sites below. */
  const collapseByLineage = (list: typeof assessments) => collapseJobLineages(list);

  const collapsedAssessments = (() => {
    const ordered = orderTotalJobs(filteredAssessments);
    if (listSortBy === 'oldest') return [...ordered].reverse();
    if (listSortBy === 'newest') return ordered;
    const first = listSortBy === 'active' ? 'active' : 'draft';
    const isFirst = (a: (typeof ordered)[number]) => String(a.status ?? '').toLowerCase() === first;
    return [...ordered.filter(isFirst), ...ordered.filter((a) => !isFirst(a))];
  })();

  /* Open the Total Jobs list on a just-saved draft. Waits for the reload that
     brings the draft in, then: the job row that holds it (the row may stand
     for a published version of the same job), the page that row is on, its
     versions opened with the draft selected and the draft's job version
     expanded. `restoreScrollTargetRef` hands the scroll to the existing
     scroll-to-card effect, which waits for the panel's rows before scrolling
     to the selected version. One shot: cleared as soon as it is acted on. */
  useEffect(() => {
    // Total Jobs only: the job list with View Versions is what it opens.
    if (!pendingFocusAssessmentId || isLoading || activeTab !== 'jobs') return;
    const target = assessments.find((a) => a.id === pendingFocusAssessmentId);
    if (!target) return; // not loaded yet — this re-runs as the list lands
    const key = lineageKeyOf(target);
    const index = collapsedAssessments.findIndex((row) => lineageKeyOf(row) === key);
    // Acting on a one-shot request the list just made possible; not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingFocusAssessmentId(null);
    if (index < 0) return;
    const row = collapsedAssessments[index];
    setPageView('list');
    setAssessmentCurrentPage(Math.floor(index / assessmentItemsPerPage) + 1);
    setOpenVersionsFor(row.id);
    if (row.jd_id) {
      const jdId = row.jd_id;
      setSelectedAssessmentVersionByJob((current) => ({ ...current, [jdId]: String(target.id) }));
      /* Expand the draft's JOB version once the job's lineage names its
         number (see the effect below) — the record's own `jd_version` is a
         snapshot that reads 1 for later versions, so it is only a fallback. */
      if (target.jd_id) {
        setPendingFocusExpand({
          rowJdId: jdId,
          draftJdId: String(target.jd_id),
          fallback: (target as { jd_version?: number }).jd_version,
        });
      }
      void loadAssessmentLineage(jdId);
      jdLineage.ensureLoaded(jdId, jdId);
    }
    restoreScrollTargetRef.current = String(row.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFocusAssessmentId, isLoading, activeTab, assessments, collapsedAssessments]);

  /* The second half of the focus: expand the job version the draft belongs
     to, once its number is known — from the versions this page has already
     resolved, else the job's lineage as it lands. If the lineage arrives and
     does not list it, the record's snapshot is the last resort. */
  useEffect(() => {
    if (!pendingFocusExpand) return;
    const { rowJdId, draftJdId, fallback } = pendingFocusExpand;
    const lineage = jdLineage.lineages[rowJdId];
    const fromLineage = lineage?.find((v) => v.id === draftJdId)?.version_number;
    const version = jobVersionByJdIdRef.current.get(draftJdId) ?? fromLineage ?? (lineage ? fallback : undefined);
    if (version === undefined) return; // lineage still loading
    setPendingFocusExpand(null);
    setExpandedJobVersionsByJob((current) => ({
      ...current,
      [rowJdId]: Array.from(new Set([...(current[rowJdId] ?? []), version])),
    }));
  }, [pendingFocusExpand, jdLineage.lineages]);

  if (showCreation) {
    return (
      <AssessmentCreation
        onBack={() => setShowCreation(false)}
        jobs={jobs}
        onCreateAssessment={handleCreateAssessment}
        onCreateNewJD={onNavigateToJDCreation}
        topicSettings={topicSettings}
        preSelectedJobId={preSelectedJdId}
        proctoringSettings={proctoringSettings}
      />
    );
  }

  if (showResults && selectedAssessmentForResults) {
    return (
      <AssessmentResults
        onBack={() => {
          setShowResults(false);
          // If we came from the details view, go back to it
          if (selectedAssessmentForDetails) {
            setShowDetailsView(true);
          }
          setSelectedAssessmentForResults(null);
        }}
        assessmentId={selectedAssessmentForResults.id}
        assessmentTitle={selectedAssessmentForResults.title}
        jdTitle={selectedAssessmentForResults.job?.title}
        canDownloadPDF={canDownloadAssessmentPDF}
        canBatchDownload={canBatchDownloadAssessmentPDF}
      />
    );
  }

  if (showDetailsView && selectedAssessmentForDetails) {
    return (
      <>
        <AssessmentDetailsView
          assessment={selectedAssessmentForDetails}
          onBack={() => {
            setShowDetailsView(false);
            setSelectedAssessmentForDetails(null);
          }}
          onEdit={() => {
            if (!canUpdateAssessment) return;
            // Keep details view open, modal will overlay on top
            handleEditAssessment(selectedAssessmentForDetails);
          }}
          onPreview={() => {
            // Keep details view open, modal will overlay on top
            setSelectedAssessmentForPreview(selectedAssessmentForDetails);
            setShowPreviewModal(true);
          }}
          onShare={() => {
            // Keep details view open; THE invite popup overlays it.
            void openAssessmentInvite(selectedAssessmentForDetails);
          }}
          canShare={isTenantAdmin || hasPermissionCode('assessments:invite')}
          canEdit={canUpdateAssessment}
          onViewResults={() => {
            setShowDetailsView(false);
            setSelectedAssessmentForResults(selectedAssessmentForDetails);
            setShowResults(true);
          }}
          onRefresh={reloadAssessments}
        />

        {/* Modals - rendered as overlays on top of details view */}
        {showPreviewModal && selectedAssessmentForPreview && (
          <AssessmentPreviewModal
            isOpen={showPreviewModal}
            onClose={() => {
              setShowPreviewModal(false);
              setSelectedAssessmentForPreview(null);
            }}
            assessment={selectedAssessmentForPreview}
          />
        )}

        {showEditModal && selectedAssessmentForEdit && (
          <AssessmentEditModal
            isOpen={showEditModal}
            onClose={() => {
              setShowEditModal(false);
              setSelectedAssessmentForEdit(null);
            }}
            assessment={selectedAssessmentForEdit}
            onSave={async (updatedAssessment) => {
              await reloadAssessments();
              // Update the selected assessment for details view with fresh data
              const updated = await assessmentService.get(selectedAssessmentForDetails.id);
              setSelectedAssessmentForDetails(mapAssessmentFromApi(updated, 0));
            }}
          />
        )}
      </>
    );
  }


  // Every author (server list, else the loaded rows' authors), by user id.
  const assessmentCreators = (() => {
    if (serverCreators.length) return serverCreators;
    const fromRows = new Map<string, { value: string; label: string }>();
    for (const a of assessments) {
      const value = a.created_by_name === 'System' ? SYSTEM_CREATOR : String(a.created_by ?? '');
      if (value) fromRows.set(value, { value, label: a.created_by_name });
    }
    return [...fromRows.values()].sort((x, y) => x.label.localeCompare(y.label));
  })();
  const creatorLabel = (value: string) =>
    assessmentCreators.find((c) => c.value === value)?.label ?? (value === SYSTEM_CREATOR ? 'System' : value);

  const assessmentFilterCount = assessmentListSearch.activeFilterCount;
  const assessmentFiltersActive = assessmentListSearch.filtersApplied;
  const assessmentListNarrowed = assessmentListSearch.isNarrowed;
  const clearAssessmentFilters = assessmentListSearch.reset;

  /* Active filter tags — dates read like '01 Nov 2026'. */
  const formatChipDate = (v: string) => {
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
    return Number.isNaN(d.getTime())
      ? v
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  /* A From / To pair that counts as ONE filter, as one tag. */
  const formatChipDateRange = (from: string, to: string) =>
    from && to
      ? `${formatChipDate(from)} – ${formatChipDate(to)}`
      : from ? `From ${formatChipDate(from)}` : `Until ${formatChipDate(to)}`;
  /* One tag per filter `assessmentFilterCount` counts (each key off its
     initial value), so the More Filters badge and the tags agree. */
  const assessmentListChips: FilterChip[] = [
    filterType !== 'all' && { key: 'type', label: 'Type', value: String(filterType), onRemove: () => assessmentListSearch.setFilter('type', 'all') },
    filterStatus !== 'all' && { key: 'status', label: 'Status', value: TOTAL_JOBS_STATUS_OPTIONS.find((o) => o.value === filterStatus)?.label || String(filterStatus), onRemove: () => assessmentListSearch.setFilter('status', 'all') },
    filterCreatedBy !== 'all' && { key: 'createdBy', label: 'Created by', value: creatorLabel(String(filterCreatedBy)), onRemove: () => assessmentListSearch.setFilter('createdBy', 'all') },
    (filterCreatedFrom !== '' || filterCreatedTo !== '') && { key: 'created', label: 'Created', value: formatChipDateRange(filterCreatedFrom, filterCreatedTo), onRemove: () => assessmentListSearch.setFilters({ ...assessmentListSearch.filters, createdFrom: '', createdTo: '' }) },
    (filterInvitationsMin !== '' || filterInvitationsMax !== '') && { key: 'invitations', label: 'Invitations', value: rangeLabel(filterInvitationsMin, filterInvitationsMax), onRemove: () => assessmentListSearch.setFilters({ ...assessmentListSearch.filters, invitationsMin: '', invitationsMax: '' }) },
    (filterCompletedMin !== '' || filterCompletedMax !== '') && { key: 'completed', label: 'Completed', value: rangeLabel(filterCompletedMin, filterCompletedMax), onRemove: () => assessmentListSearch.setFilters({ ...assessmentListSearch.filters, completedMin: '', completedMax: '' }) },
    (filterJobVersionsMin !== '' || filterJobVersionsMax !== '') && { key: 'jobVersions', label: 'Job versions', value: rangeLabel(filterJobVersionsMin, filterJobVersionsMax), onRemove: () => assessmentListSearch.setFilters({ ...assessmentListSearch.filters, jobVersionsMin: '', jobVersionsMax: '' }) },
  ].filter(Boolean) as FilterChip[];


  const assessmentResultCount = serverTotalJobs ? totalJobsPaged.total : collapsedAssessments.length;

  /**
   * Per-job totals for the Job List rows, bucketed by lineage.
   *
   * Summed over `filteredAssessments` — the same set the rows are collapsed
   * from — so the counts always describe what the current tab and filters
   * select. On the Draft tab a job's "Assessments" is its draft count, which
   * is the honest reading of a row that is only on screen because it has one.
   *
   * Taken over a LIST rather than closing over `filteredAssessments`, because
   * the Send Invite picker renders the same job rows over a different set:
   * `shareableAssessments`. Same bucketing, same numbers, applied to whatever
   * that surface actually lists — which is the invariant the paragraph above
   * states, not an exception to it. The Job List's own call passes
   * `filteredAssessments` and is unchanged.
   */
  const buildJobRowTotals = (list: typeof assessments) => {
    const totals = new Map<string, { assessments: number; invitations: number; completed: number }>();
    for (const assessment of list) {
      const key = lineageKeyOf(assessment);
      const entry = totals.get(key) ?? { assessments: 0, invitations: 0, completed: 0 };
      entry.assessments += 1;
      entry.invitations += assessment.invitations_count ?? 0;
      /* Attempts the candidates actually finished, as the backend counts them
         (`completed_count` on AssessmentResponse, carried through
         `mapAssessmentFromApi`) - the same field the assessment's own pass rate
         is computed against. Summed over the job's assessments so it reads as
         the pair of the invitations beside it: sent, then finished. */
      entry.completed += assessment.completed_count ?? 0;
      totals.set(key, entry);
    }
    return totals;
  };

  /* Total Jobs on the server: each row's figures are the SERVER's job totals
     over its filtered assessments (`job_assessments` / `job_invitations` /
     `job_completed` on the collapsed rows) — the very sums the Invitations /
     Completed range filters compare, so a row can never show a figure the
     filter just excluded. The browser bucketing above only covers what this
     page loaded (all statuses, all versions). */
  const serverJobTotals = new Map<string, { assessments: number; invitations: number; completed: number }>();
  if (serverTotalJobs) {
    totalJobsPaged.items.forEach((raw, i) => {
      if (raw.job_invitations === undefined || raw.job_invitations === null) return; // older backend
      serverJobTotals.set(lineageKeyOf(totalJobsRows[i]), {
        assessments: raw.job_assessments ?? 0,
        invitations: raw.job_invitations ?? 0,
        completed: raw.job_completed ?? 0,
      });
    });
  }
  const jobRowTotals = buildJobRowTotals(filteredAssessments);
  for (const [key, totals] of serverJobTotals) jobRowTotals.set(key, totals);

  /**
   * JD ROW id -> the lineage key of the job that row belongs to.
   *
   * Every job version is its own JD row, and only the assessments carry both
   * ends of that join (`jd_id` names the version, `jd_short_id` names the
   * job), so this is where a bare version id is turned back into its job.
   */
  const lineageKeyByJdId = new Map<string, string>();
  for (const assessment of assessments) {
    if (assessment.jd_id) lineageKeyByJdId.set(assessment.jd_id, lineageKeyOf(assessment));
  }

  /**
   * EVERY assessment of a job, whichever job version and whichever assessment
   * version it is - keyed by job, holding each assessment's id and the row's
   * own completed counter as the fallback figure.
   *
   * Built over `assessments` (the page's WHOLE loaded set, before the tab and
   * the browser-side filters narrow it) rather than over `filteredAssessments`,
   * because "how many candidates finished this job's assessments" is a fact
   * about the job and not about what the list is currently showing. Summed
   * from the filtered set instead, the Completed metric fell to the selected
   * slice: the Draft tab counted the drafts' candidates, a Created-by filter
   * counted one author's, and a job whose three job versions each hold their
   * own assessment versions reported whichever of them survived the filter.
   *
   * Unioned with the fetched lineages, which are the one source that also
   * covers assessments the list never returned - the same second reading
   * `getJobInvitationsSent` takes for the invitations beside this figure. Those
   * rows are raw and carry no `jd_short_id`, so they are attributed through the
   * JD row id they were fetched under, then through any row that resolves;
   * rows belonging to a job this page has not listed are left out rather than
   * guessed into a bucket.
   */
  const jobAssessmentIndex = (() => {
    const index = new Map<string, Map<string, number>>();
    const add = (key: string | undefined, id: string | undefined, completed: number) => {
      if (!key || !id) return;
      const entry = index.get(key) ?? new Map<string, number>();
      /* The larger of the two readings of one assessment: the list row and the
         lineage row are the same record fetched twice, and a reply that came
         back before a candidate finished must not lower the other. */
      entry.set(id, Math.max(entry.get(id) ?? 0, completed));
      index.set(key, entry);
    };
    for (const assessment of assessments) {
      add(lineageKeyOf(assessment), assessment.id, assessment.completed_count ?? 0);
    }
    for (const [fetchedUnderJdId, rows] of Object.entries(assessmentLineages)) {
      const lineageRows = rows ?? [];
      const key =
        lineageKeyByJdId.get(fetchedUnderJdId)
        ?? lineageRows.map((row) => (row.jd_id ? lineageKeyByJdId.get(row.jd_id) : undefined)).find(Boolean);
      for (const row of lineageRows) add(key, row.id, row.completed_count ?? 0);
    }
    return index;
  })();

  /** Every assessment id of this job, across all of its versions. */
  const getJobAssessmentIds = (assessment: { id: string; jd_id?: string; jd_short_id?: string }) =>
    [...(jobAssessmentIndex.get(lineageKeyOf(assessment))?.keys() ?? [])];

  /**
   * THE JOB'S COMPLETED CANDIDATES: JD -> every job version -> every
   * assessment version -> the candidates who finished.
   *
   * Summed over the job's whole assessment set (see `jobAssessmentIndex`), one
   * term per assessment, each term counted from that assessment's own
   * candidate records (`completedCandidatesByAssessment`). Null - drawn as a
   * placeholder - until every term has landed, rather than a provisional sum
   * of the row's `completed_count`, a different counter that the figure then
   * jumped away from. A recount keeps the previous figure meanwhile, and only
   * an assessment the loader could not count falls back to `completed_count`.
   *
   * Summing per assessment - rather than asking one endpoint for a job-wide
   * number - is what makes it correct across the hierarchy: there is no
   * job-scoped results endpoint, every other job-wide reading on this page
   * (Track, the Invitation Status tab, the Candidate Results tab) is built the
   * same way, and a candidate is counted under the assessment they actually
   * sat, so no version can count another's.
   */
  const getJobCompletedCandidates = (assessment: { id: string; jd_id?: string; jd_short_id?: string }) => {
    const entries = jobAssessmentIndex.get(lineageKeyOf(assessment));
    if (!entries) return 0;
    let total = 0;
    for (const [assessmentId, listedCount] of entries) {
      const count = completedCandidatesByAssessment[assessmentId]
        ?? previousCompletedCandidates[assessmentId]
        ?? (uncountedCompletedIds.has(assessmentId) ? listedCount : undefined);
      if (count === undefined) return null;
      total += count;
    }
    return total;
  };

  /**
   * How many versions this job has — the figure the row prints beside Layers.
   *
   * MUST equal the "Job Versions (N)" heading of the panel that opens beneath
   * it. Two things used to break that:
   *
   *   1. the panel drops DRAFT job versions when `hideDraftJobVersions` is set
   *      (it is, outside select mode), while this counted the raw lineage — a
   *      job with a draft read "3 Job Versions" above a panel listing 2;
   *   2. the lineage it counted was whatever had loaded, so the same row could
   *      answer differently before and after the panel was opened.
   *
   * So the count now comes from /jd/version-counts, which answers both
   * readings for every job on the page in one request, and `includeDrafts` is
   * passed the same flag the panel is given. The lineage (filtered the same
   * way) is the fallback while that is in flight, and the highest known
   * version number only if neither is available.
   */
  const getJobVersionCount = (
    assessment: { id: string; jd_id?: string; jd_short_id?: string; jd_version?: number },
    includeDrafts = false,
  ) => {
    /* The Job List's panel lists only job versions with an assessment
       (`hideJobVersionsWithoutAssessments`), so its figure is counted the way
       that panel decides: the job's assessments resolved to their job
       version, plus the backend's per-version index, Draft versions out. */
    if (!includeDrafts) return getJobVersionsWithAssessmentCount(assessment);
    const counts = assessment.jd_id ? jdLineage.versionCounts[assessment.jd_id] : undefined;
    if (counts) return includeDrafts ? counts.total : counts.active;

    const rows = getJobLineageRows(assessment);
    if (rows?.length) {
      if (includeDrafts) return rows.length;
      /* Same test the panel filters by, so the fallback cannot disagree with
         it either: the DISPLAYED status, not the raw one. */
      const visible = rows.filter(
        (row) => jobVersionDisplayStatus(row.status, row.current_version) !== 'Draft',
      );
      return visible.length || rows.length;
    }
    return getLatestJobVersion(assessment);
  };

  /**
   * How many of this job's versions have an assessment — the Job List row's
   * Job Versions figure, equal to the "Job Versions (N)" its panel lists.
   *
   * The panel's own test (`hasAssessment` in AssessmentVersionHistoryPanel),
   * over the same data: an assessment counts for the job version its JD row
   * (`jd_id`) resolves to through the lineage, falling back to its
   * `jd_version`; a lineage version the jds-with-assessments index names
   * counts too. Assessments are read from the job's fetched lineage AND the
   * page's whole loaded set, so the figure is right before the panel opens.
   * Versions are counted by NUMBER, as the panel groups them, and a version
   * the lineage shows as Draft is left out, as the panel leaves it out.
   *
   * Null - drawn as a placeholder - while the job's lineage is still in
   * flight: without it every assessment falls back to its `jd_version`, so the
   * row read "1" and then jumped to the real figure. A lineage that FAILED is
   * cached as an empty list (see `getJobLineageRows`), which counts as landed,
   * so a failure falls through to that fallback rather than waiting forever.
   */
  const getJobVersionsWithAssessmentCount = (
    assessment: { id: string; jd_id?: string; jd_short_id?: string; jd_version?: number },
  ) => {
    if (
      assessment.jd_id
      && getJobLineageRows(assessment) === undefined
      && jdLineage.lineages[assessment.jd_id] === undefined
      && jdLineage.filterLineages[assessment.jd_short_id || assessment.jd_id] === undefined
    ) {
      return null;
    }
    const lineageRows = getJobLineageRows(assessment) ?? [];
    const versionByJdId = new Map<string, number>();
    const draftVersions = new Set<number>();
    const seenVersions = new Set<number>();
    for (const row of lineageRows) {
      const number = row.version_number ?? 1;
      versionByJdId.set(row.id, number);
      /* First entry for a number decides its status, as in the panel. */
      if (seenVersions.has(number)) continue;
      seenVersions.add(number);
      if (jobVersionDisplayStatus(row.status, row.current_version) === 'Draft') draftVersions.add(number);
    }
    const versions = new Set<number>();
    const addFor = (jdId?: string, jdVersion?: number) => {
      const byId = jdId ? versionByJdId.get(jdId) : undefined;
      const resolved = byId ?? (typeof jdVersion === 'number' ? jdVersion : undefined);
      if (resolved !== undefined) versions.add(resolved);
    };
    const key = lineageKeyOf(assessment);
    for (const row of (assessment.jd_id ? assessmentLineages[assessment.jd_id] : undefined) ?? []) {
      addFor(row.jd_id, row.jd_version);
    }
    for (const loaded of assessments) {
      if (lineageKeyOf(loaded) === key) addFor(loaded.jd_id, loaded.jd_version);
    }
    for (const row of lineageRows) {
      if (jdsWithAssessments.has(row.id)) versions.add(row.version_number ?? 1);
    }
    for (const draft of draftVersions) versions.delete(draft);
    return versions.size;
  };

  /**
   * Invitations sent for a JOB - what the Job List's Track button is gated on.
   *
   * Track opens on the whole job (every assessment of every version of it, see
   * `handleTrackJob`), so "is there anything to track" is a question about the
   * Job ID, not about the row's representative assessment. A job nobody has
   * been invited against would open the popup on an empty table.
   *
   * Two readings, the larger winning, because each sees rows the other cannot:
   *
   *   `jobRowTotals` is summed over `filteredAssessments` - the very set the
   *   row's own "Invitations Sent" metric is read from, so the button can never
   *   be disabled on a row that is showing a non-zero count. It moves with the
   *   tab and the filters, and covers only the assessments the list loaded.
   *
   *   `assessmentLineages[jd_id]` is the job's own assessments, fetched
   *   unfiltered by the version panel and by Track itself, so once it has
   *   landed it also covers versions this tab never listed. Undefined until
   *   then, which is why it cannot be the only reading.
   *
   * `invitations_count` is the backend's count of invitations sent for an
   * assessment (AssessmentResponse.invitations_count) - the same field the
   * per-assessment Track in `renderAssessmentRowMenuItems` is gated on, so the
   * job-wide gate and the per-version ones inside the panel agree. It is
   * re-read on every render and `reloadAssessments()` runs when the share
   * modal closes, so the first invitation sent for a job enables its Track.
   */
  const getJobInvitationsSent = (assessment: { id: string; jd_id?: string; jd_short_id?: string }) => {
    const fromListedRows = jobRowTotals.get(lineageKeyOf(assessment))?.invitations ?? 0;
    const lineageRows = assessment.jd_id ? assessmentLineages[assessment.jd_id] : undefined;
    const fromLineage = (lineageRows ?? []).reduce(
      (sum, row) => sum + (row.invitations_count ?? 0),
      0,
    );
    return Math.max(fromListedRows, fromLineage);
  };

  /**
   * The four figures a Job List row reports, in the order it shows them.
   *
   * `iconClass` is a global colour utility from app/globals.css - no value is
   * written here. Four families far enough apart to tell at a glance, which is
   * why brand-teal is not among them: at #099ab6 against brand-cyan's #079cc4
   * it is the same colour in a 16px glyph. Each carries its light and dark
   * value in the stylesheet, so no `dark:` variant is needed:
   *
   *   Job Versions  brand-blue   the job-version blue, as the version chips
   *                              in the panel below already use.
   *   Assessments   brand-cyan   the assessment cyan, from the same pair.
   *   Invitations   brand-orange outbound.
   *   Completed     menu-icon-activate - the palette's only green, and the one
   *                              a finished thing reads as. Named for the menu
   *                              action it was minted for; it is the token, not
   *                              a new colour.
   */
  const getJobRowMetrics = (
    assessment: {
      id: string;
      jd_id?: string;
      jd_short_id?: string;
      jd_version?: number;
    },
    /* Which bucketing to read. Defaults to the Job List's, so every existing
       call site is untouched; Send Invite passes its own so the figures on a
       picker row describe the assessments the picker is offering. */
    totalsByLineage: ReturnType<typeof buildJobRowTotals> = jobRowTotals,
    /* Whether Draft job versions count — the picker's panel lists them, the
       Job List's does not. Passed through from the row so the figure always
       describes the panel that opens under it. */
    includeDraftJobVersions = false,
  ) => {
    const totals = totalsByLineage.get(lineageKeyOf(assessment))
      ?? { assessments: 0, invitations: 0, completed: 0 };
    /* The Job List's own row on the server-paged Total Jobs list: the
       server's filtered job total, so it matches the Completed range filter. */
    const serverTotals = totalsByLineage === jobRowTotals ? serverJobTotals.get(lineageKeyOf(assessment)) : undefined;
    return [
      { key: 'job-versions', icon: Layers, iconClass: 'text-brand-blue', value: getJobVersionCount(assessment, includeDraftJobVersions), label: 'Job Versions' },
      { key: 'assessments', icon: ClipboardList, iconClass: 'text-brand-cyan', value: totals.assessments, label: 'Assessments' },
      { key: 'invitations', icon: Send, iconClass: 'text-brand-orange', value: totals.invitations, label: 'Invitations Sent' },
      /* Completed is the one metric here that is NOT read from `totals`. The
         other three describe the assessments this surface is listing, which is
         what the bucketing is for; Completed describes the job's candidates,
         across every job version and every assessment version of it, so it is
         counted over the whole hierarchy instead - see
         `getJobCompletedCandidates`. */
      { key: 'completed', icon: ClipboardCheck, iconClass: 'text-menu-icon-activate', value: serverTotals ? serverTotals.completed : getJobCompletedCandidates(assessment), label: 'Completed' },
    ];
  };

  /**
   * The status pill a Job List row carries, for the job's representative
   * assessment.
   *
   * Lifted out of that row so the Send Invite picker's job headings can show
   * the same pill rather than a second set of colour branches — the page
   * already learned this lesson with `getJobRowMetrics`. The markup is the
   * row's, moved verbatim: same ring, same dot, same fixed-width box that
   * keeps the metric columns starting on one line whatever word is inside.
   */
  const renderJobStatusPill = (status?: string) => (
    <div className="flex-shrink-0 @5xl/job-row:w-[104px]">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ring-1 ${
          status === 'Active'
            ? 'bg-success-subtle text-success ring-success-line'
            : status === 'Draft'
            ? 'bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/20'
            : status === 'Archived'
            ? 'bg-slate-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-gray-200 dark:ring-slate-700'
            : status === 'Completed'
            ? 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20'
            : status === 'Paused'
            ? 'bg-slate-200 text-gray-600 ring-gray-300 dark:ring-[var(--border)]'
            : 'bg-slate-100 text-gray-700 ring-gray-200'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />
        {status}
      </span>
    </div>
  );

  /**
   * ONE JOB, as the Total Jobs list draws it.
   *
   * Lifted verbatim out of the Total Jobs list view so the Send Invite picker
   * can render the same rows rather than a second job list of its own. There
   * is one copy of this markup; both surfaces call it, and neither can be
   * restyled without the other following.
   *
   * `selectMode` is the picker. It changes behaviour, never appearance:
   *
   *   - a radio joins the identity column, because the dialog sends to exactly
   *     one job and that is the control it already used to say so;
   *   - the row click SELECTS instead of toggling version history. View
   *     Versions still toggles it, so nothing is unreachable - the click just
   *     answers the question the dialog is asking;
   *   - Track and Result are dropped. Both leave the dialog - Result
   *     `router.push`es to another page and Track opens a popup over the open
   *     modal - so in a picker they are a way to lose the invite you came to
   *     send, not a feature. Everything that describes the job (chip, Job ID,
   *     title, status pill, all four metrics) is untouched, which is what the
   *     row is for here.
   *
   * `totals` picks which bucketing the metrics read; see `getJobRowMetrics`.
   */
  const renderJobListRow = (
    assessment: (typeof assessments)[number],
    {
      selectMode = false,
      selected = false,
      disabled = false,
      dimmed = false,
      totals,
      selectedAssessmentId,
      onSelectAssessment,
      activeSelection = null,
    }: {
      selectMode?: boolean;
      /** This job owns the current pick — a highlight, not a control. */
      selected?: boolean;
      /**
       * Truly inert — the job has nothing that can be invited against. A fact
       * about the data, not about what is currently selected.
       */
      disabled?: boolean;
      /**
       * Faded back because another job holds the selection. Still entirely
       * usable: opening it and picking an assessment replaces the selection,
       * which is how a choice is meant to change.
       */
      dimmed?: boolean;
      totals?: ReturnType<typeof buildJobRowTotals>;
      /** Panel selection, passed through. Defaults to the Job List's own
       *  per-job store, so the page's rows need not pass anything. */
      selectedAssessmentId?: string;
      onSelectAssessment?: (
        assessmentId: string,
        context: { jobVersion: number; jobVersionId?: string },
      ) => void;
      /** Highlights one job version + assessment pair inside the panel. */
      activeSelection?: { jobVersion: number; assessmentId: string } | null;
    } = {},
  ) => {
    /* The job's version history (View Versions): inline in the list,
       a full-width strip after the card in the grid. */
    const renderVersionPanel = () => {
        const jdId = assessment.jd_id!;
        /* The real, authoritative rows once loadAssessmentLineage's own fetch
           lands; the best-effort optimistic guess (see its own doc comment)
           until then, so the panel has something to show on first paint
           instead of a spinner. Every lookup below reads this one value, so
           the panel and its row actions never disagree about what's on
           screen. */
        /* On the Active / Draft / Archived pills the panel lists only that
           status, like the rows it opens from - not the job's whole history,
           which put Active and Draft versions on the Archived pill. All, Total
           Jobs and the Send Invite picker keep every version. */
        const panelStatus = selectMode ? undefined : (
          activeTab === 'active' ? 'published'
            : activeTab === 'draft' ? 'draft'
              : activeTab === 'archived' ? 'archived'
                : undefined
        );
        const lineageRows = assessmentLineages[jdId] ?? getOptimisticAssessmentRows(jdId);
        const displayedRows = panelStatus
          ? lineageRows.filter((v: any) => String(v.status || 'draft').toLowerCase() === panelStatus)
          : lineageRows;
        const hasRowsToShow = !!assessmentLineages[jdId] || displayedRows.length > 0;
        /* The Send Invite picker's eye on a version row: a read-only preview
           over the picker (see `previewAssessmentInPicker`). */
        const viewAssessmentVersion = (version: { id: string }) => {
          const raw = displayedRows.find((v) => v.id === version.id);
          if (!raw) return;
          previewAssessmentInPicker(mapAssessmentFromApi(raw, 0));
        };
        return (
        <div onClick={(e) => e.stopPropagation()}>
          <AssessmentVersionHistoryPanel
            jobVersions={jdLineage.lineages[assessment.jd_id]}
            jobVersionDetails={jdLineage.versionDetails}
            assessments={displayedRows}
            /* The backend's per-version "has an assessment" index,
               read beside the rows - see the prop for why both. */
            /* Not on a status pill: the index knows a version has SOME
               assessment, not one of this status, so it would keep job
               versions listed with nothing under them. */
            jdsWithAssessments={panelStatus ? undefined : jdsWithAssessments}
            loading={!hasRowsToShow && (!!loadingLineages[assessment.jd_id] || jdLineage.isLoading(assessment.jd_id))}
            currentAssessmentId={assessment.id}
            latestJobVersion={getLatestJobVersion(assessment)}
            /* Total Jobs lists published/active job versions only - a
               Draft version is hidden here, not changed. Send Invite
               (selectMode) keeps its own listing as it was. */
            hideDraftJobVersions={!selectMode}
            /* ...and only the job versions an assessment was created
               for: a version without one is left out rather than
               shown with an empty action slot. Send Invite keeps
               its own listing. */
            hideJobVersionsWithoutAssessments={!selectMode}
            /* Opened on the page the ROW's own status calls for -
               a Draft on the draft page, everything else on the
               details page. The row is found by ASSESSMENT id in
               the lineage, the same lookup `renderAction` makes,
               so two assessments on one job version each open
               themselves. */
            /* Read-only inside the picker. Each of these
               leaves the dialog - opening an assessment page,
               starting a new assessment, viewing a job version,
               or firing a per-version action - so in a modal
               whose whole job is "pick a job and continue" they
               are ways to lose the invite, not features. The
               panel still LISTS the versions, which is what
               View Versions is reached for. */
            onRowClick={selectMode ? undefined : (versionId) => {
              /* Opening a version is also a reading position, so record it as
                 the job's pick before leaving. The click navigates away and
                 takes this whole list with it; on the way back the panel is
                 rebuilt from what was saved, and without this the table would
                 reopen highlighting the row's own representative assessment
                 rather than the version the recruiter actually went into.
                 The radio and this agree deliberately — they are two ways of
                 saying "this is the one I am on". */
              setSelectedAssessmentVersionByJob((current) => ({ ...current, [jdId]: versionId }));
              const raw = displayedRows.find((v) => v.id === versionId);
              openAssessment(raw ? mapAssessmentFromApi(raw, 0) : { id: versionId });
            }}
            /* Every version gets the card's own menu, keyed
               separately so opening one row's does not also open
               the card's for the same assessment. The lineage
               rows come back raw from the API, so they run
               through the list's own mapper first - the menu
               reads the mapped shape (status wording, the
               revoked-invites seal, the clone flags). */
            /* Selection, wherever this row is drawn. The Job List
               keeps its own per-job answer; Send Invite passes its
               own pair in, because there the choice IS the dialog's
               output. Same control either way - there is one place
               in this component tree that selects an assessment
               version, and it is the assessment table. */
            selectedAssessmentId={
              selectedAssessmentId !== undefined
                ? selectedAssessmentId
                : selectedAssessmentVersionByJob[assessment.jd_id!]
            }
            selectionGroupName={
              selectMode ? 'send-invite-assessment-version' : 'job-list-assessment-version'
            }
            activeSelection={activeSelection}
            /* Expansion, held by this page rather than by the panel, so the
               open job version survives leaving for an assessment page and
               coming back — see `expandedJobVersionsByJob`.

               Only on the Job List. The Send Invite picker passes neither half
               and keeps the panel's own set: it lives in a dialog, the dialog
               closing IS the end of that reading, and a version opened while
               choosing whom to invite has no business reopening on the list
               behind it. */
            /* The job version's eye sits AFTER View Assessment here, not
               before it. On this surface the row's point is the assessment
               built against the version, so the version's own eye reads as the
               aside it is rather than as the column's first action.
               Only here: the Send Invite picker below keeps the default order,
               and so do the AI Interview panels. */
            viewJobVersionPlacement={selectMode ? 'leading' : 'trailing'}
            /* Grid view: job versions and assessments as cards (the Send Invite picker keeps its tables). */
            displayMode={!selectMode && listDisplayMode === 'grid' ? 'grid' : 'list'}
            expandedJobVersions={selectMode ? undefined : expandedJobVersionsByJob[jdId] ?? []}
            onToggleJobVersion={
              selectMode
                ? undefined
                : (jobVersion) =>
                    setExpandedJobVersionsByJob((current) => {
                      const open = current[jdId] ?? [];
                      return {
                        ...current,
                        [jdId]: open.includes(jobVersion)
                          ? open.filter((version) => version !== jobVersion)
                          : [...open, jobVersion],
                      };
                    })
            }
            /* Only the Send Invite picker gets the panel's own eye; everywhere
               else View is the first item of the row's ⋮ menu (see
               `renderAction` below), so the Action column holds that menu
               alone. */
            onViewAssessment={selectMode ? viewAssessmentVersion : undefined}
            onSelectAssessment={
              onSelectAssessment ??
              ((assessmentId) =>
                setSelectedAssessmentVersionByJob((current) => ({
                  ...current,
                  [assessment.jd_id!]: assessmentId,
                })))
            }
            /* No `onCreateAssessment`: Total Jobs does not create assessments.
               A job version with an assessment shows View Assessment; one
               without shows nothing in that slot. */
              headerAction={
              /* The job version details popup, pinned to the
                 table's top-right corner. Opens on the version
                 LIST, from which any one version can be read;
                 each row's own eye opens a single version
                 directly.

                 Gated on `jd_id` - a row with no job behind it
                 (the `__unlinked__` case) has no job to open,
                 and the panel simply gets no header control. */
              assessment.jd_id ? (
                <IconButton bare label="View job version details"
                  type="button"
                  onClick={(e) => {
                  e.stopPropagation();
                  openJobDetails(
                  assessment.jd_id!,
                  assessment.job?.title || stripVersionFromTitle(assessment.title),
                  );
                  }}
                  className="h-8 w-8 flex items-center justify-center bg-white dark:bg-slate-900 text-brand-blue border border-brand-blue/40 rounded-md hover:bg-brand-blue/10 hover:border-brand-blue transition-all flex-shrink-0"
                >
                  <Eye className="w-4 h-4" />
                </IconButton>
              ) : undefined
            }
            /* Opens the same popup the header eye opens, landing on
               THIS version rather than on the version list. */
            /* The eye on a JOB VERSION row, in both surfaces. It opens
               `JDVersionHistoryModal` on that one version - the same popup
               the Total Jobs list's own Version History eye opens, through
               the same handler, so the dialog shows the job exactly as the
               page does rather than a second rendering of it. */
            onViewJobVersion={(jobVersionId, jobVersion) =>
              openJobDetails(
                jobVersionId,
                assessment.job?.title || stripVersionFromTitle(assessment.title),
                jobVersion,
              )
            }
            /* The Action column: one ⋮ menu per row, leading with View /
               Send / Track / Result and then the same items the card's menu
               carries, against THIS row's assessment. The lineage rows come
               back raw from the API, so they run through the list's own
               mapper first - both helpers read the mapped shape (status
               wording, the revoked-invites seal, the clone flags). The menu
               is keyed on the row, so opening one never opens another.

               The Send Invite dialog takes none of them. Its assessment rows
               exist to be CHOSEN between, and Send / Track / Result each act
               on an assessment instead: Send opens a second share flow inside
               the one already running, Result navigates the page out from
               under the dialog, Track stacks a popup over it. The eye is the
               one control that answers "which of these am I picking?", so in
               the dialog the column holds that alone. */
            singleActionControl
            renderAction={selectMode ? undefined : (version) => {
              const raw = displayedRows.find((v) => v.id === version.id);
              if (!raw) return null;
              const mapped = mapAssessmentFromApi(raw, 0);
              return renderAssessmentMenu(
                mapped,
                `version:${version.id}`,
                'compact',
                renderAssessmentRowMenuItems(mapped, () => openAssessmentDetailsPage(version.id)),
              );
            }}
          />
        </div>
        );
    };
    return (
    <Fragment key={assessment.id}>
    <div key={assessment.id} {...clickableProps}
      /* The anchor the return-from-a-detail-page scroll aims at — see
         `restoreScrollTargetRef`. Only on the Job List: the Send Invite picker
         renders these same jobs inside a dialog, and an attribute on both
         would let a document-wide lookup find the dialog's copy instead of the
         list's. No attribute there, nothing to find. */
      data-tf-job-row={selectMode ? undefined : assessment.id}
      /* The job behind it, so that scroll can ask whether this job HAS an
         expanded version worth waiting for without reaching back into the
         page's state and re-running on every fetch that lands. */
      data-tf-job-jd={selectMode ? undefined : assessment.jd_id}
      /* The row is one JOB. On the Job List, clicking it opens
         that job's version history in place - the same thing the
         View Versions button beside it does, through the same
         handler, so the two can never disagree about what a
         click on this row means. In the picker it selects the
         job instead, which is the question that dialog is
         asking; View Versions still opens the history there.

         It used to navigate: to the representative assessment,
         or to the edit modal when that assessment was a Draft.
         Both were the row acting as ONE assessment, which is
         exactly what a job row is not - and it meant a recruiter
         scanning the list was taken off the page by a click they
         had aimed at a job. The assessments are still one step
         away, listed per job version inside the panel this now
         opens, each with its own row and its own actions.

         Gated on `hasVersionHistory` (the row having a `jd_id`),
         which is the same test the View Versions button renders
         on: a row with no job behind it has no history to open,
         and it drops the pointer cursor and the lift so it does
         not offer a click that would do nothing. */
      onClick={() => hasVersionHistory(assessment) && toggleAssessmentVersions(assessment)}
      /* `relative` only. The raised z-index this carried was
         for the row's own three-dot dropdown, which is gone -
         the menus that remain belong to the version panel's
         assessment rows and are keyed `version:<id>`, so they
         never matched this test anyway. */
      /* A CONTAINER, not a viewport reader. The row's wide layout used to be
         keyed on `xl:` - the browser window - which is true of the Job List
         (its row is about as wide as the window) and false of the Send Invite
         dialog, whose rows sit in a 768px modal however wide the screen is. On
         a desktop the modal's rows therefore took the wide layout and tried to
         fit four metric columns into ~100px: the icons, values and labels
         landed on top of each other and ran into View Versions.

         `@5xl` (1024px) is measured against THIS row instead. The page's row
         clears it and is unchanged; the modal's row never does, so it takes
         the stacked layout the Job List itself uses on a narrow window - the
         same component answering the same question, against the width it has
         rather than the width the window has. */
      aria-disabled={disabled || undefined}
      className={`@container/job-row relative p-3 sm:p-4 ${
        /* Card view: an open card keeps its size (blue edge); its version history is the strip after it. */
        !selectMode && listDisplayMode === 'grid' && openVersionsFor === assessment.id ? '!border-brand-blue/40' : ''
      } ${
        /* Card view: every card in a grid row is as tall as the tallest, and
           the extra space goes under the name, so the status, the four
           numbers and View Versions line up across the row. */
        !selectMode && listDisplayMode === 'grid' ? 'flex flex-col' : ''
      } bg-white dark:bg-slate-900 rounded-xl border ring-1 ring-black/[0.02] dark:ring-white/[0.02] shadow-sm shadow-brand-blue/5 transition-all duration-150 ${
        selected
          ? 'border-brand-blue/40 ring-brand-blue/30 bg-brand-blue/[0.03]'
          : 'border-gray-300 dark:border-slate-700'
      } ${
        /* Two different states that used to be one.

           `disabled` is a fact about the job: it has no published assessment,
           so there is nothing here to send whatever the reader does. Inert.

           `dimmed` only means another job currently holds the selection. That
           is not a reason to bar this one - picking an assessment inside it is
           precisely how the selection is changed. It fades back so the chosen
           job stands out, and hover brings it fully forward again. Making this
           case inert too is what forced select → clear → navigate → select. */
        disabled
          ? 'opacity-45 grayscale-[0.35] pointer-events-none select-none'
          : `${dimmed ? 'opacity-60 hover:opacity-100' : ''} ${
              hasVersionHistory(assessment)
                ? 'cursor-pointer hover:border-brand-blue/30 hover:shadow-md hover:shadow-brand-blue/10 hover:-translate-y-0.5'
                : 'cursor-default'
            }`
      }`}
    >
      {/* One row = one JOB. The list has always collapsed to one
          row per job lineage (see `collapsedAssessments`); what
          the row now reports is that lineage's totals rather than
          only the representative assessment's own figures.

          Share / Track Invites / Results moved off the row. They
          act on ONE assessment, and a job row is not one
          assessment - they are rendered per version inside View
          Versions, which already carried them. */}
      <div className={`flex flex-col gap-3 @5xl/job-row:flex-row @5xl/job-row:items-center @5xl/job-row:gap-4 ${!selectMode && listDisplayMode === 'grid' ? 'flex-1' : ''}`}>
        {/* Identity - icon, then the job name on its own line with the Job ID
            and the job's badge under it. On one line, the name was the only
            part allowed to shrink, so on a 320px phone a badged job showed an
            ID and "Disabled" but no name. */}
        {(() => {
          /* The linked job's own Disabled / Archived / Draft status, judged
             on the whole job — the AI Interview card's badge. */
          const lockKind = assessment.jd_id
            ? jobLockBadgeFor(jobVersionStatusById[assessment.jd_id], jobLineageById[assessment.jd_id])
            : null;
          const jobTitle = assessment.job?.title || stripVersionFromTitle(assessment.title);
          return (
            <div className={`flex items-start sm:items-center gap-2.5 min-w-0 @5xl/job-row:w-[280px] @6xl/job-row:w-[360px] @5xl/job-row:flex-shrink-0 ${!selectMode && listDisplayMode === 'grid' ? 'flex-1' : ''}`}>
              {/* Grid: no icon tile; the name first and the Job ID + status at the
                  right of its line — the Resume Scoring / AI Talent Match grid card. */}
              <div className={`h-9 w-9 bg-brand-blue/10 ring-1 ring-brand-blue/15 rounded-lg flex items-center justify-center flex-shrink-0 ${!selectMode && listDisplayMode === 'grid' ? 'hidden' : ''}`}>
                <Briefcase className="h-4 w-4 text-brand-blue" />
              </div>
              <div className="min-w-0 flex-1">
                {/* Tablet and up: one line, "JD-102  Job title  [Disabled]".
                    Phones: the name on its own line first, the ID and badge
                    under it. The name keeps at least 8rem; where the line
                    can't hold all three, the badge wraps rather than the name
                    being squeezed away. */}
                <div className={`flex items-center gap-x-2 gap-y-1 min-w-0 ${!selectMode && listDisplayMode === 'grid' ? 'flex-nowrap !items-start' : 'flex-wrap'}`}>
                  <h3
                    className={!selectMode && listDisplayMode === 'grid'
                      ? 'order-1 flex-1 min-w-0 tf-row-name font-semibold break-words'
                      : 'order-1 basis-full sm:order-2 sm:basis-0 sm:flex-1 sm:min-w-[8rem] tf-row-name break-words lg:truncate'}
                    title={jobTitle}
                  >
                    {jobTitle}
                  </h3>
                  {assessment.jd_short_id && (
                    /* The Job Openings chip, not the solid blue one this
                       row used to carry - same JD id, one house style. */
                    <JobIdBadge className={`${!selectMode && listDisplayMode === 'grid' ? 'order-2 shrink-0' : 'order-2 sm:order-1'} ${JOB_ID_BADGE_FIT}`} title={assessment.jd_short_id}>{assessment.jd_short_id}</JobIdBadge>
                  )}
                  {/* Grid: the status pill sits here, beside the Job ID. */}
                  {!selectMode && listDisplayMode === 'grid' && <span className="order-3 shrink-0">{renderJobStatusPill(assessment.status)}</span>}
                  {lockKind && (
                    /* Tablet and up: the badge explains itself on hover.
                       `title=""` drops the badge's own native tooltip so the
                       two don't show at once. */
                    <span className="order-3 flex-shrink-0">
                      <Tooltip content={JOB_LOCK_HINT[lockKind]}>
                        <JobStatusBadge kind={lockKind} title="" />
                      </Tooltip>
                    </span>
                  )}
                </div>
                {/* Phones only: the badge's meaning in words, since a phone
                    has no hover for its tooltip, and a first-time user needs
                    the reason Share / Edit are greyed and what to do. */}
                {lockKind && (
                  <p className="sm:hidden mt-2 flex items-start gap-1.5 rounded-md bg-gray-50 dark:bg-slate-800/60 px-2 py-1.5 text-xs text-gray-600 dark:text-slate-400">
                    <Lock className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                    {JOB_LOCK_HINT[lockKind]}
                  </p>
                )}
              </div>
            </div>
          );
        })()}

        {/* Status of the job's newest assessment - the row's
            representative, unchanged from before. */}
        {/* Boxed to a fixed width so the metric columns start
            on the same line in every row - the pill's own width
            varies with the word inside it. Shared with the Send
            Invite picker's job headings via the helper. */}
        {!(!selectMode && listDisplayMode === 'grid') && renderJobStatusPill(assessment.status)}

        {/* Totals for the job. Two columns on a phone, four in a
            divided row once there is width for them. */}
        {/* Grid: a 2 x 2 block, open or not (the version history is the strip
            after the card). List: one row of four metrics. */}
        <div className={!selectMode && listDisplayMode === 'grid'
          ? 'grid grid-cols-2 gap-2'
          : 'tf-grid-stats @5xl/job-row:flex-1 @5xl/job-row:min-w-0'}>
          {/* `selectMode` is exactly what the panel below is given as
              `hideDraftJobVersions`, so the row's Job Versions figure and the
              panel's "Job Versions (N)" heading count the same versions. */}
          {getJobRowMetrics(assessment, totals, selectMode).map(({ key, icon: MetricIcon, iconClass, value, label }) => (
            <div
              key={key}
              className={!selectMode && listDisplayMode === 'grid'
                ? 'min-w-0 rounded-lg bg-slate-50 ring-1 ring-inset ring-gray-100 px-3 py-2 dark:bg-slate-800/50 dark:ring-slate-700/60'
                : 'min-w-0 sm:px-3 sm:border-l sm:border-gray-100 dark:sm:border-slate-700/60 sm:first:border-l-0 sm:first:pl-0'}
            >
              <div className="flex items-center gap-1.5">
                <MetricIcon className={`w-4 h-4 flex-shrink-0 ${iconClass}`} />
                {/* Null while the figure is still resolving - the same "..." the
                    stat cards above show, rather than a provisional number. */}
                <span className="tf-row-title">{value ?? '...'}</span>
              </div>
              <p className="tf-micro-hint truncate mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        <div
          /* Grid: a full-width footer under a hairline, each button an equal share. */
          className={`flex items-center gap-2 max-w-full flex-shrink-0 ${!selectMode && listDisplayMode === 'grid'
            ? 'w-full mt-auto pt-3 border-t border-gray-100 dark:border-slate-700/60 flex-wrap *:flex-1 *:justify-center [&>*:first-child]:basis-full'
            : 'flex-wrap self-start @5xl/job-row:flex-nowrap @5xl/job-row:self-auto @5xl/job-row:ml-auto'}`}
          onClick={(e) => e.stopPropagation()}
        >
          {hasVersionHistory(assessment) && (
            <button
              type="button"
              onClick={(e) => {
                /* The row toggles the same panel, so the click is
                   stopped here rather than letting it bubble and
                   toggle twice - which would leave the panel shut
                   on the very click that asked for it. */
                e.stopPropagation();
                toggleAssessmentVersions(assessment);
              }}
              aria-expanded={openVersionsFor === assessment.id}
              title={openVersionsFor === assessment.id ? 'Hide version history' : 'View version history'}
              /* Same colours as AI Interview's View Versions: solid brand blue
                 while closed, the version table's brand-sky tint while open. */
              className={`h-8 px-3 inline-flex items-center gap-1.5 whitespace-nowrap border rounded-lg text-xs font-medium transition-all ${
                openVersionsFor === assessment.id
                  ? 'bg-brand-sky text-brand-blue border-brand-blue/30 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10 dark:bg-slate-800 dark:text-slate-100 dark:border-brand-blue/50 dark:ring-brand-blue/30 dark:shadow-black/20 dark:hover:bg-slate-700'
                  : 'bg-brand-blue text-white border-brand-blue shadow-sm shadow-brand-blue/30 hover:bg-brand-blue-2 dark:bg-brand-blue dark:text-white dark:border-brand-blue dark:hover:bg-brand-blue-2'
              }`}
            >
              {openVersionsFor === assessment.id ? 'Hide' : 'View'} Versions
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openVersionsFor === assessment.id ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}

          {/* Track - the assessment history of this job, read
              along its job versions: V3, V2, V1 down the popup,
              each naming the assessments built against it.

              Beside View Versions because the two answer
              neighbouring questions from the same two caches, and
              it opens them the same way: the panel is the working
              table with the per-assessment actions, this is the
              read-only overview - and the only one of the two
              that can show a version nothing was ever built for.

              Rendered on `hasVersionHistory` (a `jd_id`), the
              same test View Versions and the row click use, and
              ENABLED on the job having at least one invitation
              sent - see the gate below. The click is stopped so
              it does not also toggle the panel.

              Radar is the glyph Track Invites already uses on
              this page, so "track" reads the same wherever it
              appears; brand-cyan is the assessment colour, which
              is what this popup is about. */}
          {!selectMode && hasVersionHistory(assessment) && (() => {
            /* Gated on the JOB's invitations, per Job ID: the
               popup lists the invitations sent against this
               job's assessments, so with none sent it would
               open on an empty table. Greyed with the reason in
               its tooltip rather than dropped, which is how the
               Result button beside it and the per-assessment
               Track in the version panel both handle "nothing to
               show yet" - the row keeps its shape and says why.

               Each row asks this of its own lineage, so one job
               being invited says nothing about the next; and the
               count is re-read on every render from the reloaded
               list, so the first invitation sent for a job flips
               its own Track on and no other. */
            const invitationsSent = getJobInvitationsSent(assessment);
            const hasInvitations = invitationsSent > 0;
            const reason = hasInvitations
              ? `Track the assessments created for this job's versions (${invitationsSent} invitation${invitationsSent === 1 ? '' : 's'} sent)`
              : 'No invitations have been sent for this job yet';
            return (
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasInvitations}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!hasInvitations) return;
                  void handleTrackJob(assessment);
                }}
                /* Coloured only while enabled - the same token the version
                   panel's Track menu item uses; a disabled button keeps the
                   button's own grey. */
                /* Same colours as AI Interview's Track: cyan text + border while enabled. */
                className={hasInvitations ? '!bg-white dark:!bg-slate-900 !text-brand-cyan !border-brand-cyan/30 hover:!bg-brand-cyan/5' : undefined}
                icon={<Radar className="w-3.5 h-3.5" />}
                aria-label={reason}
                title={reason}
              >
                Track
              </Button>
            );
          })()}

          {/* Result - the scores for the assessment this row
              represents (the job's newest, the same one the row
              click and the menu act on), on the page the
              per-assessment Results button already opens.

              Gated the way that button is: with no invitation
              sent there is no attempt to score, so the results
              page would open empty. It greys with the reason in
              its tooltip rather than disappearing, so the row
              keeps its shape and says why.

              brand-blue, which Results has always been on this
              page, against Track's cyan beside it. */}
          {!selectMode && (() => {
            const invitationsSent =
              assessment.invitations_count ?? assessment.candidates ?? 0;
            const hasBeenShared = invitationsSent > 0;
            /* Gated on the JOB's completed candidates (`getJobCompletedCandidates`,
               the same figure the row's own Completed tile shows), not on
               invitations: a job can be fully shared with nobody having
               finished it yet, in which case the results page is still empty. */
            const completedCount = getJobCompletedCandidates(assessment);
            const hasCompleted = (completedCount ?? 0) > 0;
            const reason = hasCompleted
              ? 'View results'
              : hasBeenShared
                ? 'No candidates have completed this assessment yet'
                : assessment.status === 'Draft'
                  ? 'Publish the assessment to view results'
                  : 'Share the assessment to view results';
            return (
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasCompleted}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!hasCompleted) return;
                  /* The JOB's results: every job version of it and every
                     assessment revision within them, combined. BOTH scopes are
                     named explicitly rather than left to the results page's
                     default, because that page restores the last scope the
                     recruiter left it on — so arriving from the job row could
                     otherwise land on whichever single version was selected
                     last time. The row is the job; its Result must read as the
                     job. */
                  openJobResults(`/recruitment/assessments/${assessment.id}/results?job_version_id=all&assessment_version=all&view=total`);
                }}
                /* Same rule, with the version panel's Result colour. */
                /* Same colours as AI Interview's Result: brand-blue text + border while enabled. */
                className={hasCompleted ? '!bg-white dark:!bg-slate-900 !text-brand-blue dark:!text-[var(--raw-93c5fd)] !border-brand-blue/30 hover:!bg-brand-blue/5' : undefined}
                icon={<BarChart className="w-3.5 h-3.5" />}
                aria-label={reason}
                title={reason}
              >
                Result
              </Button>
            );
          })()}

          {/* The eye moved onto the Job Versions panel's own
              heading - it reads the job's versions, so it sits on
              the table that lists them rather than in this
              cluster. See `headerAction` below. */}
        </div>
      </div>
      {/* Expanded in place, below the card's own content and
          across its full width — the version table needs the
          room, and hanging it off the right-hand action column
          would box it into a third of the card. Click is stopped
          here: a click on a version row must not bubble to the
          row behind it, which would collapse the panel it was
          aimed at. */}
      {!(!selectMode && listDisplayMode === 'grid') && openVersionsFor === assessment.id && assessment.jd_id && renderVersionPanel()}
    </div>
    {/* Grid: the card keeps its size; its version history is a full-width
        strip after it (the grid's dense flow keeps the rest of that row's
        cards beside the card). */}
    {!selectMode && listDisplayMode === 'grid' && openVersionsFor === assessment.id && assessment.jd_id && (
      <div className="col-span-full rounded-xl border border-brand-blue/30 bg-white p-3 sm:p-4 shadow-sm shadow-brand-blue/5 dark:bg-slate-900 [&>*:first-child]:!mt-0 [&>*:first-child]:!pt-0 [&>*:first-child]:!border-t-0">
        {renderVersionPanel()}
      </div>
    )}
    </Fragment>
  );
  };

  /* How many JOBS have at least one assessment, for the Total Jobs card.

     The card opens the Total Jobs tab, whose Job List heading counts jobs that
     HAVE assessments — so the card must count the same population. It used to
     count every job the tenant has (`groupByLineage(jobs)`, the JD list), which
     reported e.g. 193 above a Job List of 59.

     Read from /assessments/stats rather than derived from the page's own
     assessment list: that list follows the active tab and the search box, and
     a summary card must not move with them. The backend counts distinct job
     lineages with the same key the Job List collapses by (`jobLineageKey`):
     the JD's job_id, then jd_id, then the assessment's own id. */
  const totalJobs = stats.total_jobs_with_assessments;
  /* No assessment in the module at all. Every tab's search / filter row hangs
     off this one flag (each still keeps its row while its own search or filter
     is on), so switching tabs never adds or drops the row above the tab pills
     and the pills stay put. */
  const assessmentModuleEmpty = !isLoadingStats && stats.total_assessments === 0;

  /* Candidates who have actually SAT an assessment, from the same
     /assessments/stats response the Total and Active figures come from — one
     request, already in flight on mount, so this card adds no fetch of its own
     and cannot drift from the other two.

     `total_candidates_completed` first because it is the endpoint's explicit
     completion-only figure where it is sent, then `total_candidates_tested`,
     which is the required field the basic stats endpoint always returns and is
     the same population (it reconciles as total_passed + total_failed). Read
     in that order rather than either alone: the optional field is undefined on
     the basic endpoint, and reading only it is what would show 0 here.

     Deliberately NOT summed from `assessments[].completed_count`: that list is
     narrowed server-side by the active tab and the search box, so on the Draft
     tab this card would report the draft rows' candidates instead of the
     account's. All three remaining cards read the account-wide stats for that
     reason. */
  const candidatesAssessed =
    stats.total_candidates_completed || stats.total_candidates_tested || 0;
  /* The Total Assessed card's big number is `candidatesAssessed` — the
     attempt count the Results tab lists row by row, like every other card
     matches its tab. Its pill counts PEOPLE: one per candidate email, however
     many assessments they took. Undefined while an older backend doesn't send
     the unique figure, and the pill is then hidden. */
  const uniqueCandidatesAssessed =
    stats.total_unique_candidates
    ?? uniqueEmailsAssessed;

  const visibleAssessments = serverTotalJobs ? (totalJobsRows as typeof collapsedAssessments) : collapsedAssessments.slice(
    (assessmentCurrentPage - 1) * assessmentItemsPerPage,
    assessmentCurrentPage * assessmentItemsPerPage
  );

  /**
   * The assessments whose completed-candidate count the Job List still needs,
   * for the jobs ON SCREEN.
   *
   * Handed to `JobCompletedCandidateCounts` below, which is where the requests
   * are made: this component returns early (Creation, Results, Details) above
   * every one of the derivations these ids come from, so the fetch cannot be
   * an effect of its own here - it would be a hook after a conditional return.
   *
   * Scoped to the visible page of the list, which is the only place these
   * figures are drawn, and already filtered to what is not known yet, so a job
   * paged back to costs nothing. A job's assessments are few - the create flow
   * caps versions per lineage in single digits - so a page of ten jobs is a
   * couple of dozen small requests, fewer than the Candidate Results tab
   * beside it already makes.
   */
  const jobCompletedCountsToFetch = [
    ...new Set(visibleAssessments.flatMap(getJobAssessmentIds)),
  ].filter((id) => completedCandidatesByAssessment[id] === undefined);
  /* All / Active / Draft / Archived always draw the flat table. */
  const showFlatAssessmentTable = isFlatAssessmentTab(activeTab);
  const activeTabOwnsListContent =
    showFlatAssessmentTable ||
    ['completed-candidates', 'invitation-status', 'settings'].includes(activeTab);

  /* `assessmentListEmpty` stood here — the "this tab has no rows on screen"
     test. Its only reader was the "Job List (N)" heading, which it hid so the
     tab would not draw "Job List (0)" over its own empty state. The heading is
     gone (the count is in the tab pill now), and with it the last thing that
     needed the flag. The empty state itself picks its own wording from
     `assessmentListNarrowed` and `assessmentEmptyCopy` below, as it always
     did. */

  /* What the empty state says, per tab. One place, because the message is the
     only thing that differs between them — every tab renders the same shared
     ListEmptyState around it.

     Only the tabs where creating an assessment would actually fill the tab
     carry the Create action: a new assessment lands in Draft (and in All and
     Total Jobs), never in Archived, so offering it on Archived would answer a
     question nobody asked. Active is the same story one step on — a draft has
     to be published, not created, to show up there. */
  const assessmentEmptyCopy = (): { title: string; description: string; canCreate: boolean } => {
    switch (activeTab) {
      case 'archived':
        return {
          title: 'No archived assessments found.',
          description: 'Assessments you archive will appear here.',
          canCreate: false,
        };
      case 'draft':
        return {
          title: 'No draft assessments',
          description: 'Assessments you save without publishing appear here.',
          canCreate: true,
        };
      case 'active':
        return {
          title: 'No active assessments',
          description: 'Publish a draft assessment and it appears here, ready for invites.',
          canCreate: false,
        };
      case 'jobs':
        return {
          title: 'No jobs with assessments yet',
          description: 'Create an assessment against a job and that job appears here.',
          canCreate: true,
        };
      default:
        return {
          title: 'No assessments yet',
          description: 'Create your first AI-powered assessment to start evaluating candidates.',
          canCreate: true,
        };
    }
  };

  const assessmentPaginationVisible = !activeTabOwnsListContent && assessmentResultCount > 5;
  const assessmentStartIndex = assessmentResultCount === 0 ? 0 : (assessmentCurrentPage - 1) * assessmentItemsPerPage + 1;
  const assessmentEndIndex = Math.min(assessmentCurrentPage * assessmentItemsPerPage, assessmentResultCount);
  const trackingPaginationVisible = trackingTotalPages > 1;
  const trackingStartIndex = trackingTotalItems === 0 ? 0 : (trackingCurrentPage - 1) * INVITATIONS_PAGE_SIZE + 1;
  const trackingEndIndex = Math.min(trackingCurrentPage * INVITATIONS_PAGE_SIZE, trackingTotalItems);
  const trackingHasActiveFilters =
    trackingFilters.search.trim() !== '' ||
    trackingFilters.status !== 'all' ||
    trackingFilters.dateFrom !== '' ||
    trackingFilters.dateTo !== '';
  const trackingResultsLabel = trackingHasActiveFilters
    ? `${trackingTotalItems} matching invite${trackingTotalItems === 1 ? '' : 's'}`
    : `Showing ${trackingStartIndex} to ${trackingEndIndex} of ${trackingTotalItems} invites`;

  /**
   * Two different loading states in the tracking popup, because they have to
   * look different.
   *
   * The popup has NOTHING to show yet (first open, or a filter that emptied
   * it): the centred spinner is the whole body, which is right - there is no
   * content for it to sit over.
   *
   * The popup already HAS rows and is re-reading them (Refresh, a page turn, a
   * filter change): the rows stay exactly where they are and the spinner rides
   * over them. Swapping a full table for a `py-12` spinner is what made
   * Refresh shake the dialog - the body collapsed to about a tenth of its
   * height, the content-driven dialog shrank with it and re-centred, then grew
   * back a moment later when the rows returned. The rows never leave now, so
   * there is nothing to collapse.
   */
  const trackingHasRows = trackingInvitations.length > 0;
  const showTrackingInitialLoader = isLoadingInvitations && !trackingHasRows;
  const showTrackingRefreshVeil = isLoadingInvitations && trackingHasRows;

  /**
   * The per-assessment three-dot menu, as ONE definition.
   *
   * Lifted out of the list card so the version panel's rows can carry the
   * same menu. That is not a nicety: Duplicate is gated to V1, and the list
   * now shows only each assessment's latest version - so with the menu on the
   * card alone, a lineage sitting at V2 would have no reachable Duplicate at
   * all. Sharing one definition also keeps the publish-state, permission,
   * revoked-invites and version-cap gates in a single place, where a change
   * to any of them cannot land on one surface and miss the other.
   *
   * `menuKey` is what the open/closed state is keyed on, NOT the assessment
   * id: an expanded lineage puts the same assessment on screen twice (the
   * card is the latest version, and the panel lists that version too), and
   * keying on the id alone opened both dropdowns at once.
   */
  /* `variant` (the trigger itself is the shared `tf-kebab-btn` either way):
       'default' — the Job List row's menu;
       'compact' — the Assessment Versions table's Action column, where this
                   menu is the only control (it drops up sooner).
     No `ml-auto` on the wrapper: inside the version table's Action cell it
     would push the menu to the far edge of the column. */
  /* `leadingItems` go at the top of the menu, above a divider. The Assessment
     Versions table passes its row actions (View / Send / Track / Result) here,
     so its Action column holds this one menu and nothing else. */
  const renderAssessmentMenu = (
    assessment: any,
    menuKey: string = assessment.id,
    variant: 'default' | 'compact' = 'default',
    leadingItems?: ReactNode,
  ) => (
    <div className="flex items-center gap-1.5 flex-shrink-0">
      <div className="relative">
        <IconButton bare label="More actions"
          data-assessment-menu-trigger
          onClick={(e) => {
            e.stopPropagation();
            const willOpen = openMenuId !== menuKey;
            if (willOpen) {
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const spaceBelow = window.innerHeight - rect.bottom;
              /* 'compact' lists every option, so it opens on whichever side
                 has more room rather than flipping up into a shorter one. */
              setMenuDropUp(
                variant === 'compact'
                  ? spaceBelow < 320 && rect.top > spaceBelow
                  : spaceBelow < 280,
              );
              setMenuAnchor({ top: rect.top, bottom: rect.bottom, right: rect.right });
            }
            setOpenMenuId(willOpen ? menuKey : null);
          }}
          className="tf-kebab-btn"
        >
          <MoreVertical className="w-4 h-4" />
        </IconButton>

      {openMenuId === menuKey && menuAnchor && typeof document !== 'undefined' && createPortal(
          <div
            ref={openMenuRef}
            /* `fixed` and portalled to <body>, not `absolute`
               in the row. In the version panel this menu's
               cell sits inside the table's `overflow-x-auto`
               box, and overflow clipping is not something
               z-index can escape - the menu would be sliced
               off at the column edge. Placed from the
               trigger's own rect, which the click already
               measures for the drop-up decision. The menu
               closes on any scroll or resize (see the
               dismissal effect), so these coordinates cannot
               go stale while it is open.

               'compact' (the Assessment Versions table) shows
               every option: rows tightened to 2rem (py-1.5 + a
               1.25rem text-sm line) and dividers to my-0.5, set
               here on the container so the shared items keep
               their own classes. Its height is capped at the room
               between the trigger and the viewport edge (8px
               clear), so it never runs off screen; only past that
               does it scroll, inside the menu, with overscroll
               contained so reaching the end does not chain into
               the page. */
            className={`fixed w-52 max-w-[calc(100vw-1rem)] bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-gray-200 dark:border-slate-700 py-1 z-[9999] overflow-y-auto ${
              variant === 'compact'
                ? 'overscroll-contain scroll-smooth [&>button]:py-1.5 [&>div]:my-0.5'
                : 'max-h-[70dvh]'
            }`}
            style={{
              top: menuDropUp ? undefined : menuAnchor.bottom + 4,
              bottom: menuDropUp ? Math.max(8, window.innerHeight - menuAnchor.top + 4) : undefined,
              maxHeight: variant === 'compact'
                ? Math.max(
                    96,
                    menuDropUp
                      ? menuAnchor.top - 4 - 8
                      : window.innerHeight - menuAnchor.bottom - 4 - 8,
                  )
                : undefined,
              // Right-aligned to the trigger, as `right-0`
              // used to do, and kept clear of the viewport.
              left: Math.max(8, menuAnchor.right - 208),
            }}
          >
            {leadingItems && (
              <>
                {leadingItems}
                <div className="border-t border-gray-100 dark:border-slate-700/60 my-1"></div>
              </>
            )}
            {(() => {
              // Gating computed FRONT-END, on the lineage this page has
              // actually loaded, so it does not depend on which of the
              // backend's clone_* flags a deployment happens to return.
              // Two reasons to disable, and only two:
              //   1. Draft → must publish this version first.
              //   (added) Not invited → this version is still editable.
              //   2. Cap reached → the lineage already holds
              //      MAX_ASSESSMENT_VERSIONS versions, so there is no next
              //      sequential version to mint.
              //
              // What is deliberately NOT a reason any more:
              //
              //   - version > 1. Duplicate now walks the lineage forward
              //     from whichever version it is invoked on (V2 → V3,
              //     V3 → V4, V4 → V5), so gating it to V1 would stop the
              //     chain at V2.
              //   - `clone_button_disabled` / `clone_cap_reached` from the
              //     API. Both encode the OLD rules — "only V1" and a cap of
              //     3 — so honouring them would re-impose exactly the two
              //     limits this flow replaces. They stay on the mapped
              //     record for other readers; they just do not gate here.
              const isDraft = assessment.status === 'Draft';
              const capReached = isVersionCapReached(assessment);
              // Judged on THIS version's own invitations (revoked ones count):
              // a published version nobody was invited to is still editable,
              // so it is edited, not duplicated.
              const notInvited = (assessment.invitations_count || 0) === 0;
              const versionBlocked = latestVersionBlockedReason(assessment);
              const jobLocked = jobLockReason(assessment);
              const buttonDisabled = !canCreateAssessment || !!jobLocked || isDraft || notInvited || capReached || !!versionBlocked;
              const disabledReason = !canCreateAssessment
                ? 'You do not have permission to create assessments'
                : jobLocked
                ? jobLocked
                : isDraft
                ? 'Publish the assessment before duplicating.'
                : notInvited
                ? 'No candidates invited yet — edit this version instead.'
                : versionBlocked
                ? versionBlocked
                : capReached
                ? `Maximum ${MAX_ASSESSMENT_VERSIONS} versions reached — archived versions count too.`
                : '';
              return (
                <button
                  onClick={() => {
                    if (buttonDisabled) return;
                    setOpenMenuId(null);
                    handleOpenCloneModal(assessment);
                  }}
                  disabled={buttonDisabled && canCreateAssessment}
                  aria-disabled={buttonDisabled}
                  title={disabledReason || undefined}
                  className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
                    buttonDisabled
                      ? 'text-gray-400 cursor-not-allowed'
                      : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Copy className={`w-4 h-4 flex-shrink-0 ${buttonDisabled ? 'text-gray-300' : 'text-menu-icon-download'}`} />
                  <span className={MENU_ITEM_SCALE_CLASS}>Duplicate</span>
                </button>
              );
            })()}
            {assessment.status === 'Active' && (() => {
              // Revoke is only meaningful once at least one invite
              // exists, AND only once. After a recruiter has already
              // revoked invites on this assessment the action is
              // sealed — they'd duplicate the assessment to start
              // a fresh invite round, not re-run revoke.
              const hasInvites = (assessment.invitations_count || 0) > 0;
              const alreadyRevoked = !!assessment.has_revoked_invites;
              const revokeJobLocked = jobLockReason(assessment);
              const revokeDisabled = !canUpdateAssessment || !!revokeJobLocked || !hasInvites || alreadyRevoked;
              const revokeReason = !canUpdateAssessment
                ? 'You do not have permission to edit assessments'
                : revokeJobLocked
                ? revokeJobLocked
                : !hasInvites
                ? 'No invites have been sent yet.'
                : alreadyRevoked
                ? 'Invites for this assessment have already been revoked.'
                : undefined;
              return (
                <button
                  onClick={() => {
                    if (revokeDisabled) return;
                    setOpenMenuId(null);
                    handleOpenRevokeModal(assessment);
                  }}
                  disabled={revokeDisabled && canUpdateAssessment}
                  aria-disabled={revokeDisabled}
                  title={revokeReason}
                  className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
                    revokeDisabled
                      ? 'text-gray-400 cursor-not-allowed'
                      : 'text-destructive hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Ban className={`w-4 h-4 flex-shrink-0 ${revokeDisabled ? 'text-gray-300' : ''}`} />
                  <span className={MENU_ITEM_SCALE_CLASS}>Revoke pending invites</span>
                </button>
              );
            })()}
            {/* View Progress — this version's invite sends (Resume Scoring's View Progress). */}
            <button
              onClick={() => {
                setOpenMenuId(null);
                setProgressFor(assessment);
              }}
              className="group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800"
            >
              <TrendingUp className="w-4 h-4 flex-shrink-0 text-brand-blue" />
              <span className={MENU_ITEM_SCALE_CLASS}>View Progress</span>
            </button>
            <div className="border-t border-gray-100 dark:border-slate-700/60 my-1"></div>
            {/* Draft assessments hide Activate/Archive — drafts
                go through the configure-page Publish button,
                and an unpublished row has nothing meaningful
                to archive. Archived is restored through
                Unarchive, not Activate - the All Assessments
                table's and details page's action. */}
            {assessment.status === 'Archived' && (() => {
              const unarchiveJobLocked = jobLockReason(assessment);
              const unarchiveOff = !canArchiveAssessment || !!unarchiveJobLocked;
              return (
              <button
                onClick={() => {
                  if (unarchiveOff) return;
                  handleUnarchiveAssessment(assessment.id);
                }}
                aria-disabled={unarchiveOff}
                title={!canArchiveAssessment ? 'You do not have permission to unarchive assessments' : (unarchiveJobLocked ?? '')}
                className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
                  unarchiveOff ? 'text-gray-400 cursor-not-allowed opacity-60' : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                }`}
              >
                <ArchiveRestore className={`w-4 h-4 flex-shrink-0 ${unarchiveOff ? 'text-muted-foreground dark:text-gray-300' : 'text-menu-icon-archive'}`} />
                <span className={MENU_ITEM_SCALE_CLASS}>Unarchive</span>
              </button>
              );
            })()}
            {assessment.status !== 'Active' && assessment.status !== 'Draft' && assessment.status !== 'Archived' && (
              <button
                onClick={() => {
                  if (!canUpdateAssessment) return;
                  handleActivateAssessment(assessment.id);
                }}
                aria-disabled={!canUpdateAssessment}
                title={!canUpdateAssessment ? 'You do not have permission to edit assessments' : ''}
                className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
                  canUpdateAssessment ? 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800' : 'text-gray-400 cursor-not-allowed opacity-60'
                }`}
              >
                <Play className={`w-4 h-4 flex-shrink-0 ${canUpdateAssessment ? 'text-menu-icon-activate' : 'text-gray-300'}`} />
                <span className={MENU_ITEM_SCALE_CLASS}>Activate</span>
              </button>
            )}
            {assessment.status !== 'Archived' && assessment.status !== 'Draft' && (() => {
            const archiveJobLocked = jobLockReason(assessment);
            const archiveOff = !canArchiveAssessment || !!archiveJobLocked;
            return (
            <button
              onClick={() => {
                if (archiveOff) return;
                handleArchiveAssessment(assessment.id);
              }}
              aria-disabled={archiveOff}
              title={!canArchiveAssessment ? 'You do not have permission to archive assessments' : (archiveJobLocked ?? '')}
              className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 ${
                archiveOff
                  ? 'text-gray-400 cursor-not-allowed opacity-60'
                  : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
              }`}
            >
              <Archive className={`w-4 h-4 flex-shrink-0 ${archiveOff ? 'text-muted-foreground dark:text-gray-300' : 'text-menu-icon-archive'}`} />
              <span className={MENU_ITEM_SCALE_CLASS}>Archive</span>
            </button>
            );
            })()}
            {assessment.status !== 'Archived' && assessment.status !== 'Draft' && (
              <div className="border-t border-gray-100 dark:border-slate-700/60 my-1"></div>
            )}
            {assessment.status !== 'Archived' && (() => {
              const hasCandidates = assessment.invitations_count > 0;
              const deleteJobLocked = jobLockReason(assessment);
              const isDisabled = !canDeleteAssessment || !!deleteJobLocked || hasCandidates;
              const disabledReason = !canDeleteAssessment
                ? 'You do not have permission to delete assessments'
                : deleteJobLocked
                  ? deleteJobLocked
                : hasCandidates
                  ? 'Cannot delete — candidates have already been invited to this assessment'
                  : '';
              return (
                <button
                  onClick={() => {
                    if (isDisabled) return;
                    handleDeleteAssessment(assessment.id);
                  }}
                  disabled={isDisabled && canDeleteAssessment}
                  aria-disabled={isDisabled}
                  title={disabledReason}
                  className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 ${
                    isDisabled
                      ? 'text-gray-400 cursor-not-allowed opacity-60'
                      : 'text-destructive hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Trash2 className="w-4 h-4 flex-shrink-0" />
                  <span className={MENU_ITEM_SCALE_CLASS}>Delete</span>
                </button>
              );
            })()}
          </div>,
          document.body,
        )}
    </div>
    </div>
  );

  /**
   * View / Send / Track / Result for one Assessment Versions row, as ⋮ menu
   * items. They used to be icon buttons beside the menu; they now lead it, so
   * the Action column holds the menu alone. The gates are unchanged: publish
   * state, the archived and revoked-invites seals and the permission check for
   * Send, and "has it been shared with anyone" for Track and Result. A gated
   * item stays in the menu, disabled, with its reason on hover, as it did as a
   * button.
   */
  /* The flat tabs' (All / Active / Draft / Archived) extra ⋮ items: what the
     same assessment's row offers on Total Jobs (`renderAssessmentRowMenuItems`
     + the menu's Duplicate and Revoke), with the SAME rules and handlers, built
     as data for the flat table's menu, for every status. View, View Results,
     Archive / Unarchive and Delete are the table's own. */
  const buildFlatTabExtraActions = (raw: AssessmentResponse): { main: AssessmentRowAction[]; more: AssessmentRowAction[] } => {
    const assessment = mapAssessmentFromApi(raw, 0);
    const invitationsSent = assessment.invitations_count ?? assessment.candidates ?? 0;
    const hasBeenShared = invitationsSent > 0;
    const version = assessment.version ?? 1;
    const isDraft = assessment.status === 'Draft';
    const isArchived = assessment.status === 'Archived';

    // Edit — open until an invitation has gone out. The version cap does not
    // apply: republishing a never-invited version keeps its number (the
    // backend only mints a new one once candidates were invited).
    const editReason = !canUpdateAssessment
      ? 'You do not have permission to edit assessments'
      : jobLockReason(assessment)
        ? jobLockReason(assessment)!
      : hasBeenShared
        ? 'Cannot edit — this assessment has already been sent to candidates'
      : isArchived
        ? 'Archived assessments cannot be edited'
        : '';
    // Share/Invite — a Draft has nothing published to send, an Archived one is
    // out of circulation, and revoked invites seal it until duplicated.
    // Share opens the invite popup; the server checks Invite Candidates
    // (assessments:invite) — nothing server-side checks assessments:share.
    const canShare = isTenantAdmin || hasPermissionCode('assessments:invite');
    const shareReason = !canShare
      ? 'You do not have permission to share assessments'
      : jobLockReason(assessment)
        ? jobLockReason(assessment)!
      : isDraft
        ? 'Publish assessment first to share'
      : isArchived
        ? 'Archived assessments cannot be shared'
      : assessment.has_revoked_invites
        ? 'Invites for this assessment have been revoked. Duplicate it to start fresh.'
        : '';
    // Duplicate — the Total Jobs menu's gates: published, invited, under the cap.
    const capReached = isVersionCapReached(assessment);
    const versionBlockedReason = latestVersionBlockedReason(assessment);
    const jobLockedReason = jobLockReason(assessment);
    const duplicateReason = !canCreateAssessment
      ? 'You do not have permission to create assessments'
      : jobLockedReason
        ? jobLockedReason
      : isDraft
        ? 'Publish the assessment before duplicating.'
      : !hasBeenShared
        ? 'No candidates invited yet — edit this version instead.'
      : versionBlockedReason
        ? versionBlockedReason
      : capReached
        ? `Maximum ${MAX_ASSESSMENT_VERSIONS} versions reached — archived versions count too.`
        : '';
    const revokeReason = !canUpdateAssessment
      ? 'You do not have permission to edit assessments'
      : jobLockedReason
        ? jobLockedReason
      : !hasBeenShared
        ? 'No invites have been sent yet.'
        : assessment.has_revoked_invites
          ? 'Invites for this assessment have already been revoked.'
          : '';

    return {
      main: [
        {
          // A draft is unfinished — its Edit reads "Continue Editing".
          key: 'edit', label: isDraft ? 'Continue Editing' : 'Edit', icon: Pencil, iconClassName: 'text-menu-icon-edit',
          disabled: !!editReason, title: editReason || `${isDraft ? 'Continue editing' : 'Edit'} assessment V${version}`,
          run: () => handleEditAssessment(assessment),
        },
        {
          key: 'share', label: 'Share/Invite', icon: Send, iconClassName: 'text-menu-icon-share',
          disabled: !!shareReason, title: shareReason || 'Share via email',
          run: () => { void openAssessmentInvite(assessment); },
        },
        {
          key: 'track', label: 'Track', icon: Radar, iconClassName: 'text-menu-icon-secondary',
          disabled: !hasBeenShared,
          title: hasBeenShared ? `Track invitation status (${invitationsSent})` : 'Share the assessment to track invitations',
          run: () => handleTrackInvites(assessment),
        },
      ],
      more: [
        {
          key: 'duplicate', label: 'Duplicate', icon: Copy, iconClassName: 'text-menu-icon-download',
          disabled: !!duplicateReason, title: duplicateReason || undefined,
          run: () => void handleOpenCloneModal(assessment),
        },
        ...(assessment.status === 'Active' ? [{
          key: 'revoke', label: 'Revoke pending invites', icon: Ban, iconClassName: '',
          destructive: true, disabled: !!revokeReason, title: revokeReason || undefined,
          run: () => handleOpenRevokeModal(assessment),
        }] : []),
      ],
    };
  };

  const renderAssessmentRowMenuItems = (
    assessment: ReturnType<typeof mapAssessmentFromApi>,
    onView?: () => void,
  ) => {
    /* `invitations_count` is the backend's own count of invitations sent for
     * this assessment (surfaced by mapAssessmentFromApi as both
     * `invitations_count` and `candidates`). Zero means nobody has been
     * invited yet, which is what gates Track and Result below. */
    const invitationsSent = assessment.invitations_count ?? assessment.candidates ?? 0;
    const hasBeenShared = invitationsSent > 0;

    const itemClass = (disabled: boolean) =>
      `group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
        disabled
          ? 'text-gray-400 cursor-not-allowed'
          : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
      }`;
    const iconClass = (disabled: boolean, enabledColor: string) =>
      `w-4 h-4 flex-shrink-0 ${disabled ? 'text-gray-300' : enabledColor}`;

    const canShare = isTenantAdmin || hasPermissionCode('assessments:invite');
    const shareBlockedReason =
      jobLockReason(assessment) ? jobLockReason(assessment)! :
      assessment.status === 'Draft' ? 'Publish assessment first to share' :
      assessment.status === 'Archived' ? 'Archived assessments cannot be shared' :
      assessment.has_revoked_invites ? 'Invites for this assessment have been revoked. Duplicate it to start fresh.' :
      '';
    const isShareBlocked = !!shareBlockedReason;
    const trackReason = hasBeenShared
      ? `Track invitation status (${invitationsSent})`
      : 'Share the assessment to track invitations';
    /* View Results is gated on the COMPLETED count, not invitations: an
       assessment can be shared with candidates who haven't finished it yet,
       in which case there's still nothing to show on the results page. */
    const hasCompleted = (assessment.completed_count ?? 0) > 0;
    const resultReason = hasCompleted
      ? 'View results'
      : hasBeenShared
      ? 'No candidates have completed this assessment yet'
      : assessment.status === 'Draft'
      ? 'Publish the assessment to view results'
      : 'Share the assessment to view results';

    return (
      <>
        {/* Not on a Draft: a draft is opened through Edit below, on the
            Configure page it is still being built on. */}
        {onView && assessment.status !== 'Draft' && (
          <button
            onClick={() => {
              setOpenMenuId(null);
              onView();
            }}
            title={`View assessment V${assessment.version ?? 1} details`}
            className={itemClass(false)}
          >
            <Eye className={iconClass(false, 'text-menu-icon-view')} />
            <span className={MENU_ITEM_SCALE_CLASS}>View Details</span>
          </button>
        )}

        {/* Edit — the inverse of Track below: open while nothing has been
            sent (Track disabled), disabled once an invitation has gone out
            (Track enabled), which is the rule `handleEditAssessment` itself
            enforces. Archived stays read-only, as everywhere else. */}
        {(() => {
          // At MAX_ASSESSMENT_VERSIONS, the next edit-and-republish would be
          // version 6 — the backend's publish_assessment hard-blocks that
          // (see talentflow-data-plane-backend/app/services/assessment.py).
          // Greyed like the other blocks below, but deliberately NOT folded
          // into `editDisabled` / the native `disabled` attribute: a disabled
          // button eats the click, so there'd be no way to find out WHY short
          // of hovering for the title tooltip. Same fix as the JD edit icon
          // (job-details/page.tsx) — the click is how a recruiter learns the
          // reason and stays clickable for it.
          // The cap no longer blocks Edit: a never-invited version keeps its
          // number when republished, so editing it never mints a version 6.
          const editJobLocked = jobLockReason(assessment);
          const editReason = !canUpdateAssessment
            ? 'You do not have permission to edit assessments'
            : editJobLocked
            ? editJobLocked
            : hasBeenShared
            ? 'Cannot edit — this assessment has already been sent to candidates'
            : assessment.status === 'Archived'
            ? 'Archived assessments cannot be edited'
            : '';
          const editDisabled = !canUpdateAssessment || !!editJobLocked || hasBeenShared || assessment.status === 'Archived';
          const editGreyed = editDisabled;
          /* A draft isn't finished yet, so its Edit reads "Continue Editing" -
             same action, same Configure page. Status is checked loosely: the
             job row passes the list's 'Draft', a version row the API's 'draft'. */
          const isDraftVersion = String(assessment.status || '').toLowerCase() === 'draft';
          const editLabel = isDraftVersion ? 'Continue Editing' : 'Edit';
          return (
            <button
              onClick={() => {
                if (editDisabled) return;
                setOpenMenuId(null);
                handleEditAssessment(assessment);
              }}
              disabled={editDisabled && canUpdateAssessment}
              aria-disabled={editDisabled}
              title={editReason || `${isDraftVersion ? 'Continue editing' : 'Edit'} assessment V${assessment.version ?? 1}`}
              className={itemClass(editGreyed)}
            >
              <Pencil className={iconClass(editGreyed, 'text-menu-icon-edit')} />
              <span className={MENU_ITEM_SCALE_CLASS}>{editLabel}</span>
            </button>
          );
        })()}

        {/* Share via Email. Every row in this table IS a created assessment;
            what decides whether it can be shared is unchanged: a Draft has
            nothing published to send, an Archived one is out of circulation,
            and one whose invites were revoked is sealed until duplicated. */}
        <button
          onClick={() => {
            if (!canShare || isShareBlocked) return;
            setOpenMenuId(null);
            void openAssessmentInvite(assessment);
          }}
          disabled={isShareBlocked && canShare}
          aria-disabled={isShareBlocked || !canShare}
          title={!canShare ? 'You do not have permission to share assessments' : (shareBlockedReason || 'Share via email')}
          className={itemClass(isShareBlocked || !canShare)}
        >
          <Send className={iconClass(isShareBlocked || !canShare, 'text-menu-icon-share')} />
          <span className={MENU_ITEM_SCALE_CLASS}>Share/Invite</span>
        </button>

        {/* Track Invites — always offered, enabled once the assessment has been
            shared with at least one candidate. */}
        <button
          onClick={() => {
            if (!hasBeenShared) return;
            setOpenMenuId(null);
            handleTrackInvites(assessment);
          }}
          disabled={!hasBeenShared}
          title={trackReason}
          className={itemClass(!hasBeenShared)}
        >
          <Radar className={iconClass(!hasBeenShared, 'text-menu-icon-secondary')} />
          <span className={MENU_ITEM_SCALE_CLASS}>Track</span>
        </button>

        {/* View Results — gated on the completed count: with nobody finished
            yet (whether or not anyone has been invited) the results page
            would open empty. */}
        <button
          onClick={() => {
            if (!hasCompleted || assessment.status === 'Draft') return;
            setOpenMenuId(null);
            /* Opened on the row's own coordinates: the JOB VERSION it sits
               under (the JD row the assessment points at) AND the ASSESSMENT
               VERSION it is — the same page, with the same two selectors, the
               Job List row's Result opens. `view=total` opens it on Total
               Candidates, as that Result button does. */
            const jobScope = assessment.jd_id ? encodeURIComponent(assessment.jd_id) : 'all';
            const versionScope = typeof assessment.version === 'number' ? assessment.version : 'all';
            openJobResults(`/recruitment/assessments/${assessment.id}/results?job_version_id=${jobScope}&assessment_version=${versionScope}&view=total`);
          }}
          disabled={!hasCompleted}
          title={resultReason}
          className={itemClass(!hasCompleted)}
        >
          <BarChart className={iconClass(!hasCompleted, 'text-menu-icon-score')} />
          <span className={MENU_ITEM_SCALE_CLASS}>View Results</span>
        </button>
      </>
    );
  };

  /* First load: the page itself renders at once, with skeleton figures in the
     stat cards until /assessments/stats lands. It used to return a full-page
     skeleton here instead, which kept the list (AllAssessmentsTable / Total
     Jobs) from MOUNTING until the stats were back — so its first page was
     only requested after them, one round trip later (~0.7 s on staging).
     Now the stats and the first page go out together. */
  const statValuePlaceholder = <Skeleton className="h-6 w-10 inline-block align-middle" />;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Assessments' }]} />
        <PageHelp id="assessments" title={PAGE_HELP.assessments.title} tips={PAGE_HELP.assessments.tips} guideHref="/help?article=create-assessments" className="mb-4" />
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5">
          <div className="flex items-start gap-3">
            <div className="hidden sm:flex w-9 h-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <h1 className="tf-page-title mb-0.5">Assessment Management</h1>
              <p className="tf-meta lg:text-sm">
                Create and manage skill assessments for candidates{' '}
                <InfoHint text={HELP_TEXT.assessmentUnits} label="How assessment units are used" />
              </p>
              {preSelectedJdId && preSelectedJdTitle && (
                <div className="mt-2 flex items-center gap-2 min-w-0">
                  <div className="inline-flex items-center gap-2 max-w-full min-w-0 bg-brand-blue/5 text-brand-blue px-3 py-1.5 rounded-lg ring-1 ring-brand-blue/20">
                    <Info className="w-4 h-4 shrink-0" />
                    <span className="text-sm font-medium min-w-0 truncate" title={preSelectedJdTitle}>Filtered by JD: {preSelectedJdTitle}</span>
                    <IconButton bare label="Clear filter"
                      onClick={() => router.push('/recruitment/assessments')}
                      className="ml-1 shrink-0 hover:bg-brand-blue/10 rounded p-0.5 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* Phones: Questions / Invite share a row and Create takes its own full row —
              the Job Openings header's full-width buttons. From sm unchanged. */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 [&>*]:max-sm:w-full">
            {/* Assessment Quota Badge with color coding - use stats.units_consumed for consistency */}
            {totalUnits > 0 && (
              <UnitsBadge
                module="Assessment"
                available={availableUnits}
                total={totalUnits}
                unlimited={isUnlimited}
                /* Phones: its own full row, so the number and "Units Left"
                   have room instead of squeezing into half of one. */
                className={`max-sm:col-span-2 ${UNITS_BADGE_AS_BUTTON}`}
              />
            )}
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (!canAccessHRQuestionBank) return;
                // Tells the question bank which module to name in its breadcrumb.
                try { sessionStorage.setItem('questionBankSource', 'assessments'); } catch { /* ignore */ }
                router.push('/recruitment/hr-question-bank');
              }}
              aria-disabled={!canAccessHRQuestionBank}
              title={!canAccessHRQuestionBank ? 'You do not have permission to access the HR Question Bank' : undefined}
              icon={<ClipboardList className="w-4 h-4" />}
              className={`px-3 ${!canAccessHRQuestionBank ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="hidden sm:inline">HR Question Bank</span>
              <span className="sm:hidden">Questions</span>
            </Button>
            {/* Send Invite — opens THE invite popup with no job, so it starts on
                its own picker of every published assessment (the AI Interviews
                page's Send Invite does the same). Gated on the permission the
                server checks for sending (`assessments:invite`); greyed with a
                tooltip, never hidden. */}
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (!canInviteFromStatusTab) return;
                openInviteDialog({
                  kind: 'assessment',
                  /* Opened from a job's Assessments page: start on that job. */
                  job: preSelectedJdId && preSelectedJdTitle
                    ? { jdId: preSelectedJdId, jdTitle: preSelectedJdTitle }
                    : undefined,
                  onSent: () => {
                    void reloadAssessments();
                    void refreshInviteSurfaces();
                  },
                });
              }}
              aria-disabled={!canInviteFromStatusTab}
              title={
                !canInviteFromStatusTab
                  ? 'You do not have permission to invite candidates'
                  : 'Send an assessment invitation'
              }
              icon={<Send className="w-4 h-4" />}
              className={`px-3 ${!canInviteFromStatusTab ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="hidden sm:inline">Send Invite</span>
              <span className="sm:hidden">Invite</span>
            </Button>
            {onOpenCandidateView && (
              <Button variant="secondary" size="md" onClick={onOpenCandidateView} icon={<Eye className="w-4 h-4" />} >
                Preview Candidate View
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (!canCreateAssessment) return;
                handleOpenCreation();
              }}
              // Same "units left" as the badge and the header (shared quota).
              disabled={asUnitsExhausted}
              aria-disabled={!canCreateAssessment}
              title={!canCreateAssessment ? 'You do not have permission to create assessments' : (asUnitsExhausted ? noUnitsReason('Assessment') : '')}
              icon={<Plus className="w-4 h-4" />}
              className={`max-lg:hidden max-sm:col-span-2 px-3 ${!canCreateAssessment ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="hidden sm:inline">Create AI Assessment</span>
                <span className="sm:hidden">Create</span>
              </Button>
            <MobileActionBar>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  if (!canCreateAssessment) return;
                  handleOpenCreation();
                }}
                disabled={asUnitsExhausted}
                aria-disabled={!canCreateAssessment}
                title={!canCreateAssessment ? 'You do not have permission to create assessments' : (asUnitsExhausted ? noUnitsReason('Assessment') : '')}
                icon={<Plus className="w-4 h-4" />}
                className={!canCreateAssessment ? 'opacity-50 cursor-not-allowed' : ''}
              >
                Create AI Assessment
              </Button>
            </MobileActionBar>
          </div>
        </div>

        {/* Assessment units, in the shared units system: a reminder once 90%
            or more are used, a warning (what is paused) when none are left. */}
        {isQuotaPlanActive && !isUnlimited && availableUnits !== null && availableUnits > 0 && unitState(availableUnits, totalUnits) === 'low' && (
          <UnitsNotice kind="low" module="Assessment" available={availableUnits} total={totalUnits} className="mb-4 sm:mb-6" />
        )}
        {asUnitsExhausted && (
          <UnitsNotice kind="out" module="Assessment" paused="Creating and sending assessments" className="mb-4 sm:mb-6" />
        )}

        {/* Summary — the shared StatsCard / StatsCardGrid from
            /recruitment/job-openings (the master reference those tokens were
            extracted from), the same `space-y-3 sm:space-y-4 mb-4 sm:mb-6`
            shell, the same neutral tone, `sparkline={false}` and
            `showClickArrow` on every card, and the same click-through into the
            list. Card design, tokens and spacing are untouched; only the
            metrics and the tab each one opens changed.

            Five cards, so the grid is on `columns={5}` — the shared
            1-up / 2-up / 3-up / 5-up ladder, which is what keeps a five-card
            row from leaving one orphan tile on its own line. Nothing else
            about the row changed: same shell, same gaps, same tone.

            Every card stays on THIS page: each selects a tab and reveals the
            list, so the row is five ways into one screen.

            Each card opens the tab that shows the rows it counts:

              Total Jobs          -> the Total Jobs tab, which is the
                                     job-grouped list. `totalJobs`, the
                                     distinct jobs that HAVE assessments
                                     (stats.total_jobs_with_assessments). It leads the
                                     row for the same reason its tab leads the
                                     tab strip: the job is what an assessment
                                     hangs off, so it is the widest of these
                                     counts.
              Total Assessments   -> the All Assessments tab.
                                     `stats.total_assessments`.
              Active Assessments  -> the Active tab. `stats.active_assessments`,
                                     the backend's count of `published` rows —
                                     the SAME status
                                     the embedded list requests, so the card and
                                     the tab it opens cannot report different
                                     numbers.
              Draft Assessments   -> the Draft tab. `stats.draft_assessments`,
                                     against that tab's `status: 'draft'`
                                     request — the same construction, so the
                                     same guarantee.
              Total Assessed      -> the Candidate Results tab, which lists the
                                     completed attempts across every
                                     assessment. `candidatesAssessed`, derived
                                     above.

            The All, Active and Draft tabs render the flat one-row-per-
            assessment table in this page. Candidate Results keeps its aggregate
            result table here as well. The Total Jobs tab remains the
            job-grouped list.

            No new endpoint: the four assessment figures come from the single
            `assessmentService.getStats()` call this page already makes on mount
            (and re-makes through `reloadStats`), and the job count is derived
            from the `jobs` prop the route already fetched. Nothing here is a
            literal.

            Icons come from the vocabulary already in use — `Briefcase` is what
            the Job Openings list marks its own Total Jobs card with, `Users` is
            what this page marks candidate results with, `Globe` is what the
            sibling AI Interviews overview marks its "Active / published & live"
            card with, and `Pencil` is this page's own edit-a-draft icon, which
            is what a draft assessment is: one still being written. (The tab
            pills these cards open are text-only, so none of this is shared
            with them.) */}
        <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-6">
          {/* The cards are tenant-wide on purpose; say so, so a narrowed list
              below (and its tab badges) doesn't read as the cards being wrong. */}
          <p className="tf-caption text-gray-500 dark:text-slate-400">All assessments · not affected by search or filters</p>
          <StatsCardGrid columns={4}>
            {/* Total Jobs — the count of jobs (that have an assessment) this
                tenant has, opening the job-grouped Total Jobs tab, which is
                the list those jobs are the rows of. Same shared StatsCard as
                the four beside it, on the same neutral tone with
                `sparkline={false}` and `showClickArrow`, so it is the row's
                fifth card rather than a card of its own kind.
                `totalJobs` (`stats.total_jobs_with_assessments`) comes off
                the SAME `/assessments/stats` response the other four read —
                see the note above — so it gates on `isLoadingStats` the same
                way they do; showing its 0-until-loaded default instead used
                to read as "this tenant has zero jobs" while the real request
                was still in flight (or had failed silently). */}
            <StatsCard
              tone="neutral"
              active={isOverviewCardActive('jobs')}
              showClickArrow
              icon={Briefcase}
              label="Configured Jobs"
              value={isLoadingStats ? statValuePlaceholder : totalJobs}
              sparkline={false}
              onClick={() => openAssessmentsList('jobs')}
            >
              {/* The versions behind the job count: every assessment row is
                  one version of a job's assessment (Total Assessments). */}
              {!isLoadingStats && (
                <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                  {stats.total_assessments} {stats.total_assessments === 1 ? 'version' : 'versions'}
                </span>
              )}
            </StatsCard>
            {/* Total Assessments now opens the All Assessments TAB on this page
                rather than routing to /recruitment/assessments/all. That route
                still exists and still works if opened directly — nothing about
                it changed; this card simply no longer leaves the page to reach
                it. */}
            <StatsCard
              tone="neutral"
              active={isOverviewCardActive('all')}
              showClickArrow
              icon={FileText}
              label="Total Assessments"
              value={isLoadingStats ? statValuePlaceholder : stats.total_assessments}
              sparkline={false}
              onClick={() => openAssessmentsList('all')}
            >
              {!isLoadingStats && (
                <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                  {stats.total_assessments} {stats.total_assessments === 1 ? 'version' : 'versions'}
                </span>
              )}
            </StatsCard>
            <StatsCard
              tone="neutral"
              active={isOverviewCardActive('active')}
              showClickArrow
              icon={Globe}
              label="Active Assessments"
              value={isLoadingStats ? statValuePlaceholder : stats.active_assessments}
              sparkline={false}
              onClick={() => openAssessmentsList('active')}
            >
              {!isLoadingStats && (
                <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                  {stats.active_assessments} {stats.active_assessments === 1 ? 'version' : 'versions'}
                </span>
              )}
            </StatsCard>
            <StatsCard
              tone="neutral"
              active={isOverviewCardActive('completed-candidates')}
              showClickArrow
              icon={Users}
              label="Total Assessed"
              value={isLoadingStats ? statValuePlaceholder : candidatesAssessed}
              sparkline={false}
              onClick={() => openAssessmentsList('completed-candidates')}
            >
              {/* The people behind the attempt count, like the versions pill
                  under Configured Jobs. */}
              {!isLoadingStats && uniqueCandidatesAssessed !== undefined && (
                <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                  {uniqueCandidatesAssessed} {uniqueCandidatesAssessed === 1 ? 'candidate' : 'candidates'}
                </span>
              )}
            </StatsCard>
          </StatsCardGrid>
        </div>

        {pageView === 'list' && (
        <ListToolbarSlotProvider value={toolbarSlot.node}>
        <div ref={listSectionRef} className="scroll-mt-4" aria-hidden="true" />

        {/* No section heading above the search row - the pills already name
            the tab, and the count is the search row's "X of Y" badge. */}

        {/* One toolbar card, laid out like the Job Descriptions page's
            (components/JobsListing.tsx): search + More Filters on top, a rule,
            then the tab pills. The rule is the slot's bottom border, so a tab
            with no toolbar (Settings) leaves no stray line above the pills;
            `[&>*:last-child:not(:first-child)]:mb-3` spaces an open filter
            panel (or the match line) off that rule the way the toolbar row's
            own mb-3 already does when it is alone. */}
        {/* Phones (globals.css, `.tf-jobs-toolbar`): the Job Openings list's lines —
              ( search ............ ) (⚙) [≡ ⊞]
              Jobs 0  All 2  Active 1  Draft 1  Archi…   ← underlined tabs, scroll sideways
                                         [⇅ Sort ▾] [↻]
            From sm the card is unchanged. */}
        <div className="tf-jobs-toolbar tf-card p-3 sm:p-4 mb-4">

        {/* THE search position for this page: one row, directly above the tab
            pills, for every tab.

            It used to be this block alone — gated to Total Jobs and Archived,
            the two tabs the page lists itself — and each remaining tab drew its
            own search somewhere else: All/Active/Draft inside
            `AllAssessmentsTable`, Activity Logs inside its card's header,
            Invitation Status inside the card as an `InviteFilterBar`, Consent
            Logs as a hand-built filter row, Candidate Results not at all. Same
            search box, five different places, so changing tab moved it.

            Now the slot is the page's and every tab renders THROUGH it (see
            `ListToolbarPortal`), including the tabs whose content is a
            component of its own. Each toolbar keeps its own state, its own
            placeholder and its own filter fields — what is shared is the row,
            its position and its order: search, More Filters, Reset, count
            badge. */}
        <ListToolbarSlot ref={toolbarSlot.ref} className="tf-jobs-slot mb-3 [&>*:last-child:not(:first-child)]:mb-3" />

        {/* Total Jobs and Archived — the two tabs the page lists itself. Same
            ListToolbar and handlers as before (More Filters now opens a popup); the
            wrapper div is the shared slot above.
            No assessments in the module (`assessmentModuleEmpty`, nothing
            narrowing) → no toolbar; the empty state carries Create. */}
          {!activeTabOwnsListContent
            && !(assessmentModuleEmpty && !assessmentListNarrowed) && (
            <ListToolbarPortal>
              <ListToolbar
                searchValue={assessmentListSearch.query}
                // The hook debounces (350ms) into `appliedQuery` before the
                // request, so the toolbar hands keystrokes straight through.
                searchDebounceMs={0}
                onSearchChange={assessmentListSearch.setQuery}
                searchPlaceholder="Search job ID, job name, assessment title or AS-N..."
                searchClearable
                /* More Filters opens a popup beside the button (a bottom sheet
                   on phones). Its controls edit the hook's draft: Apply
                   commits it, closing without Apply drops it. */
                filtersOpen={showAssessmentFilters}
                onFiltersOpenChange={(open) => {
                  if (!open) assessmentListSearch.discardDraft();
                  setShowAssessmentFilters(open);
                }}
                filtersPopover={
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                      <div>
                        <label htmlFor="assessment-type" className="block tf-caption mb-1.5">
                          Type
                        </label>
                        <FilterSelect
                          id="assessment-type"
                          value={assessmentListSearch.draftFilters.type}
                          onChange={(v) => assessmentListSearch.setDraftFilter('type', v as typeof filterType)}
                          options={[
                            { value: 'all', label: 'All types' },
                            { value: 'Technical', label: 'Technical' },
                            { value: 'Coding', label: 'Coding' },
                          ]}
                          className="w-full sm:w-full min-w-0 py-2 sm:py-2 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label htmlFor="assessment-status" className="block tf-caption mb-1.5">
                          Status
                        </label>
                        <FilterSelect
                          id="assessment-status"
                          value={assessmentListSearch.draftFilters.status}
                          onChange={(v) => assessmentListSearch.setDraftFilter('status', v)}
                          options={[{ value: 'all', label: 'All statuses' }, ...TOTAL_JOBS_STATUS_OPTIONS]}
                          className="w-full sm:w-full min-w-0 py-2 sm:py-2 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                        />
                      </div>


                      <FilterRangeRow>
                        <div>
                          <label htmlFor="assessment-created-from" className="block tf-caption mb-1.5">
                            Created from
                          </label>
                          <DateField
                            id="assessment-created-from"
                            value={assessmentListSearch.draftFilters.createdFrom}
                            max={assessmentListSearch.draftFilters.createdTo || undefined}
                            onChange={(v) => assessmentListSearch.setDraftFilter('createdFrom', v)}
                            today={istDayKey()}
                            className="min-w-0"
                          />
                        </div>

                        <div>
                          <label htmlFor="assessment-created-to" className="block tf-caption mb-1.5">
                            Created to
                          </label>
                          <DateField
                            id="assessment-created-to"
                            value={assessmentListSearch.draftFilters.createdTo}
                            min={assessmentListSearch.draftFilters.createdFrom || undefined}
                            onChange={(v) => assessmentListSearch.setDraftFilter('createdTo', v)}
                            today={istDayKey()}
                            className="min-w-0"
                          />
                        </div>
                      </FilterRangeRow>

                      <div>
                        <label htmlFor="assessment-creator" className="block tf-caption mb-1.5">
                          Created by
                        </label>
                        <FilterSelect
                          id="assessment-creator"
                          value={assessmentListSearch.draftFilters.createdBy}
                          onChange={(v) => assessmentListSearch.setDraftFilter('createdBy', v)}
                          options={[
                            { value: 'all', label: 'Anyone' },
                            ...assessmentCreators,
                          ]}
                          className="w-full sm:w-full min-w-0 py-2 sm:py-2 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                        />
                      </div>
                      <FilterNumberRange
                        idPrefix="assessment-invitations"
                        label="Invitations"
                        min={assessmentListSearch.draftFilters.invitationsMin}
                        max={assessmentListSearch.draftFilters.invitationsMax}
                        onMinChange={(v) => assessmentListSearch.setDraftFilter('invitationsMin', v)}
                        onMaxChange={(v) => assessmentListSearch.setDraftFilter('invitationsMax', v)}
                      />
                      <FilterNumberRange
                        idPrefix="assessment-completed"
                        label="Completed"
                        min={assessmentListSearch.draftFilters.completedMin}
                        max={assessmentListSearch.draftFilters.completedMax}
                        onMinChange={(v) => assessmentListSearch.setDraftFilter('completedMin', v)}
                        onMaxChange={(v) => assessmentListSearch.setDraftFilter('completedMax', v)}
                      />
                      {serverTotalJobs && (
                        <FilterNumberRange
                          idPrefix="assessment-job-versions"
                          label="Job versions"
                          min={assessmentListSearch.draftFilters.jobVersionsMin}
                          max={assessmentListSearch.draftFilters.jobVersionsMax}
                          onMinChange={(v) => assessmentListSearch.setDraftFilter('jobVersionsMin', v)}
                          onMaxChange={(v) => assessmentListSearch.setDraftFilter('jobVersionsMax', v)}
                        />
                      )}
                    </div>
                    <FilterChipsPanelLine chips={assessmentListChips} />
                  </>
                }
                filtersPopoverFooter={
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={assessmentListSearch.draftFilters.type === 'all' && assessmentListSearch.draftFilters.status === 'all' && assessmentListSearch.draftFilters.createdBy === 'all' && !assessmentListSearch.draftFilters.createdFrom && !assessmentListSearch.draftFilters.createdTo && !assessmentListSearch.draftFilters.invitationsMin && !assessmentListSearch.draftFilters.invitationsMax && !assessmentListSearch.draftFilters.completedMin && !assessmentListSearch.draftFilters.completedMax && !assessmentListSearch.draftFilters.jobVersionsMin && !assessmentListSearch.draftFilters.jobVersionsMax}
                      onClick={() => {
                        assessmentListSearch.setDraftFilter('type', 'all');
                        assessmentListSearch.setDraftFilter('status', 'all');
                        assessmentListSearch.setDraftFilter('createdBy', 'all');
                        assessmentListSearch.setDraftFilter('createdFrom', '');
                        assessmentListSearch.setDraftFilter('createdTo', '');
                        (['invitationsMin', 'invitationsMax', 'completedMin', 'completedMax', 'jobVersionsMin', 'jobVersionsMax'] as const)
                          .forEach((key) => assessmentListSearch.setDraftFilter(key, ''));
                      }}
                    >
                      Clear all
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        assessmentListSearch.applyFilters();
                        setShowAssessmentFilters(false);
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                }
                activeFilterCount={assessmentFilterCount}
                filtersApplied={assessmentFiltersActive}
                onClearFilters={clearAssessmentFilters}
                /* Active filter tags: hover popup on More Filters (lg+). */
                filterChips={assessmentListChips}
                className="mb-0"
                /* The page-wide List / Card switch, pinned far right. */
                trailing={<ListViewToggle value={listDisplayMode} onChange={setListDisplayMode} />}
              />

              {/* While a search / filter narrows the list: how many match,
                  and one way back to everything. */}
              {assessmentListNarrowed && !isLoading && !totalJobsWaiting && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1" role="status" aria-live="polite">
                  <p className="tf-body-secondary">
                    Showing <span className="font-semibold text-gray-900 dark:text-slate-50">{assessmentResultCount.toLocaleString()}</span>
                    {' '}result{assessmentResultCount === 1 ? '' : 's'}
                    {assessmentSearchQuery.trim() ? <> for &ldquo;{assessmentSearchQuery.trim()}&rdquo;</> : null}
                  </p>
                  <button type="button" onClick={clearAssessmentFilters} className="text-sm font-medium text-brand-blue hover:underline">
                    Clear all
                  </button>
                </div>
              )}
            </ListToolbarPortal>
          )}

        {/* ── Tabs, BELOW the filters, in the Job Openings status-pill
            treatment ──────────────────────────────────────────────────────
            Taken from that page's "Row 2: Status tabs" block
            (components/JobsListing.tsx): the same `flex items-center gap-2
            flex-wrap` container behind a `Show:` label, the same
            `px-3 py-1.5 rounded-lg text-sm transition-all` pill,
            the same solid `bg-brand-blue text-white shadow-sm
            shadow-brand-blue/25` active state and the same tinted
            `bg-brand-blue/5 … hover:bg-brand-blue/10` resting state.

            `rounded-lg`, not `rounded-full`: that is what the reference page
            uses, and matching the reference is what was asked for.

            The tabs are DATA here rather than nine hand-written buttons. The
            underline strip they replace repeated its full class string on every
            button, which is how two of them (Activity Logs and Consent Logs)
            had drifted to `py-3 sm:py-4` while the rest sat at `py-2.5 sm:py-3`
            — a difference nothing intended. One class string, one map, and a
            new tab cannot arrive with different padding.

            Every `key` is the value `activeTab` already held and every handler
            is still `setActiveTab`, so each tab's behaviour is untouched;
            `adminOnly` reproduces the `isTenantAdmin` gate the two log tabs
            were already wrapped in. Short labels keep the mobile row from
            overflowing, exactly as the strip's `sm:hidden` spans did. */}
        {(() => {
          /* The row splits into the tabs that show assessment data and the
             three that don't — Activity Logs, Consent Logs, Settings are the
             page's own records and configuration, not a cut of the list — with
             the reference page's divider between them.

             Divider, spacing and placement are the Job Openings status-tab
             row's, verbatim: `sm:ml-2 sm:border-l sm:border-gray-200 sm:pl-3`
             on the wrapper of the trailing group (see the AI/Manual group in
             components/JobsListing.tsx). It is a left border on the group
             rather than a divider element, so there is nothing decorative in
             the row, and it is `sm:`-only because both rows wrap on a phone,
             where a vertical rule would end up pointing at nothing. The one
             addition is this file's dark border token, which the reference —
             a light-only page — has no equivalent for.

             `flex-wrap` on the group as well as the row: the reference group
             holds one compact segmented control, this one holds three
             full-width pills, which need to be able to wrap among themselves
             on a narrow screen.

             The pill itself is untouched — same single class string, same
             `setActiveTab` handler, same admin gate, rendered by one function
             for both groups so the two cannot drift apart. */
          /* The seven list tabs are text-only; `icon` survives only on the three
             after the divider. Omitting the key is all it takes — the renderer
             already draws the glyph conditionally (`'icon' in tab`), which is
             what let All Assessments, Active and Draft go without one from the
             start. */
          /* Labels only — no counts in the pills.

             The count for whatever is on screen lives in the search row above,
             as the `ListCountBadge` that closes it. That is the arrangement on
             /recruitment/resume-scoring, this row's reference page: its search
             row ends with "24 of 56 candidates" and its "Show:" pills below
             carry nothing but their names.

             A number in the pill as well would be a second count a few pixels
             from the first, and a worse one: the badge states the narrowing
             ("18 of 42"), which is the figure that actually moves as you search,
             while a pill can only ever show a fixed total. It also widened
             every pill enough to wrap the row onto a third line. */
          const TABS = ([
            // Full name on phones too (the strip scrolls sideways); "Jobs" only from lg to 2xl.
            /* Narrowed: what matches the search / filters (`tabBadgeStats`);
               Configured Jobs on its own tab is the list's own job total. */
            { key: 'jobs', label: 'Configured Jobs', short: 'Jobs', fullOnPhone: true, count: tabBadgeStats ? (activeTab === 'jobs' ? totalJobsPaged.total : tabBadgeStats.total_jobs_with_assessments ?? 0) : totalJobs },
            { key: 'all', label: 'All Assessments', short: 'All', count: (tabBadgeStats ?? stats).total_assessments },
            { key: 'active', label: 'Active', count: (tabBadgeStats ?? stats).active_assessments },
            { key: 'draft', label: 'Draft', count: (tabBadgeStats ?? stats).draft_assessments ?? 0 },
            { key: 'archived', label: 'Archived', count: (tabBadgeStats ?? stats).archived_assessments ?? 0 },
            { key: 'completed-candidates', label: 'Results', count: candidatesAssessed },
            { key: 'invitation-status', label: 'Invitation Status', short: 'Invites', count: stats.total_invitations },
            // Its own tab, beside Settings — as on the AI Interviews page. It
            // used to be an admin-only sub-tab inside Settings.
            // Icon-only, with the name as aria-label + tooltip. Activity Logs
            // is one of its sub-tabs.
            { key: 'settings', label: 'Settings', icon: SettingsIcon, iconOnly: true },
          ] as const);

          /* Which tabs sit after the divider. Named by key rather than by
             position so reordering the list above cannot silently move the
             divider. */
          const AFTER_DIVIDER: readonly string[] = ['settings'];
          /* The pills that follow the search / filters (see `tabBadgeStats`). */
          const FILTERED_BADGE_TABS: readonly string[] = ['jobs', 'all', 'active', 'draft', 'archived'];
          /* Candidates and invitations — their own divided group between the
             assessment lists and Settings, as on the AI Interviews page. */
          const CANDIDATE_GROUP: readonly string[] = ['completed-candidates', 'invitation-status'];

          /* One pill class for the row — the tab pills and Clear Sort beside
             Settings — so the button sits at exactly Settings' size. */
          const TAB_PILL_CLASS = 'px-2.5 h-9 rounded-lg text-sm font-medium transition-all whitespace-nowrap inline-flex items-center gap-1.5';
          const TAB_PILL_IDLE_CLASS = 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue';
          const TAB_PILL_ICON_CLASS = 'w-3.5 h-3.5 sm:w-4 sm:h-4';

          const renderTabPill = (tab: (typeof TABS)[number]) => {
            const TabIcon = 'icon' in tab ? tab.icon : undefined;
            const isActive = activeTab === tab.key;
            if ('iconOnly' in tab && tab.iconOnly && TabIcon) {
              /* IconButton (no wrapper element), so on phones the tab strip's
                 `> div > button` styles in globals.css still reach it. */
              return (
                <IconButton
                  bare
                  key={tab.key}
                  label={tab.label}
                  tooltipPosition="bottom"
                  onClick={() => openAssessmentsList(tab.key, false)}
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${TAB_PILL_CLASS} w-9 justify-center !px-0 ${
                    isActive
                      ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                      : TAB_PILL_IDLE_CLASS
                  }`}
                >
                  <TabIcon className="w-4 h-4" aria-hidden />
                </IconButton>
              );
            }
            return (
              <button
                key={tab.key}
                /* Same as the stat cards (and the AI Interviews tab pills):
                   switch tab AND scroll the list section to the top. A bare
                   setActiveTab left the page parked on the stat cards. */
                /* No scroll: the pills sit right above the table, so a tab
                   switches the table in place and the page stays put. */
                onClick={() => openAssessmentsList(tab.key, false)}
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? 'page' : undefined}
                className={`${TAB_PILL_CLASS} ${
                  isActive
                    ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                    : TAB_PILL_IDLE_CLASS
                }`}
              >
                {TabIcon && <TabIcon className={TAB_PILL_ICON_CLASS} />}
                {'short' in tab && tab.short ? (
                  /* Short labels on phones, and from lg to 2xl too: at 1280 (a
                     laptop at 150% display scale) the full labels wrapped the
                     row, leaving Activity Logs · Settings and Refresh alone. */
                  <>
                    <span className={`${'fullOnPhone' in tab ? 'inline' : 'hidden sm:inline'} lg:max-2xl:hidden`}>{tab.label}</span>
                    <span className={`${'fullOnPhone' in tab ? 'hidden' : 'sm:hidden'} lg:max-2xl:inline`}>{tab.short}</span>
                  </>
                ) : (
                  tab.label
                )}
                {'count' in tab && (
                  /* Drawn while the stats load too (a pulsing placeholder the
                     size of a two-digit count), so the pills do not widen and
                     reflow the row when the numbers arrive. */
                  <span className={`px-1.5 py-0.5 rounded text-xs font-semibold tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-brand-blue ring-1 ring-brand-blue/15 dark:bg-slate-800'
                  } ${isLoadingStats || (tabBadgesPending && FILTERED_BADGE_TABS.includes(tab.key)) ? 'animate-pulse motion-reduce:animate-none text-transparent' : ''}`}>
                    {isLoadingStats || (tabBadgesPending && FILTERED_BADGE_TABS.includes(tab.key)) ? '00' : tab.count.toLocaleString()}
                  </span>
                )}
              </button>
            );
          };

          /* Sort by: every list tab. Results, invitations and the single-status
             tabs (Active / Draft / Archived) have no other status to float, so
             they get Newest / Oldest only. */
          const dateOnlySort = activeTab === 'completed-candidates' || activeTab === 'invitation-status'
            || activeTab === 'active' || activeTab === 'draft' || activeTab === 'archived';
          const showSortBy = activeTab === 'jobs' || showFlatAssessmentTable || dateOnlySort;
          /* The open tab has no rows, so there is nothing to sort or select. False
             while its count is still loading, so the controls don't blink. */
          const openTabEmpty = (() => {
            if (activeTab === 'completed-candidates') return !completedResultsPaged.loading && !completedResultsPaged.error && completedResultsPaged.total === 0;
            if (activeTab === 'invitation-status') {
              return !isLoadingInviteStatus && inviteStatusSettled && !inviteStatusError
                && (inviteServerStats !== null ? inviteServerTotal : inviteStatusRows.length) === 0;
            }
            if (isLoadingStats || tabBadgesPending) return false;
            const open = TABS.find((tab) => tab.key === activeTab);
            return !!open && 'count' in open && open.count === 0;
          })();

          const visibleTabs = TABS.filter((tab) => !('adminOnly' in tab && tab.adminOnly) || isTenantAdmin);

          return (
            <div className="tf-jobs-contents flex items-center gap-1.5 flex-wrap">
              {/* Select all, before the pills. The tab on screen draws its own
                  into this slot (this page's rows); Configured Jobs — and
                  Activity Logs / Settings, which have no rows — show it greyed
                  out. `tf-jobs-select`: phones put it on the Sort · Refresh
                  line (globals.css). */}
              {/* The greyed Select All is always here as the slot's first child,
                  and hides as soon as the tab's own one is portalled in after
                  it — so the slot never empties while a tab loads and the pills
                  beside it don't jump. */}
              <div ref={setSelectAllSlotEl} className="tf-jobs-select flex [&:has(>:nth-child(2))>:first-child]:hidden">
                {(
                  <ToolbarSelectAll
                    disabled
                    disabledReason={activeTab === 'jobs' ? 'Select all is not available on Configured Jobs' : activeTab === 'settings' || openTabEmpty ? 'Nothing to select here' : 'Loading…'}
                    selectedCount={0}
                    allSelected={false}
                    pageCount={0}
                    onSelectPage={() => {}}
                    onClear={() => {}}
                  />
                )}
              </div>
              {/* `contents` from sm (the row as before); on phones one underlined strip. */}
              <div className="tf-jobs-status-tabs contents" role="tablist" aria-label="Assessment views">
              {visibleTabs.filter((tab) => !AFTER_DIVIDER.includes(tab.key) && !CANDIDATE_GROUP.includes(tab.key)).map(renderTabPill)}
              <div className="max-md:contents flex items-center gap-1.5 flex-wrap md:ml-1 md:border-l-2 md:border-gray-400 dark:md:border-slate-500 md:pl-2">
                {visibleTabs.filter((tab) => CANDIDATE_GROUP.includes(tab.key)).map(renderTabPill)}
              </div>
              <div className="max-md:contents flex items-center gap-1.5 flex-wrap md:ml-1 md:border-l-2 md:border-gray-400 dark:md:border-slate-500 md:pl-2">
                {visibleTabs.filter((tab) => AFTER_DIVIDER.includes(tab.key)).map(renderTabPill)}
                {/* Clear Sort — All / Active / Draft / Archived, right after
                    Settings, in Settings' own pill styling. Shown only while
                    this tab's table is sorted off its default — the same
                    appear-when-there-is-something-to-undo rule as the
                    toolbar's Reset. Puts the sort back to its default and
                    nothing else: search and filters stay as they are. */}
                {showFlatAssessmentTable && sortedAssessmentTab === activeTab && (
                  <button
                    type="button"
                    onClick={() => setClearAssessmentSortSignal((n) => n + 1)}
                    title="Return the table to its default order"
                    className={`${TAB_PILL_CLASS} ${TAB_PILL_IDLE_CLASS}`}
                  >
                    <ArrowUpDown className={TAB_PILL_ICON_CLASS} />
                    Clear Sort
                  </button>
                )}
              </div>
              </div>
              {/* Sort by + Refresh are ONE unit pinned to the row's right
                  edge. As separate flex-wrap siblings, any extra width in the
                  pills (a longer count, a new tab) pushed Refresh down onto a
                  line of its own. Together they wrap as a pair or not at all,
                  and the "Sort by" word drops out below 2xl so the pair stays
                  narrow enough to share the pills' line. */}
              <div className="tf-jobs-tools flex items-center gap-1.5 ml-auto flex-shrink-0">
              {showSortBy && (() => {
                const sortOptions = [
                  { value: 'newest', label: 'Newest' },
                  { value: 'oldest', label: 'Oldest' },
                  ...(dateOnlySort ? [] : [
                    { value: 'active', label: 'Active first' },
                    { value: 'draft', label: 'Draft first' },
                  ]),
                ];
                const sortValue = dateOnlySort ? (listSortBy === 'oldest' ? 'oldest' : 'newest') : listSortBy;
                const sortControl = (
                <div className="tf-jobs-sort flex items-center gap-2">
                  <label htmlFor="assessment-sort" className="tf-label whitespace-nowrap">Sort by</label>
                  <div className="inline-flex items-center bg-brand-blue/5 rounded-lg p-1 transition-all">
                    <Dropdown
                      id="assessment-sort"
                      ariaLabel="Sort by"
                      disabled={openTabEmpty}
                      value={sortValue}
                      onChange={(v) => setListSortBy(v as typeof listSortBy)}
                      className="w-auto sm:w-auto data-[size=default]:h-7 sm:data-[size=default]:h-7 py-0 sm:py-0 pl-2.5 sm:pl-2.5 pr-2 sm:pr-2 bg-transparent dark:bg-transparent border-0 shadow-none rounded-md sm:rounded-md text-gray-700 dark:text-slate-300 font-medium"
                      options={sortOptions}
                    />
                  </div>
                </div>
                );
                return (
                  <>
                    {sortSlotEl ? createPortal(sortControl, sortSlotEl) : sortControl}
                    {/* Phones: the Job Openings list's Sort menu beside Refresh (the inline Sort by hides). */}
                    <PhoneSortMenu
                      disabled={openTabEmpty}
                      value={sortValue}
                      options={sortOptions}
                      onChange={(v) => setListSortBy(v as typeof listSortBy)}
                    />
                  </>
                );
              })()}
              </div>
            </div>
          );
        })()}
        {/* Actions (N) + Clear for ticked rows land on this third line. */}
        <div data-list-bulk-slot className="empty:hidden mt-3 max-sm:mt-0 basis-full order-last flex flex-wrap items-center gap-2" />
        </div>

        {/* The list itself. Like the Job Descriptions page, the rows and
            tables sit straight on the page with their own borders — no outer
            box around them. Settings is a form, not a list, so it alone keeps
            the card. */}
        {/* No min-height: the list is as tall as its rows, like Job Openings,
            so one or two rows don't leave a screen of empty space below. */}
        <div ref={listBodyRef} className={activeTab === 'settings' ? 'tf-card-soft' : ''}>
          <div className={activeTab === 'settings' ? 'p-3 sm:p-6' : ''}>

            {/* The "Job List (25)" header stood here. Its treatment is what
                the tab pills now wear — label, then the figure in parentheses
                a shade lighter — and with the count in the pill this heading
                said the same number twice on the same screen, a few pixels
                apart: the lit pill reads "Total Jobs (25)" and this read "Job
                List (25)".

                So the pill keeps the count and the card starts at its rows,
                which is where All / Active / Draft already start since their
                own headings came off. */}

            {showFlatAssessmentTable && isFlatAssessmentTab(activeTab) ? (() => {
              const config = FLAT_ASSESSMENT_TABLE_CONFIG[activeTab];
              return (
                <AllAssessmentsTable
                  key={`assessment-list-${activeTab}`}
                  embedded
                  moduleEmpty={assessmentModuleEmpty}
                  fixedStatus={config.fixedStatus}
                  clearSortSignal={clearAssessmentSortSignal}
                  sortPreset={activeTab === 'all' ? listSortBy : (listSortBy === 'oldest' ? 'oldest' : 'newest')}
                  onSortDefaultChange={(isDefault) => setSortedAssessmentTab(isDefault ? null : activeTab)}
                  /* Every flat tab: the same ⋮ items the row has on Total Jobs. */
                  extraRowActions={buildFlatTabExtraActions}
                  reloadSignal={flatTableReloadSignal}
                  onVisibleRowsChange={(rows) => { void loadAssessmentsForVisibleJobs(rows); }}
                  onListFiltersChange={setFlatTabListFilters}
                  selectAllSlot={selectAllSlotEl}
                  displayMode={listDisplayMode}
                  onDisplayModeChange={setListDisplayMode}
                  /* The table's own Archive / Unarchive / Delete: re-read the
                     stat cards and the page's loaded set, which those actions
                     moved. Not `reloadAssessments` — the table has already
                     refetched its own rows. */
                  onMutated={() => {
                    void reloadStats();
                    // The table re-reports its rows after its refetch; their jobs re-read then.
                    loadedVisibleJobsRef.current.clear();
                  }}
                />
              );
            })() : activeTab === 'completed-candidates' ? (() => {
              /* Candidate Results tab - every completed attempt across all
                 assessments, ONE page at a time from the server
                 (`completedResultsPaged`): search, filters and sort run in
                 the request (GET /assessments/results-page), with the same
                 semantics this tab used to apply here — the haystack is every
                 identifier the row shows plus the assessment title / AS-N; Job
                 is the JD title the row shows; Outcome passes when every round
                 score present is at RESULT_PASS_MARK; the completed range is
                 inclusive of the whole `to` day. */
              const {
                job: filterResultJob,
                outcome: filterResultOutcome,
                completedFrom: filterResultFrom,
                completedTo: filterResultTo,
                techMin: filterResultTechMin,
                techMax: filterResultTechMax,
                codingMin: filterResultCodingMin,
                codingMax: filterResultCodingMax,
                inviteSource: filterResultSource,
                jobVersion: filterResultJobVersion,
                assessmentVersion: filterResultAsVersion,
              } = completedCandidatesSearch.filters;
              /* One tag per filter the More Filters badge counts. */
              const completedCandidateChips: FilterChip[] = [
                filterResultJob !== '' && { key: 'job', label: 'Job', value: String(filterResultJob), onRemove: () => completedCandidatesSearch.setFilter('job', '') },
                filterResultOutcome !== 'all' && { key: 'outcome', label: 'Outcome', value: filterResultOutcome === 'pass' ? 'Passed' : 'Failed', onRemove: () => completedCandidatesSearch.setFilter('outcome', 'all') },
                (filterResultFrom !== '' || filterResultTo !== '') && { key: 'completed', label: 'Completed', value: formatChipDateRange(filterResultFrom, filterResultTo), onRemove: () => completedCandidatesSearch.setFilters({ ...completedCandidatesSearch.filters, completedFrom: '', completedTo: '' }) },
                (filterResultTechMin !== '' || filterResultTechMax !== '') && { key: 'tech', label: 'Technical score', value: rangeLabel(filterResultTechMin, filterResultTechMax), onRemove: () => completedCandidatesSearch.setFilters({ ...completedCandidatesSearch.filters, techMin: '', techMax: '' }) },
                (filterResultCodingMin !== '' || filterResultCodingMax !== '') && { key: 'coding', label: 'Coding score', value: rangeLabel(filterResultCodingMin, filterResultCodingMax), onRemove: () => completedCandidatesSearch.setFilters({ ...completedCandidatesSearch.filters, codingMin: '', codingMax: '' }) },
                filterResultSource !== '' && { key: 'inviteSource', label: 'Invite source', value: INVITE_SOURCE_FILTER_OPTIONS.find((o) => o.value === filterResultSource)?.label ?? filterResultSource, onRemove: () => completedCandidatesSearch.setFilter('inviteSource', '') },
                filterResultJobVersion !== '' && { key: 'jobVersion', label: 'Job version', value: `V${filterResultJobVersion}`, onRemove: () => completedCandidatesSearch.setFilter('jobVersion', '') },
                filterResultAsVersion !== '' && { key: 'assessmentVersion', label: 'Assessment version', value: `V${filterResultAsVersion}`, onRemove: () => completedCandidatesSearch.setFilter('assessmentVersion', '') },
              ].filter(Boolean) as FilterChip[];
              /* No results anywhere (not narrowed by this tab's own search or
                 filters) — the tab empty state rather than "no matches". */
              const noResultsAnywhere = completedResultsPaged.total === 0 && !completedCandidatesSearch.isNarrowed;
              const resultJobOptions: SearchableSelectOption[] = [
                ...new Set([...(resultJobTitles || []), ...(filterResultJob ? [filterResultJob] : [])]),
              ].sort((a, b) => a.localeCompare(b)).map((title) => ({ value: title, label: title }));

              const total = completedResultsPaged.total;
              const totalPages = Math.max(1, Math.ceil(total / completedCandidatesPageSize));
              const safePage = Math.min(Math.max(1, completedCandidatesPage), totalPages);
              const pageItems = completedResultsPaged.items;
              /* The details page's Prev / Next fallback list (see openCandidateResult). */
              const filteredResults = pageItems;
              /* Nothing on screen yet — also while held for the restore or a
                 typed search to settle, so that wait draws the skeleton. */
              const isLoadingCompletedCandidates = completedResultsPaged.loading
                || (pageItems.length === 0 && completedCandidatesSearch.query !== completedCandidatesSearch.appliedQuery);
              const completedCandidatesError = completedResultsPaged.error
                ? ((completedResultsPaged.error as Error)?.message || 'Failed to load completed candidates')
                : null;
              /* Select all in the pill row — this page's rows. */
              const allResultsOnPage = pageItems.length > 0 && pageItems.every((row) => selectedResultKeys.has(resultRowKey(row)));
              const setResultPageTicked = (ticked: boolean) => setSelectedResultKeys((prev) => {
                const next = new Set(prev);
                pageItems.forEach((row) => { if (ticked) next.add(resultRowKey(row)); else next.delete(resultRowKey(row)); });
                return next;
              });
              return (
                <div>
                  {selectAllSlotEl && createPortal(
                    <ToolbarSelectAll
                      selectedCount={selectedResultKeys.size}
                      allSelected={total > 0 && selectedResultKeys.size >= total}
                      pageCount={pageItems.length}
                      pageSelected={allResultsOnPage}
                      onSelectPage={() => setResultPageTicked(true)}
                      onDeselectPage={() => setResultPageTicked(false)}
                      totalCount={total}
                      onSelectAll={() => { if (!selectingAllResults) void selectAllMatchingResults(); }}
                      onClear={() => setSelectedResultKeys(new Set())}
                      itemLabel="results"
                      disabled={total === 0 && selectedResultKeys.size === 0}
                      disabledReason={isLoadingCompletedCandidates ? 'Loading…' : 'Nothing to select here'}
                    />,
                    selectAllSlotEl,
                  )}
                  <DownloadConfirmDialog
                    open={confirmResultPdfsOpen}
                    title="Download PDF Reports"
                    subtitle="Assessment results selected"
                    count={selectedResultRows.length}
                    countLabel={selectedResultRows.length === 1 ? 'result selected' : 'results selected'}
                    description="Each scored result's PDF report is downloaded — several come as a ZIP per assessment."
                    question="Do you want to download the PDF reports for the selected results?"
                    onCancel={() => setConfirmResultPdfsOpen(false)}
                    onConfirm={() => { void handleDownloadResultPdfs(); }}
                  />
                  {/* This tab's row in the page's one toolbar position — the
                      same ListToolbar, in the same place, as every other tab.

                      Drawn in every state — loading, error and empty included.
                      It used to be gated on having rows, so on a first visit
                      the slot sat empty while the rows loaded and the search
                      bar popped in afterwards. Only when the module has no
                      assessments at all (not narrowed) does it come off — the
                      same flag as every tab, so the pills below never move. */}
                    {!(assessmentModuleEmpty && !completedCandidatesSearch.isNarrowed) && (
                    <ListToolbarPortal>
                      <ListToolbar
                        searchValue={completedCandidatesSearch.query}
                        // The hook debounces (350ms) into `appliedQuery`, so the
                        // toolbar hands keystrokes straight through.
                        searchDebounceMs={0}
                        onSearchChange={completedCandidatesSearch.setQuery}
                        searchPlaceholder="Search by candidate, email, CID, job or job ID..."
                        /* More Filters opens a popup beside the button (a
                           bottom sheet on phones). Its controls edit the
                           hook's draft: Apply commits it, closing without
                           Apply drops it. */
                        filtersOpen={showCompletedCandidateFilters}
                        onFiltersOpenChange={(open) => {
                          if (!open) completedCandidatesSearch.discardDraft();
                          setShowCompletedCandidateFilters(open);
                        }}
                        filtersPopover={
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                              <SearchableSelect
                                label="Job"
                                value={completedCandidatesSearch.draftFilters.job}
                                onChange={(value) => completedCandidatesSearch.setDraftFilter('job', value)}
                                options={resultJobOptions}
                                placeholder="All jobs"
                                searchPlaceholder="Search job..."
                                allLabel="All jobs"
                                emptyMessage="No jobs match"
                              />

                              <div>
                                <label htmlFor="result-outcome" className="block tf-caption mb-1.5">
                                  Outcome
                                </label>
                                <FilterSelect
                                  id="result-outcome"
                                  value={completedCandidatesSearch.draftFilters.outcome}
                                  onChange={(v) => completedCandidatesSearch.setDraftFilter('outcome', v as typeof filterResultOutcome)}
                                  options={[
                                    { value: 'all', label: 'All outcomes' },
                                    { value: 'pass', label: 'Passed' },
                                    { value: 'fail', label: 'Failed' },
                                  ]}
                                  className="w-full sm:w-full min-w-0 py-2 sm:py-2 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                                />
                              </div>

                              <FilterRangeRow>
                                <div>
                                  <label htmlFor="result-completed-from" className="block tf-caption mb-1.5">
                                    Completed from
                                  </label>
                                  <DateField
                                    id="result-completed-from"
                                    value={completedCandidatesSearch.draftFilters.completedFrom}
                                    max={completedCandidatesSearch.draftFilters.completedTo || undefined}
                                    onChange={(v) => completedCandidatesSearch.setDraftFilter('completedFrom', v)}
                                    className="min-w-0"
                                  />
                                </div>

                                <div>
                                  <label htmlFor="result-completed-to" className="block tf-caption mb-1.5">
                                    Completed to
                                  </label>
                                  <DateField
                                    id="result-completed-to"
                                    value={completedCandidatesSearch.draftFilters.completedTo}
                                    min={completedCandidatesSearch.draftFilters.completedFrom || undefined}
                                    onChange={(v) => completedCandidatesSearch.setDraftFilter('completedTo', v)}
                                    className="min-w-0"
                                  />
                                </div>
                              </FilterRangeRow>

                              <FilterNumberRange
                                idPrefix="result-tech-score"
                                label="Technical score (%)"
                                min={completedCandidatesSearch.draftFilters.techMin}
                                max={completedCandidatesSearch.draftFilters.techMax}
                                onMinChange={(v) => completedCandidatesSearch.setDraftFilter('techMin', v)}
                                onMaxChange={(v) => completedCandidatesSearch.setDraftFilter('techMax', v)}
                                highest={100}
                              />
                              <FilterNumberRange
                                idPrefix="result-coding-score"
                                label="Coding score (%)"
                                min={completedCandidatesSearch.draftFilters.codingMin}
                                max={completedCandidatesSearch.draftFilters.codingMax}
                                onMinChange={(v) => completedCandidatesSearch.setDraftFilter('codingMin', v)}
                                onMaxChange={(v) => completedCandidatesSearch.setDraftFilter('codingMax', v)}
                                highest={100}
                              />
                              <ColumnFilterSelect
                                id="result-invite-source"
                                label="Invite source"
                                value={completedCandidatesSearch.draftFilters.inviteSource}
                                onChange={(v) => completedCandidatesSearch.setDraftFilter('inviteSource', v)}
                                options={INVITE_SOURCE_FILTER_OPTIONS}
                                anyLabel="All sources"
                              />
                              <ColumnFilterSelect
                                id="result-job-version"
                                label="Job version"
                                value={completedCandidatesSearch.draftFilters.jobVersion}
                                onChange={(v) => completedCandidatesSearch.setDraftFilter('jobVersion', v)}
                                options={resultVersionOptions.job.map((n) => ({ value: String(n), label: `V${n}` }))}
                                anyLabel="All versions"
                              />
                              <ColumnFilterSelect
                                id="result-assessment-version"
                                label="Assessment version"
                                value={completedCandidatesSearch.draftFilters.assessmentVersion}
                                onChange={(v) => completedCandidatesSearch.setDraftFilter('assessmentVersion', v)}
                                options={resultVersionOptions.assessment.map((n) => ({ value: String(n), label: `V${n}` }))}
                                anyLabel="All versions"
                              />
                            </div>
                            <FilterChipsPanelLine chips={completedCandidateChips} />
                          </>
                        }
                        filtersPopoverFooter={
                          <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={completedCandidatesSearch.draftFilters.job === '' && completedCandidatesSearch.draftFilters.outcome === 'all' && !completedCandidatesSearch.draftFilters.completedFrom && !completedCandidatesSearch.draftFilters.completedTo && !completedCandidatesSearch.draftFilters.techMin && !completedCandidatesSearch.draftFilters.techMax && !completedCandidatesSearch.draftFilters.codingMin && !completedCandidatesSearch.draftFilters.codingMax && !completedCandidatesSearch.draftFilters.inviteSource && !completedCandidatesSearch.draftFilters.jobVersion && !completedCandidatesSearch.draftFilters.assessmentVersion}
                              onClick={() => {
                                completedCandidatesSearch.setDraftFilter('job', '');
                                completedCandidatesSearch.setDraftFilter('outcome', 'all');
                                completedCandidatesSearch.setDraftFilter('completedFrom', '');
                                completedCandidatesSearch.setDraftFilter('completedTo', '');
                                (['techMin', 'techMax', 'codingMin', 'codingMax', 'inviteSource', 'jobVersion', 'assessmentVersion'] as const)
                                  .forEach((key) => completedCandidatesSearch.setDraftFilter(key, ''));
                              }}
                            >
                              Clear all
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                completedCandidatesSearch.applyFilters();
                                setShowCompletedCandidateFilters(false);
                              }}
                            >
                              Apply
                            </Button>
                          </div>
                        }
                        activeFilterCount={completedCandidatesSearch.activeFilterCount}
                        filtersApplied={completedCandidatesSearch.filtersApplied}
                        onClearFilters={completedCandidatesSearch.reset}
                        filterChips={completedCandidateChips}
                        className="mb-0"
                        /* The page-wide List / Card switch, pinned far right. */
                        trailing={<ListViewToggle value={listDisplayMode} onChange={setListDisplayMode} />}
                      >
                        {/* Actions — the Resume Scoring pill: appears once a
                            row (or card) is ticked, with Export and Download
                            PDF Reports. Clear unticks everything. */}
                        {selectedResultRows.length > 0 && (
                          <ListBulkActions>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                                  aria-label={`Actions for ${selectedResultRows.length} selected`}
                                >
                                  <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                                    <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                                    <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                                  </span>
                                  Actions ({selectedResultRows.length})
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-slate-900 !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-slate-800 dark:[&_[role=menuitem]:hover]:!bg-slate-800">
                                <div className="px-4 py-2 bg-gray-50 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-700/60 text-2xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400 flex items-center justify-between gap-2">
                                  <span>{selectedResultRows.length.toLocaleString()} selected</span>
                                  {/* Select every row matching the search / filters, across pages. */}
                                  {selectedResultKeys.size < total && (
                                    <button
                                      type="button"
                                      onClick={(e) => { e.preventDefault(); void selectAllMatchingResults(); }}
                                      disabled={selectingAllResults}
                                      className="normal-case font-medium text-brand-blue hover:underline disabled:opacity-50"
                                    >
                                      {selectingAllResults ? 'Selecting…' : `Select all ${total.toLocaleString()}`}
                                    </button>
                                  )}
                                </div>
                                <DropdownMenuItem
                                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExportAssessments ? 'cursor-pointer' : 'cursor-not-allowed opacity-60 text-gray-400'}`}
                                  aria-disabled={!canExportAssessments || undefined}
                                  title={canExportAssessments ? undefined : EXPORT_DENIED_REASON}
                                  onSelect={(e) => {
                                    if (!canExportAssessments) { e.preventDefault(); return; }
                                    setShowResultsExportModal(true);
                                  }}
                                >
                                  <FileDown className="w-4 h-4 text-menu-icon-download" />
                                  <span>Export</span>
                                </DropdownMenuItem>
                                {/* Same gate as the per-row Download Report
                                    (assessments:download_report): greyed with
                                    the reason, never hidden. */}
                                <DropdownMenuItem
                                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canDownloadInviteReport ? 'cursor-pointer' : 'cursor-not-allowed opacity-60 text-gray-400'}`}
                                  disabled={downloadingResultPdfs}
                                  aria-disabled={!canDownloadInviteReport || undefined}
                                  title={canDownloadInviteReport ? undefined : 'You do not have permission to download assessment reports'}
                                  onSelect={(e) => {
                                    if (!canDownloadInviteReport) { e.preventDefault(); return; }
                                    openResultPdfsConfirm();
                                  }}
                                >
                                  <Download className="w-4 h-4 text-menu-icon-download" />
                                  {(() => {
                                    /* How many ticked results have a report, and why the rest
                                       are skipped — the Job Openings ⓘ. */
                                    const n = selectedResultRows.filter(isReportableResult).length;
                                    const total = selectedResultRows.length;
                                    const info = canDownloadInviteReport
                                      ? bulkSkipInfo({ eligible: n, total, noun: 'results', reason: 'Reports are available once a result is completed and fully scored' })
                                      : null;
                                    return (
                                      <>
                                        <span>Download PDF Reports ({n === total ? n : `${n} of ${total}`})</span>
                                        {info && <BulkItemInfo reason={info} />}
                                      </>
                                    );
                                  })()}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setSelectedResultKeys(new Set())}
                              icon={<X className="w-4 h-4" />}
                              className="whitespace-nowrap !h-9 !text-sm"
                            >
                              Clear
                            </Button>
                          </ListBulkActions>
                        )}
                      </ListToolbar>

                    </ListToolbarPortal>
                    )}
                  {isLoadingCompletedCandidates && listDisplayMode === 'grid' ? (
                    <CardGridSkeleton count={8} className="xl:grid-cols-4" />
                  ) : isLoadingCompletedCandidates ? (
                    <>
                      {/* No skeleton line above the card any more: it stood in
                          for the "N results across all assessments" text, and
                          that count is now the toolbar's badge, which lives
                          outside this card. */}
                      {/* No title-strip skeleton either — the loaded card has
                          no title strip to stand in for. */}
                      <div className="tf-card overflow-hidden">
                        <div className="overflow-auto tf-table-shell">
                          {/* Same floor as the loaded table below, so the rows
                              do not shift sideways when the skeleton swaps
                              out. */}
                          <table className="w-full table-auto">
                            <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                              <tr>
                                {['Select', 'Candidate', 'Email', 'Status', 'Tech Score', 'Coding Score', 'Timeline', 'Completed', 'Invite Source', 'Phone', 'CID', 'JD ID', 'JD Title', 'Job Version', 'Assessment Version', 'Resume Version', 'Actions'].map((c) => (
                                  <th key={c} className="tf-th-cell tf-th"><Skeleton className="h-3 w-20" /></th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                              {Array.from({ length: 8 }).map((_, r) => (
                                <tr key={r}>
                                  <td className="tf-td pl-3 sm:pl-4 lg:pl-6 pr-0 w-10"><Skeleton className="h-4 w-4 rounded" /></td>
                                  <td className="tf-td">
                                    <div className="flex items-center gap-3">
                                      <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
                                      <Skeleton className="h-4 w-28" />
                                    </div>
                                  </td>
                                  <td className="tf-td"><Skeleton className="h-4 w-40" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-40" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-20 rounded-full" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-20 rounded" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-12 mx-auto" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-12 mx-auto" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-28" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                                  {/* Job ID — badge-shaped, like the CID chip
                                      in the first column. */}
                                  <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-36" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-10" /></td>
                                  {/* Assessment Version — same width as the Job
                                      Version cell above it, since both settle
                                      into the same short `v3`. */}
                                  <td className="tf-td"><Skeleton className="h-4 w-10" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-10 rounded-full" /></td>
                                  <td className="tf-td"><Skeleton className="h-8 w-8 rounded-md mx-auto" /></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  ) : completedCandidatesError ? (
                    <div className="p-6 text-center">
                      <p className="text-sm text-destructive mb-3">{completedCandidatesError}</p>
                      <Button variant="primary" size="md" onClick={() => loadAllCompletedCandidates()}>
                        Retry
                      </Button>
                    </div>
                  ) : noResultsAnywhere ? (
                    /* No results anywhere: the shared tab empty state, and with
                       it none of the tab's own chrome — the toolbar above is
                       gated on the same count, because there is nothing to
                       search. */
                    <TabEmptyState
                      icon={Users}
                      illustration={<FolderIconIllustration icon={Users} />}
                      title="No Candidate Results Yet"
                      description="Results appear here once candidates complete an assessment."
                    />
                  ) : total === 0 ? (
                    /* A zero this tab's OWN search or filters caused. Different
                       case, different state: the toolbar stays (it is the way
                       out) and the message offers the same Reset it does. */
                    <ListEmptyState
                      icon={Users}
                      isNarrowed
                      query={completedCandidatesSearch.appliedQuery}
                      entityLabel="result"
                      emptyTitle="No Candidate Results Yet"
                      onReset={completedCandidatesSearch.reset}
                      narrowedIllustration={<FolderIconIllustration icon={FileSearch} />}
                    />
                  ) : (
                    <>
                      {/* The count that used to sit here — "N results across
                          all assessments" — is now the toolbar's count badge,
                          in the same corner as every other tab's. */}
                      {/* Same card as the per-assessment results view, minus
                          its title strip: "Candidate Results" is now the
                          section heading above the search row, and repeating it
                          on the card meant the same two words twice down the
                          page with the search and the tabs in between. */}
                      {listDisplayMode === 'grid' ? (
                        /* Card view — the shared CandidateResultCard, which the
                           assessment Result page's Grid View draws too. */
                        /* Columns by the grid's own width, not the viewport's —
                           the app sidebar takes part of the screen. */
                        <div className="@container/result-cards">
                        <div className="grid grid-cols-1 @xl/result-cards:grid-cols-2 @4xl/result-cards:grid-cols-3 @7xl/result-cards:grid-cols-4 gap-4 sm:gap-5">
                          {pageItems.map((result) => (
                            <CandidateResultCard
                              key={resultRowKey(result)}
                              name={result.candidate_name}
                              reshareCount={result.reshare_count}
                              attemptNumber={result.attempt_number}
                              email={result.candidate_email}
                              cid={result.candidate_display_id}
                              jobShortId={result._jd_short_id}
                              jobTitle={result.jd_title || result._assessment_title}
                              jobVersion={result._jd_version}
                              assessmentVersion={result._assessment_version}
                              resumeVersion={result._resume_version}
                              statusBadge={renderInviteBadgeForStatus(
                                result.status === 'completed' ? 'completed' : result.status === 'in_progress' ? 'started' : 'pending',
                                {},
                              )}
                              scores={[
                                { label: 'Tech Score', value: result.technical_score },
                                { label: 'Coding Score', value: result.coding_score },
                              ]}
                              passMark={RESULT_PASS_MARK}
                              formatScore={formatScore}
                              inviteSource={<InviteSourceValue inv={assessmentInviteSource(result)} iconClassName="w-3 h-3" />}
                              phone={result.candidate_phone}
                              duration={formatTimeSpent(result.time_spent_seconds)}
                              date={result.completed_at ? formatIST(result.completed_at) : result.started_at ? formatIST(result.started_at) : '—'}
                              onOpen={() => openCandidateResult(result, filteredResults)}
                              /* The same selection the table's checkboxes feed. */
                              selection={{
                                checked: selectedResultKeys.has(resultRowKey(result)),
                                onChange: () => toggleResultSelected(result),
                                active: selectedResultKeys.size > 0,
                              }}
                            />
                          ))}
                        </div>
                        </div>
                      ) : (
                      <>
                      <div className={`${DESKTOP_TABLE_ONLY} tf-card overflow-hidden`}>
                        <div className="max-h-[calc(100dvh-24rem)] overflow-auto tf-table-shell">
                        {/* 1500 -> 1720 for the two version columns, then
                            1720 -> 1830 for Assessment Version, then
                            1830 -> 1930 for Job ID. The shell
                            already scrolls horizontally (tf-table-shell), so
                            each widening changes nothing but which point the
                            scroll starts at; leaving the floor where it was
                            would squeeze the existing columns instead, which is
                            the one way adding a column could change the others.
                            110px is what an "Assessment Version" heading needs
                            — the widest thing in the column, since the cells
                            under it are a three-character `v3` — and 100px is
                            what a JD-014 badge needs beside its heading. */}
                        <table className="w-full table-auto">
                          <thead className="sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                            <tr>
                              {/* Select all — this page's rows. */}
                              <th className="tf-th-cell pl-3 sm:pl-4 lg:pl-6 pr-0 w-10 tf-th">
                                {(() => {
                                  const allOnPage = pageItems.length > 0 && pageItems.every((row) => selectedResultKeys.has(resultRowKey(row)));
                                  return (
                                    <IconButton bare label={allOnPage ? 'Deselect all on this page' : 'Select all on this page'}
                                      type="button"
                                      onClick={() => setSelectedResultKeys((prev) => {
                                        const next = new Set(prev);
                                        if (allOnPage) pageItems.forEach((row) => next.delete(resultRowKey(row)));
                                        else pageItems.forEach((row) => next.add(resultRowKey(row)));
                                        return next;
                                      })}
                                      className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                                    >
                                      {allOnPage ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                    </IconButton>
                                  );
                                })()}
                              </th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Candidate</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Email</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Status</span></th>
                              <th className="tf-th-cell text-center tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Tech Score</span></th>
                              <th className="tf-th-cell text-center tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Coding Score</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Timeline</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Completed</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Invite Source</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Phone</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">CID</span></th>
                              {/* Job ID leads the job group — the id first,
                                  then the name, then the versions — which is
                                  the order the Invitation Status rows and the
                                  All Assessments table both put them in. */}
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">JD ID</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Role</span></th>
                              {/* The three version columns sit next to JD
                                  Title so the job, the version of it, the
                                  version of the assessment sat against it and
                                  the resume version scored for it read as one
                                  group. Same th classes as every other column.

                                  Assessment Version goes directly after Job
                                  Version, which is the pairing and the order
                                  the Track Invites table already uses: a job
                                  version and an assessment version are
                                  separate facts about the row — the job was
                                  republished, the assessment was re-authored —
                                  and side by side in this order they read as
                                  the relationship they are, this assessment
                                  version on that job version. */}
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Version</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Assessment Version</span></th>
                              <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Resume Version</span></th>
                              <th className="tf-th-cell text-center tf-th tf-sticky-col"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Actions</span></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                            {pageItems.map((result) => {
                              return (
                                <tr key={resultRowKey(result)} {...clickableRowProps}
                                  onClick={() => openCandidateResult(result, filteredResults)}
                                  className="transition-colors hover:bg-brand-blue/5 cursor-pointer"
                                  title={`View ${result.candidate_name || 'candidate'}'s result`}
                                >
                                  <td className="tf-td pl-3 sm:pl-4 lg:pl-6 pr-0 w-10" onClick={(e) => e.stopPropagation()}>
                                    <IconButton bare label={selectedResultKeys.has(resultRowKey(result)) ? 'Deselect candidate' : 'Select candidate'}
                                      type="button"
                                      onClick={() => toggleResultSelected(result)}
                                      className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                                    >
                                      {selectedResultKeys.has(resultRowKey(result))
                                        ? <CheckSquare className="w-4 h-4 text-brand-blue" />
                                        : <Square className="w-4 h-4 text-gray-500" />}
                                    </IconButton>
                                  </td>
                                  <td className="tf-td">
                                    <div className="flex items-center gap-3">
                                      <p className="min-w-0 max-w-[240px] tf-row-name truncate" title={capitalizedCase(result.candidate_name) || 'Unknown'}>
                                        {capitalizedCase(result.candidate_name) || 'Unknown'}
                                      </p>
                                      <AttemptTag reshareCount={result.reshare_count} attemptNumber={result.attempt_number} />
                                    </div>
                                  </td>
                                  <td className="tf-td tf-body-secondary whitespace-nowrap">
                                    <span className="block max-w-[16rem] truncate" title={result.candidate_email || undefined}>{result.candidate_email || '—'}</span>
                                  </td>
                                  <td className="tf-td">
                                    {renderInviteBadgeForStatus(
                                      result.status === 'completed' ? 'completed' : result.status === 'in_progress' ? 'started' : 'pending',
                                      {},
                                    )}
                                  </td>
                                  {/* Tech / Coding Score — the Invitation Status
                                      tab's own cell (`renderInviteScoreCell`). */}
                                  {renderInviteScoreCell(result, 'technical')}
                                  {renderInviteScoreCell(result, 'coding')}
                                  <td className="tf-td tf-meta">
                                    <div className="space-y-1">
                                      {result.started_at && (
                                        <div className="flex items-center gap-2 whitespace-nowrap">
                                          <Play className="w-3 h-3 flex-shrink-0 text-brand-orange-deep" />
                                          <span>Started: {formatIST(result.started_at)}</span>
                                        </div>
                                      )}
                                      {result.completed_at && (
                                        <div className="flex items-center gap-2 whitespace-nowrap">
                                          <CheckCircle className="w-3 h-3 flex-shrink-0 text-success" />
                                          <span>Completed: {formatIST(result.completed_at)}</span>
                                        </div>
                                      )}
                                      {!result.started_at && !result.completed_at && <span>—</span>}
                                      {/* Duration is the Timeline's last line, not a column of its own. */}
                                      {formatTimeSpent(result.time_spent_seconds) !== '-' && (
                                        <div className="flex items-center gap-2 whitespace-nowrap">
                                          <Timer className="w-3 h-3 flex-shrink-0 text-gray-500" />
                                          <span><span className="text-gray-500 dark:text-slate-500">Duration:</span> {formatTimeSpent(result.time_spent_seconds)}</span>
                                        </div>
                                      )}
                                      {hasMoreTimelineHistory(result) && (
                                        <ViewFullHistoryLink onClick={() => setHistoryInviteTarget({ ...result, id: result.invitation_id })} />
                                      )}
                                    </div>
                                  </td>
                                  <td className="tf-td whitespace-nowrap">
                                    <div className="flex items-center gap-2 tf-body-secondary">
                                      <Calendar className="w-4 h-4" />
                                      {result.completed_at ? formatISTDate(result.completed_at) : '—'}
                                    </div>
                                  </td>
                                  {/* Invite Source — how this candidate was
                                      actually invited, from the invitation's
                                      own resume_id. */}
                                  <td className="tf-td tf-body whitespace-nowrap">
                                    <InviteSourceValue inv={assessmentInviteSource(result)} iconClassName="w-3.5 h-3.5" />
                                  </td>
                                  <td className="tf-td tf-body-secondary whitespace-nowrap">
                                    {result.candidate_phone || '—'}
                                  </td>
                                  <td className="tf-td whitespace-nowrap">
                                    {result.candidate_display_id ? (
                                      <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                                        {result.candidate_display_id}
                                      </span>
                                    ) : <span className="tf-body-secondary">—</span>}
                                  </td>
                                  {/* Job ID — the shared `JobIdBadge`, which is
                                      the one definition of this identifier in
                                      the app (nine hand-rolled variants were
                                      collapsed into it). Used here rather than
                                      the CID chip beside it so a JD-014 reads
                                      the same on this table as on the
                                      Invitation Status rows, the job list and
                                      the All Assessments table.

                                      A dash when the assessment has no job —
                                      a general assessment is not tied to one,
                                      which is the same case `jd_title` already
                                      falls back for. */}
                                  <td className="tf-td whitespace-nowrap">
                                    {result._jd_short_id ? (
                                      <JobIdBadge>{result._jd_short_id}</JobIdBadge>
                                    ) : (
                                      <span className="tf-hint">—</span>
                                    )}
                                  </td>
                                  <td className="tf-td">
                                    <span className="block max-w-[16rem] truncate tf-row-name" title={result.jd_title || result._assessment_title || undefined}>{result.jd_title || result._assessment_title || '—'}</span>
                                  </td>
                                  {/* Job Version / Assessment Version — the
                                      All Assessments table's blue / cyan
                                      VersionPill, as the Invitation Status
                                      rows draw the same two fields. A dash
                                      when the record carries no version,
                                      rather than an invented v1. */}
                                  <td className="tf-td whitespace-nowrap">
                                    {result._jd_version ? (
                                      <VersionPill kind="job" version={result._jd_version} />
                                    ) : (
                                      <span className="tf-hint">—</span>
                                    )}
                                  </td>
                                  <td className="tf-td whitespace-nowrap">
                                    {result._assessment_version ? (
                                      <VersionPill kind="assessment" version={result._assessment_version} />
                                    ) : (
                                      <span className="tf-hint">—</span>
                                    )}
                                  </td>
                                  {/* Resume Version — the blue pill that
                                      table uses for the same field. A dash
                                      when the candidate has no scoring record
                                      for this job version; see the join in
                                      loadAllCompletedCandidates. */}
                                  <td className="tf-td whitespace-nowrap">
                                    {result._resume_version ? (
                                      <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ring-1 bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/30">
                                        V{result._resume_version}
                                      </span>
                                    ) : (
                                      <span className="tf-hint">—</span>
                                    )}
                                  </td>
                                  {/* The Invitation Status kebab and its View
                                      Result item. The cell stops the click so
                                      the menu (portalled, but still inside this
                                      row in React's tree) never also fires the
                                      row's own open. */}
                                  <td className="tf-td text-center tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                                    <InvitationActionsMenu
                                      actions={[]}
                                      className="w-48"
                                      extraItems={
                                        <>
                                        <DropdownMenuItem
                                          className={assessmentDropdownMenuItemClass}
                                          onSelect={() => openCandidateResult(result, filteredResults)}
                                        >
                                          <Eye className="w-3.5 h-3.5 text-menu-icon-view" />
                                          <span className={MENU_ITEM_SCALE_CLASS}>View Result</span>
                                        </DropdownMenuItem>
                                        {!result.is_previous_attempt && resultReshareItem(result)}
                                        {!result.is_previous_attempt && resultRefundItem(result)}
                                        </>
                                      }
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        </div>
                      </div>
                      <MobileRecordList>
                        {pageItems.map((result) => {
                          const isSelected = selectedResultKeys.has(resultRowKey(result));
                          return (
                            <MobileRecordCard
                              key={resultRowKey(result)}
                              selected={isSelected}
                              onClick={() => openCandidateResult(result, filteredResults)}
                              select={
                                <IconButton bare label={isSelected ? 'Deselect candidate' : 'Select candidate'}
                                  type="button"
                                  onClick={() => toggleResultSelected(result)}
                                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                                >
                                  {isSelected
                                    ? <CheckSquare className="w-4 h-4 text-brand-blue" />
                                    : <Square className="w-4 h-4 text-gray-500" />}
                                </IconButton>
                              }
                              idBadge={
                                <>
                                  <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                                    {result.candidate_display_id || '-'}
                                  </span>
                                  {result._jd_short_id && <JobIdBadge>{result._jd_short_id}</JobIdBadge>}
                                </>
                              }
                              badges={
                                <>
                                  {renderInviteBadgeForStatus(
                                    result.status === 'completed' ? 'completed' : result.status === 'in_progress' ? 'started' : 'pending',
                                    {},
                                  )}
                                </>
                              }
                              title={
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className="truncate" title={capitalizedCase(result.candidate_name) || 'Unknown'}>{capitalizedCase(result.candidate_name) || 'Unknown'}</span>
                                  <AttemptTag reshareCount={result.reshare_count} attemptNumber={result.attempt_number} />
                                </span>
                              }
                              actions={
                                <InvitationActionsMenu
                                  actions={[]}
                                  className="w-48"
                                  extraItems={
                                    <>
                                    <DropdownMenuItem
                                      className={assessmentDropdownMenuItemClass}
                                      onSelect={() => openCandidateResult(result, filteredResults)}
                                    >
                                      <Eye className="w-3.5 h-3.5 text-menu-icon-view" />
                                      <span className={MENU_ITEM_SCALE_CLASS}>View Result</span>
                                    </DropdownMenuItem>
                                    {!result.is_previous_attempt && resultReshareItem(result)}
                                    {!result.is_previous_attempt && resultRefundItem(result)}
                                    </>
                                  }
                                />
                              }
                              meta={[
                                { icon: <Mail className="w-3.5 h-3.5" />, label: result.candidate_email || '-' },
                                { icon: <Briefcase className="w-3.5 h-3.5" />, label: result.jd_title || result._assessment_title || '—' },
                                { label: <InviteSourceValue inv={assessmentInviteSource(result)} iconClassName="w-3.5 h-3.5" /> },
                              ]}
                              fields={[
                                { label: 'Phone', value: result.candidate_phone || '-' },
                                { label: 'Completed', value: result.completed_at ? formatISTDate(result.completed_at) : '-' },
                                { label: 'Started', value: result.started_at ? formatIST(result.started_at) : null },
                                { label: 'Completed at', value: result.completed_at ? formatIST(result.completed_at) : null },
                                { label: 'Duration', value: formatTimeSpent(result.time_spent_seconds) !== '-' ? formatTimeSpent(result.time_spent_seconds) : null },
                                { label: 'History', value: hasMoreTimelineHistory(result) ? <ViewFullHistoryLink compact onClick={() => setHistoryInviteTarget({ ...result, id: result.invitation_id })} /> : null },
                                { label: 'Job Version', value: result._jd_version ? <VersionPill kind="job" version={result._jd_version} /> : '—' },
                                { label: 'Assessment Version', value: result._assessment_version ? <VersionPill kind="assessment" version={result._assessment_version} /> : '—' },
                                {
                                  label: 'Resume Version',
                                  value: result._resume_version ? (
                                    <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ring-1 bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/30">
                                      V{result._resume_version}
                                    </span>
                                  ) : '—',
                                },
                              ]}
                              footer={
                                <>
                                  {renderInviteScoreChip(result, 'technical')}
                                  {renderInviteScoreChip(result, 'coding')}
                                </>
                              }
                            />
                          );
                        })}
                      </MobileRecordList>
                      </>
                      )}
                      {/* Total Jobs' pagination, as that tab renders it. */}
                      <ListPagination
                        currentPage={safePage}
                        itemsPerPage={completedCandidatesPageSize}
                        totalItems={total}
                        onPageChange={setCompletedCandidatesPage}
                        onItemsPerPageChange={setCompletedCandidatesPageSize}
                        itemLabel="results"
                      />
                    </>
                  )}
                  {/* Export — the Score Resume tab's popup: format, then the
                      columns to include (all ticked to start). */}
                  {showResultsExportModal && (
                    <ExportColumnsModal<'csv' | 'xls'>
                      title="Export Candidate Results"
                      recordCount={selectedResultRows.length}
                      formats={[
                        { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
                        { key: 'xls', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
                      ]}
                      format={resultsExportFormat}
                      onFormatChange={setResultsExportFormat}
                      columns={RESULT_EXPORT_COLUMNS.map(({ id, label }) => ({ id, label }))}
                      initialColumnIds={RESULT_EXPORT_COLUMNS.map((col) => col.id)}
                      onExport={handleResultsExport}
                      onClose={() => setShowResultsExportModal(false)}
                    />
                  )}
                </div>
              );
            })() : activeTab === 'invitation-status' ? (() => {
              /* Invitation Status tab — every invitation across every
                 assessment. The summary is a segmented status filter and an
                 inline completion meter (see below), deliberately not a card
                 row; the filter bar and the status badges are the Track Invites
                 popup's, reused rather than rebuilt, so the two cannot drift. */
              /* Each row's current status, worked out once per render — the
                 counts, the filter and the Status badge below all read it. */
              type InviteRow = (typeof inviteStatusRows)[number];
              const statusOfInvite = new Map<InviteRow, string>(
                inviteStatusRows.map((inv) => [inv, currentInviteStatus(inv)]),
              );
              const statusOf = (inv: InviteRow) => statusOfInvite.get(inv) ?? currentInviteStatus(inv);
              /* The chip a row counts in: exactly one, so the chips add up to
                 Total. Not-yet-engaged statuses (pending, opened) sit with
                 Invited, abandoned with In Progress, and delivery failures
                 (failed, bounced) get their own Failed chip. The Status badge
                 keeps reading `statusOf` and so keeps its precise label. */
              const chipOf = (inv: InviteRow): string => {
                const s = statusOf(inv);
                if (s === 'pending' || s === 'opened') return 'sent';
                if (s === 'abandoned') return 'started';
                if (s === 'bounced') return 'failed';
                return s;
              };
              /* Server mode: the chips count the WHOLE set on the server
                 (the browser holds one page); otherwise over every row here. */
              const serverPaged = inviteServerStats !== null;
              const bucketCount = (bucket: string) => (serverPaged
                ? Number((inviteServerStats as unknown as Record<string, number>)[bucket] ?? 0)
                : inviteStatusRows.filter((inv) => chipOf(inv) === bucket).length);
              /* The More Filters Status dropdown — the tabs below, as options. */
              const INVITATION_STATUS_TAB_OPTIONS = [
                { value: 'all', label: 'All Statuses' },
                { value: 'sent', label: 'Invited' },
                { value: 'revoked', label: 'Revoked' },
                { value: 'expired', label: 'Expired' },
                { value: 'started', label: 'In Progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'failed', label: 'Failed' },
              ];
              const totalInvites = serverPaged ? inviteServerStats.total : inviteStatusRows.length;
              const completedInvites = bucketCount('completed');

              const search = inviteStatusFilters.search.trim().toLowerCase();
              /* Date range is inclusive of the whole `to` day — a recruiter
                 picking today expects today's invites, not those sent at
                 exactly 00:00. */
              const fromTime = inviteStatusFilters.dateFrom ? new Date(`${inviteStatusFilters.dateFrom}T00:00:00`).getTime() : null;
              const toTime = inviteStatusFilters.dateTo ? new Date(`${inviteStatusFilters.dateTo}T23:59:59.999`).getTime() : null;
              /* Server mode: the server already filtered, sorted and paged —
                 the rows here ARE the page. */
              const filtered = serverPaged ? inviteStatusRows : (listSortBy === 'oldest' ? [...inviteStatusRows].reverse() : inviteStatusRows).filter((inv) => {
                if (inviteStatusFilters.status !== 'all' && chipOf(inv) !== inviteStatusFilters.status) return false;
                if (search) {
                  /* Every identifier the row shows is searchable, plus the
                     assessment title, which the table no longer has a column
                     for but is still how a recruiter names what they invited
                     someone to. */
                  const haystack = [
                    inv.candidate_name,
                    inv.candidate_email,
                    inv.candidate_display_id,
                    inv._jd_short_id,
                    inv._jd_title,
                    inv._assessment_title,
                  ].filter(Boolean).join(' ').toLowerCase();
                  if (!haystack.includes(search)) return false;
                }
                {
                  const f = inviteStatusFilters;
                  const inRange = (value: unknown, lo?: string, hi?: string) => {
                    const min = rangeNumber(lo ?? '');
                    const max = rangeNumber(hi ?? '');
                    if (min === undefined && max === undefined) return true;
                    if (typeof value !== 'number') return false;
                    return (min === undefined || value >= min) && (max === undefined || value <= max);
                  };
                  if (!inRange(inv.technical_score, f.techMin, f.techMax)) return false;
                  if (!inRange(inv.coding_score, f.codingMin, f.codingMax)) return false;
                  if (f.inviteSource && (inv.resume_id ? 'resume' : 'email') !== f.inviteSource) return false;
                  if (f.jdVersion && String(inv._jd_version) !== f.jdVersion) return false;
                  if (f.assessmentVersion && String(inv._assessment_version) !== f.assessmentVersion) return false;
                }
                if (fromTime !== null || toTime !== null) {
                  const sentAt = new Date(inv.sent_at || inv.created_at || 0).getTime();
                  if (!sentAt) return false;
                  if (fromTime !== null && sentAt < fromTime) return false;
                  if (toTime !== null && sentAt > toTime) return false;
                }
                return true;
              });

              const total = serverPaged ? inviteServerTotal : filtered.length;
              const totalPages = Math.max(1, Math.ceil(total / inviteStatusPageSize));
              const safePage = Math.min(Math.max(1, inviteStatusPage), totalPages);
              const pageItems = serverPaged
                ? filtered
                : filtered.slice((safePage - 1) * inviteStatusPageSize, safePage * inviteStatusPageSize);

              /* Selection, and the export it gates. Intersected with `filtered`
                 rather than read raw, so a row that a later filter or search
                 hid can never leave through the export — the same rule the
                 Resume Scoring table exports by.

                 Select All ticks every FILTERED row, not just the page in
                 front of you (again the Resume Scoring behaviour), so a
                 recruiter exporting 60 completed invites does not have to
                 visit three pages to pick them.

                 The Export button appears only on the Completed bucket, and
                 only with something selected: a part-finished invite has no
                 scores or completion date to put in a sheet, so exporting one
                 would produce mostly empty rows. */
              /* Checkboxes on every row under every status bucket, as on the AI
                 Interviews Invitation Status tab. Only a row whose job version is
                 Disabled/Archived can't be ticked. The Actions menu then counts,
                 per item, how many ticked rows it can act on. */
              const showInviteSelection = true;
              /* Server mode: ticks are kept by id across pages and read from
                 every row seen (a filter change clears them, so they are
                 always within the filter); Select All asks the server for
                 every matching id. */
              const selectedInviteRows = serverPaged
                ? [...selectedInviteIds].map((id) => knownInviteRows[id]).filter((inv) => inv && !inviteJobLock(inv))
                : filtered.filter((inv) => selectedInviteIds.has(inv.id) && !inviteJobLock(inv));
              const selectableIds = filtered.filter((inv) => !inviteJobLock(inv)).map((inv) => inv.id);
              const selectAllCount = serverPaged ? total : selectableIds.length;
              const allFilteredSelected = serverPaged
                ? inviteMatchingSelectable !== null && inviteMatchingSelectable > 0
                  && selectedInviteIds.size >= inviteMatchingSelectable
                : selectableIds.length > 0 && selectableIds.every((id) => selectedInviteIds.has(id));
              const toggleSelectAllInvites = () => {
                if (serverPaged) {
                  if (allFilteredSelected) {
                    setSelectedInviteIds(new Set<string>());
                    setInviteMatchingSelectable(null);
                  } else if (!selectingAllInvites) {
                    void selectAllMatchingInvites();
                  }
                  return;
                }
                setSelectedInviteIds(() => (allFilteredSelected ? new Set<string>() : new Set<string>(selectableIds)));
              };
              const toggleSelectInvite = (id: string) =>
                setSelectedInviteIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id); else next.add(id);
                  return next;
                });

              /* Per-item eligibility — the same rules the row actions use, under
                 ANY bucket (they used to be offered on one bucket each). */
              const resendableSelectedRows = selectedInviteRows.filter(isInviteResendable);
              const revocableSelectedRows = selectedInviteRows.filter(isInviteRevocable);
              const reportableSelectedRows = selectedInviteRows.filter(inviteHasReport);
              const ofSelected = (n: number) =>
                (n === selectedInviteRows.length ? `${n}` : `${n} of ${selectedInviteRows.length}`);
              const inviteBulkItems = [
                {
                  key: 'resend',
                  label: isBulkResending ? 'Sending…' : `Resend invitation (${ofSelected(resendableSelectedRows.length)})`,
                  Icon: Mail, iconClass: 'text-menu-icon-score', destructive: false,
                  reason: !canInviteFromStatusTab
                    ? 'You do not have permission to invite candidates to assessments'
                    : resendableSelectedRows.length === 0
                      ? 'Only expired invitations that were never started can be resent'
                      : null,
                  info: canInviteFromStatusTab
                    ? bulkSkipInfo({ eligible: resendableSelectedRows.length, total: selectedInviteRows.length, noun: 'invitations', reason: 'Only expired invitations that were never started can be resent' })
                    : null,
                  busy: isBulkResending,
                  run: () => setShowInviteBulkResendConfirm(true),
                },
                {
                  key: 'revoke',
                  label: isBulkRevoking ? 'Revoking…' : `Revoke (${ofSelected(revocableSelectedRows.length)})`,
                  Icon: Ban, iconClass: '', destructive: true,
                  reason: !canInviteFromStatusTab
                    ? 'You do not have permission to revoke assessment invitations'
                    : revocableSelectedRows.length === 0
                      ? 'Only invitations that are still waiting (not started, not expired) can be revoked'
                      : null,
                  info: canInviteFromStatusTab
                    ? bulkSkipInfo({ eligible: revocableSelectedRows.length, total: selectedInviteRows.length, noun: 'invitations', reason: 'Only invitations that are still waiting (not started, not expired) can be revoked' })
                    : null,
                  busy: isBulkRevoking,
                  run: () => setShowInviteBulkRevokeConfirm(true),
                },
                {
                  key: 'pdf',
                  label: `Download PDF Reports (${ofSelected(reportableSelectedRows.length)})`,
                  Icon: Download, iconClass: 'text-menu-icon-download', destructive: false,
                  reason: !canDownloadInviteReport
                    ? 'You do not have permission to download assessment reports'
                    : reportableSelectedRows.length === 0
                      ? 'Reports are available once an attempt is completed and scored'
                      : null,
                  info: canDownloadInviteReport
                    ? bulkSkipInfo({ eligible: reportableSelectedRows.length, total: selectedInviteRows.length, noun: 'invitations', reason: 'Reports are available once an attempt is completed and scored' })
                    : null,
                  busy: downloadingInvitePdfs,
                  run: () => setConfirmInvitePdfsOpen(true),
                },
              ];
              /* What the More Filters button reports. The date range is one
                 logical filter, not two, so From + To count as 1 — the same
                 rule `useListSearch`'s `countFilters` applies on the tabs that
                 use the hook. Status counts only when it is off 'all'.

                 The status select and the segmented control above write the
                 same field, so picking Completed either way lights the button
                 and the segment together; that was already true of the filter
                 bar this replaces. */
              const inviteStatusFilterCount =
                (inviteStatusFilters.status !== 'all' ? 1 : 0)
                + (inviteStatusFilters.dateFrom || inviteStatusFilters.dateTo ? 1 : 0)
                + (inviteStatusFilters.techMin || inviteStatusFilters.techMax ? 1 : 0)
                + (inviteStatusFilters.codingMin || inviteStatusFilters.codingMax ? 1 : 0)
                + (inviteStatusFilters.inviteSource ? 1 : 0)
                + (inviteStatusFilters.jdVersion ? 1 : 0)
                + (inviteStatusFilters.assessmentVersion ? 1 : 0);
              const clearInviteStatusFilters = () => {
                setInviteStatusFilters(EMPTY_INVITE_FILTERS);
                setInviteStatusPage(1);
              };
              /* One tag per filter `inviteStatusFilterCount` counts — the date
                 range is one filter, so one tag. */
              const inviteStatusChips: FilterChip[] = [
                inviteStatusFilters.status !== 'all' && {
                  key: 'status',
                  label: 'Status',
                  value: INVITATION_STATUS_TAB_OPTIONS.find((o) => o.value === inviteStatusFilters.status)?.label ?? String(inviteStatusFilters.status),
                  onRemove: () => {
                    setInviteStatusFilters({ ...inviteStatusFilters, status: 'all' });
                    setInviteStatusPage(1);
                  },
                },
                (inviteStatusFilters.dateFrom || inviteStatusFilters.dateTo) && {
                  key: 'invited',
                  label: 'Invited',
                  value: formatChipDateRange(inviteStatusFilters.dateFrom, inviteStatusFilters.dateTo),
                  onRemove: () => {
                    setInviteStatusFilters({ ...inviteStatusFilters, dateFrom: '', dateTo: '' });
                    setInviteStatusPage(1);
                  },
                },
                (inviteStatusFilters.techMin || inviteStatusFilters.techMax) && {
                  key: 'tech', label: 'Technical score',
                  value: rangeLabel(inviteStatusFilters.techMin ?? '', inviteStatusFilters.techMax ?? ''),
                  onRemove: () => { setInviteStatusFilters({ ...inviteStatusFilters, techMin: '', techMax: '' }); setInviteStatusPage(1); },
                },
                (inviteStatusFilters.codingMin || inviteStatusFilters.codingMax) && {
                  key: 'coding', label: 'Coding score',
                  value: rangeLabel(inviteStatusFilters.codingMin ?? '', inviteStatusFilters.codingMax ?? ''),
                  onRemove: () => { setInviteStatusFilters({ ...inviteStatusFilters, codingMin: '', codingMax: '' }); setInviteStatusPage(1); },
                },
                inviteStatusFilters.inviteSource && {
                  key: 'inviteSource', label: 'Invite source',
                  value: INVITE_SOURCE_FILTER_OPTIONS.find((o) => o.value === inviteStatusFilters.inviteSource)?.label ?? String(inviteStatusFilters.inviteSource),
                  onRemove: () => { setInviteStatusFilters({ ...inviteStatusFilters, inviteSource: '' }); setInviteStatusPage(1); },
                },
                inviteStatusFilters.jdVersion && {
                  key: 'jdVersion', label: 'Job version', value: `V${inviteStatusFilters.jdVersion}`,
                  onRemove: () => { setInviteStatusFilters({ ...inviteStatusFilters, jdVersion: '' }); setInviteStatusPage(1); },
                },
                inviteStatusFilters.assessmentVersion && {
                  key: 'assessmentVersion', label: 'Assessment version', value: `V${inviteStatusFilters.assessmentVersion}`,
                  onRemove: () => { setInviteStatusFilters({ ...inviteStatusFilters, assessmentVersion: '' }); setInviteStatusPage(1); },
                },
              ].filter(Boolean) as FilterChip[];

              /* The row's kebab — the table's Action cell and each card. */
              const renderInviteRowActions = (inv: any) => {
                const hasResult = inviteHasResult(inv);
                const scored = inv.scoring_status !== 'pending' && inv.scoring_status !== 'processing';
                // Edit Email/Change Email (the pre-existing
                // failed/bounced "fix the address" flow)
                // isn't wired on this tab — it never had
                // that inline editor UI, only Resend. The
                // new Edit (revoked)/Revoke/Copy Link are
                // added here alongside it.
                const jdDisabled = isJdDisabled(jobVersionStatusById[inv._jd_id || '']);
                const actions = buildInvitationRowActions(inv, {
                  canInvite: canInviteFromStatusTab,
                  unitRefund,
                  onResend: (target) => setResendTargetInvitation(target),
                  onReshare: (target) => setReshareInviteTarget(target),
                  resendingId: isResending ? resendTargetInvitation?.id : null,
                  onEdit: (target) => setEditInviteTarget(target),
                  onRevoke: (target) => setRevokeInviteTarget(target),
                  revokingId: revokeInviteTarget?.id,
                  onViewPreviousResult: (row) => openInviteResult(row),
                  jdDisabled,
                });
                const extraItems = (
                  <>
                    {hasResult && (
                      <DropdownMenuItem
                        className={assessmentDropdownMenuItemClass}
                        onSelect={() => openInviteResult(inv)}
                      >
                        <Eye className="w-3.5 h-3.5 text-menu-icon-view" />
                        <span className={MENU_ITEM_SCALE_CLASS}>View Result</span>
                      </DropdownMenuItem>
                    )}
                    {/* Disabled rather than hidden while
                        scoring runs: the action exists for
                        this row, it is just not ready yet,
                        and hiding it would read as "this
                        row has no report". */}
                    {hasResult && (
                      <DropdownMenuItem
                        className={`${assessmentDropdownMenuItemClass} ${!canDownloadInviteReport ? 'text-gray-400 cursor-not-allowed opacity-60' : ''}`}
                        disabled={!scored || downloadingInviteReportId === inv.id}
                        aria-disabled={!canDownloadInviteReport}
                        title={!canDownloadInviteReport ? 'You do not have permission to download assessment reports' : undefined}
                        onSelect={(e) => {
                          if (!canDownloadInviteReport) {
                            e.preventDefault();
                            return;
                          }
                          downloadInviteReport(inv);
                        }}
                      >
                        {downloadingInviteReportId === inv.id
                          ? <Loader2 className="w-3.5 h-3.5 text-menu-icon-download animate-spin" />
                          : <Download className="w-3.5 h-3.5 text-menu-icon-download" />}
                        <span className={MENU_ITEM_SCALE_CLASS}>
                          {downloadingInviteReportId === inv.id ? 'Preparing…' : 'Download Report'}
                        </span>
                      </DropdownMenuItem>
                    )}
                  </>
                );
                return <InvitationActionsMenu actions={actions} extraItems={extraItems} className="w-48" />;
              };

              /* Actions (N) — the Resume Scoring pill in the toolbar, shown
                 whenever a row is ticked, under any bucket. */
              const hasInviteBulkAction = selectedInviteRows.length > 0;

              /* Select all in the pill row — this page's rows (a locked job's
                 rows can't be ticked, as in the table). */
              const selectablePageIds: string[] = pageItems.filter((inv) => !inviteJobLock(inv)).map((inv) => inv.id);
              const allInvitesOnPage = selectablePageIds.length > 0 && selectablePageIds.every((id) => selectedInviteIds.has(id));
              const setInvitePageTicked = (ticked: boolean) => setSelectedInviteIds((prev) => {
                const next = new Set(prev);
                selectablePageIds.forEach((id) => { if (ticked) next.add(id); else next.delete(id); });
                return next;
              });

              return (
                <div>
                  {selectAllSlotEl && createPortal(
                    <ToolbarSelectAll
                      selectedCount={selectedInviteIds.size}
                      allSelected={allFilteredSelected}
                      pageCount={selectablePageIds.length}
                      pageSelected={allInvitesOnPage}
                      onSelectPage={() => setInvitePageTicked(true)}
                      onDeselectPage={() => setInvitePageTicked(false)}
                      /* Every matching row across pages — the table header's
                         own Select all (server ids, or every filtered row). */
                      totalCount={selectAllCount}
                      onSelectAll={() => {
                        if (serverPaged) { if (!selectingAllInvites) void selectAllMatchingInvites(); }
                        else setSelectedInviteIds(new Set<string>(selectableIds));
                      }}
                      onClear={() => { setSelectedInviteIds(new Set<string>()); setInviteMatchingSelectable(null); }}
                      itemLabel="invitations"
                      disabled={selectAllCount === 0 && selectedInviteIds.size === 0}
                      disabledReason={isLoadingInviteStatus || !inviteStatusSettled ? 'Loading…' : 'Nothing to select here'}
                    />,
                    selectAllSlotEl,
                  )}
                  <DownloadConfirmDialog
                    open={confirmInvitePdfsOpen}
                    title="Download PDF Reports"
                    subtitle="Invitations selected"
                    count={selectedInviteRows.length}
                    countLabel={selectedInviteRows.length === 1 ? 'invitation selected' : 'invitations selected'}
                    description="Each completed, scored attempt's PDF report is downloaded — several come as a ZIP per assessment."
                    question="Do you want to download the PDF reports for the selected invitations?"
                    onCancel={() => setConfirmInvitePdfsOpen(false)}
                    onConfirm={() => { setConfirmInvitePdfsOpen(false); void handleDownloadInviteReportPdfs(selectedInviteRows); }}
                  />
                  {/* This tab's row in the page's one toolbar position.

                      It is the same four fields the `InviteFilterBar` inside
                      the card used to carry — search, status, invited-from,
                      invited-to — writing the same `inviteStatusFilters`
                      state, read by the same filter above. What changed is the
                      row they are drawn as and where it sits: the shared
                      ListToolbar, above the tab pills, with the count badge in
                      the same corner as every other tab's.

                      Drawn in every state — loading, error and empty included.
                      It used to be gated on having invitations, so on a first
                      visit the slot sat empty while they loaded and the search
                      bar popped in afterwards. Off only when the module has no
                      assessments at all (not narrowed) — the same flag as
                      every tab, so the pills below never move. */}
                    {!(assessmentModuleEmpty && inviteStatusFilterCount === 0 && !inviteStatusFilters.search?.trim()) && (
                    <ListToolbarPortal>
                      <ListToolbar
                        searchValue={inviteStatusFilters.search}
                        /* 300ms in the toolbar, which is the debounce the
                           filter bar applied to the same box. */
                        onSearchChange={(value) => {
                          setInviteStatusFilters({ ...inviteStatusFilters, search: value });
                          setInviteStatusPage(1);
                        }}
                        searchPlaceholder="Search by candidate, email, CID, job or assessment..."
                        /* More Filters opens a popup beside the button (a
                           bottom sheet on phones). Its controls edit a draft
                           copied in on open: Apply writes it back, closing
                           without Apply drops it. */
                        filtersOpen={showInviteStatusFilters}
                        onFiltersOpenChange={(open) => {
                          if (open) setInviteStatusDraft(inviteStatusFilters);
                          setShowInviteStatusFilters(open);
                        }}
                        filtersPopover={
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                            <div>
                              <label htmlFor="invite-status-filter" className="block tf-caption mb-1.5">
                                Status
                              </label>
                              {/* One option per status tab, in tab order and
                                  on the same keys, so a pick here can never
                                  return rows the tabs cannot explain. */}
                              <FilterSelect
                                id="invite-status-filter"
                                value={inviteStatusDraft.status}
                                onChange={(v) => setInviteStatusDraft((d) => ({ ...d, status: v }))}
                                options={INVITATION_STATUS_TAB_OPTIONS}
                                className="w-full sm:w-full min-w-0 py-2 sm:py-2 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
                              />
                            </div>

                            <ColumnFilterSelect
                              id="invite-source-filter"
                              label="Invite source"
                              value={inviteStatusDraft.inviteSource ?? ''}
                              onChange={(v) => setInviteStatusDraft((d) => ({ ...d, inviteSource: v }))}
                              options={INVITE_SOURCE_FILTER_OPTIONS}
                              anyLabel="All sources"
                            />
                            <FilterRangeRow>
                              <div>
                                <label htmlFor="invite-sent-from" className="block tf-caption mb-1.5">
                                  Invited from
                                </label>
                                <DateField
                                  id="invite-sent-from"
                                  value={inviteStatusDraft.dateFrom}
                                  max={inviteStatusDraft.dateTo || undefined}
                                  onChange={(v) => setInviteStatusDraft((d) => ({ ...d, dateFrom: v }))}
                                  className="min-w-0"
                                />
                              </div>

                              <div>
                                <label htmlFor="invite-sent-to" className="block tf-caption mb-1.5">
                                  Invited to
                                </label>
                                <DateField
                                  id="invite-sent-to"
                                  value={inviteStatusDraft.dateTo}
                                  min={inviteStatusDraft.dateFrom || undefined}
                                  onChange={(v) => setInviteStatusDraft((d) => ({ ...d, dateTo: v }))}
                                  className="min-w-0"
                                />
                              </div>
                            </FilterRangeRow>

                            <FilterNumberRange
                              idPrefix="invite-tech-score"
                              label="Technical score (%)"
                              min={inviteStatusDraft.techMin ?? ''}
                              max={inviteStatusDraft.techMax ?? ''}
                              onMinChange={(v) => setInviteStatusDraft((d) => ({ ...d, techMin: v }))}
                              onMaxChange={(v) => setInviteStatusDraft((d) => ({ ...d, techMax: v }))}
                              highest={100}
                            />
                            <FilterNumberRange
                              idPrefix="invite-coding-score"
                              label="Coding score (%)"
                              min={inviteStatusDraft.codingMin ?? ''}
                              max={inviteStatusDraft.codingMax ?? ''}
                              onMinChange={(v) => setInviteStatusDraft((d) => ({ ...d, codingMin: v }))}
                              onMaxChange={(v) => setInviteStatusDraft((d) => ({ ...d, codingMax: v }))}
                              highest={100}
                            />
                            <ColumnFilterSelect
                              id="invite-job-version-filter"
                              label="Job version"
                              value={inviteStatusDraft.jdVersion ?? ''}
                              onChange={(v) => setInviteStatusDraft((d) => ({ ...d, jdVersion: v }))}
                              options={(inviteVersionOptions?.job ?? []).map((n) => ({ value: String(n), label: `V${n}` }))}
                              anyLabel="All versions"
                            />
                            <ColumnFilterSelect
                              id="invite-assessment-version-filter"
                              label="Assessment version"
                              value={inviteStatusDraft.assessmentVersion ?? ''}
                              onChange={(v) => setInviteStatusDraft((d) => ({ ...d, assessmentVersion: v }))}
                              options={(inviteVersionOptions?.assessment ?? []).map((n) => ({ value: String(n), label: `V${n}` }))}
                              anyLabel="All versions"
                            />
                          </div>
                        }
                        filtersPopoverFooter={
                          <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={inviteStatusDraft.status === 'all' && !inviteStatusDraft.dateFrom && !inviteStatusDraft.dateTo && !inviteStatusDraft.techMin && !inviteStatusDraft.techMax && !inviteStatusDraft.codingMin && !inviteStatusDraft.codingMax && !inviteStatusDraft.inviteSource && !inviteStatusDraft.jdVersion && !inviteStatusDraft.assessmentVersion}
                              onClick={() => setInviteStatusDraft((d) => ({ ...d, status: 'all', dateFrom: '', dateTo: '', techMin: '', techMax: '', codingMin: '', codingMax: '', inviteSource: '', jdVersion: '', assessmentVersion: '' }))}
                            >
                              Clear all
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setInviteStatusFilters((f) => ({
                                  ...f,
                                  status: inviteStatusDraft.status,
                                  dateFrom: inviteStatusDraft.dateFrom,
                                  dateTo: inviteStatusDraft.dateTo,
                                  techMin: inviteStatusDraft.techMin,
                                  techMax: inviteStatusDraft.techMax,
                                  codingMin: inviteStatusDraft.codingMin,
                                  codingMax: inviteStatusDraft.codingMax,
                                  inviteSource: inviteStatusDraft.inviteSource,
                                  jdVersion: inviteStatusDraft.jdVersion,
                                  assessmentVersion: inviteStatusDraft.assessmentVersion,
                                }));
                                setInviteStatusPage(1);
                                setShowInviteStatusFilters(false);
                              }}
                            >
                              Apply
                            </Button>
                          </div>
                        }
                        activeFilterCount={inviteStatusFilterCount}
                        filtersApplied={inviteStatusFilterCount > 0}
                        onClearFilters={clearInviteStatusFilters}
                        filterChips={inviteStatusChips}
                        className="mb-0"
                        /* Shown only while rows are ticked ("N selected"): the
                           tab pills already carry the totals. */
                        countBadge={selectedInviteRows.length > 0 ? (
                          <ListCountBadge
                            filtered={total}
                            total={totalInvites}
                            noun="invitation"
                            selected={selectedInviteRows.length}
                          />
                        ) : undefined}
                        /* The page-wide List / Card switch, pinned far right. */
                        trailing={<ListViewToggle value={listDisplayMode} onChange={setListDisplayMode} />}
                      >
                        <ListBulkActions>
                        {hasInviteBulkAction && (
                          <>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                                  aria-label={`Actions for ${selectedInviteRows.length} selected`}
                                >
                                  <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                                    <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                                    <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                                  </span>
                                  {isBulkResending || isBulkRevoking ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                  Actions ({selectedInviteRows.length})
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-slate-900 !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-slate-800 dark:[&_[role=menuitem]:hover]:!bg-slate-800">
                                <div className="px-4 py-2 bg-gray-50 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-700/60 text-2xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                                  {selectedInviteRows.length.toLocaleString()} selected
                                </div>
                                <DropdownMenuItem
                                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExportAssessments ? 'cursor-pointer' : 'cursor-not-allowed opacity-60 text-gray-400'}`}
                                  aria-disabled={!canExportAssessments || undefined}
                                  title={canExportAssessments ? undefined : EXPORT_DENIED_REASON}
                                  onSelect={(e) => {
                                    if (!canExportAssessments) { e.preventDefault(); return; }
                                    setShowInviteExportModal(true);
                                  }}
                                >
                                  <FileDown className="w-4 h-4 text-menu-icon-download" />
                                  <span>Export ({selectedInviteRows.length})</span>
                                </DropdownMenuItem>
                                {/* Each item counts the ticked rows it can act on; with none
                                    it stays listed, greyed, its reason on hover. */}
                                {inviteBulkItems.map(({ key, label, Icon, iconClass, destructive, reason, info, busy, run }) => (
                                  <DropdownMenuItem
                                    key={key}
                                    className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${
                                      reason ? 'cursor-not-allowed opacity-60 text-gray-400' : destructive ? 'cursor-pointer text-destructive' : 'cursor-pointer'
                                    }`}
                                    aria-disabled={!!reason || undefined}
                                    title={info ? undefined : reason ?? undefined}
                                    disabled={busy}
                                    onSelect={(e) => {
                                      if (reason) { e.preventDefault(); return; }
                                      run();
                                    }}
                                  >
                                    <Icon className={`w-4 h-4 ${reason ? 'text-muted-foreground dark:text-gray-300' : iconClass}`} />
                                    <span>{label}</span>
                                    {info && <BulkItemInfo reason={info} />}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        )}
                        {selectedInviteRows.length > 0 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedInviteIds(new Set<string>())}
                            icon={<X className="w-4 h-4" />}
                            className="whitespace-nowrap !h-9 !text-sm"
                          >
                            Clear
                          </Button>
                        )}
                        </ListBulkActions>
                      </ListToolbar>

                    </ListToolbarPortal>
                    )}
                  {(isLoadingInviteStatus || !inviteStatusSettled) && listDisplayMode === 'grid' ? (
                    <CardGridSkeleton count={8} className="lg:grid-cols-4" />
                  ) : isLoadingInviteStatus || !inviteStatusSettled ? (
                    <>
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4 sm:mb-5">
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] self-start">
                          {Array.from({ length: 7 }).map((_, i) => (
                            <div key={i} className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px]">
                              <Skeleton className="h-3.5 w-3.5 rounded" />
                              <Skeleton className="h-3.5 w-16" />
                              <Skeleton className="h-[18px] w-6 rounded-full" />
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2.5 sm:gap-3 lg:justify-end flex-shrink-0">
                          <Skeleton className="h-3.5 w-24" />
                          <Skeleton className="h-1.5 w-20 sm:w-28 rounded-full" />
                          <Skeleton className="h-4 w-8" />
                        </div>
                      </div>
                      <div className="tf-card overflow-hidden">
                        <div className="overflow-auto tf-table-shell">
                          <table className="w-full table-auto">
                            <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                              <tr>
                                <th className="tf-th-cell w-12"><Skeleton className="h-4 w-4 rounded" /></th>
                                {['Candidate', 'Timeline', 'Status', 'Tech Score', 'Coding Score', 'Invite Source', 'CID', 'JD ID', 'Job Role', 'Job Version', 'Assessment Version', 'Actions'].map((c) => (
                                  <th key={c} className="tf-th-cell tf-th"><Skeleton className="h-3 w-20" /></th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                              {Array.from({ length: 8 }).map((_, r) => (
                                <tr key={r}>
                                  <td className="tf-td"><Skeleton className="h-4 w-4 rounded" /></td>
                                  <td className="tf-td">
                                    <div className="flex items-center gap-3">
                                      <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
                                      <div className="space-y-1.5">
                                        <Skeleton className="h-4 w-32" />
                                        <Skeleton className="h-3 w-40" />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="tf-td"><Skeleton className="h-4 w-40" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-20 rounded-full" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-12 mx-auto" /></td>
                                  <td className="tf-td"><Skeleton className="h-6 w-12 mx-auto" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                                  <td className="tf-td"><Skeleton className="h-4 w-40" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-10 rounded-md" /></td>
                                  <td className="tf-td"><Skeleton className="h-5 w-10 rounded-md" /></td>
                                  <td className="tf-td"><Skeleton className="h-8 w-8 rounded-md mx-auto" /></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  ) : inviteStatusError ? (
                    <div className="p-6 text-center">
                      <p className="text-sm text-destructive mb-3">{inviteStatusError}</p>
                      <Button variant="primary" size="md" onClick={() => loadAllInviteStatuses()}>
                        Retry
                      </Button>
                    </div>
                  ) : totalInvites === 0 ? (
                    /* Nothing invited anywhere: the shared tab empty state,
                       and with it none of the tab's own chrome — no status
                       segments, no filter bar, no table header over zero rows.
                       A zero caused by this tab's OWN filters is a different
                       case and keeps all of that, with the "no match" row
                       inside the table. */
                    <TabEmptyState
                      icon={Mail}
                      illustration={<FolderIconIllustration icon={Mail} />}
                      title="No Invitations Sent Yet"
                      description="Invite candidates to an assessment and their status appears here."
                    />
                  ) : (
                    <>
                      {/* Summary + status filter, with no cards in it.

                          A four-tile card row for four counts was more
                          furniture than the numbers deserved: it pushed the
                          table below the fold, and a card whose whole purpose
                          is to be clicked as a filter is a filter drawn as a
                          card. So the buckets are a segmented control — the
                          same one the AI Interviews list filters its modes with
                          (slate trough, white raised pill for the selection,
                          count badge from that page's tab strip) — and the
                          completion rate, which was never a filter, is the
                          inline meter used for the score breakdowns.

                          Nothing about the data or the behaviour moved: each
                          segment still writes its bucket into
                          `inviteStatusFilters.status`, the selected segment
                          still clears back to all when clicked again, and the
                          counts are still counts of the WHOLE set, so narrowing
                          the table never changes them. */}
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4 sm:mb-5">
                        <div
                          role="group"
                          aria-label="Filter invitations by status"
                          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] self-start overflow-x-auto scrollbar-hide max-w-full"
                        >
                          {/* Each segment wears its own status colour, drawn
                              from the `--status-*` tokens in globals.css — the
                              same tokens the status badges in the table below
                              now read, so a segment and the rows it filters to
                              can never disagree about what colour a status is.
                              No literal colour appears here, and each token's
                              dark value comes with it.

                              Total is every invite, in no one status, so it
                              takes a neutral slate rather than a status
                              colour. Invited is the 'sent' bucket — sent, not
                              yet opened or started — the same bucket the
                              status dropdown's Invited option and the bulk
                              Revoke gate read, in the Invited badge's blue.

                              The classes are spelled out per segment rather
                              than built from the key — `text-status-${key}`
                              would be invisible to Tailwind's scanner, which
                              only sees literal class strings. */}
                          {([
                            { key: 'all', label: 'Total', icon: Users, value: totalInvites,
                              text: 'text-slate-700 dark:text-slate-200', hover: 'hover:text-slate-900 dark:hover:text-slate-100', tint: 'bg-slate-500/10', ring: 'ring-slate-500/20' },
                            { key: 'sent', label: 'Invited', icon: Mail, value: bucketCount('sent'),
                              text: 'text-status-invited', hover: 'hover:text-status-invited', tint: 'bg-status-invited/10', ring: 'ring-status-invited/20' },
                            /* Revoked wears the Revoked badge's own red, per
                               the segment-matches-badge rule above. */
                            { key: 'revoked', label: 'Revoked', icon: Ban, value: bucketCount('revoked'),
                              text: 'text-destructive', hover: 'hover:text-destructive', tint: 'bg-destructive-subtle', ring: 'ring-destructive-line' },
                            { key: 'expired', label: 'Expired', icon: Clock, value: bucketCount('expired'),
                              text: 'text-status-expired', hover: 'hover:text-status-expired', tint: 'bg-status-expired/10', ring: 'ring-status-expired/20' },
                            { key: 'started', label: 'In Progress', icon: Play, value: bucketCount('started'),
                              text: 'text-warning-strong', hover: 'hover:text-warning-strong', tint: 'bg-warning-subtle', ring: 'ring-warning-line' },
                            { key: 'completed', label: 'Completed', icon: CheckCircle, value: completedInvites,
                              text: 'text-status-completed', hover: 'hover:text-status-completed', tint: 'bg-status-completed/10', ring: 'ring-status-completed/20' },
                            { key: 'failed', label: 'Failed', icon: AlertTriangle, value: bucketCount('failed'),
                              text: 'text-destructive', hover: 'hover:text-destructive', tint: 'bg-destructive-subtle', ring: 'ring-destructive-line' },
                          ] as const).map((segment) => {
                            const SegmentIcon = segment.icon;
                            const isActive = inviteStatusFilters.status === segment.key;
                            return (
                              <button
                                key={segment.key}
                                type="button"
                                aria-pressed={isActive}
                                title={segment.key === 'all'
                                  ? 'Show all invitations'
                                  : isActive
                                    ? `Stop filtering by ${segment.label.toLowerCase()}`
                                    : `Show only ${segment.label.toLowerCase()} invitations`}
                                /* Clicking the selected segment clears back to
                                   all. `all` is exempt — it already IS the
                                   cleared state, so it stays lit as the
                                   default. Same rule the card row had. */
                                onClick={() => {
                                  setInviteStatusFilters({
                                    ...inviteStatusFilters,
                                    status: isActive && segment.key !== 'all' ? 'all' : segment.key,
                                  });
                                  setInviteStatusPage(1);
                                }}
                                /* Shape, padding, raised-white selection and
                                   shadow are the segmented control's as before.
                                   The only change is which colour the selected
                                   segment's label and ring take: its status
                                   colour, where every segment used to share
                                   brand blue. */
                                className={`inline-flex shrink-0 items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                                  isActive
                                    ? `bg-white dark:bg-slate-900 shadow-sm shadow-brand-blue/10 ring-1 ${segment.text} ${segment.ring}`
                                    : `text-gray-600 dark:text-slate-400 ${segment.hover}`
                                }`}
                              >
                                {/* The icon wears the status colour in every
                                    state, so it does NOT inherit the button's
                                    label colour (grey at rest) — hence the
                                    explicit class. */}
                                <SegmentIcon className={`w-3.5 h-3.5 flex-shrink-0 ${segment.text}`} />
                                {segment.label}
                                {/* Count badge: the status tint, the same
                                    bg/10 + ring/20 treatment the table's status
                                    badges use. tabular-nums so a segment
                                    doesn't change width as its count refreshes
                                    underneath. */}
                                <span className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full text-2xs font-semibold tabular-nums ring-1 transition-colors ${segment.text} ${segment.tint} ${segment.ring}`}>
                                  {segment.value.toLocaleString()}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Completion rate — derived from two of the counts
                            beside it rather than a bucket of its own, so it is
                            deliberately not clickable and not shaped like a
                            segment. The bar gives the reading at a glance and
                            the figures behind it follow, because a bare
                            percentage says nothing about how big the sample
                            was. */}
                        <div className="flex items-center gap-2.5 sm:gap-3 lg:justify-end flex-shrink-0">
                          <span className="tf-body-secondary whitespace-nowrap">Completion rate</span>
                          <div className="h-1.5 w-20 sm:w-28 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden flex-shrink-0">
                            {/* Solid `bg-brand-blue`, not the blue→cyan gradient
                                this started as: one brand colour, matching the
                                icons beside it, and the gradient's
                                `from-`/`to-` utilities are the two that
                                globals.css does NOT retune for dark mode (only
                                `.dark .bg-brand-*` is), so the bar used to stay
                                at the deep light-mode blue on a dark page. */}
                            <div
                              className="animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full bg-brand-blue transition-all"
                              style={{ width: `${totalInvites > 0 ? Math.round((completedInvites / totalInvites) * 100) : 0}%` }}
                            />
                          </div>
                          <span className="tf-row-title tabular-nums">
                            {totalInvites > 0 ? Math.round((completedInvites / totalInvites) * 100) : 0}%
                          </span>
                          <span className="tf-meta whitespace-nowrap hidden sm:inline">
                            {completedInvites.toLocaleString()} of {totalInvites.toLocaleString()} completed
                          </span>
                        </div>
                      </div>

                      {/* The list card, same treatment as the Candidate Results
                          tab's — table only: the card view's own cards sit on
                          the page, as Results' do. */}
                      <div className={listDisplayMode === 'grid' ? '' : 'tf-card overflow-hidden'}>
                        {/* Header — the Candidate Results card's title row, with
                            the popup's Refresh control, since invite statuses
                            move while the tab sits open.

                            The count badge that stood beside the title has
                            moved to the toolbar above the tab pills, where
                            every other tab keeps its own — two badges for one
                            list, in two different sizes, was exactly the drift
                            being straightened out. */}
                        {/* No "Invitations" title and no Refresh here any more
                            (Refresh sits beside More Filters in the toolbar).
                            What is left are the selection actions, each shown
                            only under its own filter, so the row appears only
                            when one of them does. */}
                        {/* The `InviteFilterBar` that sat here is gone: its
                            four fields are the page toolbar above the tab
                            pills now, so this tab's search is where every
                            other tab's is instead of inside the card. Nothing
                            it filtered by changed — same state, same fields,
                            same reset. */}

                        {listDisplayMode === 'grid' ? (
                          /* Card view — the same filtered, paged rows as the
                             table, the same selection and the same kebab. */
                          total === 0 ? (
                            <div className={`${TABLE_EMPTY_PANEL_CLASS} text-sm text-gray-500 dark:text-slate-500`}>
                              No invitations match the current filters.
                            </div>
                          ) : (
                          <div className="tf-grid-4">
                            {pageItems.map((inv: any) => {
                              const isSelected = selectedInviteIds.has(inv.id);
                              const scored = inv.scoring_status !== 'pending' && inv.scoring_status !== 'processing';
                              const scoreText = (value: unknown) => (typeof value === 'number' && scored ? `${formatScore(value)}%` : '—');
                              return (
                                <div
                                  key={inv.id}
                                  className={`group relative bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] shadow-sm shadow-brand-blue/5 hover:shadow-md hover:border-brand-blue/20 transition-all p-4 flex flex-col gap-3 min-w-0 ${gridCardSelectedClass(isSelected)}`}
                                >
                                  {showInviteSelection && !inviteJobLock(inv) && (
                                    <GridCardSelect
                                      selected={isSelected}
                                      onToggle={() => toggleSelectInvite(inv.id)}
                                      label={inv.candidate_name || inv.candidate_email || 'candidate'}
                                      selectionActive={selectedInviteRows.length > 0}
                                    />
                                  )}
                                  {/* Select seal and name on one line when the seal is shown; pl-7 clears it. */}
                                  <div className={`flex items-start justify-between gap-2 ${showInviteSelection && !inviteJobLock(inv) ? 'pl-7' : ''}`}>
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="min-w-0">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                          <p className="tf-row-name truncate" title={capitalizedCase(inv.candidate_name)}>{capitalizedCase(inv.candidate_name) || '-'}</p>
                                          <AttemptTag reshareCount={inv.reshare_count} />
                                        </div>
                                        <p className="tf-meta truncate" title={inv.candidate_email}>{inv.candidate_email}</p>
                                        <SystemIssueBadge inv={inv} />
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      {inv.candidate_display_id && (
                                        <span className="text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-0.5 rounded ring-1 ring-brand-blue/20">
                                          {inv.candidate_display_id}
                                        </span>
                                      )}
                                      {renderInviteRowActions(inv)}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    {inv._jd_short_id && <JobIdBadge>{inv._jd_short_id}</JobIdBadge>}
                                    <span className="tf-row-name truncate min-w-0" title={inv._jd_title}>{inv._jd_title || '—'}</span>
                                    {inv._jd_version ? <VersionPill kind="job" label="Job" version={inv._jd_version} /> : null}
                                    {inv._assessment_version ? <VersionPill kind="assessment" label="Assessment" version={inv._assessment_version} /> : null}
                                  </div>
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    {renderInviteBadgeForStatus(statusOf(inv), inv)}
                                    <span className="tf-meta">
                                      <InviteSourceValue inv={assessmentInviteSource(inv)} iconClassName="w-3 h-3" />
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4 tf-meta">
                                    <span>Tech <span className={`${SCORE_CELL_TEXT} text-gray-900 dark:text-slate-100`}>{scoreText(inv.technical_score)}</span></span>
                                    <span>Coding <span className={`${SCORE_CELL_TEXT} text-gray-900 dark:text-slate-100`}>{scoreText(inv.coding_score)}</span></span>
                                  </div>
                                  <div className="pt-2 border-t border-gray-100 dark:border-slate-800 tf-meta space-y-1">
                                    {timelineEvents(inv).length === 0 ? (
                                      <div className="flex items-center gap-2">
                                        <Clock className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                        <span>Created: {formatIST(inv.created_at)}</span>
                                      </div>
                                    ) : (
                                      timelineEvents(inv).map(({ label, at, Icon, tone }, i) => (
                                        <div key={`${label}-${i}`} className="flex items-center gap-2">
                                          <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                                          <span className={tone}>{label}: {formatIST(at)}</span>
                                        </div>
                                      ))
                                    )}
                                    {hasMoreTimelineHistory(inv) && (
                                      <ViewFullHistoryLink onClick={() => setHistoryInviteTarget(inv)} />
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          )
                        ) : (
                        <>
                        <div className={`${DESKTOP_TABLE_ONLY} max-h-[calc(100dvh-28rem)] overflow-auto tf-table-shell`}>
                          {/* 1200 -> 1400 for the two score columns. The shell
                              already scrolls sideways, so this only moves where
                              that scroll starts; leaving it at 1200 would have
                              squeezed the columns already there. */}
                          {/* With no rows the width floor and the header come
                              off — see `TABLE_EMPTY_PANEL_CLASS`. A 1550px table holding
                              one empty cell centres that cell across 1550px, so
                              the message sat off the side of the shell behind a
                              scrollbar that existed only to reach it. */}
                          <table className="w-full table-auto">
                            {total > 0 && (
                            <thead className="sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                              <tr>
                                {/* Select All — the pinned checkbox column
                                    the Resume Scoring table opens with, in the
                                    same place and with the same CheckSquare /
                                    Square pair. `tf-sticky-col-left` is the
                                    shared class documented for exactly this
                                    (a left-pinned Select-All cell on any
                                    table), so the checkbox stays put while the
                                    wide table scrolls sideways. */}
                                {showInviteSelection && (
                                <th className="tf-th-cell text-left w-12 tf-sticky-col-left tf-th">
                                  <IconButton bare label={allFilteredSelected ? 'Deselect all invitations' : 'Select all invitations'} tooltip={allFilteredSelected ? 'Deselect all' : `Select all ${selectAllCount} matching`}
                                    onClick={toggleSelectAllInvites}
                                    className="p-1 hover:bg-gray-100 dark:hover:bg-slate-700 rounded"
                                  >
                                    {allFilteredSelected ? (
                                      <CheckSquare className="w-4 h-4 text-gray-800 dark:text-slate-200" />
                                    ) : (
                                      <Square className="w-4 h-4 text-gray-500" />
                                    )}
                                  </IconButton>
                                </th>
                                )}
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Candidate</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Timeline</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Status</span></th>
                                {/* Centred, like the score columns on the
                                    Candidate Results table — a percentage over
                                    its Pass/Fail chip reads as a unit, and
                                    centring keeps the two columns symmetrical.

                                    Both columns always render, unlike the
                                    popup's, which appear only when the one
                                    assessment being tracked has that round.
                                    These rows span every assessment, so a
                                    column that came and went would have to do
                                    it per row, which a table cannot. Rows
                                    without the round show a dash. */}
                                <th className="tf-th-cell text-center tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Tech Score</span></th>
                                <th className="tf-th-cell text-center tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Coding Score</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Invite Source</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">CID</span></th>
                                {/* Job ID / Job Role / Job Version / Assessment Version —
                                    the job group, after Invite Source: the same place the
                                    Track Invites popup and the Results page put it. */}
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">JD ID</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Role</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Version</span></th>
                                <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Assessment Version</span></th>
                                {/* Action — pinned to the right edge with
                                    `tf-sticky-col`, the mirror of the Select
                                    All column's `tf-sticky-col-left`, so on
                                    this wide table the checkbox and the kebab
                                    both stay reachable while the columns
                                    between them scroll. Same treatment as the
                                    Track Invites popup's own Actions column. */}
                                <th className="tf-th-cell text-center tf-th tf-sticky-col"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Actions</span></th>
                              </tr>
                            </thead>
                            )}
                            <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                              {total === 0 ? (
                                <tr>
                                  <td colSpan={showInviteSelection ? 13 : 12} className="p-0">
                                    <div className={`${TABLE_EMPTY_PANEL_CLASS} text-sm text-gray-500 dark:text-slate-500`}>
                                      No invitations match the current filters.
                                    </div>
                                  </td>
                                </tr>
                              ) : pageItems.map((inv: any) => {
                                return (
                                  <tr key={inv.id} className="transition-colors hover:bg-brand-blue/5">
                                    {showInviteSelection && (
                                    <td className="tf-td tf-sticky-col-left">
                                      <IconButton bare label={`Select ${inv.candidate_name || inv.candidate_email || 'candidate'}`} tooltip={inviteJobLock(inv) ?? undefined}
                                        onClick={() => { if (!inviteJobLock(inv)) toggleSelectInvite(inv.id); }}
                                        disabled={!!inviteJobLock(inv)}
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                                      >
                                        {selectedInviteIds.has(inv.id) ? (
                                          <CheckSquare className="w-4 h-4 text-gray-800 dark:text-slate-200" />
                                        ) : (
                                          <Square className="w-4 h-4 text-gray-500" />
                                        )}
                                      </IconButton>
                                    </td>
                                    )}
                                    <td className="tf-td">
                                      <div className="flex items-center gap-3">
                                        {/* Invited / Expired name the email on the
                                            name's own line ("Name — email"), so it
                                            is not repeated on a second one; every
                                            other tab keeps the two-line stack. */}
                                        {(inviteStatusFilters.status === 'sent' || inviteStatusFilters.status === 'expired') ? (
                                          <p
                                            className="min-w-0 max-w-[360px] text-sm truncate"
                                            title={[inv.candidate_name, inv.candidate_email].filter(Boolean).join(' — ')}
                                          >
                                            <span className="font-medium text-gray-900 dark:text-slate-50">{capitalizedCase(inv.candidate_name) || '-'}</span>
                                            <AttemptTag reshareCount={inv.reshare_count} className="ml-1.5 align-middle" />
                                            {inv.candidate_email && (
                                              <span className="tf-meta"> — {inv.candidate_email}</span>
                                            )}
                                          </p>
                                        ) : (
                                          <div className="min-w-0 max-w-[240px]">
                                            <div className="flex min-w-0 items-center gap-1.5">
                                              <p className="tf-row-name truncate" title={capitalizedCase(inv.candidate_name)}>{capitalizedCase(inv.candidate_name) || '-'}</p>
                                              <AttemptTag reshareCount={inv.reshare_count} />
                                            </div>
                                            <p className="tf-meta truncate" title={inv.candidate_email}>{inv.candidate_email}</p>
                                            <SystemIssueBadge inv={inv} />
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                    {/* Every audit-logged event on its own line, oldest
                                        first (timelineEvents/buildFullTimeline in
                                        AssessmentInviteActions) — not just the latest
                                        per milestone type, so a revoke followed by an
                                        edited resend shows both, not just the resend. */}
                                    <td className="tf-td tf-meta">
                                      <div className="space-y-1">
                                        {timelineEvents(inv).length === 0 ? (
                                          <div className="flex items-center gap-2 whitespace-nowrap">
                                            <Clock className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                            <span>Created: {formatIST(inv.created_at)}</span>
                                          </div>
                                        ) : (
                                          timelineEvents(inv).map(({ label, at, Icon, tone }, i) => (
                                            <div key={`${label}-${i}`} className="flex items-center gap-2 whitespace-nowrap">
                                              <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                                              <span className={tone}>{label}: {formatIST(at)}</span>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                      {hasMoreTimelineHistory(inv) && (
                                        <ViewFullHistoryLink onClick={() => setHistoryInviteTarget(inv)} />
                                      )}
                                    </td>
                                    {/* The Timeline's latest status, on every
                                        tab — the same value that decided
                                        which tab this row is under. */}
                                    <td className="tf-td">
                                      {renderInviteBadgeForStatus(statusOf(inv), inv)}
                                    </td>
                                    {renderInviteScoreCell(inv, 'technical')}
                                    {renderInviteScoreCell(inv, 'coding')}
                                    {/* Invite Source — how this candidate was actually
                                        invited, from the invitation's own resume_id. */}
                                    <td className="tf-td tf-body whitespace-nowrap">
                                      <InviteSourceValue inv={assessmentInviteSource(inv)} iconClassName="w-3.5 h-3.5" />
                                    </td>
                                    <td className="tf-td whitespace-nowrap">
                                      {inv.candidate_display_id ? (
                                        <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                                          {inv.candidate_display_id}
                                        </span>
                                      ) : <span className="tf-body-secondary">—</span>}
                                    </td>
                                    {/* Job ID / Job Role / Job Version /
                                        Assessment Version — four columns, each
                                        drawn exactly as the All Assessments
                                        table draws it: the JobIdBadge, the job
                                        name alone (truncated, full name on
                                        hover), and that table's own blue / cyan
                                        VersionPill. A missing value is a dash,
                                        not an invented v1. */}
                                    <td className="tf-td whitespace-nowrap">
                                      {inv._jd_short_id ? (
                                        <JobIdBadge>{inv._jd_short_id}</JobIdBadge>
                                      ) : (
                                        <span className="tf-hint">—</span>
                                      )}
                                    </td>
                                    <td className="tf-td">
                                      {/* The cap sits on the span: a table cell's own
                                          max-width is ignored, so on the td it let a
                                          long title widen the column uncut. */}
                                      <span
                                        className="block max-w-[16rem] truncate tf-row-name"
                                        title={inv._jd_title}
                                      >
                                        {inv._jd_title || '—'}
                                      </span>
                                    </td>
                                    <td className="tf-td">
                                      {inv._jd_version ? (
                                        <VersionPill kind="job" version={inv._jd_version} />
                                      ) : (
                                        <span className="tf-hint">—</span>
                                      )}
                                    </td>
                                    <td className="tf-td">
                                      {inv._assessment_version ? (
                                        <VersionPill kind="assessment" version={inv._assessment_version} />
                                      ) : (
                                        <span className="tf-hint">—</span>
                                      )}
                                    </td>
                                    {/* Actions in a kebab, using Radix's
                                        DropdownMenu for the same reason the
                                        popup's does: this table sits inside
                                        tf-table-shell (overflow: auto), where
                                        an absolutely positioned menu would be
                                        clipped by the scroll container. Radix
                                        portals it out.

                                        Both items act on a completed attempt,
                                        so a row without one gets no trigger at
                                        all rather than a menu that opens onto
                                        nothing — the popup's rule. */}
                                    <td className="tf-td text-center tf-sticky-col">
                                      {renderInviteRowActions(inv)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <MobileRecordList
                          className="p-3"
                          empty={
                            <div className={`${TABLE_EMPTY_PANEL_CLASS} text-sm text-gray-500 dark:text-slate-500`}>
                              No invitations match the current filters.
                            </div>
                          }
                        >
                          {total === 0 ? [] : pageItems.map((inv: any) => (
                            <MobileRecordCard
                              key={inv.id}
                              selected={showInviteSelection && selectedInviteIds.has(inv.id)}
                              select={showInviteSelection ? (
                                <IconButton bare label={`Select ${inv.candidate_name || inv.candidate_email || 'candidate'}`} tooltip={inviteJobLock(inv) ?? undefined}
                                  onClick={() => { if (!inviteJobLock(inv)) toggleSelectInvite(inv.id); }}
                                  disabled={!!inviteJobLock(inv)}
                                  className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {selectedInviteIds.has(inv.id) ? (
                                    <CheckSquare className="w-4 h-4 text-gray-800 dark:text-slate-200" />
                                  ) : (
                                    <Square className="w-4 h-4 text-gray-500" />
                                  )}
                                </IconButton>
                              ) : undefined}
                              idBadge={
                                <>
                                  <span className="inline-block text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 px-2 py-1 rounded ring-1 ring-brand-blue/20">
                                    {inv.candidate_display_id || '-'}
                                  </span>
                                  {inv._jd_short_id && <JobIdBadge>{inv._jd_short_id}</JobIdBadge>}
                                </>
                              }
                              badges={renderInviteBadgeForStatus(statusOf(inv), inv)}
                              title={
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className="truncate" title={capitalizedCase(inv.candidate_name)}>{capitalizedCase(inv.candidate_name) || '-'}</span>
                                  <AttemptTag reshareCount={inv.reshare_count} />
                                </span>
                              }
                              actions={renderInviteRowActions(inv)}
                              meta={[
                                { icon: <Mail className="w-3.5 h-3.5" />, label: inv.candidate_email },
                                { icon: <Briefcase className="w-3.5 h-3.5" />, label: inv._jd_title || '—' },
                                { label: <InviteSourceValue inv={assessmentInviteSource(inv)} iconClassName="w-3.5 h-3.5" /> },
                              ]}
                              fields={[
                                { label: 'Job Version', value: inv._jd_version ? <VersionPill kind="job" version={inv._jd_version} /> : '—' },
                                { label: 'Assessment Version', value: inv._assessment_version ? <VersionPill kind="assessment" version={inv._assessment_version} /> : '—' },
                              ]}
                              footer={
                                <>
                                  {renderInviteScoreChip(inv, 'technical')}
                                  {renderInviteScoreChip(inv, 'coding')}
                                </>
                              }
                            >
                              <div className="mt-3 tf-meta space-y-1">
                                {timelineEvents(inv).length === 0 ? (
                                  <div className="flex items-center gap-2">
                                    <Clock className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                    <span>Created: {formatIST(inv.created_at)}</span>
                                  </div>
                                ) : (
                                  timelineEvents(inv).map(({ label, at, Icon, tone }, i) => (
                                    <div key={`${label}-${i}`} className="flex items-center gap-2">
                                      <Icon className={`w-3 h-3 flex-shrink-0 ${tone}`} />
                                      <span className={tone}>{label}: {formatIST(at)}</span>
                                    </div>
                                  ))
                                )}
                                {hasMoreTimelineHistory(inv) && (
                                  <ViewFullHistoryLink onClick={() => setHistoryInviteTarget(inv)} />
                                )}
                              </div>
                            </MobileRecordCard>
                          ))}
                        </MobileRecordList>
                        </>
                        )}
                      </div>

                      {/* Total Jobs' pagination, as that tab renders it. */}
                      <ListPagination
                        currentPage={safePage}
                        itemsPerPage={inviteStatusPageSize}
                        totalItems={total}
                        onPageChange={setInviteStatusPage}
                        onItemsPerPageChange={(size) => { setInviteStatusPageSize(size); setInviteStatusPage(1); }}
                        itemLabel="invitations"
                      />

                      {/* Export format dialog — the Resume Scoring page's
                          export modal: the FileDown header stating what will
                          be written, the two format cards (CSV / Excel .xls)
                          as radio options, the list of columns included, and
                          Cancel / Export in the footer. Rendered here rather
                          than beside the page's other modals because the rows
                          it exports are derived in this scope.

                          `selectedInviteRows` is the same intersection the
                          button counts, so what the dialog says and what the
                          file holds cannot disagree. */}
                      {showInviteExportModal && (
                        <ExportColumnsModal<'csv' | 'xls'>
                          title="Export Invitations"
                          recordCount={selectedInviteRows.length}
                          formats={[
                            { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
                            { key: 'xls', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
                          ]}
                          format={inviteExportFormat}
                          onFormatChange={setInviteExportFormat}
                          columns={INVITE_EXPORT_COLUMNS.map((col) => ({ id: col.label, label: col.label }))}
                          initialColumnIds={INVITE_EXPORT_COLUMNS.map((col) => col.label)}
                          onExport={(ids) => {
                            if (!canExportAssessments) return;
                            const cols = INVITE_EXPORT_COLUMNS.filter((col) => ids.includes(col.label));
                            void exportInvites(selectedInviteRows, cols);
                          }}
                          onClose={() => setShowInviteExportModal(false)}
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })() : activeTab === 'settings' ? (
              <div className="space-y-4 sm:space-y-6">
                <div role="tablist" aria-label="Settings sections" data-sliding-tabs className="relative flex gap-2 sm:gap-4 border-b border-gray-200 dark:border-slate-700 overflow-x-auto scrollbar-hide">
                  {/* Proctoring & Security — staging-only testing menu; hidden in production. */}
                  {!IS_PRODUCTION_ENV && (
                  <button
                    onClick={() => setSettingsSubTab('proctoring')}
                    role="tab"
                    aria-selected={settingsSubTab === 'proctoring'}
                    className={`tf-tab-line shrink-0 ${
                      settingsSubTab === 'proctoring'
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">Proctoring & Security</span>
                    <span className="sm:hidden">Proctoring</span>
                  </button>
                  )}
                  <button
                    onClick={() => setSettingsSubTab('topics')}
                    role="tab"
                    aria-selected={settingsSubTab === 'topics'}
                    className={`tf-tab-line shrink-0 ${
                      settingsSubTab === 'topics'
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    Topics
                  </button>
                  {/* Activity Logs — moved back in here from its own page tab. */}
                  <button
                    onClick={() => setSettingsSubTab('activity')}
                    role="tab"
                    aria-selected={settingsSubTab === 'activity'}
                    className={`tf-tab-line shrink-0 ${
                      settingsSubTab === 'activity'
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    <History className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">Activity Logs</span>
                    <span className="sm:hidden">Activity</span>
                  </button>
                  {isTenantAdmin && (
                  <button
                    onClick={() => setSettingsSubTab('consent')}
                    role="tab"
                    aria-selected={settingsSubTab === 'consent'}
                    className={`tf-tab-line shrink-0 ${
                      settingsSubTab === 'consent'
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    <FileCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">Consent Logs</span>
                    <span className="sm:hidden">Consent</span>
                  </button>
                  )}
                  <SlidingTabIndicator activeKey={settingsSubTab} activeSelector=".tf-tab-line-active" className="max-md:hidden" />
                </div>

                {/* Content: Activity / Consent Logs for admins; otherwise
                    Topics is shown normally and the Proctoring & Security
                    content is gated to non-production (staging-only testing menu). */}
                {settingsSubTab === 'activity' ? (
                  <AssessmentAuditTrail
                    toolbarSlot={toolbarSlotNode}
                    moduleEmpty={assessmentModuleEmpty}
                    displayMode={listDisplayMode}
                    onDisplayModeChange={setListDisplayMode}
                  />
                ) : settingsSubTab === 'consent' && isTenantAdmin ? (
                  <ConsentLogs defaultFeature="ASSESSMENT" moduleEmpty={assessmentModuleEmpty} />
                ) : settingsSubTab === 'topics' || IS_PRODUCTION_ENV ? (
                  <div className="space-y-4 sm:space-y-6">
                    <div>
                      <h2 className="tf-section-title flex items-center gap-1.5 sm:gap-2">
                        <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5" />
                        Assessment Topics Settings
                      </h2>
                      <p className="tf-body-secondary mt-0.5 sm:mt-1">
                        Enable or disable topics for all assessments. Disabled topics will not appear in the section distribution.
                      </p>
                    </div>

                    {isLoadingTopics ? (
                      <>
                        <div className="tf-panel p-3 sm:p-4">
                          <div className="flex items-center gap-2 sm:gap-3">
                            <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg" />
                            <div className="space-y-2">
                              <Skeleton className="h-4 w-32" />
                              <Skeleton className="h-3 w-40" />
                            </div>
                          </div>
                        </div>
                        {Array.from({ length: 3 }).map((_, i) => (
                          <div key={i} className="tf-card-soft p-3 sm:p-5">
                            <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                <Skeleton className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl flex-shrink-0" />
                                <div className="flex items-center gap-2">
                                  <Skeleton className="h-4 w-20" />
                                  <Skeleton className="h-5 w-10 rounded" />
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <Skeleton className="h-3.5 w-8" />
                                <Skeleton className="w-9 sm:w-14 h-5 sm:h-7 rounded-full" />
                              </div>
                            </div>
                            <Skeleton className="h-4 w-2/3 ml-9 sm:ml-[52px]" />
                          </div>
                        ))}
                      </>
                    ) : (
                      <>
                        {topicsError && (
                          <div className="flex items-center gap-2 p-3 bg-destructive-subtle border border-destructive-line rounded-lg">
                            <AlertTriangle className="w-4 h-4 text-destructive" />
                            <p className="text-sm text-destructive">{topicsError}</p>
                          </div>
                        )}

                        {/* Topic Availability Header — solid `bg-brand-blue`,
                            not the blue→cyan gradient it started as.

                            One brand colour, matching the `bg-brand-blue` the
                            On badges and toggles directly below it already use,
                            so the header and the controls it introduces read as
                            one surface rather than two colour ideas.

                            It also fixes a dark-mode bug, which is the same
                            reason the Invitation Status completion meter gave up
                            its gradient: globals.css retunes `.dark
                            .bg-brand-blue` (to #2563eb) and the whole
                            `.dark .text-brand-*` family, but nothing retunes the
                            `from-`/`to-` gradient utilities — so this bar stayed
                            at the deep light-mode blue→cyan on a dark page while
                            everything around it lifted. Nothing else here
                            changes: the white text, the `bg-white/20` icon chip
                            and the `ring-white/10` all still sit on brand blue. */}
                        <div className="bg-brand-blue rounded-xl p-3 sm:p-4 shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-white/20 flex items-center justify-center flex-shrink-0">
                                <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                              </div>
                              <div>
                                <h3 className="text-sm font-medium text-white">Topic Availability</h3>
                                <p className="text-xs text-white/80">
                                  Control which topics are available
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="tf-card-soft p-3 sm:p-5">
                          <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
                                <Users className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-brand-blue" />
                              </div>
                              <div className="flex flex-wrap items-center gap-1 sm:gap-2 min-w-0">
                                <h4 className="tf-row-name">HR</h4>
                                <span className="hidden sm:inline px-2 py-0.5 rounded text-xs font-medium bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20">
                                  {topicSettings.hr_scoring_type === 'informational' ? 'Informational Only' : 'Scored (0-10)'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className="tf-caption">
                                {topicSettings.hr_enabled ? 'ON' : 'OFF'}
                              </span>
                              <button
                                onClick={() => {
                                  if (!canUpdateAssessment) return;
                                  updateTopicSettings({ hr_enabled: !topicSettings.hr_enabled });
                                }}
                                disabled={savingTopicsKeys.has('hr_enabled')}
                                aria-disabled={savingTopicsKeys.has('hr_enabled') || !canUpdateAssessment}
                                title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : ''}
                                className={`relative w-9 sm:w-14 h-5 sm:h-7 rounded-full transition-colors ${
                                  topicSettings.hr_enabled
                                    ? 'bg-brand-blue shadow-sm shadow-brand-blue/25'
                                    : 'bg-gray-300'
                                } ${(savingTopicsKeys.has('hr_enabled') || !canUpdateAssessment) ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <div className={`absolute top-0.5 sm:top-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md transition-transform ${
                                  topicSettings.hr_enabled
                                    ? 'translate-x-4 sm:translate-x-8'
                                    : 'translate-x-0.5 sm:translate-x-1'
                                }`} />
                              </button>
                            </div>
                          </div>
                          <p className="tf-body-secondary pl-9 sm:pl-[52px]">
                            Behavioral questions, cultural fit, and soft skills evaluation.
                          </p>
                        </div>

                        <div className="tf-card-soft p-3 sm:p-5">
                          <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl bg-brand-cyan/10 ring-1 ring-brand-cyan/15 flex items-center justify-center flex-shrink-0">
                                <Brain className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-brand-cyan" />
                              </div>
                              <div className="flex flex-wrap items-center gap-1 sm:gap-2 min-w-0">
                                <h4 className="tf-row-name">Technical</h4>
                                <span className="hidden sm:inline px-2 py-0.5 rounded text-xs font-medium bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20">
                                  {topicSettings.technical_scoring_type === 'informational' ? 'Informational Only' : 'Scored (0-10)'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className="tf-caption">
                                {topicSettings.technical_enabled ? 'ON' : 'OFF'}
                              </span>
                              <button
                                onClick={() => {
                                  if (!canUpdateAssessment) return;
                                  updateTopicSettings({ technical_enabled: !topicSettings.technical_enabled });
                                }}
                                disabled={savingTopicsKeys.has('technical_enabled')}
                                aria-disabled={savingTopicsKeys.has('technical_enabled') || !canUpdateAssessment}
                                title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : ''}
                                className={`relative w-9 sm:w-14 h-5 sm:h-7 rounded-full transition-colors ${
                                  topicSettings.technical_enabled
                                    ? 'bg-brand-blue shadow-sm shadow-brand-blue/25'
                                    : 'bg-gray-300'
                                } ${(savingTopicsKeys.has('technical_enabled') || !canUpdateAssessment) ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <div className={`absolute top-0.5 sm:top-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md transition-transform ${
                                  topicSettings.technical_enabled
                                    ? 'translate-x-4 sm:translate-x-8'
                                    : 'translate-x-0.5 sm:translate-x-1'
                                }`} />
                              </button>
                            </div>
                          </div>
                          <p className="tf-body-secondary pl-9 sm:pl-[52px]">
                            Domain knowledge, tools, regulations, and workflows.
                          </p>
                        </div>

                        <div className="tf-card-soft p-3 sm:p-5">
                          <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/15 flex items-center justify-center flex-shrink-0">
                                <Code className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-brand-orange" />
                              </div>
                              <div className="flex flex-wrap items-center gap-1 sm:gap-2 min-w-0">
                                <h4 className="tf-row-name">Coding</h4>
                                <span className="hidden sm:inline px-2 py-0.5 rounded text-xs font-medium bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20">
                                  {topicSettings.coding_scoring_type === 'informational' ? 'Informational Only' : 'Scored (0-10)'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className="tf-caption">
                                {topicSettings.coding_enabled ? 'ON' : 'OFF'}
                              </span>
                              <button
                                onClick={() => {
                                  if (!canUpdateAssessment) return;
                                  updateTopicSettings({ coding_enabled: !topicSettings.coding_enabled });
                                }}
                                disabled={savingTopicsKeys.has('coding_enabled')}
                                aria-disabled={savingTopicsKeys.has('coding_enabled') || !canUpdateAssessment}
                                title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : ''}
                                className={`relative w-9 sm:w-14 h-5 sm:h-7 rounded-full transition-colors ${
                                  topicSettings.coding_enabled
                                    ? 'bg-brand-blue shadow-sm shadow-brand-blue/25'
                                    : 'bg-gray-300'
                                } ${(savingTopicsKeys.has('coding_enabled') || !canUpdateAssessment) ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <div className={`absolute top-0.5 sm:top-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md transition-transform ${
                                  topicSettings.coding_enabled
                                    ? 'translate-x-4 sm:translate-x-8'
                                    : 'translate-x-0.5 sm:translate-x-1'
                                }`} />
                              </button>
                            </div>
                          </div>
                          <p className="tf-body-secondary pl-9 sm:pl-[52px]">
                            Algorithms, data structures, frameworks, and patterns.
                          </p>
                        </div>

                        {/* Important Notice */}
                        <div className="flex items-start gap-2 p-3 sm:p-4 bg-warning-subtle rounded-lg border border-warning-line">
                          <Info className="w-4 h-4 sm:w-5 sm:h-5 text-warning flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm text-warning-strong">
                              <span className="font-medium">Important:</span> Disabled topics won't appear in section distribution when creating assessments. Existing assessments remain unchanged.
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4 sm:space-y-6">
                {isLoadingProctoring ? (
                  <>
                    <div className="tf-panel p-3 sm:p-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg" />
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-36" />
                          <Skeleton className="h-3 w-40" />
                        </div>
                      </div>
                    </div>
                    <div className="tf-card-soft p-3 sm:p-5">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex-shrink-0" />
                            <div className="flex items-center gap-2">
                              <Skeleton className="h-4 w-32" />
                              <Skeleton className="h-5 w-16 rounded" />
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <Skeleton className="h-3.5 w-8" />
                            <Skeleton className="w-10 sm:w-14 h-5 sm:h-7 rounded-full" />
                          </div>
                        </div>
                        <Skeleton className="h-4 w-3/4" />
                      </div>
                    </div>
                    {/* Security Features grid */}
                    <div className="tf-card-soft p-3 sm:p-6">
                      <Skeleton className="h-4 w-32 mb-3 sm:mb-4" />
                      <div className="tf-grid-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 p-3 rounded-lg border border-gray-100 dark:border-slate-700/60">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Skeleton className="w-8 h-8 rounded-lg flex-shrink-0" />
                              <div className="space-y-1.5 min-w-0">
                                <Skeleton className="h-3.5 w-28" />
                                <Skeleton className="h-3 w-40" />
                              </div>
                            </div>
                            <Skeleton className="w-10 h-5 rounded-full flex-shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : proctoringError && !proctoringSettings ? (
                  <div className="flex flex-col items-center justify-center py-8 sm:py-12">
                    <AlertTriangle className="w-10 h-10 sm:w-12 sm:h-12 text-destructive mb-3 sm:mb-4" />
                    <p className="text-sm text-destructive mb-3 sm:mb-4 text-center">{proctoringError}</p>
                    <Button variant="primary" size="md" onClick={loadProctoringData} icon={<RefreshCw className="w-4 h-4" />}>
                      Retry
                    </Button>
                  </div>
                ) : proctoringSettings && (
                  <>
                    <div className="bg-brand-blue rounded-xl p-3 sm:p-4 shadow-sm shadow-brand-blue/25 ring-1 ring-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-white/20 flex items-center justify-center flex-shrink-0">
                            <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                          </div>
                          <div>
                            <h3 className="text-sm font-medium text-white">Proctoring Settings</h3>
                            <p className="text-xs text-white/80">
                              Configure security features
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                          {flaggedCount > 0 && (
                            <span className="tf-badge sm:px-3 sm:py-1 bg-destructive text-white">
                              {flaggedCount} Flagged
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {proctoringError && (
                      <div className="flex items-center gap-2 p-3 bg-destructive-subtle border border-destructive-line rounded-lg">
                        <AlertTriangle className="w-4 h-4 text-destructive" />
                        <p className="text-sm text-destructive">{proctoringError}</p>
                      </div>
                    )}

                    <div className="tf-card-soft p-3 sm:p-5">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
                              <Video className="w-4 h-4 sm:w-5 sm:h-5 text-brand-blue" />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                              <h4 className="tf-row-name">Proctoring Mode</h4>
                              <span className={`px-1.5 sm:px-2 py-0.5 rounded text-xs font-medium ${
                                proctoringSettings.proctoring_enabled
                                  ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                                  : 'bg-slate-200 text-gray-600'
                              }`}>
                                {proctoringSettings.proctoring_enabled ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="tf-caption">
                              {proctoringSettings.proctoring_enabled ? 'ON' : 'OFF'}
                            </span>
                            <button
                              onClick={() => updateProctoringSettings({ proctoring_enabled: !proctoringSettings.proctoring_enabled })}
                              disabled={savingProctoringKeys.has('proctoring_enabled') || !canUpdateAssessment}
                              title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : undefined}
                              className={`relative w-10 sm:w-14 h-5 sm:h-7 rounded-full transition-colors ${
                                proctoringSettings.proctoring_enabled
                                  ? 'bg-brand-blue shadow-sm shadow-brand-blue/25'
                                  : 'bg-gray-300'
                              } ${savingProctoringKeys.has('proctoring_enabled') ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <div className={`absolute top-0.5 sm:top-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md transition-transform ${
                                proctoringSettings.proctoring_enabled
                                  ? 'translate-x-5 sm:translate-x-8'
                                  : 'translate-x-0.5 sm:translate-x-1'
                              }`} />
                            </button>
                          </div>
                        </div>
                        <p className="tf-body-secondary">
                          {proctoringSettings.proctoring_enabled
                            ? 'Advanced monitoring is active for test integrity.'
                            : 'Standard mode — no advanced monitoring. Enable for high-stakes assessments.'
                          }
                        </p>
                        {proctoringSettings.proctoring_enabled && (
                          <div className="flex items-start gap-1.5 sm:gap-2 p-2 sm:p-3 bg-brand-blue/5 rounded-lg ring-1 ring-brand-blue/15">
                            <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-blue flex-shrink-0 mt-0.5" />
                            <p className="tf-meta">
                              <span className="font-medium">Privacy:</span> Candidates are informed before starting. Recordings can be viewed until your plan&apos;s recording availability period ends, then they are deleted.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Individual Security Features */}
                    <div className="tf-card-soft p-3 sm:p-6">
                      <h3 className="tf-row-name mb-3 sm:mb-4">Security Features</h3>
                      <div className="tf-grid-2">
                        {[
                          { key: 'webcam_monitoring', name: 'Webcam Monitoring', description: 'Record and analyze candidate video during assessment', icon: Video },
                          { key: 'screen_recording', name: 'Screen Recording', description: 'Capture screen activity throughout the test', icon: Monitor },
                          { key: 'screenshot_blocking', name: 'Screenshot Block', description: 'Detect screenshot and screen recording attempts. When enabled, apply best-effort blocking in browser.', icon: Monitor },
                          { key: 'tab_switch_detection', name: 'Tab Switch Detection', description: 'Detect when candidates switch browser tabs', icon: Eye },
                          { key: 'ai_cheating_prevention', name: 'AI Cheating Prevention', description: 'AI-powered detection of suspicious behavior', icon: Brain },
                          { key: 'copy_paste_blocking', name: 'Copy-Paste Blocking', description: 'Prevent copying questions or pasting answers', icon: Clipboard },
                          { key: 'browser_lockdown', name: 'Browser Lockdown', description: 'Restrict access to other applications', icon: Lock },
                        ].map((feature) => {
                          const IconComponent = feature.icon;
                          const isEnabled = proctoringSettings[feature.key as keyof ProctoringSettings] as boolean;
                          return (
                            <div key={feature.key} className="flex items-center justify-between gap-2 p-2.5 sm:p-4 bg-gray-50 dark:bg-slate-800/50 rounded-lg">
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-white dark:bg-slate-900 flex items-center justify-center flex-shrink-0 border border-gray-200 dark:border-slate-700">
                                  <IconComponent className="w-3 h-3 sm:w-4 sm:h-4 text-gray-600 dark:text-slate-400" />
                                </div>
                                <div className="min-w-0">
                                  <div className="tf-row-name leading-tight">{feature.name}</div>
                                  <div className="tf-meta line-clamp-1 sm:line-clamp-2 hidden sm:block">{feature.description}</div>
                                </div>
                              </div>
                              <button
                                onClick={() => updateProctoringSettings({ [feature.key]: !isEnabled })}
                                disabled={savingProctoringKeys.has(feature.key) || !proctoringSettings.proctoring_enabled || !canUpdateAssessment}
                                title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : undefined}
                                className={`relative w-9 sm:w-11 h-5 sm:h-6 rounded-full transition-colors flex-shrink-0 ${
                                  isEnabled && proctoringSettings.proctoring_enabled
                                    ? 'bg-brand-blue shadow-sm shadow-brand-blue/25'
                                    : 'bg-gray-300'
                                } ${savingProctoringKeys.has(feature.key) || !proctoringSettings.proctoring_enabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <div className={`absolute top-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md transition-transform ${
                                  isEnabled && proctoringSettings.proctoring_enabled ? 'translate-x-4 sm:translate-x-5' : 'translate-x-0.5'
                                }`} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="tf-card-soft p-4 sm:p-6">
                      <h3 className="tf-row-name mb-4 tracking-tight">Masking</h3>
                      <div className="flex items-start justify-between gap-3 p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex items-center justify-center flex-shrink-0">
                            <Mail className="w-4 h-4 text-brand-blue" />
                          </div>
                          <div className="min-w-0">
                            <div className="tf-row-name">Email Masking in PDF</div>
                            <div className="tf-meta [overflow-wrap:anywhere]">
                              When enabled, candidate emails are masked (e.g. j******e@example.com) in downloaded Assessment PDFs.
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <button
                            onClick={() => updateProctoringSettings({ email_masking_enabled: !proctoringSettings.email_masking_enabled })}
                            disabled={savingProctoringKeys.has('email_masking_enabled') || !canUpdateAssessment}
                            title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : undefined}
                            className={`relative w-14 h-7 rounded-full transition-colors ${
                              proctoringSettings.email_masking_enabled ? 'bg-brand-blue shadow-sm shadow-brand-blue/25' : 'bg-gray-300'
                            } ${savingProctoringKeys.has('email_masking_enabled') ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            <div className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-md transition-transform ${
                              proctoringSettings.email_masking_enabled ? 'translate-x-7' : 'translate-x-0.5'
                            }`} />
                          </button>
                          <span className="tf-caption">
                            {proctoringSettings.email_masking_enabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="tf-card-soft p-4 sm:p-6">
                      <h3 className="tf-row-name mb-4 tracking-tight">Threshold Settings</h3>
                      <div className="tf-grid-3">
                        <div>
                          <label className="block tf-meta mb-1.5">Max Tab Switches Before Warning</label>
                          <input
                            type="number"
                            value={proctoringSettings.max_tab_switches}
                            onChange={(e) => updateProctoringSettings({ max_tab_switches: parseInt(e.target.value) || 3 })}
                            disabled={savingProctoringKeys.has('max_tab_switches') || !proctoringSettings.proctoring_enabled || !canUpdateAssessment}
                            title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : undefined}
                            className="tf-input disabled:bg-slate-100 dark:disabled:bg-gray-800"
                            min="1"
                            max="10"
                          />
                        </div>
                        <div>
                          <label className="block tf-meta mb-1.5">Max Violations Before Flag</label>
                          <input
                            type="number"
                            value={proctoringSettings.max_violations_before_flag}
                            onChange={(e) => updateProctoringSettings({ max_violations_before_flag: parseInt(e.target.value) || 5 })}
                            disabled={savingProctoringKeys.has('max_violations_before_flag') || !proctoringSettings.proctoring_enabled || !canUpdateAssessment}
                            title={!canUpdateAssessment ? 'You do not have permission to edit assessment settings' : undefined}
                            className="tf-input disabled:bg-slate-100 dark:disabled:bg-gray-800"
                            min="1"
                            max="20"
                          />
                        </div>
                        <div>
                          <label className="block tf-meta mb-1.5">Recording availability</label>
                          {/* Plan-based (Candidate Data Retention); not editable per assessment. */}
                          <div className="w-full min-w-0 px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg tf-body bg-slate-100 dark:bg-slate-800">
                            As per your plan&apos;s recording availability period
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="tf-card-soft p-3 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
                        <h3 className="tf-row-name">Recent Proctoring Events</h3>
                        <span className="tf-meta">{proctoringEventsTotal} total</span>
                      </div>
                      {isLoadingProctoringEvents ? (
                        <div className="space-y-2 sm:space-y-3">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <div key={i} className="flex items-center justify-between gap-2 p-2.5 sm:p-3 bg-gray-50 dark:bg-slate-800/50 rounded-lg">
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                <Skeleton className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex-shrink-0" />
                                <div className="space-y-1.5 min-w-0">
                                  <Skeleton className="h-3.5 w-32" />
                                  <Skeleton className="h-3 w-40" />
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                                <Skeleton className="h-5 w-14 rounded" />
                                <Skeleton className="w-4 h-4 rounded-full" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : proctoringEvents.length === 0 ? (
                        <div className="text-center py-8">
                          <Shield className="w-12 h-12 text-brand-blue/40 mx-auto mb-3" />
                          <p className="tf-body-muted">No proctoring events recorded yet</p>
                          <p className="tf-hint mt-1">Events will appear here when candidates take proctored assessments</p>
                        </div>
                      ) : (
                        <div className="space-y-2 sm:space-y-3">
                          {proctoringEvents.slice(0, 5).map((event) => (
                            <div key={event.id} className="flex items-center justify-between gap-2 p-2.5 sm:p-3 bg-gray-50 dark:bg-slate-800/50 rounded-lg">
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                  event.severity === 'high' ? 'bg-destructive-subtle' :
                                  event.severity === 'medium' ? 'bg-warning-subtle' : 'bg-gray-100'
                                }`}>
                                  <AlertTriangle className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                                    event.severity === 'high' ? 'text-destructive' :
                                    event.severity === 'medium' ? 'text-warning' : 'text-gray-500'
                                  }`} />
                                </div>
                                <div className="min-w-0">
                                  <div className="tf-row-name capitalize truncate">
                                    {event.event_type.replace(/_/g, ' ')}
                                  </div>
                                  <div className="tf-meta truncate">
                                    {capitalizedCase(event.candidate_name) || 'Unknown'} • {event.assessment_title || 'Assessment'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                                <span className={`px-1.5 sm:px-2 py-0.5 rounded text-xs font-medium ${
                                  event.severity === 'high' ? 'bg-destructive-subtle text-destructive' :
                                  event.severity === 'medium' ? 'bg-warning-subtle text-warning' : 'bg-gray-100 text-gray-600'
                                }`}>
                                  {capitalizedCase(event.severity)}
                                </span>
                                {event.reviewed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-success" />
                                ) : (
                                  <span className="w-2 h-2 bg-orange-400 rounded-full" />
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
                  </div>
                )}
              </div>
            ) : (isLoading || (serverTotalJobs && totalJobsWaiting)) && listDisplayMode === 'grid' ? (
              <CardGridSkeleton count={6} />
            ) : isLoading || (serverTotalJobs && totalJobsWaiting) ? (
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="tf-card-soft relative p-3 sm:p-4">
                    <div className="flex flex-col gap-3 @5xl/job-row:flex-row @5xl/job-row:items-center @5xl/job-row:gap-4 lg:flex-row lg:items-center lg:gap-4">
                      <div className="flex items-center gap-2.5 min-w-0 lg:w-[360px] lg:flex-shrink-0">
                        <Skeleton className="h-9 w-9 rounded-lg flex-shrink-0" />
                        <Skeleton className="h-6 w-16 rounded-md flex-shrink-0" />
                        <Skeleton className="h-4 w-40" />
                      </div>
                      <Skeleton className="h-6 w-20 rounded-full flex-shrink-0" />
                      <div className="tf-grid-stats lg:flex-1">
                        {Array.from({ length: 4 }).map((_, m) => (
                          <div key={m} className="min-w-0 space-y-1.5 sm:px-3">
                            <div className="flex items-center gap-1.5">
                              <Skeleton className="w-4 h-4 rounded flex-shrink-0" />
                              <Skeleton className="h-4 w-8" />
                            </div>
                            <Skeleton className="h-3 w-16" />
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0 self-start lg:self-auto lg:ml-auto">
                        <Skeleton className="h-8 w-28 rounded-lg" />
                        <Skeleton className="h-8 w-20 rounded-lg" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (serverTotalJobs ? totalJobsPaged.error && totalJobsPaged.items.length === 0 : assessmentsLoadError && filteredAssessments.length === 0) ? (
              <LoadErrorState
                what="assessments"
                error={serverTotalJobs ? totalJobsPaged.error : assessmentsLoadError}
                onRetry={serverTotalJobs ? totalJobsPaged.refresh : () => { void loadAssessmentsPage(assessmentCurrentPage, 'reload'); }}
                retrying={serverTotalJobs && totalJobsPaged.refreshing}
              />
            ) : (serverTotalJobs ? totalJobsPaged.total === 0 : filteredAssessments.length === 0) ? (() => {
              /* One shared ListEmptyState for both zeros this list can reach.
                 It picks the flavour itself from `isNarrowed`: a search or
                 filter that matched nothing gets "No assessments match …" plus
                 a Reset, and a tab with no records of its own gets that tab's
                 wording from `assessmentEmptyCopy`.

                 This replaces three hand-rolled blocks — a "no match" state, a
                 "no assessments yet" state and the Archived one — whose icon
                 sizes, heading weights and copy had each been written
                 separately. */
              const copy = assessmentEmptyCopy();
              return (
                <>
                <ListEmptyState
                  /* Always FileText now. The Archive glyph was for the
                     Archived tab, which no longer reaches this list — it draws
                     `AllAssessmentsTable`, with that table's own empty state,
                     the same as Draft. TypeScript says as much: `activeTab` is
                     narrowed to 'jobs' here, so the other branch could not be
                     taken. */
                  icon={FileText}
                  isNarrowed={assessmentListNarrowed}
                  query={assessmentSearchQuery}
                  entityLabel="job"
                  emptyTitle={copy.title}
                  emptyDescription={copy.description}
                  onReset={clearAssessmentFilters}
                  illustration={<FolderIconIllustration icon={ClipboardList} />}
                  narrowedIllustration={<FolderIconIllustration icon={FileSearch} />}
                  action={copy.canCreate ? (
                    /* The page's own Create action, permission handling and
                       all, in the shared empty-state button class. */
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => {
                        if (!canCreateAssessment) return;
                        handleOpenCreation();
                      }}
                      disabled={asUnitsExhausted}
                      aria-disabled={!canCreateAssessment || asUnitsExhausted}
                      className={`${(!canCreateAssessment ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                      title={!canCreateAssessment ? 'You do not have permission to create assessments' : (asUnitsExhausted ? noUnitsReason('Assessment') : '')}
                      icon={<Plus className="w-4 h-4" />}
                    >
                      Create AI Assessment
                    </Button>
                  ) : undefined}
                />
                  {/* Zero matches: no "create" prompt, a way back instead. */}
                  {assessmentListNarrowed && (
                    <div className="-mt-4 mb-6 flex justify-center">
                      <Button variant="secondary" size="sm" onClick={clearAssessmentFilters} icon={<X className="w-4 h-4" />}>
                        Clear filters
                      </Button>
                    </div>
                  )}
                </>
              );
            })()
            : (
              /* List: one full-width card per job. Card: the same cards in a
                 grid — each reflows by its own width (@container/job-row). */
              <div className={listDisplayMode === 'grid' ? 'tf-grid-3 grid-flow-row-dense' : 'space-y-3'}>
                {/* Renders nothing — it counts each visible job's completed
                    candidates from their own records and hands the numbers
                    back, so the rows' Completed metric reads the whole JD
                    hierarchy rather than the assessment rows' own counters.
                    Mounted here because this list is where that metric is
                    drawn; `key` remounts it when the page wants a recount. */}
                <JobCompletedCandidateCounts
                  key={completedCandidatesGeneration}
                  ids={jobCompletedCountsToFetch}
                  onCounted={setCompletedCandidatesByAssessment}
                  onUncounted={setUncountedCompletedIds}
                />
                {visibleAssessments.map((assessment) => renderJobListRow(assessment))}
              </div>
            )}

            {assessmentPaginationVisible && (
              <ListPagination
                currentPage={assessmentCurrentPage}
                itemsPerPage={assessmentItemsPerPage}
                totalItems={assessmentResultCount}
                onPageChange={setAssessmentCurrentPage}
                onItemsPerPageChange={setAssessmentItemsPerPage}
                itemLabel="jobs"
              />
            )}
          </div>
        </div>
        </ListToolbarSlotProvider>
        )}

      </div>
      </div>

      {/* The Send Invite picker's preview — read-only Configure Assessment.
          Renders nothing while no row is being previewed. */}
      <AssessmentConfigureModal
        isOpen={!!configurePreviewAssessment}
        onClose={() => setConfigurePreviewAssessment(null)}
        assessment={configurePreviewAssessment}
        readOnly
      />

      {showPreviewModal && selectedAssessmentForPreview && (
        <AssessmentPreviewModal
          isOpen={showPreviewModal}
          onClose={() => {
            setShowPreviewModal(false);
            setSelectedAssessmentForPreview(null);
          }}
          assessment={selectedAssessmentForPreview}
        />
      )}
      
      {/* Job Version History popup - the Job Details page's own, unwrapped, so
          the job read from this list is the one that page shows. Opened by the
          Job List row's eye (on the version list) and by each Job Versions
          row's eye (on that version). */}
      {jobDetailsPopup && (
        <JDVersionHistoryModal
          isOpen
          onClose={() => setJobDetailsPopup(null)}
          jdId={jobDetailsPopup.jdId}
          jdTitle={jobDetailsPopup.jdTitle}
          initialVersionNumber={jobDetailsPopup.versionNumber ?? undefined}
        />
      )}

      {showEditModal && selectedAssessmentForEdit && (
        <AssessmentEditModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setSelectedAssessmentForEdit(null);
          }}
          assessment={selectedAssessmentForEdit}
          onSave={async (updatedAssessment) => {
            await reloadAssessments();
            console.log('Assessment updated:', updatedAssessment);
          }}
        />
      )}

      {/* Track Invites — the shared tracker popup (the one Job Details opens),
          on this assessment, or on every assessment of the job across all its
          job versions. Each assessment carries the job version it belongs to,
          resolved when Track was clicked. */}
      {showTrackInvitesModal && selectedAssessmentForTracking && (() => {
        const target = selectedAssessmentForTracking;
        const canShare = isTenantAdmin || hasPermissionCode('assessments:invite');
        const status = String(target?.status ?? '').toLowerCase();
        const inviteBlockedReason = !canShare ? 'You do not have permission to invite candidates'
          : jobLockReason(target) ? jobLockReason(target)!
          : status === 'draft' ? 'Publish assessment first to share'
          : status === 'archived' ? 'Archived assessments cannot be shared'
          : isAssessmentRevoked(target) ? 'Invites for this assessment have been revoked. Duplicate it to start fresh.'
          : '';
        const scoped = (trackingJob ? trackingJob.assessments : [target]).map((assessment: any) => ({
          ...assessment,
          jd_version: (trackingJob ? jobVersionOfAssessment(assessment, trackingJob.jobVersionByJdId) : assessment._job_version)
            ?? assessment.jd_version ?? 1,
          /* Own job version's live status, so a whole-job tracker locks each
             row by what ITS job version actually is, not the single JD the
             Track button happened to be clicked from — see
             TrackInvitesModal's `_jd_status` stamping. */
          _jd_status: assessment.jd_id ? jobVersionStatusById[assessment.jd_id] : undefined,
        }));
        return (
          <TrackInvitesModal
            isOpen
            onClose={closeTrackInvitesModal}
            restoreView={trackingRestoreView}
            jdId={trackingJob?.jdId ?? target.jd_id}
            jdTitle={trackingJob?.jobTitle ?? (target.jd_title || target.job?.title || stripVersionFromTitle(target.title || ''))}
            jdShortId={trackingJob?.jobId ?? target.jd_short_id}
            /* One job version: name it in the header. A whole job spans
               several, so each row says its own. */
            jobVersion={trackingJob ? undefined : scoped[0]?.jd_version}
            assessments={scoped}
            jdDisabled={!trackingJob && !!jobLockReason(target)}
            onViewResult={(invitation) => openTrackedInviteResult({ ...invitation, _assessment_id: invitation.assessment_id })}
            onChanged={() => refreshInviteSurfaces()}
            onInviteMore={inviteBlockedReason ? undefined : () => {
              // Remember where we came from so closing the invite popup returns here.
              const returnTo = { assessment: target, job: trackingJob };
              const reopen = { assessment: selectedAssessmentForTracking, job: !!trackingJob };
              closeTrackInvitesModal();
              /* Invite More can leave the page (its Add units → Usage &
                 Quotas): coming back by the breadcrumb reopens this popup as
                 it was, like the way back from a result. Closing the popup
                 itself (✕) forgets it. */
              try { sessionStorage.setItem(TRACK_INVITES_REOPEN_KEY, JSON.stringify(reopen)); } catch { /* ignore */ }
              void openAssessmentInvite(target, returnTo);
            }}
            inviteMoreDeniedReason={inviteBlockedReason || undefined}
          />
        );
      })()}

      {progressFor?.jd_id && (
        <InviteProgressDialog
          kind="assessment"
          jdId={progressFor.jd_id}
          versionId={progressFor.id}
          jdCode={progressFor.jd_short_id}
          jdTitle={progressFor.jd_title || progressFor.job?.title || stripVersionFromTitle(progressFor.title || '')}
          versionLabel={`${progressFor.jd_version ? `Job V${progressFor.jd_version} · ` : ''}Assessment V${progressFor.version ?? 1}`}
          onClose={() => setProgressFor(null)}
        />
      )}

      <ResendLinkModal
        isOpen={!!resendTargetInvitation}
        kind="assessment"
        email={resendTargetInvitation?.candidate_email}
        expiry={resendTargetInvitation ? assessmentResendExpiry(resendTargetInvitation) : null}
        onCancel={() => { if (!isResending) setResendTargetInvitation(null); }}
        onConfirm={() => resendTargetInvitation && handleResendInvitation(resendTargetInvitation)}
        isLoading={isResending}
      />

      {/* Revoke / Edit ("Save & Send") / full-history — shared by the Track
          Invites popup and the Invitation Status tab (see
          getInviteAssessmentId / refreshInviteSurfaces above). */}
      <RevokeInvitationDialog
        target={revokeInviteTarget}
        onClose={() => setRevokeInviteTarget(null)}
        getAssessmentId={getInviteAssessmentId}
        onRevoked={() => { setTrackingSelectedIds(new Set()); refreshInviteSurfaces(); }}
      />
      <ReshareInvitationDialog
        target={reshareInviteTarget}
        onClose={() => setReshareInviteTarget(null)}
        getAssessmentId={getInviteAssessmentId}
        onDone={() => { setTrackingSelectedIds(new Set()); return refreshInviteSurfaces(); }}
      />
      {archiveConfirmModal}
      {deleteConfirmModal}

      <EditInvitationModal
        target={editInviteTarget}
        onClose={() => setEditInviteTarget(null)}
        getAssessmentId={getInviteAssessmentId}
        onSaved={refreshInviteSurfaces}
      />
      <InvitationHistoryDialog
        target={historyInviteTarget}
        onClose={() => setHistoryInviteTarget(null)}
        getAssessmentId={getInviteAssessmentId}
      />

      {/* Bulk resend confirmation for the Invitation Status tab — the same
          ConfirmationDialog, wording and warning tone as the popup's below,
          counting its own selection. */}
      <ResendLinkModal
        isOpen={showInviteBulkResendConfirm}
        kind="assessment"
        bulk={{ count: inviteBulkResendCount }}
        targets={inviteSelectionPool.filter((inv: any) => selectedInviteIds.has(inv.id) && isInviteResendable(inv)).map((inv) => ({ jobCode: inv._jd_short_id, jobTitle: inv._jd_title, version: inv._assessment_version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkResending) setShowInviteBulkResendConfirm(false); }}
        onConfirm={handleInviteBulkResend}
        isLoading={isBulkResending}
      />

      <ResendLinkModal
        isOpen={showBulkResendConfirm}
        kind="assessment"
        bulk={{ count: trackingSelectedIds.size }}
        targets={trackingInvitations.filter((inv) => trackingSelectedIds.has(inv.id) && isBulkResendable(inv)).map((inv) => ({ jobCode: selectedAssessmentForTracking?.jd_short_id, jobTitle: selectedAssessmentForTracking?.jd_title, version: inv._assessment_version ?? selectedAssessmentForTracking?.version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkResending) setShowBulkResendConfirm(false); }}
        onConfirm={handleBulkResend}
        isLoading={isBulkResending}
      />

      <RevokeLinkModal
        isOpen={showInviteBulkRevokeConfirm}
        kind="assessment"
        bulk={{ scope: 'selected', count: inviteBulkRevokeCount }}
        targets={inviteSelectionPool.filter((inv: any) => selectedInviteIds.has(inv.id) && isInviteRevocable(inv)).map((inv) => ({ jobCode: inv._jd_short_id, jobTitle: inv._jd_title, version: inv._assessment_version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkRevoking) setShowInviteBulkRevokeConfirm(false); }}
        onConfirm={handleInviteBulkRevoke}
        isLoading={isBulkRevoking}
      />

      {/* Bulk revoke confirmation for the Track Invites popup — selected
          Invited candidates only. */}
      <RevokeLinkModal
        isOpen={showTrackingBulkRevokeConfirm}
        kind="assessment"
        bulk={{ scope: 'selected', count: trackingSelectedIds.size }}
        targets={trackingInvitations.filter((inv) => trackingSelectedIds.has(inv.id) && isBulkRevocable(inv)).map((inv) => ({ jobCode: selectedAssessmentForTracking?.jd_short_id, jobTitle: selectedAssessmentForTracking?.jd_title, version: inv._assessment_version ?? selectedAssessmentForTracking?.version, email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkRevoking) setShowTrackingBulkRevokeConfirm(false); }}
        onConfirm={handleTrackingBulkRevoke}
        isLoading={isBulkRevoking}
      />

      {/* Duplicate confirmation — creates a DRAFT copy as the lineage's next
          version. The recruiter publishes it and invites its candidates
          manually through the normal invite flow; nothing is sent from here.

          Its own dialog rather than the shared `ConfirmationDialog` the other
          confirmations on this page use: this one has to SHOW the move it is
          about to make — the job the version stays on, and the draft version
          that comes out the other side — and a title/description pair cannot
          draw that. Everything it acts on is the same state as before
          (`cloneTargetAssessment`, `isCloning`, `handleConfirmClone`). */}
      {cloneTargetAssessment && (() => {
        /* WHICH version this will mint. `handleOpenCloneModal` force-loads the
           lineage before opening this dialog, so the highest version that
           actually exists is already on hand; the target's own version stands
           in if that fetch failed.

           Archived rows COUNT here, unlike the cap they are excluded from: an
           archived V3 still owns the number 3, so the next version is 4
           whether or not it is archived. */
        const sourceVersion = Number(cloneTargetAssessment.version) || 1;
        const lineageRows = assessmentLineages[cloneTargetAssessment.jd_id ?? ''] ?? [];
        const nextVersion = lineageRows.reduce(
          (highest, row) => Math.max(highest, Number(row.version) || 0),
          sourceVersion,
        ) + 1;
        const jobTitle = cloneTargetAssessment.jd_title
          || cloneTargetAssessment.job?.title
          || stripVersionFromTitle(cloneTargetAssessment.title || '')
          || 'This job';
        const jobVersion = cloneTargetAssessment.jd_version ?? 1;

        const closeIfIdle = () => { if (!isCloning) setCloneTargetAssessment(null); };

        return (
        <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-slate-700 w-full max-w-[95vw] sm:max-w-2xl max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            {/* Header and the two panels scroll together, so the actions stay
                reachable on a short viewport. */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 pt-5 sm:pt-7 pb-5 sm:pb-6">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center flex-shrink-0">
                  <Copy className="w-5 h-5 sm:w-6 sm:h-6 text-brand-blue dark:text-blue-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="tf-section-title sm:text-2xl tracking-tight leading-tight">
                    Create Version {nextVersion}?
                  </h3>
                  <p className="tf-body-muted sm:text-base mt-1 leading-snug">
                    A new draft version of this assessment will be created for the same job.
                    Version {sourceVersion} will remain unchanged, and you can edit Version{' '}
                    {nextVersion} before publishing.
                  </p>
                </div>
              </div>

              {/* FROM — the job the lineage belongs to, which the new version
                  stays on. Unchanged by the duplicate, which is the point of
                  showing it. */}
              <div className="mt-5 sm:mt-6 rounded-xl border border-gray-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 sm:p-4">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-brand-blue/10 flex items-center justify-center flex-shrink-0">
                    <Briefcase className="w-5 h-5 text-brand-blue" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="tf-body-muted">Current Job</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      {cloneTargetAssessment.jd_short_id && (
                        <>
                          {/* The app's one Job ID badge, not a fourth variant
                              of the same identifier — see JobIdBadge. */}
                          <JobIdBadge className="flex-shrink-0">
                            {cloneTargetAssessment.jd_short_id}
                          </JobIdBadge>
                          <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">|</span>
                        </>
                      )}
                      <span className="tf-section-title break-words">
                        {jobTitle}
                      </span>
                      <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">|</span>
                      <span className="tf-section-title">
                        V{jobVersion}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-center py-2 sm:py-2.5" aria-hidden="true">
                <ArrowDown className="w-5 h-5 sm:w-6 sm:h-6 text-gray-500 dark:text-slate-500" />
              </div>

              {/* TO — what the confirm button actually produces: a draft, which
                  is why the panel is amber and carries the same Draft pill the
                  lists use. */}
              <div className="rounded-xl border border-warning-line/70 bg-warning-subtle p-3 sm:p-4">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-warning-subtle flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5 text-warning" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="tf-body-muted">New Assessment Version</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="tf-section-title">
                        Assessment Version {nextVersion}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-warning-subtle text-warning-strong text-sm font-semibold">
                        Draft
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 border-t border-gray-200 dark:border-slate-700 px-4 sm:px-7 py-3 sm:py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
              <Button variant="secondary" size="md" onClick={closeIfIdle} disabled={isCloning}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleConfirmClone}
                disabled={isCloning}
                icon={isCloning ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
              >
                {isCloning ? 'Duplicating…' : (
                  <>
                    Create Version {nextVersion}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div></ModalA11y>
        );
      })()}

      {/* Draft-conflict modal — shown by handleOpenCloneModal instead of the
          clone confirmation when the lineage already has an unfinished
          draft. Points the recruiter at that draft rather than letting them
          create a second one (the backend blocks the second one too, but
          this avoids the round trip). */}
      {pendingDraftConflict && (() => {
        const { target, draft } = pendingDraftConflict;
        const closeConflict = () => setPendingDraftConflict(null);
        // Same fields/fallbacks the clone-confirmation modal uses for its
        // "Current Job" card, so the JD name/version shown here always
        // agrees with what that modal (and the list row) would show.
        return (
          <DraftAssessmentExistsModal
            draft={draft}
            jdShortId={target?.jd_short_id}
            jobTitle={
              target?.jd_title
              || target?.job?.title
              || stripVersionFromTitle(target?.title || draft.title || '')
              || 'This job'
            }
            jobVersion={target?.jd_version ?? draft.jd_version ?? 1}
            onClose={closeConflict}
            onOpenDraft={() => {
              handleEditAssessment({
                id: draft.id,
                jd_id: target?.jd_id,
                status: 'Draft',
                invitations_count: 0,
              });
              closeConflict();
            }}
          />
        );
      })()}

      {/* Revoke confirmation — invalidates only PENDING / SENT links.
          Candidates who have opened, started, or completed the assessment
          are deliberately not touched. */}
      <RevokeLinkModal
        isOpen={!!revokeTargetAssessment}
        kind="assessment"
        bulk={{ scope: 'pending', count: revokeCount, targetName: revokeTargetAssessment ? stripVersionFromTitle(revokeTargetAssessment.title || '') : undefined }}
        targets={revokeTargetAssessment ? [{ jobCode: revokeTargetAssessment.jd_short_id, jobTitle: revokeTargetAssessment.jd_title, version: revokeTargetAssessment.version, email: revokeOneEmail }] : undefined}
        onCancel={() => { if (!isRevoking) setRevokeTargetAssessment(null); }}
        onConfirm={handleConfirmRevoke}
        isLoading={isRevoking}
      />
      {unitRefund.modal}
    </main>
  );
}
