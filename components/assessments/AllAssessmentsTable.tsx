'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import { BulkItemInfo, bulkSkipInfo } from '@/components/ui/bulk-item-info';
import {
  X, ClipboardList, MoreVertical, Eye, Pencil, AlertTriangle, RefreshCw,
  Archive, ArchiveRestore, BarChart, Trash2,
  CheckSquare, Square, ChevronDown, Loader2, FileDown, FileText, FileSpreadsheet, Send, CheckCircle2, FileSearch
} from 'lucide-react';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { exportRows } from '@/lib/utils/exportUtils';
import { listAssessmentsBatched } from '@/lib/utils/jobAssessmentHierarchy';
import { assessmentJobLockMessage, loadJobVersionLineages, jobVersionStatusesFrom, checkAssessmentJobLock, ASSESSMENT_JOB_DISABLED_MESSAGE, ASSESSMENT_JOB_ARCHIVED_MESSAGE } from '@/lib/utils/assessmentJobLock';
import JobStatusBadge, { jobLockBadgeFor, type JobStatusBadgeKind } from '@/components/jobs/JobStatusBadge';
import { useJobStatusRefresh } from '@/lib/hooks/useJobStatusRefresh';
import type { JDLineageVersion } from '@/lib/services/jdService';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import ListPagination from '@/components/ListPagination';
import KeepHeight from '@/components/ui/keep-height';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import SearchableSelect, { type SearchableSelectOption } from '@/components/ui/searchable-select';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
/* The app's one list search/filter layout — the same row and the same panel
   the Assessments page's Total Jobs tab opens. This screen used to draw its
   own: a white card around a hand-built search input and a hand-built Filters
   button, then the controls inline beneath them. Same controls now, same
   behaviour, in the shared shell, so All / Active / Draft and Total Jobs read
   as one page rather than as two designs of the same thing. */
import ListToolbar from '@/components/ui/list-toolbar';
/* Renders the toolbar above into whatever position the HOST page reserves for
   it — on the Assessments page that is the one row above the tab pills, shared
   with every other tab. On this screen's own route there is no slot, and it
   renders in place exactly as before. */
import { ListToolbarPortal, ListBulkActions } from '@/components/ui/list-toolbar-slot';
import ListViewToggle, { type ListDisplayMode } from '@/components/ui/list-view-toggle';
import { DateField } from '@/components/ui/date-field';
import { istDayKey } from '@/lib/utils/timezone';
import { assessmentService, ASSESSMENT_PAGE_INCLUDE, SYSTEM_CREATOR, type AssessmentResponse, type AssessmentListFilterParams, type AssessmentPageParams, type AssessmentListSortKey, type AssessmentFilterOptions } from '@/lib/services/assessmentService';
import { usePagedList } from '@/lib/hooks/usePagedList';
import { formatISTStamp, parseIST } from '@/lib/utils/dateUtils';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { readListSnapshot, writeListSnapshot, clearListSnapshots, perfNote } from '@/lib/utils/listSnapshot';
import { useAuth } from '@/lib/hooks/useAuth';
import { TABLE_EMPTY_PANEL_CLASS } from '@/lib/constants/tableEmptyPanel';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { Button } from '@/components/ui/button';
import AppModal from '@/components/ui/app-modal';
import ExportColumnsModal from '@/components/ExportColumnsModal';
import GridCardSelect, { gridCardSelectedClass } from '@/components/ui/grid-card-select';
import { useArchiveAssessmentConfirm } from '@/components/assessments/ArchiveAssessmentModal';
import { useDeleteRecordConfirm } from '@/components/recruitment/DeleteRecordModal';
import { PAGER_LIST_PARAM, rememberAssessmentPagerOrder, type AssessmentPagerList } from '@/lib/utils/assessmentPagerList';
import { isAllowedVersion } from '@/lib/utils/versionLimit';
import { FolderIconIllustration } from '@/components/ui/illustrated-empty-state';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';

/* The whole set is read (pages of 100, `listAssessmentsBatched`), the same
   batch size and the same reason as the Assessments dashboard's own list: the
   /assessments endpoint takes only jd_id, status, search and paging, so every
   filter this screen offers (job, job version, assessment version, created-on
   range) and every sort has to run over the WHOLE result set. Filtering one
   server page would silently scope "Job Version = V3" to whatever happened to
   be on screen, and sorting it would order 20 rows out of 156. */

/* ── Row model ─────────────────────────────────────────────────────────────
   One flat row per assessment, derived once from the API shape so the table,
   the sort comparators, the search matcher and the filter option lists all
   read the same fields. Everything here comes off AssessmentResponse — no
   column on this screen needed a new endpoint or a second request. */
interface AssessmentRow {
  id: string;
  assessmentId: string;      // AS-022, the assessment's own human id (searched, not a column)
  title: string;
  jobId: string;             // JD-014            -> column 1
  jdId: string;              // jd_id, the JD row's UUID (Edit's Configure route)
  jobName: string;           // "Senior Java …"   -> column 2
  jobVersion: number;        // jd_version        -> column 3
  assessmentVersion: number; // version           -> column 4
  rawStatus: string;         // draft | published | closed | archived
  status: string;            // Draft | Active | Completed | Archived  -> column 5
  invitations: number;       //                   -> column 6
  completed: number;         // completed_count   -> column 7 (candidates who completed it)
  createdAt: string;         // ISO               -> column 7
  createdSort: number;       // epoch ms, so the sort never re-parses
  /* When this version was published, epoch ms (0 = never): the API's
     `published_at`, or — for a published row the API returned without one —
     its `updated_at`, the moment its status last changed. The default order. */
  publishedSort: number;
  /* When this version last changed (the API's `updated_at`, else
     `created_at`), epoch ms — for a draft, when it was created or last moved
     into / edited in Draft. The Draft tab's default order. */
  updatedSort: number;
  jobKey: string;            // the job every version shares (jd_short_id, else jd_id)
  createdBy: string;         //                   -> column 8
  /** The API record the row was built from — handed to the host's
   *  `extraRowActions`, so its own handlers act on the same record. */
  raw: AssessmentResponse;
}

/** One ⋮ menu item. Exported for the host's `extraRowActions`. */
export type AssessmentRowAction = {
  key: string;
  label: string;
  icon: typeof Eye;
  iconClassName: string;
  run: () => void;
  destructive?: boolean;
  /** Shown in the menu's own disabled state, reason on hover. */
  disabled?: boolean;
  title?: string;
};

/* The status a recruiter reads, from the status the backend stores. `published`
   is shown as Active because that is the word the rest of the product uses for
   a live assessment (the dashboard's Active tab asks the API for `published`).
   Closed and archived are NOT collapsed into either: this screen's Status
   filter offers only Active and Draft, but a row that is genuinely archived
   must not be labelled Draft just because the filter has no name for it. */
const STATUS_LABEL: Record<string, string> = {
  published: 'Active',
  draft: 'Draft',
  closed: 'Completed',
  archived: 'Archived',
};

const toRow = (a: AssessmentResponse): AssessmentRow => {
  const raw = String(a.status || 'draft').toLowerCase();
  return {
    id: a.id,
    assessmentId: a.short_id || '',
    title: a.title || 'Untitled assessment',
    jobId: a.jd_short_id || '',
    jdId: a.jd_id || '',
    jobName: a.jd_title || 'General Assessment',
    jobVersion: a.jd_version ?? 1,
    assessmentVersion: a.version ?? 1,
    rawStatus: raw,
    status: STATUS_LABEL[raw] || 'Draft',
    invitations: a.invitations_count ?? 0,
    completed: a.completed_count ?? 0,
    createdAt: a.created_at,
    createdSort: parseIST(a.created_at).getTime() || 0,
    publishedSort: (() => {
      const stamp = a.published_at || (raw === 'published' ? a.updated_at : undefined);
      return stamp ? parseIST(stamp).getTime() || 0 : 0;
    })(),
    jobKey: a.jd_short_id || a.jd_id || `__unlinked__${a.id}`,
    updatedSort: (a.updated_at ? parseIST(a.updated_at).getTime() : 0) || parseIST(a.created_at).getTime() || 0,
    createdBy: a.created_by_name || 'System',
    raw: a,
  };
};

/* ── Status badge ──────────────────────────────────────────────────────────
   Text only, no icon: nine columns of data is already dense, and a dot or tick
   inside every badge in a 20-row column is decoration that has to be looked
   past. Green for live, amber for unfinished — the same two readings the
   dashboard's row pills use — and slate for the two terminal states, which are
   deliberately quieter than both. */
const STATUS_BADGE: Record<string, string> = {
  Active: 'bg-success-subtle text-success ring-success-line',
  Draft: 'bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/20',
  Completed: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-700/40 dark:text-slate-300 dark:ring-slate-600',
  Archived: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-700/40 dark:text-slate-400 dark:ring-slate-600',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ring-1 ${
        STATUS_BADGE[status] || STATUS_BADGE.Draft
      }`}
    >
      {status}
    </span>
  );
}

/* ── Version chip ──────────────────────────────────────────────────────────
   Job versions blue, assessment versions cyan — the same two colours, in the
   same roles, as the Assessment Version History panel's chips, so a V3 means
   the same thing and looks the same wherever it is read. Kept as a compact
   mono-width pill so a column of them lines up. */
/* The job's Disabled / Archived / Draft badge beside its name — the AI
   Interview one (Job Openings styling), with this page's lock messages. */
const JOB_STATUS_TITLE: Record<JobStatusBadgeKind, string> = {
  disabled: ASSESSMENT_JOB_DISABLED_MESSAGE,
  archived: ASSESSMENT_JOB_ARCHIVED_MESSAGE,
  draft: 'This job is in Draft.',
};

export function AssessmentJobStatusBadge({ kind }: { kind: JobStatusBadgeKind }) {
  return <JobStatusBadge kind={kind} title={JOB_STATUS_TITLE[kind]} />;
}

export function VersionPill({ kind, version, label }: {
  kind: 'job' | 'assessment';
  version: number;
  /** Shown before the number ("Job V1") where the pill stands without a
   *  column heading to name it — a card. Omitted, the pill reads "V1". */
  label?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ring-1 ${
        kind === 'job'
          ? 'text-brand-blue bg-brand-blue/10 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35'
          : 'text-brand-cyan bg-brand-cyan/10 ring-brand-cyan/20 dark:bg-brand-cyan/20 dark:text-cyan-200 dark:ring-brand-cyan/35'
      }`}
    >
      {label ? `${label} ` : ''}V{version}
    </span>
  );
}

/* ── Created By ────────────────────────────────────────────────────────────
   Initials rather than a photo: there is no avatar URL on AssessmentResponse,
   so a real avatar would be a second request per distinct author for a column
   the spec asks to keep subtle. The monogram gives the column a scannable left
   edge without inventing data. */
function CreatedBy({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0 max-w-[10rem]">
      <NameAvatar name={name} size="xs" title="" />
      <span className="truncate tf-body-secondary" title={name}>
        {name}
      </span>
    </span>
  );
}

/* ── Sorting ───────────────────────────────────────────────────────────────
   One comparator per sortable column, keyed by the same string the header
   button sends, so a header can never sort by a different field than it names.
   Every comparator is written ASCENDING and the direction is applied once
   below — a per-column descending branch is how a table ends up with one
   column that sorts backwards. */
type SortKey =
  /* The default order, not a column: latest publish first (see `sorted`). */
  | 'published'
  | 'jobId' | 'jobName' | 'jobVersion' | 'assessmentVersion'
  | 'status' | 'invitations' | 'completed' | 'createdAt' | 'createdBy';

const text = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

