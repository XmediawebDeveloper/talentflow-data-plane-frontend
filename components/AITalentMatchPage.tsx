'use client';

import { TalentMatchIcon } from '@/components/icons/nav-icons';
import Image from 'next/image';
import { StickyBulkBar } from '@/components/ui/sticky-bulk-bar';
import JobIdBadge, { JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, Sparkles, BarChart3, Search, SlidersHorizontal, Briefcase, ChevronDown, ChevronRight, Mail, Phone, MapPin, CheckCircle, Star, User, Users, FileText, Send, TrendingUp, Calendar, History, Eye, ArrowLeft, X, DollarSign, CheckCircle2, AlertCircle, PlayCircle, Paperclip, ClipboardList, XCircle, Loader2, Info, RefreshCw, PieChart, MoreVertical, Video, FileDown, CheckSquare, MinusSquare, Square, MinusCircle, ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { MobileRecordList, MobileRecordCard, MobileStatChip } from '@/components/ui/mobile-record-card';
import { exportData, type ExportColumn } from '@/lib/utils/exportUtils';
import ExportFormatModal from '@/components/ExportFormatModal';
import ColumnCustomizationModal from '@/components/ColumnCustomizationModal';
import JDVersionHistoryModal from '@/components/JDVersionHistoryModal';
import ApplyToJobModal from '@/components/ApplyToJobModal';
import { useScoringUnitsReturn, type ScoringUnitsRestore } from '@/lib/utils/scoringUnitsHandoff';
import { useScoringProgress } from '@/contexts/ScoringProgressContext';
import { trackScoringBatch } from '@/lib/utils/trackScoringBatch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SelectAllMenu, SortByControl, PhoneSortMenu } from '@/components/ui/select-all-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import CandidateScoringDetailPage from './CandidateScoringDetailPage';
import { toScoredResumeDetail } from '@/lib/utils/scoredResumeDetail';
import SearchableSelect from '@/components/ui/searchable-select';
import FilterSelect from '@/components/ui/filter-select';
import ScoredResumesTable, { renderInviteTargetItems, resolveInviteTargetState, resolveSelectionJobLock, type InviteTargetJob } from './ScoredResumesTable';
import JobInviteDialogHost, { type InviteDialogJob, type InviteDialogRequest } from '@/components/talent-match-invite/JobInviteDialogHost';
import type { InviteCandidate } from '@/components/talent-match-invite/inviteVersions';
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import { isInvitableAssessment } from '@/lib/hooks/useJobInviteTargets';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import {
  clearInviteHandoff,
  readInviteHandoff,
  RESUME_INVITE_PARAM,
  type InviteHandoff,
  type InviteHandoffKind,
} from '@/lib/utils/resumeScoringInviteHandoff';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import ResumeTextPreviewModal from './ResumeTextPreviewModal';
import { useState, useEffect, useRef, useMemo, Fragment } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AITalentMatchProgressPanel from './AITalentMatchProgressPanel';
import AITalentMatchPageJobsList from './AITalentMatchPageJobsList';
import { JobOpeningPrimaryItems } from '@/components/jobs/JobOpeningSummary';
import type { Job as SharedJob } from '@/lib/types/types';
import ResumeVersionsModal from './ResumeVersionsModal';
import NameAvatar from '@/components/ui/name-avatar';
import ListPagination from './ListPagination';
import { aiMatchService, MatchedCandidate, AIMatchSessionResponse, type AIMatchJobItem, type AIMatchStats, type AIMatchCandidateItem } from '@/lib/services/aiMatchService';
import AIMatchVersionHistoryTable, { AIMatchSessionVersion, buildAIMatchVersions } from './AIMatchVersionHistoryTable';
import { scoringService } from '@/lib/services/scoringService';
import { resumeService } from '@/lib/services/resumeService';
import { jdService, JDLineageVersion } from '@/lib/services/jdService';
import RecordPager from '@/components/RecordPager';
import { toast } from 'sonner';
import { RESUME_DELETED_BADGE_CLASS, RESUME_DELETED_BADGE_LABEL, RESUME_DELETED_ROW_MESSAGE } from '@/lib/permissions/resumeDelete';
import { showErrorToast } from '@/lib/utils/errorToast';
import { assessmentService } from '@/lib/services';
import type { Resume } from '@/lib/types/types';
import { splitPhoneNumbers } from '@/lib/utils/phoneUtils';
import SkillsList from '@/components/ui/SkillsList';
import { ArchivedResumesNote, ResumeArchivedBadge } from '@/components/ui/resume-archived-badge';
import { TeamMemberEmailBadge } from '@/components/ui/team-member-badge';
import { useAuth } from '@/lib/hooks/useAuth';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import AITalentMatchSkeleton from '@/components/AITalentMatchSkeleton';
import { startScoringNewOnly, useRescoreReview } from '@/components/scoring/RescoreReview';
import { useResumeActivityTrail } from '@/lib/utils/resumeActivityTrail';
import { formatISTDate, formatISTTime, toISODateIST } from '@/lib/utils/dateUtils';
import { Cell, Pie, PieChart as RechartsPieChart } from 'recharts';
import { InViewResponsiveContainer } from '@/components/charts/InViewResponsiveContainer';
/* The shared formatters, so a JD's industry and employment type read the same
   here as on the Resume Scoring rows this list is modelled on. */
import { getDisplayStatus, getStatusConfig } from '@/lib/utils/jobOpeningDisplay';
import { useQuota } from '@/contexts/QuotaContext';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { StatsCard, StatsCardGrid } from '@/components/ui/stats-card';
import { PageHeader } from '@/components/ui/page-header';
import ListToolbar from '@/components/ui/list-toolbar';
import ListCountBadge from '@/components/ui/list-count-badge';
import FilterChips, { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { Skeleton } from '@/components/ui/skeleton';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import ListViewToggle, { ListDisplayMode } from '@/components/ui/list-view-toggle';
import GridCardSelect, { gridCardSelectedClass } from '@/components/ui/grid-card-select';
import { useListSearch } from '@/lib/hooks/useListSearch';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { usePagedList } from '@/lib/hooks/usePagedList';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { mapJDToJob } from '@/lib/utils/jobOpeningDisplay';
import { MAX_ENTITY_VERSIONS } from '@/lib/utils/versionLimit';
import { FolderIconIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import VersionEyeBadge from '@/components/ui/version-eye-badge';
import { clickableProps, clickableRowProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { UnitsNotice } from '@/components/ui/units';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP, HELP_TEXT } from '@/lib/help/recruitmentGuides';
import InfoHint from '@/components/help/InfoHint';

/* Shared row for both candidate tables' ⋮ Actions menu (Preview Resume /
   Score Resume / Invite Assessment / Invite AI Interview). */
const actionsMenuItemClass = 'group !rounded-none !px-4 !py-2.5 text-sm text-gray-700';

/* Layout switches. The four stat cards are ON again (as on Job Openings),
   sitting above the list rather than as a separate 'cards' step; they
   share their counts and filter with the rating pills. The
   flat "All Resumes" view and the job row's inline "View Versions" panel
   are out of the UI (the History icon still opens every run). Hidden, not
   deleted: flip a flag to bring one back. */
const SHOW_STAT_CARDS = true;
const SHOW_ALL_RESUMES_VIEW = false;
const SHOW_VERSIONS_PANEL = false;

/* Toolbar size (h-9) — the search box / More Filters height, so every
   control in a toolbar row is the same 36px box. */
const TOOLBAR_BUTTON_CLASS =
  'h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue';

type RatingBand = 'exact' | 'partial' | 'no_match';

/* View by Candidates: what the table is sorted by — the Sort By menu and the
   clickable column headers drive the same value. */
type CandidateSortKey = 'score' | 'name' | 'jobs' | 'scored' | 'titles' | 'date';
const CANDIDATE_SORT_KEYS: CandidateSortKey[] = ['score', 'name', 'jobs', 'scored', 'titles', 'date'];

/* View by Job's inline candidate table: the sortable columns. */
type JobCandSortKey = 'rating' | 'candidate' | 'experience' | 'scored';
type JobCandSort = { key: JobCandSortKey; dir: 'asc' | 'desc' };
/** First click on a column: names A→Z, everything else highest / scored first. */
const JOB_CAND_SORT_FIRST_DIR: Record<JobCandSortKey, 'asc' | 'desc'> = {
  rating: 'desc', candidate: 'asc', experience: 'desc', scored: 'desc',
};
const DEFAULT_JOB_CAND_SORT: JobCandSort = { key: 'rating', dir: 'desc' };

/* View by Candidates: a candidate's inner matched-jobs table — sortable columns. */
type CandJobSortKey = 'rating' | 'jdId' | 'title' | 'jobVersion' | 'scored' | 'date' | 'resumeVersion';
type CandJobSort = { key: CandJobSortKey; dir: 'asc' | 'desc' };
/** First click: text A→Z, everything else highest / scored / newest first. */
const CAND_JOB_SORT_FIRST_DIR: Record<CandJobSortKey, 'asc' | 'desc'> = {
  rating: 'desc', jdId: 'asc', title: 'asc', jobVersion: 'desc', scored: 'desc', date: 'desc', resumeVersion: 'desc',
};
const DEFAULT_CAND_JOB_SORT: CandJobSort = { key: 'date', dir: 'desc' };
/** "5.5 years" → 5.5; no number → null (sorts last either way). */
const experienceYears = (value: unknown): number | null => {
  const m = String(value ?? '').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};
/** An experience range whose min is above its max — Apply stays off and this shows under the inputs. */
const EXPERIENCE_RANGE_ERROR = 'Min experience cannot be more than max experience.';
const experienceRangeError = (min: number | '', max: number | ''): string | null =>
  min !== '' && max !== '' && min > max ? EXPERIENCE_RANGE_ERROR : null;
/** A candidate's years as the filters read them (the results filter's rule): no number counts as 0. */
const experienceForFilter = (value: unknown): number => parseFloat(String(value ?? '')) || 0;
/** View by Job candidate filters (Mobile / Location / Experience), the same
    rules the server's `build_job_where` candidate EXISTS uses — so the rows a
    job's panel shows, and the rows its Actions run on, are those candidates. */
const matchesJobCandidateFilters = (
  c: { phone?: string; location?: string; experience?: unknown },
  f: { phone: string; location: string; expMin: number | ''; expMax: number | '' },
): boolean => {
  const phone = f.phone.trim();
  if (phone) {
    const p = (c.phone || '').trim();
    if (!p) return false;
    const digits = phone.replace(/\D/g, '');
    if (digits && !p.toLowerCase().includes(phone.toLowerCase()) && !p.replace(/\D/g, '').includes(digits)) return false;
  }
  const location = f.location.trim().toLowerCase();
  if (location && !(c.location || '').toLowerCase().includes(location)) return false;
  let { expMin, expMax } = f;
  if (expMin !== '' && expMax !== '' && expMin > expMax) [expMin, expMax] = [expMax, expMin];
  const years = experienceForFilter(c.experience);
  if (expMin !== '' && years < expMin) return false;
  if (expMax !== '' && years > expMax) return false;
  return true;
};

/* The in-page scorecard's URL params, and its Prev / Next list's storage key. */
const SCORECARD_JD_PARAM = 'scorecard_jd';
const SCORECARD_SCORE_PARAM = 'score_id';
const SCORECARD_NAV_KEY = 'aiTalentMatchScorecardNav';
/** One score: the JD (version) it is against, and its id. */
type ScoreRef = { jdId: string; scoreId: string };

/* Every Actions-column button in this module — expand, View, Attachments
   and the ⋮ menu — Resume Scoring's row button: same box, same 16px icon. */
const ROW_ACTION_BUTTON_CLASS =
  'inline-flex items-center justify-center p-2.5 rounded-lg border transition-all bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed';
const ROW_ACTION_BUTTON_ACTIVE_CLASS =
  'inline-flex items-center justify-center p-2.5 rounded-lg border transition-all bg-brand-blue/10 border-brand-blue/30 text-brand-blue';

/* View by Job's Sort by — Resume Scoring's list (Last Scored / Job Title /
   JD ID / Candidates / Exact / Partial / No Match), in this page's terms. */
type JobSortKey = 'date' | 'title' | 'jdId' | 'matches' | 'exact' | 'partial' | 'no_match';
const JOB_SORT_OPTIONS: { value: JobSortKey; label: string }[] = [
  { value: 'date', label: 'Last Matched' },
  { value: 'title', label: 'Job Title' },
  { value: 'jdId', label: 'JD ID' },
  { value: 'matches', label: 'Candidates' },
  { value: 'exact', label: 'Rating 10' },
  { value: 'partial', label: 'Rating 9 – 7' },
  { value: 'no_match', label: 'Rating Below 7' },
];
const isJobSortKey = (v: unknown): v is JobSortKey => JOB_SORT_OPTIONS.some(o => o.value === v);
/** The two orders of a job-list sort, worded for the field (the phone Sort menu). */
const jobSortOrderLabels = (field: JobSortKey): { desc: string; asc: string } =>
  field === 'date'
    ? { desc: 'Newest first', asc: 'Oldest first' }
    : field === 'title' || field === 'jdId'
      ? { desc: 'Z → A', asc: 'A → Z' }
      : { desc: 'Highest first', asc: 'Lowest first' };
/* View by Candidates' Sort by — one list for the inline control and the phone Sort menu. */
const CANDIDATE_SORT_OPTIONS: { value: CandidateSortKey; label: string }[] = [
  { value: 'jobs', label: 'Matched Jobs' },
  { value: 'score', label: 'Best Match' },
  { value: 'name', label: 'Candidate Name' },
  { value: 'scored', label: 'Scored' },
  { value: 'titles', label: 'Job Titles' },
  { value: 'date', label: 'Last Matched' },
];
const candidateSortOrderLabels = (field: CandidateSortKey): { desc: string; asc: string } =>
  field === 'date'
    ? { desc: 'Newest first', asc: 'Oldest first' }
    : field === 'name' || field === 'titles'
      ? { desc: 'Z → A', asc: 'A → Z' }
      : { desc: 'Highest first', asc: 'Lowest first' };

/* Same labels as Resume Scoring's filters: 'full_time' → "Full Time",
   and work mode mapped so "onsite" reads "On-site". */
const titleCaseValue = (v: string | undefined): string =>
  !v ? '-' : v.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
const WORK_MODE_LABELS: Record<string, string> = { onsite: 'On-site', on_site: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };
const formatWorkMode = (mode: string | undefined): string =>
  !mode ? '-' : WORK_MODE_LABELS[mode.toLowerCase()] ?? titleCaseValue(mode);

/* Active-filter tag dates: 'YYYY-MM-DD' read as a local day → "01 Nov 2026". */
const formatChipDate = (v: string): string => {
  const d = new Date(`${v}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** One matched candidate an invite / a "Create …" acts on. */
interface MatchInviteRow {
  /** `${sessionId}::${candidateId}` — unique across jobs. */
  key: string;
  historyId: string;
  jobId: string;
  name: string;
  email?: string;
  phone?: string;
  title?: string;
  resumeId?: string;
  /** An archived resume can't be invited to anything until it's unarchived. */
  isArchived?: boolean;
  /** An existing team member's resume can't be invited to anything — same
   *  lockout Resume Database enforces. */
  isTenantUserEmail?: boolean;
}

/* Neutral-gray table skeleton whose columns mirror a specific matched-candidate
   table. `cols` is one width class (e.g. 'w-24') per column, in table order. */
function MatchTableSkeleton({ cols, rows = 6 }: { cols: string[]; rows?: number }) {
  const gridStyle = { gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` };
  return (
    <div className="tf-panel overflow-hidden">
      <div className="overflow-x-auto">
        <div
          className="grid gap-4 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 px-4 py-3"
          style={gridStyle}
        >
          {cols.map((w, i) => (
            <Skeleton key={i} className={`h-3 ${w}`} />
          ))}
        </div>
        <div className="divide-y divide-gray-100 dark:divide-slate-800">
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="grid items-center gap-4 px-4 py-4" style={gridStyle}>
              {cols.map((_w, c) => (
                <Skeleton key={c} className="h-4" style={{ width: `${55 + ((r + c) * 7) % 40}%` }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface Job {
  id: string;
  title: string;
  department?: string;
  location: string;
  status: string;
  applicants: number;
  employmentType?: string;
  experience?: string;
  jobId?: string;
  currentVersion?: number;
  /** Republish counter — ONLY for the "Published" vs "Republished" label;
   *  `currentVersion` above is the job version (v1, v2, ...). */
  publishCount?: number;
  /* Carried so the job rows can show what the Resume Scoring job rows show.
     All four already exist on the JD record; they were simply never mapped. */
  industryType?: string;
  remoteType?: string;
  postedBy?: string;
  postedDate?: string;
  /** Drives the AI / Manual badge next to Status in the version history table. */
  creationMethod?: string;
  /** JD salary, for the Matched Jobs rows' details line. */
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string;
  compensationType?: string;
}

// Extended interface for UI display (adds versions for modal)
interface MatchedCandidateWithVersions extends MatchedCandidate {
  versions?: Array<{
    id: string;
    name: string;
    uploadDate: string;
    size: string;
  }>;
}

interface MatchHistory {
  id: string;
  jobId: string;
  jobTitle: string;
  matchedAt: Date;
  totalMatches: number;
  matchedCandidates: MatchedCandidateWithVersions[];
  /** Who ran the match — the sessions API's `run_by_name` (resolved from
   *  `ai_talent_match_sessions.run_by`). Absent only when that user row is
   *  gone, and the row then reads "System". */
  matchedByName?: string;
}

/** Local calendar day as YYYY-MM-DD, for comparing against <input type="date">. */
function toLocalDateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** First number in a free-text experience value; null when there is none. */
function parseExperienceYears(value?: string): number | null {
  if (!value) return null;
  const match = String(value).match(/\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : null;
}

/**
 * AI Talent Match scores come back as a 0-100 percentage, but every place
 * this module shows a candidate's quality — "Top Match Rating", the score
 * badges, the Match History buckets — presents it as a 1-10 rating instead.
 * Every one of those spots converts through this single rounding rule, so
 * "80%" and a rating of "8" always mean the same candidate.
 * The rating is always rounded DOWN (85% -> 8, never 9) — the same rule as the
 * backend's stored rating (`rank`) and its listing SQL (RATING_SQL).
 */
function toMatchRating(score: number): number {
  return Math.max(0, Math.min(10, Math.floor((score ?? 0) / 10)));
}

/** A native <select> popup grows to fit its widest <option>, so a full-address
 *  location ("1234 Elm Street, Apt. 56, Springfield, IL, 62704") or a long job
 *  title blows the open dropdown past the screen edge on mobile. Clamp only the
 *  DISPLAYED label — the option's `value` stays the full string, so filtering,
 *  the selected-value display, and the `title` tooltip are all unaffected. */
function clampOptionLabel(text: string, max = 32): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Exact Match = a perfect 10, Partial Match = 7-9, anything under 7 is No Match. */
/* Results page Customize Columns — the table's optional columns. Matched
   Rating and Candidate Name always show, so they aren't offered. */
const RESULTS_COLUMNS: { id: string; label: string }[] = [
  { id: 'cid', label: 'Candidate ID' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'location', label: 'Location' },
  { id: 'jobTitle', label: 'Job Title' },
  { id: 'jobVersion', label: 'Job Version' },
  { id: 'skills', label: 'Skills' },
  { id: 'experience', label: 'Experience' },
  { id: 'uploadedBy', label: 'Uploaded By' },
  { id: 'uploadDate', label: 'Uploaded Date' },
  { id: 'resumeVersion', label: 'Resume Version' },
  { id: 'attachments', label: 'Attachments' },
  { id: 'scoredStatus', label: 'Scored Status' },
];
const RESULTS_COLUMNS_STORAGE_KEY = 'aiTalentMatch.results.hiddenColumns';
/* Shown as a line under the candidate's name instead of columns of their own
   (the table was wider than a laptop); Customize Columns still toggles them. */
const RESULTS_UNDER_NAME_COLUMNS = ['email', 'phone'];

/* View by Candidates / All Resumes filters, unfiltered — also what the More
   Filters popup's Clear all puts back. */
const CANDIDATE_FILTERS_INITIAL = {
  location: 'all',
  job: 'all',
  minScore: 0,
  multiJob: false,
  phone: '',
  expMin: '' as number | '',
  expMax: '' as number | '',
  dateFrom: '',
  dateTo: '',
  // Server-side (GET /ai-match/candidates): resume-level columns of the best match.
  scored: '' as '' | 'scored' | 'not_scored',
  cid: '',
  jobCode: '',
  skills: '',
  uploadedBy: '',
  uploadedFrom: '',
  uploadedTo: '',
  resumeVersion: '',
  versionCountMin: '' as number | '',
  versionCountMax: '' as number | '',
};

/* Results page More Filters panel — the same field metrics as Resume
   Scoring's panel (ScoredResumesTable), so the two read as one design. */
const RESULTS_FILTER_LABEL_CLASS = 'block text-sm text-gray-700 dark:text-slate-300 mb-1 truncate';
const RESULTS_FILTER_CONTROL_CLASS =
  'w-full px-3 py-2 text-sm text-gray-900 dark:text-slate-100 border border-gray-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-blue/40 bg-white dark:bg-slate-900';
/* FilterSelect trigger sized like a full-width px-3 py-2 field. */
const FIELD_SELECT_CLASS = 'w-full sm:w-full px-3 sm:pl-3 sm:pr-3 py-2 sm:py-2 rounded-lg sm:rounded-lg';
const RESULTS_FILTER_SELECT_CLASS = `${FIELD_SELECT_CLASS} rounded-md sm:rounded-md border-gray-300 dark:text-slate-100`;

function matchBandForRating(rating: number): 'exact' | 'partial' | 'no_match' {
  if (rating >= 10) return 'exact';
  if (rating >= 7) return 'partial';
  return 'no_match';
}

/**
 * Match History modal's own filter row (Search / Matched By / Version /
 * Rating Range / Date Range). Draft edits live separately from the applied
 * values so typing/picking doesn't narrow the table until Apply — Reset
 * clears both back to this. "Matched By" is 'all' or one of the names the
 * loaded runs were actually run by (the sessions API's `run_by_name`), with
 * 'System' standing for a run whose user can no longer be resolved.
 */
interface MatchHistoryModalFilters {
  search: string;
  matchedBy: string;
  version: 'all' | number;
  rating: 'all' | 'exact' | 'partial' | 'no_match';
  dateFrom: string;
  dateTo: string;
}
const EMPTY_HISTORY_MODAL_FILTERS: MatchHistoryModalFilters = {
  search: '',
  matchedBy: 'all',
  version: 'all',
  rating: 'all',
  dateFrom: '',
  dateTo: '',
};

/** One candidate, plus every job they were matched against. */
interface CandidateMatchRow {
  key: string;
  name: string;
  title?: string;
  email?: string;
  candidateCid?: string;
  phone?: string;
  location?: string;
  experience?: string;
  resumeId?: string;
  bestScore: number;
  /** The match record behind `bestScore` — carries rank, skills, upload and
   *  attachment details so this roll-up can show the same columns as the
   *  per-job match table. */
  best: MatchedCandidateWithVersions;
  jobs: Array<{ historyId: string; jobId: string; jobTitle: string; score: number; matchedAt: Date; matchedByName?: string; resumeVersion?: number; resumeId?: string; candidateId?: string; resumeDeleted?: boolean }>;
}

/** A session this visit has seen: a matched-jobs row, or a candidate's job entry. */
type KnownSession = AIMatchSessionResponse & { job_title?: string; fromJobPage?: boolean };

/** A session (job row) as the history item every handler here works with. */
function toHistoryItem(
  s: Pick<KnownSession, 'id' | 'jd_id' | 'job_title' | 'jd_title' | 'search_query' | 'created_at' | 'total_matches' | 'run_by_name'>,
): MatchHistory {
  return {
    id: s.id,
    jobId: s.jd_id || '',
    jobTitle: s.job_title || s.jd_title || s.search_query || 'Unknown Job',
    matchedAt: new Date(s.created_at),
    totalMatches: s.total_matches || 0,
    matchedCandidates: [],
    matchedByName: s.run_by_name || undefined,
  };
}

/** A JD record (GET /jd shape, attached to each matched-jobs row) as this page's Job —
 *  the same mapping the route uses for its own JD list. */
function jdRecordToJob(jd: Record<string, any>): Job {
  const mapped = mapJDToJob(jd as any);
  return {
    id: mapped.id,
    title: mapped.title,
    department: mapped.department,
    location: mapped.location || '',
    status: mapped.status,
    applicants: mapped.applicants ?? 0,
    employmentType: mapped.employmentType,
    experience: mapped.experience,
    jobId: mapped.job_id,
    currentVersion: mapped.versionNumber ?? mapped.currentVersion,
    publishCount: mapped.currentVersion,
    industryType: mapped.industry_type,
    remoteType: mapped.workMode,
    postedBy: mapped.postedBy,
    postedDate: mapped.postedDate,
    creationMethod: mapped.creation_method,
    salaryMin: mapped.salary_min,
    salaryMax: mapped.salary_max,
    salaryCurrency: mapped.salary_currency,
    compensationType: mapped.compensation_type,
  };
}

/** A server roll-up row (GET /ai-match/candidates) as the table's row. */
function toCandidateRow(item: AIMatchCandidateItem): CandidateMatchRow {
  const best = aiMatchService.toMatchedCandidate(item.best || ({} as any)) as MatchedCandidateWithVersions;
  return {
    key: item.key,
    name: item.name || best.name,
    title: item.title || best.title,
    email: item.email || best.email,
    candidateCid: item.candidate_cid || best.candidateCid,
    phone: item.phone || best.phone,
    location: item.location || best.location,
    experience: best.experience,
    resumeId: item.resume_id || best.resumeId,
    bestScore: item.best_score,
    best,
    jobs: item.jobs.map(j => ({
      historyId: j.history_id,
      jobId: j.jd_id || '',
      jobTitle: j.job_title,
      score: j.score,
      matchedAt: new Date(j.matched_at || 0),
      matchedByName: j.matched_by_name || undefined,
      resumeVersion: j.resume_version ?? undefined,
      resumeId: j.resume_id || undefined,
      candidateId: j.candidate_id,
      // The account owner deleted this resume: no rating, placeholder badge only.
      resumeDeleted: !!j.resume_deleted,
    })),
  };
}

interface AITalentMatchPageProps {
  jobs: Job[];
  matchHistory?: MatchHistory[];
  /** Total AI match runs per job, keyed by the human JD-xxx code (not the row
   *  id — a republish forks the JD into a new row, so runs across versions
   *  share a JD code but not an id). Drives whether "View Version History"
   *  shows at all. */
  matchSessionCounts?: Record<string, number>;
  /** Tenant-wide "Top Match Rating" band counts, precomputed server-side in
   *  the same session-list call so these two stat cards render immediately
   *  instead of waiting on every session's full candidate detail. `null`
   *  while that initial call is still in flight. */
  ratingBandCounts?: { exact: number; partial: number } | null;
  /** Tenant-wide distinct-candidate count across every job's latest match
   *  session, precomputed server-side in the same session-list call so
   *  "Match by Candidate" renders immediately instead of waiting on
   *  `buildCandidateRows`'s per-job fetch-and-dedupe. `null` while that
   *  initial call is still in flight. */
  totalMatchedCandidatesCount?: number | null;
  /** Every session from the same initial /ai-match/sessions call `matchHistory`
   *  is already built from — kept raw (not collapsed to one-per-job) so "View
   *  Versions" can paint instantly from data already in memory instead of
   *  re-fetching per version. See `getOptimisticAIMatchVersions`. */
  allMatchSessions?: AIMatchSessionResponse[];
  /** False until the route's lazy JD list (Run AI Match picker) has loaded. */
  jobsLoaded?: boolean;
  /** Ask the route to load that JD list — only the Run / deep-link paths need it. */
  onRequestJobs?: () => void;
  onSaveMatch?: (data: MatchHistory) => void;
  /** Background reconciliation after a match completes — see the route's own
   *  fetchData({ silent: true }) for why this exists alongside onSaveMatch. */
  onMatchComplete?: () => void;
  onSubmitToScoring?: (jobId: string, candidateIds: string[]) => void;
  onBack?: () => void;
}

export default function AITalentMatchPage({
  jobs: jobsProp,
  jobsLoaded = true,
  onRequestJobs,
  onSaveMatch,
  onMatchComplete,
  onSubmitToScoring,
  onBack
}: AITalentMatchPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  /* Results opened from a resume's Candidate Activity card keep that resume's
     trail (Resume Database › My Resumes › <candidate>); see resumeActivityTrail. */
  const resumeTrail = useResumeActivityTrail(searchParams);
  const { hasPermission, hasPermissionCode, isTenantAdmin, user } = useAuth();
  const { quotaData } = useQuota();

  // ✅ RBAC: Check if user can run AI match operations (bypass for tenant admin)
  const canRunAiMatch = isTenantAdmin || (user?.permissions?.canRunAiMatch ?? false);
  // ai_match:export uses the raw granular code, not the legacy can_export
  // column — that column is a shared bucket written by many unrelated
  // "Export" checkboxes (JD, Resumes, Internal DB, Assessments, Scoring,
  // Teams...), so it stays true from any one of them even after this
  // category's own Export checkbox is turned off (same bug shape fixed for
  // can_view_ai_match elsewhere in this app).
  const canExport = isTenantAdmin || hasPermissionCode('ai_match:export');
  // Scoring from AI Talent Match needs Resume Scoring → Score Resume AND this
  // module's own "Score Resume" checkbox (ai_match:score).
  const canRunScoring =
    isTenantAdmin || ((user?.permissions?.canRunScoring ?? false) && hasPermissionCode('ai_match:score'));
  // Invites started from AI Talent Match need this module's entry point
  // ("Invite to Assessment" / "Invite to AI Interview" under AI Talent Match)
  // AND the target module's own Invite (what the server checks on send).
  // Creating an assessment / interview inside the popup keeps its own checks.
  const canInviteAssessmentFromMatch =
    isTenantAdmin || (hasPermissionCode('ai_match:invite_assessment') && hasPermissionCode('assessments:invite'));
  const canInviteAIInterviewFromMatch =
    isTenantAdmin || (hasPermissionCode('ai_match:invite_ai_interview') && hasPermission('canInviteAIInterviews'));
  const ASSESSMENT_INVITE_DENIED =
    "You do not have permission to invite to an assessment from AI Talent Match (needs 'Invite to Assessment' under AI Talent Match and 'Invite Candidates' under Assessment)";
  const AI_INTERVIEW_INVITE_DENIED =
    "You do not have permission to invite to an AI interview from AI Talent Match (needs 'Invite to AI Interview' under AI Talent Match and 'Invite Candidates' under AI Interview)";
  const ARCHIVED_ACTION_MESSAGE = 'This resume is archived — unarchive it first to use this action';
  const TEAM_MEMBER_ACTION_MESSAGE = 'This email belongs to an existing team member. It cannot be used for any action.';


  /* 'details' used to be its own viewMode (the "Match Details" page) — it and
     'results' were the same page in every way that matters, just reached
     through a different breadcrumb hop, so it's gone now. `view=details` in
     the URL still works (see the searchParams effect below) — it's just an
     alias onto 'results'. */
  const [viewMode, setViewMode] = useState<'history' | 'new' | 'results' | 'matching'>('history');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<MatchHistory | null>(null);
  const [selectedJob, setSelectedJob] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  // Results page rating filter — the same bands as the Match History popup
  // (10 / 9 – 7 / Below 7), via `matchBandForRating`.
  const [filterRatingBand, setFilterRatingBand] = useState<'all' | 'exact' | 'partial' | 'no_match'>('all');
  // Results page: Scored / Not Scored, against `scoredResumeIds`.
  const [filterScored, setFilterScored] = useState<'all' | 'scored' | 'not_scored'>('all');
  const [showResultsFilters, setShowResultsFilters] = useState(false);
  // Results page List / Grid, same switch Resume Scoring uses.
  const [resultsDisplayMode, setResultsDisplayMode] = useState<ListDisplayMode>('list');
  // Results page Customize Columns — hidden column ids, kept per browser.
  const [showResultsColumnModal, setShowResultsColumnModal] = useState(false);
  // Results page "View Job Detail" — the JD viewer popup.
  const [showResultsJobDetail, setShowResultsJobDetail] = useState(false);
  const [hiddenResultColumns, setHiddenResultColumns] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = JSON.parse(localStorage.getItem(RESULTS_COLUMNS_STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const isResultColumnVisible = (id: string) => !hiddenResultColumns.includes(id);
  const visibleResultColumnCount = RESULTS_COLUMNS.filter(col => !hiddenResultColumns.includes(col.id) && !RESULTS_UNDER_NAME_COLUMNS.includes(col.id)).length + 2;
  const applyResultColumns = (enabledIds: string[]) => {
    const hidden = RESULTS_COLUMNS.map(col => col.id).filter(id => !enabledIds.includes(id));
    setHiddenResultColumns(hidden);
    try { localStorage.setItem(RESULTS_COLUMNS_STORAGE_KEY, JSON.stringify(hidden)); } catch { /* ignore */ }
  };
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);

  const [filterExperienceMin, setFilterExperienceMin] = useState<number | ''>('');
  const [filterExperienceMax, setFilterExperienceMax] = useState<number | ''>('');
  const [sortBy, setSortBy] = useState<'rank' | 'name' | 'score' | 'experience'>('rank'); // Sort by highest rating first (DevRMS style)
  const [filterCandidateId, setFilterCandidateId] = useState('');
  const [filterUploadedBy, setFilterUploadedBy] = useState('all');
  const [filterResumeVersion, setFilterResumeVersion] = useState('all');
  const [filterUploadDateFrom, setFilterUploadDateFrom] = useState('');
  const [filterUploadDateTo, setFilterUploadDateTo] = useState('');
  /* The results page's More Filters popup edits a copy, taken when it opens:
     Apply writes it back, closing without Apply drops it. */
  const resultsFilterValues = {
    filterRatingBand, filterScored, filterExperienceMin, filterExperienceMax, sortBy,
    filterCandidateId, filterUploadedBy, filterResumeVersion, filterUploadDateFrom, filterUploadDateTo,
  };
  const [resultsFilterDraftState, setResultsFilterDraft] = useState<typeof resultsFilterValues | null>(null);
  const resultsFilterDraft = resultsFilterDraftState ?? resultsFilterValues;
  const updateResultsFilterDraft = (patch: Partial<typeof resultsFilterValues>) =>
    setResultsFilterDraft((prev) => ({ ...(prev ?? resultsFilterValues), ...patch }));

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  /* Every Assessment / AI Interview invite here opens THE invite popup
     (VersionInviteDialog) — via JobInviteDialogHost for one job, else this. */
  const { open: openInvite } = useInviteDialog();

  // Track if we're in an active matching session to prevent URL effect interference
  const isMatchingInProgress = useRef(false);
  // Track if user manually changed view (to prevent useEffect from resetting)
  const userChangedView = useRef(false);
  /* The `jdId|view` address the URL effect last acted on. It acts on an
     address once: a stale `?jdId=…&view=results` left in the bar after the
     recruiter went back to the list must not pull them into that job's
     results again when the effect re-runs (job list / lookup settling). */
  const handledUrlKeyRef = useRef<string>('');
  /* Set by the browser's Back / Forward (popstate; in-app pushes never fire
     it). The URL effect then shows the screen the URL names, past the one-shot
     guards above, which exist for in-app moves only. */
  const popNavRef = useRef(false);
  useEffect(() => {
    const onPop = () => { popNavRef.current = true; };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Helper function to format uploaded by name (avoid showing UUIDs)
  const formatUploadedBy = (name?: string, id?: string) => {
    if (name && !name.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      return name;
    }
    // If we only have UUID or no name, return generic label
    return 'System';
  };

  // Same avatar-colour hash and initials logic Resume Scoring's grouped
  // "View by Candidates" table uses, so a candidate's avatar looks the same
  // in both modules.
  const CANDIDATE_AVATAR_PALETTE = [
    { bg: 'bg-blue-100', text: 'text-blue-700' },
    { bg: 'bg-rose-100', text: 'text-rose-700' },
    { bg: 'bg-success-subtle', text: 'text-success' },
    { bg: 'bg-violet-100', text: 'text-violet-700' },
    { bg: 'bg-warning-subtle', text: 'text-warning' },
    { bg: 'bg-cyan-100', text: 'text-cyan-700' },
  ];
  const avatarColorFor = (key: string) => {
    const hash = key.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return CANDIDATE_AVATAR_PALETTE[hash % CANDIDATE_AVATAR_PALETTE.length];
  };
  const initialsFor = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
  };

  const availableUnits = useMemo(() => {
    const remaining = quotaData?.quotas?.RS?.total_remaining;
    if (typeof remaining === 'number') return remaining;
    if (typeof remaining === 'string') {
      if (remaining.toLowerCase() === 'unlimited') return null;
      const parsed = Number(remaining);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }, [quotaData]);

  // Sessions currently being fetched, so a re-render mid-flight reuses the
  // same promise instead of firing a duplicate request per candidate filter.
  const historyCandidateRequests = useRef<Map<string, Promise<MatchedCandidateWithVersions[]>>>(new Map());

  const getResolvedHistoryCandidates = (item: MatchHistory | null | undefined): MatchedCandidateWithVersions[] => {
    if (!item) return [];
    return historyCandidatesById[item.id] ?? item.matchedCandidates ?? [];
  };

  /**
   * @param silent Suppresses the failure toast. Set by the background prefetch,
   *   which the user never asked for — one toast per failed session would bury
   *   the page in errors about work they can't see.
   */
  const loadHistoryCandidates = async (
    item: MatchHistory,
    { silent = false }: { silent?: boolean } = {},
  ): Promise<MatchedCandidateWithVersions[]> => {
    if (historyCandidatesById[item.id]) {
      return historyCandidatesById[item.id];
    }
    // A request already in the air for this session — don't queue a second.
    const inFlight = historyCandidateRequests.current.get(item.id);
    if (inFlight) return inFlight;
    if (item.totalMatches <= 0) {
      return [];
    }

    setLoadingHistorySessionId(item.id);
    const request = (async () => {
      try {
        const details = await aiMatchService.getSession(item.id);
        const candidates = details.candidates as MatchedCandidateWithVersions[];
        setHistoryCandidatesById(prev => ({ ...prev, [item.id]: candidates }));
        // A retry that succeeds after an earlier failure — this session is no
        // longer "failed", it's loaded.
        setFailedHistorySessionIds(prev => (prev.has(item.id) ? (() => {
          const next = new Set(prev); next.delete(item.id); return next;
        })() : prev));
        return candidates;
      } catch (error) {
        console.error('[AITalentMatch] Failed to fetch session details:', error);
        if (!silent) {
          showErrorToast(error, "Couldn't load matched candidates", {
            id: `ai-match-session-${item.id}`,
            retry: () => loadHistoryCandidates(item),
          });
        }
        setFailedHistorySessionIds(prev => (prev.has(item.id) ? prev : new Set(prev).add(item.id)));
        return [] as MatchedCandidateWithVersions[];
      } finally {
        historyCandidateRequests.current.delete(item.id);
        setLoadingHistorySessionId(current => current === item.id ? null : current);
      }
    })();

    historyCandidateRequests.current.set(item.id, request);
    return request;
  };

  /* The one thing every "view this job's match" entry point needs — Match
     Details used to be its own page/viewMode, but it and the results view
     were the same page in every way that matters (same table, same filters,
     same empty state), just reached through a different breadcrumb hop. This
     is what all of those entry points now call instead of setViewMode('details'),
     so there's exactly one "view a match" destination: the results view.
     Populates matchedCandidates synchronously from cache when available, and
     kicks off a fetch (updating both matchedCandidates and selectedHistoryItem
     once it resolves) when this specific session's candidates haven't been
     loaded yet — the same session-aware hydration Match Details relied on. */
  const openMatchResults = (item: MatchHistory, jobId: string) => {
    // Another job (or another run of it): the previous list's ticks, search
    // and filters don't belong to this one — a carried-over tick would be
    // invited / scored against the wrong job. Nothing open yet (first open,
    // or a return that just restored the saved filters): keep them.
    const hadJob = !!selectedHistoryItem || selectedJob !== '';
    if (hadJob && (item.id !== selectedHistoryItem?.id || jobId !== selectedJob)) {
      setSelectedCandidates([]);
      setSearchQuery('');
      setFilterRatingBand('all');
      setFilterScored('all');
      setFilterExperienceMin('');
      setFilterExperienceMax('');
      setFilterCandidateId('');
      setFilterUploadedBy('all');
      setFilterResumeVersion('all');
      setFilterUploadDateFrom('');
      setFilterUploadDateTo('');
      setResultsFilterDraft(null);
    }
    setSelectedHistoryItem(item);
    setSelectedJob(jobId);
    const resolved = getResolvedHistoryCandidates(item);
    setMatchedCandidates(resolved);
    if (resolved.length === 0 && item.totalMatches > 0) {
      loadHistoryCandidates(item).then(candidates => {
        setMatchedCandidates(candidates);
        setSelectedHistoryItem(prev => (prev && prev.id === item.id) ? { ...prev, matchedCandidates: candidates } : prev);
      }).catch(() => { /* loadHistoryCandidates already toasts on failure */ });
    }
    setViewMode('results');
  };

  // Build the "Match by Candidate" roll-up: pull each session's candidates
  // (cached per session by loadHistoryCandidates) and group them by person, so
  // one row shows every job that candidate matched.
  const openCandidatesView = async () => {
    setHistoryPageView('candidates');
    candidateSearch.setQuery('');
    setHistoryListScrollRequest((request) => request + 1);
    // Rows already built, or the prefetch is still building them — either way
    // there is nothing to do. This used to rebuild unconditionally, flashing
    // the loader over a roll-up that would come out identical.
    if (loadingCandidateRows || candidateRows.length > 0) return;
    await buildCandidateRows();
  };

  // "All Resumes": every candidate-to-job match as its own row, un-deduped —
  // the flat counterpart to the "Match by Candidate" roll-up above. It reads
  // the same `candidateRows` (each already carries every job a candidate
  // matched), so it shares that build rather than issuing a second fetch.
  const openAllResumesView = async () => {
    setHistoryPageView('resumes');
    candidateSearch.setQuery('');
    setHistoryListScrollRequest((request) => request + 1);
    if (loadingCandidateRows || candidateRows.length > 0) return;
    await buildCandidateRows();
  };

  // The roll-up is server-paged (GET /ai-match/candidates via usePagedList
  // below), and that query runs by itself whenever the view is open — so the
  // old "build" step is a no-op kept for its call sites.
  const candListRefreshRef = useRef<(() => void) | null>(null);
  const buildCandidateRows = async (_opts: { silent?: boolean } = {}) => { /* see candList */ };

  // Helper to update URL params - use shallow routing to prevent full page reload
  const updateUrlParams = (params: { jdId?: string; view?: string }, options?: { replace?: boolean }) => {
    const url = new URL(window.location.href);

    // Leaving the job a resume's Candidate Activity opened: the resume trail
    // no longer describes where the recruiter is.
    if (url.searchParams.get('jdId') !== (params.jdId ?? null)) {
      url.searchParams.delete('from');
    }

    if (params.jdId) {
      url.searchParams.set('jdId', params.jdId);
    } else {
      url.searchParams.delete('jdId');
    }

    if (params.view) {
      url.searchParams.set('view', params.view);
    } else {
      url.searchParams.delete('view');
    }

    // `replace` for in-place moves on the results page (version switch,
    // Previous / Next job) so one Back still returns to the list.
    if (options?.replace) router.replace(url.pathname + url.search, { scroll: false });
    else router.push(url.pathname + url.search, { scroll: false });
  };
  
  // Matched Jobs list: search + seven filters, in the shared hook. Sorting stays
  // local — it narrows nothing, so it does not belong in the filter count.
  const historySearch = useListSearch({
    initialFilters: {
      dateFrom: '',
      dateTo: '',
      phone: '',
      location: '',
      expMin: '' as number | '',
      expMax: '' as number | '',
      minMatches: '' as number | '',
      // Job-level, as on Resume Scoring: Location / Industry inline, the
      // rest in More Filters.
      jobLocation: '',
      industry: '',
      matchedBy: '',
      workMode: '',
      jobType: '',
    },
    onChange: () => setHistoryCurrentPage(1),
  });
  const historySearchQuery = historySearch.appliedQuery;
  const {
    dateFrom: historyDateFrom,
    dateTo: historyDateTo,
    phone: historyFilterPhone,
    location: historyFilterLocation,
    expMin: historyFilterExpMin,
    expMax: historyFilterExpMax,
    minMatches: historyFilterMinMatches,
    jobLocation: historyJobLocation,
    industry: historyIndustry,
    matchedBy: historyMatchedBy,
    workMode: historyWorkMode,
    jobType: historyJobType,
  } = historySearch.filters;
  const [historySortBy, setHistorySortBy] = useState<JobSortKey>('date');
  // View by Job's List / Grid switch (Resume Scoring's).
  const [jobListDisplayMode, setJobListDisplayMode] = useState<ListDisplayMode>('list');
  const [historySortOrder, setHistorySortOrder] = useState<'asc' | 'desc'>('desc');
  // Phone / location / experience filter the candidates inside each match —
  // applied server-side (GET /ai-match/jobs: a job stays when ANY of its
  // candidates matches), so nothing has to be loaded first.
  const resolvingHistoryCandidates = false;

  const [historyCurrentPage, setHistoryCurrentPage] = useState(1);
  const [historyItemsPerPage, setHistoryItemsPerPage] = useState(10);
  // Two-step view: 'cards' shows just the stats cards; clicking one reveals the
  // job list ('list') or the candidate-centric roll-up ('candidates').
  // There is no 'cards' step any more — the stat cards sit above the list,
  // so the page opens straight onto View by Job.
  const [historyPageView, setHistoryPageView] = useState<'cards' | 'list' | 'candidates' | 'resumes'>('list');
  const historyListSectionRef = useRef<HTMLDivElement | null>(null);
  /* One List / Grid choice for the whole module: picking Grid on the job
     list, View by Candidates or a job's results page switches all three,
     so opening a job's detail (or coming back from it) keeps the layout
     the user picked instead of falling back to List. Each view still keeps
     its own state (all restored by useListStatePersistence). */
  const setDisplayModeEverywhere = (mode: ListDisplayMode) => {
    setJobListDisplayMode(mode);
    setMatchDisplayMode(mode);
    setResultsDisplayMode(mode);
  };
  const [historyListScrollRequest, setHistoryListScrollRequest] = useState(0);
  // The rating pills (All / Rating 10 / 9 – 7 / Below 7) — Resume Scoring's
  // Exact / Partial / No Match pills: a filter of their own, independent of
  // the View by Job / Candidates switch, and each carries its count.
  const [candidateRatingBand, setCandidateRatingBand] = useState<RatingBand | null>(null);
  /* The View by toggle's tile position. It trails the view by two frames:
     each view draws its own toggle, so the newly mounted one starts where
     the tile WAS and then slides across (as on Resume Scoring). */
  const [viewTileRight, setViewTileRight] = useState(false);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setViewTileRight(historyPageView === 'candidates' || historyPageView === 'resumes'));
    });
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); };
  }, [historyPageView]);

  /* View by Job: ticked jobs (by session id) — a job's tick takes ALL its
     candidates; ticking single candidates in its opened list makes it
     partial (`partialJobRows`, candidate ids), shown as "–". Same model as
     Resume Scoring's View by Job. */
  const [selectedJobKeys, setSelectedJobKeys] = useState<Set<string>>(new Set());
  const [partialJobRows, setPartialJobRows] = useState<Record<string, string[]>>({});
  const [expandedJobKeys, setExpandedJobKeys] = useState<Set<string>>(new Set());
  // Per job row: how its inline candidate table is sorted (Rating ↓ until a header is clicked).
  const [jobCandSortByJob, setJobCandSortByJob] = useState<Record<string, JobCandSort>>({});
  // Per candidate row: how its inner matched-jobs table is sorted (newest match first by default).
  const [candJobSortByRow, setCandJobSortByRow] = useState<Record<string, CandJobSort>>({});
  /* One job's candidates open at a time (list and grid) — opening another
       closes the one that was open. Expand still opens every job. */
  const toggleJobExpanded = (key: string) =>
    setExpandedJobKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else return new Set([key]);
      return next;
    });
  const clearPartialJob = (key: string) =>
    setPartialJobRows(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  const handleSelectJob = (key: string) => {
    const whole = selectedJobKeys.has(key);
    const partial = (partialJobRows[key]?.length ?? 0) > 0;
    setSelectedJobKeys(prev => {
      const next = new Set(prev);
      if (whole || partial) next.delete(key); else next.add(key);
      return next;
    });
    clearPartialJob(key);
  };
  /** A job's selection as exactly these candidate ids: all → whole, none → off. */
  const setJobRowSelection = (key: string, ids: string[], allIds: string[]) => {
    const all = allIds.length > 0 && allIds.every(id => ids.includes(id));
    setSelectedJobKeys(prev => {
      const next = new Set(prev);
      if (all) next.add(key); else next.delete(key);
      return next;
    });
    if (all || ids.length === 0) clearPartialJob(key);
    else setPartialJobRows(prev => ({ ...prev, [key]: ids }));
  };
  const clearJobSelection = () => {
    setSelectedJobKeys(new Set());
    setPartialJobRows({});
  };
  /* View by Candidates: ticked candidates (by roll-up key) — a tick takes
     ALL their matched jobs (rating pill applied); ticking single job matches
     in the opened row makes it partial (`partialCandJobs`, session ids). */
  const [selectedCandKeys, setSelectedCandKeys] = useState<Set<string>>(new Set());
  const [partialCandJobs, setPartialCandJobs] = useState<Record<string, string[]>>({});
  const clearPartialCand = (key: string) =>
    setPartialCandJobs(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  const handleSelectCand = (key: string) => {
    const whole = selectedCandKeys.has(key);
    const partial = (partialCandJobs[key]?.length ?? 0) > 0;
    setSelectedCandKeys(prev => {
      const next = new Set(prev);
      if (whole || partial) next.delete(key); else next.add(key);
      return next;
    });
    clearPartialCand(key);
  };
  /** A candidate's selection as exactly these session ids: all → whole, none → off. */
  const setCandJobSelection = (key: string, ids: string[], allIds: string[]) => {
    const all = allIds.length > 0 && allIds.every(id => ids.includes(id));
    setSelectedCandKeys(prev => {
      const next = new Set(prev);
      if (all) next.add(key); else next.delete(key);
      return next;
    });
    if (all || ids.length === 0) clearPartialCand(key);
    else setPartialCandJobs(prev => ({ ...prev, [key]: ids }));
  };
  const clearCandSelection = () => {
    setSelectedCandKeys(new Set());
    setPartialCandJobs({});
  };
  // The rows the Actions › Export dialog is open for (either view).
  const [exportRows, setExportRows] = useState<MatchInviteRow[] | null>(null);
  // The opening view's Clear — run after the export succeeds.
  const exportClearRef = useRef<(() => void) | null>(null);

  // "Match by Candidate" roll-up: every matched candidate across all jobs, with
  // the jobs they matched. Built in-page — no navigation away.
  // candidateRows / loadingCandidateRows: derived from the paged candidates query below.

  // Rows whose job chips are expanded past the single-line "+N more" cutoff.
  const [expandedJobChips, setExpandedJobChips] = useState<Set<string>>(new Set());
  // "All Resumes" table's own row selection, keyed by the row's own
  // `${candidateKey}::${historyId}` key — local to this table (no bulk-action
  // bar wired to it yet, since none was asked for), separate from
  // `selectedCandidates` above, which belongs to the single-job flat results
  // view and is keyed on the matched-candidate record's own id instead.
  const [selectedAllResumeKeys, setSelectedAllResumeKeys] = useState<Set<string>>(new Set());
  const toggleAllResumeSelected = (key: string) => {
    setSelectedAllResumeKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  // Candidate roll-up filters (mirrors the job-openings "More Filters" panel)
  const [showCandidateFilters, setShowCandidateFilters] = useState(false);
  // Candidate roll-up: search + nine filters, same shared hook. Same filter
  // vocabulary as the Matched Jobs list above.
  // Pagination + row expansion for the "View by Candidates" grouped table —
  // same ListPagination control and expand-in-place pattern Resume Scoring's
  // grouped "View by Candidates" uses.
  const [candidateCurrentPage, setCandidateCurrentPage] = useState(1);
  const [candidateItemsPerPage, setCandidateItemsPerPage] = useState(10);
  // Separate page/size for the "View by Resumes" flat table — same filter
  // and sort state as "View by Candidates" above, but its own row grouping,
  // so the two views paginate independently.
  const [resumeCurrentPage, setResumeCurrentPage] = useState(1);
  const [resumeItemsPerPage, setResumeItemsPerPage] = useState(10);
  const [expandedCandidateGroups, setExpandedCandidateGroups] = useState<Set<string>>(new Set());
  const toggleCandidateGroupExpanded = (key: string) => {
    setExpandedCandidateGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else return new Set([key]);
      return next;
    });
  };

  const candidateSearch = useListSearch({
    initialFilters: CANDIDATE_FILTERS_INITIAL,
    onChange: () => { setCandidateCurrentPage(1); setResumeCurrentPage(1); },
  });
  const candidateSearchQuery = candidateSearch.appliedQuery;
  const {
    location: candidateFilterLocation,
    job: candidateFilterJob,
    minScore: candidateFilterMinScore,
    multiJob: candidateFilterMultiJob,
    phone: candidateFilterPhone,
    expMin: candidateFilterExpMin,
    expMax: candidateFilterExpMax,
    dateFrom: candidateFilterDateFrom,
    dateTo: candidateFilterDateTo,
    scored: candidateFilterScored,
    cid: candidateFilterCid,
    jobCode: candidateFilterJobCode,
    skills: candidateFilterSkills,
    uploadedBy: candidateFilterUploadedBy,
    uploadedFrom: candidateFilterUploadedFrom,
    uploadedTo: candidateFilterUploadedTo,
    resumeVersion: candidateFilterResumeVersion,
    versionCountMin: candidateFilterVersionCountMin,
    versionCountMax: candidateFilterVersionCountMax,
  } = candidateSearch.filters;
  const [candidateSortBy, setCandidateSortBy] = useState<CandidateSortKey>('jobs');
  const [candidateSortOrder, setCandidateSortOrder] = useState<'asc' | 'desc'>('desc');
  // Shared between "View by Candidates" and "All Resumes" (incl. its rating-band
  // filters) — only one of those views is ever on screen at a time, so one flag
  // is enough and a toggle made in either view carries over to the other.
  const [matchDisplayMode, setMatchDisplayMode] = useState<ListDisplayMode>('list');
  // "View by Candidates": each expanded row's matched-jobs list is paged on
  // its own, 10 per page by default. Keyed by the row's key.
  const [candidateJobsPaging, setCandidateJobsPaging] = useState<Record<string, { page: number; size: number }>>({});
  const candidateJobsPageOf = (key: string) => candidateJobsPaging[key] ?? { page: 1, size: 10 };
  const pageCandidateJobs = <T,>(key: string, jobs: T[]): T[] => {
    const { page, size } = candidateJobsPageOf(key);
    return jobs.slice((page - 1) * size, page * size);
  };
  // Both read `prev`, never this render's paging: ListPagination's per-page
  // dropdown calls size-change THEN page-change(1) in the same tick, and a
  // render-time read here put the old size straight back.
  const setCandidateJobsPage = (key: string, page: number) =>
    setCandidateJobsPaging(prev => ({ ...prev, [key]: { ...(prev[key] ?? { page: 1, size: 10 }), page } }));
  const setCandidateJobsSize = (key: string, size: number) =>
    setCandidateJobsPaging(prev => ({ ...prev, [key]: { page: 1, size } }));

  /* ==== Server-paged landing ===============================================
     Two calls on landing, in parallel (usePagedList):
       GET /ai-match/stats?<job filters>          -> the cards + pill counts
       GET /ai-match/jobs?page&page_size&sort...  -> ONE page of matched jobs
     The server builds both from one filter function, so the Matched Jobs card
     equals the list's total. The candidates view is its own paged query
     (GET /ai-match/candidates) and only runs while that view is open.
     Nothing downloads every session, every session's candidates or the
     tenant's whole /scoring/all list any more. */
  const debouncedHistoryPhone = useDebounce(historyFilterPhone, 300);
  const debouncedHistoryLocation = useDebounce(historyFilterLocation, 300);
  const jobsQuery = useMemo(() => ({
    page: historyCurrentPage,
    page_size: historyItemsPerPage,
    sort_by: historySortBy as string,
    sort_dir: historySortOrder,
    search: historySearchQuery.trim() || undefined,
    date_from: historyDateFrom || undefined,
    date_to: historyDateTo || undefined,
    min_matches: historyFilterMinMatches === '' ? undefined : historyFilterMinMatches,
    job_location: historyJobLocation || undefined,
    industry: historyIndustry || undefined,
    matched_by: historyMatchedBy || undefined,
    work_mode: historyWorkMode || undefined,
    job_type: historyJobType || undefined,
    cand_phone: debouncedHistoryPhone.trim() || undefined,
    cand_location: debouncedHistoryLocation.trim() || undefined,
    exp_min: historyFilterExpMin === '' ? undefined : historyFilterExpMin,
    exp_max: historyFilterExpMax === '' ? undefined : historyFilterExpMax,
    band: candidateRatingBand ?? undefined,
  }), [
    historyCurrentPage, historyItemsPerPage, historySortBy, historySortOrder, historySearchQuery,
    historyDateFrom, historyDateTo, historyFilterMinMatches, historyJobLocation, historyIndustry,
    historyMatchedBy, historyWorkMode, historyJobType, debouncedHistoryPhone, debouncedHistoryLocation,
    historyFilterExpMin, historyFilterExpMax, candidateRatingBand,
  ]);
  const jobsList = usePagedList<AIMatchJobItem, AIMatchStats, typeof jobsQuery>({
    name: 'ai-match-jobs',
    errorToast: "Couldn't load jobs",
    query: jobsQuery,
    fetchPage: (q) => aiMatchService.listMatchedJobs(q),
    // The band is what the rating cards select — it never narrows the cards.
    fetchStats: ({ band: _band, ...filters }) => aiMatchService.getStats(filters),
  });
  const matchStats = jobsList.stats;
  const facets = matchStats?.facets;

  // First paint of the landing, as Resume Scoring: one full-page skeleton
  // until the cards and the first page of jobs are in, then the whole page.
  const [firstPaintCapped, setFirstPaintCapped] = useState(false);
  const [firstPaintDone, setFirstPaintDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFirstPaintCapped(true), 10000);
    return () => clearTimeout(t);
  }, []);
  const landingReady = firstPaintCapped || !(jobsList.loading || (jobsList.stats === null && jobsList.refreshing));

  /* The four stat cards stay standard: always the unfiltered totals. Search,
     the filters and More Filters narrow the list and the rating pills (they
     read `matchStats`, which carries the same filters), never the cards.
     An unfiltered load keeps the snapshot current (new matches, deletes);
     landing already filtered (restored state) reads it once without filters. */
  const [cardStats, setCardStats] = useState<AIMatchStats | null>(null);
  const jobsQueryNarrowed = useMemo(() => {
    const { page: _p, page_size: _ps, sort_by: _sb, sort_dir: _sd, band: _b, ...rest } = jobsQuery;
    return Object.values(rest).some((v) => v !== undefined && v !== '');
  }, [jobsQuery]);
  useEffect(() => {
    if (matchStats && !jobsQueryNarrowed) setCardStats(matchStats);
  }, [matchStats, jobsQueryNarrowed]);
  useEffect(() => {
    if (!jobsQueryNarrowed || cardStats) return;
    let cancelled = false;
    aiMatchService.getStats({})
      .then((s) => { if (!cancelled) setCardStats((prev) => prev ?? s); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [jobsQueryNarrowed, cardStats]);

  /** This page of matched jobs (latest session per job), as the rows render them. */
  const matchHistory: MatchHistory[] = useMemo(() => jobsList.items.map(toHistoryItem), [jobsList.items]);
  const jobItemById = useMemo(() => new Map(jobsList.items.map(i => [i.id, i])), [jobsList.items]);

  /* Every session this visit has seen (job pages, candidate rows, select-all),
     so a click on a job that is not on the current page still resolves. */
  const [knownSessions, setKnownSessions] = useState<Record<string, KnownSession>>({});
  const rememberSessions = (list: KnownSession[]) => {
    if (list.length === 0) return;
    setKnownSessions(prev => {
      const next = { ...prev };
      // A job-page row is the full record; a candidate's job entry only fills gaps.
      for (const s of list) next[s.id] = prev[s.id] && !s.fromJobPage ? { ...s, ...prev[s.id] } : { ...prev[s.id], ...s };
      return next;
    });
  };
  const allMatchSessions: AIMatchSessionResponse[] = useMemo(() => Object.values(knownSessions), [knownSessions]);
  const findHistory = (historyId: string): MatchHistory | undefined =>
    matchHistory.find(h => h.id === historyId)
    ?? (knownSessions[historyId] ? toHistoryItem(knownSessions[historyId]) : undefined);
  /** The job's LATEST known session (a job's history row). */
  const findHistoryByJd = (jdId: string): MatchHistory | undefined => {
    const onPage = matchHistory.find(h => h.jobId === jdId);
    if (onPage) return onPage;
    const latest = Object.values(knownSessions)
      .filter(s => s.jd_id === jdId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
    return latest ? toHistoryItem(latest) : undefined;
  };

  /* JD records: the route's lazy JD list (Run AI Match picker) plus every JD
     the server attached to a matched-jobs row — so title / code / location /
     version always resolve for the rows on screen (never "Unknown Job"). */
  const [knownJdRecords, setKnownJdRecords] = useState<Record<string, Job>>({});
  const jobs: Job[] = useMemo(() => {
    const byId = new Map<string, Job>((jobsProp || []).map(j => [j.id, j]));
    for (const j of Object.values(knownJdRecords)) if (!byId.has(j.id)) byId.set(j.id, j);
    return Array.from(byId.values());
  }, [jobsProp, knownJdRecords]);

  /** Keep what a matched-jobs response carries: sessions, JD records, scored maps. */
  const rememberJobItems = (items: AIMatchJobItem[]) => {
    if (items.length === 0) return;
    rememberSessions(items.map(i => ({ ...i, results: [], fromJobPage: true })));
    const records = items.filter(i => i.jd).map(i => jdRecordToJob(i.jd as Record<string, any>));
    if (records.length) setKnownJdRecords(prev => ({ ...prev, ...Object.fromEntries(records.map(r => [r.id, r])) }));
    // "Scored for THIS job" — each row carries its own scored candidates.
    setScoredResumeIdsByJd(prev => {
      const next = new Map(prev ?? []);
      for (const i of items) {
        if (!i.jd_id) continue;
        const m = new Map(next.get(i.jd_id) ?? []);
        Object.entries(i.scored || {}).forEach(([resumeId, scoreId]) => m.set(resumeId, scoreId));
        next.set(i.jd_id, m);
      }
      return next;
    });
  };
  useEffect(() => {
    rememberJobItems(jobsList.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobsList.items]);
  /* A deep link (?jdId=…&view=results, or a JD page's "AI Talent Match
     Results") may name a job that is not on the first page: look up just that
     job's latest session. 'done' even on failure, so the view still opens. */
  const [deepLinkLookups, setDeepLinkLookups] = useState<Record<string, 'pending' | 'done'>>({});
  const lookUpJobByJd = (jdId: string) => {
    if (deepLinkLookups[jdId]) return;
    setDeepLinkLookups(prev => ({ ...prev, [jdId]: 'pending' }));
    aiMatchService.listMatchedJobs({ jd_id: jdId, page: 1, page_size: 1 })
      .then(res => rememberJobItems(res.items || []))
      .catch(error => console.warn('[AITalentMatch] Deep-link job lookup failed:', error))
      .finally(() => setDeepLinkLookups(prev => ({ ...prev, [jdId]: 'done' })));
  };

  /** Runs per job across its lineage (JD code), for "View Version History". */
  const matchSessionCounts: Record<string, number> = useMemo(() => {
    const out: Record<string, number> = {};
    for (const i of jobsList.items) {
      const key = (i.jd?.job_id as string | undefined) || i.jd_job_id || i.jd_id || i.search_query || 'unknown';
      out[key] = i.lineage_session_count || 1;
    }
    return out;
  }, [jobsList.items]);
  const ratingBandCounts = matchStats ? { exact: matchStats.rating_exact, partial: matchStats.rating_partial } : null;
  const totalMatchedCandidatesCount = matchStats ? matchStats.total_candidates : null;

  /* View by Candidates — server-paged, only while that view is open. */
  const debouncedCandidatePhone = useDebounce(candidateFilterPhone, 300);
  const debouncedCandidateCid = useDebounce(candidateFilterCid, 300);
  const debouncedCandidateJobCode = useDebounce(candidateFilterJobCode, 300);
  const debouncedCandidateSkills = useDebounce(candidateFilterSkills, 300);
  const debouncedCandidateUploadedBy = useDebounce(candidateFilterUploadedBy, 300);
  const candidatesActive = viewMode === 'history' && (historyPageView === 'candidates' || historyPageView === 'resumes');
  const candidatesQuery = useMemo(() => ({
    page: candidateCurrentPage,
    page_size: candidateItemsPerPage,
    sort_by: candidateSortBy as string,
    sort_dir: candidateSortOrder,
    search: candidateSearchQuery.trim() || undefined,
    location: candidateFilterLocation === 'all' ? undefined : candidateFilterLocation,
    job: candidateFilterJob === 'all' ? undefined : candidateFilterJob,
    min_score: candidateFilterMinScore ? candidateFilterMinScore : undefined,
    multi_job: candidateFilterMultiJob || undefined,
    phone: debouncedCandidatePhone.trim() || undefined,
    exp_min: candidateFilterExpMin === '' ? undefined : candidateFilterExpMin,
    exp_max: candidateFilterExpMax === '' ? undefined : candidateFilterExpMax,
    date_from: candidateFilterDateFrom || undefined,
    date_to: candidateFilterDateTo || undefined,
    band: candidateRatingBand ?? undefined,
    scored: candidateFilterScored || undefined,
    scored_scope: candidateFilterScored && historyPageView === 'resumes' ? ('any' as const) : undefined,
    cid: debouncedCandidateCid.trim() || undefined,
    job_code: debouncedCandidateJobCode.trim() || undefined,
    skills: debouncedCandidateSkills.trim() || undefined,
    uploaded_by: debouncedCandidateUploadedBy.trim() || undefined,
    uploaded_from: candidateFilterUploadedFrom || undefined,
    uploaded_to: candidateFilterUploadedTo || undefined,
    resume_version: candidateFilterResumeVersion === '' ? undefined : Number(candidateFilterResumeVersion),
    version_count_min: candidateFilterVersionCountMin === '' ? undefined : candidateFilterVersionCountMin,
    version_count_max: candidateFilterVersionCountMax === '' ? undefined : candidateFilterVersionCountMax,
  }), [
    candidateFilterScored, historyPageView, debouncedCandidateCid, debouncedCandidateJobCode, debouncedCandidateSkills,
    debouncedCandidateUploadedBy, candidateFilterUploadedFrom, candidateFilterUploadedTo,
    candidateFilterResumeVersion, candidateFilterVersionCountMin, candidateFilterVersionCountMax,
    candidateCurrentPage, candidateItemsPerPage, candidateSortBy, candidateSortOrder, candidateSearchQuery,
    candidateFilterLocation, candidateFilterJob, candidateFilterMinScore, candidateFilterMultiJob,
    debouncedCandidatePhone, candidateFilterExpMin, candidateFilterExpMax, candidateFilterDateFrom,
    candidateFilterDateTo, candidateRatingBand,
  ]);
  const candList = usePagedList<AIMatchCandidateItem, unknown, typeof candidatesQuery>({
    name: 'ai-match-candidates',
    errorToast: "Couldn't load matched candidates",
    query: candidatesQuery,
    fetchPage: (q) => aiMatchService.listMatchedCandidates(q),
    enabled: candidatesActive,
  });
  candListRefreshRef.current = candList.refresh;
  const candidateRows: CandidateMatchRow[] = useMemo(() => candList.items.map(toCandidateRow), [candList.items]);
  const loadingCandidateRows = candidatesActive && candList.loading;
  /* Candidate rows seen this visit (pages + select-all), so a tick on a row
     that is no longer on screen still feeds the bulk actions. */
  const [candRowCache, setCandRowCache] = useState<Record<string, CandidateMatchRow>>({});
  const rememberCandidateItems = (items: AIMatchCandidateItem[]) => {
    if (items.length === 0) return;
    const rows = items.map(toCandidateRow);
    setCandRowCache(prev => ({ ...prev, ...Object.fromEntries(rows.map(r => [r.key, r])) }));
    rememberSessions(items.flatMap(item => item.jobs.map((j): KnownSession => ({
      id: j.history_id,
      jd_id: j.jd_id || undefined,
      job_title: j.job_title,
      jd_title: j.job_title,
      jd_job_id: j.jd_job_id || undefined,
      jd_version_number: j.jd_version_number ?? undefined,
      jd_status: j.jd_status || undefined,
      total_matches: j.total_matches,
      shortlisted: 0,
      rejected: 0,
      status: 'completed',
      created_at: j.matched_at || new Date(0).toISOString(),
      run_by_name: j.matched_by_name || undefined,
      results: [],
    }))));
    setScoredResumeIdsByJd(prev => {
      const next = new Map(prev ?? []);
      for (const item of items) for (const j of item.jobs) {
        if (!j.jd_id || !j.resume_id || !j.score_id) continue;
        const m = new Map(next.get(j.jd_id) ?? []);
        m.set(j.resume_id, j.score_id);
        next.set(j.jd_id, m);
      }
      return next;
    });
    const scored = items.filter(i => i.is_scored && i.resume_id).map(i => i.resume_id as string);
    if (scored.length) setAllScoredResumeIds(prev => new Set([...Array.from(prev), ...scored]));
  };
  useEffect(() => {
    rememberCandidateItems(candList.items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candList.items]);

  /** Load (once) the candidates of these sessions, one batch request per 200,
   *  for bulk actions / export over ticked jobs that were never expanded. */
  const batchInFlightRef = useRef(new Set<string>());
  const ensureSessionsLoaded = async (ids: string[]): Promise<Record<string, MatchedCandidateWithVersions[]>> => {
    const have: Record<string, MatchedCandidateWithVersions[]> = {};
    const missing: string[] = [];
    for (const id of Array.from(new Set(ids))) {
      if (historyCandidatesById[id]) have[id] = historyCandidatesById[id];
      else if (!batchInFlightRef.current.has(id)) missing.push(id);
    }
    if (missing.length === 0) return have;
    missing.forEach(id => batchInFlightRef.current.add(id));
    const loaded: Record<string, MatchedCandidateWithVersions[]> = {};
    let batchFailed = false;
    try {
      for (let i = 0; i < missing.length; i += 200) {
        const map = await aiMatchService.getSessionsBatch(missing.slice(i, i + 200));
        map.forEach(({ candidates }, id) => { loaded[id] = candidates as MatchedCandidateWithVersions[]; });
      }
    } catch (error) {
      batchFailed = true;
      console.warn('[AITalentMatch] Session batch failed:', error);
    } finally {
      missing.forEach(id => batchInFlightRef.current.delete(id));
    }
    // A session the server didn't return (deleted) has no candidates to load.
    const failed = batchFailed ? [] : missing.filter(id => !loaded[id]);
    if (Object.keys(loaded).length) setHistoryCandidatesById(prev => ({ ...prev, ...loaded }));
    if (failed.length) setFailedHistorySessionIds(prev => new Set([...Array.from(prev), ...failed]));
    return { ...have, ...loaded };
  };
  // Ticked jobs need their candidates for the bulk actions.
  useEffect(() => {
    const ids = [...Array.from(selectedJobKeys), ...Object.keys(partialJobRows)];
    if (ids.length) void ensureSessionsLoaded(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJobKeys]);

  /** "Select all" = every row matching the filters, not just this page. */
  const [selectingAll, setSelectingAll] = useState(false);
  const selectAllMatchingJobs = async () => {
    setSelectingAll(true);
    try {
      const res = await aiMatchService.listMatchedJobs({ ...jobsQuery, page: 1, page_size: 5000 });
      rememberJobItems(res.items);
      setSelectedJobKeys(new Set(res.items.filter(i => (i.total_matches || 0) > 0).map(i => i.id)));
      setPartialJobRows({});
    } catch (error) {
      showErrorToast(error, "Couldn't select every job", { retry: selectAllMatchingJobs });
    } finally {
      setSelectingAll(false);
    }
  };
  const selectAllMatchingCandidates = async () => {
    setSelectingAll(true);
    try {
      const res = await aiMatchService.listMatchedCandidates({ ...candidatesQuery, page: 1, page_size: 5000 });
      rememberCandidateItems(res.items);
      setSelectedCandKeys(new Set(res.items.map(i => i.key)));
      setPartialCandJobs({});
    } catch (error) {
      showErrorToast(error, "Couldn't select every candidate", { retry: selectAllMatchingCandidates });
    } finally {
      setSelectingAll(false);
    }
  };

  /* Breadcrumb "AI Talent Match" from a job's results / matching screen.
     Switching the view alone left `?jdId=…&view=results` in the address bar,
     so the URL effect read it again on its next run (the job list or a lookup
     settling) and threw the recruiter back into that job's results — the
     redirect after card → row → breadcrumb. Drop the job from the URL too
     (push, so Back still returns to the results). */
  const backToMatchList = () => {
    userChangedView.current = true;
    isMatchingInProgress.current = false;
    setShowMatchingPanel(false);
    setMatchError(null);
    setViewMode('history');
    updateUrlParams({});
  };

  const openCandidateMatch = (historyId: string) => {
    const item = findHistory(historyId);
    if (!item) return;
    userChangedView.current = true;
    openMatchResults(item, item.jobId);
    updateUrlParams({ jdId: item.jobId, view: 'results' });
  };

  // Picking a person in the candidate roll-up opens their resume directly.
  // `rows` seeds resume-view's prev/next pager with the list the user sees.
  const openCandidateResume = (row: CandidateMatchRow, rows: CandidateMatchRow[]) => {
    if (!row.resumeId) {
      toast.error('Resume not found for this candidate');
      return;
    }
    try {
      sessionStorage.setItem('resumeNavList', JSON.stringify(rows.map(r => r.resumeId).filter(Boolean)));
      sessionStorage.setItem('resumeNavSource', 'ai-talent-match');
      // This roll-up spans jobs, so there is no single match-details page to
      // send the breadcrumb back to — drop any job left over from a per-job view.
      sessionStorage.removeItem('resumeNavAIMatchJobId');
      sessionStorage.removeItem('resumeNavAIMatchJobTitle');
    } catch { /* ignore */ }
    router.push(`/recruitment/resume-view/${row.resumeId}`);
  };

  // View by Job: a candidate's name opens their resume, on AI Talent Match's
  // trail (Dashboard › AI Talent Match › <job> › <candidate>). `resumeIds` seeds
  // resume-view's Prev / Next with this job's list, in table order.
  const openJobCandidateResume = (jdId: string, jobTitle: string, resumeId: string | undefined, resumeIds: (string | undefined)[]) => {
    if (!resumeId) {
      toast.error('Resume not found for this candidate');
      return;
    }
    try {
      sessionStorage.setItem('resumeNavList', JSON.stringify(resumeIds.filter(Boolean)));
      sessionStorage.setItem('resumeNavSource', 'ai-talent-match');
      sessionStorage.setItem('resumeNavAIMatchJobId', jdId);
      sessionStorage.setItem('resumeNavAIMatchJobTitle', jobTitle || '');
    } catch { /* ignore */ }
    router.push(`/recruitment/resume-view/${resumeId}`);
  };

  // "Score Resume" from inside the candidate roll-up's per-job list.
  // `handleSubmitToScoring` reads the job to score against off
  // `selectedJob`/`selectedHistoryItem` — page-level state this roll-up
  // itself never sets — so this points them at THIS row's job/session first,
  // resolves that session's real candidate record (for its own `id`, which
  // scoring keys on), then runs the same single-candidate scoring flow every
  // other "Score Resume" action already uses.
  const scoreJobMatchCandidate = async (job: { historyId: string; jobId: string; resumeId?: string }) => {
    // Safety net behind the greyed-out menu items: never score against a Disabled / Archived JD.
    const lock = jobLockFor(job.jobId);
    if (lock) {
      toast.error(`${lock} — resumes can't be scored against it`);
      return;
    }
    const item = findHistory(job.historyId);
    if (!item) {
      toast.error('Match session not found');
      return;
    }
    const candidates = await loadHistoryCandidates(item);
    const candidate = candidates.find(c => c.resumeId === job.resumeId);
    if (!candidate?.resumeId) {
      toast.error('Resume not found for this candidate');
      return;
    }
    setSelectedHistoryItem(item);
    setSelectedJob(item.jobId);
    await handleSubmitToScoring([candidate.id], { candidates, jobId: item.jobId, jobTitle: item.jobTitle });
  };

  // "Invite Assessment" from the candidate roll-up's per-job list — the same
  // override path the All Resumes bulk invite uses: the recipient is built
  // straight from the row, then the normal assessment picker opens.
  const inviteAssessmentForJobMatch = (
    candidate: { name?: string; email?: string; key: string },
    job: { resumeId?: string; jobId: string },
  ) => {
    if (!canInviteAssessmentFromMatch) {
      return;
    }
    if (!candidate.email) {
      toast.error('Candidate has no email on file');
      return;
    }
    // Create / Send Assessment for THIS row's job — Job Details' popup.
    openCreateSend('assessment', job.jobId, [{
      id: job.resumeId || candidate.key,
      name: candidate.name || 'Candidate',
      email: candidate.email,
      resumeId: job.resumeId,
    }]);
  };

  // "Invite AI Interview" from the same list — scoped to THIS row's job, since
  // an AI interview config belongs to one JD.
  const inviteAIInterviewForJobMatch = (
    candidate: { name?: string; email?: string },
    job: { jobId: string; historyId: string; resumeId?: string },
  ) => {
    if (!canInviteAIInterviewFromMatch) {
      return;
    }
    if (!candidate.email) {
      toast.error('Candidate has no email on file');
      return;
    }
    const item = findHistory(job.historyId);
    if (item) {
      setSelectedHistoryItem(item);
      setSelectedJob(item.jobId);
    }
    // Create / Send AI Interview for THIS row's job — Job Details' popup.
    openCreateSend('interview', job.jobId, [{
      id: job.resumeId || candidate.email,
      name: candidate.name || 'Candidate',
      email: candidate.email,
      resumeId: job.resumeId,
    }]);
  };

  const toggleCandidateChips = (e: React.MouseEvent, rowKey: string) => {
    e.stopPropagation();
    setExpandedJobChips(prev => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey); else next.add(rowKey);
      return next;
    });
  };

  // Match-score badge colours mirror the Scored Resumes match-status pills,
  // banded on the 1-10 rating rather than the raw percentage.
  const candidateScoreBadgeClass = (score: number) => {
    const band = matchBandForRating(toMatchRating(score));
    if (band === 'exact') return 'bg-success-subtle text-success border-success-line';
    if (band === 'partial') return 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/20';
    return 'bg-destructive-subtle text-destructive border-destructive-line';
  };

  // Same three colours as candidateScoreBadgeClass, for the entered-job
  // "Matched Rating" badge — which already carries a 1-10 rank rather than a
  // raw score, so it bands directly instead of going through toMatchRating.
  const rankBadgeClass = (rank: number) => {
    const band = matchBandForRating(rank);
    if (band === 'exact') return 'bg-success-subtle text-success border-success-line';
    if (band === 'partial') return 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/20';
    return 'bg-destructive-subtle text-destructive border-destructive-line';
  };

  const clearCandidateFilters = candidateSearch.reset;

  /* View by Candidates / All Resumes: More Filters opens a popup whose fields
     edit candidateSearch's draft — Apply commits it, closing without Apply
     drops it. Clear all empties just the popup's own fields. */
  const candidateDraft = candidateSearch.draftFilters;
  // Inline, not experienceRangeError(): a call on the hook's values makes the
  // React Compiler treat them as mutable and skip memoizing the queries above.
  const candidateDraftExpError =
    candidateDraft.expMin !== '' && candidateDraft.expMax !== '' && candidateDraft.expMin > candidateDraft.expMax
      ? EXPERIENCE_RANGE_ERROR : null;
  const onCandidateFiltersOpenChange = (open: boolean) => {
    if (!open) candidateSearch.discardDraft();
    setShowCandidateFilters(open);
  };
  const CANDIDATES_POPUP_KEYS = ['multiJob', 'phone', 'dateFrom', 'dateTo', 'expMin', 'expMax', 'scored'] as const;
  const RESUMES_POPUP_KEYS = [
    'job', 'minScore', 'multiJob', 'phone', 'dateFrom', 'dateTo', 'expMin', 'expMax',
    'scored', 'cid', 'jobCode', 'skills', 'uploadedBy', 'uploadedFrom', 'uploadedTo',
    'resumeVersion', 'versionCountMin', 'versionCountMax',
  ] as const;

  // One clear for the whole Matched Jobs list — shared by the panel's "Reset
  // all" and the empty state's button, which used to reset only three of them.
  const clearHistoryFilters = () => {
    historySearch.reset();
  };

  const openHistoryListView = () => {
    setHistoryCurrentPage(1);
    setHistoryPageView('list');
    setHistoryListScrollRequest((request) => request + 1);
  };

  const [showHistoryFilters, setShowHistoryFilters] = useState(false);
  /* View by Job: More Filters opens a popup whose fields edit historySearch's
     draft — Apply commits it, closing without Apply drops it. Clear all
     empties just the popup's own fields (Location / Industry stay inline). */
  const historyDraft = historySearch.draftFilters;
  const onHistoryFiltersOpenChange = (open: boolean) => {
    if (!open) historySearch.discardDraft();
    setShowHistoryFilters(open);
  };
  const HISTORY_POPUP_KEYS = ['matchedBy', 'dateFrom', 'dateTo', 'workMode', 'jobType', 'minMatches', 'location', 'phone', 'expMin', 'expMax'] as const;
  
  const [showMatchingPanel, setShowMatchingPanel] = useState(false);
  const [matchedCandidates, setMatchedCandidates] = useState<MatchedCandidateWithVersions[]>([]);
  const [matchError, setMatchError] = useState<string | null>(null);
  
  const [selectedVersionsCandidate, setSelectedVersionsCandidate] = useState<MatchedCandidateWithVersions | null>(null);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [realVersionsData, setRealVersionsData] = useState<any[]>([]);

  /* Preview — same in-app document viewer used by the Resume Scoring module's
     resume-selection step, opened from a row's ⋮ menu instead of navigating
     away to the full resume-view page. */
  const [previewResume, setPreviewResume] = useState<{ id: string; name: string; fileName?: string } | null>(null);

  // AI match version history — all match runs for one job, not just the latest.
  // Inline expand-in-place under the job card, one open at a time (like the
  // Job Openings list's own version history).
  const [expandedHistoryJobId, setExpandedHistoryJobId] = useState<string | null>(null);
  const [historyVersionsByJob, setHistoryVersionsByJob] = useState<Record<string, AIMatchSessionVersion[]>>({});
  // The JD lineage behind each history key — every version's own id, number,
  // title and status. Older versions aren't in `jobs` (it only holds each
  // job's current row), so the results page reads their title/version here.
  const [lineageByJob, setLineageByJob] = useState<Record<string, JDLineageVersion[]>>({});
  const rescoreReview = useRescoreReview();
  const [loadingHistoryJobId, setLoadingHistoryJobId] = useState<string | null>(null);
  const [failedHistoryJobId, setFailedHistoryJobId] = useState<string | null>(null);

  /**
   * @param historyKey The human JD-xxx code — cache/state key, shared by every
   *   republished version of this job.
   * @param anyRowId Any row id belonging to that job's lineage (the card's own
   *   `item.jobId` is enough) — used to look up every other version's id, since
   *   AI match sessions are tied to whichever row was active when the run
   *   happened, not to the JD-xxx code.
   */
  const loadAIMatchVersionHistory = async (historyKey: string, anyRowId: string) => {
    setFailedHistoryJobId(current => current === historyKey ? null : current);
    setLoadingHistoryJobId(historyKey);
    try {
      // A republish forks the JD into a new row with its own id, so a job's
      // match history is scattered across every row in its lineage, not just
      // the current one.
      const listFor = (id: string) =>
        aiMatchService.listSessions({ jd_id: id, page_size: 100 }).catch(() => ({ items: [], total: 0, page: 1, page_size: 100 }));
      // This row's own sessions are needed whatever the lineage says, so they
      // are asked for beside the lineage instead of after it (one round trip
      // less; a single-version job needs nothing more).
      const ownListP = listFor(anyRowId);
      let lineageIds: string[];
      try {
        const lineage = await jdService.getLineageVersions(anyRowId);
        lineageIds = lineage.length ? lineage.map(v => v.id) : [anyRowId];
        if (lineage.length) setLineageByJob(prev => ({ ...prev, [historyKey]: lineage }));
      } catch (error) {
        console.warn('Failed to load JD lineage for version history:', anyRowId, error);
        lineageIds = [anyRowId];
      }
      if (!lineageIds.includes(anyRowId)) lineageIds.push(anyRowId);

      const sessionLists = await Promise.all(
        lineageIds.map(id => (id === anyRowId ? ownListP : listFor(id)))
      );
      const allSessions = sessionLists.flatMap(list => list.items || []);

      // listSessions returns each session with results: [] — the scores this
      // table shows only exist on the single-session record. All of them come
      // back from ONE POST /ai-match/sessions/batch (chunks of 200); a session
      // the batch could not answer falls back to its own GET, as before.
      const batched = new Map<string, AIMatchSessionResponse>();
      try {
        const ids = allSessions.map(session => session.id);
        for (let i = 0; i < ids.length; i += 200) {
          const map = await aiMatchService.getSessionsBatch(ids.slice(i, i + 200));
          map.forEach((value, id) => batched.set(id, value.session));
        }
      } catch (error) {
        console.warn('AI match session batch failed, fetching one by one:', error);
      }
      const hydratedSessions = await Promise.all(
        allSessions.map(async (session) => {
          const fromBatch = batched.get(session.id);
          if (fromBatch) return fromBatch;
          try {
            const { session: fullSession } = await aiMatchService.getSession(session.id);
            return fullSession;
          } catch (error) {
            console.warn('Failed to load AI match session detail:', session.id, error);
            return session;
          }
        })
      );
      setHistoryVersionsByJob(prev => ({ ...prev, [historyKey]: buildAIMatchVersions(hydratedSessions, jdVersionOf) }));
    } catch (error) {
      console.error('Failed to load AI match version history:', error);
      setFailedHistoryJobId(historyKey);
    } finally {
      setLoadingHistoryJobId(current => current === historyKey ? null : current);
    }
  };

  /**
   * Best-effort version rows for "View Versions"' FIRST paint, built entirely
   * from data already in memory — no request. `allMatchSessions` is the raw,
   * un-collapsed reply from the same /ai-match/sessions call `matchHistory`
   * itself comes from, and every field `AIMatchVersionHistoryTable` reads off
   * `session` (`total_matches`, `created_at`, `jd_id`) is already present on
   * those summary records — unlike the full hydration `loadAIMatchVersionHistory`
   * does, nothing here needs `session.results`.
   *
   * `loadAIMatchVersionHistory` still runs every time regardless (see
   * `toggleAIMatchVersionHistory`) and overwrites `historyVersionsByJob` the
   * moment it resolves — this is only ever a head start, corrected the moment
   * the authoritative, fully-hydrated fetch lands (that fetch is also what the
   * "Match History" modal's Exact/Partial/No-Match roll-up depends on, so it
   * can't be skipped, only no longer blocking this table's first paint).
   */
  /** A JD record's real lineage version, so the version rows read v1/v2 as
   *  the Job Descriptions page does rather than in order of first match. */
  const jdVersionOf = (jdId: string): number | undefined =>
    jobs.find(j => j.id === jdId)?.currentVersion;

  const getOptimisticAIMatchVersions = (historyKey: string): AIMatchSessionVersion[] => {
    const lineageIds = new Set(jobs.filter(j => j.jobId === historyKey).map(j => j.id));
    const knownSessions = allMatchSessions.filter(s => s.jd_id && lineageIds.has(s.jd_id));
    return buildAIMatchVersions(knownSessions, jdVersionOf);
  };

  /** History key (JD-xxx code) for any JD row id — including an older
   *  version that's only known through a loaded lineage. Falls back to the
   *  id itself, the same fallback the job list rows use. */
  const historyKeyForJd = (jdId: string): string =>
    jobs.find(j => j.id === jdId)?.jobId
    || Object.keys(lineageByJob).find(key => lineageByJob[key].some(v => v.id === jdId))
    || jdId;

  // The results page's version dropdown reads the same per-job version cache
  // as "View Versions" and the history popup — load it when a job's results
  // open and it isn't cached yet. Waits for `jobs` so the key is the JD code,
  // and doesn't retry a key that just failed.
  useEffect(() => {
    if (viewMode !== 'results' || !selectedJob || jobs.length === 0) return;
    const key = historyKeyForJd(selectedJob);
    if (historyVersionsByJob[key] || loadingHistoryJobId === key || failedHistoryJobId === key) return;
    // A fetch, not derived state — its setState calls land after the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAIMatchVersionHistory(key, selectedJob);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, selectedJob, jobs, lineageByJob, historyVersionsByJob, loadingHistoryJobId, failedHistoryJobId]);

  /* Opened per ROW (`rowId`, the history item's own id), not per job: several
     rows can share one `historyKey` — versions of the same job, or rows whose
     job isn't in the loaded list — and keying the open state on it opened every
     one of them at once. The versions themselves are still fetched and cached
     per job (`historyKey`), so rows of one job share the data, not the toggle. */
  const toggleAIMatchVersionHistory = (historyKey: string, anyRowId: string, rowId: string) => {
    const opening = expandedHistoryJobId !== rowId;
    setExpandedHistoryJobId(opening ? rowId : null);
    if (opening && !historyVersionsByJob[historyKey]) void loadAIMatchVersionHistory(historyKey, anyRowId);
  };

  // Match History popup — one job's whole lineage of match runs, with the
  // Exact/Partial/No Match roll-up on top. Reuses the same
  // `historyVersionsByJob` fetch as "View Versions" (each version's `session`
  // there already carries its full `results`), so opening the popup for a job
  // whose versions are already expanded costs no extra request.
  const [matchHistoryModal, setMatchHistoryModal] = useState<{ item: MatchHistory; historyKey: string } | null>(null);
  // Live — every change narrows the table immediately, no Apply step. Fresh
  // on every open so a filter set for one job doesn't leak into the next.
  const [historyModalFilter, setHistoryModalFilter] = useState<MatchHistoryModalFilters>(EMPTY_HISTORY_MODAL_FILTERS);
  // Which version the popup's Rating Breakdown donut shows — 'all', or a
  // version number ('1' – '5'). Fresh on every open, like the filters.
  const [historyBreakdownVersion, setHistoryBreakdownVersion] = useState<string>('all');
  // Results page Export — opens the shared CSV / Excel picker first.
  const [showCandidateExportModal, setShowCandidateExportModal] = useState(false);
  const openMatchHistoryModal = (item: MatchHistory, historyKey: string) => {
    setMatchHistoryModal({ item, historyKey });
    setHistoryModalFilter(EMPTY_HISTORY_MODAL_FILTERS);
    setHistoryBreakdownVersion('all');
    if (!historyVersionsByJob[historyKey]) void loadAIMatchVersionHistory(historyKey, item.jobId);
  };

  // Score preview — the shared Score Resume dialog (candidates, versions,
  // the job fixed to this match's JD) shown before a batch starts.
  const [scoringReview, setScoringReview] = useState<{
    jobId: string;
    jobTitle: string;
    candidates: MatchedCandidateWithVersions[];
    /** Bulk callers: clears their selection once the batch actually started. */
    onStarted?: () => void;
  } | null>(null);
  /* Back from Usage & Quotas (the Resume Scoring popup's Add-ons): reopen the
     review on the same job and candidates, as far as it had got. The bulk
     caller's onStarted (clear its selection) cannot travel. */
  const [scoringRestore, setScoringRestore] = useState<ScoringUnitsRestore | undefined>(undefined);
  useScoringUnitsReturn('ai-talent-match', (h) => {
    const saved = h.payload as { jobId: string; jobTitle: string; candidates: MatchedCandidateWithVersions[] } | undefined;
    if (!saved?.jobId || !saved.candidates?.length) return;
    setScoringRestore(h.restore);
    setScoringReview({ jobId: saved.jobId, jobTitle: saved.jobTitle, candidates: saved.candidates });
  });
  // App-wide scoring progress popup — scoring started here is tracked there.
  const scoringProgress = useScoringProgress();
  // Batches started from this page, until they settle — then the Scored
  // status is reloaded in place (the effect after the scored-ids fetch).
  const myScoringBatches = useRef<Set<string>>(new Set());
  const [scoredRefreshTick, setScoredRefreshTick] = useState(0);

  const [showVersionSelectForScoring, setShowVersionSelectForScoring] = useState(false);
  const [scoringCandidate, setScoringCandidate] = useState<MatchedCandidateWithVersions | null>(null);
  const [scoringVersions, setScoringVersions] = useState<any[]>([]);
  const [historyCandidatesById, setHistoryCandidatesById] = useState<Record<string, MatchedCandidateWithVersions[]>>({});
  const [loadingHistorySessionId, setLoadingHistorySessionId] = useState<string | null>(null);
  // Sessions whose candidate fetch failed. Kept separate from
  // `historyCandidatesById` so a failure never gets cached as "0 candidates" —
  // opening that job later still retries — but "Top Match Rating"/"Top
  // Matching Jobs" (via `topStatsReady`) need to know a session is done being
  // waited on even when it errored, or a single failed fetch would leave
  // those tiles on their loading skeleton forever.
  const [failedHistorySessionIds, setFailedHistorySessionIds] = useState<Set<string>>(new Set());

  const [scoredResumeIds, setScoredResumeIds] = useState<Set<string>>(new Set());
  // Scored resume IDs across all JDs — used by the cross-job candidate roll-up.
  const [allScoredResumeIds, setAllScoredResumeIds] = useState<Set<string>>(new Set());
  // The same scores keyed by JD (version) id — `null` until loaded.
  const [scoredResumeIdsByJd, setScoredResumeIdsByJd] = useState<Map<string, Map<string, string>> | null>(null);
  /* A scored candidate's full score (Resume Scoring's scorecard data), per JD
     (version) id, keyed by score id — loaded once per job on first need: an
     inline score summary opened, or the scorecard page opened. */
  const [scoreDetailsByJd, setScoreDetailsByJd] = useState<Record<string, Record<string, any>>>({});
  const scoreDetailRequests = useRef<Map<string, Promise<Record<string, any>>>>(new Map());
  const ensureScoreDetails = (jdId: string, jobTitle: string): Promise<Record<string, any>> => {
    if (scoreDetailsByJd[jdId]) return Promise.resolve(scoreDetailsByJd[jdId]);
    const inFlight = scoreDetailRequests.current.get(jdId);
    if (inFlight) return inFlight;
    const request = (async () => {
      const byId: Record<string, any> = {};
      try {
        const PAGE_SIZE = 100;
        let page = 1;
        // Every page — a job can have more than one page of scores.
        while (page <= 50) {
          const res: any = await jdService.getScoredResumes(jdId, { page_size: PAGE_SIZE, page, sort_by: 'latest' });
          const items: any[] = res?.items || [];
          items.forEach(it => { if (it?.id) byId[it.id] = toScoredResumeDetail(it, jobTitle); });
          if (items.length < PAGE_SIZE || Object.keys(byId).length >= (res?.total ?? 0)) break;
          page += 1;
        }
      } catch (error) {
        console.error('[AITalentMatch] Failed to load score details:', error);
        showErrorToast(error, "Couldn't load the score details", { id: `ai-match-score-details-${jdId}` });
      } finally {
        scoreDetailRequests.current.delete(jdId);
      }
      setScoreDetailsByJd(prev => ({ ...prev, [jdId]: byId }));
      return byId;
    })();
    scoreDetailRequests.current.set(jdId, request);
    return request;
  };
  // Inline score summaries opened, by `${jdId}::${scoreId}`.
  const [expandedScoreKeys, setExpandedScoreKeys] = useState<Set<string>>(new Set());
  const toggleScoreSummary = (jdId: string, jobTitle: string, scoreId: string) => {
    const key = `${jdId}::${scoreId}`;
    if (!expandedScoreKeys.has(key)) void ensureScoreDetails(jdId, jobTitle);
    setExpandedScoreKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else return new Set([key]);
      return next;
    });
  };
  /* The full scorecard (Resume Scoring's candidate page), opened IN this page
     so the trail stays Dashboard › AI Talent Match › <job> › <candidate>.
     It lives in the URL (`scorecard_jd` + `score_id`), so Back closes it and
     a refresh reopens it. Prev / Next walk the list it was opened from —
     kept in sessionStorage so they survive a refresh too. */
  const scorecardJd = searchParams.get(SCORECARD_JD_PARAM);
  const scorecardScoreId = searchParams.get(SCORECARD_SCORE_PARAM);
  const jobTitleOf = (jdId: string) =>
    jobs.find(j => j.id === jdId)?.title || findHistoryByJd(jdId)?.jobTitle || '';
  const scoreDetailView = scorecardJd && scorecardScoreId
    ? { jdId: scorecardJd, scoreId: scorecardScoreId, jobTitle: jobTitleOf(scorecardJd) }
    : null;
  const [scoreNavList, setScoreNavList] = useState<ScoreRef[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(SCORECARD_NAV_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter((r: any) => r?.jdId && r?.scoreId) : [];
    } catch {
      return [];
    }
  });
  // Opened from the list in this visit (Back returns to it), or landed on
  // directly (refresh / shared link — close replaces the URL instead).
  const scorecardOpenedHereRef = useRef(false);
  const scorecardUrl = (ref: ScoreRef | null) => {
    const url = new URL(window.location.href);
    if (ref) {
      url.searchParams.set(SCORECARD_JD_PARAM, ref.jdId);
      url.searchParams.set(SCORECARD_SCORE_PARAM, ref.scoreId);
    } else {
      url.searchParams.delete(SCORECARD_JD_PARAM);
      url.searchParams.delete(SCORECARD_SCORE_PARAM);
    }
    return url.pathname + url.search;
  };
  /** Open a scorecard; `nav` is the list Prev / Next step through. */
  const openScoreDetail = (jdId: string, jobTitle: string, scoreId: string, nav?: ScoreRef[]) => {
    void ensureScoreDetails(jdId, jobTitle);
    const list = nav && nav.some(r => r.jdId === jdId && r.scoreId === scoreId) ? nav : [{ jdId, scoreId }];
    setScoreNavList(list);
    try { sessionStorage.setItem(SCORECARD_NAV_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    scorecardOpenedHereRef.current = true;
    router.push(scorecardUrl({ jdId, scoreId }), { scroll: false });
    try { window.scrollTo({ top: 0 }); } catch { /* ignore */ }
  };
  /** Prev / Next and the Version dropdown: move in place (one Back still returns to the list). */
  const moveScoreDetail = (ref: ScoreRef) => {
    void ensureScoreDetails(ref.jdId, jobTitleOf(ref.jdId));
    router.replace(scorecardUrl(ref), { scroll: false });
    try { window.scrollTo({ top: 0 }); } catch { /* ignore */ }
  };
  const closeScoreDetail = () => {
    if (scorecardOpenedHereRef.current) {
      scorecardOpenedHereRef.current = false;
      router.back();
    } else {
      router.replace(scorecardUrl(null), { scroll: false });
    }
  };
  // Landed on a scorecard URL (refresh / Back-Forward): load its job's scores.
  useEffect(() => {
    if (!scorecardJd || !scorecardScoreId) return;
    if (scoreDetailsByJd[scorecardJd]) return;
    void ensureScoreDetails(scorecardJd, jobTitleOf(scorecardJd));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scorecardJd, scorecardScoreId]);

  /** Under a scored candidate's row: Resume Scoring's own scored-resumes
   *  table (its compact View by Job form), with this candidate's scores for
   *  this job — one row per resume version scored. A row opens its scorecard
   *  here, on this page's trail. */
  const renderScoreSummary = (jdId: string, jobTitle: string, scoreId: string, nav?: ScoreRef[]) => {
    const byId = scoreDetailsByJd[jdId];
    const detail = byId?.[scoreId];
    if (!detail) {
      return byId ? (
        <p className="tf-body-muted">Score details aren't available for this candidate.</p>
      ) : (
        <MatchTableSkeleton cols={['w-6', 'w-32', 'w-24', 'w-20', 'w-16']} rows={1} />
      );
    }
    const rows = Object.values(byId)
      .filter((r: any) => r.resumeId && r.resumeId === detail.resumeId)
      .sort((a: any, b: any) => new Date(b.scoredDate).getTime() - new Date(a.scoredDate).getTime());
    return (
      <ScoredResumesTable
        key={`${jdId}-${scoreId}`}
        compact
        hideSelectionBar
        hideMatchStatusFilter
        title=""
        resumes={rows as any}
        jobTitle={jobTitle}
        jobId={jdId}
        jobCode={jobs.find(j => j.id === jdId)?.jobId}
        enableInternalAIInterviewInvite
        /* Row Invite -> Create / Send for this job — Job Details' popup. */
        onOpenInviteDialog={(kind, candidates, _fromSelection, clearSelection) => openCreateSend(kind, jdId, candidates, jobTitle, clearSelection)}
        onViewCandidate={(r: any) => openScoreDetail(jdId, jobTitle, r.id, nav)}
        // The row above already names the candidate and the job.
        hiddenColumnIds={['candidateName', 'jdId', 'jobTitle', 'jobVersion']}
      />
    );
  };

  /** The score id of `resumeId` against JD `jdId`, or undefined when it was
   *  never scored for that job. Tolerates a non-Map entry (state kept across
   *  a dev hot reload from an older shape) instead of throwing mid-render. */
  const scoreIdFor = (jdId: string, resumeId?: string): string | undefined => {
    if (!resumeId) return undefined;
    const entry: unknown = scoredResumeIdsByJd?.get(jdId);
    return entry instanceof Map ? (entry.get(resumeId) as string | undefined) : undefined;
  };

  // Persist + restore the Matched Jobs list scroll position and view state
  // (two-step view, filters, search, pagination) so returning from a detail
  // page lands the user where they left off instead of a reset list. Scroll is
  // only tracked while the history list is mounted (viewMode === 'history').
  const rootRef = useScrollRestoration<HTMLElement>('ai-talent-match', viewMode === 'history' && landingReady, [historyPageView]);
  /* The job whose results are on screen (null off the results view), saved with
     `currentPage`. The restore parks the saved one here until the results view
     settles; then a different job starts on page 1 instead of the old page. */
  const resultsHistoryId = viewMode === 'results' ? (selectedHistoryItem?.id ?? null) : null;
  const resultsSavedJobRef = useRef<string | null | undefined>(undefined);
  const listStateRestored = useListStatePersistence(
    'ai-talent-match',
    {
      historySearchQuery, historyDateFrom, historyDateTo,
      historyFilterPhone, historyFilterLocation, historyFilterExpMin, historyFilterExpMax,
      historyFilterMinMatches, historySortBy, historySortOrder,
      historyJobLocation, historyIndustry, historyMatchedBy, historyWorkMode, historyJobType,
      historyCurrentPage, historyItemsPerPage,
      candidateSearchQuery, candidateFilterLocation, candidateFilterJob,
      candidateFilterMinScore, candidateFilterMultiJob, candidateFilterPhone,
      candidateFilterExpMin, candidateFilterExpMax,
      candidateFilterDateFrom, candidateFilterDateTo,
      candidateSortBy, candidateSortOrder,
      candidateCurrentPage, candidateItemsPerPage, resumeCurrentPage, resumeItemsPerPage,
      searchQuery, filterRatingBand, filterScored,
      filterExperienceMin, filterExperienceMax, sortBy,
      filterCandidateId, filterUploadedBy, filterResumeVersion, filterUploadDateFrom, filterUploadDateTo,
      currentPage, itemsPerPage,
      // Which job's results `currentPage` belongs to — a different job opened
      // on return starts on page 1 (see resultsSavedJobRef below).
      resultsHistoryId,
      // The cards -> list/candidates drill-in. Without it the view reset to the
      // stat cards and the list the user had been reading was simply gone.
      historyPageView,
      // The Rating-10 / 9-7 / Below 7 pill, and the list/grid toggles.
      candidateRatingBand, resultsDisplayMode, matchDisplayMode, jobListDisplayMode,
    },
    (s) => {
      // Layout choices are harmless to restore from any entry point.
      if (typeof s.historyItemsPerPage === 'number') setHistoryItemsPerPage(s.historyItemsPerPage);
      if (typeof s.itemsPerPage === 'number') setItemsPerPage(s.itemsPerPage);
      if (s.resultsDisplayMode === 'list' || s.resultsDisplayMode === 'grid') setResultsDisplayMode(s.resultsDisplayMode);
      if (s.matchDisplayMode === 'list' || s.matchDisplayMode === 'grid') setMatchDisplayMode(s.matchDisplayMode);
      if (s.jobListDisplayMode === 'list' || s.jobListDisplayMode === 'grid') setJobListDisplayMode(s.jobListDisplayMode);

      // The open view (Matched Jobs / View by Candidates / All Resumes) and its
      // rating pill. A view that is switched off lands on its nearest one still shown.
      if (s.historyPageView === 'cards') setHistoryPageView('list');
      else if (s.historyPageView === 'resumes') setHistoryPageView(SHOW_ALL_RESUMES_VIEW ? 'resumes' : 'candidates');
      else if (s.historyPageView === 'list' || s.historyPageView === 'candidates') setHistoryPageView(s.historyPageView);
      const band = s.candidateRatingBand;
      if (band === 'exact' || band === 'partial' || band === 'no_match' || band === null) {
        setCandidateRatingBand(band as 'exact' | 'partial' | 'no_match' | null);
      }

      // Search, filters, sort and page come back on every return — from a
      // resume, scoring, another module or the sidebar — so the list reads
      // exactly as it was left (sessionStorage: this tab only). An explicit
      // job deep link still opens that job (the URL effect below); its results
      // page is only kept when it is the same job (resultsSavedJobRef).
      if (typeof s.historySearchQuery === 'string') historySearch.setQuery(s.historySearchQuery);
      historySearch.setFilters({
        dateFrom: typeof s.historyDateFrom === 'string' ? s.historyDateFrom : '',
        dateTo: typeof s.historyDateTo === 'string' ? s.historyDateTo : '',
        phone: typeof s.historyFilterPhone === 'string' ? s.historyFilterPhone : '',
        location: typeof s.historyFilterLocation === 'string' ? s.historyFilterLocation : '',
        expMin: typeof s.historyFilterExpMin === 'number' ? s.historyFilterExpMin : '',
        expMax: typeof s.historyFilterExpMax === 'number' ? s.historyFilterExpMax : '',
        minMatches: typeof s.historyFilterMinMatches === 'number' ? s.historyFilterMinMatches : '',
        jobLocation: typeof s.historyJobLocation === 'string' ? s.historyJobLocation : '',
        industry: typeof s.historyIndustry === 'string' ? s.historyIndustry : '',
        matchedBy: typeof s.historyMatchedBy === 'string' ? s.historyMatchedBy : '',
        workMode: typeof s.historyWorkMode === 'string' ? s.historyWorkMode : '',
        jobType: typeof s.historyJobType === 'string' ? s.historyJobType : '',
      });
      if (isJobSortKey(s.historySortBy)) setHistorySortBy(s.historySortBy);
      if (s.historySortOrder === 'asc' || s.historySortOrder === 'desc') setHistorySortOrder(s.historySortOrder);
      if (typeof s.historyCurrentPage === 'number') setHistoryCurrentPage(s.historyCurrentPage);
      if (typeof s.candidateSearchQuery === 'string') candidateSearch.setQuery(s.candidateSearchQuery);
      candidateSearch.setFilters({
        ...CANDIDATE_FILTERS_INITIAL,
        location: typeof s.candidateFilterLocation === 'string' ? s.candidateFilterLocation : 'all',
        job: typeof s.candidateFilterJob === 'string' ? s.candidateFilterJob : 'all',
        minScore: typeof s.candidateFilterMinScore === 'number' ? s.candidateFilterMinScore : 0,
        multiJob: typeof s.candidateFilterMultiJob === 'boolean' ? s.candidateFilterMultiJob : false,
        phone: typeof s.candidateFilterPhone === 'string' ? s.candidateFilterPhone : '',
        expMin: typeof s.candidateFilterExpMin === 'number' ? s.candidateFilterExpMin : '',
        expMax: typeof s.candidateFilterExpMax === 'number' ? s.candidateFilterExpMax : '',
        dateFrom: typeof s.candidateFilterDateFrom === 'string' ? s.candidateFilterDateFrom : '',
        dateTo: typeof s.candidateFilterDateTo === 'string' ? s.candidateFilterDateTo : '',
      });
      if (CANDIDATE_SORT_KEYS.includes(s.candidateSortBy)) setCandidateSortBy(s.candidateSortBy);
      if (s.candidateSortOrder === 'asc' || s.candidateSortOrder === 'desc') setCandidateSortOrder(s.candidateSortOrder);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (s.filterRatingBand === 'all' || s.filterRatingBand === 'exact' || s.filterRatingBand === 'partial' || s.filterRatingBand === 'no_match') setFilterRatingBand(s.filterRatingBand);
      if (typeof s.filterExperienceMin === 'number' || s.filterExperienceMin === '') setFilterExperienceMin(s.filterExperienceMin as number | '');
      if (typeof s.filterExperienceMax === 'number' || s.filterExperienceMax === '') setFilterExperienceMax(s.filterExperienceMax as number | '');
      if (s.sortBy === 'rank' || s.sortBy === 'name' || s.sortBy === 'score' || s.sortBy === 'experience') setSortBy(s.sortBy);
      if (typeof s.filterCandidateId === 'string') setFilterCandidateId(s.filterCandidateId);
      if (typeof s.filterUploadedBy === 'string') setFilterUploadedBy(s.filterUploadedBy);
      if (typeof s.filterResumeVersion === 'string') setFilterResumeVersion(s.filterResumeVersion);
      if (typeof s.filterUploadDateFrom === 'string') setFilterUploadDateFrom(s.filterUploadDateFrom);
      if (typeof s.filterUploadDateTo === 'string') setFilterUploadDateTo(s.filterUploadDateTo);
      if (typeof s.resultsHistoryId === 'string' || s.resultsHistoryId === null) resultsSavedJobRef.current = s.resultsHistoryId;
      if (typeof s.currentPage === 'number') setCurrentPage(s.currentPage);
      // Pages last: useListSearch's setQuery / setFilters above reset them.
      if (typeof s.candidateItemsPerPage === 'number') setCandidateItemsPerPage(s.candidateItemsPerPage);
      if (typeof s.resumeItemsPerPage === 'number') setResumeItemsPerPage(s.resumeItemsPerPage);
      if (typeof s.candidateCurrentPage === 'number') setCandidateCurrentPage(s.candidateCurrentPage);
      if (typeof s.resumeCurrentPage === 'number') setResumeCurrentPage(s.resumeCurrentPage);
    },
  );

  // Query and filter changes reset the page via the hook's `onChange`; sorting
  // does not go through the hook, so it still needs its own reset — but not
  // when the restore above puts the saved sort back (see the hook).
  useResetPageOnChange([historySortBy, historySortOrder], () => setHistoryCurrentPage(1), listStateRestored);
  useResetPageOnChange(
    [candidateSortBy, candidateSortOrder],
    () => { setCandidateCurrentPage(1); setResumeCurrentPage(1); },
    listStateRestored,
  );

  // The candidate roll-up is a server-paged query (candList above) that runs
  // whenever that view is open — restored, prefetched or clicked alike — so
  // the old build/prefetch/rebuild effects are gone.

  useEffect(() => {
    if (historyListScrollRequest === 0) return;
    if (historyPageView !== 'list' && historyPageView !== 'candidates' && historyPageView !== 'resumes') return;
    // For the candidate/resume roll-ups, wait until the rows are in —
    // scrolling to a spinner would land the user above the list once it renders.
    if ((historyPageView === 'candidates' || historyPageView === 'resumes') && loadingCandidateRows) return;

    const frame = window.requestAnimationFrame(() => {
      historyListSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [historyListScrollRequest, historyPageView, loadingCandidateRows]);

  // Fetch scored resumes when viewing details or results for a JD
  useEffect(() => {
    const jobId = selectedHistoryItem?.jobId || (viewMode === 'results' ? selectedJob : '');
    if (!jobId) {
      setScoredResumeIds(new Set());
      return;
    }
    const fetchScored = async () => {
      try {
        const allItems: any[] = [];
        let page = 1;
        while (true) {
          const response = await jdService.getScoredResumes(jobId, { page_size: 100, page });
          allItems.push(...(response.items || []));
          if (allItems.length >= (response.total || 0) || (response.items || []).length < 100) break;
          page++;
        }
        const ids = new Set<string>(
          allItems.map((r: any) => r.resume_id).filter(Boolean)
        );
        setScoredResumeIds(ids);
      } catch (e) {
        setScoredResumeIds(new Set());
      }
    };
    fetchScored();
  }, [selectedHistoryItem, selectedJob, viewMode, scoredRefreshTick]);

  /* Scoring started here no longer leaves the page, so once a batch it
     started settles (or is dismissed from the popup), reload every "Scored"
     source — the per-job map behind View by Job's Scored Status / "N of M
     scored", the tenant-wide set, the open job's set and the cached
     scorecards — so the rows flip to Scored in place. */
  useEffect(() => {
    if (myScoringBatches.current.size === 0) return;
    const jobsById = new Map(scoringProgress.activeScoringJobs.map(j => [j.jobId, j]));
    const settled = Array.from(myScoringBatches.current).filter(id => {
      const job = jobsById.get(id);
      return !job || (job.queued === 0 && job.processing === 0);
    });
    if (settled.length === 0) return;
    settled.forEach(id => myScoringBatches.current.delete(id));
    // The paged lists carry their own scored flags — re-read them.
    jobsList.refresh();
    candList.refresh();
    scoreDetailRequests.current.clear();
    setScoreDetailsByJd({});
    setScoredRefreshTick(t => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoringProgress.activeScoringJobs]);

  useEffect(() => {
    const hydrateSelectedHistory = async () => {
      if (viewMode === 'results' && selectedJob && matchedCandidates.length === 0) {
        const historyItem = findHistoryByJd(selectedJob);
        if (!historyItem || historyItem.totalMatches <= 0) return;

        const candidates = await loadHistoryCandidates(historyItem);
        setMatchedCandidates(candidates);
        setSelectedHistoryItem({
          ...historyItem,
          matchedCandidates: candidates,
        });
      }
    };

    hydrateSelectedHistory();
  }, [viewMode, selectedHistoryItem, selectedJob, matchedCandidates.length, matchHistory, knownSessions, historyCandidatesById]);

  const handleAttachmentsClick = async (candidate: MatchedCandidateWithVersions) => {
    if (!candidate.resumeId) {
      toast.error('Resume ID not found');
      return;
    }

    setSelectedVersionsCandidate(candidate);
    setLoadingVersions(true);
    setRealVersionsData([]);

    try {
      console.log('[Attachments] Fetching versions for resume:', candidate.resumeId);
      const response = await resumeService.getVersions(candidate.resumeId);
      console.log('[Attachments] API Response:', response);

      // API returns array directly from response.data (resumeService already extracts .data)
      let versions = Array.isArray(response) ? response : [];

      // If no versions returned, create a default version from the candidate info
      if (versions.length === 0) {
        versions = [{
          id: candidate.resumeId,
          version: 1,
          file_name: `${candidate.name.replace(/\s+/g, '_')}_Resume.pdf`,
          created_at: candidate.uploadDate || new Date().toISOString(),
          uploaded_by_name: candidate.uploadedByName || 'System',
          file_size_kb: null,
        }];
      } else {
        versions.sort((a: any, b: any) => (b.version || 0) - (a.version || 0));
      }

      console.log('[Attachments] Versions:', versions);
      setRealVersionsData(versions);
    } catch (error) {
      console.error('[Attachments] Failed to fetch resume versions:', error);
      // On error, show the candidate's resume as version 1
      setRealVersionsData([{
        id: candidate.resumeId,
        version: 1,
        file_name: `${candidate.name.replace(/\s+/g, '_')}_Resume.pdf`,
        created_at: candidate.uploadDate || new Date().toISOString(),
        uploaded_by_name: candidate.uploadedByName || 'System',
        file_size_kb: null,
      }]);
    } finally {
      setLoadingVersions(false);
    }
  };

  useEffect(() => {
    // Skip if we're in an active matching session
    if (isMatchingInProgress.current) { popNavRef.current = false; return; }
    if (popNavRef.current) {
      popNavRef.current = false;
      userChangedView.current = false;
      handledUrlKeyRef.current = '';
      // Back / Forward to the plain address: the matched-jobs list.
      if (!searchParams.get('jdId') && searchParams.get('view') !== 'new') {
        setShowMatchingPanel(false);
        setMatchError(null);
        setViewMode('history');
        return;
      }
    }
    // Skip if user manually changed the view (prevents resetting after clicking View Details)
    if (userChangedView.current) {
      userChangedView.current = false; // Reset for next time
      return;
    }

    const urlJdId = searchParams.get('jdId');
    const urlView = searchParams.get('view');

    const sessionJobId = sessionStorage.getItem('preselectedJobId');
    const showResultsOnly = sessionStorage.getItem('showResultsOnly') === 'true';

    const preselectedJobId = urlJdId || sessionJobId;

    if (!preselectedJobId) {
      handledUrlKeyRef.current = '';
      // `?view=new` opens the job picker directly (JD creation's "Select Job"
      // crumb / back link, and a refresh of the picker). It stays on the URL
      // while the picker is open and comes off when the picker is left (the
      // effect below), so a later re-run can't pull the recruiter back to it.
      if (urlView === 'new') {
        setViewMode('new');
      }
      return;
    }
    const urlKey = `${urlJdId ?? ''}|${urlView ?? ''}`;
    if (!sessionJobId && urlJdId && handledUrlKeyRef.current === urlKey) return;
    // Wait for the route's JD list (loaded on demand — the landing doesn't need it).
    if (!jobsLoaded) {
      onRequestJobs?.();
      return;
    }
    // Results for a job that isn't on the loaded page: fetch that one job first.
    const wantsResults = urlView === 'results' || urlView === 'details' || showResultsOnly;
    if (wantsResults && !findHistoryByJd(preselectedJobId) && deepLinkLookups[preselectedJobId] !== 'done') {
      lookUpJobByJd(preselectedJobId);
      return;
    }

    if (sessionJobId) {
      sessionStorage.removeItem('preselectedJobId');
      sessionStorage.removeItem('showResultsOnly');
    }

    handledUrlKeyRef.current = urlKey;
    setSelectedJob(preselectedJobId);

    // Determine view based on URL param or sessionStorage flag. `view=details`
    // is folded in here too — Match Details was never a different page, just
    // a different breadcrumb hop onto this same results view, and a couple of
    // external pages (e.g. resume-view's "back to AI Talent Match" crumb)
    // still link with `view=details`, so it stays a harmless alias rather
    // than a dead link.
    const shouldShowResults = urlView === 'results' || urlView === 'details' || showResultsOnly;
    const isMatching = urlView === 'matching';

    if (isMatching) {
      isMatchingInProgress.current = true;
      setSelectedHistoryItem(null);
      setSelectedCandidates([]);
      setMatchedCandidates([]);
      setMatchError(null);
      setViewMode('matching');
      void startUrlMatch(preselectedJobId);
      return;
    } else if (shouldShowResults) {
      // User clicked "AI Talent Match Results" - show existing results or empty state
      const existingMatch = findHistoryByJd(preselectedJobId);

      if (existingMatch) {
        const existingCandidates = getResolvedHistoryCandidates(existingMatch);
        setSelectedHistoryItem(existingMatch);
        setMatchedCandidates(existingCandidates);
        setViewMode('results');
      } else {
        // No results in history - but don't clear matchedCandidates if we just completed a match
        // (matchHistory prop is stale until page refresh, but matchedCandidates state has fresh results)
        setViewMode('results');
        // Only clear if we don't already have results in state (avoids clearing just-completed match results)
        setMatchedCandidates(prev => prev.length > 0 ? prev : []);
      }

      if (!urlJdId) {
        updateUrlParams({ jdId: preselectedJobId, view: 'results' });
      }
    } else {
      // User clicked "AI Talent Match" - ALWAYS run new match (ignore history)
      setViewMode('new');

      if (!urlJdId) {
        updateUrlParams({ jdId: preselectedJobId, view: 'matching' });
      }

      setTimeout(() => {
        void startUrlMatch(preselectedJobId);
      }, 300);
    }
  }, [jobs, jobsLoaded, matchHistory, knownSessions, deepLinkLookups, searchParams]);

  // Run AI Match / results / matching need the JD picker list; the landing doesn't.
  useEffect(() => {
    if (viewMode !== 'history' && !jobsLoaded) onRequestJobs?.();
  }, [viewMode, jobsLoaded, onRequestJobs]);

  /* The job picker (viewMode 'new') is named on the URL by `?view=new`: every
     way into it pushes that address and every way out pushes another, so
     Back / Forward and a refresh land on it. (It used to be patched in with
     replaceState, which raced the push and left a stray history entry.) */

  const publishedJobs = jobs.filter(j => j.status === 'Published' || j.status === 'Active');
  const selectedJobData = jobs.find(j => j.id === selectedJob);

  /* A JD's status as the server has it NOW (lowercase), read live rather than
     from the page's job lists, which load once per visit. Read before every
     run and whenever a job's results are on screen / the tab regains focus,
     so Disable / Archive locks Run AI Match and Run Again at once, and
     Enable / Unarchive unlocks them at once. Takes priority in jdStatusOf. */
  const [liveJdStatus, setLiveJdStatus] = useState<Record<string, string>>({});
  const refreshJdStatus = async (jdId: string): Promise<string | undefined> => {
    try {
      const status = (await jdService.get(jdId))?.status?.toLowerCase();
      if (status) setLiveJdStatus(prev => (prev[jdId] === status ? prev : { ...prev, [jdId]: status }));
      return status;
    } catch {
      return undefined; // keep what the page already knows
    }
  };

  // The job whose results are on screen: re-read its status on open and
  // whenever the user comes back to this tab (e.g. after archiving it, or
  // enabling it again, on Job Openings in another tab).
  useEffect(() => {
    if (viewMode !== 'results' || !selectedJob) return;
    void refreshJdStatus(selectedJob);
    const onReturn = () => {
      if (document.visibilityState === 'visible') void refreshJdStatus(selectedJob);
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, selectedJob]);

  /** False (with a toast) when the job is Disabled / Archived — checked against
   *  the live status, falling back to what the page knows if that read fails.
   *  Every way a match run starts goes through this. */
  const canStartMatchFor = async (jdId: string): Promise<boolean> => {
    const status = (await refreshJdStatus(jdId)) ?? jdStatusOf(jdId)?.toLowerCase();
    if (status !== 'disabled' && status !== 'archived') return true;
    toast.error(status === 'archived'
      ? 'This job is archived — unarchive it to run AI Talent Match'
      : 'This job is disabled — enable it to run AI Talent Match');
    return false;
  };

  /** A run asked for by the URL (`view=matching`, or a hand-off from another
   *  page) on a locked job: show that job's results instead. */
  const startUrlMatch = async (jdId: string) => {
    if (await canStartMatchFor(jdId)) {
      setShowMatchingPanel(true);
      return;
    }
    isMatchingInProgress.current = false;
    setShowMatchingPanel(false);
    setViewMode('results');
    updateUrlParams({ jdId, view: 'results' }, { replace: true });
  };

  const handleRunAIMatch = async (jobId?: string) => {
    const jobToMatch = jobId || selectedJob;
    if (!jobToMatch) return;

    if (!(await canStartMatchFor(jobToMatch))) return;

    // Mark that we're in an active matching session to prevent URL effect interference
    isMatchingInProgress.current = true;

    if (jobId && jobId !== selectedJob) {
      setSelectedJob(jobId);
    }

    updateUrlParams({ jdId: jobToMatch, view: 'matching' });

    /* The URL-driven effect above would normally flip viewMode to 'matching'
       itself, but it bails out immediately whenever isMatchingInProgress.current
       is set (see its guard at the top) — which this function always sets, one
       line up. Without setting it here too, callers whose current viewMode
       doesn't already render the progress panel (e.g. the version history
       list) update the URL but never actually show the panel. Reset the same
       state the effect's own 'matching' branch resets, so a run started from
       History doesn't carry over a stale selected history item or old results. */
    setSelectedHistoryItem(null);
    setSelectedCandidates([]);
    setMatchedCandidates([]);
    setMatchError(null);
    setViewMode('matching');

    setShowMatchingPanel(true);
  };

  const handleMatchingComplete = (results: MatchedCandidate[]) => {
    // Transform results to include versions placeholder for UI compatibility
    const candidatesWithVersions: MatchedCandidateWithVersions[] = results.map(candidate => ({
      ...candidate,
      versions: [{
        id: 'v1',
        name: `${candidate.name.replace(/\s+/g, '_')}_Resume.pdf`,
        uploadDate: candidate.uploadDate,
        size: '200 KB'
      }]
    }));

    setMatchedCandidates(candidatesWithVersions);
    setShowMatchingPanel(false);
    setMatchError(null);
    setViewMode('results');

    // Replaces the `view=matching` entry: Back from the results returns to
    // where the run started instead of starting the match again.
    updateUrlParams({ jdId: selectedJob, view: 'results' }, { replace: true });

    // Clear matching flag after a longer delay to allow state and URL to fully settle
    // This prevents the URL effect from interfering with the just-set matchedCandidates
    setTimeout(() => {
      isMatchingInProgress.current = false;
    }, 500);

    // A match run is free — no units are charged, here or by the backend.
    // Units are used only when matched resumes are scored.

    if (selectedJobData) {
      const newMatchHistory: MatchHistory = {
        id: Date.now().toString(),
        jobId: selectedJob,
        jobTitle: selectedJobData.title,
        matchedAt: new Date(),
        totalMatches: results.length,
        matchedCandidates: candidatesWithVersions,
        // This run was just made by the signed-in user; the server says the
        // same in `run_by_name` on the next sessions refresh.
        matchedByName: user?.name || undefined,
      };
      if (selectedHistoryItem?.jobId === selectedJob) {
        setSelectedHistoryItem(newMatchHistory);
        setHistoryCandidatesById(prev => ({ ...prev, [newMatchHistory.id]: candidatesWithVersions }));
      }
      onSaveMatch?.(newMatchHistory);
      onMatchComplete?.();
    }
  };

  /* "Clear finished" in the Background tasks dock, on a match that finished
     while minimized: drop the panel without jumping to its results (the run
     is saved, so the landing lists it). A `view=matching` URL is cleared too,
     or a refresh would run the match again. */
  const handleMatchDismissed = () => {
    setShowMatchingPanel(false);
    setMatchError(null);
    isMatchingInProgress.current = false;
    if (viewMode === 'matching') setViewMode('history');
    if (new URL(window.location.href).searchParams.get('view') === 'matching') {
      updateUrlParams({}, { replace: true });
    }
  };

  const handleSelectCandidate = (id: string) => {
    setSelectedCandidates(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const filtered = getFilteredCandidates();
    if (selectedCandidates.length === filtered.length) {
      setSelectedCandidates([]);
    } else {
      setSelectedCandidates(filtered.map(c => c.id));
    }
  };

  /* Optional explicit ids so a row's ⋮ "Score Resume" can score just that one
     candidate without waiting on `setSelectedCandidates` to commit — a
     synchronous call right after that setter would otherwise still see the
     previous selection in this closure. Falls back to the current selection
     for the bulk toolbar's own "Score (n)" button. */
  /**
   * Every Score on this page — the toolbar, a row's Score Resume, the
   * candidate roll-up and All Resumes — opens the shared Candidates Selected
   * review first (the job fixed, versions pickable); its Score Resume then
   * starts the batch. `ctx` names the candidates and job explicitly for
   * callers that have just pointed the page at another session, whose state
   * this closure can't see yet.
   */
  const handleSubmitToScoring = async (
    candidateIds?: string[],
    ctx?: { candidates: MatchedCandidateWithVersions[]; jobId: string; jobTitle: string },
    onStarted?: () => void,
  ) => {
    const idsToScore = candidateIds ?? selectedCandidates;
    if (idsToScore.length === 0) {
      toast.warning('Please select at least one candidate to score');
      return;
    }

    const currentCandidates = ctx?.candidates ?? (viewMode === 'results'
      ? matchedCandidates
      : getResolvedHistoryCandidates(selectedHistoryItem));
    const selected = currentCandidates.filter(c => idsToScore.includes(c.id) && !!c.resumeId);

    const jobId = ctx?.jobId ?? (selectedJob || selectedHistoryItem?.jobId);
    const jobTitle = ctx?.jobTitle ?? (selectedJobData?.title || selectedHistoryItem?.jobTitle || 'Job');

    if (!jobId) {
      toast.error('Job ID not found');
      return;
    }
    if (selected.length === 0) {
      toast.error('Resume ID not found for this candidate');
      return;
    }

    setScoringReview({ jobId, jobTitle, candidates: selected, onStarted });
  };

  /**
   * Score these resumes against the job: skip the ones already scored for it,
   * batch the rest, and hand off to Resume Scoring's common bulk-progress
   * popup (`?batch_id=`). Each item's `resumeId` is the exact version to score.
   */
  const startBatchScoring = async (selected: Array<{ resumeId: string; name?: string }>, jobId: string, jobTitle: string): Promise<boolean> => {
    const resumeIds = selected.map(c => c.resumeId);

    try {
      // Check which resumes are already scored for this JD
      let newResumeIds = resumeIds;
      let alreadyScoredItems: Array<{ resumeId: string; candidateName: string; score?: number; matchStatus?: string; scoredAt?: string }> = [];

      try {
        const existingCheck = await scoringService.checkExistingScores(jobId, resumeIds);
        if (existingCheck.existing_count > 0) {
          const existingMap = new Map(existingCheck.existing_scores.map(s => [s.resume_id, s]));
          alreadyScoredItems = existingCheck.existing_scores.map(s => ({
            resumeId: s.resume_id,
            candidateName: selected.find(c => c.resumeId === s.resume_id)?.name || s.candidate_name || 'Unknown',
            score: s.overall_score,
            matchStatus: s.match_status,
            scoredAt: s.scored_at || undefined,
          }));
          newResumeIds = resumeIds.filter(id => !existingMap.has(id));
        }
      } catch (checkError) {
        console.warn('[AITalentMatch] checkExistingScores failed, scoring all:', checkError);
      }

      if (newResumeIds.length > 0) {
        const jobRecord = jobs.find(j => j.id === jobId);
        const lineageEntry = Object.values(lineageByJob).flat().find(v => v.id === jobId);
        const reviewed = await rescoreReview.review(
          { id: jobId, title: jobTitle, jobCode: jobRecord?.jobId || lineageEntry?.job_id, version: lineageEntry?.version_number ?? jobRecord?.currentVersion },
          newResumeIds,
        );
        if (!reviewed) return false;
        if (reviewed.length === 0) {
          toast.info('Nothing to score — every resume was set to Skip');
          return false;
        }
        newResumeIds = reviewed;
      }

      const newSelected = selected.filter(c => newResumeIds.includes(c.resumeId));
      const resumeItems = newSelected.map(c => ({
        resumeId: c.resumeId,
        candidateName: c.name || 'Unknown',
      }));

      // The recruiter STAYS on AI Talent Match: progress rides the app-wide
      // scoring popup, and the rows' Scored status refreshes when the batch
      // settles (see `myScoringBatches`). The job's Scored Resumes tab is
      // only the popup's "view results" target.
      const jobScoredResumesUrl = `/recruitment/job-details?id=${encodeURIComponent(jobId)}&tab=scored-resumes`;

      if (newResumeIds.length === 0) {
        // All already scored — nothing to run; show them on the job's page.
        toast.info(
          `${alreadyScoredItems.length === 1 ? 'This resume is' : `All ${alreadyScoredItems.length} resumes are`} already scored for "${jobTitle}".`,
        );
        return false;
      }

      // Start async bulk scoring via Celery for new resumes only
      const response = await scoringService.startBulkScoringAsync(jobId, newResumeIds, undefined, 'ai_talent_match');

      trackScoringBatch(scoringProgress, {
        batchId: response.batch_id,
        jobId: response.jd_id || jobId,
        jobTitle: response.jd_title || jobTitle,
        items: resumeItems,
        returnUrl: jobScoredResumesUrl,
      });
      myScoringBatches.current.add(response.batch_id);
      toast.success(
        `Scoring started for ${newResumeIds.length} resume${newResumeIds.length === 1 ? '' : 's'}` +
        (alreadyScoredItems.length > 0 ? ` (${alreadyScoredItems.length} already scored)` : '') + '.',
      );
      return true;
    } catch (error: any) {
      console.error('Failed to start scoring:', error);
      showErrorToast(error, "Couldn't start scoring");
      return false;
    }
  };

  /* ---- No AI Assessment / AI Interview yet → create it → back → invite ----
     Resume Scoring's round trip (resumeScoringInviteHandoff), from here:
     1. An invite for a job that has none is greyed, with "＋ Create …" under
        it (bulk Actions and each candidate's ⋮ menu alike).
     2. The explainer popup's Start saves the view, the ticks and the pending
        invite, then opens the create page with `from=ai-talent-match` — its
        breadcrumb reads Dashboard › AI Talent Match › Create ….
     3. Its published screen links back with `?resume_invite=1`; here the
        ticks come back, the job is re-checked, and the invite opens for the
        same candidates. Nothing published → ticks back, no invite. */
  /* No tenant-wide assessment / AI-interview walk here. This page used to
     page through every /assessments and /ai-interview/configs on landing
     (useAllJobInviteTargets) only to hand two "configured" flags to the
     expanded score table and the scorecard — both of which invite through
     this page's Create / Send popup (onOpenInviteDialog), where those flags
     gate nothing: the popup itself offers Create when the job has none and
     re-checks the job when it opens. Permission, plan and JD/resume locks
     (jobLockFor, inviteGateFor) still gate every entry. */
  /** A JD's status, capitalised ('Published', 'Disabled', 'Archived', …), from
   *  whichever source has it. `jobs` starts from the user's OWN JDs (my-jds),
   *  so in a tenant where someone else created the job it can be missing —
   *  then the job's lineage, then the match session's own `jd_status` (sent
   *  for every session, whoever created the JD). A live read (liveJdStatus)
   *  wins over all of them. Undefined = unknown. */
  const jdStatusOf = (jdId: string): string | undefined => {
    const raw = liveJdStatus[jdId]
      || jobs.find(j => j.id === jdId)?.status
      || lineageByJob[historyKeyForJd(jdId)]?.find(v => v.id === jdId)?.status
      || allMatchSessions.find(s => s.jd_id === jdId && s.jd_status)?.jd_status;
    if (!raw) return undefined;
    const lower = raw.toLowerCase();
    if (lower === 'active') return 'Published';
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  };
  const inviteTargetJobOf = (jdId: string, title?: string): InviteTargetJob => {
    const job = jobs.find(j => j.id === jdId);
    // Capitalised, as resolveSelectionJobLock compares 'Archived' / 'Disabled'.
    return { jdId, jdCode: job?.jobId || undefined, jdTitle: title || job?.title || 'Job', status: jdStatusOf(jdId) };
  };
  /** 'JD is disabled' / 'JD is archived' when that JD can't be scored or
   *  invited to; null otherwise. Gates every per-candidate Score / Create action. */
  const jobLockFor = (jdId: string, title?: string): string | null =>
    jdId ? resolveSelectionJobLock([inviteTargetJobOf(jdId, title)]) : null;
  /* Create / Send Assessment | AI Interview — Job Details' popup, for ONE job
     per opening (a selection spanning jobs stays greyed: "one job at a time").
     null = closed; rendered with aiInviteDialog in every view. */
  const [createSendRequest, setCreateSendRequest] = useState<(InviteDialogRequest & { onSent?: () => void }) | null>(null);
  /** Recorded on the invitation as "AI Talent Match" (a caller's own source wins). */
  const withMatchSource = (c: InviteCandidate): InviteCandidate =>
    ({ source: 'talent-match', inviteSource: 'AI Talent Match', ...c });
  const inviteGateFor = (kind: InviteHandoffKind) =>
    kind === 'assessment'
      ? { allowed: canInviteAssessmentFromMatch, reason: ASSESSMENT_INVITE_DENIED }
      : { allowed: canInviteAIInterviewFromMatch, reason: AI_INTERVIEW_INVITE_DENIED };
  const inviteDialogJobOf = (jdId: string, title?: string): InviteDialogJob => {
    const job = jobs.find(j => j.id === jdId);
    return {
      jdId,
      jdTitle: title || job?.title || 'Job',
      jdCode: job?.jobId || undefined,
      versionNumber: job?.currentVersion,
      status: job?.status,
    };
  };
  const openCreateSend = (kind: InviteHandoffKind, jdId: string, candidates: InviteCandidate[], title?: string, onSent?: () => void) =>
    setCreateSendRequest({ kind, job: inviteDialogJobOf(jdId, title), candidates: candidates.map(withMatchSource), onSent });
  const createSendDialogEl = (
    <JobInviteDialogHost
      request={createSendRequest}
      onClose={() => setCreateSendRequest(null)}
      // Bulk opener's hook: invitations went out, so clear its selection.
      onSent={() => createSendRequest?.onSent?.()}
      inviteGate={inviteGateFor}
      openOn="talent-match"
    />
  );
  const peopleIn = (rows: MatchInviteRow[]) =>
    new Set(rows.map(r => String(r.email || r.resumeId || r.key).toLowerCase())).size;
  const toInviteRow = (historyId: string, jobId: string, c: MatchedCandidateWithVersions): MatchInviteRow => ({
    key: `${historyId}::${c.id}`,
    historyId,
    jobId,
    name: c.name || 'Candidate',
    email: c.email || undefined,
    phone: c.phone,
    title: c.title,
    resumeId: c.resumeId,
    isArchived: c.isArchived,
    isTenantUserEmail: c.isTenantUserEmail,
  });
  /** Open Create / Send for `rows` (one job) — Job Details' popup, with the
   *  candidates who have an email (one per address). */
  const openInviteForRows = (kind: InviteHandoffKind, jdId: string, rows: MatchInviteRow[], onSent?: () => void) => {
    const seen = new Set<string>();
    const candidates: InviteCandidate[] = rows
      .filter(r => r.email)
      .filter(r => {
        const e = r.email!.toLowerCase();
        if (seen.has(e)) return false;
        seen.add(e);
        return true;
      })
      .map(r => ({ id: r.resumeId || r.key, name: r.name, email: r.email!, phone: r.phone, resumeId: r.resumeId }));
    if (candidates.length === 0) {
      toast.error('Selected candidates must have email addresses');
      return;
    }
    openCreateSend(kind, jdId, candidates, undefined, onSent);
  };

  /** A candidate's invite items for its ⋮ menu — greyed with "＋ Create …"
   *  when its job has no AI Assessment / AI Interview yet. */
  const renderRowInviteItems = (row: MatchInviteRow, view: 'job' | 'candidates' | 'results', jobTitle?: string) => {
    const rowJobLock = jobLockFor(row.jobId, jobTitle);
    // An archived resume, or an existing team member's, blocks every invite —
    // same as the resume detail page / Resume Database.
    const rowLock = row.isTenantUserEmail
      ? TEAM_MEMBER_ACTION_MESSAGE
      : row.isArchived ? ARCHIVED_ACTION_MESSAGE : rowJobLock;
    const guardEmail = (): boolean => {
      if (row.email) return true;
      toast.error('Candidate has no email on file');
      return false;
    };
    return (
      <>
        {renderInviteTargetItems({
          kind: 'assessment',
          // The popup offers Create when this job has none.
          target: { state: 'ready' },
          label: 'Create / Send Assessment',
          itemClass: actionsMenuItemClass,
          allowed: canInviteAssessmentFromMatch,
          deniedReason: ASSESSMENT_INVITE_DENIED,
          // A Disabled / Archived JD, or an archived resume: nothing can be
          // created or sent for it.
          extraDisabled: !!rowLock,
          extraDisabledReason: rowLock ?? undefined,
          onInvite: (e) => {
            if (!canInviteAssessmentFromMatch || rowLock) {
              e.preventDefault();
              return;
            }
            if (guardEmail()) openInviteForRows('assessment', row.jobId, [row]);
          },
        })}
        {renderInviteTargetItems({
          kind: 'interview',
          target: { state: 'ready' },
          label: 'Create / Send AI Interview',
          itemClass: actionsMenuItemClass,
          allowed: canInviteAIInterviewFromMatch,
          deniedReason: AI_INTERVIEW_INVITE_DENIED,
          extraDisabled: !!rowLock,
          extraDisabledReason: rowLock ?? undefined,
          onInvite: (e) => {
            if (!canInviteAIInterviewFromMatch || rowLock) {
              e.preventDefault();
              return;
            }
            if (!guardEmail()) return;
            const item = findHistory(row.historyId);
            if (item) {
              setSelectedHistoryItem(item);
              setSelectedJob(item.jobId);
            }
            openInviteForRows('interview', row.jobId, [row]);
          },
        })}
      </>
    );
  };

  // Back from a create: restore first, then — once match history is in —
  // re-check the job and open the invite.
  const [handoffReturn, setHandoffReturn] = useState<InviteHandoff | null>(null);
  const handoffCheckedRef = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has(RESUME_INVITE_PARAM)) return;
    const h = readInviteHandoff();
    if (h && h.source !== 'ai-talent-match') return;
    // One candidate's resume page started it — that page finishes it.
    if (h && h.origin === 'detail') return;
    // Drop the marker so a reload doesn't run this again.
    params.delete(RESUME_INVITE_PARAM);
    const q = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    if (!h) return;
    if (h.view === 'job') setHistoryPageView('list');
    else if (h.view === 'candidates') setHistoryPageView('candidates');
    setSelectedJobKeys(new Set(h.selectedJobKeys ?? []));
    setPartialJobRows(h.partialJobRows ?? {});
    if (h.ratingBand === 'exact' || h.ratingBand === 'partial' || h.ratingBand === 'no_match') setCandidateRatingBand(h.ratingBand);
    setHandoffReturn(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!handoffReturn || handoffCheckedRef.current || jobsList.loading) return;
    handoffCheckedRef.current = true;
    const h = handoffReturn;
    clearInviteHandoff();
    const what = h.kind === 'assessment' ? 'AI Assessment' : 'AI Interview';
    const jobName = h.jdCode || h.jdTitle;
    (async () => {
      let live = false;
      try {
        live = h.kind === 'assessment'
          ? ((await assessmentService.list({ jd_id: h.jdId, page_size: 100 }))?.items || []).some(isInvitableAssessment)
          : !!(await aiInterviewService.findLiveConfigForJd(h.jdId));
      } catch {
        live = false;
      }
      if (!live) {
        toast.info(`No ${what} was published for ${jobName} yet — your selection is kept.`);
        return;
      }
      // The picked candidates, from their match sessions (cached per session).
      const keys = new Set(h.scoreIds);
      const sessionIds = Array.from(new Set(h.scoreIds.map(k => k.split('::')[0])));
      const perSession = await Promise.all(sessionIds.map(async (sid) => {
        // The session may not be on the loaded page — its id is all the load needs.
        const item: MatchHistory = findHistory(sid) ?? {
          id: sid, jobId: h.jdId, jobTitle: h.jdTitle || '', matchedAt: new Date(), totalMatches: 1, matchedCandidates: [],
        };
        const candidates = await loadHistoryCandidates(item, { silent: true });
        return candidates.map(c => toInviteRow(item.id, item.jobId, c)).filter(r => keys.has(r.key));
      }));
      const rows = perSession.flat();
      if (rows.length === 0) {
        toast.success(`${what} is live for ${jobName}.`);
        return;
      }
      const n = peopleIn(rows);
      toast.success(`${what} is live for ${jobName} — now invite your ${n} candidate${n === 1 ? '' : 's'}.`);
      openInviteForRows(h.kind, h.jdId, rows, clearJobSelection);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoffReturn, jobsList.loading]);

  const getFilteredCandidates = (): MatchedCandidateWithVersions[] => {
    const candidates: MatchedCandidateWithVersions[] = viewMode === 'results'
      ? matchedCandidates
      : getResolvedHistoryCandidates(selectedHistoryItem);

    const filtered = candidates.filter(candidate => {
      // A deleted resume's placeholder is shown as its own greyed row after the list, never
      // as an actionable result.
      if (candidate.resumeDeleted) return false;
      const matchesThreshold = filterRatingBand === 'all' ||
        matchBandForRating(toMatchRating(candidate.matchScore)) === filterRatingBand;
      // One search box covers name, title, email, phone, location and skills
      // — the same single-search pattern as the other candidate lists. Phone
      // also matches on digits alone, so "90000 11223" finds "+91 90000-11223".
      const query = searchQuery.trim().toLowerCase();
      const queryDigits = query.replace(/[^0-9]/g, '');
      const matchesSearch = query === '' ||
        candidate.name.toLowerCase().includes(query) ||
        candidate.title.toLowerCase().includes(query) ||
        (!!candidate.email && candidate.email.toLowerCase().includes(query)) ||
        (!!candidate.phone && (
          candidate.phone.toLowerCase().includes(query) ||
          (queryDigits.length >= 3 && candidate.phone.replace(/[^0-9]/g, '').includes(queryDigits))
        )) ||
        (!!candidate.location && candidate.location.toLowerCase().includes(query)) ||
        candidate.skills.some(skill => skill.toLowerCase().includes(query));

      // 'Not specified' (no / zero experience) parses to NaN: count it as 0 years.
      const candidateExp = parseFloat(candidate.experience ?? '') || 0;
      // A reversed pair (e.g. restored from an older visit) is read swapped, like the server does.
      const [expLo, expHi] = filterExperienceMin !== '' && filterExperienceMax !== '' && filterExperienceMin > filterExperienceMax
        ? [filterExperienceMax, filterExperienceMin] : [filterExperienceMin, filterExperienceMax];
      const matchesExperienceMin = expLo === '' || candidateExp >= expLo;
      const matchesExperienceMax = expHi === '' || candidateExp <= expHi;

      const isScored = !!candidate.resumeId && scoredResumeIds.has(candidate.resumeId);
      const matchesScored = filterScored === 'all' || (filterScored === 'scored' ? isScored : !isScored);

      const cidQuery = filterCandidateId.trim().toLowerCase();
      const matchesCandidateId = cidQuery === '' || (candidate.candidateCid || '').toLowerCase().includes(cidQuery);
      const matchesUploadedBy = filterUploadedBy === 'all' || formatUploadedBy(candidate.uploadedByName, candidate.uploadedBy) === filterUploadedBy;
      const matchesResumeVersion = filterResumeVersion === 'all' || String(candidate.resumeVersion || 1) === filterResumeVersion;
      // The IST day the Uploaded Date column shows.
      const uploadDay = candidate.uploadDate ? toISODateIST(candidate.uploadDate) : '';
      const matchesUploadDateFrom = !filterUploadDateFrom || (!!uploadDay && uploadDay >= filterUploadDateFrom);
      const matchesUploadDateTo = !filterUploadDateTo || (!!uploadDay && uploadDay <= filterUploadDateTo);

      return matchesThreshold && matchesSearch && matchesScored && matchesExperienceMin && matchesExperienceMax &&
        matchesCandidateId && matchesUploadedBy && matchesResumeVersion && matchesUploadDateFrom && matchesUploadDateTo;
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case 'rank':
        sorted.sort((a, b) => (b.rank || 0) - (a.rank || 0));
        break;
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'score':
        sorted.sort((a, b) => b.matchScore - a.matchScore);
        break;
      case 'experience':
        sorted.sort((a, b) => {
          const expA = parseFloat(a.experience ?? '') || 0;
          const expB = parseFloat(b.experience ?? '') || 0;
          return expB - expA;
        });
        break;
    }

    return sorted;
  };

  const filteredCandidatesMemo = useMemo(() => getFilteredCandidates(), [
    viewMode, matchedCandidates, selectedHistoryItem, filterRatingBand, searchQuery,
    filterScored, scoredResumeIds, filterExperienceMin, filterExperienceMax, sortBy,
    filterCandidateId, filterUploadedBy, filterResumeVersion, filterUploadDateFrom, filterUploadDateTo
  ]);

  // Results whose resume the account owner deleted (2026-11-19): name + email
  // only, shown as greyed rows after every real row (the last page), like
  // Resume Scoring's, until the job is run again. Search narrows them too.
  const deletedResultCandidates = useMemo(
    () => {
      const q = searchQuery.trim().toLowerCase();
      return (viewMode === 'results' ? matchedCandidates : getResolvedHistoryCandidates(selectedHistoryItem))
        .filter((c) => c.resumeDeleted)
        .filter((c) => !q || (c.name || '').toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewMode, matchedCandidates, selectedHistoryItem, searchQuery],
  );

  const totalFilteredCandidates = filteredCandidatesMemo.length;
  const totalPages = Math.ceil(totalFilteredCandidates / itemsPerPage);

  const getPaginatedCandidates = (): MatchedCandidateWithVersions[] => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredCandidatesMemo.slice(startIndex, endIndex);
  };

  // Reset to page 1 when filters or the open job change — but not when a return
  // puts the saved ones back. A `?jdId=…&view=results` return opens the job a
  // few renders after mount (once jobs / the session load), so the baseline
  // waits for the results view; the job is compared by id, since hydration
  // replaces selectedHistoryItem with a new object for the same session.
  const resultsUrlView = searchParams.get('view');
  const urlWantsResults = !!searchParams.get('jdId') && (resultsUrlView === 'results' || resultsUrlView === 'details');
  const resultsPageReady = listStateRestored && (!urlWantsResults || viewMode === 'results');
  /* Landing on a job's results (Back from a resume, a deep link): the page
     starts on the list view and opens the job a few renders later, once the
     jobs load — which flashed the Matched Jobs list in between. Until a view
     is chosen, a skeleton stands in. Read on mount only, so a later move to
     the list (whose URL updates a moment after the screen) never shows it; it
     ends once a view is chosen or the URL stops naming a job (Back). */
  const [awaitingUrlResults, setAwaitingUrlResults] = useState(urlWantsResults);
  if (awaitingUrlResults && (viewMode !== 'history' || !urlWantsResults)) setAwaitingUrlResults(false);
  useResetPageOnChange(
    [searchQuery, filterRatingBand, filterScored, filterExperienceMin, filterExperienceMax, sortBy, filterCandidateId, filterUploadedBy, filterResumeVersion, filterUploadDateFrom, filterUploadDateTo, resultsHistoryId, viewMode],
    () => setCurrentPage(1),
    resultsPageReady,
  );
  // The saved page belongs to the saved job: a return that opens another one
  // (or none) starts on page 1.
  useEffect(() => {
    if (!resultsPageReady || resultsSavedJobRef.current === undefined) return;
    const savedJob = resultsSavedJobRef.current;
    resultsSavedJobRef.current = undefined;
    if (savedJob !== resultsHistoryId) setCurrentPage(1);
  }, [resultsPageReady, resultsHistoryId]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1); // Reset to first page when changing page size
  };

  const getMatchColor = (score: number) => {
    if (score >= 85) return 'text-success';
    if (score >= 70) return 'text-brand-cyan';
    if (score >= 50) return 'text-brand-orange-deep';
    return 'text-gray-600';
  };

  const getMatchBgColor = (score: number) => {
    if (score >= 85) return 'bg-success-subtle border-success-line text-success';
    if (score >= 70) return 'bg-brand-cyan/10 border-brand-cyan/30 text-brand-cyan';
    if (score >= 50) return 'bg-brand-orange/10 border-brand-orange/30 text-brand-orange-deep';
    return 'bg-gray-100 border-gray-300 text-gray-700';
  };

  const getMatchLabel = (score: number) => {
    if (score >= 85) return 'Excellent Match';
    if (score >= 70) return 'Good Match';
    if (score >= 50) return 'Moderate Match';
    return 'Low Match';
  };

  // A job's best candidate score, from whichever candidate list is currently
  // available for it — lazy-loaded rows once fetched, else the initial prop
  // data. Shared by the exact-match job filter below and the "Top Match
  // Rating" / "Top Matching Jobs" stats so both read the same number.
  const getJobBestScore = (item: MatchHistory): number => {
    const candidates = historyCandidatesById[item.id] ?? item.matchedCandidates ?? [];
    return candidates.reduce((best, c) => Math.max(best, c.matchScore ?? 0), 0);
  };

  // Search, filters, the rating pill, sort and paging all run server-side
  // (GET /ai-match/jobs, see jobsQuery): `matchHistory` is already the page.
  const filteredHistory = matchHistory;
  const sortedHistory = matchHistory;

  // Search sits outside the panel, so — like job-openings — it is not counted.
  const activeFiltersCount = historySearch.activeFilterCount;
  // One tag per filter the hook counts (each key on its own), so the More
  // Filters badge and the tags always agree.
  const historyFilterChips: FilterChip[] = [
    historyJobLocation !== '' && { key: 'jobLocation', label: 'Location', value: historyJobLocation, onRemove: () => historySearch.setFilter('jobLocation', '') },
    historyIndustry !== '' && { key: 'industry', label: 'Industry', value: titleCaseValue(historyIndustry), onRemove: () => historySearch.setFilter('industry', '') },
    historyMatchedBy !== '' && { key: 'matchedBy', label: 'Matched By', value: historyMatchedBy, onRemove: () => historySearch.setFilter('matchedBy', '') },
    historyDateFrom !== '' && { key: 'dateFrom', label: 'Matched From', value: formatChipDate(historyDateFrom), onRemove: () => historySearch.setFilter('dateFrom', '') },
    historyDateTo !== '' && { key: 'dateTo', label: 'Matched To', value: formatChipDate(historyDateTo), onRemove: () => historySearch.setFilter('dateTo', '') },
    historyWorkMode !== '' && { key: 'workMode', label: 'Work Mode', value: formatWorkMode(historyWorkMode), onRemove: () => historySearch.setFilter('workMode', '') },
    historyJobType !== '' && { key: 'jobType', label: 'Job Type', value: titleCaseValue(historyJobType), onRemove: () => historySearch.setFilter('jobType', '') },
    historyFilterMinMatches !== '' && { key: 'minMatches', label: 'Matched Candidates', value: `At least ${historyFilterMinMatches}`, onRemove: () => historySearch.setFilter('minMatches', '') },
    historyFilterLocation !== '' && { key: 'location', label: 'Candidate Location', value: historyFilterLocation, onRemove: () => historySearch.setFilter('location', '') },
    historyFilterPhone !== '' && { key: 'phone', label: 'Candidate Mobile', value: historyFilterPhone, onRemove: () => historySearch.setFilter('phone', '') },
    historyFilterExpMin !== '' && { key: 'expMin', label: 'Min Experience', value: `${historyFilterExpMin} yrs`, onRemove: () => historySearch.setFilter('expMin', '') },
    historyFilterExpMax !== '' && { key: 'expMax', label: 'Max Experience', value: `${historyFilterExpMax} yrs`, onRemove: () => historySearch.setFilter('expMax', '') },
  ].filter(Boolean) as FilterChip[];

  /* Invite to AI Interview — the shared dialog, scoped to this job. Rendered
     in EVERY view branch below that offers the action (history, results and
     the default view): each branch returns its own tree, so a dialog placed in
     only one of them never opened from the others. */
  /* The Score review — the shared Candidates Selected dialog (Score Resume
     mode) with the job fixed: untick to drop, the eye to pick another resume
     version, then Score Resume starts the batch. Rendered in every view
     branch below, beside the invite dialogs. */
  const reviewJobRecord = scoringReview ? jobs.find(j => j.id === scoringReview.jobId) : undefined;
  const reviewLineageEntry = scoringReview
    ? Object.values(lineageByJob).flat().find(v => v.id === scoringReview.jobId)
    : undefined;
  const scoringReviewDialog = scoringReview && (
    <ApplyToJobModal
      mode="scoring"
      showArchivedVersions
      resumes={scoringReview.candidates.map(c => ({
        id: c.resumeId,
        name: c.name || 'Unknown',
        title: c.title,
        email: c.email,
        phone: c.phone,
        versionCount: c.attachmentCount || c.versions?.length || 1,
      }) as unknown as Resume)}
      fixedJob={{
        id: scoringReview.jobId,
        job_id: reviewJobRecord?.jobId || reviewLineageEntry?.job_id,
        title: reviewJobRecord?.title || reviewLineageEntry?.title || scoringReview.jobTitle,
        status: 'Published',
        location: reviewJobRecord?.location || '',
        daysActive: 0,
        requiredMatch: 70,
        applicants: 0,
        skills: [],
        versionNumber: reviewLineageEntry?.version_number ?? reviewJobRecord?.currentVersion,
      } as SharedJob}
      onClose={() => { setScoringReview(null); setScoringRestore(undefined); }}
      unitsReturn={{ host: 'ai-talent-match', payload: { jobId: scoringReview.jobId, jobTitle: scoringReview.jobTitle, candidates: scoringReview.candidates } }}
      restore={scoringRestore}
      onApply={(resumeIds, _jobIds, _jobs, sourceResumeIds) => {
        const review = scoringReview;
        setScoringReview(null);
        setScoringRestore(undefined);
        const nameFor = (index: number) =>
          review.candidates.find(c => c.resumeId === (sourceResumeIds?.[index] ?? resumeIds[index]))?.name;
        void startBatchScoring(
          resumeIds.map((resumeId, index) => ({ resumeId, name: nameFor(index) })),
          review.jobId,
          review.jobTitle,
        ).then((started) => {
          // Bulk Score succeeded: clear the originating selection (failure keeps it).
          if (started) review.onStarted?.();
        });
      }}
    />
  );

  // View: Matching in Progress (direct flow from resume-view / deep link)
  // A scored candidate's full scorecard — Resume Scoring's page, kept on
  // this page's trail.
  if (scoreDetailView) {
    const close = closeScoreDetail;
    const detail = scoreDetailsByJd[scoreDetailView.jdId]?.[scoreDetailView.scoreId];
    if (!detail) {
      return (
        <main className="tf-page">
          <div className="mx-auto w-full max-w-[1400px]">
            <div className="tf-page-sheet">
              <PageBreadcrumb
                className="mb-4 md:mb-6"
                items={[
                  { label: 'Dashboard', href: '/dashboard' },
                  { label: 'AI Talent Match', onClick: close },
                  { label: scoreDetailView.jobTitle || 'Job', onClick: close },
                ]}
              />
              {scoreDetailsByJd[scoreDetailView.jdId] ? (
                <div className="tf-body-secondary">
                  This score could not be found.{' '}
                  <button type="button" onClick={close} className="text-brand-blue hover:underline">Back to AI Talent Match</button>
                </div>
              ) : (
                /* The scorecard's shape: header card, tab strip, first section. */
                <div role="status" aria-label="Loading scorecard" className="space-y-4">
                  <Skeleton className="h-28 w-full rounded-xl motion-reduce:animate-none" />
                  <Skeleton className="h-9 w-80 max-w-full rounded-lg motion-reduce:animate-none" />
                  <Skeleton className="h-48 w-full rounded-xl motion-reduce:animate-none" />
                </div>
              )}
            </div>
          </div>
        </main>
      );
    }
    return (
      <>
      {createSendDialogEl}
      <CandidateScoringDetailPage
        resume={detail}
        jobTitle={scoreDetailView.jobTitle}
        jobId={scoreDetailView.jdId}
        /* Invite -> Create / Send for this score's job — Job Details' popup. */
        onOpenInviteDialog={(kind, candidates) => openCreateSend(kind, scoreDetailView.jdId, candidates, scoreDetailView.jobTitle)}
        /* View Resume as an eye on the resume version badge. */
        viewResumeOnVersionBadge
        onBack={close}
        // Version dropdown: that version's score for this job, in place.
        onSelectScore={(scoreId) => {
          if (scoreDetailsByJd[scoreDetailView.jdId]?.[scoreId]) moveScoreDetail({ jdId: scoreDetailView.jdId, scoreId });
        }}
        // Prev / Next — the list this scorecard was opened from.
        {...(() => {
          const idx = scoreNavList.findIndex(r => r.jdId === scoreDetailView.jdId && r.scoreId === scoreDetailView.scoreId);
          if (idx < 0 || scoreNavList.length < 2) return {};
          return {
            currentIndex: idx,
            totalCount: scoreNavList.length,
            onPrev: idx > 0 ? () => moveScoreDetail(scoreNavList[idx - 1]) : undefined,
            onNext: idx < scoreNavList.length - 1 ? () => moveScoreDetail(scoreNavList[idx + 1]) : undefined,
          };
        })()}
        breadcrumbItems={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'AI Talent Match', onClick: close },
          { label: scoreDetailView.jobTitle || 'Job', onClick: close },
          { label: detail.candidateName || 'Candidate' },
        ]}
      />
      </>
    );
  }

  if (viewMode === 'matching') {
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
            <PageBreadcrumb
              className="mb-4 md:mb-6"
              items={[
                { label: 'Dashboard', href: '/dashboard' },
                { label: 'AI Talent Match', onClick: backToMatchList },
                { label: selectedJobData?.title || 'Matching' },
              ]}
            />
            <div className="min-h-[50dvh] flex items-center justify-center">
              {matchError ? (
                <div className="text-center max-w-md">
                  <div className="w-12 h-12 bg-destructive-subtle ring-1 ring-destructive-line rounded-full flex items-center justify-center mx-auto mb-3">
                    <XCircle className="w-6 h-6 text-destructive" />
                  </div>
                  <h2 className="tf-section-title sm:text-lg mb-2">Matching failed</h2>
                  <p className="tf-body-secondary mb-4">{matchError}</p>
                  <Button variant="primary" size="md" onClick={() => selectedJob && handleRunAIMatch(selectedJob)} disabled={!selectedJob}>
                    Run AI Match
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-gray-600">
                  <Loader2 className="w-5 h-5 animate-spin text-brand-blue" />
                  <span className="text-sm font-medium">Preparing AI Talent Match...</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {showMatchingPanel && selectedJob && (
          <AITalentMatchProgressPanel
            jobTitle={selectedJobData?.title || 'Job'}
            jobId={selectedJob}
            onComplete={handleMatchingComplete}
            onDismiss={handleMatchDismissed}
            onError={(error) => {
              setMatchError(error);
              setShowMatchingPanel(false);
            }}
          />
        )}
      </main>
    );
  }

  if (viewMode === 'history' && awaitingUrlResults) {
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet">
            <div role="status" aria-label="Loading match results" className="space-y-4">
              <Skeleton className="h-5 w-64 max-w-full motion-reduce:animate-none" />
              <Skeleton className="h-28 w-full rounded-xl motion-reduce:animate-none" />
              <Skeleton className="h-10 w-full rounded-lg motion-reduce:animate-none" />
              <MatchTableSkeleton cols={['w-6', 'w-32', 'w-24', 'w-28', 'w-24', 'w-16']} />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (viewMode === 'history' && !firstPaintDone) {
    if (!landingReady) return <AITalentMatchSkeleton />;
    setFirstPaintDone(true);
  }

  if (viewMode === 'history') {
    // "Match by Candidate" must count unique people, not resume matches — a
    // candidate re-scored across jobs (or re-uploaded under a new resumeId)
    // is one person, not several. `candidateRows` is already deduped by
    // email/name/resumeId (see buildCandidateRows), so read its length
    // instead of summing each session's `totalMatches` (which counts every
    // matched resume/version, the same inflated total "All Resumes" lists).
    // It's ready once the roll-up has finished building, or immediately if
    // every session has zero matches (nothing to build).
    //
    // Same server-computed-prop-first rule as the rating-band cards below:
    // `totalMatchedCandidatesCount` comes from the same fast /ai-match/sessions
    // call, so the stat card no longer waits on buildCandidateRows's per-job
    // fetch-and-dedupe (previously the slowest thing on this page). The old
    // client-side tally stays as a fallback for when that prop isn't
    // available, and is still what powers the roll-up table itself once
    // the tab is opened.
    // Every count comes from GET /ai-match/stats (same filters as the jobs list).
    const totalMatchedCandidatesReady = totalMatchedCandidatesCount !== null;
    const totalMatchedCandidates = totalMatchedCandidatesCount ?? 0;
    const topStatsReady = matchStats !== null;

    // Candidate roll-up: search / filters / pill / sort / paging run server-side
    // (GET /ai-match/candidates) — `candidateRows` is already the page.
    const candidateQuery = candidateSearchQuery.trim().toLowerCase();
    const filteredCandidateRows = candidateRows;
    const sortedCandidateRows = candidateRows;

    /** A View by Candidates column header that sorts the table (click again to flip). */
    const candidateSortHeader = (key: CandidateSortKey, label: string, align: 'left' | 'center' = 'left') => {
      const active = candidateSortBy === key;
      return (
        <th
          aria-sort={active ? (candidateSortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
          className={`${align === 'center' ? 'text-center' : 'text-left'} py-3 px-4 text-xs font-semibold text-gray-600 dark:text-slate-300 whitespace-nowrap`}
        >
          <button
            type="button"
            onClick={() => {
              if (active) {
                setCandidateSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
              } else {
                setCandidateSortBy(key);
                setCandidateSortOrder(key === 'name' ? 'asc' : 'desc');
              }
            }}
            title={`Sort by ${label}`}
            className="inline-flex items-center transition-colors hover:text-brand-blue"
          >
            {label}
          </button>
        </th>
      );
    };

    const paginatedCandidateRows = sortedCandidateRows;

    // "All Resumes": the same candidateRows, un-collapsed back into one row
    // per (candidate, job) match — the flat list the roll-up above dedupes
    // away. Built from candidateRows rather than a second fetch, so it shares
    // the one build both views depend on.
    const allResumeRows = candidateRows.flatMap(row =>
      row.jobs.map(job => ({ key: `${row.key}::${job.historyId}`, row, job }))
    );

    // "Top Match Rating (10)"/"Top Match Rating (9-7)" cards: how many scored
    // resumes land in each band, out of the same un-deduped rows "All Resumes"
    // itself lists — so a card's count and its drill-down list never disagree.
    // This client-side tally is only a fallback for when the server-computed
    // `ratingBandCounts` prop isn't available yet (or at all) — normally the
    // cards render straight from that prop below, without waiting on it.
    const topRatingExactCount = allResumeRows.filter(
      ({ job }) => matchBandForRating(toMatchRating(job.score)) === 'exact'
    ).length;
    const topRatingPartialCount = allResumeRows.filter(
      ({ job }) => matchBandForRating(toMatchRating(job.score)) === 'partial'
    ).length;
    const statsReady = topStatsReady;
    const displayedExactCount = ratingBandCounts?.exact ?? topRatingExactCount;
    const displayedPartialCount = ratingBandCounts?.partial ?? topRatingPartialCount;

    const filteredAllResumeRows = allResumeRows.filter(({ row, job }) => {
      const matchesSearch = !candidateQuery ||
        row.name?.toLowerCase().includes(candidateQuery) ||
        row.email?.toLowerCase().includes(candidateQuery) ||
        row.title?.toLowerCase().includes(candidateQuery) ||
        job.jobTitle?.toLowerCase().includes(candidateQuery);

      const matchesLocation = candidateFilterLocation === 'all' || row.location === candidateFilterLocation;
      const matchesJob = candidateFilterJob === 'all' || job.jobTitle === candidateFilterJob;
      const matchesScore = toMatchRating(job.score) >= candidateFilterMinScore;
      const matchesRatingBand = !candidateRatingBand || (!job.resumeDeleted && matchBandForRating(toMatchRating(job.score)) === candidateRatingBand);
      const matchesMultiJob = !candidateFilterMultiJob || row.jobs.length > 1;

      const matchesPhone = candidateFilterPhone === '' ||
        (!!row.phone && (
          row.phone.toLowerCase().includes(candidateFilterPhone.toLowerCase()) ||
          row.phone.replace(/[^0-9]/g, '').includes(candidateFilterPhone.replace(/[^0-9]/g, ''))
        ));

      const years = parseExperienceYears(row.experience);
      const matchesExpMin = candidateFilterExpMin === '' || (years !== null && years >= candidateFilterExpMin);
      const matchesExpMax = candidateFilterExpMax === '' || (years !== null && years <= candidateFilterExpMax);

      const matchedDay = toLocalDateKey(job.matchedAt);
      const matchesDateFrom = !candidateFilterDateFrom || matchedDay >= candidateFilterDateFrom;
      const matchesDateTo = !candidateFilterDateTo || matchedDay <= candidateFilterDateTo;

      return matchesSearch && matchesLocation && matchesJob && matchesScore && matchesRatingBand && matchesMultiJob &&
        matchesPhone && matchesExpMin && matchesExpMax && matchesDateFrom && matchesDateTo;
    });

    const sortedAllResumeRows = [...filteredAllResumeRows].sort((a, b) => {
      const direction = candidateSortOrder === 'asc' ? 1 : -1;
      if (candidateSortBy === 'name') return (a.row.name || '').localeCompare(b.row.name || '') * direction;
      if (candidateSortBy === 'date') return (new Date(a.job.matchedAt).getTime() - new Date(b.job.matchedAt).getTime()) * direction;
      // 'jobs' has no per-row meaning here (each row is already one job) —
      // falls back to score, same as the default 'score' option.
      return (a.job.score - b.job.score) * direction;
    });

    const paginatedAllResumeRows = sortedAllResumeRows.slice(
      (resumeCurrentPage - 1) * resumeItemsPerPage,
      resumeCurrentPage * resumeItemsPerPage,
    );

    // Options come from the loaded rows, so only real values are offered.
    // Options for every matched job / candidate, not just this page (stats facets).
    const candidateLocations = facets?.candidate_locations ?? [];
    const candidateJobTitles = facets?.job_titles ?? [];

    const candidateFiltersCount = candidateSearch.activeFilterCount;
    const candidateFiltersApplied = candidateSearch.isNarrowed;
    // One tag per filter the hook counts — shared by View by Candidates and
    // All Resumes, which use the same filter set.
    const candidateFilterChips: FilterChip[] = [
      candidateFilterJob !== 'all' && { key: 'job', label: 'Matched Job', value: candidateFilterJob, onRemove: () => candidateSearch.setFilter('job', 'all') },
      candidateFilterMinScore !== 0 && { key: 'minScore', label: 'Minimum Match', value: `${candidateFilterMinScore} and above`, onRemove: () => candidateSearch.setFilter('minScore', 0) },
      candidateFilterLocation !== 'all' && { key: 'location', label: 'Location', value: candidateFilterLocation, onRemove: () => candidateSearch.setFilter('location', 'all') },
      candidateFilterMultiJob && { key: 'multiJob', label: 'Job Count', value: 'Matched 2+ jobs', onRemove: () => candidateSearch.setFilter('multiJob', false) },
      candidateFilterPhone !== '' && { key: 'phone', label: 'Mobile No', value: candidateFilterPhone, onRemove: () => candidateSearch.setFilter('phone', '') },
      candidateFilterDateFrom !== '' && { key: 'dateFrom', label: 'Last Matched From', value: formatChipDate(candidateFilterDateFrom), onRemove: () => candidateSearch.setFilter('dateFrom', '') },
      candidateFilterDateTo !== '' && { key: 'dateTo', label: 'Last Matched To', value: formatChipDate(candidateFilterDateTo), onRemove: () => candidateSearch.setFilter('dateTo', '') },
      candidateFilterExpMin !== '' && { key: 'expMin', label: 'Min Experience', value: `${candidateFilterExpMin} yrs`, onRemove: () => candidateSearch.setFilter('expMin', '') },
      candidateFilterExpMax !== '' && { key: 'expMax', label: 'Max Experience', value: `${candidateFilterExpMax} yrs`, onRemove: () => candidateSearch.setFilter('expMax', '') },
      candidateFilterScored !== '' && { key: 'scored', label: 'Scored Status', value: candidateFilterScored === 'scored' ? 'Scored' : 'Not Scored', onRemove: () => candidateSearch.setFilter('scored', '') },
      candidateFilterCid.trim() !== '' && { key: 'cid', label: 'Candidate ID', value: candidateFilterCid.trim(), onRemove: () => candidateSearch.setFilter('cid', '') },
      candidateFilterJobCode.trim() !== '' && { key: 'jobCode', label: 'Job ID', value: candidateFilterJobCode.trim(), onRemove: () => candidateSearch.setFilter('jobCode', '') },
      candidateFilterSkills.trim() !== '' && { key: 'skills', label: 'Skills', value: candidateFilterSkills.trim(), onRemove: () => candidateSearch.setFilter('skills', '') },
      candidateFilterUploadedBy.trim() !== '' && { key: 'uploadedBy', label: 'Uploaded By', value: candidateFilterUploadedBy.trim(), onRemove: () => candidateSearch.setFilter('uploadedBy', '') },
      candidateFilterUploadedFrom !== '' && { key: 'uploadedFrom', label: 'Uploaded From', value: formatChipDate(candidateFilterUploadedFrom), onRemove: () => candidateSearch.setFilter('uploadedFrom', '') },
      candidateFilterUploadedTo !== '' && { key: 'uploadedTo', label: 'Uploaded To', value: formatChipDate(candidateFilterUploadedTo), onRemove: () => candidateSearch.setFilter('uploadedTo', '') },
      candidateFilterResumeVersion !== '' && { key: 'resumeVersion', label: 'Resume Version', value: `v${candidateFilterResumeVersion}`, onRemove: () => candidateSearch.setFilter('resumeVersion', '') },
      candidateFilterVersionCountMin !== '' && { key: 'versionCountMin', label: 'Min Versions', value: String(candidateFilterVersionCountMin), onRemove: () => candidateSearch.setFilter('versionCountMin', '') },
      candidateFilterVersionCountMax !== '' && { key: 'versionCountMax', label: 'Max Versions', value: String(candidateFilterVersionCountMax), onRemove: () => candidateSearch.setFilter('versionCountMax', '') },
    ].filter(Boolean) as FilterChip[];

    // "All Resumes" table's own selection, resolved to the (row, job) pairs
    // it points at, then grouped by job — a resume matched against Job A
    // can only be scored, or invited to an AI interview, against Job A's own
    // session/config, never Job B's, even when both are selected together.
    const selectedAllResumeEntries = sortedAllResumeRows.filter(entry => selectedAllResumeKeys.has(entry.key));
    const selectedAllResumeJobGroups = (() => {
      const map = new Map<string, { historyId: string; jobId: string; entries: typeof selectedAllResumeEntries }>();
      selectedAllResumeEntries.forEach(entry => {
        const existing = map.get(entry.job.historyId);
        if (existing) existing.entries.push(entry);
        else map.set(entry.job.historyId, { historyId: entry.job.historyId, jobId: entry.job.jobId, entries: [entry] });
      });
      return Array.from(map.values());
    })();

    /* "Score" from the All Resumes selection — one batch per job group,
       resolving each group's real candidate records (via the same
       loadHistoryCandidates cache every other action here uses) before
       pointing handleSubmitToScoring at that job. Sequential, since
       handleSubmitToScoring reads the job to score against off page-level
       state (selectedJob/selectedHistoryItem) rather than a parameter. */
    // After a successful bulk action on the All Resumes selection.
    const clearAllResumeSelection = () => setSelectedAllResumeKeys(new Set());
    const handleScoreSelectedAllResumes = async () => {
      if (selectedAllResumeEntries.length === 0) return;
      // Scoring is against one job, and the review shows that job — so, as
      // with AI Interview invites, a selection spanning jobs is narrowed first.
      if (selectedAllResumeJobGroups.length > 1) {
        toast.error('Scoring is per job — select candidates for one job at a time.');
        return;
      }
      const group = selectedAllResumeJobGroups[0];
      const item = group && findHistory(group.historyId);
      if (!item) return;
      const candidates = await loadHistoryCandidates(item);
      const ids = group.entries
        .map(({ job }) => candidates.find(c => c.resumeId === job.resumeId)?.id)
        .filter((id): id is string => !!id);
      if (ids.length === 0) return;
      setSelectedHistoryItem(item);
      setSelectedJob(item.jobId);
      await handleSubmitToScoring(ids, { candidates, jobId: item.jobId, jobTitle: item.jobTitle }, clearAllResumeSelection);
    };

    /* "Invite Assessment" / "Invite AI Interview" from the All Resumes
       selection — THE invite popup. One job ticked → that job's versions;
       rows across several jobs → no job, so the popup opens on the list of
       every published one and the pick names the job. One invite per email. */
    const inviteSelectedAllResumes = (kind: InviteHandoffKind) => {
      if (selectedAllResumeEntries.length === 0) return;
      const seenEmails = new Set<string>();
      const candidates: InviteCandidate[] = selectedAllResumeEntries
        .filter(({ row }) => {
          const e = (row.email || '').toLowerCase();
          if (!e || seenEmails.has(e)) return false;
          seenEmails.add(e);
          return true;
        })
        .map(({ row, job }) => withMatchSource({
          id: job.resumeId || row.key,
          name: row.name || 'Candidate',
          email: row.email!,
          resumeId: job.resumeId,
        }));
      if (candidates.length === 0) {
        toast.error('Selected candidates must have email addresses');
        return;
      }
      const jobIds = Array.from(new Set(selectedAllResumeJobGroups.map(g => g.jobId)));
      const oneJobId = jobIds.length === 1 ? jobIds[0] : null;
      if (oneJobId) {
        const item = findHistory(selectedAllResumeJobGroups[0].historyId);
        if (item) {
          setSelectedHistoryItem(item);
          setSelectedJob(item.jobId);
        }
      }
      openInvite({
        kind,
        job: oneJobId ? inviteDialogJobOf(oneJobId) : undefined,
        candidates,
        inviteGate: inviteGateFor(kind),
        openOn: 'talent-match',
        onSent: () => clearAllResumeSelection(),
      });
    };

    /* ---- Rating pills + View by Job (Resume Scoring's layout) ----
       Every job's candidates come from its match session (prefetched in the
       background into `historyCandidatesById`); a job's Rating 10 / 9 – 7 /
       Below 7 tally, the pill counts and the rating filter all read them, so
       a count and the rows it opens can't disagree. */
    const bandOf = (c: { matchScore?: number }): RatingBand => matchBandForRating(toMatchRating(c.matchScore ?? 0));
    // A candidate's matched jobs under the rating pill (View by Candidates).
    const bandJobsOf = <T extends { score: number; resumeDeleted?: boolean }>(list: T[]): T[] =>
      candidateRatingBand ? list.filter(j => !j.resumeDeleted && matchBandForRating(toMatchRating(j.score)) === candidateRatingBand) : list;
    /** A candidate's matched jobs (under the rating pill), in its inner table's sort order. */
    const innerJobsOf = (rowKey: string, list: CandidateMatchRow['jobs']): CandidateMatchRow['jobs'] => {
      const sort = candJobSortByRow[rowKey] ?? DEFAULT_CAND_JOB_SORT;
      const sign = sort.dir === 'asc' ? 1 : -1;
      const jobRecordOf = (jdId: string) => jobs.find(j => j.id === jdId);
      const valueOf = (j: CandidateMatchRow['jobs'][number]): number | string => {
        switch (sort.key) {
          case 'rating': return j.score ?? 0;
          case 'jdId': return jobRecordOf(j.jobId)?.jobId || '';
          case 'title': return j.jobTitle || '';
          case 'jobVersion': return jobRecordOf(j.jobId)?.currentVersion ?? 1;
          case 'scored': return scoreIdFor(j.jobId, j.resumeId) ? 1 : 0;
          case 'resumeVersion': return j.resumeVersion ?? 1;
          default: return new Date(j.matchedAt).getTime();
        }
      };
      return bandJobsOf(list).slice().sort((a, b) => {
        const va = valueOf(a);
        const vb = valueOf(b);
        const diff = typeof va === 'string' || typeof vb === 'string'
          // numeric-aware so JD-9 sorts before JD-10
          ? String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' })
          : (va as number) - (vb as number);
        return diff * sign || new Date(b.matchedAt).getTime() - new Date(a.matchedAt).getTime();
      });
    };
    const innerJobSortHeader = (rowKey: string, key: CandJobSortKey, label: string, align: 'left' | 'center', extraClass = '') => {
      const sort = candJobSortByRow[rowKey] ?? DEFAULT_CAND_JOB_SORT;
      const active = sort.key === key;
      return (
        <th
          aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
          className={`${align === 'center' ? 'text-center' : 'text-left'} py-2 px-4 text-xs font-semibold text-gray-600 dark:text-slate-300 whitespace-nowrap ${extraClass}`}
        >
          <button
            type="button"
            onClick={() => {
              setCandJobSortByRow(prev => ({
                ...prev,
                [rowKey]: active
                  ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' }
                  : { key, dir: CAND_JOB_SORT_FIRST_DIR[key] },
              }));
              setCandidateJobsPage(rowKey, 1);
            }}
            title={`Sort by ${label}`}
            className="inline-flex items-center transition-colors hover:text-brand-blue"
          >
            {label}
          </button>
        </th>
      );
    };
    const jobLoaded = (item: MatchHistory) =>
      (item.totalMatches || 0) <= 0 || historyCandidatesById[item.id] !== undefined || failedHistorySessionIds.has(item.id);
    // A deleted resume's placeholder (resumeDeleted) is not a candidate here: it
    // has no rating, and is listed apart on the job's results page instead.
    const jobCandidates = (item: MatchHistory): MatchedCandidateWithVersions[] =>
      (historyCandidatesById[item.id] ?? []).filter(c => !c.resumeDeleted);
    // A job's band tally: the server's counts for a row on this page, else
    // counted from its loaded candidates.
    const jobTally = (item: MatchHistory): Record<RatingBand, number> => {
      const row = jobItemById.get(item.id);
      if (row) return { exact: row.exact_count, partial: row.partial_count, no_match: row.no_match_count };
      return jobCandidates(item).reduce(
        (acc, c) => { acc[bandOf(c)] += 1; return acc; },
        { exact: 0, partial: 0, no_match: 0 } as Record<RatingBand, number>,
      );
    };
    /** "N of M scored" for a job row: the server row's counts, else its loaded candidates. */
    const scoredCountOf = (item: MatchHistory): { scored: number; total: number } => {
      const row = jobItemById.get(item.id);
      if (row) return { scored: row.scored_count, total: row.result_count };
      const all = jobCandidates(item);
      return { scored: all.filter(c => !!scoreIdFor(item.jobId, c.resumeId)).length, total: all.length };
    };
    // The rating pill AND the Mobile / Location / Experience filters: the
    // panel lists exactly these, and Invite / Export / Score run on them.
    const jobCandFilters = {
      phone: debouncedHistoryPhone, location: debouncedHistoryLocation,
      expMin: historyFilterExpMin, expMax: historyFilterExpMax,
    };
    const jobCandidatesInBand = (item: MatchHistory) =>
      jobCandidates(item).filter(c =>
        (!candidateRatingBand || bandOf(c) === candidateRatingBand) && matchesJobCandidateFilters(c, jobCandFilters));

    // Pill counts: the loaded sessions' tally — the same rows the drill-down
    // lists — once every one is in; a placeholder (null) until then. They used
    // to show the server's band counts and the runs' totals first, but those
    // count differently (every match result vs. each job's latest session),
    // so the pills jumped from one number to another once the tally landed.
    const pillCounts: Record<RatingBand | 'all', number | null> = matchStats
      ? { all: matchStats.all_matches, exact: matchStats.rating_exact, partial: matchStats.rating_partial, no_match: matchStats.rating_no_match }
      : { all: null, exact: null, partial: null, no_match: null };

    /* View by Job under a rating pill: only jobs with such a match. A job
       whose candidates haven't loaded yet stays listed — an unloaded list
       would otherwise hide every job. */
    // The server already applied the pill and paged: this is the page.
    const bandHistory = sortedHistory;
    const pageHistory = sortedHistory;
    const pageJobKeys = pageHistory.filter(item => (item.totalMatches || 0) > 0).map(item => item.id);
    // Select all = every job matching the filters (selectAllMatchingJobs).
    const jobKeys = Array.from(selectedJobKeys);
    const jobsMatchingTotal = jobsList.total;
    const isJobPartlySelected = (k: string) => !selectedJobKeys.has(k) && (partialJobRows[k]?.length ?? 0) > 0;
    const allJobsSelected = jobsMatchingTotal > 0 && selectedJobKeys.size >= jobsMatchingTotal;
    const tickedJobs = Array.from(new Set([...Array.from(selectedJobKeys), ...Object.keys(partialJobRows)]))
      .filter(k => selectedJobKeys.has(k) || isJobPartlySelected(k))
      .map(k => findHistory(k))
      .filter((item): item is MatchHistory => !!item);
    const selectedJobCount = tickedJobs.length;
    // The candidates the Actions run on: every one of a ticked job (rating
    // pill applied), or just the ticked ones of a partly ticked job.
    const jobViewSelectedRows: MatchInviteRow[] = tickedJobs.flatMap(item => {
      const ids = selectedJobKeys.has(item.id) ? null : new Set(partialJobRows[item.id] ?? []);
      return jobCandidatesInBand(item)
        .filter(c => !ids || ids.has(c.id))
        .map(c => toInviteRow(item.id, item.jobId, c));
    });
    const jobViewSelectionLoading = tickedJobs.some(item => !jobLoaded(item));

    const jobExportColumns: ExportColumn[] = [
      { key: 'jdCode', header: 'Job ID' },
      { key: 'jobTitle', header: 'Job Title' },
      { key: 'rating', header: 'Matched Rating' },
      { key: 'name', header: 'Candidate Name' },
      { key: 'cid', header: 'Candidate ID' },
      { key: 'email', header: 'Email' },
      { key: 'phone', header: 'Phone' },
      { key: 'location', header: 'Location' },
      { key: 'experience', header: 'Experience' },
      { key: 'resumeVersion', header: 'Resume Version' },
      { key: 'matchedOn', header: 'Matched On' },
      { key: 'matchedBy', header: 'Matched By' },
    ];
    /** Export `exportRows` — each row's match record, from its session. */
    const handleExportRows = async (format: 'csv' | 'xlsx', picked?: string[]) => {
      // Every selected row's session, loaded (batched) before the file is written —
      // a selection can span jobs that were never opened, or not on this page.
      const loaded = await ensureSessionsLoaded((exportRows ?? []).map(r => r.historyId));
      const rows = (exportRows ?? []).flatMap(r => {
        const item = findHistory(r.historyId);
        const c = (loaded[r.historyId] ?? historyCandidatesById[r.historyId] ?? []).find(x => `${r.historyId}::${x.id}` === r.key);
        if (!item || !c) return [];
        return [{
          jdCode: jobs.find(j => j.id === item.jobId)?.jobId || '-',
          jobTitle: item.jobTitle,
          rating: toMatchRating(c.matchScore ?? 0),
          name: c.name || 'Unknown',
          cid: c.candidateCid || '-',
          email: c.email || '-',
          phone: c.phone || '-',
          location: c.location || '-',
          experience: c.experience || '-',
          resumeVersion: `v${c.resumeVersion || 1}`,
          matchedOn: formatISTDate(item.matchedAt.toISOString()),
          matchedBy: item.matchedByName || 'System',
        }];
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      const cols = picked ? jobExportColumns.filter(c => picked.includes(c.header)) : jobExportColumns;
      await exportData(format, rows, cols, `AI_Talent_Match_${dateStamp}`, {
        sheetName: 'AI Talent Match',
        title: 'AI Talent Match - Matched Candidates',
      });
      toast.success(`Exported ${rows.length} candidate${rows.length !== 1 ? 's' : ''} to ${format === 'xlsx' ? 'Excel' : 'CSV'}`);
      // Export succeeded: clear the selection (hides the Actions bar). No refresh — nothing changed.
      exportClearRef.current?.();
      exportClearRef.current = null;
    };

    /** One matched job's ⋮ items under a candidate — Preview Resume, Score
     *  Resume / View Scorecard, the invites. Shared by the List view's inner
     *  table and the Grid view's opened card, so both offer the same. */
    const candJobMenuItems = (
      row: CandidateMatchRow,
      job: CandidateMatchRow['jobs'][number],
      jobScoreId: string | undefined,
      candScoreNav: ScoreRef[],
    ) => {
      // An existing team member's resume: every action is disabled except
      // View Scorecard, same as Resume Database.
      const teamLocked = !!row.best?.isTenantUserEmail;
      // An archived resume can't be scored either — same lockout the invites use.
      const archivedLocked = !!row.best?.isArchived;
      return (
      <>
        <DropdownMenuItem
          className={`${actionsMenuItemClass} ${teamLocked ? 'opacity-50 cursor-not-allowed' : ''}`}
          disabled={!job.resumeId || teamLocked}
          title={teamLocked ? TEAM_MEMBER_ACTION_MESSAGE : undefined}
          onSelect={() => job.resumeId && setPreviewResume({ id: job.resumeId, name: row.name || 'Resume' })}
        >
          <Eye className="w-4 h-4 text-menu-icon-view" />
          <span className={MENU_ITEM_SCALE_CLASS}>Preview Resume</span>
        </DropdownMenuItem>
        {jobScoreId ? (
          <DropdownMenuItem
            className={actionsMenuItemClass}
            onSelect={() => openScoreDetail(job.jobId, job.jobTitle, jobScoreId, candScoreNav)}
          >
            <FileText className="w-4 h-4 text-menu-icon-score" />
            <span className={MENU_ITEM_SCALE_CLASS}>View Scorecard</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            className={`${actionsMenuItemClass} ${!canRunScoring || teamLocked || archivedLocked || jobLockFor(job.jobId) ? 'opacity-50 cursor-not-allowed' : ''}`}
            // A Disabled / Archived JD, an archived resume, or an existing team member's resume, can't be scored against.
            disabled={!job.resumeId || teamLocked || archivedLocked || (canRunScoring && !!jobLockFor(job.jobId))}
            aria-disabled={!canRunScoring || undefined}
            title={teamLocked ? TEAM_MEMBER_ACTION_MESSAGE : archivedLocked ? ARCHIVED_ACTION_MESSAGE : !canRunScoring ? 'You do not have permission to score resumes' : jobLockFor(job.jobId) ?? undefined}
            onSelect={(e) => {
              if (!canRunScoring || teamLocked || archivedLocked || jobLockFor(job.jobId)) {
                e.preventDefault();
                return;
              }
              void scoreJobMatchCandidate(job);
            }}
          >
            <ClipboardList className="w-4 h-4 text-menu-icon-score" />
            <span className={MENU_ITEM_SCALE_CLASS}>Score Resume</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-1 bg-gray-100" />
        {renderRowInviteItems(
          {
            key: `${job.historyId}::${job.candidateId ?? ''}`,
            historyId: job.historyId,
            jobId: job.jobId,
            name: row.name || 'Candidate',
            email: row.email,
            phone: row.phone,
            title: row.title,
            resumeId: job.resumeId,
            isArchived: row.best?.isArchived,
            isTenantUserEmail: row.best?.isTenantUserEmail,
          },
          'candidates',
          job.jobTitle,
        )}
      </>
      );
    };

    const candRowsOf = (row: CandidateMatchRow, only?: Set<string>): MatchInviteRow[] =>
      bandJobsOf(row.jobs)
        .filter(j => !only || only.has(j.historyId))
        .map(j => ({
          key: `${j.historyId}::${j.candidateId ?? ''}`,
          historyId: j.historyId,
          jobId: j.jobId,
          name: row.name || 'Candidate',
          email: row.email,
          phone: row.phone,
          title: row.title,
          resumeId: j.resumeId,
          isArchived: row.best?.isArchived,
          isTenantUserEmail: row.best?.isTenantUserEmail,
        }));
    /* Job Titles cell: the first two titles and a "+N more" chip; a click
       opens a small popup listing every title under "All (N)", each with how
       many of its versions this candidate matched. Clicks inside stop here so
       the row doesn't also open / close. */
    const renderJobTitlesCell = (row: CandidateMatchRow) => {
      const versionsByTitle = new Map<string, number>();
      row.jobs.forEach(j => {
        if (!j.jobTitle) return;
        versionsByTitle.set(j.jobTitle, (versionsByTitle.get(j.jobTitle) ?? 0) + 1);
      });
      const titles = Array.from(versionsByTitle.keys());
      const hidden = Math.max(0, titles.length - 2);
      return (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              title="Show all job titles"
              className="block max-w-full text-left space-y-0.5 rounded-md -m-1 p-1 hover:bg-brand-blue/5 transition-colors"
            >
              {/* Two lines: the first title, then the second with "+N more"
                  beside it (not on a third line). A long title truncates;
                  the full list is in the popover. */}
              {titles[0] && <span className="block truncate tf-body" title={titles[0]}>{titles[0]}</span>}
              {(titles[1] || hidden > 0) && (
                <span className="flex items-center gap-1.5 min-w-0">
                  {titles[1] && <span className="min-w-0 truncate tf-body" title={titles[1]}>{titles[1]}</span>}
                  {hidden > 0 && (
                    <span className="tf-badge shrink-0 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 border border-gray-200 dark:border-slate-700">
                      +{hidden} more
                    </span>
                  )}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-80 tf-fit-screen p-0 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between">
              <span className="tf-caption uppercase tracking-wide">
                All ({titles.length})
              </span>
              <span className="tf-meta">
                {row.jobs.length} job {row.jobs.length === 1 ? 'version' : 'versions'}
              </span>
            </div>
            <ul className="max-h-72 overflow-y-auto py-1">
              {titles.map(title => (
                <li key={title} className="flex items-center justify-between gap-3 px-3 py-1.5 tf-body">
                  <span className="min-w-0 truncate" title={title}>{title}</span>
                  {(versionsByTitle.get(title) ?? 0) > 1 && (
                    <span className="flex-shrink-0 px-1.5 py-0.5 rounded text-2xs font-semibold tabular-nums bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30">
                      {versionsByTitle.get(title)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      );
    };

    // "All" = every candidate matching the filters (candList.total), not the page.
    const candKeys = sortedCandidateRows.map(r => r.key);
    const candMatchingTotal = candList.total;
    const pageCandKeys = paginatedCandidateRows.map(r => r.key);
    const isCandPartly = (k: string) => !selectedCandKeys.has(k) && (partialCandJobs[k]?.length ?? 0) > 0;
    const allCandsSelected = candMatchingTotal > 0 && selectedCandKeys.size >= candMatchingTotal;
    // Ticked rows may sit on other pages: read them from the rows seen this visit.
    const tickedCands = Array.from(new Set([...Array.from(selectedCandKeys), ...Object.keys(partialCandJobs)]))
      .filter(k => selectedCandKeys.has(k) || isCandPartly(k))
      .map(k => candidateRows.find(r => r.key === k) ?? candRowCache[k])
      .filter((r): r is CandidateMatchRow => !!r);
    const candViewSelectedRows: MatchInviteRow[] = tickedCands.flatMap(r =>
      candRowsOf(r, selectedCandKeys.has(r.key) ? undefined : new Set(partialCandJobs[r.key] ?? [])));

    /* Row 3 of either view — only while something is ticked: the Actions
       menu (Score Resumes, Export, AI Assessment / AI Interview Invite with
       "＋ Create …") and Clear. */
    const renderBulkActionsRow = (
      rows: MatchInviteRow[],
      count: number,
      noun: { one: string; many: string },
      loading: boolean,
      onClear: () => void,
      view: 'job' | 'candidates',
    ) => {
      if (count === 0) return null;
      const itemFor = (jdId: string) => {
        const r = rows.find(x => x.jobId === jdId);
        return r ? findHistory(r.historyId) : undefined;
      };
      const guard = (): boolean => {
        if (loading) { toast.info('Candidates are still loading — try again in a moment'); return false; }
        if (rows.length === 0) {
          toast.warning(candidateRatingBand
            ? `The selected ${noun.many} have no matches in this rating`
            : `The selected ${noun.many} have no matches`);
          return false;
        }
        return true;
      };
      const oneJob = (): string | null => {
        const ids = Array.from(new Set(rows.map(r => r.jobId)));
        if (ids.length > 1) {
          toast.error('This runs per job — select candidates for one job at a time.');
          return null;
        }
        return ids[0] ?? null;
      };
      const targets: InviteTargetJob[] = Array.from(new Set(rows.map(r => r.jobId)))
        .map(jdId => inviteTargetJobOf(jdId, itemFor(jdId)?.jobTitle));
      /* Score Resumes and both invites run per job here, so with candidates
         from several jobs ticked all three are greyed with the reason —
         not just the assessment one (the shared resolver lets an AI
         Interview span jobs, which this page's invite cannot). */
      const multiJob = targets.length > 1;
      // An Archived/Disabled job among the targets locks both invites
      // outright, whatever the permission, with that as the reason — this
      // list has no JobActionLock provider (Job Details' own) around it.
      const selectionJobLock = resolveSelectionJobLock(targets);
      // Archived resumes are left out of scoring and both invites; those
      // lock only when every selected resume is archived.
      const activeRows = rows.filter(r => !r.isArchived);
      const selectionArchivedCount = rows.length - activeRows.length;
      const selectionLock = selectionJobLock ?? (selectionArchivedCount > 0 && activeRows.length === 0 ? ARCHIVED_ACTION_MESSAGE : null);
      const assessmentAllowed = canInviteAssessmentFromMatch && !selectionLock;
      const assessmentReason = selectionLock ?? ASSESSMENT_INVITE_DENIED;
      const interviewAllowed = canInviteAIInterviewFromMatch && !selectionLock;
      const interviewReason = selectionLock ?? AI_INTERVIEW_INVITE_DENIED;
      return (
        <StickyBulkBar className="mt-3 max-sm:mt-0 basis-full order-last flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                aria-label={`Actions for ${count} selected ${count === 1 ? noun.one : noun.many}`}
              >
                <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                </span>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Actions ({count})
                <ChevronDown className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
              {/* Light grey header strip: how many the actions run on. */}
              <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                {count} {count === 1 ? noun.one : noun.many} selected
                <ArchivedResumesNote count={selectionArchivedCount} />
              </div>
              {/* Score Resumes — the ticked candidates not yet scored against
                  their job (scoring runs per job). */}
              {multiJob && canRunScoring ? (
                <DropdownMenuItem className={`${actionsMenuItemClass} !items-start text-gray-400`} disabled>
                  <ClipboardList className="w-4 h-4 text-gray-500 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block">Score Resumes</span>
                    <span className="block tf-micro-hint normal-case">Select candidates from one job to score them</span>
                  </span>
                </DropdownMenuItem>
              ) : (
              <DropdownMenuItem
                className={`${actionsMenuItemClass} ${!canRunScoring || selectionLock ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                aria-disabled={!canRunScoring || undefined}
                // A Disabled / Archived JD, or a selection of only archived resumes, can't be scored against.
                disabled={canRunScoring && !!selectionLock}
                title={!canRunScoring ? 'You do not have permission to score resumes' : selectionLock ?? undefined}
                onSelect={(e) => {
                  if (!canRunScoring || selectionLock) {
                    e.preventDefault();
                    return;
                  }
                  if (!guard()) return;
                  const jdId = oneJob();
                  if (!jdId) return;
                  const item = itemFor(jdId);
                  if (!item) return;
                  const toScore = activeRows.filter(r => !!r.resumeId && !scoreIdFor(item.jobId, r.resumeId));
                  const already = activeRows.length - toScore.length;
                  if (toScore.length === 0) {
                    toast.info('All selected candidates are already scored for this job — use View Scorecard.');
                    return;
                  }
                  if (already > 0) toast.info(`${already} already scored — scoring the other ${toScore.length}.`);
                  setSelectedHistoryItem(item);
                  setSelectedJob(item.jobId);
                  void (async () => {
                    const candidates = await loadHistoryCandidates(item);
                    await handleSubmitToScoring(
                      toScore.map(r => r.key.split('::')[1]),
                      { candidates, jobId: item.jobId, jobTitle: item.jobTitle },
                      onClear,
                    );
                  })();
                }}
              >
                <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                <span className={MENU_ITEM_SCALE_CLASS}>Score Resumes</span>
              </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className={`${actionsMenuItemClass} ${!canExport ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                aria-disabled={!canExport || undefined}
                title={!canExport ? 'You do not have permission to export' : undefined}
                onSelect={(e) => {
                  if (!canExport) {
                    e.preventDefault();
                    return;
                  }
                  if (guard()) {
                    // Candidates view rows come from every session — make
                    // sure each is loaded before the file is written.
                    void ensureSessionsLoaded(rows.map(r => r.historyId));
                    exportClearRef.current = onClear;
                    setExportRows(rows);
                  }
                }}
              >
                <FileDown className="w-4 h-4 text-menu-icon-download" />
                <span className={MENU_ITEM_SCALE_CLASS}>Export</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1 bg-gray-100" />
              {renderInviteTargetItems({
                kind: 'assessment',
                // One job -> the popup (it offers Create); several -> greyed.
                target: resolveInviteTargetState('assessment', targets, () => true),
                label: 'Create / Send Assessment',
                itemClass: actionsMenuItemClass,
                allowed: assessmentAllowed,
                deniedReason: assessmentReason,
                onInvite: (e) => {
                  if (!assessmentAllowed) {
                    e.preventDefault();
                    return;
                  }
                  if (!guard()) return;
                  const jdId = oneJob();
                  if (jdId) openInviteForRows('assessment', jdId, activeRows, onClear);
                },
                    })}
              {renderInviteTargetItems({
                kind: 'interview',
                target: multiJob
                  ? { state: 'multi' }
                  : { state: 'ready' },
                label: 'Create / Send AI Interview',
                itemClass: actionsMenuItemClass,
                allowed: interviewAllowed,
                deniedReason: interviewReason,
                onInvite: (e) => {
                  if (!interviewAllowed) {
                    e.preventDefault();
                    return;
                  }
                  if (!guard()) return;
                  const jdId = oneJob();
                  if (!jdId) return;
                  const item = itemFor(jdId);
                  if (item) {
                    setSelectedHistoryItem(item);
                    setSelectedJob(item.jobId);
                  }
                  openInviteForRows('interview', jdId, activeRows, onClear);
                },
                    })}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={onClear}
            title="Clear the selection"
            className={TOOLBAR_BUTTON_CLASS}
          >
            <X className="w-4 h-4" />
            Clear
          </button>
        </StickyBulkBar>
      );
    };

    /* The row every view draws first (Resume Scoring's): WHAT to show — the
       rating pills, each with its count — then HOW to group it, View by
       Job / Candidates as one sliding toggle. Any grouping combines with any
       rating: "Job + Rating 10" lists the jobs that have a 10, each opening
       its own 10s. */
    const pillClass = (active: boolean) =>
      `inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
        active
          ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
          : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
      }`;
    const pillCountClass = (active: boolean) =>
      `px-1.5 py-0.5 rounded text-xs font-semibold tabular-nums ${
        active ? 'bg-white/20 text-white' : 'bg-white text-brand-blue ring-1 ring-brand-blue/15 dark:bg-slate-800'
      }`;
    const ratingFilters: { id: RatingBand | null; label: string; count: number | null }[] = [
      { id: null, label: 'All', count: pillCounts.all },
      { id: 'exact', label: 'Rating 10', count: pillCounts.exact },
      { id: 'partial', label: 'Rating 9 – 7', count: pillCounts.partial },
      { id: 'no_match', label: 'Rating Below 7', count: pillCounts.no_match },
    ];
    const isCandidatesView = historyPageView === 'candidates' || historyPageView === 'resumes';
    /* Phones (globals.css, `.tf-jobs-toolbar`): the rating pills become the Job
       Openings list's underlined status tabs and View by its full-width
       segmented row — as Resume Scoring. From sm unchanged. */
    /* lg: `contents`, so the pills and View by flow on Select All's line
       instead of wrapping as one block and leaving Select All alone. */
    const viewPills = (
      <div className="tf-jobs-contents flex items-center gap-2 flex-wrap lg:contents">
        <div role="group" aria-label="Filter by match rating" className="tf-jobs-status-tabs flex items-center gap-2 flex-wrap">
          {ratingFilters.map(f => {
            const active = candidateRatingBand === f.id;
            return (
              <button
                key={f.label}
                type="button"
                onClick={() => {
                  setCandidateRatingBand(f.id);
                  setHistoryCurrentPage(1);
                  setCandidateCurrentPage(1);
                  setResumeCurrentPage(1);
                }}
                aria-pressed={active}
                className={pillClass(active)}
              >
                {f.label}
                {f.count === null ? (
                  <span className="inline-block h-4 w-6 rounded bg-white/60 dark:bg-slate-700 animate-pulse" aria-label="Loading" />
                ) : (
                  <span className={pillCountClass(active)}>{f.count.toLocaleString()}</span>
                )}
              </button>
            );
          })}
        </div>

        <span aria-hidden className="hidden sm:block lg:max-2xl:hidden h-6 w-px bg-gray-300 dark:bg-slate-600 mx-1" />

        <div className="tf-jobs-method flex w-full sm:w-auto items-center gap-2">
          <span className="tf-label whitespace-nowrap">View by</span>
          <div
            role="radiogroup"
            aria-label="View by"
            className="relative grid grid-cols-2 flex-1 sm:flex-none h-9 p-1 rounded-lg bg-brand-blue/5 ring-1 ring-brand-blue/10"
          >
            <span
              aria-hidden
              className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-white dark:bg-slate-800 shadow-sm shadow-brand-blue/15 ring-1 ring-brand-blue/10 transition-transform duration-300 ease-out ${
                viewTileRight ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            {([
              // Switching in place — no scroll, search kept (Resume Scoring's toggle).
              { id: 'jobs', label: 'Job', icon: Briefcase, active: !isCandidatesView, open: () => { setHistoryCurrentPage(1); setHistoryPageView('list'); } },
              {
                id: 'candidates', label: 'Candidates', icon: Users, active: isCandidatesView, open: () => {
                  setHistoryPageView('candidates');
                  if (!loadingCandidateRows && candidateRows.length === 0) void buildCandidateRows();
                },
              },
            ]).map(view => (
              <button
                key={view.id}
                type="button"
                role="radio"
                aria-checked={view.active}
                onClick={view.open}
                className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-md text-sm font-medium whitespace-nowrap transition-colors duration-300 ${
                  view.active ? 'text-brand-blue' : 'text-gray-600 dark:text-slate-400 hover:text-brand-blue'
                }`}
              >
                <view.icon className="hidden sm:block w-4 h-4" />
                {view.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );

    return (
      <>
      <main ref={rootRef} className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        {/* The candidate roll-up is an in-page view on this same route, so the
            trail stays at the module level — no extra step is added. */}
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Talent Match' }]} />
        <PageHelp id="talentMatch" title={PAGE_HELP.talentMatch.title} tips={PAGE_HELP.talentMatch.tips} guideHref="/help?article=ai-talent-match" className="mb-4" />
        <PageHeader
          // Same icon as the dashboard's AI Talent Match card.
          icon={<TalentMatchIcon className="h-5 w-5" />}
          title="AI Talent Match"
          description={<>Review jobs with AI-matched candidates and their results <InfoHint text={`${HELP_TEXT.talentMatchLabel} ${HELP_TEXT.talentMatchUnits}`} label="How AI Talent Match works" /></>}
          actions={
            <div className="flex w-full items-center gap-2 flex-wrap sm:w-auto sm:justify-end">
              {onBack && (
                <IconButton label="Back to Dashboard"
                  variant="secondary"
                  size="sm"
                  onClick={onBack}
                >
                  <ArrowLeft className="w-4 h-4" />
                </IconButton>
              )}
              <Button
                variant="primary"
                onClick={() => {
                  if (!canRunAiMatch) {
                      return;
                  }
                  setViewMode('new');
                  setSelectedJob('');
                  setSelectedCandidates([]);
                  router.push('/recruitment/ai-talent-match?view=new', { scroll: false });
                }}
                aria-disabled={!canRunAiMatch}
                title={!canRunAiMatch ? 'You do not have permission to run AI Talent Match' : ''}
                /* Full width on phones, like Job Openings' Create New Job and Resume Scoring's Score Resumes. */
                className={`w-full sm:w-auto ${(!canRunAiMatch ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
              >
                Run AI Match
              </Button>
            </div>
          }
        />

        {/* Default 4-column grid (same as /recruitment/job-openings) keeps the
            cards at the standard width instead of stretching them to half-page. */}
        {/* Stats cards (SHOW_STAT_CARDS) — the Job Descriptions / Resume
            Scoring StatsCards (icon, count, a small chip under it,
            highlighted when selected). One rule on every card: the big
            number is what the title says, the chip is always "N candidates"
            — the different people behind it. All Matches / Rating 10 /
            Rating 9-7 are the same counts as the pills below. Matched Jobs /
            All Matches switch the View by toggle; the rating cards are the
            same filter as the pills. */}
        {SHOW_STAT_CARDS && (() => {
          const statLoading = (
            <span className="inline-block h-6 w-8 bg-gray-100 dark:bg-slate-800 rounded animate-pulse align-middle" aria-label="Loading" />
          );
          // The "N candidates" chip's placeholder, so the cards don't grow when it arrives.
          const chipLoading = (
            <span aria-hidden className="mt-1.5 block h-5 w-24 rounded-full bg-gray-100 dark:bg-slate-800 animate-pulse motion-reduce:animate-none" />
          );
          const pickBand = (band: RatingBand) => {
            setCandidateRatingBand(prev => (prev === band ? null : band));
            setHistoryCurrentPage(1);
            setCandidateCurrentPage(1);
            setResumeCurrentPage(1);
          };
          const onCandidates = historyPageView === 'candidates' || historyPageView === 'resumes';
          /* The chip under each count, as the JD cards carry "N versions" and
             Resume Scoring's "N candidates". */
          const StatChip = ({ count, unit, units = `${unit}s` }: { count: number; unit: string; units?: string }) => (
            <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
              {count.toLocaleString()} {count === 1 ? unit : units}
            </span>
          );
          // Distinct candidates holding a match in the band — only once the
          // candidate roll-up is in, so the chip never shows a false 0.
          const rowsLoaded = cardStats !== null;
          const peopleInBand = (band: RatingBand) => cardStats?.candidates_by_band?.[band] ?? 0;
          // Unfiltered card figures (see `cardStats`).
          const cardCounts = { all: cardStats?.all_matches ?? null, exact: cardStats?.rating_exact ?? null, partial: cardStats?.rating_partial ?? null };
          const cardPeopleReady = cardStats !== null;
          const cardPeople = cardStats?.total_candidates ?? 0;
          return (
        <div className="mb-4 sm:mb-5">
        <StatsCardGrid className="mb-0">
          <StatsCard
            tone="neutral"
            active={!onCandidates}
            showClickArrow
            icon={Briefcase}
            label="Matched Jobs"
            value={cardStats ? cardStats.matched_jobs : statLoading}
            sparkline={false}
            title={`${(cardStats?.matched_jobs ?? 0).toLocaleString()} jobs have AI Talent Match results`
              + (cardPeopleReady ? `, matching ${cardPeople.toLocaleString()} different candidates` : '')
              + '. Click to view by job.'}
            onClick={() => openHistoryListView()}
          >
            {cardPeopleReady ? <StatChip count={cardPeople} unit="candidate" /> : chipLoading}
          </StatsCard>
          <StatsCard
            tone="neutral"
            active={onCandidates}
            showClickArrow
            icon={User}
            label="All Matches"
            value={cardCounts.all === null ? statLoading : cardCounts.all}
            sparkline={false}
            title={cardCounts.all === null ? undefined
              : `${cardCounts.all.toLocaleString()} candidate–job matches`
                + (cardPeopleReady ? `, from ${cardPeople.toLocaleString()} different candidates` : '')
                + ' (one candidate matched to 3 jobs counts as 3). Click to view by candidate.'}
            onClick={() => { void openCandidatesView(); }}
          >
            {cardPeopleReady ? <StatChip count={cardPeople} unit="candidate" /> : chipLoading}
          </StatsCard>
          <StatsCard
            tone="neutral"
            active={candidateRatingBand === 'exact'}
            showClickArrow
            icon={CheckCircle2}
            label="Match Rating (10)"
            value={cardCounts.exact === null ? statLoading : cardCounts.exact}
            sparkline={false}
            title={cardCounts.exact === null ? undefined
              : `${cardCounts.exact.toLocaleString()} matches rated 10`
                + (rowsLoaded ? `, from ${peopleInBand('exact').toLocaleString()} different candidates` : '')
                + '. Click to show only these; click again to clear.'}
            onClick={() => pickBand('exact')}
          >
            {rowsLoaded ? <StatChip count={peopleInBand('exact')} unit="candidate" /> : chipLoading}
          </StatsCard>
          <StatsCard
            tone="neutral"
            active={candidateRatingBand === 'partial'}
            showClickArrow
            icon={PieChart}
            label="Match Rating (9-7)"
            value={cardCounts.partial === null ? statLoading : cardCounts.partial}
            sparkline={false}
            title={cardCounts.partial === null ? undefined
              : `${cardCounts.partial.toLocaleString()} matches rated 9 to 7`
                + (rowsLoaded ? `, from ${peopleInBand('partial').toLocaleString()} different candidates` : '')
                + '. Click to show only these; click again to clear.'}
            onClick={() => pickBand('partial')}
          >
            {rowsLoaded ? <StatChip count={peopleInBand('partial')} unit="candidate" /> : chipLoading}
          </StatsCard>
        </StatsCardGrid>
        </div>
          );
        })()}

        {historyPageView === 'candidates' && (
          /* No card around the view: it sat inside the page panel with the
             bordered job/candidate cards inside it — a frame in a frame.
             Matches Resume Scoring, which dropped the same shell. */
          <div>
            <div ref={historyListSectionRef} className="scroll-mt-4" aria-hidden="true" />

            {/* Phones / tablets: the Job Openings list's toolbar card and phone
                line layout (globals.css, `.tf-jobs-toolbar`), as Resume Scoring.
                No matched candidates at all (unfiltered `cardStats`, nothing
                narrowing) → no toolbar; the empty state carries Run AI Match. */}
            {!(cardStats?.total_candidates === 0 && filteredCandidateRows.length === 0 && !loadingCandidateRows && !candidateSearch.isNarrowed && !candidateRatingBand) && (
            <div className="tf-jobs-toolbar tf-rs-toolbar tf-toolbar-card mb-4 lg:[&_.tf-tb-controls>*]:!flex-none">
              <ListToolbar
                searchValue={candidateSearchQuery}
                onSearchChange={candidateSearch.setQuery}
                // The hook debounces into `appliedQuery`, so keystrokes pass through.
                searchDebounceMs={0}
                searchPlaceholder="Search candidates by name, email or job..."
                controlsFollowSearch
                leadingActions={
                  <div className="tf-jobs-filter-pills contents">
                    {candidateLocations.length > 0 && (
                      <SearchableSelect
                        className="w-full sm:w-48"
                        value={candidateFilterLocation === 'all' ? '' : candidateFilterLocation}
                        onChange={(v) => candidateSearch.setFilter('location', v || 'all')}
                        options={candidateLocations.map(loc => ({ value: loc, label: loc }))}
                        allLabel="All Locations"
                        placeholder="All Locations"
                        searchPlaceholder="Search location..."
                        ariaLabel="Filter by location"
                      />
                    )}
                    <SearchableSelect
                      className="w-full sm:w-52"
                      value={candidateFilterJob === 'all' ? '' : candidateFilterJob}
                      onChange={(val) => candidateSearch.setFilter('job', val || 'all')}
                      options={candidateJobTitles.map(title => ({ value: title, label: clampOptionLabel(title), title: title }))}
                      allLabel="All Matched Jobs"
                      placeholder="All Matched Jobs"
                      searchPlaceholder="Search job..."
                      ariaLabel="Filter by matched job"
                    />
                    <SearchableSelect
                      className="w-full sm:w-44"
                      value={candidateFilterMinScore ? String(candidateFilterMinScore) : ''}
                      onChange={(val) => candidateSearch.setFilter('minScore', val ? Number(val) : 0)}
                      options={[5, 7, 8, 9].map(n => ({ value: String(n), label: `Match ${n} and above` }))}
                      allLabel="Any Match"
                      placeholder="Any Match"
                      searchPlaceholder="Search..."
                      ariaLabel="Filter by minimum match"
                    />
                  </div>
                }
                onFiltersOpenChange={onCandidateFiltersOpenChange}
                filtersPopover={
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">

                    <div>
                      <label className="block tf-label mb-1.5">Job Count</label>
                      <label className="tf-panel flex items-center gap-2 px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={candidateDraft.multiJob}
                          onChange={(e) => candidateSearch.setDraftFilter('multiJob', e.target.checked)}
                        />
                        <span className="tf-body">Matched 2+ jobs</span>
                      </label>
                    </div>

                    <div>
                      <label htmlFor="candidate-phone" className="block tf-label mb-1.5">Mobile No</label>
                      <input
                        id="candidate-phone"
                        type="text"
                        value={candidateDraft.phone}
                        onChange={(e) => candidateSearch.setDraftFilter('phone', e.target.value)}
                        placeholder="Full or partial number"
                        className="tf-input"
                      />
                    </div>

                    <FilterRangeRow>
                    <div>
                      <label htmlFor="candidate-matched-from" className="block tf-label mb-1.5">Last Matched From</label>
                      <DateField
                        id="candidate-matched-from"
                        aria-label="Last matched from"
                        value={candidateDraft.dateFrom}
                        max={candidateDraft.dateTo || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('dateFrom', v)}
                      />
                    </div>

                    <div>
                      <label htmlFor="candidate-matched-to" className="block tf-label mb-1.5">Last Matched To</label>
                      <DateField
                        id="candidate-matched-to"
                        aria-label="Last matched to"
                        value={candidateDraft.dateTo}
                        min={candidateDraft.dateFrom || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('dateTo', v)}
                      />
                    </div>
                    </FilterRangeRow>

                    <div className="sm:col-span-2">
                      <label className="block tf-label mb-1.5">Experience (years)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={candidateDraft.expMin}
                          onChange={(e) => candidateSearch.setDraftFilter('expMin', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Min"
                          min={0}
                          aria-label="Minimum experience in years"
                          className="tf-input"
                        />
                        <input
                          type="number"
                          value={candidateDraft.expMax}
                          onChange={(e) => candidateSearch.setDraftFilter('expMax', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Max"
                          min={0}
                          aria-label="Maximum experience in years"
                          className="tf-input"
                        />
                      </div>
                      {candidateDraftExpError && (
                        <p role="alert" className="mt-1 text-xs text-destructive">{candidateDraftExpError}</p>
                      )}
                    </div>
                    <div>
                      <label className="block tf-label mb-1.5">Scored Status</label>
                      <FilterSelect
                        value={candidateDraft.scored}
                        onChange={(v) => candidateSearch.setDraftFilter('scored', v as '' | 'scored' | 'not_scored')}
                        ariaLabel="Scored Status"
                        options={[
                          { value: '', label: 'All' },
                          { value: 'scored', label: 'Scored' },
                          { value: 'not_scored', label: 'Not Scored' },
                        ]}
                        className={FIELD_SELECT_CLASS}
                      />
                    </div>
                  </div>

                  {/* Active filter tags as the popup's last line — phones / tablets only. */}
                  <FilterChipsPanelLine chips={candidateFilterChips} />
                  </>
                }
                filtersPopoverFooter={
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={CANDIDATES_POPUP_KEYS.every((key) => candidateDraft[key] === CANDIDATE_FILTERS_INITIAL[key])}
                      onClick={() => CANDIDATES_POPUP_KEYS.forEach((key) => candidateSearch.setDraftFilter(key, CANDIDATE_FILTERS_INITIAL[key]))}
                    >
                      Clear all
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!!candidateDraftExpError}
                      onClick={() => {
                        candidateSearch.applyFilters();
                        setShowCandidateFilters(false);
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                }
                // Active filter tags: a popup on hovering More Filters (laptop / desktop).
                filterChips={candidateFilterChips}
                filtersOpen={showCandidateFilters}
                activeFilterCount={candidateFiltersCount}
                filtersApplied={candidateFiltersApplied}
                onClearFilters={clearCandidateFilters}
                className="mb-0"
              >
                {/* Phones sort from the Sort menu in row 2 (PhoneSortMenu). */}
                <div className="tf-jobs-sort contents">
                <SortByControl
                  value={candidateSortBy}
                  order={candidateSortOrder}
                  options={CANDIDATE_SORT_OPTIONS}
                  onChange={(v) => setCandidateSortBy(v)}
                  onToggleOrder={() => setCandidateSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                />
                </div>
                <ListViewToggle
                  value={matchDisplayMode}
                  onChange={setDisplayModeEverywhere}
                  className="tf-jobs-viewtoggle h-9 [&>button]:p-[7px] !border-brand-blue/10"
                />
              </ListToolbar>

              {/* Row 2: Select All, the rating pills and View by toggle, Expand
                  all — the same row View by Job has. */}
              <div className="tf-jobs-row2 mt-3 pt-3 border-t border-gray-200 dark:border-slate-700/60 flex flex-wrap items-center gap-2">
                {candKeys.length > 0 && (
                  <>
                    <div className="tf-jobs-select">
                    <SelectAllMenu
                      selectedCount={tickedCands.length}
                      pageCount={pageCandKeys.length}
                      totalCount={candMatchingTotal}
                      noun="candidates"
                      allSelected={allCandsSelected}
                      onSelectPage={() => {
                        setSelectedCandKeys(prev => new Set([...prev, ...pageCandKeys]));
                        setPartialCandJobs(prev => {
                          const next = { ...prev };
                          pageCandKeys.forEach(k => { delete next[k]; });
                          return next;
                        });
                      }}
                      onSelectAll={() => { void selectAllMatchingCandidates(); }}
                      onClear={clearCandSelection}
                    />
                    </div>
                    <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-300 dark:bg-slate-600 mx-1" />
                  </>
                )}
                {viewPills}
                {/* Phones: the Job Openings list's Sort menu (the inline Sort by hides). */}
                {(
                  <PhoneSortMenu<CandidateSortKey>
                    value={candidateSortBy}
                    order={candidateSortOrder}
                    options={CANDIDATE_SORT_OPTIONS}
                    orderLabels={candidateSortOrderLabels}
                    onChange={(v) => setCandidateSortBy(v)}
                    onOrderChange={setCandidateSortOrder}
                  />
                )}
                {pageCandKeys.length > 0 && (() => {
                  const allOpen = pageCandKeys.every(k => expandedCandidateGroups.has(k));
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCandidateGroups(prev => {
                          const next = new Set(prev);
                          pageCandKeys.forEach(k => (allOpen ? next.delete(k) : next.add(k)));
                          return next;
                        })
                      }
                      aria-pressed={allOpen}
                      title={allOpen ? 'Collapse' : 'Expand'}
                      /* Phones: an icon square beside Sort, like the Job Openings list's Refresh. */
                      className={`tf-jobs-refresh ${TOOLBAR_BUTTON_CLASS} sm:ml-auto`}
                    >
                      {allOpen ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
                      <span className="max-sm:sr-only">{allOpen ? 'Collapse' : 'Expand'}</span>
                    </button>
                  );
                })()}
              </div>

              {/* Row 3 — only while candidates are ticked: Actions and Clear. */}
              {renderBulkActionsRow(candViewSelectedRows, tickedCands.length, { one: 'candidate', many: 'candidates' }, false, clearCandSelection, 'candidates')}
            </div>
            )}

            {loadingCandidateRows ? (
              /* View by Candidates: expand, Candidate, Job Versions, Job Titles,
                 Latest Matched, Actions. */
              <MatchTableSkeleton cols={['w-6', 'w-32', 'w-24', 'w-28', 'w-24', 'w-16']} />
            ) : candList.error && candList.items.length === 0 ? (
              <LoadErrorState what="matched candidates" error={candList.error} onRetry={candList.refresh} retrying={candList.refreshing} />
            ) : filteredCandidateRows.length === 0 ? (
              <IllustratedEmptyState
                illustration={candidateFiltersApplied
                  ? <FolderIconIllustration icon={Search} />
                  : <FolderIconIllustration icon={Users} badge="search" />}
                title={candidateFiltersApplied ? 'No candidates match your filters' : 'No matched candidates yet'}
                description={candidateFiltersApplied
                  ? 'Try a different name, job, location, or lower the minimum match.'
                  : 'Run AI Match on a job to see matched candidates here.'}
              >
                {candidateFiltersApplied ? (
                  <Button variant="secondary" size="sm" onClick={clearCandidateFilters}>
                    Clear filters
                  </Button>
                ) : (
                  /* Same action as View by Job's "No Matching History Yet". */
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      if (!canRunAiMatch) {
                        return;
                      }
                      setViewMode('new');
                      setSelectedJob('');
                      router.push('/recruitment/ai-talent-match?view=new', { scroll: false });
                    }}
                  >
                    Run AI Match Now
                  </Button>
                )}
              </IllustratedEmptyState>
            ) : (
              /* Grouped table, matching Resume Scoring's grouped "View by
                 Candidates": one row per candidate (already email-deduped by
                 sortedCandidateRows), expandable to that candidate's full list
                 of job matches. Paginated the same way, via ListPagination. */
              <>
                {/* No tf-table-shell height cap here: the page itself scrolls,
                    and each opened candidate's job list scrolls in its own box. */}
                <div className={`${matchDisplayMode === 'grid' ? 'hidden' : 'hidden lg:block'} tf-card overflow-hidden`}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px]">
                      <thead className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                        <tr>
                          <th className="tf-th-cell w-10 pl-4 pr-1 tf-th">
                            {(() => {
                              const allPage = pageCandKeys.length > 0 && pageCandKeys.every(k => selectedCandKeys.has(k));
                              return (
                                <IconButton bare label={allPage ? 'Deselect this page' : 'Select this page'}
                                  type="button"
                                  onClick={() => {
                                    if (allPage) {
                                      setSelectedCandKeys(prev => { const next = new Set(prev); pageCandKeys.forEach(k => next.delete(k)); return next; });
                                    } else {
                                      setSelectedCandKeys(prev => new Set([...prev, ...pageCandKeys]));
                                    }
                                    setPartialCandJobs(prev => { const next = { ...prev }; pageCandKeys.forEach(k => { delete next[k]; }); return next; });
                                  }}
                                  className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                                >
                                  {allPage ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                </IconButton>
                              );
                            })()}
                          </th>
                          {candidateSortHeader('name', 'Candidate')}
                          {candidateSortHeader('jobs', 'Job Versions')}
                          {candidateSortHeader('scored', 'Scored', 'center')}
                          {candidateSortHeader('titles', 'Job Titles')}
                          {candidateSortHeader('date', 'Latest Matched')}
                          <th className="tf-th-cell text-left tf-th">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                        {paginatedCandidateRows.map((row) => {
                          const isExpanded = expandedCandidateGroups.has(row.key);
                          const distinctTitles = Array.from(new Set(row.jobs.map(j => j.jobTitle).filter(Boolean))) as string[];
                          const titlesExpanded = expandedJobChips.has(row.key);
                          const hiddenTitleCount = Math.max(0, distinctTitles.length - 2);
                          const sortedJobs = [...row.jobs].sort((a, b) => new Date(b.matchedAt).getTime() - new Date(a.matchedAt).getTime());
                          const latestJob = sortedJobs[0];

                          const candSelected = selectedCandKeys.has(row.key);
                          const candPartly = isCandPartly(row.key);
                          const candAllJobIds = bandJobsOf(row.jobs).map(j => j.historyId);
                          const candTickedJobIds = candSelected ? candAllJobIds : (partialCandJobs[row.key] ?? []);
                          return (
                            <Fragment key={row.key}>
                              <tr {...clickableRowProps}
                                /* A click anywhere on the row opens / closes its matched
                                   jobs; the tick, name, "+N more" and Actions buttons
                                   stop the click and only do their own thing. */
                                onClick={() => toggleCandidateGroupExpanded(row.key)}
                                aria-expanded={isExpanded}
                                className={`cursor-pointer transition-colors ${candSelected ? 'bg-brand-blue/[0.04]' : 'hover:bg-gray-50/70 dark:hover:bg-slate-800/40'}`}
                              >
                                <td className="tf-td pl-4 pr-1 align-top">
                                  <IconButton bare label={candSelected || candPartly ? 'Deselect candidate' : 'Select candidate'} tooltip={candPartly ? 'Some of this candidate\'s jobs are selected' : undefined}
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleSelectCand(row.key); }}
                                    aria-pressed={candSelected ? true : candPartly ? 'mixed' : false}
                                    className="inline-flex p-1 mt-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                                  >
                                    {candSelected ? (
                                      <CheckSquare className="w-4 h-4 text-brand-blue" />
                                    ) : candPartly ? (
                                      <MinusSquare className="w-4 h-4 text-brand-blue" />
                                    ) : (
                                      <Square className="w-4 h-4 text-gray-500" />
                                    )}
                                  </IconButton>
                                </td>
                                <td className="tf-td align-top">
                                  <div className="flex items-start gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <button
                                          onClick={(e) => { e.stopPropagation(); openCandidateResume(row, sortedCandidateRows); }}
                                          className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors block"
                                        >
                                          {row.name || 'Candidate'}
                                        </button>
                                        {row.best?.isArchived && <ResumeArchivedBadge />}
                                        {row.best?.isTenantUserEmail && <TeamMemberEmailBadge />}
                                      </div>
                                      {(row.candidateCid || row.email) && <div className="tf-meta truncate">{[row.candidateCid, row.email].filter(Boolean).join(' · ')}</div>}
                                    </div>
                                  </div>
                                </td>
                                <td className="tf-td align-top">
                                  <span className="tf-badge bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                                    {row.jobs.length} Job {row.jobs.length === 1 ? 'Version' : 'Versions'}
                                  </span>
                                </td>
                                {/* Scored — of the Job Versions beside it, how many this
                                    candidate has been scored against in Resume Scoring. */}
                                <td className="tf-td align-top text-center whitespace-nowrap">
                                  {scoredResumeIdsByJd ? (() => {
                                    const scoredJobs = row.jobs.filter(j => !!scoreIdFor(j.jobId, j.resumeId)).length;
                                    return (
                                      <span
                                        title={`Scored against ${scoredJobs} of ${row.jobs.length} matched job versions`}
                                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border tabular-nums ${
                                          scoredJobs > 0
                                            ? 'bg-success-subtle text-success border-success/20'
                                            : 'bg-gray-50 dark:bg-slate-800/50 text-gray-600 dark:text-slate-400 border-gray-200 dark:border-slate-700'
                                        }`}
                                      >
                                        {scoredJobs} of {row.jobs.length}
                                      </span>
                                    );
                                  })() : <span className="inline-block h-6 w-14 rounded-full bg-gray-100 dark:bg-slate-800 animate-pulse" aria-label="Loading" />}
                                </td>
                                {/* Wider Job Titles (24%, at least 15rem): the
                                    two titles read on their own lines without
                                    the candidate column taking the room. */}
                                <td className="tf-td align-top w-[24%] min-w-[15rem]">
                                  {renderJobTitlesCell(row)}
                                </td>
                                <td className="tf-td align-top whitespace-nowrap">
                                  <div className="tf-body">{formatISTDate(latestJob.matchedAt.toISOString())}</div>
                                  <div className="tf-meta">{formatISTTime(latestJob.matchedAt.toISOString())}</div>
                                </td>
                                <td className="tf-td align-top" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center gap-1.5">
                                    {/* ▾ — opens or closes this candidate's matched jobs; first in
                                        Actions, as on Resume Scoring. */}
                                    <IconButton bare label={isExpanded ? 'Collapse' : 'Expand'}
                                      type="button"
                                      onClick={() => toggleCandidateGroupExpanded(row.key)}
                                      aria-expanded={isExpanded}
                                      className={isExpanded ? ROW_ACTION_BUTTON_ACTIVE_CLASS : ROW_ACTION_BUTTON_CLASS}
                                    >
                                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                                    </IconButton>
                                    {/* View Resume in the ⋮ menu opens the resume versions
                                        popup — the same menu as this candidate's card. */}
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <IconButton bare label="Actions" type="button" className="tf-kebab-btn">
                                          <MoreVertical className="w-4 h-4" />
                                        </IconButton>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-52 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                                        <DropdownMenuItem className={actionsMenuItemClass} onSelect={() => handleAttachmentsClick(row.best)}>
                                          <Eye className="w-4 h-4 text-menu-icon-view" />
                                          <span className={MENU_ITEM_SCALE_CLASS}>View Resume</span>
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr>
                                  <td colSpan={7} className="p-0 bg-gray-50/60 dark:bg-slate-800/30">
                                    <div className="px-4 sm:px-6 py-3">
                                      {/* The rows scroll inside this box; the header row stays put. */}
                                      <div className="tf-panel max-h-[360px] overflow-auto">
                                      <table className="w-full min-w-[900px] table-auto">
                                        <thead className="sticky top-0 z-20 bg-white dark:bg-slate-900 shadow-[0_1px_0_0_var(--border)]">
                                          <tr>
                                            <th className="tf-th-cell w-10 pl-4 pr-1" />
                                            {innerJobSortHeader(row.key, 'rating', 'Match Rating', 'center', 'tf-sticky-col-left !bg-gray-50 dark:!bg-slate-800')}
                                            {innerJobSortHeader(row.key, 'jdId', 'JD ID', 'left')}
                                            {innerJobSortHeader(row.key, 'title', 'Job Title', 'left')}
                                            {innerJobSortHeader(row.key, 'jobVersion', 'Job Version', 'center')}
                                            {innerJobSortHeader(row.key, 'scored', 'Scored Status', 'left')}
                                            {innerJobSortHeader(row.key, 'date', 'Matched By / Date', 'left')}
                                            {innerJobSortHeader(row.key, 'resumeVersion', 'Resume Version', 'center')}
                                            <th className="tf-th-cell text-left text-xs font-semibold text-gray-600 dark:text-slate-300 tf-sticky-col !bg-white dark:!bg-slate-900">Actions</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                                          {pageCandidateJobs(row.key, innerJobsOf(row.key, sortedJobs)).map(job => {
                                            // Who ran the match comes from the session's `run_by_name`
                                            // (ai_talent_match_sessions.run_by); 'System' is only the
                                            // fallback for a run with no resolvable user.
                                            const jobRecord = jobs.find(j => j.id === job.jobId);
                                            const jobVersion = jobRecord?.currentVersion;
                                            // Scored against THIS job (Resume Scoring) — and its scorecard.
                                            const jobScoreId = scoreIdFor(job.jobId, job.resumeId);
                                            const jobSummaryOpen = !!jobScoreId && expandedScoreKeys.has(`${job.jobId}::${jobScoreId}`);
                                            // Prev / Next on the scorecard: this candidate's scored jobs, in table order.
                                            const candScoreNav: ScoreRef[] = innerJobsOf(row.key, sortedJobs)
                                              .map(j => ({ jdId: j.jobId, scoreId: scoreIdFor(j.jobId, j.resumeId) || '' }))
                                              .filter(r => r.scoreId);
                                            return (
                                              <Fragment key={job.historyId}>
                                              <tr {...clickableRowProps}
                                                /* A scored match opens / closes its score table; a row inside that table opens the scorecard. */
                                                onClick={() => { if (jobScoreId) toggleScoreSummary(job.jobId, job.jobTitle, jobScoreId); }}
                                                title={jobScoreId ? (jobSummaryOpen ? 'Hide score' : 'Show score') : undefined}
                                                className={`bg-white dark:bg-slate-900 ${jobScoreId ? 'cursor-pointer hover:bg-gray-50/70 dark:hover:bg-slate-800/40' : ''}`}
                                              >
                                                <td className="tf-td pl-4 pr-1" onClick={(e) => e.stopPropagation()}>
                                                  {(() => {
                                                    const ticked = candTickedJobIds.includes(job.historyId);
                                                    return (
                                                      <IconButton bare label={ticked ? 'Deselect this job match' : 'Select this job match'}
                                                        type="button"
                                                        onClick={() => {
                                                          const next = ticked
                                                            ? candTickedJobIds.filter(id => id !== job.historyId)
                                                            : [...candTickedJobIds, job.historyId];
                                                          setCandJobSelection(row.key, next, candAllJobIds);
                                                        }}
                                                        aria-pressed={ticked}
                                                        className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                                                      >
                                                        {ticked ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                                      </IconButton>
                                                    );
                                                  })()}
                                                </td>
                                                <td className="tf-td text-center tf-sticky-col-left">
                                                  {job.resumeDeleted ? (
                                                    <span className={RESUME_DELETED_BADGE_CLASS} title={RESUME_DELETED_ROW_MESSAGE}>{RESUME_DELETED_BADGE_LABEL}</span>
                                                  ) : (
                                                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${candidateScoreBadgeClass(job.score)}`}>
                                                    {toMatchRating(job.score)}
                                                  </span>
                                                  )}
                                                </td>
                                                <td className="tf-td whitespace-nowrap">
                                                  {jobRecord?.jobId
                                                    ? <JobIdBadge className="inline-flex h-6 items-center">{jobRecord.jobId}</JobIdBadge>
                                                    : <span className="tf-body-muted">-</span>}
                                                </td>
                                                <td className="tf-td tf-body">{job.jobTitle}</td>
                                                <td className="tf-td text-center whitespace-nowrap">
                                                  <span className="tf-badge border bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30">
                                                    v{jobVersion ?? 1}
                                                  </span>
                                                </td>
                                                <td className="tf-td whitespace-nowrap">
                                                  {jobScoreId ? (
                                                    <span className="tf-badge bg-success-subtle text-success border border-success/20">
                                                      <CheckCircle2 className="w-3 h-3" />
                                                      Scored
                                                    </span>
                                                  ) : (
                                                    <span className="tf-badge bg-gray-50 dark:bg-slate-800/50 text-gray-600 dark:text-slate-400 border border-gray-200 dark:border-slate-700">
                                                      <XCircle className="w-3 h-3" />
                                                      Not Scored
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="tf-td whitespace-nowrap">
                                                  <div className="tf-body">{job.matchedByName || 'System'}</div>
                                                  <div className="tf-meta">
                                                    {formatISTDate(job.matchedAt.toISOString())} · {formatISTTime(job.matchedAt.toISOString())}
                                                  </div>
                                                </td>
                                                <td className="tf-td text-center whitespace-nowrap">
                                                  <span className="tf-badge border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                                                    v{job.resumeVersion ?? 1}
                                                  </span>
                                                </td>
                                                <td className="tf-td tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                                                  {/* ▾ first, then ⋮ — the outer row's order. */}
                                                  <div className="inline-flex items-center gap-1.5">
                                                  {jobScoreId ? (
                                                    <IconButton bare label={jobSummaryOpen ? 'Hide score' : 'Show score'}
                                                      type="button"
                                                      onClick={() => toggleScoreSummary(job.jobId, job.jobTitle, jobScoreId)}
                                                      aria-expanded={jobSummaryOpen}
                                                      className={jobSummaryOpen ? ROW_ACTION_BUTTON_ACTIVE_CLASS : ROW_ACTION_BUTTON_CLASS}
                                                    >
                                                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${jobSummaryOpen ? 'rotate-180' : ''}`} />
                                                    </IconButton>
                                                  ) : (
                                                    <span /* unscored: an invisible ▾-sized slot, so ⋮ sits in one column on every row */ aria-hidden="true" className={`${ROW_ACTION_BUTTON_CLASS} invisible pointer-events-none`}>
                                                      <ChevronDown className="w-4 h-4" />
                                                    </span>
                                                  )}
                                                  <DropdownMenu mobileSheet>
                                                    <DropdownMenuTrigger asChild>
                                                      <IconButton bare label="Actions"
                                                        type="button"
                                                        className="tf-kebab-btn"
                                                      >
                                                        <MoreVertical className="w-4 h-4" />
                                                      </IconButton>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-60 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                                                      {candJobMenuItems(row, job, jobScoreId, candScoreNav)}
                                                    </DropdownMenuContent>
                                                  </DropdownMenu>
                                                  </div>
                                                </td>
                                              </tr>
                                              {jobSummaryOpen && (
                                                <tr className="bg-gray-50/60 dark:bg-slate-800/30">
                                                  <td colSpan={9} className="tf-td" onClick={(e) => e.stopPropagation()}>
                                                    {renderScoreSummary(job.jobId, job.jobTitle, jobScoreId!, candScoreNav)}
                                                  </td>
                                                </tr>
                                              )}
                                              </Fragment>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                      </div>
                                      {/* Paged on its own — a candidate matched to
                                          dozens of jobs otherwise unrolls them all. */}
                                      <ListPagination
                                        compact
                                        currentPage={candidateJobsPageOf(row.key).page}
                                        itemsPerPage={candidateJobsPageOf(row.key).size}
                                        totalItems={innerJobsOf(row.key, sortedJobs).length}
                                        onPageChange={(page) => setCandidateJobsPage(row.key, page)}
                                        onItemsPerPageChange={(size) => setCandidateJobsSize(row.key, size)}
                                        itemLabel="matched jobs"
                                      />
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Cards — the phone layout, and the Grid view at every width
                    (an opened card spans the full row). */}
                <div className={matchDisplayMode === 'grid' ? 'tf-grid-3 grid-flow-row-dense items-start' : 'tf-record-list lg:hidden'}>
                  {paginatedCandidateRows.map((row) => {
                    const isExpanded = expandedCandidateGroups.has(row.key);
                    const distinctTitles = Array.from(new Set(row.jobs.map(j => j.jobTitle).filter(Boolean))) as string[];
                    const titlesExpanded = expandedJobChips.has(row.key);
                    const hiddenTitleCount = Math.max(0, distinctTitles.length - 2);
                    const sortedJobs = [...row.jobs].sort((a, b) => new Date(b.matchedAt).getTime() - new Date(a.matchedAt).getTime());
                    const latestJob = sortedJobs[0];

                          const selectBtn = (
                          <IconButton bare label={selectedCandKeys.has(row.key) ? 'Deselect candidate' : 'Select candidate'}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleSelectCand(row.key); }}
                            aria-pressed={selectedCandKeys.has(row.key) ? true : isCandPartly(row.key) ? 'mixed' : false}
                            className="inline-flex p-1 mt-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded flex-shrink-0"
                          >
                            {selectedCandKeys.has(row.key) ? (
                              <CheckSquare className="w-4 h-4 text-brand-blue" />
                            ) : isCandPartly(row.key) ? (
                              <MinusSquare className="w-4 h-4 text-brand-blue" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </IconButton>
                          );
                            const nameBtn = (
                            <button
                              onClick={(e) => { e.stopPropagation(); openCandidateResume(row, sortedCandidateRows); }}
                              className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors block truncate max-w-full"
                            >
                              {row.name || 'Candidate'}
                            </button>
                            );
                          const nameBadge = (row.best?.isArchived || row.best?.isTenantUserEmail) ? (
                            <>
                              {row.best?.isArchived && <ResumeArchivedBadge />}
                              {row.best?.isTenantUserEmail && <TeamMemberEmailBadge />}
                            </>
                          ) : null;
                          const chevronBtn = (
                          <IconButton bare label={isExpanded ? 'Collapse' : 'Expand'}
                            type="button"
                            onClick={() => toggleCandidateGroupExpanded(row.key)}
                            aria-expanded={isExpanded}
                            className={isExpanded ? ROW_ACTION_BUTTON_ACTIVE_CLASS : ROW_ACTION_BUTTON_CLASS}
                          >
                            <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                          </IconButton>
                          );
                          const actionsMenu = (
                          <DropdownMenu mobileSheet>
                            <DropdownMenuTrigger asChild>
                              <IconButton bare label="Actions" type="button" className="tf-kebab-btn">
                                <MoreVertical className="w-4 h-4" />
                              </IconButton>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                              <DropdownMenuItem className={actionsMenuItemClass} onSelect={() => handleAttachmentsClick(row.best)}>
                                <Eye className="w-4 h-4 text-menu-icon-view" />
                                <span className={MENU_ITEM_SCALE_CLASS}>View Resume</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                          );
                        const expandedJobs = isExpanded && (() => {
                          const gridCandSelected = selectedCandKeys.has(row.key);
                          const gridAllJobIds = bandJobsOf(row.jobs).map(j => j.historyId);
                          const gridTickedJobIds = gridCandSelected ? gridAllJobIds : (partialCandJobs[row.key] ?? []);
                          const candScoreNav: ScoreRef[] = innerJobsOf(row.key, sortedJobs)
                            .map(j => ({ jdId: j.jobId, scoreId: scoreIdFor(j.jobId, j.resumeId) || '' }))
                            .filter(r => r.scoreId);
                          return (
                          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-800 cursor-default" onClick={(e) => e.stopPropagation()}>
                            <div className="tf-grid-3">
                              {pageCandidateJobs(row.key, innerJobsOf(row.key, sortedJobs)).map(job => {
                                const jobRecord = jobs.find(j => j.id === job.jobId);
                                const jobScoreId = scoreIdFor(job.jobId, job.resumeId);
                                const ticked = gridTickedJobIds.includes(job.historyId);
                                return (
                                  <div key={job.historyId} {...clickableProps}
                                    onClick={() => (jobScoreId ? openScoreDetail(job.jobId, job.jobTitle, jobScoreId, candScoreNav) : openCandidateMatch(job.historyId))}
                                    title={jobScoreId ? 'View Scorecard' : 'Open Match'}
                                    className={`rounded-lg border p-3 cursor-pointer transition-colors ${
                                      ticked ? 'border-brand-blue/40 bg-brand-blue/[0.06]' : 'border-gray-200 dark:border-slate-700 bg-gray-50/60 dark:bg-slate-800/30 hover:border-brand-blue/30 hover:bg-white dark:hover:bg-slate-900'
                                    }`}
                                  >
                                    <div className="flex items-start gap-2">
                                      <IconButton bare label={ticked ? 'Deselect this job match' : 'Select this job match'}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const next = ticked
                                            ? gridTickedJobIds.filter(id => id !== job.historyId)
                                            : [...gridTickedJobIds, job.historyId];
                                          setCandJobSelection(row.key, next, gridAllJobIds);
                                        }}
                                        aria-pressed={ticked}
                                        className="inline-flex p-0.5 mt-0.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded flex-shrink-0"
                                      >
                                        {ticked ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                      </IconButton>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          {jobRecord?.jobId && <JobIdBadge>{jobRecord.jobId}</JobIdBadge>}
                                          <span className="tf-label truncate" title={job.jobTitle}>{job.jobTitle}</span>
                                          <span className="tf-badge text-2xs border bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30 shrink-0">
                                            v{jobRecord?.currentVersion ?? 1}
                                          </span>
                                        </div>
                                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                          {job.resumeDeleted ? (
                                            <span className={RESUME_DELETED_BADGE_CLASS} title={RESUME_DELETED_ROW_MESSAGE}>{RESUME_DELETED_BADGE_LABEL}</span>
                                          ) : (
                                            <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${candidateScoreBadgeClass(job.score)}`}>
                                            {toMatchRating(job.score)}
                                          </span>
                                          )}
                                          {jobScoreId ? (
                                            <span className="tf-badge bg-success-subtle text-success border border-success/20">
                                              <CheckCircle2 className="w-3 h-3" />
                                              Scored
                                            </span>
                                          ) : (
                                            <span className="tf-badge bg-gray-50 dark:bg-slate-800/50 text-gray-600 dark:text-slate-400 border border-gray-200 dark:border-slate-700">
                                              <XCircle className="w-3 h-3" />
                                              Not Scored
                                            </span>
                                          )}
                                        </div>
                                        <div className="mt-1 flex items-center gap-1 tf-meta">
                                          <Calendar className="w-3 h-3" />
                                          <span className="truncate">{job.matchedByName || 'System'} · {formatISTDate(job.matchedAt.toISOString())} <span className="text-gray-500">{formatISTTime(job.matchedAt.toISOString())}</span></span>
                                        </div>
                                      </div>
                                      {/* Stops clicks here, as the list's Actions cell does — the
                                          menu's portal clicks still bubble through React. */}
                                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                        <DropdownMenu mobileSheet>
                                          <DropdownMenuTrigger asChild>
                                            <IconButton bare label="Actions" type="button" className="tf-kebab-btn">
                                              <MoreVertical className="w-4 h-4" />
                                            </IconButton>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end" className="w-60 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                                            {candJobMenuItems(row, job, jobScoreId, candScoreNav)}
                                          </DropdownMenuContent>
                                        </DropdownMenu>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            <ListPagination
                              compact
                              currentPage={candidateJobsPageOf(row.key).page}
                              itemsPerPage={candidateJobsPageOf(row.key).size}
                              totalItems={innerJobsOf(row.key, sortedJobs).length}
                              onPageChange={(page) => setCandidateJobsPage(row.key, page)}
                              onItemsPerPageChange={(size) => setCandidateJobsSize(row.key, size)}
                              itemLabel="matched jobs"
                            />
                          </div>
                          );
                        })();
                    /* Phone / tablet list mode: the shared record card. The Grid view
                       (a display option at every width) keeps its own card below. */
                    if (matchDisplayMode !== 'grid') {
                      return (
                        <MobileRecordCard
                          key={row.key}
                          onClick={() => toggleCandidateGroupExpanded(row.key)}
                          aria-expanded={isExpanded}
                          selected={selectedCandKeys.has(row.key)}
                          select={selectBtn}
                          title={nameBtn}
                          badges={nameBadge ?? undefined}
                          meta={[{ icon: <Mail />, label: [row.candidateCid, row.email].filter(Boolean).join(' · ') || null }]}
                          fields={[
                            {
                              label: 'Latest Matched',
                              value: <>{formatISTDate(latestJob.matchedAt.toISOString())} <span className="text-gray-500">{formatISTTime(latestJob.matchedAt.toISOString())}</span></>,
                            },
                          ]}
                          footer={
                            <>
                              <MobileStatChip tone="info" icon={<Briefcase />}>
                                {row.jobs.length} Job {row.jobs.length === 1 ? 'Version' : 'Versions'}
                              </MobileStatChip>
                              {/* Scored — of this candidate's matched jobs, how many have been
                                  scored against that job in Resume Scoring. */}
                              {scoredResumeIdsByJd && (
                                <MobileStatChip tone="success" icon={<CheckCircle2 />}>
                                  {row.jobs.filter(j => !!scoreIdFor(j.jobId, j.resumeId)).length} of {row.jobs.length} Scored
                                </MobileStatChip>
                              )}
                            </>
                          }
                          actions={<>{chevronBtn}{actionsMenu}</>}
                        >
                          <div className="mt-2">
                            {renderJobTitlesCell(row)}
                          </div>
                          {expandedJobs}
                        </MobileRecordCard>
                      );
                    }
                    return (
                      <Fragment key={row.key}>
                      <div key={row.key} {...clickableProps}
                        onClick={() => toggleCandidateGroupExpanded(row.key)}
                        aria-expanded={isExpanded}
                        className={`relative group rounded-xl border bg-white dark:bg-slate-900 p-3 shadow-sm cursor-pointer min-w-0 ${
                          selectedCandKeys.has(row.key) ? 'border-brand-blue/40 !bg-brand-blue/[0.04]' : 'border-gray-200 dark:border-slate-700'
                        } ${isExpanded ? '!border-brand-blue/40' : ''} ${gridCardSelectedClass(selectedCandKeys.has(row.key))}`}
                      >
                        {/* Grid card: the shared round select seal in place of
                            the list's square toggle. */}
                        <GridCardSelect
                          selected={selectedCandKeys.has(row.key)}
                          onToggle={() => handleSelectCand(row.key)}
                          label={row.name || 'candidate'}
                          selectionActive={selectedCandKeys.size > 0}
                          partial={isCandPartly(row.key)}
                          className="top-3 left-3"
                        />
                        <div className="flex items-start gap-3 mb-2 pl-7">
                          <div className="min-w-0 flex-1">
                            {/* max-w-full: a button sizes to its text, so without it `truncate`
                                never engaged and a long name ran past the card on a phone. */}
                            <div className="flex items-center gap-2 min-w-0">
                              {nameBtn}
                              {nameBadge}
                            </div>
                            {(row.candidateCid || row.email) && <div className="tf-meta truncate">{[row.candidateCid, row.email].filter(Boolean).join(' · ')}</div>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span className="tf-badge bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                            {row.jobs.length} Job {row.jobs.length === 1 ? 'Version' : 'Versions'}
                          </span>
                          {/* Scored — of this candidate's matched jobs, how many have been
                              scored against that job in Resume Scoring. */}
                          {scoredResumeIdsByJd && (
                            <span className="tf-meta">
                              <span className="font-medium text-gray-700 dark:text-slate-300">Scored:</span>{' '}
                              {row.jobs.filter(j => !!scoreIdFor(j.jobId, j.resumeId)).length} of {row.jobs.length}
                            </span>
                          )}
                        </div>

                        <div className="mb-2">
                          {renderJobTitlesCell(row)}
                        </div>

                        {/* Footer (Resume Scoring's grid card): Latest Matched on the
                            left, ▾ (open this candidate's jobs) and ⋮ on the right. */}
                        <div className="mt-1 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex-1 min-w-0 tf-meta">
                            <div className="tf-micro-hint uppercase tracking-wide">Latest Matched</div>
                            <div className="truncate">
                              <span className="text-gray-700 dark:text-slate-300">{formatISTDate(latestJob.matchedAt.toISOString())}</span>{' '}
                              <span className="text-gray-500">{formatISTTime(latestJob.matchedAt.toISOString())}</span>
                            </div>
                          </div>
                          {chevronBtn}
                          {actionsMenu}
                        </div>

                      </div>
                      {/* Grid: the card keeps its size; its matched jobs are a
                          full-width strip after it (dense flow keeps the rest of
                          that row's cards beside it). */}
                      {expandedJobs && (
                        <div className="col-span-full rounded-xl border border-brand-blue/30 bg-white p-3 sm:p-4 shadow-sm shadow-brand-blue/5 dark:bg-slate-900 [&>*:first-child]:!mt-0 [&>*:first-child]:!pt-0 [&>*:first-child]:!border-t-0">
                          {expandedJobs}
                        </div>
                      )}
                      </Fragment>
                    );
                  })}
                </div>

                <ListPagination
                  currentPage={candidateCurrentPage}
                  itemsPerPage={candidateItemsPerPage}
                  totalItems={candList.total}
                  onPageChange={setCandidateCurrentPage}
                  onItemsPerPageChange={setCandidateItemsPerPage}
                  itemLabel="candidates"
                />
              </>
            )}
          </div>
        )}

        {/* ── All Resumes (in-page) — flat, un-deduped candidate-to-job
            matches ─────────────────────────────────────────────────────── */}
        {historyPageView === 'resumes' && (
          <>
            <div ref={historyListSectionRef} className="scroll-mt-4" aria-hidden="true" />

            <div className="tf-card p-3 sm:p-4 mb-4">
              <ListToolbar
                searchValue={candidateSearchQuery}
                onSearchChange={candidateSearch.setQuery}
                searchDebounceMs={0}
                searchPlaceholder="Search candidates by name, email or job..."
                leadingActions={
                  <div className="tf-jobs-filter-pills contents">
                    {candidateLocations.length > 0 && (
                      <SearchableSelect
                        className="w-full sm:w-48"
                        value={candidateFilterLocation === 'all' ? '' : candidateFilterLocation}
                        onChange={(v) => candidateSearch.setFilter('location', v || 'all')}
                        options={candidateLocations.map(loc => ({ value: loc, label: loc }))}
                        allLabel="All Locations"
                        placeholder="All Locations"
                        searchPlaceholder="Search location..."
                        ariaLabel="Filter by location"
                      />
                    )}
                  </div>
                }
                onFiltersOpenChange={onCandidateFiltersOpenChange}
                filtersPopover={
                  /* Same fields as "View by Candidates" — one filter set for
                     both, since "All Resumes" is that view's rows un-collapsed. */
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">


                    <div>
                      <label className="block tf-label mb-1.5">Minimum Match</label>
                      <FilterSelect
                        value={String(candidateDraft.minScore)}
                        onChange={(v) => candidateSearch.setDraftFilter('minScore', Number(v))}
                        ariaLabel="Minimum Match"
                        options={[
                          { value: '0', label: 'Any score' },
                          { value: '5', label: '5 and above' },
                          { value: '7', label: '7 and above' },
                          { value: '8', label: '8 and above' },
                          { value: '9', label: '9 and above' },
                        ]}
                        className={FIELD_SELECT_CLASS}
                      />
                    </div>

                    <div>
                      <label className="block tf-label mb-1.5">Job Count</label>
                      <label className="tf-panel flex items-center gap-2 px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={candidateDraft.multiJob}
                          onChange={(e) => candidateSearch.setDraftFilter('multiJob', e.target.checked)}
                        />
                        <span className="tf-body">Matched 2+ jobs</span>
                      </label>
                    </div>

                    <div>
                      <label htmlFor="resume-phone" className="block tf-label mb-1.5">Mobile No</label>
                      <input
                        id="resume-phone"
                        type="text"
                        value={candidateDraft.phone}
                        onChange={(e) => candidateSearch.setDraftFilter('phone', e.target.value)}
                        placeholder="Full or partial number"
                        className="tf-input"
                      />
                    </div>

                    <div>
                      <label className="block tf-label mb-1.5">Scored Status</label>
                      <FilterSelect
                        value={candidateDraft.scored}
                        onChange={(v) => candidateSearch.setDraftFilter('scored', v as '' | 'scored' | 'not_scored')}
                        ariaLabel="Scored Status"
                        options={[
                          { value: '', label: 'All' },
                          { value: 'scored', label: 'Scored' },
                          { value: 'not_scored', label: 'Not Scored' },
                        ]}
                        className={FIELD_SELECT_CLASS}
                      />
                    </div>
                    <FilterRangeRow>
                    <div>
                      <label htmlFor="resume-matched-from" className="block tf-label mb-1.5">Last Matched From</label>
                      <DateField
                        id="resume-matched-from"
                        aria-label="Last matched from"
                        value={candidateDraft.dateFrom}
                        max={candidateDraft.dateTo || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('dateFrom', v)}
                      />
                    </div>

                    <div>
                      <label htmlFor="resume-matched-to" className="block tf-label mb-1.5">Last Matched To</label>
                      <DateField
                        id="resume-matched-to"
                        aria-label="Last matched to"
                        value={candidateDraft.dateTo}
                        min={candidateDraft.dateFrom || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('dateTo', v)}
                      />
                    </div>
                    </FilterRangeRow>


                    <div>
                      <label htmlFor="resume-cid" className="block tf-label mb-1.5">Candidate ID</label>
                      <input
                        id="resume-cid"
                        type="text"
                        value={candidateDraft.cid}
                        onChange={(e) => candidateSearch.setDraftFilter('cid', e.target.value)}
                        placeholder="e.g. CID-0001"
                        className="tf-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="resume-job-code" className="block tf-label mb-1.5">Job ID</label>
                      <input
                        id="resume-job-code"
                        type="text"
                        value={candidateDraft.jobCode}
                        onChange={(e) => candidateSearch.setDraftFilter('jobCode', e.target.value)}
                        placeholder="e.g. JD-001"
                        className="tf-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="resume-skills" className="block tf-label mb-1.5">Skills</label>
                      <input
                        id="resume-skills"
                        type="text"
                        value={candidateDraft.skills}
                        onChange={(e) => candidateSearch.setDraftFilter('skills', e.target.value)}
                        placeholder="Any skill"
                        className="tf-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="resume-uploaded-by" className="block tf-label mb-1.5">Uploaded By</label>
                      <input
                        id="resume-uploaded-by"
                        type="text"
                        value={candidateDraft.uploadedBy}
                        onChange={(e) => candidateSearch.setDraftFilter('uploadedBy', e.target.value)}
                        placeholder="Uploader name"
                        className="tf-input"
                      />
                    </div>


                    <FilterRangeRow>
                    <div>
                      <label htmlFor="resume-uploaded-from" className="block tf-label mb-1.5">Uploaded From</label>
                      <DateField
                        id="resume-uploaded-from"
                        aria-label="Uploaded from"
                        value={candidateDraft.uploadedFrom}
                        max={candidateDraft.uploadedTo || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('uploadedFrom', v)}
                      />
                    </div>

                    <div>
                      <label htmlFor="resume-uploaded-to" className="block tf-label mb-1.5">Uploaded To</label>
                      <DateField
                        id="resume-uploaded-to"
                        aria-label="Uploaded to"
                        value={candidateDraft.uploadedTo}
                        min={candidateDraft.uploadedFrom || undefined}
                        onChange={(v) => candidateSearch.setDraftFilter('uploadedTo', v)}
                      />
                    </div>
                    </FilterRangeRow>

                    <div className="sm:col-span-2">
                      <label className="block tf-label mb-1.5">Resume Versions (count)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={candidateDraft.versionCountMin}
                          onChange={(e) => candidateSearch.setDraftFilter('versionCountMin', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Min"
                          min={0}
                          aria-label="Minimum number of resume versions"
                          className="tf-input"
                        />
                        <input
                          type="number"
                          value={candidateDraft.versionCountMax}
                          onChange={(e) => candidateSearch.setDraftFilter('versionCountMax', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Max"
                          min={0}
                          aria-label="Maximum number of resume versions"
                          className="tf-input"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block tf-label mb-1.5">Experience (years)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={candidateDraft.expMin}
                          onChange={(e) => candidateSearch.setDraftFilter('expMin', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Min"
                          min={0}
                          aria-label="Minimum experience in years"
                          className="tf-input"
                        />
                        <input
                          type="number"
                          value={candidateDraft.expMax}
                          onChange={(e) => candidateSearch.setDraftFilter('expMax', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Max"
                          min={0}
                          aria-label="Maximum experience in years"
                          className="tf-input"
                        />
                      </div>
                      {candidateDraftExpError && (
                        <p role="alert" className="mt-1 text-xs text-destructive">{candidateDraftExpError}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="resume-version" className="block tf-label mb-1.5">Resume Version</label>
                      <input
                        id="resume-version"
                        type="number"
                        min={1}
                        value={candidateDraft.resumeVersion}
                        onChange={(e) => candidateSearch.setDraftFilter('resumeVersion', e.target.value)}
                        placeholder="e.g. 2"
                        className="tf-input"
                      />
                    </div>
                    {candidateJobTitles.length > 0 && (
                      <div>
                        <label className="block tf-label mb-1.5">Matched Job</label>
                        <FilterSelect
                          value={candidateDraft.job}
                          onChange={(v) => candidateSearch.setDraftFilter('job', v)}
                          ariaLabel="Matched Job"
                          options={[
                            { value: 'all', label: 'All Jobs' },
                            ...candidateJobTitles.map(title => ({ value: title, label: clampOptionLabel(title), title: title })),
                          ]}
                          className={FIELD_SELECT_CLASS}
                        />
                      </div>
                    )}
                  </div>

                  {/* Active filter tags as the popup's last line — phones / tablets only. */}
                  <FilterChipsPanelLine chips={candidateFilterChips} />
                  </>
                }
                filtersPopoverFooter={
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={RESUMES_POPUP_KEYS.every((key) => candidateDraft[key] === CANDIDATE_FILTERS_INITIAL[key])}
                      onClick={() => RESUMES_POPUP_KEYS.forEach((key) => candidateSearch.setDraftFilter(key, CANDIDATE_FILTERS_INITIAL[key]))}
                    >
                      Clear all
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!!candidateDraftExpError}
                      onClick={() => {
                        candidateSearch.applyFilters();
                        setShowCandidateFilters(false);
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                }
                // Active filter tags: a popup on hovering More Filters (laptop / desktop).
                filterChips={candidateFilterChips}
                filtersOpen={showCandidateFilters}
                activeFilterCount={candidateFiltersCount}
                filtersApplied={candidateFiltersApplied}
                onClearFilters={clearCandidateFilters}
                countBadge={
                  <ListCountBadge
                    filtered={filteredAllResumeRows.length}
                    total={allResumeRows.length}
                    noun="resume"
                  />
                }
              >
                <div className="flex items-center gap-2">
                  <span className="tf-label hidden sm:inline">Sort by</span>
                  <div className="inline-flex items-center bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-full p-0.5 hover:border-brand-blue/30 transition-colors">
                    <FilterSelect
                      value={candidateSortBy}
                      onChange={(v) => setCandidateSortBy(v as CandidateSortKey)}
                      ariaLabel="Sort resumes by"
                      options={[
                        { value: 'score', label: 'Match Rating' },
                        { value: 'name', label: 'Candidate Name' },
                        { value: 'date', label: 'Match Date' },
                      ]}
                      className="w-auto sm:w-auto data-[size=default]:h-8 sm:data-[size=default]:h-8 py-0 sm:py-0 pl-3 sm:pl-3 pr-2 sm:pr-2 border-0 bg-transparent dark:bg-transparent shadow-none rounded-full sm:rounded-full font-medium text-gray-800 dark:text-slate-200"
                    />
                    <IconButton bare label={candidateSortOrder === 'asc' ? 'Sort descending' : 'Sort ascending'}
                      type="button"
                      onClick={() => setCandidateSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                      className="ml-0.5 h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:border-brand-blue/30 hover:text-brand-blue transition-colors"
                    >
                      <ArrowUpDown className={`w-3.5 h-3.5 transition-transform ${candidateSortOrder === 'asc' ? '' : 'rotate-180'}`} />
                    </IconButton>
                  </div>
                </div>
              </ListToolbar>

              {/* View pills — merged into this same toolbar card; see the
                  "candidates" view's own copy for why this is duplicated per
                  view rather than shared. This copy also carries Score/Invite
                  for the table's checkbox selection — the only one of the
                  three sub-views that has a selection at all — sitting at the
                  row's right end via ml-auto, same treatment the single-job
                  results toolbar's own Score/Invite group uses. */}
              <div className="flex items-center gap-2 flex-wrap mb-3">
                <span className="tf-body-secondary">Show:</span>
                {([
                  // This copy renders only while historyPageView === 'resumes' —
                  // see the "candidates" copy's comment for why the other two
                  // are hardcoded false rather than re-tested here.
                  { id: 'list', label: 'View by Job', active: false, open: openHistoryListView },
                  { id: 'candidates', label: 'View by Candidates', active: false, open: openCandidatesView },
                  { id: 'resumes', label: 'All Resumes', active: !candidateRatingBand, open: openAllResumesView },
                ] as const).map(view => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => { setCandidateRatingBand(null); void view.open(); }}
                    aria-pressed={view.active}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-all ${
                      view.active
                        ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                        : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
                    }`}
                  >
                    {view.label}
                  </button>
                ))}

                {([
                  { id: 'exact', label: 'Rating-10' },
                  { id: 'partial', label: 'Rating-9-7' },
                  { id: 'no_match', label: 'Rating Below 7' },
                ] as const).map(band => (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => {
                      setCandidateRatingBand(candidateRatingBand === band.id ? null : band.id);
                      void openAllResumesView();
                    }}
                    aria-pressed={candidateRatingBand === band.id}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-all ${
                      candidateRatingBand === band.id
                        ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                        : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
                    }`}
                  >
                    {band.label}
                  </button>
                ))}

                {selectedAllResumeEntries.length > 0 && (
                  /* The selection's actions, set apart from the view pills by
                     a divider so they don't read as one more filter. */
                  <div className="flex flex-wrap items-center gap-2 sm:ml-1">
                    <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-300 dark:bg-slate-600 mr-1" />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!canRunScoring) {
                          return;
                        }
                        void handleScoreSelectedAllResumes();
                      }}
                      aria-disabled={!canRunScoring}
                      className={`${(!canRunScoring ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                      title={!canRunScoring ? 'You do not have permission to score resumes' : undefined}
                      icon={<ClipboardList className="w-3.5 h-3.5" />}
                    >
                      Score ({selectedAllResumeEntries.length})
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="primary" size="sm" icon={<Send className="w-3.5 h-3.5" />}>
                          Invite ({selectedAllResumeEntries.length})
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                        <DropdownMenuItem
                          className={`${actionsMenuItemClass} ${!canInviteAssessmentFromMatch ? 'opacity-50' : ''}`}
                          aria-disabled={!canInviteAssessmentFromMatch}
                          title={!canInviteAssessmentFromMatch ? ASSESSMENT_INVITE_DENIED : undefined}
                          onSelect={(e) => {
                            if (!canInviteAssessmentFromMatch) {
                              e.preventDefault();
                              return;
                            }
                            inviteSelectedAllResumes('assessment');
                          }}
                        >
                          <ClipboardList className="w-4 h-4 text-menu-icon-view" />
                          <span className={MENU_ITEM_SCALE_CLASS}>Invite Assessment</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className={`${actionsMenuItemClass} ${!canInviteAIInterviewFromMatch ? 'opacity-50' : ''}`}
                          aria-disabled={!canInviteAIInterviewFromMatch}
                          title={!canInviteAIInterviewFromMatch ? AI_INTERVIEW_INVITE_DENIED : undefined}
                          onSelect={(e) => {
                            if (!canInviteAIInterviewFromMatch) {
                              e.preventDefault();
                              return;
                            }
                            inviteSelectedAllResumes('interview');
                          }}
                        >
                          <Video className="w-4 h-4 text-menu-icon-ai" />
                          <span className={MENU_ITEM_SCALE_CLASS}>Invite AI Interview</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )}

                <ListViewToggle value={matchDisplayMode} onChange={setDisplayModeEverywhere} className="ml-auto h-9 [&>button]:p-[7px]" />
              </div>

            </div>

            {loadingCandidateRows ? (
              /* All Resumes table: select, Match Rating, Candidate Name, Job
                 Title, Email, Phone, Location, Skills, Experience, Uploaded By,
                 Uploaded Date, Resume Version, Attachments, Scored Status,
                 Actions. */
              <MatchTableSkeleton
                cols={['w-6', 'w-20', 'w-28', 'w-24', 'w-28', 'w-20', 'w-20', 'w-24', 'w-16', 'w-24', 'w-20', 'w-20', 'w-16', 'w-20', 'w-16']}
              />
            ) : candList.error && candList.items.length === 0 ? (
              <LoadErrorState what="matched resumes" error={candList.error} onRetry={candList.refresh} retrying={candList.refreshing} className="tf-panel" />
            ) : filteredAllResumeRows.length === 0 ? (
              <div className="tf-panel p-8 sm:p-10 text-center">
                <div className="w-12 h-12 rounded-full bg-brand-blue/10 text-brand-blue flex items-center justify-center mx-auto mb-3">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="tf-section-title sm:text-lg mb-2">
                  {candidateFiltersApplied ? 'No resumes match your filters' : 'No matched resumes yet'}
                </h3>
                <p className="tf-body-secondary max-w-md mx-auto">
                  {candidateFiltersApplied
                    ? 'Try a different name, job, location, or lower the minimum match.'
                    : 'Run AI Match on a job to see matched resumes here.'}
                </p>
                {candidateFiltersApplied && (
                  <Button variant="secondary" size="sm" onClick={clearCandidateFilters} className="mt-4">
                    Clear filters
                  </Button>
                )}
              </div>
            ) : matchDisplayMode === 'grid' ? (
              <>
              {/* p-2 leaves room for each card's corner select seal. */}
              <div className="tf-grid-4 p-2">
                {paginatedAllResumeRows.map(({ key, row, job }) => {
                  const scored = row.resumeId ? allScoredResumeIds.has(row.resumeId) : false;
                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      onClick={() => openCandidateResume(row, sortedAllResumeRows.map(entry => entry.row))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openCandidateResume(row, sortedAllResumeRows.map(entry => entry.row));
                        }
                      }}
                      className={`group relative text-left bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] shadow-sm shadow-brand-blue/5 hover:shadow-md hover:border-brand-blue/20 hover:-translate-y-0.5 transition-all p-4 flex flex-col gap-3 cursor-pointer ${gridCardSelectedClass(selectedAllResumeKeys.has(key))}`}
                    >
                      <GridCardSelect
                        selected={selectedAllResumeKeys.has(key)}
                        onToggle={() => toggleAllResumeSelected(key)}
                        label={row.name || 'candidate'}
                        selectionActive={selectedAllResumeKeys.size > 0}
                      />
                      <div className="flex items-start gap-2.5 pl-7">
                        <NameAvatar name={row.name} fallback={row.email} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="font-medium text-gray-900 dark:text-slate-50 truncate">{row.name || 'Unknown'}</p>
                            {row.best?.isArchived && <ResumeArchivedBadge />}
                            {row.best?.isTenantUserEmail && <TeamMemberEmailBadge />}
                          </div>
                          <p className="tf-meta truncate">{[row.candidateCid, row.email].filter(Boolean).join(' · ') || '—'}</p>
                        </div>
                        {job.resumeDeleted ? (
                          <span className={RESUME_DELETED_BADGE_CLASS} title={RESUME_DELETED_ROW_MESSAGE}>{RESUME_DELETED_BADGE_LABEL}</span>
                        ) : (
                          <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border flex-shrink-0 ${candidateScoreBadgeClass(job.score)}`}>
                          {toMatchRating(job.score)}
                        </span>
                        )}
                      </div>

                      <button
                        onClick={(e) => { e.stopPropagation(); openCandidateMatch(job.historyId); }}
                        className="text-xs text-gray-600 dark:text-slate-400 hover:text-brand-blue hover:underline truncate text-left"
                        title={`Open ${job.jobTitle} match`}
                      >
                        {job.jobTitle}
                      </button>

                      <div className="flex flex-wrap gap-1">
                        <SkillsList
                          skills={row.best.skills}
                          chipClassName="inline-flex items-center px-2 py-0.5 rounded-full text-2xs bg-brand-blue/10 text-brand-blue border border-brand-blue/20 whitespace-nowrap"
                          moreClassName="inline-flex items-center px-2 py-0.5 rounded-full text-2xs text-brand-blue font-medium whitespace-nowrap hover:bg-brand-blue/10 transition-colors cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {scored ? (
                          <span className="tf-badge bg-success-subtle text-success text-2xs">
                            <CheckCircle className="w-3 h-3" />
                            Scored
                          </span>
                        ) : (
                          <span className="tf-badge bg-gray-100 dark:bg-slate-800 tf-micro-hint">
                            <XCircle className="w-3 h-3" />
                            Not Scored
                          </span>
                        )}
                        {row.location && (
                          <span className="tf-micro-hint truncate">{row.location}</span>
                        )}
                      </div>

                      <div className="flex items-center justify-between tf-meta pt-2 border-t border-gray-100 dark:border-slate-800">
                        <span>{row.experience || '—'}</span>
                        <div {...clickableProps}
                          onClick={(e) => { e.stopPropagation(); handleAttachmentsClick(row.best); }}
                          className="inline-flex items-center gap-1 hover:text-brand-blue transition-colors"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {row.best.attachmentCount || 1}
                        </div>
                      </div>

                      <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-blue bg-brand-blue/5 hover:bg-brand-blue/10 ring-1 ring-brand-blue/20 rounded-lg transition-colors">
                        <Eye className="w-3.5 h-3.5" />
                        View Details
                      </div>
                    </div>
                  );
                })}
              </div>

              <ListPagination
                currentPage={resumeCurrentPage}
                itemsPerPage={resumeItemsPerPage}
                totalItems={sortedAllResumeRows.length}
                onPageChange={setResumeCurrentPage}
                onItemsPerPageChange={setResumeItemsPerPage}
                itemLabel="resumes"
              />
              </>
            ) : (
              <>
                <div className="hidden lg:block max-h-[calc(100dvh-20rem)] overflow-auto tf-card tf-table-shell">
                  <table className="w-full min-w-[1600px] table-auto">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        {/* Select + Match Rating stack as TWO sticky-left columns —
                            the shared `tf-sticky-col-left` class alone can't do this
                            (it always pins to `left: 0`, so a second copy would sit
                            on top of the first instead of beside it), so Match
                            Rating gets its own explicit offset equal to this
                            checkbox column's fixed width instead. */}
                        <th className="tf-th-cell w-12 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 sticky left-0 z-[8] tf-th">
                          <input
                            type="checkbox"
                            aria-label="Select all"
                            checked={sortedAllResumeRows.length > 0 && selectedAllResumeKeys.size === sortedAllResumeRows.length}
                            onChange={(e) => {
                              setSelectedAllResumeKeys(e.target.checked ? new Set(sortedAllResumeRows.map(r => r.key)) : new Set());
                            }}
                          />
                        </th>
                        <th className="tf-th-cell text-center tf-th bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 sticky left-12 z-[8] shadow-[1px_0_0_0_var(--border)]">
                          Match Rating
                        </th>
                        {['Candidate Name', 'Candidate ID', 'Email', 'Phone', 'Location', 'Job ID', 'Job Title', 'Job Version', 'Skills', 'Experience', 'Uploaded By', 'Uploaded Date', 'Resume Version', 'Attachments', 'Scored Status'].map((label) => (
                          <th
                            key={label}
                            className={`font-semibold ${label === 'Job Version' || label === 'Resume Version' ? 'text-center' : 'text-left'} py-3 px-4 text-xs text-gray-600 dark:text-slate-300 whitespace-nowrap align-middle bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700`}
                          >
                            {label}
                          </th>
                        ))}
                        <th className="tf-th-cell text-left tf-th bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 tf-sticky-col">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedAllResumeRows.map(({ key, row, job }, index) => (
                        <tr key={key} {...clickableRowProps}
                          onClick={() => openCandidateResume(row, sortedAllResumeRows.map(entry => entry.row))}
                          className={`border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
                            index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-gray-50/50 dark:bg-slate-800/30'
                          }`}
                        >
                          <td
                            className={`py-3 px-4 align-middle whitespace-nowrap sticky left-0 z-[5] ${
                              index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-gray-50 dark:bg-slate-800'
                            }`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.name || 'candidate'}`}
                              checked={selectedAllResumeKeys.has(key)}
                              onChange={() => toggleAllResumeSelected(key)}
                            />
                          </td>
                          <td
                            className={`text-center py-3 px-4 align-middle whitespace-nowrap sticky left-12 z-[5] shadow-[1px_0_0_0_var(--border)] ${
                              index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-gray-50 dark:bg-slate-800'
                            }`}
                          >
                            {job.resumeDeleted ? (
                              <span className={RESUME_DELETED_BADGE_CLASS} title={RESUME_DELETED_ROW_MESSAGE}>{RESUME_DELETED_BADGE_LABEL}</span>
                            ) : (
                              <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${candidateScoreBadgeClass(job.score)}`}>
                              {toMatchRating(job.score)}
                            </span>
                            )}
                          </td>
                          <td className="tf-td whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <NameAvatar name={row.name} fallback={row.email} size="md" />
                              <span className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline">
                                {row.name || 'Unknown'}
                              </span>
                              {row.best?.isArchived && <ResumeArchivedBadge />}
                              {row.best?.isTenantUserEmail && <TeamMemberEmailBadge />}
                            </div>
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {row.candidateCid ? row.candidateCid : <span className="text-gray-500 dark:text-slate-500">-</span>}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {row.email ? row.email : <span className="text-gray-500 dark:text-slate-500">-</span>}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {(() => {
                              const numbers = splitPhoneNumbers(row.phone, 2);
                              return numbers.length > 0
                                ? <div className="flex flex-col gap-0.5">{numbers.map((num, i) => <span key={i}>{num}</span>)}</div>
                                : <span className="text-gray-500 dark:text-slate-500">-</span>;
                            })()}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {row.location ? row.location : <span className="text-gray-500 dark:text-slate-500">-</span>}
                          </td>
                          {/* Job ID — the job this match ran against, its JD code
                              off the job record (the badge every list uses). */}
                          <td className="tf-td whitespace-nowrap">
                            {(() => {
                              // The job record first; the match session's own joined
                              // JD code covers a job outside the loaded job list.
                              const jdCode = jobs.find(j => j.id === job.jobId)?.jobId
                                || allMatchSessions.find(s => s.id === job.historyId)?.jd_job_id;
                              return jdCode
                                ? <JobIdBadge>{jdCode}</JobIdBadge>
                                : <span className="text-gray-500 dark:text-slate-500">-</span>;
                            })()}
                          </td>
                          <td className="tf-td">
                            <button
                              onClick={(e) => { e.stopPropagation(); openCandidateMatch(job.historyId); }}
                              className="block max-w-[220px] truncate text-sm text-gray-700 dark:text-slate-300 hover:text-brand-blue hover:underline text-left"
                              title={`Open ${job.jobTitle} match`}
                            >
                              {job.jobTitle}
                            </button>
                          </td>
                          {/* Job Version — the matched JD version, the chip the
                              Match History popup's Job Version column draws. */}
                          <td className="tf-td text-center whitespace-nowrap">
                            {(() => {
                              const jobVersion = jobs.find(j => j.id === job.jobId)?.currentVersion
                                ?? allMatchSessions.find(s => s.id === job.historyId)?.jd_version_number;
                              return jobVersion
                                ? (
                                  <span className="tf-badge border bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30">
                                    v{jobVersion}
                                  </span>
                                )
                                : <span className="text-gray-500 dark:text-slate-500">-</span>;
                            })()}
                          </td>
                          <td className="tf-td min-w-[220px] max-w-[260px]">
                            {/* One chip shown in full, the rest collapse into
                                "+N more" — flex-nowrap so a row with more/longer
                                skills than another never grows taller than it. */}
                            <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                              <SkillsList
                                skills={row.best.skills}
                                max={1}
                                chipClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-brand-blue/10 text-brand-blue border border-brand-blue/20 min-w-0 shrink truncate max-w-[160px]"
                                moreClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs text-brand-blue font-medium whitespace-nowrap hover:bg-brand-blue/10 transition-colors cursor-pointer shrink-0"
                              />
                            </div>
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {row.experience || '-'}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {formatUploadedBy(row.best.uploadedByName, row.best.uploadedBy)}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body">
                            {row.best.uploadDate ? formatISTDate(row.best.uploadDate) : <span className="text-gray-500 dark:text-slate-500">-</span>}
                          </td>
                          <td className="tf-td text-center whitespace-nowrap">
                            <span className="tf-badge border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                              v{job.resumeVersion ?? 1}
                            </span>
                          </td>
                          <td className="tf-td whitespace-nowrap">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={(e) => { e.stopPropagation(); handleAttachmentsClick(row.best); }}
                              title="Attachments"
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              {row.best.attachmentCount || 1}
                            </Button>
                          </td>
                          <td className="tf-td whitespace-nowrap">
                            {row.resumeId && allScoredResumeIds.has(row.resumeId) ? (
                              <span className="tf-badge bg-success-subtle text-success">
                                <CheckCircle className="w-3 h-3" />
                                Scored
                              </span>
                            ) : (
                              <span className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-500">
                                <XCircle className="w-3 h-3" />
                                Not Scored
                              </span>
                            )}
                          </td>
                          <td className="tf-td whitespace-nowrap tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu mobileSheet>
                              <DropdownMenuTrigger asChild>
                                <IconButton bare label="Actions"
                                  type="button"
                                  className="tf-kebab-btn"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </IconButton>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                                <DropdownMenuItem
                                  className={`${actionsMenuItemClass} ${row.best?.isTenantUserEmail ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  disabled={!job.resumeId || row.best?.isTenantUserEmail}
                                  title={row.best?.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : undefined}
                                  onSelect={() => job.resumeId && setPreviewResume({ id: job.resumeId, name: row.name || 'Resume' })}
                                >
                                  <Eye className="w-4 h-4 text-menu-icon-view" />
                                  <span className={MENU_ITEM_SCALE_CLASS}>Preview Resume</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className={`${actionsMenuItemClass} ${!canRunScoring || row.best?.isTenantUserEmail || row.best?.isArchived || jobLockFor(job.jobId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  // A Disabled / Archived JD, an archived resume, or an existing team member's resume, can't be scored against.
                                  disabled={!job.resumeId || row.best?.isTenantUserEmail || row.best?.isArchived || (canRunScoring && !!jobLockFor(job.jobId))}
                                  aria-disabled={!canRunScoring || undefined}
                                  title={row.best?.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : row.best?.isArchived ? ARCHIVED_ACTION_MESSAGE : !canRunScoring ? 'You do not have permission to score resumes' : jobLockFor(job.jobId) ?? undefined}
                                  onSelect={(e) => {
                                    if (!canRunScoring || row.best?.isTenantUserEmail || row.best?.isArchived || jobLockFor(job.jobId)) {
                                      e.preventDefault();
                                      return;
                                    }
                                    void scoreJobMatchCandidate(job);
                                  }}
                                >
                                  <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                                  <span className={MENU_ITEM_SCALE_CLASS}>Score Resume</span>
                                </DropdownMenuItem>
                                {/* Same two invites as View by Candidates' per-job menu. */}
                                <DropdownMenuItem
                                  className={`${actionsMenuItemClass} ${!canInviteAssessmentFromMatch || row.best?.isTenantUserEmail || row.best?.isArchived ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  disabled={!row.email || row.best?.isTenantUserEmail || row.best?.isArchived}
                                  aria-disabled={!canInviteAssessmentFromMatch || undefined}
                                  title={row.best?.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : row.best?.isArchived ? ARCHIVED_ACTION_MESSAGE : !canInviteAssessmentFromMatch ? ASSESSMENT_INVITE_DENIED : !row.email ? 'Candidate has no email on file' : undefined}
                                  onSelect={(e) => {
                                    if (row.best?.isTenantUserEmail || row.best?.isArchived) {
                                      e.preventDefault();
                                      return;
                                    }
                                    inviteAssessmentForJobMatch(row, job);
                                  }}
                                >
                                  <ClipboardList className="w-4 h-4 text-menu-icon-view" />
                                  <span className={MENU_ITEM_SCALE_CLASS}>Create / Send Assessment</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className={`${actionsMenuItemClass} ${!canInviteAIInterviewFromMatch || row.best?.isTenantUserEmail || row.best?.isArchived ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  disabled={!row.email || row.best?.isTenantUserEmail || row.best?.isArchived}
                                  aria-disabled={!canInviteAIInterviewFromMatch || undefined}
                                  title={row.best?.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : row.best?.isArchived ? ARCHIVED_ACTION_MESSAGE : !canInviteAIInterviewFromMatch ? AI_INTERVIEW_INVITE_DENIED : !row.email ? 'Candidate has no email on file' : undefined}
                                  onSelect={(e) => {
                                    if (row.best?.isTenantUserEmail || row.best?.isArchived) {
                                      e.preventDefault();
                                      return;
                                    }
                                    inviteAIInterviewForJobMatch(row, job);
                                  }}
                                >
                                  <Video className="w-4 h-4 text-menu-icon-ai" />
                                  <span className={MENU_ITEM_SCALE_CLASS}>Create / Send AI Interview</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Phone / tablet cards — the table is too wide below lg */}
                <MobileRecordList>
                  {paginatedAllResumeRows.map(({ key, row, job }) => (
                    <MobileRecordCard
                      key={key}
                      onClick={() => openCandidateResume(row, sortedAllResumeRows.map(entry => entry.row))}
                      selected={selectedAllResumeKeys.has(key)}
                      /* Select — the same per-row checkbox the grid cards and
                         the desktop table have, so a resume can be picked for
                         bulk score/invite from the list view on mobile too. */
                      select={
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.name || 'candidate'}`}
                          checked={selectedAllResumeKeys.has(key)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleAllResumeSelected(key)}
                          className="flex-shrink-0"
                        />
                      }
                      title={<span className="flex items-center gap-2 min-w-0"><span className="text-blue-600 truncate">{row.name}</span>{row.best?.isArchived && <ResumeArchivedBadge />}{row.best?.isTenantUserEmail && <TeamMemberEmailBadge />}</span>}
                      meta={[
                        { icon: <Briefcase />, label: job.jobTitle || null },
                        { icon: <Mail />, label: (row.email || row.candidateCid) ? <span className="break-all">{[row.candidateCid, row.email].filter(Boolean).join(' · ')}</span> : null },
                        { icon: <Phone />, label: row.phone || null },
                        { icon: <MapPin />, label: row.location || null },
                      ]}
                      footer={
                        job.resumeDeleted ? (
                          <span className={RESUME_DELETED_BADGE_CLASS} title={RESUME_DELETED_ROW_MESSAGE}>{RESUME_DELETED_BADGE_LABEL}</span>
                        ) : (
                          <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border flex-shrink-0 ${candidateScoreBadgeClass(job.score)}`}>
                          {toMatchRating(job.score)}
                        </span>
                        )
                      }
                    />
                  ))}
                </MobileRecordList>

                <ListPagination
                  currentPage={resumeCurrentPage}
                  itemsPerPage={resumeItemsPerPage}
                  totalItems={sortedAllResumeRows.length}
                  onPageChange={setResumeCurrentPage}
                  onItemsPerPageChange={setResumeItemsPerPage}
                  itemLabel="resumes"
                />
              </>
            )}
          </>
        )}

        {historyPageView === 'list' && (
        /* No card around the job view (search bar, job rows, pagination):
           inside the page panel it was a frame in a frame. Matches Resume
           Scoring, which dropped the same shell. */
        <div>
        <div ref={historyListSectionRef} className="scroll-mt-4" aria-hidden="true" />

        {/* Row 1 — Resume Scoring's View by Job toolbar: Search (fills the
            row), Location and Industry inline, More Filters, Reset, Sort by,
            List / Grid. No count badge — the pagination carries the totals.
            Phones / tablets: the Job Openings list's toolbar card and phone line
            layout (globals.css, `.tf-jobs-toolbar`), as Resume Scoring.
            No match history at all (unfiltered `cardStats`, nothing narrowing)
            → no toolbar; the empty state carries Run AI Match Now. */}
        {!(cardStats?.matched_jobs === 0 && bandHistory.length === 0 && !jobsList.loading && !historySearch.isNarrowed && !candidateRatingBand) && (
        <div className="tf-jobs-toolbar tf-rs-toolbar tf-toolbar-card mb-4">
          <ListToolbar
            searchValue={historySearchQuery}
            onSearchChange={historySearch.setQuery}
            // The hook debounces into `appliedQuery`, so keystrokes pass through.
            searchDebounceMs={0}
            searchPlaceholder="Search by job title or JD ID..."
            controlsFollowSearch
            onFiltersOpenChange={onHistoryFiltersOpenChange}
            filtersPopover={(() => {
              const workModes = facets?.work_modes ?? [];
              const jobTypes = facets?.job_types ?? [];
              const matchedByNames = facets?.matched_by ?? [];
              const selectCls = FIELD_SELECT_CLASS;
              const labelCls = 'block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5';
              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                    <div>
                      <label className={labelCls}>Matched By</label>
                      <FilterSelect
                        value={historyDraft.matchedBy}
                        onChange={v => historySearch.setDraftFilter('matchedBy', v)}
                        ariaLabel="Matched By"
                        options={[{ value: '', label: 'All Users' }, ...matchedByNames.map(name => ({ value: name, label: name }))]}
                        className={selectCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Work Mode</label>
                      <FilterSelect
                        value={historyDraft.workMode}
                        onChange={v => historySearch.setDraftFilter('workMode', v)}
                        ariaLabel="Work Mode"
                        options={[{ value: '', label: 'All Work Modes' }, ...workModes.map(m => ({ value: m, label: formatWorkMode(m) }))]}
                        className={selectCls}
                      />
                    </div>
                    <FilterRangeRow>
                    <div>
                      <label className={labelCls}>Matched From</label>
                      <DateField aria-label="Matched from" value={historyDraft.dateFrom} max={historyDraft.dateTo || undefined} onChange={v => historySearch.setDraftFilter('dateFrom', v)} />
                    </div>
                    <div>
                      <label className={labelCls}>Matched To</label>
                      <DateField aria-label="Matched to" value={historyDraft.dateTo} min={historyDraft.dateFrom || undefined} onChange={v => historySearch.setDraftFilter('dateTo', v)} />
                    </div>
                    </FilterRangeRow>
                    <div>
                      <label className={labelCls}>Job Type</label>
                      <FilterSelect
                        value={historyDraft.jobType}
                        onChange={v => historySearch.setDraftFilter('jobType', v)}
                        ariaLabel="Job Type"
                        options={[{ value: '', label: 'All Types' }, ...jobTypes.map(t => ({ value: t, label: titleCaseValue(t) }))]}
                        className={selectCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Matched Candidates</label>
                      <FilterSelect
                        value={String(historyDraft.minMatches)}
                        onChange={(v) => historySearch.setDraftFilter('minMatches', v === '' ? '' : Number(v))}
                        ariaLabel="Matched Candidates"
                        options={[
                          { value: '', label: 'Any number' },
                          { value: '1', label: 'At least 1' },
                          { value: '5', label: 'At least 5' },
                          { value: '10', label: 'At least 10' },
                          { value: '25', label: 'At least 25' },
                        ]}
                        className={selectCls}
                      />
                    </div>
                    {/* Candidate-level: a job stays when ANY of its candidates matches. */}
                    <div>
                      <label className={labelCls}>Candidate Location</label>
                      <SearchableSelect
                        value={historyDraft.location}
                        onChange={(v) => historySearch.setDraftFilter('location', v)}
                        options={(facets?.candidate_locations ?? []).map(l => ({ value: l, label: l }))}
                        allLabel="All Locations"
                        placeholder="All Locations"
                        searchPlaceholder="Search location..."
                        ariaLabel="Candidate Location"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Candidate Mobile</label>
                      <input
                        type="text"
                        value={historyDraft.phone}
                        onChange={(e) => historySearch.setDraftFilter('phone', e.target.value)}
                        placeholder="Full or partial number"
                        className="tf-input"
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Candidate Experience (years)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={historyDraft.expMin}
                          onChange={(e) => historySearch.setDraftFilter('expMin', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Min"
                          min={0}
                          aria-label="Minimum candidate experience in years"
                          className="tf-input"
                        />
                        <input
                          type="number"
                          value={historyDraft.expMax}
                          onChange={(e) => historySearch.setDraftFilter('expMax', e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="Max"
                          min={0}
                          aria-label="Maximum candidate experience in years"
                          className="tf-input"
                        />
                      </div>
                      {experienceRangeError(historyDraft.expMin, historyDraft.expMax) && (
                        <p role="alert" className="mt-1 text-xs text-destructive">{experienceRangeError(historyDraft.expMin, historyDraft.expMax)}</p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <p className="tf-meta">
                        Candidate filters keep a job when any of its candidates matches.
                        {resolvingHistoryCandidates ? ' Loading candidates...' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Active filter tags as the popup's last line — phones / tablets only. */}
                  <FilterChipsPanelLine chips={historyFilterChips} />
                </>
              );
            })()}
            filtersPopoverFooter={
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={HISTORY_POPUP_KEYS.every((key) => historyDraft[key] === '')}
                  onClick={() => HISTORY_POPUP_KEYS.forEach((key) => historySearch.setDraftFilter(key, ''))}
                >
                  Clear all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!!experienceRangeError(historyDraft.expMin, historyDraft.expMax)}
                  onClick={() => {
                    historySearch.applyFilters();
                    setShowHistoryFilters(false);
                  }}
                >
                  Apply
                </Button>
              </div>
            }
            // Active filter tags: a popup on hovering More Filters (laptop / desktop).
            filterChips={historyFilterChips}
            filtersOpen={showHistoryFilters}
            activeFilterCount={activeFiltersCount}
            filtersApplied={historySearch.isNarrowed}
            onClearFilters={clearHistoryFilters}
            leadingActions={(() => {
              // Options from every matched job (stats facets), not just this page.
              const locations = facets?.job_locations ?? [];
              const industries = facets?.industries ?? [];
              return (
                <div className="tf-jobs-filter-pills contents">
                  <SearchableSelect
                    className="w-full sm:w-48"
                    value={historyJobLocation}
                    onChange={(v) => historySearch.setFilter('jobLocation', v || '')}
                    options={locations.map(l => ({ value: l, label: l }))}
                    allLabel="All Locations"
                    placeholder="All Locations"
                    searchPlaceholder="Search location..."
                    ariaLabel="Filter by location"
                  />
                  <SearchableSelect
                    className="w-full sm:w-48"
                    value={historyIndustry}
                    onChange={(v) => historySearch.setFilter('industry', v || '')}
                    options={industries.map(i => ({ value: i, label: titleCaseValue(i) }))}
                    allLabel="All Industries"
                    placeholder="All Industries"
                    searchPlaceholder="Search industry..."
                    ariaLabel="Filter by industry"
                  />
                </div>
              );
            })()}
            className="mb-0"
          >
            {/* Phones sort from the Sort menu in row 2 (PhoneSortMenu). */}
            {(
              <div className="tf-jobs-sort contents">
              <SortByControl
                value={historySortBy}
                order={historySortOrder}
                options={JOB_SORT_OPTIONS}
                onChange={(v) => setHistorySortBy(v)}
                onToggleOrder={() => setHistorySortOrder(o => (o === 'asc' ? 'desc' : 'asc'))}
              />
              </div>
            )}
            <ListViewToggle
              value={jobListDisplayMode}
              onChange={setDisplayModeEverywhere}
              className="tf-jobs-viewtoggle h-9 [&>button]:p-[7px] !border-brand-blue/10"
            />
          </ListToolbar>


          {/* Row 2: Select All, the rating pills and View by toggle, Expand
              all (Actions and Clear get their own row once jobs are ticked)
              — Resume Scoring's View by Job. */}
          <div className="tf-jobs-row2 mt-3 pt-3 border-t border-gray-200 dark:border-slate-700/60 flex flex-wrap items-center gap-2">
            {(pageJobKeys.length > 0 || jobKeys.length > 0) && (
              <>
                <div className="tf-jobs-select">
                <SelectAllMenu
                  selectedCount={selectedJobCount}
                  pageCount={pageJobKeys.length}
                  totalCount={jobsMatchingTotal}
                  noun="jobs"
                  allSelected={allJobsSelected}
                  onSelectPage={() => {
                    setSelectedJobKeys(prev => new Set([...prev, ...pageJobKeys]));
                    setPartialJobRows(prev => {
                      const next = { ...prev };
                      pageJobKeys.forEach(k => { delete next[k]; });
                      return next;
                    });
                  }}
                  onSelectAll={() => { void selectAllMatchingJobs(); }}
                  onClear={clearJobSelection}
                />
                </div>
                <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-300 dark:bg-slate-600 mx-1" />
              </>
            )}
            {viewPills}
            {/* Phones: the Job Openings list's Sort menu (the inline Sort by hides). */}
            {(
              <PhoneSortMenu<JobSortKey>
                value={historySortBy}
                order={historySortOrder}
                options={JOB_SORT_OPTIONS}
                orderLabels={jobSortOrderLabels}
                onChange={(v) => setHistorySortBy(v)}
                onOrderChange={setHistorySortOrder}
              />
            )}
            {pageJobKeys.length > 0 && (() => {
              const allOpen = pageJobKeys.every(k => expandedJobKeys.has(k));
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (!allOpen) pageHistory.forEach(item => { void loadHistoryCandidates(item, { silent: true }); });
                    setExpandedJobKeys(prev => {
                      const next = new Set(prev);
                      pageJobKeys.forEach(k => (allOpen ? next.delete(k) : next.add(k)));
                      return next;
                    });
                  }}
                  aria-pressed={allOpen}
                  title={allOpen ? 'Collapse' : 'Expand'}
                  /* Phones: an icon square beside Sort, like the Job Openings list's Refresh. */
                  className={`tf-jobs-refresh ${TOOLBAR_BUTTON_CLASS} sm:ml-auto`}
                >
                  {allOpen ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
                  <span className="max-sm:sr-only">{allOpen ? 'Collapse' : 'Expand'}</span>
                </button>
              );
            })()}
          </div>

          {/* Row 3 — only while jobs are ticked: Actions and Clear. */}
          {renderBulkActionsRow(jobViewSelectedRows, selectedJobCount, { one: 'job', many: 'jobs' }, jobViewSelectionLoading, clearJobSelection, 'job')}
        </div>
        )}

        {bandHistory.length > 0 ? (() => {
          /* One page of jobs computed once, then rendered as cards (below xl,
             and in Grid mode) or the User-Management-uniform table (List at xl+).
             Each item returns both its card and its table row. */
          const rowNodes = pageHistory.map((item) => {
              const jobData = jobs.find(j => j.id === item.jobId);
              // Version history is cached/keyed by the human JD-xxx code, not
              // this row's id — every republished version of the same job
              // shares one history key so their runs aren't split across cards.
              const historyKey = jobData?.jobId || item.jobId;
              // The real, fully-hydrated versions once loadAIMatchVersionHistory
              // lands; an instant, data-already-in-memory guess until then — see
              // getOptimisticAIMatchVersions's own doc comment.
              const displayedHistoryVersions = historyVersionsByJob[historyKey] ?? getOptimisticAIMatchVersions(historyKey);
              const hasHistoryVersionsToShow = !!historyVersionsByJob[historyKey] || displayedHistoryVersions.length > 0;

              const jobKey = item.id;
              const hasMatches = (item.totalMatches || 0) > 0;
              const loaded = jobLoaded(item);
              // Tallies / scored chip read the server row; only the opened panel needs the candidates.
              const summaryReady = loaded || jobItemById.has(item.id);
              const isJobExpanded = expandedJobKeys.has(jobKey);
              const isSelected = selectedJobKeys.has(jobKey);
              const isPartlySelected = isJobPartlySelected(jobKey);
              const tally = jobTally(item);
              const allCandidates = jobCandidates(item);
              const candSort = jobCandSortByJob[jobKey] ?? DEFAULT_JOB_CAND_SORT;
              const candSortSign = candSort.dir === 'asc' ? 1 : -1;
              const panelCandidates = jobCandidatesInBand(item)
                .slice()
                .sort((a, b) => {
                  let diff = 0;
                  if (candSort.key === 'candidate') {
                    diff = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
                  } else if (candSort.key === 'experience') {
                    const ea = experienceYears(a.experience);
                    const eb = experienceYears(b.experience);
                    if (ea === null || eb === null) {
                      if (ea !== eb) return ea === null ? 1 : -1;
                    } else {
                      diff = ea - eb;
                    }
                  } else if (candSort.key === 'scored') {
                    diff = Number(!!scoreIdFor(item.jobId, a.resumeId)) - Number(!!scoreIdFor(item.jobId, b.resumeId));
                  } else {
                    diff = (a.matchScore ?? 0) - (b.matchScore ?? 0);
                  }
                  return diff * candSortSign
                    || (b.matchScore ?? 0) - (a.matchScore ?? 0)
                    || (a.name || '').localeCompare(b.name || '');
                });
              const candSortHeader = (key: JobCandSortKey, label: string, align: 'left' | 'center') => {
                const active = candSort.key === key;
                return (
                  <th
                    aria-sort={active ? (candSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`${align === 'center' ? 'text-center' : 'text-left'} py-2.5 px-3 text-xs font-semibold text-gray-600 dark:text-slate-300 whitespace-nowrap`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setJobCandSortByJob(prev => ({
                          ...prev,
                          [jobKey]: active
                            ? { key, dir: candSort.dir === 'asc' ? 'desc' : 'asc' }
                            : { key, dir: JOB_CAND_SORT_FIRST_DIR[key] },
                        }));
                        setCandidateJobsPage(pagingKey, 1);
                      }}
                      title={`Sort by ${label}`}
                      className="inline-flex items-center transition-colors hover:text-brand-blue"
                    >
                      {label}
                    </button>
                  </th>
                );
              };
              const allIds = allCandidates.map(c => c.id);
              const tickedIds = isSelected ? allIds : (partialJobRows[jobKey] ?? []);
              const pagingKey = `job:${jobKey}`;
              const pagedCandidates = pageCandidateJobs(pagingKey, panelCandidates);
              const pageIds = pagedCandidates.map(c => c.id);
              const allPageTicked = pageIds.length > 0 && pageIds.every(id => tickedIds.includes(id));
              const openResults = () => {
                userChangedView.current = true; // Prevent useEffect from resetting view
                openMatchResults(item, item.jobId);
                updateUrlParams({ jdId: item.jobId, view: 'results' });
              };
              const toggleRow = () => {
                if (!isJobExpanded && !loaded) void loadHistoryCandidates(item);
                toggleJobExpanded(jobKey);
              };
              /* One ⋮ menu per job row — View Details and Match History (which
                 used to sit beside the job title), as on Resume Scoring. */
              const renderJobActionsMenu = () => (
                <DropdownMenu mobileSheet>
                  <DropdownMenuTrigger asChild>
                    <IconButton bare label={`More actions for ${item.jobTitle}`} tooltip="More actions"
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="tf-kebab-btn"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenuItem className="group" onSelect={openResults}>
                      <FileText className="w-4 h-4 text-menu-icon-view" />
                      <span className={MENU_ITEM_SCALE_CLASS}>View Details</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="group" onSelect={() => openMatchHistoryModal(item, historyKey)}>
                      <History className="w-4 h-4 text-menu-icon-secondary" />
                      <span className={MENU_ITEM_SCALE_CLASS}>Match History</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              );

              /* One candidate's state in this job's panel — shared by the
                 table rows and the Grid cards. */
              const candRowInfo = (c: (typeof pagedCandidates)[number]) => {
                const ticked = tickedIds.includes(c.id);
                const inviteRow = toInviteRow(item.id, item.jobId, c);
                // Scored against THIS job — not merely scored for some job.
                const scoreId = scoreIdFor(item.jobId, c.resumeId);
                const scored = !!scoreId;
                const summaryOpen = scored && expandedScoreKeys.has(`${item.jobId}::${scoreId}`);
                // Prev / Next on the scorecard: this job's scored candidates, in table order.
                const jobScoreNav: ScoreRef[] = panelCandidates
                  .map(x => ({ jdId: item.jobId, scoreId: scoreIdFor(item.jobId, x.resumeId) || '' }))
                  .filter(r => r.scoreId);
                return { ticked, inviteRow, scoreId, scored, summaryOpen, jobScoreNav };
              };
              const toggleCandTick = (c: (typeof pagedCandidates)[number]) => {
                const next = tickedIds.includes(c.id) ? tickedIds.filter(id => id !== c.id) : [...tickedIds, c.id];
                setJobRowSelection(jobKey, next, allIds);
              };
              /* ⋮ (Preview / Score or View Scorecard / Invite) and ▾ (the score,
                 inline) — the row's Actions cell and the card's footer. */
              // `inCard`: the phone record card — no invisible ▾ spacer, so rating · status · ⋮ fill the row.
              const renderCandActions = (c: (typeof pagedCandidates)[number], inCard = false) => {
                const { inviteRow, scoreId, scored, summaryOpen, jobScoreNav } = candRowInfo(c);
                // An existing team member's resume: every action is disabled
                // except View Scorecard, same as Resume Database.
                const teamLocked = !!c.isTenantUserEmail;
                // An archived resume can't be scored either.
                const archivedLocked = !!c.isArchived;
                return (
                <div className="inline-flex items-center gap-1.5">
                {scored ? (
                  <IconButton bare label={summaryOpen ? 'Hide score' : 'Show score'}
                    type="button"
                    onClick={() => toggleScoreSummary(item.jobId, item.jobTitle, scoreId!)}
                    aria-expanded={summaryOpen}
                    className={summaryOpen ? ROW_ACTION_BUTTON_ACTIVE_CLASS : ROW_ACTION_BUTTON_CLASS}
                  >
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${summaryOpen ? 'rotate-180' : ''}`} />
                  </IconButton>
                ) : inCard ? null : (
                  <span /* unscored: an invisible ▾-sized slot, so ⋮ sits in one column on every row */ aria-hidden="true" className={`${ROW_ACTION_BUTTON_CLASS} invisible pointer-events-none`}>
                    <ChevronDown className="w-4 h-4" />
                  </span>
                )}
                <DropdownMenu mobileSheet>
                  <DropdownMenuTrigger asChild>
                    <IconButton bare label="Actions"
                      type="button"
                      className="tf-kebab-btn"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </IconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                    <DropdownMenuItem
                      className={`${actionsMenuItemClass} ${teamLocked ? 'opacity-50 cursor-not-allowed' : ''}`}
                      disabled={!c.resumeId || teamLocked}
                      title={teamLocked ? TEAM_MEMBER_ACTION_MESSAGE : undefined}
                      onSelect={() => c.resumeId && setPreviewResume({ id: c.resumeId, name: c.name || 'Resume' })}
                    >
                      <Eye className="w-4 h-4 text-menu-icon-view" />
                      <span className={MENU_ITEM_SCALE_CLASS}>Preview Resume</span>
                    </DropdownMenuItem>
                    {scored ? (
                      /* Already scored against this job — open
                         that scorecard instead of scoring again. */
                      <DropdownMenuItem
                        className={actionsMenuItemClass}
                        onSelect={() => openScoreDetail(item.jobId, item.jobTitle, scoreId!, jobScoreNav)}
                      >
                        <FileText className="w-4 h-4 text-menu-icon-score" />
                        <span className={MENU_ITEM_SCALE_CLASS}>View Scorecard</span>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        className={`${actionsMenuItemClass} ${!canRunScoring || teamLocked || archivedLocked || jobLockFor(item.jobId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                        // A Disabled / Archived JD, an archived resume, or an existing team member's resume, can't be scored against.
                        disabled={!c.resumeId || teamLocked || archivedLocked || (canRunScoring && !!jobLockFor(item.jobId))}
                        aria-disabled={!canRunScoring || undefined}
                        title={teamLocked ? TEAM_MEMBER_ACTION_MESSAGE : archivedLocked ? ARCHIVED_ACTION_MESSAGE : !canRunScoring ? 'You do not have permission to score resumes' : jobLockFor(item.jobId) ?? undefined}
                        onSelect={(e) => {
                          if (!canRunScoring || teamLocked || archivedLocked || jobLockFor(item.jobId)) {
                            e.preventDefault();
                            return;
                          }
                          void scoreJobMatchCandidate({ historyId: item.id, jobId: item.jobId, resumeId: c.resumeId });
                        }}
                      >
                        <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                        <span className={MENU_ITEM_SCALE_CLASS}>Score Resume</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator className="my-1 bg-gray-100" />
                    {renderRowInviteItems(inviteRow, 'job', item.jobTitle)}
                  </DropdownMenuContent>
                </DropdownMenu>
                </div>
                );
              };
              const inlineCandidatesPanel = isJobExpanded ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 pt-3 pl-3 sm:pl-6 border-t border-gray-100 dark:border-slate-700/60 cursor-default"
                >
                  {!loaded ? (
                    <MatchTableSkeleton cols={['w-6', 'w-32', 'w-24', 'w-28', 'w-16']} rows={3} />
                  ) : panelCandidates.length === 0 ? (
                    <p className="py-3 tf-body-muted">
                      {candidateRatingBand ? 'No candidates in this rating for this job.' : 'No candidates matched for this job.'}
                    </p>
                  ) : (
                    <>
                      {(() => {
                        /* Candidate cards — one per candidate (the table row's
                           content). Shown in Grid mode; in List mode phones get
                           the record cards and tablets / laptops (md+) the table. */
                        const candCards = (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = allPageTicked
                                ? tickedIds.filter(id => !pageIds.includes(id))
                                : Array.from(new Set([...tickedIds, ...pageIds]));
                              setJobRowSelection(jobKey, next, allIds);
                            }}
                            aria-label={allPageTicked ? 'Deselect these candidates' : 'Select these candidates'}
                            className="inline-flex items-center gap-1.5 px-1 py-0.5 text-xs font-medium text-gray-600 dark:text-slate-400 hover:text-brand-blue rounded"
                          >
                            {allPageTicked
                              ? <CheckSquare className="w-4 h-4 text-brand-blue" />
                              : <Square className="w-4 h-4 text-gray-500" />}
                            Select all
                          </button>
                          <div className="tf-grid-3 grid-flow-row-dense items-start">
                            {pagedCandidates.map(c => {
                              const { ticked, scoreId, scored, summaryOpen, jobScoreNav } = candRowInfo(c);
                              return (
                                <Fragment key={c.id}>
                                <div key={c.id} {...clickableProps}
                                  onClick={() => { if (scoreId) toggleScoreSummary(item.jobId, item.jobTitle, scoreId); }}
                                  title={scored ? (summaryOpen ? 'Hide score' : 'Show score') : undefined}
                                  className={`relative group rounded-xl border p-3 flex flex-col gap-2.5 transition-colors ${scored ? 'cursor-pointer' : ''} ${
                                    '' /* opened: keeps its size; the score is the strip after it */
                                  } ${ticked || summaryOpen ? 'border-brand-blue/40 bg-brand-blue/[0.04]' : 'border-gray-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 hover:border-brand-blue/30'} ${gridCardSelectedClass(ticked)}`}
                                >
                                  <GridCardSelect
                                    selected={ticked}
                                    onToggle={() => toggleCandTick(c)}
                                    label={c.name || 'candidate'}
                                    selectionActive={tickedIds.length > 0}
                                    className="top-3 left-3"
                                  />
                                  <div className="flex items-start gap-2.5 pl-7">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openJobCandidateResume(item.jobId, item.jobTitle, c.resumeId, panelCandidates.map(x => x.resumeId));
                                          }}
                                          className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors block truncate max-w-full"
                                          title={c.name}
                                        >
                                          {c.name || 'Candidate'}
                                        </button>
                                        {c.isArchived && <ResumeArchivedBadge />}
                                        {c.isTenantUserEmail && <TeamMemberEmailBadge />}
                                      </div>
                                      {(c.candidateCid || c.email) && <div className="tf-meta truncate">{[c.candidateCid, c.email].filter(Boolean).join(' · ')}</div>}
                                    </div>
                                    <span
                                      title="Rating"
                                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border flex-shrink-0 ${candidateScoreBadgeClass(c.matchScore ?? 0)}`}
                                    >
                                      {toMatchRating(c.matchScore ?? 0)}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 tf-meta">
                                    <span>Experience: <span className="text-gray-700 dark:text-slate-300">{c.experience || '-'}</span></span>
                                    <span className="inline-flex items-center gap-1">
                                      Resume
                                      <span className="tf-badge text-2xs border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                                        v{c.resumeVersion ?? 1}
                                      </span>
                                    </span>
                                  </div>
                                  {/* Footer: Scored status left, ⋮ / ▾ right. Stops
                                      clicks — the menu renders in a portal but React
                                      still bubbles its clicks to the card. */}
                                  <div className="mt-auto flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                                    {scored ? (
                                      <span className="tf-badge bg-success-subtle text-success border border-success/20">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Scored
                                      </span>
                                    ) : (
                                      <span className="tf-badge bg-gray-50 dark:bg-slate-800/50 text-gray-600 dark:text-slate-400 border border-gray-200 dark:border-slate-700">
                                        <XCircle className="w-3 h-3" />
                                        Not Scored
                                      </span>
                                    )}
                                    {renderCandActions(c)}
                                  </div>
                                </div>
                                {/* Opened: the score as a full-width strip after the card
                                    (dense flow keeps the row's other cards beside it). */}
                                {summaryOpen && (
                                  <div className="col-span-full rounded-xl border border-brand-blue/30 bg-white p-3 sm:p-4 cursor-default dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
                                    {renderScoreSummary(item.jobId, item.jobTitle, scoreId!, jobScoreNav)}
                                  </div>
                                )}
                                </Fragment>
                              );
                            })}
                          </div>
                        </div>
                        );
                        /* List mode below xl: the same candidates as the shared
                           record card (phone / tablet). Grid mode keeps candCards. */
                        const candRecordCards = (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = allPageTicked
                                ? tickedIds.filter(id => !pageIds.includes(id))
                                : Array.from(new Set([...tickedIds, ...pageIds]));
                              setJobRowSelection(jobKey, next, allIds);
                            }}
                            aria-label={allPageTicked ? 'Deselect these candidates' : 'Select these candidates'}
                            className="inline-flex items-center gap-1.5 px-1 py-0.5 text-xs font-medium text-gray-600 dark:text-slate-400 hover:text-brand-blue rounded"
                          >
                            {allPageTicked
                              ? <CheckSquare className="w-4 h-4 text-brand-blue" />
                              : <Square className="w-4 h-4 text-gray-500" />}
                            Select all
                          </button>
                          <div className="tf-record-list">
                            {pagedCandidates.map(c => {
                              const { ticked, scoreId, scored, summaryOpen, jobScoreNav } = candRowInfo(c);
                              return (
                                <MobileRecordCard
                                  key={c.id}
                                  onClick={scoreId ? () => toggleScoreSummary(item.jobId, item.jobTitle, scoreId) : undefined}
                                  aria-expanded={scored ? summaryOpen : undefined}
                                  tooltip={scored ? (summaryOpen ? 'Hide score' : 'Show score') : undefined}
                                  selected={ticked || summaryOpen}
                                  select={
                                    <IconButton bare label={ticked ? 'Deselect candidate' : 'Select candidate'}
                                      type="button"
                                      onClick={(e) => { e.stopPropagation(); toggleCandTick(c); }}
                                      aria-pressed={ticked}
                                      className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded flex-shrink-0"
                                    >
                                      {ticked ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                    </IconButton>
                                  }
                                  title={
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openJobCandidateResume(item.jobId, item.jobTitle, c.resumeId, panelCandidates.map(x => x.resumeId));
                                      }}
                                      className="text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors block truncate max-w-full"
                                      title={c.name}
                                    >
                                      {c.name || 'Candidate'}
                                    </button>
                                  }
                                  badges={
                                    <span className="tf-badge text-2xs border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                                      Resume v{c.resumeVersion ?? 1}
                                    </span>
                                  }
                                  meta={[{ icon: <Mail />, label: c.email || null }]}
                                  fields={[{ label: 'Experience', value: c.experience || '-' }]}
                                  footer={
                                    <>
                                      <span
                                        title="Rating"
                                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border flex-shrink-0 ${candidateScoreBadgeClass(c.matchScore ?? 0)}`}
                                      >
                                        {toMatchRating(c.matchScore ?? 0)}
                                      </span>
                                      {scored ? (
                                        <MobileStatChip tone="success" icon={<CheckCircle2 />}>Scored</MobileStatChip>
                                      ) : (
                                        <MobileStatChip tone="neutral" icon={<XCircle />}>Not Scored</MobileStatChip>
                                      )}
                                    </>
                                  }
                                  actions={renderCandActions(c, true)}
                                >
                                  {summaryOpen && (
                                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-700/60 cursor-default" onClick={(e) => e.stopPropagation()}>
                                      {renderScoreSummary(item.jobId, item.jobTitle, scoreId!, jobScoreNav)}
                                    </div>
                                  )}
                                </MobileRecordCard>
                              );
                            })}
                          </div>
                        </div>
                        );
                        const candTable = (
                      <div className="rounded-xl border border-gray-100 dark:border-slate-700/60 overflow-hidden">
                        {/* The rows scroll inside this box; the header row stays put. */}
                        <div className="max-h-[360px] overflow-auto">
                          <table className="w-full min-w-[760px]">
                            <thead className="sticky top-0 z-20 bg-white dark:bg-slate-900 shadow-[0_1px_0_0_var(--border)]">
                              <tr>
                                <th className="tf-th-cell w-10 tf-th">
                                  <IconButton bare label={allPageTicked ? 'Deselect these candidates' : 'Select these candidates'}
                                    type="button"
                                    onClick={() => {
                                      const next = allPageTicked
                                        ? tickedIds.filter(id => !pageIds.includes(id))
                                        : Array.from(new Set([...tickedIds, ...pageIds]));
                                      setJobRowSelection(jobKey, next, allIds);
                                    }}
                                    className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                                  >
                                    {allPageTicked
                                      ? <CheckSquare className="w-4 h-4 text-brand-blue" />
                                      : <Square className="w-4 h-4 text-gray-500" />}
                                  </IconButton>
                                </th>
                                {candSortHeader('rating', 'Rating', 'center')}
                                {candSortHeader('candidate', 'Candidate', 'left')}
                                {candSortHeader('experience', 'Experience', 'left')}
                                <th className="tf-th-cell text-center tf-th">Resume Version</th>
                                {candSortHeader('scored', 'Scored Status', 'left')}
                                <th className="tf-th-cell text-right text-xs font-semibold text-gray-600 dark:text-slate-300 tf-sticky-col !bg-white dark:!bg-slate-900">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                              {pagedCandidates.map(c => {
                                const { ticked, scoreId, scored, summaryOpen, jobScoreNav } = candRowInfo(c);
                                return (
                                  <Fragment key={c.id}>
                                  <tr {...clickableRowProps}
                                    /* A scored candidate's row opens / closes its score table; a row inside that table opens the scorecard. */
                                    onClick={() => { if (scoreId) toggleScoreSummary(item.jobId, item.jobTitle, scoreId); }}
                                    title={scored ? (summaryOpen ? 'Hide score' : 'Show score') : undefined}
                                    className={`${scored ? 'cursor-pointer' : ''} ${ticked ? 'bg-brand-blue/[0.04]' : 'hover:bg-gray-50/70 dark:hover:bg-slate-800/40'}`}
                                  >
                                    <td className="tf-td">
                                      <IconButton bare label={ticked ? 'Deselect candidate' : 'Select candidate'}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const next = ticked ? tickedIds.filter(id => id !== c.id) : [...tickedIds, c.id];
                                          setJobRowSelection(jobKey, next, allIds);
                                        }}
                                        aria-pressed={ticked}
                                        className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                                      >
                                        {ticked ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                                      </IconButton>
                                    </td>
                                    <td className="tf-td text-center">
                                      <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${candidateScoreBadgeClass(c.matchScore ?? 0)}`}>
                                        {toMatchRating(c.matchScore ?? 0)}
                                      </span>
                                    </td>
                                    <td className="tf-td">
                                      <div className="flex items-center min-w-0">
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2 min-w-0">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openJobCandidateResume(item.jobId, item.jobTitle, c.resumeId, panelCandidates.map(x => x.resumeId));
                                              }}
                                              className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline text-left transition-colors block truncate max-w-[16rem]"
                                              title={c.name}
                                            >
                                              {c.name || 'Candidate'}
                                            </button>
                                            {c.isArchived && <ResumeArchivedBadge />}
                                            {c.isTenantUserEmail && <TeamMemberEmailBadge />}
                                          </div>
                                          {c.email && <div className="tf-meta truncate max-w-[16rem]">{c.email}</div>}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="tf-td tf-body whitespace-nowrap">{c.experience || '-'}</td>
                                    <td className="tf-td text-center whitespace-nowrap">
                                      <span className="tf-badge border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                                        v{c.resumeVersion ?? 1}
                                      </span>
                                    </td>
                                    <td className="tf-td whitespace-nowrap">
                                      {scored ? (
                                        <span className="tf-badge bg-success-subtle text-success border border-success/20">
                                          <CheckCircle2 className="w-3 h-3" />
                                          Scored
                                        </span>
                                      ) : (
                                        <span className="tf-badge bg-gray-50 dark:bg-slate-800/50 text-gray-600 dark:text-slate-400 border border-gray-200 dark:border-slate-700">
                                          <XCircle className="w-3 h-3" />
                                          Not Scored
                                        </span>
                                      )}
                                    </td>
                                    <td className="tf-td text-right tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                                      {renderCandActions(c)}
                                    </td>
                                  </tr>
                                  {summaryOpen && (
                                    <tr className="bg-gray-50/60 dark:bg-slate-800/30">
                                      <td colSpan={7} className="tf-td" onClick={(e) => e.stopPropagation()}>
                                        {renderScoreSummary(item.jobId, item.jobTitle, scoreId!, jobScoreNav)}
                                      </td>
                                    </tr>
                                  )}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                        );
                        return (
                          <>
                            {/* Phones: record cards. Tablets / laptops / desktops: the desktop table. */}
                            <div className="md:hidden">{jobListDisplayMode === 'grid' ? candCards : candRecordCards}</div>
                            <div className="hidden md:block">{jobListDisplayMode === 'grid' ? candCards : candTable}</div>
                          </>
                        );
                      })()}
                      <ListPagination
                        compact
                        currentPage={candidateJobsPageOf(pagingKey).page}
                        itemsPerPage={candidateJobsPageOf(pagingKey).size}
                        totalItems={panelCandidates.length}
                        onPageChange={(page) => setCandidateJobsPage(pagingKey, page)}
                        onItemsPerPageChange={(size) => setCandidateJobsSize(pagingKey, size)}
                        itemLabel="candidates"
                      />
                    </>
                  )}
                </div>
              ) : null;

              const jobSelect = (
                <>
                        {!hasMatches && (
                          <span
                            onClick={(e) => e.stopPropagation()}
                            aria-disabled="true"
                            title="No candidates matched — nothing to select"
                            className="inline-flex p-1.5 -ml-1.5 rounded flex-shrink-0 cursor-not-allowed"
                          >
                            <Square className="w-4 h-4 text-muted-foreground dark:text-slate-400 bg-gray-100 dark:bg-slate-800 rounded-sm" />
                          </span>
                        )}
                        {hasMatches && (
                          <IconButton bare label={isSelected || isPartlySelected ? 'Deselect job' : 'Select job'} tooltip={isPartlySelected ? 'Some candidates of this job are selected' : undefined}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleSelectJob(jobKey); }}
                            aria-pressed={isSelected ? true : isPartlySelected ? 'mixed' : false}
                            className="inline-flex p-1.5 -ml-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded flex-shrink-0"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-brand-blue" />
                            ) : isPartlySelected ? (
                              <MinusSquare className="w-4 h-4 text-brand-blue" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-500" />
                            )}
                          </IconButton>
                        )}
                </>
              );
                        const jobStatusPill = jobData && (() => {
                          const raw = jobData.status || 'published';
                          const label = getDisplayStatus(
                            raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase(),
                            jobData.publishCount,
                          );
                          if (label === 'Published' || label === 'Republished') return null;
                          const tone = getStatusConfig(label);
                          return (
                            <span className={`inline-flex h-7 items-center px-2 py-0.5 rounded-full text-xs ${tone.bg} ${tone.text} border ${tone.border} gap-1.5 flex-shrink-0`}>
                              <div className={`w-1.5 h-1.5 rounded-full ${tone.dot}`}></div>
                              {label}
                            </span>
                          );
                        })();
                  const versionsPanel = SHOW_VERSIONS_PANEL && expandedHistoryJobId === item.id && (
                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-700/60" onClick={(e) => e.stopPropagation()}>
                      {/* Same label/icon JobVersionHistoryPanel (Job Openings /
                          Resume Scoring) puts above its own version table — this
                          table renders its own rows rather than that shared
                          component, but the header stays identical so the two
                          modules' version history reads as one pattern. */}
                      <div className="flex items-center gap-2 mb-2.5">
                        <FileText className="w-4 h-4 text-brand-blue" />
                        <p className="tf-row-title">Version History</p>
                      </div>
                      <AIMatchVersionHistoryTable
                        loading={!hasHistoryVersionsToShow && loadingHistoryJobId === historyKey}
                        /* A background hydration failure (fetching the fully
                           accurate version) must not blank out a perfectly good
                           optimistic table already on screen — only shown when
                           there is nothing else to fall back on. */
                        failed={failedHistoryJobId === historyKey && !hasHistoryVersionsToShow}
                        versions={hasHistoryVersionsToShow ? displayedHistoryVersions : null}
                        /* Resolved per session, not per card: the rows span the
                           job's whole lineage, so each one may be a different
                           JD record with its own status. Falls back to this
                           card's job for sessions that predate `jd_id`. */
                        resolveJob={(session) => {
                          const j = jobs.find(x => x.id === (session.jd_id || item.jobId));
                          return j ? {
                            status: j.status,
                            // The status label's republish counter, not the job version.
                            currentVersion: j.publishCount,
                            experience: j.experience,
                            industryType: j.industryType,
                            location: j.location,
                            employmentType: j.employmentType,
                            remoteType: j.remoteType,
                            creationMethod: j.creationMethod,
                            postedBy: j.postedBy,
                            postedDate: j.postedDate,
                          } : undefined;
                        }}
                        onRetry={() => loadAIMatchVersionHistory(historyKey, item.jobId)}
                        onViewSession={(session) => {
                          userChangedView.current = true; // Prevent useEffect from resetting view
                          // The session may belong to a different row in this
                          // job's lineage than the card it was opened from —
                          // navigate using the session's own jd_id, not this row's.
                          const targetJobId = session.jd_id || item.jobId;
                          const targetJob = jobs.find(j => j.id === targetJobId);
                          openMatchResults({
                            id: session.id,
                            jobId: targetJobId,
                            jobTitle: targetJob?.title || item.jobTitle,
                            matchedAt: new Date(session.created_at),
                            totalMatches: session.total_matches,
                            matchedCandidates: [],
                            matchedByName: session.run_by_name || undefined,
                          }, targetJobId);
                          updateUrlParams({ jdId: targetJobId, view: 'results' });
                        }}
                        onRunMatch={(session) => {
                          if (!canRunAiMatch) return;
                          handleRunAIMatch(session.jd_id || item.jobId);
                        }}
                        runMatchDisabledReason={(session) => {
                          if (!canRunAiMatch) return 'You do not have permission to run AI Talent Match';
                          const st = jdStatusOf(session.jd_id || item.jobId)?.toLowerCase();
                          return st === 'disabled' || st === 'archived'
                            ? `This job is ${st} — ${st === 'archived' ? 'unarchive' : 'enable'} it to run AI Talent Match`
                            : undefined;
                        }}
                      />
                    </div>
                  );
              /* List mode below xl: the shared record card (phone / tablet).
                 The Grid view (a display option at every width) keeps `card`. */
              const mobileCard = (
                <MobileRecordCard
                  key={item.id}
                  // The row opens its candidates in place; the job title (and
                  // the View Details button) still open the job's match results.
                  onClick={hasMatches ? () => toggleRow() : undefined}
                  aria-expanded={hasMatches ? isJobExpanded : undefined}
                  selected={isSelected || isPartlySelected}
                  className={isSelected ? '!bg-brand-blue/[0.06] dark:!bg-brand-blue/15' : isJobExpanded ? 'border-brand-blue/40 dark:border-brand-blue/40' : undefined}
                  select={jobSelect}
                  idBadge={jobData?.jobId ? <JobIdBadge className={JOB_ID_BADGE_FIT} title={jobData.jobId}>{jobData.jobId}</JobIdBadge> : undefined}
                  title={
                    <span {...clickableProps}
                      className="cursor-pointer hover:text-brand-blue transition-colors"
                      title={item.jobTitle}
                      onClick={(e) => { e.stopPropagation(); openResults(); }}
                    >
                      {item.jobTitle}
                    </span>
                  }
                  badges={
                    <>
                      {jobData?.currentVersion && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full tf-meta bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 gap-1.5 flex-shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-500 dark:bg-slate-500" />
                          v{jobData.currentVersion}
                        </span>
                      )}
                      {jobStatusPill}
                      {/* ⋮ (View Details · Match History) — the card's top-right corner. */}
                      <span className="tf-record-actions tf-jdv-actions !ml-auto" onClick={(e) => e.stopPropagation()}>
                        {renderJobActionsMenu()}
                      </span>
                    </>
                  }
                  fields={[
                    { label: 'By', value: item.matchedByName || 'System' },
                    { label: 'Matched', value: `${formatISTDate(item.matchedAt.toISOString())}, ${formatISTTime(item.matchedAt.toISOString())}` },
                    /* How many of this run's matched candidates have been
                       scored against this job in Resume Scoring. */
                    {
                      label: 'Scored',
                      value: hasMatches && summaryReady
                        ? `${scoredCountOf(item).scored} of ${scoredCountOf(item).total}`
                        : null,
                    },
                  ]}
                  footer={
                    !hasMatches ? (
                      /* A run that found nobody still counts as a matched job — it just says so. */
                      <MobileStatChip tone="warning" icon={<AlertCircle />}>No candidates matched</MobileStatChip>
                    ) : !summaryReady ? (
                      <MobileStatChip tone="info" icon={<FileText />}>{item.totalMatches} Matched</MobileStatChip>
                    ) : (
                      <>
                        {([
                          { id: 'exact' as const, label: 'Rating 10', count: tally.exact, Icon: CheckCircle2, tone: 'success' as const },
                          { id: 'partial' as const, label: 'Rating 9 – 7', count: tally.partial, Icon: MinusCircle, tone: 'warning' as const },
                          { id: 'no_match' as const, label: 'Below 7', count: tally.no_match, Icon: XCircle, tone: 'danger' as const },
                        ]).map(({ id, label, count, Icon, tone }) => {
                          const muted = !!candidateRatingBand && id !== candidateRatingBand;
                          return (
                            <MobileStatChip key={id} tone={muted ? 'neutral' : tone} icon={<Icon />} className={`tf-verdict-chip${muted ? ' opacity-60' : ''}`}>
                              <span className="tabular-nums">{count}</span> <span>{label}</span>
                            </MobileStatChip>
                          );
                        })}
                      </>
                    )
                  }
                  /* View Candidates — full width under the rating tiles; the
                     candidates open below it, as Resume Scoring's View by Job card. */
                  expanded={(hasMatches || inlineCandidatesPanel || versionsPanel) ? (
                    <>
                      {hasMatches && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggleRow(); }}
                          aria-expanded={isJobExpanded}
                          title={isJobExpanded ? 'Hide candidates' : "Show this job's candidates"}
                          className={`flex w-full h-8 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                            isJobExpanded
                              ? 'bg-gray-200 text-gray-900 border-gray-300 dark:bg-slate-700 dark:text-slate-50 dark:border-slate-600'
                              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100 hover:text-gray-900 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isJobExpanded ? 'Hide Candidates' : 'View Candidates'}
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isJobExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                      {SHOW_VERSIONS_PANEL && (matchSessionCounts[historyKey] || 0) > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAIMatchVersionHistory(historyKey, item.jobId, item.id);
                          }}
                          aria-expanded={expandedHistoryJobId === item.id}
                          className="tf-btn tf-btn-primary mt-2 w-full h-8 px-2 text-xs bg-brand-blue hover:bg-brand-blue-2 shadow-none"
                        >
                          {expandedHistoryJobId === item.id ? 'Hide Versions' : 'View Versions'}
                        </button>
                      )}
                      {inlineCandidatesPanel}
                      {versionsPanel}
                    </>
                  ) : undefined}
                />
              );
              return { key: item.id, mobileCard, card: (
                /* Grid: the card keeps its size when opened; its candidates (and
                   version history) are a full-width strip after it, and the grid's
                   dense flow keeps the rest of that row's cards beside it. */
                <Fragment key={item.id}>
                <div key={item.id} {...clickableProps}
                  /* No lift on hover: the card grows when opened inline, and
                     a translating card under the pointer reads as jumpy. */
                  className={`bg-white dark:bg-slate-900 rounded-xl border ring-1 ring-black/[0.02] dark:ring-white/[0.02] shadow-sm shadow-brand-blue/5 p-4 hover:border-brand-blue/30 hover:shadow-md hover:shadow-brand-blue/10 transition-all duration-150 ${hasMatches ? 'cursor-pointer' : ''} ${
                    isJobExpanded || isSelected || isPartlySelected ? 'border-brand-blue/40 dark:border-brand-blue/40' : 'border-gray-300 dark:border-slate-700/60'
                  } ${isSelected ? '!bg-brand-blue/[0.06] dark:!bg-brand-blue/15' : ''} ${
                    jobListDisplayMode === 'grid' ? 'flex flex-col min-w-0' : ''
                  } relative group ${gridCardSelectedClass(isSelected)}`}
                  // The row opens its candidates in place; the job title (and
                  // the View Details button) still open the job's match results.
                  onClick={() => { if (hasMatches) toggleRow(); }}
                  aria-expanded={hasMatches ? isJobExpanded : undefined}
                >
                  {/* Grid card: the shared round select seal. No candidates
                      matched → nothing to act on, so no seal (the list's
                      greyed square stays in the phone record card). */}
                  {hasMatches && (
                    <GridCardSelect
                      selected={isSelected}
                      onToggle={() => handleSelectJob(jobKey)}
                      label={item.jobTitle || 'job'}
                      selectionActive={selectedJobKeys.size > 0}
                      partial={isPartlySelected}
                    />
                  )}
                  {/* Grid card — the Resume Scoring grid card's layout: the name
                      first (in full, wrapping) with the JD ID / version / status
                      chips at the right of that line; the meta line; the three
                      rating tiles; and a footer of ⋮ + a full-width View
                      Candidates pinned to the bottom, so every card in a row
                      lines up. */}
                  <div className="flex flex-1 flex-col gap-3 min-w-0">
                    <div className="flex items-start gap-2 pl-7">
                      <h3 {...clickableProps}
                        className="flex-1 min-w-0 break-words text-sm sm:text-base font-semibold text-gray-900 dark:text-slate-50 cursor-pointer hover:text-brand-blue transition-colors"
                        title={item.jobTitle}
                        onClick={(e) => { e.stopPropagation(); openResults(); }}
                      >
                        {item.jobTitle}
                      </h3>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {jobData?.jobId && (
                          <JobIdBadge className={JOB_ID_BADGE_FIT} title={jobData.jobId}>{jobData.jobId}</JobIdBadge>
                        )}
                        {jobData?.currentVersion && (
                          <span className="inline-flex h-7 items-center px-2 py-0.5 rounded-full tf-meta bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 gap-1.5 flex-shrink-0">
                            <div className="w-1.5 h-1.5 rounded-full bg-gray-500 dark:bg-slate-500"></div>
                            v{jobData.currentVersion}
                          </span>
                        )}
                        {/* Status — only when it isn't the norm here
                            (Published / Republished), as on Resume Scoring. */}
                        {jobStatusPill}
                      </div>
                    </div>

                    {/* "By: name  Matched: date  Scored: x of y" — Resume
                        Scoring's meta line. */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 tf-body-secondary">
                      <span className="flex items-center gap-1">
                        <span className="font-medium text-gray-700 dark:text-slate-300">By:</span>
                        <span className="font-normal text-gray-500 dark:text-slate-400">{item.matchedByName || 'System'}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="font-medium text-gray-700 dark:text-slate-300">Matched:</span>
                        <span className="font-normal text-gray-500 dark:text-slate-400">
                          {formatISTDate(item.matchedAt.toISOString())}, {formatISTTime(item.matchedAt.toISOString())}
                        </span>
                      </span>
                      {/* How many of this run's matched candidates have been
                          scored against this job in Resume Scoring. */}
                      {hasMatches && summaryReady && (() => {
                        const { scored: scoredCount, total: scoredOf } = scoredCountOf(item);
                        return (
                          <span
                            className="flex items-center gap-1"
                            title="Matched candidates already scored against this job in Resume Scoring"
                          >
                            <span className="font-medium text-gray-700 dark:text-slate-300">Scored:</span>
                            <span className="font-normal text-gray-500 dark:text-slate-400">{scoredCount} of {scoredOf}</span>
                          </span>
                        );
                      })()}
                      {/* A run that found nobody still counts as a matched
                          job — it just says so. */}
                      {!hasMatches && (
                        <span className="flex items-center gap-1.5 px-2 py-0.5 bg-warning-subtle text-warning ring-1 ring-warning-line rounded-lg">
                          <AlertCircle className="w-4 h-4" />
                          No candidates matched
                        </span>
                      )}
                    </div>

                    {/* Rating 10 / 9 – 7 / Below 7 as three equal tiles — count
                        first. Under a rating pill the others are muted. Until
                        the candidates load, the run's own total. */}
                    {hasMatches && (!summaryReady ? (
                      <span className="flex items-center justify-center gap-1.5 rounded-lg border border-info-line px-2 py-1.5 text-xs bg-info-subtle text-info-strong">
                        <FileText className="w-4 h-4" />
                        {item.totalMatches} Matched
                      </span>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {([
                          { id: 'exact' as const, label: 'Rating 10', count: tally.exact, cls: 'bg-success-subtle text-success-strong border-success/20' },
                          { id: 'partial' as const, label: 'Rating 9 – 7', count: tally.partial, cls: 'bg-warning-subtle text-warning-strong border-warning/20' },
                          { id: 'no_match' as const, label: 'Below 7', count: tally.no_match, cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900/50' },
                        ]).map(({ id, label, count, cls }) => {
                          const muted = !!candidateRatingBand && id !== candidateRatingBand;
                          return (
                            <span
                              key={id}
                              title={`${count} ${label}`}
                              className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs whitespace-nowrap transition-opacity ${
                                muted ? 'bg-gray-50 text-gray-400 border-gray-200 opacity-60 dark:bg-slate-800/50 dark:text-slate-500 dark:border-slate-700' : cls
                              }`}
                            >
                              <span className="font-semibold tabular-nums">{count}</span>
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    ))}

                    {/* Footer — View Candidates filling the row, ⋮ at its right
                        end, pinned to the card's bottom. */}
                    <div className="mt-auto flex items-center gap-2 pt-1">
                      <div className="order-last flex-shrink-0">{renderJobActionsMenu()}</div>
                      {hasMatches && (
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleRow(); }}
                          aria-expanded={isJobExpanded}
                          title={isJobExpanded ? 'Hide candidates' : "Show this job's candidates"}
                          className={`h-9 flex-1 min-w-0 px-3 rounded-lg transition-all text-sm font-medium flex items-center gap-1.5 justify-center whitespace-nowrap border ${
                            isJobExpanded
                              ? 'bg-gray-200 text-gray-900 border-gray-300 dark:bg-slate-700 dark:text-slate-50 dark:border-slate-600'
                              : 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200 hover:text-gray-900 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isJobExpanded ? 'Hide Candidates' : 'View Candidates'}
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isJobExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                      {/* Version history — switched OFF (SHOW_VERSIONS_PANEL);
                          the History icon above covers every run. */}
                      {SHOW_VERSIONS_PANEL && (matchSessionCounts[historyKey] || 0) > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAIMatchVersionHistory(historyKey, item.jobId, item.id);
                          }}
                          aria-expanded={expandedHistoryJobId === item.id}
                          className="tf-btn tf-btn-primary h-9 flex-1 px-3 text-sm flex gap-1.5 bg-brand-blue hover:bg-brand-blue-2 whitespace-normal shadow-none"
                        >
                          {expandedHistoryJobId === item.id ? 'Hide Versions' : 'View Versions'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {(inlineCandidatesPanel || versionsPanel) && (
                  <div className="col-span-full rounded-xl border border-brand-blue/30 bg-white p-3 sm:p-4 shadow-sm shadow-brand-blue/5 dark:bg-slate-900 [&>*:first-child]:!mt-0 [&>*:first-child]:!pt-0 [&>*:first-child]:!border-t-0">
                    {inlineCandidatesPanel}
                    {versionsPanel}
                  </div>
                )}
                </Fragment>
              ), row: (
                /* List mode (xl+) — User-Management-uniform table row + an
                   expandable full-width row holding this job's candidates. */
                <Fragment key={item.id}>
                  <tr {...clickableRowProps}
                    className={`transition-colors ${hasMatches ? 'cursor-pointer' : ''} ${isSelected ? 'bg-brand-blue/[0.06] dark:bg-brand-blue/15' : isJobExpanded ? 'bg-brand-blue/[0.03] dark:bg-brand-blue/5' : 'hover:bg-brand-blue/5'}`}
                    onClick={() => { if (hasMatches) toggleRow(); }}
                    aria-expanded={hasMatches ? isJobExpanded : undefined}
                  >
                    <td className="tf-td">
                      {hasMatches ? (
                        <IconButton bare label={isSelected || isPartlySelected ? 'Deselect job' : 'Select job'} type="button" onClick={(e) => { e.stopPropagation(); handleSelectJob(jobKey); }} aria-pressed={isSelected ? true : isPartlySelected ? 'mixed' : false} className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded">
                          {isSelected ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : isPartlySelected ? <MinusSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                        </IconButton>
                      ) : (
                        <Square className="w-4 h-4 text-muted-foreground dark:text-slate-400" />
                      )}
                    </td>
                    <td className="tf-td">
                      {jobData?.jobId ? <JobIdBadge className="inline-flex h-7 items-center">{jobData.jobId}</JobIdBadge> : <span className="tf-hint">—</span>}
                    </td>
                    <td className="tf-td">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openResults(); }} className="text-sm font-semibold text-gray-900 dark:text-slate-50 hover:text-brand-blue transition-colors truncate max-w-[14rem] text-left" title={item.jobTitle}>
                          {item.jobTitle}
                        </button>
                        {jobData?.currentVersion && (
                          <span className="inline-flex h-6 items-center px-2 rounded-full text-2xs bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-700 gap-1.5 flex-shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-gray-500 dark:bg-slate-500" />v{jobData.currentVersion}
                          </span>
                        )}
                        {(() => {
                          // jdStatusOf: also covers jobs missing from `jobs` (created by someone else).
                          const raw = jdStatusOf(item.jobId) || 'published';
                          const label = getDisplayStatus(raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase(), jobData?.publishCount);
                          if (label === 'Published' || label === 'Republished') return null;
                          const tone = getStatusConfig(label);
                          return (
                            <span className={`inline-flex h-6 items-center px-2 rounded-full text-2xs ${tone.bg} ${tone.text} border ${tone.border} gap-1.5 flex-shrink-0`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />{label}
                            </span>
                          );
                        })()}
                        {/* Match History moved into the row's ⋮ menu. */}
                      </div>
                    </td>
                    <td className="tf-td">
                      <span className="tf-body-secondary">{item.matchedByName || 'System'}</span>
                    </td>
                    <td className="tf-td whitespace-nowrap">
                      <div className="flex items-center gap-2 tf-body-muted">
                        <Calendar className="w-4 h-4 text-brand-cyan" />{formatISTDate(item.matchedAt.toISOString())}, {formatISTTime(item.matchedAt.toISOString())}
                      </div>
                    </td>
                    <td className="tf-td">
                      <span className="tf-row-title tabular-nums">{item.totalMatches}</span>
                    </td>
                    {/* Rating: one column per band (10 / 9–7 / Below 7), as Resume
                        Scoring's Exact / Partial / No Match columns. */}
                    {!hasMatches ? (
                      <td colSpan={3} className="px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 lg:py-4 text-center">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs bg-warning-subtle text-warning whitespace-nowrap"><AlertCircle className="w-3.5 h-3.5" />No match</span>
                      </td>
                    ) : !summaryReady ? (
                      <td colSpan={3} className="px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 lg:py-4 text-center">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs bg-info-subtle text-info-strong whitespace-nowrap"><FileText className="w-3.5 h-3.5" />{item.totalMatches}</span>
                      </td>
                    ) : (
                      ([
                        { id: 'exact' as const, label: 'Rating 10', count: tally.exact, Icon: CheckCircle2, cls: 'bg-success-subtle text-success-strong' },
                        { id: 'partial' as const, label: 'Rating 9–7', count: tally.partial, Icon: MinusCircle, cls: 'bg-warning-subtle text-warning-strong' },
                        { id: 'no_match' as const, label: 'Below 7', count: tally.no_match, Icon: XCircle, cls: 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300' },
                      ]).map(({ id, label, count, Icon, cls }) => {
                        const muted = !!candidateRatingBand && id !== candidateRatingBand;
                        return (
                          <td key={id} className="px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 lg:py-4 text-center">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs whitespace-nowrap transition-opacity ${muted ? 'bg-gray-50 text-gray-400 opacity-60 dark:bg-slate-800/50 dark:text-slate-500' : cls}`} title={label}>
                              <Icon className="w-3.5 h-3.5" /><span className="tabular-nums">{count}</span>
                            </span>
                          </td>
                        );
                      })
                    )}
                    <td className="tf-td tf-sticky-col">
                      {/* Expand first, then the ⋮ menu — same order as Resume Scoring. */}
                      <div className="flex items-center justify-center gap-1">
                        {hasMatches ? (
                          <IconButton label={isJobExpanded ? 'Hide candidates' : 'View candidates'} tooltip={isJobExpanded ? 'Hide candidates' : "Show this job's candidates"} variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); toggleRow(); }} className="h-8 w-8">
                            <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isJobExpanded ? 'rotate-180' : ''}`} />
                          </IconButton>
                        ) : (
                          /* No candidates to expand: an empty slot the chevron's
                             size, so the ⋮ stays in the last place, in line with
                             every other row's. */
                          <span className="h-8 w-8 flex-shrink-0" aria-hidden="true" />
                        )}
                        {renderJobActionsMenu()}
                      </div>
                    </td>
                  </tr>
                  {hasMatches && isJobExpanded && (
                    <tr className="bg-gray-50/60 dark:bg-slate-800/20">
                      <td colSpan={10} className="tf-td pb-4 pt-0">{inlineCandidatesPanel}</td>
                    </tr>
                  )}
                </Fragment>
              ) };
            });
          return (
            <>
            {/* Below xl: rich cards (the 8-column table would need horizontal
                scrolling). xl and up: honor the List / Grid toggle. */}
            <div className="tf-record-list xl:hidden">
              {rowNodes.map(n => (jobListDisplayMode === 'grid' ? n.card : n.mobileCard))}
            </div>
            <div className="hidden xl:block">
              {jobListDisplayMode === 'grid' ? (
                <div className="grid grid-flow-row-dense grid-cols-2 2xl:grid-cols-3 gap-3 items-stretch">
                  {rowNodes.map(n => n.card)}
                </div>
              ) : (
                <div className="tf-table-shell overflow-x-auto tf-card">
                  <table className="w-full">
                    <thead className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                      <tr>
                        <th className="tf-th-cell w-10" aria-hidden="true" />
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-left tf-th whitespace-nowrap">Job ID</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-left tf-th">Job Title</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-left tf-th">Matched By</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-left tf-th whitespace-nowrap">Date &amp; Time</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-left tf-th">Matched</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-center tf-th whitespace-nowrap">Rating 10</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-center tf-th whitespace-nowrap">Rating 9–7</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-center tf-th whitespace-nowrap">Below 7</th>
                        <th className="px-3 sm:px-4 lg:px-6 py-3 sm:py-3.5 lg:py-4 text-center tf-th tf-sticky-col">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                      {rowNodes.map(n => n.row)}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <ListPagination
              currentPage={historyCurrentPage}
              itemsPerPage={historyItemsPerPage}
              totalItems={jobsList.total}
              onPageChange={setHistoryCurrentPage}
              onItemsPerPageChange={setHistoryItemsPerPage}
              itemLabel="jobs"
            />
            </>
          );
        })() : jobsList.loading ? (
          <MatchTableSkeleton cols={['w-24', 'w-48', 'w-24', 'w-32', 'w-24']} rows={5} />
        ) : jobsList.error ? (
          <LoadErrorState what="matched jobs" error={jobsList.error} onRetry={jobsList.refresh} retrying={jobsList.refreshing} />
        ) : (matchStats?.matched_jobs ?? 0) === 0 && !historySearch.isNarrowed && !candidateRatingBand ? (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Sparkles} badge="search" />}
            title="No Matching History Yet"
            description="Start using AI Talent Match to find the best candidates for your jobs. Our AI will analyze and rank candidates based on job fit."
          >
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (!canRunAiMatch) {
                  return;
                }
                setViewMode('new');
                setSelectedJob('');
                router.push('/recruitment/ai-talent-match?view=new', { scroll: false });
              }}
            >
              Run AI Match Now
            </Button>
          </IllustratedEmptyState>
        ) : (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Search} />}
            title="No Results Found"
            description="No matched jobs match your current filters. Try adjusting your search criteria."
          >
            <Button variant="primary" size="md" onClick={clearHistoryFilters}>
              Clear All Filters
            </Button>
          </IllustratedEmptyState>
        )}
        </div>
        )}
        </div>
      </div>
      </main>

      {/* Resume Versions Modal — the candidate roll-up's Attachments column
          opens it from this view too. */}
      {selectedVersionsCandidate && (
        <ResumeVersionsModal
          candidate={selectedVersionsCandidate}
          versions={realVersionsData}
          loading={loadingVersions}
          expectedCount={selectedVersionsCandidate.attachmentCount}
          onClose={() => {
            setSelectedVersionsCandidate(null);
            setRealVersionsData([]);
          }}
        />
      )}

      {/* Match History Modal — reference: the mocked-up "AI Talent Match
          History" design (stat cards, filter row, Rating Breakdown columns,
          a Rating Distribution + Latest Run Summary sidebar) adapted to this
          data: sessions instead of scoring runs, a 1-10 rating instead of a
          percentage. "Matched By" is the session's `run_by_name` — the tenant
          user who ran that match — and reads "System" only when the run has no
          resolvable user. A bespoke table replaces
          AIMatchVersionHistoryTable here (still used, unchanged, by "View
          Versions" elsewhere) since the column set genuinely differs. */}
      {matchHistoryModal && (() => {
        const { item: modalItem, historyKey: modalKey } = matchHistoryModal;
        const modalJobData = jobs.find(j => j.id === modalItem.jobId);
        const versions = historyVersionsByJob[modalKey] ?? null;
        const isLoadingModal = loadingHistoryJobId === modalKey && !versions;
        const versionList = versions ?? [];
        const allResults = versionList.flatMap(v => v.session.results || []);
        const ratingFor = (r: typeof allResults[number]) =>
          toMatchRating(r.final_score ?? ((r.similarity_score || 0) * 100));
        const totalMatched = versionList.reduce(
          (sum, v) => sum + (v.session.total_matches ?? (v.session.results?.length || 0)),
          0,
        );
        const exactCount = allResults.filter(r => matchBandForRating(ratingFor(r)) === 'exact').length;
        const partialCount = allResults.filter(r => matchBandForRating(ratingFor(r)) === 'partial').length;
        const noMatchCount = allResults.filter(r => matchBandForRating(ratingFor(r)) === 'no_match').length;

        const statCards: { label: string; value: number; icon: typeof FileText; iconBg: string; iconColor: string; valueColor: string }[] = [
          { label: 'Total Candidates Matched', value: totalMatched, icon: FileText, iconBg: 'bg-brand-blue/10', iconColor: 'text-brand-blue', valueColor: 'text-gray-900 dark:text-slate-50' },
          { label: 'Rating 10', value: exactCount, icon: Star, iconBg: 'bg-success-subtle', iconColor: 'text-success', valueColor: 'text-success' },
          { label: 'Rating 9 – 7', value: partialCount, icon: Users, iconBg: 'bg-brand-orange/10', iconColor: 'text-brand-orange-deep', valueColor: 'text-brand-orange-deep' },
          { label: 'Rating Below 7', value: noMatchCount, icon: AlertCircle, iconBg: 'bg-destructive-subtle', iconColor: 'text-destructive', valueColor: 'text-destructive' },
        ];

        // One row per version, with its own Rating Breakdown — computed once
        // so the table and the Version filter's options read the same data.
        const versionRows = versionList.map(version => {
          const results = version.session.results || [];
          const v10 = results.filter(r => matchBandForRating(ratingFor(r)) === 'exact').length;
          const v9to7 = results.filter(r => matchBandForRating(ratingFor(r)) === 'partial').length;
          const vBelow7 = results.filter(r => matchBandForRating(ratingFor(r)) === 'no_match').length;
          const candidateCount = results.length || version.session.total_matches || 0;
          // Who ran the most recent run of this JD version. 'System' only when
          // the session's run_by can't be resolved to a user.
          const matchedBy = version.session.run_by_name?.trim() || 'System';
          return { version, v10, v9to7, vBelow7, candidateCount, matchedBy };
        });

        // "Matched By" options — the names actually present in these runs, so
        // the filter can never offer a value that matches nothing.
        const matchedByOptions = Array.from(
          new Set(versionRows.map(r => r.matchedBy))
        ).sort((a, b) => a.localeCompare(b));

        const searchTerm = historyModalFilter.search.trim().toLowerCase();
        const filteredVersionRows = versionRows.filter(({ version, v10, v9to7, vBelow7, matchedBy }) => {
          const f = historyModalFilter;
          const matchesSearch = !searchTerm || (version.session.results || []).some(r =>
            r.candidate_name?.toLowerCase().includes(searchTerm)
          );
          const matchesVersion = f.version === 'all' || f.version === version.versionNumber;
          const matchesRating = f.rating === 'all' ||
            (f.rating === 'exact' && v10 > 0) ||
            (f.rating === 'partial' && v9to7 > 0) ||
            (f.rating === 'no_match' && vBelow7 > 0);
          const lastMatchedDay = version.lastMatchedAt ? toISODateIST(version.lastMatchedAt) : '';
          const matchesDateFrom = !f.dateFrom || (!!lastMatchedDay && lastMatchedDay >= f.dateFrom);
          const matchesDateTo = !f.dateTo || (!!lastMatchedDay && lastMatchedDay <= f.dateTo);
          const matchesMatchedBy = f.matchedBy === 'all' || f.matchedBy === matchedBy;
          return matchesSearch && matchesMatchedBy && matchesVersion && matchesRating && matchesDateFrom && matchesDateTo;
        });

        const isHistoryModalFilterActive =
          historyModalFilter.search.trim() !== '' ||
          historyModalFilter.matchedBy !== 'all' ||
          historyModalFilter.version !== 'all' ||
          historyModalFilter.rating !== 'all' ||
          historyModalFilter.dateFrom !== '' ||
          historyModalFilter.dateTo !== '';
        const resetModalFilters = () => setHistoryModalFilter(EMPTY_HISTORY_MODAL_FILTERS);
        const filterInputClass = 'w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-blue/40 focus:border-brand-blue/40 text-sm text-black dark:text-slate-100 bg-white dark:bg-slate-900';
        const filterLabelClass = 'block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1';

        const distributionRows: { label: string; band: 'exact' | 'partial' | 'no_match'; value: number; barClass: string; textClass: string; fillClass: string }[] = [
          { label: 'Rating 10', band: 'exact', value: exactCount, barClass: 'bg-success', textClass: 'text-success', fillClass: 'fill-success' },
          { label: 'Rating 9 – 7', band: 'partial', value: partialCount, barClass: 'bg-brand-orange', textClass: 'text-brand-orange-deep', fillClass: 'fill-brand-orange' },
          { label: 'Below 7', band: 'no_match', value: noMatchCount, barClass: 'bg-destructive', textClass: 'text-destructive', fillClass: 'fill-destructive' },
        ];
        const ratingPct = (value: number) => totalMatched > 0 ? Math.round((value / totalMatched) * 100) : 0;

        // Rating Breakdown donut — every version, or the one picked in its
        // own dropdown. The distribution bars stay all-versions, so the two
        // cards answer different questions. A picked version with no match
        // run yet shows an empty donut (0).
        const breakdownPicked = historyBreakdownVersion !== 'all';
        const breakdownVersion = breakdownPicked
          ? versionList.find(v => String(v.versionNumber) === historyBreakdownVersion)
          : undefined;
        const breakdownResults = breakdownPicked ? (breakdownVersion?.session.results || []) : allResults;
        const breakdownTotal = breakdownPicked
          ? (breakdownVersion?.session.total_matches ?? breakdownResults.length)
          : totalMatched;
        const breakdownRows = distributionRows.map(row => ({
          ...row,
          value: breakdownPicked
            ? breakdownResults.filter(r => matchBandForRating(ratingFor(r)) === row.band).length
            : row.value,
        }));
        // Both Version dropdowns list every version a job can have (v1 – v5),
        // not only the ones that have a match run.
        const versionOptions = Array.from({ length: MAX_ENTITY_VERSIONS }, (_, i) => ({ value: String(i + 1), label: `v${i + 1}` }));
        const pieSegments = breakdownRows.filter(row => row.value > 0);
        const breakdownPct = (value: number) => breakdownTotal > 0 ? Math.round((value / breakdownTotal) * 100) : 0;

        // Single action: jump straight to this version's match results — no
        // dropdown, so the Action column reads the same one-click way as the
        // rest of the app's history tables.
        const renderVersionActions = (session: AIMatchSessionVersion['session']) => (
          <IconButton bare label="View match results"
            type="button"
            onClick={() => {
              userChangedView.current = true; // Prevent useEffect from resetting view
              const targetJobId = session.jd_id || modalItem.jobId;
              const targetJob = jobs.find(j => j.id === targetJobId);
              openMatchResults({
                id: session.id,
                jobId: targetJobId,
                jobTitle: targetJob?.title || modalItem.jobTitle,
                matchedAt: new Date(session.created_at),
                totalMatches: session.total_matches,
                matchedCandidates: [],
                matchedByName: session.run_by_name || undefined,
              }, targetJobId);
              updateUrlParams({ jdId: targetJobId, view: 'results' });
              setMatchHistoryModal(null);
            }}
            className="p-1.5 rounded-lg text-gray-500 hover:text-brand-blue hover:bg-brand-blue/5 transition-colors"
          >
            <Eye className="w-4 h-4" />
          </IconButton>
        );

        return (
          <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 max-sm:items-end max-sm:p-0">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[96vw] xl:max-w-6xl h-[85dvh] flex flex-col tf-round-edges max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
              <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-slate-700/60 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 bg-brand-blue/10 ring-1 ring-brand-blue/15 rounded-xl flex items-center justify-center flex-shrink-0">
                    <History className="w-5 h-5 text-brand-blue" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 dark:text-slate-50">AI Talent Match History</h3>
                    <p className="tf-body-muted truncate max-w-[360px]">
                      {modalItem.jobTitle}
                      {modalJobData?.jobId && ` (${modalJobData.jobId})`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => loadAIMatchVersionHistory(modalKey, modalItem.jobId)}
                    disabled={loadingHistoryJobId === modalKey}
                    title="Fetch the latest match history"
                    aria-label="Refresh"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0 ${loadingHistoryJobId === modalKey ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">
                      {loadingHistoryJobId === modalKey ? 'Refreshing...' : 'Refresh'}
                    </span>
                  </Button>
                  <IconButton label="Close" variant="secondary" size="sm" onClick={() => setMatchHistoryModal(null)} className="">
                    <X className="w-5 h-5" />
                  </IconButton>
                </div>
              </div>

              <div className="overflow-y-auto px-4 sm:px-6 py-4 flex-1">
                {isLoadingModal ? (
                  <>
                    <div className="tf-grid-stats mb-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="rounded-xl border border-gray-200 dark:border-slate-700 p-3">
                          <div className="flex items-center gap-2 mb-1.5">
                            <Skeleton className="h-7 w-7 rounded-lg" />
                            <Skeleton className="h-3 w-16" />
                          </div>
                          <Skeleton className="h-6 w-12" />
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl border border-gray-200 dark:border-slate-700 p-3 mb-3">
                      <div className="flex flex-col lg:flex-row items-stretch lg:items-end gap-2 lg:overflow-x-auto py-1 -my-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <div key={i} className="flex-1 min-w-[8rem] space-y-1.5">
                            <Skeleton className="h-3 w-16" />
                            <Skeleton className="h-9 w-full rounded-lg" />
                          </div>
                        ))}
                        <Skeleton className="h-9 w-9 rounded-lg" />
                      </div>
                    </div>
                    {/* Same grid as the loaded view: version table + Rating
                        Distribution on the left (xl: 2 of 3), Rating Breakdown
                        card on the right. Version history: Version, Matched By,
                        Date, Candidates, Rating (10 / 9-7 / Below 7), Status, Action. */}
                    <div className="tf-grid-3 items-stretch">
                      <div className="xl:col-span-2">
                        <MatchTableSkeleton
                          cols={['w-16', 'w-24', 'w-20', 'w-16', 'w-10', 'w-10', 'w-10', 'w-16', 'w-16']}
                        />
                        <div className="mt-4 rounded-xl border border-gray-200 dark:border-slate-700 p-4 space-y-3">
                          <Skeleton className="h-4 w-48" />
                          {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-3 w-full rounded-full" />
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-gray-200 dark:border-slate-700 p-4 flex flex-col items-center gap-4">
                        <Skeleton className="h-4 w-32 self-start" />
                        <Skeleton className="h-36 w-36 rounded-full" />
                        <div className="w-full space-y-2">
                          {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-3.5 w-full" />
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="tf-grid-stats mb-3">
                      {statCards.map(card => (
                        <div key={card.label} className="rounded-xl border border-gray-200 dark:border-slate-700 p-3">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className={`h-7 w-7 rounded-lg ${card.iconBg} flex items-center justify-center flex-shrink-0`}>
                              <card.icon className={`w-3.5 h-3.5 ${card.iconColor}`} />
                            </div>
                            <span className="tf-meta">{card.label}</span>
                          </div>
                          <div className={`text-xl font-bold ${card.valueColor}`}>{card.value}</div>
                        </div>
                      ))}
                    </div>

                    {/* Filter row — Search/Matched By/Version/Rating Range/Date
                        Range narrow the table below live, as each one changes
                        — no Apply step. Always one line: Search/Matched By/
                        Version/Rating Range stretch (flex-1) to fill the row's
                        width with no dead space, while Date Range and Reset
                        stay fixed-width on the right; the row scrolls
                        horizontally on its own rather than breaking onto a
                        second line if it's ever narrower than the fields'
                        combined min-width. Reset only appears once some field
                        is actually narrowing the table, so the row doesn't
                        carry a control with nothing to undo. */}
                    <div className="rounded-xl border border-gray-200 dark:border-slate-700 p-3 mb-3">
                      {/* py-1 -my-1: a horizontally-scrolling flex row forces
                          its overflow-y to `auto` as well (CSS overflow rule:
                          one axis non-visible pulls the other off `visible`
                          too), which otherwise clips every field's focus ring
                          and the Reset pill's border right at this row's own
                          top/bottom edge. The padding pushes that clip
                          boundary out past them; the matching negative margin
                          cancels the padding's effect on layout, so the row's
                          rendered position is unchanged. */}
                      <div className="flex flex-col lg:flex-row items-stretch lg:items-end gap-2 lg:overflow-x-auto py-1 -my-1">
                        <div className="flex-1 min-w-[11rem]">
                          <label className={filterLabelClass}>Search</label>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" />
                            <input
                              type="text"
                              value={historyModalFilter.search}
                              onChange={(e) => setHistoryModalFilter(prev => ({ ...prev, search: e.target.value }))}
                              placeholder="Search by candidate name..."
                              className={`${filterInputClass} pl-9 w-full`}
                            />
                          </div>
                        </div>
                        <div className="flex-1 min-w-[8rem]">
                          <label className={filterLabelClass}>Matched By</label>
                          <FilterSelect
                            value={historyModalFilter.matchedBy}
                            onChange={(v) => setHistoryModalFilter(prev => ({ ...prev, matchedBy: v }))}
                            ariaLabel="Matched By"
                            options={[
                              { value: 'all', label: 'All Sources' },
                              ...matchedByOptions.map(name => ({ value: name, label: clampOptionLabel(name), title: name })),
                            ]}
                            className={FIELD_SELECT_CLASS}
                          />
                        </div>
                        <div className="flex-1 min-w-[7rem]">
                          <label className={filterLabelClass}>Job Version</label>
                          <FilterSelect
                            value={historyModalFilter.version === 'all' ? 'all' : String(historyModalFilter.version)}
                            onChange={(val) => setHistoryModalFilter(prev => ({ ...prev, version: val === 'all' ? 'all' : Number(val) }))}
                            ariaLabel="Job Version"
                            options={[
                              { value: 'all', label: 'All Versions' },
                              ...versionOptions,
                            ]}
                            className={FIELD_SELECT_CLASS}
                          />
                        </div>
                        <div className="flex-1 min-w-[9rem]">
                          <label className={filterLabelClass}>Rating Range</label>
                          <FilterSelect
                            value={historyModalFilter.rating}
                            onChange={(v) => setHistoryModalFilter(prev => ({ ...prev, rating: v as MatchHistoryModalFilters['rating'] }))}
                            ariaLabel="Rating Range"
                            options={[
                              { value: 'all', label: 'All Ratings' },
                              { value: 'exact', label: 'Rating 10' },
                              { value: 'partial', label: 'Rating 9 – 7' },
                              { value: 'no_match', label: 'Rating Below 7' },
                            ]}
                            className={FIELD_SELECT_CLASS}
                          />
                        </div>
                        <div className="flex-shrink-0">
                          <label className={filterLabelClass}>Date Range</label>
                          {/* From · to · To on one row at every width (it stacked on phones). */}
                          <div className="flex items-center gap-2">
                            <DateField
                              aria-label="Date range from"
                              value={historyModalFilter.dateFrom}
                              max={historyModalFilter.dateTo || undefined}
                              onChange={(v) => setHistoryModalFilter(prev => ({ ...prev, dateFrom: v }))}
                              className="flex-1 min-w-0 sm:flex-none sm:w-[8.5rem]"
                            />
                            <span className="tf-hint flex-shrink-0">to</span>
                            <DateField
                              aria-label="Date range to"
                              value={historyModalFilter.dateTo}
                              min={historyModalFilter.dateFrom || undefined}
                              onChange={(v) => setHistoryModalFilter(prev => ({ ...prev, dateTo: v }))}
                              className="flex-1 min-w-0 sm:flex-none sm:w-[8.5rem]"
                            />
                          </div>
                        </div>
                        {isHistoryModalFilterActive && (
                          <div className="flex-shrink-0">
                            <Button
                              variant="secondary"
                              size="sm"
                              type="button"
                              onClick={resetModalFilters}
                             
                            >
                              <XCircle className="w-4 h-4" />
                              Reset
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="tf-grid-3 items-stretch">
                      {/* Version table — Rating Breakdown gives each version's
                          10 / 9-7 / Below 7 split alongside its candidate count.
                          Fixed height (not a cap) — matching the sidebar next
                          to it regardless of how many or few versions there
                          are, so switching jobs/filters never reflows the
                          modal around it; the body scrolls internally
                          instead. The header is sticky within that scroll
                          area so it stays put while the body scrolls. */}
                      <div className="xl:col-span-2">
                        <div className="hidden lg:block overflow-auto h-[266px] rounded-lg border border-gray-200 dark:border-slate-700">
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 z-10">
                              <tr className="text-left bg-white dark:bg-slate-900">
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom">Version</th>
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom">Matched By</th>
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom">Date</th>
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom">Candidates</th>
                                <th colSpan={3} className="tf-th-cell tf-th text-center border-b border-gray-200 dark:border-slate-700">Rating Breakdown</th>
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom">Status</th>
                                <th rowSpan={2} className="tf-th-cell tf-th align-bottom text-right">Action</th>
                              </tr>
                              <tr className="text-left bg-white dark:bg-slate-900">
                                <th className="tf-th-cell font-semibold text-success text-xs">10</th>
                                <th className="tf-th-cell font-semibold text-brand-orange-deep text-xs">9 – 7</th>
                                <th className="tf-th-cell font-semibold text-destructive text-xs">Below 7</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                              {filteredVersionRows.length === 0 ? (
                                <tr>
                                  <td colSpan={9} className="tf-td text-center text-gray-500 dark:text-slate-500">
                                    No match runs found for the selected filters.
                                  </td>
                                </tr>
                              ) : filteredVersionRows.map(({ version, v10, v9to7, vBelow7, candidateCount, matchedBy }) => {
                                const isCompleted = version.session.status?.toLowerCase() === 'completed';
                                const statusLabel = version.session.status
                                  ? version.session.status.charAt(0).toUpperCase() + version.session.status.slice(1)
                                  : 'Unknown';
                                return (
                                  <tr key={version.session.id} className="hover:bg-brand-blue/[0.03] dark:hover:bg-brand-blue/[0.06]">
                                    <td className="tf-td whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded-md font-semibold text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35">
                                        v{version.versionNumber}
                                      </span>
                                    </td>
                                    <td className="tf-td whitespace-nowrap text-gray-700 dark:text-slate-300">
                                      <span className="inline-flex items-center max-w-[11rem]" title={version.session.run_by_email || matchedBy}>
                                        <span className="truncate">{matchedBy}</span>
                                      </span>
                                    </td>
                                    <td className="tf-td whitespace-nowrap text-gray-600 dark:text-slate-400">
                                      <div>{formatISTDate(version.lastMatchedAt)}</div>
                                      <div className="text-gray-500 dark:text-slate-400">{formatISTTime(version.lastMatchedAt)}</div>
                                    </td>
                                    <td className="tf-td">
                                      <div className="flex items-center gap-2">
                                        <span className="inline-flex px-2 py-0.5 rounded-full bg-brand-blue/10 text-brand-blue font-semibold">{candidateCount}</span>
                                        {/* The Rating Breakdown as one bar, so the split reads at a
                                            glance; the exact numbers stay in the three columns. */}
                                        {(v10 + v9to7 + vBelow7) > 0 && (
                                          <div
                                            className="flex h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800"
                                            role="img"
                                            aria-label={`Rating 10: ${v10}, 9 to 7: ${v9to7}, below 7: ${vBelow7}`}
                                            title={`10: ${v10} · 9–7: ${v9to7} · Below 7: ${vBelow7}`}
                                          >
                                            <span className="bg-success" style={{ width: `${(v10 / (v10 + v9to7 + vBelow7)) * 100}%` }} />
                                            <span className="bg-brand-orange-deep" style={{ width: `${(v9to7 / (v10 + v9to7 + vBelow7)) * 100}%` }} />
                                            <span className="bg-destructive" style={{ width: `${(vBelow7 / (v10 + v9to7 + vBelow7)) * 100}%` }} />
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                    <td className="tf-td text-center font-semibold text-success bg-success-subtle/60">{v10}</td>
                                    <td className="tf-td text-center font-semibold text-brand-orange-deep bg-orange-50/60 dark:bg-orange-500/10">{v9to7}</td>
                                    <td className="tf-td text-center font-semibold text-destructive bg-destructive-subtle/60">{vBelow7}</td>
                                    <td className="tf-td whitespace-nowrap">
                                      <span className={`inline-flex items-center gap-1.5 ${isCompleted ? 'text-success' : 'text-gray-500'}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${isCompleted ? 'bg-success' : 'bg-gray-400'}`} />
                                        {statusLabel}
                                      </span>
                                    </td>
                                    <td className="tf-td text-right">
                                      {renderVersionActions(version.session)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile cards — the table above is too wide below md.
                            Same ~4-cards-then-scroll cap as the table. */}
                        <div className="tf-record-list lg:hidden overflow-y-auto max-h-[520px]">
                          {filteredVersionRows.length === 0 ? (
                            <p className="text-center tf-meta py-4">
                              No match runs found for the selected filters.
                            </p>
                          ) : filteredVersionRows.map(({ version, v10, v9to7, vBelow7, candidateCount, matchedBy }) => {
                            const isCompleted = version.session.status?.toLowerCase() === 'completed';
                            const statusLabel = version.session.status
                              ? version.session.status.charAt(0).toUpperCase() + version.session.status.slice(1)
                              : 'Unknown';
                            return (
                              <MobileRecordCard
                                key={version.session.id}
                                idBadge={
                                  <span className="px-2 py-0.5 rounded-md text-xs font-semibold text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35">
                                    v{version.versionNumber}
                                  </span>
                                }
                                badges={
                                  <span className={`inline-flex items-center gap-1.5 text-xs ${isCompleted ? 'text-success' : 'text-gray-500'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isCompleted ? 'bg-success' : 'bg-gray-400'}`} />
                                    {statusLabel}
                                  </span>
                                }
                                meta={[
                                  { icon: <Sparkles className="text-brand-cyan" />, label: matchedBy },
                                  { icon: <Calendar />, label: `${formatISTDate(version.lastMatchedAt)} · ${formatISTTime(version.lastMatchedAt)}` },
                                ]}
                                fields={[{ label: 'Candidates', value: candidateCount }]}
                                footer={
                                  <>
                                    <MobileStatChip tone="success">{v10} Rating 10</MobileStatChip>
                                    <MobileStatChip tone="warning">{v9to7} Rating 9–7</MobileStatChip>
                                    <MobileStatChip tone="danger">{vBelow7} Below 7</MobileStatChip>
                                  </>
                                }
                                actions={renderVersionActions(version.session)}
                              />
                            );
                          })}
                        </div>

                        {/* Distribution across every version, always
                            unfiltered (its own heading says so). */}
                        <div className="mt-4 rounded-xl border border-gray-200 dark:border-slate-700 p-4">
                          <div className="flex items-center justify-between mb-1">
                            <h4 className="tf-row-title">Rating Distribution (All Versions)</h4>
                            <BarChart3 className="w-4 h-4 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                          </div>
                          <p className="tf-meta mb-3">Total candidates: {totalMatched}</p>
                          <div className="tf-grid-3">
                            {distributionRows.map(row => {
                              const pct = ratingPct(row.value);
                              return (
                                <div key={row.label}>
                                  <div className="flex items-center justify-between tf-meta mb-1">
                                    <span>{row.label}</span>
                                    <span className={`font-medium ${row.textClass}`}>{row.value} ({pct}%)</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
                                    <div className={`animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full ${row.barClass}`} style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Rating breakdown donut + legend — same treatment as the
                          Assessment / AI Interview version history popups.
                          Static: the centre always shows the total, and the
                          legend carries every count so colour is never the
                          only cue. */}
                      <div className="rounded-xl border border-gray-200 dark:border-slate-700 p-4 flex flex-col">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-brand-blue/10 text-brand-blue flex items-center justify-center flex-shrink-0">
                              <PieChart className="w-4 h-4" />
                            </div>
                            <span className="tf-row-title truncate">Rating Breakdown</span>
                          </div>
                          <FilterSelect
                            value={historyBreakdownVersion}
                            onChange={(v) => setHistoryBreakdownVersion(v)}
                            ariaLabel="Rating breakdown job version"
                            options={[
                              { value: 'all', label: 'All Versions' },
                              ...versionOptions,
                            ]}
                            className="w-auto sm:w-auto text-xs px-2 sm:pl-2 sm:pr-2 py-1.5 sm:py-1.5 rounded-lg sm:rounded-lg dark:text-slate-100 flex-shrink-0"
                          />
                        </div>
                        <div className="flex flex-col items-center gap-4 flex-1 justify-center">
                          <div className="relative w-[210px] h-[210px] shrink-0">
                            {pieSegments.length > 0 ? (
                              <InViewResponsiveContainer width="100%" height="100%">
                                <RechartsPieChart>
                                  <Pie
                                    data={pieSegments.map(row => ({ name: row.label, value: row.value }))}
                                    dataKey="value"
                                    nameKey="name"
                                    innerRadius="66%"
                                    outerRadius="100%"
                                    startAngle={90}
                                    endAngle={-270}
                                    paddingAngle={pieSegments.length > 1 ? 2 : 0}
                                    cornerRadius={3}
                                    stroke="none"
                                    isAnimationActive={false}
                                  >
                                    {pieSegments.map(row => (
                                      <Cell key={row.label} className={`${row.fillClass} outline-none pointer-events-none`} />
                                    ))}
                                  </Pie>
                                </RechartsPieChart>
                              </InViewResponsiveContainer>
                            ) : (
                              <div className="w-full h-full rounded-full border-[22px] border-slate-100 dark:border-slate-800" />
                            )}
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                              <span className="text-3xl font-bold tabular-nums text-gray-900 dark:text-slate-50 leading-none">{breakdownTotal}</span>
                              <span className="tf-meta mt-1 leading-tight">Total<br />Candidates</span>
                            </div>
                          </div>
                          {/* Legend: names in the left half, values in the right
                              half, split by one common line down the centre. */}
                          <ul className="relative w-full space-y-1.5 text-sm">
                            <li className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 !mt-0 bg-gray-200 dark:bg-slate-700" aria-hidden />
                            {breakdownRows.map(row => (
                              <li key={row.label} className="grid grid-cols-2 items-center rounded">
                                <span className="flex items-center gap-2 min-w-0 pl-1 pr-3">
                                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.barClass}`} />
                                  <span className="truncate text-gray-600 dark:text-slate-400">{row.label}</span>
                                </span>
                                <span className="flex items-baseline gap-1.5 pl-3 pr-1">
                                  <span className="tabular-nums font-semibold text-gray-900 dark:text-slate-100">{row.value}</span>
                                  <span className="tabular-nums tf-meta">({breakdownPct(row.value)}%)</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="px-4 sm:px-6 py-3 border-t border-gray-100 dark:border-slate-700/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-3 shrink-0">
                <p className="tf-meta flex items-start sm:items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 flex-shrink-0" />
                  Match rating is based on AI similarity between candidate resumes and the job description (1 - 10 scale).
                </p>
              </div>
            </div>
          </div></ModalA11y>
        );
      })()}

      {createSendDialogEl}
      {scoringReviewDialog}
      {rescoreReview.dialog}
      {/* Preview Resume from a row's ⋮ menu (View by Job / View by Candidates) —
          this view returns early, so the results view's copy below never rendered here. */}
      {previewResume && (
        <ResumeTextPreviewModal
          resumeId={previewResume.id}
          title={previewResume.name}
          subtitle={previewResume.fileName}
          onClose={() => setPreviewResume(null)}
        />
      )}
      <ExportFormatModal
        open={!!exportRows}
        onClose={() => setExportRows(null)}
        title="Export Matched Candidates"
        recordCount={exportRows?.length ?? 0}
        selected
        columns={jobExportColumns.map(c => c.header)}
        // Resume Scoring's export: tick the columns, remembered for next time.
        columnPrefsKey="aiTalentMatchExportColumns"
        defaultOffColumns={['Phone', 'Location', 'Experience']}
        onExport={handleExportRows}
      />
      </>
    );
  }

  if (viewMode === 'results') {
    const filteredCandidates = filteredCandidatesMemo;
    const paginatedCandidates = getPaginatedCandidates();
    const pageDeletedCandidates = currentPage >= Math.max(1, totalPages) ? deletedResultCandidates : [];
    const deletedResultNote = (
      <>
        <span className={RESUME_DELETED_BADGE_CLASS}>{RESUME_DELETED_BADGE_LABEL}</span>
        <span className="mt-1 block max-w-[320px] whitespace-normal text-2xs text-gray-500 dark:text-slate-400">
          {RESUME_DELETED_ROW_MESSAGE} Removed from this list when you run AI Talent Match again.
        </span>
      </>
    );

    // ── JD version dropdown ──
    // Every version of this job, from the lineage; the ones with a match run
    // open that version's latest run, the rest are listed but disabled.
    const resultsHistoryKey = historyKeyForJd(selectedJob);
    const resultsLineage = lineageByJob[resultsHistoryKey] ?? [];
    const resultsLineageEntry = resultsLineage.find(v => v.id === selectedJob);
    const resultsJobTitle = selectedJobData?.title
      || resultsLineageEntry?.title
      || selectedHistoryItem?.jobTitle
      || findHistoryByJd(selectedJob)?.jobTitle
      || '';
    const resultsJobCode = selectedJobData?.jobId || resultsLineageEntry?.job_id;
    const resultsVersionNumber = resultsLineageEntry?.version_number ?? selectedJobData?.currentVersion;
    const resultsJobStatus = (liveJdStatus[selectedJob] || resultsLineageEntry?.status || selectedJobData?.status || jdStatusOf(selectedJob) || '').toLowerCase();
    const canRunAgainHere = resultsJobStatus !== 'disabled' && resultsJobStatus !== 'archived';

    const matchedVersionOptions: { jdId: string; number: number; matchedAt?: Date; session?: AIMatchSessionVersion['session'] }[] = (historyVersionsByJob[resultsHistoryKey] ?? [])
      .filter(v => !!v.session.jd_id)
      .map(v => ({
        jdId: v.session.jd_id as string,
        number: resultsLineage.find(l => l.id === v.session.jd_id)?.version_number ?? v.versionNumber,
        // The run on screen for the current version, else the version's latest.
        matchedAt: v.session.jd_id === selectedJob && selectedHistoryItem
          ? new Date(selectedHistoryItem.matchedAt)
          : new Date(v.session.created_at),
        session: v.session,
      }));
    // A run made moments ago may not be in the cached versions yet — the
    // version on screen is always offered.
    if (selectedJob && !matchedVersionOptions.some(o => o.jdId === selectedJob) && resultsVersionNumber) {
      matchedVersionOptions.push({
        jdId: selectedJob,
        number: resultsVersionNumber,
        matchedAt: selectedHistoryItem ? new Date(selectedHistoryItem.matchedAt) : undefined,
      });
    }
    const unmatchedVersionOptions = resultsLineage
      .filter(l => !matchedVersionOptions.some(o => o.jdId === l.id))
      .map(l => ({ jdId: l.id, number: l.version_number, matchedAt: undefined }));
    // Each version's JD status in the app's shared vocabulary and colours
    // (Published / Republished / Draft / Disabled / Archived…), from the
    // lineage, else the job list for a version the lineage hasn't covered.
    // "Republished" comes from that version's republish counter, not its
    // version number — a forked v2 is "Published" until it is republished.
    const versionStatusLabel = (jdId: string): string | undefined => {
      const lineageEntry = resultsLineage.find(l => l.id === jdId);
      const jobEntry = jobs.find(j => j.id === jdId);
      const raw = lineageEntry?.status || jobEntry?.status;
      if (!raw) return undefined;
      return getDisplayStatus(
        raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase(),
        lineageEntry?.current_version ?? jobEntry?.publishCount,
      );
    };
    const versionDropdownOptions = [
      ...matchedVersionOptions.map(o => ({ ...o, matched: true as const })),
      ...unmatchedVersionOptions.map(o => ({ ...o, matched: false as const })),
    ]
      .map(o => ({ ...o, statusLabel: versionStatusLabel(o.jdId) }))
      .sort((a, b) => b.number - a.number);

    // Reset what belongs to the previous list — selection, search, filters —
    // then open the target the same way a list click does. `replace` keeps
    // Back pointed at the list.
    const switchResultsTo = (item: MatchHistory, jdId: string) => {
      userChangedView.current = true; // Prevent useEffect from resetting view
      setSelectedCandidates([]);
      setSearchQuery('');
      setFilterRatingBand('all');
      setFilterScored('all');
      setFilterExperienceMin('');
      setFilterExperienceMax('');
      setFilterCandidateId('');
      setFilterUploadedBy('all');
      setFilterResumeVersion('all');
      setFilterUploadDateFrom('');
      setFilterUploadDateTo('');
      openMatchResults(item, jdId);
      updateUrlParams({ jdId, view: 'results' }, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const handleResultsVersionChange = (jdId: string) => {
      if (jdId === selectedJob) return;
      const option = matchedVersionOptions.find(o => o.jdId === jdId);
      if (!option?.session) return;
      const lineageEntry = resultsLineage.find(l => l.id === jdId);
      switchResultsTo({
        id: option.session.id,
        jobId: jdId,
        jobTitle: jobs.find(j => j.id === jdId)?.title || lineageEntry?.title || resultsJobTitle,
        matchedAt: new Date(option.session.created_at),
        totalMatches: option.session.total_matches,
        matchedCandidates: [],
        matchedByName: option.session.created_by_name || undefined,
      }, jdId);
    };

    // ── Previous / Next job ──
    // Walks the Matched Jobs list in the order it is shown — search, filters
    // and sort applied, across every page, not just the visible one. Resolved
    // by id at render time since that list can reorder as candidates load.
    const currentListIndex = (() => {
      let index = selectedHistoryItem ? sortedHistory.findIndex(item => item.id === selectedHistoryItem.id) : -1;
      if (index < 0) index = sortedHistory.findIndex(item => item.jobId === selectedJob);
      // Viewing another version of a listed job (via the dropdown).
      if (index < 0) index = sortedHistory.findIndex(item => historyKeyForJd(item.jobId) === resultsHistoryKey);
      return index;
    })();
    const prevJobItem = currentListIndex > 0 ? sortedHistory[currentListIndex - 1] : undefined;
    const nextJobItem = currentListIndex >= 0 && currentListIndex < sortedHistory.length - 1
      ? sortedHistory[currentListIndex + 1]
      : undefined;
    const showJobNavigation = currentListIndex >= 0 && sortedHistory.length > 1;

    // Filters narrowing the list — the More Filters badge (sort excluded).
    const resultsActiveFilterCount =
      (filterRatingBand !== 'all' ? 1 : 0) +
      (filterScored !== 'all' ? 1 : 0) +
      (filterExperienceMin !== '' || filterExperienceMax !== '' ? 1 : 0) +
      (filterCandidateId.trim() !== '' ? 1 : 0) +
      (filterUploadedBy !== 'all' ? 1 : 0) +
      (filterResumeVersion !== 'all' ? 1 : 0) +
      (filterUploadDateFrom !== '' || filterUploadDateTo !== '' ? 1 : 0);
    // One tag per counted filter — Experience counts once, so its min / max
    // share one tag and the badge and tags still agree.
    const RESULTS_RATING_LABELS: Record<string, string> = { exact: 'Rating 10', partial: 'Rating 9 – 7', no_match: 'Below 7' };
    const RESULTS_SCORED_LABELS: Record<string, string> = { scored: 'Scored', not_scored: 'Not Scored' };
    const resultsFilterChips: FilterChip[] = [
      filterRatingBand !== 'all' && { key: 'ratingBand', label: 'Matched Rating', value: RESULTS_RATING_LABELS[filterRatingBand] ?? String(filterRatingBand), onRemove: () => setFilterRatingBand('all') },
      filterScored !== 'all' && { key: 'scored', label: 'Scored Status', value: RESULTS_SCORED_LABELS[filterScored] ?? String(filterScored), onRemove: () => setFilterScored('all') },
      (filterExperienceMin !== '' || filterExperienceMax !== '') && {
        key: 'experience',
        label: 'Experience',
        value: filterExperienceMin !== '' && filterExperienceMax !== ''
          ? `${filterExperienceMin} – ${filterExperienceMax} yrs`
          : filterExperienceMin !== ''
            ? `${filterExperienceMin}+ yrs`
            : `Up to ${filterExperienceMax} yrs`,
        onRemove: () => { setFilterExperienceMin(''); setFilterExperienceMax(''); },
      },
      filterCandidateId.trim() !== '' && { key: 'candidateId', label: 'Candidate ID', value: filterCandidateId.trim(), onRemove: () => setFilterCandidateId('') },
      filterUploadedBy !== 'all' && { key: 'uploadedBy', label: 'Uploaded By', value: filterUploadedBy, onRemove: () => setFilterUploadedBy('all') },
      filterResumeVersion !== 'all' && { key: 'resumeVersion', label: 'Resume Version', value: `v${filterResumeVersion}`, onRemove: () => setFilterResumeVersion('all') },
      (filterUploadDateFrom !== '' || filterUploadDateTo !== '') && {
        key: 'uploadDate',
        label: 'Upload Date',
        value: filterUploadDateFrom !== '' && filterUploadDateTo !== ''
          ? `${formatChipDate(filterUploadDateFrom)} – ${formatChipDate(filterUploadDateTo)}`
          : filterUploadDateFrom !== ''
            ? `From ${formatChipDate(filterUploadDateFrom)}`
            : `Up to ${formatChipDate(filterUploadDateTo)}`,
        onRemove: () => { setFilterUploadDateFrom(''); setFilterUploadDateTo(''); },
      },
    ].filter(Boolean) as FilterChip[];
    // More Filters options — the distinct values in this job's results.
    const resultsLiveCandidates = matchedCandidates.filter(c => !c.resumeDeleted);
    const resultsUploadedByOptions = Array.from(new Set(resultsLiveCandidates.map(c => formatUploadedBy(c.uploadedByName, c.uploadedBy))))
      .sort((a, b) => a.localeCompare(b))
      .map(name => ({ value: name, label: name }));
    const resultsResumeVersionOptions = Array.from(new Set(resultsLiveCandidates.map(c => c.resumeVersion || 1)))
      .sort((a, b) => a - b)
      .map(n => ({ value: String(n), label: `v${n}` }));

    // One Export for both states, same as ScoredResumesTable: exports the
    // selection when there is one, otherwise every currently filtered row.
    // The button opens the CSV / Excel picker; the picker writes the file.
    // Every Action (Score, Export, Invite) runs on the ticked rows the
    // current search / filters show — a tick hidden by a filter is kept (it
    // comes back when the filter is cleared) but never acted on.
    const visibleSelectedCandidates = filteredCandidates.filter(c => selectedCandidates.includes(c.id));
    const visibleSelectedCount = visibleSelectedCandidates.length;
    // Archived resumes are never scored, so they need no units.
    const activeSelectedCount = visibleSelectedCandidates.filter(c => !c.isArchived).length;
    const hiddenSelectedCount = selectedCandidates.length - visibleSelectedCount;
    const candidatesToExport = selectedCandidates.length > 0
      ? visibleSelectedCandidates
      : filteredCandidates;
    const candidateExportColumns: ExportColumn[] = [
      { key: 'rank', header: 'Matched Rating' },
      { key: 'name', header: 'Candidate Name' },
      { key: 'cid', header: 'Candidate ID' },
      { key: 'email', header: 'Email' },
      { key: 'phone', header: 'Phone' },
      { key: 'location', header: 'Location' },
      { key: 'jobTitle', header: 'Job Title' },
      { key: 'jobVersion', header: 'Job Version' },
      { key: 'skills', header: 'Skills' },
      { key: 'experience', header: 'Experience' },
      { key: 'uploadedBy', header: 'Uploaded By' },
      { key: 'uploadDate', header: 'Uploaded Date' },
      { key: 'resumeVersion', header: 'Resume Version' },
      { key: 'attachments', header: 'Attachments' },
      { key: 'scoredStatus', header: 'Scored Status' },
    ];
    const handleExportCandidates = async (format: 'csv' | 'xlsx', picked?: string[]) => {
      const jobTitle = resultsJobTitle || 'Candidates';
      const jobVersion = resultsVersionNumber ? `v${resultsVersionNumber}` : '-';
      const rows = candidatesToExport.map(c => ({
        rank: c.rank ?? '-',
        name: c.name || 'Unknown',
        jobTitle,
        jobVersion,
        cid: c.candidateCid || '-',
        email: c.email || '-',
        phone: c.phone || '-',
        location: c.location || '-',
        skills: (c.skills || []).join(', '),
        experience: c.experience || '-',
        uploadedBy: formatUploadedBy(c.uploadedByName, c.uploadedBy),
        uploadDate: c.uploadDate ? formatISTDate(c.uploadDate) : '-',
        resumeVersion: `v${c.resumeVersion || 1}`,
        attachments: c.attachmentCount || 1,
        scoredStatus: scoredResumeIds.has(c.resumeId) ? 'Scored' : 'Not Scored',
      }));
      const filenameSafeTitle = jobTitle.replace(/\s+/g, '_');
      const dateStamp = new Date().toISOString().slice(0, 10);
      const cols = picked ? candidateExportColumns.filter(c => picked.includes(c.header)) : candidateExportColumns;
      await exportData(format, rows, cols, `AI_Talent_Match_${filenameSafeTitle}_${dateStamp}`, {
        sheetName: 'AI Talent Match',
        title: `${jobTitle} - AI Talent Match`,
      });
      toast.success(`Exported ${rows.length} candidate${rows.length !== 1 ? 's' : ''} to ${format === 'xlsx' ? 'Excel' : 'CSV'}`);
      // Export succeeded: clear the selection (hides the Actions bar). No refresh — nothing changed.
      setSelectedCandidates([]);
    };
    const excellentCount = matchedCandidates.filter(c => c.matchScore >= 85).length;
    const goodCount = matchedCandidates.filter(c => c.matchScore >= 70 && c.matchScore < 85).length;
    const moderateCount = matchedCandidates.filter(c => !c.resumeDeleted && c.matchScore < 70).length;
    const historyItemForSelectedJob = findHistoryByJd(selectedJob);
    /* A job with matches whose candidates haven't arrived yet (neither loaded
       nor failed) — e.g. Back from a resume, where the results open a render
       before their request starts: still loading, not "No AI Match Results
       Yet", which used to flash in between. */
    const sessionForSelectedJob = selectedHistoryItem ?? historyItemForSelectedJob;
    const awaitingSessionCandidates =
      matchedCandidates.length === 0 &&
      !!sessionForSelectedJob &&
      sessionForSelectedJob.totalMatches > 0 &&
      !historyCandidatesById[sessionForSelectedJob.id] &&
      !failedHistorySessionIds.has(sessionForSelectedJob.id);
    const isLoadingResultsFromHistory = awaitingSessionCandidates || (
      loadingHistorySessionId !== null &&
      (loadingHistorySessionId === selectedHistoryItem?.id || loadingHistorySessionId === historyItemForSelectedJob?.id));

    return (
      <>
      {createSendDialogEl}
      {scoringReviewDialog}
      {rescoreReview.dialog}
      <ExportFormatModal
        open={showCandidateExportModal}
        onClose={() => setShowCandidateExportModal(false)}
        title="Export Matched Candidates"
        recordCount={candidatesToExport.length}
        selected={selectedCandidates.length > 0}
        columns={candidateExportColumns.map(c => c.header)}
        columnPrefsKey="aiTalentMatchResultsExportColumns"
        defaultOffColumns={['Phone', 'Location', 'Skills', 'Attachments']}
        onExport={handleExportCandidates}
      />
      {/* Opened straight onto the version on screen; Go to JD inside it
          opens that version's job page. */}
      {selectedJob && (
        <JDVersionHistoryModal
          isOpen={showResultsJobDetail}
          onClose={() => setShowResultsJobDetail(false)}
          jdId={selectedJob}
          jdTitle={resultsJobTitle}
          initialVersionNumber={resultsVersionNumber}
          showGoToJd
          /* Trail AI Talent Match › <job> › job — same as AI Interview
             details' Go to JD. */
          goToJdOrigin={{
            module: 'ai-talent-match',
            title: resultsJobTitle || 'Results',
            query: `jdId=${encodeURIComponent(selectedJob)}&view=results`,
          }}
        />
      )}
      {showResultsColumnModal && (
        <ColumnCustomizationModal
          columns={RESULTS_COLUMNS.map(col => ({ ...col, enabled: isResultColumnVisible(col.id) }))}
          onClose={() => setShowResultsColumnModal(false)}
          onApply={applyResultColumns}
        />
      )}
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <PageBreadcrumb
            className="mb-4 md:mb-6"
            items={resumeTrail.active ? [
              ...resumeTrail.items,
              { label: `AI Talent Match: ${resultsJobTitle || 'Results'}` },
            ] : [
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'AI Talent Match', onClick: backToMatchList },
              { label: resultsJobTitle || 'Results' },
            ]}
            // Previous / Next job rides inside the breadcrumb bar, as on the
            // other detail pages — through the Matched Jobs list in its
            // current order. Not when opened from one resume: that list is
            // every matched job, not this candidate's.
            actions={showJobNavigation && !resumeTrail.fromResumeView ? (
              <RecordPager
                currentIndex={currentListIndex}
                totalCount={sortedHistory.length}
                onPrev={prevJobItem ? () => switchResultsTo(prevJobItem, prevJobItem.jobId) : undefined}
                onNext={nextJobItem ? () => switchResultsTo(nextJobItem, nextJobItem.jobId) : undefined}
              />
            ) : undefined}
          />

          {/* Title block and actions sit side by side only from lg: at tablet
              width the two buttons beside it truncated the job name to two
              words and wrapped "New AI Match" onto two lines. */}
          <div className="mb-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex-shrink-0">
                  <Sparkles className="h-4 w-4 text-brand-blue" />
                </div>
                <div className="min-w-0">
                  {/* JD ID badge before the title — the same badge the job list rows use. */}
                  {/* Wraps below sm (the pills drop under the name) and the name
                      wraps too — on one line a phone showed "Senior Full…". */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-2 mb-2 sm:mb-1 min-w-0">
                    {resultsJobCode && (
                      <JobIdBadge className="inline-flex h-7 items-center flex-shrink-0">{resultsJobCode}</JobIdBadge>
                    )}
                    <h1 className="tf-page-title min-w-0 [overflow-wrap:anywhere] sm:truncate">{resultsJobTitle}</h1>
                    {/* Disabled / Archived — same badge as the job list row. */}
                    {!canRunAgainHere && (() => {
                      const label = resultsJobStatus === 'archived' ? 'Archived' : 'Disabled';
                      const tone = getStatusConfig(label);
                      return (
                        <span className={`inline-flex h-6 items-center gap-1.5 px-2 rounded-full text-xs font-medium border ${tone.bg} ${tone.text} ${tone.border} flex-shrink-0`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
                          {label}
                        </span>
                      );
                    })()}
                    {/* JD version — a dropdown once the job has more than one
                        version to pick from, else the same pill as the
                        table's Job Version column. */}
                    {versionDropdownOptions.length > 1 ? (
                      /* A menu rather than a native <select>: the badge stays
                         a compact "v2", while each item carries its match
                         date/time and JD status pill, which an <option> can't. */
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Job version"
                            title="Switch to another version's match results"
                            className="inline-flex items-center gap-0.5 flex-shrink-0 pl-2 pr-1 py-0.5 rounded-md font-semibold text-xs text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 hover:bg-brand-blue/15 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 transition-colors"
                          >
                            v{resultsVersionNumber ?? versionDropdownOptions.find(o => o.jdId === selectedJob)?.number}
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-72 !rounded-lg !bg-white dark:!bg-slate-900 !py-1 !px-0 !shadow-xl">
                          {versionDropdownOptions.map(option => {
                            const isCurrent = option.jdId === selectedJob;
                            const tone = option.statusLabel ? getStatusConfig(option.statusLabel) : undefined;
                            return (
                              <DropdownMenuItem
                                key={option.jdId}
                                disabled={!option.matched}
                                onSelect={() => handleResultsVersionChange(option.jdId)}
                                className={`!rounded-none !px-3 !py-2 flex items-center gap-3 ${isCurrent ? 'bg-brand-blue/[0.06] dark:bg-brand-blue/[0.12]' : ''}`}
                              >
                                <span className={`w-9 text-center px-1.5 py-0.5 rounded-md font-semibold text-xs flex-shrink-0 ${isCurrent ? 'bg-brand-blue text-white' : 'text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300'}`}>
                                  v{option.number}
                                </span>
                                <span className="flex-1 min-w-0 text-xs leading-tight">
                                  {option.matchedAt ? (
                                    <>
                                      <span className="block text-gray-900 dark:text-slate-100">{formatISTDate(option.matchedAt.toISOString())}</span>
                                      <span className="block text-gray-500 dark:text-slate-400">{formatISTTime(option.matchedAt.toISOString())}</span>
                                    </>
                                  ) : (
                                    <span className="text-gray-500 dark:text-slate-500">{option.matched ? 'Matched just now' : 'Not matched'}</span>
                                  )}
                                </span>
                                {option.statusLabel && tone && (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-medium border whitespace-nowrap flex-shrink-0 ${tone.bg} ${tone.text} ${tone.border}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
                                    {option.statusLabel}
                                  </span>
                                )}
                              </DropdownMenuItem>
                            );
                          })}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : resultsVersionNumber ? (
                      <span className="px-2 py-0.5 rounded-md font-semibold text-xs text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35 flex-shrink-0">
                        v{resultsVersionNumber}
                      </span>
                    ) : null}
                    {/* "View Job Detail" — the JD these candidates were matched
                        against, read-only, beside the version it names. Same
                        neutral pill and popup as Resume Scoring's header. */}
                    {selectedJob && (
                      <button
                        type="button"
                        onClick={() => setShowResultsJobDetail(true)}
                        title="View this job description"
                        className="inline-flex h-6 items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors flex-shrink-0 bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-brand-blue/40 hover:text-brand-blue"
                      >
                        <Eye className="w-3 h-3" />
                        View Job Detail
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 tf-meta">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      {/* The session's own count until its candidates arrive, so it
                          doesn't read "0 matches" and then jump. */}
                      {awaitingSessionCandidates ? sessionForSelectedJob.totalMatches : matchedCandidates.filter(c => !c.resumeDeleted).length} matches
                    </span>
                    {/* Who ran this match — the session's `run_by_name`, the
                        same value the Matched Jobs row and Match History show.
                        "System" only when the run has no resolvable user. */}
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <User className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">
                        Matched by {selectedHistoryItem?.matchedByName || historyItemForSelectedJob?.matchedByName || 'System'}
                      </span>
                    </span>
                    <span className="tf-badge bg-success-subtle text-success ring-1 ring-success-line">
                      <CheckCircle2 className="w-3 h-3" />
                      Complete
                    </span>
                    <span className="tf-badge hidden sm:inline-flex bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/25">
                      <Sparkles className="w-3 h-3" />
                      AI Talent Match • 0 units consumed
                    </span>
                  </div>
                  {!canRunAgainHere && (
                    <div role="status" className="mt-2 flex items-start gap-2 rounded-lg bg-warning-subtle px-3 py-2 text-xs text-warning-strong ring-1 ring-warning-line">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        This job is <strong>{resultsJobStatus}</strong>. Its matches can still be viewed and exported,
                        but running the match again, scoring and sending assessments or AI interviews are turned off.
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-row items-center gap-2">
                {/* Run Again — re-runs the match for this same JD version.
                    Not offered on a disabled or archived version. */}
                {selectedJob && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (!canRunAiMatch) {
                        return;
                      }
                      if (!canRunAgainHere) return;
                      handleRunAIMatch(selectedJob);
                    }}
                    aria-disabled={!canRunAiMatch || !canRunAgainHere}
                    title={!canRunAiMatch
                      ? 'You do not have permission to run AI Talent Match'
                      : !canRunAgainHere
                        ? `This version is ${resultsJobStatus} — switch to the latest version to run again`
                        : 'Run the match again for this job'}
                    className={`min-w-0 flex-1 whitespace-nowrap sm:flex-none ${!canRunAiMatch || !canRunAgainHere ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Run Again</span>
                  </Button>
                )}
                <button
                  onClick={() => {
                    setViewMode('new');
                    setSelectedJob('');
                    setSelectedCandidates([]);
                    setMatchedCandidates([]);
                    setSelectedHistoryItem(null);
                    setShowMatchingPanel(false);
                    setMatchError(null);
                    router.push('/recruitment/ai-talent-match?view=new', { scroll: false });
                  }}
                  className="tf-btn tf-btn-primary min-w-0 flex-1 whitespace-nowrap sm:flex-none h-10 px-4 bg-brand-blue hover:bg-brand-blue-2 shadow-md shadow-brand-blue/25 ring-1 ring-white/10 flex text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>New AI Match</span>
                </button>
              </div>
            </div>
          </div>

          {/* Search + More Filters — the canonical list toolbar, laid out as
              Resume Scoring's Scored Resumes: search, More Filters (with the
              active count and Clear), the list actions, then the count badge.
              Rating, Scored Status, Experience and Sort live in the panel. */}
          {!isLoadingResultsFromHistory && matchedCandidates.length > 0 && (
          /* Phones / tablets: the Job Openings list's toolbar card; phones get its
             line layout (globals.css, `.tf-jobs-toolbar`): search · filter icon ·
             List / Grid, the panel under it, then Select All, then Actions. */
          <div className="tf-jobs-toolbar tf-rs-toolbar tf-toolbar-card mb-4 space-y-3 max-sm:[&_.tf-tb-lead]:contents sm:max-lg:[&_[data-tb-filters]]:!grow-0 sm:max-lg:[&_[data-tb-reset]]:!grow-0">
            {/* Stats strip: counts for this job's whole result (not the
                filtered view); each chip applies its filter, a lit chip clicked
                again takes it off. Same rules as the list filter below. */}
            {(() => {
              const live = matchedCandidates.filter(c => !c.resumeDeleted);
              const bandCount = (band: string) => live.filter(c => matchBandForRating(toMatchRating(c.matchScore)) === band).length;
              const chips: { key: string; label: string; count: number; active: boolean; dot: string; onClick: () => void }[] = [
                { key: 'exact', label: 'Rating 10', count: bandCount('exact'), active: filterRatingBand === 'exact', dot: 'bg-success', onClick: () => setFilterRatingBand(filterRatingBand === 'exact' ? 'all' : 'exact') },
                { key: 'partial', label: 'Rating 9 – 7', count: bandCount('partial'), active: filterRatingBand === 'partial', dot: 'bg-brand-orange-deep', onClick: () => setFilterRatingBand(filterRatingBand === 'partial' ? 'all' : 'partial') },
                { key: 'no_match', label: 'Below 7', count: bandCount('no_match'), active: filterRatingBand === 'no_match', dot: 'bg-destructive', onClick: () => setFilterRatingBand(filterRatingBand === 'no_match' ? 'all' : 'no_match') },
              ];
              return (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Match result quick filters">
                  {chips.map(c => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={c.onClick}
                      aria-pressed={c.active}
                      title={c.active ? 'Click to remove this filter' : `Show only: ${c.label}`}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs ring-1 transition-colors motion-reduce:transition-none ${
                        c.active
                          ? 'bg-brand-blue text-white ring-brand-blue shadow-sm shadow-brand-blue/20'
                          : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 ring-gray-200 dark:ring-slate-700 hover:text-brand-blue hover:ring-brand-blue/40 hover:bg-brand-blue/5'
                      }`}
                    >
                      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${c.active ? 'bg-white' : c.dot}`} />
                      <span>{c.label}</span>
                      <span className="font-semibold tabular-nums">{c.count}</span>
                    </button>
                  ))}
                </div>
              );
            })()}
            <ListToolbar
              beforeSearch={filteredCandidates.length > 0 ? (
                <div className="tf-jobs-select max-sm:min-w-full">
                  <SelectAllMenu
                    selectedCount={visibleSelectedCount}
                    pageCount={paginatedCandidates.length}
                    totalCount={filteredCandidates.length}
                    noun="candidates"
                    allSelected={visibleSelectedCount === filteredCandidates.length}
                    pageSelected={paginatedCandidates.every(c => selectedCandidates.includes(c.id))}
                    onSelectPage={() => setSelectedCandidates(prev => Array.from(new Set([...prev, ...paginatedCandidates.map(c => c.id)])))}
                    onDeselectPage={() => setSelectedCandidates(prev => prev.filter(id => !paginatedCandidates.some(c => c.id === id)))}
                    onSelectAll={() => setSelectedCandidates(prev => Array.from(new Set([...prev, ...filteredCandidates.map(c => c.id)])))}
                    onClear={() => setSelectedCandidates([])}
                  />
                </div>
              ) : undefined}
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search by name, email, phone, location or skills..."
              // More Filters opens a popup (a bottom sheet on phones) that
              // edits a draft: Apply commits it, closing without Apply drops it.
              onFiltersOpenChange={(open) => {
                setResultsFilterDraft(open ? resultsFilterValues : null);
                setShowResultsFilters(open);
              }}
              // Active filter tags: a popup on hovering More Filters (laptop / desktop).
              filterChips={resultsFilterChips}
              filtersOpen={showResultsFilters}
              activeFilterCount={resultsActiveFilterCount}
              filtersApplied={resultsActiveFilterCount > 0}
              onClearFilters={() => {
                setFilterRatingBand('all');
                setFilterScored('all');
                setFilterExperienceMin('');
                setFilterExperienceMax('');
                setFilterCandidateId('');
                setFilterUploadedBy('all');
                setFilterResumeVersion('all');
                setFilterUploadDateFrom('');
                setFilterUploadDateTo('');
              }}
              className="mb-0"
              filtersPopover={
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                    <div>
                      <label className={RESULTS_FILTER_LABEL_CLASS}>Matched Rating</label>
                      <FilterSelect
                        value={resultsFilterDraft.filterRatingBand}
                        onChange={(v) => updateResultsFilterDraft({ filterRatingBand: v as 'all' | 'exact' | 'partial' | 'no_match' })}
                        ariaLabel="Matched Rating"
                        options={[
                          { value: 'all', label: 'All Matches' },
                          { value: 'exact', label: 'Rating 10' },
                          { value: 'partial', label: 'Rating 9 – 7' },
                          { value: 'no_match', label: 'Below 7' },
                        ]}
                        className={RESULTS_FILTER_SELECT_CLASS}
                      />
                    </div>
                    {/* Experience — two inputs sharing one field, like Resume
                        Scoring's Score Range. */}
                    <div>
                      <label className={RESULTS_FILTER_LABEL_CLASS}>Experience (years)</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={0}
                          value={resultsFilterDraft.filterExperienceMin}
                          onChange={(e) => updateResultsFilterDraft({ filterExperienceMin: e.target.value === '' ? '' : Number(e.target.value) })}
                          placeholder="Min"
                          aria-label="Minimum experience (years)"
                          className={RESULTS_FILTER_CONTROL_CLASS}
                        />
                        <input
                          type="number"
                          min={0}
                          value={resultsFilterDraft.filterExperienceMax}
                          onChange={(e) => updateResultsFilterDraft({ filterExperienceMax: e.target.value === '' ? '' : Number(e.target.value) })}
                          placeholder="Max"
                          aria-label="Maximum experience (years)"
                          className={RESULTS_FILTER_CONTROL_CLASS}
                        />
                      </div>
                      {experienceRangeError(resultsFilterDraft.filterExperienceMin, resultsFilterDraft.filterExperienceMax) && (
                        <p role="alert" className="mt-1 text-xs text-destructive">{experienceRangeError(resultsFilterDraft.filterExperienceMin, resultsFilterDraft.filterExperienceMax)}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="results-filter-cid" className={RESULTS_FILTER_LABEL_CLASS}>Candidate ID</label>
                      <input
                        id="results-filter-cid"
                        type="text"
                        value={resultsFilterDraft.filterCandidateId}
                        onChange={(e) => updateResultsFilterDraft({ filterCandidateId: e.target.value })}
                        placeholder="Full or partial ID"
                        className={RESULTS_FILTER_CONTROL_CLASS}
                      />
                    </div>
                    <div>
                      <label className={RESULTS_FILTER_LABEL_CLASS}>Uploaded By</label>
                      <SearchableSelect
                        className="w-full"
                        value={resultsFilterDraft.filterUploadedBy === 'all' ? '' : resultsFilterDraft.filterUploadedBy}
                        onChange={(val) => updateResultsFilterDraft({ filterUploadedBy: val || 'all' })}
                        options={resultsUploadedByOptions}
                        allLabel="All Uploaders"
                        placeholder="All Uploaders"
                        searchPlaceholder="Search uploader..."
                        ariaLabel="Uploaded By"
                      />
                    </div>
                    <div>
                      <label className={RESULTS_FILTER_LABEL_CLASS}>Resume Version</label>
                      <SearchableSelect
                        className="w-full"
                        value={resultsFilterDraft.filterResumeVersion === 'all' ? '' : resultsFilterDraft.filterResumeVersion}
                        onChange={(val) => updateResultsFilterDraft({ filterResumeVersion: val || 'all' })}
                        options={resultsResumeVersionOptions}
                        allLabel="All Versions"
                        placeholder="All Versions"
                        searchPlaceholder="Search version..."
                        ariaLabel="Resume Version"
                      />
                    </div>
                    <FilterRangeRow>
                      <div className="min-w-0">
                        <label htmlFor="results-filter-upload-from" className={RESULTS_FILTER_LABEL_CLASS}>Upload Date From</label>
                        <DateField
                          id="results-filter-upload-from"
                          aria-label="Upload date from"
                          value={resultsFilterDraft.filterUploadDateFrom}
                          max={resultsFilterDraft.filterUploadDateTo || undefined}
                          onChange={(v) => updateResultsFilterDraft({ filterUploadDateFrom: v })}
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="results-filter-upload-to" className={RESULTS_FILTER_LABEL_CLASS}>Upload Date To</label>
                        <DateField
                          id="results-filter-upload-to"
                          aria-label="Upload date to"
                          value={resultsFilterDraft.filterUploadDateTo}
                          min={resultsFilterDraft.filterUploadDateFrom || undefined}
                          onChange={(v) => updateResultsFilterDraft({ filterUploadDateTo: v })}
                        />
                      </div>
                    </FilterRangeRow>
                    {/* Sort isn't a filter, so it never counts toward the
                        badge or gets reset by Clear. */}
                    <div>
                      <label className={RESULTS_FILTER_LABEL_CLASS}>Sort By</label>
                      <FilterSelect
                        value={resultsFilterDraft.sortBy}
                        onChange={(v) => updateResultsFilterDraft({ sortBy: v as 'rank' | 'name' | 'score' | 'experience' })}
                        ariaLabel="Sort By"
                        options={[
                          { value: 'rank', label: 'Rating (High to Low)' },
                          { value: 'name', label: 'Name (A to Z)' },
                          { value: 'score', label: 'Score' },
                          { value: 'experience', label: 'Experience' },
                        ]}
                        className={RESULTS_FILTER_SELECT_CLASS}
                      />
                    </div>
                  </div>
                  {/* Active filter tags as the popup's last line — phones / tablets only. */}
                  <FilterChipsPanelLine chips={resultsFilterChips} />
                </>
              }
              filtersPopoverFooter={
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                  {/* Sort isn't a filter, so Clear all leaves it, as Reset does. */}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={resultsFilterDraft.filterRatingBand === 'all' && resultsFilterDraft.filterScored === 'all' && resultsFilterDraft.filterExperienceMin === '' && resultsFilterDraft.filterExperienceMax === '' &&
                      resultsFilterDraft.filterCandidateId.trim() === '' && resultsFilterDraft.filterUploadedBy === 'all' && resultsFilterDraft.filterResumeVersion === 'all' &&
                      resultsFilterDraft.filterUploadDateFrom === '' && resultsFilterDraft.filterUploadDateTo === ''}
                    onClick={() => updateResultsFilterDraft({
                      filterRatingBand: 'all', filterScored: 'all', filterExperienceMin: '', filterExperienceMax: '',
                      filterCandidateId: '', filterUploadedBy: 'all', filterResumeVersion: 'all', filterUploadDateFrom: '', filterUploadDateTo: '',
                    })}
                  >
                    Clear all
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!!experienceRangeError(resultsFilterDraft.filterExperienceMin, resultsFilterDraft.filterExperienceMax)}
                    onClick={() => {
                      setFilterRatingBand(resultsFilterDraft.filterRatingBand);
                      setFilterScored(resultsFilterDraft.filterScored);
                      setFilterExperienceMin(resultsFilterDraft.filterExperienceMin);
                      setFilterExperienceMax(resultsFilterDraft.filterExperienceMax);
                      setFilterCandidateId(resultsFilterDraft.filterCandidateId);
                      setFilterUploadedBy(resultsFilterDraft.filterUploadedBy);
                      setFilterResumeVersion(resultsFilterDraft.filterResumeVersion);
                      setFilterUploadDateFrom(resultsFilterDraft.filterUploadDateFrom);
                      setFilterUploadDateTo(resultsFilterDraft.filterUploadDateTo);
                      setSortBy(resultsFilterDraft.sortBy);
                      setResultsFilterDraft(null);
                      setShowResultsFilters(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              }
            >
              <ListViewToggle value={resultsDisplayMode} onChange={setDisplayModeEverywhere} className="tf-jobs-viewtoggle h-9 [&>button]:p-[7px]" />
            </ListToolbar>
            {/* One Actions dropdown (matching Resume Scoring's bulk bar):
                Score, Export and Invite live inside it — shown only once
                candidates are ticked — instead of three separate buttons.
                On a row of its own under the toolbar, with Clear, as on View by Job. */}
            {selectedCandidates.length > 0 && (() => {
              const resultsSessionId = selectedHistoryItem?.id ?? historyItemForSelectedJob?.id ?? '';
              const rows = visibleSelectedCandidates
                .map(c => toInviteRow(resultsSessionId, selectedJob, c));
              const noneVisible = visibleSelectedCount === 0
                ? 'The selected candidates are hidden by the current search or filters'
                : null;
              const target = [inviteTargetJobOf(selectedJob, resultsJobTitle)];
              // Archived/Disabled → every Create/Send item below goes
              // disabled with that as the reason, whatever the permission
              // or the job's existing Assessment/AI Interview setup.
              const jobLockOnly = resolveSelectionJobLock(target);
              // Archived resumes are left out of scoring and both invites;
              // those lock only when every selected resume is archived.
              const activeRows = rows.filter(r => !r.isArchived);
              const archivedCount = rows.length - activeRows.length;
              const jobLock = noneVisible ?? jobLockOnly ?? (archivedCount > 0 && activeRows.length === 0 ? ARCHIVED_ACTION_MESSAGE : null);
              const unitsShort = availableUnits !== null && activeSelectedCount > availableUnits;
              return (
                <StickyBulkBar className="mt-3 max-sm:mt-0 basis-full order-last flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200 motion-reduce:animate-none">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                        aria-label={`Actions for ${visibleSelectedCount} selected`}
                      >
                        <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                          <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                          <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                        </span>
                        Actions ({visibleSelectedCount})
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-60 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                      {/* Light grey header strip: how many the actions run on. */}
                      <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                        {visibleSelectedCount} selected
                        {hiddenSelectedCount > 0 && (
                          <span className="block normal-case font-normal tracking-normal text-gray-500">
                            {hiddenSelectedCount} more hidden by filters — not included
                          </span>
                        )}
                        <ArchivedResumesNote count={archivedCount} />
                      </div>
                      {/* Score — the shared Score Resume dialog for the ticked candidates. */}
                      <DropdownMenuItem
                        className={`${actionsMenuItemClass} ${(!canRunScoring || unitsShort || jobLock) ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                        aria-disabled={!canRunScoring || undefined}
                        // A Disabled / Archived JD can't be scored against — same as Resume Scoring.
                        disabled={canRunScoring && (unitsShort || !!jobLock)}
                        title={!canRunScoring ? 'You do not have permission to score resumes' : jobLock ? jobLock : unitsShort ? 'Not enough Resume Scoring units for this selection — select fewer or add units.' : undefined}
                        onSelect={(e) => {
                          if (!canRunScoring || jobLock) { e.preventDefault(); return; }
                          void handleSubmitToScoring(visibleSelectedCandidates.filter(c => !c.isArchived).map(c => c.id), undefined, () => setSelectedCandidates([]));
                        }}
                      >
                        <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                        <span className={MENU_ITEM_SCALE_CLASS}>Score Resumes</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={`${actionsMenuItemClass} ${!canExport ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                        aria-disabled={!canExport || undefined}
                        title={!canExport ? 'You do not have permission to export' : undefined}
                        onSelect={(e) => {
                          if (!canExport) { e.preventDefault(); return; }
                          if (candidatesToExport.length === 0) { toast.error('No candidates to export'); return; }
                          setShowCandidateExportModal(true);
                        }}
                      >
                        <FileDown className="w-4 h-4 text-menu-icon-download" />
                        <span className={MENU_ITEM_SCALE_CLASS}>Export</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="my-1 bg-gray-100" />
                      {/* Create / Send — the one popup for both (it offers
                          Create when the job has none yet, else Send). */}
                      {(() => {
                        const asmtDisabled = !canInviteAssessmentFromMatch || !!jobLock;
                        const intvDisabled = !canInviteAIInterviewFromMatch || !!jobLock;
                        return (
                          <>
                            <DropdownMenuItem
                              className={`${actionsMenuItemClass} ${asmtDisabled ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                              aria-disabled={asmtDisabled || undefined}
                              title={!canInviteAssessmentFromMatch ? ASSESSMENT_INVITE_DENIED : jobLock || undefined}
                              onSelect={(e) => {
                                if (asmtDisabled) { e.preventDefault(); return; }
                                openInviteForRows('assessment', selectedJob, activeRows, () => setSelectedCandidates([]));
                              }}
                            >
                              <ClipboardList className="w-4 h-4 text-menu-icon-view" />
                              <span className={MENU_ITEM_SCALE_CLASS}>Create / Send Assessment</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className={`${actionsMenuItemClass} ${intvDisabled ? '!text-gray-400 opacity-60 cursor-not-allowed' : ''}`}
                              aria-disabled={intvDisabled || undefined}
                              title={!canInviteAIInterviewFromMatch ? AI_INTERVIEW_INVITE_DENIED : jobLock || undefined}
                              onSelect={(e) => {
                                if (intvDisabled) { e.preventDefault(); return; }
                                openInviteForRows('interview', selectedJob, activeRows, () => setSelectedCandidates([]));
                              }}
                            >
                              <Video className="w-4 h-4 text-menu-icon-ai" />
                              <span className={MENU_ITEM_SCALE_CLASS}>Create / Send AI Interview</span>
                            </DropdownMenuItem>
                          </>
                        );
                      })()}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <button
                    type="button"
                    onClick={() => setSelectedCandidates([])}
                    title="Clear the selection"
                    className={TOOLBAR_BUTTON_CLASS}
                  >
                    <X className="w-4 h-4" />
                    Clear
                  </button>
                </StickyBulkBar>
              );
            })()}
            {/* Active filter tags kept in view under the toolbar (the hover
                popup on More Filters only shows them on demand). */}
            <FilterChips
              chips={resultsFilterChips}
              onClearAll={() => {
                setFilterRatingBand('all');
                setFilterScored('all');
                setFilterExperienceMin('');
                setFilterExperienceMax('');
                setFilterCandidateId('');
                setFilterUploadedBy('all');
                setFilterResumeVersion('all');
                setFilterUploadDateFrom('');
                setFilterUploadDateTo('');
              }}
            />

            {availableUnits !== null && activeSelectedCount > availableUnits && (
              <UnitsNotice kind="short" module="Resume Scoring" available={availableUnits} need={activeSelectedCount} className="basis-full order-last" />
            )}
          </div>
          )}

          <div>
          {isLoadingResultsFromHistory ? (
            /* Selected-job candidates: select, Matched Rating, Candidate Name,
               Email, Phone, Location, Job Title, Job Version, Skills,
               Experience, Uploaded By, Uploaded Date, Resume Version,
               Attachments, Scored Status, Actions. */
            <MatchTableSkeleton
              cols={['w-6', 'w-20', 'w-28', 'w-28', 'w-20', 'w-20', 'w-24', 'w-16', 'w-24', 'w-16', 'w-24', 'w-20', 'w-20', 'w-16', 'w-20', 'w-16']}
            />
          ) : matchedCandidates.length === 0 ? (
            <div className="border-2 border-dashed border-brand-blue/20 rounded-xl p-8 sm:p-10 text-center bg-white dark:bg-slate-900">
              <Image
                src="/ai-talent-match-empty-state.webp"
                alt="No matched candidates illustration"
                width={144}
                height={144}
                className="mb-4 h-32 w-32 object-contain mx-auto sm:h-36 sm:w-36"
              />
              <h3 className="tf-section-title sm:text-lg mb-2">No AI Match Results Yet</h3>
              <p className="tf-body-secondary max-w-md mx-auto mb-4">
                AI Talent Match has not been run for this job yet. Run AI matching to find candidates that match this job description.
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  if (!canRunAiMatch || !canRunAgainHere) {
                    return;
                  }
                  handleRunAIMatch(selectedJob);
                }}
                aria-disabled={!canRunAiMatch || !canRunAgainHere}
                className={`${(!canRunAiMatch || !canRunAgainHere ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                title={!canRunAiMatch
                  ? 'You do not have permission to run AI Talent Match'
                  : !canRunAgainHere
                    ? `This job is ${resultsJobStatus} — ${resultsJobStatus === 'archived' ? 'unarchive' : 'enable'} it to run AI Talent Match`
                    : ''}
              >
                <Sparkles className="w-4 h-4" />
                Run AI Match
              </Button>
            </div>
          ) : (
          /* Below lg the panel chrome is dropped so the cards sit straight on the page,
             as on the JD details AI Talent Match tab (no card inside a card). */
          <>
          <div className="tf-card overflow-hidden max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none max-lg:ring-0 max-lg:dark:bg-transparent">
            {/* Bounded viewport so only the rows scroll — pagination below stays put. */}
            <div className={`${resultsDisplayMode === 'grid' ? 'hidden' : 'hidden lg:block'} max-h-[calc(100dvh-20rem)] overflow-auto tf-table-shell`}>
            <table className="w-full" style={{ minWidth: 260 + visibleResultColumnCount * 110 }}>
              <thead className="sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                <tr>
                  <th className="tf-th-cell w-12 tf-sticky-col-left tf-th">
                    <input
                      type="checkbox"
                      checked={filteredCandidates.length > 0 && filteredCandidates.every(c => selectedCandidates.includes(c.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCandidates(filteredCandidates.map(c => c.id));
                        } else {
                          setSelectedCandidates([]);
                        }
                      }}
                      className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                    />
                  </th>
                  <th className="tf-th-cell text-center tf-th">
                    Matched Rating
                  </th>
                  <th className="tf-th-cell text-left tf-th">
                    Candidate Name
                  </th>
                  {isResultColumnVisible('cid') && (
                  <th className="tf-th-cell text-left tf-th">
                    Candidate ID
                  </th>
                  )}
                  {isResultColumnVisible('location') && (
                  <th className="tf-th-cell text-left tf-th">
                    Location
                  </th>
                  )}
                  {isResultColumnVisible('jobTitle') && (
                  <th className="tf-th-cell text-left tf-th">
                    Job Title
                  </th>
                  )}
                  {isResultColumnVisible('jobVersion') && (
                  <th className="tf-th-cell text-center tf-th">
                    Job Version
                  </th>
                  )}
                  {isResultColumnVisible('skills') && (
                  <th className="tf-th-cell text-left tf-th">
                    Skills
                  </th>
                  )}
                  {isResultColumnVisible('experience') && (
                  <th className="tf-th-cell text-left tf-th">
                    Experience
                  </th>
                  )}
                  {isResultColumnVisible('uploadedBy') && (
                  <th className="tf-th-cell text-left tf-th">
                    Uploaded By
                  </th>
                  )}
                  {isResultColumnVisible('uploadDate') && (
                  <th className="tf-th-cell text-left tf-th">
                    Uploaded Date
                  </th>
                  )}
                  {isResultColumnVisible('resumeVersion') && (
                  <th className="tf-th-cell text-center tf-th">
                    Resume Version
                  </th>
                  )}
                  {isResultColumnVisible('attachments') && (
                  <th className="tf-th-cell text-left tf-th">
                    Attachments
                  </th>
                  )}
                  {isResultColumnVisible('scoredStatus') && (
                  <th className="tf-th-cell text-left tf-th">
                    Scored Status
                  </th>
                  )}
                  <th className="tf-th-cell text-right tf-th tf-sticky-col">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-900 divide-y divide-gray-200 dark:divide-slate-700">
                {paginatedCandidates.map((candidate, index) => (
                  <tr key={candidate.id} {...clickableRowProps}
                    data-row-selected={selectedCandidates.includes(candidate.id)}
                    className={`hover:bg-brand-blue/[0.03] transition-colors cursor-pointer ${
                      selectedCandidates.includes(candidate.id) ? 'bg-brand-blue/5' : ''
                    }`}
                    onClick={() => {
                      if (candidate.resumeId) {
                        try {
                          sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidatesMemo.map((c: any) => c.resumeId).filter(Boolean)));
                          sessionStorage.setItem('resumeNavSource', 'ai-talent-match');
                          sessionStorage.setItem('resumeNavAIMatchJobId', selectedJob);
                          // The breadcrumb names the job this match belongs to.
                          sessionStorage.setItem(
                            'resumeNavAIMatchJobTitle',
                            selectedJobData?.title || historyItemForSelectedJob?.jobTitle || ''
                          );
                        } catch { /* ignore */ }
                        router.push(`/recruitment/resume-view/${candidate.resumeId}`);
                      }
                    }}
                  >
                    <td className="tf-td tf-sticky-col-left" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedCandidates.includes(candidate.id)}
                        onChange={() => handleSelectCandidate(candidate.id)}
                        className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                      />
                    </td>
                    <td className="tf-td text-center">
                      <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${rankBadgeClass(candidate.rank || 0)}`}>
                        {candidate.rank || '-'}
                      </span>
                    </td>
                    <td className="tf-td">
                      <div className="flex items-center gap-3">
                        <NameAvatar name={candidate.name} fallback={candidate.email} size="lg" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="tf-row-name">{candidate.name || 'Unknown'}</div>
                            {candidate.isArchived && <ResumeArchivedBadge />}
                          </div>
                          {(() => {
                            const email = isResultColumnVisible('email') ? candidate.email : '';
                            const numbers = isResultColumnVisible('phone') ? splitPhoneNumbers(candidate.phone, 2) : [];
                            if (!email && numbers.length === 0) return null;
                            return (
                              <div className="mt-0.5 flex items-center gap-1.5 tf-meta">
                                {email && <span className="max-w-[240px] truncate" title={email}>{email}</span>}
                                {email && numbers.length > 0 && <span aria-hidden="true">·</span>}
                                {numbers.length > 0 && (
                                  <span className="shrink-0 whitespace-nowrap tabular-nums" title={numbers.join(', ')}>
                                    {numbers[0]}
                                    {numbers.length > 1 && <span className="text-gray-500"> +{numbers.length - 1}</span>}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </td>
                    {isResultColumnVisible('cid') && (
                    <td className="tf-td tf-body whitespace-nowrap">
                      {candidate.candidateCid ? candidate.candidateCid : <span className="text-gray-500 dark:text-slate-500">-</span>}
                    </td>
                    )}
                    {isResultColumnVisible('location') && (
                    <td className="tf-td tf-body">
                      {candidate.location ? candidate.location : <span className="text-gray-500 dark:text-slate-500">-</span>}
                    </td>
                    )}
                    {isResultColumnVisible('jobTitle') && (
                    <td className="tf-td tf-body">
                      <span className="block max-w-[220px] truncate">
                        {resultsJobTitle || '-'}
                      </span>
                    </td>
                    )}
                    {isResultColumnVisible('jobVersion') && (
                    <td className="tf-td text-center">
                      {resultsVersionNumber ? (
                        <span className="px-2 py-0.5 rounded-md font-semibold text-xs text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/35">
                          v{resultsVersionNumber}
                        </span>
                      ) : (
                        <span className="text-gray-500 dark:text-slate-500">-</span>
                      )}
                    </td>
                    )}
                    {isResultColumnVisible('skills') && (
                    <td className="tf-td min-w-[300px] max-w-[340px]">
                      {/* The first three as chips (each capped, so the row
                          stays one line), the rest in "+N more"; hover shows a
                          chip's full name or the hidden skills. */}
                      <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                        <SkillsList
                          skills={candidate.skills}
                          max={3}
                          hoverTitle
                          chipClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-brand-blue/10 text-brand-blue border border-brand-blue/20 min-w-0 shrink truncate max-w-[96px]"
                          moreClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs text-brand-blue font-medium hover:bg-brand-blue/10 transition-colors cursor-pointer shrink-0"
                        />
                      </div>
                    </td>
                    )}
                    {isResultColumnVisible('experience') && (
                    <td className="tf-td tf-body">{candidate.experience}</td>
                    )}
                    {isResultColumnVisible('uploadedBy') && (
                    <td className="tf-td tf-body">
                      {formatUploadedBy(candidate.uploadedByName, candidate.uploadedBy)}
                    </td>
                    )}
                    {isResultColumnVisible('uploadDate') && (
                    <td className="tf-td tf-body">
                      {candidate.uploadDate ? formatISTDate(candidate.uploadDate) : <span className="text-gray-500 dark:text-slate-500">-</span>}
                    </td>
                    )}
                    {isResultColumnVisible('resumeVersion') && (
                    <td className="tf-td text-center" onClick={(e) => e.stopPropagation()}>
                      {/* The resume version with View Resume joined as an eye. */}
                      <VersionEyeBadge
                        label={`v${candidate.resumeVersion || 1}`}
                        onView={candidate.resumeId ? () => setPreviewResume({ id: candidate.resumeId, name: candidate.name || 'Resume' }) : undefined}
                      />
                    </td>
                    )}
                    {isResultColumnVisible('attachments') && (
                    <td className="tf-td">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAttachmentsClick(candidate);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-2 bg-gray-50 dark:bg-slate-800/50 text-gray-900 dark:text-slate-50 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors border border-gray-200 dark:border-slate-700 text-xs font-medium"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        {candidate.attachmentCount || 1}
                      </button>
                    </td>
                    )}
                    {isResultColumnVisible('scoredStatus') && (
                    <td className="tf-td">
                      {scoredResumeIds.has(candidate.resumeId) ? (
                        <span className="tf-badge bg-success-subtle text-success ring-1 ring-success-line">
                          <CheckCircle className="w-3 h-3" />
                          Scored
                        </span>
                      ) : (
                        <span className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-500 ring-1 ring-gray-200 dark:ring-slate-700">
                          <XCircle className="w-3 h-3" />
                          Not Scored
                        </span>
                      )}
                    </td>
                    )}
                    <td className="tf-td text-right tf-sticky-col" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu mobileSheet>
                        <DropdownMenuTrigger asChild>
                          <IconButton bare label="Actions"
                            type="button"
                            className="tf-kebab-btn"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl">
                          <DropdownMenuItem
                            className={`${actionsMenuItemClass} ${candidate.isTenantUserEmail ? 'opacity-50 cursor-not-allowed' : ''}`}
                            disabled={candidate.isTenantUserEmail}
                            title={candidate.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : undefined}
                            onSelect={() => setPreviewResume({ id: candidate.resumeId, name: candidate.name || 'Resume' })}
                          >
                            <Eye className="w-4 h-4 text-menu-icon-view" />
                            <span className={MENU_ITEM_SCALE_CLASS}>Preview Resume</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className={`${actionsMenuItemClass} ${!canRunScoring || candidate.isTenantUserEmail || candidate.isArchived || jobLockFor(selectedJob) ? 'opacity-50 cursor-not-allowed' : ''}`}
                            // A Disabled / Archived JD, an archived resume, or an existing team member's resume, can't be scored against.
                            disabled={!candidate.resumeId || candidate.isTenantUserEmail || candidate.isArchived || (canRunScoring && !!jobLockFor(selectedJob))}
                            aria-disabled={!canRunScoring || undefined}
                            title={candidate.isTenantUserEmail ? TEAM_MEMBER_ACTION_MESSAGE : candidate.isArchived ? ARCHIVED_ACTION_MESSAGE : !canRunScoring ? 'You do not have permission to score resumes' : jobLockFor(selectedJob) ?? undefined}
                            onSelect={(e) => {
                              if (!canRunScoring || candidate.isTenantUserEmail || candidate.isArchived || jobLockFor(selectedJob)) {
                                e.preventDefault();
                                return;
                              }
                              if (!candidate.resumeId) return;
                              setSelectedCandidates([candidate.id]);
                              handleSubmitToScoring([candidate.id]);
                            }}
                          >
                            <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                            <span className={MENU_ITEM_SCALE_CLASS}>Score Resume</span>
                          </DropdownMenuItem>
                          {renderRowInviteItems(
                            toInviteRow(selectedHistoryItem?.id ?? historyItemForSelectedJob?.id ?? '', selectedJob, candidate),
                            'results',
                            resultsJobTitle,
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
                {/* Deleted resumes: name + email, the badge and why. No rating,
                    selection, opening or actions (the match was erased). */}
                {pageDeletedCandidates.map((c) => (
                  <tr key={`deleted-${c.id}`} title={RESUME_DELETED_ROW_MESSAGE} className="bg-gray-50/40 dark:bg-slate-800/20">
                    <td className="tf-td tf-sticky-col-left" />
                    <td className="tf-td text-center tf-body text-gray-500">—</td>
                    <td className="tf-td">
                      <p className="text-sm font-medium text-gray-700 dark:text-slate-200 truncate max-w-[16rem]" title={c.name}>{c.name}</p>
                      {c.email && <p className="tf-meta truncate max-w-[16rem]" title={c.email}>{c.email}</p>}
                      {visibleResultColumnCount <= 2 && <div className="mt-1">{deletedResultNote}</div>}
                    </td>
                    {visibleResultColumnCount > 2 && (
                      <td className="tf-td" colSpan={visibleResultColumnCount - 2}>{deletedResultNote}</td>
                    )}
                    <td className="tf-td text-right tf-sticky-col">
                      <span className="inline-flex" title={RESUME_DELETED_ROW_MESSAGE}>
                        <IconButton bare label="Actions" type="button" disabled className="tf-kebab-btn">
                          <MoreVertical className="w-4 h-4" />
                        </IconButton>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Grid view — roomy cards, one fact per line: who (name,
                email, rating), which job, contact details, skills, then the
                upload / scoring facts and the View action in a footer. */}
            {resultsDisplayMode === 'grid' && (
            <div className="tf-grid-4 p-4">
              {paginatedCandidates.map((candidate) => {
                const isSelected = selectedCandidates.includes(candidate.id);
                const isScored = !!candidate.resumeId && scoredResumeIds.has(candidate.resumeId);
                const openResume = () => {
                  if (!candidate.resumeId) return;
                  try {
                    sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidatesMemo.map((c: MatchedCandidateWithVersions) => c.resumeId).filter(Boolean)));
                    sessionStorage.setItem('resumeNavSource', 'ai-talent-match');
                    sessionStorage.setItem('resumeNavAIMatchJobId', selectedJob);
                    sessionStorage.setItem('resumeNavAIMatchJobTitle', resultsJobTitle || '');
                  } catch { /* ignore */ }
                  router.push(`/recruitment/resume-view/${candidate.resumeId}`);
                };
                return (
                  <div key={candidate.id} {...clickableProps}
                    onClick={openResume}
                    className={`group relative flex flex-col min-h-[340px] rounded-xl border p-5 shadow-sm transition-all cursor-pointer hover:shadow-md hover:-translate-y-0.5 ${
                      isSelected
                        ? 'bg-brand-blue/[0.04] border-brand-blue/40 ring-1 ring-brand-blue/20'
                        : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 hover:border-brand-blue/30'
                    } ${gridCardSelectedClass(isSelected)}`}
                  >
                    <GridCardSelect
                      selected={isSelected}
                      onToggle={() => handleSelectCandidate(candidate.id)}
                      label={candidate.name || 'candidate'}
                      selectionActive={selectedCandidates.length > 0}
                      className="top-5 left-5"
                    />
                    <div className="flex items-start gap-3 pl-7">
                      <NameAvatar name={candidate.name} fallback={candidate.email} size="lg" />
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="tf-row-title truncate" title={candidate.name || 'Unknown'}>
                          {candidate.name || 'Unknown'}
                        </p>
                        <p className="tf-meta truncate mt-0.5" title={candidate.email || ''}>
                          {candidate.email || '—'}
                        </p>
                        {candidate.isArchived && <div className="mt-1.5"><ResumeArchivedBadge /></div>}
                      </div>
                      <div className="flex flex-col items-center flex-shrink-0">
                        <span className={`inline-flex items-center justify-center w-9 h-9 rounded-full text-sm font-bold border ${rankBadgeClass(candidate.rank || 0)}`}>
                          {candidate.rank || '-'}
                        </span>
                        <span className="tf-micro-hint mt-1">Rating</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 min-w-0">
                      <span className="tf-meta truncate" title={resultsJobTitle}>
                        {resultsJobTitle || '-'}
                      </span>
                      {resultsVersionNumber && (
                        <span className="px-1.5 py-0.5 rounded-md font-semibold text-2xs text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 flex-shrink-0">
                          v{resultsVersionNumber}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-2 tf-meta">
                      <div className="flex items-center gap-2 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                        <span className="truncate">{splitPhoneNumbers(candidate.phone, 1)[0] || '—'}</span>
                      </div>
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                        <span className="truncate" title={candidate.location || ''}>{candidate.location || '—'}</span>
                      </div>
                      <div className="flex items-center gap-2 min-w-0">
                        <Briefcase className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 flex-shrink-0" />
                        <span className="truncate">{candidate.experience || '—'}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5 min-h-[1.5rem]">
                      <SkillsList
                        skills={candidate.skills}
                        max={3}
                        chipClassName="inline-flex items-center px-2.5 py-0.5 rounded-full text-2xs bg-brand-blue/10 text-brand-blue border border-brand-blue/20 max-w-[140px] truncate"
                        moreClassName="inline-flex items-center px-2 py-0.5 rounded-full text-2xs text-brand-blue font-medium hover:bg-brand-blue/10 transition-colors cursor-pointer"
                      />
                    </div>

                    {/* Footer — pinned to the bottom so every card in a row
                        lines up regardless of how much it holds above. */}
                    <div className="mt-auto pt-4">
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-slate-800">
                        {isScored ? (
                          <span className="tf-badge text-2xs bg-success-subtle text-success ring-1 ring-success-line">
                            <CheckCircle className="w-3 h-3" />
                            Scored
                          </span>
                        ) : (
                          <span className="tf-badge tf-micro-hint bg-gray-100 dark:bg-slate-800 ring-1 ring-gray-200 dark:ring-slate-700">
                            <XCircle className="w-3 h-3" />
                            Not Scored
                          </span>
                        )}
                        <span className="tf-micro-hint truncate" title={`Uploaded by ${formatUploadedBy(candidate.uploadedByName, candidate.uploadedBy)}`}>
                          {formatUploadedBy(candidate.uploadedByName, candidate.uploadedBy)}
                          {candidate.uploadDate && <> · {formatISTDate(candidate.uploadDate)}</>}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openResume(); }}
                          disabled={!candidate.resumeId}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 text-gray-800 dark:text-slate-200 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleAttachmentsClick(candidate); }}
                          title="Attachments"
                          aria-label={`Attachments (${candidate.attachmentCount || 1})`}
                          className="tf-btn tf-btn-secondary gap-1 px-2.5 py-2 text-xs border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors whitespace-normal justify-start"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {candidate.attachmentCount || 1}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {pageDeletedCandidates.map((c) => (
                <div key={`deleted-${c.id}`} title={RESUME_DELETED_ROW_MESSAGE} className="rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/40 p-4 flex flex-col gap-2">
                  <p className="font-medium text-gray-700 dark:text-slate-200 truncate" title={c.name}>{c.name}</p>
                  {c.email && <p className="tf-meta truncate" title={c.email}>{c.email}</p>}
                  <div>{deletedResultNote}</div>
                </div>
              ))}
            </div>
            )}

            {/* List view's stand-in below md, where the table is too wide. */}
            {resultsDisplayMode === 'list' && (
            <MobileRecordList>
              {paginatedCandidates.map((candidate) => (
                <MobileRecordCard
                  key={candidate.id}
                  onClick={() => {
                    if (candidate.resumeId) {
                      try {
                        sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidatesMemo.map((c: any) => c.resumeId).filter(Boolean)));
                        sessionStorage.setItem('resumeNavSource', 'ai-talent-match');
                        sessionStorage.setItem('resumeNavAIMatchJobId', selectedJob);
                        // The breadcrumb names the job this match belongs to.
                        sessionStorage.setItem(
                          'resumeNavAIMatchJobTitle',
                          selectedJobData?.title || historyItemForSelectedJob?.jobTitle || ''
                        );
                      } catch { /* ignore */ }
                      router.push(`/recruitment/resume-view/${candidate.resumeId}`);
                    }
                  }}
                  selected={selectedCandidates.includes(candidate.id)}
                  select={
                    <input
                      type="checkbox"
                      checked={selectedCandidates.includes(candidate.id)}
                      onChange={() => handleSelectCandidate(candidate.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40 flex-shrink-0"
                    />
                  }
                  title={
                    <span className="flex min-w-0 items-center gap-2">
                      <NameAvatar name={candidate.name} fallback={candidate.email} size="md" />
                      <span className="min-w-0 break-words">{candidate.name || 'Unknown'}</span>
                    </span>
                  }
                  /* Status on the top row, as on the JD details tab card. */
                  badges={<>
                    {candidate.isArchived && <ResumeArchivedBadge />}
                    {candidate.isTenantUserEmail && <TeamMemberEmailBadge />}
                    {scoredResumeIds.has(candidate.resumeId) ? (
                      <span className="tf-badge bg-success-subtle text-success">
                        <CheckCircle className="w-3 h-3" />Scored
                      </span>
                    ) : (
                      <span className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-500">
                        <XCircle className="w-3 h-3" />Not Scored
                      </span>
                    )}
                  </>}
                  meta={[
                    { icon: <Briefcase className="w-3.5 h-3.5 shrink-0" />, label: resultsJobTitle || '-' },
                    { icon: <Mail className="w-3.5 h-3.5 shrink-0" />, label: candidate.email ? <span className="break-all">{candidate.email}</span> : null },
                  ]}
                  fields={[
                    { label: 'Experience', value: candidate.experience || '—' },
                    { label: 'Location', value: candidate.location || '—' },
                    { label: 'Phone', value: splitPhoneNumbers(candidate.phone, 1)[0] || '—' },
                    {
                      label: 'Uploaded',
                      value: <>{formatUploadedBy(candidate.uploadedByName, candidate.uploadedBy)}{candidate.uploadDate && <> · {formatISTDate(candidate.uploadDate)}</>}</>,
                    },
                  ]}
                  footer={(() => {
                    const band = matchBandForRating(candidate.rank || 0);
                    return (
                      <MobileStatChip tone={band === 'exact' ? 'success' : band === 'partial' ? 'warning' : 'danger'} icon={<Star className="w-3 h-3" />}>
                        Rank {candidate.rank || '-'}
                      </MobileStatChip>
                    );
                  })()}
                  actions={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAttachmentsClick(candidate);
                      }}
                      title="Attachments"
                      aria-label={`Attachments (${candidate.attachmentCount || 1})`}
                      icon={<Paperclip className="w-3.5 h-3.5" />}
                    >
                      {candidate.attachmentCount || 1}
                    </Button>
                  }
                >
                  {candidate.skills && candidate.skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <SkillsList
                        skills={candidate.skills}
                        expandInline
                        chipClassName="max-w-full px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full border border-blue-200 [overflow-wrap:anywhere]"
                        moreClassName="px-2 py-0.5 text-xs text-blue-600 font-medium rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer whitespace-nowrap"
                      />
                    </div>
                  )}
                </MobileRecordCard>
              ))}
              {pageDeletedCandidates.map((c) => (
                <div key={`deleted-${c.id}`} className="tf-panel" title={RESUME_DELETED_ROW_MESSAGE}>
                  <p className="tf-row-title truncate" title={c.name}>{c.name}</p>
                  {c.email && <p className="tf-meta break-all">{c.email}</p>}
                  <div className="mt-2">{deletedResultNote}</div>
                </div>
              ))}
            </MobileRecordList>
            )}

          </div>
          {/* Pagination — the shared control in its own card under the list, as on Job Openings. */}
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={totalFilteredCandidates}
            onPageChange={handlePageChange}
            onItemsPerPageChange={handleItemsPerPageChange}
            itemLabel="candidates"
          />
          </>
          )}
          </div>
        </div>
        </div>
      </main>
      {/* Resume Versions Modal — the results table / cards' Attachments (📎)
          button opens it. The results view returns before the page's other
          copies of these popups, so it needs its own. */}
      {selectedVersionsCandidate && (
        <ResumeVersionsModal
          candidate={selectedVersionsCandidate}
          versions={realVersionsData}
          loading={loadingVersions}
          expectedCount={selectedVersionsCandidate.attachmentCount}
          onClose={() => {
            setSelectedVersionsCandidate(null);
            setRealVersionsData([]);
          }}
        />
      )}

      {/* Preview — opened from a row's ⋮ menu. */}
      {previewResume && (
        <ResumeTextPreviewModal
          resumeId={previewResume.id}
          title={previewResume.name}
          subtitle={previewResume.fileName}
          onClose={() => setPreviewResume(null)}
        />
      )}
      </>
    );
  }

  return (
    <>

      <AITalentMatchPageJobsList
        jobs={jobs}
        /* Jobs already matched that this visit has seen (pages, deep links). */
        matchHistory={Object.values(knownSessions).filter(s => s.fromJobPage).map(toHistoryItem)}
        onSelectJob={(jobId) => {
          handleRunAIMatch(jobId);
        }}
        onViewHistory={backToMatchList}
        onBack={onBack}
      />
      
      {showMatchingPanel && selectedJob && (
        <AITalentMatchProgressPanel
          jobTitle={selectedJobData?.title || 'Job'}
          jobId={selectedJob}

          onComplete={handleMatchingComplete}
          onDismiss={handleMatchDismissed}
          onError={(error) => {
            setMatchError(error);
            setShowMatchingPanel(false);
          }}
        />
      )}
      
      {selectedVersionsCandidate && (
        <ResumeVersionsModal
          candidate={selectedVersionsCandidate}
          versions={realVersionsData}
          loading={loadingVersions}
          expectedCount={selectedVersionsCandidate.attachmentCount}
          onClose={() => {
            setSelectedVersionsCandidate(null);
            setRealVersionsData([]);
          }}
        />
      )}

      {/* Preview — opened from a row's ⋮ menu, same in-app document viewer the
          Resume Scoring module's resume-selection step uses. */}
      {previewResume && (
        <ResumeTextPreviewModal
          resumeId={previewResume.id}
          title={previewResume.name}
          subtitle={previewResume.fileName}
          onClose={() => setPreviewResume(null)}
        />
      )}

      {createSendDialogEl}
      {scoringReviewDialog}
      {rescoreReview.dialog}


      {showVersionSelectForScoring && scoringCandidate && (
        <ResumeVersionsModal
          candidate={scoringCandidate}
          versions={scoringVersions}
          loading={loadingVersions}
          expectedCount={scoringCandidate.attachmentCount}
          selectionMode={true}
          onClose={() => {
            setShowVersionSelectForScoring(false);
            setScoringCandidate(null);
            setScoringVersions([]);
          }}
          onSelectVersion={async (version) => {
            const jobId = selectedJob || selectedHistoryItem?.jobId;
            if (!jobId || !scoringCandidate) return;

            try {
              const jobRecord = jobs.find(j => j.id === jobId);
              const lineageEntry = Object.values(lineageByJob).flat().find(v => v.id === jobId);
              const reviewed = await rescoreReview.review(
                { id: jobId, title: jobRecord?.title || lineageEntry?.title || 'Selected Job', jobCode: jobRecord?.jobId || lineageEntry?.job_id, version: lineageEntry?.version_number ?? jobRecord?.currentVersion },
                [version.id],
              );
              if (!reviewed || reviewed.length === 0) {
                if (reviewed) toast.info('Not scored — the resume was set to Skip');
                return;
              }
              const { response, started } = await startScoringNewOnly(jobId, jobRecord?.title || lineageEntry?.title || 'Selected Job', [version.id], 'ai_talent_match');
              if (started.length === 0) return;
              const scoringData = {
                batchId: response.batch_id,
                jobId: response.jd_id,
                jobTitle: response.jd_title,
                totalResumes: response.total_resumes,
                resumeItems: [{ resumeId: version.id, candidateName: scoringCandidate.name }],
              };
              sessionStorage.setItem('pendingScoringBatch', JSON.stringify(scoringData));
              router.push(`/recruitment/resume-scoring?batch_id=${response.batch_id}`);
            } catch (error: any) {
              console.error('Failed to start scoring:', error);
              showErrorToast(error, `Couldn't start scoring for ${scoringCandidate.name}`);
            }

            setShowVersionSelectForScoring(false);
            setScoringCandidate(null);
            setScoringVersions([]);
          }}
        />
      )}


    </>
  );
}
