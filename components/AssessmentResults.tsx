import { User, Clock, Timer, Award, XCircle, ChevronUp, ChevronDown, FileText, FileDown, FileSpreadsheet, TrendingUp, AlertCircle, Filter, ArrowUpDown, Loader2, BarChart3, Columns3, Trash2, Download, Play, Eye, MoreVertical, X, Shield, RefreshCw } from 'lucide-react';
import { StickyBulkBar } from '@/components/ui/sticky-bulk-bar';
import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { assessmentService, jdService } from '@/lib/services';
import { formatIST, formatISTDate, formatISTWithSeconds } from '@/lib/utils/dateUtils';
import JobIdBadge from './jobs/JobIdBadge';
/* The All Assessments table's version pill and ⋮ menu, so this table reads as
   the same table system. */
import { VersionPill } from '@/components/assessments/AllAssessmentsTable';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import RowInviteItems from '@/components/talent-match-invite/RowInviteItems';
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import { ROW_MENU_CONTENT_CLASS, ROW_MENU_ITEM_CLASS, RowDetailsPanel, RowDetailsToggle } from '@/components/ResultRowDetails';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import CandidateResultCard, { CANDIDATE_RESULT_CARD_ICON_ACTION_CLASS } from '@/components/assessments/CandidateResultCard';
import { MobileRecordCard, MobileStatChip, useMobileRecordCardVariant } from '@/components/ui/mobile-record-card';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import ScoringStatusChip from '@/components/ScoringStatusChip';
import { useAuth } from '@/lib/hooks/useAuth';
import ColumnCustomizationModal from '@/components/ColumnCustomizationModal';
import ExportColumnsModal from '@/components/ExportColumnsModal';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import {
  calculateFinalResult,
  QuestionScore,
  FinalAssessmentResult,
  getScoringBreakdown
} from '@/lib/utils/assessmentScoring';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import RecordPager from '@/components/RecordPager';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { Skeleton } from '@/components/ui/skeleton';
import AssessmentResultsSkeleton from '@/components/AssessmentResultsSkeleton';
import { TABLE_EMPTY_PANEL_CLASS } from '@/lib/constants/tableEmptyPanel';
import EmptySearchIllustration from '@/components/ui/empty-search-illustration';
import { NoMatchingCandidates } from '@/components/ui/list-empty-state';
import { Button } from '@/components/ui/button';
import { currentResultReturnTo, rememberResultReturn, resultReturnQuery } from '@/lib/utils/resultReturnContext';
import InviteStatusChip, { type InviteStatusKind } from '@/components/ui/invite-status-chip';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import ListToolbar from '@/components/ui/list-toolbar';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import SearchableSelect from '@/components/ui/searchable-select';
import FilterSelect from '@/components/ui/filter-select';
import { tabPill } from '@/components/ui/filter-pills';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import { InviteSourceValue, inviteSourceLabel } from '@/components/AIInterviewInviteTable';
import { timelineEvents, hasMoreTimelineHistory, loadInvitationHistory, ReshareInvitationDialog } from '@/components/AssessmentInviteActions';
import { RESULTS_TIMELINE_LIMIT, TimelineHistoryDialog, ViewHistoryButton } from '@/components/ui/timeline-history-dialog';
import { toOneDecimalScore, SCORE_CELL_TEXT } from '@/lib/utils/score';
import { stripVersionFromTitle } from '@/lib/utils/assessmentUtils';
import { isAllowedVersion } from '@/lib/utils/versionLimit';
import ListPagination from '@/components/ListPagination';
import ListCountBadge from '@/components/ui/list-count-badge';
import ListViewToggle, { type ListDisplayMode } from '@/components/ui/list-view-toggle';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import { SortByControl, PhoneSortMenu } from '@/components/ui/select-all-menu';
import { JOB_TAB_FILTER_FIELD_CLASS, JOB_TAB_FILTER_LABEL_CLASS, JOB_TAB_FILTER_CONTROL_CLASS } from '@/components/ScoredResumesTable';
import type { InviteCandidate } from '@/components/talent-match-invite/inviteVersions';
import { clickableProps, clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import AttemptTag from '@/components/attempts/AttemptTag';
import DownloadConfirmDialog from '@/components/ui/download-confirm-dialog';
import FileDisputeModal, { useCanFileDispute, NO_UNIT_REFUND_PERMISSION, type DisputeTarget } from '@/components/subscription/unit-disputes/FileDisputeModal';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP } from '@/lib/help/recruitmentGuides';

/** Attempts that started, so a unit was charged — the ones a dispute is for. */
const UNIT_USED_STATUSES = new Set(['Completed', 'Terminated', 'In Progress']);

interface AssessmentResultsProps {
  /**
   * Open on the Total Candidates list — the candidate table with every status
   * — rather than on the stat cards or the view last left. What a click on the
   * Total Candidates card does, done on arrival; for the Assessments page's
   * Total Jobs "Result" button. The saved view / status / page do not restore
   * over it; every other saved filter still does.
   */
  openOnTotalCandidates?: boolean;
  onBack: () => void;
  assessmentId: string;
  assessmentTitle: string;
  assessmentVersion?: number | null;
  jdTitle?: string;
  /** The JD row this assessment was authored against — the entry point to the
   *  job's version lineage, which is what the Job Version selector lists. */
  jdId?: string;
  /** Human-readable Job ID (JD-001), shown at the head of the page. */
  jdShortId?: string;
  /** The job version this assessment was authored against. Only a fallback:
   *  the scope is normally read from the lineage. */
  jdVersion?: number | null;
  /**
   * Which job version the page opens on, as the link that sent the recruiter
   * here named it (`?job_version_id=`).
   *
   * A JD ROW ID selects that one job version — the Assessment Versions table's
   * Results icon passes the row it sits under, so the page opens reporting that
   * version's candidates. The literal `'all'` asks for the whole job, which is
   * what the Job List row's Results button passes. `null` is an arrival that
   * named nothing (a deep link, the details view's Results button): the page
   * keeps the scope it restores, else All Versions.
   *
   * It is the page's OPENING SELECTION, not a pin: the same view is rendered
   * either way — both version selectors are there, showing what the link asked
   * for — and the recruiter can widen or change it from the controls. The two
   * entry points differ in what they preselect, never in what they show.
   *
   * An id the JD's lineage does not return resolves to nothing and reads as
   * All Versions, the same way a stale restored selection does — a scope the
   * job cannot honour must not render as an empty table.
   */
  jobVersionScope?: string | null;
  /**
   * Which assessment version the page opens on (`?assessment_version=`), the
   * companion to `jobVersionScope` — the Results icon names the row's own
   * revision alongside the row's job version, so the page opens on exactly the
   * job-version × assessment-version pair the recruiter clicked.
   *
   * A version NUMBER as a string, or the literal `'all'` (the Job List row's
   * Result button, which asks for every revision). `null` names nothing and
   * leaves the page on what it restores, else All Assessment Versions.
   *
   * A version the current job-version scope does not hold reads as All
   * Assessment Versions — see `effectiveAssessmentVersion`.
   */
  assessmentVersionScope?: string | null;
  /**
   * Rendered INSIDE a host page that already draws the chrome, rather than as
   * the results route's own page.
   *
   * The assessment details page's Results tab is that host: its card, its
   * breadcrumb and its record pager are already on screen, so this view drops
   * its own (they would be a second breadcrumb inside a second card) and keeps
   * everything that is the results themselves — the stat cards, the two version
   * scopes, the filters, the table, the exports.
   *
   * One component either way. The tab is not a summary of the results page: it
   * IS the results page, minus the frame the host has already drawn.
   */
  embedded?: boolean;
  canDownloadPDF?: boolean;
  canBatchDownload?: boolean;
  /** How a candidate's name is SHOWN in the table rows and mobile cards (Job
   *  Details: first name capitalised). Display only — search, sort, filters,
   *  exports and reports keep the name as it is; other hosts leave it unset. */
  formatCandidateName?: (name: string) => string;
  prevId?: string | null;
  nextId?: string | null;
  currentIndex?: number;
  totalCount?: number;
  /**
   * When provided (embedded in Job Details), the search / More Filters toolbar
   * portals into this node — the tab-navigation card's toolbar slot — with its
   * own card chrome dropped, so the controls read as the tab card's second row.
   * All toolbar state stays local. Optional; the standalone results page leaves
   * it unset and the toolbar renders inline in its own card as before.
   */
  toolbarPortal?: HTMLElement | null;
  /** Job Details: adds the AI Talent Match tab's "Create / Send Assessment"
   *  and "Create / Send AI Interview" to the selection Actions menu, handing
   *  the ticked candidates to the host's version popup of that type
   *  (VersionInviteDialog). Other hosts leave it unset. */
  onOpenInviteDialog?: (kind: 'assessment' | 'interview', candidates: InviteCandidate[]) => void;
  /** Job Details: told the table's record count (every page, current filters)
   *  whenever it changes, so the tab badge shows the number the table lists. */
  onTotalItemsChange?: (total: number) => void;
  /** Job Details: the invite button, placed right after More Filters so it
   *  is on the toolbar whatever the list holds. */
  toolbarActions?: React.ReactNode;
  /** Standalone results page: its Track button (opens the invite status
   *  tracker), placed before the icon-only Customize Columns. */
  trackAction?: React.ReactNode;
  /** Job Details: the no-results state's action (the same invite button) and
   *  its supporting line. Unset = the standalone page's wording, no action. */
  emptyStateAction?: React.ReactNode;
  emptyStateText?: string;
  /** Job Details: the tab's own illustration, so the no-results state looks
   *  the same before and after an assessment exists. Unset = the generic one. */
  emptyStateIllustration?: React.ReactNode;
  /** Job Details: open a candidate's result in the host's own in-page view
   *  (whose trail keeps the job) instead of routing to the Assessments
   *  module's Result Details page. Unset = route, as before. */
  onViewCandidate?: (candidate: { id: string; assessmentId: string; name: string; candidateDisplayId?: string; assessmentVersion?: number }) => void;
}

interface CandidateResult {
  id: string;
  invitation_id: string;  // For pending candidates without attempt
  candidateDisplayId?: string;  // Per-tenant candidate ID (CID-01, CID-02, ...)
  /** Times re-shared; the Attempt tag shows only when above 0. */
  reshareCount?: number;
  /** A re-shared candidate lists one row per attempt; an earlier attempt's row cannot change the live invitation. */
  attemptNumber?: number | null;
  isPreviousAttempt?: boolean;
  name: string;
  email: string;
  phone?: string;
  /** The resume the invite was sent from — unset for email invites. */
  resumeId?: string;
  inviteSource?: 'resume' | 'email';
  avatar?: string;
  score: number;
  totalScore: number;
  percentage: number;
  tech_score?: number;  // Technical round score percentage
  coding_score?: number; // Coding round score percentage
  review_rounds?: string[]; // Rounds with a question that never loaded
  hr_score?: number; // HR round score percentage
  status: 'Completed' | 'In Progress' | 'Terminated' | 'Pending';
  scoring_status?: string;  // "pending", "processing", "completed", "error"
  scoring_error?: string | null;
  completedDate: string;
  duration: string;
  sent_at?: string;
  started_at?: string;
  completed_at?: string;
  created_at?: string;
  /** The invitation-shaped record (lifecycle columns + audit trail) the
   *  shared `timelineEvents` builder reads — the same one Track Invites
   *  renders, so the two Timelines cannot disagree. Kept separate from the
   *  row because this row's `status` is the attempt status, not the
   *  invitation's. */
  timelineSource: Record<string, any>;
  sections: SectionResult[];
  round: number; // Added round tracking
  roundName?: string; // Optional round name
  /** The assessment this attempt belongs to. Rows can span several assessments
   *  now that the page reports a whole JD, so every per-row call (details,
   *  PDF, delete) is addressed with this rather than with the page's own id. */
  assessmentId: string;
  /** The job version that assessment was authored against. */
  jobVersion?: number;
  /** That assessment's OWN version — which revision of the assessment this
   *  candidate actually sat. Undefined where the record carries none, which
   *  the column shows as a dash rather than inventing a v1. */
  assessmentVersion?: number;
}

/** One entry in the Job Version selector: a version of the JD and the
 *  assessments authored against it. A version with no assessments still
 *  appears — the JD has that version whether or not anyone was assessed on
 *  it — and simply selects an empty result set. */
interface JobVersionScope {
  versionNumber: number;
  assessmentIds: string[];
}

/** All of a scoped assessment's results are fetched in one request and paged
 *  client-side, because a page of a merged set cannot be asked for per
 *  assessment. Matches the fan-out page size the Assessments page uses for its
 *  own cross-assessment result tabs. */
const RESULTS_FETCH_PAGE_SIZE = 1000;

interface AssessmentDetails {
  hr_enabled: boolean;
  technical_enabled: boolean;
  coding_enabled: boolean;
  hr_percentage?: number;
  technical_percentage?: number;
  coding_percentage?: number;
  passing_threshold?: number;
}

interface SectionResult {
  name: string;
  score: number;
  totalScore: number;
  percentage: number;
  questions: QuestionResult[];
}

interface QuestionResult {
  question: string;
  candidateAnswer: string;
  correctAnswer?: string;
  score: number;
  maxScore: number;
  feedback: string;
  type: 'multiple-choice' | 'text' | 'coding';
}

/* The time a result is ordered by — the Candidate Results tab's key
   (`loadAllCompletedCandidates` on the Assessments page): when the attempt was
   completed, else when it was created. The full timestamp, never the
   formatted `completedDate`, which is a day with no time and, for a candidate
   who never started, not a date at all. */
const resultOrderTime = (c: { completed_at?: string; created_at?: string }) =>
  new Date(c.completed_at || c.created_at || 0).getTime();