const COMPARATORS: Record<SortKey, (a: AssessmentRow, b: AssessmentRow) => number> = {
  published: (a, b) => a.publishedSort - b.publishedSort,
  jobId: (a, b) => text(a.jobId, b.jobId),
  jobName: (a, b) => text(a.jobName, b.jobName),
  jobVersion: (a, b) => a.jobVersion - b.jobVersion,
  assessmentVersion: (a, b) => a.assessmentVersion - b.assessmentVersion,
  /* Status sorts by MEANING, not alphabetically: Active, Draft, Completed,
     Archived is the lifecycle order, and it is the order the reader expects
     when they click the column. Alphabetical would open on Archived. */
  status: (a, b) => {
    const order = ['Active', 'Draft', 'Completed', 'Archived'];
    return order.indexOf(a.status) - order.indexOf(b.status);
  },
  invitations: (a, b) => a.invitations - b.invitations,
  completed: (a, b) => a.completed - b.completed,
  createdAt: (a, b) => a.createdSort - b.createdSort,
  createdBy: (a, b) => text(a.createdBy, b.createdBy),
};

interface ColumnDef {
  key: SortKey;
  label: string;
  /** Column alignment; version and count columns are centred. */
  align?: 'left' | 'center' | 'right';
  /** Hidden below this breakpoint. The nine columns do not all fit a tablet. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
}

/* The exact column order this screen specifies. Job ID, Job Name, Job Version
   and Assessment Version are four separate columns on purpose — a combined
   "Job (V3)" cell cannot be sorted or filtered by version. */
const COLUMNS: ColumnDef[] = [
  { key: 'jobId', label: 'JD ID' },
  { key: 'jobName', label: 'Job Name' },
  { key: 'jobVersion', label: 'Job Version', align: 'center' },
  { key: 'assessmentVersion', label: 'Assessment Version', align: 'center' },
  { key: 'status', label: 'Status' },
  { key: 'invitations', label: 'Invitations Sent', align: 'center' },
  { key: 'completed', label: 'Completed', align: 'center' },
  /* Created On + Created By in one column: date, with who underneath.
     From xl: at 1024 it sat entirely past the card edge (the table scrolled
     sideways and Completed slid under the pinned Actions column). */
  { key: 'createdAt', label: 'Created', hideBelow: 'xl' },
];

const HIDE_CLASS: Record<string, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

/** Filters, as one object so "apply" and "clear" are single assignments. */
interface Filters {
  job: string;               // jobId (JD-014); '' = any
  jobVersion: string;        // stringified number; '' = any
  assessmentVersion: string;
  status: string;            // 'published' | 'draft' | 'closed'; '' = any
  createdBy: string;         // author's user id / SYSTEM_CREATOR (filter-options `creator_options`); '' = any
  createdFrom: string;       // yyyy-mm-dd
  createdTo: string;
  type: string;              // 'Technical' | 'Coding' (round on) — Total Jobs' `type`; '' = any
}

const EMPTY_FILTERS: Filters = {
  job: '', jobVersion: '', assessmentVersion: '', status: '', createdBy: '', createdFrom: '', createdTo: '', type: '',
};

/* The Type filter: same values / `type` param as the Total Jobs panel. */
const TYPE_OPTIONS: SearchableSelectOption[] = [
  { value: 'Technical', label: 'Technical' },
  { value: 'Coding', label: 'Coding' },
];

const hasAnyFilter = (f: Filters) => Object.values(f).some((v) => v !== '');

/* The status a host can pin this table to, one per flat tab on the Assessments
   page. `archived` joins the two that were here because the Archived tab now
   lists ASSESSMENTS in this table, the way Draft always has, instead of the
   job-grouped list it used to draw — and the table already knew the status in
   every other respect: `STATUS_LABEL` names it, `STATUS_BADGE` has its slate
   pill, the Status sort puts it last in lifecycle order, and `rowActions`
   offers an archived row View but not Edit. */
type FixedAssessmentStatus = 'published' | 'draft' | 'archived';

interface AllAssessmentsTableProps {
  embedded?: boolean;
  fixedStatus?: FixedAssessmentStatus;
  title?: string;
  description?: string;
  /** Bumped by the page's Clear Sort button (next to the Settings tab, outside
   *  this table): each new value puts the sort back to its default. Only the
   *  sort — search, filters and the page stay as they are. */
  clearSortSignal?: number;
  /** The host's Sort by dropdown: reorders the rows while no column sort is applied. */
  sortPreset?: 'newest' | 'oldest' | 'active' | 'draft';
  /** Told whether the sort is at its default, so Clear Sort can disable
   *  itself when there is nothing to clear. */
  onSortDefaultChange?: (isDefault: boolean) => void;
  /** More ⋮ items for any row, from the host page — its Edit / Share /
   *  Track (`main`, after View) and Duplicate / Revoke (`more`, after View
   *  Results), so every tab offers what the same assessment's row offers on
   *  Total Jobs, through the same handlers. */
  extraRowActions?: (raw: AssessmentResponse) => { main: AssessmentRowAction[]; more: AssessmentRowAction[] } | undefined;
  /** Bumped by the host after one of those actions changes data (a share,
   *  a duplicate, a revoke) — the table refetches its rows. */
  reloadSignal?: number;
  /** Told how many rows this tab loaded (before search / filters), once a
   *  load settles — so the host's tab count is the same data as the list.
   *  `null` while loading or after a failed load. */
  onRowCountChange?: (count: number | null) => void;
  /** Told after one of this table's own status actions (Archive, Unarchive,
   *  Delete) succeeds, so the host can re-read what that action moved — its
   *  stat cards and tab counts — rather than keep the pre-action figures. */
  onMutated?: () => void;
  /** The host page's List/Card choice, shared by every tab. 'list' (the
   *  default) is the table; 'grid' is one card per row. */
  displayMode?: ListDisplayMode;
  /** When passed, the List/Card switch shows at the end of this table's
   *  toolbar row. */
  onDisplayModeChange?: (mode: ListDisplayMode) => void;
  /** Told the API records on screen each time a page lands — so the host can
   *  read what its row menus need (the versions of THESE jobs) instead of
   *  downloading every assessment. */
  onVisibleRowsChange?: (rows: AssessmentResponse[]) => void;
  /** Told this table's server filters while a search / filter narrows it
   *  (null when nothing does) — the host's tab badges count the same set. */
  onListFiltersChange?: (filters: AssessmentListFilterParams | null) => void;
  /** The host's pill-row slot: this table's Select all (this page's rows)
   *  is drawn there, before the tab pills. */
  selectAllSlot?: HTMLElement | null;
  /** Embedded in the Assessments tabs: the host's "no assessment in the module
   *  at all" flag. Every tab hides its toolbar on this one flag, so switching
   *  tabs never moves the pills under it. */
  moduleEmpty?: boolean;
}

const fixedStatusLabel = (status?: FixedAssessmentStatus) =>
  status === 'published' ? 'Active'
    : status === 'draft' ? 'Draft'
      : status === 'archived' ? 'Archived'
        : undefined;

/* The order every tab (All / Active / Draft / Archived) opens in, and what
   Clear Sort returns to: the most recently published assessment version
   first. */
const DEFAULT_SORT_KEY: SortKey = 'published';
const DEFAULT_SORT_DIR: 'asc' | 'desc' = 'desc';

/**
 * Every assessment of one tab's set, paged to the end, as table rows. Module
 * level so the page can warm a tab (`prefetchAssessmentRows`) before it is
 * opened, through the same code the table itself uses.
 */
async function fetchAssessmentRows(fixedStatus?: FixedAssessmentStatus, opts?: { fresh?: boolean }): Promise<AssessmentRow[]> {
  /* Pages of 100 one after another to the end (listAssessmentsBatched) — through
     the shared list cache, so the Assessments page reading the same set at the
     same time pays for it once. `fresh` (any reload after the first) always
     asks the server. */
  const collected = await listAssessmentsBatched(
    fixedStatus ? { status: fixedStatus } : {},
    opts?.fresh ? { fresh: true } : { reuseRecent: true },
  );
  /* Offset paging over a list that can change between batches (a row
     created or archived mid-walk) can hand the same assessment back on two
     pages — one row per id. */
  const seen = new Set<string>();
  return collected.filter((a) => !seen.has(a.id) && !!seen.add(a.id)).map(toRow);
}

/** Loads a tab's rows and remembers them, so opening that tab draws at once. */
export async function prefetchAssessmentRows(fixedStatus?: FixedAssessmentStatus): Promise<void> {
  const rows = await fetchAssessmentRows(fixedStatus);
  writeListSnapshot(`assessments:rows:${fixedStatus ?? 'all'}`, rows);
}

export default function AllAssessmentsTable({ embedded = false, fixedStatus, title, description, clearSortSignal, sortPreset = 'newest', onSortDefaultChange, onRowCountChange, extraRowActions, reloadSignal = 0, onMutated, displayMode = 'list', onDisplayModeChange, onVisibleRowsChange, onListFiltersChange, selectAllSlot, moduleEmpty }: AllAssessmentsTableProps = {}) {
  const router = useRouter();
  const { isTenantAdmin, user, hasPermissionCode } = useAuth();
  const canUpdateAssessment = isTenantAdmin || (user?.permissions?.canUpdateAssessments ?? false);
  // Archive / Unarchive = Assessments Edit (the server: archive → assessments:archive,
  // which falls back to the Edit column; unarchive → assessments:update).
  const canArchiveAssessment = isTenantAdmin || hasPermissionCode('assessments:update');
  const canDeleteAssessment = isTenantAdmin || (user?.permissions?.canDeleteAssessments ?? false);
  // `assessments:export` by permission code — not the legacy `canExport` flag,
  // which is shared with internal_db:export.
  const canExport = isTenantAdmin || hasPermissionCode('assessments:export');
  const { confirmArchive, archiveConfirmModal } = useArchiveAssessmentConfirm();
  const { confirmDelete, deleteConfirmModal } = useDeleteRecordConfirm('Assessment');
  const fixedLabel = fixedStatusLabel(fixedStatus);
  /* Both lines of the page header. Read only when this table is on its OWN
     route — see the header block below, which `embedded` drops whole. On the
     Assessments page the tab pill directly above the list already names it,
     and a heading repeating the pill over a paragraph repeating the heading
     was two lines of furniture between the toolbar and the rows. */
  const heading = title || (fixedLabel ? `${fixedLabel} Assessments` : 'All Assessments');
  const subheading = description || (
    fixedStatus === 'published'
      ? 'View and manage published assessments ready for candidate invites.'
      : fixedStatus === 'draft'
        ? 'View and manage draft assessments that are still being prepared.'
        : fixedStatus === 'archived'
          ? 'Assessments taken out of circulation. Archived assessments cannot be edited or sent.'
          : 'View and manage all assessments across jobs and job versions.'
  );

  /* Search is applied as you type (debounced), because a search box that needs
     a second click to take effect reads as broken. The FILTERS go through the
     More Filters popup: its controls edit `draftFilters`, Apply commits them to
     `filters` (which the table reads), and closing without Apply drops them. */
  const [search, setSearch] = useState('');
  const appliedSearch = useDebounce(search, 300);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);
  const updateDraft = (patch: Partial<Filters>) => setDraftFilters((d) => ({ ...d, ...patch }));

  const [sortKey, setSortKey] = useState<SortKey>(DEFAULT_SORT_KEY);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(DEFAULT_SORT_DIR);

  const [page, setPage] = useState(1);
  /* Total Jobs' starting size (the Assessments page's assessmentItemsPerPage). */
  const [pageSize, setPageSize] = useState(10);

