'use client';

import { SCORE_CELL_TEXT } from '@/lib/utils/score';
import { ListBulkActions } from '@/components/ui/list-toolbar-slot';
import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import Dropdown from '@/components/ui/filter-select'; // aliased: ColumnFilterFields' FilterSelect is also imported
import { createPortal } from 'react-dom';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import { BulkItemInfo, bulkSkipInfo } from '@/components/ui/bulk-item-info';
import { useListSearch } from '@/lib/hooks/useListSearch';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import ResultRowActions, { isPhoneWidth, useCanDownloadAIReports, AI_REPORT_DOWNLOAD_DENIED, isForbiddenError } from './ResultRowActions';
import ListEmptyState from '@/components/ui/list-empty-state';
import TimelineStamps from '@/components/ui/timeline-stamps';
import { capitalizedCase } from '@/lib/utils/candidateNameDisplay';
import { AttemptTag, sessionIdOfRow, attemptIndexOfRow, attemptQueryOfRow } from './AttemptTag';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  ChevronLeft, ChevronRight, Users, CheckCircle, XCircle,
  FileDown, FileText, FileSpreadsheet, Download, X, ChevronDown,
  Square, CheckSquare, Mail, Briefcase,
} from 'lucide-react';
import ExportColumnsModal from '@/components/ExportColumnsModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadSessionReports, canTryReport } from './evaluation-dashboard/downloadSessionReport';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { exportRows as exportToFile } from '@/lib/utils/exportUtils';
import ListToolbar from '@/components/ui/list-toolbar';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import ListViewToggle, { ListDisplayMode } from '@/components/ui/list-view-toggle';
import GridCardSelect, { gridCardSelectedClass } from '@/components/ui/grid-card-select';
import { Skeleton, CardGridSkeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import type { AIInterviewResponse, AICandidateResultRow, AICandidateResultsFilters, AICandidateResultsFilterOptions, AICandidateResultsQuery, AICandidateResultsStats } from '@/lib/services/aiInterviewService';
import { usePagedList } from '@/lib/hooks/usePagedList';
import { formatIST } from '@/lib/utils/dateUtils';
import { isAllowedVersion } from '@/lib/utils/versionLimit';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import {
  getStatusLabel,
  SessionStatusChip,
  getProctoringRisk,
  formatDuration,
} from './AIInterviewResults';
import { InviteSourceValue, inviteSourceLabel, displayInviteScore, inviteResult, InviteTimelineLines, hasMoreTimelineHistory, loadInterviewHistory } from '@/components/AIInterviewInviteTable';
import { TimelineHistoryDialog, ViewHistoryButton } from '@/components/ui/timeline-history-dialog';
import SearchableSelect from '@/components/ui/searchable-select';
import { FolderIconIllustration } from '@/components/ui/illustrated-empty-state';
import {
  FilterSelect,
  FilterDateRange,
  FilterNumberRange,
  INVITE_SOURCE_FILTER_OPTIONS,
  RESULT_FILTER_OPTIONS,
} from './ColumnFilterFields';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import DownloadConfirmDialog from '@/components/ui/download-confirm-dialog';

/** One filter per filterable column; '' means any. */
const EMPTY_CANDIDATE_FILTERS = {
  job: '',
  jobVersion: '',
  interviewVersion: '',
  inviteSource: '',
  status: '',
  result: '',
  risk: '',
  completedFrom: '',
  completedTo: '',
  scoreMin: '',
  scoreMax: '',
};
type CandidateFilters = typeof EMPTY_CANDIDATE_FILTERS;

/* The two statuses this tab lists (the endpoint's `status`: completed |
   terminated), labelled as the Status column shows them. */
const STATUS_FILTER_OPTIONS = ['completed', 'terminated'].map((status) => ({ value: status, label: getStatusLabel(status) }));

const RISK_FILTER_OPTIONS = ['High', 'Medium', 'Low', 'None'].map((level) => ({ value: level, label: level }));

/**
 * Candidate Results — every candidate session across every AI interview, in one
 * table. The AI Interview counterpart of the Assessments page's tab of the same
 * name, and the same table the per-interview results view shows, widened with
 * an Interview column because rows here span configs.
 *
 * Row rendering imports the per-interview view's helpers rather than copying
 * them, so a status colour or risk rule only ever has to change in one place.
 */

/* Toggleable table columns (Actions always shows) — same Customize Columns
 * modal the resume scoring All Resumes tab uses. */
const CANDIDATE_COLUMNS = [
  { id: 'candidate', label: 'Candidate' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'status', label: 'Status' },
  { id: 'score', label: 'Score' },
  { id: 'result', label: 'Result' },
  { id: 'proctoring', label: 'Proctoring Risk' },
  { id: 'inviteSource', label: 'Invite Source' },
  { id: 'cid', label: 'CID' },
  { id: 'jobId', label: 'JD ID' },
  { id: 'jobTitle', label: 'Job Title' },
  { id: 'jobVersion', label: 'Job Version' },
  { id: 'interviewVersion', label: 'Interview Version' },
] as const;
type CandidateColumnId = (typeof CANDIDATE_COLUMNS)[number]['id'];

/** A session plus the interview it belongs to — rows here span configs. The
 *  server (GET /ai-interview/candidate-results) joins the labels on. */
type CandidateSessionRow = AICandidateResultRow;

/* Job versions blue, interview versions cyan — same two colours the All
 * Interviews table and the Interview/Assessment Version History panels use
 * for the same roles, so a V3 means the same thing wherever it's read. */
function VersionPill({ kind, version }: { kind: 'job' | 'interview'; version: number }) {
  return (
    <span
      className={`inline-flex items-center justify-center min-w-[2.25rem] px-1.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ring-1 ${
        kind === 'job'
          ? 'text-brand-blue bg-brand-blue/10 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35'
          : 'text-brand-cyan bg-brand-cyan/10 ring-brand-cyan/20 dark:bg-brand-cyan/20 dark:text-cyan-200 dark:ring-brand-cyan/35'
      }`}
    >
      V{version}
    </span>
  );
}

const PAGE_SIZE = 10;
/** The "Show N per page" choices. */
const PAGE_SIZE_OPTIONS = [10, 15, 25, 50, 100];

/** The AI Interview rule: Must-Have Skills 60% or above is a Pass. Score is
 *  the MHS% the invite trackers show (displayInviteScore), and Result is the
 *  same Pass/Fail their badge shows (backend `final_result`, else that 60%
 *  mark), so a candidate reads the same on every tab. null = not scored. */
const mhsScore = (row: AIInterviewResponse) => displayInviteScore(row);
const sessionResult = (row: AIInterviewResponse) => inviteResult(row, mhsScore(row));

function PassFailBadge({ result }: { result: 'Pass' | 'Fail' }) {
  const passed = result === 'Pass';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-medium ring-1 ${
        passed
          ? 'bg-success-subtle text-success ring-success-line'
          : 'bg-destructive-subtle text-destructive ring-destructive-line'
      }`}
    >
      {passed ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
      {passed ? 'Pass' : 'Fail'}
    </span>
  );
}

export interface AIInterviewCandidateResultsProps {
  /** The host's Sort by: rows load newest first, `oldest` reverses them. */
  sortOrder?: 'newest' | 'oldest';
  /**
   * DOM node the search/filter toolbar portals into, so it renders in the
   * shared slot above the tab pills (AIInterview.tsx) instead of its own
   * default spot inline above the table — every tab's toolbar then sits in
   * the same place regardless of which tab owns the fields. Falls back to
   * rendering inline when unset.
   */
  toolbarSlot?: HTMLDivElement | null;
  /**
   * Bumped by the host's Refresh button (AIInterview.tsx) to force a
   * reload — this table otherwise only refetches on mount.
   */
  refreshSignal?: number;
  /**
   * The AI Interviews page's one List/Card choice, shared by every tab. When
   * both are passed the host owns the view; otherwise this list keeps its own.
   */
  displayMode?: ListDisplayMode;
  onDisplayModeChange?: (mode: ListDisplayMode) => void;
  /** The host's pill-row slot: this table's Select all (this page, or every
   *  matching row) is drawn there, before the tab pills. */
  selectAllSlot?: HTMLElement | null;
  /** Inside a tabbed module: the host's "module has no data at all" flag. The
   *  toolbar in the shared slot above the tab pills follows it (not this tab's
   *  own count), so every tab agrees and the pills never move. */
  moduleEmpty?: boolean;
}

export default function AIInterviewCandidateResults({ sortOrder = 'newest', toolbarSlot, refreshSignal, displayMode: hostDisplayMode, onDisplayModeChange, selectAllSlot, moduleEmpty }: AIInterviewCandidateResultsProps = {}) {
  const router = useRouter();
  // Export is RBAC-gated (`ai_interview:export`, enforced server-side by the
  // audit endpoint too) — greyed with the reason when missing, never hidden.
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  const canExport = isTenantAdmin || hasPermissionCode('ai_interview:export');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  // "View full history": the row whose whole timeline is open.
  const [historyFor, setHistoryFor] = useState<CandidateSessionRow | null>(null);
  const [localDisplayMode, setLocalDisplayMode] = useState<ListDisplayMode>('list');
  const hostOwnsView = hostDisplayMode !== undefined && !!onDisplayModeChange;
  const displayMode: ListDisplayMode = (hostOwnsView && hostDisplayMode) || localDisplayMode;
  const setDisplayMode = (hostOwnsView && onDisplayModeChange) || setLocalDisplayMode;

  // Search state lives in the shared hook: typed vs applied query, plus a
  // reset. The fetch itself is scoped to Completed / Terminated (on the
  // server); the Status filter picks one of the two. `onChange`
  // returns to page 1 — narrowing from page 3 would otherwise strand the
  // user on a page that no longer exists.
  const [showFilters, setShowFilters] = useState(false);
  const search = useListSearch<CandidateFilters>({
    initialFilters: EMPTY_CANDIDATE_FILTERS,
    onChange: () => setCurrentPage(1),
    // The completed-on range is one filter however many ends are set.
    countFilters: (f) =>
      // Result isn't counted — it's the toolbar dropdown, not a More Filters pick.
      (['job', 'jobVersion', 'interviewVersion', 'inviteSource', 'status', 'risk'] as const)
        .filter((key) => !!f[key]).length
      + (f.completedFrom || f.completedTo ? 1 : 0)
      + (f.scoreMin || f.scoreMax ? 1 : 0),
  });

  /* Opening a candidate or job and coming back (breadcrumb or browser Back)
     remounts this list — restore its page, search, filters and view so the
     user lands where they left off, not on page 1. Page is applied last:
     restoring the search and filters calls onChange, which resets it to 1. */
  // Phones open on the cards — the table only scrolls sideways there.
  // Before the restore below, which still wins on larger screens.
  useEffect(() => {
    if (isPhoneWidth()) setLocalDisplayMode('grid');
  }, []);
  const listStateRestored = useListStatePersistence(
    'ai-interview-candidate-results',
    { currentPage, pageSize, query: search.query, filters: search.filters, displayMode },
    (s) => {
      if (typeof s.query === 'string' && s.query) search.setQuery(s.query);
      if (s.filters && typeof s.filters === 'object') search.setFilters({ ...EMPTY_CANDIDATE_FILTERS, ...s.filters });
      if ((s.displayMode === 'list' || s.displayMode === 'grid') && !isPhoneWidth()) setLocalDisplayMode(s.displayMode);
      if (typeof s.pageSize === 'number' && PAGE_SIZE_OPTIONS.includes(s.pageSize)) setPageSize(s.pageSize);
      if (typeof s.currentPage === 'number' && s.currentPage >= 1) setCurrentPage(s.currentPage);
    },
  );

  /* ── Rows: ONE page from the server, plus the counts, in parallel ──
     GET /ai-interview/candidate-results (+ /stats) with the tab's search,
     filters and sort. The server builds both from one filter function, so the
     total always matches. The tab used to download every finished session of
     the tenant (full rows) and every config, then filter, sort and page here.
     Waits for the restore and for a typed search to settle, so a return to
     this tab asks once, for the state on screen. */
  const f = search.filters;
  const resultFilters: AICandidateResultsFilters = {
    search: search.appliedQuery.trim() || undefined,
    job: f.job || undefined,
    jd_version: f.jobVersion ? Number(f.jobVersion) : undefined,
    interview_version: f.interviewVersion ? Number(f.interviewVersion) : undefined,
    invite_source: f.inviteSource || undefined,
    status: f.status || undefined,
    result: (f.result || undefined) as AICandidateResultsFilters['result'],
    risk: (f.risk || undefined) as AICandidateResultsFilters['risk'],
    completed_from: f.completedFrom || undefined,
    completed_to: f.completedTo || undefined,
    score_min: f.scoreMin !== '' ? Math.min(100, Number(f.scoreMin)) : undefined,
    score_max: f.scoreMax !== '' ? Math.min(100, Number(f.scoreMax)) : undefined,
  };
  const sortBy: 'newest' | 'oldest' = sortOrder === 'oldest' ? 'oldest' : 'newest';
  const resultsQuery: AICandidateResultsQuery = { ...resultFilters, sort_by: sortBy, page: currentPage, page_size: pageSize };
  const paged = usePagedList<CandidateSessionRow, AICandidateResultsStats, AICandidateResultsQuery>({
    name: 'ai-candidate-results',
    query: resultsQuery,
    fetchPage: async ({ page, page_size: size, ...filters }) => {
      /* The server lists a row per attempt; this list shows one row per candidate — the
         latest attempt (earlier ones open from the result page's attempt switcher). So
         the page comes from the latest-attempt ids, then those rows by id. */
      const refs = (await aiInterviewService.getCandidateResultIds(filters)).filter((r) => r.attempt_index == null);
      const slice = refs.slice((page - 1) * size, page * size);
      if (slice.length === 0) return { items: [], total: refs.length };
      const res = await aiInterviewService.listCandidateResults({ page: 1, page_size: slice.length, sort_by: filters.sort_by, ids: slice.map((r) => r.id).join(',') });
      return { items: res.items, total: refs.length };
    },
    fetchStats: (filters) => aiInterviewService.getCandidateResultsStats(filters),
    enabled: listStateRestored && search.query === search.appliedQuery,
  });
  const pageRows = paged.items;
  const total = paged.total;
  /* Nothing on screen yet — also while the request is held for the restore or
     a restored search, so that wait draws the skeleton, not "no results". */
  const isLoading = paged.loading || (pageRows.length === 0 && (!listStateRestored || search.query !== search.appliedQuery));
  const error = paged.error ? ((paged.error as Error)?.message || 'Failed to load candidate results') : null;

  /* Host's Refresh button — skips the mount value (the list loads itself). */
  const skippedFirstRefreshSignal = useRef(false);
  useEffect(() => {
    if (refreshSignal === undefined) return;
    if (!skippedFirstRefreshSignal.current) {
      skippedFirstRefreshSignal.current = true;
      return;
    }
    paged.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  /* Filter options — the values that occur in the result rows, from the
     server, when the panel first opens (not on landing). */
  const [filterOptions, setFilterOptions] = useState<AICandidateResultsFilterOptions | null>(null);
  useEffect(() => {
    if (!showFilters || filterOptions) return;
    let alive = true;
    aiInterviewService.getCandidateResultsFilterOptions()
      .then((opts) => { if (alive) setFilterOptions(opts); })
      .catch(() => { /* the panel keeps its "All" choices */ });
    return () => { alive = false; };
  }, [showFilters, filterOptions]);
  const jobOptions = useMemo(() => (filterOptions?.jobs || [])
    .slice()
    .sort((a, b) => a.value.localeCompare(b.value, undefined, { numeric: true }))
    .map(({ value, title }) => ({ value, label: title ? `${value} · ${title}` : value })), [filterOptions]);
  const jobVersionOptions = useMemo(() => (filterOptions?.job_versions || []).filter(isAllowedVersion).map((v) => ({ value: String(v), label: `V${v}` })), [filterOptions]);
  const interviewVersionOptions = useMemo(() => (filterOptions?.interview_versions || []).filter(isAllowedVersion).map((v) => ({ value: String(v), label: `V${v}` })), [filterOptions]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  /* A page past the end (rows gone, or a restored page) steps back once the
     total is known. */
  useEffect(() => {
    if (!paged.refreshing && total > 0 && currentPage > totalPages) setCurrentPage(totalPages);
  }, [paged.refreshing, total, currentPage, totalPages]);

  // Local text so a partial edit doesn't get clobbered by safePage until Enter/blur commits it.
  const [goToPage, setGoToPage] = useState(String(safePage));
  useEffect(() => {
    setGoToPage(String(safePage));
  }, [safePage]);
  const commitGoToPage = () => {
    const page = Math.round(Number(goToPage));
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    } else {
      setGoToPage(String(safePage));
    }
  };

  /* The table always shows every column; which ones go into a file is picked
     in the Export popup (the Score Resume tab's pattern). */
  const exportColumns = CANDIDATE_COLUMNS.map((c) => ({ id: c.id as string, label: c.label as string }));

  // Row selection for Export — rows span configs, so key by config + session.
  const rowKey = (row: CandidateSessionRow) => `${row._config_id}-${row.id}`;
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const toggleSelected = (row: CandidateSessionRow) =>
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      const key = rowKey(row);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  /* Every row ticked is remembered as it was seen — selection survives paging,
     and Export / Download act on the rows themselves. */
  const [knownRows, setKnownRows] = useState<Record<string, CandidateSessionRow>>({});
  useEffect(() => {
    if (pageRows.length === 0) return;
    setKnownRows((prev) => {
      const next = { ...prev };
      for (const row of pageRows) next[rowKey(row)] = row;
      return next;
    });
  }, [pageRows]);
  /* "Select all N" — every row matching the search / filters, across pages:
     their ids from GET /candidate-results/ids, and the rows not seen yet by id
     (Export and Download PDF Reports need the rows). */
  const [selectingAll, setSelectingAll] = useState(false);
  const selectAllMatching = async () => {
    setSelectingAll(true);
    try {
      const refs = (await aiInterviewService.getCandidateResultIds({ ...resultFilters, sort_by: sortBy })).filter((r) => r.attempt_index == null);
      const keyOf = (r: { id: string; config_id: string }) => `${r.config_id}-${r.id}`;
      const missing = refs.filter((r) => !knownRows[keyOf(r)]).map((r) => r.id);
      const fetched = missing.length ? await aiInterviewService.getCandidateResultsByIds(missing) : [];
      setKnownRows((prev) => {
        const next = { ...prev };
        for (const row of fetched) next[rowKey(row)] = row;
        return next;
      });
      setSelectedKeys(new Set(refs.map(keyOf)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not select every result');
    } finally {
      setSelectingAll(false);
    }
  };
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((row) => selectedKeys.has(rowKey(row)));
  const toggleAllOnPage = () =>
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageRows.forEach((row) => next.delete(rowKey(row)));
      else pageRows.forEach((row) => next.add(rowKey(row)));
      return next;
    });
  const selectedRows = useMemo(
    () => [...selectedKeys].map((key) => knownRows[key]).filter((row): row is CandidateSessionRow => !!row),
    [selectedKeys, knownRows],
  );

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'xls'>('csv');

  // One export cell per column; Timeline splits into its three parts so each
  // lands in its own spreadsheet column.
  const pickColumns = (ids: string[]) => exportColumns.filter((c) => ids.includes(c.id));
  const exportHeaders = (ids: string[]): string[] =>
    pickColumns(ids).flatMap((c) => (
      c.id === 'timeline' ? ['Started At', 'Completed At', 'Duration']
      // Email lives under the name on screen, but stays its own spreadsheet column.
      : c.id === 'candidate' ? ['Candidate', 'Email']
      : [c.label]
    ));
  const exportRow = (row: CandidateSessionRow, ids: string[]): string[] =>
    pickColumns(ids).flatMap((c): string[] => {
      switch (c.id) {
        case 'cid': return [row.candidate_cid || ''];
        case 'candidate': return [`${row.candidate_name || ''}${(row.reshare_count ?? 0) > 0 ? ` (Attempt ${row.is_previous_attempt ? row.attempt_number : (row.reshare_count ?? 0) + 1})` : ''}`, row.candidate_email || ''];
        case 'jobId': return [row._job_id || ''];
        case 'jobTitle': return [row._config_title || ''];
        case 'jobVersion': return [`V${row._job_version}`];
        case 'interviewVersion': return [`V${row._interview_version}`];
        case 'inviteSource': return [inviteSourceLabel(row) || ''];
        case 'status': return [getStatusLabel(row.status)];
        case 'score': { const score = mhsScore(row); return [score != null ? `${score}%` : '']; }
        case 'result': return [sessionResult(row) || ''];
        case 'timeline': return [
          row.started_at ? formatIST(row.started_at) : '',
          row.completed_at ? formatIST(row.completed_at) : '',
          row.started_at ? formatDuration(row) : '',
        ];
        case 'proctoring': return [(row.status === 'completed' || row.status === 'terminated') ? getProctoringRisk(row).level : ''];
        default: return [''];
      }
    });

  // Exports the ticked rows (Export lives in the Actions menu, which only
  // shows once a row is ticked), with the columns picked in the popup.
  const handleExport = async (ids: string[]) => {
    if (!canExport) return;
    const exportRows = selectedRows;
    if (exportRows.length === 0) {
      toast.warning('No candidates to export');
      return;
    }
    const headers = exportHeaders(ids);
    const data = exportRows.map((row) => exportRow(row, ids));
    const baseName = `AI_Interview_Candidate_Results_${new Date().toISOString().slice(0, 10)}`;
    try {
      // Server authorisation + audit trail BEFORE the file exists: a 403 or a
      // network failure aborts the export instead of leaving an unaudited file.
      await aiInterviewService.logListExport({
        format: exportFormat,
        recordCount: exportRows.length,
        tab: 'candidate-results',
        ids: Array.from(new Set(exportRows.map((row) => sessionIdOfRow(row)))),
        exportType: 'ai_interview_candidate_results',
      }, { strict: true });
      await exportToFile(exportFormat === 'csv' ? 'csv' : 'xlsx', headers, data, baseName);
    } catch (error) {
      showErrorToast(error, "Couldn't export results");
      return;
    }
    toast.success(`Exported ${exportRows.length} records to ${exportFormat === 'csv' ? 'CSV' : 'Excel'}`);
    setShowExportModal(false);
    // Export done — clear the ticks, which also hides the Actions bar.
    setSelectedKeys(new Set());
  };

  /* Download PDF Reports — an item in the Actions menu (as on the per-interview
     results view), so it uses downloadSessionReports directly rather than the
     standalone DownloadPdfsButton. */
  const [downloadingPdfs, setDownloadingPdfs] = useState<{ done: number; total: number } | null>(null);
  const canDownloadReports = useCanDownloadAIReports();
  /* Asked first (the Resume Database ZIP's confirm); Continue closes it and
     the progress runs in a toast, not in the Actions button. */
  const [confirmPdfsOpen, setConfirmPdfsOpen] = useState(false);
  const handleDownloadSelectedPdfs = async () => {
    setConfirmPdfsOpen(false);
    if (!canDownloadReports || downloadingPdfs) return;
    setDownloadingPdfs({ done: 0, total: 0 });
    const TOAST = { id: 'ai-candidate-pdfs' } as const;
    toast.loading('Preparing PDF reports…', { ...TOAST, description: 'You can keep working — the download starts when ready.' });
    try {
      const zipName = `AI_Interview_Candidate_Reports_${new Date().toISOString().slice(0, 10)}.zip`;
      const { downloaded, skipped, failed } = await downloadSessionReports(
        selectedRows, zipName, (done, total) => {
          setDownloadingPdfs({ done, total });
          if (total > 1) toast.loading(`Preparing PDF reports… ${done}/${total}`, { ...TOAST, description: 'You can keep working — the download starts when ready.' });
        },
      );
      if (downloaded === 0 && failed === 0) {
        toast.warning('No evaluated candidates to download — reports are available once an interview is evaluated.', { ...TOAST, description: undefined });
      } else if (failed > 0) {
        toast.error(`Downloaded ${downloaded} report${downloaded === 1 ? '' : 's'}; ${failed} could not be generated.`, { ...TOAST, description: undefined });
      } else if (skipped > 0) {
        toast.success(`Downloaded ${downloaded} report${downloaded === 1 ? '' : 's'}. ${skipped} candidate${skipped === 1 ? ' has' : 's have'} no report yet.`, { ...TOAST, description: undefined });
      } else {
        toast.success(`Downloaded ${downloaded} report${downloaded === 1 ? '' : 's'}`, { ...TOAST, description: undefined });
      }
      // Download went through — clear the ticks (hides the Actions bar). Kept
      // when nothing downloaded or some reports failed, so the user can retry.
      if (downloaded > 0 && failed === 0) setSelectedKeys(new Set());
    } catch (err) {
      console.error('[AIInterviewCandidateResults] Bulk PDF download failed:', err);
      toast.error(isForbiddenError(err) ? AI_REPORT_DOWNLOAD_DENIED : 'Could not download the reports. Please try again.', { id: 'ai-candidate-pdfs', description: undefined });
    } finally {
      setDownloadingPdfs(null);
    }
  };

  /**
   * Opens that candidate's result view. Seeds the same nav list key the details
   * route reads for Previous/Next, scoped to rows from the SAME interview —
   * paging across configs would land on sessions the route can't resolve.
   *
   * `from=candidate-results` tells the details page the recruiter arrived from
   * this tab, not from an interview's own Results page, so its breadcrumb and
   * Back both point back here instead of through a page never visited.
   */
  const openSession = async (row: CandidateSessionRow) => {
    /* Every candidate in the current (filtered, sorted) list — across all
       pages and interviews — each carrying its own interview, so Previous /
       Next walk the Candidate Results list rather than stopping at the rows
       of one interview on one page (which read "1 / 1"). The list is on the
       server now: its ids (one light call); the page on screen if that fails. */
    let navList = pageRows.map((r) => ({ id: sessionIdOfRow(r), configId: r._config_id, attempt: attemptIndexOfRow(r) }));
    try {
      const refs = (await aiInterviewService.getCandidateResultIds({ ...resultFilters, sort_by: sortBy })).filter((r) => r.attempt_index == null);
      if (refs.length) navList = refs.map((r) => ({ id: r.session_id ?? r.id, configId: r.config_id, attempt: r.attempt_index ?? null }));
    } catch { /* keep the page's rows */ }
    try {
      sessionStorage.setItem('aiInterviewResultNavList', JSON.stringify(navList));
    } catch { /* ignore storage failures */ }
    /* Stamp this page's own entry with the tab first (no navigation), so the
       browser's Back from the result lands on Candidate Results itself. */
    try {
      window.history.replaceState(window.history.state, '', '/recruitment/ai-interviews?tab=candidate-results');
    } catch { /* ignore */ }
    router.push(
      `/recruitment/ai-interviews/${row._config_id}/results/details?session_id=${sessionIdOfRow(row)}${attemptQueryOfRow(row)}&from=candidate-results`
    );
  };

  /* One tag per filter `countFilters` counts (Result is the toolbar's own
     dropdown, not counted, so no tag; the Completed On range is one tag),
     valued as the panel's dropdowns show them. */
  const formatChipDate = (v: string) => {
    const d = new Date(`${v}T00:00:00`);
    return Number.isNaN(d.getTime())
      ? v
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const optionLabel = (options: { value: string; label: string }[], value: string) =>
    options.find((o) => o.value === value)?.label ?? value;
  const activeFilterChips: FilterChip[] = ([
    f.job && { key: 'job', label: 'Job', value: optionLabel(jobOptions, f.job), onRemove: () => search.setFilter('job', '') },
    f.jobVersion && { key: 'jobVersion', label: 'Job Version', value: `V${f.jobVersion}`, onRemove: () => search.setFilter('jobVersion', '') },
    f.interviewVersion && { key: 'interviewVersion', label: 'Interview Version', value: `V${f.interviewVersion}`, onRemove: () => search.setFilter('interviewVersion', '') },
    f.inviteSource && { key: 'inviteSource', label: 'Invite Source', value: optionLabel(INVITE_SOURCE_FILTER_OPTIONS, f.inviteSource), onRemove: () => search.setFilter('inviteSource', '') },
    f.status && { key: 'status', label: 'Status', value: getStatusLabel(f.status), onRemove: () => search.setFilter('status', '') },
    f.risk && { key: 'risk', label: 'Proctoring Risk', value: optionLabel(RISK_FILTER_OPTIONS, f.risk), onRemove: () => search.setFilter('risk', '') },
    (f.completedFrom || f.completedTo) && {
      key: 'completed', label: 'Completed On',
      value: f.completedFrom && f.completedTo
        ? `${formatChipDate(f.completedFrom)} – ${formatChipDate(f.completedTo)}`
        : f.completedFrom ? `from ${formatChipDate(f.completedFrom)}` : `until ${formatChipDate(f.completedTo)}`,
      onRemove: () => search.setFilters({ ...f, completedFrom: '', completedTo: '' }),
    },
    (f.scoreMin || f.scoreMax) && {
      key: 'score', label: 'Score',
      value: f.scoreMin && f.scoreMax ? `${f.scoreMin}% – ${f.scoreMax}%`
        : f.scoreMin ? `from ${f.scoreMin}%` : `up to ${f.scoreMax}%`,
      onRemove: () => search.setFilters({ ...f, scoreMin: '', scoreMax: '' }),
    },
  ] as (FilterChip | false | '')[]).filter(Boolean) as FilterChip[];

  // The More Filters popup's fields, read from the draft until Apply.
  const draft = search.draftFilters;
  const POPUP_FILTER_KEYS = ['job', 'jobVersion', 'interviewVersion', 'inviteSource', 'status', 'risk', 'completedFrom', 'completedTo', 'scoreMin', 'scoreMax'] as const;
  const popupDraftActive = POPUP_FILTER_KEYS.some((key) => !!draft[key]);

  const toolbar = (
    <>

      {/* Search + Filter bar — same toolbar as the per-interview results view. */}
      <ListToolbar
        searchValue={search.query}
        onSearchChange={search.setQuery}
        // The hook debounces into `appliedQuery`, so the toolbar passes
        // keystrokes straight through.
        searchDebounceMs={0}
        searchPlaceholder="Search by name, email, CID, or interview..."
        /* In the AI Interviews page's toolbar slot (which adds its own gap) the
           row drops ListToolbar's mb-3, as the other tabs' toolbars do — else
           this tab's toolbar is 12px taller and the tab row jumps on switching.
           (No filter panel any more, so the class lands on the row itself.) */
        className={toolbarSlot ? 'mb-0' : undefined}
        // Many controls beside the search — lay out by the toolbar's own width.
        fitToContainer
        // More Filters opens a popup (a bottom sheet on phones). Its picks edit
        // a draft: Apply commits it, closing without Apply drops it.
        onFiltersOpenChange={(open) => {
          if (!open) search.discardDraft();
          setShowFilters(open);
        }}
        filtersOpen={showFilters}
        activeFilterCount={search.activeFilterCount}
        filtersApplied={search.filtersApplied}
        onClearFilters={search.reset}
        /* Active filter tags: hover popup on More Filters (lg+). */
        filterChips={activeFilterChips}
        leadingActions={
          /* Result (Pass / Fail) first, ahead of More Filters — the same
             toolbar order as the per-interview results view. */
          <div className="tf-jobs-filter-pills contents">
          <Dropdown
            value={search.filters.result}
            onChange={(v) => search.setFilter('result', v)}
            ariaLabel="Result"
            className="w-auto sm:w-auto px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg border-gray-300 text-black dark:text-slate-100"
            options={[
              { value: '', label: 'All Results' },
              ...RESULT_FILTER_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
            ]}
          />
          </div>
        }
        filtersPopover={
          /* One filter per column that has a fixed set of values; name,
             email and CID are what the search box is for. Picks commit on
             Apply; Reset beside More Filters clears them. */
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
              <SearchableSelect
                label="Job"
                value={draft.job}
                onChange={(v) => search.setDraftFilter('job', v)}
                options={jobOptions}
                placeholder="All jobs"
                searchPlaceholder="Search job ID or title..."
                allLabel="All jobs"
                emptyMessage="No jobs match"
              />
              <FilterSelect id="cr-job-version" label="Job Version" anyLabel="All versions"
                value={draft.jobVersion} onChange={(v) => search.setDraftFilter('jobVersion', v)}
                options={jobVersionOptions} />
              <FilterSelect id="cr-interview-version" label="Interview Version" anyLabel="All versions"
                value={draft.interviewVersion} onChange={(v) => search.setDraftFilter('interviewVersion', v)}
                options={interviewVersionOptions} />
              <FilterSelect id="cr-invite-source" label="Invite Source" anyLabel="All sources"
                value={draft.inviteSource} onChange={(v) => search.setDraftFilter('inviteSource', v)}
                options={INVITE_SOURCE_FILTER_OPTIONS} />
              <FilterSelect id="cr-status" label="Status" anyLabel="All statuses"
                value={draft.status} onChange={(v) => search.setDraftFilter('status', v)}
                options={STATUS_FILTER_OPTIONS} />
              <FilterSelect id="cr-risk" label="Proctoring Risk" anyLabel="Any risk"
                value={draft.risk} onChange={(v) => search.setDraftFilter('risk', v)}
                options={RISK_FILTER_OPTIONS} />
              {/* Two date fields — the full popup width from sm. */}
              <div className="sm:col-span-2">
                <FilterDateRange idPrefix="cr-completed" label="Completed On"
                  from={draft.completedFrom} to={draft.completedTo}
                  onFromChange={(v) => search.setDraftFilter('completedFrom', v)}
                  onToChange={(v) => search.setDraftFilter('completedTo', v)} />
              </div>
              <FilterNumberRange idPrefix="cr-score" label="Score (%)"
                min={draft.scoreMin} max={draft.scoreMax}
                onMinChange={(v) => search.setDraftFilter('scoreMin', v)}
                onMaxChange={(v) => search.setDraftFilter('scoreMax', v)} />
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
              disabled={!popupDraftActive}
              onClick={() => POPUP_FILTER_KEYS.forEach((key) => search.setDraftFilter(key, ''))}
            >
              Clear all
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                search.applyFilters();
                setShowFilters(false);
              }}
            >
              Apply
            </Button>
          </div>
        }
      >
        {/* Actions — the Resume Scoring pill: appears once a row is ticked and
            holds Export (format + columns picked in its popup) and Download
            PDF Reports. Clear unticks everything. */}
        {selectedRows.length > 0 && (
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
                  Actions ({selectedRows.length})
                  <ChevronDown className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500 flex items-center justify-between gap-2">
                  <span>{selectedRows.length.toLocaleString()} selected</span>
                  {/* Select every row matching the search / filters, across pages. */}
                  {selectedKeys.size < total && (
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); void selectAllMatching(); }}
                      disabled={selectingAll}
                      className="normal-case font-medium text-brand-blue hover:underline disabled:opacity-50"
                    >
                      {selectingAll ? 'Selecting…' : `Select all ${total.toLocaleString()}`}
                    </button>
                  )}
                </div>
                <DropdownMenuItem
                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExport ? 'cursor-pointer' : 'text-gray-400 cursor-not-allowed opacity-60'}`}
                  aria-disabled={!canExport || undefined}
                  title={canExport ? undefined : 'You do not have permission to export AI interviews'}
                  onSelect={(e) => {
                    if (!canExport) { e.preventDefault(); return; }
                    setShowExportModal(true);
                  }}
                >
                  <FileDown className={`w-4 h-4 ${canExport ? 'text-menu-icon-download' : 'text-gray-300'}`} />
                  <span>Export</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canDownloadReports ? 'cursor-pointer' : 'cursor-not-allowed opacity-60 text-gray-400'}`}
                  disabled={!!downloadingPdfs}
                  aria-disabled={!canDownloadReports || undefined}
                  title={canDownloadReports ? undefined : AI_REPORT_DOWNLOAD_DENIED}
                  onSelect={(e) => {
                    if (!canDownloadReports) { e.preventDefault(); return; }
                    setConfirmPdfsOpen(true);
                  }}
                >
                  <Download className={`w-4 h-4 ${canDownloadReports ? 'text-menu-icon-download' : 'text-gray-300'}`} />
                  {(() => {
                    /* How many ticked candidates have a report, and why the rest
                       are skipped — the Job Openings ⓘ. */
                    const n = selectedRows.filter(canTryReport).length;
                    const total = selectedRows.length;
                    const info = canDownloadReports
                      ? bulkSkipInfo({ eligible: n, total, noun: 'candidates', reason: 'Reports are available once an interview is completed and evaluated' })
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
              onClick={() => setSelectedKeys(new Set())}
              icon={<X className="w-4 h-4" />}
              className="whitespace-nowrap !h-9 !text-sm"
            >
              Clear
            </Button>
          </ListBulkActions>
        )}
        <ListViewToggle value={displayMode} onChange={setDisplayMode} />
      </ListToolbar>
    </>
  );

  /* Loading / error / never-any-results states. Rendered BELOW the real
     toolbar (see the return further down) rather than returned early: the
     toolbar lives in the page's shared slot, and returning before it was
     built left that slot empty — the search bar vanished on every load and
     Refresh, then popped back in. */
  let stateBody: ReactNode = null;
  let noResultsYet = false;
  if (isLoading) {
    // Card view loads as card skeletons, not a table.
    stateBody = displayMode === 'grid' ? <CardGridSkeleton count={8} className="xl:grid-cols-4" /> : (
      <div>
        {/* Table mirror — same columns/order as the real candidate results table */}
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto tf-table-shell">
            <table className="w-full text-sm">
              <thead className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-700">
                <tr>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-left"><Skeleton className="h-3 w-20" /></th>
                  <th className="tf-th-cell text-right tf-sticky-col"><Skeleton className="h-3 w-20 ml-auto" /></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td className="tf-td"><Skeleton className="h-5 w-14 rounded-md" /></td>
                    <td className="tf-td">
                      <div className="flex items-center gap-2">
                        <Skeleton className="w-7 h-7 rounded-full" />
                        <Skeleton className="h-4 w-28" />
                      </div>
                    </td>
                    <td className="tf-td"><Skeleton className="h-4 w-32" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                    <td className="tf-td"><Skeleton className="h-4 w-28" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-9 rounded-md" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-9 rounded-md" /></td>
                    <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-20 rounded-full" /></td>
                    <td className="tf-td">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-1.5 w-16 rounded-full" />
                        <Skeleton className="h-4 w-8" />
                      </div>
                    </td>
                    <td className="tf-td">
                      <div className="flex flex-col gap-1">
                        <Skeleton className="h-3 w-28" />
                        <Skeleton className="h-3 w-28" />
                        <Skeleton className="h-3 w-16" />
                      </div>
                    </td>
                    <td className="tf-td"><Skeleton className="h-5 w-16 rounded-full" /></td>
                    <td className="tf-td text-right"><Skeleton className="h-7 w-24 rounded-md ml-auto" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  } else if (error) {
    stateBody = (
      <div className="p-6 text-center">
        <p className="text-sm text-destructive mb-3">{error}</p>
        <Button variant="primary" size="md" onClick={() => paged.refresh()}>
          Retry
        </Button>
      </div>
    );
  } else if (total === 0 && !search.isNarrowed && !search.filters.result) {
    // Nothing to list at all (the Result dropdown isn't in `isNarrowed`, so
    // it's checked too): the empty state stands alone, no toolbar.
    noResultsYet = true;
    stateBody = (
      <ListEmptyState
        icon={Users}
        isNarrowed={false}
        entityLabel="candidate result"
        emptyTitle="No candidate results yet"
        emptyDescription="Results appear here once a candidate completes an AI interview."
        illustration={<FolderIconIllustration icon={Users} badge="check" />}
      />
    );
  }

  const hideToolbar = moduleEmpty !== undefined
    ? moduleEmpty && !search.isNarrowed && !search.filters.result
    : noResultsYet;
  if (stateBody) {
    return (
      <div>
        {!hideToolbar && (toolbarSlot ? createPortal(toolbar, toolbarSlot) : toolbar)}
        {stateBody}
      </div>
    );
  }

  return (
    <div>
      {toolbarSlot ? createPortal(toolbar, toolbarSlot) : toolbar}
      {/* Select all in the host's pill row — this page, or every matching result. */}
      {selectAllSlot && createPortal(
        <ToolbarSelectAll
          selectedCount={selectedKeys.size}
          allSelected={total > 0 && selectedKeys.size >= total}
          pageCount={pageRows.length}
          pageSelected={allOnPageSelected}
          onSelectPage={() => { if (!allOnPageSelected) toggleAllOnPage(); }}
          onDeselectPage={() => { if (allOnPageSelected) toggleAllOnPage(); }}
          totalCount={total}
          onSelectAll={() => { if (!selectingAll) void selectAllMatching(); }}
          onClear={() => setSelectedKeys(new Set())}
          itemLabel="results"
        />,
        selectAllSlot,
      )}

      <div className="tf-card-soft overflow-hidden">
        {pageRows.length === 0 ? (
          <ListEmptyState
            icon={Users}
            isNarrowed
            query={search.appliedQuery}
            entityLabel="candidate result"
            emptyTitle="No candidate results yet"
            onReset={search.reset}
          />
        ) : displayMode === 'grid' ? (
          <>
            <div className="tf-grid-4 p-4">
              {pageRows.map((row) => {
                const risk = getProctoringRisk(row);
                const isSelected = selectedKeys.has(rowKey(row));
                return (
                  /* A div, not a <button>: the card carries the row's own View /
                     Download buttons, which can't nest inside a button. */
                  <div
                    key={`${row._config_id}-${row.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => openSession(row)}
                    onKeyDown={(e) => { if (e.key === 'Enter') openSession(row); }}
                    className={`group relative text-left cursor-pointer bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] shadow-sm shadow-brand-blue/5 hover:shadow-md hover:border-brand-blue/20 hover:-translate-y-0.5 transition-all p-4 flex flex-col gap-3 ${gridCardSelectedClass(isSelected)}`}
                  >
                    <GridCardSelect
                      selected={isSelected}
                      onToggle={() => toggleSelected(row)}
                      label={row.candidate_name || 'candidate'}
                      selectionActive={selectedKeys.size > 0}
                    />
                    <div className="flex items-start gap-2.5 pl-7">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-900 dark:text-slate-50 flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{capitalizedCase(row.candidate_name) || 'Unknown'}</span>
                          <AttemptTag reshareCount={row.reshare_count} attemptNumber={row.is_previous_attempt ? row.attempt_number : undefined} />
                        </p>
                        <p className="tf-meta truncate">
                          {row.candidate_email || '—'}
                        </p>
                      </div>
                      {row.candidate_cid && (
                        <span className="text-2xs font-mono font-medium text-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue/20 px-1.5 py-0.5 rounded shrink-0">
                          {row.candidate_cid}
                        </span>
                      )}
                    </div>

                    <p className="tf-meta truncate" title={row._config_title}>
                      {row._config_title}
                    </p>

                    {inviteSourceLabel(row) && (
                      <p className="tf-meta">
                        <InviteSourceValue inv={row} iconClassName="w-3 h-3" />
                      </p>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <SessionStatusChip session={row} />
                      {row.status === 'in_progress' && (
                        <span className="tf-badge flex bg-destructive text-white text-2xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          LIVE
                        </span>
                      )}
                      {(row.status === 'completed' || row.status === 'terminated') && (
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${risk.badge}`}>
                          {risk.level} risk
                        </span>
                      )}
                    </div>

                    {mhsScore(row) != null && (
                      <div className="flex items-center gap-1.5">
                        <span className={`font-medium text-xs ${mhsScore(row)! >= 60 ? 'text-success' : 'text-destructive'}`}>
                          {mhsScore(row)}%
                        </span>
                        {sessionResult(row) && <PassFailBadge result={sessionResult(row)!} />}
                      </div>
                    )}

                    <TimelineStamps
                      className="text-gray-500 dark:text-slate-500 pt-2 border-t border-gray-100 dark:border-slate-800"
                      startedAt={row.started_at} completedAt={row.completed_at} format={formatIST} duration={formatDuration(row)}
                    />

                    {/* Same View / Download Report pair as the table row's Actions. */}
                    <div className="flex justify-end">
                      <ResultRowActions session={row} onView={() => openSession(row)} refund phoneMenu />
                    </div>
                  </div>
                );
              })}
            </div>
            {total > 0 && (
              <div className="flex flex-wrap items-center justify-between max-sm:justify-center gap-3 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/50">
                <div className="flex flex-wrap items-center max-sm:justify-center max-sm:text-center gap-3 tf-body-muted">
                  {/* Show N per page — back to page 1 on change. */}
                  <label className="inline-flex items-center gap-2">
                    <span>Show</span>
                    <Dropdown
                      value={String(pageSize)}
                      onChange={(v) => { setPageSize(Number(v)); setCurrentPage(1); }}
                      ariaLabel="Rows per page"
                      className="w-auto sm:w-auto data-[size=default]:h-8 sm:data-[size=default]:h-8 py-0 sm:py-0 px-2 sm:px-2 rounded-lg sm:rounded-lg text-gray-900 dark:text-slate-100"
                      options={PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
                    />
                    <span>per page</span>
                  </label>
                  <span>Showing {((safePage - 1) * pageSize) + 1}–{Math.min(safePage * pageSize, total)} of {total}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="tf-body-muted whitespace-nowrap">Go to</span>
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
                      className="tf-input w-14 h-8 px-2 text-center"
                    />
                  </div>
                  <IconButton bare label="Previous page"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </IconButton>
                  <span className="text-sm text-brand-blue font-semibold px-2 tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <IconButton bare label="Next page"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </IconButton>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full text-sm">
                <thead className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-700">
                  <tr>
<th className="tf-th-cell text-left w-12 tf-sticky-col-left tf-th">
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
                    </th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Candidate</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Timeline</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Status</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Score</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Result</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Proctoring Risk</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Invite Source</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">CID</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">JD ID</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Title</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Job Version</span></th>
                    <th className="tf-th-cell text-left tf-th"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Interview Version</span></th>
                    <th className="tf-th-cell text-right tf-th tf-sticky-col"><span className="inline-block w-max max-w-[8rem] whitespace-normal leading-tight align-middle">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {pageRows.map((row) => {
                    const risk = getProctoringRisk(row);
                    /* Each enabled column's cell, rendered in the row. */
                    const cells: Record<CandidateColumnId, { className: string; content: ReactNode }> = {
                      candidate: {
                        className: 'px-4 py-3',
                        content: (
                          <>
                            <div className="flex items-center gap-2">
                              {/* Email under the name, as on Track Invites,
                                  rather than a column of its own. */}
                              <div className="min-w-0 max-w-[220px]">
                                <p className="font-medium text-gray-900 dark:text-slate-50 flex items-center gap-1.5 min-w-0" title={capitalizedCase(row.candidate_name) || 'Unknown'}>
                                  <span className="truncate">{capitalizedCase(row.candidate_name) || 'Unknown'}</span>
                                  <AttemptTag reshareCount={row.reshare_count} attemptNumber={row.is_previous_attempt ? row.attempt_number : undefined} />
                                </p>
                                <p className="tf-meta truncate" title={row.candidate_email || undefined}>
                                  {row.candidate_email || '—'}
                                </p>
                              </div>
                            </div>
                          </>
                        ),
                      },
                      timeline: {
                        className: 'px-4 py-3 align-top whitespace-nowrap text-gray-600 dark:text-slate-400',
                        content: (
                          <>
                            {/* The Track Invites timeline (Invited, System Check,
                                Started, Completed) plus this table's Duration. */}
                            <InviteTimelineLines inv={row} duration={formatDuration(row)} />
                            {hasMoreTimelineHistory(row) && <ViewHistoryButton onClick={() => setHistoryFor(row)} />}
                          </>
                        ),
                      },
                      status: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <SessionStatusChip session={row} />
                              {row.status === 'in_progress' && (
                                <span className="tf-badge flex bg-destructive text-white text-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                  LIVE
                                </span>
                              )}
                            </div>
                          </>
                        ),
                      },
                      score: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            {mhsScore(row) != null ? (
                              <span className={`${SCORE_CELL_TEXT} ${mhsScore(row)! >= 60 ? 'text-success' : 'text-destructive'}`}>
                                {mhsScore(row)}%
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </>
                        ),
                      },
                      result: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            {sessionResult(row) ? <PassFailBadge result={sessionResult(row)!} /> : <span className="text-gray-400">—</span>}
                          </>
                        ),
                      },
                      proctoring: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            {(row.status === 'completed' || row.status === 'terminated') ? (
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${risk.badge}`}>
                                {risk.level}
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </>
                        ),
                      },
                      inviteSource: {
                        className: 'px-4 py-3 whitespace-nowrap text-gray-700 dark:text-slate-300',
                        content: (
                          <>
                            {inviteSourceLabel(row)
                              ? <InviteSourceValue inv={row} iconClassName="w-3.5 h-3.5" />
                              : <span className="text-gray-400">—</span>}
                          </>
                        ),
                      },
                      cid: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            {row.candidate_cid ? (
                              <span className="text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue/20 px-2 py-1 rounded">
                                {row.candidate_cid}
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </>
                        ),
                      },
                      jobId: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            {row._job_id ? (
                              <JobIdBadge>{row._job_id}</JobIdBadge>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </>
                        ),
                      },
                      jobTitle: {
                        className: 'px-4 py-3',
                        content: (
                          <>
                            <span className="text-gray-700 dark:text-slate-300 truncate max-w-[180px] block">
                              {row._config_title}
                            </span>
                          </>
                        ),
                      },
                      jobVersion: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            <VersionPill kind="job" version={row._job_version} />
                          </>
                        ),
                      },
                      interviewVersion: {
                        className: 'px-4 py-3 whitespace-nowrap',
                        content: (
                          <>
                            <VersionPill kind="interview" version={row._interview_version} />
                          </>
                        ),
                      },
                    };
                    const key = rowKey(row);
                    return (
                      <tr key={key} {...clickableRowProps}
                        /* Clicking anywhere on the row acts as View; the checkbox,
                           links and action buttons keep their own behaviour.
                           Clicks inside a portal (menu / download dialog) bubble
                           through React but are not in this row's DOM — ignored. */
                        onClick={(e) => {
                          const t = e.target as HTMLElement;
                          if (!e.currentTarget.contains(t)) return;
                          if (t.closest('a, button, input, select, label, [role="button"], [role="menuitem"]')) return;
                          if (window.getSelection()?.toString()) return; // selecting text, not opening
                          openSession(row);
                        }}
                        className="transition-colors cursor-pointer hover:bg-brand-blue/5"
                      >
                        <td className="tf-td w-12 tf-sticky-col-left">
                          <IconButton bare label={selectedKeys.has(rowKey(row)) ? 'Deselect candidate' : 'Select candidate'}
                            type="button"
                            onClick={() => toggleSelected(row)}
                            className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                          >
                            {selectedKeys.has(rowKey(row)) ? (
                              <CheckSquare className="w-4 h-4 text-brand-blue" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </IconButton>
                        </td>
                        {CANDIDATE_COLUMNS.map((c) => (
                          <td key={c.id} className={cells[c.id].className}>{cells[c.id].content}</td>
                        ))}
                        <td className="tf-td text-right whitespace-nowrap tf-sticky-col">
                          <div className="flex items-center justify-end gap-1.5">
                            <ResultRowActions session={row} onView={() => openSession(row)} refund />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <MobileRecordList className="p-3">
              {pageRows.map((row) => {
                const risk = getProctoringRisk(row);
                const isSelected = selectedKeys.has(rowKey(row));
                return (
                  <MobileRecordCard
                    key={rowKey(row)}
                    selected={isSelected}
                    select={
                      <IconButton bare label={isSelected ? 'Deselect candidate' : 'Select candidate'}
                        type="button"
                        onClick={() => toggleSelected(row)}
                        className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-brand-blue" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-500" />
                        )}
                      </IconButton>
                    }
                    idBadge={
                      (row.candidate_cid || row._job_id) ? (
                        <>
                          {row.candidate_cid && (
                            <span className="text-xs font-mono font-medium text-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue/20 px-2 py-1 rounded">
                              {row.candidate_cid}
                            </span>
                          )}
                          {row._job_id && <JobIdBadge>{row._job_id}</JobIdBadge>}
                        </>
                      ) : undefined
                    }
                    badges={
                      <>
                        <SessionStatusChip session={row} />
                        {row.status === 'in_progress' && (
                          <span className="tf-badge flex bg-destructive text-white text-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            LIVE
                          </span>
                        )}
                      </>
                    }
                    title={capitalizedCase(row.candidate_name) || 'Unknown'}
                    titleAddon={<AttemptTag reshareCount={row.reshare_count} attemptNumber={row.is_previous_attempt ? row.attempt_number : undefined} />}
                    actions={<ResultRowActions session={row} onView={() => openSession(row)} refund phoneMenu />}
                    meta={[
                      { icon: <Mail className="w-3.5 h-3.5" />, label: row.candidate_email || '—' },
                      { icon: <Briefcase className="w-3.5 h-3.5" />, label: row._config_title },
                      { label: inviteSourceLabel(row) ? <InviteSourceValue inv={row} iconClassName="w-3.5 h-3.5" /> : null },
                    ]}
                    fields={[
                      {
                        label: 'Score',
                        value: mhsScore(row) != null ? (
                          <span className={`${SCORE_CELL_TEXT} ${mhsScore(row)! >= 60 ? 'text-success' : 'text-destructive'}`}>
                            {mhsScore(row)}%
                          </span>
                        ) : '—',
                      },
                      { label: 'Result', value: sessionResult(row) ? <PassFailBadge result={sessionResult(row)!} /> : '—' },
                      {
                        label: 'Proctoring Risk',
                        value: (row.status === 'completed' || row.status === 'terminated') ? (
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${risk.badge}`}>{risk.level}</span>
                        ) : '—',
                      },
                      { label: 'Job Version', value: <VersionPill kind="job" version={row._job_version} /> },
                      { label: 'Interview Version', value: <VersionPill kind="interview" version={row._interview_version} /> },
                    ]}
                  >
                    <div className="text-xs text-gray-600 dark:text-slate-400">
                      <InviteTimelineLines inv={row} duration={formatDuration(row)} />
                      {hasMoreTimelineHistory(row) && <ViewHistoryButton onClick={() => setHistoryFor(row)} />}
                    </div>
                  </MobileRecordCard>
                );
              })}
            </MobileRecordList>

            {total > 0 && (
              <div className="flex flex-wrap items-center justify-between max-sm:justify-center gap-3 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/50">
                <div className="flex flex-wrap items-center max-sm:justify-center max-sm:text-center gap-3 tf-body-muted">
                  {/* Show N per page — back to page 1 on change. */}
                  <label className="inline-flex items-center gap-2">
                    <span>Show</span>
                    <Dropdown
                      value={String(pageSize)}
                      onChange={(v) => { setPageSize(Number(v)); setCurrentPage(1); }}
                      ariaLabel="Rows per page"
                      className="w-auto sm:w-auto data-[size=default]:h-8 sm:data-[size=default]:h-8 py-0 sm:py-0 px-2 sm:px-2 rounded-lg sm:rounded-lg text-gray-900 dark:text-slate-100"
                      options={PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
                    />
                    <span>per page</span>
                  </label>
                  <span>Showing {((safePage - 1) * pageSize) + 1}–{Math.min(safePage * pageSize, total)} of {total}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="tf-body-muted whitespace-nowrap">Go to</span>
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
                      className="tf-input w-14 h-8 px-2 text-center"
                    />
                  </div>
                  <IconButton bare label="Previous page"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </IconButton>
                  <span className="text-sm text-brand-blue font-semibold px-2 tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <IconButton bare label="Next page"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </IconButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>

    <DownloadConfirmDialog
      open={confirmPdfsOpen}
      title="Download PDF Reports"
      subtitle="AI interview results selected"
      count={selectedRows.length}
      countLabel={selectedRows.length === 1 ? 'candidate selected' : 'candidates selected'}
      description="Each evaluated candidate's PDF report is downloaded — several come together in a ZIP file."
      question="Do you want to download the PDF reports for the selected candidates?"
      onCancel={() => setConfirmPdfsOpen(false)}
      onConfirm={() => { void handleDownloadSelectedPdfs(); }}
    />

    {/* Export — the Score Resume tab's popup: format, then the columns to
        include (all ticked to start), then Cancel / Export. */}
    {showExportModal && (
      <ExportColumnsModal<'csv' | 'xls'>
        title="Export Candidate Results"
        recordCount={selectedRows.length}
        formats={[
          { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
          { key: 'xls', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
        ]}
        format={exportFormat}
        onFormatChange={setExportFormat}
        columns={exportColumns}
        initialColumnIds={exportColumns.map((c) => c.id)}
        onExport={handleExport}
        onClose={() => setShowExportModal(false)}
      />
    )}
    {historyFor && (
      <TimelineHistoryDialog
        candidateName={capitalizedCase(historyFor.candidate_name) || null}
        candidateEmail={historyFor.candidate_email}
        candidateCid={historyFor.candidate_cid}
        load={() => loadInterviewHistory(historyFor)}
        onClose={() => setHistoryFor(null)}
      />
    )}
    </div>
  );
}