export default function AssessmentResults({ onBack, assessmentId, assessmentTitle, assessmentVersion, jdTitle, jdId, jdShortId, jdVersion, jobVersionScope = null, assessmentVersionScope = null, embedded = false, openOnTotalCandidates = false, canDownloadPDF = false, canBatchDownload = false, prevId, nextId, currentIndex, totalCount, toolbarPortal, formatCandidateName, onOpenInviteDialog, onTotalItemsChange, onViewCandidate, toolbarActions, trackAction, emptyStateAction, emptyStateText, emptyStateIllustration }: AssessmentResultsProps) {
  /* Export (a server export — the endpoint enforces `assessments:export` and
     writes the audit row) is greyed with this reason when the permission is
     missing: listed, never hidden. */
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  /* ⋮ › Request unit refund — opens the Unit Dispute form on this
     candidate's assessment charge (a started attempt used a unit). */
  const canFileDispute = useCanFileDispute();
  const [disputeTarget, setDisputeTarget] = useState<DisputeTarget | null>(null);
  const canExportAssessments = isTenantAdmin || hasPermissionCode('assessments:export');
  /* ⋮ › Re-share — a new invitation and new questions for a candidate who already started or finished. */
  const canInviteRows = isTenantAdmin || hasPermissionCode('assessments:invite');
  const [reshareTarget, setReshareTarget] = useState<any | null>(null);
  const EXPORT_DENIED_REASON = 'You do not have permission to export assessments';
  const openExportModal = () => { if (canExportAssessments) setShowExportModal(true); };
  /* Every name in Capitalized Case (the invite trackers' rule), after the host's own formatter. */
  const showName = (name: string) => capitalizedCase(formatCandidateName && name ? formatCandidateName(name) : name);
  const router = useRouter();
  /* Embedded in the Job Details "Assessments Results" tab (toolbar portals into
     that card's slot) → toolbar controls drop to the 36px AI Talent Match
     height; the standalone assessment results page keeps 38px. */
  const portaled = !!toolbarPortal;
  const dialog = useGlobalDialog();
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [candidateResults, setCandidateResults] = useState<CandidateResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const initialLoadDone = useRef(false);
  const [, setApiStats] = useState<{ completed_count: number; in_progress_count: number; pending_count: number; average_score: number | null }>({ completed_count: 0, in_progress_count: 0, pending_count: 0, average_score: null });
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const { open: openInvite } = useInviteDialog();

  // AS-25: PDF download state
  const [downloadingPDF, setDownloadingPDF] = useState<string | null>(null);

  // AS-26: Bulk PDF download state
  const [downloadingBulkPDF, setDownloadingBulkPDF] = useState(false);

  // AS-23: Search, Sort, and Pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<'name' | 'score' | 'status' | 'date'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Completed' | 'In Progress' | 'Terminated' | 'Pending'>('all');
  // Two-step view: 'cards' shows only the 4 stat tiles; 'list' shows search,
  // filters, and the candidate table. Mirrors the Job Openings page pattern
  // — a fresh visit lands on cards; clicking a stat card drills into the list
  // with the matching status filter applied.
  /* Opens on the list, always — every arrival, not only Total Candidates. */
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  /* List (the table) or Grid (the candidate cards). Display only: both draw
     the same page of the same filtered rows, with the same selection. */
  const [displayMode, setDisplayMode] = useState<ListDisplayMode>('list');
  const openCandidateList = (filter: 'all' | 'Completed' | 'In Progress' | 'Terminated' | 'Pending') => {
    setStatusFilter(filter);
    setCurrentPage(1);
    setPageView('list');
  };

  const [assessmentDetails, setAssessmentDetails] = useState<AssessmentDetails | null>(null);

  // Round-based filtering with dropdown options (HR removed - only Tech and Coding)
  const [roundFilters, setRoundFilters] = useState<{
    technical?: 'all' | 'pass' | 'fail' | '50-70' | '70-90' | '90+';
    coding?: 'all' | 'pass' | 'fail' | '50-70' | '70-90' | '90+';
  }>({});

  const [passFailFilter, setPassFailFilter] = useState<'all' | 'pass' | 'fail'>('all');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  /* Invite Source ('all' = off) and CID (case-insensitive "contains"),
     both narrowed client-side. */
  const [inviteSourceFilter, setInviteSourceFilter] = useState<string>('all');
  const [cidFilter, setCidFilter] = useState('');
  /* Embedded in Job Details the date fields are not offered, so a range
     restored from a saved view must not go on filtering unseen. */
  const appliedDateFrom = toolbarPortal ? '' : dateFrom;
  const appliedDateTo = toolbarPortal ? '' : dateTo;

  // AS-24: Column customization
  const COLUMN_PREFERENCES_KEY = 'assessment_results_columns_v2';
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  // The toolbar's More Filters panel, which holds every filter.
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [showExportModal, setShowExportModal] = useState(false);
  /** The row whose Timeline "View History" is open. */
  const [historyFor, setHistoryFor] = useState<CandidateResult | null>(null);
  /* Embedded in Job Details: rows opened to show their remaining columns
     (the AI Talent Match table's expanded rows). */
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(new Set());
  const toggleRowExpanded = (id: string) =>
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else return new Set([id]);
      return next;
    });
  const [selectedFormat, setSelectedFormat] = useState<'csv' | 'excel'>('excel');
  // In-flight feedback so the recruiter sees a spinner while a large
  // server-side export streams down. Toast.loading is used to surface a
  // persistent indicator that gets dismissed with success/error.
  const [isExporting, setIsExporting] = useState(false);

  interface ColumnConfig {
    id: string;
    label: string;
    enabled: boolean;
  }

  const getDefaultColumns = (): ColumnConfig[] => {
    /* The order the table draws its columns in, so the column picker lists
       them the same way — the order every Results/Tracking table shares: who
       the candidate is, when they were invited and what happened, where the
       result stands and the scores, how they were invited, then the job /
       version detail. */
    const baseColumns: ColumnConfig[] = [
      /* Email is no longer a column of its own — it sits under the candidate
         name in the identity cell. It is still EXPORTED (see
         downloadScopedExport), which is why it is not simply gone. */
      { id: 'candidate', label: 'Candidate', enabled: true },
      { id: 'timeline', label: 'Timeline', enabled: true },
      { id: 'status', label: 'Status', enabled: true },
    ];

    // Add score columns only if those rounds are enabled for this assessment
    if (assessmentDetails?.technical_enabled) {
      baseColumns.push({ id: 'techScore', label: 'Tech Score', enabled: true });
    }
    if (assessmentDetails?.coding_enabled) {
      baseColumns.push({ id: 'codingScore', label: 'Coding Score', enabled: true });
    }

    baseColumns.push(
      { id: 'inviteSource', label: 'Invite Source', enabled: true },
      { id: 'phone', label: 'Phone', enabled: true },
      { id: 'cid', label: 'CID', enabled: true },
      { id: 'jdId', label: 'JD ID', enabled: true },
      { id: 'jdTitle', label: 'Job Title', enabled: true },
      { id: 'jobVersion', label: 'Job Version', enabled: true },
      /* Beside the job version, in the order the two read as a pair: which
         version of the JOB the assessment belongs to, then which version of the
         ASSESSMENT the candidate sat. A column added here is enabled for
         everyone, including recruiters with saved preferences — the merge below
         only carries over the `enabled` flag of ids a saved set already had. */
      { id: 'assessmentVersion', label: 'Assessment Version', enabled: true }
    );

    return baseColumns;
  };

  const [columns, setColumns] = useState<ColumnConfig[]>([]);

  useEffect(() => {
    const newDefaultColumns = getDefaultColumns();
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(COLUMN_PREFERENCES_KEY);
        if (saved) {
          const savedColumns = JSON.parse(saved) as ColumnConfig[];
          setColumns(newDefaultColumns.map(defaultCol => {
            const savedCol = savedColumns.find(sc => sc.id === defaultCol.id);
            return savedCol ? { ...defaultCol, enabled: savedCol.enabled } : defaultCol;
          }));
        } else {
          setColumns(newDefaultColumns);
        }
      } catch (error) {
        console.error('Failed to load column preferences:', error);
        setColumns(newDefaultColumns);
      }
    } else {
      setColumns(newDefaultColumns);
    }
  }, [assessmentDetails]);

  // AS-24: Save column preferences to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(COLUMN_PREFERENCES_KEY, JSON.stringify(columns));
    } catch (error) {
      console.error('Failed to save column preferences:', error);
    }
  }, [columns]);

  const isColumnEnabled = (columnId: string) => {
    return columns.find(c => c.id === columnId)?.enabled ?? true;
  };

  const enabledColumnsCount = columns.filter(c => c.enabled).length;

  // The list table's width floor, in px: the sum of the fixed widths of the
  // columns actually rendered (each matches its <th>'s w-* class below). It
  // used to be a constant 2424px — the width with EVERY column on — so with
  // fewer columns `table-fixed` spread the surplus over the visible ones and
  // opened wide gaps between them. Summing what's shown keeps each column at
  // its own width and the shell scrolls only when they really don't fit.
  const listTableMinWidth = (() => {
    const COLUMN_PX: Record<string, number> = {
      candidate: 256,        // w-64
      timeline: 384,         // w-96
      status: 112,           // w-28
      techScore: 112,        // w-28
      codingScore: 128,      // w-32
      inviteSource: 144,     // w-36
      phone: 144,            // w-36
      cid: 96,               // w-24
      jdId: 112,             // w-28
      jdTitle: 224,          // w-56
      jobVersion: 112,       // w-28
      assessmentVersion: 160, // w-40
    };
    const rendered = (id: string) =>
      isColumnEnabled(id) &&
      (id !== 'techScore' || !!assessmentDetails?.technical_enabled) &&
      (id !== 'codingScore' || !!assessmentDetails?.coding_enabled);
    const CHECKBOX_PX = 40; // w-10
    const ACTIONS_PX = 80;  // w-20
    return Object.entries(COLUMN_PX).reduce(
      (sum, [id, px]) => (rendered(id) ? sum + px : sum),
      CHECKBOX_PX + ACTIONS_PX,
    );
  })();

  useEffect(() => {
    const fetchAssessmentDetails = async () => {
      try {
        const details = await assessmentService.get(assessmentId);
        setAssessmentDetails({
          hr_enabled: details.hr_enabled || false,
          technical_enabled: details.technical_enabled || false,
          coding_enabled: details.coding_enabled || false,
          hr_percentage: details.hr_percentage,
          technical_percentage: details.technical_percentage,
          coding_percentage: details.coding_percentage,
          passing_threshold: (details as any).passing_threshold ?? 70,
        });
      } catch (error) {
        console.error('Failed to fetch assessment details:', error);
      }
    };
    fetchAssessmentDetails();
  }, [assessmentId]);

  /* ── Job Version scope ────────────────────────────────────────────────────
     Results belong to an assessment, and an assessment is authored against one
     version of a JD — so "the results for this job" is the union of the
     results of every assessment in the JD's lineage, and a single job version
     is the subset authored against that version. The selector defaults to All
     Versions: the page reports the job, not whichever version the recruiter
     happened to arrive through.

     Nothing here is hardcoded. The versions come from the JD's own lineage
     endpoint (`/jd/{id}/lineage` — every republish is its own JD row with its
     own version number), and each version is asked for its assessments, which
     is the same per-version fan-out the Assessments page's version panel runs.
     Asking per version rather than once for the page's own `jd_id` is what
     finds the assessments authored against the OTHER versions: the list
     endpoint matches `jd_id` exactly, so one request only ever answers for one
     version of the job. */
  const [jobVersionScopes, setJobVersionScopes] = useState<JobVersionScope[]>([]);
  /**
   * Each scoped assessment's OWN version — `AssessmentResponse.version`, which
   * the backend increments on every edit/publish of that assessment.
   *
   * Read from the same per-version `list({ jd_id })` replies the scope is built
   * from, so the Assessment Version column costs no request of its own and can
   * never disagree with the assessment it names. Distinct from the JOB version
   * beside it: one is which version of the JOB the assessment was authored
   * against, this is which version of the ASSESSMENT the candidate sat.
   */
  const [assessmentVersionByAssessmentId, setAssessmentVersionByAssessmentId] = useState<Map<string, number>>(new Map());
  /**
   * Each scoped assessment's title, version suffix stripped — what the
   * Assessment selector lists. Read off the same per-version `list({ jd_id })`
   * replies as the two maps above, so it costs no request of its own.
   */
  const [assessmentTitleByAssessmentId, setAssessmentTitleByAssessmentId] = useState<Map<string, string>>(new Map());
  const [selectedJobVersion, setSelectedJobVersion] = useState<'all' | number>('all');
  /**
   * The Assessment scope: one assessment of the selected job version, by id.
   * Narrows within the job-version scope, before the assessment version does —
   * job → job version → assessment → assessment version.
   */
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<'all' | string>('all');
  /**
   * The Assessment Version scope, beside the Job Version one.
   *
   * A job version can hold several assessments, and each of those is itself
   * revised — so "which candidates sat v3 of the assessment" is a question the
   * Job Version selector cannot answer on its own. It narrows WITHIN the job
   * version scope rather than beside it: the options are the assessment
   * versions the current job-version selection actually contains, so the pair
   * reads as one path down the hierarchy (job → job version → assessment
   * version) and can never select a combination the job does not have.
   *
   * Opens on what the link named (`?assessment_version=`) when it named one.
   * Unlike the job version beside it this needs no lineage to resolve — the
   * parameter IS the version number — so it is read straight into the initial
   * state rather than applied from the effect below. A value the scope turns
   * out not to hold still reads as All (`effectiveAssessmentVersion`).
   */
  const [selectedAssessmentVersion, setSelectedAssessmentVersion] = useState<'all' | number>(() => {
    if (!assessmentVersionScope || assessmentVersionScope === 'all') return 'all';
    const named = Number(assessmentVersionScope);
    return Number.isFinite(named) && named > 0 ? named : 'all';
  });
  /* Results wait for the scope, so the first fetch is already the full set —
     otherwise the page would render this assessment's rows and then replace
     them, which is the flicker the version selector must not introduce. */
  const [jobVersionsLoaded, setJobVersionsLoaded] = useState(false);

  /* An arrival that NAMED its scope beats the restored one — the same
     precedence the assessments list gives `?tab=` over its own snapshot. The
     recruiter has just clicked a specific Results button; landing them on
     whichever version they last left this page on would answer a different
     question from the one they asked. Applied once, so changing the selector
     afterwards is not undone by a re-render. */
  const namesJobVersionScope = !!jobVersionScope;
  const namesAssessmentVersionScope = !!assessmentVersionScope;
  const jobVersionScopeApplied = useRef(false);
  /* The job version the scope resolved to. Job Details has no Job Version
     selector (see `showsJobVersionSelect`), so its Reset returns here rather
     than widening the page to every job version unseen. */
  const scopedJobVersion = useRef<'all' | number>('all');

  useEffect(() => {
    let cancelled = false;

    /** Honour `?job_version_id=` once the lineage can resolve it to a version.
     *
     *  Defined inside the effect because that is its only caller — hoisted out,
     *  it is a new function on every render and so either a missing dependency
     *  or a reason for the effect to re-run on each one. */
    const applyJobVersionScope = (versionNumberByJdId: Map<string, number>) => {
      if (!jobVersionScope || jobVersionScopeApplied.current) return;
      jobVersionScopeApplied.current = true;
      if (jobVersionScope === 'all') {
        setSelectedJobVersion('all');
        return;
      }
      /* The JD row the link named, resolved through the job's own lineage. The
         page's own `jdId`/`jdVersion` answer for it when the lineage could not —
         the version row's Results button opens an assessment of that very
         version, so the two are the same JD row in the ordinary case. */
      const named =
        versionNumberByJdId.get(jobVersionScope)
        ?? (jobVersionScope === jdId ? jdVersion ?? undefined : undefined);
      /* A version the job does not have stays on All Versions rather than
         rendering an empty table for something that isn't there. */
      if (named !== undefined) {
        scopedJobVersion.current = named;
        setSelectedJobVersion(named);
      }
    };

    /* The page's own assessment, on the version it was authored against.
       Whatever fails below, the page still shows the results it showed
       before — degraded to one version, never empty. */
    const ownScope: JobVersionScope[] = [{
      versionNumber: jdVersion ?? 1,
      assessmentIds: [assessmentId],
    }];
    /* The one assessment version the page knows without any lineage: its own.
       Whatever fails below, the Assessment Version column still names the rows
       it can rather than going blank. */
    const ownAssessmentVersions = () =>
      assessmentVersion != null
        ? new Map<string, number>([[assessmentId, assessmentVersion]])
        : new Map<string, number>();
    /* And its own title, which the page was opened with. */
    const ownAssessmentTitles = () =>
      assessmentTitle
        ? new Map<string, string>([[assessmentId, assessmentTitle]])
        : new Map<string, string>();
    const loadJobVersions = async () => {
      if (!jdId) {
        if (!cancelled) {
          setJobVersionScopes(ownScope);
          setAssessmentVersionByAssessmentId(ownAssessmentVersions());
          setAssessmentTitleByAssessmentId(ownAssessmentTitles());
          applyJobVersionScope(new Map());
          setJobVersionsLoaded(true);
        }
        return;
      }
      try {
        let lineage: { id: string; version_number: number }[] = [];
        try {
          lineage = await jdService.getLineageVersions(jdId);
        } catch (error) {
          console.warn('[TalentFlow] Failed to load JD lineage for the Job Version selector:', error);
        }

        const versionIds = lineage.length
          ? [...new Set([jdId, ...lineage.map(v => v.id).filter(Boolean)])]
          : [jdId];
        const versionNumberByJdId = new Map(lineage.map(v => [v.id, v.version_number]));

        const responses = await Promise.all(
          versionIds.map(versionId =>
            assessmentService
              .list({ jd_id: versionId, page_size: 50 })
              /* One version failing must not lose the others — it contributes
                 nothing and the rest of the merge stands. */
              .catch(() => ({ items: [] })),
          ),
        );
        if (cancelled) return;

        /* Deduped by assessment id: if the endpoint ever widens a `jd_id`
           filter to the lineage, the extra copies arrive as duplicates.

           Which version an assessment belongs to is resolved from the JD ROW
           it points at — that row's lineage `version_number` — and only then
           from the assessment's `jd_version`. That field is a snapshot the
           backend stamps at creation, and it comes back as 1 for assessments
           authored against a later version, so reading it first labelled every
           row V1. Same precedence as `AssessmentVersionHistoryPanel.jobVersionOf`
           and `AssessmentDetailsView` — id first, number second. */
        const versionByAssessmentId = new Map<string, number>();
        /* The assessments' own versions, off the very rows being merged — see
           `assessmentVersionByAssessmentId`. Only set where the record carries
           one: a missing version is reported as a dash rather than as v1. */
        const assessmentVersionById = new Map<string, number>();
        const assessmentTitleById = new Map<string, string>();
        responses.forEach((response, index) => {
          for (const row of (response.items || [])) {
            if (!row?.id) continue;
            versionByAssessmentId.set(
              row.id,
              versionNumberByJdId.get(row.jd_id ?? versionIds[index])
                ?? versionNumberByJdId.get(versionIds[index])
                ?? row.jd_version
                ?? 1,
            );
            if (typeof row.version === 'number') assessmentVersionById.set(row.id, row.version);
            if (row.title) assessmentTitleById.set(row.id, stripVersionFromTitle(row.title));
          }
        });
        // The assessment the page was opened on is always in scope.
        if (!versionByAssessmentId.has(assessmentId)) {
          versionByAssessmentId.set(assessmentId, versionNumberByJdId.get(jdId) ?? jdVersion ?? 1);
        }
        /* Same for its own version, which the page already holds from the
           record it was opened with (`assessmentVersion`, the number the header
           badges). Only a fallback: where the list reply carried the row, that
           is what was used above. */
        if (!assessmentVersionById.has(assessmentId) && assessmentVersion != null) {
          assessmentVersionById.set(assessmentId, assessmentVersion);
        }
        setAssessmentVersionByAssessmentId(assessmentVersionById);
        if (!assessmentTitleById.has(assessmentId) && assessmentTitle) {
          assessmentTitleById.set(assessmentId, assessmentTitle);
        }
        setAssessmentTitleByAssessmentId(assessmentTitleById);

        /* Every version the JD actually has, plus any version an assessment
           names that the lineage did not return. A version with no assessments
           is still a version of this job and belongs in the dropdown. */
        const versionNumbers = [...new Set([
          ...lineage.map(v => v.version_number),
          ...versionByAssessmentId.values(),
        ])].sort((a, b) => a - b);

        setJobVersionScopes(versionNumbers.map(versionNumber => ({
          versionNumber,
          assessmentIds: [...versionByAssessmentId.entries()]
            .filter(([, version]) => version === versionNumber)
            .map(([id]) => id),
        })));
        /* Now that the lineage can name the version the link asked for. Set
           before `jobVersionsLoaded`, so the results fetch below runs once, on
           the scope the recruiter actually clicked — rather than fetching the
           whole job and replacing it a moment later. */
        applyJobVersionScope(versionNumberByJdId);
      } catch (error) {
        console.warn('[TalentFlow] Failed to resolve the job versions for these results:', error);
        if (!cancelled) {
          setJobVersionScopes(ownScope);
          setAssessmentVersionByAssessmentId(ownAssessmentVersions());
          setAssessmentTitleByAssessmentId(ownAssessmentTitles());
          applyJobVersionScope(new Map());
        }
      } finally {
        if (!cancelled) setJobVersionsLoaded(true);
      }
    };

    loadJobVersions();
    return () => { cancelled = true; };
  }, [assessmentId, assessmentTitle, jdId, jdVersion, assessmentVersion, jobVersionScope]);

  /** Which job version each scoped assessment was authored against — what
   *  stamps a merged row with the version it belongs to. */
  const jobVersionByAssessmentId = useMemo(() => {
    const byId = new Map<string, number>();
    for (const scope of jobVersionScopes) {
      for (const id of scope.assessmentIds) byId.set(id, scope.versionNumber);
    }
    return byId;
  }, [jobVersionScopes]);

  /* The selection the page can actually honour. A restored selection — or one
     left over from before a version went away — that the JD no longer has
     reads as All Versions rather than as an empty table for a version that
     isn't there. Derived rather than corrected in state, so the selector and
     the rows can never disagree for a render. */
  const effectiveJobVersion: 'all' | number =
    selectedJobVersion !== 'all'
    && jobVersionsLoaded
    && !jobVersionScopes.some(scope => scope.versionNumber === selectedJobVersion)
      ? 'all'
      : selectedJobVersion;

  /**
   * Whether the version scopes are offered at all.
   *
   * A dropdown earns its place only where there is something to choose between.
   * A page opened for ONE assessment — the in-page view reached from an
   * assessment's details, which is given no JD to walk — has none: its job has
   * exactly one scope entry, so "All Versions" and "Job Version V1" selected the
   * same rows, a control that looked like a filter and filtered nothing.
   *
   * `> 1`, not `> 0`, is what covers that without a flag for it. The count comes
   * from the scope itself, so a job that genuinely has one version hides the
   * control too — there is nothing there to choose either.
   *
   * It does NOT depend on which version the link named. Both entry points — the
   * Job List row's Result and the Assessment Versions table's Results icon —
   * land on the same view with the same controls; they differ only in what those
   * controls open on, so a recruiter who arrived from one assessment version can
   * read the selection that produced their rows and widen it in place.
   *
   * The count does not move with the selection (it is read from the job-version
   * scope, not from the narrowed set), so a dropdown cannot vanish under the
   * recruiter the moment they use it.
   */
  const showsJobVersionSelect = !portaled && jobVersionScopes.length > 1;

  /** The assessments the JOB VERSION selection covers, before the assessment
   *  version narrows it. */
  const jobScopedAssessmentIds = useMemo(() => {
    if (effectiveJobVersion === 'all') {
      return [...new Set(jobVersionScopes.flatMap(scope => scope.assessmentIds))];
    }
    /* By the version NUMBER, which is what the selector holds — a link that
       named a JD row id was resolved to this number on arrival, so a selection
       made here and one arrived with are the same thing and cannot read
       differently. */
    return jobVersionScopes.find(scope => scope.versionNumber === effectiveJobVersion)?.assessmentIds ?? [];
  }, [jobVersionScopes, effectiveJobVersion]);

  /**
   * The assessments the Assessment selector offers: those of the job-version
   * selection, ordered by title then version, each named by its title and its
   * own version — two revisions of one assessment share a title.
   */
  const assessmentOptions = useMemo(() => (
    jobScopedAssessmentIds
      .map(id => ({
        id,
        title: assessmentTitleByAssessmentId.get(id) || 'Untitled assessment',
        version: assessmentVersionByAssessmentId.get(id) ?? null,
      }))
      .sort((a, b) => a.title.localeCompare(b.title) || (a.version ?? 0) - (b.version ?? 0))
  ), [jobScopedAssessmentIds, assessmentTitleByAssessmentId, assessmentVersionByAssessmentId]);

  /* Same rule as `effectiveJobVersion`: an assessment the job-version scope
     does not hold — left from before the job version changed, or restored from
     a previous visit — reads as All Assessments rather than an empty table.
     Embedded in Job Details (`portaled`) there is no Assessment selector (see
     `showsAssessmentSelect`), so a restored pick must not narrow it unseen. */
  const effectiveAssessmentId: 'all' | string =
    portaled
      ? 'all'
      : selectedAssessmentId !== 'all'
        && jobVersionsLoaded
        && !jobScopedAssessmentIds.includes(selectedAssessmentId)
        ? 'all'
        : selectedAssessmentId;
  const selectedAssessmentOption =
    effectiveAssessmentId === 'all' ? null : assessmentOptions.find(option => option.id === effectiveAssessmentId) ?? null;

  /** Offered wherever the job holds more than one assessment across all its
   *  versions — read from the whole job, not the job-version selection, so the
   *  control does not vanish when a version with one assessment is picked.
   *  Not in Job Details (`portaled`): there each job version holds one
   *  assessment lineage, whose revisions are the assessments this lists, so it
   *  repeats Assessment Version (with Job Version) and only that one is kept. */
  const showsAssessmentSelect =
    !portaled && new Set(jobVersionScopes.flatMap(scope => scope.assessmentIds)).size > 1;

  /** The assessments the job version AND assessment selections cover, before
   *  the assessment version narrows them. */
  const assessmentScopedIds = useMemo(() => (
    effectiveAssessmentId === 'all'
      ? jobScopedAssessmentIds
      : jobScopedAssessmentIds.filter(id => id === effectiveAssessmentId)
  ), [jobScopedAssessmentIds, effectiveAssessmentId]);

  /**
   * The assessment versions the Assessment Version selector offers: the
   * versions present in the job-version / assessment scope above, ascending.
   *
   * Read off the assessments themselves, so picking Job Version V2 leaves only
   * the revisions V2's assessments actually have. Nothing is listed that the
   * current scope cannot produce a row for.
   */
  const assessmentVersionOptions = useMemo(() => {
    const versions = new Set<number>();
    for (const id of assessmentScopedIds) {
      const version = assessmentVersionByAssessmentId.get(id);
      if (version != null) versions.add(version);
    }
    return [...versions].sort((a, b) => a - b);
  }, [assessmentScopedIds, assessmentVersionByAssessmentId]);

  /* Same rule as `effectiveJobVersion`: a selection the current scope cannot
     honour — one left from before the job version changed, restored from a
     previous visit, or named by a link whose job version holds no such revision
     — reads as All rather than as an empty table. */
  const effectiveAssessmentVersion: 'all' | number =
    selectedAssessmentVersion !== 'all'
    && jobVersionsLoaded
    && !assessmentVersionOptions.includes(selectedAssessmentVersion)
      ? 'all'
      : selectedAssessmentVersion;

  /** The Assessment Version scope, on the same rule as the job version's: a
   *  choice only where the scope holds more than one revision. A single
   *  revision made "All Assessment Versions" and "Assessment V1" the same set.
   *  See `showsJobVersionSelect`. */
  const showsAssessmentVersionSelect = assessmentVersionOptions.length > 1;

  /* The More Filters badge: one per filter in the panel that is narrowing the
     list. The date range counts once, From and To together. A version scope
     counts only where its select is on offer. `roundFilters` values, not keys:
     picking "All" leaves the key behind as `undefined`. */
  const activeFilterCount =
    (showsJobVersionSelect && effectiveJobVersion !== 'all' ? 1 : 0) +
    (showsAssessmentSelect && effectiveAssessmentId !== 'all' ? 1 : 0) +
    (showsAssessmentVersionSelect && effectiveAssessmentVersion !== 'all' ? 1 : 0) +
    /* Status counts only embedded, where it lives in the panel. */
    (portaled && statusFilter !== 'all' ? 1 : 0) +
    (portaled && passFailFilter !== 'all' ? 1 : 0) +
    Object.values(roundFilters).filter(Boolean).length +
    (appliedDateFrom || appliedDateTo ? 1 : 0) +
    (inviteSourceFilter !== 'all' ? 1 : 0) +
    (cidFilter.trim() ? 1 : 0);
  /* Anything the user has set that narrows the rows: the More Filters count
     (version scopes only where their select is on offer, so a scope fixed by
     the host never counts) plus search, and Status / Result, which the count
     leaves out when standalone (they sit on the toolbar row there). */
  const isNarrowed = !!searchQuery || statusFilter !== 'all' || passFailFilter !== 'all' || activeFilterCount > 0;
  /* Embedded in Job Details the More Filters fields take the Scored Resumes
     panel's field / label / select classes; standalone keeps its own. */
  const filterFieldClass = portaled ? JOB_TAB_FILTER_FIELD_CLASS : undefined;
  const filterLabelClass = portaled
    ? JOB_TAB_FILTER_LABEL_CLASS
    : 'block text-sm text-gray-700 dark:text-slate-300 mb-1.5 font-medium';
  /* The More Filters popup's working copy — copied in on open, written back on
     Apply, dropped on close. */
  const [filterDraft, setFilterDraft] = useState({
    status: statusFilter,
    jobVersion: selectedJobVersion,
    assessmentId: selectedAssessmentId,
    assessmentVersion: selectedAssessmentVersion,
    roundFilters,
    dateFrom,
    dateTo,
    inviteSource: inviteSourceFilter,
    cid: cidFilter,
  });
  const openFilterDraft = () => setFilterDraft({
    status: statusFilter,
    jobVersion: selectedJobVersion,
    assessmentId: selectedAssessmentId,
    assessmentVersion: selectedAssessmentVersion,
    roundFilters,
    dateFrom,
    dateTo,
    inviteSource: inviteSourceFilter,
    cid: cidFilter,
  });
  /* The draft's scope, on the same rules as `effectiveJobVersion`,
     `assessmentOptions`, `effectiveAssessmentId`, `assessmentVersionOptions` and
     `effectiveAssessmentVersion` above — so picking a job version in the popup
     narrows the Assessment and Assessment Version choices before Apply. */
  const draftScope = useMemo(() => {
    const jobVersion: 'all' | number =
      filterDraft.jobVersion !== 'all'
      && jobVersionsLoaded
      && !jobVersionScopes.some(scope => scope.versionNumber === filterDraft.jobVersion)
        ? 'all'
        : filterDraft.jobVersion;
    const jobIds = jobVersion === 'all'
      ? [...new Set(jobVersionScopes.flatMap(scope => scope.assessmentIds))]
      : jobVersionScopes.find(scope => scope.versionNumber === jobVersion)?.assessmentIds ?? [];
    const options = jobIds
      .map(id => ({
        id,
        title: assessmentTitleByAssessmentId.get(id) || 'Untitled assessment',
        version: assessmentVersionByAssessmentId.get(id) ?? null,
      }))
      .sort((a, b) => a.title.localeCompare(b.title) || (a.version ?? 0) - (b.version ?? 0));
    const assessmentId: 'all' | string =
      portaled
        ? 'all'
        : filterDraft.assessmentId !== 'all' && jobVersionsLoaded && !jobIds.includes(filterDraft.assessmentId)
          ? 'all'
          : filterDraft.assessmentId;
    const versions = new Set<number>();
    for (const id of assessmentId === 'all' ? jobIds : jobIds.filter(id => id === assessmentId)) {
      const version = assessmentVersionByAssessmentId.get(id);
      if (version != null) versions.add(version);
    }
    const versionOptions = [...versions].sort((a, b) => a - b);
    const assessmentVersion: 'all' | number =
      filterDraft.assessmentVersion !== 'all' && jobVersionsLoaded && !versionOptions.includes(filterDraft.assessmentVersion)
        ? 'all'
        : filterDraft.assessmentVersion;
    return { jobVersion, assessmentOptions: options, assessmentId, assessmentVersionOptions: versionOptions, assessmentVersion };
  }, [filterDraft, jobVersionsLoaded, jobVersionScopes, assessmentTitleByAssessmentId, assessmentVersionByAssessmentId, portaled]);

  /* What the toolbar's Reset clears: search, Status and every panel filter,
     with the three scopes back to All Versions / All Assessments. */
  const clearAllFilters = () => {
    setSelectedJobVersion(portaled ? scopedJobVersion.current : 'all');
    setSelectedAssessmentId('all');
    setSelectedAssessmentVersion('all');
    setSelectedRows([]);
    setRoundFilters({});
    setSearchQuery('');
    setStatusFilter('all');
    setPassFailFilter('all');
    setDateFrom('');
    setDateTo('');
    setInviteSourceFilter('all');
    setCidFilter('');
    setCurrentPage(1);
  };

  /** The assessments whose results the current selection covers. */
  const scopedAssessmentIds = useMemo(() => {
    if (effectiveAssessmentVersion === 'all') return assessmentScopedIds;
    /* Narrowed by the assessments' own versions rather than by filtering rows
       after the fact: the scope IS the set of assessments fetched, so the stat
       cards, the tally, the export and the table all answer for the same
       selection — exactly as they do for the job version. */
    return assessmentScopedIds.filter(
      id => assessmentVersionByAssessmentId.get(id) === effectiveAssessmentVersion,
    );
  }, [assessmentScopedIds, assessmentVersionByAssessmentId, effectiveAssessmentVersion]);

  /* A stable dependency for the results fetch: the effect must re-run when the
     scope's CONTENTS change, not every time the memo mints a new array. */
  const scopeKey = scopedAssessmentIds.join(',');


  /* Out-of-order replies are the other way a version switch shows stale rows:
     All Versions fans out over more assessments than one version does, so a
     slow "all" can land after the fast "V2" that replaced it. Only the newest
     request is allowed to write. */
  const resultsRequestRef = useRef(0);

  // Persist the list's view state + scroll so returning from a candidate's
  // details lands the recruiter exactly where they left off. Keyed per
  // assessment so different assessments keep independent filters/scroll.
  /* Its own snapshot when embedded: the tab and the full route are two places
     the same assessment's results are read, each inside a different scroll
     container, so sharing one key would have the tab restore the route's scroll
     offset into a page that is nothing like it. */
  const persistKey = `assessment-results:${assessmentId}${embedded ? ':embedded' : ''}`;
  const rootRef = useScrollRestoration<HTMLDivElement>(persistKey, !isLoading, [pageView]);
  const listStateRestored = useListStatePersistence(
    persistKey,
    { pageView, statusFilter, searchQuery, sortField, sortDirection, currentPage, pageSize, passFailFilter, dateFrom, dateTo, roundFilters, selectedJobVersion, selectedAssessmentId, selectedAssessmentVersion, inviteSourceFilter, cidFilter },
    (s) => {
      /* Arriving on Total Candidates (`openOnTotalCandidates`) keeps that view,
         every status and page 1 over the snapshot — see the prop. */
      /* Everything else restores as before. The job version does not when the
         link named one: the snapshot is for "I opened a candidate and came
         back", while a Results button that named its scope has just asked for
         a specific job version — or for all of them — and restoring the last
         visit's selection over it would answer the wrong question. */
      if (!namesJobVersionScope && (s.selectedJobVersion === 'all' || typeof s.selectedJobVersion === 'number')) {
        setSelectedJobVersion(s.selectedJobVersion);
      }
      /* And not when the link named an assessment version either, for exactly
         the same reason: the Results icon has just asked for one revision — or
         the Job List row for all of them — and the last visit's selection would
         answer a different question. */
      if (!namesAssessmentVersionScope && (s.selectedAssessmentVersion === 'all' || typeof s.selectedAssessmentVersion === 'number')) {
        setSelectedAssessmentVersion(s.selectedAssessmentVersion);
      }
      /* The assessment follows the job version's rule: a link that named a job
         version scope asked for that whole version, not last visit's pick. */
      if (!namesJobVersionScope && !namesAssessmentVersionScope && typeof s.selectedAssessmentId === 'string') {
        setSelectedAssessmentId(s.selectedAssessmentId);
      }
      if (!openOnTotalCandidates && typeof s.statusFilter === 'string') setStatusFilter(s.statusFilter as typeof statusFilter);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.sortField === 'string') setSortField(s.sortField as typeof sortField);
      if (s.sortDirection === 'asc' || s.sortDirection === 'desc') setSortDirection(s.sortDirection);
      if (typeof s.passFailFilter === 'string') setPassFailFilter(s.passFailFilter as typeof passFailFilter);
      if (typeof s.dateFrom === 'string') setDateFrom(s.dateFrom);
      if (typeof s.dateTo === 'string') setDateTo(s.dateTo);
      if (s.roundFilters && typeof s.roundFilters === 'object') setRoundFilters(s.roundFilters as typeof roundFilters);
      if (typeof s.inviteSourceFilter === 'string') setInviteSourceFilter(s.inviteSourceFilter);
      if (typeof s.cidFilter === 'string') setCidFilter(s.cidFilter);
      if (typeof s.pageSize === 'number' && s.pageSize > 0) setPageSize(s.pageSize);
      // The page last, after everything that narrows the list.
      if (!openOnTotalCandidates && typeof s.currentPage === 'number') setCurrentPage(s.currentPage);
    },
  );

  /* Fetch the results of every assessment in scope and merge them.
     The server-side filters still go out with each request — one per scoped
     assessment, in parallel — so search, status, pass/fail and the date range
     are answered by the backend exactly as before. What moved to the client is
     PAGING: a page of a merged set cannot be asked for per assessment, so each
     request asks for the whole (filtered) set and the table pages over it. */
  /* Bumped by the poll / tab-focus effect below so newly sent invitations show
     without a manual page refresh. `silentRefreshRef` keeps those background
     refetches from flashing the fetching state. */
  const [refreshTick, setRefreshTick] = useState(0);
  const silentRefreshRef = useRef(false);
  useEffect(() => {
    const bump = () => {
      if (document.visibilityState !== 'visible') return;
      silentRefreshRef.current = true;
      setRefreshTick((t) => t + 1);
    };
    const timer = window.setInterval(bump, 10000);
    document.addEventListener('visibilitychange', bump);
    window.addEventListener('focus', bump);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', bump);
      window.removeEventListener('focus', bump);
    };
  }, []);

  useEffect(() => {
    /* Wait for the scope. Fetching this assessment first and the job's other
       versions a moment later is precisely the flicker the selector must not
       have. */
    if (!jobVersionsLoaded) return;
    const requestId = ++resultsRequestRef.current;
    const fetchResults = async () => {
      if (!initialLoadDone.current) {
        setIsLoading(true);
      } else if (!silentRefreshRef.current) {
        setIsFetching(true);
      }
      const silent = silentRefreshRef.current;
      silentRefreshRef.current = false;
      try {
        const params: any = {
          page: 1,
          page_size: RESULTS_FETCH_PAGE_SIZE,
        };

        if (searchQuery.trim()) {
          params.search = searchQuery.trim();
        }

        /* NOT `status_filter`. The status is filtered in the browser instead —
           see `filteredCandidates` — because the summary cards are counted from
           what this fetch returns.
           Sent to the server, picking the In Progress card narrowed the fetch to
           in-progress attempts, and then every card recounted that narrowed set:
           Total Candidates fell from 4 to 0 beside an In Progress card reading 0,
           and Completed and Not Started emptied with it. The cards describe the
           CONTEXT (this job, job version or assessment); only the table is meant
           to answer the status selection. Keeping the whole set here is what lets
           the four counts stay put while the rows below narrow — and it makes a
           card click instant, since there is nothing to refetch. */

        if (passFailFilter === 'pass') {
          params.passed = true;
        } else if (passFailFilter === 'fail') {
          params.passed = false;
        }

        // Date range filter — append time so FastAPI parses as valid datetime
        if (appliedDateFrom) params.date_from = `${appliedDateFrom}T00:00:00`;
        if (appliedDateTo) params.date_to = `${appliedDateTo}T23:59:59`;

        const responses = await Promise.all(
          scopedAssessmentIds.map(id =>
            assessmentService
              .listResults(id, params)
              .then(response => ({ id, response }))
              /* One assessment being unavailable must not empty the page —
                 the rest of the job's versions still list. */
              .catch(error => {
                console.warn('[TalentFlow] Failed to load results for an assessment in scope:', error);
                return { id, response: null };
              }),
          ),
        );
        // A reply from a selection the user has already moved off must not land.
        if (requestId !== resultsRequestRef.current) return;

        // A job version with no assessments has no results — an empty table,
        // not the previous selection's rows left standing.
        if (responses.length === 0) {
          setCandidateResults([]);
          setApiStats({ completed_count: 0, in_progress_count: 0, pending_count: 0, average_score: null });
        } else {
          // Every attempt of a re-shared candidate is listed (earlier ones tagged, not counted).
          const mapped: CandidateResult[] = responses.flatMap(({ id: sourceAssessmentId, response }) => (response?.items ?? []).map((item: any) => {
            const scoringStatus: string = item.scoring_status || 'pending';
            let status: 'Completed' | 'In Progress' | 'Terminated' | 'Pending' = 'Completed';
            if (item.status === 'pending') {
              status = 'Pending';
            } else if (item.status === 'terminated') {
              // Proctoring termination / walk-out: a terminal state, never
              // scored. Showing "In Progress" made it look still live.
              status = 'Terminated';
            } else if (item.status === 'in_progress') {
              status = 'In Progress';
            } else if (item.status === 'completed') {
              // Attempt done — but only show Completed once AI scoring is also done
              status = scoringStatus === 'completed' ? 'Completed' : 'In Progress';
            }

            // Hide scores while AI scoring is still running.
            // Round at the data source so every render site (table cells,
            // mobile card view, hover popovers, exports) shows the same
            // whole-number percentage. Recruiters were seeing 69.23% on the
            // Results page and 69% in the Track Invites popup; rounding here
            // keeps it consistent everywhere.
            const scoringDone = scoringStatus === 'completed';
            const tech_score = scoringDone && item.technical_score != null ? toOneDecimalScore(item.technical_score) : undefined;
            const coding_score = scoringDone && item.coding_score != null ? toOneDecimalScore(item.coding_score) : undefined;
            const hr_score = scoringDone && item.hr_score != null ? toOneDecimalScore(item.hr_score) : undefined;

            let duration = '-';
            if (item.time_spent_seconds && item.time_spent_seconds > 0) {
              const minutes = Math.floor(item.time_spent_seconds / 60);
              const seconds = item.time_spent_seconds % 60;
              if (minutes > 0) {
                duration = `${minutes}m ${seconds}s`;
              } else {
                duration = `${seconds}s`;
              }
            } else if (status === 'Pending') {
              duration = '-';
            } else if (status === 'In Progress') {
              duration = 'In Progress';
            } else if (status === 'Terminated') {
              duration = '-';
            }

            return {
              id: item.id || item.invitation_id,  // Use invitation_id for pending
              invitation_id: item.invitation_id,
              candidateDisplayId: item.candidate_display_id,
              reshareCount: item.reshare_count ?? 0,
              attemptNumber: item.attempt_number ?? null,
              isPreviousAttempt: !!item.is_previous_attempt,
              name: item.candidate_name || 'Unknown',
              email: item.candidate_email || '',
              phone: item.candidate_phone || '',
              // How the candidate was actually invited — resume_id is stored
              // only for invites sent from a resume. See assessmentInviteSource.
              resumeId: item.resume_id || undefined,
              inviteSource: item.resume_id ? 'resume' : 'email',
              score: scoringDone ? Number(item.overall_score) || 0 : 0,
              totalScore: 100,
              percentage: scoringDone ? Number(item.overall_score) || 0 : 0,
              tech_score,
              coding_score,
              hr_score,
              review_rounds: scoringDone ? item.review_rounds ?? [] : [],
              status,
              scoring_status: scoringStatus,
              scoring_error: item.scoring_error ?? null,
              sent_at: item.sent_at || undefined,
              started_at: item.started_at || undefined,
              completed_at: item.completed_at || undefined,
              created_at: item.created_at || undefined,
              timelineSource: {
                status: item.invitation_status,
                sent_at: item.sent_at,
                email_read_at: item.email_read_at,
                bounced_at: item.bounced_at,
                opened_at: item.opened_at,
                started_at: item.started_at,
                completed_at: item.completed_at,
                terminated_at: item.terminated_at,
                expires_at: item.expires_at,
                created_at: item.created_at,
                timeline: item.timeline || [],
              },
              completedDate: (() => {
                const dateStr = item.completed_at || item.started_at;
                if (!dateStr) return status === 'Pending' ? 'Not started' : 'N/A';
                return formatISTDate(dateStr);
              })(),
              duration,
              sections: [
                assessmentDetails?.technical_enabled && tech_score != null && {
                  name: 'Technical Section',
                  score: tech_score,
                  totalScore: 100,
                  percentage: tech_score,
                  questions: []
                },
                assessmentDetails?.coding_enabled && coding_score != null && {
                  name: 'Coding Section',
                  score: coding_score,
                  totalScore: 100,
                  percentage: coding_score,
                  questions: []
                }
              ].filter(Boolean) as SectionResult[],
              round: 1,
              roundName: 'Round 1',
              /* Which assessment this attempt came from. Rows can span the
                 job's versions, so every per-row call is addressed with this. */
              assessmentId: sourceAssessmentId,
              jobVersion: jobVersionByAssessmentId.get(sourceAssessmentId),
              /* Stamped per row like the job version beside it, from the same
                 assessment record — so under All Versions each row reports the
                 assessment revision its own candidate sat. */
              assessmentVersion: assessmentVersionByAssessmentId.get(sourceAssessmentId),
            };
            /* Results only: invited / in-progress candidates have no result to
               show — they live on the Invitation Status tab (the AI Interview
               Results tab lists Completed and Terminated only, too). */
          })).filter((c: CandidateResult) => c.status === 'Completed' || c.status === 'Terminated');

          /* Newest first, across the merged set — on the Candidate Results
             tab's own key (`resultOrderTime`: completed_at, else created_at),
             so a candidate sits in the same relative place on both. Attempts
             arrive grouped by assessment, and the column sort below is stable,
             so without a base order the rows of one version would sit in a
             block above another's whenever the sort key ties. */
          mapped.sort((a, b) => resultOrderTime(b) - resultOrderTime(a));
          setCandidateResults(mapped);

          /* Stats over the whole scoped set, from the mapped rows so
             "processing" attempts show as In Progress. The rows are the full
             filtered set now (paging is client-side), so these count every
             candidate in scope rather than the page's worth. */
          /* One count per candidate: earlier attempts of a re-shared candidate
             are listed but not counted. */
          const counted = mapped.filter((c: CandidateResult) => !c.isPreviousAttempt);
          const completed = counted.filter((c: CandidateResult) => c.status === 'Completed');
          setApiStats({
            completed_count: completed.length,
            in_progress_count: counted.filter((c: CandidateResult) => c.status === 'In Progress').length,
            pending_count: counted.filter((c: CandidateResult) => c.status === 'Pending').length,
            average_score: completed.length
              ? Math.round(completed.reduce((sum, c) => sum + c.percentage, 0) / completed.length)
              : null,
          });
        }
      } catch (error) {
        console.error('Failed to fetch assessment results:', error);
        if (requestId !== resultsRequestRef.current) return;
        if (!silent) {
          showErrorToast(error, "Couldn't load assessment results", {
            id: 'assessment-results-load',
            retry: () => setRefreshTick((t) => t + 1),
          });
        }
        setCandidateResults([]);
      } finally {
        if (requestId === resultsRequestRef.current) {
          setIsLoading(false);
          setIsFetching(false);
          initialLoadDone.current = true;
        }
      }
    };

    fetchResults();
    /* `statusFilter` is deliberately absent: it no longer goes to the server, so
       a status card click must not refetch — refetching is what replaced the
       full set the cards are counted from. */
  }, [jobVersionsLoaded, scopeKey, jobVersionByAssessmentId, assessmentVersionByAssessmentId, searchQuery, passFailFilter, appliedDateFrom, appliedDateTo, refreshTick]);

  /** What a result status reads as on screen.
   *
   *  'Pending' is the STORED value and stays one: it is what `statusFilter`
   *  compares against, what the summary card's drill-in passes, what gates the
   *  row from opening a result it has no attempt for, and what the API takes as
   *  `status_filter=pending`. Renaming the value would have had to be matched in
   *  every one of those places and in the backend. What changes is the reading —
   *  "Invited", the word Invite Status Tracking uses for the same state
   *  (invited, never begun). One constant, so the card, the badge and the
   *  filter option cannot drift apart. */
  const PENDING_STATUS_LABEL = 'Invited';
  const statusLabel = (status: CandidateResult['status']) =>
    status === 'Pending' ? PENDING_STATUS_LABEL : status;
  /* A result's status in the shared invite-status look (InviteStatusChip). */
  const RESULT_STATUS_KIND: Record<CandidateResult['status'], InviteStatusKind> = {
    Completed: 'completed', 'In Progress': 'in_progress', Terminated: 'terminated', Pending: 'invited',
  };
  /* Rows whose scoring retry was accepted — read "Scoring…" until the next
     10s refresh brings the fresh scoring_status. */
  const [retriedScoring, setRetriedScoring] = useState<Set<string>>(() => new Set());
  const canRetryScoring = isTenantAdmin || hasPermissionCode('assessments:review');
  const resultStatusChip = (status: CandidateResult['status'], candidate?: CandidateResult) => {
    const chip = <InviteStatusChip kind={RESULT_STATUS_KIND[status] ?? 'other'} label={statusLabel(status)} />;
    if (!candidate || candidate.scoring_status !== 'error' || status === 'Terminated' || status === 'Pending') return chip;
    return (
      <span className="inline-flex flex-col items-start gap-1">
        {chip}
        <ScoringStatusChip
          status={retriedScoring.has(candidate.id) ? 'processing' : 'error'}
          error={candidate.scoring_error}
          assessmentId={candidate.assessmentId}
          resultId={candidate.id}
          canRetry={canRetryScoring}
          onRetried={() => {
            setRetriedScoring(prev => new Set(prev).add(candidate.id));
            silentRefreshRef.current = true;
            setRefreshTick((t) => t + 1);
          }}
        />
      </span>
    );
  };

  const formatTimelineDate = (dateStr: string | undefined) => {
    if (!dateStr) return '';
    // Timeline shows precise event times (incl. seconds) for assessment timing.
    return formatISTWithSeconds(dateStr);
  };

  const getTimelineSummary = (candidate: CandidateResult) => {
    const entries = timelineEvents(candidate.timelineSource).map(
      ({ label, at }) => `${label}: ${formatTimelineDate(at)}`
    );
    return entries.length ? entries.join(' | ') : '-';
  };

  // canDownloadPDF: the role's Download Report permission (2026-11-10) — it was
  // accepted but never read, so Viewer could download every report here.
  const canDownloadResultPdf = (candidate: CandidateResult): boolean => {
    return canDownloadPDF && candidate.status === 'Completed' && candidate.scoring_status === 'completed';
  };

  const handleDeleteResult = async (resultId: string, candidateName: string) => {
    if (!await dialog.confirm({
      title: 'Delete Result',
      message: 'Are you sure you want to delete this result?\nThis action cannot be undone.',
      variant: 'delete',
      confirmText: 'Delete Result',
      item: { label: 'CANDIDATE RESULT', name: candidateName },
      warningNote: 'Deleting this result will permanently remove it and cannot be restored.',
    })) {
      return;
    }
    setIsDeleting(resultId);
    try {
      const deletedCandidate = candidateResults.find(c => c.id === resultId);
      // The row's own assessment — rows can span the job's versions.
      await assessmentService.deleteResult(deletedCandidate?.assessmentId ?? assessmentId, resultId);
      setCandidateResults(prev => prev.filter(c => c.id !== resultId));
      if (deletedCandidate) {
        setApiStats(prev => ({
          ...prev,
          completed_count: Math.max(0, prev.completed_count - (deletedCandidate.status === 'Completed' ? 1 : 0)),
          in_progress_count: Math.max(0, prev.in_progress_count - (deletedCandidate.status === 'In Progress' ? 1 : 0)),
          pending_count: Math.max(0, prev.pending_count - (deletedCandidate.status === 'Pending' ? 1 : 0)),
        }));
      }
      toast.success(`Result for ${candidateName} deleted successfully.`);
    } catch (error: any) {
      console.error('Failed to delete result:', error);
      showErrorToast(error, `Couldn't delete the result for ${candidateName}`);
    } finally {
      setIsDeleting(null);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      // The rows on screen — the header checkbox is checked against this page.
      setSelectedRows(paginatedCandidates.map(c => c.id));
    } else {
      setSelectedRows([]);
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedRows(prev => [...prev, id]);
    } else {
      setSelectedRows(prev => prev.filter(rowId => rowId !== id));
    }
  };

  // AS-25: Handle PDF download for individual candidate result
  const handleDownloadPDF = async (candidateId: string, candidateDisplayId?: string) => {
    if (downloadingPDF) return;

    const candidate = candidateResults.find(c => c.id === candidateId);
    if (!candidate || !canDownloadResultPdf(candidate)) {
      toast.error('PDF is available only after scoring is completed.');
      return;
    }

    setDownloadingPDF(candidateId);
    try {
      // The row's own assessment — rows can span the job's versions.
      const blob = await assessmentService.exportPDF(candidate.assessmentId, candidateId);

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeIdentifier = candidateDisplayId?.replace(/[^a-zA-Z0-9]/g, '_') || `CID_${candidateId.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const safeJdTitle = jdTitle?.replace(/[^a-zA-Z0-9]/g, '_') || 'Assessment';
      const pdfTimestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.download = `${safeIdentifier}_${safeJdTitle}_${pdfTimestamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download PDF:', error);
      showErrorToast(error, "Couldn't download the PDF report", {
        retry: () => handleDownloadPDF(candidateId, candidateDisplayId),
      });
    } finally {
      setDownloadingPDF(null);
    }
  };

  /* AS-26: bulk PDF download as ZIP. Asked first (the Resume Database ZIP's
     confirm); Continue closes it and the progress runs in a toast, not in
     the button / Actions menu. */
  const [confirmBulkPdfOpen, setConfirmBulkPdfOpen] = useState(false);
  const openBulkPdfConfirm = () => {
    if (downloadingBulkPDF || selectedRows.length === 0) return;
    if (!candidateResults.some(c => selectedRows.includes(c.id) && canDownloadResultPdf(c))) {
      toast.error('Select at least one fully scored result to download PDFs.');
      return;
    }
    setConfirmBulkPdfOpen(true);
  };
  const handleDownloadBulkPDFs = async () => {
    setConfirmBulkPdfOpen(false);
    if (downloadingBulkPDF || selectedRows.length === 0) return;

    const eligibleCandidates = candidateResults.filter(c => selectedRows.includes(c.id) && canDownloadResultPdf(c));
    if (eligibleCandidates.length === 0) {
      toast.error('Select at least one fully scored result to download PDFs.');
      return;
    }
    const skipped = selectedRows.length - eligibleCandidates.length;

    setDownloadingBulkPDF(true);
    toast.loading(`Preparing ${eligibleCandidates.length} PDF report${eligibleCandidates.length === 1 ? '' : 's'}…`, {
      id: 'bulk-pdfs',
      description: 'You can keep working — the ZIP downloads when ready.',
    });
    try {
      /* The endpoint takes result ids belonging to ONE assessment, and a
         selection can span the job's versions — so the rows are grouped by the
         assessment they came from and each group asked for its own archive.
         A selection within one version is a single request, exactly as before. */
      const byAssessment = new Map<string, string[]>();
      for (const candidate of eligibleCandidates) {
        const ids = byAssessment.get(candidate.assessmentId) ?? [];
        ids.push(candidate.id);
        byAssessment.set(candidate.assessmentId, ids);
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const safeJd = jdTitle?.replace(/[^a-zA-Z0-9]/g, '_') || assessmentTitle.replace(/\s+/g, '_');

      for (const [sourceAssessmentId, resultIds] of byAssessment) {
        const blob = await assessmentService.exportResultsBulkPDFs(sourceAssessmentId, resultIds);

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        /* One archive per job version when the selection spans several, named
           for it so the recruiter can tell them apart. */
        const version = jobVersionByAssessmentId.get(sourceAssessmentId);
        const versionSuffix = byAssessment.size > 1 && version != null ? `_v${version}` : '';
        link.download = `${safeJd}${versionSuffix}_Reports_${timestamp}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      }
      toast.success(
        `Downloaded ${eligibleCandidates.length} PDF report${eligibleCandidates.length === 1 ? '' : 's'}`
        + (skipped > 0 ? `. ${skipped} result${skipped === 1 ? ' was' : 's were'} skipped — scoring is not completed yet.` : '.'),
        { id: 'bulk-pdfs', description: undefined },
      );
      // Download done — clear the selection (hides the bulk bar); no reload.
      setSelectedRows([]);
    } catch (error) {
      console.error('Failed to download bulk PDFs:', error);
      showErrorToast(error, "Couldn't download the PDF reports", { id: 'bulk-pdfs', retry: handleDownloadBulkPDFs });
    } finally {
      setDownloadingBulkPDF(false);
    }
  };

  /** The server-side filters an export carries, as the endpoint takes them. */
  type ExportFilters = {
    search?: string;
    status_filter?: string;
    passed?: boolean;
    result_ids?: string[];
    status?: string;
    date_from?: string;
    date_to?: string;
    cid?: string;
  };

  /**
   * Download an export of the current scope.
   *
   * The endpoint exports ONE assessment, and under All Versions the table's
   * rows come from several — so the export is asked per assessment and the
   * files named for their job version. A scope of one assessment is a single
   * file with the name it has always had, which is every scope that existed
   * before the Job Version selector.
   *
   * `null` for a group's ids means "everything this assessment has that the
   * filters match"; a list of ids pins the export to exactly those rows.
   */
  const downloadScopedExport = async (
    groups: Map<string, string[] | null>,
    baseFilters: ExportFilters,
    fileLabel: string,
    /** The Export popup's ticked columns, in its order. */
    enabledColumnIds: string[],
  ) => {
    const sorting = { sort_by: sortField, sort_order: sortDirection };
    const extension = selectedFormat === 'csv' ? 'csv' : 'xlsx';
    const stamp = new Date().toISOString().slice(0, 10);

    for (const [sourceAssessmentId, resultIds] of groups) {
      const filters: ExportFilters = { ...baseFilters };
      if (resultIds) filters.result_ids = resultIds;

      const blob = await assessmentService.exportResults(
        sourceAssessmentId,
        selectedFormat,
        false,
        enabledColumnIds,
        filters,
        sorting
      );

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const version = jobVersionByAssessmentId.get(sourceAssessmentId);
      const versionSuffix = groups.size > 1 && version != null ? `_v${version}` : '';
      link.download = `${assessmentTitle.replace(/\s+/g, '_')}${versionSuffix}_${fileLabel}_${stamp}.${extension}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    }
  };


  const handleExportAllFiltered = async (columnIds: string[]) => {
    if (isExporting || !canExportAssessments) return;
    setIsExporting(true);
    const _toastId = toast.loading('Preparing export of all filtered results…');
    try {
      /* The file holds exactly what the table shows: the table lists
         Completed and Terminated only, so "All" exports those two, and every
         filter on screen (dates, CID too) goes with it. */
      const filters: ExportFilters = {};
      if (searchQuery.trim()) filters.search = searchQuery.trim();
      filters.status = statusFilter === 'all' ? 'completed,terminated' : statusFilter.toLowerCase().replace(' ', '_');
      if (passFailFilter === 'pass') filters.passed = true;
      else if (passFailFilter === 'fail') filters.passed = false;
      if (appliedDateFrom) filters.date_from = `${appliedDateFrom}T00:00:00`;
      if (appliedDateTo) filters.date_to = `${appliedDateTo}T23:59:59`;
      if (cidFilter.trim()) filters.cid = cidFilter.trim();

      /* Invite source is filtered here in the browser on a label the export
         endpoint doesn't take, so with it on, pin the export to the rows shown. */
      let groups: Map<string, string[] | null> = new Map(scopedAssessmentIds.map(id => [id, null]));
      if (inviteSourceFilter !== 'all') {
        groups = new Map();
        for (const candidate of filteredCandidates) {
          const ids = groups.get(candidate.assessmentId) ?? [];
          ids.push(candidate.id);
          groups.set(candidate.assessmentId, ids);
        }
        if (groups.size === 0) {
          toast.info('No results match the current filters.', { id: _toastId });
          return;
        }
      }

      /* Every assessment in scope, each exporting everything the filters
         match — which under All Versions is the whole job, not just the
         version the page was opened on. */
      await downloadScopedExport(groups, filters, 'AllResults', columnIds);

      const formatName = selectedFormat === 'csv' ? 'CSV' : 'Excel';
      toast.success(`${filteredCandidates.length} filtered result${filteredCandidates.length === 1 ? '' : 's'} exported to ${formatName}`, { id: _toastId });
      setShowExportModal(false);
      // Export done — clear any selection (hides the bulk bar); no reload.
      setSelectedRows([]);
    } catch (error) {
      console.error('Failed to export all results:', error);
      const msg = error instanceof Error ? error.message : '';
      if (/permission|forbidden|403/i.test(msg)) {
        showErrorToast(error, "Couldn't export results", { id: _toastId, description: EXPORT_DENIED_REASON });
      } else {
        showErrorToast(error, "Couldn't export results", {
          id: _toastId,
          retry: () => handleExportAllFiltered(columnIds),
        });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const passingThreshold = assessmentDetails?.passing_threshold ?? 70;

  /* The overall score a card shows: only once the attempt is completed AND
     scored, so an unscored attempt reads as a dash rather than 0%. Its
     Pass / Fail is the card's own, against `passingThreshold`. */
  const getMobileOverallScore = (candidate: CandidateResult) => {
    if (candidate.status !== 'Completed' || candidate.scoring_status !== 'completed') return null;
    if (candidate.review_rounds?.length) return null;
    return candidate.percentage;
  };

  /* The row ⋮ (View Result, Create / Send, Download PDF Report) — one
     renderer for the list table, the grid cards and the phone / tablet list
     cards, so all three offer the same actions. */
  /* Inside the Job Openings module the phone list uses the shared JD-style record card. */
  const recordCardVariant = useMobileRecordCardVariant();

  const renderRowMenu = (candidate: CandidateResult) => (
      <DropdownMenu mobileSheet>
        <DropdownMenuTrigger asChild>
          <IconButton bare label={`Actions for ${candidate.name || 'candidate'}`} tooltip="Actions"
            type="button"
            className="tf-kebab-btn"
          >
            <MoreVertical className="w-4 h-4" />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={portaled ? ROW_MENU_CONTENT_CLASS : onOpenInviteDialog ? 'w-56' : 'w-48'}>
          <DropdownMenuItem className={portaled ? ROW_MENU_ITEM_CLASS : 'gap-2'} disabled={candidate.status === 'Pending'} onClick={() => viewCandidateDetails(candidate)}>
            <Eye className="w-4 h-4 text-menu-icon-view" />
            <span className={MENU_ITEM_SCALE_CLASS}>View Details</span>
          </DropdownMenuItem>
          {/* Create / Send Assessment | AI Interview — the Scored
              Resumes row's invite entries, between View Details
              and Download (that row's order), for this row's
              candidate. */}
          {onOpenInviteDialog && !candidate.isPreviousAttempt && (
            <>
              <DropdownMenuSeparator className="my-1 bg-gray-100" />
              <RowInviteItems
                onInvite={(kind) => onOpenInviteDialog(kind, [{
                  id: candidate.resumeId || candidate.id,
                  name: candidate.name,
                  email: candidate.email,
                  phone: candidate.phone,
                  resumeId: candidate.resumeId,
                }])}
              />
              <DropdownMenuSeparator className="my-1 bg-gray-100" />
            </>
          )}
          <DropdownMenuItem
            className={portaled ? ROW_MENU_ITEM_CLASS : 'gap-2'}
            disabled={downloadingPDF === candidate.id || !canDownloadResultPdf(candidate)}
            title={!canDownloadPDF ? "You can view this result, but your role can't download the report" : undefined}
            onClick={() => handleDownloadPDF(candidate.id, candidate.candidateDisplayId)}
          >
            {downloadingPDF === candidate.id ? (
              <Loader2 className="w-4 h-4 animate-spin text-menu-icon-download" />
            ) : (
              <Download className="w-4 h-4 text-menu-icon-download" />
            )}
            <span className={MENU_ITEM_SCALE_CLASS}>Download PDF Report</span>
          </DropdownMenuItem>
          {!candidate.isPreviousAttempt && UNIT_USED_STATUSES.has(candidate.status) && candidate.invitation_id && (
            <DropdownMenuItem
              className={`${portaled ? ROW_MENU_ITEM_CLASS : 'gap-2'} ${!canInviteRows ? 'text-gray-400 cursor-not-allowed opacity-60' : ''}`}
              aria-disabled={!canInviteRows}
              title={!canInviteRows ? "You can view invitations, but your role can't re-share them" : 'Give this candidate a new invitation with new questions'}
              onClick={(e) => !canInviteRows ? e.preventDefault() : setReshareTarget({
                id: candidate.invitation_id,
                candidate_name: candidate.name,
                candidate_email: candidate.email,
                _assessment_id: candidate.assessmentId,
              })}
            >
              <RefreshCw className="w-4 h-4 text-menu-icon-share" />
              <span className={MENU_ITEM_SCALE_CLASS}>Re-share</span>
            </DropdownMenuItem>
          )}
          {!candidate.isPreviousAttempt && UNIT_USED_STATUSES.has(candidate.status) && candidate.email && (
            <>
              <DropdownMenuSeparator className="my-1 bg-gray-100" />
              <DropdownMenuItem
                className={`${portaled ? ROW_MENU_ITEM_CLASS : 'gap-2'} ${!canFileDispute ? 'text-gray-400 cursor-not-allowed opacity-60' : ''}`}
                aria-disabled={!canFileDispute}
                title={!canFileDispute ? NO_UNIT_REFUND_PERMISSION : 'Ask for the unit back if the assessment failed because of a platform problem'}
                onClick={(e) => !canFileDispute ? e.preventDefault() : setDisputeTarget({
                  unitType: 'AS',
                  sessionId: candidate.id,
                  candidateEmail: candidate.email,
                  title: assessmentTitleByAssessmentId.get(candidate.assessmentId) || assessmentTitle || undefined,
                  label: candidate.name || candidate.email,
                })}
              >
                <Shield className={`w-4 h-4 ${canFileDispute ? 'text-menu-icon-secondary' : 'text-gray-500'}`} />
                <span className={MENU_ITEM_SCALE_CLASS}>Request unit refund</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
  );


  // Reset to page 1 when filters change (MUST be before any early returns) —
  // but not when the saved ones are put back on return from a candidate, which
  // would throw the restored page away (see the hook).
  useResetPageOnChange(
    [searchQuery, statusFilter, passFailFilter, roundFilters, dateFrom, dateTo, selectedJobVersion, selectedAssessmentId, selectedAssessmentVersion, inviteSourceFilter, cidFilter],
    () => setCurrentPage(1),
    listStateRestored,
  );

  const displayResults = candidateResults;
  /* Nobody has sat this assessment yet (not a filter miss): the toolbar is
     hidden and only the empty state with its CTA shows. The server applies
     some filters, so there is no unfiltered count — `isNarrowed` stands in. */
  const isTrulyEmpty = !isLoading && !isFetching && displayResults.length === 0 && !isNarrowed;
  /* Actions › Create / Send Assessment | AI Interview: the ticked candidates
     (one per email) into the invite popup — the host's (Job Details), else
     the shared one, for this job. */
  const inviteSelected = (kind: 'assessment' | 'interview') => {
    const seen = new Set<string>();
    const candidates: InviteCandidate[] = displayResults
      .filter((c) => selectedRows.includes(c.id) && c.email && !c.isPreviousAttempt)
      .filter((c) => { const k = c.email.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((c) => ({ id: c.resumeId || c.id, name: c.name, email: c.email, phone: c.phone, resumeId: c.resumeId }));
    if (onOpenInviteDialog) { onOpenInviteDialog(kind, candidates); return; }
    openInvite({
      kind,
      job: jdId ? { jdId, jdTitle: jdTitle || '', jdCode: jdShortId || undefined, versionNumber: jdVersion || undefined } : undefined,
      candidates,
      onSent: () => setSelectedRows([]),
    });
  };

  /* Report the table's record count (`totalItems`, set below) to the host.
     Runs after every render but only calls out when the number changes; the
     callback sits in a ref so an inline host function re-triggers nothing. */
  const totalItemsRef = useRef<number | null>(null);
  const reportedTotalRef = useRef<number | null>(null);
  const onTotalItemsChangeRef = useRef(onTotalItemsChange);
  onTotalItemsChangeRef.current = onTotalItemsChange;
  useEffect(() => {
    const total = isLoading ? null : totalItemsRef.current;
    if (total === null || total === reportedTotalRef.current) return;
    reportedTotalRef.current = total;
    onTotalItemsChangeRef.current?.(total);
  });

  if (isLoading) {
    return <AssessmentResultsSkeleton />;
  }

  // AS-23: Handle sort toggle
  /* Sorting, as the All Assessments table does it: the column headers sort,
     the default is newest first (the Candidate Results tab's order), and Clear
     Sort — shown only while the sort is off that default — puts back the sort
     and nothing else. */
  const isDefaultSort = sortField === 'date' && sortDirection === 'desc';
  const clearSort = () => {
    setSortField('date');
    setSortDirection('desc');
  };

  const handleSort = (field: 'name' | 'score' | 'status' | 'date') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      /* A new column opens in its most useful direction, the All Assessments
         rule: dates and scores largest-first, names and statuses A-Z. */
      setSortDirection(field === 'date' || field === 'score' ? 'desc' : 'asc');
    }
    // Note: Page reset handled by filter change effect above
  };

  // Server has already applied: search, status filter, pass/fail filter
  // Only apply client-side filters that server doesn't support (round-based percentage ranges)
  let filteredCandidates = displayResults;

  /* Status filtering (CLIENT-SIDE, moved off the request).
     What the status cards and the Status dropdown select. It narrows the ROWS
     only — `displayResults` above is the whole scoped set and stays that way,
     which is what the summary cards are counted from. Same comparison the counts
     below make, against the same stored values ('Pending' included — see
     `statusLabel`), so the card's number and the rows it opens cannot disagree. */
  if (statusFilter !== 'all') {
    filteredCandidates = filteredCandidates.filter(candidate => candidate.status === statusFilter);
  }

  // Invite Source / CID (CLIENT-SIDE) — the values the two columns print.
  if (inviteSourceFilter !== 'all') {
    filteredCandidates = filteredCandidates.filter(candidate => candidate.inviteSource === inviteSourceFilter);
  }
  const cidQuery = cidFilter.trim().toLowerCase();
  if (cidQuery) {
    filteredCandidates = filteredCandidates.filter(candidate => (candidate.candidateDisplayId || '').toLowerCase().includes(cidQuery));
  }

  // Round-based filtering with percentage ranges (CLIENT-SIDE ONLY)
  if (Object.keys(roundFilters).length > 0) {
    filteredCandidates = filteredCandidates.filter(candidate => {
      // Check if candidate meets ALL specified round filters (HR removed - only Tech and Coding)
      let meetsAllFilters = true;

      if (roundFilters.technical !== undefined && roundFilters.technical !== 'all') {
        const techScore = candidate.tech_score;
        if (techScore === undefined) {
          meetsAllFilters = false;
        } else {
          const range = roundFilters.technical;
          if (range === 'pass' && techScore < passingThreshold) {
            meetsAllFilters = false;
          } else if (range === 'fail' && techScore >= passingThreshold) {
            meetsAllFilters = false;
          } else if (range === '50-70' && !(techScore >= 50 && techScore < 70)) {
            meetsAllFilters = false;
          } else if (range === '70-90' && !(techScore >= 70 && techScore < 90)) {
            meetsAllFilters = false;
          } else if (range === '90+' && techScore < 90) {
            meetsAllFilters = false;
          }
        }
      }

      if (roundFilters.coding !== undefined && roundFilters.coding !== 'all') {
        const codingScore = candidate.coding_score;
        if (codingScore === undefined) {
          meetsAllFilters = false;
        } else {
          const range = roundFilters.coding;
          if (range === 'pass' && codingScore < passingThreshold) {
            meetsAllFilters = false;
          } else if (range === 'fail' && codingScore >= passingThreshold) {
            meetsAllFilters = false;
          } else if (range === '50-70' && !(codingScore >= 50 && codingScore < 70)) {
            meetsAllFilters = false;
          } else if (range === '70-90' && !(codingScore >= 70 && codingScore < 90)) {
            meetsAllFilters = false;
          } else if (range === '90+' && codingScore < 90) {
            meetsAllFilters = false;
          }
        }
      }

      return meetsAllFilters;
    });
  }

  // Client-side sort (applied to the whole scoped set, which is then paged)
  filteredCandidates = [...filteredCandidates].sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case 'name':
        comparison = a.name.localeCompare(b.name);
        break;
      case 'score':
        comparison = a.percentage - b.percentage;
        break;
      case 'status':
        comparison = a.status.localeCompare(b.status);
        break;
      case 'date':
        comparison = resultOrderTime(a) - resultOrderTime(b);
        break;
    }
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  /* Paged on the client: the rows are the merged, filtered results of every
     assessment in scope, which no single server page can express. */
  const totalItems = filteredCandidates.length;
  totalItemsRef.current = totalItems;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  /* A page number the current set can honour. A restored page, or one the user
     was on when a narrower Job Version was picked, can sit past the end — the
     table shows the last page rather than an empty one. */
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const paginatedCandidates = filteredCandidates.slice(pageStartIndex, pageStartIndex + pageSize);

  // Open a candidate's result details. Stores the visible (non-Pending) order
  // first so the details view can offer Prev/Next between candidates. Used by
  // the row/card click AND the View Details button.
  const viewCandidateDetails = (candidate: CandidateResult) => {
    // A Pending candidate was invited but never started, so no attempt record
    // exists and `candidate.id` is the invitation id (see the mapping above).
    // Passing that to the details route asks the API for a result that isn't
    // there, which came back as a bare "Result not found" console error.
    if (candidate.status === 'Pending') {
      toast.info('This candidate has not started the assessment yet');
      return;
    }
    try {
      /* Scoped to the candidate's own assessment: the details route pages
         Prev/Next within one assessment id, so a list spanning the job's
         versions would ask that assessment for attempts it does not have.
         Same rule the Assessments page's cross-assessment results tab uses. */
      sessionStorage.setItem('assessmentResultNavList', JSON.stringify(
        paginatedCandidates
          .filter(c => c.status !== 'Pending' && c.assessmentId === candidate.assessmentId)
          .map(c => ({ id: c.id, cid: c.candidateDisplayId || '' }))
      ));
    } catch { /* ignore quota errors */ }
    if (onViewCandidate) {
      onViewCandidate({
        id: candidate.id,
        assessmentId: candidate.assessmentId,
        name: candidate.name,
        candidateDisplayId: candidate.candidateDisplayId,
        assessmentVersion: candidate.assessmentVersion,
      });
      return;
    }
    /* The details route is the CANDIDATE's assessment, which under a widened
       version scope is not this page's. So this page names itself as the way
       back: its own path (the Results tab when embedded in an assessment's
       page) and its title — see resultReturnContext. */
    const returnTo = currentResultReturnTo(embedded ? 'results' : undefined);
    rememberResultReturn(returnTo);
    router.push(
      `/recruitment/assessments/${candidate.assessmentId}/results/details?candidate_id=${candidate.id}${candidate.candidateDisplayId ? `&cid=${encodeURIComponent(candidate.candidateDisplayId)}` : ''}`
      + resultReturnQuery(returnTo, assessmentTitle),
    );
  };

  /* No tint: the All Assessments header is the shell's own white (globals.css
     `.tf-table-shell thead th`). */
  const stickyHeaderClass = '';
  /* Embedded in Job Details the table takes the AI Talent Match table's cell
     padding, header rule and native checkbox; the standalone results page
     keeps the All Assessments table's own. */
  const cellPad = portaled ? 'px-4 py-3' : 'px-3 py-2.5';
  /* Embedded in Job Details the table follows the AI Talent Match table:
     these columns leave the main row for the row's expanded details panel
     (row click / ▾), so the table fits without a sideways scroll. */
  const DETAIL_COLUMN_IDS = ['timeline', 'inviteSource', 'phone', 'cid', 'jobVersion'];
  const DETAIL_COLUMN_LABEL: Record<string, string> = {
    timeline: 'Timeline', inviteSource: 'Invite Source', phone: 'Phone', cid: 'CID', jobVersion: 'Job Version',
  };
  /* JD ID and Job Title are not shown in Job Details (the page is that job). */
  const JOB_DETAILS_HIDDEN_COLUMN_IDS = ['jdId', 'jdTitle'];
  const inMain = (id: string) =>
    isColumnEnabled(id) && !(portaled && (DETAIL_COLUMN_IDS.includes(id) || JOB_DETAILS_HIDDEN_COLUMN_IDS.includes(id)));
  const detailColumnIds = portaled ? DETAIL_COLUMN_IDS.filter((id) => isColumnEnabled(id)) : [];
  const mainColumnCount = 2
    + ['candidate', 'status', 'assessmentVersion'].filter((id) => isColumnEnabled(id)).length
    + (isColumnEnabled('techScore') && assessmentDetails?.technical_enabled ? 1 : 0)
    + (isColumnEnabled('codingScore') && assessmentDetails?.coding_enabled ? 1 : 0);
  /* A row's Timeline cell — in the main row, or in its details panel. */
  const renderTimeline = (candidate: CandidateResult) => (
    <div className="flex min-w-0 flex-col gap-1 overflow-hidden" title={getTimelineSummary(candidate)}>
      {/* Same trail as Track Invites (Invited / System Check /
          Started / Completed …), from the shared builder. */}
      {timelineEvents(candidate.timelineSource, RESULTS_TIMELINE_LIMIT).map(({ label, at, Icon, tone }, i) => (
        <div key={`${label}-${i}`} className="flex min-w-0 items-center gap-2">
          <Icon className={`w-3 h-3 shrink-0 ${tone}`} />
          <span className="truncate">{label}: {formatTimelineDate(at)}</span>
        </div>
      ))}
      {timelineEvents(candidate.timelineSource, RESULTS_TIMELINE_LIMIT).length === 0 && (
        <div className="flex min-w-0 items-center gap-2">
          <Clock className="w-3 h-3 shrink-0 text-gray-500" />
          <span className="truncate">-</span>
        </div>
      )}
      {/* Duration is the Timeline's last line, not a column
          of its own — the AI Interview results' layout. */}
      {candidate.duration && candidate.duration !== '-' && (
        <div className="flex min-w-0 items-center gap-2">
          <Timer className="w-3 h-3 shrink-0 text-gray-500" />
          <span className="truncate"><span className="text-gray-500 dark:text-slate-500">Duration:</span> {candidate.duration}</span>
        </div>
      )}
      {/* The two latest events above; the whole trail
          behind View History. */}
      {hasMoreTimelineHistory(candidate.timelineSource, RESULTS_TIMELINE_LIMIT) && (
        <ViewHistoryButton onClick={() => setHistoryFor(candidate)} />
      )}
    </div>
  );
  /* The details panel's value for a moved column (the main row's cell content). */
  const renderDetailValue = (id: string, candidate: CandidateResult) => {
    switch (id) {
      case 'timeline':
        return <div className="tf-meta">{renderTimeline(candidate)}</div>;
      case 'inviteSource':
        return <InviteSourceValue inv={{ invite_source: candidate.inviteSource }} iconClassName="w-3.5 h-3.5" />;
      case 'phone':
        return candidate.phone || '-';
      case 'cid':
        return (
          <span className="inline-flex items-center whitespace-nowrap text-xs font-mono font-medium bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20 px-2 py-1 rounded">
            {candidate.candidateDisplayId || '-'}
          </span>
        );
      case 'jobVersion':
        return candidate.jobVersion != null ? <VersionPill kind="job" version={candidate.jobVersion} /> : <span className="tf-hint">—</span>;
      default:
        return null;
    }
  };
  const rowCheckboxClass = portaled
    ? 'rounded border-gray-300'
    : 'w-4 h-4 rounded border-gray-300 text-brand-blue focus:ring-brand-blue/40';
  /* Previous / Next open another results page. While Total Candidates is the
     list on screen, the link carries `view=total` so that page opens on Total
     Candidates too, rather than falling back to the bare cards. Any other
     card's list pages exactly as before. */
  const pagerViewQuery = pageView === 'list' && statusFilter === 'all' ? '?view=total' : '';

  return (
    /* The page frame — the app's standard padded white card on the results
       ROUTE, and nothing at all when embedded, where the host has already drawn
       one around this view. The nesting is kept either way so the content tree
       below is the one tree, never a second copy written for the tab. */
    <div ref={rootRef} className={embedded ? undefined : 'tf-page'}>
      <div className={embedded ? undefined : 'mx-auto w-full max-w-[1400px]'}>
        <div className={embedded ? undefined : 'tf-page-sheet'}>
          {/* Previous / Next assessment navigation rides inside the breadcrumb
              bar, as on job-details, so users can step through assessments
              without going back to the list — and without it scrolling away
              from the pinned crumb.

              Both are the HOST's when embedded: the details page has its own
              breadcrumb and its own pager over the same records, and a second
              pair inside its card would step two different ways at once. */}
          {!embedded && (
          <PageBreadcrumb
            className="mb-4 md:mb-6"
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'AI Assessments', href: '/recruitment/assessments' },
              // Name the assessment these results belong to, not just "Results".
              ...(assessmentTitle ? [{ label: assessmentTitle }] : [{ label: 'Results' }]),
            ]}
            actions={
              <RecordPager
                currentIndex={currentIndex}
                totalCount={totalCount}
                onPrev={prevId ? () => router.push(`/recruitment/assessments/${prevId}/results${pagerViewQuery}`) : undefined}
                onNext={nextId ? () => router.push(`/recruitment/assessments/${nextId}/results${pagerViewQuery}`) : undefined}
              />
            }
          />
          )}
          {!embedded && <PageHelp id="assessmentResults" title={PAGE_HELP.assessmentResults.title} tips={PAGE_HELP.assessmentResults.tips} guideHref="/help?article=evaluation" className="mb-4" />}
      {/* Header — empty in the Results tab (embedded, always the list), so it
          is not drawn there; its margin would only push the toolbar down. */}
      <div className={embedded && pageView === 'list' ? 'hidden' : 'mb-4 sm:mb-6'}>
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              {/* The job these results belong to: [JD-001] Backend Developer.
                  The page reports the JD across every version of it by default,
                  so the job — not the assessment the recruiter arrived through —
                  is what names it. The assessment itself stays on the
                  breadcrumb, and the two version scopes live with the search
                  field below, beside the filters they belong with.

                  Dropped when embedded: the host page's own header already
                  names this job, with the same badge, directly above the tab. */}
              {!embedded && (
              <div className="flex items-center gap-2 flex-wrap">
                {jdShortId && (
                  /* The app's one Job ID badge — see JobIdBadge. */
                  <JobIdBadge className="flex-shrink-0">{jdShortId}</JobIdBadge>
                )}
                <h1 className="tf-page-title min-w-0 tf-section-title truncate">
                  {jdTitle || assessmentTitle}
                </h1>
              </div>
              )}
              {/* Which scope the page is reading — the More Filters selectors'
                  own effective values, so it changes the moment they do:
                  All Versions → "Showing all JD versions", a version →
                  "Showing JD-Version VN"; beside it the assessment (or the
                  assessment version) in the same way. Wraps under itself on a
                  phone; the divider only shows while they share a line. */}
              {!embedded && (
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tf-body-secondary">
                  <span className="shrink-0">
                    {effectiveJobVersion === 'all' ? 'Showing all job versions' : `Showing JD-Version V${effectiveJobVersion}`}
                  </span>
                  {(showsAssessmentSelect || showsAssessmentVersionSelect) && (
                    <>
                      <span aria-hidden="true" className="hidden sm:inline h-3.5 w-px bg-gray-300" />
                      <span
                        className="min-w-0 max-w-full truncate"
                        title={selectedAssessmentOption?.title}
                      >
                        {selectedAssessmentOption
                          ? `Showing Assessment: ${selectedAssessmentOption.title}${
                              effectiveAssessmentVersion === 'all' && selectedAssessmentOption.version != null
                                ? ` (V${selectedAssessmentOption.version})`
                                : ''
                            }${effectiveAssessmentVersion !== 'all' ? ` · Assessment V${effectiveAssessmentVersion}` : ''}`
                          : effectiveAssessmentVersion !== 'all'
                            ? `Showing Assessment V${effectiveAssessmentVersion}`
                            : 'Showing all assessments'}
                      </span>
                    </>
                  )}
                </p>
              )}
            </div>
            {/* Outside the list view only: in the list, Download PDF and Export
                Results sit in the Candidate Results toolbar, after More
                Filters. The cards view has no toolbar, so it keeps them here. */}
            {pageView !== 'list' && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 flex-shrink-0">
              {/* AS-26: Bulk PDF Download Button — greyed (tooltip only) for users
                  without the batch-download permission; never hidden by RBAC. */}
              {selectedRows.length > 0 && (
                <Button
                  variant="primary"
                  onClick={canBatchDownload ? openBulkPdfConfirm : undefined}
                  aria-disabled={!canBatchDownload}
                  title={!canBatchDownload ? 'You do not have permission to download PDF reports' : undefined}
                  className={`whitespace-nowrap ${!canBatchDownload ? 'opacity-50 cursor-not-allowed' : ''}`}
                  icon={<Download className="w-4 h-4" />}
                >
                  <span className="hidden sm:inline">{`Download PDFs (${selectedRows.length})`}</span>
                  <span className="sm:hidden">{`PDFs (${selectedRows.length})`}</span>
                </Button>
              )}
              <Button
                variant="primary"
                onClick={openExportModal}
                disabled={totalItems === 0}
                aria-disabled={!canExportAssessments || totalItems === 0 || undefined}
                title={canExportAssessments ? (totalItems === 0 ? 'No results to export' : undefined) : EXPORT_DENIED_REASON}
                className={`whitespace-nowrap ${canExportAssessments && totalItems > 0 ? '' : 'opacity-60 cursor-not-allowed'}`}
                icon={<FileText className="w-4 h-4" />}
              >
                Export
              </Button>

            </div>
            )}
          </div>
        </div>
      </div>

      {/* The candidate list. The four stat cards that used to open it are
          gone; their status switch is the Status dropdown on the toolbar. */}
      <div>

        {pageView === 'list' && (
        <>
        {/* The candidate tally used to sit on a row of its own here, above the
            search bar, with nothing beside it. It now reads at the right of the
            "Candidate Results" heading it counts — see the table card's header
            below — which is where it says what it is without needing a row. */}

        {/* AS-23: Search and Filter Bar.
            One row, left to right: Search → More Filters → Columns →
            Download PDF → Export — the shared `ListToolbar`, as on the
            AI Interview results page and the Assessments tabs. Every filter the row used to
            hold (the two version scopes, Status, Result, the Tech / Coding
            score bands, the From / To dates) now opens in the More Filters
            panel under it; the Columns picker is its own button beside it.
            The panel's filters commit on its Apply (see `filterDraft`); Reset
            beside More Filters clears them.
            When `toolbarPortal` is set (the Job Details tab-navigation card
            slot), the whole block portals there with its card chrome dropped so
            it reads as the tab card's second row; otherwise inline as before.
            Hidden while the list is truly empty (`isTrulyEmpty`). */}
        {!isTrulyEmpty && (() => {
        /* The More Filters fields — every applicable one in its usual order.
           Embedded in Job Details Status leads (it moved here off the
           toolbar row, to make room for Invite), the date range is dropped,
           and the rest is capped at five. */
        /* One More Filters select. Standalone: the Job Openings (JD) page's
           SearchableSelect, so this panel reads like every other list's.
           Embedded in Job Details: the plain select in the AI Talent Match
           tab's chrome, as before. `allValue` is what "All" stores. */
        const filterSelect = ({
          id, label, value, onChange, options, allLabel, allValue = 'all', disabled = false,
        }: {
          id: string;
          label: string;
          value: string;
          onChange: (value: string) => void;
          options: { value: string; label: string }[];
          allLabel: string;
          allValue?: string;
          disabled?: boolean;
        }) => (
          <div key={id} className={filterFieldClass}>
            <label htmlFor={portaled ? id : undefined} className={filterLabelClass}>{label}</label>
            {portaled ? (
              <FilterSelect
                id={id}
                value={value}
                onChange={onChange}
                disabled={disabled}
                options={[{ value: allValue, label: allLabel }, ...options]}
                className="w-full sm:w-full data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 pl-3 sm:pl-3 pr-3 sm:pr-3 rounded-lg sm:rounded-lg hover:border-brand-blue/40 transition-colors text-sm text-black dark:text-slate-50"
              />
            ) : (
              <SearchableSelect
                value={value === allValue ? '' : value}
                onChange={(v) => onChange(v || allValue)}
                options={options}
                allLabel={allLabel}
                placeholder={allLabel}
                searchPlaceholder={`Search ${label.toLowerCase()}...`}
                ariaLabel={`Filter by ${label.toLowerCase()}`}
                disabled={disabled}
              />
            )}
          </div>
        );
        /* Each round's filter: Pass / Fail against `passingThreshold`, or a
           percentage band. */
        const scoreBands = [
          { value: 'pass', label: 'Pass' },
          { value: 'fail', label: 'Fail' },
          { value: '50-70', label: '50-70%' },
          { value: '70-90', label: '70-90%' },
          { value: '90+', label: '90%+' },
        ];
        const filterFields = [
          /* From and To as two fields, each in its own column, with
             DateField's shared chrome — as Posted From / Posted To on the
             Job Openings page. */
          !portaled && (
            <FilterRangeRow key="date-range">
              <div>
                <label className={filterLabelClass}>Submitted From</label>
                <DateField
                  id="assessment-results-date-from"
                  value={filterDraft.dateFrom}
                  max={filterDraft.dateTo || undefined}
                  onChange={(v) => setFilterDraft(d => ({ ...d, dateFrom: v }))}
                  aria-label="Submitted From"
                />
              </div>
              <div>
                <label className={filterLabelClass}>Submitted To</label>
                <DateField
                  id="assessment-results-date-to"
                  value={filterDraft.dateTo}
                  min={filterDraft.dateFrom || undefined}
                  onChange={(v) => setFilterDraft(d => ({ ...d, dateTo: v }))}
                  aria-label="Submitted To"
                />
              </div>
            </FilterRangeRow>
          ),
          /* Embedded: Status moved off the toolbar row into the panel, to
             make room for the Invite button there. */
          portaled && filterSelect({
            id: 'assessment-results-status-filter',
            label: 'Status',
            value: filterDraft.status,
            onChange: (v) => setFilterDraft(d => ({ ...d, status: v as typeof statusFilter })),
            options: [
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Completed', label: 'Completed' },
              { value: 'Terminated', label: 'Terminated' },
            ],
            allLabel: 'All Candidates',
          }),
          showsJobVersionSelect && filterSelect({
            id: 'assessment-results-job-version',
            label: 'Job Version',
            value: draftScope.jobVersion === 'all' ? 'all' : String(draftScope.jobVersion),
            onChange: (v) => setFilterDraft(d => ({ ...d, jobVersion: v === 'all' ? 'all' : Number(v) })),
            options: jobVersionScopes.filter((scope) => isAllowedVersion(scope.versionNumber)).map((scope) => ({ value: String(scope.versionNumber), label: `Job Version V${scope.versionNumber}` })),
            allLabel: 'All Versions',
            disabled: !jobVersionsLoaded,
          }),
          showsAssessmentSelect && filterSelect({
            id: 'assessment-results-assessment',
            label: 'Assessment',
            value: draftScope.assessmentId,
            onChange: (v) => setFilterDraft(d => ({ ...d, assessmentId: v })),
            options: draftScope.assessmentOptions.map((option) => ({
              value: String(option.id),
              label: option.version != null ? `${option.title} (V${option.version})` : option.title,
            })),
            allLabel: 'All Assessments',
            disabled: !jobVersionsLoaded,
          }),
          draftScope.assessmentVersionOptions.length > 1 && filterSelect({
            id: 'assessment-results-assessment-version',
            label: 'Assessment Version',
            value: draftScope.assessmentVersion === 'all' ? 'all' : String(draftScope.assessmentVersion),
            onChange: (v) => setFilterDraft(d => ({ ...d, assessmentVersion: v === 'all' ? 'all' : Number(v) })),
            options: draftScope.assessmentVersionOptions.filter(isAllowedVersion).map((version) => ({ value: String(version), label: `Assessment V${version}` })),
            allLabel: 'All Assessment Versions',
            disabled: !jobVersionsLoaded,
          }),
          !!assessmentDetails?.technical_enabled && filterSelect({
            id: 'assessment-results-tech-filter',
            label: 'Technical Score',
            value: filterDraft.roundFilters.technical || 'all',
            onChange: (v) => {
              const value = v as NonNullable<typeof roundFilters.technical>;
              setFilterDraft(d => ({ ...d, roundFilters: value === 'all' ? { ...d.roundFilters, technical: undefined } : { ...d.roundFilters, technical: value } }));
            },
            options: scoreBands,
            allLabel: 'All Scores',
          }),
          !!assessmentDetails?.coding_enabled && filterSelect({
            id: 'assessment-results-coding-filter',
            label: 'Coding Score',
            value: filterDraft.roundFilters.coding || 'all',
            onChange: (v) => {
              const value = v as NonNullable<typeof roundFilters.coding>;
              setFilterDraft(d => ({ ...d, roundFilters: value === 'all' ? { ...d.roundFilters, coding: undefined } : { ...d.roundFilters, coding: value } }));
            },
            options: scoreBands,
            allLabel: 'All Scores',
          }),
          filterSelect({
            id: 'assessment-results-invite-source',
            label: 'Invite Source',
            value: filterDraft.inviteSource,
            onChange: (v) => setFilterDraft(d => ({ ...d, inviteSource: v })),
            // The sources present in these rows, by label.
            options: [...new Set(candidateResults.map(c => c.inviteSource).filter((v): v is NonNullable<typeof v> => !!v))]
              .map(v => ({ value: v, label: inviteSourceLabel({ invite_source: v }) ?? v }))
              .sort((a, b) => a.label.localeCompare(b.label)),
            allLabel: 'All Sources',
          }),
          <div key="assessment-results-cid" className={filterFieldClass}>
            <label htmlFor="assessment-results-cid" className={filterLabelClass}>CID</label>
            <input
              id="assessment-results-cid"
              type="text"
              value={filterDraft.cid}
              onChange={(e) => setFilterDraft(d => ({ ...d, cid: e.target.value }))}
              placeholder="Search CID..."
              className={portaled ? JOB_TAB_FILTER_CONTROL_CLASS : 'tf-input'}
            />
          </div>,
        ].filter(Boolean);
        /* Clear all in the popup: only its own fields, in the draft. */
        const clearedDraft = {
          ...(portaled ? { status: 'all' as const } : { dateFrom: '', dateTo: '', jobVersion: 'all' as const }),
          assessmentId: 'all' as const,
          assessmentVersion: 'all' as const,
          roundFilters: {},
          inviteSource: 'all',
          cid: '',
        };
        const draftFiltersActive =
          (showsJobVersionSelect && draftScope.jobVersion !== 'all')
          || (showsAssessmentSelect && draftScope.assessmentId !== 'all')
          || (draftScope.assessmentVersionOptions.length > 1 && draftScope.assessmentVersion !== 'all')
          || (portaled && filterDraft.status !== 'all')
          || Object.values(filterDraft.roundFilters).some(Boolean)
          || (!portaled && (!!filterDraft.dateFrom || !!filterDraft.dateTo))
          || filterDraft.inviteSource !== 'all'
          || !!filterDraft.cid.trim();
        /* Active filter tags — one per filter `activeFilterCount` counts, on
           the same conditions, so the More Filters badge and the tags agree.
           Values read as the panel's options do; the date range is one tag. */
        const formatChipDate = (v: string) => {
          const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
          return Number.isNaN(d.getTime())
            ? v
            : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        };
        const scoreBandLabel = (v: string) => scoreBands.find((b) => b.value === v)?.label ?? v;
        const chipAssessment = assessmentOptions.find((option) => String(option.id) === String(effectiveAssessmentId));
        const activeFilterChips: FilterChip[] = [
          showsJobVersionSelect && effectiveJobVersion !== 'all' && {
            key: 'jobVersion',
            label: 'Job Version',
            value: `Job Version V${effectiveJobVersion}`,
            onRemove: () => {
              setSelectedJobVersion('all');
              setCurrentPage(1);
              setSelectedRows([]);
            },
          },
          showsAssessmentSelect && effectiveAssessmentId !== 'all' && {
            key: 'assessment',
            label: 'Assessment',
            value: chipAssessment
              ? (chipAssessment.version != null ? `${chipAssessment.title} (V${chipAssessment.version})` : chipAssessment.title)
              : String(effectiveAssessmentId),
            onRemove: () => {
              setSelectedAssessmentId('all');
              setCurrentPage(1);
              setSelectedRows([]);
            },
          },
          showsAssessmentVersionSelect && effectiveAssessmentVersion !== 'all' && {
            key: 'assessmentVersion',
            label: 'Assessment Version',
            value: `Assessment V${effectiveAssessmentVersion}`,
            onRemove: () => {
              setSelectedAssessmentVersion('all');
              setCurrentPage(1);
              setSelectedRows([]);
            },
          },
          portaled && statusFilter !== 'all' && {
            key: 'status',
            label: 'Status',
            value: String(statusFilter),
            onRemove: () => {
              setStatusFilter('all');
              setCurrentPage(1);
            },
          },
          portaled && passFailFilter !== 'all' && {
            key: 'result',
            label: 'Result',
            value: passFailFilter === 'pass' ? 'Pass' : 'Fail',
            onRemove: () => {
              setPassFailFilter('all');
              setCurrentPage(1);
            },
          },
          !!roundFilters.technical && {
            key: 'techScore',
            label: 'Technical Score',
            value: roundFilters.technical === 'all' ? 'All Scores' : scoreBandLabel(roundFilters.technical),
            onRemove: () => {
              setRoundFilters(prev => ({ ...prev, technical: undefined }));
              setCurrentPage(1);
            },
          },
          !!roundFilters.coding && {
            key: 'codingScore',
            label: 'Coding Score',
            value: roundFilters.coding === 'all' ? 'All Scores' : scoreBandLabel(roundFilters.coding),
            onRemove: () => {
              setRoundFilters(prev => ({ ...prev, coding: undefined }));
              setCurrentPage(1);
            },
          },
          (appliedDateFrom || appliedDateTo) && {
            key: 'submitted',
            label: 'Submitted',
            value: appliedDateFrom && appliedDateTo
              ? `${formatChipDate(appliedDateFrom)} – ${formatChipDate(appliedDateTo)}`
              : appliedDateFrom ? `From ${formatChipDate(appliedDateFrom)}` : `Until ${formatChipDate(appliedDateTo)}`,
            onRemove: () => {
              setDateFrom('');
              setDateTo('');
              setCurrentPage(1);
            },
          },
          inviteSourceFilter !== 'all' && {
            key: 'inviteSource',
            label: 'Invite Source',
            value: inviteSourceLabel({ invite_source: inviteSourceFilter }) ?? inviteSourceFilter,
            onRemove: () => {
              setInviteSourceFilter('all');
              setCurrentPage(1);
            },
          },
          !!cidFilter.trim() && {
            key: 'cid',
            label: 'CID',
            value: cidFilter.trim(),
            onRemove: () => {
              setCidFilter('');
              setCurrentPage(1);
            },
          },
        ].filter(Boolean) as FilterChip[];
        /* Sort by — the tinted control driving the same sortField /
           sortDirection the column headers do. Embedded, Status too: the
           column headers there are plain labels. */
        const resultsSortControl = (
          <SortByControl<typeof sortField>
            value={sortField}
            order={sortDirection}
            options={[
              { value: 'name', label: 'Name' },
              { value: 'score', label: 'Score' },
              { value: 'date', label: 'Submitted' },
              ...(portaled ? [{ value: 'status' as const, label: 'Status' }] : []),
            ]}
            onChange={setSortField}
            onToggleOrder={() => setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
          />
        );
        const toolbarBlock = (
        /* Embedded: the AI Talent Match tab's spacing — the row's own `mb-3`
           under the controls and the More Filters panel's `pb-4` under the
           fields, nothing on the block itself. */
        /* Standalone, phones (globals.css, `.tf-jobs-toolbar`): the Job Openings
           list's lines — search · filter icon, Result, Customize Columns · Export,
           the status tabs (underlined), then Select All · Sort · List / Grid. */
        <div className={toolbarPortal ? '' : 'tf-jobs-toolbar tf-card p-3 sm:p-4 mb-3 sm:mb-4'}>
          <ListToolbar
            searchValue={searchQuery}
            /* Keystroke-by-keystroke, as the search field always was. */
            searchDebounceMs={0}
            onSearchChange={(value) => {
              setSearchQuery(value);
              setCurrentPage(1);
            }}
            searchPlaceholder="Search by name, email, phone, or JD title..."
            /* Embedded in Job Details: the AI Talent Match reference's Select All
               pill + Actions dropdown at the head of the row (the standalone page
               keeps its table-header checkbox and its own separate buttons). */
            beforeSearch={portaled ? (
              <>
                <ToolbarSelectAll
                  selectedCount={selectedRows.length}
                  allSelected={filteredCandidates.length > 0 && filteredCandidates.every((c) => selectedRows.includes(c.id))}
                  pageCount={paginatedCandidates.length}
                  pageSelected={paginatedCandidates.length > 0 && paginatedCandidates.every((c) => selectedRows.includes(c.id))}
                  onSelectPage={() =>
                    setSelectedRows((prev) => Array.from(new Set([...prev, ...paginatedCandidates.map((c) => c.id)])))
                  }
                  onDeselectPage={() =>
                    setSelectedRows((prev) => prev.filter((id) => !paginatedCandidates.some((c) => c.id === id)))
                  }
                  totalCount={filteredCandidates.length}
                  onSelectAll={() => setSelectedRows(filteredCandidates.map((c) => c.id))}
                  onClear={() => setSelectedRows([])}
                />
              </>
            ) : undefined}
            /* Standalone: the Job Openings (JD) page's two-row toolbar. Row 1
               (this ListToolbar): Search → Result → More Filters → Customize
               Columns → Export, laid out by the toolbar's own width (it sits
               beside the tab menu). Row 2 (below): Select All → status pills →
               Sort by → List / Grid. */
            fitToContainer
            /* Embedded, the row also carries Select All and Actions, so it goes
               single-line only once the tab card is 64rem wide — below that the
               search takes its own row instead of shrinking to an icon. */
            containerBreakpoint={portaled ? '5xl' : '4xl'}
            compactButtons={portaled}
            /* Embedded in Job Details: Select All → Actions → Search → All
               Candidates → Sort by → More Filters → List / Grid, as on AI
               Talent Match. */
            leadingActions={portaled ? (
              resultsSortControl
            ) : (
              /* Result inline with Search, as Location / Industry are on the
                 Job Openings page (and so not repeated in More Filters). */
              <div className="tf-jobs-filter-pills contents">
              <SearchableSelect
                className="w-full sm:w-44"
                value={passFailFilter === 'all' ? '' : passFailFilter}
                onChange={(v) => {
                  setPassFailFilter((v || 'all') as 'all' | 'pass' | 'fail');
                  setCurrentPage(1);
                }}
                options={[{ value: 'pass', label: 'Pass' }, { value: 'fail', label: 'Fail' }]}
                allLabel="All Results"
                placeholder="All Results"
                searchPlaceholder="Search result..."
                ariaLabel="Filter by result"
              />
              {/* Details page's Results tab, below lg: the status pills give way to this. */}
              {embedded && (
                <SearchableSelect
                  className="w-full sm:w-44 lg:hidden"
                  value={statusFilter === 'all' ? '' : statusFilter}
                  onChange={(v) => {
                    setStatusFilter((v || 'all') as typeof statusFilter);
                    setCurrentPage(1);
                  }}
                  options={[{ value: 'In Progress', label: 'In Progress' }, { value: 'Completed', label: 'Completed' }, { value: 'Terminated', label: 'Terminated' }]}
                  allLabel="All Candidates"
                  placeholder="All Candidates"
                  searchPlaceholder="Search status..."
                  ariaLabel="Filter by status"
                />
              )}
              </div>
            )}
            trailing={portaled ? <ListViewToggle value={displayMode} onChange={setDisplayMode} className="h-9 [&>button]:p-2 [&_svg]:w-4 [&_svg]:h-4" /> : undefined}
            /* More Filters opens a popup beside the button (a bottom sheet on
               phones). Its fields edit `filterDraft`, copied in on open: Apply
               commits it, closing without Apply drops it. */
            filtersOpen={showMoreFilters}
            onFiltersOpenChange={(open) => {
              if (open) openFilterDraft();
              setShowMoreFilters(open);
            }}
            filtersPopover={
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                  {filterFields}
                </div>
                {/* Active filter tags — the popup's last line (phones / tablets). */}
                <FilterChipsPanelLine chips={activeFilterChips} />
              </>
            }
            filtersPopoverFooter={
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!draftFiltersActive}
                  onClick={() => setFilterDraft(d => ({ ...d, ...clearedDraft }))}
                >
                  Clear all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (portaled) setStatusFilter(filterDraft.status);
                    /* A selection made under the old scope would go on driving
                       the bulk actions for rows that are no longer listed. */
                    if (
                      filterDraft.jobVersion !== selectedJobVersion
                      || filterDraft.assessmentId !== selectedAssessmentId
                      || filterDraft.assessmentVersion !== selectedAssessmentVersion
                    ) {
                      setSelectedRows([]);
                    }
                    setSelectedJobVersion(filterDraft.jobVersion);
                    setSelectedAssessmentId(filterDraft.assessmentId);
                    setSelectedAssessmentVersion(filterDraft.assessmentVersion);
                    setRoundFilters(filterDraft.roundFilters);
                    setDateFrom(filterDraft.dateFrom);
                    setDateTo(filterDraft.dateTo);
                    setInviteSourceFilter(filterDraft.inviteSource);
                    setCidFilter(filterDraft.cid);
                    setCurrentPage(1);
                    setShowMoreFilters(false);
                  }}
                >
                  Apply
                </Button>
              </div>
            }
            /* Standalone phones: the page's Invite leaves line 1 for a full line of its
               own, above Customize Columns / Export (globals.css, `.tf-jobs-invite`). */
            /* Standalone: Customize Columns (icon) right after More Filters. */
            afterFiltersActions={portaled ? toolbarActions : (
              <>
                <IconButton
                  label={`Customize Columns (${enabledColumnsCount})`}
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowColumnSelector(true)}
                  aria-haspopup="dialog"
                  className="!h-[38px] !w-[38px] !p-0 !flex-none"
                >
                  <Columns3 className="w-4 h-4" aria-hidden />
                </IconButton>
                {toolbarActions && <div className="tf-jobs-invite contents">{toolbarActions}</div>}
              </>
            )}
            activeFilterCount={activeFilterCount}
            filtersApplied={activeFilterCount > 0}
            /* Reset — search, status, result and every panel filter at once. */
            onClearFilters={clearAllFilters}
            /* Standalone the card padding gives the gap; embedded the row keeps
               ListToolbar's own `mb-3`, as on AI Talent Match. */
            className={portaled ? undefined : 'mb-0'}
            /* Active filter tags: hover popup on More Filters (lg+). */
            filterChips={activeFilterChips}
          >
            {/* AS-24: Customize Columns and Export — their own buttons on the
                standalone page; embedded in Job Details they are items in the
                Actions pill beside Select All (see `beforeSearch` above). */}
            {!portaled && (
              <div className="tf-jobs-actions-line contents">
              {trackAction}
              <Button
                variant="primary"
                size="sm"
                onClick={openExportModal}
                disabled={totalItems === 0}
                aria-disabled={!canExportAssessments || totalItems === 0 || undefined}
                title={canExportAssessments ? (totalItems === 0 ? 'No results to export' : undefined) : EXPORT_DENIED_REASON}
                className={`whitespace-nowrap !h-[38px] !text-sm ${canExportAssessments && totalItems > 0 ? '' : 'opacity-60 cursor-not-allowed'}`}
                icon={<FileText className="w-4 h-4" />}
              >
                Export
              </Button>
              </div>
            )}
          </ListToolbar>

          {/* Actions + Clear — embedded in Job Details: their own full-width
              row under the toolbar once a row is ticked. Inside `beforeSearch`
              they shared a shrink-wrapped box with Select All and wrapped out
              of line; h-9 matches the toolbar band. Holds Customize Columns
              and Export plus the selection-bound Download PDF Reports. */}
          {portaled && selectedRows.length > 0 && (
          <StickyBulkBar className="tf-tb-bulk mb-3 flex flex-wrap items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-none [&>div>button]:w-full sm:[&>div>button]:w-auto animate-in fade-in slide-in-from-top-1 duration-200">
            <div className="relative">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                    aria-label={`Actions for ${selectedRows.length} selected`}
                  >
                    <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                      <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                    </span>
                                        Actions ({selectedRows.length})
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                  <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                    {selectedRows.length.toLocaleString()} selected
                  </div>
                  <DropdownMenuItem
                    className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExportAssessments && totalItems > 0 ? 'cursor-pointer' : 'cursor-not-allowed opacity-60 text-gray-400'}`}
                    aria-disabled={!canExportAssessments || totalItems === 0 || undefined}
                    title={canExportAssessments ? (totalItems === 0 ? 'No results to export' : undefined) : EXPORT_DENIED_REASON}
                    onSelect={(e) => {
                      if (!canExportAssessments || totalItems === 0) { e.preventDefault(); return; }
                      setShowExportModal(true);
                    }}
                  >
                    <FileDown className="w-4 h-4 text-menu-icon-download" />
                    <span className={MENU_ITEM_SCALE_CLASS}>Export</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canBatchDownload ? 'cursor-pointer' : 'text-gray-400 cursor-not-allowed opacity-60'}`}
                    disabled={downloadingBulkPDF}
                    aria-disabled={!canBatchDownload}
                    title={!canBatchDownload ? 'You do not have permission to download PDF reports' : undefined}
                    onSelect={(e) => {
                      if (!canBatchDownload) { e.preventDefault(); return; }
                      openBulkPdfConfirm();
                    }}
                  >
                    <Download className={`w-4 h-4 ${canBatchDownload ? 'text-menu-icon-download' : 'text-gray-300'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>
                      Download PDF Reports
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-gray-100" />
                  <RowInviteItems onInvite={inviteSelected} />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRows([])}
              title="Clear the selection"
              className="h-9 px-3 rounded-lg font-medium transition-all inline-flex items-center justify-center gap-2 text-sm whitespace-nowrap bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue"
            >
              <X className="w-4 h-4" />
              Clear
            </button>
          </StickyBulkBar>
          )}

          {/* Standalone row 2 — the Job Openings page's: Select All, the
              status pills, then Sort by and List / Grid at the row's end. */}
          {!portaled && (
            <div className="tf-jobs-row2 flex items-center gap-2 flex-wrap mt-3 pt-3 border-t border-gray-200 dark:border-slate-700">
              <div className="tf-jobs-select">
              <ToolbarSelectAll
                selectedCount={selectedRows.length}
                allSelected={filteredCandidates.length > 0 && filteredCandidates.every((c) => selectedRows.includes(c.id))}
                pageCount={paginatedCandidates.length}
                pageSelected={paginatedCandidates.length > 0 && paginatedCandidates.every((c) => selectedRows.includes(c.id))}
                onSelectPage={() =>
                  setSelectedRows((prev) => Array.from(new Set([...prev, ...paginatedCandidates.map((c) => c.id)])))
                }
                onDeselectPage={() =>
                  setSelectedRows((prev) => prev.filter((id) => !paginatedCandidates.some((c) => c.id === id)))
                }
                totalCount={filteredCandidates.length}
                onSelectAll={() => setSelectedRows(filteredCandidates.map((c) => c.id))}
                onClear={() => setSelectedRows([])}
              />
              </div>
              {/* AS-26: Bulk PDF download — once a row is ticked. */}
              {selectedRows.length > 0 && (
              <StickyBulkBar className="basis-full order-last flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                      aria-label={`Actions for ${selectedRows.length} selected`}
                    >
                      <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                        <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                      </span>
                                            Actions ({selectedRows.length})
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                      {selectedRows.length.toLocaleString()} selected
                    </div>
                    <DropdownMenuItem
                      className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canBatchDownload ? 'cursor-pointer' : 'text-gray-400 cursor-not-allowed opacity-60'}`}
                      disabled={downloadingBulkPDF}
                      aria-disabled={!canBatchDownload}
                      title={!canBatchDownload ? 'You do not have permission to download PDF reports' : undefined}
                      onSelect={(e) => {
                        if (!canBatchDownload) { e.preventDefault(); return; }
                        openBulkPdfConfirm();
                      }}
                    >
                      <Download className={`w-4 h-4 ${canBatchDownload ? 'text-menu-icon-download' : 'text-gray-300'}`} />
                      <span className={MENU_ITEM_SCALE_CLASS}>
                        Download PDF Reports
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-1 bg-gray-100" />
                    <RowInviteItems onInvite={inviteSelected} />
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  onClick={() => setSelectedRows([])}
                  title="Clear the selection"
                  className="h-9 px-3 rounded-lg font-medium transition-all inline-flex items-center justify-center gap-2 text-sm whitespace-nowrap bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue"
                >
                  <X className="w-4 h-4" />
                  Clear
                </button>
              </StickyBulkBar>
              )}
              {/* Status pills — as the Job Openings page's All Jobs /
                  Published / Draft … Same state the dropdown drove. */}
              <div className={`tf-jobs-status-tabs contents ${embedded ? 'max-lg:!hidden' : ''}`} role="tablist" aria-label="Candidate status" data-status-dropdown={embedded || undefined}>
              {([
                ['all', 'All Candidates'],
                ['In Progress', 'In Progress'],
                ['Completed', 'Completed'],
                ['Terminated', 'Terminated'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(value);
                    setCurrentPage(1);
                  }}
                  role="tab"
                  aria-selected={statusFilter === value}
                  className={tabPill(statusFilter === value)}
                >
                  {label}
                </button>
              ))}
              </div>
              <div className="tf-jobs-trail flex items-center gap-2 sm:ml-auto">
                <div className="tf-jobs-sort contents">{resultsSortControl}</div>
                {/* Phones: the Job Openings list's Sort menu (the inline Sort by hides). */}
                <PhoneSortMenu<typeof sortField>
                  value={sortField}
                  order={sortDirection}
                  options={[
                    { value: 'name', label: 'Name' },
                    { value: 'score', label: 'Score' },
                    { value: 'date', label: 'Submitted' },
                  ]}
                  orderLabels={(f) => (f === 'date'
                    ? { desc: 'Newest first', asc: 'Oldest first' }
                    : f === 'score' ? { desc: 'Highest first', asc: 'Lowest first' } : { desc: 'Z → A', asc: 'A → Z' })}
                  onChange={setSortField}
                  onOrderChange={setSortDirection}
                />
                <ListViewToggle value={displayMode} onChange={setDisplayMode} />
              </div>
            </div>
          )}
        </div>
        );
        return toolbarPortal ? createPortal(toolbarBlock, toolbarPortal) : toolbarBlock;
        })()}

        {/* Candidates Results Table. Job Details phones/tablets (list view
            with rows): no panel around the record cards — each card is its own
            box, as on Scored Resumes, not a card inside a card. */}
        <div className={`tf-card overflow-hidden ${portaled && recordCardVariant === 'jd' && displayMode !== 'grid' && paginatedCandidates.length > 0 ? 'max-lg:border-0 max-lg:bg-transparent max-lg:ring-0 max-lg:shadow-none max-lg:rounded-none max-lg:overflow-visible dark:max-lg:bg-transparent' : ''}`}>
          {/* Heading + candidate count — standalone only. Embedded in Job
              Details this row is dropped entirely to match the AI Talent
              Match reference, whose table card has no heading/count row at
              all above it; the tab navigation's own badge already carries
              the count. (Clear Sort, this row's other job, has no embedded
              twin: the toolbar's Sort by already returns the default order.)
              Wraps: at 320–375px the count badge (nowrap) and Clear Sort do not
              fit beside the heading, so they drop under it rather than
              overflowing the card. */}
          {!portaled && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="truncate tf-row-name sm:text-base tracking-tight">Candidate Results</h2>
              {isFetching && (
                <Loader2 className="w-4 h-4 text-brand-blue animate-spin flex-shrink-0" />
              )}
            </div>
            {/* The heading's right slot: how many candidates it is listing, and
                how many of them are ticked. The tally moved here from its own
                row above the search bar — beside the heading it counts, it needs
                no label to say what it is. Both parts stay on one line
                (`whitespace-nowrap`) and the group never shrinks, so on a phone
                the heading gives way before the numbers do. */}
            {/* The shared ListCountBadge — the candidates the current search
                and filters leave, of every result loaded, plus how many are
                ticked — and Clear Sort beside it: the All Assessments button
                (its pill, icon and title), shown only while the sort is off
                its default, resetting only the sort. */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
              <ListCountBadge
                filtered={totalItems}
                total={displayResults.length}
                noun="candidate"
                selected={selectedRows.length}
              />
              {!isDefaultSort && (
                <button
                  type="button"
                  onClick={clearSort}
                  title="Return the table to its default order"
                  className="px-3 py-1.5 rounded-lg text-sm transition-all whitespace-nowrap inline-flex items-center gap-1.5 bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Clear Sort
                </button>
              )}
            </div>
          </div>
          )}
          {/* Grid view: the Candidate Results card (the shared
              CandidateResultCard), in that tab's grid, at every width. */}
          {/* Grid view. In List view below lg it renders only its empty state
              (the list cards below need no copy of it). */}
          <div className={displayMode === 'grid' ? '@container/result-cards p-4 sm:p-5' : paginatedCandidates.length === 0 ? 'lg:hidden p-4 sm:p-5' : 'hidden'}>
            <div className="grid grid-cols-1 @xl/result-cards:grid-cols-2 @4xl/result-cards:grid-cols-3 @7xl/result-cards:grid-cols-4 gap-4 sm:gap-5">
            {paginatedCandidates.length === 0 ? (
              <div className="col-span-full px-6 py-12 text-center">
                <div className="flex flex-col items-center">
                  {isNarrowed ? (
                    <NoMatchingCandidates query={searchQuery} className="py-0" />
                  ) : (
                    /* Card view: the same empty state as the table view. */
                    <>
                      {emptyStateIllustration
                        ? <div className="mb-4 flex w-full justify-center">{emptyStateIllustration}</div>
                        : <EmptySearchIllustration className="mb-5 w-52 sm:w-60" />}
                      <h3 className="mb-1.5 text-base sm:text-lg font-bold tracking-tight text-[var(--raw-0f1e3d)] dark:text-slate-50">No Assessment Results Yet</h3>
                      <p className="max-w-md text-sm sm:text-base leading-relaxed text-[var(--raw-0f1e3d)]/80 dark:text-slate-300">{emptyStateText ?? 'Share the assessment link to invite candidates'}</p>
                      {emptyStateAction && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{emptyStateAction}</div>}
                    </>
                  )}
                </div>
              </div>
            ) : (
              paginatedCandidates.map((candidate) => (
                <CandidateResultCard
                  key={candidate.id}
                  name={showName(candidate.name)}
                  reshareCount={candidate.reshareCount}
                  attemptNumber={candidate.attemptNumber}
                  email={candidate.email}
                  cid={candidate.candidateDisplayId}
                  jobShortId={jdShortId}
                  jobTitle={jdTitle}
                  jobVersion={candidate.jobVersion}
                  assessmentVersion={candidate.assessmentVersion}
                  statusBadge={resultStatusChip(candidate.status, candidate)}
                  /* Only the rounds this assessment runs, as the table's
                     score columns. */
                  scores={[
                    { label: 'Overall Score', value: getMobileOverallScore(candidate) },
                    ...(assessmentDetails?.technical_enabled ? [{ label: 'Tech Score', value: candidate.tech_score, needsReview: candidate.review_rounds?.includes('technical') }] : []),
                    ...(assessmentDetails?.coding_enabled ? [{ label: 'Coding Score', value: candidate.coding_score, needsReview: candidate.review_rounds?.includes('coding') }] : []),
                  ]}
                  passMark={passingThreshold}
                  inviteSource={<InviteSourceValue inv={{ invite_source: candidate.inviteSource }} iconClassName="w-3 h-3" />}
                  phone={candidate.phone}
                  duration={candidate.duration}
                  date={candidate.completedDate}
                  onOpen={() => viewCandidateDetails(candidate)}
                  selection={{
                    checked: selectedRows.includes(candidate.id),
                    onChange: (checked) => handleSelectRow(candidate.id, checked),
                    active: selectedRows.length > 0,
                  }}
                  /* ⋮ — the table row's menu (View Result, Create / Send,
                     Download PDF); the card's own View Result button is
                     dropped as the menu has it, and a card click still opens. */
                  hideViewButton
                  actions={renderRowMenu(candidate)}
                />
              ))
            )}
            </div>
          </div>

          {/* List view below lg (phones / tablets): one compact row-card per
              candidate, as AI Interview Result and Scored Resumes list them,
              not the Grid cards. Same data as the table row: status, the
              rounds this assessment runs, submitted date, and the row's ⋮
              (View Result, Create / Send, Download PDF). The card opens on tap. */}
          {displayMode !== 'grid' && paginatedCandidates.length > 0 && (
            <div className={`lg:hidden space-y-3 ${portaled && recordCardVariant === 'jd' ? '' : 'p-3'}`}>
              {paginatedCandidates.map((candidate) => {
                const isSelected = selectedRows.includes(candidate.id);
                /* Phone cards show the per-round scores only (no Overall). */
                const rounds = [
                  ...(assessmentDetails?.technical_enabled ? [{ label: 'Tech', value: candidate.tech_score, needsReview: candidate.review_rounds?.includes('technical') }] : []),
                  ...(assessmentDetails?.coding_enabled ? [{ label: 'Coding', value: candidate.coding_score, needsReview: candidate.review_rounds?.includes('coding') }] : []),
                ];
                if (recordCardVariant === 'jd') {
                  const shownRounds = rounds.filter(({ value, needsReview }) => value !== undefined || needsReview);
                  return (
                    <MobileRecordCard
                      key={candidate.id}
                      selected={isSelected}
                      onClick={() => viewCandidateDetails(candidate)}
                      select={
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleSelectRow(candidate.id, e.target.checked)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${candidate.name || 'candidate'}`}
                          className="tf-checkbox focus:ring-brand-blue/40"
                        />
                      }
                      badges={resultStatusChip(candidate.status, candidate)}
                      /* CID chip right after the name (the table's CID chip). */
                      title={
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="truncate">{showName(candidate.name) || 'Unknown'}</span>
                          <AttemptTag reshareCount={candidate.reshareCount} attemptNumber={candidate.attemptNumber} />
                          {candidate.candidateDisplayId && (
                            <span className="shrink-0 text-2xs font-mono font-medium text-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue/20 px-1.5 py-0.5 rounded">
                              {candidate.candidateDisplayId}
                            </span>
                          )}
                        </span>
                      }
                      actions={renderRowMenu(candidate)}
                      actionsOnNameRow
                      fields={[
                        { label: 'Email', value: candidate.email ? <span className="[overflow-wrap:anywhere]">{candidate.email}</span> : null },
                        { label: 'Started', value: candidate.started_at ? formatIST(candidate.started_at) : null },
                        { label: 'Completed', value: candidate.completed_at ? formatIST(candidate.completed_at) : null },
                        { label: 'Duration', value: candidate.duration && candidate.duration !== '-' ? candidate.duration : null },
                      ]}
                      footer={shownRounds.length > 0 ? (
                        <>
                          {shownRounds.map(({ label, value, needsReview }) => (
                            <MobileStatChip
                              key={label}
                              tone={needsReview || typeof value !== 'number' ? 'neutral' : value >= passingThreshold ? 'success' : 'danger'}
                            >
                              {label}: {needsReview ? 'Needs review' : typeof value === 'number' ? `${value}% - ${value >= passingThreshold ? 'Pass' : 'Fail'}` : '—'}
                            </MobileStatChip>
                          ))}
                        </>
                      ) : undefined}
                    />
                  );
                }
                return (
                  <div key={candidate.id} {...clickableProps}
                    onClick={() => viewCandidateDetails(candidate)}
                    className={`rounded-xl border p-4 cursor-pointer transition-all hover:shadow-md ${
                      isSelected ? 'border-brand-blue/30 bg-blue-50/60 dark:bg-slate-800/50' : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => handleSelectRow(candidate.id, e.target.checked)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${candidate.name || 'candidate'}`}
                        className="tf-checkbox mt-1 focus:ring-brand-blue/40"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 font-medium text-blue-600 dark:text-blue-400 [overflow-wrap:anywhere]">
                            {showName(candidate.name) || 'Unknown'}
                            <AttemptTag reshareCount={candidate.reshareCount} attemptNumber={candidate.attemptNumber} className="ml-1.5 align-middle" />
                          </p>
                          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {resultStatusChip(candidate.status, candidate)}
                            {renderRowMenu(candidate)}
                          </div>
                        </div>
                        {candidate.email && (
                          <p className="tf-meta [overflow-wrap:anywhere]">{candidate.email}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          {rounds.map(({ label, value, needsReview }) => (
                            <span key={label} className="text-gray-500">
                              {label}{' '}
                              {needsReview
                                ? <span className="font-semibold text-warning-strong">Needs review</span>
                                : typeof value === 'number'
                                ? <span className={`font-semibold ${value >= passingThreshold ? 'text-success' : 'text-destructive'}`}>{value}%</span>
                                : <span className="text-gray-500">&mdash;</span>}
                            </span>
                          ))}
                        </div>
                        {candidate.completedDate && candidate.completedDate !== '-' && (
                          <p className="mt-2 tf-meta [overflow-wrap:anywhere]">
                            Submitted {candidate.completedDate}
                            {candidate.duration && candidate.duration !== '-' ? <> &middot; {candidate.duration}</> : null}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* List view: the table from lg up (below lg the cards above stand
              in for it). */}
          <div className={displayMode === 'grid' ? 'hidden' : 'hidden lg:block tf-table-shell'}>
            {/* Width floor = listTableMinWidth, the sum of the RENDERED
                columns' fixed widths. The table is `table-fixed` over those
                widths, so the floor has to track the columns: too low and the
                browser squeezes every column instead of letting the shell
                scroll; too high (the old constant 2424px, i.e. every column
                on) and it stretches the visible ones apart with wide gaps.

                WITH NO ROWS the floor is dropped, along with the header that
                carries the per-column widths. A 2424px table holding one empty
                cell centred that cell across 2424px — the icon and the message
                sat around x=1200, off the side of the screen, behind a
                horizontal scrollbar that existed only to reach them. Nothing to
                lay out means nothing to be wide for: the table becomes as wide
                as the shell, `TABLE_EMPTY_PANEL_CLASS` centres in it, and the scrollbar
                goes away. */}
            <table
              className={`w-full text-sm border-collapse [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap [&_td]:align-middle ${paginatedCandidates.length === 0 ? '' : portaled ? 'table-auto' : 'table-fixed'}`}
              style={paginatedCandidates.length === 0 || portaled ? undefined : { minWidth: listTableMinWidth }}
            >
              {/* The All Assessments header: white, one rule under it,
                  plain semibold labels; a sortable column's label is a button
                  (no sort arrows). The column widths stay — the table is
                  `table-fixed` over them. */}
              {paginatedCandidates.length > 0 && (
              <thead className={portaled
                ? 'sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700 [&_th]:align-middle'
                : 'sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900'}>
                <tr className={portaled ? undefined : 'border-b border-gray-200 dark:border-slate-700'}>
                  <th scope="col" aria-label={portaled ? 'Select' : undefined} className={`text-xs font-semibold text-gray-600 dark:text-slate-300 ${cellPad} w-10 tf-sticky-col-left ${stickyHeaderClass}`}>
                    {/* Embedded in Job Details the toolbar's Select All is the
                        one select-all control (the AI Talent Match reference's
                        empty header cell); standalone keeps this checkbox. */}
                    {!portaled && (
                      <input
                        type="checkbox"
                        checked={selectedRows.length === paginatedCandidates.length && paginatedCandidates.length > 0}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                        aria-label="Select all candidates on this page"
                        className="w-4 h-4 rounded border-gray-300 text-brand-blue focus:ring-brand-blue/40"
                      />
                    )}
                  </th>
                  {/* Embedded in Job Details the headers are plain labels, as on
                      the AI Talent Match / Scored Resumes / AI Interview tables
                      — sorting there is the toolbar's Sort by (which carries
                      every field these headers sort on). Standalone keeps the
                      All Assessments table's sortable headers and arrows. */}
                  {isColumnEnabled('candidate') && (
                    <th
                      scope="col"
                      aria-sort={sortField === 'name' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`w-64 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}
                    >
                      {portaled ? 'Candidate' : (() => {
                        return (
                          <button
                            type="button"
                            onClick={() => handleSort('name')}
                            className="inline-flex items-center transition-colors hover:text-brand-blue"
                            title="Sort by Candidate"
                          >
                            Candidate
                          </button>
                        );
                      })()}
                    </th>
                  )}
                  {inMain('timeline') && (
                    <th
                      scope="col"
                      aria-sort={sortField === 'date' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`w-96 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}
                    >
                      {portaled ? 'Timeline' : (() => {
                        return (
                          <button
                            type="button"
                            onClick={() => handleSort('date')}
                            className="inline-flex items-center transition-colors hover:text-brand-blue"
                            title="Sort by Timeline"
                          >
                            Timeline
                          </button>
                        );
                      })()}
                    </th>
                  )}
                  {isColumnEnabled('status') && (
                    <th
                      scope="col"
                      aria-sort={sortField === 'status' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`w-28 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}
                    >
                      {portaled ? 'Status' : (() => {
                        return (
                          <button
                            type="button"
                            onClick={() => handleSort('status')}
                            className="inline-flex items-center transition-colors hover:text-brand-blue"
                            title="Sort by Status"
                          >
                            Status
                          </button>
                        );
                      })()}
                    </th>
                  )}
                  {isColumnEnabled('techScore') && assessmentDetails?.technical_enabled && (
                    <th
                      scope="col"
                      aria-sort={sortField === 'score' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`w-28 text-right ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}
                    >
                      {portaled ? 'Tech Score' : (() => {
                        return (
                          <button
                            type="button"
                            onClick={() => handleSort('score')}
                            className="inline-flex items-center transition-colors hover:text-brand-blue"
                            title="Sort by Tech Score"
                          >
                            Tech Score
                          </button>
                        );
                      })()}
                    </th>
                  )}
                  {isColumnEnabled('codingScore') && assessmentDetails?.coding_enabled && (
                    <th
                      scope="col"
                      aria-sort={sortField === 'score' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`w-32 text-right ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}
                    >
                      {portaled ? 'Coding Score' : (() => {
                        return (
                          <button
                            type="button"
                            onClick={() => handleSort('score')}
                            className="inline-flex items-center transition-colors hover:text-brand-blue"
                            title="Sort by Coding Score"
                          >
                            Coding Score
                          </button>
                        );
                      })()}
                    </th>
                  )}
                  {inMain('inviteSource') && (
                    <th scope="col" className={`w-36 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>Invite Source</th>
                  )}
                  {inMain('phone') && (
                    <th scope="col" className={`w-36 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>Phone</th>
                  )}
                  {inMain('cid') && (
                    <th scope="col" className={`w-24 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>CID</th>
                  )}
                  {inMain('jdId') && (
                    <th scope="col" className={`w-28 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>JD ID</th>
                  )}
                  {inMain('jdTitle') && (
                    <th scope="col" className={`w-56 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>Job Title</th>
                  )}
                  {inMain('jobVersion') && (
                    <th scope="col" className={`w-28 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>Job Version</th>
                  )}
                  {isColumnEnabled('assessmentVersion') && (
                    <th scope="col" className={`w-40 text-left ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 ${stickyHeaderClass}`}>Assessment Version</th>
                  )}
                  <th scope="col" className={`w-20 text-right ${cellPad} text-xs font-semibold text-gray-600 dark:text-slate-300 tf-sticky-col ${stickyHeaderClass}`}>Actions</th>
                </tr>
              </thead>
              )}
              <tbody>
                {paginatedCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={enabledColumnsCount + 2} className="p-0">
                      {/* Illustration, then a bold heading, then a lighter
                          supporting line — the reference's three-part stack.
                          The two cases keep their own words: a list narrowed to
                          nothing needs "change what you searched", an assessment
                          nobody has sat needs "go invite someone". */}
                      <div className={TABLE_EMPTY_PANEL_CLASS}>
                        {isNarrowed ? (
                          <NoMatchingCandidates query={searchQuery} className="py-0" />
                        ) : (
                          /* Same illustration, heading and type as the tab's
                             no-assessment-yet state (TabEmptyState), so the
                             empty tab doesn't change look once one exists. */
                          <>
                            {emptyStateIllustration
                              ? <div className="mb-4 flex w-full justify-center">{emptyStateIllustration}</div>
                              : <EmptySearchIllustration className="mb-5 w-52 sm:w-60" />}
                            <h3 className="mb-1.5 text-base sm:text-lg font-bold tracking-tight text-[var(--raw-0f1e3d)] dark:text-slate-50">
                              No Assessment Results Yet
                            </h3>
                            <p className="max-w-md text-sm sm:text-base leading-relaxed text-[var(--raw-0f1e3d)]/80 dark:text-slate-300">
                              {emptyStateText ?? 'Share the assessment link to invite candidates'}
                            </p>
                            {emptyStateAction && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{emptyStateAction}</div>}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedCandidates.map((candidate) => {
                    const isExpanded = expandedRowIds.has(candidate.id);
                    return (
                    <Fragment key={candidate.id}>
                    <tr {...clickableRowProps}
                      /* Job Details: the row opens / closes its details, as on
                         the AI Talent Match table; ⋮ › View Details opens it. */
                      onClick={() => (portaled ? toggleRowExpanded(candidate.id) : viewCandidateDetails(candidate))}
                      aria-expanded={portaled ? isExpanded : undefined}
                      title={portaled ? (isExpanded ? 'Hide details' : 'Show details') : undefined}
                      data-row-selected={selectedRows.includes(candidate.id)}
                      /* Row styled to the AI Talent Match reference table:
                         plain white/dark rows (no zebra), hover:bg-gray-50,
                         selected tint bg-blue-50. */
                      className={`border-b border-gray-100 dark:border-slate-700/60 last:border-b-0 cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-slate-800 ${
                        selectedRows.includes(candidate.id) ? 'bg-blue-50 dark:bg-slate-800/50' : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <td className={`${cellPad} tf-sticky-col-left`} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedRows.includes(candidate.id)}
                          onChange={(e) => handleSelectRow(candidate.id, e.target.checked)}
                          aria-label={`Select ${candidate.name || 'candidate'}`}
                          className={rowCheckboxClass}
                        />
                      </td>
                      {isColumnEnabled('candidate') && (
                        <td className={`${cellPad}`}>
                          {portaled ? (
                            /* The AI Talent Match table's name over email, no avatar. */
                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <p className="text-sm font-medium text-blue-600 dark:text-blue-400 truncate max-w-[16rem]" title={showName(candidate.name) || 'Unknown'}>{showName(candidate.name) || 'Unknown'}</p>
                                <AttemptTag reshareCount={candidate.reshareCount} attemptNumber={candidate.attemptNumber} />
                              </div>
                              {candidate.email && <p className="tf-meta truncate max-w-[16rem]" title={candidate.email}>{candidate.email}</p>}
                            </div>
                          ) : (
                          <div className="flex min-w-0 items-center gap-2">
                            {/* Name over email, one identity cell — the same
                                shape the invite tracker uses, which is what
                                let the separate Email column go. */}
                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <div className="truncate font-medium text-gray-900 dark:text-slate-50" title={showName(candidate.name) || 'Unknown'}>{showName(candidate.name) || 'Unknown'}</div>
                                <AttemptTag reshareCount={candidate.reshareCount} attemptNumber={candidate.attemptNumber} />
                              </div>
                              <div className="truncate tf-meta" title={candidate.email || ''}>{candidate.email || '-'}</div>
                            </div>
                          </div>
                          )}
                        </td>
                      )}
                      {inMain('timeline') && (
                        <td className={`${cellPad} overflow-hidden text-xs text-gray-500 dark:text-slate-400`}>
                          {/* One event per line, in chronological order — the events
                              read as a timeline rather than a single run-on row. */}
                          {renderTimeline(candidate)}
                        </td>
                      )}
                      {isColumnEnabled('status') && (
                        <td className={`${cellPad}`}>
                          {resultStatusChip(candidate.status, candidate)}
                        </td>
                      )}
                      {isColumnEnabled('techScore') && assessmentDetails?.technical_enabled && (
                        <td className={`${cellPad} text-right`}>
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Tech Score: green when ≥ threshold, red below.
                                The 4-band gradient (red/yellow/gray/green)
                                was confusing because 69% rendered gray even
                                though it failed the 70% threshold. Now color
                                matches the Pass/Fail outcome consistently. */}
                            <span className={`${SCORE_CELL_TEXT} ${candidate.tech_score !== undefined ? (candidate.tech_score >= passingThreshold ? 'text-success' : 'text-destructive') : 'text-gray-500'}`}>
                              {candidate.tech_score !== undefined ? `${candidate.tech_score}%` : candidate.review_rounds?.includes('technical') ? <span className="text-xs font-medium text-warning-strong">Needs review</span> : '-'}
                            </span>
                            {candidate.tech_score !== undefined && (
                              <span className={`text-xs font-medium ${candidate.tech_score >= passingThreshold ? 'text-success' : 'text-destructive'}`}>
                                {candidate.tech_score >= passingThreshold ? 'Pass' : 'Fail'}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {isColumnEnabled('codingScore') && assessmentDetails?.coding_enabled && (
                        <td className={`${cellPad} text-right`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <span className={`${SCORE_CELL_TEXT} ${candidate.coding_score !== undefined ? (candidate.coding_score >= passingThreshold ? 'text-success' : 'text-destructive') : 'text-gray-500'}`}>
                              {candidate.coding_score !== undefined ? `${candidate.coding_score}%` : candidate.review_rounds?.includes('coding') ? <span className="text-xs font-medium text-warning-strong">Needs review</span> : '-'}
                            </span>
                            {candidate.coding_score !== undefined && (
                              <span className={`text-xs font-medium ${candidate.coding_score >= passingThreshold ? 'text-success' : 'text-destructive'}`}>
                                {candidate.coding_score >= passingThreshold ? 'Pass' : 'Fail'}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {inMain('inviteSource') && (
                        <td className={`${cellPad} text-gray-700 dark:text-slate-300 whitespace-nowrap`}>
                          <InviteSourceValue inv={{ invite_source: candidate.inviteSource }} iconClassName="w-3.5 h-3.5" />
                        </td>
                      )}
                      {inMain('phone') && (
                        <td className={`${cellPad}`}>
                          <div className="truncate text-gray-600 dark:text-slate-400" title={candidate.phone || '-'}>{candidate.phone || '-'}</div>
                        </td>
                      )}
                      {inMain('cid') && (
                        <td className={`${cellPad} whitespace-nowrap`}>
                          <span className="inline-flex items-center whitespace-nowrap text-xs font-mono font-medium bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/20 px-2 py-1 rounded">
                            {candidate.candidateDisplayId || '-'}
                          </span>
                        </td>
                      )}
                      {inMain('jdId') && (
                        /* Every version of a job shares one Job ID, so the
                           page's own is every row's — under All Versions too. */
                        <td className={`${cellPad}`}>
                          {jdShortId ? (
                            <JobIdBadge>{jdShortId}</JobIdBadge>
                          ) : (
                            <span className="tf-hint">—</span>
                          )}
                        </td>
                      )}
                      {inMain('jdTitle') && (
                        <td className={`${cellPad}`}>
                          <div className="truncate font-medium text-gray-900 dark:text-slate-50" title={jdTitle || 'N/A'}>
                            {jdTitle || 'N/A'}
                          </div>
                        </td>
                      )}
                      {inMain('jobVersion') && (
                        /* The version of the assessment this attempt came from —
                           stamped per row, so All Versions shows a mix. */
                        <td className={`${cellPad}`}>
                          {candidate.jobVersion != null ? (
                            <VersionPill kind="job" version={candidate.jobVersion} />
                          ) : (
                            <span className="tf-hint">—</span>
                          )}
                        </td>
                      )}
                      {isColumnEnabled('assessmentVersion') && (
                        /* The assessment's own revision, the one this candidate
                           sat. Same chip as the job version beside it, in the
                           assessment cyan the app already pairs with that blue
                           (see `VersionChip`), so the two read apart at a glance
                           without a second shape. A row whose assessment record
                           carries no version shows a dash — never an invented
                           v1. */
                        <td className={`${cellPad}`}>
                          {candidate.assessmentVersion != null ? (
                            <VersionPill kind="assessment" version={candidate.assessmentVersion} />
                          ) : (
                            <span className="tf-hint">—</span>
                          )}
                        </td>
                      )}
                      {/* The All Assessments ⋮ menu: same trigger, same Radix
                          menu (it escapes the scroll shell), the row's two
                          actions as its items. */}
                      <td className={`${cellPad} text-right tf-sticky-col`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                        {renderRowMenu(candidate)}
                        {detailColumnIds.length > 0 && (
                          <RowDetailsToggle expanded={isExpanded} onToggle={() => toggleRowExpanded(candidate.id)} />
                        )}
                        </div>
                      </td>
                    </tr>
                    {/* The row's moved columns, in a nested table under it —
                        the AI Talent Match table's expanded-row panel. */}
                    {isExpanded && detailColumnIds.length > 0 && (
                      <RowDetailsPanel
                        colSpan={mainColumnCount}
                        fields={detailColumnIds.map((id) => ({ label: DETAIL_COLUMN_LABEL[id], value: renderDetailValue(id, candidate) }))}
                      />
                    )}
                    </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* AS-23: Pagination — the All Assessments tab's ListPagination, under
            both views. A sibling of the table's own card now (its own
            bordered shell plus `mt-4 sm:mt-6` built-in), matching the AI
            Talent Match reference instead of sitting inside the table card,
            where the two borders ran together with no breathing room. */}
        {totalItems > 0 && (
          <ListPagination
            currentPage={safePage}
            itemsPerPage={pageSize}
            totalItems={totalItems}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(size) => { setPageSize(size); setCurrentPage(1); }}
            itemLabel="candidates"
          />
        )}

        </>
        )}
      </div>

      {historyFor && (
        <TimelineHistoryDialog
          candidateName={showName(historyFor.name)}
          candidateEmail={historyFor.email}
          candidateCid={historyFor.candidateDisplayId}
          load={() => loadInvitationHistory(historyFor.timelineSource, historyFor.assessmentId, historyFor.invitation_id || historyFor.id)}
          onClose={() => setHistoryFor(null)}
          subject="Assessment"
        />
      )}

      {/* Customize Columns — the AI Interview Result tab's popup (the shared
          ColumnCustomizationModal), for both anchor points: the standalone
          page's button and the Job Details Actions item. */}
      {showColumnSelector && (
        <ColumnCustomizationModal
          columns={portaled ? columns.filter((c) => !JOB_DETAILS_HIDDEN_COLUMN_IDS.includes(c.id)) : columns}
          onClose={() => setShowColumnSelector(false)}
          /* Columns hidden in Job Details keep their saved setting (shared
             with the standalone results page). */
          onApply={(ids) => setColumns((prev) => prev.map((c) => ({
            ...c,
            enabled: portaled && JOB_DETAILS_HIDDEN_COLUMN_IDS.includes(c.id) ? c.enabled : ids.includes(c.id),
          })))}
        />
      )}

      <DownloadConfirmDialog
        open={confirmBulkPdfOpen}
        title="Download PDF Reports"
        subtitle="Assessment results selected"
        count={selectedRows.length}
        countLabel={selectedRows.length === 1 ? 'result selected' : 'results selected'}
        description="Each fully scored result's PDF report is packed in a ZIP file — one per job version."
        question="Do you want to download the PDF reports for the selected results?"
        onCancel={() => setConfirmBulkPdfOpen(false)}
        onConfirm={() => { void handleDownloadBulkPDFs(); }}
      />

      {/* Export — the Score Resume tab's popup: format, then the columns to
          include (starting from Customize Columns), then Cancel / Export.
          Export takes every result the current filters match. */}
      {showExportModal && (
        <ExportColumnsModal<'csv' | 'excel'>
          title="Export Assessment Results"
          recordCount={filteredCandidates.length}
          formats={[
            { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
            { key: 'excel', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
          ]}
          format={selectedFormat}
          onFormatChange={setSelectedFormat}
          /* The table's columns, then Email and Completed — not table columns
             (email sits under the name, completion in the Timeline) but
             exportable, and ticked by default as they always rode along. */
          columns={[...columns, { id: 'email', label: 'Email' }, { id: 'completed', label: 'Completed' }]}
          initialColumnIds={[...columns.filter(col => col.enabled).map(col => col.id), 'email', 'completed']}
          exporting={isExporting}
          onExport={(ids) => void handleExportAllFiltered(ids)}
          onClose={() => setShowExportModal(false)}
        />
      )}
      <ReshareInvitationDialog
        target={reshareTarget}
        onClose={() => setReshareTarget(null)}
        getAssessmentId={(inv) => inv._assessment_id}
        onDone={() => setRefreshTick((t) => t + 1)}
      />
      <FileDisputeModal
        open={!!disputeTarget}
        target={disputeTarget}
        onClose={() => setDisputeTarget(null)}
      />
        </div>
      </div>
    </div>
  );
}