  /* Search, filters, sort and the page survive opening an assessment and
     coming back (breadcrumb / Back / browser back) and a tab switch — this
     table remounts per tab, so the snapshot is per tab. The page is applied
     last: every narrowing handler resets it as an event, not an effect, so
     nothing here throws the restored page away. */
  const listStateRestored = useListStatePersistence(
    `assessments-table:${fixedStatus ?? 'all'}`,
    { search, filters, sortKey, sortDir, page, pageSize },
    (s) => {
      if (typeof s.search === 'string') setSearch(s.search);
      if (s.filters && typeof s.filters === 'object') {
        const restored = { ...EMPTY_FILTERS, ...s.filters };
        /* A state saved before the sentinel became 'system' (AI Interview's). */
        if (restored.createdBy === '__system__') restored.createdBy = SYSTEM_CREATOR;
        setFilters(restored);
      }
      if (typeof s.sortKey === 'string' && s.sortKey in COMPARATORS) setSortKey(s.sortKey);
      if (s.sortDir === 'asc' || s.sortDir === 'desc') setSortDir(s.sortDir);
      if (typeof s.pageSize === 'number' && s.pageSize > 0) setPageSize(s.pageSize);
      if (typeof s.page === 'number' && s.page >= 1) setPage(s.page);
    },
  );
  /* One request on landing, for the restored state: held until the restore
     has applied and a restored search has got through the debounce. */
  const pagedEnabled = listStateRestored && search === appliedSearch;

  /* Clear Sort. The first value is whatever the signal was when this tab
     mounted, so arriving on a tab never clears anything — only a click does. */
  const lastClearSortSignal = useRef(clearSortSignal);
  useEffect(() => {
    if (clearSortSignal === lastClearSortSignal.current) return;
    lastClearSortSignal.current = clearSortSignal;
    setSortKey(DEFAULT_SORT_KEY);
    setSortDir(DEFAULT_SORT_DIR);
  }, [clearSortSignal]);

