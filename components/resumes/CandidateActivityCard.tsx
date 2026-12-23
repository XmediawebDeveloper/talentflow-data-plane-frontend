'use client';

/**
 * Candidate Activity — the Resume View page's record of everything done with
 * this candidate: jobs the resume was scored against, AI Talent Match runs,
 * and every AI Assessment / AI Interview invite with its status and result,
 * across all of the candidate's resume versions (GET /resumes/{id}/activity).
 *
 * Access follows the rule used everywhere else: PERMISSION decides whether a
 * tab is shown (the backend returns `allowed: false` for a module the user may
 * not read), the PLAN only whether it is clickable (greyed, with the
 * plan-locked hover). Values, labels and colours are the ones each module's
 * own list shows — the interview cells reuse that list's helpers directly.
 */

import AttemptTag from '@/components/attempts/AttemptTag';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import {
  ClipboardList, Video, ChevronRight, Lock,
  Mail, Ban, Play, Monitor, Clock, CheckCircle, XCircle, X, RefreshCw, User, FileText, FileDown, Columns3, ChevronDown,
  type LucideIcon,
} from 'lucide-react';
import { ResumeScoringIcon, TalentMatchIcon } from '@/components/icons/nav-icons';
import {
  resumeService,
  type ResumeActivity,
  type ResumeActivityAssessment,
  type ResumeActivityInterview,
  type ResumeActivityScore,
  type ResumeActivityTalentMatch,
} from '@/lib/services/resumeService';
import { assessmentService } from '@/lib/services/assessmentService';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import { formatIST, parseIST, toISODateIST } from '@/lib/utils/dateUtils';
import { useListSearch } from '@/lib/hooks/useListSearch';
import { formatScore } from '@/lib/utils/score';
import { formatOverallScoreValue, matchBadgeClass, normalizeMatchResult, MATCH_SCORE_TEXT_CLASS } from '@/lib/utils/matchStatus';
import { usePlanLock } from '@/lib/hooks/usePlanFeature';
import ListPagination from '@/components/ListPagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import ListToolbar from '@/components/ui/list-toolbar';
import SearchableSelect from '@/components/ui/searchable-select';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { SortableHeader, ariaSort, sortRows, useTableSort } from '@/components/ui/sortable-header';
import { IconButton } from '@/components/ui/icon-button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SelectAllMenu, SortByControl } from '@/components/ui/select-all-menu';
import VersionEyeBadge from '@/components/ui/version-eye-badge';
import JobIdBadge, { JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import ColumnCustomizationModal from '@/components/ColumnCustomizationModal';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, pickExportColumns } from '@/lib/utils/exportUtils';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from 'sonner';
import { DESKTOP_TABLE_ONLY, MobileRecordCard, MobileRecordList } from '@/components/ui/mobile-record-card';
import { PLAN_LOCKED_MESSAGE, type PlanFeatureKey } from '@/lib/types/planFeatures';
import { AIInviteStatusBadge, InviteSourceValue, displayInviteScore, inviteResult, inviteSourceLabel, inviteStatusLabel, loadInterviewHistory, timelineEvents as interviewTimelineEvents } from '@/components/AIInterviewInviteTable';
import { loadInvitationHistory, timelineEvents as assessmentTimelineEvents } from '@/components/AssessmentInviteActions';
import { RESULTS_TIMELINE_LIMIT, TimelineHistoryDialog, ViewHistoryButton, type TimelineHistoryRow } from '@/components/ui/timeline-history-dialog';
import { rememberResumeActivityTrail, resumeViewFromQuery, type TrailCrumb } from '@/lib/utils/resumeActivityTrail';

type TabKey = 'scores' | 'talent_matches' | 'assessments' | 'interviews';

/* The icons the sidebar shows for the same modules. */
const TABS: { key: TabKey; label: string; Icon: LucideIcon; plan: PlanFeatureKey }[] = [
  { key: 'scores', label: 'Resume Scoring', Icon: ResumeScoringIcon, plan: 'resume_scoring' },
  { key: 'talent_matches', label: 'AI Talent Match', Icon: TalentMatchIcon, plan: 'ai_talent_match' },
  { key: 'assessments', label: 'AI Assessments', Icon: ClipboardList, plan: 'assessment' },
  { key: 'interviews', label: 'AI Interviews', Icon: Video, plan: 'ai_interview' },
];

/** Rows per page to start with — ListPagination's smallest page size. */
const DEFAULT_PAGE_SIZE = 5;

/* The open tab, its page and the page size ride on the resume page's URL
   (`activity`, `activity_page`, `activity_size`), so coming back to the
   resume — its breadcrumb from a result, or the browser's Back — reopens the
   card as it was left. Written with replaceState (no history entry), and only
   when the recruiter picks something; the defaults leave the URL alone. */
const writeActivityUrl = (tab: TabKey, page: number, size?: number) => {
  const params = new URLSearchParams(window.location.search);
  params.set('activity', tab);
  if (page > 1) params.set('activity_page', String(page)); else params.delete('activity_page');
  // No size: a page move, which keeps the one on the URL (a size change is
  // followed by a move to page 1 that still sees the old size).
  if (size === undefined) { /* keep */ }
  else if (size !== DEFAULT_PAGE_SIZE) params.set('activity_size', String(size));
  else params.delete('activity_size');
  window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
};

/** What each tab's rows are, for the pagination's "Showing 1 to 5 of N …". */
const ITEM_LABEL: Record<TabKey, string> = {
  scores: 'scores',
  talent_matches: 'matches',
  assessments: 'assessments',
  interviews: 'interviews',
};

const BADGE = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ring-1';

/* Assessment invite status in the Assessments tracker's words and colours
   (Assessments.tsx badge): the backend already resolved the precedence. */
function AssessmentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'completed':
      return <span className={`${BADGE} bg-status-completed/10 text-status-completed ring-status-completed/20`}><CheckCircle className="w-3 h-3" /> Completed</span>;
    case 'expired':
      return <span className={`${BADGE} bg-brand-orange/10 text-brand-orange-deep ring-brand-orange/20`}><Clock className="w-3 h-3" /> Expired</span>;
    case 'failed':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><X className="w-3 h-3" /> Invite Failed</span>;
    case 'bounced':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><RefreshCw className="w-3 h-3" /> Bounced</span>;
    case 'revoked':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`}><Ban className="w-3 h-3" /> Revoked</span>;
    case 'abandoned':
      return <span className={`${BADGE} bg-destructive-subtle text-destructive ring-destructive-line`} title="Ended before completion — the candidate left the assessment"><Ban className="w-3 h-3" /> Terminated</span>;
    case 'started':
      return <span className={`${BADGE} bg-status-progress/10 text-status-progress ring-status-progress/20`}><Play className="w-3 h-3" /> In Progress</span>;
    case 'opened':
      return <span className={`${BADGE} bg-status-progress/10 text-status-progress ring-status-progress/20`} title="Consent accepted — the candidate is on the system check step"><Monitor className="w-3 h-3" /> System Check</span>;
    case 'sent':
      return <span className={`${BADGE} bg-status-invited/10 text-status-invited ring-status-invited/20`}><Mail className="w-3 h-3" /> Invited</span>;
    default:
      return <span className={`${BADGE} bg-slate-100 text-gray-700 ring-gray-200`}><Clock className="w-3 h-3" /> Pending</span>;
  }
}

/** The badge's words, for the search box and the Status filter. */
const ASSESSMENT_STATUS_LABEL: Record<string, string> = {
  completed: 'Completed', expired: 'Expired', failed: 'Invite Failed', bounced: 'Bounced', revoked: 'Revoked',
  abandoned: 'Terminated', started: 'In Progress', opened: 'System Check', sent: 'Invited',
};

/** The version pill the job lists show. */
const JobVersionTag = ({ version, jobId }: { version: number | null | undefined; jobId?: string | null }) =>
  version ? (
    <span
      className="tf-badge border bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30"
      title={`Job version ${version}${jobId ? ` of ${jobId}` : ''}`}
    >
      v{version}
    </span>
  ) : null;

const PassFail = ({ passed }: { passed: boolean | null | undefined }) =>
  passed == null ? null : (
    <span className={`${BADGE} ${passed ? 'bg-success/10 text-success ring-success/20' : 'bg-destructive-subtle text-destructive ring-destructive-line'}`}>
      {passed ? 'Pass' : 'Fail'}
    </span>
  );

const NoValue = () => <span className="tf-body-muted">—</span>;

/* Every tab colours its score the same way: by that row's own result —
   Pass green / Fail red (each assessment section, interviews), the verdict's
   colour (resume scoring), plain where there is no result to judge by. */
const SCORE_TEXT = 'text-sm font-semibold';
const passColour = (passed: boolean | null | undefined) =>
  passed == null ? 'text-gray-900' : passed ? 'text-success' : 'text-destructive';
const verdictColour = (matchStatus: string) => {
  const verdict = normalizeMatchResult(matchStatus);
  return verdict ? MATCH_SCORE_TEXT_CLASS[verdict] : 'text-gray-900';
};

/* AI Talent Match shows its 0-100 score as a 0-10 rating everywhere — the
   same rounding as AITalentMatchPage's toMatchRating (rounded down: 85 -> 8). */
const toMatchRating = (score: number) => Math.max(0, Math.min(10, Math.floor(score / 10)));
/* The AI Talent Match page's rating badge (candidateScoreBadgeClass): green for 10 (exact),
   orange for 7–9 (partial), red below 7. */
const matchRatingBadgeClass = (rating: number) =>
  rating >= 10 ? 'bg-success-subtle text-success border-success-line'
    : rating >= 7 ? 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/20'
    : 'bg-destructive-subtle text-destructive border-destructive-line';

/* An assessment section's score and its own Pass / Fail against the
   assessment's pass mark, as the assessment's Results tab shows them; no score
   → dash. */
const DEFAULT_PASS_MARK = 70;
const sectionPassed = (score: number | null | undefined, passMark: number | undefined) =>
  score == null || passMark === undefined ? null : score >= passMark;
const sectionResult = (score: number | null | undefined, passMark: number | undefined) => {
  if (score == null) return undefined;
  const passed = sectionPassed(score, passMark);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`${SCORE_TEXT} ${passColour(passed)}`}>{formatScore(score)}%</span>
      {passed !== null && <span className={`text-xs font-medium ${passColour(passed)}`}>{passed ? 'Pass' : 'Fail'}</span>}
    </span>
  );
};

/** One activity record, whichever tab it is from. */
interface ActivityRow {
  id: string;
  jobId: string | null;
  jobVersion: number | null;
  role: string | null;
  /** The assessment / interview itself (those two tabs only). */
  name?: string;
  nameTags?: ReactNode;
  attempt?: number;
  resumeVersion: number | null;
  /** How the candidate was invited (assessments / interviews). */
  source?: 'resume' | 'email';
  /** The tab's own value columns (score, match, status …), in column order. */
  /** `sort` is also what the export writes; `passed` adds a Pass / Fail column to it. */
  values: { label: string; cell: ReactNode | undefined; sort: string | number | null; passed?: boolean | null }[];
  /** What the Status filter works on: match verdict, scored status or invite status. */
  status: string;
  result?: 'Pass' | 'Fail' | null;
  by: string | null;
  on: string | null;
  onNote?: ReactNode;
  rescored?: number;
  completedOn?: string | null;
  expiresOn?: string | null;
  /** The deadline while the invite can still lapse. */
  openUntil?: string | null;
  /** The invite's latest events, for the Timeline column. */
  events?: { label: string; at: string; Icon: LucideIcon; tone: string }[];
  /** Its whole trail, for View History. */
  loadHistory?: () => Promise<TimelineHistoryRow[]>;
  open?: () => void;
}

const TABLE_TEXT: Record<TabKey, { name?: string; status: string; by: string; on: string; open: string }> = {
  scores: { status: 'Match', by: 'Scored By', on: 'Scored On', open: 'View Score' },
  talent_matches: { status: 'Scored Status', by: 'Matched By', on: 'Matched On', open: 'View Match' },
  assessments: { name: 'Assessment', status: 'Status', by: 'Invited By', on: 'Invited On', open: 'View Result' },
  interviews: { name: 'Interview', status: 'Status', by: 'Invited By', on: 'Invited On', open: 'View Result' },
};

/** Each module's own export permission. */
const EXPORT_PERMISSION: Record<TabKey, string> = {
  scores: 'scoring:export', talent_matches: 'ai_match:export', assessments: 'assessments:export', interviews: 'ai_interview:export',
};
const DESC_FIRST = ['on', 'completed', 'Score', 'Score out of 10', 'Rating', 'Tech %', 'Coding %'];

/* The columns hidden with Customize Columns, remembered per tab. */
const hiddenColumnsKey = (tab: TabKey) => `candidate-activity-hidden-columns:${tab}`;
const readHiddenColumns = (tab: TabKey): string[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(hiddenColumnsKey(tab)) || '[]');
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
};

/** The dates this API sends, as the modules' timeline builders read them. The
 *  deadline goes along only for an invite that can still lapse: without a start
 *  time they would print "Expired at" on one that was started or revoked. */
const CAN_EXPIRE = ['expired', 'sent', 'opened', 'pending', 'invited', 'scheduled', 'draft'];
const timelineSource = (inv: ResumeActivityAssessment | ResumeActivityInterview) => ({
  id: inv.id, status: inv.status, created_at: inv.invited_at, completed_at: inv.completed_at,
  expires_at: CAN_EXPIRE.includes(inv.status) ? inv.expires_at : null,
});

const NO_FILTERS = { job: '', status: '', result: '', jobVersion: '', resume: '', source: '', by: '', scoreMin: '', scoreMax: '', from: '', to: '' };
type Filters = typeof NO_FILTERS;
/** From / To (and the score's Min / Max) are one filter on the badge. */
const countFilters = (f: Filters) =>
  [f.job, f.status, f.result, f.jobVersion, f.resume, f.source, f.by, f.scoreMin || f.scoreMax, f.from || f.to].filter(Boolean).length;

const uniqueOptions = (pairs: [string | null | undefined, string][]) =>
  [...new Map(pairs.filter((p): p is [string, string] => !!p[0]))].map(([value, label]) => ({ value, label }));
const time = (date: string | null | undefined) => (date ? parseIST(date).getTime() : null);

/** One tab: toolbar (search, More Filters), the table (cards below lg) and its pages.
 *  Search, filters and sorting run on the rows already loaded — the API returns them all. */
function ActivityTable({ tab, candidateName, candidateEmail, viewResume, rows, page, pageSize, onPageChange, onPageSizeChange, scrollRef }: {
  tab: TabKey;
  /** Names the exported file. */
  candidateName: string;
  candidateEmail: string | null;
  /** Opens that resume version; undefined when it can't be (deleted). */
  viewResume: (version: number) => (() => void) | undefined;
  rows: ActivityRow[];
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const text = TABLE_TEXT[tab];
  const invites = tab === 'assessments' || tab === 'interviews';
  const [showFilters, setShowFilters] = useState(false);
  const toFirstPage = () => { if (page > 1) onPageChange(1); };
  const search = useListSearch<Filters>({ initialFilters: NO_FILTERS, debounceMs: 0, countFilters, onChange: toFirstPage });
  const { filters, draftFilters: draft } = search;
  const sort = useTableSort<string>({ initialKey: 'on', initialDir: 'desc', descFirst: DESC_FIRST });
  const [hidden, setHidden] = useState(() => readHiddenColumns(tab));
  const [showColumns, setShowColumns] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [historyFor, setHistoryFor] = useState<ActivityRow | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  const canExport = isTenantAdmin || hasPermissionCode(EXPORT_PERMISSION[tab]);

  const q = search.query.trim().toLowerCase();
  const matching = rows.filter((r) => {
    if (q && ![r.jobId, r.jobVersion && `Job v${r.jobVersion}`, r.role, r.name, r.resumeVersion && `Resume v${r.resumeVersion}`,
      r.source && inviteSourceLabel({ invite_source: r.source }), r.status, r.result, r.by].some((v) => v && String(v).toLowerCase().includes(q))) return false;
    if (filters.job && r.jobId !== filters.job) return false;
    if (filters.status && r.status !== filters.status) return false;
    if (filters.result && r.result !== filters.result) return false;
    if (filters.jobVersion && String(r.jobVersion) !== filters.jobVersion) return false;
    if (filters.resume && String(r.resumeVersion) !== filters.resume) return false;
    if (filters.source && r.source !== filters.source) return false;
    if (filters.by && r.by !== filters.by) return false;
    // The score as shown, to one decimal.
    const score = r.values[0].sort == null ? null : Number(Number(r.values[0].sort).toFixed(1));
    if (filters.scoreMin && (score === null || score < Number(filters.scoreMin))) return false;
    if (filters.scoreMax && (score === null || score > Number(filters.scoreMax))) return false;
    const day = toISODateIST(r.on);
    return !(filters.from && (!day || day < filters.from)) && !(filters.to && (!day || day > filters.to));
  });
  const valueLabels = rows[0].values.map((v) => v.label);
  const sorted = sortRows(matching, sort.sortKey, sort.sortDir, {
    job: (r) => r.jobId, role: (r) => r.role, jobVersion: (r) => r.jobVersion, name: (r) => r.name, resume: (r) => r.resumeVersion, source: (r) => r.source, by: (r) => r.by,
    on: (r) => time(r.on), completed: (r) => time(r.completedOn),
    ...Object.fromEntries(valueLabels.map((label, i) => [label, (r: ActivityRow) => r.values[i].sort])),
  });
  const current = Math.min(page, Math.max(1, Math.ceil(sorted.length / pageSize)));
  const visible = sorted.slice((current - 1) * pageSize, current * pageSize);

  // Only rows still listed count: a ticked row a filter hides is not exported.
  const selected = sorted.filter((r) => ticked.has(r.id));
  const tick = (ids: string[], on: boolean) => setTicked((prev) => {
    const next = new Set(prev);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });
  const visibleIds = visible.map((r) => r.id);
  const pageTicked = visible.length > 0 && visible.every((r) => ticked.has(r.id));

  const selects: { key: 'job' | 'status' | 'result' | 'jobVersion' | 'resume' | 'source' | 'by'; label: string; all: string; options: { value: string; label: string }[] }[] = [
    { key: 'job', label: 'Job', all: 'All Jobs', options: uniqueOptions(rows.map((r) => [r.jobId, r.role ? `${r.jobId} · ${r.role}` : r.jobId ?? ''])) },
    { key: 'status', label: text.status, all: tab === 'scores' ? 'All Matches' : 'All Statuses', options: uniqueOptions(rows.map((r) => [r.status, r.status])) },
    ...(invites ? [{ key: 'result' as const, label: 'Result', all: 'All Results', options: uniqueOptions([['Pass', 'Pass'], ['Fail', 'Fail']]) }] : []),
    { key: 'jobVersion', label: 'Job Version', all: 'All Versions', options: uniqueOptions(rows.map((r) => [r.jobVersion ? String(r.jobVersion) : null, `v${r.jobVersion}`])) },
    { key: 'resume', label: 'Resume Version', all: 'All Versions', options: uniqueOptions(rows.map((r) => [r.resumeVersion ? String(r.resumeVersion) : null, `v${r.resumeVersion}`])) },
    ...(invites ? [{ key: 'source' as const, label: 'Invite Source', all: 'All Sources', options: uniqueOptions([['resume', 'Via Resume'], ['email', 'Via Email']]) }] : []),
    { key: 'by', label: text.by, all: 'Anyone', options: uniqueOptions(rows.map((r) => [r.by, r.by ?? ''])) },
  ];
  /* Job and status sit beside the search from lg (in More Filters below it), on every tab. */
  const inlineSelects = selects.filter((f) => f.key === 'job' || f.key === 'status');
  /* The tab's one score column; assessments have two, so they filter by Result instead. */
  const scoreMaxValue = tab === 'interviews' ? 100 : 10;
  const scoreLabel = tab === 'talent_matches' ? 'Rating' : 'Score';
  const scoreError = draft.scoreMin && draft.scoreMax && Number(draft.scoreMin) > Number(draft.scoreMax) ? 'Min cannot be more than Max' : null;
  const showDay = (day: string) => day.split('-').reverse().join('-');
  const chips: FilterChip[] = [
    ...selects.filter((f) => filters[f.key]).map((f) => ({
      key: f.key, label: f.label, onRemove: () => search.setFilter(f.key, ''),
      value: f.options.find((o) => o.value === filters[f.key])?.label ?? filters[f.key],
    })),
    ...(filters.scoreMin || filters.scoreMax ? [{
      key: 'score', label: scoreLabel, onRemove: () => search.setFilters({ ...filters, scoreMin: '', scoreMax: '' }),
      value: filters.scoreMin && filters.scoreMax ? `${filters.scoreMin} to ${filters.scoreMax}` : filters.scoreMin ? `from ${filters.scoreMin}` : `up to ${filters.scoreMax}`,
    }] : []),
    ...(filters.from || filters.to ? [{
      key: 'date', label: text.on, onRemove: () => search.setFilters({ ...filters, from: '', to: '' }),
      value: filters.from && filters.to ? `${showDay(filters.from)} to ${showDay(filters.to)}` : filters.from ? `from ${showDay(filters.from)}` : `until ${showDay(filters.to)}`,
    }] : []),
  ];

  const resumeCell = (r: ActivityRow) => {
    if (!r.resumeVersion) {
      return r.source === 'email' && <span className="tf-body-muted" title="Invited by email address — no resume version is linked to this invite">—</span>;
    }
    const view = viewResume(r.resumeVersion);
    return <VersionEyeBadge label={`v${r.resumeVersion}`} labelTitle={`Resume version ${r.resumeVersion}`} onView={view} />;
  };
  const timelineCell = (r: ActivityRow) => (
    <div className="flex flex-col items-start gap-1 text-xs">
      {r.events?.map(({ label, at, Icon, tone }) => (
        <span key={label} className={`inline-flex items-center gap-2 whitespace-nowrap ${tone}`}>
          <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />{label}: {formatIST(at)}
        </span>
      ))}
      {r.openUntil && parseIST(r.openUntil) > new Date() && <span className="tf-meta">Expires {formatIST(r.openUntil)}</span>}
      {r.by && <span className="block max-w-[12rem] truncate tf-meta max-lg:hidden" title={r.by}>by {r.by}</span>}
      {r.loadHistory && <ViewHistoryButton onClick={() => setHistoryFor(r)} />}
    </div>
  );
  const allColumns: { key: string; label: string; cell: (r: ActivityRow) => ReactNode }[] = [
    { key: 'job', label: 'Job ID', cell: (r) => r.jobId && <JobIdBadge>{r.jobId}</JobIdBadge> },
    { key: 'role', label: 'Job Title', cell: (r) => r.role && <span className="block max-w-[14rem] truncate tf-row-name" title={r.role}>{r.role}</span> },
    { key: 'jobVersion', label: 'Job Version', cell: (r) => r.jobVersion && <JobVersionTag version={r.jobVersion} jobId={r.jobId} /> },
    ...(text.name ? [{ key: 'name', label: text.name, cell: (r: ActivityRow) => (
      <span className="flex flex-col items-start gap-1"><span className="block max-w-[12rem] truncate" title={r.name}>{r.name}</span>{r.nameTags}</span>
    ) }] : []),
    { key: 'resume', label: 'Resume Version', cell: resumeCell },
    ...(invites ? [{ key: 'source', label: 'Invite Source', cell: (r: ActivityRow) => <InviteSourceValue inv={{ invite_source: r.source }} iconClassName="w-3.5 h-3.5" /> }] : []),
    ...valueLabels.map((label, i) => ({ key: label, label, cell: (r: ActivityRow) => r.values[i].cell })),
    // An invite's dates are its Timeline, as on the modules' result tables, with "by" under it.
    ...(invites ? [{ key: 'on', label: 'Timeline', cell: timelineCell }] : [
      { key: 'by', label: text.by, cell: (r: ActivityRow) => r.by && <span className="block max-w-[10rem] truncate" title={r.by}>{r.by}</span> },
      { key: 'on', label: text.on, cell: (r: ActivityRow) => r.on && <>{formatIST(r.on)}{r.onNote && <span className="block tf-meta">{r.onNote}</span>}</> },
    ]),
  ];
  const columns = allColumns.filter((c) => c.key === 'job' || !hidden.includes(c.key));
  const shown = (key: string) => columns.some((c) => c.key === key);

  /* The file: every value of the row in its own column, whatever the table shows
     (the popup picks columns). */
  const exportColumns: { label: string; value: (r: ActivityRow) => string | number | null | undefined }[] = [
    { label: 'Job ID', value: (r) => r.jobId },
    { label: 'Job Title', value: (r) => r.role },
    { label: 'Job Version', value: (r) => r.jobVersion && `v${r.jobVersion}` },
    ...(text.name ? [{ label: text.name, value: (r: ActivityRow) => r.name }] : []),
    ...(tab === 'assessments' ? [{ label: 'Attempt', value: (r: ActivityRow) => r.attempt }] : []),
    { label: 'Resume Version', value: (r) => r.resumeVersion && `v${r.resumeVersion}` },
    ...(invites ? [{ label: 'Invite Source', value: (r: ActivityRow) => inviteSourceLabel({ invite_source: r.source }) }] : []),
    ...rows[0].values.flatMap((v, i) => [
      { label: v.label, value: (r: ActivityRow) => r.values[i].sort },
      ...(v.passed === undefined ? [] : [{ label: `${v.label.replace(' %', '')} Result`, value: (r: ActivityRow) => {
        const passed = r.values[i].passed;
        return passed == null ? null : passed ? 'Pass' : 'Fail';
      } }]),
    ]),
    { label: text.by, value: (r) => r.by },
    { label: text.on, value: (r) => r.on && formatIST(r.on) },
    ...(tab === 'scores' ? [{ label: 'Times Re-scored', value: (r: ActivityRow) => r.rescored }] : []),
    ...(invites ? [
      { label: 'Completed On', value: (r: ActivityRow) => r.completedOn && formatIST(r.completedOn) },
      { label: 'Expires On', value: (r: ActivityRow) => r.expiresOn && formatIST(r.expiresOn) },
    ] : []),
  ];
  const tabLabel = TABS.find((t) => t.key === tab)!.label;

  const openButton = (r: ActivityRow) => r.open && (
    <button
      type="button"
      onClick={r.open}
      className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:text-brand-blue-2 whitespace-nowrap"
    >
      {text.open} <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
    </button>
  );
  /* On a card the job, title, job version, name and "by" have their own places. */
  const cardFields = columns.filter((c) => !['job', 'role', 'jobVersion', 'name', 'by'].includes(c.key));
  const checkbox = (r: ActivityRow) => (
    <input
      type="checkbox"
      className="tf-checkbox accent-brand-blue"
      checked={ticked.has(r.id)}
      onChange={(e) => tick([r.id], e.target.checked)}
      aria-label={`Select ${[r.jobId, r.role || r.name].filter(Boolean).join(' ')}`}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        className="mb-0"
        beforeSearch={
          <SelectAllMenu
            selectedCount={selected.length}
            pageCount={visible.length}
            totalCount={sorted.length}
            noun={ITEM_LABEL[tab]}
            allSelected={selected.length > 0 && selected.length === sorted.length}
            pageSelected={pageTicked}
            onSelectPage={() => tick(visibleIds, true)}
            onDeselectPage={() => tick(visibleIds, false)}
            onSelectAll={() => tick(sorted.map((r) => r.id), true)}
            onClear={() => setTicked(new Set())}
          />
        }
        searchValue={search.query}
        onSearchChange={search.setQuery}
        searchPlaceholder={`Search by job ID, job title, ${text.name ? `${text.name.toLowerCase()}, ` : ''}status or person...`}
        searchClearable
        filterChips={chips}
        filtersOpen={showFilters}
        onFiltersOpenChange={(open) => {
          if (!open) search.discardDraft();
          setShowFilters(open);
        }}
        activeFilterCount={search.activeFilterCount}
        filtersApplied={search.filtersApplied}
        onClearFilters={search.reset}
        leadingActions={inlineSelects.map((f) => (
          <SearchableSelect
            key={f.key}
            className="w-40 max-lg:hidden"
            value={filters[f.key]}
            onChange={(v) => search.setFilter(f.key, v)}
            options={f.options}
            allLabel={f.all}
            placeholder={f.all}
            ariaLabel={`Filter by ${f.label}`}
          />
        ))}
        afterFiltersActions={
          <IconButton
            bare
            type="button"
            label="Customize Columns"
            aria-haspopup="dialog"
            onClick={() => setShowColumns(true)}
            className="h-9 w-9 !flex-none inline-flex items-center justify-center rounded-lg border border-brand-blue/10 bg-brand-blue/5 text-gray-700 hover:bg-brand-blue/10 hover:text-brand-blue transition-colors motion-reduce:transition-none"
          >
            <Columns3 className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        }
        filtersPopover={
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
              {selects.map((f) => (
                <div key={f.key} className={inlineSelects.includes(f) ? 'lg:hidden' : undefined}>
                  <p className="tf-label mb-1.5">{f.label}</p>
                  <SearchableSelect
                    value={draft[f.key]}
                    onChange={(v) => search.setDraftFilter(f.key, v)}
                    options={f.options}
                    allLabel={f.all}
                    placeholder={f.all}
                    ariaLabel={`Filter by ${f.label}`}
                  />
                </div>
              ))}
              {tab !== 'assessments' && (
                <div>
                  <p className="tf-label mb-1.5">{scoreLabel} (0 – {scoreMaxValue})</p>
                  <div className="flex gap-2">
                    {(['scoreMin', 'scoreMax'] as const).map((key) => (
                      <input
                        key={key}
                        type="number"
                        min={0}
                        max={scoreMaxValue}
                        step={tab === 'scores' ? 0.1 : 1}
                        value={draft[key]}
                        onChange={(e) => search.setDraftFilter(key, e.target.value)}
                        placeholder={key === 'scoreMin' ? 'Min' : 'Max'}
                        aria-label={`${key === 'scoreMin' ? 'Minimum' : 'Maximum'} ${scoreLabel.toLowerCase()}`}
                        className="tf-input min-w-0"
                      />
                    ))}
                  </div>
                  {scoreError && <p role="alert" className="mt-1 text-xs text-destructive">{scoreError}</p>}
                </div>
              )}
              <FilterRangeRow>
                <div>
                  <p className="tf-label mb-1.5">{text.on}: from</p>
                  <DateField value={draft.from} max={draft.to || undefined} onChange={(v) => search.setDraftFilter('from', v)} aria-label={`${text.on} from`} />
                </div>
                <div>
                  <p className="tf-label mb-1.5">To</p>
                  <DateField value={draft.to} min={draft.from || undefined} onChange={(v) => search.setDraftFilter('to', v)} aria-label={`${text.on} to`} />
                </div>
              </FilterRangeRow>
            </div>
            <FilterChipsPanelLine chips={chips} />
          </>
        }
        filtersPopoverFooter={
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
            <Button
              type="button" variant="secondary" size="sm"
              disabled={countFilters(draft) === 0}
              onClick={() => (Object.keys(NO_FILTERS) as (keyof Filters)[]).forEach((key) => search.setDraftFilter(key, ''))}
            >
              Clear all
            </Button>
            <Button type="button" size="sm" disabled={!!scoreError} onClick={() => { search.applyFilters(); setShowFilters(false); }}>Apply</Button>
          </div>
        }
      >
        {/* Right end of its line when the toolbar wraps (small laptops). */}
        <div className="max-lg:contents lg:flex lg:justify-end">
          <SortByControl
            value={sort.sortKey ?? 'on'}
            order={sort.sortDir}
            options={[
              ...allColumns.map((c) => ({ value: c.key, label: c.key === 'on' ? text.on : c.label })),
              ...(invites ? [{ value: 'completed', label: 'Completed On' }] : []),
            ]}
            onChange={(key) => sort.setSort?.(key, DESC_FIRST.includes(key) ? 'desc' : 'asc')}
            onToggleOrder={() => sort.setSort?.(sort.sortKey, sort.sortDir === 'asc' ? 'desc' : 'asc')}
          />
        </div>
      </ListToolbar>
      {/* Its own row, only while something is ticked, as on the other lists. */}
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Actions for ${selected.length} selected`}
                className="h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all motion-reduce:transition-none bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm"
              >
                Actions ({selected.length})
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-lg">
              <DropdownMenuItem
                className={`!rounded-none !px-4 !py-2.5 text-sm text-gray-700 ${canExport ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                aria-disabled={!canExport || undefined}
                title={canExport ? undefined : `You do not have permission to export ${tabLabel}`}
                onSelect={(e) => {
                  if (!canExport) { e.preventDefault(); return; }
                  setShowExport(true);
                }}
              >
                <FileDown className="w-4 h-4 text-menu-icon-download" aria-hidden="true" />
                Export
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={() => setTicked(new Set())}
            title="Clear the selection"
            className="h-9 px-3 rounded-lg font-medium transition-all motion-reduce:transition-none inline-flex items-center justify-center gap-2 text-sm whitespace-nowrap bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            Clear
          </button>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="py-8 text-center">
          <p className="tf-label">No matching {ITEM_LABEL[tab]}</p>
          <p className="tf-hint mt-0.5">Try a different search or clear the filters.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={search.reset}>Clear search and filters</Button>
        </div>
      ) : (
        <>
          <div className={DESKTOP_TABLE_ONLY}>
            <div className="tf-table-shell rounded-lg border border-gray-200 dark:border-slate-700">
              <table className="w-full">
                <thead className="border-b border-gray-200 dark:border-slate-700">
                  <tr>
                    <th className="tf-th-cell w-10 text-left tf-th">
                      <input
                        type="checkbox"
                        className="tf-checkbox accent-brand-blue"
                        checked={pageTicked}
                        onChange={(e) => tick(visibleIds, e.target.checked)}
                        aria-label="Select all on this page"
                      />
                    </th>
                    {columns.map((c) => (
                      <th key={c.key} className="tf-th-cell text-left tf-th" aria-sort={ariaSort(sort, c.key)}>
                        <SortableHeader label={c.label} column={c.key} sort={sort} />
                      </th>
                    ))}
                    <th className="tf-th-cell sticky right-0 text-left tf-th">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {visible.map((r) => (
                    <tr key={r.id} className="hover:bg-brand-blue/[0.03]">
                      <td className="tf-td">{checkbox(r)}</td>
                      {columns.map((c) => <td key={c.key} className="tf-td">{c.cell(r) || <NoValue />}</td>)}
                      <td className="sticky right-0 bg-white tf-td">{openButton(r) || <NoValue />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <MobileRecordList>
            {visible.map((r) => (
              <MobileRecordCard
                key={r.id}
                select={checkbox(r)}
                selected={ticked.has(r.id)}
                idBadge={r.jobId ? <JobIdBadge className={JOB_ID_BADGE_FIT} title={r.jobId}>{r.jobId}</JobIdBadge> : undefined}
                title={r.role || r.name || 'Untitled job'}
                badges={shown('jobVersion') && <JobVersionTag version={r.jobVersion} jobId={r.jobId} />}
                meta={[
                  ...(r.name && shown('name') ? [{ icon: <FileText />, label: <span className="inline-flex flex-wrap items-center gap-1.5">{r.name}{r.nameTags}</span> }] : []),
                  ...(r.by && shown(invites ? 'on' : 'by') ? [{ icon: <User />, label: `${text.by} ${r.by}` }] : []),
                ]}
                fields={cardFields.map((c) => ({ label: c.label, value: c.cell(r) || <NoValue /> }))}
                footer={openButton(r)}
              />
            ))}
          </MobileRecordList>
        </>
      )}

      {/* The lists' ListPagination (Show … per page · Showing … · Go to ·
          ‹ n / N ›); it hides itself while a tab fits on one 5-row page. */}
      <ListPagination
        currentPage={current}
        itemsPerPage={pageSize}
        totalItems={sorted.length}
        itemLabel={ITEM_LABEL[tab]}
        scrollContainerRef={scrollRef}
        onPageChange={onPageChange}
        onItemsPerPageChange={onPageSizeChange}
      />

      {historyFor?.loadHistory && (
        <TimelineHistoryDialog
          candidateName={candidateName}
          candidateEmail={candidateEmail}
          load={historyFor.loadHistory}
          onClose={() => setHistoryFor(null)}
          subject={tab === 'assessments' ? 'Assessment' : 'Interview'}
        />
      )}
      {showColumns && (
        <ColumnCustomizationModal
          columns={allColumns.map((c) => ({ id: c.key, label: c.label, enabled: !hidden.includes(c.key), locked: c.key === 'job' }))}
          onClose={() => setShowColumns(false)}
          onApply={(ids) => {
            const next = allColumns.map((c) => c.key).filter((key) => !ids.includes(key));
            setHidden(next);
            try { localStorage.setItem(hiddenColumnsKey(tab), JSON.stringify(next)); } catch { /* not remembered */ }
          }}
        />
      )}
      <ExportFormatModal
        open={showExport}
        onClose={() => setShowExport(false)}
        title={`Export ${tabLabel}`}
        recordCount={selected.length}
        selected
        columns={exportColumns.map((c) => c.label)}
        columnPrefsKey={`candidate-activity-export-columns:${tab}`}
        onExport={async (format, picked) => {
          const file = pickExportColumns(exportColumns.map((c) => c.label), selected.map((r) => exportColumns.map((c) => c.value(r))), picked);
          const name = `${candidateName}-${tabLabel}`.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-');
          await exportRows(format, file.headers, file.rows, name, { sheetName: tabLabel, title: `${candidateName} – ${tabLabel}` });
          toast.success(`${selected.length} ${selected.length === 1 ? 'record' : 'records'} exported`);
          setTicked(new Set());
        }}
      />
    </div>
  );
}

export default function CandidateActivityCard({
  resumeId,
  trail,
  onTotalChange,
  resumeVersions,
  onViewResume,
}: {
  resumeId: string;
  trail: TrailCrumb[];
  /** How many records the card lists (null until loaded) — for a tab title. */
  onTotalChange?: (total: number | null) => void;
  /** The candidate's resume versions, for the eye on a Resume Version. */
  resumeVersions?: { id: string; version?: number }[];
  onViewResume?: (resumeId: string, version: number) => void;
}) {
  const router = useRouter();
  /* Every View goes through here: the destination shows THIS page's trail
     (Resume Database › My Resumes › <candidate>) instead of its own module's,
     and its Back returns to this resume. See lib/utils/resumeActivityTrail. */
  const openFromResume = (url: string) => {
    /* The resume crumb points at this page as it is now — its tab and this
       card's tab / page are on the URL — so Back lands right here. */
    const here = `${window.location.pathname}${window.location.search}`;
    rememberResumeActivityTrail(trail.length > 0
      ? [...trail.slice(0, -1), { ...trail[trail.length - 1], href: here }]
      : trail);
    router.push(`${url}${resumeViewFromQuery}`);
  };
  const { isPlanLocked } = usePlanLock();
  const [data, setData] = useState<ResumeActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<TabKey | null>(null);
  /* Each tab keeps its own page; one page size for the card. */
  const [pageByTab, setPageByTab] = useState<Partial<Record<TabKey, number>>>({});
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  /* The card itself as ListPagination's scroll target: it does not scroll,
     so a page change leaves the reader where they are — at the card, the
     page's last section — instead of taking the window back to the top. */
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    // log_view=true: opening this card is the candidate-timeline view audited
    // as CANDIDATE_TIMELINE_VIEWED (other getActivity callers don't log).
    resumeService.getActivity(resumeId, true)
      .then(d => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [resumeId]);

  // Every tab is always shown: a module the user cannot read (permission) or
  // that the plan excludes is greyed out with a hover reason, never hidden.
  const tabs = useMemo(() => (data ? TABS : []), [data]);
  const allowedTabs = useMemo(
    () => (data ? TABS.filter(t => data[t.key].allowed) : []),
    [data]
  );
  const usable = allowedTabs.filter(t => !isPlanLocked(t.plan));

  useEffect(() => {
    if (!data || active) return;
    // The tab, page and page size this card was left on (see writeActivityUrl).
    const params = new URLSearchParams(window.location.search);
    const fromUrl = usable.find(t => t.key === params.get('activity'));
    if (fromUrl) {
      const size = Number(params.get('activity_size'));
      const page = Number(params.get('activity_page'));
      if (Number.isInteger(size) && size > 0 && size <= 100) setPageSize(size);
      if (Number.isInteger(page) && page > 1) setPageByTab({ [fromUrl.key]: page });
      setActive(fromUrl.key);
      return;
    }
    // Open the first tab that has rows, else the first usable one.
    const withRows = usable.find(t => data[t.key].items.length > 0);
    setActive((withRows || usable[0])?.key ?? null);
  }, [data, usable, active]);

  // No module readable: the tabs still show (greyed, with the permission
  // reason on hover) and the body says why there is nothing to list.
  const noModules = !loading && !failed && allowedTabs.length === 0;

  const total = data ? allowedTabs.reduce((n, t) => n + (isPlanLocked(t.plan) ? 0 : data[t.key].items.length), 0) : 0;
  const totalKnown = data && !loading ? total : null;
  useEffect(() => {
    onTotalChange?.(totalKnown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalKnown]);

  /* What the activity rows don't carry — an assessment's pass mark (70% when it
     sets none or can't be read) and the job role behind an assessment or an
     interview — read once per assessment / interview when its tab opens. */
  const [passMarks, setPassMarks] = useState<Record<string, number>>({});
  const [roles, setRoles] = useState<Record<string, string | undefined>>({});
  const requested = useRef(new Set<string>());
  const passMarkOf = (a: ResumeActivityAssessment) =>
    a.assessment_id && !a.assessment_deleted ? passMarks[a.assessment_id] : DEFAULT_PASS_MARK;
  useEffect(() => {
    if (!data || (active !== 'assessments' && active !== 'interviews')) return;
    const once = (id: string | null, read: (id: string) => Promise<unknown>) => {
      if (!id || requested.current.has(id)) return;
      requested.current.add(id);
      void read(id);
    };
    if (active === 'assessments') {
      data.assessments.items.filter((a) => !a.assessment_deleted).forEach((a) => once(a.assessment_id, (id) =>
        assessmentService.get(id)
          .then((d) => ({ mark: Number((d as { passing_threshold?: number }).passing_threshold ?? DEFAULT_PASS_MARK), role: d.jd_title }))
          .catch(() => ({ mark: DEFAULT_PASS_MARK, role: undefined }))
          .then(({ mark, role }) => {
            setPassMarks((prev) => ({ ...prev, [id]: mark }));
            setRoles((prev) => ({ ...prev, [id]: role }));
          })));
    } else {
      data.interviews.items.forEach((i) => once(i.config_id, (id) =>
        aiInterviewService.get(id)
          .then((d) => setRoles((prev) => ({ ...prev, [id]: d.jd_title || d.position })))
          .catch(() => undefined)));
    }
  }, [data, active]);

  /** The same job's title from a scoring / match row, for when it can't be read otherwise. */
  const roleByJob = (jobId: string | null) => (jobId && data
    ? [...data.scores.items, ...data.talent_matches.items].find((r) => r.jd_job_id === jobId)?.jd_title : null) ?? null;

  const toRow: { [K in TabKey]: (item: any) => ActivityRow } = {
    scores: (s: ResumeActivityScore) => ({
      id: s.id, jobId: s.jd_job_id, jobVersion: s.jd_version, role: s.jd_title || 'Untitled job', resumeVersion: s.resume_version,
      values: [
        { label: 'Score out of 10', sort: s.overall_rating_10 ?? s.overall_score / 10, cell: (
          <span className={`${SCORE_TEXT} ${verdictColour(s.match_status)}`} title="Overall rating out of 10">
            {formatOverallScoreValue(s.overall_rating_10, s.overall_score)}
          </span>
        ) },
        { label: 'Match', sort: s.match_status, cell: <span className={`${BADGE} ${matchBadgeClass(s.match_status)}`}>{s.match_status}</span> },
      ],
      status: s.match_status, by: s.scored_by_name, on: s.created_at,
      rescored: s.run_count - 1,
      onNote: s.run_count > 1 && <span title="Same resume version scored against this job more than once — the latest run is shown">Re-scored {s.run_count - 1}×</span>,
      open: () => openFromResume(`/recruitment/resume-scoring?jd_id=${s.jd_id}&score_id=${s.id}`),
    }),
    talent_matches: (m: ResumeActivityTalentMatch) => {
      const rating = m.final_score != null ? toMatchRating(m.final_score) : null;
      // "Scored Status" as AI Talent Match shows it: scored against this job in Resume Scoring.
      const status = m.scored ? 'Scored' : 'Not Scored';
      return {
        id: m.id, jobId: m.jd_job_id, jobVersion: m.jd_version, role: m.jd_title || 'Custom search', resumeVersion: m.resume_version,
        values: [
          { label: 'Rating', sort: rating, cell: rating != null ? (
            <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold ${matchRatingBadgeClass(rating)}`} title="AI Talent Match rating out of 10">{rating}</span>
          ) : undefined },
          { label: 'Scored Status', sort: status, cell: m.scored
            ? <span className={`${BADGE} bg-success-subtle text-success ring-success/20`}><CheckCircle className="w-3 h-3" /> Scored</span>
            : <span className={`${BADGE} bg-slate-100 text-gray-600 ring-gray-200`}><XCircle className="w-3 h-3" /> Not Scored</span> },
        ],
        status, by: m.run_by_name, on: m.created_at,
        open: m.jd_id ? () => openFromResume(`/recruitment/ai-talent-match?jdId=${m.jd_id}&view=results`) : undefined,
      };
    },
    assessments: (a: ResumeActivityAssessment) => {
      const cid = a.candidate_display_id ? `&cid=${encodeURIComponent(a.candidate_display_id)}` : '';
      const status = ASSESSMENT_STATUS_LABEL[a.status] ?? 'Pending';
      // Pass when every section scored so far passed — what the row's own Pass / Fail marks say.
      const sections = [sectionPassed(a.technical_score, passMarkOf(a)), sectionPassed(a.coding_score, passMarkOf(a))].filter((v) => v !== null);
      return {
        id: a.id, jobId: a.jd_job_id, jobVersion: a.jd_version,
        role: (a.assessment_id && roles[a.assessment_id]) || roleByJob(a.jd_job_id),
        name: a.assessment_title || 'Assessment',
        attempt: a.attempt_number ?? (a.reshare_count ?? 0) + 1,
        nameTags: <>
          {a.assessment_deleted && <span className="text-2xs text-destructive">(assessment deleted)</span>}
          <AttemptTag reshareCount={a.reshare_count} attemptNumber={a.attempt_number} />
        </>,
        resumeVersion: a.resume_version, source: a.linked_by,
        values: [
          { label: 'Tech %', sort: a.technical_score, passed: sectionPassed(a.technical_score, passMarkOf(a)), cell: sectionResult(a.technical_score, passMarkOf(a)) },
          { label: 'Coding %', sort: a.coding_score, passed: sectionPassed(a.coding_score, passMarkOf(a)), cell: sectionResult(a.coding_score, passMarkOf(a)) },
          { label: 'Status', sort: status, cell: <AssessmentStatusBadge status={a.status} /> },
        ],
        status, result: sections.length ? (sections.every(Boolean) ? 'Pass' : 'Fail') : null, by: a.invited_by_name, on: a.invited_at, completedOn: a.completed_at, expiresOn: a.expires_at, openUntil: timelineSource(a).expires_at,
        events: assessmentTimelineEvents(timelineSource(a), RESULTS_TIMELINE_LIMIT),
        // An earlier attempt's row id is "<invitation>:a<n>".
        loadHistory: a.assessment_id ? () => loadInvitationHistory(timelineSource(a), a.assessment_id!, a.id.split(':')[0]) : undefined,
        open: a.status === 'completed' && a.attempt_id && a.assessment_id
          ? () => openFromResume(`/recruitment/assessments/${a.assessment_id}/results/details?candidate_id=${a.attempt_id}${cid}`) : undefined,
      };
    },
    interviews: (i: ResumeActivityInterview) => {
      const score = displayInviteScore(i);
      const result = inviteResult(i, score);
      const status = inviteStatusLabel(i);
      return {
        id: i.id, jobId: i.jd_job_id, jobVersion: i.jd_version, role: roles[i.config_id] || roleByJob(i.jd_job_id),
        name: i.title || 'AI Interview', resumeVersion: i.resume_version, source: i.linked_by,
        values: [
          { label: 'Score', sort: score, cell: score != null ? (
            <span className={`${SCORE_TEXT} ${passColour(result ? result === 'Pass' : null)}`} title="Must-Have Skills score">{score}%</span>
          ) : undefined },
          { label: 'Result', sort: result, cell: result ? <PassFail passed={result === 'Pass'} /> : undefined },
          { label: 'Status', sort: status, cell: <AIInviteStatusBadge inv={i} /> },
        ],
        status, result, by: i.invited_by_name, on: i.invited_at, completedOn: i.completed_at, expiresOn: i.expires_at, openUntil: timelineSource(i).expires_at,
        events: interviewTimelineEvents(timelineSource(i), RESULTS_TIMELINE_LIMIT),
        loadHistory: () => loadInterviewHistory(timelineSource(i)),
        open: i.status === 'completed' || i.status === 'terminated'
          ? () => openFromResume(`/recruitment/ai-interviews/${i.config_id}/results/details?session_id=${i.id}`) : undefined,
      };
    },
  };

  const renderRows = () => {
    if (!data || !active) return null;
    const section = data[active];
    if (section.error) {
      return <p className="text-sm text-destructive py-6 text-center">Could not load this section. Please refresh to try again.</p>;
    }
    if (section.items.length === 0) {
      const empty: Record<TabKey, string> = {
        scores: 'This resume has not been scored against any job yet.',
        talent_matches: 'This candidate has not appeared in any AI Talent Match run yet.',
        assessments: 'This candidate has not been invited to any AI Assessment yet.',
        interviews: 'This candidate has not been invited to any AI Interview yet.',
      };
      return <p className="tf-body-muted py-6 text-center">{empty[active]}</p>;
    }
    const tab = active;
    return (
      <ActivityTable
        key={tab}
        tab={tab}
        viewResume={(version) => {
          const id = resumeVersions?.find((v) => v.version === version)?.id;
          return id && onViewResume ? () => onViewResume(id, version) : undefined;
        }}
        candidateName={trail[trail.length - 1]?.label || 'Candidate'}
        candidateEmail={data.candidate_email}
        rows={(section.items as unknown[]).map(toRow[tab])}
        page={pageByTab[tab] ?? 1}
        pageSize={pageSize}
        scrollRef={cardRef}
        onPageChange={(next) => {
          setPageByTab((prev) => ({ ...prev, [tab]: next }));
          writeActivityUrl(tab, next);
        }}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPageByTab({});
          writeActivityUrl(tab, 1, size);
        }}
      />
    );
  };

  return (
    <div ref={cardRef} className="tf-card-soft p-4 sm:p-6">
      {loading ? (
        /* Shape of the loaded card: the tab strip, the toolbar, then activity rows. */
        <div role="status" aria-label="Loading activity">
          <div className="flex items-center gap-3 border-b border-gray-100 mb-4 pb-2.5">
            {['w-24', 'w-32', 'w-28', 'w-28'].map((w, i) => (
              <Skeleton key={i} className={`h-5 ${w} shrink-0 motion-reduce:animate-none`} />
            ))}
          </div>
          <Skeleton className="mb-3 h-9 w-full rounded-lg motion-reduce:animate-none" />
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="py-3 px-3 rounded-lg ring-1 ring-gray-100 space-y-2">
                <Skeleton className="h-4 w-56 max-w-full motion-reduce:animate-none" />
                <Skeleton className="h-3 w-72 max-w-full motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        </div>
      ) : failed || !data ? (
        <p className="text-sm text-destructive py-6 text-center">Could not load candidate activity. Please refresh to try again.</p>
      ) : (
        <>
          {/* The tabs, with the host's control at the row's end (above them below md). */}
          <div className="flex flex-col-reverse gap-2 border-b border-gray-100 mb-4 md:flex-row md:items-center md:gap-3">
            {/* scrollbar-light: the slim 6px bar (the candidate scoring page's
                tab strip) instead of the app's 12px one under these tabs. */}
            <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden scrollbar-auto-hide scrollbar-light min-w-0 md:flex-1 -mx-1 px-1">
              {tabs.map(({ key, label, Icon, plan }) => {
                const planLocked = isPlanLocked(plan);
                const permissionLocked = !planLocked && !data[key].allowed;
                const locked = planLocked || permissionLocked;
                const selected = active === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={selected}
                    disabled={planLocked}
                    aria-disabled={permissionLocked || undefined}
                    title={planLocked ? PLAN_LOCKED_MESSAGE : permissionLocked ? `You do not have permission to view ${label}` : undefined}
                    onClick={() => {
                      if (locked) return;
                      setActive(key);
                      writeActivityUrl(key, pageByTab[key] ?? 1, pageSize);
                    }}
                    className={`tf-tab-line -mb-px ${
                      locked
                        ? 'tf-tab-line-disabled'
                        : selected
                          ? 'tf-tab-line-active'
                          : ''
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                    {label}
                    {!locked && (
                      <span className={`px-1.5 rounded-full text-2xs ${selected ? 'bg-brand-blue/10' : 'bg-slate-100 text-gray-500'}`}>
                        {data[key].items.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {data.version_count > 1 && (
              <span className="tf-meta text-right">Across all {data.version_count} resume versions</span>
            )}
          </div>
          {active ? renderRows() : noModules ? (
            <p className="tf-body-muted py-6 text-center">You do not have access to this candidate&apos;s activity.</p>
          ) : usable.length === 0 ? (
            <p className="tf-body-muted py-6 text-center">{PLAN_LOCKED_MESSAGE}</p>
          ) : null}
        </>
      )}
    </div>
  );
}
