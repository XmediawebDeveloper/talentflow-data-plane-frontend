'use client';

import { Video, Users, CheckCircle, MoreVertical, Settings, TrendingUp, Clock, FileText, FileDown, FileSpreadsheet, Download, Copy, X, Loader2, Send, Mail, Briefcase, Globe, Brain, Shield, Lightbulb, Eye, Trash2, Play, Pause, Archive, ArchiveRestore, ScrollText, Camera, Monitor, AlertTriangle, Pencil, BarChart2, ChevronDown, Search, Plus, ClipboardList, Ban, Check, Layers, Radar } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { ListBulkActions, useListSortSlot, MasterListLayout } from '@/components/ui/list-toolbar-slot';
import { PhoneSortMenu } from '@/components/ui/select-all-menu';
import { readListSnapshot, writeListSnapshot, perfNote } from '@/lib/utils/listSnapshot';
import { MENU_ITEM_SCALE_CLASS } from '@/lib/constants/menuAnimation';
import { collapseAIInterviewLineages } from '@/lib/utils/aiInterviewJobOrder';
import { rememberAIInterviewPagerOrder, type AIInterviewPagerList } from '@/lib/utils/aiInterviewPagerList';
import { Fragment, useState, useEffect, useRef, useCallback, useMemo, type ComponentType } from 'react';
import { useBackgroundWorkRefresh } from '@/lib/backgroundWorkEvents';
import { createPortal } from 'react-dom';
import { useDialogHeightLock } from '@/lib/hooks/useDialogHeightLock';
import { useTrackerPoll } from '@/lib/hooks/useTrackerPoll';
import { TRACKER_DIALOG_PANEL_CLASS } from '@/lib/constants/trackerDialog';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import AIInterviewFlowLoader from '@/components/ai-interview/AIInterviewFlowLoader';
import { AttemptTag } from '@/components/ai-interview/AttemptTag';
import { Skeleton, CardGridSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import Dropdown from '@/components/ui/filter-select'; // aliased: ColumnFilterFields' FilterSelect is also imported
import { usePlanFeature } from '@/lib/hooks/usePlanFeature';
import { PLAN_LOCKED_MESSAGE } from '@/lib/types/planFeatures';
import { useModuleQuota } from '@/contexts/QuotaContext';
import { aiInterviewService, isJdDisabled, jdActionLockReason, JD_DISABLED_ACTION_MESSAGE, isInterviewConfigArchived, INTERVIEW_ARCHIVED_ACTION_MESSAGE } from '@/lib/services/aiInterviewService';
import type { AIInterviewResponse, AIInterviewListResponse, AIInterviewStatsResponse, AIInterviewSettingsResponse } from '@/lib/services/aiInterviewService';
import api from '@/lib/services/api';
import { toast } from 'sonner';
import { exportRows as exportToFile } from '@/lib/utils/exportUtils';
import { useBackgroundResend } from '@/components/bulk-invite/useBackgroundResend';
import { showErrorToast } from '@/lib/utils/errorToast';
import { istDayKey } from '@/lib/utils/timezone';
import { isValidEmailFormat, EMAIL_FORMAT_ERROR } from '@/lib/utils/email';
import { isValidCandidateName, NAME_FORMAT_ERROR } from '@/lib/utils/name';
import { useInviteDialog } from '@/components/talent-match-invite/InviteDialogProvider';
import ArchiveAIInterviewModal from '@/components/ai-interview/ArchiveAIInterviewModal';
import DeleteAIInterviewModal from '@/components/ai-interview/DeleteAIInterviewModal';
import RevokeLinkModal from '@/components/recruitment/RevokeLinkModal';
import AIInterviewReviewPreviewModal from '@/components/ai-interview/AIInterviewReviewPreviewModal';
import dynamic from 'next/dynamic';
/* Candidate results (with the evaluation report, recharts, jsPDF) open on a
   click — loaded on demand, same as the Assessments screens. */
const CandidateResultsView = dynamic(() => import('@/components/ai-interview/CandidateResultsView'), { ssr: false, loading: () => <CandidateResultSkeleton /> });
import AIInterviewAuditTrail from '@/components/AIInterviewAuditTrail';
const AIInterviewCandidateResults = dynamic(() => import('@/components/ai-interview/AIInterviewCandidateResults'), { ssr: false, loading: () => (
  <div aria-busy="true" aria-label="Loading candidate results"><TableSkeleton toolbar={false} columns={6} /></div>
) });
import InviteFilterBar, { EMPTY_INVITE_FILTERS, AI_INTERVIEW_INVITE_STATUS_OPTIONS, hasActiveInviteFilters, type InviteFilterState, type InviteStatusOption } from '@/components/InviteFilterBar';
import InviteStatCards, { INVITE_CARD_TONES } from '@/components/InviteStatCards';
import AIInterviewTrackInvitesModal from '@/components/AIInterviewTrackInvitesModal';
import InviteProgressDialog from '@/components/bulk-invite/InviteProgressDialog';
import AIInterviewInviteTable, { ReshareSessionDialog, isRevocableInvite, isExpiredForActions, resolveInviteStatus, displayInviteScore, matchesInviteResultFilter, inviteResult, inviteSourceLabel } from '@/components/AIInterviewInviteTable';
import ExportColumnsModal from '@/components/ExportColumnsModal';
import { downloadSessionReports, canTryReport } from '@/components/ai-interview/evaluation-dashboard/downloadSessionReport';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import SearchableSelect from '@/components/ui/searchable-select';
import {
  interviewVersionOrdinal,
  interviewDuplicateBlockedReason,
  interviewEditBlockedReason,
} from '@/lib/utils/aiInterviewVersion';
import {
  FilterSelect,
  jobFilterOptions,
  versionFilterOptions,
  INVITE_SOURCE_FILTER_OPTIONS,
  RESULT_FILTER_OPTIONS,
  FilterNumberRange,
} from '@/components/ai-interview/ColumnFilterFields';
import { formatIST } from '@/lib/utils/dateUtils';
import { modeFromConfig } from '@/lib/constants/aiInterviewMode';
import ResendLinkModal from '@/components/recruitment/ResendLinkModal';
import { interviewResendExpiry } from '@/lib/utils/resendExpiry';
import ListPagination from '@/components/ListPagination';
import ListToolbar from '@/components/ui/list-toolbar';
import ListViewToggle, { type ListDisplayMode } from '@/components/ui/list-view-toggle';
import { isPhoneWidth, useCanDownloadAIReports, AI_REPORT_DOWNLOAD_DENIED, isForbiddenError } from '@/components/ai-interview/ResultRowActions';
import ListCountBadge from '@/components/ui/list-count-badge';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { IS_PRODUCTION_ENV } from '@/lib/utils/env';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { StatsCard, StatsCardGrid } from '@/components/ui/stats-card';
import { UnitsBadge, UNITS_BADGE_AS_BUTTON, UnitsNotice, unitState } from '@/components/ui/units';
import JDVersionHistoryModal from '@/components/JDVersionHistoryModal';
import AssessmentVersionHistoryPanel, {
  ASSESSMENT_VOCABULARY,
  type AssessmentVersionRow,
  type VersionHistoryVocabulary,
  jobVersionDisplayStatus,
} from '@/components/assessments/AssessmentVersionHistoryPanel';
import { useJobVersionLineage } from '@/lib/hooks/useJobVersionLineage';
import JobIdBadge, { JOB_HEADLINE_ROW, JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import { jobLockBadgeFor, jobStatusBadgeKind } from '@/components/jobs/JobStatusBadge';
import AllInterviewsTable, { VersionPill, AIInterviewJobStatusBadge, type BulkActionKind, type BulkSkip, type BulkActionsConfig } from '@/components/ai-interview/AllInterviewsTable';
import AppModal from '@/components/ui/app-modal';
import { resolveAIInterviewDraftResumeHref, aiInterviewConfigureHref, markUnsavedVersion } from '@/lib/utils/aiInterviewDraftResume';
import { fetchAllRows } from '@/lib/utils/fetchAllRows';
import { cachedList, listCacheKey } from '@/lib/utils/listCache';
import { usePagedList } from '@/lib/hooks/usePagedList';
import { useDebounce } from '@/lib/hooks/useDebounce';
import type { AIConfigListQuery, AIConfigListFilters, AIConfigFilterOptions, AllInvitationsQuery, AllInvitationsPage, AllInvitationsStats } from '@/lib/services/aiInterviewService';
import { useJobStatusRefresh } from '@/lib/hooks/useJobStatusRefresh';
import UnpublishedChangesChip, { hasUnpublishedChanges } from '@/components/ai-interview/UnpublishedChangesChip';
import { FolderIconIllustration, IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { SlidingTabIndicator } from '@/components/ui/sliding-tab-indicator';
import DownloadConfirmDialog from '@/components/ui/download-confirm-dialog';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import { BulkItemInfo, bulkSkipInfo } from '@/components/ui/bulk-item-info';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP, HELP_TEXT } from '@/lib/help/recruitmentGuides';
import InfoHint from '@/components/help/InfoHint';

/* The candidate result screen while it opens: identity banner, tab row, and
   the report blocks under it. The body alone sits in a card on the veil over
   the list; the full skeleton takes the result page's own sheet. */
function CandidateResultBodySkeleton() {
  return (
    <>
      <div className="mb-6 rounded-xl border border-brand-blue/15 bg-brand-blue/5 p-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0">
            <Skeleton className="w-16 h-16 sm:w-36 sm:h-28 rounded-xl sm:rounded-lg shrink-0" />
            <div className="min-w-0 space-y-2.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-44 max-w-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-4 w-56 max-w-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          </div>
          <div className="flex sm:flex-col gap-2 shrink-0">
            <Skeleton className="h-9 w-32 rounded-lg" />
            <Skeleton className="h-9 w-32 rounded-lg" />
          </div>
        </div>
      </div>
      {/* Tab rail on the left from lg (9 tabs for a completed interview), wrapping pills above the report below lg. */}
      <div className="space-y-3 sm:space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="tf-card-soft p-2 sm:p-3">
          <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-1.5">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-lg lg:w-full" />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton className="h-40 rounded-xl lg:col-span-2" />
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-56 rounded-xl lg:col-span-3" />
        </div>
      </div>
    </>
  );
}

function CandidateResultSkeleton() {
  return (
    <main className="tf-page" aria-busy="true" aria-label="Loading candidate result">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
          <Skeleton className="h-3 w-56 mb-4 md:mb-6" />
          <CandidateResultBodySkeleton />
        </div>
      </div>
    </main>
  );
}

/* One dropdown item's row, shared by every entry in the compact menu so they
   line up exactly as the Assessment page's do. */
const VERSION_MENU_ITEM_CLASS =
  'group w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors';
/* Same row, greyed out — the look the menu's disabled Delete already uses. */
const VERSION_MENU_ITEM_DISABLED_CLASS =
  'group w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-400 dark:text-slate-500 cursor-not-allowed opacity-60';

// Returns the effective interview duration string.
// New configs store the real 30 / 35 / N value in duration_minutes.
// Legacy configs used duration_minutes=0 as a sentinel for flexible mode —
// those still need the buffer-aware fallback so older records render
// correctly in the list.
function getInterviewDuration(durationMinutes: number | undefined | null, specialInstructions?: string | null): string {
  if ((durationMinutes ?? 0) === 0) {
    let bufferEnabled = false;
    try { const si = JSON.parse(specialInstructions || '{}'); bufferEnabled = !!si.buffer_enabled; } catch {}
    return bufferEnabled ? '35 min' : '30 min';
  }
  return `${durationMinutes} min`;
}

const ROUND_LABELS: Record<string, string> = {
  hr: 'HR',
  technical: 'Technical',
  behavioral: 'Behavioral',
  culture_fit: 'Culture Fit',
  leadership: 'Leadership',
  problem_solving: 'Problem Solving',
  must_have_skills: 'Must-Have Skills',
  nice_to_have_skills: 'Nice-to-Have Skills',
};

/* Short forms for the version panel's Mode cell pills. */
const ROUND_SHORT_LABELS: Record<string, string> = {
  hr: 'HR',
  technical: 'TECH',
  behavioral: 'BEH',
  culture_fit: 'CF',
  leadership: 'LEAD',
  problem_solving: 'PS',
  must_have_skills: 'MHS',
  nice_to_have_skills: 'NHS',
};

type TabKey = 'all' | 'all-interviews' | 'published' | 'draft' | 'completed' | 'archived' | 'candidate-results' | 'invitation-status' | 'processing' | 'consent' | 'settings';
type OverviewCardKey = 'jobs' | 'interviews' | 'active' | 'draft' | 'interviewed';
/* The one tab still drawn from the WHOLE config list (filteredConfigs). It has
   no pill any more — it is only reachable through an old saved list state,
   which the restore below now maps to 'all' — so in practice no tab downloads
   every config. Every other tab pages on the server (Total Jobs, the flat
   tables, Results, Invitation Status) or reads no configs at all (Activity
   Logs, Settings, Processing): those used to be left out of the old
   server-paged allow-list, so opening Activity Logs or Settings downloaded
   every live + archived config (page_size 10000) for nothing. */
const FULL_LIST_TABS: string[] = ['completed'];
/* A saved tab that no longer has a pill: 'consent' was removed, 'completed'
   lost its pill — both land on Total Jobs instead of a stranded view. */
const restorableTab = (tab: unknown): TabKey | null => {
  if (typeof tab !== 'string' || tab === 'consent') return null;
  // Activity Logs is a Settings sub-tab now (it was its own page tab).
  if (tab === 'audit') return 'settings';
  return (tab === 'completed' ? 'all' : tab) as TabKey;
};
const CONFIG_PAGE_SIZE = 10;
/* Trigger classes for the filter panels' Dropdown (ui/filter-select) triggers. */
const AI_FILTER_FIELD_CLASS = 'w-full sm:w-full px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg text-black dark:text-slate-100';
const PROCESSING_PAGE_SIZE = 10;
const INVITATION_PAGE_SIZE = 10;
/* The Invitation Status tab's filter-bar dropdown needs 'expired' as its own
 * option — the segmented pills above it use resolveInviteStatus(), which can
 * bucket a still-'invited' row as expired, so the dropdown must offer the
 * same value or picking a pill would leave it showing nothing selected. */
/* Invitation Status's per-column filters — one per table column with a fixed
   set of values. '' means any. */
const EMPTY_INVITE_COLUMN_FILTERS = {
  job: '',
  jobVersion: '',
  interviewVersion: '',
  inviteSource: '',
  result: '',
  scoreMin: '',
  scoreMax: '',
};

/* Configured Jobs' count-column filters (min / max, '' = open). Sent to the
   server, which totals interviews / invitations / completed per job. */
const EMPTY_JOB_COUNT_FILTERS = {
  jobVersionsMin: '', jobVersionsMax: '',
  interviewsMin: '', interviewsMax: '',
  invitationsMin: '', invitationsMax: '',
  completedMin: '', completedMax: '',
};
/** A saved list state's count ranges, or null when absent / not that shape. */
const restoredJobCountFilters = (v: unknown): typeof EMPTY_JOB_COUNT_FILTERS | null => {
  if (!v || typeof v !== 'object') return null;
  const out = { ...EMPTY_JOB_COUNT_FILTERS };
  for (const k of Object.keys(out) as (keyof typeof EMPTY_JOB_COUNT_FILTERS)[]) {
    const x = (v as Record<string, unknown>)[k];
    if (typeof x === 'string') out[k] = x;
  }
  return out;
};
const JOB_COUNT_FIELDS = [
  { key: 'jobVersions', label: 'Job Versions' },
  { key: 'interviews', label: 'Interviews' },
  { key: 'invitations', label: 'Invitations Sent' },
  { key: 'completed', label: 'Completed' },
] as const;
const countParam = (v: string) => (v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
/* A Score % — the server accepts 0-100. */
const scoreParam = (v: string) => (countParam(v) === undefined ? undefined : Math.min(100, countParam(v)!));

const INVITATION_STATUS_TAB_OPTIONS: InviteStatusOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'invited', label: 'Invited' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'expired', label: 'Expired' },
  { value: 'revoked', label: 'Revoked' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'failed', label: 'Failed' },
];
const AI_INTERVIEWS_LIST_VIEW_REDIRECT_KEY = 'ai_interviews_open_list_view';
/** Session key set when a result is opened from inside the Track Invites
 *  popup: the interview (and job scope) to reopen it on when this page mounts
 *  again. A normal close clears it. */
const TRACK_INVITES_REOPEN_KEY = 'reopenTrackInvites:ai-interviews';
const CONFIG_FETCH_PAGE_SIZE = 100;

/** A 'YYYY-MM-DD' filter date as a filter tag shows it: 01 Nov 2026. */
const formatChipDate = (v: string) => {
  const d = new Date(`${v}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
/** One date range (counted as one filter) as one tag value. */
const formatChipDateRange = (from: string, to: string) =>
  from && to ? `${formatChipDate(from)} – ${formatChipDate(to)}`
    : from ? `from ${formatChipDate(from)}` : `until ${formatChipDate(to)}`;

/** One string for the list filters the page-reset effect watches. */
const listFilterKey = (v: Record<string, unknown>) =>
  JSON.stringify([v.activeTab, v.invitedOnly, v.modeFilter, v.statusFilter, v.searchQuery, v.sortBy, v.creatorFilter, v.dateFilter, v.customDateFrom, v.customDateTo, v.jobCountFilters]);

export default function AIInterview() {
  const resendInBackground = useBackgroundResend('interview');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isTenantAdmin, hasPermissionCode } = useAuth();
  const canViewAIInterviews = isTenantAdmin || (user?.permissions?.canViewAIInterviews ?? user?.permissions?.canRunAiInterviews ?? false);
  const canCreateAIInterviews = isTenantAdmin || !!user?.permissions?.canCreateAIInterviews;
  const canUpdateAIInterviews = isTenantAdmin || !!user?.permissions?.canUpdateAIInterviews;
  const canInviteAIInterviews = isTenantAdmin || !!user?.permissions?.canInviteAIInterviews;
  // Share and Invite are the same action (both open THE invite popup to
  // send a candidate their interview link) — kept as one alias rather than a
  // second independent check so both entry points agree on one permission.
  const canShareAIInterviews = canInviteAIInterviews;
  const canPublishAIInterviews = isTenantAdmin || !!user?.permissions?.canPublishAIInterviews;
  const canArchiveAIInterviews = isTenantAdmin || !!user?.permissions?.canArchiveAIInterviews;
  const canDeleteAIInterviews = isTenantAdmin || !!user?.permissions?.canDeleteAIInterviews;
  const canExportAIInterviews = isTenantAdmin || hasPermissionCode('ai_interview:export');
  // ai_interview:download_report — Invitation Status' Download PDF Reports.
  const canDownloadAIReports = useCanDownloadAIReports();
  // HR Question Bank is reached via a quick link here (moved out of the sidebar)
  const canAccessHRQuestionBank = isTenantAdmin || !!(user?.permissions?.canViewHRQuestionBank || user?.permissions?.canCreateHRQuestionBank || user?.permissions?.canUpdateHRQuestionBank || user?.permissions?.canDeleteHRQuestionBank);
  const { available: aiInterviewAvailable, loading: planFeaturesLoading } = usePlanFeature('ai_interview');

  const [activeTab, setActiveTab] = useState<TabKey>('all');
  /* Only FULL_LIST_TABS read the whole config list; every other tab's rows
     bring their own jobs per page (loadConfigsForVisibleJobs) or need none. */
  const fullConfigListNeededRef = useRef(FULL_LIST_TABS.includes(activeTab));
  // "AI Interview Published" success modal (was referenced in JSX but never
  // declared — pre-existing build error). Defaults hidden; no behavior change.
  const [showPublishedModal, setShowPublishedModal] = useState(false);
  const [publishedTitle, setPublishedTitle] = useState('');
  // Lands on the Total card with the list open — same as Job Openings and
  // Assessments. 'cards' stays in the type only so an old persisted snapshot parses.
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  /* ONE List/Card choice for every list tab (Total Jobs, All Interviews,
     Active/Draft/Archived, Candidate Results, Invitation Status, Activity
     Logs): switching on one tab switches them all, so the page reads the same
     whichever tab is open. Phones start on cards — tables only scroll sideways
     there; the restore below still wins on larger screens. */
  const [listDisplayMode, setListDisplayMode] = useState<ListDisplayMode>('list');
  useEffect(() => {
    if (isPhoneWidth()) setListDisplayMode('grid');
  }, []);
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
  const consumedListViewRedirectRef = useRef(false);
  const handledQuickActionRef = useRef<string | null>(null);
  const [activeOverviewCard, setActiveOverviewCard] = useState<OverviewCardKey | null>(null);
  // Extra filter applied on top of the active tab — used by the "Invite Shared
  // Configs" stats card to scope the list to only configs that have actually
  // had invitations shared.
  const [invitedOnly, setInvitedOnly] = useState(false);
  /* `scroll: false` for the tab pills: they sit right above the list, so a
     tab switches the table in place; the stat cards still jump down to it. */
  const openListView = (tab: TabKey, opts?: { invitedOnly?: boolean; cardKey?: OverviewCardKey; scroll?: boolean }) => {
    setActiveTab(tab);
    setInvitedOnly(!!opts?.invitedOnly);
    setActiveOverviewCard(opts?.cardKey ?? null);
    setConfigListPage(1);
    setProcessingPage(1);
    setPageView('list');
    holdListHeight(opts?.scroll === false);
    if (opts?.scroll !== false) setListScrollRequest((request) => request + 1);
  };

  /* The card that matches the open tab is the selected one — read from the
     tab itself, so picking a "Show:" pill selects its card just as clicking
     the card selects its pill. Tabs with no card (Archived, Activity Logs, …)
     select none. */
  const TAB_OVERVIEW_CARD: Partial<Record<TabKey, OverviewCardKey>> = {
    all: 'jobs',
    'all-interviews': 'interviews',
    published: 'active',
    draft: 'draft',
    'candidate-results': 'interviewed',
  };
  const isOverviewCardActive = (cardKey: OverviewCardKey) =>
    pageView === 'list' && (TAB_OVERVIEW_CARD[activeTab] ?? activeOverviewCard) === cardKey;
  // More Filters' Status — the interview statuses this module lists
  // (Active = published and the candidate-flow statuses, Draft, Archived).
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'timed' | 'conversational'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'active' | 'draft'>('newest');
  // Filter by who created the config (created_by_name) — 'all' shows everything
  const [creatorFilter, setCreatorFilter] = useState<string>('all');
  // Filter by created_at date range. 'custom' reveals the date-range inputs.
  type DateFilterKey = 'all' | 'today' | 'yesterday' | 'last_week' | 'last_month' | 'custom';
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('all');

  // This page filters through always-visible inline selects rather than a
  // collapsible panel, so there is no "Done" step — but it had no way to reset
  // either. Mirrors job-openings' clearAllFilters()/filtersActive pair.
  const [showAIFilters, setShowAIFilters] = useState(false);
  /* Created by options from the server (GET /configs/filter-options): every
     creator across ALL configs, not just the page on screen. Value = user id
     (or 'system'), so two people sharing a name stay apart. Fetched when the
     panel opens, or when a creator filter is set (its tag needs the name). */
  const [creatorOptions, setCreatorOptions] = useState<NonNullable<AIConfigFilterOptions['creator_options']> | null>(null);
  useEffect(() => {
    if (creatorOptions || (!showAIFilters && creatorFilter === 'all')) return;
    let cancelled = false;
    aiInterviewService.getConfigFilterOptions('all')
      .then((opts) => { if (!cancelled) setCreatorOptions(opts.creator_options ?? []); })
      .catch(() => { /* the dropdown keeps just "Anyone" */ });
    return () => { cancelled = true; };
  }, [showAIFilters, creatorFilter, creatorOptions]);
  /** The Created by tag / option label for a filter value (an id, 'system',
   *  or a name saved by an older list state). */
  const creatorLabel = (value: string) =>
    creatorOptions?.find((o) => o.value === value)?.label ?? (value === 'system' ? 'System' : value);
  /* Count-column ranges apply to the Configured Jobs (Total Jobs) tab only —
     the one list whose rows carry per-job totals the server can filter on. */
  const [jobCountFilters, setJobCountFilters] = useState(EMPTY_JOB_COUNT_FILTERS);
  const aiFiltersActive =
    searchQuery !== '' || modeFilter !== 'all' || creatorFilter !== 'all' ||
    dateFilter !== 'all' || statusFilter !== 'all' || invitedOnly || (activeTab === 'all' && Object.values(jobCountFilters).some(Boolean));
  const jobCountsApply = activeTab === 'all';
  const jobCountRanges = JOB_COUNT_FIELDS.filter((f) => jobCountsApply
    && (jobCountFilters[`${f.key}Min` as keyof typeof EMPTY_JOB_COUNT_FILTERS] !== ''
      || jobCountFilters[`${f.key}Max` as keyof typeof EMPTY_JOB_COUNT_FILTERS] !== ''));
  const aiFilterCount =
    (modeFilter !== 'all' ? 1 : 0) + (creatorFilter !== 'all' ? 1 : 0) + (dateFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) + jobCountRanges.length;

  const clearAIInterviewFilters = () => {
    setSearchQuery('');
    setModeFilter('all');
    setCreatorFilter('all');
    setDateFilter('all');
    setStatusFilter('all');
    setInvitedOnly(false);
    setCustomDateFrom('');
    setCustomDateTo('');
    setJobCountFilters(EMPTY_JOB_COUNT_FILTERS);
  };
  const [customDateFrom, setCustomDateFrom] = useState<string>(''); // YYYY-MM-DD
  const [customDateTo, setCustomDateTo] = useState<string>('');     // YYYY-MM-DD
  /* The More Filters popup edits a copy, taken when it opens: Apply writes it
     back, closing without Apply drops it. */
  const aiFilterValues = { modeFilter, creatorFilter, dateFilter, statusFilter, customDateFrom, customDateTo, ...jobCountFilters };
  const [aiFilterDraftState, setAIFilterDraft] = useState<typeof aiFilterValues | null>(null);
  const aiFilterDraft = aiFilterDraftState ?? aiFilterValues;
  const updateAIFilterDraft = (patch: Partial<typeof aiFilterValues>) =>
    setAIFilterDraft((prev) => ({ ...(prev ?? aiFilterValues), ...patch }));
  /* What this page last finished loading. A return visit paints it straight
     away (like the Assessments page) and refreshes quietly; only a first visit
     with nothing remembered shows the full-page skeleton. */
  const [remembered] = useState(() => readListSnapshot<{
    configs: AIInterviewResponse[];
    archivedConfigs: AIInterviewResponse[];
    stats: AIInterviewStatsResponse;
    interviewedCount: number | null;
  }>('ai-interview:page'));
  const [configs, setConfigs] = useState<AIInterviewResponse[]>(() => remembered?.configs ?? []);
  const [archivedConfigs, setArchivedConfigs] = useState<AIInterviewResponse[]>(() => remembered?.archivedConfigs ?? []);
  const [stats, setStats] = useState<AIInterviewStatsResponse | null>(() => remembered?.stats ?? null);
  /* Completed + Terminated sessions — the same rows Candidate Results lists
     (a terminated interview still has its partial report). `stats.completed`
     alone left the card short of that list's count. */
  const [interviewedCount, setInterviewedCount] = useState<number | null>(() => remembered?.interviewedCount ?? null);
  const [settings, setSettings] = useState<AIInterviewSettingsResponse | null>(null);
  const [loading, setLoading] = useState(remembered === null);

  // Keep the remembered page current (incl. after row actions) for the next visit.
  useEffect(() => {
    if (loading || !stats) return;
    writeListSnapshot('ai-interview:page', { configs, archivedConfigs, stats, interviewedCount });
  }, [loading, configs, archivedConfigs, stats, interviewedCount]);

  // Every invite button here opens THE invite popup (VersionInviteDialog via
  // InviteDialogProvider) — the same one Assessments uses.
  const { open: openInvite } = useInviteDialog();

  const [viewInvitationsConfig, setViewInvitationsConfig] = useState<AIInterviewResponse | null>(null);
  /* True when the tracker was reopened on the way back from a result opened
     inside it (`TRACK_INVITES_REOPEN_KEY`): it then restores its saved view. */
  const [trackerRestoreView, setTrackerRestoreView] = useState(false);
  const [invitations, setInvitations] = useState<AIInterviewResponse[]>([]);
  const [loadingInvitations, setLoadingInvitations] = useState(false);
  /* Why the interview list could not be read; shown instead of "no interviews". */
  const [configsLoadError, setConfigsLoadError] = useState<unknown>(null);
  const [isRefreshingInvites, setIsRefreshingInvites] = useState(false);
  /* Holds the tracking dialog's height while a manual Refresh runs, so the
     content-driven box cannot move under the pointer. Shared with every other
     popup that carries a Refresh button - see the hook for why. */
  const invitesHeightLock = useDialogHeightLock<HTMLDivElement>();
  const [resendingEmailFor, setResendingEmailFor] = useState<string | null>(null); // session id
  const [resendInviteTarget, setResendInviteTarget] = useState<any | null>(null);
  const [reshareInviteTarget, setReshareInviteTarget] = useState<any | null>(null);
  const [revokeInviteTarget, setRevokeInviteTarget] = useState<any | null>(null);
  const [revokingInviteFor, setRevokingInviteFor] = useState<string | null>(null); // session id
  // Bulk revoke — checkbox selection (current invitations page) + confirm dialog state
  const [selectedInviteIds, setSelectedInviteIds] = useState<Set<string>>(new Set());
  const [bulkRevokeConfirmOpen, setBulkRevokeConfirmOpen] = useState(false);
  // The Track popup's bulk Resend (Expired card).
  const [trackerBulkResendOpen, setTrackerBulkResendOpen] = useState(false);
  const [isTrackerBulkResending, setIsTrackerBulkResending] = useState(false);
  const [isBulkRevoking, setIsBulkRevoking] = useState(false);
  // One-click "Revoke pending invites" from the version row's 3-dot menu —
  // distinct from the Track popup's checkbox-driven bulk revoke above: this
  // one needs no manual selection, it revokes every INVITED/CONSENT_PENDING
  // candidate on the config at once, mirroring the Assessment module's
  // kebab-menu "Revoke pending invites" action.
  const [revokePendingTarget, setRevokePendingTarget] = useState<AIInterviewResponse | null>(null);
  const [revokePendingCount, setRevokePendingCount] = useState<number | null>(null);
  /* The one pending candidate's email when only one link is pending — the
     revoke popup then reads as that candidate's own (three-dot) revoke. */
  const [revokePendingOneEmail, setRevokePendingOneEmail] = useState<string | null>(null);
  const [isRevokingPending, setIsRevokingPending] = useState(false);
  // Edit invitation modal target — only ever set for a REVOKED invitation
  const [editInviteTarget, setEditInviteTarget] = useState<any | null>(null);
  const [editInviteForm, setEditInviteForm] = useState({ candidate_name: '', candidate_email: '' });
  const [savingEditInvite, setSavingEditInvite] = useState(false);
  const [inviteFilters, setInviteFilters] = useState<InviteFilterState>(EMPTY_INVITE_FILTERS);
  /* Job Version and Interview Version filters. Everything in a tracker
     belongs to one interview, so each offers that interview's single value
     and every row matches it — they mirror the table's columns rather than
     narrow it. Source does narrow: see loadInvitations. */
  const [trackerJobVersionFilter, setTrackerJobVersionFilter] = useState('');
  const [trackerVersionFilter, setTrackerVersionFilter] = useState('');
  /* A job row's Track covers EVERY interview of that job, so its cards add up
     to the row's Invitations Sent / Completed. Null for a single interview's
     tracker (a version row). Each entry carries its versions, worked out when
     the popup opens. Mirrored into refs because the loaders below are stable
     callbacks that read them at call time. */
  type TrackerScopeEntry = { config: AIInterviewResponse; jobVersion: number; interviewVersion: number };
  const [trackerJobScope, setTrackerJobScope] = useState<TrackerScopeEntry[] | null>(null);
  const trackerJobScopeRef = useRef<TrackerScopeEntry[] | null>(null);
  const trackerVersionFiltersRef = useRef({ job: '', interview: '' });
  // Declared ahead of the loader effects, so the refs are current when they run.
  useEffect(() => {
    trackerJobScopeRef.current = trackerJobScope;
    trackerVersionFiltersRef.current = { job: trackerJobVersionFilter, interview: trackerVersionFilter };
  }, [trackerJobScope, trackerJobVersionFilter, trackerVersionFilter]);
  /** The job-wide scope `configId` belongs to, or null for a one-interview tracker. */
  const trackerScopeFor = (configId: string) => {
    const scope = trackerJobScopeRef.current;
    return scope && scope.some((entry) => entry.config.id === configId) ? scope : null;
  };
  const [trackerSourceFilter, setTrackerSourceFilter] = useState('');
  const [trackerResultFilter, setTrackerResultFilter] = useState('');
  const [trackerShowVersions, setTrackerShowVersions] = useState(false);
  const [invitationTotal, setInvitationTotal] = useState(0);
  const [invitationTotalPages, setInvitationTotalPages] = useState(1);
  /* Null until the open tracker's counts have landed — the cards show a
     placeholder meanwhile rather than zeros or the previous tracker's numbers. */
  const [invitationOverview, setInvitationOverview] = useState<{
    total: number;
    invited: number;
    completed: number;
    inProgress: number;
    terminated: number;
    cancelled: number;
    revoked: number;
    expired: number;
  } | null>(null);
  /* Bumped by every loadInvitationOverview / loadInvitations run (and on each
     tracker open), so a response for an earlier tracker, filter or page that
     lands late is dropped instead of overwriting the newer one. */
  const overviewSeqRef = useRef(0);
  const invitationsSeqRef = useRef(0);
  const [configListPage, setConfigListPage] = useState(1);
  const [configListItemsPerPage, setConfigListItemsPerPage] = useState(10);
  const [processingPage, setProcessingPage] = useState(1);
  const [processingItemsPerPage, setProcessingItemsPerPage] = useState(10);
  /** Filter values a list-state restore applied — see the page-reset effect. */
  const restoredListKeyRef = useRef<string | null>(null);
  const [invitationPage, setInvitationPage] = useState(1);
  // "Go to page" input for the Invite Status Tracking footer — buffered locally
  // so a partial edit doesn't get clobbered by invitationPage until Enter/blur commits it.
  const [goToInvitationPage, setGoToInvitationPage] = useState('1');
  useEffect(() => {
    setGoToInvitationPage(String(invitationPage));
  }, [invitationPage]);
  const commitGoToInvitationPage = () => {
    const page = Math.round(Number(goToInvitationPage));
    if (Number.isFinite(page) && page >= 1 && page <= invitationTotalPages) {
      setInvitationPage(page);
    } else {
      setGoToInvitationPage(String(invitationPage));
    }
  };

  const [candidateDetailFromModal, setCandidateDetailFromModal] = useState<AIInterviewResponse | null>(null);
  const [candidateDetailLoading, setCandidateDetailLoading] = useState(false);

  /* Invitation Status tab — every invitation across every AI interview, the
     Assessments page's Invitation Status tab applied to interviews. Loaded by
     fanning out one getConfigInvitations() per config (below), not a single
     cross-config endpoint — the backend has none — the same approach the
     Assessments page's own cross-assessment tab uses. */
  /* Starts from the last set this page loaded, so coming back from a details
     page (or opening the tab again) shows rows at once; the load below still
     runs and replaces them. */
  const [inviteStatusSnapshot] = useState(() => readListSnapshot<{
    rows: any[]; total: number; stats: AllInvitationsStats | null; options: AllInvitationsPage['filter_options'] | null;
  }>('ai-invite-status:page'));
  /* The rows of the page on screen (server-paged), the filtered total, the
     seven cards (whole set) and the filter options. */
  const [inviteStatusRows, setInviteStatusRows] = useState<any[]>(() => inviteStatusSnapshot?.rows ?? []);
  const [inviteStatusTotal, setInviteStatusTotal] = useState<number>(() => inviteStatusSnapshot?.total ?? 0);
  const [inviteStatusStats, setInviteStatusStats] = useState<AllInvitationsStats | null>(() => inviteStatusSnapshot?.stats ?? null);
  const [inviteStatusOptions, setInviteStatusOptions] = useState<AllInvitationsPage['filter_options'] | null>(() => inviteStatusSnapshot?.options ?? null);
  /* Every row seen on any page, by id — what a selection spanning pages
     (Actions, Export, Resend, Revoke) reads its rows from. */
  const inviteStatusRowCacheRef = useRef(new Map<string, any>());
  const inviteStatusRowsRef = useRef(inviteStatusRows);
  inviteStatusRowsRef.current = inviteStatusRows;
  /* Bumped by every loadAllInviteStatuses run, so only the latest run's rows
     are applied when two overlap (tab open, poll, refresh after an action). */
  const inviteStatusSeqRef = useRef(0);
  const [isLoadingInviteStatus, setIsLoadingInviteStatus] = useState(false);
  /* False until the first read settles (or a snapshot stands in), so opening
     the tab draws the skeleton rather than "No invitations sent yet". */
  const [inviteStatusSettled, setInviteStatusSettled] = useState(() => !!inviteStatusSnapshot);
  const [inviteStatusError, setInviteStatusError] = useState<string | null>(null);
  const [inviteStatusFilters, setInviteStatusFilters] = useState<InviteFilterState>(EMPTY_INVITE_FILTERS);
  /* The tab's per-column filters — kept beside InviteFilterState (shared
     with the Track dialogs, which don't have these columns) rather than in
     it. '' means any. */
  const [inviteStatusColumnFilters, setInviteStatusColumnFilters] = useState(EMPTY_INVITE_COLUMN_FILTERS);
  const [inviteStatusPage, setInviteStatusPage] = useState(1);
  const [inviteStatusItemsPerPage, setInviteStatusItemsPerPage] = useState(10);
  /* The tab's filter panel (behind More Filters in the toolbar above the
     pills), its row selection, and the bulk revoke that acts on it. */
  const [showInviteStatusFilters, setShowInviteStatusFilters] = useState(false);
  /* Its More Filters popup edits a copy (column filters + status + Invited
     dates), taken when it opens: Apply writes it back, closing drops it. */
  const inviteStatusFilterValues = {
    ...inviteStatusColumnFilters,
    status: inviteStatusFilters.status,
    dateFrom: inviteStatusFilters.dateFrom,
    dateTo: inviteStatusFilters.dateTo,
  };
  const [inviteStatusDraftState, setInviteStatusDraft] = useState<typeof inviteStatusFilterValues | null>(null);
  const inviteStatusDraft = inviteStatusDraftState ?? inviteStatusFilterValues;
  const updateInviteStatusDraft = (patch: Partial<typeof inviteStatusFilterValues>) =>
    setInviteStatusDraft((prev) => ({ ...(prev ?? inviteStatusFilterValues), ...patch }));
  const [selectedStatusInviteIds, setSelectedStatusInviteIds] = useState<Set<string>>(new Set());
  const [statusBulkRevokeOpen, setStatusBulkRevokeOpen] = useState(false);
  const [statusBulkResendOpen, setStatusBulkResendOpen] = useState(false);
  const [isStatusBulkResending, setIsStatusBulkResending] = useState(false);
  // The tab's Actions (N) menu: Export (format + columns popup) and Download
  // PDF Reports, beside the Resend / Revoke confirms above.
  const [showStatusExportModal, setShowStatusExportModal] = useState(false);
  const [statusExportFormat, setStatusExportFormat] = useState<'csv' | 'xls'>('csv');
  const [downloadingStatusPdfs, setDownloadingStatusPdfs] = useState<{ done: number; total: number } | null>(null);
  /* Invitation Status' Download PDF Reports asks first (the Resume Database
     ZIP's confirm); the progress runs in a toast. */
  const [confirmStatusPdfsOpen, setConfirmStatusPdfsOpen] = useState(false);

  // 3-dot menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  /* ⋯ View Progress: the interview version whose invite sends are shown. */
  const [progressFor, setProgressFor] = useState<AIInterviewResponse | null>(null);
  /* Which row has its JD version history open — one at a time, keyed by config
     id, exactly as the Assessments Job List holds its own. Persisted with the
     rest of the list state below so coming back from an interview page finds
     the panel as it was left, which is what that list does. */
  const [openVersionsFor, setOpenVersionsFor] = useState<string | null>(null);
  /** Completed-session count per interview config — filled when its job's
   *  versions are opened (see the effect beside `interviewVersionRows`). */
  const [completedCounts, setCompletedCounts] = useState<Record<string, number>>({});
  /* Invitation totals per interview, from the same unfiltered invitations
     summary the Track popup reads — the list's `invitations_count` can drift
     from it, so the job row and version rows prefer this once it lands. */
  const [invitationTotals, setInvitationTotals] = useState<Record<string, number>>({});
  const completedCountsRequested = useRef<Set<string>>(new Set());
  /* Per-interview request generation for those two counts. An invite action
     invalidates them (below); a response to a request made before that is
     dropped, so an older answer can't land after — and overwrite — a newer one. */
  const inviteCountsGenRef = useRef<Map<string, number>>(new Map());
  /* Bumped on invalidation so the effects that request the visible rows'
     counts run again even when nothing else about the page changed. */
  const [inviteCountsTick, setInviteCountsTick] = useState(0);
  /** Re-fetch Invitations Sent / Completed after something changed them (a
   *  send, resend, revoke, or Refresh). Without this an interview's counts
   *  were fetched once per mount and stayed frozen at that first answer. The
   *  figures on screen stay until the new ones land. */
  const invalidateInviteCounts = useCallback(() => {
    for (const id of completedCountsRequested.current) {
      inviteCountsGenRef.current.set(id, (inviteCountsGenRef.current.get(id) ?? 0) + 1);
    }
    completedCountsRequested.current.clear();
    setInviteCountsTick((n) => n + 1);
  }, []);
  /* The chosen interview version, one per job, exactly as the Assessments Job
     List holds its own pick (`selectedAssessmentVersionByJob`): the panel's
     radio group already enforces "one at a time" in the markup, and keying the
     answer by `jd_id` here makes it a property of the state too, so a pick under
     one job never bleeds into another. Keyed by the config's own JD row id, the
     same id the version rows are joined on. */
  /* Which job versions have their Interview Versions table open (View
     Interview), per job — held here, not in the panel, so it survives a trip
     to an interview's page and back (same as the Assessments Job List). */
  const [expandedJobVersionsByJob, setExpandedJobVersionsByJob] = useState<Record<string, number[]>>({});
  const [selectedInterviewVersionByJob, setSelectedInterviewVersionByJob] =
    useState<Record<string, string>>({});
  /* The job version details popup, same `JDVersionHistoryModal` the
     Assessments Job List opens from its panel's header eye and per-version
     eye — wired here so the AI Interview panel gets the same two controls. */
  const [jobDetailsPopup, setJobDetailsPopup] = useState<{
    jdId: string;
    jdTitle: string;
    versionNumber: number | null;
  } | null>(null);
  const openJobDetails = (jdId: string, jdTitle: string, versionNumber: number | null = null) =>
    setJobDetailsPopup({ jdId, jdTitle, versionNumber });
  /* The job lineage behind that panel — the shared hook the Assessments list,
     Job Openings and Resume Scoring all read, so the version rows here are the
     same rows those pages show, fetched once per job and cached per mount. */
  const jdLineage = useJobVersionLineage();
  // Whether the action menu should open UPWARD (flip) — set when there isn't
  // enough room below the trigger (last cards / near the viewport bottom) so the
  // menu isn't clipped off-screen.
  const [menuDropUp, setMenuDropUp] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  /* The version-history Actions column carries the SAME compact 3-dot menu the
     Assessment page's version panel uses, and for the same reason it is
     portalled to <body>: that menu's cell sits inside the panel table's
     `overflow-x-auto` box, and overflow clipping is not something z-index can
     escape — an in-flow dropdown would be sliced off at the column edge. The
     menu is placed from the trigger's own viewport rect (`menuAnchor`), and its
     own ref (`versionMenuRef`) keeps the shared click-outside handler from
     treating a click inside the portalled menu as a click outside it. */
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; bottom: number; right: number } | null>(null);
  const versionMenuRef = useRef<HTMLDivElement>(null);

  // Quota — AIU units from the shared QuotaContext (same fetch as the header;
  // Assessments uses the same hook for AS units).
  const { availableUnits, totalUnits, isUnlimited, isActivePlan: isAiuPlanActive } = useModuleQuota('AIU');

  const [settingsDuration, setSettingsDuration] = useState(30);
  const [settingsLanguage, setSettingsLanguage] = useState('English (US)');
  const [settingsAutoRecord, setSettingsAutoRecord] = useState(true);
  const [settingsReminders, setSettingsReminders] = useState(true);
  const [settingsSentiment, setSettingsSentiment] = useState(true);
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'proctoring' | 'activity'>('general');

  const [proctoringEnabled, setProctoringEnabled] = useState(false);
  const [proctoringSettings, setProctoringSettings] = useState({
    webcam_monitoring: false,
    screen_recording: false,
    tab_switch_detection: true,
    copy_paste_prevention: true,
    browser_lockdown: false,
    ai_cheating_prevention: false,
    max_tab_switches: 3,
    max_violations: 5,
    violation_low_threshold: 3,
    violation_medium_threshold: 8,
  });
  const [proctoringLoading, setProctoringLoading] = useState(false);

  /* Audit trail: the Activity Logs tab (AIInterviewAuditTrail) loads its own
     page. This page used to fetch the same trail again (page_size 50) into
     state nothing rendered — two requests on every open. */

  const [processingSessions, setProcessingSessions] = useState<AIInterviewResponse[]>([]);
  const [processingLoading, setProcessingLoading] = useState(false);

  // Archive / delete confirms — each its own dedicated dialog so the
  // warning gets the richer, purpose-built treatment rather than a generic
  // title+message box.
  const [archiveTarget, setArchiveTarget] = useState<AIInterviewResponse | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AIInterviewResponse | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  /* Version History's eye icon — a read-only "Review & Publish" peek at that
     one version, not a navigation away from the list. `version` is display-
     only, carried along since the panel already derived it for the row. */
  const [reviewPreviewTarget, setReviewPreviewTarget] = useState<{ id: string; version?: number } | null>(null);

  /* Shared search/filter toolbar slot, above the tab pills. All-Interviews,
     Candidate Results and Activity Logs each own their own search fields, but
     portal their toolbar into this one DOM node instead of rendering it
     inline in their own body — so every tab's toolbar sits in the exact same
     spot (title → search/filter → tab pills), matching the Resume Scoring
     page's layout, rather than drifting per tab. State, not a plain ref: a
     portal needs the node to already be mounted to target it, and a ref alone
     doesn't re-render this component when it first attaches. */
  const [toolbarSlotEl, setToolbarSlotEl] = useState<HTMLDivElement | null>(null);
  /* The pill row's Select all slot (as on Assessments): the tab on screen —
     All Interviews / Active / Draft / Archived / Results / Invitation Status —
     draws its own Select all there. */
  const [selectAllSlotEl, setSelectAllSlotEl] = useState<HTMLDivElement | null>(null);
  const sortSlotEl = useListSortSlot(toolbarSlotEl);
  // Beside Refresh in the pill row: the All Interviews table portals its
  // Clear Sort button here.
  const [sortActionSlotEl, setSortActionSlotEl] = useState<HTMLSpanElement | null>(null);
  /* The line under the tab pills: each tab's Actions (N) + Clear portal into
     it while rows are ticked. */

  /* Bumped after a change that needs a refetch; the three
     tabs that manage their own data (AllInterviewsTable, AIInterviewCandidateResults,
     AIInterviewAuditTrail) each watch it via their own `refreshSignal` prop,
     while the tabs this component itself owns refetch their own lists. */
  const [refreshSignal, setRefreshSignal] = useState(0);

  /* Every live config, pages of CONFIG_FETCH_PAGE_SIZE. Through the shared
     list cache (lib/utils/listCache), so a visit soon after another one shares
     its read; `fresh` (every load after the first) always asks the server. */
  const loadAllConfigs = useCallback(async (fresh: boolean): Promise<AIInterviewResponse[]> => {
    return cachedList(
      listCacheKey('ai-configs|page-loop', { page_size: CONFIG_FETCH_PAGE_SIZE, compact: true }),
      async () => {
        const firstPage = await aiInterviewService.listConfigs({
          page: 1,
          page_size: CONFIG_FETCH_PAGE_SIZE,
          compact: true,
        });
        if (firstPage.total <= firstPage.items.length) {
          return firstPage.items;
        }

        const totalPages = Math.max(
          1,
          firstPage.total_pages || Math.ceil(firstPage.total / CONFIG_FETCH_PAGE_SIZE),
        );

        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            aiInterviewService.listConfigs({
              page: index + 2,
              page_size: CONFIG_FETCH_PAGE_SIZE,
              compact: true,
            })
          )
        );

        return [
          ...firstPage.items,
          ...remainingPages.flatMap((page) => page.items),
        ];
      },
      { fresh },
    );
  }, []);

  /* Bumped by every loadArchivedConfigs run — tab switches, Refresh and the
     row actions all call it, and an older response landing last must not
     overwrite a newer list. */
  const archivedSeqRef = useRef(0);
  /* When the archived list was last loaded, so a tab click does not download it
     all again (and re-render everything built on it) when it is seconds old. */
  const archivedLoadedAtRef = useRef(0);
  /* `fresh: false` only from the first loadData — it may share a recent read
     (lib/utils/listCache); tab clicks, Refresh and row actions ask the server. */
  const loadArchivedConfigs = useCallback(async ({ fresh = true }: { fresh?: boolean } = {}) => {
    if (!fullConfigListNeededRef.current) return;
    const seq = ++archivedSeqRef.current;
    try {
      const items = await aiInterviewService.listAllConfigRows({ status: 'archived' }, fresh ? { fresh } : { reuseRecent: true });
      if (seq !== archivedSeqRef.current) return;
      setArchivedConfigs(items);
      archivedLoadedAtRef.current = Date.now();
    } catch (error) {
      console.error('Failed to load archived configs:', error);
    }
  }, []);

  /* Bumped by every loadData run, so overlapping runs (a row action's refresh
     landing beside a Refresh click) apply only the newest one's results. */
  /* Every interview, live + archived, deduped — what the flat tables can draw
     at once instead of asking for the same list again. Withheld until the first
     load is done so a table never seeds from a half-loaded page. */
  const tableSeedConfigs = useMemo(() => {
    if (loading) return undefined;
    const seen = new Set(configs.map((c) => c.id));
    return [...configs, ...archivedConfigs.filter((a) => !seen.has(a.id))];
  }, [loading, configs, archivedConfigs]);
  const loadDataSeqRef = useRef(0);
  /* Set once the first load has finished. Only that load shows the full-page
     skeleton: later runs are refreshes after a send / revoke / publish etc.,
     and swapping the page for the skeleton then unmounted every open popup
     and dropped the list's scroll. */
  const hasLoadedRef = useRef(false);
  const loadData = useCallback(async (): Promise<void> => {
    const seq = ++loadDataSeqRef.current;
    const isStale = () => seq !== loadDataSeqRef.current;
    const firstLoad = !hasLoadedRef.current;
    /* The first load brings the archived configs in the same pass, so Total
       Jobs / Total Interviews appear once with archived included instead of
       showing the live-only figure and then jumping when they land. */
    const archivedLoad = firstLoad ? loadArchivedConfigs({ fresh: false }) : null;
    if (!fullConfigListNeededRef.current) {
      /* Server-paged tab: the cards come from /configs/stats and the rows from
         the paged list; nothing here downloads every config. A change re-reads
         the jobs on screen (their versions feed the row menus). */
      try {
        const value = await aiInterviewService.getConfigStats({ reuseRecent: firstLoad });
        if (isStale()) return;
        setStats(value);
        setInterviewedCount(typeof value.interview_sessions === 'number' ? value.interview_sessions : null);
      } catch (error) {
        console.error('Failed to load AI interview stats:', error);
      } finally {
        /* A refresh re-reads the jobs on screen; the first load needs not —
           the page brings them (include=job_versions) as it lands. */
        if (!firstLoad) {
          loadedConfigJobsRef.current.clear();
          setVisibleJobsReloadTick((n) => n + 1);
        }
        if (!isStale()) {
          hasLoadedRef.current = true;
          setLoading(false);
        }
      }
      return;
    }
    try {
      // Remembered data already on screen: refresh quietly, no skeleton.
      if (firstLoad && remembered === null) setLoading(true);
      /* The stats and the interviewed count do not depend on the config list,
         so they are asked for NOW, beside it, instead of one after another
         behind it (three serial round trips before the page could settle). */
      const statsRequest = aiInterviewService.getConfigStats({ reuseRecent: firstLoad }).then(
        (value) => ({ ok: true as const, value }),
        (error) => ({ ok: false as const, error }),
      );

      let configItems: AIInterviewResponse[] = [];
      try {
        // Only the first load may share a recent read; every later run is a
        // refresh (after a change, Refresh, a job status change) and asks the server.
        configItems = await loadAllConfigs(!firstLoad);
      } catch (firstError) {
        // Retry once: this avoids a rare auth-refresh race where one concurrent
        // request refreshes the token and the sibling request needs one more hit.
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        configItems = await loadAllConfigs(true);
      }
      if (isStale()) return;
      setConfigs(configItems);
      setConfigsLoadError(null);

      const statsRes = await statsRequest;
      if (isStale()) return;
      if (statsRes.ok) setStats(statsRes.value);
      else console.error('Failed to load AI interview stats:', (statsRes as { error?: unknown }).error);

      /* Finished interviews (completed + terminated) come with the stats
         (`interview_sessions`) — no separate list read for one total. */
      setInterviewedCount(statsRes.ok && typeof statsRes.value.interview_sessions === 'number'
        ? statsRes.value.interview_sessions
        : null);
    } catch (error) {
      if (isStale()) return;
      // A failed refresh keeps the list already on screen; only a failed
      // first load has nothing to keep.
      if (firstLoad) setConfigs([]);
      setConfigsLoadError(error);
      if (error instanceof Error) {
        console.error('Failed to load AI interview configs:', error);
        showErrorToast(error, "Couldn't load AI interviews", { id: 'ai-interviews-load', retry: () => loadData() });
      } else {
        console.error('Failed to load AI interview data:', error);
        showErrorToast(error, "Couldn't load AI interviews", { id: 'ai-interviews-load', retry: () => loadData() });
      }
    } finally {
      if (archivedLoad) await archivedLoad;
      // A stale run leaves the skeleton to the run that replaced it.
      if (!isStale()) {
        hasLoadedRef.current = true;
        setLoading(false);
      }
    }
  }, [loadAllConfigs, loadArchivedConfigs, remembered]);

  /* The job badge reads each config's `jd_status`, which only arrives with the
     config list — so a job disabled / archived / re-enabled anywhere (this
     tab or another tab: at once; tab visible again or another user's change:
     throttled, see useJobStatusRefresh) quietly re-reads the list. The All
     Interviews table owns its rows and keeps them live itself.
     No 60s poll (`pollMs: 0`): on the full-list tabs each tick re-downloaded
     every config (live + archived, page_size 10000) while the page sat idle.
     A change made here or in another tab still refreshes at once, and coming
     back to the browser tab refreshes (throttled). */
  useJobStatusRefresh(() => {
    if (!hasLoadedRef.current) return;
    loadData();
    loadArchivedConfigs();
  }, { pollMs: 0 });

  const loadSettings = useCallback(async () => {
    try {
      const settingsRes = await aiInterviewService.getSettings();
      setSettings(settingsRes);
      setSettingsDuration(settingsRes.default_duration);
      setSettingsLanguage(settingsRes.ai_voice_language);
      setSettingsAutoRecord(settingsRes.auto_record);
      setSettingsReminders(settingsRes.send_reminders);
      setSettingsSentiment(settingsRes.ai_sentiment_analysis);
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }, []);

  const loadProcessingSessions = useCallback(async (): Promise<void> => {
    setProcessingLoading(true);
    try {
      const result = await fetchAllRows((page_size, page) => aiInterviewService.list({ status: 'in_progress', page_size, page, compact: true }));
      setProcessingSessions(result.items);
    } catch (error) {
      console.error('Failed to load processing sessions:', error);
      showErrorToast(error, "Couldn't load interviews in progress", { id: 'ai-interviews-processing-load', retry: () => loadProcessingSessions() });
    } finally {
      setProcessingLoading(false);
    }
  }, []);

  const loadInvitationOverview = useCallback(async (configId: string) => {
    const seq = ++overviewSeqRef.current;
    try {
      /* Three calls, all page_size 1 — the list endpoint returns aggregate counts
         for completed/in_progress/terminated/cancelled but not for `invited` or
         `revoked`. Deriving either as "total minus the rest" would have made that
         card disagree with the rows it filters to: the remainder also holds
         expired and system_check sessions. Asking the endpoint for each bucket
         directly keeps the numbers and the filtered table in step. */
      // A job-wide tracker sums the same four calls over each of its interviews.
      const ids = trackerScopeFor(configId)?.map((entry) => entry.config.id) ?? [configId];
      /* ONE request for every interview in scope (GET /ai-interview/
         invitation-overview) — it used to be four page_size=1 calls PER
         config. Same buckets, counted by the server per status. */
      const overview = await aiInterviewService.getInvitationOverview(ids);
      if (seq !== overviewSeqRef.current) return;
      const rows = ids.map((id) => overview[id]).filter(Boolean);
      const sum = (pick: (o: (typeof rows)[number]) => number | undefined) =>
        rows.reduce((acc, o) => acc + (pick(o) || 0), 0);
      setInvitationOverview({
        total: sum((o) => o.total),
        invited: sum((o) => o.invited),
        completed: sum((o) => o.completed),
        inProgress: sum((o) => o.in_progress),
        terminated: sum((o) => o.terminated),
        cancelled: sum((o) => o.cancelled),
        revoked: sum((o) => o.revoked),
        expired: sum((o) => o.expired),
      });
    } catch (error) {
      /* Keep the last good numbers (or the placeholder): zeroing every card
         on a failed fetch — the silent 15s poll included — read as "all
         invitations gone" until the next poll happened to succeed. */
      console.error('Failed to load invitation overview:', error);
    }
  }, []);

  const loadInvitations = useCallback(async (configId: string, page: number, filters: InviteFilterState, source = '', resultFilter = '', silent = false): Promise<void> => {
    const seq = ++invitationsSeqRef.current;
    const isStale = () => seq !== invitationsSeqRef.current;
    if (!silent) setLoadingInvitations(true);
    try {
      /* Source (email / resume) and Result (the Score column's Pass / Fail)
         have no server-side filter, so with either set the whole matching
         list is fetched and filtered and paged here —
         filtering only the current server page would leave the page count
         and "Showing X of Y" describing rows that are not there. */
      /* Job-wide tracker: each interview's matching rows (narrowed to the
         chosen job / interview version), stamped with their versions, merged
         newest-sent first, then filtered and paged here — the same client-side
         path as Source / Result below, across several configs. */
      const scope = trackerScopeFor(configId);
      if (scope) {
        const { job, interview } = trackerVersionFiltersRef.current;
        const targets = scope.filter((entry) =>
          (!job || String(entry.jobVersion) === job) && (!interview || String(entry.interviewVersion) === interview));
        const lists = await Promise.all(targets.map((entry) =>
          aiInterviewService.getConfigInvitations(entry.config.id, {
            search: filters.search.trim() || undefined,
            status: filters.status !== 'all' ? filters.status : undefined,
            invite_date_from: filters.dateFrom || undefined,
            invite_date_to: filters.dateTo || undefined,
            page: 1,
            page_size: 1000,
          }).then((res) => (res.items || []).map((inv: any) => ({
            ...inv,
            _jd_version: entry.jobVersion,
            _interview_version: entry.interviewVersion,
          })))));
        if (isStale()) return;
        const sentAt = (inv: any) => new Date(inv.invitation_sent_at || inv.created_at || 0).getTime();
        const matching = lists.flat()
          .filter((inv: any) =>
            (!source || inv.invite_source === source) && matchesInviteResultFilter(inv, displayInviteScore(inv), resultFilter))
          .sort((a: any, b: any) => sentAt(b) - sentAt(a));
        const totalPages = Math.max(1, Math.ceil(matching.length / INVITATION_PAGE_SIZE));
        const safePage = Math.min(page, totalPages);
        setInvitations(matching.slice((safePage - 1) * INVITATION_PAGE_SIZE, safePage * INVITATION_PAGE_SIZE));
        setInvitationTotal(matching.length);
        setInvitationTotalPages(totalPages);
        if (safePage !== page) setInvitationPage(safePage);
        return;
      }
      if (source || resultFilter) {
        const all = await aiInterviewService.getConfigInvitations(configId, {
          search: filters.search.trim() || undefined,
          status: filters.status !== 'all' ? filters.status : undefined,
          invite_date_from: filters.dateFrom || undefined,
          invite_date_to: filters.dateTo || undefined,
          page: 1,
          page_size: 1000,
        });
        if (isStale()) return;
        const matching = (all.items || []).filter((inv: any) =>
          (!source || inv.invite_source === source) && matchesInviteResultFilter(inv, displayInviteScore(inv), resultFilter));
        const totalPages = Math.max(1, Math.ceil(matching.length / INVITATION_PAGE_SIZE));
        const safePage = Math.min(page, totalPages);
        setInvitations(matching.slice((safePage - 1) * INVITATION_PAGE_SIZE, safePage * INVITATION_PAGE_SIZE));
        setInvitationTotal(matching.length);
        setInvitationTotalPages(totalPages);
        if (safePage !== page) setInvitationPage(safePage);
        return;
      }
      const result = await aiInterviewService.getConfigInvitations(configId, {
        search: filters.search.trim() || undefined,
        status: filters.status !== 'all' ? filters.status : undefined,
        invite_date_from: filters.dateFrom || undefined,
        invite_date_to: filters.dateTo || undefined,
        page,
        page_size: INVITATION_PAGE_SIZE,
        /* Deliberately NOT compact. The compact payload drops `ai_evaluation`,
           and the Score column reads the Match Score out of it — without the
           evaluation every row fell through to a different field and showed a
           number that disagreed with the candidate's Evaluation Report. The
           two count-only calls in loadInvitationOverview stay compact: they
           ask for page_size 1 and use nothing but the totals.
           The Job Details tracker has always fetched these rows non-compact,
           which is why its Score column was already right. */
      });
      if (isStale()) return;
      setInvitations(result.items);
      setInvitationTotal(result.total);
      setInvitationTotalPages(Math.max(1, result.total_pages || 1));
      if (result.items.length === 0 && result.total > 0 && page > 1) {
        setInvitationPage((current) => Math.min(current - 1, Math.max(1, result.total_pages || 1)));
      }
    } catch (error) {
      if (isStale()) return;
      console.error('Failed to load invitations:', error);
      if (!silent) showErrorToast(error, "Couldn't load invitations", { id: 'ai-interview-invitations-load', retry: () => loadInvitations(configId, page, filters, source, resultFilter) });
    } finally {
      /* Cleared by the latest run, silent or not: a poll that superseded a
         visible load must still end that load's spinner. */
      if (!isStale()) setLoadingInvitations(false);
    }
  }, []);

  // Shared refetch used after Resend/Revoke/Edit so the list + stat cards
  // reflect the new status immediately.
  const refreshInvitationsView = useCallback(async (configId: string) => {
    await Promise.all([
      loadInvitations(configId, invitationPage, inviteFilters, trackerSourceFilter, trackerResultFilter),
      loadInvitationOverview(configId),
    ]);
  }, [loadInvitations, loadInvitationOverview, invitationPage, inviteFilters, trackerSourceFilter, trackerResultFilter]);

  /* Invitation Status tab — ONE page from GET /ai-interview/all-invitations,
     filtered / sorted / paged on the server (it used to download every
     invitation with page_size=5000 plus every config, and filter in the
     browser). The first request of a load also asks for the seven cards
     (over the whole set, as before) and the filter options. Rows carry their
     job / version labels and jd_status, so this tab needs no config list. */
  const inviteStatusQueryRef = useRef<AllInvitationsQuery>({ page: 1, page_size: 10 });
  const loadAllInviteStatuses = useCallback(async (silentRequested = false) => {
    /* With rows already on screen a reload is a refresh, not a first load: no
       skeleton, and a failure keeps what is shown (the poll's rules). */
    const silent = silentRequested || inviteStatusRowsRef.current.length > 0;
    const startedAt = performance.now();
    const seq = ++inviteStatusSeqRef.current;
    const isStale = () => seq !== inviteStatusSeqRef.current;
    if (!silent) setIsLoadingInviteStatus(true);
    if (!silent) setInviteStatusError(null);
    try {
      const res = await aiInterviewService.listAllInvitationsPage({ ...inviteStatusQueryRef.current, include_stats: true });
      if (isStale()) return;
      const rows = res.items ?? [];
      rows.forEach((row: any) => inviteStatusRowCacheRef.current.set(row.id, row));
      setInviteStatusRows(rows);
      setInviteStatusTotal(res.total ?? rows.length);
      if (res.stats) setInviteStatusStats(res.stats);
      if (res.filter_options) setInviteStatusOptions(res.filter_options);
      writeListSnapshot('ai-invite-status:page', {
        rows, total: res.total ?? rows.length, stats: res.stats ?? null, options: res.filter_options ?? null,
      });
      perfNote('AI Interviews / Invitation Status — loaded', startedAt);
      // A page past the end (rows removed meanwhile): step back to the last one.
      const lastPage = Math.max(1, res.total_pages || 1);
      if (rows.length === 0 && (res.total ?? 0) > 0 && inviteStatusQueryRef.current.page > lastPage) {
        setInviteStatusPage(lastPage);
      }
    } catch (err: any) {
      if (silent || isStale()) return;
      console.error('Failed to load invitation statuses:', err);
      setInviteStatusError(err?.message || 'Failed to load invitation statuses');
      setInviteStatusRows([]);
    } finally {
      /* Cleared by the latest run, silent or not: a poll that superseded a
         visible load must still end that load's spinner. */
      if (!isStale()) {
        setIsLoadingInviteStatus(false);
        setInviteStatusSettled(true);
      }
    }
  }, []);

  /* Candidates open, start and finish on their own — poll quietly so the tab
     doesn't need a page refresh. Paused while the browser tab is hidden. */
  useTrackerPoll(activeTab === 'invitation-status', () => loadAllInviteStatuses(true));

  /* The search box is debounced so typing sends one request, not one per key. */
  const inviteStatusSearchDebounced = useDebounce(inviteStatusFilters.search, 300);

  /* The request for what is on screen; a change (page, size, filter, sort,
     opening the tab) loads that page. */
  const inviteStatusQueryKey = JSON.stringify({
    page: inviteStatusPage,
    page_size: inviteStatusItemsPerPage,
    search: inviteStatusSearchDebounced.trim() || undefined,
    status: inviteStatusFilters.status !== 'all' ? inviteStatusFilters.status : undefined,
    invite_date_from: inviteStatusFilters.dateFrom || undefined,
    invite_date_to: inviteStatusFilters.dateTo || undefined,
    job: inviteStatusColumnFilters.job || undefined,
    jd_version: inviteStatusColumnFilters.jobVersion || undefined,
    interview_version: inviteStatusColumnFilters.interviewVersion || undefined,
    invite_source: inviteStatusColumnFilters.inviteSource || undefined,
    result: inviteStatusColumnFilters.result || undefined,
    score_min: scoreParam(inviteStatusColumnFilters.scoreMin),
    score_max: scoreParam(inviteStatusColumnFilters.scoreMax),
    sort_dir: sortBy === 'oldest' ? 'asc' : undefined,
  });
  inviteStatusQueryRef.current = JSON.parse(inviteStatusQueryKey);
  useEffect(() => {
    if (activeTab === 'invitation-status') void loadAllInviteStatuses();
  }, [activeTab, inviteStatusQueryKey, loadAllInviteStatuses]);

  /* Shared by the Resend/Revoke/Edit confirms below: both the single-config
     popup (viewInvitationsConfig) and this tab can be the thing on screen
     when one of those actions completes, and each refreshes its own view. */
  const refreshAfterInviteAction = useCallback(async (configId?: string) => {
    if (activeTab === 'invitation-status') await loadAllInviteStatuses();
    // The interview cards/tables carry invite counts too — refresh them with it.
    invalidateInviteCounts();
    await loadData();
    setRefreshSignal((n) => n + 1);
  }, [viewInvitationsConfig, refreshInvitationsView, activeTab, loadAllInviteStatuses, loadData, invalidateInviteCounts]);

  /* The popup lives in the dashboard-level provider, so its onSent runs after
     this page may have re-rendered — read the latest refreshers via a ref. */
  const inviteSentRefreshRef = useRef<() => void>(() => {});
  inviteSentRefreshRef.current = () => {
    invalidateInviteCounts();
    loadData();
    if (activeTab === 'invitation-status') loadAllInviteStatuses(true);
    setRefreshSignal((n) => n + 1);
  };
  /* onSent runs when a send is only queued; the invites go out in the
     background. Re-read the same way as they actually go out (and once more
     when the send finishes), so Invitations Sent moves without a reload. */
  useBackgroundWorkRefresh(() => inviteSentRefreshRef.current(), ['invite']);

  /** Open THE invite popup. With a config: that job + that interview version
   *  (version cards hidden). Without: the popup's own picker of every
   *  published AI interview. `returnToTracker` reopens the Candidate
   *  Invitations popup on close (the "Invite More" round trip). */
  const openInterviewInvite = useCallback((config?: AIInterviewResponse | null, returnToTracker = false, chooseVersion = false) => {
    openInvite({
      kind: 'interview',
      job: config?.jd_id
        ? {
            jdId: config.jd_id,
            jdTitle: config.jd_title || config.position || '',
            jdCode: config.jd_short_id,
            versionNumber: config.jd_version,
            status: isJdDisabled(config.jd_status) ? 'Disabled' : config.jd_status,
          }
        : undefined,
      // chooseVersion: open on step 1 (Select AI interview version), not this version.
      versionId: chooseVersion ? undefined : config?.id,
      onSent: () => inviteSentRefreshRef.current(),
      /* Back from the tracker's Invite More: the tracker comes back with the
         filters, search and page it was left on (its saved view). */
      onClose: returnToTracker && config ? () => { setTrackerRestoreView(true); setViewInvitationsConfig(config); } : undefined,
    });
  }, [openInvite]);

  /* Manual Refresh in the tracking popup — same refetch the row actions use,
     in place with no page reload. Guarded so rapid clicks (or a click while
     the popup's own load is still in flight) can't stack duplicate API calls. */
  const handleRefreshInvitations = async () => {
    if (!viewInvitationsConfig || isRefreshingInvites || loadingInvitations) return;
    setIsRefreshingInvites(true);
    try {
      /* The dialog holds the height it had for the whole request - see
         `useDialogHeightLock`. The rows staying mounted underneath (the veil
         in the body, below) is the other half of it; the pin alone would have
         nothing to hold up once released. */
      await invitesHeightLock.run(() => refreshInvitationsView(viewInvitationsConfig.id));
    } finally {
      setIsRefreshingInvites(false);
    }
  };

  const loadProctoringSettings = useCallback(async () => {
    setProctoringLoading(true);
    try {
      const { proctoringService } = await import('@/lib/services/proctoringService');
      const settings = await proctoringService.getSettings();
      setProctoringEnabled(settings.proctoring_enabled ?? false);
      setProctoringSettings({
        webcam_monitoring: settings.webcam_monitoring ?? false,
        screen_recording: settings.screen_recording ?? false,
        tab_switch_detection: settings.tab_switch_detection ?? true,
        copy_paste_prevention: settings.copy_paste_blocking ?? true,
        browser_lockdown: settings.browser_lockdown ?? false,
        ai_cheating_prevention: settings.ai_cheating_prevention ?? false,
        max_tab_switches: settings.max_tab_switches ?? 3,
        max_violations: settings.max_violations_before_flag ?? 5,
        violation_low_threshold: settings.violation_low_threshold ?? 3,
        violation_medium_threshold: settings.violation_medium_threshold ?? 8,
      });
    } catch (error) {
      console.error('Failed to load proctoring settings:', error);
    } finally {
      setProctoringLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Restore/persist the list's view state + scroll position so returning from
  // an Interview Details page lands the user exactly where they left off.
  // Re-detect the scroll container when the two-step view flips (its height
  // changes drastically between the cards overview and the list).
  const rootRef = useScrollRestoration('ai-interviews', !loading, [pageView]);
  /* True from the render carrying the restored tab / filters / page: the
     server-paged Total Jobs list waits for it, so landing fetches its page
     once with the restored state rather than with the defaults and again. */
  const listStateRestored = useListStatePersistence(
    'ai-interviews',
    { activeTab, invitedOnly, modeFilter, statusFilter, searchQuery, sortBy,
      creatorFilter, dateFilter, customDateFrom, customDateTo, jobCountFilters,
      configListPage, configListItemsPerPage, processingPage, processingItemsPerPage,
      openVersionsFor, expandedJobVersionsByJob,
      // Invitation Status tab — its page, page size and filters, so coming
      // back from a candidate or job lands on the same page, not page 1.
      inviteStatusPage, inviteStatusItemsPerPage, inviteStatusFilters, inviteStatusColumnFilters,
      // Settings tab's General / Proctoring sub-tab.
      settingsSubTab,
      listDisplayMode,
      // The cards<->list drill-in. Without it the tab, filters and page were
      // all restored but pageView fell back to 'cards', so returning from an
      // interview page showed only the stat tiles — the list looked gone.
      pageView },
    (s) => {
      /* The values this restore is about to apply to the page-reset effect's
         dependencies — that effect skips the one change they cause, so the
         restored page survives (it used to be reset to 1 straight away). */
      const restoredKey = listFilterKey({
        activeTab: restorableTab(s.activeTab) ?? activeTab,
        invitedOnly: typeof s.invitedOnly === 'boolean' ? s.invitedOnly : invitedOnly,
        modeFilter: typeof s.modeFilter === 'string' ? s.modeFilter : modeFilter,
        statusFilter: typeof s.statusFilter === 'string' ? s.statusFilter : statusFilter,
        searchQuery: typeof s.searchQuery === 'string' ? s.searchQuery : searchQuery,
        sortBy: typeof s.sortBy === 'string' ? s.sortBy : sortBy,
        creatorFilter: typeof s.creatorFilter === 'string' ? s.creatorFilter : creatorFilter,
        dateFilter: typeof s.dateFilter === 'string' ? s.dateFilter : dateFilter,
        customDateFrom: typeof s.customDateFrom === 'string' ? s.customDateFrom : customDateFrom,
        customDateTo: typeof s.customDateTo === 'string' ? s.customDateTo : customDateTo,
        jobCountFilters: restoredJobCountFilters(s.jobCountFilters) ?? jobCountFilters,
      });
      // Only when the restore changes one of them — otherwise no render
      // follows to consume the skip, and it would swallow a real change.
      const currentKey = listFilterKey({ activeTab, invitedOnly, modeFilter, statusFilter, searchQuery, sortBy, creatorFilter, dateFilter, customDateFrom, customDateTo, jobCountFilters });
      restoredListKeyRef.current = restoredKey !== currentKey ? restoredKey : null;
      if (s.pageView === 'list') setPageView(s.pageView);
      if ((s.listDisplayMode === 'list' || s.listDisplayMode === 'grid') && !isPhoneWidth()) setListDisplayMode(s.listDisplayMode);
      // A tab without a pill ('consent', 'completed') is never restored onto.
      const restoredTab = restorableTab(s.activeTab);
      if (restoredTab) setActiveTab(restoredTab);
      if (typeof s.invitedOnly === 'boolean') setInvitedOnly(s.invitedOnly);
      if (typeof s.openVersionsFor === 'string') setOpenVersionsFor(s.openVersionsFor);
      if (s.expandedJobVersionsByJob && typeof s.expandedJobVersionsByJob === 'object') {
        const restored: Record<string, number[]> = {};
        for (const [jdId, versions] of Object.entries(s.expandedJobVersionsByJob as Record<string, unknown>)) {
          if (Array.isArray(versions)) restored[jdId] = versions.filter((v): v is number => typeof v === 'number');
        }
        setExpandedJobVersionsByJob(restored);
      }
      if (typeof s.modeFilter === 'string') setModeFilter(s.modeFilter as typeof modeFilter);
      if (typeof s.statusFilter === 'string') setStatusFilter(s.statusFilter as typeof statusFilter);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.sortBy === 'string') setSortBy(s.sortBy as typeof sortBy);
      if (typeof s.creatorFilter === 'string') setCreatorFilter(s.creatorFilter);
      if (typeof s.dateFilter === 'string') setDateFilter(s.dateFilter as DateFilterKey);
      if (typeof s.customDateFrom === 'string') setCustomDateFrom(s.customDateFrom);
      if (typeof s.customDateTo === 'string') setCustomDateTo(s.customDateTo);
      const restoredCounts = restoredJobCountFilters(s.jobCountFilters);
      if (restoredCounts) setJobCountFilters(restoredCounts);
      if (typeof s.configListPage === 'number') setConfigListPage(s.configListPage);
      if (typeof s.configListItemsPerPage === 'number') setConfigListItemsPerPage(s.configListItemsPerPage);
      if (typeof s.processingPage === 'number') setProcessingPage(s.processingPage);
      if (typeof s.processingItemsPerPage === 'number') setProcessingItemsPerPage(s.processingItemsPerPage);
      if (s.inviteStatusFilters && typeof s.inviteStatusFilters === 'object') setInviteStatusFilters({ ...EMPTY_INVITE_FILTERS, ...s.inviteStatusFilters });
      if (s.inviteStatusColumnFilters && typeof s.inviteStatusColumnFilters === 'object') setInviteStatusColumnFilters({ ...EMPTY_INVITE_COLUMN_FILTERS, ...s.inviteStatusColumnFilters });
      if (typeof s.inviteStatusItemsPerPage === 'number') setInviteStatusItemsPerPage(s.inviteStatusItemsPerPage);
      if (typeof s.inviteStatusPage === 'number') setInviteStatusPage(s.inviteStatusPage);
      if (s.settingsSubTab === 'general' || s.settingsSubTab === 'proctoring' || s.settingsSubTab === 'activity') setSettingsSubTab(s.settingsSubTab);
      // Left on the old Activity Logs tab: its Settings sub-tab.
      if ((s.activeTab as string) === 'audit') setSettingsSubTab('activity');
    },
  );

  useEffect(() => {
    if (listScrollRequest === 0 || pageView !== 'list') return;

    const frame = window.requestAnimationFrame(() => {
      listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [listScrollRequest, pageView]);

  useEffect(() => {
    if (consumedListViewRedirectRef.current || typeof window === 'undefined') return;
    const redirectState = sessionStorage.getItem(AI_INTERVIEWS_LIST_VIEW_REDIRECT_KEY);
    if (redirectState !== 'pending' && redirectState !== 'consumed') return;

    consumedListViewRedirectRef.current = true;
    sessionStorage.setItem(AI_INTERVIEWS_LIST_VIEW_REDIRECT_KEY, 'consumed');
    setActiveTab('all');
    setInvitedOnly(false);
    setActiveOverviewCard(null);
    setConfigListPage(1);
    setProcessingPage(1);
    setPageView('list');
    setListScrollRequest((request) => request + 1);

    const clearRedirectTimer = window.setTimeout(() => {
      if (sessionStorage.getItem(AI_INTERVIEWS_LIST_VIEW_REDIRECT_KEY) === 'consumed') {
        sessionStorage.removeItem(AI_INTERVIEWS_LIST_VIEW_REDIRECT_KEY);
      }
    }, 1000);

    return () => window.clearTimeout(clearRedirectTimer);
  }, []);

  useEffect(() => {
    if (activeTab === 'settings') {
      // loadSettings sets state only after its await.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadSettings();
      if (settingsSubTab === 'proctoring') loadProctoringSettings();
    }
    // 'all' now includes archived configs too, so load them for that tab as well.
    // Invitation Status spans every config too — an invite sent before its
    // interview was archived must not silently drop out of the aggregate.
    // Every tab: Duplicate's latest-version and cap rules count archived versions,
    // so the row menu on Active/Draft/All Interviews needs them too. Skipped
    // until the first loadData has finished — that run loads them itself.
    if (hasLoadedRef.current && Date.now() - archivedLoadedAtRef.current > 30_000) loadArchivedConfigs();
    if (activeTab === 'processing') loadProcessingSessions();
  }, [activeTab, loadSettings, loadArchivedConfigs, loadProcessingSessions, settingsSubTab, loadProctoringSettings]);


  // Bulk-revoke selection is scoped to the current invitations page — clear it
  // whenever the page, filters, or the open config changes so a stale selection
  // from a different page/filter set can't be carried into a revoke action.
  useEffect(() => {
    setSelectedInviteIds(new Set());
  }, [viewInvitationsConfig, invitationPage, inviteFilters, trackerSourceFilter, trackerResultFilter]);

  // Same rule for the Invitation Status tab: a new filter or a reload is a new
  // list, so a selection made on the old one is dropped.
  useEffect(() => {
    setSelectedStatusInviteIds(new Set());
  }, [inviteStatusFilters, inviteStatusColumnFilters]);

  /* The tab is server-paged: the rows on screen are one page, so a background
     refresh or a page change keeps the selection (it may span pages); the
     ticked rows are read from inviteStatusRowCacheRef. */
  const selectedStatusRowsAll = [...selectedStatusInviteIds]
    .map((id) => inviteStatusRowCacheRef.current.get(id))
    .filter(Boolean) as any[];


  /* Dismiss the 3-dot menu — the card's own in-flow menu (`menuRef`) and the
     version panel's portalled compact menu (`versionMenuRef`) share one open id,
     so one handler closes whichever is up. A click inside either menu, or on a
     version-menu trigger (which toggles itself — closing here first would let its
     own click reopen it), is left alone; anything else closes it. The portalled
     menu is `fixed` and placed from a one-off rect, so a scroll or resize would
     leave it floating away from its row — both close it, the scroll listener in
     the capture phase so it catches scrolling inside the panel's own container,
     not just the page. */
  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuRef.current?.contains(target as Node)) return;
      if (versionMenuRef.current?.contains(target as Node)) return;
      if (target instanceof Element && target.closest('[data-ai-version-menu-trigger]')) return;
      close();
    };
    // Scrolling the menu's own list (the tall phone sheet) keeps it open.
    const handleScroll = (e: Event) => {
      if (versionMenuRef.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [openMenuId]);

  /* A disabled JD's configs stay listed and viewable but take no actions until
     the JD is enabled again — every action handler bails here first (the
     backend refuses them too, with the same message). */
  const blockIfJdDisabled = (config: AIInterviewResponse | null | undefined) => {
    // Archived JDs take the same lock (jdActionLockReason).
    const lockReason = jdActionLockReason(config?.jd_status);
    if (!lockReason) return false;
    toast.error(lockReason);
    setOpenMenuId(null);
    return true;
  };

  /* Same gate for an invitation row: its config is found by config id (rows
     carry `_config_id` when merged across configs, `config_id` otherwise). */
  const isInviteJdDisabled = (inv: { jd_status?: string; _config_id?: string; config_id?: string } | null | undefined) => {
    if (!inv) return false;
    if (isJdDisabled(inv.jd_status)) return true;
    const configId = inv._config_id || inv.config_id;
    const config = configId ? [...configs, ...archivedConfigs].find((c) => c.id === configId) : null;
    return isJdDisabled(config?.jd_status);
  };
  /* Invitation Status "Select all" — every invitation matching the current
     search / filters, across pages: read page by page with the tab's own
     query (a Disabled / Archived job's rows can't be ticked, as in the table).
     The rows are cached, since Actions and Export read the ticked rows. */
  const [selectingAllStatusInvites, setSelectingAllStatusInvites] = useState(false);
  const selectAllMatchingStatusInvites = async () => {
    if (selectingAllStatusInvites) return;
    setSelectingAllStatusInvites(true);
    try {
      const ids: string[] = [];
      for (let page = 1; ; page += 1) {
        const res = await aiInterviewService.listAllInvitationsPage({ ...inviteStatusQueryRef.current, page, page_size: 100 });
        const rows = res.items ?? [];
        for (const row of rows) {
          inviteStatusRowCacheRef.current.set(row.id, row);
          if (!isInviteJdDisabled(row)) ids.push(row.id);
        }
        if (rows.length < 100 || page >= (res.total_pages || 1)) break;
      }
      setSelectedStatusInviteIds(new Set(ids));
    } catch (err) {
      showErrorToast(err, "Couldn't select every invitation");
    } finally {
      setSelectingAllStatusInvites(false);
    }
  };
  const blockIfInviteJdDisabled = (inv: { jd_status?: string; _config_id?: string; config_id?: string } | null | undefined) => {
    if (!isInviteJdDisabled(inv)) return false;
    toast.error(JD_DISABLED_ACTION_MESSAGE);
    return true;
  };

  const handleDeleteConfig = (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    // Prevent deletion if candidates have started
    if (config.invitations_count && config.invitations_count > 0) {
      toast.error('Cannot delete — candidates have already started this interview');
      setOpenMenuId(null);
      return;
    }
    // Close the 3-dot menu the instant the confirm opens — otherwise both sit
    // on screen at once until the delete call resolves.
    setOpenMenuId(null);
    if (config.jd_id) jdLineage.ensureLoaded(config.jd_id, config.jd_id);
    setDeleteTarget(config);
  };

  const confirmDeleteConfig = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await aiInterviewService.delete(deleteTarget.id);
      // Reload BEFORE announcing, so the deleted row is gone when the dialog closes.
      await Promise.all([loadData(), loadArchivedConfigs()]);
      setRefreshSignal((n) => n + 1);
      toast.success('Configuration deleted');
      setDeleteTarget(null);
    } catch (error) {
      console.error('Failed to delete:', error);
      showErrorToast(error, "Couldn't delete AI interview configuration");
    } finally {
      setDeleteLoading(false);
    }
  };

  /* Bulk Archive / Unarchive / Delete — the All / Active / Draft / Archived
     tables' Actions menu. The table decides which ticked rows qualify (the row
     menu's rules) and calls `onRun`; this page shows one confirm popup, runs the
     same per-item service calls the row menu uses (4 at a time), reports one
     summary and refreshes exactly as the single-item handlers do. `onRun`
     resolves true once a run went through, false if cancelled, so the table
     only clears its ticks after a real run. */
  const [bulkConfirm, setBulkConfirm] = useState<{
    kind: BulkActionKind;
    eligible: AIInterviewResponse[];
    skipped: BulkSkip[];
    resolve: (ran: boolean) => void;
  } | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const interviewBulkActions: BulkActionsConfig = {
    canArchive: canArchiveAIInterviews,
    canDelete: canDeleteAIInterviews,
    onRun: (kind, eligible, skipped) =>
      new Promise<boolean>((resolve) => setBulkConfirm({ kind, eligible, skipped, resolve })),
  };
  const cancelBulk = () => {
    if (bulkRunning || !bulkConfirm) return;
    bulkConfirm.resolve(false);
    setBulkConfirm(null);
  };
  const confirmBulk = async () => {
    if (!bulkConfirm || bulkRunning) return;
    const { kind, eligible, skipped, resolve } = bulkConfirm;
    setBulkRunning(true);
    // Close the confirm right away; the count runs in one toast (as for ZIP).
    setBulkConfirm(null);
    const ing = kind === 'archive' ? 'Archiving' : kind === 'unarchive' ? 'Unarchiving' : 'Deleting';
    const label = `${ing} ${eligible.length} AI interview${eligible.length === 1 ? '' : 's'}…`;
    const toastId = toast.loading(eligible.length > 1 ? `${label} 0/${eligible.length}` : label);
    const call = kind === 'archive'
      ? (id: string) => aiInterviewService.archive(id)
      : kind === 'unarchive'
        ? (id: string) => aiInterviewService.unarchive(id)
        : (id: string) => aiInterviewService.delete(id);
    let done = 0;
    let failed = 0;
    const queue = [...eligible];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length) {
          const config = queue.shift()!;
          try {
            await call(config.id);
            done += 1;
          } catch (error) {
            console.error(`[AIInterview] bulk ${kind} failed for ${config.id}:`, error);
            failed += 1;
          }
          if (eligible.length > 1) toast.loading(`${label} ${done + failed}/${eligible.length}`, { id: toastId });
        }
      }),
    );
    try {
      await Promise.all([loadData(), loadArchivedConfigs()]);
    } finally {
      setRefreshSignal((n) => n + 1);
    }
    const verb = kind === 'archive' ? 'archived' : kind === 'unarchive' ? 'unarchived' : 'deleted';
    const skippedCount = skipped.reduce((sum, s) => sum + s.count, 0);
    const summary = [
      `${done} ${verb}`,
      skippedCount ? `${skippedCount} skipped` : null,
      failed ? `${failed} failed` : null,
    ].filter(Boolean).join(' · ');
    if (failed) toast.error(summary, { id: toastId });
    else toast.success(summary, { id: toastId });
    setBulkRunning(false);
    // The table clears its ticks only when something went through — if every
    // item failed, the selection stays so the user can retry.
    resolve(done > 0);
  };

  const handlePublishConfig = async (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    try {
      await aiInterviewService.publishConfig(config.id);
      await loadData();
      // The All/Active/Draft tables fetch their own rows - nudge them too.
      setRefreshSignal((n) => n + 1);
      toast.success('Configuration published!');
    } catch (error) {
      console.error('Failed to publish:', error);
      showErrorToast(error, "Couldn't publish AI interview configuration");
    }
    setOpenMenuId(null);
  };

  /* The Job Version / Interview Version columns and filters describe which
     version a tracker is for. They show when the tracker is opened from a
     job's own row on Total Jobs; opened from a version row they are hidden,
     since the row that was clicked already names the version. */
  const handleViewInvitations = async (
    config: AIInterviewResponse,
    showVersionDetails = false,
    jobScope: TrackerScopeEntry[] | null = null,
  ) => {
    setTrackerShowVersions(showVersionDetails);
    setTrackerRestoreView(false);
    /* Set on every open (null for one interview). Not cleared on close: the
       Send Invite round trip reopens this same tracker directly and must keep it. */
    setTrackerJobScope(jobScope && jobScope.length > 0 ? jobScope : null);
    /* Loading from the very first paint. The effect that fetches the rows runs
       AFTER the popup's first render, so without this the body showed "No
       candidates invited yet" for one frame - wrong, and a third height for
       the dialog to pass through on the way in: empty state, then spinner,
       then table. Declaring the load here collapses that to one. */
    setLoadingInvitations(true);
    /* And start from no rows. They are deliberately NOT cleared on close - the
       candidate detail view steps Prev/Next through this same list after the
       popup has gone - so without this, opening the tracker for a DIFFERENT
       config rendered the previous one's candidates until the fetch returned,
       at the previous one's height. */
    setInvitations([]);
    /* Same for the stat cards: placeholders until this tracker's counts land,
       and anything still in flight for the previous one is dropped. */
    overviewSeqRef.current += 1;
    invitationsSeqRef.current += 1;
    setInvitationOverview(null);
    setViewInvitationsConfig(config);
    setInviteFilters(EMPTY_INVITE_FILTERS);
    setTrackerJobVersionFilter('');
    setTrackerVersionFilter('');
    setTrackerSourceFilter('');
    setTrackerResultFilter('');
    setInvitationPage(1);
    setOpenMenuId(null);
  };

  /* Back from a result opened inside the tracker: reopen it on the same
     interview (or the whole job), with the view it was left in. */
  useEffect(() => {
    let saved: { config?: AIInterviewResponse; showVersions?: boolean; scope?: TrackerScopeEntry[] | null } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(TRACK_INVITES_REOPEN_KEY) || 'null');
      sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY);
    } catch { /* ignore */ }
    if (!saved?.config?.id) return;
    void handleViewInvitations(saved.config, !!saved.showVersions, saved.scope ?? null);
    setTrackerRestoreView(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* View Details from Invitation Status / Track Invites: the candidate result
     ROUTE, same as the Candidate Results tab, so a refresh (or a shared link)
     reopens it — the in-page view below lived only in memory and a refresh
     dropped back to this list. `rows` seeds the route's Previous / Next.
     `origin` names the tab to come back to; without one, Back goes to the
     interview's own Results page. */
  const openCandidateResultRoute = (
    inv: { id: string; _config_id?: string; config_id?: string },
    rows: { id: string; _config_id?: string; config_id?: string }[],
    origin?: 'invitation-status',
  ) => {
    const configOf = (r: { _config_id?: string; config_id?: string }) =>
      r._config_id || r.config_id || viewInvitationsConfig?.id;
    const configId = configOf(inv);
    if (!configId) {
      void handleViewCandidateDetail(inv.id);
      return;
    }
    try {
      sessionStorage.setItem('aiInterviewResultNavList', JSON.stringify(rows.map(r => ({ id: r.id, configId: configOf(r) }))));
    } catch { /* ignore storage failures */ }
    if (origin) {
      // Browser Back from the result lands on this tab.
      try { window.history.replaceState(window.history.state, '', `/recruitment/ai-interviews?tab=${origin}`); } catch { /* ignore */ }
    }
    setViewInvitationsConfig(null);
    router.push(
      `/recruitment/ai-interviews/${configId}/results/details?session_id=${inv.id}${origin ? `&from=${origin}` : ''}`
    );
  };

  const handleViewCandidateDetail = async (candidateId: string) => {
    setCandidateDetailLoading(true);
    setViewInvitationsConfig(null);
    try {
      const detail = await aiInterviewService.get(candidateId);
      setCandidateDetailFromModal(detail);
    } catch (err: any) {
      showErrorToast(err, "Couldn't load candidate details", { retry: () => { void handleViewCandidateDetail(candidateId); } });
    } finally {
      setCandidateDetailLoading(false);
    }
  };

  const handleArchiveConfig = (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    // Close the 3-dot menu the instant the confirm opens — otherwise both sit
    // on screen at once until the archive call resolves.
    setOpenMenuId(null);
    setArchiveTarget(config);
  };

  const confirmArchiveConfig = async () => {
    if (!archiveTarget) return;
    setArchiveLoading(true);
    try {
      await aiInterviewService.archive(archiveTarget.id);
      toast.success('Configuration archived');
      await Promise.all([loadData(), loadArchivedConfigs()]);
      setRefreshSignal((n) => n + 1);
      setArchiveTarget(null);
    } catch (error: any) {
      showErrorToast(error, "Couldn't archive AI interview");
    } finally {
      setArchiveLoading(false);
    }
  };

  const handleUnarchiveConfig = async (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    try {
      const restored = await aiInterviewService.unarchive(config.id);
      await Promise.all([loadData(), loadArchivedConfigs()]);
      setRefreshSignal((n) => n + 1);
      toast.success(
        restored.status === 'draft'
          ? 'Configuration restored to Draft'
          : 'Configuration restored to Active'
      );
    } catch (error: any) {
      showErrorToast(error, "Couldn't unarchive AI interview");
    }
    setOpenMenuId(null);
  };

  /* Duplicate = mint the next VERSION of this interview (same AI-xxx ID, next V),
     as Duplicate does on an assessment. The gate is the shared one the menu
     item shows; the backend enforces the same three rules. */
  const handleCloneConfig = async (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    setOpenMenuId(null);
    const blocked = interviewDuplicateBlockedReason(
      config,
      [...configs, ...archivedConfigs],
      canCreateAIInterviews,
    );
    if (blocked) {
      toast.error(blocked);
      return;
    }
    try {
      const result = await aiInterviewService.clone(config.id);
      // The version counts the duplicate gate reads must be fresh before the
      // recruiter can click again, so reload first.
      await Promise.all([loadData(), loadArchivedConfigs()]);
      setRefreshSignal((n) => n + 1);
      toast.success(`New version created as a draft: ${result.cloned_title}`);
      // Open the new version straight in Configure so it can be edited at once.
      // Unsaved until Save as Draft: Discard anywhere in the wizard deletes it.
      markUnsavedVersion(result.cloned_id);
      router.push(aiInterviewConfigureHref(result.cloned_id, config.jd_id || ''));
    } catch (error: any) {
      showErrorToast(error, "Couldn't duplicate AI interview");
    }
  };

  /* One-click "Revoke pending invites" — opens the confirm modal and fetches
     the eligible count up front, same two-step flow as Assessments'
     handleOpenRevokeModal. */
  const handleOpenRevokePendingModal = async (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    setOpenMenuId(null);
    /* Count (and, for one link, whose it is) BEFORE opening: opening first
       drew the many-links popup and then swapped it for the one-candidate
       popup when the email landed — a visible flash. */
    let count: number | null = null;
    let oneEmail: string | null = null;
    try {
      count = await aiInterviewService.getRevokableInvitationsCount(config.id);
      if (count === 1) {
        /* Which candidate: the one invite the revoke would take — same rule. */
        const res = await aiInterviewService.getConfigInvitations(config.id, { status: 'invited', page: 1, page_size: 50, compact: true }).catch(() => null);
        oneEmail = res?.items?.find(isRevocableInvite)?.candidate_email || null;
      }
    } catch (err) {
      console.error('Failed to fetch revokable invitations count:', err);
      count = null;
    }
    setRevokePendingCount(count);
    setRevokePendingOneEmail(oneEmail);
    setRevokePendingTarget(config);
  };

  const confirmRevokePendingInvites = async () => {
    if (!revokePendingTarget || isRevokingPending) return;
    setIsRevokingPending(true);
    try {
      const result = await aiInterviewService.revokePendingInvitations(revokePendingTarget.id);
      await Promise.all([loadData(), loadArchivedConfigs()]);
      setRefreshSignal((n) => n + 1);
      toast.success(
        result.revoked_count > 0
          ? `Revoked ${result.revoked_count} pending invite link(s).`
          : 'No pending invites to revoke.'
      );
      setRevokePendingTarget(null);
    } catch (error: any) {
      showErrorToast(error, "Couldn't revoke pending invites");
    } finally {
      setIsRevokingPending(false);
    }
  };

  const handleCopyLink = async (config: AIInterviewResponse) => {
    if (blockIfJdDisabled(config)) return;
    if (config.interview_link) {
      const fullLink = `${window.location.origin}${config.interview_link}`;
      await navigator.clipboard.writeText(fullLink);
      toast.success('Interview link copied to clipboard');
    }
    setOpenMenuId(null);
  };

  const handleSaveSettings = async () => {
    try {
      const result = await aiInterviewService.saveSettings({
        default_duration: settingsDuration,
        ai_voice_language: settingsLanguage,
        auto_record: settingsAutoRecord,
        send_reminders: settingsReminders,
        ai_sentiment_analysis: settingsSentiment,
      });
      setSettings(result);
      toast.success('Settings saved!');
    } catch (error) {
      console.error('Failed to save settings:', error);
      showErrorToast(error, "Couldn't save AI interview settings");
    }
  };

  const handleSaveProctoringSettings = async () => {
    try {
      const { proctoringService } = await import('@/lib/services/proctoringService');
      await proctoringService.updateSettings({
        proctoring_enabled: proctoringEnabled,
        webcam_monitoring: proctoringSettings.webcam_monitoring,
        screen_recording: proctoringSettings.screen_recording,
        tab_switch_detection: proctoringSettings.tab_switch_detection,
        copy_paste_blocking: proctoringSettings.copy_paste_prevention,
        browser_lockdown: proctoringSettings.browser_lockdown,
        ai_cheating_prevention: proctoringSettings.ai_cheating_prevention,
        max_tab_switches: proctoringSettings.max_tab_switches,
        max_violations_before_flag: proctoringSettings.max_violations,
        violation_low_threshold: proctoringSettings.violation_low_threshold,
        violation_medium_threshold: proctoringSettings.violation_medium_threshold,
      });
      toast.success('Proctoring settings saved!');
    } catch (error) {
      console.error('Failed to save proctoring settings:', error);
      showErrorToast(error, "Couldn't save proctoring settings");
    }
  };

  // Candidate-flow statuses should never appear on config cards; treat them as 'published'
  const normalizeConfigStatus = (status: string) => {
    const candidateFlowStatuses = ['invited', 'consent_pending', 'system_check', 'in_progress', 'scheduled'];
    return candidateFlowStatuses.includes(status) ? 'published' : status;
  };

  // Job Details Quick Actions deep-link here so they can reuse the existing
  // create, share, and invitation status flows for the selected JD.
  useEffect(() => {
    const action = searchParams.get('action');
    if (
      action !== 'create-ai-interview' &&
      action !== 'invite-ai-interview' &&
      action !== 'ai-interview-status'
    ) {
      return;
    }

    const jdId = searchParams.get('jd_id') || searchParams.get('jdId') || searchParams.get('jobId');
    const actionKey = `${action}:${jdId || ''}`;

    if (handledQuickActionRef.current === actionKey) return;

    if (!jdId) {
      handledQuickActionRef.current = actionKey;
      toast.error('The job is missing for this AI interview action.');
      router.replace('/recruitment/ai-interviews', { scroll: false });
      return;
    }

    // Wait for plan features too: `available` is false while they load, which
    // used to reject a valid deep-link action as "not enabled".
    if (loading || planFeaturesLoading) return;

    handledQuickActionRef.current = actionKey;

    const clearQuickActionUrl = () => {
      router.replace('/recruitment/ai-interviews', { scroll: false });
    };

    if (!aiInterviewAvailable) {
      toast.error(PLAN_LOCKED_MESSAGE);
      clearQuickActionUrl();
      return;
    }

    const activeConfigs = configs.filter((config) => config.jd_id === jdId);
    const archivedMatches = archivedConfigs.filter(
      (config) => config.jd_id === jdId && !activeConfigs.some((active) => active.id === config.id),
    );
    const jdConfigs = [...activeConfigs, ...archivedMatches];
    const publishedConfig = jdConfigs.find(
      (config) => normalizeConfigStatus(config.status) === 'published' && config.status !== 'archived',
    );
    const draftConfig = jdConfigs.find((config) => config.status === 'draft');
    const fallbackConfig = publishedConfig || draftConfig || jdConfigs.find((config) => config.status !== 'archived') || jdConfigs[0] || null;

    // Status tracking is a view; creating and inviting are actions a disabled job refuses.
    if (action !== 'ai-interview-status' && jdConfigs.some((config) => isJdDisabled(config.jd_status))) {
      toast.error(JD_DISABLED_ACTION_MESSAGE);
      clearQuickActionUrl();
      return;
    }

    if (action === 'create-ai-interview') {
      if (!canCreateAIInterviews) {
        toast.error('You do not have permission to create AI interviews.');
        clearQuickActionUrl();
        return;
      }

      if (publishedConfig) {
        toast.info('An AI interview already exists for this job.');
        router.push(`/recruitment/ai-interviews/${publishedConfig.id}`);
        return;
      }

      // Preserve where the quick action was launched from (e.g. from=job-details)
      // so the config flow can keep its breadcrumb anchored to the JD.
      const originParam = searchParams.get('from') === 'job-details' ? '&from=job-details' : '';

      if (draftConfig && canUpdateAIInterviews) {
        router.push(`/recruitment/ai-interviews/jd-selection/ai-interview-config?jd_id=${encodeURIComponent(jdId)}&config_id=${encodeURIComponent(draftConfig.id)}${originParam}`);
        return;
      }

      router.push(`/recruitment/ai-interviews/jd-selection/ai-interview-config?jd_id=${encodeURIComponent(jdId)}${originParam}`);
      return;
    }

    setActiveTab('published');
    setInvitedOnly(false);
    setActiveOverviewCard(null);
    setSearchQuery('');
    setConfigListPage(1);
    setProcessingPage(1);
    setPageView('list');
    setListScrollRequest((request) => request + 1);

    if (!fallbackConfig || !publishedConfig) {
      toast.error('Create and publish an AI interview for this job before inviting candidates or tracking status.');
      clearQuickActionUrl();
      return;
    }

    if (action === 'invite-ai-interview') {
      if (!canShareAIInterviews && !canInviteAIInterviews) {
        toast.error('You do not have permission to invite candidates to AI interviews.');
        clearQuickActionUrl();
        return;
      }

      openInterviewInvite(publishedConfig);
      clearQuickActionUrl();
      return;
    }

    if (!canViewAIInterviews && !canInviteAIInterviews) {
      toast.error('You do not have permission to view AI interview status.');
      clearQuickActionUrl();
      return;
    }

    // A deep link names a job, not a version — the job row's view.
    handleViewInvitations(publishedConfig, true);
    clearQuickActionUrl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchParams,
    loading,
    configs,
    archivedConfigs,
    aiInterviewAvailable,
    planFeaturesLoading,
    canCreateAIInterviews,
    canUpdateAIInterviews,
    canShareAIInterviews,
    canInviteAIInterviews,
    canViewAIInterviews,
    router,
    openInterviewInvite,
  ]);

  // Deep-link from the "AI Interview Published" screen (and its Back-button
  // redirect): `?tab=all-interviews` lands directly on the flat interview
  // list instead of whatever tab/view was last persisted, so the
  // `?highlight=<id>` AllInterviewsTable reads next actually has a table
  // visible to scroll within.
  // `?tab=candidate-results` likewise — the candidate result page's crumb and
  // Back return there when the result was opened from that tab.
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab !== 'all-interviews' && tab !== 'candidate-results' && tab !== 'invitation-status') return;
    setPageView('list');
    setActiveTab(tab);
    /* Consumed: drop `?tab=` so it can't pin this tab — otherwise a refresh
       after switching to another tab snapped back to the linked one. The
       saved list state carries the tab from here on. */
    const params = new URLSearchParams(window.location.search);
    params.delete('tab');
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // The active date filter as an inclusive range of IST calendar days
  // (yyyy-mm-dd) — the days the server's created_from / created_to use, so
  // every tab names the same day whatever the browser's time zone.
  // Returns `null` when no date filter is active (or 'custom' has no valid input).
  const dateWindow = ((): { from: string | null; to: string | null } | null => {
    if (dateFilter === 'all') return null;
    const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
    if (dateFilter === 'today') return { from: istDayKey(), to: istDayKey() };
    if (dateFilter === 'yesterday') return { from: istDayKey(new Date(), -1), to: istDayKey(new Date(), -1) };
    if (dateFilter === 'last_week') return { from: istDayKey(new Date(), -7), to: istDayKey() };
    if (dateFilter === 'last_month') return { from: istDayKey(new Date(), -30), to: istDayKey() };
    // custom: either end may be open; both ends inclusive
    const from = customDateFrom || null;
    const to = customDateTo || null;
    if ((from && !ISO_DAY.test(from)) || (to && !ISO_DAY.test(to))) return null;
    if (!from && !to) return null;
    return { from, to };
  })();

  // Filter configs by tab + mode + creator + date + status + search
  const filteredConfigs = (() => {
    const base = activeTab === 'archived'
      ? archivedConfigs
      : activeTab === 'all'
        // "All" means all — non-archived + archived, deduped by id so a config
        // can't appear twice if the two lists ever overlap.
        ? (() => {
            const seen = new Set(configs.map((c) => c.id));
            return [...configs, ...archivedConfigs.filter((a) => !seen.has(a.id))];
          })()
        : configs.filter((config) => {
            if (activeTab === 'published') return normalizeConfigStatus(config.status) === 'published';
            if (activeTab === 'draft') return config.status === 'draft';
            if (activeTab === 'completed') return config.status === 'completed' || config.status === 'cancelled';
            return true;
          });
    const byInvited = invitedOnly
      ? base.filter((config) => (config.invitations_count ?? 0) > 0)
      : base;
    const byMode = modeFilter === 'all' ? byInvited : byInvited.filter((config) => {
      // Single source of truth for mode: special_instructions.interview_mode.
      const mode = modeFromConfig(config.special_instructions, config.duration_minutes);
      return modeFilter === 'timed' ? mode === 'fixed' : mode === 'flexible';
    });
    const byCreator = creatorFilter === 'all'
      ? byMode
      : byMode.filter((c) => creatorFilter === 'system'
        ? !(c.created_by_name || '').trim()
        : c.created_by === creatorFilter || (c.created_by_name || '').trim() === creatorFilter);
    const byDate = dateWindow
      ? byCreator.filter((c) => {
          if (!c.created_at) return false;
          const t = new Date(c.created_at);
          if (Number.isNaN(t.getTime())) return false;
          const day = istDayKey(t);
          return (!dateWindow.from || day >= dateWindow.from) && (!dateWindow.to || day <= dateWindow.to);
        })
      : byCreator;
    const byStatus = statusFilter === 'all'
      ? byDate
      : byDate.filter((config) => normalizeConfigStatus(config.status) === statusFilter);
    const q = searchQuery.trim().toLowerCase();
    const bySearch = q
      ? byStatus.filter((c) => {
          const haystack = [
            c.jd_title,
            c.position,
            c.display_id,
            c.jd_short_id,
            c.created_by_name,
            ...(Array.isArray(c.jd_must_have_skills) ? c.jd_must_have_skills : []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        })
      : byStatus;
    const sorted = [...bySearch].sort((a, b) => {
      if (sortBy === 'active') {
        const aw = normalizeConfigStatus(a.status) === 'published' ? 0 : 1;
        const bw = normalizeConfigStatus(b.status) === 'published' ? 0 : 1;
        if (aw !== bw) return aw - bw;
      } else if (sortBy === 'draft') {
        const aw = a.status === 'draft' ? 0 : 1;
        const bw = b.status === 'draft' ? 0 : 1;
        if (aw !== bw) return aw - bw;
      }
      const at = new Date(a.created_at || 0).getTime();
      const bt = new Date(b.created_at || 0).getTime();
      return sortBy === 'oldest' ? at - bt : bt - at;
    });
    return sorted;
  })();

  /**
   * One card per INTERVIEW, not one per version — the Assessments Job List's
   * `collapseByLineage`, applied to interview configs.
   *
   * An interview duplicated or re-authored across a job's republishes used to
   * put several cards on this list, each repeating the same Job ID and title.
   * Only the currently ACTIVE version is listed now; the rest live behind that
   * card's View Versions button, which reads the lineage unfiltered and so still
   * shows every version whatever its status.
   *
   * The lineage is the JOB, keyed on `jd_short_id` ("JD-014") — the one field
   * every version of a job shares (`jd_id` identifies a single job VERSION, which
   * is the thing a job's versions differ by, so it would put one card per version
   * back on the page). A config with neither id is its own lineage, so unrelated
   * interviews with a missing field do not pile into one bucket.
   *
   * The representative is chosen exactly as the Assessment list chooses it: a
   * DRAFT never represents a lineage that has a non-draft version (this is what
   * keeps the main list still when a version is duplicated into a new draft),
   * then the newest JOB version, then — since a config carries no stored version
   * number of its own — the most recently created config within that job version.
   *
   * Map insertion order is first-appearance in the already-sorted
   * `filteredConfigs`, so collapsing narrows the list without reshuffling it.
   */
  // Shared with the details page's Prev / Next (lib/utils/aiInterviewJobOrder).
  const collapsedConfigs = collapseAIInterviewLineages(filteredConfigs);

  /* ── Total Jobs on the server ────────────────────────────────────────────
     The landing tab pages its jobs on the server: GET /ai-interview/configs?
     collapse=lineage (one row per job, the collapseAIInterviewLineages rule)
     with the same filters the browser applied, and GET /configs/stats for the
     same filters. Same pattern as the Assessments landing. */
  const debouncedSearch = useDebounce(searchQuery, 300);
  const serverTotalJobs = activeTab === 'all';
  /* The API's created_from / created_to are IST calendar days (inclusive), so
     presets are counted in IST days too — Today / Yesterday then name the same
     day the backend filters on, whatever the browser's time zone. */
  const PRESET_IST_DAYS: Partial<Record<DateFilterKey, [number, number]>> = {
    today: [0, 0], yesterday: [-1, -1], last_week: [-7, 0], last_month: [-30, 0],
  };
  const presetDays = PRESET_IST_DAYS[dateFilter];
  const totalJobsFilters: AIConfigListFilters = {
    status: statusFilter === 'all' ? 'all' : statusFilter,
    search: debouncedSearch.trim() || undefined,
    search_scope: debouncedSearch.trim() ? 'list' : undefined,
    mode: modeFilter === 'all' ? undefined : modeFilter === 'timed' ? 'timed' : 'flexible',
    created_by: creatorFilter === 'all' ? undefined : creatorFilter,
    created_from: presetDays ? istDayKey(new Date(), presetDays[0])
      : dateFilter === 'custom' && customDateFrom ? customDateFrom : undefined,
    created_to: presetDays ? istDayKey(new Date(), presetDays[1])
      : dateFilter === 'custom' && customDateTo ? customDateTo : undefined,
    invited_only: invitedOnly || undefined,
    job_versions_min: countParam(jobCountFilters.jobVersionsMin),
    job_versions_max: countParam(jobCountFilters.jobVersionsMax),
    interviews_min: countParam(jobCountFilters.interviewsMin),
    interviews_max: countParam(jobCountFilters.interviewsMax),
    invitations_min: countParam(jobCountFilters.invitationsMin),
    invitations_max: countParam(jobCountFilters.invitationsMax),
    completed_min: countParam(jobCountFilters.completedMin),
    completed_max: countParam(jobCountFilters.completedMax),
  };
  const totalJobsQuery: AIConfigListQuery = {
    ...totalJobsFilters,
    collapse: 'lineage',
    sort_by: sortBy === 'oldest' ? 'oldest' : 'newest',
    status_first: sortBy === 'active' ? 'published' : sortBy === 'draft' ? 'draft' : undefined,
    page: configListPage,
    page_size: configListItemsPerPage,
  };
  const totalJobsExtrasRef = useRef<(res: AIInterviewListResponse) => void>(() => {});
  /* Total Jobs rows' figures are summed over exactly the configs the server's
     filters kept (`include=matching_ids`) — the same set its count-range
     filters summed — so a row never shows a total its filter disagrees with.
     Null (older server / extra failed) = the browser's filteredConfigs.
     Each page carries its own set (only its jobs' configs), so it is taken
     from the page actually put on screen (onPage) — a prefetched next page,
     or a cached one, can never swap the visible rows' set. */
  const [totalJobsMatchingIds, setTotalJobsMatchingIds] = useState<Set<string> | null>(null);
  const totalJobsPaged = usePagedList<AIInterviewResponse, unknown, AIConfigListQuery>({
    name: 'ai-configs:total-jobs',
    errorToast: "Couldn't load AI interviews",
    query: totalJobsQuery,
    /* The page also brings what the landing used to fetch in a second wave
       right after it — every version of the jobs on screen, their lineages /
       version counts and the invitation totals (`include=`, applied by
       totalJobsExtrasRef below) — so Total Jobs settles in ONE round trip. */
    fetchPage: (q) => aiInterviewService
      .listConfigsPage({ ...q, include: 'job_versions,lineages,version_counts,invitation_counts,matching_ids' })
      .then((res) => {
        totalJobsExtrasRef.current(res);
        return { items: res.items || [], total: res.total ?? 0, matching_ids: res.matching_ids };
      }),
    onPage: (res) => {
      const ids = (res as { matching_ids?: unknown }).matching_ids;
      setTotalJobsMatchingIds(Array.isArray(ids) ? new Set(ids as string[]) : null);
    },
    /* After the list state is restored, and only once the search has settled
       (a restored search reaches `debouncedSearch` 300 ms later): one page
       request on landing, for the state actually on screen. */
    enabled: serverTotalJobs && listStateRestored && debouncedSearch === searchQuery,
  });

  /* Every version of the jobs on screen — one request per page of rows
     (GET /configs?job=JD-1,JD-2,…&status=all) — merged into `configs` /
     `archivedConfigs`. The row figures, version panels, Track target and the
     row menus' gates (latest version, version cap, sibling draft) read those,
     so they answer for the rows shown without the tenant's whole list. */
  const loadedConfigJobsRef = useRef(new Set<string>());
  const [visibleJobsReloadTick, setVisibleJobsReloadTick] = useState(0);
  const mergeConfigRows = useCallback((incoming: AIInterviewResponse[], replaceJobs?: Set<string>) => {
    if (incoming.length === 0 && !replaceJobs?.size) return;
    const apply = (prev: AIInterviewResponse[], wantArchived: boolean) => {
      const kept = replaceJobs?.size ? prev.filter((c) => !replaceJobs.has(c.jd_short_id || '')) : prev;
      const byId = new Map(kept.map((c) => [c.id, c]));
      for (const c of incoming) {
        if ((c.status === 'archived') === wantArchived) byId.set(c.id, c);
        else byId.delete(c.id);
      }
      return Array.from(byId.values());
    };
    setConfigs((prev) => apply(prev, false));
    setArchivedConfigs((prev) => apply(prev, true));
  }, []);
  const loadConfigsForVisibleJobs = useCallback(async (rows: AIInterviewResponse[]) => {
    if (fullConfigListNeededRef.current) return; // the full list is loaded already
    mergeConfigRows(rows);
    const jobs = Array.from(new Set(rows.map((r) => r.jd_short_id).filter((j): j is string => !!j)))
      .filter((j) => !loadedConfigJobsRef.current.has(j));
    if (jobs.length === 0) return;
    jobs.forEach((j) => loadedConfigJobsRef.current.add(j));
    try {
      const res = await aiInterviewService.listConfigsPage({ status: 'all', job: jobs.join(','), page: 1, page_size: 500 });
      mergeConfigRows(res.items || [], new Set(jobs));
    } catch (error) {
      jobs.forEach((j) => loadedConfigJobsRef.current.delete(j));
      console.error('Failed to load interviews for the jobs on screen:', error);
    }
  }, [mergeConfigRows]);
  useEffect(() => {
    if (!serverTotalJobs || totalJobsPaged.items.length === 0) return;
    void loadConfigsForVisibleJobs(totalJobsPaged.items);
  }, [serverTotalJobs, totalJobsPaged.items, loadConfigsForVisibleJobs, visibleJobsReloadTick]);

  /* Switching to a tab that still reads the whole list loads it then. */
  useEffect(() => {
    const need = FULL_LIST_TABS.includes(activeTab);
    const was = fullConfigListNeededRef.current;
    fullConfigListNeededRef.current = need;
    if (need && !was && hasLoadedRef.current) {
      void loadData();
      void loadArchivedConfigs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  /* Which list the details page's Prev / Next walk — the list on screen:
       Grouped (Total Jobs): its jobs, one stop per job, so the counter reads
         the job count shown here;
       Ungrouped (All Interviews, Active / Draft / Archived): its interviews,
         every version a stop, so it reads that table's row count.
     The ungrouped tables hand over their own row order (AllInterviewsTable);
     the grouped list hands over its jobs below. Any other tab keeps the plain
     URL — every interview, as before. */
  const GROUPED_PAGER_LIST: Partial<Record<TabKey, AIInterviewPagerList>> = {
    all: 'total-jobs',
  };
  const UNGROUPED_PAGER_LIST: Partial<Record<TabKey, AIInterviewPagerList>> = {
    'all-interviews': 'all-interviews',
    published: 'active',
    draft: 'draft',
    archived: 'archived',
  };
  const currentPagerList = (): AIInterviewPagerList | undefined =>
    activeTab === 'all-interviews' || showUngroupedList
      ? UNGROUPED_PAGER_LIST[activeTab]
      : GROUPED_PAGER_LIST[activeTab];
  const interviewDetailsHref = (id: string, tab?: string) => {
    const params = new URLSearchParams();
    if (tab) params.set('tab', tab);
    const pagerList = currentPagerList();
    if (pagerList) params.set('list', pagerList);
    const query = params.toString();
    return `/recruitment/ai-interviews/${id}${query ? `?${query}` : ''}`;
  };
  /* Opening a version from the list: a DRAFT the recruiter may edit goes
     straight back into its editor, at the step it was left on (see
     aiInterviewDraftResume); anything else — or a draft without edit
     permission, or of a disabled job — opens its details page as before. */
  const openInterviewFromList = (id: string) => {
    const config = configs.find((c) => c.id === id);
    if (config?.status === 'draft' && config.jd_id && canUpdateAIInterviews && !isJdDisabled(config.jd_status)) {
      void resolveAIInterviewDraftResumeHref(config.id, config.jd_id).then((href) => router.push(href));
      return;
    }
    router.push(interviewDetailsHref(id));
  };

  /* ── Job List row figures (the Assessments Total Jobs row, for interviews) ──
     Bucketed by the same lineage key the list collapses by, and summed over
     the configs the tab and filters currently select — on Total Jobs the
     server's own matching set (totalJobsMatchingIds). */
  const configLineageKeyOf = (c: AIInterviewResponse) =>
    c.jd_short_id || c.jd_id || `__unlinked__:${c.id}`;
  const jobRowTotals = new Map<string, { interviews: number; active: number; invitations: number; invitationsKnown: boolean; completed: number; completedKnown: boolean }>();
  const rowTotalsSource = serverTotalJobs && totalJobsMatchingIds
    ? [...configs, ...archivedConfigs].filter((c) => totalJobsMatchingIds.has(c.id))
    : filteredConfigs;
  for (const config of rowTotalsSource) {
    const key = configLineageKeyOf(config);
    const entry = jobRowTotals.get(key) ?? { interviews: 0, active: 0, invitations: 0, invitationsKnown: true, completed: 0, completedKnown: true };
    entry.interviews += 1;
    if (normalizeConfigStatus(config.status) === 'published') entry.active += 1;
    /* Invitations Sent — from the same summary as Completed, and likewise
       known only once every interview's total landed. It used to show the
       list's `invitations_count` first and then switch to this total, which
       can differ, so the figure changed under the recruiter on every load. */
    if (typeof invitationTotals[config.id] === 'number') entry.invitations += invitationTotals[config.id];
    else entry.invitationsKnown = false;
    // Completed candidates — known only once every interview's count landed.
    if (typeof completedCounts[config.id] === 'number') entry.completed += completedCounts[config.id];
    else entry.completedKnown = false;
    jobRowTotals.set(key, entry);
  }

  /** Fetch each given interview's invitation summary, once — for all of them in
   *  ONE request (`/ai-interview/invitation-counts`), which reports the same
   *  unfiltered `total` / `completed` the Track popup's cards read from the
   *  per-config call, so Invitations Sent and Completed read the same numbers
   *  there and here. */
  const requestCompletedCounts = (list: AIInterviewResponse[]) => {
    const fresh = list.filter((c) => !completedCountsRequested.current.has(c.id));
    if (fresh.length === 0) return;
    for (const c of fresh) completedCountsRequested.current.add(c.id);
    // This request's generation per interview — see inviteCountsGenRef.
    const genOf = (id: string) => inviteCountsGenRef.current.get(id) ?? 0;
    const requestGen = new Map(fresh.map((c) => [c.id, genOf(c.id)]));
    const isCurrent = (id: string) => requestGen.get(id) === genOf(id);
    // A failed request frees its interview for a retry — unless a newer
    // request has taken it over since.
    const release = (id: string) => { if (isCurrent(id)) completedCountsRequested.current.delete(id); };

    const apply = (id: string, total: number, completed: number) => {
      if (!isCurrent(id)) return;
      setCompletedCounts((prev) => ({ ...prev, [id]: completed || 0 }));
      setInvitationTotals((prev) => ({ ...prev, [id]: total || 0 }));
    };

    /* The backend caps a request at 200 ids. */
    const BATCH = 200;
    for (let start = 0; start < fresh.length; start += BATCH) {
      const batch = fresh.slice(start, start + BATCH);
      aiInterviewService.getInvitationCounts(batch.map((c) => c.id))
        .then((counts) => {
          for (const c of batch) {
            const entry = counts[c.id];
            if (entry) apply(c.id, entry.total, entry.completed);
            else release(c.id);
          }
        })
        .catch(() => {
          /* The batched answer is unavailable (an older backend, a transient
             failure) — ask per interview, the unfiltered page_size-1 call this
             used to make, which reports the same two numbers. */
          for (const c of batch) {
            aiInterviewService.getConfigInvitations(c.id, { page: 1, page_size: 1 })
              .then((res) => apply(c.id, res.total, res.completed))
              .catch(() => release(c.id));
          }
        });
    }
  };
  /* The Total Jobs page's `include=` extras: the jobs' versions merged as
     loadConfigsForVisibleJobs would (and those jobs marked loaded, so it does
     not ask again), and the invitation totals applied as requestCompletedCounts
     would (and marked requested). Anything absent is fetched the old way. */
  totalJobsExtrasRef.current = (res: AIInterviewListResponse) => {
    if (res.job_versions && res.job_versions_for?.length) {
      const jobs = new Set(res.job_versions_for);
      jobs.forEach((j) => loadedConfigJobsRef.current.add(j));
      mergeConfigRows(res.job_versions, jobs);
    }
    const counts = res.invitation_counts;
    if (counts && Object.keys(counts).length > 0) {
      Object.keys(counts).forEach((id) => completedCountsRequested.current.add(id));
      setCompletedCounts((prev) => {
        const next = { ...prev };
        for (const [id, c] of Object.entries(counts)) next[id] = c.completed || 0;
        return next;
      });
      setInvitationTotals((prev) => {
        const next = { ...prev };
        for (const [id, c] of Object.entries(counts)) next[id] = c.total || 0;
        return next;
      });
    }
  };
  /**
   * How many versions this job has — the figure beside Layers on the row, and
   * it must equal the "Job Versions (N)" heading of the panel that opens under
   * it.
   *
   * It used to fall back to `max(jd_version)` across the loaded configs, which
   * is the highest version NUMBER rather than a count: a job whose V1 was
   * deleted, or whose interviews were all authored against V3, reported 3 while
   * the panel listed fewer. And the lineage it preferred was only there once a
   * panel had been opened, so the same row could answer differently before and
   * after a click.
   *
   * /jd/version-counts answers it for every job on the page in one request.
   * `active` excludes Draft versions — the panel is given
   * `hideDraftJobVersions` below, so the two agree. The loaded lineage,
   * filtered the same way, covers the moment before that lands.
   */
  const getJobVersionCount = (config: AIInterviewResponse) => {
    const counts = config.jd_id ? jdLineage.versionCounts[config.jd_id] : undefined;
    if (counts) return counts.active;

    const fetched = config.jd_id ? jdLineage.lineages[config.jd_id] : undefined;
    if (fetched?.length) {
      const visible = fetched.filter(
        (row) => jobVersionDisplayStatus(row.status, row.current_version) !== 'Draft',
      );
      return visible.length || fetched.length;
    }
    /* Nothing authoritative yet: one version is the only honest floor — a
       version NUMBER is not a count, which is what the old fallback got wrong. */
    return 1;
  };
  /** The main card's job Disabled / Archived / Draft badge — the All Interviews
   *  table's rule (jobLockBadgeFor), judged on every version of the job. */
  const jobLockBadgeForCard = (config: AIInterviewResponse) =>
    jobLockBadgeFor(
      config.jd_status,
      config.jd_id
        ? jdLineage.lineages[config.jd_id] ?? jdLineage.filterLineages[config.jd_id]
        : undefined,
    );
  /** The job's most-invited interview — what the row's Track opens. */
  const getJobTrackTarget = (config: AIInterviewResponse) => {
    const key = configLineageKeyOf(config);
    let best: AIInterviewResponse | null = null;
    for (const c of [...configs, ...archivedConfigs]) {
      if (configLineageKeyOf(c) !== key) continue;
      if (!best || (c.invitations_count ?? 0) > (best.invitations_count ?? 0)) best = c;
    }
    return best;
  };

  /* Still waiting for Total Jobs' first page — also while the request is held
     for the restore / a restored search to settle, so that wait shows the
     skeleton rather than a one-render "no jobs" flash. */
  const totalJobsWaiting = totalJobsPaged.loading
    || (totalJobsPaged.items.length === 0 && (!listStateRestored || debouncedSearch !== searchQuery));
  /* Total Jobs: the server's page and total; other grouped tabs page here. */
  const groupedListTotal = serverTotalJobs ? totalJobsPaged.total : collapsedConfigs.length;
  /* An empty list is "No matches" (+ Clear) when a search or filter narrows
     it; "create your first" when the tenant has no interviews at all; else
     the tab itself is simply empty ("No draft interviews yet"). */
  const listNarrowed = aiFiltersActive;
  const tenantHasConfigs = (stats?.total_configs ?? 0) > 0;
  const emptyTabLabel = ({ published: 'active ', draft: 'draft ', completed: 'completed ', archived: 'archived ' } as Partial<Record<TabKey, string>>)[activeTab] ?? '';
  const configTotalPages = Math.max(1, Math.ceil(groupedListTotal / configListItemsPerPage));
  const paginatedConfigs = serverTotalJobs
    ? totalJobsPaged.items
    : collapsedConfigs.slice(
      (configListPage - 1) * configListItemsPerPage,
      configListPage * configListItemsPerPage,
    );

  /* The job cards' Completed figure: completed-session counts for every
     interview in the lineage of each job ON THIS PAGE — fetched as the page
     comes into view, each interview once, so paging never re-asks. */
  const visibleLineageKeys = [...new Set(paginatedConfigs.map(configLineageKeyOf))].join('|');
  useEffect(() => {
    if (!visibleLineageKeys) return;
    const keys = new Set(visibleLineageKeys.split('|'));
    requestCompletedCounts([...configs, ...archivedConfigs].filter((c) => keys.has(configLineageKeyOf(c))));
    /* The authoritative "Job Versions" figure for the jobs on this page, in ONE
       request — so the row prints the same number whether or not its version
       panel has ever been opened. See getJobVersionCount. */
    jdLineage.ensureVersionCounts(
      paginatedConfigs.map((c) => c.jd_id).filter((id): id is string => !!id),
    );
    /* Every version's status, for the cards whose job reads Disabled, Archived
       or Draft — that badge is judged on the whole job (jobLockBadgeForCard). */
    jdLineage.ensureFilterLineages(
      paginatedConfigs
        .filter((c) => c.jd_id && jobStatusBadgeKind(c.jd_status))
        .map((c) => ({ key: c.jd_id!, jobId: c.jd_id! })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleLineageKeys, configs, archivedConfigs, inviteCountsTick]);
  /* ── View Versions: interview configs as the version panel's child rows ──
     The panel joins a child to a job version on `jd_id` — every job version is
     a JD row of its own, so that id names one version exactly. Configs are
     bucketed by it here once per render rather than scanned per version. Both
     lists, because archiving an interview does not unmake the version it was
     authored against. */
  const configsByJobVersionId = useMemo(() => {
    const byJobVersion = new Map<string, AIInterviewResponse[]>();
    for (const config of [...configs, ...archivedConfigs]) {
      if (!config.jd_id) continue;
      const bucket = byJobVersion.get(config.jd_id);
      if (bucket) bucket.push(config);
      else byJobVersion.set(config.jd_id, [config]);
    }
    return byJobVersion;
  }, [configs, archivedConfigs]);

  /**
   * One interview config in the shape the version panel reads.
   *
   * `version` is the ORDINAL within its job version, oldest first — the second
   * interview authored against job V3 is v2 there. Derived rather than read,
   * because an interview config carries no version number of its own; it is the
   * same rule the panel documents for assessments, whose numbers likewise
   * restart per job version, applied to the one fact this data does have.
   *
   * `completed_count` comes from `completedCounts`, fetched per interview when
   * its job's versions are opened — the list endpoint returns no
   * finished-session figure. It stays unset until then, because a zero would
   * read as "nobody finished" rather than "not counted".
   */
  const toInterviewVersionRow = (config: AIInterviewResponse, ordinal: number): AssessmentVersionRow => ({
    id: config.id,
    short_id: config.display_id,
    title: config.jd_title || config.position,
    version: ordinal,
    status: normalizeConfigStatus(config.status),
    created_at: config.created_at,
    created_by_name: config.created_by_name,
    /* Both undefined until /invitation-counts lands — the cells (and the job
       version's totals) show a dash rather than the list's `invitations_count`
       first and this total after, or a false 0. Same source as the job row. */
    invitations_count: invitationTotals[config.id],
    completed_count: completedCounts[config.id],
    jd_id: config.jd_id,
    jd_version: config.jd_version,
  });

  /**
   * Every interview in one job's lineage, numbered per job version.
   */
  const interviewVersionRows = (jdId?: string): AssessmentVersionRow[] => {
    if (!jdId) return [];
    const lineage = jdLineage.lineages[jdId];
    if (!lineage) return [];
    return lineage.flatMap((jobVersion) =>
      (configsByJobVersionId.get(jobVersion.id) ?? [])
        .slice()
        .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime())
        .map((config, index) => toInterviewVersionRow(config, index + 1)),
    );
  };

  /* A row restored open by list-state persistence was never clicked, so the
     toggle's fetch never ran and its panel would sit on a spinner forever. This
     fills the lineage once the configs themselves have landed. The loader
     no-ops on a cache hit, so re-running is free. The same effect, for the same
     reason, as the one on the Assessments list. */
  useEffect(() => {
    if (!openVersionsFor) return;
    const row = [...configs, ...archivedConfigs].find((config) => config.id === openVersionsFor);
    if (!row?.jd_id) return;
    jdLineage.ensureLoaded(row.jd_id, row.jd_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openVersionsFor, configs, archivedConfigs]);

  /* The Interview Versions table's Completed column. The list endpoint carries
     no finished-session figure, so when a job's versions are opened, each of
     its interviews asks for a page_size-1 page of completed sessions and keeps
     the total — a handful of requests, once per interview, only for the job
     being looked at. Until one lands its cell shows a dash, not a false 0. */
  useEffect(() => {
    if (!openVersionsFor) return;
    const all = [...configs, ...archivedConfigs];
    const row = all.find((config) => config.id === openVersionsFor);
    if (!row) return;
    const key = configLineageKeyOf(row);
    requestCompletedCounts(all.filter((c) => configLineageKeyOf(c) === key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openVersionsFor, configs, archivedConfigs, inviteCountsTick]);

  /* The panel's wording for this page. Everything else about it — columns,
     spacing, chips, date format, the nesting — is the Assessments page's and is
     not restated here. */
  const INTERVIEW_VOCABULARY: VersionHistoryVocabulary = {
    ...ASSESSMENT_VOCABULARY,
    childSingular: 'Interview',
    childPlural: 'Interviews',
    childVersionsHeading: 'Interview Versions',
    childNone: 'No interview',
    detailColumn: { label: 'Mode', minW: 'min-w-[130px]' },
    extraDetailColumn: { label: 'Rounds', minW: 'min-w-[170px]' },
    childCompletedColumn: true,
    statusLabel: (status?: string) => getStatusLabel(String(status ?? '')),
  };

  /**
   * One interview version's Actions cell, built to the Assessment page's own
   * template (`renderAssessmentQuickActions` + the compact `renderAssessmentMenu`):
   * the Share / Track / Result icon trio, then a portalled 3-dot menu, every
   * control the 28px bordered square so the cell reads as one cluster. The
   * ACTIONS themselves are the interview's — the same handlers the card row
   * carries — because that is what this row can actually do, exactly as the
   * child table's Rounds column swaps in for the assessment page's Round
   * Weightage.
   *
   * The menu is keyed `version:<id>`, never the bare config id: the card at the
   * top of the panel is one of these same interviews, and a shared key would
   * open both dropdowns at once.
   */
  const renderInterviewVersionActions = (config: AIInterviewResponse, completedOverride?: number) => {
    const normalizedStatus = normalizeConfigStatus(config.status);
    const isPublished = normalizedStatus === 'published';
    const invitations = config.invitations_count ?? 0;
    const hasBeenShared = invitations > 0;
    /* View Results is gated on the COMPLETED count, not invitations: an
       interview can be shared with candidates who haven't finished it yet, in
       which case there's still nothing to show on the results page.
       `completedOverride` is the flat list's own per-row count (fetched
       separately — see AllInterviewsTable's `getInvitationCounts`);
       `completedCounts[config.id]` is the version panel's lazy count; either
       falls back to `config.completed_count` when set. */
    const completedCount = completedOverride ?? completedCounts[config.id] ?? config.completed_count ?? 0;
    const hasCompletedSessions = completedCount > 0;
    const menuKey = `version:${config.id}`;
    // Disabled or Archived job: the view items stay, every action is listed but inert.
    const jdLockReason = jdActionLockReason(config.jd_status) ?? '';
    const jdLocked = !!jdLockReason;

    // Every action lives in the 3-dot menu — the row carries no quick-action
    // buttons of its own.
    return (
      <div className="flex items-center">
        {/* Compact 3-dot menu, portalled to <body> so the panel table's
            overflow box cannot clip it (see `menuAnchor`). */}
        <div className="relative">
          <IconButton bare label="More actions"
            type="button"
            data-ai-version-menu-trigger
            onClick={(e) => {
              e.stopPropagation();
              const willOpen = openMenuId !== menuKey;
              if (willOpen) {
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setMenuDropUp(window.innerHeight - rect.bottom < 280);
                setMenuAnchor({ top: rect.top, bottom: rect.bottom, right: rect.right });
              }
              setOpenMenuId(willOpen ? menuKey : null);
            }}
            className="tf-kebab-btn"
          >
            <MoreVertical className="w-4 h-4" />
          </IconButton>

          {openMenuId === menuKey && menuAnchor && typeof document !== 'undefined' && createPortal(
            <>
            {/* Phones: a bottom sheet over a dimmed page (the `DropdownMenu
                mobileSheet` look). The backdrop carries the trigger marker so the
                shared outside-click handler leaves it alone and its own click
                closes the sheet without reaching the row underneath. */}
            {isPhoneWidth() && (
              <div
                aria-hidden
                data-ai-version-menu-trigger
                onClick={() => setOpenMenuId(null)}
                className="fixed inset-0 z-[9998] bg-[var(--raw-rgba-0-0-0-0p4)] animate-in fade-in duration-200 motion-reduce:animate-none"
              />
            )}
            <div
              ref={versionMenuRef}
              data-tf-popover
              className="fixed w-52 max-w-[calc(100vw-16px)] bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-gray-200 dark:border-slate-700/60 py-1 z-[9999] max-h-[70dvh] overflow-y-auto max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:max-w-full max-sm:max-h-[80dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:p-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none max-sm:[&>button]:min-h-12 max-sm:[&>button]:px-3 max-sm:[&>button]:rounded-md"
              style={isPhoneWidth() ? undefined : {
                top: menuDropUp ? undefined : menuAnchor.bottom + 4,
                bottom: menuDropUp ? Math.max(8, window.innerHeight - menuAnchor.top + 4) : undefined,
                left: Math.max(8, menuAnchor.right - 208),
              }}
            >
              {/* Not on a Draft: a draft is opened through Continue Editing
                  below, on the Configure page it is still being built on —
                  the Assessments View Details rule. */}
              {config.status !== 'draft' && (
                <button
                  onClick={() => { router.push(interviewDetailsHref(config.id)); setOpenMenuId(null); }}
                  className={VERSION_MENU_ITEM_CLASS}
                >
                  <Eye className="w-4 h-4 flex-shrink-0 text-menu-icon-view" />
                  <span className={MENU_ITEM_SCALE_CLASS}>View Details</span>
                </button>
              )}
              {/* Continue Editing — moved here from the job row, which now
                  reports the job as a whole, as the Assessments Job List does.
                  A disabled job lists the same items as a live one, greyed with
                  the reason, so the menu keeps its shape whatever the job status. */}
              {config.status === 'draft' && config.jd_id && (() => {
                const continueBlocked = jdLocked
                  ? jdLockReason
                  : !canUpdateAIInterviews
                    ? 'You do not have permission to edit AI interviews'
                    : '';
                return (
                  <button
                    onClick={() => {
                      if (continueBlocked) return;
                      setOpenMenuId(null);
                      // Resumes at the step the draft was left on.
                      void resolveAIInterviewDraftResumeHref(config.id, config.jd_id!).then((href) => router.push(href));
                    }}
                    disabled={jdLocked}
                    aria-disabled={!!continueBlocked}
                    title={continueBlocked}
                    className={continueBlocked ? VERSION_MENU_ITEM_DISABLED_CLASS : VERSION_MENU_ITEM_CLASS}
                  >
                    <Pencil className={`w-4 h-4 flex-shrink-0 ${continueBlocked ? '' : 'text-menu-icon-edit'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>Continue Editing</span>
                  </button>
                );
              })()}
              {/* Edit — a published version nobody has been invited to can still
                  be edited. Once any invite exists the version is locked (every
                  candidate sits the same interview) and the tooltip says to
                  duplicate it instead — the Assessments Edit rule. */}
              {isPublished && config.jd_id && (() => {
                const editBlocked = jdLocked
                  ? jdLockReason
                  : !canUpdateAIInterviews
                    ? 'You do not have permission to edit AI interviews'
                    : interviewEditBlockedReason(config);
                return (
                  <button
                    onClick={() => {
                      if (editBlocked) return;
                      setOpenMenuId(null);
                      router.push(aiInterviewConfigureHref(config.id, config.jd_id!));
                    }}
                    disabled={!!editBlocked && (jdLocked || canUpdateAIInterviews)}
                    aria-disabled={!!editBlocked}
                    title={editBlocked || 'Edit this version'}
                    className={editBlocked ? VERSION_MENU_ITEM_DISABLED_CLASS : VERSION_MENU_ITEM_CLASS}
                  >
                    <Pencil className={`w-4 h-4 flex-shrink-0 ${editBlocked ? '' : 'text-menu-icon-edit'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>Edit</span>
                  </button>
                );
              })()}
              {isPublished && (() => {
                const inviteBlocked = jdLocked
                  ? jdLockReason
                  : !canInviteAIInterviews
                    ? 'You do not have permission to invite candidates'
                    : '';
                return (
                  <button
                    onClick={() => {
                      if (inviteBlocked) return;
                      openInterviewInvite(config); setOpenMenuId(null);
                    }}
                    disabled={jdLocked}
                    aria-disabled={!!inviteBlocked}
                    title={inviteBlocked}
                    className={inviteBlocked ? VERSION_MENU_ITEM_DISABLED_CLASS : VERSION_MENU_ITEM_CLASS}
                  >
                    <Send className={`w-4 h-4 flex-shrink-0 ${inviteBlocked ? '' : 'text-menu-icon-share'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>Invite</span>
                  </button>
                );
              })()}
              {/* Track / View Results — always listed, but disabled (reason in
                  the tooltip) until at least one invite exists: before that
                  there is nothing to track and no session to score. */}
              <button
                onClick={() => { if (!hasBeenShared) return; handleViewInvitations(config); setOpenMenuId(null); }}
                disabled={!hasBeenShared}
                title={hasBeenShared ? `Track invitation status (${invitations})` : 'Share the interview to track invitations'}
                className={hasBeenShared ? VERSION_MENU_ITEM_CLASS : VERSION_MENU_ITEM_DISABLED_CLASS}
              >
                <Radar className={`w-4 h-4 flex-shrink-0 ${hasBeenShared ? 'text-brand-cyan' : ''}`} />
                <span className={MENU_ITEM_SCALE_CLASS}>Track{hasBeenShared ? ` (${invitations})` : ''}</span>
              </button>
              {/* View Progress — this version's invite sends (Resume Scoring's View Progress). */}
              <button
                onClick={() => { setProgressFor(config); setOpenMenuId(null); }}
                className={VERSION_MENU_ITEM_CLASS}
              >
                <TrendingUp className="w-4 h-4 flex-shrink-0 text-brand-blue" />
                <span className={MENU_ITEM_SCALE_CLASS}>View Progress</span>
              </button>
              <button
                onClick={() => { if (!hasCompletedSessions) return; router.push(interviewDetailsHref(config.id, 'results')); setOpenMenuId(null); }}
                disabled={!hasCompletedSessions}
                title={
                  hasCompletedSessions
                    ? 'View interview results'
                    : hasBeenShared
                      ? 'No candidates have completed this interview yet'
                      : isPublished
                        ? 'Share the interview to view results'
                        : 'Publish the interview to view results'
                }
                className={hasCompletedSessions ? VERSION_MENU_ITEM_CLASS : VERSION_MENU_ITEM_DISABLED_CLASS}
              >
                <BarChart2 className={`w-4 h-4 flex-shrink-0 ${hasCompletedSessions ? 'text-menu-icon-view' : ''}`} />
                <span className={MENU_ITEM_SCALE_CLASS}>View Results</span>
              </button>
              {/* Duplicate — creates the next version. Disabled (reason in the
                  tooltip) for a draft, for a version nobody was invited to
                  (edit it instead), while another draft is open in the lineage,
                  and at the version cap: the Assessments Duplicate gate. */}
              {(() => {
                const dupBlocked = jdLocked
                  ? jdLockReason
                  : interviewDuplicateBlockedReason(
                    config,
                    [...configs, ...archivedConfigs],
                    canCreateAIInterviews,
                  );
                return (
                  <button
                    onClick={() => {
                      if (dupBlocked) return;
                      void handleCloneConfig(config);
                    }}
                    disabled={!!dupBlocked && (jdLocked || canCreateAIInterviews)}
                    aria-disabled={!!dupBlocked}
                    title={dupBlocked || 'Duplicate as a new version'}
                    className={dupBlocked ? VERSION_MENU_ITEM_DISABLED_CLASS : VERSION_MENU_ITEM_CLASS}
                  >
                    <Copy className={`w-4 h-4 flex-shrink-0 ${dupBlocked ? '' : 'text-menu-icon-download'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>Duplicate</span>
                  </button>
                );
              })()}
              {/* Revoke pending invites — one click, no manual selection,
                  unlike the Track popup's checkbox-driven bulk revoke.
                  Mirrors the Assessments kebab-menu action: only meaningful
                  once at least one invite exists, and repeatable (unlike
                  Assessment's one-shot invite batch, an AI Interview config
                  can be shared with new candidates at any time, so there is
                  no "already revoked" permanent seal here — the confirm
                  modal's live count simply reads 0 once nothing is pending). */}
              {isPublished && hasBeenShared && (() => {
                const revokeBlocked = jdLocked
                  ? jdLockReason
                  : !canInviteAIInterviews
                    ? 'You do not have permission to invite candidates'
                    : '';
                return (
                  <button
                    onClick={() => {
                      if (revokeBlocked) return;
                      void handleOpenRevokePendingModal(config);
                    }}
                    disabled={jdLocked}
                    aria-disabled={!!revokeBlocked}
                    title={revokeBlocked || 'Revoke every invite not yet opened by its candidate'}
                    className={`group w-full px-4 py-2.5 text-left text-sm flex items-center gap-2 transition-colors ${
                      revokeBlocked
                        ? 'text-gray-400 cursor-not-allowed'
                        : 'text-destructive'
                    }`}
                  >
                    <Ban className={`w-4 h-4 flex-shrink-0 ${revokeBlocked ? 'text-gray-300' : ''}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>Revoke pending invites</span>
                  </button>
                );
              })()}
              <div className="my-1 h-px bg-gray-100 dark:bg-slate-800" />
              {/* No Archive on a Draft — the Assessments rule: an unpublished
                  version has nothing to archive; it is deleted instead. */}
              {normalizedStatus !== 'draft' && (() => {
                const isArchived = normalizedStatus === 'archived';
                const archiveBlocked = jdLocked
                  ? jdLockReason
                  : !canArchiveAIInterviews
                    ? `You do not have permission to ${isArchived ? 'unarchive' : 'archive'} AI interviews`
                    : '';
                const ArchiveIcon = isArchived ? ArchiveRestore : Archive;
                return (
                  <button
                    onClick={() => {
                      if (archiveBlocked) return;
                      if (isArchived) handleUnarchiveConfig(config);
                      else handleArchiveConfig(config);
                    }}
                    disabled={jdLocked}
                    aria-disabled={!!archiveBlocked}
                    title={archiveBlocked}
                    className={archiveBlocked ? VERSION_MENU_ITEM_DISABLED_CLASS : VERSION_MENU_ITEM_CLASS}
                  >
                    <ArchiveIcon className={`w-4 h-4 flex-shrink-0 ${archiveBlocked ? '' : 'text-menu-icon-archive'}`} />
                    <span className={MENU_ITEM_SCALE_CLASS}>{isArchived ? 'Unarchive' : 'Archive'}</span>
                  </button>
                );
              })()}
              {(() => {
                const deleteBlocked = jdLocked
                  ? jdLockReason
                  : !canDeleteAIInterviews
                    ? 'You do not have permission to delete AI interviews'
                    : hasBeenShared
                      ? 'Cannot delete — candidates have already started this interview'
                      : '';
                return (
                  <button
                    onClick={() => {
                      if (deleteBlocked) return;
                      handleDeleteConfig(config);
                    }}
                    disabled={jdLocked || hasBeenShared}
                    aria-disabled={!!deleteBlocked}
                    title={deleteBlocked}
                    className={`group w-full flex items-center gap-2 px-4 py-2.5 text-sm transition-colors ${
                      deleteBlocked
                        ? 'text-gray-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                        : 'text-destructive hover:bg-gray-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Trash2 className="w-4 h-4 flex-shrink-0" />
                    <span className={MENU_ITEM_SCALE_CLASS}>Delete</span>
                  </button>
                );
              })()}
            </div>
            </>,
            document.body,
          )}
        </div>
      </div>
    );
  };

  const processingTotalPages = Math.max(1, Math.ceil(processingSessions.length / processingItemsPerPage));
  const paginatedProcessingSessions = processingSessions.slice(
    (processingPage - 1) * processingItemsPerPage,
    processingPage * processingItemsPerPage,
  );

  const getStatusLabel = (status: string) => {
    switch (normalizeConfigStatus(status)) {
      case 'published': return 'Active';
      case 'draft': return 'Draft';
      case 'completed': return 'Completed';
      case 'cancelled': return 'Cancelled';
      case 'archived': return 'Archived';
      default: return status;
    }
  };

  const isConfigListTab = ['all', 'published', 'draft', 'completed', 'archived'].includes(activeTab);

  /* Config-list toolbar's filter tags — one per filter `aiFilterCount`
     counts, so the More Filters badge and the tags always agree. Values read
     as the More Filters dropdowns show them. */
  const AI_DATE_FILTER_LABELS: Record<DateFilterKey, string> = {
    all: 'Any date', today: 'Today', yesterday: 'Yesterday', last_week: 'Last week', last_month: 'Last month', custom: 'Custom range…',
  };
  const aiFilterChips: FilterChip[] = ([
    modeFilter !== 'all' && { key: 'mode', label: 'Mode', value: modeFilter === 'timed' ? 'Timed' : 'Conversational', onRemove: () => setModeFilter('all') },
    creatorFilter !== 'all' && { key: 'creator', label: 'Created by', value: creatorLabel(creatorFilter), onRemove: () => setCreatorFilter('all') },
    dateFilter !== 'all' && {
      key: 'created', label: 'Created',
      value: dateFilter === 'custom' && (customDateFrom || customDateTo)
        ? formatChipDateRange(customDateFrom, customDateTo)
        : AI_DATE_FILTER_LABELS[dateFilter],
      onRemove: () => { setDateFilter('all'); setCustomDateFrom(''); setCustomDateTo(''); },
    },
    statusFilter !== 'all' && {
      key: 'status', label: 'Status',
      value: statusFilter === 'published' ? 'Active' : statusFilter === 'draft' ? 'Draft' : 'Archived',
      onRemove: () => setStatusFilter('all'),
    },
    ...jobCountRanges.map((f) => {
      const lo = jobCountFilters[`${f.key}Min` as keyof typeof EMPTY_JOB_COUNT_FILTERS];
      const hi = jobCountFilters[`${f.key}Max` as keyof typeof EMPTY_JOB_COUNT_FILTERS];
      return {
        key: `count-${f.key}`, label: f.label,
        value: lo && hi ? `${lo} – ${hi}` : lo ? `${lo} or more` : `up to ${hi}`,
        onRemove: () => setJobCountFilters((prev) => ({ ...prev, [`${f.key}Min`]: '', [`${f.key}Max`]: '' })),
      };
    }),
  ] as (FilterChip | false)[]).filter(Boolean) as FilterChip[];

  /* Ticked rows a fresh link can be sent to — the Track Invites popup's bulk
     resend rule: Expired, and never once the candidate started or finished.
     Under ANY status bucket (it used to be offered only under the Expired
     filter): the Actions menu counts the eligible rows — "Resend (3 of 10)". */
  const statusResendableSelectedRows = selectedStatusInviteIds.size === 0
    ? []
    : selectedStatusRowsAll.filter((inv) =>
        isExpiredForActions(inv) && !inv.started_at && !inv.completed_at && !isInviteJdDisabled(inv));

  /* A fresh link to each invitation — as a background send (bulk invite
     job, mode resend) that carries on when this page closes and shows in
     the round progress icon. Shared by the Invitation Status tab's and the
     Track popup's bulk Resend. */
  const resendInvitesInBulk = async (targets: { id: string }[]) =>
    resendInBackground(targets);

  const handleStatusBulkResend = async () => {
    const targets = statusResendableSelectedRows;
    if (targets.length === 0) { setStatusBulkResendOpen(false); return; }
    setIsStatusBulkResending(true);
    const { failedCount } = await resendInvitesInBulk(targets);
    // Clear the ticks (hides the Actions bar) only once the send started — on
    // failure the selection stays so the user can retry.
    if (failedCount === 0) setSelectedStatusInviteIds(new Set());
    setStatusBulkResendOpen(false);
    setIsStatusBulkResending(false);
    await loadAllInviteStatuses();
  };

  /* Download PDF Reports from the Invitation Status Actions menu. An
     invitation row IS its session (View Details opens session_id=inv.id), so
     the rows go straight to downloadSessionReports — the same zip, progress
     and toasts as the Candidate Results tab's item. */
  const handleStatusBulkPdfs = async (rows: any[]) => {
    setConfirmStatusPdfsOpen(false);
    if (!canDownloadAIReports || downloadingStatusPdfs) return;
    setDownloadingStatusPdfs({ done: 0, total: 0 });
    const TOAST = { id: 'ai-invite-pdfs' } as const;
    const KEEP = 'You can keep working — the download starts when ready.';
    toast.loading('Preparing PDF reports…', { ...TOAST, description: KEEP });
    try {
      const zipName = `AI_Interview_Invitation_Reports_${new Date().toISOString().slice(0, 10)}.zip`;
      const { downloaded, skipped, failed } = await downloadSessionReports(
        rows, zipName, (done, total) => {
          setDownloadingStatusPdfs({ done, total });
          if (total > 1) toast.loading(`Preparing PDF reports… ${done}/${total}`, { ...TOAST, description: KEEP });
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
      if (downloaded > 0 && failed === 0) setSelectedStatusInviteIds(new Set());
    } catch (err) {
      console.error('[AIInterview] Invitation Status bulk PDF download failed:', err);
      showErrorToast(err, "Couldn't download the reports", isForbiddenError(err)
        ? { id: 'ai-invite-pdfs', description: AI_REPORT_DOWNLOAD_DENIED }
        : { id: 'ai-invite-pdfs', retry: () => { void handleStatusBulkPdfs(rows); } });
    } finally {
      setDownloadingStatusPdfs(null);
    }
  };

  /** Active/Draft/Archived — each a single, unambiguous status, unlike Total
   *  Jobs (every status) or Completed. */
  const isStatusTab = activeTab === 'published' || activeTab === 'draft' || activeTab === 'archived';
  /** Status tabs always render the flat, one-row-per-version table instead
   *  of this component's own card list below. */
  const showUngroupedList = isStatusTab;
  /** Candidate Results / Invitation Status / Active / Draft / Archived: no other status to float, so Sort by is Newest / Oldest only. */
  const dateOnlySort = activeTab === 'candidate-results' || activeTab === 'invitation-status' || isStatusTab;
  /** No AI interview in the module at all (unfiltered stats). Every tab's
   *  search / filter row and Sort hang off this one flag — each tab still keeps
   *  its row while its own search or filter is on — so switching tabs never
   *  adds or drops the row above the tab pills, and the pills stay put. */
  const aiModuleEmpty = stats?.total_configs === 0;
  /** Configured Jobs: the module flag, unless its search / filters are on. */
  const configListEmpty = aiModuleEmpty && !aiFiltersActive;

  /* The grouped job list hands its jobs, in the order shown (sort, search and
     filters applied), to the details page's Prev / Next. */
  const groupedPagerList = isConfigListTab && !showUngroupedList ? GROUPED_PAGER_LIST[activeTab] : undefined;
  /* On the server-paged Total Jobs tab only the page on screen is known here,
     so Prev / Next walks that page. */
  const groupedPagerIds = (serverTotalJobs ? paginatedConfigs : collapsedConfigs).map((c) => c.id).join(',');
  useEffect(() => {
    if (!groupedPagerList || loading) return;
    rememberAIInterviewPagerOrder(groupedPagerList, groupedPagerIds ? groupedPagerIds.split(',') : []);
  }, [groupedPagerList, groupedPagerIds, loading]);

  /* Back to page 1 when the user changes the tab, search, sort or a filter —
     but NOT for the change a list-state restore makes on return from a
     detail page (restoredListKeyRef), which would throw the restored page
     away. Until that restored render arrives nothing is reset. */
  const pageResetMountedRef = useRef(false);
  useEffect(() => {
    // Mount: nothing to reset (page 1 already, or about to be restored).
    if (!pageResetMountedRef.current) { pageResetMountedRef.current = true; return; }
    // The render the restore caused (a ?tab= deep link may ride along in it):
    // keep the restored page, and stop skipping.
    if (restoredListKeyRef.current !== null) { restoredListKeyRef.current = null; return; }
    setConfigListPage(1);
  }, [activeTab, invitedOnly, modeFilter, statusFilter, searchQuery, sortBy, creatorFilter, dateFilter, customDateFrom, customDateTo, jobCountFilters]);

  /* The Processing list: keep the (restored) page as the rows load, and only
     pull it back if the list got shorter than it — it used to snap to 1 on
     every load. */
  useEffect(() => {
    if (processingSessions.length === 0) return;
    const lastPage = Math.max(1, Math.ceil(processingSessions.length / processingItemsPerPage));
    setProcessingPage((p) => Math.min(p, lastPage));
  }, [processingSessions.length, processingItemsPerPage]);

  if (candidateDetailFromModal) {
    // Prev/Next steps through the loaded invitations list for this config.
    const invIdx = invitations.findIndex((i) => i.id === candidateDetailFromModal.id);
    const invCount = invitations.length;
    return (
      <CandidateResultsView
        interview={candidateDetailFromModal}
        tabInUrl={false}
        onBack={() => setCandidateDetailFromModal(null)}
        onNavigateToList={() => setCandidateDetailFromModal(null)}
        currentIndex={invIdx >= 0 ? invIdx : undefined}
        totalCount={invCount || undefined}
        onPrev={invIdx > 0 ? () => handleViewCandidateDetail(invitations[invIdx - 1].id) : undefined}
        onNext={invIdx >= 0 && invIdx < invCount - 1 ? () => handleViewCandidateDetail(invitations[invIdx + 1].id) : undefined}
      />
    );
  }

  // A create quick-action (Job Details → "AI Interview → Create") always leaves
  // this page for the config flow. Hold the loader while it's pending, or the
  // list — breadcrumb included — paints for a frame before the effect above
  // redirects, which reads as a flash of the wrong page. This can't get stuck:
  // that effect either navigates away or strips the param via clearQuickActionUrl.
  const redirectingToConfig = searchParams.get('action') === 'create-ai-interview';

  // Loading state. While redirecting, use the SAME message the config page
  // shows so the chained loaders read as one continuous screen rather than a
  // spinner that restarts with different text.
  // The config redirect keeps the flow spinner (a transient hand-off, not a
  // page load). The initial list load shows a skeleton mirroring the header +
  // interview-config rows instead of a spinner.
  if (redirectingToConfig) {
    return <AIInterviewFlowLoader message="Loading configuration…" />;
  }
  /* Job-row skeleton: the first load's page skeleton, and the Total Jobs list
     while its Refresh runs (as All Interviews swaps its rows for a skeleton). */
  const configRowsSkeleton = (
    <>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="tf-card-soft @container/ai-row p-3 sm:p-4">
                  <div className="flex flex-col gap-3 @6xl/ai-row:flex-row @6xl/ai-row:items-center @6xl/ai-row:gap-4">
                    <div className="flex items-center gap-2.5 min-w-0 @6xl/ai-row:w-[280px] @7xl/ai-row:w-[360px] @6xl/ai-row:flex-shrink-0">
                      <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                      <Skeleton className="h-4 w-16 rounded-md shrink-0" />
                      <Skeleton className="h-4 w-40" />
                    </div>
                    <div className="flex-shrink-0 @6xl/ai-row:w-[104px]">
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                    <div className="tf-grid-stats @6xl/ai-row:flex-1 @6xl/ai-row:min-w-0">
                      {Array.from({ length: 4 }).map((_, j) => (
                        <div key={j} className="space-y-1.5">
                          <Skeleton className="h-3 w-16" />
                          <Skeleton className="h-4 w-10" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
    </>
  );
  if (loading) {
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet dark:shadow-black/40 dark:border dark:border-slate-700/60">
            <Skeleton className="h-4 w-48 mb-4 md:mb-6" />
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 lg:gap-4 mb-5">
              <div className="flex items-start gap-3 min-w-0">
                <Skeleton className="hidden sm:block h-9 w-9 rounded-lg shrink-0" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-56" />
                  <Skeleton className="h-4 w-80 max-w-full" />
                </div>
              </div>
              <div className="flex items-stretch gap-2 sm:gap-3 flex-wrap lg:flex-nowrap">
                <Skeleton className="h-9 w-36 rounded-lg" />
                <Skeleton className="h-9 w-32 rounded-lg" />
                <Skeleton className="h-9 w-40 rounded-lg" />
                <Skeleton className="h-9 w-44 rounded-lg" />
              </div>
            </div>
            {/* "All interviews" hint, then the 4 stat cards in StatsCardGrid's columns. */}
            <Skeleton className="h-3 w-24 mb-2" />
            <div className="tf-stats-2up grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 mb-5 sm:mb-8">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-brand-blue/15 dark:border-brand-blue/25 bg-white dark:bg-slate-900 px-3.5 py-3.5 sm:px-4 sm:py-4">
                  <div className="flex items-start gap-2.5">
                    <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-6 w-10" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {/* Toolbar card — search, filters, Select All · Sort · view toggle. */}
            <div className="tf-card p-3 sm:p-4 mb-4 flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 min-w-48 flex-1 rounded-lg" />
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-24 rounded-lg" />
              <Skeleton className="h-9 w-20 rounded-lg" />
            </div>
            {/* Config rows — one per job, matching the loaded list's row shape */}
            <div className="space-y-3">{configRowsSkeleton}</div>
          </div>
        </div>
      </main>
    );
  }

  const quotaUsedPct = (() => {
    if (isUnlimited || totalUnits <= 0 || availableUnits === null) return 0;
    const used = Math.max(0, totalUnits - availableUnits);
    return Math.min(100, Math.round((used / totalUnits) * 100));
  })();
  const quotaTone = isUnlimited
    ? 'neutral'
    : availableUnits !== null && availableUnits <= 0
    ? 'danger'
    : availableUnits !== null && availableUnits <= 2
    ? 'warning'
    : 'neutral';

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      {/* The page shell and this panel had no dark variants at all, so every
          card inside was painting a dark surface onto a white page. */}
      <div className="tf-page-sheet dark:shadow-black/40 dark:border dark:border-slate-700/60">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Interviews' }]} />
        <PageHelp id="aiInterviews" title={PAGE_HELP.aiInterviews.title} tips={PAGE_HELP.aiInterviews.tips} guideHref="/help?article=ai-interviews" className="mb-4" />
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 lg:gap-4 mb-5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="hidden sm:flex w-9 h-9 rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 items-center justify-center shrink-0">
              <Video className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="min-w-0">
              <h1 className="tf-page-title break-words">
                AI Interview Management
              </h1>
              <p className="tf-meta lg:text-sm mt-0.5 max-w-xl">
                Run live AI-powered interviews where candidates answer in real time{' '}
                <InfoHint text={HELP_TEXT.interviewUnits} label="How AI interview units are used" />
              </p>
            </div>
          </div>
          {/* Phones (as on AI Assessments): Units Left on its own full row, then
              Questions | Invite; labels shorten to fit a half-width box. Create
              sits in the bottom action bar. From sm unchanged. */}
          <div className="max-sm:grid max-sm:grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 sm:flex-wrap xl:flex-nowrap">
            {totalUnits > 0 && (
              <UnitsBadge
                module="AI Interview"
                available={availableUnits}
                total={totalUnits}
                unlimited={isUnlimited}
                className={`max-sm:col-span-2 ${UNITS_BADGE_AS_BUTTON}`}
              />
            )}
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (!canAccessHRQuestionBank) return;
                // Tells the question bank which module to name in its breadcrumb.
                try { sessionStorage.setItem('questionBankSource', 'ai-interviews'); } catch { /* ignore */ }
                router.push('/recruitment/hr-question-bank');
              }}
              aria-disabled={!canAccessHRQuestionBank}
              title={!canAccessHRQuestionBank ? 'You do not have permission to access the HR Question Bank' : undefined}
              icon={<ClipboardList className="w-4 h-4" />}
              className={`min-w-0 px-3 ${!canAccessHRQuestionBank ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span className="truncate sm:hidden">Questions</span>
              <span className="hidden sm:inline">HR Question Bank</span>
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                if (!canShareAIInterviews) return;
                openInterviewInvite();
              }}
              aria-disabled={!canShareAIInterviews}
              className={`px-3 ${(!canShareAIInterviews ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
              title={!canShareAIInterviews ? 'You do not have permission to invite candidates' : ''}
              icon={<Send className="w-4 h-4" />}
            >
              <span className="hidden sm:inline">Send Invite</span>
              <span className="sm:hidden">Invite</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                if (!canCreateAIInterviews) return;
                router.push('/recruitment/ai-interviews/jd-selection');
              }}
              aria-disabled={!canCreateAIInterviews}
              /* No quota badge (3 items): Create takes the full second row on phones. */
              className={`max-lg:hidden px-3 ${totalUnits > 0 ? '' : 'max-sm:col-span-2'} ${(!canCreateAIInterviews ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
              title={!canCreateAIInterviews ? 'You do not have permission to create AI interviews' : ''}
              icon={<Plus className="w-4 h-4" />}
            >
              <span className="sm:hidden">Create Interview</span>
              <span className="hidden sm:inline">Create AI Interview</span>
            </Button>
            <MobileActionBar>
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  if (!canCreateAIInterviews) return;
                  router.push('/recruitment/ai-interviews/jd-selection');
                }}
                aria-disabled={!canCreateAIInterviews}
                className={`${(!canCreateAIInterviews ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                title={!canCreateAIInterviews ? 'You do not have permission to create AI interviews' : ''}
                icon={<Plus className="w-4 h-4" />}
              >
                Create AI Interview
              </Button>
            </MobileActionBar>
          </div>
        </div>

        {/* AI Interview units, in the shared units system: a reminder once 90%
            or more are used, a warning (what is paused) when none are left. */}
        {isAiuPlanActive && !isUnlimited && totalUnits > 0 && availableUnits !== null && unitState(availableUnits, totalUnits) === 'low' && (
          <UnitsNotice kind="low" module="AI Interview" available={availableUnits} total={totalUnits} className="mb-4 sm:mb-6" />
        )}
        {isAiuPlanActive && !isUnlimited && totalUnits > 0 && availableUnits !== null && availableUnits <= 0 && (
          <UnitsNotice kind="out" module="AI Interview" paused="Sending AI interview invites" className="mb-4 sm:mb-6" />
        )}

        {/* Stats Cards — clicking a card drills into the list with the matching tab applied */}
        {(() => {
          // Every config, active + archived, deduped by id — the same set the
          // Total Jobs tab and the All Interviews table are built from.
          const allConfigs = (() => {
            const seen = new Set(configs.map((c) => c.id));
            return [...configs, ...archivedConfigs.filter((a) => !seen.has(a.id))];
          })();
          // A job is a lineage (`jd_short_id`), exactly as the Total Jobs tab
          // collapses its cards, so the card and the tab never disagree.
          const totalJobs = new Set(
            allConfigs.map((c) => c.jd_short_id || c.jd_id || `__unlinked__:${c.id}`),
          ).size;
          /* From /configs/stats (the same WHERE the lists read), so a card
             never depends on how much of the list is loaded. */
          const statsJobs = stats?.total_jobs;
          const statsConfigs = stats?.total_configs;
          const statsActive = stats?.published_configs;
          const cards = [
            {
              label: 'Configured Jobs',
              value: statsJobs ?? (allConfigs.length ? totalJobs : 0),
              // Every config is one interview version, so the versions behind
              // the job count are the configs themselves (Total Interviews).
              versions: (statsConfigs ?? allConfigs.length) as number | undefined,
              icon: Briefcase,
              tab: 'all' as TabKey,
              cardKey: 'jobs' as OverviewCardKey,
            },
            {
              label: 'Total Interviews',
              value: statsConfigs ?? allConfigs.length,
              versions: (statsConfigs ?? allConfigs.length) as number | undefined,
              icon: FileText,
              tab: 'all-interviews' as TabKey,
              cardKey: 'interviews' as OverviewCardKey,
            },
            {
              label: 'Active Interviews',
              // Count Active the SAME way the Active tab does — candidate-flow
              // statuses (in_progress/scheduled/…) are still published configs
              // (see normalizeConfigStatus). Fall back to the backend stat only
              // before the config list has loaded.
              /* The backend counts candidate-flow statuses as Active too
                 (normalizeConfigStatus's rule). */
              value: statsActive ?? configs.filter((c) => normalizeConfigStatus(c.status) === 'published').length,
              versions: (statsActive ?? configs.filter((c) => normalizeConfigStatus(c.status) === 'published').length) as number | undefined,
              icon: Globe,
              tab: 'published' as TabKey,
              cardKey: 'active' as OverviewCardKey,
            },
            {
              label: 'Total Interviewed',
              // Session count — matches the Results tab's pill, like the other
              // cards match theirs; unique candidates (one per email) ride
              // beside it as the pill.
              value: stats?.interview_sessions ?? interviewedCount ?? stats?.completed ?? 0,
              versions: undefined as number | undefined,
              candidates: (stats?.candidates_interviewed ?? undefined) as number | undefined,
              icon: Users,
              tab: 'candidate-results' as TabKey,
              cardKey: 'interviewed' as OverviewCardKey,
            },
          ];
          return (
            <>
            {/* The cards are tenant-wide on purpose; say so, so a filtered list
                below doesn't read as disagreeing with them. */}
            <p className="tf-micro-hint mb-2">
              All interviews{aiFiltersActive ? ' · not affected by search or filters' : ''}
            </p>
            <StatsCardGrid className="mb-5 sm:mb-8" columns={4}>
              {cards.map(({ label, value, versions, candidates, icon: Icon, tab, cardKey }) => (
                <StatsCard
                  key={label}
                  tone="neutral"
                  active={isOverviewCardActive(cardKey)}
                  showClickArrow
                  icon={Icon}
                  label={label}
                  value={value}
                  sparkline={false}
                  onClick={() => openListView(tab, { cardKey })}
                >
                  {versions !== undefined && (
                    <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                      {versions} {versions === 1 ? 'version' : 'versions'}
                    </span>
                  )}
                  {candidates !== undefined && (
                    <span className="tf-badge mt-1.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200 dark:ring-slate-700">
                      {candidates} {candidates === 1 ? 'candidate' : 'candidates'}
                    </span>
                  )}
                </StatsCard>
              ))}
            </StatsCardGrid>
            </>
          );
        })()}

        {pageView === 'list' && (
        <MasterListLayout>
        <div ref={listSectionRef} className="scroll-mt-4" aria-hidden="true" />
        {invitedOnly && (
        <div className="mb-4 flex items-center justify-end gap-2 flex-wrap">
          <span className="tf-badge gap-1.5 bg-brand-cyan/10 text-brand-cyan ring-1 ring-brand-cyan/20">
            <Users className="w-3 h-3" />
            Showing only configs with invitations
            <IconButton bare label="Clear invited filter"
              onClick={() => setInvitedOnly(false)}
              className="ml-1 hover:text-brand-cyan/80"
            >
              <X className="w-3 h-3" />
            </IconButton>
          </span>
        </div>
        )}

        {/* Search + filters, ABOVE the tabs — the Assessments page's order.
            Only on the tabs that list interview configs; the others bring
            their own controls. The Ungrouped view is one of those "own
            controls" tabs too — AllInterviewsTable portals its own toolbar
            into the same slot, so this one steps aside rather than the two
            fighting over one spot. */}
        {/* One toolbar card, laid out like the Job Descriptions page's
            (components/JobsListing.tsx) and the Assessments page's: search +
            More Filters on top, a rule, then the tab pills. The rule is the
            slot's bottom border, so a tab with no toolbar (Settings) leaves no
            stray line above the pills; `[&>*:last-child:not(:first-child)]:mb-3`
            spaces an open filter panel off that rule the way the toolbar row's
            own mb-3 already does when it is alone. */}
        {/* Phones (globals.css, `.tf-jobs-toolbar`): the Job Openings list's lines —
              ( search ............................ ) [⚙]
              [ Configured Jobs 0 | All 2 | Active 1 | Dr… ]   ← pill strip, scrolls sideways
              [ ☐ Select All ▾ ] [ ⇅ Sort ▾ ]
            — the AI Assessments page's phone toolbar, line for line.
            From sm the card is unchanged. */}
        <div className="tf-jobs-toolbar tf-card p-3 sm:p-4 mb-4">

        {/* Shared toolbar slot — every tab's search/filter row renders here:
            the config-list tabs' toolbar just below, and All Interviews /
            Candidate Results / Invitation Status / Activity Logs portal theirs
            in (see their `toolbarSlot` prop), so the search box sits in the
            same spot whichever tab is active. */}
        <div ref={setToolbarSlotEl} className="tf-jobs-slot empty:hidden mb-3 [&>*:last-child:not(:first-child)]:mb-3" />

        {isConfigListTab && !showUngroupedList && !configListEmpty && toolbarSlotEl && createPortal(
          <>
            <ListToolbar
              searchValue={searchQuery}
              searchDebounceMs={0}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search job, JD / AI ID, skill or creator..."
              searchClearable
              // More Filters opens a popup (a bottom sheet on phones) that
              // edits a draft: Apply commits it, closing without Apply drops it.
              onFiltersOpenChange={(open) => {
                setAIFilterDraft(open ? aiFilterValues : null);
                setShowAIFilters(open);
              }}
              filtersOpen={showAIFilters}
              activeFilterCount={aiFilterCount}
              filtersApplied={aiFiltersActive}
              onClearFilters={clearAIInterviewFilters}
              /* Active filter tags: hover popup on More Filters (lg+). */
              filterChips={aiFilterChips}
              trailing={<ListViewToggle value={listDisplayMode} onChange={setListDisplayMode} />}
              filtersPopover={
                /* The custom date range, when picked, takes the row below. */
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                    <div>
                      <label htmlFor="ai-interview-mode" className="block tf-caption mb-1.5">
                        Mode
                      </label>
                      <Dropdown
                        id="ai-interview-mode"
                        value={aiFilterDraft.modeFilter}
                        onChange={(v) => updateAIFilterDraft({ modeFilter: v as typeof modeFilter })}
                        className={AI_FILTER_FIELD_CLASS}
                        options={[
                          { value: 'all', label: 'All modes' },
                          { value: 'timed', label: 'Timed' },
                          { value: 'conversational', label: 'Conversational' },
                        ]}
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-interview-creator" className="block tf-caption mb-1.5">
                        Created by
                      </label>
                      <Dropdown
                        id="ai-interview-creator"
                        value={aiFilterDraft.creatorFilter}
                        onChange={(v) => updateAIFilterDraft({ creatorFilter: v })}
                        className={AI_FILTER_FIELD_CLASS}
                        options={[
                          { value: 'all', label: 'Anyone' },
                          ...(creatorOptions ?? []).map((o) => ({ value: o.value, label: o.label })),
                        ]}
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-interview-date" className="block tf-caption mb-1.5">
                        Created
                      </label>
                      <Dropdown
                        id="ai-interview-date"
                        value={aiFilterDraft.dateFilter}
                        onChange={(v) => updateAIFilterDraft({ dateFilter: v as DateFilterKey })}
                        className={AI_FILTER_FIELD_CLASS}
                        options={[
                          { value: 'all', label: 'Any date' },
                          { value: 'today', label: 'Today' },
                          { value: 'yesterday', label: 'Yesterday' },
                          { value: 'last_week', label: 'Last week' },
                          { value: 'last_month', label: 'Last month' },
                          { value: 'custom', label: 'Custom range…' },
                        ]}
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-interview-status" className="block tf-caption mb-1.5">
                        Status
                      </label>
                      <Dropdown
                        id="ai-interview-status"
                        value={aiFilterDraft.statusFilter}
                        onChange={(v) => updateAIFilterDraft({ statusFilter: v as typeof statusFilter })}
                        className={AI_FILTER_FIELD_CLASS}
                        options={[
                          { value: 'all', label: 'All statuses' },
                          { value: 'published', label: 'Active' },
                          { value: 'draft', label: 'Draft' },
                          { value: 'archived', label: 'Archived' },
                        ]}
                      />
                    </div>
                    {aiFilterDraft.dateFilter === 'custom' && (
                      <>
                        <FilterRangeRow>
                          <div>
                            <label htmlFor="ai-interview-created-from" className="block tf-caption mb-1.5">
                              Created from
                            </label>
                            <DateField
                              id="ai-interview-created-from"
                              today={istDayKey()}
                              value={aiFilterDraft.customDateFrom}
                              max={aiFilterDraft.customDateTo || undefined}
                              onChange={(v) => updateAIFilterDraft({ customDateFrom: v })}
                            />
                          </div>
                          <div>
                            <label htmlFor="ai-interview-created-to" className="block tf-caption mb-1.5">
                              Created to
                            </label>
                            <DateField
                              id="ai-interview-created-to"
                              today={istDayKey()}
                              value={aiFilterDraft.customDateTo}
                              min={aiFilterDraft.customDateFrom || undefined}
                              onChange={(v) => updateAIFilterDraft({ customDateTo: v })}
                            />
                          </div>
                        </FilterRangeRow>
                      </>
                    )}
                    {/* Per-job count columns — Configured Jobs only (server-side). */}
                    {activeTab === 'all' && JOB_COUNT_FIELDS.map((f) => (
                      <FilterNumberRange key={f.key} idPrefix={`ai-job-${f.key}`} label={f.label}
                        min={aiFilterDraft[`${f.key}Min` as keyof typeof EMPTY_JOB_COUNT_FILTERS]}
                        max={aiFilterDraft[`${f.key}Max` as keyof typeof EMPTY_JOB_COUNT_FILTERS]}
                        onMinChange={(v) => updateAIFilterDraft({ [`${f.key}Min`]: v })}
                        onMaxChange={(v) => updateAIFilterDraft({ [`${f.key}Max`]: v })} />
                    ))}
                  </div>
                  {/* Active filter tags — the popup's last line (phones / tablets). */}
                  <FilterChipsPanelLine chips={aiFilterChips} />
                </>
              }
              filtersPopoverFooter={
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={aiFilterDraft.modeFilter === 'all' && aiFilterDraft.creatorFilter === 'all' && aiFilterDraft.dateFilter === 'all' && aiFilterDraft.statusFilter === 'all' && !aiFilterDraft.customDateFrom && !aiFilterDraft.customDateTo && !Object.keys(EMPTY_JOB_COUNT_FILTERS).some((k) => aiFilterDraft[k as keyof typeof EMPTY_JOB_COUNT_FILTERS])}
                    onClick={() => updateAIFilterDraft({ modeFilter: 'all', creatorFilter: 'all', dateFilter: 'all', statusFilter: 'all', customDateFrom: '', customDateTo: '', ...EMPTY_JOB_COUNT_FILTERS })}
                  >
                    Clear all
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      // The page-reset effect sends the list back to page 1.
                      setModeFilter(aiFilterDraft.modeFilter);
                      setCreatorFilter(aiFilterDraft.creatorFilter);
                      setDateFilter(aiFilterDraft.dateFilter);
                      setStatusFilter(aiFilterDraft.statusFilter);
                      setCustomDateFrom(aiFilterDraft.customDateFrom);
                      setCustomDateTo(aiFilterDraft.customDateTo);
                      setJobCountFilters((Object.keys(EMPTY_JOB_COUNT_FILTERS) as (keyof typeof EMPTY_JOB_COUNT_FILTERS)[])
                        .reduce((acc, k) => ({ ...acc, [k]: aiFilterDraft[k] }), EMPTY_JOB_COUNT_FILTERS));
                      setAIFilterDraft(null);
                      setShowAIFilters(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              }
            />
          </>,
          toolbarSlotEl,
        )}

        {/* Tabs — below the search row inside the same card, in the Job
            Descriptions page's status-pill row (no "Show:" label). */}
        <div className="tf-jobs-contents flex items-start justify-between gap-2 flex-wrap">
        <div className="tf-jobs-contents flex items-center gap-1.5 flex-wrap w-full">
          {/* Select all, before the pills (as on Assessments). The tab on screen
              draws its own into this slot; Configured Jobs — and Activity Logs /
              Settings, which have no rows — show it greyed out. `tf-jobs-select`:
              phones put it on the Sort · Refresh line (globals.css). */}
          {/* The greyed Select All is always the slot's first child and hides once
              the tab's own one is portalled in after it, so the slot never
              empties while a tab loads and the pills beside it don't jump. */}
          <div ref={setSelectAllSlotEl} className="tf-jobs-select flex [&:has(>:nth-child(2))>:first-child]:hidden">
            {(
              <ToolbarSelectAll
                disabled
                disabledReason={activeTab === 'all' ? 'Select all is not available on Configured Jobs' : (['all-interviews', 'published', 'draft', 'archived', 'candidate-results', 'invitation-status'] as TabKey[]).includes(activeTab) ? 'Loading…' : 'Nothing to select here'}
                selectedCount={0}
                allSelected={false}
                pageCount={0}
                onSelectPage={() => {}}
                onClear={() => {}}
              />
            )}
          </div>
          {/* `contents` from sm (the row as before). Phones (--line): an underlined
              strip of the VIEW tabs across the card's top; Active / Draft /
              Archived move into the status menu on the search line below. */}
          <div className="tf-jobs-status-tabs contents" role="tablist" aria-label="AI interview views">
          {(() => {
            // Server counts (/configs/stats, the same shared WHERE the lists
            // page with), as on Assessments. `configs` now holds only the
            // pages loaded so far, so tallying it under-counted every pill.
            return [
              /* Total Jobs' pill follows its search + filters: the list's own
                 server total (the WHERE /configs/stats counts with). */
              { key: 'all', label: 'Configured Jobs', count: serverTotalJobs && aiFiltersActive && !totalJobsWaiting ? groupedListTotal : stats?.total_jobs ?? 0 },
              { key: 'all-interviews', label: 'All Interviews', short: 'All', count: stats?.total_configs ?? 0 },
              { key: 'published', label: 'Active', count: stats?.published_configs ?? 0 },
              { key: 'draft', label: 'Draft', count: stats?.draft_configs ?? 0 },
              { key: 'archived', label: 'Archived', count: stats?.archived_configs ?? 0 },
            ];
          })().map(tab => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => openListView(tab.key as TabKey, { scroll: false })}
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? 'page' : undefined}
                className={`px-2.5 h-9 inline-flex items-center rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                    : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
                }`}
              >
                {/* Phones: the Assessments page's short labels ("All", "Invites"). */}
                {'short' in tab && tab.short ? (
                  <>
                    <span className="max-sm:hidden">{tab.label}</span>
                    <span className="sm:hidden">{tab.short}</span>
                  </>
                ) : tab.label}
                <span className={`ml-1.5 px-1.5 py-0.5 rounded text-xs font-semibold tabular-nums ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white text-brand-blue ring-1 ring-brand-blue/15 dark:bg-slate-800'
                }`}>
                  {tab.count.toLocaleString()}
                </span>
              </button>
            );
          })}
          {/* Candidates and invitations — their own group, divided off from
              the interview lists the way Activity Logs / Settings are. */}
          <div className="max-md:contents flex items-center gap-1.5 flex-wrap md:ml-1 md:border-l-2 md:border-gray-400 dark:md:border-slate-500 md:pl-2">
            {([
              // Candidate sessions across every interview — the Assessments
              // page's tab of the same name, for AI interviews.
              { key: 'candidate-results', label: 'Results', count: interviewedCount ?? stats?.completed ?? 0 },
              // Every invitation across every interview — the Assessments
              // page's Invitation Status tab, for AI interviews.
              { key: 'invitation-status', label: 'Invitation Status', short: 'Invites', count: stats?.candidates_invited ?? 0 },
            ] as const).map(tab => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => openListView(tab.key as TabKey, { scroll: false })}
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-2.5 h-9 inline-flex items-center rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                      : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
                  }`}
                >
                  {'short' in tab && tab.short ? (
                    <>
                      <span className="max-sm:hidden">{tab.label}</span>
                      <span className="sm:hidden">{tab.short}</span>
                    </>
                  ) : tab.label}
                  {'count' in tab && (
                    <span className={`ml-1 px-1 py-0.5 rounded text-xs font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-brand-blue ring-1 ring-brand-blue/15 dark:bg-slate-800'
                    }`}>
                      {tab.count.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="max-md:contents flex items-center gap-1.5 flex-wrap md:ml-1 md:border-l-2 md:border-gray-400 dark:md:border-slate-500 md:pl-2">
            {([
              { key: 'settings', label: 'Settings' },
            ] as const).map(tab => {
              const isActive = activeTab === tab.key;
              return (
                /* Icon-only, as on Assessments. IconButton (no wrapper element), so on
                   phones the tab strip's `> div > button` styles still reach it. */
                <IconButton
                  bare
                  key={tab.key}
                  label={tab.label}
                  tooltipPosition="bottom"
                  onClick={() => openListView(tab.key as TabKey, { scroll: false })}
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-9 h-9 !px-0 inline-flex items-center justify-center rounded-lg transition-all ${
                    isActive
                      ? 'bg-brand-blue text-white shadow-sm shadow-brand-blue/25'
                      : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/10 hover:text-brand-blue'
                  }`}
                >
                  <Settings className="w-4 h-4" aria-hidden />
                </IconButton>
              );
            })}
          </div>
          </div>
          {/* Phones: Clear Sort, the Sort menu and Refresh on a line of their own, right. */}
          <div className="tf-jobs-tools contents">
          {/* Clear Sort (portalled in by All Interviews) and Sort by — in the
              tabs line, just before Refresh, as Clear Sort sits on Assessments. */}
          <span ref={setSortActionSlotEl} className="flex items-center empty:hidden" />
          {/* Sort by — moved out of More Filters to sit before Refresh, in the
              shared SortByControl's shape (components/ui/select-all-menu.tsx):
              the label always shown, p-1 + h-7 = the toolbar's 36px band and
              14px text at every width, like the controls beside it. The
              options carry their own direction (Newest / Oldest), so there is
              no order toggle. Only on the grouped job list, the one list it sorts. */}
          {(isConfigListTab || activeTab === 'all-interviews' || dateOnlySort) && !aiModuleEmpty && (() => {
            const sortOptions = [
              { value: 'newest', label: 'Newest' },
              { value: 'oldest', label: 'Oldest' },
              ...(dateOnlySort ? [] : [
                { value: 'active', label: 'Active first' },
                { value: 'draft', label: 'Draft first' },
              ]),
            ];
            const sortValue = dateOnlySort ? (sortBy === 'oldest' ? 'oldest' : 'newest') : sortBy;
            const sortControl = (
            <div className="tf-jobs-sort flex items-center gap-2">
              <label htmlFor="ai-interview-sort" className="tf-label whitespace-nowrap">Sort by</label>
              <div className="inline-flex items-center bg-brand-blue/5 rounded-lg p-1 transition-all">
                <Dropdown
                  id="ai-interview-sort"
                  ariaLabel="Sort by"
                  value={sortValue}
                  onChange={(v) => setSortBy(v as typeof sortBy)}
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
                  value={sortValue}
                  options={sortOptions}
                  onChange={(v) => setSortBy(v as typeof sortBy)}
                />
              </>
            );
          })()}

          </div>
          </div>
        </div>
        {/* Actions (N) + Clear for ticked rows land on this third line. */}
        <div data-list-bulk-slot className="empty:hidden mt-3 max-sm:mt-0 basis-full order-last flex flex-wrap items-center gap-2" />
        </div>{/* closes toolbar card */}

        {/* Main Content. Like the Job Descriptions and Assessments pages, the
            lists and tables sit straight on the page with their own borders —
            no outer box — and `[&>div]:p-0` drops the inset padding each tab's
            wrapper kept for that box, so the rows line up with the toolbar
            card above. Settings is a form, not a list, so it alone keeps the
            card.
            No min-height: the list is as tall as its rows, like Job Openings,
            so a short list doesn't leave a screen of empty space below. */}
        <div ref={listBodyRef} className={activeTab === 'settings'
          ? 'tf-card-soft'
          : '[&>div]:p-0'}>
          {/* All Interviews — flat, one row per interview config/version,
              the same shape as the Assessments page's "All Assessments"
              table, as opposed to the Total Jobs tab's one-card-per-job
              (collapsed lineage) list below. */}
          {activeTab === 'all-interviews' && <AllInterviewsTable seedConfigs={tableSeedConfigs} toolbarSlot={toolbarSlotEl} moduleEmpty={aiModuleEmpty} selectAllSlot={selectAllSlotEl} sortActionSlot={sortActionSlotEl} defaultSort={sortBy} refreshSignal={refreshSignal} renderRowActions={renderInterviewVersionActions} displayMode={listDisplayMode} onDisplayModeChange={setListDisplayMode} bulkActions={interviewBulkActions} canExport={canExportAIInterviews} onBeforeExport={(info) => aiInterviewService.logListExport(info, { strict: true })} onVisibleRowsChange={(rows) => { void loadConfigsForVisibleJobs(rows); }} />}

          {/* Active/Draft/Archived, Ungrouped — the same flat table as All
              Interviews, locked to this tab's own status so no other status's
              jobs or versions show up in it. */}
          {showUngroupedList && (
            <AllInterviewsTable
              moduleEmpty={aiModuleEmpty}
              key={activeTab}
              toolbarSlot={toolbarSlotEl}
              selectAllSlot={selectAllSlotEl}
              sortActionSlot={sortActionSlotEl}
              defaultSort={sortBy === 'oldest' ? 'oldest' : 'newest'}
              seedConfigs={tableSeedConfigs}
              refreshSignal={refreshSignal}
              fixedStatus={activeTab as 'published' | 'draft' | 'archived'}
              renderRowActions={renderInterviewVersionActions}
              displayMode={listDisplayMode}
              onDisplayModeChange={setListDisplayMode}
              bulkActions={interviewBulkActions}
              canExport={canExportAIInterviews}
              onBeforeExport={(info) => aiInterviewService.logListExport(info, { strict: true })}
              onVisibleRowsChange={(rows) => { void loadConfigsForVisibleJobs(rows); }}
            />
          )}

          {isConfigListTab && !showUngroupedList && (
            <div className="p-3 sm:p-6">
              {serverTotalJobs && totalJobsWaiting ? (
                <div
                  aria-busy="true"
                  aria-label="Refreshing jobs"
                  className={listDisplayMode === 'grid' ? 'tf-grid-3 items-start' : 'space-y-3'}
                >
                  {configRowsSkeleton}
                </div>
              ) : (serverTotalJobs ? totalJobsPaged.error && totalJobsPaged.items.length === 0 : configsLoadError && configs.length === 0) ? (
                <LoadErrorState
                  what="AI interviews"
                  error={serverTotalJobs ? totalJobsPaged.error : configsLoadError}
                  onRetry={serverTotalJobs ? totalJobsPaged.refresh : () => { void loadData(); }}
                  retrying={serverTotalJobs && totalJobsPaged.refreshing}
                />
              ) : (serverTotalJobs ? (totalJobsWaiting ? false : groupedListTotal === 0) : collapsedConfigs.length === 0) ? (
                <IllustratedEmptyState
                  bordered={false}
                  className="sm:py-14"
                  illustration={listNarrowed ? <IconTileIllustration icon={Search} /> : <FolderIconIllustration icon={Video} />}
                  title={listNarrowed ? 'No matches found' : tenantHasConfigs ? `No ${emptyTabLabel}interviews yet` : 'No AI interviews yet'}
                  description={listNarrowed
                    ? searchQuery.trim()
                      ? `We couldn't find anything matching "${searchQuery.trim()}"${aiFilterCount > 0 || invitedOnly ? ' with the current filters' : ''}. Try a different search or clear the filters.`
                      : 'No interviews match the current filters. Try changing or clearing them.'
                    : tenantHasConfigs
                      ? `There are no ${emptyTabLabel}interviews to show here.`
                      : 'Set up your first AI interview to start evaluating candidates with multi-round, AI-driven assessments.'}
                >
                  {!listNarrowed && !tenantHasConfigs && (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => {
                        if (!canCreateAIInterviews) return;
                        router.push('/recruitment/ai-interviews/jd-selection');
                      }}
                      aria-disabled={!canCreateAIInterviews}
                      className={`${(!canCreateAIInterviews ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                      title={!canCreateAIInterviews ? 'You do not have permission to create AI interviews' : ''}
                      icon={<Plus className="w-4 h-4" />}
                    >
                      Create your first interview
                    </Button>
                  )}
                  {listNarrowed && (
                    <Button variant="secondary" size="md" onClick={clearAIInterviewFilters}>
                      {aiFilterCount > 0 || invitedOnly ? 'Clear filters' : 'Clear search'}
                    </Button>
                  )}
                </IllustratedEmptyState>
              ) : (
                <>
                {aiFiltersActive && (
                  <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 tf-meta" role="status">
                    <span className="min-w-0 truncate" title={searchQuery.trim() ? `"${searchQuery.trim()}"` : undefined}>
                      Showing <span className="font-semibold tabular-nums text-gray-900 dark:text-slate-100">{groupedListTotal.toLocaleString()}</span>{' '}
                      {groupedListTotal === 1 ? 'result' : 'results'}
                      {searchQuery.trim() && <> for &ldquo;{searchQuery.trim()}&rdquo;</>}
                    </span>
                    <button
                      type="button"
                      onClick={clearAIInterviewFilters}
                      className="shrink-0 font-medium text-brand-blue hover:underline rounded-sm"
                    >
                      Clear all
                    </button>
                  </div>
                )}
                {/* List: one full-width card per job. Card: the same cards in a
                    grid — each reflows by its own width (@container/ai-row). */}
                <div className={listDisplayMode === 'grid' ? 'tf-grid-3 grid-flow-row-dense items-start' : 'space-y-3'}>
                  {paginatedConfigs.map((config) => {
                    const normalizedStatus = normalizeConfigStatus(config.status);
                    const statusPillStyles: Record<string, string> = {
                      published: 'bg-success-subtle text-success ring-success-line',
                      draft: 'bg-brand-orange/10 text-brand-orange-deep dark:text-brand-orange ring-brand-orange/20',
                      completed: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20',
                      cancelled: 'bg-destructive-subtle text-destructive ring-destructive-line',
                      archived: 'bg-brand-orange/10 text-brand-orange-deep dark:text-brand-orange ring-brand-orange/20',
                    };
                    const statusPillLabels: Record<string, string> = {
                      published: 'Active',
                      draft: 'Draft',
                      completed: 'Completed',
                      cancelled: 'Cancelled',
                      archived: 'Archived',
                    };
                    const statusPill = statusPillStyles[normalizedStatus]
                      || 'bg-slate-100 text-gray-700 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
                    const statusPillLabel = statusPillLabels[normalizedStatus] || getStatusLabel(config.status);
                    const totals = jobRowTotals.get(configLineageKeyOf(config))
                      ?? { interviews: 0, active: 0, invitations: 0, invitationsKnown: false, completed: 0, completedKnown: false };
                    /* The Assessments Job List's four figures, in its order and
                       colours, for interviews. The fourth is Active Interviews
                       where that row has Completed: an interview config carries
                       no finished-sessions count on the list response. */
                    const rowMetrics = [
                      { key: 'job-versions', icon: Layers, iconClass: 'text-brand-blue', value: getJobVersionCount(config), label: 'Job Versions' },
                      { key: 'interviews', icon: Video, iconClass: 'text-brand-cyan', value: totals.interviews, label: 'Interviews' },
                      { key: 'invitations', icon: Send, iconClass: 'text-brand-orange', value: totals.invitationsKnown ? totals.invitations : '—', label: 'Invitations Sent' },
                      /* Candidates who COMPLETED an interview for this job —
                         summed from each interview's completed-session count
                         (requestCompletedCounts). It once showed the published-
                         interview count under this label, which contradicted a
                         0 under Invitations Sent. A dash until every count lands. */
                      { key: 'completed', icon: CheckCircle, iconClass: 'text-menu-icon-activate', value: totals.completedKnown ? totals.completed : '—', label: 'Completed' },
                    ];
                    const hasVersionHistory = !!config.jd_id;
                    const toggleVersions = () => {
                      if (!config.jd_id) return;
                      const opening = openVersionsFor !== config.id;
                      setOpenVersionsFor(opening ? config.id : null);
                      /* Fetched on the way open, never on render — the loader
                         no-ops on a cache hit. */
                      if (opening) jdLineage.ensureLoaded(config.jd_id, config.jd_id);
                    };
                    /* Track reads the job's invitations. The tracker is per
                       interview, so it opens on the job's most-invited one. */
                    const trackTarget = getJobTrackTarget(config);
                    const jobInvitations = trackTarget?.invitations_count ?? 0;
                    const canTrack = jobInvitations > 0 && canInviteAIInterviews;
                    const trackReason = !canInviteAIInterviews
                      ? 'You do not have permission to track invitations'
                      : jobInvitations > 0
                        ? totals.invitationsKnown
                          ? `Track invitations for this job (${totals.invitations} invitation${totals.invitations === 1 ? '' : 's'} sent)`
                          : 'Track invitations for this job'
                        : 'No invitations have been sent for this job yet';
                    /* Result, like Track, covers every interview of the job, so
                       it opens once any of them has been shared. */
                    const hasBeenShared = jobInvitations > 0 || (config.invitations_count ?? 0) > 0;
                    /* Gated on the job's COMPLETED count (`totals.completed`,
                       the same figure the Completed tile above shows), not on
                       invitations: a job can be fully shared with nobody
                       having finished an interview yet, in which case the
                       results page is still empty. */
                    const hasCompleted = totals.completedKnown && totals.completed > 0;
                    const resultReason = hasCompleted
                      ? 'View results'
                      : hasBeenShared
                        ? 'No candidates have completed an interview for this job yet'
                        : normalizedStatus === 'draft'
                          ? 'Publish the interview to view results'
                          : 'Share the interview to view results';

                    /* The job's version history (View Versions) — inline in the
                       list, a full-width strip after the card in the grid. */
                    const versionsPanel = (
                          /* No divider of its own: the panel draws the one
                             line above its heading, as on the JD list. */
                          <div onClick={(e) => e.stopPropagation()}>
                            <AssessmentVersionHistoryPanel
                              /* Drawn as the Job Descriptions list's version table. */
                              jdStyle
                              displayMode={listDisplayMode}
                              /* Same rule the Assessments Job List panel uses:
                                 a Draft is not yet a version of the job, and
                                 the row's count beside Layers reads `active`
                                 for exactly this reason. Without it the two
                                 modules answered "how many versions" with
                                 different numbers for the same job. */
                              hideDraftJobVersions
                              jobVersions={jdLineage.lineages[config.jd_id]}
                              jobVersionDetails={jdLineage.versionDetails}
                              assessments={interviewVersionRows(config.jd_id)}
                              loading={jdLineage.isLoading(config.jd_id)}
                              currentAssessmentId={config.id}
                              vocabulary={INTERVIEW_VOCABULARY}
                              /* Same job version details popup the Assessments Job
                                 List opens from its panel — header eye for the
                                 version list, per-row eye for one version. */
                              headerAction={
                                config.jd_id ? (
                                  <IconButton bare label="View job version details"
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openJobDetails(
                                        config.jd_id!,
                                        config.jd_title || config.position || 'Untitled',
                                      );
                                    }}
                                    className="h-8 w-8 flex items-center justify-center bg-white dark:bg-slate-900 text-brand-blue border border-brand-blue/40 rounded-md hover:bg-brand-blue/10 hover:border-brand-blue transition-all flex-shrink-0"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </IconButton>
                                ) : undefined
                              }
                              onViewJobVersion={(jobVersionId, jobVersion) =>
                                openJobDetails(
                                  jobVersionId,
                                  config.jd_title || config.position || 'Untitled',
                                  jobVersion,
                                )
                              }
                              viewJobVersionPlacement="trailing"
                              expandedJobVersions={expandedJobVersionsByJob[config.jd_id] ?? []}
                              onToggleJobVersion={(jobVersion) =>
                                setExpandedJobVersionsByJob((current) => {
                                  const open = current[config.jd_id] ?? [];
                                  return {
                                    ...current,
                                    [config.jd_id]: open.includes(jobVersion)
                                      ? open.filter((v) => v !== jobVersion)
                                      : [...open, jobVersion],
                                  };
                                })}
                              /* The radio column, same as the Assessments Job
                                 List: passing `onSelectAssessment` is what makes
                                 the panel render the Select column at all, and a
                                 distinct `selectionGroupName` keeps this page's
                                 "one at a time" to itself. The chosen version is
                                 read back per job from `selectedInterviewVersionByJob`
                                 and highlighted by the panel. */
                              selectionGroupName="ai-interview-version-selection"
                              selectedAssessmentId={
                                config.jd_id
                                  ? selectedInterviewVersionByJob[config.jd_id]
                                  : undefined
                              }
                              onSelectAssessment={(interviewId) =>
                                setSelectedInterviewVersionByJob((current) => ({
                                  ...current,
                                  [config.jd_id ?? '']: interviewId,
                                }))
                              }
                              /* Mode (Timed / Conversational) and Rounds, in place
                                 of the assessment panel's Round Weightage. */
                              renderChildDetail={(child) => {
                                const source = configsByJobVersionId.get(child.jd_id || '')
                                  ?.find((candidate) => candidate.id === child.id);
                                if (!source) {
                                  return <span className="tf-body-muted">&mdash;</span>;
                                }
                                const mode = modeFromConfig(source.special_instructions, source.duration_minutes);
                                return (
                                  <span className="tf-row-name">
                                    {mode === 'fixed' ? 'Timed' : 'Conversational'}
                                  </span>
                                );
                              }}
                              renderChildExtraDetail={(child) => {
                                const source = configsByJobVersionId.get(child.jd_id || '')
                                  ?.find((candidate) => candidate.id === child.id);
                                const rounds = (source?.rounds_config || [])
                                  .filter((round) => round.enabled !== false);
                                if (rounds.length === 0) {
                                  return <span className="tf-body-muted">&mdash;</span>;
                                }
                                return (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {rounds.map((round, index) => (
                                      <span
                                        key={`${round.type}-${index}`}
                                        title={ROUND_LABELS[round.type] || round.type}
                                        className="tf-badge text-2xs bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/20 dark:bg-brand-blue/20 dark:text-blue-300 dark:ring-brand-blue/30"
                                      >
                                        {ROUND_SHORT_LABELS[round.type] || ROUND_LABELS[round.type] || round.type}
                                      </span>
                                    ))}
                                  </div>
                                );
                              }}
                              /* Actions column: just the 3-dot menu, sized as
                                 such so the table fills the panel unscrolled. */
                              menuOnlyActions
                              renderAction={(child) => {
                                const source = configsByJobVersionId.get(child.jd_id || '')
                                  ?.find((candidate) => candidate.id === child.id);
                                if (!source) return null;
                                return renderInterviewVersionActions(source);
                              }}
                              /* Opens the interview the row names, the same thing
                                 clicking the card does. */
                              onRowClick={openInterviewFromList}
                            />
                          </div>
                    );
                    return (
                      <Fragment key={config.id}>
                      <div key={config.id}
                        {...clickableProps}
                        /* One row = one JOB, as on the Assessments Job List:
                           clicking it opens the job's version history in place,
                           the same thing View Versions does. The interviews
                           themselves, with their own actions, are listed inside. */
                        onClick={() => hasVersionHistory && toggleVersions()}
                        className={`@container/ai-row relative p-3 sm:p-4 ${
                          /* Grid: an open card keeps its size (blue edge); its version history is the strip after it. */
                          listDisplayMode === 'grid' && openVersionsFor === config.id ? '!border-brand-blue/40' : ''
                        } bg-white dark:bg-slate-900 rounded-xl border border-gray-300 dark:border-slate-700 ring-1 ring-black/[0.02] dark:ring-white/[0.02] shadow-sm shadow-brand-blue/5 transition-all duration-150 ${
                          hasVersionHistory
                            ? 'cursor-pointer hover:border-brand-blue/30 hover:shadow-md hover:shadow-brand-blue/10 hover:-translate-y-0.5'
                            : 'cursor-default'
                        }`}
                      >
                        {/* Three layouts by card width: below @3xl a stacked card
                            (phones / tablets); @3xl–@6xl two compact lines —
                            header + actions, then the stats (laptops, zoomed-in
                            browsers); from @6xl one line. */}
                        <div className="flex flex-col gap-3 @3xl/ai-row:grid @3xl/ai-row:grid-cols-[minmax(0,1fr)_auto] @3xl/ai-row:items-center @3xl/ai-row:gap-x-4 @6xl/ai-row:flex @6xl/ai-row:flex-row @6xl/ai-row:items-center @6xl/ai-row:gap-4">
                          {/* Header — identity left, status pill top-right on the
                              same line (phones / tablets). From @6xl the wrapper
                              is `contents`, so both fall back into the desktop
                              row as separate columns, unchanged. */}
                          {/* List (phones / tablets): the Assessments Job List card —
                              the status pill on its own line under the name. */}
                          <div className={`${listDisplayMode === 'grid' ? 'flex items-start justify-between gap-2' : 'flex flex-col items-start gap-3 @3xl/ai-row:flex-row @3xl/ai-row:justify-between @3xl/ai-row:gap-2'} @3xl/ai-row:col-start-1 @3xl/ai-row:row-start-1 @3xl/ai-row:items-center @6xl/ai-row:contents`}>
                          {/* Identity — icon, Job ID, title. As on the Job Openings
                              card (JobOpeningSummary): ID + name keep one line and
                              truncate, and the job badge wraps under them on a phone
                              rather than squeezing the name; one line again from @6xl. */}
                          <div className="flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0 max-w-full w-full @3xl/ai-row:w-auto @6xl/ai-row:flex-none @6xl/ai-row:flex-nowrap @6xl/ai-row:w-[280px] @7xl/ai-row:w-[360px] @6xl/ai-row:flex-shrink-0">
                            <div className={`${JOB_HEADLINE_ROW} gap-2.5`}>
                              {/* Grid: no icon tile, and the Job ID moves to the right with the
                                  status (name first) — the Resume Scoring / AI Talent Match grid card. */}
                              <div className={`h-9 w-9 bg-brand-blue/10 ring-1 ring-brand-blue/15 rounded-lg flex items-center justify-center flex-shrink-0 ${listDisplayMode === 'grid' ? 'hidden' : ''}`}>
                                <Briefcase className="h-4 w-4 text-brand-blue" />
                              </div>
                              {listDisplayMode === 'grid' ? (
                                <h3
                                  className="tf-row-name break-words min-w-0 font-semibold"
                                  title={config.jd_title || config.position || 'Untitled'}
                                >
                                  {config.jd_title || config.position || 'Untitled'}
                                </h3>
                              ) : (
                                /* List, as the Assessments Job List: phones put the name on
                                   its own line with the Job ID under it; from sm one line,
                                   "JD-102  Job title". */
                                <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <h3
                                    className="order-1 basis-full sm:order-2 sm:basis-0 sm:flex-1 sm:min-w-[8rem] tf-row-name break-words lg:truncate"
                                    title={config.jd_title || config.position || 'Untitled'}
                                  >
                                    {config.jd_title || config.position || 'Untitled'}
                                  </h3>
                                  {config.jd_short_id && (
                                    <JobIdBadge className={`order-2 sm:order-1 ${JOB_ID_BADGE_FIT}`}>{config.jd_short_id}</JobIdBadge>
                                  )}
                                </div>
                              )}
                            </div>
                            {(() => {
                              const lockBadge = jobLockBadgeForCard(config);
                              return lockBadge ? <AIInterviewJobStatusBadge kind={lockBadge} /> : null;
                            })()}
                          </div>

                          {/* Status of the job's representative interview —
                              boxed to a fixed width so the metric columns line up. */}
                          {/* mt-1.5 centres the pill on the 36px job icon beside it. */}
                          <div className={`flex-shrink-0 mt-0 @6xl/ai-row:w-[104px] flex flex-wrap items-center ${listDisplayMode === 'grid' ? 'justify-end' : 'justify-start @3xl/ai-row:justify-end'} @6xl/ai-row:justify-start gap-1`}>
                            {listDisplayMode === 'grid' && config.jd_short_id && (
                              <JobIdBadge className={JOB_ID_BADGE_FIT}>{config.jd_short_id}</JobIdBadge>
                            )}
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ring-1 ${statusPill}`}>
                              <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />
                              {statusPillLabel}
                            </span>
                            {hasUnpublishedChanges(config) && <UnpublishedChangesChip />}
                          </div>
                          </div>

                          {/* Totals for the job. Phones / tablets: a 2×2 grid of soft
                              tiles. From @3xl: four columns in one divided row
                              (the second line of the compact layout, then part
                              of the single line from @6xl). */}
                          <div className={`grid grid-cols-2 ${listDisplayMode === 'grid' ? 'gap-2' : 'gap-3'} @3xl/ai-row:grid-cols-4 @3xl/ai-row:gap-0 @3xl/ai-row:col-span-2 @3xl/ai-row:row-start-2 @6xl/ai-row:flex-1 @6xl/ai-row:min-w-0`}>
                            {rowMetrics.map(({ key, icon: MetricIcon, iconClass, value, label }) => (
                              <div
                                key={key}
                                /* Grid: soft tiles. List: plain columns, as the Assessments Job List. */
                                className={`min-w-0 ${listDisplayMode === 'grid' ? 'rounded-lg bg-slate-50 ring-1 ring-inset ring-gray-100 px-3 py-2 dark:bg-slate-800/50 dark:ring-slate-700/60' : '@3xl/ai-row:px-3'} @3xl/ai-row:rounded-none @3xl/ai-row:!bg-transparent @3xl/ai-row:ring-0 @3xl/ai-row:py-0 @3xl/ai-row:border-l @3xl/ai-row:border-gray-100 dark:@3xl/ai-row:border-slate-700/60 @3xl/ai-row:first:border-l-0 @3xl/ai-row:first:pl-0`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <MetricIcon className={`w-4 h-4 flex-shrink-0 ${iconClass}`} />
                                  <span className="tf-row-title">{value}</span>
                                </div>
                                <p className="tf-micro-hint truncate mt-0.5">{label}</p>
                              </div>
                            ))}
                          </div>

                          {/* Actions — View Versions, Track, Result. Phones /
                              tablets: a full-width footer row under a hairline,
                              each button an equal share (*:flex-1) with its label.
                              From @3xl: natural widths, beside the header
                              (compact layout); right-aligned from @6xl. */}
                          <div
                            className={`flex items-center gap-2 flex-shrink-0 ${listDisplayMode === 'grid'
                              ? 'w-full pt-3 border-t border-gray-100 dark:border-slate-700/60 *:flex-1 *:justify-center flex-wrap [&>*:first-child]:basis-full @3xl/ai-row:pt-0 @3xl/ai-row:border-t-0 @3xl/ai-row:*:flex-none'
                              /* List: natural widths from the left, as the Assessments Job List. */
                              : 'flex-wrap self-start @3xl/ai-row:self-auto @3xl/ai-row:flex-nowrap'} @3xl/ai-row:col-start-2 @3xl/ai-row:row-start-1 @3xl/ai-row:w-auto @6xl/ai-row:ml-auto`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {hasVersionHistory && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); toggleVersions(); }}
                                aria-expanded={openVersionsFor === config.id}
                                title={openVersionsFor === config.id ? 'Hide version history' : 'View version history'}
                                /* The Job Descriptions list's View Versions
                                   (JobsListing.tsx): solid brand blue while
                                   closed, the version table's brand-sky tint
                                   while open, label shown at every width.
                                   h-8 keeps it level with Track / Result. */
                                className={`h-8 px-3 inline-flex items-center gap-1 whitespace-nowrap border rounded-lg text-xs font-medium transition-all duration-200 ${
                                  openVersionsFor === config.id
                                    ? 'bg-brand-sky text-brand-blue border-brand-blue/30 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10 dark:bg-slate-800 dark:text-slate-100 dark:border-brand-blue/50 dark:ring-brand-blue/30 dark:shadow-black/20 dark:hover:bg-slate-700'
                                    : 'bg-brand-blue text-white border-brand-blue shadow-sm shadow-brand-blue/30 hover:bg-brand-blue-2 dark:bg-brand-blue dark:text-white dark:border-brand-blue dark:hover:bg-brand-blue-2'
                                }`}
                              >
                                {openVersionsFor === config.id ? 'Hide Versions' : 'View Versions'}
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                    openVersionsFor === config.id ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                            )}

                            {hasVersionHistory && (
                              <button
                                type="button"
                                disabled={jobInvitations === 0}
                                aria-disabled={!canTrack}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!canTrack || !trackTarget) return;
                                  // Every interview of this job, so the popup totals match this row.
                                  const lineage = [...configs, ...archivedConfigs].filter(
                                    (c) => configLineageKeyOf(c) === configLineageKeyOf(config));
                                  void handleViewInvitations(trackTarget, true, lineage.map((c) => ({
                                    config: c,
                                    jobVersion: c.jd_version ?? 1,
                                    interviewVersion: interviewVersionOrdinal(c, [...configs, ...archivedConfigs]),
                                  })));
                                }}
                                className={`h-8 px-3 inline-flex items-center gap-1.5 whitespace-nowrap border rounded-lg text-xs font-medium transition-all ${
                                  canTrack
                                    ? 'bg-white dark:bg-slate-900 text-brand-cyan border-brand-cyan/30 hover:bg-brand-cyan/5'
                                    : 'border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 text-gray-400 dark:text-slate-500 cursor-not-allowed'
                                }`}
                                aria-label={trackReason}
                                title={trackReason}
                              >
                                <Radar className="w-3.5 h-3.5" />
                                <span>Track</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={!hasCompleted}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!hasCompleted) return;
                                // Every interview version of this job, as Track lists them.
                                router.push(`/recruitment/ai-interviews/${config.id}/results?scope=job`);
                              }}
                              className={`h-8 px-3 inline-flex items-center gap-1.5 whitespace-nowrap border rounded-lg text-xs font-medium transition-all ${
                                hasCompleted
                                  ? 'bg-white dark:bg-slate-900 text-brand-blue border-brand-blue/30 hover:bg-brand-blue/5'
                                  : 'border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 text-gray-400 dark:text-slate-500 cursor-not-allowed'
                              }`}
                              aria-label={resultReason}
                              title={resultReason}
                            >
                              <BarChart2 className="w-3.5 h-3.5" />
                              <span>Result</span>
                            </button>
                          </div>
                        </div>

                        {listDisplayMode !== 'grid' && openVersionsFor === config.id && config.jd_id && versionsPanel}
                      </div>
                      {/* Grid: the card keeps its size; the version history is a full-width
                          strip after it (the grid's dense flow keeps the rest of
                          that row's cards beside the card). */}
                      {listDisplayMode === 'grid' && openVersionsFor === config.id && config.jd_id && (
                        <div className="col-span-full rounded-xl border border-brand-blue/30 bg-white p-3 sm:p-4 shadow-sm shadow-brand-blue/5 dark:bg-slate-900 [&>*:first-child]:!mt-0 [&>*:first-child]:!pt-0 [&>*:first-child]:!border-t-0">
                          {versionsPanel}
                        </div>
                      )}
                      </Fragment>
                    );
                  })}
                </div>
                </>
              )}

              <ListPagination
                currentPage={configListPage}
                itemsPerPage={configListItemsPerPage}
                totalItems={groupedListTotal}
                onPageChange={setConfigListPage}
                onItemsPerPageChange={setConfigListItemsPerPage}
                /* The list is one card per job, but the stat cards and tab badges
                   count every config. Say where the difference went so the footer
                   reconciles with them instead of looking like a miscount. */
                itemLabel="jobs"
              />
            </div>
          )}

          {activeTab === 'processing' && (
            <div className="p-3 sm:p-6">
              {processingLoading ? (
                <div className="space-y-3" aria-busy="true" aria-label="Loading interviews in progress">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="tf-panel flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-4 gap-2 sm:gap-3">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-full shrink-0" />
                        <div className="min-w-0 space-y-1.5">
                          <Skeleton className="h-4 w-36" />
                          <Skeleton className="h-3.5 w-48 max-w-full" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-4 pl-10 sm:pl-0">
                        <Skeleton className="h-3.5 w-14" />
                        <Skeleton className="h-3.5 w-32" />
                        <Skeleton className="h-5 w-20 rounded-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : processingSessions.length === 0 ? (
                <div className="text-center py-12">
                  <Play className="w-10 h-10 mx-auto mb-3 text-brand-blue/30" />
                  <p className="tf-body-muted">No interviews currently in progress</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {paginatedProcessingSessions.map((session) => (
                    <div key={session.id} className="tf-panel flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-4 gap-2 sm:gap-3 hover:border-brand-blue/30 hover:shadow-md hover:shadow-brand-blue/10 transition-all">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-brand-orange/10 ring-1 ring-brand-orange/20 flex items-center justify-center flex-shrink-0">
                          <Play className="w-4 h-4 sm:w-5 sm:h-5 text-brand-orange-deep" />
                        </div>
                        <div className="min-w-0">
                          <div className="tf-row-name sm:text-base flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{session.candidate_name || 'Unknown'}</span>
                            <AttemptTag reshareCount={session.reshare_count} />
                          </div>
                          <div className="tf-body-muted truncate">{session.jd_title || session.position}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-4 flex-wrap text-sm pl-10 sm:pl-0">
                        <span className="text-gray-500 dark:text-slate-500">{getInterviewDuration(session.duration_minutes, (session as any).special_instructions)}</span>
                        {session.started_at && (
                          <span className="tf-hint">
                            Started {formatIST(session.started_at)}
                          </span>
                        )}
                        <span className="tf-badge sm:px-2.5 bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/20">
                          In Progress
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <ListPagination
                currentPage={processingPage}
                itemsPerPage={processingItemsPerPage}
                totalItems={processingSessions.length}
                onPageChange={setProcessingPage}
                onItemsPerPageChange={setProcessingItemsPerPage}
                itemLabel="interviews"
              />
            </div>
          )}

          {/* Candidate Results Tab — every candidate session across every
              interview, the same table the per-interview results view shows. */}
          {activeTab === 'candidate-results' && (
            <div className="p-3 sm:p-6">
              <AIInterviewCandidateResults sortOrder={sortBy === 'oldest' ? 'oldest' : 'newest'} toolbarSlot={toolbarSlotEl} moduleEmpty={aiModuleEmpty} selectAllSlot={selectAllSlotEl} refreshSignal={refreshSignal} displayMode={listDisplayMode} onDisplayModeChange={setListDisplayMode} />
            </div>
          )}

          {/* Invitation Status Tab — every invitation across every AI
              interview (draft, published and archived alike). The search and
              filters portal into the shared toolbar slot above the tab pills;
              the segmented status filter and the list live in this card —
              the Assessments page's own Invitation Status layout. */}
          {activeTab === 'invitation-status' && (
            <div className="p-3 sm:p-6">
              {(() => {
              /* Loading / error / nothing-sent states are picked here but drawn
                 BELOW this tab's real toolbar (returned further down), never
                 instead of it: the toolbar lives in the page's shared slot, and
                 building it only once the rows had loaded left that slot empty —
                 the search bar vanished on every load and Refresh, then popped
                 back in. */
              /* The module has no AI interview at all: no toolbar — the same
                 flag as every tab, so the pills above don't move. */
              const noInvitesYet = aiModuleEmpty;
              const inviteStatusStateBody = isLoadingInviteStatus || !inviteStatusSettled ? (
                /* Skeleton — the Assessments page's Invitation Status tab
                   skeleton, shaped to this tab: seven status segments plus the
                   completion-rate meter, the filter bar, then the invite
                   table's own columns (CID, Candidate, Job / Interview,
                   Status, Score, Timeline, Actions). */
                <>
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4 sm:mb-5">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] self-start overflow-hidden max-w-full">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <div key={i} className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px]">
                          <Skeleton className="h-3.5 w-3.5 rounded" />
                          <Skeleton className="h-3.5 w-14" />
                          <Skeleton className="h-[18px] w-6 rounded-full" />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-col gap-1 lg:items-end flex-shrink-0">
                      <div className="flex items-center gap-2.5 sm:gap-3">
                        <Skeleton className="h-3.5 w-24" />
                        <Skeleton className="h-1.5 w-20 sm:w-28 rounded-full" />
                        <Skeleton className="h-4 w-8" />
                      </div>
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>

                  {/* Invitations — card skeletons in Card view, else the table. */}
                  {listDisplayMode === 'grid' ? (
                    <CardGridSkeleton count={8} className="xl:grid-cols-4" />
                  ) : (
                  <div className="border border-gray-200 dark:border-slate-700 rounded-lg overflow-hidden">
                    <div className="min-h-[320px] overflow-auto">
                      <table className="w-full table-auto">
                        <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                          <tr>
                            {['Select', 'Candidate', 'Timeline', 'Status', 'Score', 'Invite Source', 'CID', 'JD ID', 'Job Title', 'Job Version', 'Interview Version', 'Actions'].map((c) => (
                              <th key={c} className="tf-th-cell tf-th"><Skeleton className="h-3 w-20" /></th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                          {Array.from({ length: 8 }).map((_, r) => (
                            <tr key={r}>
                              <td className="tf-td"><Skeleton className="h-4 w-4 rounded" /></td>
                              <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                              <td className="tf-td">
                                <div className="flex items-center gap-3">
                                  <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
                                  <div className="space-y-1.5">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-3 w-40" />
                                  </div>
                                </div>
                              </td>
                              <td className="tf-td"><Skeleton className="h-5 w-16 rounded" /></td>
                              <td className="tf-td"><Skeleton className="h-4 w-36" /></td>
                              <td className="tf-td"><Skeleton className="h-5 w-9 rounded-md" /></td>
                              <td className="tf-td"><Skeleton className="h-5 w-9 rounded-md" /></td>
                              <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                              <td className="tf-td"><Skeleton className="h-6 w-20 rounded-full" /></td>
                              <td className="tf-td"><Skeleton className="h-5 w-20 mx-auto rounded-full" /></td>
                              <td className="tf-td">
                                <div className="space-y-1.5">
                                  <Skeleton className="h-3 w-36" />
                                  <Skeleton className="h-3 w-28" />
                                </div>
                              </td>
                              <td className="tf-td"><Skeleton className="h-8 w-8 rounded-md" /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  )}
                </>
              ) : inviteStatusError ? (
                <div className="text-center py-12">
                  <p className="text-sm text-destructive mb-3">{inviteStatusError}</p>
                  <Button variant="primary" size="sm" onClick={() => loadAllInviteStatuses()}>
                    Retry
                  </Button>
                </div>
              ) : (inviteStatusStats?.total ?? inviteStatusRows.length) === 0 ? (
                <IllustratedEmptyState
                  bordered={false}
                  className="sm:py-14"
                  illustration={<FolderIconIllustration icon={Mail} badge="send" />}
                  title="No invitations sent yet"
                  description="Invite candidates to an AI interview and their status appears here."
                />
              ) : null;
                /* Server-paged: the seven cards come with the page (counted over
                   the WHOLE set, one bucket per invitation, so they add up to
                   Total), the rows are the page on screen and `total` is the
                   filtered count — GET /ai-interview/all-invitations. */
                const st = inviteStatusStats;
                const totalInvites = st?.total ?? 0;
                const invitedCount = st?.invited ?? 0;
                const expiredCount = st?.expired ?? 0;
                const inProgressCount = st?.in_progress ?? 0;
                const completedCount = st?.completed ?? 0;
                const terminatedCount = st?.terminated ?? 0;
                const revokedCount = st?.revoked ?? 0;
                const failedCount = st?.failed ?? 0;
                const completionRate = totalInvites > 0 ? Math.round((completedCount / totalInvites) * 100) : 0;

                const filtered = inviteStatusRows;
                const total = inviteStatusTotal;
                const totalPages = Math.max(1, Math.ceil(total / inviteStatusItemsPerPage));
                const safePage = Math.min(Math.max(1, inviteStatusPage), totalPages);
                const pageItems = inviteStatusRows;
                const columnFilterCount = Object.entries(inviteStatusColumnFilters)
                  .filter(([k, v]) => !!v && k !== 'scoreMin' && k !== 'scoreMax').length
                  + (inviteStatusColumnFilters.scoreMin || inviteStatusColumnFilters.scoreMax ? 1 : 0);
                const filtersActive = hasActiveInviteFilters(inviteStatusFilters) || columnFilterCount > 0;

                /* Filter options over every invitation (server), so every
                   choice matches at least one row. */
                const opts = inviteStatusOptions;
                const jobOptions = jobFilterOptions(opts?.jobs ?? [], (j) => j.value, (j) => j.title);
                const jobVersionOptions = versionFilterOptions(opts?.job_versions ?? [], (v) => v);
                const interviewVersionOptions = versionFilterOptions(opts?.interview_versions ?? [], (v) => v);
                const updateColumnFilter = (key: keyof typeof EMPTY_INVITE_COLUMN_FILTERS, value: string) => {
                  setInviteStatusColumnFilters((prev) => ({ ...prev, [key]: value }));
                  setInviteStatusPage(1);
                };

                /* Row selection — every row under every status bucket can be
                   ticked (bar a Disabled/Archived job's), like the other tabs;
                   Select All covers this page's tickable rows. Each Actions
                   item then acts only on the ticked rows it applies to, and
                   says how many that is. */
                const pageIds = pageItems.filter((inv) => !isInviteJdDisabled(inv)).map((inv) => inv.id);
                const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedStatusInviteIds.has(id));
                const toggleSelectAllOnPage = () =>
                  setSelectedStatusInviteIds((prev) => {
                    const next = new Set(prev);
                    if (allPageSelected) pageIds.forEach((id) => next.delete(id));
                    else pageIds.forEach((id) => next.add(id));
                    return next;
                  });
                const toggleSelectOneInvite = (id: string) =>
                  setSelectedStatusInviteIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  });
                const selectedStatusRows = selectedStatusRowsAll;
                const revocableSelectedRows = selectedStatusRows.filter((inv) => isRevocableInvite(inv) && !isInviteJdDisabled(inv));
                const reportSelectedRows = selectedStatusRows.filter(canTryReport);

                /* Actions (N) — the Candidate Results tab's menu. Each item
                   counts the ticked rows it applies to ("Revoke (3 of 7)"); with
                   none it stays listed, greyed, with the reason on hover. */
                const titleCase = (v: string) => v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                const statusBucketName = inviteStatusFilters.status === 'all'
                  ? 'All'
                  : titleCase(inviteStatusFilters.status).replace(/ /g, '_');
                const bulkCountLabel = (name: string, n: number) =>
                  n === selectedStatusRows.length ? `${name} (${n})` : `${name} (${n} of ${selectedStatusRows.length})`;
                const statusBulkItems: {
                  key: string; label: string; Icon: ComponentType<{ className?: string }>; iconClass: string;
                  reason: string; run: () => void; destructive?: boolean;
                  /* Why some (or all) ticked rows are skipped — the Job Openings ⓘ. */
                  info?: string | null;
                }[] = [
                  {
                    key: 'export', label: 'Export', Icon: FileDown, iconClass: 'text-menu-icon-download',
                    reason: canExportAIInterviews ? '' : 'You do not have permission to export AI interviews',
                    run: () => setShowStatusExportModal(true),
                  },
                  {
                    key: 'resend', label: bulkCountLabel('Resend invitation', statusResendableSelectedRows.length), Icon: Mail, iconClass: 'text-menu-icon-score',
                    reason: !canInviteAIInterviews
                      ? 'You do not have permission to invite candidates'
                      : statusResendableSelectedRows.length === 0
                        ? 'None of the selected invitations can be resent — only expired links that were never started'
                        : '',
                    info: canInviteAIInterviews
                      ? bulkSkipInfo({ eligible: statusResendableSelectedRows.length, total: selectedStatusRows.length, noun: 'invitations', reason: 'Only expired links that were never started can be resent' })
                      : null,
                    run: () => setStatusBulkResendOpen(true),
                  },
                  {
                    key: 'revoke', label: bulkCountLabel('Revoke', revocableSelectedRows.length), Icon: Ban, iconClass: 'text-destructive', destructive: true,
                    reason: !canInviteAIInterviews
                      ? 'You do not have permission to revoke invitations'
                      : revocableSelectedRows.length === 0
                        ? 'None of the selected invitations can be revoked — only Invited links that have not expired'
                        : '',
                    info: canInviteAIInterviews
                      ? bulkSkipInfo({ eligible: revocableSelectedRows.length, total: selectedStatusRows.length, noun: 'invitations', reason: 'Only Invited links that have not expired can be revoked' })
                      : null,
                    run: () => setStatusBulkRevokeOpen(true),
                  },
                  {
                    key: 'pdf',
                    label: bulkCountLabel('Download PDF Reports', reportSelectedRows.length),
                    Icon: Download, iconClass: 'text-menu-icon-download',
                    reason: !canDownloadAIReports
                      ? AI_REPORT_DOWNLOAD_DENIED
                      : downloadingStatusPdfs
                      ? 'Preparing reports…'
                      : reportSelectedRows.length === 0
                        ? 'No evaluation report yet for the selected candidates — available once an interview is completed and evaluated'
                        : '',
                    info: canDownloadAIReports
                      ? bulkSkipInfo({ eligible: reportSelectedRows.length, total: selectedStatusRows.length, noun: 'invitations', reason: 'Reports are available once an interview is completed and evaluated' })
                      : null,
                    run: () => setConfirmStatusPdfsOpen(true),
                  },
                ];
                const statusBulkActions = selectedStatusRows.length > 0 ? (
                  <ListBulkActions>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                          aria-label={`Actions for ${selectedStatusRows.length} selected`}
                        >
                          <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                            <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                          </span>
                          {isBulkRevoking || isStatusBulkResending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                          Actions ({selectedStatusRows.length})
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-72 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                        <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                          {selectedStatusRows.length.toLocaleString()} selected
                        </div>
                        {statusBulkItems.map(({ key, label, Icon, iconClass, reason, info, run, destructive }) => (
                          /* A blocked item stays listed, greyed, with its reason
                             on hover: aria-disabled rather than Radix `disabled`,
                             whose pointer-events:none would swallow the title. */
                          <DropdownMenuItem
                            key={key}
                            aria-disabled={reason ? true : undefined}
                            title={info ? undefined : reason || undefined}
                            onSelect={(e) => { if (reason) { e.preventDefault(); return; } run(); }}
                            className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${
                              reason ? 'text-gray-400 cursor-not-allowed opacity-60' : destructive ? 'cursor-pointer text-destructive' : 'cursor-pointer'
                            }`}
                          >
                            <Icon className={`w-4 h-4 ${reason ? 'text-muted-foreground dark:text-gray-300' : iconClass}`} />
                            <span>{label}</span>
                            {info && <BulkItemInfo reason={info} />}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedStatusInviteIds(new Set())}
                      icon={<X className="w-4 h-4" />}
                      className="whitespace-nowrap !h-9 !text-sm"
                    >
                      Clear
                    </Button>
                  </ListBulkActions>
                ) : null;

                /* Export — the ticked rows, with the columns picked in the
                   popup. Built in the browser, so the audit row is written by
                   /ai-interview/export/log right after the download. */
                const STATUS_EXPORT_COLUMNS = [
                  { id: 'candidate', label: 'Candidate' },
                  { id: 'email', label: 'Email' },
                  { id: 'cid', label: 'CID' },
                  { id: 'invitedAt', label: 'Invited At' },
                  { id: 'startedAt', label: 'Started At' },
                  { id: 'completedAt', label: 'Completed At' },
                  { id: 'status', label: 'Status' },
                  { id: 'score', label: 'Score' },
                  { id: 'result', label: 'Result' },
                  { id: 'inviteSource', label: 'Invite Source' },
                  { id: 'jdId', label: 'JD ID' },
                  { id: 'jobTitle', label: 'Job Title' },
                  { id: 'jobVersion', label: 'Job Version' },
                  { id: 'interviewVersion', label: 'Interview Version' },
                ];
                const statusExportCell = (inv: any, id: string): string => {
                  const at = (v: any) => (v ? formatIST(v) : '');
                  switch (id) {
                    case 'candidate': return inv.candidate_name || '';
                    case 'email': return inv.candidate_email || '';
                    case 'cid': return inv.candidate_cid || '';
                    case 'invitedAt': return at(inv.invitation_sent_at || inv.created_at);
                    case 'startedAt': return at(inv.started_at);
                    case 'completedAt': return at(inv.completed_at);
                    case 'status': return titleCase(resolveInviteStatus(inv) || '');
                    case 'score': { const sc = displayInviteScore(inv); return sc != null ? `${sc}%` : ''; }
                    case 'result': return inviteResult(inv, displayInviteScore(inv)) || '';
                    case 'inviteSource': return inviteSourceLabel(inv) || '';
                    case 'jdId': return inv._jd_short_id || '';
                    case 'jobTitle': return inv._config_title || '';
                    case 'jobVersion': return inv._jd_version != null ? `V${inv._jd_version}` : '';
                    case 'interviewVersion': return inv._interview_version != null ? `V${inv._interview_version}` : '';
                    default: return '';
                  }
                };
                const handleStatusExport = async (ids: string[]) => {
                  const rows = selectedStatusRows;
                  if (rows.length === 0) { toast.warning('No invitations to export'); return; }
                  const cols = STATUS_EXPORT_COLUMNS.filter((c) => ids.includes(c.id));
                  const headers = cols.map((c) => c.label);
                  const data = rows.map((inv) => cols.map((c) => statusExportCell(inv, c.id)));
                  const baseName = `AI_Interview_Invitations_${statusBucketName}_${new Date().toISOString().slice(0, 10)}`;
                  try {
                    // Audit BEFORE the file exists: a 403 or network failure aborts the export.
                    await aiInterviewService.logListExport({
                      format: statusExportFormat,
                      recordCount: rows.length,
                      tab: `invitation-status:${inviteStatusFilters.status}`,
                      ids: rows.map((inv) => inv.id),
                      exportType: 'ai_interview_invitation_status',
                    }, { strict: true });
                    await exportToFile(statusExportFormat === 'csv' ? 'csv' : 'xlsx', headers, data, baseName);
                  } catch (error) {
                    showErrorToast(error, "Couldn't export invitations");
                    return;
                  }
                  toast.success(`Exported ${rows.length} records to ${statusExportFormat === 'csv' ? 'CSV' : 'Excel'}`);
                  setShowStatusExportModal(false);
                  // Export done — clear the ticks, which also hides the Actions bar.
                  setSelectedStatusInviteIds(new Set());
                };

                /* What More Filters reports: status off 'all' is one, and the
                   date range is one filter however many ends are set. */
                const inviteStatusFilterCount =
                  (inviteStatusFilters.status !== 'all' ? 1 : 0)
                  + (inviteStatusFilters.dateFrom || inviteStatusFilters.dateTo ? 1 : 0)
                  + columnFilterCount;
                const updateInviteStatusFilters = (patch: Partial<InviteFilterState>) => {
                  setInviteStatusFilters({ ...inviteStatusFilters, ...patch });
                  setInviteStatusPage(1);
                };

                /* One tag per filter `inviteStatusFilterCount` counts (the
                   Invited date range is one tag), valued as the panel's
                   dropdowns show them. */
                const optionLabel = (options: { value: string; label: string }[], value: string) =>
                  options.find((o) => o.value === value)?.label ?? value;
                const colFilters = inviteStatusColumnFilters;
                const inviteStatusFilterChips: FilterChip[] = ([
                  colFilters.job && { key: 'job', label: 'Job', value: optionLabel(jobOptions, colFilters.job), onRemove: () => updateColumnFilter('job', '') },
                  colFilters.jobVersion && { key: 'jobVersion', label: 'Job Version', value: optionLabel(jobVersionOptions, colFilters.jobVersion), onRemove: () => updateColumnFilter('jobVersion', '') },
                  colFilters.interviewVersion && { key: 'interviewVersion', label: 'Interview Version', value: optionLabel(interviewVersionOptions, colFilters.interviewVersion), onRemove: () => updateColumnFilter('interviewVersion', '') },
                  colFilters.inviteSource && { key: 'inviteSource', label: 'Invite Source', value: optionLabel(INVITE_SOURCE_FILTER_OPTIONS, colFilters.inviteSource), onRemove: () => updateColumnFilter('inviteSource', '') },
                  colFilters.result && { key: 'result', label: 'Result', value: optionLabel(RESULT_FILTER_OPTIONS, colFilters.result), onRemove: () => updateColumnFilter('result', '') },
                  (colFilters.scoreMin || colFilters.scoreMax) && {
                    key: 'score', label: 'Score',
                    value: colFilters.scoreMin && colFilters.scoreMax ? `${colFilters.scoreMin}% – ${colFilters.scoreMax}%`
                      : colFilters.scoreMin ? `from ${colFilters.scoreMin}%` : `up to ${colFilters.scoreMax}%`,
                    onRemove: () => { setInviteStatusColumnFilters((prev) => ({ ...prev, scoreMin: '', scoreMax: '' })); setInviteStatusPage(1); },
                  },
                  inviteStatusFilters.status !== 'all' && {
                    key: 'status', label: 'Status',
                    value: optionLabel(INVITATION_STATUS_TAB_OPTIONS, inviteStatusFilters.status),
                    onRemove: () => updateInviteStatusFilters({ status: 'all' }),
                  },
                  (inviteStatusFilters.dateFrom || inviteStatusFilters.dateTo) && {
                    key: 'invited', label: 'Invited',
                    value: formatChipDateRange(inviteStatusFilters.dateFrom, inviteStatusFilters.dateTo),
                    onRemove: () => updateInviteStatusFilters({ dateFrom: '', dateTo: '' }),
                  },
                ] as (FilterChip | false | '')[]).filter(Boolean) as FilterChip[];

                /* This tab's search/filter row, in the shared slot ABOVE the
                   tab pills where every other tab's sits — the Assessments
                   page's Invitation Status layout. It used to be an
                   InviteFilterBar inside the card, the one tab whose search
                   sat below the pills. */
                const inviteStatusToolbar = (
                  <>
                    {/* Select all in the pill row — this page, or every matching invitation. */}
                    {selectAllSlotEl && createPortal(
                      <ToolbarSelectAll
                        selectedCount={selectedStatusInviteIds.size}
                        allSelected={inviteStatusTotal > 0 && selectedStatusInviteIds.size >= inviteStatusTotal}
                        pageCount={pageIds.length}
                        pageSelected={allPageSelected}
                        onSelectPage={() => { if (!allPageSelected) toggleSelectAllOnPage(); }}
                        onDeselectPage={() => { if (allPageSelected) toggleSelectAllOnPage(); }}
                        totalCount={inviteStatusTotal}
                        onSelectAll={() => { void selectAllMatchingStatusInvites(); }}
                        onClear={() => setSelectedStatusInviteIds(new Set())}
                        itemLabel="invitations"
                      />,
                      selectAllSlotEl,
                    )}
                    <ListToolbar
                      searchValue={inviteStatusFilters.search}
                      onSearchChange={(value) => updateInviteStatusFilters({ search: value })}
                      searchPlaceholder="Search by candidate name, email, or job..."
                      // More Filters opens a popup (a bottom sheet on phones) that
                      // edits a draft: Apply commits it, closing without Apply drops it.
                      onFiltersOpenChange={(open) => {
                        setInviteStatusDraft(open ? inviteStatusFilterValues : null);
                        setShowInviteStatusFilters(open);
                      }}
                      filtersOpen={showInviteStatusFilters}
                      activeFilterCount={inviteStatusFilterCount}
                      filtersApplied={inviteStatusFilterCount > 0}
                      onClearFilters={() => {
                        setInviteStatusFilters(EMPTY_INVITE_FILTERS);
                        setInviteStatusColumnFilters(EMPTY_INVITE_COLUMN_FILTERS);
                        setInviteStatusPage(1);
                      }}
                      /* Active filter tags: hover popup on More Filters (lg+). */
                      filterChips={inviteStatusFilterChips}
                      afterFiltersActions={statusBulkActions}
                      trailing={<ListViewToggle value={listDisplayMode} onChange={setListDisplayMode} />}
                      /* Shown only while rows are ticked ("N selected"): the
                         tab pills already carry the totals. */
                      countBadge={selectedStatusRows.length > 0 ? (
                        <ListCountBadge
                          filtered={total}
                          total={totalInvites}
                          noun="invitation"
                          selected={selectedStatusRows.length}
                        />
                      ) : undefined}
                      filtersPopover={
                        /* One filter per column with a fixed set of values —
                           candidate and CID are what the search box is for,
                           and Timeline is covered by the Invited date range. */
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                            <SearchableSelect
                              label="Job"
                              value={inviteStatusDraft.job}
                              onChange={(v) => updateInviteStatusDraft({ job: v })}
                              options={jobOptions}
                              placeholder="All jobs"
                              searchPlaceholder="Search job ID or title..."
                              allLabel="All jobs"
                              emptyMessage="No jobs match"
                            />
                            <FilterSelect id="ai-invite-job-version" label="Job Version" anyLabel="All versions"
                              value={inviteStatusDraft.jobVersion} onChange={(v) => updateInviteStatusDraft({ jobVersion: v })}
                              options={jobVersionOptions} />
                            <FilterSelect id="ai-invite-interview-version" label="Interview Version" anyLabel="All versions"
                              value={inviteStatusDraft.interviewVersion} onChange={(v) => updateInviteStatusDraft({ interviewVersion: v })}
                              options={interviewVersionOptions} />
                            <FilterSelect id="ai-invite-source" label="Invite Source" anyLabel="All sources"
                              value={inviteStatusDraft.inviteSource} onChange={(v) => updateInviteStatusDraft({ inviteSource: v })}
                              options={INVITE_SOURCE_FILTER_OPTIONS} />
                            <FilterSelect id="ai-invite-result" label="Result" anyLabel="Any result"
                              value={inviteStatusDraft.result} onChange={(v) => updateInviteStatusDraft({ result: v })}
                              options={RESULT_FILTER_OPTIONS} />
                            <FilterNumberRange idPrefix="ai-invite-score" label="Score (%)"
                              min={inviteStatusDraft.scoreMin} max={inviteStatusDraft.scoreMax}
                              onMinChange={(v) => updateInviteStatusDraft({ scoreMin: v })}
                              onMaxChange={(v) => updateInviteStatusDraft({ scoreMax: v })} />
                            <FilterRangeRow>
                              <div>
                                <label htmlFor="ai-invite-sent-from" className="block tf-caption mb-1.5">
                                  Invited from
                                </label>
                                <DateField
                                  id="ai-invite-sent-from"
                                  value={inviteStatusDraft.dateFrom}
                                  max={inviteStatusDraft.dateTo || undefined}
                                  onChange={(v) => updateInviteStatusDraft({ dateFrom: v })}
                                />
                              </div>
                              <div>
                                <label htmlFor="ai-invite-sent-to" className="block tf-caption mb-1.5">
                                  Invited to
                                </label>
                                <DateField
                                  id="ai-invite-sent-to"
                                  value={inviteStatusDraft.dateTo}
                                  min={inviteStatusDraft.dateFrom || undefined}
                                  onChange={(v) => updateInviteStatusDraft({ dateTo: v })}
                                />
                              </div>
                            </FilterRangeRow>
                            <div>
                              <label htmlFor="ai-invite-status-filter" className="block tf-caption mb-1.5">
                                Status
                              </label>
                              <Dropdown
                                id="ai-invite-status-filter"
                                value={inviteStatusDraft.status}
                                onChange={(v) => updateInviteStatusDraft({ status: v })}
                                className={AI_FILTER_FIELD_CLASS}
                                options={INVITATION_STATUS_TAB_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                              />
                            </div>
                          </div>
                          {/* Active filter tags — the popup's last line (phones / tablets). */}
                          <FilterChipsPanelLine chips={inviteStatusFilterChips} />
                        </>
                      }
                      filtersPopoverFooter={
                        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={!inviteStatusDraft.job && !inviteStatusDraft.jobVersion && !inviteStatusDraft.interviewVersion && !inviteStatusDraft.inviteSource && !inviteStatusDraft.result && !inviteStatusDraft.scoreMin && !inviteStatusDraft.scoreMax && inviteStatusDraft.status === 'all' && !inviteStatusDraft.dateFrom && !inviteStatusDraft.dateTo}
                            onClick={() => updateInviteStatusDraft({ ...EMPTY_INVITE_COLUMN_FILTERS, status: 'all', dateFrom: '', dateTo: '' })}
                          >
                            Clear all
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              const { status, dateFrom, dateTo, ...columnFilters } = inviteStatusDraft;
                              setInviteStatusFilters({ ...inviteStatusFilters, status, dateFrom, dateTo });
                              setInviteStatusColumnFilters(columnFilters);
                              setInviteStatusPage(1);
                              setInviteStatusDraft(null);
                              setShowInviteStatusFilters(false);
                            }}
                          >
                            Apply
                          </Button>
                        </div>
                      }
                    />
                  </>
                );

                if (inviteStatusStateBody) {
                  return (
                    <>
                      {!noInvitesYet && (toolbarSlotEl ? createPortal(inviteStatusToolbar, toolbarSlotEl) : inviteStatusToolbar)}
                      {inviteStatusStateBody}
                    </>
                  );
                }

                /* Segmented status filter — same shape as the Assessments
                   page's Invitation Status tab: a raised-white selected pill
                   in its status colour, a count badge tinted the same way,
                   and a completion-rate meter beside it rather than a fifth
                   segment (nothing to filter to). */
                const segments = ([
                  { key: 'all', label: 'Total', Icon: Users, value: totalInvites,
                    text: 'text-gray-700 dark:text-slate-300', hover: 'hover:text-gray-900 dark:hover:text-slate-100', tint: 'bg-gray-100 dark:bg-slate-700/50', ring: 'ring-gray-300 dark:ring-slate-600' },
                  { key: 'invited', label: 'Invited', Icon: Mail, value: invitedCount,
                    text: 'text-status-invited', hover: 'hover:text-status-invited', tint: 'bg-status-invited/10', ring: 'ring-status-invited/20' },
                  { key: 'in_progress', label: 'In Progress', Icon: Play, value: inProgressCount,
                    text: 'text-status-progress', hover: 'hover:text-status-progress', tint: 'bg-status-progress/10', ring: 'ring-status-progress/20' },
                  { key: 'completed', label: 'Completed', Icon: CheckCircle, value: completedCount,
                    text: 'text-status-completed', hover: 'hover:text-status-completed', tint: 'bg-status-completed/10', ring: 'ring-status-completed/20' },
                  { key: 'expired', label: 'Expired', Icon: Clock, value: expiredCount,
                    text: 'text-status-expired', hover: 'hover:text-status-expired', tint: 'bg-status-expired/10', ring: 'ring-status-expired/20' },
                  { key: 'terminated', label: 'Terminated', Icon: Ban, value: terminatedCount,
                    text: 'text-destructive', hover: 'hover:text-destructive', tint: 'bg-destructive-subtle', ring: 'ring-destructive-line' },
                  { key: 'revoked', label: 'Revoked', Icon: Ban, value: revokedCount,
                    text: 'text-indigo-700', hover: 'hover:text-indigo-700', tint: 'bg-indigo-50', ring: 'ring-indigo-200' },
                  // Bounced invite emails — same "Failed" card as the Assessments page.
                  { key: 'failed', label: 'Failed', Icon: AlertTriangle, value: failedCount,
                    text: 'text-destructive', hover: 'hover:text-destructive', tint: 'bg-destructive-subtle', ring: 'ring-destructive-line' },
                ] as const);

                return (
                  <>
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4 sm:mb-5">
                      <div
                        role="group"
                        aria-label="Filter invitations by status"
                        className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] self-start overflow-x-auto scrollbar-hide max-w-full"
                      >
                        {segments.map((segment) => {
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
                              onClick={() => {
                                setInviteStatusFilters({
                                  ...inviteStatusFilters,
                                  status: isActive && segment.key !== 'all' ? 'all' : segment.key,
                                });
                                setInviteStatusPage(1);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-all duration-200 whitespace-nowrap ${
                                isActive
                                  ? `bg-white dark:bg-slate-900 shadow-sm shadow-brand-blue/10 ring-1 ${segment.text} ${segment.ring}`
                                  : `text-gray-600 dark:text-slate-400 ${segment.hover}`
                              }`}
                            >
                              <segment.Icon className={`w-3.5 h-3.5 flex-shrink-0 ${segment.text}`} />
                              {segment.label}
                              <span className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full text-2xs font-semibold tabular-nums ring-1 transition-colors ${segment.text} ${segment.tint} ${segment.ring}`}>
                                {segment.value.toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col gap-1 lg:items-end flex-shrink-0">
                        <div className="flex items-center gap-2.5 sm:gap-3">
                          <span className="tf-body-secondary whitespace-nowrap">Completion rate</span>
                          <div className="h-1.5 w-20 sm:w-28 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden flex-shrink-0">
                            <div className="animate-bar-grow origin-left motion-reduce:animate-none h-full rounded-full bg-brand-blue transition-all" style={{ width: `${completionRate}%` }} />
                          </div>
                          <span className="tf-row-title tabular-nums">{completionRate}%</span>
                        </div>
                        <span className="tf-meta whitespace-nowrap">
                          {completedCount.toLocaleString()} of {totalInvites.toLocaleString()} completed
                        </span>
                      </div>
                    </div>

                    {toolbarSlotEl ? createPortal(inviteStatusToolbar, toolbarSlotEl) : inviteStatusToolbar}

                    <DownloadConfirmDialog
                      open={confirmStatusPdfsOpen}
                      title="Download PDF Reports"
                      subtitle="Invitations selected"
                      count={reportSelectedRows.length}
                      countLabel={reportSelectedRows.length === 1 ? 'candidate with a report' : 'candidates with a report'}
                      description="Each evaluated candidate's PDF report is downloaded — several come together in a ZIP file."
                      question="Do you want to download the PDF reports for the selected invitations?"
                      onCancel={() => setConfirmStatusPdfsOpen(false)}
                      onConfirm={() => { void handleStatusBulkPdfs(reportSelectedRows); }}
                    />

                    <div className="mt-4">
                      <AIInterviewInviteTable
                        invitations={pageItems}
                        isLoading={false}
                        hasActiveFilters={filtersActive}
                        showJobColumn
                        displayMode={listDisplayMode}
                        selectedIds={selectedStatusInviteIds}
                        onToggleSelect={toggleSelectOneInvite}
                        isSelectable={(inv) => !isInviteJdDisabled(inv)}
                        allSelected={allPageSelected}
                        onToggleSelectAll={toggleSelectAllOnPage}
                        onResend={(inv) => { if (blockIfInviteJdDisabled(inv)) return; setResendInviteTarget(inv); }}
                        onReshare={(inv) => { if (blockIfInviteJdDisabled(inv)) return; setReshareInviteTarget(inv); }}
                        onEdit={(inv) => {
                          if (blockIfInviteJdDisabled(inv)) return;
                          setEditInviteForm({
                            candidate_name: inv.candidate_name || '',
                            candidate_email: inv.candidate_email || '',
                          });
                          setEditInviteTarget(inv);
                        }}
                        onRevoke={(inv) => { if (blockIfInviteJdDisabled(inv)) return; setRevokeInviteTarget(inv); }}
                        onViewDetails={(inv) => openCandidateResultRoute(inv, filtered, 'invitation-status')}
                        resendingId={resendingEmailFor}
                        revokingId={revokingInviteFor}
                      />
                      <ListPagination
                        currentPage={safePage}
                        itemsPerPage={inviteStatusItemsPerPage}
                        totalItems={total}
                        onPageChange={setInviteStatusPage}
                        onItemsPerPageChange={(size) => { setInviteStatusItemsPerPage(size); setInviteStatusPage(1); }}
                        itemLabel="invitations"
                      />
                    </div>

                    {/* Bulk revoke — the Track dialog's bulk revoke, over this
                        tab's ticked rows that can still be revoked. Each is
                        revoked on its own, so one link that already changed
                        state doesn't block the rest. */}
                    <RevokeLinkModal
                      isOpen={statusBulkRevokeOpen}
                      kind="interview"
                      bulk={{ scope: 'selected', count: revocableSelectedRows.length, skippedCount: selectedStatusRows.length - revocableSelectedRows.length }}
                      targets={revocableSelectedRows.map((inv) => ({ jobCode: inv._jd_short_id, jobTitle: inv._config_title, version: inv._interview_version, email: inv.candidate_email }))}
                      onCancel={() => { if (!isBulkRevoking) setStatusBulkRevokeOpen(false); }}
                      onConfirm={async () => {
                        const targets = revocableSelectedRows;
                        if (targets.length === 0) { setStatusBulkRevokeOpen(false); return; }
                        setIsBulkRevoking(true);
                        try {
                          const results = await Promise.allSettled(
                            targets.map((inv) => aiInterviewService.revokeInvitation(inv.id))
                          );
                          const succeeded = results.filter((r) => r.status === 'fulfilled').length;
                          const failed = results.length - succeeded;
                          if (succeeded > 0) toast.success(`Revoked ${succeeded} invitation${succeeded === 1 ? '' : 's'}.`);
                          if (failed > 0) showErrorToast(results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason ?? null, `Couldn't revoke ${failed} invitation${failed === 1 ? '' : 's'}`);
                          // Keep only the ones that failed ticked, so a retry acts on them.
                          setSelectedStatusInviteIds(new Set(targets.filter((_, i) => results[i].status === 'rejected').map((inv) => inv.id)));
                          await loadAllInviteStatuses();
                          setRefreshSignal((n) => n + 1);
                        } finally {
                          setIsBulkRevoking(false);
                          setStatusBulkRevokeOpen(false);
                        }
                      }}
                      isLoading={isBulkRevoking}
                    />

                    {/* Export — format, then the columns to include (all ticked
                        to start), then Cancel / Export. */}
                    {showStatusExportModal && (
                      <ExportColumnsModal<'csv' | 'xls'>
                        title="Export Invitations"
                        recordCount={selectedStatusRows.length}
                        formats={[
                          { key: 'csv', title: 'CSV Format', description: 'Compatible with Excel, Google Sheets, and most spreadsheet apps.', Icon: FileText, iconWrap: 'bg-success-subtle', iconColor: 'text-success' },
                          { key: 'xls', title: 'Excel Format (.xlsx)', description: 'Native Excel format with formatting and styling.', Icon: FileSpreadsheet, iconWrap: 'bg-blue-100', iconColor: 'text-blue-700' },
                        ]}
                        format={statusExportFormat}
                        onFormatChange={setStatusExportFormat}
                        columns={STATUS_EXPORT_COLUMNS}
                        initialColumnIds={STATUS_EXPORT_COLUMNS.map((c) => c.id)}
                        onExport={handleStatusExport}
                        onClose={() => setShowStatusExportModal(false)}
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {activeTab === 'consent' && (
            <div className="p-3 sm:p-6">
              <ConsentLogsWrapper />
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="p-3 sm:p-6">
              <div role="tablist" aria-label="Settings sections" data-sliding-tabs className="relative flex gap-3 sm:gap-4 mb-4 sm:mb-6 border-b border-gray-100 dark:border-slate-700/60">
                {[
                  { key: 'general', label: 'General' },
                  // Proctoring settings are a staging-only testing menu — hidden in
                  // production, where proctoring runs on enforced defaults.
                  ...(IS_PRODUCTION_ENV ? [] : [{ key: 'proctoring', label: 'Proctoring' }]),
                  // Activity Logs — moved in here from its own page tab.
                  { key: 'activity', label: 'Activity Logs' },
                ].map(sub => (
                  <button
                    key={sub.key}
                    onClick={() => setSettingsSubTab(sub.key as 'general' | 'proctoring' | 'activity')}
                    role="tab"
                    aria-selected={settingsSubTab === sub.key}
                    className={`tf-tab-line ${
                      settingsSubTab === sub.key
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
                <SlidingTabIndicator activeKey={settingsSubTab} activeSelector=".tf-tab-line-active" className="max-md:hidden" />
              </div>

              {settingsSubTab === 'activity' && (
                <AIInterviewAuditTrail toolbarSlot={toolbarSlotEl} moduleEmpty={aiModuleEmpty} refreshSignal={refreshSignal} displayMode={listDisplayMode} onDisplayModeChange={setListDisplayMode} />
              )}

              {settingsSubTab === 'general' && (
                <div className="max-w-3xl space-y-6">
                  <div>
                    <h3 className="text-gray-900 dark:text-slate-50 font-medium mb-4">Interview Configuration</h3>

                    <div className="space-y-4">
                      <div>
                        <label className="block tf-body mb-2">
                          Default Interview Duration
                        </label>
                        <Dropdown
                          value={String(settingsDuration)}
                          onChange={(v) => setSettingsDuration(parseInt(v))}
                          ariaLabel="Default Interview Duration"
                          className="w-full sm:w-full px-4 sm:px-4 py-2 sm:py-2 rounded-lg sm:rounded-lg"
                          options={[
                            { value: '30', label: '30 minutes' },
                            { value: '45', label: '45 minutes' },
                            { value: '60', label: '60 minutes' },
                          ]}
                        />
                      </div>

                      <div>
                        <label className="block tf-body mb-2">
                          AI Voice Language
                        </label>
                        <Dropdown
                          value={settingsLanguage}
                          onChange={(v) => setSettingsLanguage(v)}
                          ariaLabel="AI Voice Language"
                          className="w-full sm:w-full px-4 sm:px-4 py-2 sm:py-2 rounded-lg sm:rounded-lg"
                          options={['English (US)', 'English (UK)', 'Spanish', 'French'].map((l) => ({ value: l, label: l }))}
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="auto-record"
                          checked={settingsAutoRecord}
                          onChange={(e) => setSettingsAutoRecord(e.target.checked)}
                          className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                        />
                        <label htmlFor="auto-record" className="tf-body">
                          Automatically record all interviews
                        </label>
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="send-reminders"
                          checked={settingsReminders}
                          onChange={(e) => setSettingsReminders(e.target.checked)}
                          className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                        />
                        <label htmlFor="send-reminders" className="tf-body">
                          Send reminder emails to candidates
                        </label>
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          id="ai-analysis"
                          checked={settingsSentiment}
                          onChange={(e) => setSettingsSentiment(e.target.checked)}
                          className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                        />
                        <label htmlFor="ai-analysis" className="tf-body">
                          Enable AI-powered sentiment analysis
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-gray-100 dark:border-slate-700/60">
                    <Button variant="primary" size="md" onClick={handleSaveSettings}>
                      Save Settings
                    </Button>
                  </div>
                </div>
              )}

              {/* Proctoring Settings — staging-only testing menu; hidden in production. */}
              {settingsSubTab === 'proctoring' && !IS_PRODUCTION_ENV && (
                <div className="max-w-3xl space-y-6">
                  {proctoringLoading ? (
                    <div aria-busy="true" aria-label="Loading proctoring settings">
                      <div className="flex items-center justify-between gap-4 mb-4">
                        <div className="min-w-0 space-y-2">
                          <Skeleton className="h-5 w-40" />
                          <Skeleton className="h-4 w-72 max-w-full" />
                        </div>
                        <Skeleton className="h-6 w-32 rounded-full shrink-0" />
                      </div>
                      <div className="space-y-4">
                        <Skeleton className="h-4 w-32" />
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div key={i} className="tf-panel flex items-center justify-between p-2.5 sm:p-3 gap-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <Skeleton className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                              <div className="min-w-0 space-y-1.5">
                                <Skeleton className="h-4 w-36" />
                                <Skeleton className="hidden sm:block h-3 w-56" />
                              </div>
                            </div>
                            <Skeleton className="h-6 w-11 rounded-full shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between gap-4 mb-4">
                          <div className="min-w-0">
                            <h3 className="text-gray-900 dark:text-slate-50 font-medium">Proctoring Settings</h3>
                            <p className="tf-body-muted mt-1">
                              Configure security monitoring for AI interview sessions
                            </p>
                          </div>
                          <label className="flex items-center gap-3 cursor-pointer shrink-0">
                            <span className="tf-body-secondary">Master Toggle</span>
                            <div className="relative">
                              <input
                                type="checkbox"
                                checked={proctoringEnabled}
                                onChange={(e) => setProctoringEnabled(e.target.checked)}
                                className="sr-only"
                              />
                              {/* Track: 44×24 with 2px padding on every side; the 20px knob
                                  slides 20px, so it sits 2px from either end and is
                                  vertically centred by flex. */}
                              <div className={`flex items-center w-11 h-6 p-0.5 rounded-full transition-colors ${proctoringEnabled ? 'bg-brand-blue shadow-sm shadow-brand-blue/25' : 'bg-gray-300 dark:bg-slate-600'}`}>
                                <div className={`w-5 h-5 bg-white rounded-full shadow-md transform transition-transform ${proctoringEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                              </div>
                            </div>
                          </label>
                        </div>

                        {proctoringEnabled && (
                          <div className="space-y-4">
                            <h4 className="tf-label">Security Features</h4>
                            {[
                              { key: 'webcam_monitoring', label: 'Webcam Monitoring', icon: Camera, desc: 'Monitor candidate via webcam during interview' },
                              { key: 'screen_recording', label: 'Screen Recording', icon: Monitor, desc: 'Record candidate screen during interview' },
                              { key: 'tab_switch_detection', label: 'Tab Switch Detection', icon: AlertTriangle, desc: 'Detect when candidate switches browser tabs' },
                              { key: 'copy_paste_prevention', label: 'Copy-Paste Prevention', icon: Copy, desc: 'Prevent copying and pasting during interview' },
                              { key: 'browser_lockdown', label: 'Browser Lockdown', icon: Shield, desc: 'Lock browser to interview window only' },
                              { key: 'ai_cheating_prevention', label: 'AI Cheating Prevention', icon: Brain, desc: 'Detect AI-generated responses' },
                            ].map(({ key, label, icon: Icon, desc }) => (
                              <div key={key} className="tf-panel flex items-center justify-between p-2.5 sm:p-3 gap-2 hover:border-brand-blue/30 transition-colors">
                                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-brand-blue flex-shrink-0" />
                                  <div className="min-w-0">
                                    <div className="tf-label">{label}</div>
                                    <div className="tf-meta hidden sm:block">{desc}</div>
                                  </div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={(proctoringSettings as any)[key]}
                                  onChange={(e) => setProctoringSettings(prev => ({ ...prev, [key]: e.target.checked }))}
                                  className="rounded border-gray-300 dark:border-slate-700 text-brand-blue focus:ring-brand-blue/40"
                                />
                              </div>
                            ))}

                            <h4 className="tf-label mt-4 sm:mt-6">Thresholds</h4>
                            <div className="tf-grid-3">
                              <div>
                                <label className="block tf-meta mb-1">Max Tab Switches</label>
                                <input
                                  type="number"
                                  value={proctoringSettings.max_tab_switches}
                                  onChange={(e) => setProctoringSettings(prev => ({ ...prev, max_tab_switches: parseInt(e.target.value) || 3 }))}
                                  className="tf-input"
                                  min={1}
                                  max={20}
                                />
                              </div>
                              <div>
                                <label className="block tf-meta mb-1">Max Violations</label>
                                <input
                                  type="number"
                                  value={proctoringSettings.max_violations}
                                  onChange={(e) => setProctoringSettings(prev => ({ ...prev, max_violations: parseInt(e.target.value) || 5 }))}
                                  className="tf-input"
                                  min={1}
                                  max={50}
                                />
                              </div>
                              <div>
                                <label className="block tf-meta mb-1">Recording availability</label>
                                <div className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg tf-body bg-gray-50 dark:bg-slate-800">
                                  As per your plan&apos;s recording availability period
                                </div>
                                <p className="text-2xs text-gray-500 dark:text-slate-500 mt-1">Recordings can be viewed until the recording availability period ends, then they are deleted.</p>
                              </div>
                            </div>

                            <h4 className="tf-label mt-4 sm:mt-6">Violation Risk Score Thresholds</h4>
                            <p className="tf-micro-hint mb-2">Set the score boundaries for Low / Medium / High risk in the Violations tab. Each violation scores 1 pt (Low), 2 pts (Medium), or 3 pts (High).</p>
                            <div className="tf-grid-3">
                              <div>
                                <label className="block tf-meta mb-1">
                                  Low Risk ≤ <span className="font-semibold text-success">{proctoringSettings.violation_low_threshold} pts</span>
                                </label>
                                <input
                                  type="number"
                                  value={proctoringSettings.violation_low_threshold}
                                  onChange={(e) => {
                                    const val = Math.max(1, parseInt(e.target.value) || 1);
                                    setProctoringSettings(prev => ({
                                      ...prev,
                                      violation_low_threshold: val,
                                      violation_medium_threshold: Math.max(prev.violation_medium_threshold, val + 1),
                                    }));
                                  }}
                                  className="tf-input"
                                  min={1}
                                  max={proctoringSettings.violation_medium_threshold - 1}
                                />
                              </div>
                              <div>
                                <label className="block tf-meta mb-1">
                                  Medium Risk ≤ <span className="font-semibold text-warning">{proctoringSettings.violation_medium_threshold} pts</span>
                                </label>
                                <input
                                  type="number"
                                  value={proctoringSettings.violation_medium_threshold}
                                  onChange={(e) => {
                                    const val = Math.max(proctoringSettings.violation_low_threshold + 1, parseInt(e.target.value) || proctoringSettings.violation_low_threshold + 1);
                                    setProctoringSettings(prev => ({ ...prev, violation_medium_threshold: val }));
                                  }}
                                  className="tf-input"
                                  min={proctoringSettings.violation_low_threshold + 1}
                                />
                              </div>
                              <div className="flex flex-col justify-end pb-1">
                                <p className="text-xs text-destructive font-medium">High Risk &gt; {proctoringSettings.violation_medium_threshold} pts</p>
                                <p className="tf-micro-hint mt-1">Automatically calculated from Medium threshold</p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pt-6 border-t border-gray-100 dark:border-slate-700/60">
                        <Button variant="primary" size="md" onClick={handleSaveProctoringSettings}>
                          Save Proctoring Settings
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        </MasterListLayout>
        )}
      </div>
      </div>

      {candidateDetailLoading && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-white/60 dark:bg-slate-950/60">
          <div className="tf-page-sheet w-full max-w-5xl mx-3 max-h-[90dvh] overflow-hidden" aria-busy="true" aria-label="Loading candidate result">
            <CandidateResultBodySkeleton />
          </div>
        </div>
      )}

      {/* Invite Status Tracking — the shared tracker popup (the one Job Details
          opens): one interview, or every interview of a job from its job row. */}
      {progressFor?.jd_id && (
        <InviteProgressDialog
          kind="interview"
          jdId={progressFor.jd_id}
          versionId={progressFor.id}
          jdCode={(progressFor as { jd_short_id?: string }).jd_short_id}
          jdTitle={progressFor.jd_title || progressFor.position}
          versionLabel={`${progressFor.jd_version ? `Job V${progressFor.jd_version} · ` : ''}AI Interview V${progressFor.interview_version ?? 1}`}
          onClose={() => setProgressFor(null)}
        />
      )}

      {viewInvitationsConfig && (() => {
        const config = viewInvitationsConfig;
        const jdLockReason = jdActionLockReason(config.jd_status);
        const configArchived = isInterviewConfigArchived(config.status);
        const inviteBlockedReason = !canInviteAIInterviews ? 'You do not have permission to invite candidates'
          : jdLockReason ?? (configArchived ? INTERVIEW_ARCHIVED_ACTION_MESSAGE : '');
        const allConfigs = [...configs, ...archivedConfigs];
        return (
          <AIInterviewTrackInvitesModal
            isOpen
            onClose={() => {
              setViewInvitationsConfig(null);
              setTrackerRestoreView(false);
              try { sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY); } catch { /* ignore */ }
            }}
            restoreView={trackerRestoreView}
            configId={config.id}
            jdTitle={config.jd_title || config.position || ''}
            jdShortId={config.jd_short_id}
            /* From a version row the header names the version and the table
               has no version columns; from a job row the columns are there. */
            jobVersion={config.jd_version ?? 1}
            interviewVersion={interviewVersionOrdinal(config, allConfigs)}
            hideVersionDetails={!trackerShowVersions}
            hideJobVersionFilter={!trackerShowVersions}
            scope={trackerJobScope?.map((entry) => ({
              configId: entry.config.id,
              jobVersion: entry.jobVersion,
              interviewVersion: entry.interviewVersion,
            }))}
            jdDisabled={!!jdLockReason}
            configArchived={configArchived}
            refreshSignal={refreshSignal}
            onViewResult={(inv, rows) => {
              // Coming back to this page reopens the tracker on the same interview / job.
              try {
                sessionStorage.setItem(TRACK_INVITES_REOPEN_KEY, JSON.stringify({ config, showVersions: trackerShowVersions, scope: trackerJobScope }));
              } catch { /* ignore */ }
              openCandidateResultRoute(inv, rows);
            }}
            onChanged={() => refreshAfterInviteAction()}
            onInviteMore={inviteBlockedReason ? undefined : () => {
              /* Invite More can leave the page (its Add units → Usage &
                 Quotas): coming back by the breadcrumb reopens this tracker as
                 it was, like the way back from a result. Its ✕ forgets it. */
              try {
                sessionStorage.setItem(TRACK_INVITES_REOPEN_KEY, JSON.stringify({ config, showVersions: trackerShowVersions, scope: trackerJobScope }));
              } catch { /* ignore */ }
              setViewInvitationsConfig(null);
              setTrackerRestoreView(false);
              // From a whole job's tracker (Configured Jobs' Track): start on step 1.
              openInterviewInvite(config, true, !!trackerJobScope);
            }}
            inviteMoreDeniedReason={inviteBlockedReason || undefined}
          />
        );
      })()}

      {/* Archive confirm — same dedicated component for the card list and the
          per-version rows, so the warning cannot drift between the two. */}
      <ArchiveAIInterviewModal
        isOpen={!!archiveTarget}
        title={archiveTarget ? `${archiveTarget.jd_title || archiveTarget.position || 'Untitled'} - AI Interview` : ''}
        version={archiveTarget?.jd_id ? interviewVersionRows(archiveTarget.jd_id).find((r) => r.id === archiveTarget.id)?.version : undefined}
        createdAt={archiveTarget?.created_at}
        totalQuestions={archiveTarget?.total_questions}
        durationMinutes={archiveTarget?.duration_minutes}
        isLoading={archiveLoading}
        jdDisabled={isJdDisabled(archiveTarget?.jd_status)}
        onConfirm={confirmArchiveConfig}
        onCancel={() => setArchiveTarget(null)}
      />

      {/* Delete confirm — same dedicated component for the card list and the
          per-version rows, so the warning cannot drift between the two. */}
      <DeleteAIInterviewModal
        isOpen={!!deleteTarget}
        jobShortId={deleteTarget?.jd_short_id}
        jobTitle={deleteTarget ? deleteTarget.jd_title || deleteTarget.position || 'Untitled' : ''}
        jobVersion={deleteTarget?.jd_version}
        version={deleteTarget?.jd_id ? interviewVersionRows(deleteTarget.jd_id).find((r) => r.id === deleteTarget.id)?.version : undefined}
        createdAt={deleteTarget?.created_at}
        createdBy={deleteTarget?.created_by_name}
        isLoading={deleteLoading}
        jdDisabled={isJdDisabled(deleteTarget?.jd_status)}
        onConfirm={confirmDeleteConfig}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* One-click "Revoke pending invites" from the version row's menu —
          invalidates only INVITED / CONSENT_PENDING links. Candidates who
          have reached system check or further are deliberately not touched. */}
      <RevokeLinkModal
        isOpen={!!revokePendingTarget}
        kind="interview"
        bulk={{ scope: 'pending', count: revokePendingCount, targetName: revokePendingTarget?.jd_title || revokePendingTarget?.position || undefined }}
        targets={revokePendingTarget ? [{ jobCode: revokePendingTarget.jd_short_id, jobTitle: revokePendingTarget.jd_title || revokePendingTarget.position, version: interviewVersionOrdinal(revokePendingTarget, [...configs, ...archivedConfigs]), email: revokePendingOneEmail }] : undefined}
        onCancel={() => { if (!isRevokingPending) setRevokePendingTarget(null); }}
        onConfirm={confirmRevokePendingInvites}
        isLoading={isRevokingPending}
      />

      {/* Version History's eye icon — read-only Review & Publish peek. */}
      <AIInterviewReviewPreviewModal
        configId={reviewPreviewTarget?.id}
        versionNumber={reviewPreviewTarget?.version}
        onClose={() => setReviewPreviewTarget(null)}
      />

      {/* Job version details popup, opened from the Job Versions panel's
          header eye and per-version eye — same modal the Assessments Job
          List opens. */}
      {jobDetailsPopup && (
        <JDVersionHistoryModal
          isOpen
          onClose={() => setJobDetailsPopup(null)}
          jdId={jobDetailsPopup.jdId}
          jdTitle={jobDetailsPopup.jdTitle}
          initialVersionNumber={jobDetailsPopup.versionNumber ?? undefined}
        />
      )}

      {bulkConfirm && (() => {
        const { kind, eligible, skipped } = bulkConfirm;
        const n = eligible.length;
        const noun = n === 1 ? 'interview' : 'interviews';
        const verb = kind === 'archive' ? 'archived' : kind === 'unarchive' ? 'unarchived' : 'permanently deleted';
        const actionLabel = kind === 'archive' ? `Archive ${n}` : kind === 'unarchive' ? `Unarchive ${n}` : `Delete ${n}`;
        const BulkIcon = kind === 'archive' ? Archive : kind === 'unarchive' ? ArchiveRestore : Trash2;
        return (
          <AppModal mobileSheet
            open
            size="sm"
            icon={<BulkIcon />}
            title={kind === 'archive' ? 'Archive interviews?' : kind === 'unarchive' ? 'Unarchive interviews?' : 'Delete interviews?'}
            onCancel={cancelBulk}
            cancelDisabled={bulkRunning}
            actions={[{
              label: bulkRunning ? 'Working…' : actionLabel,
              variant: kind === 'delete' ? 'destructive' : 'primary',
              onClick: () => { void confirmBulk(); },
              loading: bulkRunning,
              disabled: bulkRunning,
            }]}
          >
            <p className="tf-body">
              {n} {noun} will be {verb}.
              {kind === 'unarchive' && ' Each returns to Draft or Active, as it was before it was archived.'}
              {kind === 'delete' && ' This cannot be undone.'}
            </p>
            {skipped.length > 0 && (
              <div className="mt-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60 p-3">
                <p className="tf-caption mb-1">Skipped</p>
                <ul className="space-y-0.5 tf-meta">
                  {skipped.map((s) => (
                    <li key={s.reason}>{s.count} skipped — {s.reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </AppModal>
        );
      })()}

      <ResendLinkModal
        isOpen={!!resendInviteTarget}
        kind="interview"
        email={resendInviteTarget?.candidate_email}
        expiry={resendInviteTarget ? interviewResendExpiry(resendInviteTarget) : null}
        onCancel={() => { if (resendingEmailFor !== resendInviteTarget?.id) setResendInviteTarget(null); }}
        onConfirm={async () => {
          const inv = resendInviteTarget;
          if (!inv) return;
          setResendingEmailFor(inv.id);
          try {
            await aiInterviewService.sendSessionEmail(inv.id, { base_url: window.location.origin });
            toast.success(`New invitation link sent to ${inv.candidate_email}`);
            setSelectedInviteIds(new Set());
            // refresh invitations list so the new expires_at/status is reflected
            await refreshAfterInviteAction(viewInvitationsConfig?.id);
          } catch (err: any) {
            showErrorToast(err, `Couldn't resend the invitation to ${inv.candidate_email}`);
          } finally {
            setResendingEmailFor(null);
            setResendInviteTarget(null);
          }
        }}
        isLoading={!!(resendingEmailFor && resendingEmailFor === resendInviteTarget?.id)}
      />

      <ReshareSessionDialog
        target={reshareInviteTarget}
        onClose={() => setReshareInviteTarget(null)}
        onDone={() => { setSelectedInviteIds(new Set()); return refreshAfterInviteAction(viewInvitationsConfig?.id); }}
      />

      {/* Revoke confirmation — flips status to REVOKED; old link stops working immediately */}
      <RevokeLinkModal
        isOpen={!!revokeInviteTarget}
        kind="interview"
        email={revokeInviteTarget?.candidate_email}
        isLoading={!!revokingInviteFor && revokingInviteFor === revokeInviteTarget?.id}
        onCancel={() => { if (!revokingInviteFor) setRevokeInviteTarget(null); }}
        onConfirm={async () => {
          const inv = revokeInviteTarget;
          if (!inv) return;
          setRevokingInviteFor(inv.id);
          try {
            await aiInterviewService.revokeInvitation(inv.id);
            toast.success(`Invitation for ${inv.candidate_email} has been revoked`);
            setSelectedInviteIds(new Set());
            await refreshAfterInviteAction(viewInvitationsConfig?.id);
          } catch (err: any) {
            showErrorToast(err, `Couldn't revoke the invitation for ${inv.candidate_email}`);
          } finally {
            setRevokingInviteFor(null);
            setRevokeInviteTarget(null);
          }
        }}
      />

      {/* Bulk revoke confirmation — revokes every checked invitation. Each one is
          revoked independently via the same single-revoke endpoint, so one
          candidate's link having already changed state doesn't block the rest. */}
      <RevokeLinkModal
        isOpen={bulkRevokeConfirmOpen}
        kind="interview"
        bulk={{ scope: 'selected', count: selectedInviteIds.size }}
        targets={invitations.filter((inv) => selectedInviteIds.has(inv.id) && isRevocableInvite(inv)).map((inv) => ({ jobCode: viewInvitationsConfig?.jd_short_id, jobTitle: viewInvitationsConfig?.jd_title || viewInvitationsConfig?.position, version: (inv as AIInterviewResponse & { _interview_version?: number })._interview_version ?? (viewInvitationsConfig ? interviewVersionOrdinal(viewInvitationsConfig, [...configs, ...archivedConfigs]) : undefined), email: inv.candidate_email }))}
        onCancel={() => { if (!isBulkRevoking) setBulkRevokeConfirmOpen(false); }}
        onConfirm={async () => {
          const targets = invitations.filter((inv) => selectedInviteIds.has(inv.id) && isRevocableInvite(inv));
          if (targets.length === 0) { setBulkRevokeConfirmOpen(false); return; }
          setIsBulkRevoking(true);
          try {
            const results = await Promise.allSettled(
              targets.map((inv) => aiInterviewService.revokeInvitation(inv.id))
            );
            const succeeded = results.filter((r) => r.status === 'fulfilled').length;
            const failed = results.length - succeeded;
            if (succeeded > 0) {
              toast.success(`Revoked ${succeeded} invitation${succeeded === 1 ? '' : 's'}.`);
            }
            if (failed > 0) {
              showErrorToast(results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason ?? null, `Couldn't revoke ${failed} invitation${failed === 1 ? '' : 's'}`);
            }
            // Keep only the ones that failed ticked, so a retry acts on them.
            setSelectedInviteIds(new Set(targets.filter((_, i) => results[i].status === 'rejected').map((inv) => inv.id)));
            if (viewInvitationsConfig) {
              await refreshInvitationsView(viewInvitationsConfig.id);
            }
          } finally {
            setIsBulkRevoking(false);
            setBulkRevokeConfirmOpen(false);
          }
        }}
        isLoading={isBulkRevoking}
      />

      {/* Edit invitation modal — only reachable while the invitation is REVOKED */}
      {editInviteTarget && (() => {
        const editInviteEmailTrimmed = editInviteForm.candidate_email.trim();
        const editInviteEmailError =
          editInviteEmailTrimmed.length > 0 && !isValidEmailFormat(editInviteEmailTrimmed)
            ? EMAIL_FORMAT_ERROR
            : null;
        const editInviteNameError =
          editInviteForm.candidate_name.trim().length > 0 && !isValidCandidateName(editInviteForm.candidate_name)
            ? NAME_FORMAT_ERROR
            : null;
        return (
        <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4 sm:p-6 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-full max-w-[95vw] sm:max-w-md max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-gray-100 dark:border-slate-700/60 flex items-center justify-between shrink-0">
              <h3 className="tf-section-title sm:text-lg tracking-tight">Edit Invitation</h3>
              <IconButton label="Close" variant="secondary" size="sm" onClick={() => { if (!savingEditInvite) setEditInviteTarget(null); }} className="">
                <X className="w-5 h-5" />
              </IconButton>
            </div>
            <div className="px-5 sm:px-6 py-4 space-y-4">
              <p className="tf-body-muted">
                Update the candidate's details below. Saving will send them a fresh invitation link automatically.
              </p>
              <div>
                <label className="block tf-caption mb-1">Candidate name</label>
                <input
                  type="text"
                  value={editInviteForm.candidate_name}
                  onChange={(e) => setEditInviteForm((f) => ({ ...f, candidate_name: e.target.value }))}
                  aria-invalid={editInviteNameError ? 'true' : undefined}
                  className={`w-full px-3 h-9 text-sm border bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 ${
                    editInviteNameError
                      ? 'border-destructive focus:ring-destructive/30 focus:border-destructive'
                      : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/30 focus:border-brand-blue'
                  }`}
                />
                {editInviteNameError && (
                  <p className="mt-1 tf-error">{editInviteNameError}</p>
                )}
              </div>
              <div>
                <label className="block tf-caption mb-1">Candidate email</label>
                <input
                  type="email"
                  value={editInviteForm.candidate_email}
                  onChange={(e) => setEditInviteForm((f) => ({ ...f, candidate_email: e.target.value }))}
                  aria-invalid={editInviteEmailError ? 'true' : undefined}
                  className={`w-full px-3 h-9 text-sm border bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 ${
                    editInviteEmailError
                      ? 'border-destructive focus:ring-destructive/30 focus:border-destructive'
                      : 'border-gray-200 dark:border-slate-700 focus:ring-brand-blue/30 focus:border-brand-blue'
                  }`}
                />
                {editInviteEmailError && (
                  <p className="mt-1 tf-error">{editInviteEmailError}</p>
                )}
              </div>
            </div>
            <div className="px-5 sm:px-6 py-4 border-t border-gray-100 dark:border-slate-700/60 flex items-center justify-end gap-2 shrink-0">
              <Button
                variant="primary"
                size="md"
                onClick={async () => {
                  const inv = editInviteTarget;
                  if (!inv) return;
                  const name = editInviteForm.candidate_name.trim();
                  const email = editInviteForm.candidate_email.trim();
                  if (!name || !email) {
                    toast.error('Candidate name and email are required');
                    return;
                  }
                  if (!isValidCandidateName(name)) {
                    toast.error(NAME_FORMAT_ERROR);
                    return;
                  }
                  if (!isValidEmailFormat(email)) {
                    toast.error(EMAIL_FORMAT_ERROR);
                    return;
                  }
                  setSavingEditInvite(true);
                  try {
                    await aiInterviewService.updateInvitation(inv.id, { candidate_name: name, candidate_email: email });
                    // Saving is the only path to reactivating a revoked invite now —
                    // there's no separate Send Again button once it's revoked — so
                    // the resend happens right here, automatically.
                    try {
                      await aiInterviewService.sendSessionEmail(inv.id, { base_url: window.location.origin });
                      toast.success(`Invitation updated and sent to ${email}`);
                    } catch (sendErr: any) {
                      showErrorToast(sendErr, "Details saved, but couldn't send the invitation");
                    }
                    await refreshAfterInviteAction(viewInvitationsConfig?.id);
                    setEditInviteTarget(null);
                  } catch (err: any) {
                    showErrorToast(err, "Couldn't update the invitation");
                  } finally {
                    setSavingEditInvite(false);
                  }
                }}
                disabled={savingEditInvite || !isValidCandidateName(editInviteForm.candidate_name) || !isValidEmailFormat(editInviteEmailTrimmed)}
                icon={savingEditInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : undefined}
              >
                Save & Send
              </Button>
            </div>
          </div>
        </div></ModalA11y>
        );
      })()}
    </main>
  );
}

/**
 * Wrapper component that lazy-loads ConsentLogs
 */
function ConsentLogsWrapper() {
  const [ConsentLogs, setConsentLogs] = useState<ComponentType<{ compact?: boolean; defaultFeature?: string }> | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    import('@/components/compliance/ConsentLogs')
      .then((mod) => setConsentLogs(() => mod.default))
      .catch(() => setLoadError(true));
  }, []);

  if (loadError) {
    return (
      <div className="text-center py-12">
        <ScrollText className="w-10 h-10 mx-auto mb-3 text-brand-blue/30" />
        <p className="text-gray-500 dark:text-slate-500">Consent logs module not available</p>
      </div>
    );
  }

  if (!ConsentLogs) {
    return (
      <div className="flex items-center justify-center py-12 tf-loader-center">
        <Loader2 className="w-6 h-6 animate-spin text-brand-blue" />
      </div>
    );
  }

  return <ConsentLogs compact defaultFeature="AI Interview" />;
}