  const isDefaultSort = sortKey === DEFAULT_SORT_KEY && sortDir === DEFAULT_SORT_DIR;
  useEffect(() => {
    onSortDefaultChange?.(isDefaultSort);
  }, [isDefaultSort, onSortDefaultChange]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  /* ── Load: ONE server page ────────────────────────────────────────────────
     The tab used to read EVERY assessment (pages of 100 to the end) and
     search / filter / sort / page in the browser. The server does all four
     now, from the same filter builder its /stats uses, so this asks for the
     ten rows on screen (usePagedList: cached per query, previous rows kept on
     screen while the next page loads, next page prefetched). */
  const serverSort = (() => {
    /* The default order: latest publish first, or — on Draft / Archived —
       latest change first. */
    const key: AssessmentListSortKey = sortKey === 'published'
      ? (fixedStatus === 'draft' || fixedStatus === 'archived' ? 'updated' : 'published')
      : sortKey;
    let dir = sortDir;
    let statusFirst: string | undefined;
    /* The host's Sort by applies on top of the default order only. */
    if (sortKey === DEFAULT_SORT_KEY && sortDir === DEFAULT_SORT_DIR) {
      if (sortPreset === 'oldest') dir = 'asc';
      else if (sortPreset === 'active') statusFirst = 'published';
      else if (sortPreset === 'draft') statusFirst = 'draft';
    }
    return { sort_by: key, sort_dir: dir, status_first: statusFirst };
  })();
  const listFilters: AssessmentListFilterParams = {
    status: fixedStatus || filters.status || undefined,
    search: appliedSearch.trim() || undefined,
    /* One box: Job ID, Job Name, assessment title and AS-N. */
    search_scope: appliedSearch.trim() ? 'all' : undefined,
    job: filters.job || undefined,
    jd_version: filters.jobVersion ? Number(filters.jobVersion) : undefined,
    version: filters.assessmentVersion ? Number(filters.assessmentVersion) : undefined,
    created_by: filters.createdBy || undefined,
    created_from: filters.createdFrom || undefined,
    created_to: filters.createdTo || undefined,
    type: filters.type || undefined,
  };
  const pagedQuery: AssessmentPageParams = { ...listFilters, ...serverSort, page, page_size: pageSize };
  const paged = usePagedList<AssessmentResponse, unknown, AssessmentPageParams>({
    name: `assessments:table:${fixedStatus ?? 'all'}`,
    query: pagedQuery,
    /* The page's jobs' versions, lineages and version counts ride along
       (`include`), so the host's follow-up reads need no round trip. */
    fetchPage: (q) => assessmentService.listPage({ ...q, include: ASSESSMENT_PAGE_INCLUDE }),
    enabled: pagedEnabled,
  });
  const rows = useMemo(() => {
    /* Offset paging over a list that can change under it can repeat a row. */
    const seen = new Set<string>();
    return paged.items.filter((a) => !seen.has(a.id) && !!seen.add(a.id)).map(toRow);
  }, [paged.items]);
  const totalMatching = paged.total;
  /* Every row this table has shown, by id — the ticked rows of other pages
     (bulk actions, export) are read from here. */
  const knownRowsRef = useRef(new Map<string, AssessmentRow>());
  useEffect(() => {
    for (const row of rows) knownRowsRef.current.set(row.id, row);
    if (rows.length) onVisibleRowsChange?.(rows.map((r) => r.raw));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  /* Each row's job version status (by JD id): on an Archived / Disabled job
     version every action that changes the assessment is off — the Assessments
     page's rule. One batched read. */
  const [jobVersionStatusById, setJobVersionStatusById] = useState<Record<string, string>>({});
  /* Every version of each row's job, from the same read — the Job Name badge
     is judged on the whole job (jobLockBadgeFor), as on AI Interview. */
  const [jobLineageById, setJobLineageById] = useState<Record<string, JDLineageVersion[]>>({});
  useEffect(() => {
    const missing = Array.from(new Set(rows.map((r) => r.jdId).filter((id) => id && !(id in jobVersionStatusById))));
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
  }, [rows]);
  /* Keep those statuses live — a job disabled / archived / re-enabled
     anywhere re-reads every row's job at once (see useJobStatusRefresh). */
  useJobStatusRefresh(() => {
    const ids = Array.from(new Set(rows.map((r) => r.jdId).filter((id): id is string => !!id)));
    if (ids.length === 0) return;
    loadJobVersionLineages(ids, { fresh: true })
      .then((lineages) => {
        setJobVersionStatusById((prev) => ({ ...prev, ...jobVersionStatusesFrom(lineages) }));
        setJobLineageById((prev) => ({ ...prev, ...lineages }));
      })
      .catch(() => { /* keep what is shown; the next trigger tries again */ });
  });
  /** The row's job badge: its linked job version's status, judged on the whole
   *  job. Nothing until that status has loaded. */
  const jobBadge = (row: AssessmentRow) => {
    const kind = row.jdId ? jobLockBadgeFor(jobVersionStatusById[row.jdId], jobLineageById[row.jdId]) : null;
    return kind ? <AssessmentJobStatusBadge kind={kind} /> : null;
  };
  /* Held for the restore / a restored search: the skeleton, not a
     one-render "no assessments" flash. */
  const isLoading = paged.loading
    || (paged.items.length === 0 && !paged.error && !pagedEnabled);
  const error: string | null = paged.error
    ? (paged.error instanceof Error ? paged.error.message : 'Failed to load assessments')
    : null;
  useEffect(() => {
    if (paged.error) console.error('[TalentFlow] Failed to load assessments:', paged.error);
  }, [paged.error]);
  useEffect(() => {
    onRowCountChange?.(isLoading || error ? null : totalMatching);
  }, [isLoading, error, totalMatching, onRowCountChange]);

  /* Retry / refresh after a change: re-read the current page from the server
     (the write itself already cleared the shared list cache). */
  const { refresh: refreshPaged } = paged;
  const lastReloadSignal = useRef(reloadSignal);
  useEffect(() => {
    if (reloadSignal === lastReloadSignal.current) return;
    lastReloadSignal.current = reloadSignal;
    refreshPaged();
  }, [reloadSignal, refreshPaged]);
  const retry = () => refreshPaged();
  const refreshRows = () => refreshPaged();

  /* ── Filter option lists ─────────────────────────────────────────────────
     Read from the server (/assessments/filter-options) when the panel first
     opens — they used to be derived from the full list this tab downloaded,
     which it no longer does. Still only values some assessment has. */
  const [filterOptions, setFilterOptions] = useState<AssessmentFilterOptions | null>(null);
  useEffect(() => {
    /* Also when a restored Job / Created By filter needs its chip label. */
    if ((!filtersOpen && !filters.createdBy && !filters.job) || filterOptions) return;
    let alive = true;
    assessmentService.getFilterOptions(fixedStatus)
      .then((opts) => { if (alive) setFilterOptions(opts); })
      .catch((err) => console.warn('[TalentFlow] filter options failed:', err));
    return () => { alive = false; };
  }, [filtersOpen, filterOptions, fixedStatus, filters.createdBy, filters.job]);
  const jobOptions: SearchableSelectOption[] = useMemo(
    () => (filterOptions?.jobs ?? []).map((j) => ({
      value: j.value,
      // The job id is in the label as well as the hint so the filter box
      // matches on either "Senior Java" or "JD-014".
      label: `${j.label} (${j.value})`,
      hint: String(j.count),
    })),
    [filterOptions],
  );
  const toVersionOptions = (list: number[] | undefined): SearchableSelectOption[] =>
    (list ?? []).filter(isAllowedVersion).map((v) => ({ value: String(v), label: `V${v}` }));
  const jobVersionOptions = useMemo(() => toVersionOptions(filterOptions?.job_versions), [filterOptions]);
  const assessmentVersionOptions = useMemo(() => toVersionOptions(filterOptions?.versions), [filterOptions]);
  /* By user id (SYSTEM_CREATOR = rows shown as "System"), so two authors
     with the same name never collide; names only from an older backend. */
  const creatorOptions: SearchableSelectOption[] = useMemo(
    () => filterOptions?.creator_options
      ?? (filterOptions?.creators ?? []).map((c) => ({ value: c, label: c })),
    [filterOptions],
  );

  /* Status: Active, Draft and Completed (closed) — Completed has no tab of
     its own, so this is where it is isolated. Written as data rather than as
     markup so the chip label below reads from the same place the dropdown does. */
  const STATUS_OPTIONS: SearchableSelectOption[] = [
    { value: 'published', label: 'Active' },
    { value: 'draft', label: 'Draft' },
    { value: 'closed', label: 'Completed' },
  ];

  /* ── Search + filter + sort ── on the server (see the load above). The
     pager is clamped on read: a refetch that shrinks the set while the reader
     sits on the last page must not leave it pointing past the end. */
  const totalPages = Math.max(1, Math.ceil(totalMatching / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  useEffect(() => {
    if (pagedEnabled && !isLoading && page > totalPages) setPage(totalPages);
  }, [pagedEnabled, isLoading, page, totalPages]);
  const pageRows = rows;

  /* ── Row selection ─────────────────────────────────────────────────────
     The AI Interviews All / Active / Draft / Archived table's checkbox
     column, and what it is for: the Actions (N) menu below — Export,
     Archive, Unarchive, Delete — over the ticked rows. Selection survives
     paging; it is pruned to the rows that still exist after a reload or a
     narrower filter. */
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectedIdsRef = useRef(selectedIds);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  /* Pruned to what still matches after a narrower filter / search or a
     reload — asked of the server (/assessments/ids, same filters), since the
     ticked rows may sit on pages not loaded. */
  const listFiltersKey = JSON.stringify(listFilters);
  useEffect(() => {
    if (selectedIdsRef.current.size === 0) return;
    let alive = true;
    assessmentService.listIds(JSON.parse(listFiltersKey))
      .then((ids) => {
        if (!alive) return;
        const matching = new Set(ids);
        setSelectedIds((prev) => {
          const next = new Set([...prev].filter((id) => matching.has(id)));
          return next.size === prev.size ? prev : next;
        });
      })
      .catch(() => { /* keep the selection; the bulk call reports per row */ });
    return () => { alive = false; };
  }, [listFiltersKey, paged.items]);
  const toggleSelected = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((row) => selectedIds.has(row.id));
  const toggleAllOnPage = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageRows.forEach((row) => next.delete(row.id));
      else pageRows.forEach((row) => next.add(row.id));
      return next;
    });
  /* Select all — every assessment matching the search / filters, across
     pages: the ids from /assessments/ids (same filters), and the rows not
     shown yet read by id, since Actions and Export work from the rows. */
  const [selectingAll, setSelectingAll] = useState(false);
  const selectAllMatching = async () => {
    if (selectingAll) return;
    setSelectingAll(true);
    try {
      const ids = await assessmentService.listIds(listFilters);
      const missing = ids.filter((id) => !knownRowsRef.current.has(id));
      for (let i = 0; i < missing.length; i += 100) {
        const chunk = missing.slice(i, i + 100);
        const res = await assessmentService.listPage({
          status: listFilters.status, page: 1, page_size: chunk.length, ids: chunk.join(','), include: ASSESSMENT_PAGE_INCLUDE,
        });
        for (const a of res.items || []) knownRowsRef.current.set(a.id, toRow(a));
      }
      setSelectedIds(new Set(ids));
    } catch (err) {
      showErrorToast(err, "Couldn't select every assessment");
    } finally {
      setSelectingAll(false);
    }
  };
  const selectedRows = useMemo(
    () => [...selectedIds].map((id) => knownRowsRef.current.get(id)).filter((row): row is AssessmentRow => !!row),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedIds, rows],
  );

  const isNarrowed = !!appliedSearch.trim() || hasAnyFilter(filters);
  /* The host's tab badges follow this search / filter set. */
  const narrowedFiltersKey = isNarrowed ? JSON.stringify(listFilters) : '';
  useEffect(() => {
    onListFiltersChange?.(narrowedFiltersKey ? (JSON.parse(narrowedFiltersKey) as AssessmentListFilterParams) : null);
  }, [narrowedFiltersKey, onListFiltersChange]);

  /* Every action that can shrink the result set also returns to page 1.
     Done here rather than in an effect watching the filters: narrowing is an
     EVENT, and an effect that mirrors it fires a second render pass for
     something the event already knew. The `safePage` clamp above stays as the
     backstop for the one case no handler can catch — rows disappearing under a
     refetch while the reader sits on the last page. */
  const searchAndReset = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const clearAll = () => {
    setFilters(EMPTY_FILTERS);
    setSearch('');
    setPage(1);
  };

  /* Applying the popup and removing ONE chip (which clears that dimension)
     both narrow the result set, so both return to page 1. */
  const updateFilters = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  /* ── Chips ───────────────────────────────────────────────────────────────
     One per active dimension, labelled with the value the user picked rather
     than the value stored: the Job chip names the job, not JD-014, and the
     date chip is a single range rather than two half-chips a reader has to
     assemble. */
  const chips: FilterChip[] = useMemo(() => {
    const out: FilterChip[] = [];
    if (filters.job) {
      const job = filterOptions?.jobs.find((j) => j.value === filters.job);
      out.push({
        key: 'job',
        label: 'Job',
        value: job ? `${job.label} (${job.value})` : filters.job,
        onRemove: () => updateFilters({ job: '' }),
      });
    }
    if (filters.jobVersion) {
      out.push({
        key: 'jobVersion', label: 'Job Version', value: `V${filters.jobVersion}`,
        onRemove: () => updateFilters({ jobVersion: '' }),
      });
    }
    if (filters.assessmentVersion) {
      out.push({
        key: 'assessmentVersion', label: 'Assessment Version', value: `V${filters.assessmentVersion}`,
        onRemove: () => updateFilters({ assessmentVersion: '' }),
      });
    }
    if (!fixedStatus && filters.status) {
      out.push({
        key: 'status', label: 'Status',
        value: STATUS_OPTIONS.find((s) => s.value === filters.status)?.label || filters.status,
        onRemove: () => updateFilters({ status: '' }),
      });
    }
    if (filters.createdBy) {
      out.push({
        key: 'createdBy', label: 'Created By',
        value: creatorOptions.find((c) => c.value === filters.createdBy)?.label
          ?? (filters.createdBy === SYSTEM_CREATOR ? 'System' : filters.createdBy),
        onRemove: () => updateFilters({ createdBy: '' }),
      });
    }
    if (filters.type) {
      out.push({
        key: 'type', label: 'Type', value: filters.type,
        onRemove: () => updateFilters({ type: '' }),
      });
    }
    if (filters.createdFrom || filters.createdTo) {
      const pretty = (d: string) =>
        d ? formatISTStamp(`${d}T00:00:00`).split(',')[0] : '';
      const from = pretty(filters.createdFrom);
      const to = pretty(filters.createdTo);
      out.push({
        key: 'created', label: 'Created',
        value: from && to ? `${from} – ${to}` : from ? `from ${from}` : `until ${to}`,
        onRemove: () => updateFilters({ createdFrom: '', createdTo: '' }),
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, filterOptions, fixedStatus, creatorOptions]);

  const activeFilterCount = chips.length;

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    /* A new column opens in its most useful direction rather than always
       ascending: dates and counts are read newest-/largest-first, names and
       ids A-Z. */
    setSortDir(key === 'createdAt' || key === 'invitations' || key === 'completed' ? 'desc' : 'asc');
  };

  /* ── Actions ─────────────────────────────────────────────────────────────
     Only what is valid for the row's status, read off the API's own status:
       Active   — Archive, View Assessment, View Results
       Draft    — Edit, View Assessment, Delete
       Archived — Unarchive, View Assessment, Delete (Archived tab), View Results (once someone has
                  completed it)
     Edit stays Draft-only — a published assessment is edited by duplicating
     it into a new version, which is the rule the creation flow already
     enforces. Each status change is the one the Assessments page's own menu
     makes (same endpoint, same confirm, same permission, same toast), and a
     row runs one at a time. */
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const runStatusAction = async (row: AssessmentRow, verb: string, action: () => Promise<unknown>, success: string) => {
    setBusyRowId(row.id);
    try {
      const result = await action();
      toast.success(success);
      /* The row takes the API's reply at once - its new status, or gone after
         a delete, or off a status tab it no longer belongs on - and the
         refetch below then confirms it. Only on success: a failed call
         throws past this. */
      const reply = result as AssessmentResponse | undefined;
      if (reply?.status) knownRowsRef.current.set(row.id, toRow(reply));
      if (verb === 'delete') knownRowsRef.current.delete(row.id);
      refreshRows();
      onMutated?.();
    } catch (err) {
      console.error(`Failed to ${verb} assessment:`, err);
      showErrorToast(err, `Couldn't ${verb} assessment`);
    } finally {
      setBusyRowId(null);
    }
  };

  const archiveRow = async (row: AssessmentRow) => {
    // Locked menu item is greyed with a tooltip; this is only a backstop.
    if (!canArchiveAssessment) return;
    const jobLock = await checkAssessmentJobLock(row.jdId);
    if (jobLock) {
      toast.error(jobLock);
      return;
    }
    if (!await confirmArchive({
      title: `${row.jobName || row.title || 'Untitled'} - Assessment`,
      version: row.assessmentVersion,
      createdAt: row.createdAt,
    })) return;
    void runStatusAction(row, 'archive', () => assessmentService.archive(row.id), 'Assessment archived');
  };

  /* The dedicated /{id}/unarchive endpoint — restores the status the
     assessment held right before it was archived, rather than hardcoding one. */
  const unarchiveRow = async (row: AssessmentRow) => {
    if (!canArchiveAssessment) return;
    const jobLock = await checkAssessmentJobLock(row.jdId);
    if (jobLock) {
      toast.error(jobLock);
      return;
    }
    void runStatusAction(row, 'unarchive', () => assessmentService.unarchive(row.id), 'Assessment restored to Active');
  };

  /* The page's own delete rules: drafts only (the endpoint's), and never once
     a candidate has been invited. */
  const deleteRow = async (row: AssessmentRow) => {
    if (!canDeleteAssessment) return;
    if (row.invitations > 0 || row.completed > 0) {
      toast.error('Cannot delete — candidates have already been invited to this assessment');
      return;
    }
    const jobLock = await checkAssessmentJobLock(row.jdId);
    if (jobLock) {
      toast.error(jobLock);
      return;
    }
    if (!await confirmDelete({
      jobShortId: row.raw.jd_short_id,
      jobTitle: row.jobName || row.title,
      jobVersion: row.jobVersion,
      version: row.assessmentVersion,
      createdAt: row.createdAt,
      createdBy: row.raw.created_by_name,
    })) return;
    void runStatusAction(row, 'delete', () => assessmentService.delete(row.id), 'Assessment deleted');
  };

  /* ── Bulk Archive / Unarchive / Delete ─────────────────────────────────
     Per row, the SAME rule the row's ⋮ menu applies (permission, Disabled /
     Archived job version, drafts have no Archive, nobody invited for Delete,
     archived rows delete from the Archived tab). A row that fails it is
     skipped and named in the confirm. There is no bulk endpoint: each
     eligible row gets the row action's own call, four at a time. */
  type BulkVerb = 'archive' | 'unarchive' | 'delete';
  const bulkSkipReason = (row: AssessmentRow, verb: BulkVerb): string => {
    if (!(verb === 'delete' ? canDeleteAssessment : canArchiveAssessment)) return `You do not have permission to ${verb} assessments`;
    const jobLock = assessmentJobLockMessage(jobVersionStatusById[row.jdId]);
    if (jobLock) return jobLock;
    if (verb === 'archive') {
      if (row.rawStatus === 'archived') return 'Already archived';
      if (row.rawStatus === 'draft') return 'Drafts cannot be archived — delete them instead';
      return '';
    }
    if (verb === 'unarchive') return row.rawStatus === 'archived' ? '' : 'Not archived';
    if (row.invitations > 0 || row.completed > 0) return 'Candidates have already been invited';
    if (row.rawStatus === 'archived' && fixedStatus !== 'archived') return 'Archived — delete it from the Archived tab';
    return '';
  };
  const bulkPlan = (verb: BulkVerb) => {
    const eligible: AssessmentRow[] = [];
    const skipped = new Map<string, number>();
    for (const row of selectedRows) {
      const reason = bulkSkipReason(row, verb);
      if (reason) skipped.set(reason, (skipped.get(reason) ?? 0) + 1);
      else eligible.push(row);
    }
    return { eligible, skipped, skippedCount: selectedRows.length - eligible.length };
  };
  const BULK_COPY: Record<BulkVerb, { label: string; title: string; past: string; ing: string }> = {
    archive: { label: 'Archive', title: 'Archive assessments', past: 'archived', ing: 'Archiving' },
    unarchive: { label: 'Unarchive', title: 'Unarchive assessments', past: 'restored', ing: 'Restoring' },
    delete: { label: 'Delete', title: 'Delete assessments', past: 'deleted', ing: 'Deleting' },
  };
  const [bulkVerb, setBulkVerb] = useState<BulkVerb | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const runBulk = async () => {
    if (!bulkVerb) return;
    const verb = bulkVerb;
    const { eligible, skippedCount } = bulkPlan(verb);
    const call = (row: AssessmentRow) =>
      verb === 'archive' ? assessmentService.archive(row.id)
        : verb === 'unarchive' ? assessmentService.unarchive(row.id)
          : assessmentService.delete(row.id);
    setBulkRunning(true);
    // Close the confirm right away; the count runs in one toast (as for ZIP).
    setBulkVerb(null);
    const label = `${BULK_COPY[verb].ing} ${eligible.length} assessment${eligible.length === 1 ? '' : 's'}…`;
    const toastId = toast.loading(eligible.length > 1 ? `${label} 0/${eligible.length}` : label);
    let done = 0;
    let failed = 0;
    const failedIds = new Set<string>();
    const queue = [...eligible];
    const worker = async () => {
      while (queue.length) {
        const row = queue.shift()!;
        try {
          await call(row);
          done += 1;
        } catch (err) {
          console.error(`Bulk ${verb} failed for assessment ${row.id}:`, err);
          failed += 1;
          failedIds.add(row.id);
        }
        if (eligible.length > 1) toast.loading(`${label} ${done + failed}/${eligible.length}`, { id: toastId });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
    setBulkRunning(false);
    /* Any success clears the selection (hiding the Actions menu); rows that
       failed stay ticked for a retry. All failed → selection kept as is. */
    if (done > 0) setSelectedIds(failedIds);
    const parts = [`${done} ${BULK_COPY[verb].past}`];
    if (skippedCount) parts.push(`${skippedCount} skipped`);
    if (failed) parts.push(`${failed} failed`);
    (failed ? toast.error : done ? toast.success : toast.warning)(parts.join(' · '), { id: toastId });
    refreshRows();
    onMutated?.();
  };

  /* ── Bulk Export ── The ticked rows, the columns picked in the popup. */
  const EXPORT_COLUMNS = [
    { id: 'jobId', label: 'JD ID' },
    { id: 'jobName', label: 'Job Name' },
    { id: 'jobVersion', label: 'Job Version' },
    { id: 'assessmentVersion', label: 'Assessment Version' },
    { id: 'status', label: 'Status' },
    { id: 'invitations', label: 'Invitations Sent' },
    { id: 'completed', label: 'Completed' },
    { id: 'created', label: 'Created' },
  ];
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'xls'>('csv');
  const handleExport = async (ids: string[]) => {
    if (!canExport) return;
    if (selectedRows.length === 0) {
      toast.warning('No assessments to export');
      return;
    }
    const cols = EXPORT_COLUMNS.filter((c) => ids.includes(c.id));
    // Created splits into its two parts, so each lands in its own column.
    const headers = cols.flatMap((c) => (c.id === 'created' ? ['Created On', 'Created By'] : [c.label]));
    const data = selectedRows.map((row) => cols.flatMap((c): string[] => {
      switch (c.id) {
        case 'jobId': return [row.jobId];
        case 'jobName': return [row.jobName];
        case 'jobVersion': return [`V${row.jobVersion}`];
        case 'assessmentVersion': return [`V${row.assessmentVersion}`];
        case 'status': return [row.status];
        case 'invitations': return [String(row.invitations)];
        case 'completed': return [String(row.completed)];
        case 'created': return [row.createdAt ? formatISTStamp(row.createdAt) : '', row.createdBy];
        default: return [''];
      }
    }));
    const baseName = `Assessments_${fixedLabel || 'All'}_${new Date().toISOString().slice(0, 10)}`;
    try {
      // Server authorisation + audit row BEFORE the file exists: a 403 or a
      // network failure aborts the export instead of leaving an unaudited file.
      await assessmentService.logListExport({
        format: exportFormat,
        record_count: selectedRows.length,
        export_type: 'assessment_list',
        tab: fixedStatus || 'all',
        ids: selectedRows.map((row) => row.id),
      }, { strict: true });
      await exportRows(exportFormat === 'csv' ? 'csv' : 'xlsx', headers, data, baseName);
    } catch (error) {
      showErrorToast(error, "Couldn't export assessments", { retry: () => { void handleExport(ids); } });
      return;
    }
    toast.success(`Exported ${selectedRows.length} records to ${exportFormat === 'csv' ? 'CSV' : 'Excel'}`);
    setShowExportModal(false);
    // Export done — clear the selection (hides the Actions menu); no refresh.
    setSelectedIds(new Set());
  };

  /* Which bulk items this tab offers: All → every one; Active / Draft →
     Archive + Delete; Archived → Unarchive + Delete. */
  const bulkVerbs: BulkVerb[] =
    fixedStatus === 'archived' ? ['unarchive', 'delete']
      : fixedStatus ? ['archive', 'delete']
        : ['archive', 'unarchive', 'delete'];
  const bulkActionsMenu = selectedRows.length > 0 ? (
    <ListBulkActions>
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
            {bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Actions ({selectedRows.length})
            <ChevronDown className="w-4 h-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
          <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
            {selectedRows.length.toLocaleString()} selected
          </div>
          <DropdownMenuItem
            aria-disabled={!canExport || undefined}
            title={canExport ? undefined : 'You do not have permission to export assessments'}
            onSelect={(e) => {
              if (!canExport) { e.preventDefault(); return; }
              setShowExportModal(true);
            }}
            className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExport ? 'cursor-pointer' : 'text-gray-400 cursor-not-allowed opacity-60'}`}
          >
            <FileDown className={`w-4 h-4 ${canExport ? 'text-menu-icon-download' : 'text-gray-300'}`} />
            <span>Export</span>
          </DropdownMenuItem>
          {bulkVerbs.map((verb) => {
            const { eligible, skipped } = bulkPlan(verb);
            const n = eligible.length;
            const total = selectedRows.length;
            /* RBAC rule: nothing hidden — with no eligible row the item stays,
               greyed, its reason on hover, and the click does nothing. */
            const reason = n === 0 ? [...skipped.keys()].join(' · ') : undefined;
            /* Why some (or all) ticked rows are skipped — the Job Openings ⓘ.
               Permission-locked: the hover text alone, as there. */
            const info = (verb === 'delete' ? canDeleteAssessment : canArchiveAssessment) ? bulkSkipInfo({ eligible: n, total, noun: 'assessments', reason: skipped }) : null;
            const Icon = verb === 'archive' ? Archive : verb === 'unarchive' ? ArchiveRestore : Trash2;
            return (
              <DropdownMenuItem
                key={verb}
                aria-disabled={n === 0 || bulkRunning || undefined}
                title={info ? undefined : reason}
                onSelect={(e) => {
                  if (n === 0 || bulkRunning) { e.preventDefault(); return; }
                  setBulkVerb(verb);
                }}
                className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${
                  n === 0 ? 'text-gray-400 cursor-not-allowed opacity-60' : verb === 'delete' ? 'cursor-pointer text-destructive' : 'cursor-pointer'
                }`}
              >
                <Icon className={`w-4 h-4 ${n === 0 ? 'text-muted-foreground dark:text-gray-300' : verb === 'delete' ? 'text-destructive' : 'text-menu-icon-archive'}`} />
                <span>{BULK_COPY[verb].label} ({n === total ? n : `${n} of ${total}`})</span>
                {info && <BulkItemInfo reason={info} />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setSelectedIds(new Set())}
        icon={<X className="w-4 h-4" />}
        className="whitespace-nowrap !h-9 !text-sm"
      >
        Clear
      </Button>
    </ListBulkActions>
  ) : null;

  type RowAction = AssessmentRowAction;

  /* Opens an assessment's details page, whose Prev / Next then walks THIS
     table - every record, in the order it is showing (`sorted`: its filters
     and sort) - rather than the Total Jobs list, so "X / N" counts this tab's
     assessments, not jobs. One list per tab, so each tab pages its own. */
  const pagerList: AssessmentPagerList =
    fixedStatus === 'published' ? 'active-assessments'
      : fixedStatus === 'draft' ? 'draft-assessments'
        : fixedStatus === 'archived' ? 'archived-assessments'
          : 'all-assessments';
  const openAssessmentDetails = async (row: AssessmentRow, query = '') => {
    /* Every matching id in this table's order (the server's /ids with the
       same filters and sort); the page on screen if that read fails. */
    let order = rows.map((r) => r.id);
    try {
      order = await assessmentService.listIds({ ...listFilters, ...serverSort });
    } catch { /* fall back to this page */ }
    rememberAssessmentPagerOrder(pagerList, order);
    const params = new URLSearchParams(query);
    params.set(PAGER_LIST_PARAM, pagerList);
    router.push(`/recruitment/assessments/${row.id}?${params.toString()}`);
  };

  const rowActions = (row: AssessmentRow) => {
    /* Disabled / Archived job version: views stay, every change is greyed. */
    const jobLock = assessmentJobLockMessage(jobVersionStatusById[row.jdId]);
    /* `iconClassName` is the ⋮-menu icon token for the action — the
       `text-menu-icon-*` set the Invitation Status tab's menu colours its
       icons with (globals.css), so View reads the same blue there and here. */
    const view: RowAction = {
      key: 'view', label: 'View Assessment', icon: Eye, iconClassName: 'text-menu-icon-view',
      run: () => openAssessmentDetails(row),
    };
    const results: RowAction = {
      key: 'results', label: 'View Results', icon: BarChart, iconClassName: 'text-menu-icon-score',
      run: () => router.push(`/recruitment/assessments/${row.id}/results`),
    };
    /* View Results is gated on the COMPLETED count, not invitations: with
       nobody invited there's nothing to score either, so that case is folded
       into the same disabled state with its own reason. */
    const hasCompleted = row.completed > 0;
    const resultsReason = hasCompleted
      ? 'View results'
      : row.invitations > 0
        ? 'No candidates have completed this assessment yet'
        : row.rawStatus === 'draft'
          ? 'Publish the assessment to view results'
          : 'Share the assessment to view results';
    const gatedResults: RowAction = { ...results, disabled: !hasCompleted, title: resultsReason };

    /* With the host's extras (every tab on the Assessments page), the Total
       Jobs menu for the row's status, in its order: View, Edit, Share/Invite,
       Track, View Results, Duplicate, Revoke (Active), then Archive /
       Unarchive, then Delete. Without them, the menu as it was, below. */
    const extra = extraRowActions?.(row.raw);
    if (extra) {
      const archive: RowAction = {
        key: 'archive', label: 'Archive', icon: Archive, iconClassName: 'text-menu-icon-archive',
        disabled: !canArchiveAssessment || !!jobLock,
        title: !canArchiveAssessment ? 'You do not have permission to archive assessments' : jobLock ?? undefined,
        run: () => void archiveRow(row),
      };
      const unarchive: RowAction = {
        key: 'unarchive', label: 'Unarchive', icon: ArchiveRestore, iconClassName: 'text-menu-icon-archive',
        disabled: !canArchiveAssessment || !!jobLock,
        title: !canArchiveAssessment ? 'You do not have permission to unarchive assessments' : jobLock ?? undefined,
        run: () => void unarchiveRow(row),
      };
      const deleteReason = !canDeleteAssessment
        ? 'You do not have permission to delete assessments'
        : jobLock
          ? jobLock
        : row.invitations > 0 || row.completed > 0
          ? 'Cannot delete — candidates have already been invited to this assessment'
          : '';
      const del: RowAction = {
        key: 'delete', label: 'Delete', icon: Trash2, iconClassName: 'text-destructive', destructive: true,
        disabled: !!deleteReason, title: deleteReason || undefined,
        run: () => void deleteRow(row),
      };
      const isArchived = row.rawStatus === 'archived';
      return [
        // No View on a draft: it is opened through Continue Editing.
        ...(row.rawStatus === 'draft' ? [] : [view]),
        ...extra.main,
        gatedResults,
        ...extra.more,
        // Drafts publish from the Configure page, so they have no Archive.
        ...(isArchived ? [unarchive] : row.rawStatus === 'draft' ? [] : [archive]),
        /* Total Jobs offers Delete on every non-archived row; the Archived
           tab keeps the Delete it already had. */
        ...(!isArchived || fixedStatus === 'archived' ? [del] : []),
      ];
    }

    const actions: RowAction[] = [];
    switch (row.rawStatus) {
      case 'published': {
        const archive: RowAction = {
          key: 'archive', label: 'Archive', icon: Archive, iconClassName: 'text-menu-icon-archive',
          disabled: !canArchiveAssessment || !!jobLock,
          title: !canArchiveAssessment
            ? 'You do not have permission to archive assessments'
            : jobLock ?? undefined,
          run: () => void archiveRow(row),
        };
        actions.push(archive, view, gatedResults);
        break;
      }
      case 'draft':
        /* No Publish on any tab: a draft is published from the Configure
           page its Edit opens, the Total Jobs Edit's flow. */
        /* The All tab has its own Edit, on every row — added below. */
        /* RBAC: shown to everyone; greyed with a tooltip without edit permission. */
        if (fixedStatus) {
          actions.push({
            // A draft is unfinished — its Edit reads "Continue Editing".
            key: 'edit', label: 'Continue Editing', icon: Pencil, iconClassName: 'text-menu-icon-edit',
            disabled: !canUpdateAssessment || !!jobLock,
            title: !canUpdateAssessment ? 'You do not have permission to edit assessments' : jobLock ?? undefined,
            /* Straight to the Configure page for this assessment — the route
               the All tab's Edit and the page's own `handleEditAssessment`
               use. Without `step=configure&jd_id` the create flow opened on
               its job picker instead. */
            run: () => router.push(`/recruitment/assessments/create?step=configure&jd_id=${row.jdId}&edit=${row.id}`),
          });
        }
        /* No View Assessment for a draft on either tab: on the All tab a
           draft is opened through Edit, and the Draft tab's menu dropped it
           too — Edit (to the Configure page) and Delete are its actions. */
        break;
      case 'archived':
        actions.push(
          {
            key: 'unarchive', label: 'Unarchive', icon: ArchiveRestore, iconClassName: 'text-menu-icon-archive',
            disabled: !canArchiveAssessment || !!jobLock,
            title: !canArchiveAssessment ? 'You do not have permission to unarchive assessments' : jobLock ?? undefined,
            run: () => void unarchiveRow(row),
          },
          view,
          gatedResults,
        );
        break;
      default:
        // Completed (`closed`): nothing to change, only to read.
        actions.push(view, gatedResults);
    }
    /* All tab: Edit on every row, following Track — the invitations sent
       (`invitations_count`) are what enable Track, so while none have gone
       out Edit is open, and once one has it is shown disabled. Permission and
       the Archived read-only rule gate it as they do everywhere else. */
    if (!fixedStatus) {
      const editReason = !canUpdateAssessment
        ? 'You do not have permission to edit assessments'
        : jobLock
          ? jobLock
        : row.invitations > 0
          ? 'Cannot edit — this assessment has already been sent to candidates'
          : row.rawStatus === 'archived'
            ? 'Archived assessments cannot be edited'
            : '';
      actions.splice(actions.indexOf(view) + 1, 0, {
        // "Continue Editing" on a draft row, "Edit" on every other.
        key: 'edit', label: row.rawStatus === 'draft' ? 'Continue Editing' : 'Edit', icon: Pencil, iconClassName: 'text-menu-icon-edit',
        disabled: !!editReason,
        title: editReason || undefined,
        /* The Total Jobs Edit's route (`handleEditAssessment` on the
           Assessments page), so both open the same Configure page with the
           same assessment loaded. */
        run: () => router.push(`/recruitment/assessments/create?step=configure&jd_id=${row.jdId}&edit=${row.id}`),
      });
    }
    /* Last, as on the page's own menu: the one action that cannot be undone.
       On every Draft, and on every row of the Archived tab. */
    if (row.rawStatus === 'draft' || fixedStatus === 'archived') {
      actions.push({
        key: 'delete', label: 'Delete', icon: Trash2, iconClassName: 'text-destructive', destructive: true,
        disabled: !canDeleteAssessment || !!jobLock,
        title: !canDeleteAssessment ? 'You do not have permission to delete assessments' : jobLock ?? undefined,
        run: () => void deleteRow(row),
      });
    }
    return actions;
  };

  /* Whether a row click opens View Assessment — every row but a Draft on
     the All tab, which has no View Assessment (see `rowActions`). */
  const opensView = (row: AssessmentRow) => !!fixedStatus || row.rawStatus !== 'draft';

  const columnCount = COLUMNS.length + 2; // + Select + Actions
  /* Whether the table has data rows to lay out — and so whether its header
     belongs on screen at all.
     With none, the header is the only thing left forcing a width: its cells are
     `nowrap`, so the table stays wider than `tf-table-shell` and the single
     empty-state cell gets centred across THAT width rather than the visible
     one — the message drifts off the side behind a horizontal scrollbar that
     exists only to reach it. Nothing to label means nothing to be wide for.
     See `TABLE_EMPTY_PANEL_CLASS`. */
  /* ── 9. Error ── and ── 7. Empty ── panels, shared by the table (as one
     row in its body, so the header and toolbar survive) and the card view.
     Empty distinguishes "nothing matched your filters" from "you have no
     assessments yet": the first needs Clear Filters, the second has nothing
     to clear. */
  const errorPanel = (
    <div className={TABLE_EMPTY_PANEL_CLASS}>
      <div className="w-14 h-14 rounded-full bg-destructive-subtle ring-1 ring-destructive-line flex items-center justify-center mx-auto mb-4">
        <AlertTriangle className="w-7 h-7 text-destructive" />
      </div>
      <h3 className="tf-section-title mb-1">
        Unable to load assessments
      </h3>
      <p className="tf-body-secondary mb-4 max-w-md mx-auto">
        Something went wrong while loading the assessment list. Please try again.
      </p>
      <Button variant="primary" size="sm" onClick={retry} icon={<RefreshCw className="w-4 h-4" />}>
        Retry
      </Button>
    </div>
  );
  const emptyPanel = (
    <div className={TABLE_EMPTY_PANEL_CLASS}>
      <div className="mb-4 flex w-full justify-center">
        <FolderIconIllustration
          icon={isNarrowed ? FileSearch : fixedStatus === 'archived' ? Archive : ClipboardList}
        />
      </div>
      {/* The "nothing here yet" wording is the one place the
          pinned status shows through. Archived is the reason:
          the shared line, "Assessments you create will be
          listed here", is true of Draft and of All, and false
          of Archived — a new assessment lands in Draft, never
          in Archived, so on that tab it described something
          that cannot happen. Both archived strings are
          carried over verbatim from the empty state the
          Archived tab used before it moved into this table,
          so the tab reads exactly as it did. */}
      <h3 className="mb-1.5 text-base sm:text-lg font-bold tracking-tight text-[var(--raw-0f1e3d)] dark:text-slate-50">
        {isNarrowed
          ? 'No assessments found'
          : fixedStatus === 'archived'
            ? 'No archived assessments found.'
            : 'No assessments yet'}
      </h3>
      <p className="mb-4 max-w-md mx-auto text-sm sm:text-base leading-relaxed text-[var(--raw-0f1e3d)]/80 dark:text-slate-300">
        {isNarrowed
          ? 'No assessments match your current search or filter criteria.'
          : fixedStatus === 'archived'
            ? 'Assessments you archive will appear here.'
            : 'Assessments you create will be listed here.'}
      </p>
      {isNarrowed && (
        <Button variant="secondary" size="sm" onClick={clearAll} icon={<X className="w-4 h-4" />}>
          Clear Filters
        </Button>
      )}
    </div>
  );

  /* ── Actions ── one kebab, not a row of buttons. Radix's DropdownMenu (the
     same control the AI Interview invite table uses) so it escapes the
     table's scroll containers instead of being clipped by them. Shared by the
     table's Actions cell and the card's corner. */
  const actionsCell = (row: AssessmentRow) => (
    <DropdownMenu mobileSheet>
      <DropdownMenuTrigger asChild>
        <IconButton bare label={`Actions for ${row.title}`} tooltip="Actions"
          type="button"
          className="tf-kebab-btn"
        >
          <MoreVertical className="w-4 h-4" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {rowActions(row).map(({ key, label, icon: Icon, iconClassName, run, destructive, disabled, title }) => (
          /* A disabled action (permission or state) stays listed,
             greyed, and keeps its reason on hover: aria-disabled
             rather than Radix `disabled`, whose pointer-events:none
             swallowed the title tooltip. The click is a no-op. */
          <DropdownMenuItem
            key={key}
            onClick={disabled ? undefined : run}
            onSelect={disabled ? (e) => e.preventDefault() : undefined}
            disabled={busyRowId === row.id}
            aria-disabled={disabled || undefined}
            title={title}
            className={`gap-2${disabled ? ' text-gray-400 cursor-not-allowed opacity-60' : destructive ? ' text-destructive focus:text-destructive' : ''}`}
          >
            <Icon className={`w-4 h-4 ${disabled ? 'text-gray-300' : iconClassName}`} />
            <span className={MENU_ITEM_SCALE_CLASS}>{label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const hasBodyRows = isLoading || (!error && pageRows.length > 0);
  /* A page / sort / filter refetch with rows on screen: keep them, dimmed. */
  const isRefreshing = paged.refreshing && !isLoading && pageRows.length > 0;
  /* No assessments at all (nothing narrowing) → no toolbar or Select all:
     nothing to search. Embedded, the host's module-wide flag decides, so every
     tab agrees and the pills don't move; standalone, the All list's own count.
     A search or filter that matched nothing keeps them. */
  const noAssessmentsYet = moduleEmpty !== undefined
    ? moduleEmpty && !isNarrowed
    : !isLoading && !error && totalMatching === 0 && !isNarrowed && !fixedStatus;

  return (
    <div className={embedded ? 'w-full' : 'tf-page'}>
      {/* Select all — this page's rows — in the host's pill row. */}
      {selectAllSlot && !noAssessmentsYet && createPortal(
        <ToolbarSelectAll
          selectedCount={selectedIds.size}
          allSelected={totalMatching > 0 && selectedIds.size >= totalMatching}
          pageCount={pageRows.length}
          pageSelected={allOnPageSelected}
          onSelectPage={() => { if (!allOnPageSelected) toggleAllOnPage(); }}
          onDeselectPage={() => { if (allOnPageSelected) toggleAllOnPage(); }}
          totalCount={totalMatching}
          onSelectAll={() => { void selectAllMatching(); }}
          onClear={() => setSelectedIds(new Set())}
          itemLabel="assessments"
          disabled={totalMatching === 0 && selectedIds.size === 0}
          disabledReason={isLoading ? 'Loading…' : 'Nothing to select here'}
        />,
        selectAllSlot,
      )}
      <div className={embedded ? 'w-full' : 'mx-auto w-full max-w-[1400px]'}>
        <div className={embedded ? 'w-full' : 'tf-page-sheet'}>
          {!embedded && (
            <PageBreadcrumb
              className="mb-4 md:mb-6"
              items={[
                { label: 'Dashboard', href: '/dashboard' },
                { label: 'AI Assessments', href: '/recruitment/assessments' },
                { label: 'All Assessments' },
              ]}
            />
          )}

          {/* ── 1. Page header ──────────────────────────────────────────────
              Title and subtitle only. No stat cards: the dashboard this screen
              is opened FROM owns those figures, and repeating them here would
              be two places to disagree about the same number.

              Its own route only. Embedded, this table is a TAB, and the tab
              pill above it has already said "All Assessments" / "Active" /
              "Draft" — so the heading only repeated the pill and the paragraph
              only repeated the heading, both of them sitting between the
              toolbar and the rows the tab exists to show. The breadcrumb-led
              route keeps the pair, because there is no pill there to name the
              list. */}
          {!embedded && (
          <div className="flex items-start gap-3 mb-5">
            <div className="hidden sm:flex w-9 h-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <h1 className="tf-page-title mb-0.5">
                {heading}
              </h1>
              <p className="tf-body-secondary">
                {subheading}
              </p>
            </div>
          </div>
          )}

          {/* ── 2. Search & filter toolbar ────────────────────────────────
              `ListToolbar` with its More Filters popup, the same wrapper the
              Total Jobs tab uses, so every tab on the Assessments
              page puts its search in the same place at the same size with the
              same Reset and the same count badge beside it.

              What stayed with this screen is what is about ITS data: which
              controls the popup holds. They commit on Apply, and the
              toolbar's own Reset is wired to `clearAll`, the same handler the
              chips row calls, so there is one way to empty this list however
              it is reached. */}
          {!noAssessmentsYet && (
          <ListToolbarPortal>
            <ListToolbar
              searchValue={search}
              /* This screen debounces the query itself (`appliedSearch`, 300ms)
                 before anything reads it, so the toolbar hands keystrokes
                 straight through rather than debouncing a second time. Same
                 arrangement as the Total Jobs tab. */
              searchDebounceMs={0}
              onSearchChange={searchAndReset}
              searchPlaceholder="Search job ID, job name, assessment title or AS-N..."
              searchClearable
              /* More Filters opens a popup beside the button (a bottom sheet
                 on phones). Its controls edit a draft copied in on open:
                 Apply commits it, closing without Apply drops it. */
              filtersOpen={filtersOpen}
              onFiltersOpenChange={(open) => {
                if (open) setDraftFilters(filters);
                setFiltersOpen(open);
              }}
              filtersPopover={
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                    {/* `[&>button]` lifts SearchableSelect's h-9 trigger to the
                        38px filter-field standard without touching components/ui. */}
                    <SearchableSelect
                      className="min-w-0 [&>button]:h-[38px]"
                      label="Job"
                      value={draftFilters.job}
                      onChange={(v) => updateDraft({ job: v })}
                      options={jobOptions}
                      placeholder="All jobs"
                      searchPlaceholder="Search job or ID..."
                      allLabel="All jobs"
                      emptyMessage="No jobs match"
                    />
                    <SearchableSelect
                      className="min-w-0 [&>button]:h-[38px]"
                      label="Job Version"
                      value={draftFilters.jobVersion}
                      onChange={(v) => updateDraft({ jobVersion: v })}
                      options={jobVersionOptions}
                      placeholder="All versions"
                      searchPlaceholder="Search version..."
                      allLabel="All versions"
                      emptyMessage="No versions match"
                    />
                    <SearchableSelect
                      className="min-w-0 [&>button]:h-[38px]"
                      label="Assessment Version"
                      value={draftFilters.assessmentVersion}
                      onChange={(v) => updateDraft({ assessmentVersion: v })}
                      options={assessmentVersionOptions}
                      placeholder="All versions"
                      searchPlaceholder="Search version..."
                      allLabel="All versions"
                      emptyMessage="No versions match"
                    />
                    {!fixedStatus && (
                      <SearchableSelect
                        className="min-w-0 [&>button]:h-[38px]"
                        label="Status"
                        value={draftFilters.status}
                        onChange={(v) => updateDraft({ status: v })}
                        options={STATUS_OPTIONS}
                        placeholder="All statuses"
                        searchPlaceholder="Search status..."
                        allLabel="All statuses"
                        emptyMessage="No statuses match"
                      />
                    )}
                    <SearchableSelect
                      className="min-w-0 [&>button]:h-[38px]"
                      label="Created By"
                      value={draftFilters.createdBy}
                      onChange={(v) => updateDraft({ createdBy: v })}
                      options={creatorOptions}
                      placeholder="All creators"
                      searchPlaceholder="Search creator..."
                      allLabel="All creators"
                      emptyMessage="No creators match"
                    />
                    <SearchableSelect
                      className="min-w-0 [&>button]:h-[38px]"
                      label="Type"
                      value={draftFilters.type}
                      onChange={(v) => updateDraft({ type: v })}
                      options={TYPE_OPTIONS}
                      placeholder="All types"
                      searchPlaceholder="Search type..."
                      allLabel="All types"
                      emptyMessage="No types match"
                    />

                    {/* Created On — a from/to pair of custom DateField popovers.
                        These replace native <input type="date"> because the
                        browser's own calendar dropdown can't be clamped to the
                        viewport, resized, or aligned to the field — it either
                        clipped the input's text on a narrow phone or spilled the
                        popup over surrounding content in landscape. */}
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="all-assessments-created-from"
                        className="block tf-caption mb-1.5"
                      >
                        Created On
                      </label>
                      <div className="flex items-center gap-2">
                        <DateField
                          id="all-assessments-created-from"
                          aria-label="Created from"
                          value={draftFilters.createdFrom}
                          max={draftFilters.createdTo || undefined}
                          onChange={(v) => updateDraft({ createdFrom: v })}
                          today={istDayKey()}
                          className="flex-1 min-w-0 h-9 px-2 sm:px-3 text-sm"
                        />
                        <span className="tf-hint flex-shrink-0">to</span>
                        <DateField
                          aria-label="Created to"
                          value={draftFilters.createdTo}
                          min={draftFilters.createdFrom || undefined}
                          onChange={(v) => updateDraft({ createdTo: v })}
                          today={istDayKey()}
                          className="flex-1 min-w-0 h-9 px-2 sm:px-3 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                  <FilterChipsPanelLine chips={chips} />
                </>
              }
              filtersPopoverFooter={
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!hasAnyFilter(draftFilters)}
                    onClick={() => setDraftFilters(EMPTY_FILTERS)}
                  >
                    Clear all
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setFilters(draftFilters);
                      setPage(1);
                      setFiltersOpen(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              }
              activeFilterCount={activeFilterCount}
              filtersApplied={hasAnyFilter(filters)}
              onClearFilters={clearAll}
              /* Active filter tags: hover popup on More Filters (lg+). */
              filterChips={chips}
              className="mb-0"
              afterFiltersActions={bulkActionsMenu}
              trailing={onDisplayModeChange ? <ListViewToggle value={displayMode} onChange={onDisplayModeChange} /> : undefined}
            />

            {/* While a search / filter narrows the list: how many match, and
                one way back to everything. */}
            {isNarrowed && !isLoading && !error && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1" role="status" aria-live="polite">
                <p className="tf-body-secondary">
                  Showing <span className="font-semibold text-gray-900 dark:text-slate-50">{totalMatching.toLocaleString()}</span>
                  {' '}result{totalMatching === 1 ? '' : 's'}
                  {appliedSearch.trim() ? <> for &ldquo;{appliedSearch.trim()}&rdquo;</> : null}
                </p>
                <button type="button" onClick={clearAll} className="text-sm font-medium text-brand-blue hover:underline">
                  Clear all
                </button>
              </div>
            )}

          </ListToolbarPortal>
          )}

          {/* ── 4. The table ───────────────────────────────────────────────
              `tf-table-shell` is the house table shell: sticky header, its own
              vertical scroller, and nowrap cells with horizontal scroll rather
              than columns that collapse or stack. `tf-sticky-col` pins the
              Actions column to the right edge so a kebab is always reachable
              however far the table is scrolled sideways. Both are defined once
              in globals.css and used by the app's other data tables. */}
          {/* ── Card view ── the Candidate Results tab's card grid: one card
              per row, carrying the same fields the table shows. */}
          {displayMode === 'grid' ? (
          <KeepHeight settled={!paged.refreshing} resetKey={`${pageSize}-${totalMatching}`} className={`tf-card overflow-hidden${isRefreshing ? ' tf-table-refreshing' : ''}`} aria-busy={isRefreshing || undefined}>
            {isLoading ? (
              <div className="tf-grid-4 p-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={`skeleton-${i}`} className="rounded-xl border border-gray-100 dark:border-slate-700/60 p-4 flex flex-col gap-3">
                    <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                    <div className="h-3 w-3/4 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : error ? (
              errorPanel
            ) : pageRows.length === 0 ? (
              emptyPanel
            ) : (
              <div className="tf-grid-4 p-4">
                {pageRows.map((row) => {
                  const openable = opensView(row);
                  const isSelected = selectedIds.has(row.id);
                  return (
                    /* A div, not a <button>: the Actions menu is a button and
                       must not nest inside one. Opens on the same rule as the
                       table row. */
                    <div
                      key={row.id}
                      role={openable ? 'button' : undefined}
                      tabIndex={openable ? 0 : undefined}
                      onClick={openable ? () => openAssessmentDetails(row) : undefined}
                      onKeyDown={openable ? (e) => { if (e.key === 'Enter') openAssessmentDetails(row); } : undefined}
                      className={`group relative text-left bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] shadow-sm shadow-brand-blue/5 transition-all p-4 flex flex-col gap-3 ${
                        openable ? 'cursor-pointer hover:shadow-md hover:border-brand-blue/20 hover:-translate-y-0.5' : ''
                      } ${gridCardSelectedClass(isSelected)}`}
                    >
                      <GridCardSelect
                        selected={isSelected}
                        onToggle={() => toggleSelected(row.id)}
                        label={row.jobName}
                        selectionActive={selectedIds.size > 0}
                      />
                      {/* Select seal and name on one line: the seal sits level with this row, pl-7 clears it. */}
                      <div className="flex items-start justify-between gap-2 pl-7">
                        {/* Phones / tablets: the name in full (wraps), as the Job Openings card; "…" from lg. */}
                        <div className="min-w-0 flex-1 flex flex-wrap lg:flex-nowrap items-center gap-1.5">
                          <span
                            className="min-w-0 break-words lg:truncate font-medium text-gray-900 dark:text-slate-50"
                            title={row.jobName}
                          >
                            {row.jobName}
                          </span>
                          {jobBadge(row)}
                        </div>
                        <div className="shrink-0 -mt-1 -mr-1" onClick={(e) => e.stopPropagation()}>
                          {actionsCell(row)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {row.jobId && <JobIdBadge>{row.jobId}</JobIdBadge>}
                        <span title="Job version"><VersionPill kind="job" version={row.jobVersion} /></span>
                        <span title="Assessment version"><VersionPill kind="assessment" version={row.assessmentVersion} /></span>
                      </div>

                      <div className="flex items-center flex-wrap gap-y-1"><StatusBadge status={row.status} /></div>

                      <div className="flex items-center gap-4 text-sm">
                        <span>
                          <span className="tabular-nums text-gray-900 dark:text-slate-100">{row.invitations.toLocaleString()}</span>
                          <span className="tf-hint ml-1">sent</span>
                        </span>
                        <span>
                          <span className="tabular-nums text-gray-900 dark:text-slate-100">{row.completed.toLocaleString()}</span>
                          <span className="tf-hint ml-1">Completed</span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-slate-800 text-xs">
                        <span className="text-gray-500 dark:text-slate-500 tabular-nums">{formatISTStamp(row.createdAt)}</span>
                        <CreatedBy name={row.createdBy} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </KeepHeight>
          ) : (
          <>
          <KeepHeight settled={!paged.refreshing} resetKey={`${pageSize}-${totalMatching}`} className={`${DESKTOP_TABLE_ONLY} tf-card overflow-hidden${isRefreshing ? ' tf-table-refreshing' : ''}`} aria-busy={isRefreshing || undefined}>
            <div ref={scrollRef} className="tf-table-shell">
              <table className="w-full text-sm border-collapse">
                {hasBodyRows && (
                <thead className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                  <tr className="border-b border-gray-200 dark:border-slate-700">
                    {/* Select All — this page's rows. */}
                    <th scope="col" className="tf-th-cell pl-3 sm:pl-4 lg:pl-6 pr-0 w-10 tf-th">
                      {isLoading ? (
                        <div className="h-4 w-4 ml-1 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                      ) : (
                        <IconButton bare label={allOnPageSelected ? 'Deselect all on this page' : 'Select all on this page'}
                          type="button"
                          onClick={toggleAllOnPage}
                          className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          {allOnPageSelected ? (
                            <CheckSquare className="w-4 h-4 text-brand-blue" />
                          ) : (
                            <Square className="w-4 h-4 text-gray-500" />
                          )}
                        </IconButton>
                      )}
                    </th>
                    {COLUMNS.map((col) => {
                      const isSorted = sortKey === col.key;
                      return (
                        <th
                          key={col.key}
                          scope="col"
                          aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                          className={`px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-xs font-semibold text-gray-600 dark:text-slate-300 ${
                            col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                          } ${col.hideBelow ? HIDE_CLASS[col.hideBelow] : ''}`}
                        >
                          {/* Loading: the header is skeleton bars too, as in the
                              shared TableSkeleton — no real labels until the rows
                              arrive. */}
                          {isLoading ? (
                            <div className={`h-3.5 w-16 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse ${col.align === 'right' ? 'ml-auto' : col.align === 'center' ? 'mx-auto' : ''}`} />
                          ) : (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            disabled={!!error}
                            className="inline-flex items-center transition-colors hover:text-brand-blue disabled:cursor-not-allowed"
                            title={`Sort by ${col.label}`}
                          >
                            {/* A long title (Invitations Sent, Interview Version…) wraps to two lines past 8rem. */}
                            <span className={`inline-block w-max max-w-[8rem] whitespace-normal leading-tight ${col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'}`}>{col.label}</span>
                          </button>
                          )}
                        </th>
                      );
                    })}
                    <th
                      scope="col"
                      className="tf-th-cell text-right tf-th tf-sticky-col"
                    >
                      {isLoading ? <div className="h-3.5 w-14 ml-auto rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" /> : 'Actions'}
                    </th>
                  </tr>
                </thead>
                )}

                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {/* ── 8. Loading ── Skeleton rows INSIDE the real table, so
                      the header, the column widths and the shell stay put and
                      the page does not jump when data lands. */}
                  {isLoading &&
                    Array.from({ length: 8 }).map((_, i) => (
                      <tr key={`skeleton-${i}`}>
                        <td className="tf-td pl-3 sm:pl-4 lg:pl-6 pr-0 w-10">
                          <div className="h-4 w-4 ml-1 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                        </td>
                        {COLUMNS.map((col) => (
                          <td
                            key={col.key}
                            className={`px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 lg:py-4 ${col.hideBelow ? HIDE_CLASS[col.hideBelow] : ''}`}
                          >
                            <div
                              className="h-3.5 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse"
                              style={{ width: col.key === 'jobName' ? '80%' : '55%' }}
                            />
                          </td>
                        ))}
                        <td className="tf-td tf-sticky-col">
                          <div className="h-6 w-6 ml-auto rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                        </td>
                      </tr>
                    ))}

                  {/* ── 9. Error ── One row in the body, so the header and the
                      toolbar above it survive the failure. */}
                  {!isLoading && error && (
                    <tr>
                      <td colSpan={columnCount} className="p-0">{errorPanel}</td>
                    </tr>
                  )}

                  {/* ── 7. Empty ── Distinguishes "nothing matched your filters"
                      from "you have no assessments yet": the first needs Clear
                      Filters, the second has nothing to clear. */}
                  {!isLoading && !error && pageRows.length === 0 && (
                    <tr>
                      <td colSpan={columnCount} className="p-0">{emptyPanel}</td>
                    </tr>
                  )}

                  {!isLoading &&
                    !error &&
                    pageRows.map((row) => (
                      <tr key={row.id}
                        {...((opensView(row)) ? clickableRowProps : {})}
                        onClick={opensView(row) ? () => openAssessmentDetails(row) : undefined}
                        className={`${opensView(row) ? 'cursor-pointer' : ''} transition-colors hover:bg-brand-blue/5 dark:hover:bg-brand-blue/10 ${selectedIds.has(row.id) ? 'bg-brand-blue/[0.04] dark:bg-brand-blue/10' : ''}`}
                      >
                        {/* 0. Select — its own click, never the row's open. */}
                        <td className="tf-td pl-3 sm:pl-4 lg:pl-6 pr-0 w-10" onClick={(e) => e.stopPropagation()}>
                          <IconButton bare label={selectedIds.has(row.id) ? `Deselect ${row.jobName}` : `Select ${row.jobName}`}
                            type="button"
                            onClick={() => toggleSelected(row.id)}
                            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                          >
                            {selectedIds.has(row.id) ? (
                              <CheckSquare className="w-4 h-4 text-brand-blue" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </IconButton>
                        </td>
                        {/* 1. Job ID — secondary by design: the chip is the
                            house Job Openings badge, which reads as a
                            reference rather than as the row's headline. */}
                        <td className="tf-td">
                          {row.jobId ? (
                            <JobIdBadge>{row.jobId}</JobIdBadge>
                          ) : (
                            <span className="tf-hint">—</span>
                          )}
                        </td>

                        {/* 2. Job Name — the row's anchor, so it carries the
                            weight. The job name only, truncated with the full
                            name in `title`. */}
                        <td className="tf-td">
                          {/* Fixed width on the span (a table cell's own
                              max-width is ignored): same column width on every
                              row, longer names end in "…", full name on hover. */}
                          <div className="flex items-center gap-1.5 w-[10rem] sm:w-[12rem] lg:w-[10rem] xl:w-[12rem]">
                            <span
                              className="block min-w-0 truncate font-medium text-gray-900 dark:text-slate-50"
                              title={row.jobName}
                            >
                              {row.jobName}
                            </span>
                            {jobBadge(row)}
                          </div>
                        </td>

                        {/* 3. Job Version — its own column, blue chip. */}
                        <td className="tf-td text-center">
                          <VersionPill kind="job" version={row.jobVersion} />
                        </td>

                        {/* 4. Assessment Version — its own column, cyan chip. */}
                        <td className="tf-td text-center">
                          <VersionPill kind="assessment" version={row.assessmentVersion} />
                        </td>

                        {/* 5. Status */}
                        <td className="tf-td">
                          <StatusBadge status={row.status} />
                        </td>

                        {/* 6. Invitations Sent — the number alone (the header
                            names it), centred, tabular figures. */}
                        <td className="tf-td text-center">
                          <span className="tabular-nums text-gray-900 dark:text-slate-100">
                            {row.invitations.toLocaleString()}
                          </span>
                        </td>

                        {/* 7. Completed — candidates who completed this
                            assessment (`completed_count`), in the same
                            centred tabular figures as Invitations Sent
                            beside it — the number alone. */}
                        <td className="tf-td text-center whitespace-nowrap">
                          <span className="tabular-nums text-gray-900 dark:text-slate-100">
                            {row.completed.toLocaleString()}
                          </span>
                        </td>

                        {/* 7. Created — date and time, with who created it underneath. */}
                        <td className={`tf-td ${HIDE_CLASS.xl}`}>
                          <div className="flex flex-col gap-1 min-w-0">
                            <span className="text-gray-600 dark:text-slate-400 tabular-nums">
                              {formatISTStamp(row.createdAt)}
                            </span>
                            <CreatedBy name={row.createdBy} />
                          </div>
                        </td>

                        {/* 9. Actions — one kebab, not a row of buttons.
                            Radix's DropdownMenu (the same control the AI
                            Interview invite table uses) so it escapes the
                            table's scroll containers instead of being clipped
                            by them, which a hand-rolled absolute menu inside
                            an overflow:auto shell would be. */}
                        <td
                          className="tf-td text-right tf-sticky-col"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {actionsCell(row)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </KeepHeight>
          <MobileRecordList
            empty={
              isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={`skeleton-${i}`} className="tf-record-card flex flex-col gap-3">
                    <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                    <div className="h-3 w-3/4 rounded bg-slate-200/70 dark:bg-slate-700/60 animate-pulse" />
                  </div>
                ))
              ) : error ? (
                <div className="tf-card overflow-hidden">{errorPanel}</div>
              ) : (
                <div className="tf-card overflow-hidden">{emptyPanel}</div>
              )
            }
          >
            {!isLoading && !error && pageRows.map((row) => (
              <MobileRecordCard
                key={row.id}
                selected={selectedIds.has(row.id)}
                onClick={opensView(row) ? () => openAssessmentDetails(row) : undefined}
                select={
                  <IconButton bare label={selectedIds.has(row.id) ? `Deselect ${row.jobName}` : `Select ${row.jobName}`}
                    type="button"
                    onClick={() => toggleSelected(row.id)}
                    className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                  >
                    {selectedIds.has(row.id) ? (
                      <CheckSquare className="w-4 h-4 text-brand-blue" />
                    ) : (
                      <Square className="w-4 h-4 text-gray-500" />
                    )}
                  </IconButton>
                }
                idBadge={row.jobId ? <JobIdBadge>{row.jobId}</JobIdBadge> : undefined}
                /* The job's Disabled / Archived tag sits beside the status on the top
                   row; in titleAddon it pulled the ⋮ menu up under the name. */
                badges={<><StatusBadge status={row.status} />{jobBadge(row)}</>}
                title={<span title={row.jobName}>{row.jobName}</span>}
                actions={actionsCell(row)}
                fields={[
                  { label: 'Job Version', value: <VersionPill kind="job" version={row.jobVersion} /> },
                  { label: 'Assessment Version', value: <VersionPill kind="assessment" version={row.assessmentVersion} /> },
                  { label: 'Created', value: <span className="tabular-nums">{formatISTStamp(row.createdAt)}</span> },
                  { label: 'By', value: <CreatedBy name={row.createdBy} /> },
                ]}
                footer={
                  <>
                    <MobileStatChip tone="info" icon={<Send className="w-3.5 h-3.5" />}>
                      {row.invitations.toLocaleString()} Sent
                    </MobileStatChip>
                    <MobileStatChip tone="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                      {row.completed.toLocaleString()} Completed
                    </MobileStatChip>
                  </>
                }
              />
            ))}
          </MobileRecordList>
          </>
          )}

          {/* ── 6. Pagination ── The shared control, on this screen's ladder.
              Hidden while loading and on failure: a pager over skeletons
              claims a total nobody knows yet. */}
          {!isLoading && !error && (
            <ListPagination
              currentPage={safePage}
              itemsPerPage={pageSize}
              totalItems={totalMatching}
              onPageChange={setPage}
              onItemsPerPageChange={(size: number) => { setPageSize(size); setPage(1); }}
              itemLabel="assessments"
              scrollContainerRef={scrollRef}
            />
          )}
        </div>
      </div>
      {archiveConfirmModal}
      {deleteConfirmModal}

      {/* Bulk Archive / Unarchive / Delete — one confirm for the ticked rows:
          how many will change, and which are skipped and why. */}
      {bulkVerb && (() => {
        const { eligible, skipped } = bulkPlan(bulkVerb);
        const copy = BULK_COPY[bulkVerb];
        return (
          <AppModal
            mobileSheet
            open
            size="sm"
            onCancel={() => { if (!bulkRunning) setBulkVerb(null); }}
            cancelDisabled={bulkRunning}
            title={copy.title}
            icon={bulkVerb === 'delete' ? <Trash2 className="w-5 h-5 text-destructive" /> : bulkVerb === 'archive' ? <Archive className="w-5 h-5 text-brand-blue" /> : <ArchiveRestore className="w-5 h-5 text-brand-blue" />}
            actions={[{
              label: bulkRunning ? `${copy.ing}…` : `${copy.label} ${eligible.length}`,
              onClick: () => void runBulk(),
              variant: bulkVerb === 'delete' ? 'destructive' : 'primary',
              loading: bulkRunning,
              disabled: bulkRunning || eligible.length === 0,
            }]}
          >
            <div className="space-y-3 tf-body">
              <p>
                <span className="font-semibold">{eligible.length}</span> assessment{eligible.length === 1 ? '' : 's'} will be {copy.past}.
                {bulkVerb === 'delete' && ' This cannot be undone.'}
              </p>
              {skipped.size > 0 && (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700 p-3">
                  <p className="tf-caption mb-1.5">Skipped</p>
                  <ul className="space-y-1 tf-meta">
                    {[...skipped.entries()].map(([reason, count]) => (
                      <li key={reason}>{count} — {reason}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </AppModal>
        );
      })()}

      {showExportModal && (
        <ExportColumnsModal<'csv' | 'xls'>
          title="Export Assessments"
          recordCount={selectedRows.length}
          formats={[
            { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
            { key: 'xls', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
          ]}
          format={exportFormat}
          onFormatChange={setExportFormat}
          columns={EXPORT_COLUMNS}
          initialColumnIds={EXPORT_COLUMNS.map((c) => c.id)}
          onExport={handleExport}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
}
