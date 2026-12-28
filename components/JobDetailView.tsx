'use client'

import { loadJobScope, type JobScopeEntry } from '@/lib/services/aiInterviewJobScope';
import { phoneCentredLeft } from '@/lib/hooks/useCenteredMenuOnPhone';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin, Calendar, Users, Briefcase, X, CheckCircle, CheckCircle2, CheckSquare, Square, MoreVertical, Sparkles, UserPlus, ChevronDown, Upload, UserCheck, Phone, Building2, Clock, TrendingUp, Star, User as UserIcon, Ban, Archive, History, Edit, XCircle, RefreshCw, Trash2, Eye, Download, Brain, Lock, BarChart, BarChart3, MessageSquare, FileText, Search, Paperclip, Loader2, AlertCircle, Info, ArrowRight, Zap, ClipboardList, Video, FileDown, Radar } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import { StickyBulkBar } from '@/components/ui/sticky-bulk-bar';
import { Fragment, useState, useRef, useEffect, useMemo } from 'react';
import { useBackgroundWorkRefresh } from '@/lib/backgroundWorkEvents';
import { createPortal } from 'react-dom';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Job } from '@/lib/types/types';
import type { User, Tenant } from '@/lib/types/tenant';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { jdService, JDLineageVersion, JDLocation, JDStatusEvent, JDUsageStatus, JDVersion } from '@/lib/services/jdService';
import { splitPhoneNumbers } from '@/lib/utils/phoneUtils';
import { formatLocationGroups, formatJobVersionLabel, formatLastUpdated, getPublishedDate, getStatusConfig } from '@/lib/utils/jobOpeningDisplay';
import SkillsList from '@/components/ui/SkillsList';
import { ArchivedResumesNote, ResumeArchivedBadge } from '@/components/ui/resume-archived-badge';
import { Tooltip } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { MobileRecordCard } from '@/components/ui/mobile-record-card';
import ListToolbar from '@/components/ui/list-toolbar';
import { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import ToolbarSelectAll from '@/components/ui/toolbar-select-all';
import ExtractedDataSummary from '@/components/jobs/ExtractedDataSummary';
import ToolbarFilterSelect from '@/components/ui/toolbar-filter-select';
import SearchableSelect from '@/components/ui/searchable-select';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import { SortByControl } from '@/components/ui/select-all-menu';
import ListPagination from '@/components/ListPagination';
import TabEmptyState from '@/components/ui/tab-empty-state';
import { NoMatchingCandidates } from '@/components/ui/list-empty-state';
import ListViewToggle, { ListDisplayMode } from '@/components/ui/list-view-toggle';
import { useIsMobile } from '@/components/ui/use-mobile';
import GridCardSelect, { gridCardSelectedClass } from '@/components/ui/grid-card-select';
import AITalentMatchConfirmModal from './AITalentMatchConfirmModal';
import { JobActionLockProvider } from '@/components/jobs/JobActionLock';
import ResumeVersionsModal from './ResumeVersionsModal';
import { resumeService } from '@/lib/services/resumeService';
import JobApplicants from './JobApplicants';
import ScoredResumesTable, {
  useScoringActionPermissions,
} from './ScoredResumesTable';
import VersionInviteDialog from './talent-match-invite/VersionInviteDialog';
import type { InviteCandidate, InviteCandidateSource, InviteKind } from './talent-match-invite/inviteVersions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import SelectSourceModal from './SelectSourceModal';
import AssessmentResults from './AssessmentResults';
import JDVersionHistoryModal from './JDVersionHistoryModal';
import ResumeDetailView from './ResumeDetailView';
import CandidateScoringDetailPage from './CandidateScoringDetailPage';
import CandidateResultDetails from './CandidateResultDetails';
import { Resume } from '@/lib/types/types';
import { scoringService, normalizeScoringStatus } from '@/lib/services/scoringService';
import { dispatchUnitsConsumed } from '@/lib/services/api';
import { assessmentService } from '@/lib/services/assessmentService';
import { listAllAssessments, MAX_ASSESSMENT_VERSIONS } from '@/lib/utils/jobAssessmentHierarchy';
import { loadAssessmentVersions, loadInterviewVersions, createBlockedReason, nextVersionNumber } from '@/components/talent-match-invite/inviteVersions';
import { MAX_INTERVIEW_VERSIONS } from '@/lib/utils/aiInterviewVersion';
import { aiInterviewConfigureHref, markUnsavedVersion } from '@/lib/utils/aiInterviewDraftResume';
import { useGlobalDialog } from '@/components/providers/GlobalDialogProvider';
import DraftAssessmentExistsModal, { type ExistingDraftAssessment } from '@/components/assessments/DraftAssessmentExistsModal';
import { parseAssessmentTitle } from '@/lib/utils/assessmentUtils';
import { aiMatchService, AIMatchResultItem, AIMatchSessionResponse, MatchedCandidate } from '@/lib/services/aiMatchService';
import AITalentMatchProgressPanel from './AITalentMatchProgressPanel';
import TrackInvitesModal from './TrackInvitesModal';
import AIInterviewTrackInvitesModal from './AIInterviewTrackInvitesModal';
import AIInterviewVersionHistoryModal from './ai-interview/AIInterviewVersionHistoryModal';
import AssessmentVersionHistoryModal from './assessments/AssessmentVersionHistoryModal';
import type { Resume as ResumeRecord } from '@/lib/types/types';
import ApplyToJobModal from '@/components/ApplyToJobModal';
import { useScoringUnitsReturn, type ScoringUnitsHandoff, type ScoringUnitsRestore } from '@/lib/utils/scoringUnitsHandoff';
import type { SelectSourceUnitsPayload } from './SelectSourceModal';
import AIInterviewResults from './ai-interview/AIInterviewResults';
import CandidateResultsView from './ai-interview/CandidateResultsView';
import { aiInterviewService, AIInterviewResponse, AIInterviewVersionHistoryItem, isInterviewConfigArchived } from '@/lib/services/aiInterviewService';
import { formatJobExperienceBadge, formatExperienceLevelName } from '@/lib/utils/jobExperience';
import { formatSalaryRange } from '@/lib/utils/salary';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import { usePlanFeature, usePlanFeatures, usePlanLock } from '@/lib/hooks/usePlanFeature';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import { PLAN_LOCKED_MESSAGE } from '@/lib/types/planFeatures';
import { useAuth } from '@/components/providers/AuthProvider';
import { useScoringProgress, toMatchResult } from '@/contexts/ScoringProgressContext';
import { formatIST, formatISTDate, toISODateIST } from '@/lib/utils/dateUtils';
import { exportData, type ExportColumn } from '@/lib/utils/exportUtils';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import ExportFormatModal from '@/components/ExportFormatModal';
import PageBreadcrumb, { BreadcrumbCrumb } from '@/components/PageBreadcrumb';
import RecordPager from '@/components/RecordPager';
import { criterionScoringLabel, requirementBadge } from '@/lib/utils/scoringCriteria';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { VersionMenuSkeleton } from '@/components/ui/version-list-skeleton';
import { TABLE_EMPTY_PANEL_CLASS } from '@/lib/constants/tableEmptyPanel';
import { formatCandidateFirstName } from '@/lib/utils/candidateNameDisplay';
import { toOneDecimalScore } from '@/lib/utils/score';
import { readInviteUnitsHandoff } from '@/lib/utils/inviteUnitsHandoff';
import NameAvatar from '@/components/ui/name-avatar';
import { AssessmentIllustration, InterviewIllustration, ScoredResumesIllustration, TalentMatchIllustration } from '@/components/jobs/JobResultsIllustrations';
import { RESUME_DELETED_ROW_MESSAGE, RESUME_DELETED_BADGE_LABEL, RESUME_DELETED_BADGE_CLASS } from '@/lib/permissions/resumeDelete';
import { clickableProps, clickableRowProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { SlidingTabIndicator } from '@/components/ui/sliding-tab-indicator';
import { LinkifiedText, NEW_TAB_LINK_COMPONENTS } from '@/components/ui/linkified-text';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP } from '@/lib/help/recruitmentGuides';
import { startScoringNewOnly, useRescoreReview } from '@/components/scoring/RescoreReview';

// Legacy aliases — both now use the centralized IST formatter
const formatToIST = formatIST;
/** Session key set when a result is opened from inside a Track Invites popup:
 *  which popup (and job) to reopen when that result is closed — or when the
 *  page reloads on it. Cleared when this page unmounts. */
const TRACK_INVITES_REOPEN_KEY = 'reopenTrackInvites:job-details';
/* Scored Resumes' and the AI Talent Match page's wording for an archived resume's locked actions. */
const ARCHIVED_RESUME_MESSAGE = 'This resume is archived — unarchive it first to use this action';
const formatISTDateTime = formatIST;
type ScoredResumesMatchFilter = 'all' | 'Exact Match' | 'Partial Match' | 'No Match';

/* The detail-page content tabs (Overview / AI Talent Match Results / Scored
   Resumes / Assessments / AI Interview) are standard underline tabs: text +
   icon with a 2px bottom border that colours brand-blue on the active tab and
   is transparent otherwise. `-mb-px` overlaps the tab-row's own bottom hairline
   so the active underline sits ON that track. The disabled branch (plan-locked
   / no-results) is muted with no underline. Colours/typography come from the
   design system (brand-blue active, gray idle), matching the Job Openings UI.
   The look lives in the global tf-tab-line classes (app/globals.css). */
const detailTabClass = (active: boolean, disabled = false): string => {
  if (disabled) return 'tf-tab-line tf-tab-line-disabled';
  return active ? 'tf-tab-line tf-tab-line-active' : 'tf-tab-line';
};

/* The count chip inside a tab. Tinted brand-blue on the active tab, neutral
   grey when idle — legible against the plain (now non-pill) tab background. */
const detailTabBadge = (active: boolean): string =>
  active ? 'tf-tab-count tf-tab-count-active' : 'tf-tab-count';

/**
 * Quick Actions palette.
 *
 * One accent per group so the three sections read apart at a glance, drawn
 * only from the brand tokens in globals.css — no stray greens or purples. The
 * class strings are spelled out rather than composed (`bg-brand-${x}`) because
 * Tailwind only ships classes it can find literally in the source.
 */
const QUICK_ACTION_ACCENTS = {
  blue: {
    badge: 'bg-brand-blue',
    icon: 'text-brand-blue',
    tile: 'hover:border-brand-blue/40 hover:bg-brand-blue/5 hover:shadow-md hover:shadow-brand-blue/10',
    row: 'hover:bg-brand-blue/5',
    labelHover: 'group-hover:text-brand-blue',
  },
  cyan: {
    badge: 'bg-brand-cyan',
    icon: 'text-brand-cyan',
    tile: 'hover:border-brand-cyan/40 hover:bg-brand-cyan/5 hover:shadow-md hover:shadow-brand-cyan/10',
    row: 'hover:bg-brand-cyan/5',
    labelHover: 'group-hover:text-brand-cyan',
  },
  orange: {
    badge: 'bg-brand-orange',
    icon: 'text-brand-orange',
    tile: 'hover:border-brand-orange/40 hover:bg-brand-orange/5 hover:shadow-md hover:shadow-brand-orange/10',
    row: 'hover:bg-brand-orange/5',
    labelHover: 'group-hover:text-brand-orange',
  },
} as const;

type QuickActionAccent = keyof typeof QUICK_ACTION_ACCENTS;

/** Shared timing for the accordion — heading margin, chevron and panel all move
 *  together, so they have to share one curve and duration. */
const QUICK_ACTION_EASE = 'duration-300 ease-in-out';

/** Hover timing. Quicker than the accordion so pointer feedback stays snappy,
 *  but the same curve so the card reads as one piece of motion. Every action —
 *  View JD History, AI Talent Match, Score Resumes and the Create / Invite /
 *  Track / Result tiles — moves on this. */
const QUICK_ACTION_HOVER_EASE = 'duration-200 ease-in-out motion-reduce:transition-none';

/**
 * Group heading: a filled accent disc carrying the group's icon, then the title.
 *
 * Pass `onToggle` to turn the whole heading into the accordion trigger for the
 * section below it — the chevron flips and the bottom margin drops away while
 * collapsed so the three groups stack tightly.
 */
function QuickActionHeader({ icon, title, accent, open, onToggle, controls, titleAction }: {
  icon: React.ReactNode;
  title: string;
  accent: QuickActionAccent;
  open?: boolean;
  onToggle?: () => void;
  /** id of the panel this heading opens, for aria-controls. */
  controls?: string;
  /** A control right after the title (e.g. a history icon). Kept outside the
   *  toggle button — a button can't nest another. */
  titleAction?: React.ReactNode;
}) {
  const disc = (
    <span className={`w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 ${QUICK_ACTION_ACCENTS[accent].badge}`}>
      {icon}
    </span>
  );

  if (!onToggle) {
    return (
      <div className="flex items-center gap-2.5 mb-3">
        {disc}
        <h3 className="tf-section-title">{title}</h3>
      </div>
    );
  }

  const chevron = (
    // Rotation follows the panel's timing; the nudge down on hover is the
    // faster hover curve, so both read as intended.
    <ChevronDown
      className={`w-4 h-4 ml-auto shrink-0 text-gray-500 dark:text-slate-500 transition-transform ${QUICK_ACTION_EASE} motion-reduce:transition-none group-hover:translate-y-0.5 ${open ? 'rotate-180' : ''}`}
    />
  );
  const toggleClass = `group flex items-center gap-2.5 text-left rounded-lg cursor-pointer transition-opacity ${QUICK_ACTION_HOVER_EASE} hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40`;

  return (
    // The margin is transitioned along with the panel below, so the heading
    // slides down to meet the group divider instead of snapping into place.
    <h3 className={`transition-[margin] ${QUICK_ACTION_EASE} motion-reduce:transition-none ${open ? 'mb-3' : 'mb-0'}`}>
      {titleAction ? (
        /* With a title action the row is split — a button can't nest another:
           disc + title toggle, the action right after the title, then the
           chevron as a second toggle filling the rest of the row. */
        <div className="flex items-center gap-2">
          <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls}
            title={open ? `Collapse ${title}` : `Expand ${title}`} className={toggleClass}>
            {disc}
            <span className="tf-section-title">{title}</span>
          </button>
          {titleAction}
          <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`} className={`${toggleClass} flex-1 justify-end self-stretch`}>
            {chevron}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={controls}
          title={open ? `Collapse ${title}` : `Expand ${title}`}
          className={`${toggleClass} w-full`}
        >
          {disc}
          <span className="tf-section-title">{title}</span>
          {chevron}
        </button>
      )}
    </h3>
  );
}

/**
 * Expand/collapse animation for a Quick Actions group.
 *
 * Animates `max-height` off the measured content height rather than using the
 * `grid-rows-[0fr→1fr]` trick, because the rows and tiles inside carry hover
 * tooltips that hang below them: any height animation has to clip, and that
 * clipping must be lifted again once the panel settles or the tooltips get cut
 * off. So overflow is hidden only while a transition is in flight or the panel
 * is shut, and the height is released back to `none` when it finishes — which
 * also keeps the panel correct if its content grows later (a permission or
 * feature flag resolving, say).
 */
function QuickActionPanel({ id, open, className = '', children }: {
  id: string;
  open: boolean;
  /** Classes for the inner content box (grid/list layout of the group). */
  className?: string;
  children: React.ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<string>(open ? 'none' : '0px');
  const [animating, setAnimating] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    // Skip the first pass so an already-open group doesn't animate on load.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const el = contentRef.current;
    if (!el) return;

    const contentHeight = `${el.scrollHeight}px`;
    setAnimating(true);

    if (open) {
      // Currently 0px — go to the measured height, then release it on arrival.
      setMaxHeight(contentHeight);
      // Backstop for the release: with `prefers-reduced-motion` the transition
      // is off, so no transitionend ever arrives and the panel would stay
      // pinned to the height it had when it opened.
      const settle = setTimeout(() => {
        setAnimating(false);
        setMaxHeight('none');
      }, 400);
      return () => clearTimeout(settle);
    } else {
      // Pin the height it is actually at ('none' can't be transitioned from),
      // then collapse on the next frame so the browser has a start value.
      setMaxHeight(contentHeight);
      const frame = requestAnimationFrame(() => setMaxHeight('0px'));
      return () => cancelAnimationFrame(frame);
    }
  }, [open]);

  return (
    <div
      id={id}
      style={{ maxHeight }}
      onTransitionEnd={(e) => {
        if (e.propertyName !== 'max-height' || e.target !== e.currentTarget) return;
        setAnimating(false);
        if (open) setMaxHeight('none');
      }}
      className={`transition-[max-height,opacity] ${QUICK_ACTION_EASE} motion-reduce:transition-none ${
        open ? 'opacity-100' : 'opacity-0'
      } ${open && !animating ? '' : 'overflow-hidden'}`}
      // Keeps collapsed actions out of the tab order and off screen readers.
      inert={!open || undefined}
    >
      <div ref={contentRef} className={className}>
        {children}
      </div>
    </div>
  );
}

/**
 * The hover tooltip that explains why an action is unavailable.
 *
 * Wraps instead of running off-screen: `whitespace-nowrap` forced every reason
 * onto one line, so longer ones (e.g. "Publish the draft before inviting
 * candidates.") shot past the sidebar and overlapped whatever sat to the right.
 * `w-max` keeps short reasons compact while the viewport-aware max-width caps
 * long ones on small screens.
 */
function QuickActionTooltip({ text, align = 'left' }: { text: string; align?: 'left' | 'center' }) {
  return (
    <div className={`absolute top-full mt-1.5 z-40 w-max max-w-[min(14rem,calc(100vw-2rem))] px-2.5 py-1.5 bg-gray-900 dark:bg-slate-700 text-white text-2xs font-medium leading-snug rounded-md shadow-lg ring-1 ring-black/10 opacity-0 group-hover:opacity-100 transition-opacity ${QUICK_ACTION_HOVER_EASE} pointer-events-none whitespace-normal break-words ${
      align === 'center' ? 'left-1/2 -translate-x-1/2 text-center' : 'left-0'
    }`}>
      {text}
    </div>
  );
}

interface QuickActionProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  disabledTooltip?: string;
  /** Shows a spinner in place of the icon and blocks re-clicks while the action
   *  resolves what it needs to open (e.g. fetching a config). */
  loading?: boolean;
  accent?: QuickActionAccent;
  /** The tenant's plan lacks this feature: disabled, with PLAN_LOCKED_MESSAGE
   *  as the tooltip (overrides `disabled`/`disabledTooltip`). */
  planLocked?: boolean;
}

/**
 * A full-width action, for the ungrouped list at the top of the card. Rows sit
 * inside one bordered box and are separated by hairlines, so the group reads as
 * a single list rather than three floating buttons.
 */
function QuickActionRow({
  icon,
  label,
  onClick,
  disabled: disabledProp = false,
  disabledTooltip: disabledTooltipProp,
  loading = false,
  accent = 'blue',
  planLocked = false,
}: QuickActionProps) {
  const disabled = planLocked || disabledProp;
  const disabledTooltip = planLocked ? PLAN_LOCKED_MESSAGE : disabledTooltipProp;
  return (
    <div className="relative group">
      <button
        onClick={onClick}
        disabled={disabled || loading}
        // Native `title` only while enabled. When disabled the styled tooltip is
        // the one and only tooltip — setting `title` too made the browser draw a
        // second, plain one on top of it.
        title={disabled ? undefined : label}
        className={`w-full px-3 py-2.5 flex items-center gap-2.5 text-left text-sm font-medium transition-colors ${QUICK_ACTION_HOVER_EASE} ${
          disabled
            ? 'text-gray-400 dark:text-slate-500 cursor-not-allowed'
            : `text-gray-800 dark:text-slate-200 cursor-pointer ${QUICK_ACTION_ACCENTS[accent].row}`
        }`}
      >
        {/* The icon nudges along with the chevron so the whole row leans into
            the hover rather than only its right edge. */}
        <span
          className={`shrink-0 transition-transform ${QUICK_ACTION_HOVER_EASE} ${
            disabled ? 'text-gray-300 dark:text-slate-600' : `${QUICK_ACTION_ACCENTS[accent].icon} group-hover:translate-x-0.5`
          }`}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
        </span>
        <span className={`flex-1 min-w-0 truncate transition-transform ${QUICK_ACTION_HOVER_EASE} ${disabled ? '' : 'group-hover:translate-x-0.5'}`}>{label}</span>
        {disabled
          ? <Lock className="w-3 h-3 shrink-0" />
          : <ChevronRight className={`w-4 h-4 shrink-0 text-gray-500 dark:text-slate-500 transition-transform ${QUICK_ACTION_HOVER_EASE} group-hover:translate-x-0.5`} />}
      </button>

      {disabled && disabledTooltip && <QuickActionTooltip text={disabledTooltip} />}
    </div>
  );
}

/**
 * A compact square action, for the four-up grids under Assessment and AI
 * Interview. Icon over label so four fit across the sidebar column without the
 * labels truncating.
 */
function QuickActionTile({
  icon,
  label,
  onClick,
  disabled: disabledProp = false,
  disabledTooltip: disabledTooltipProp,
  loading = false,
  accent = 'blue',
  planLocked = false,
}: QuickActionProps) {
  const disabled = planLocked || disabledProp;
  const disabledTooltip = planLocked ? PLAN_LOCKED_MESSAGE : disabledTooltipProp;
  const colors = QUICK_ACTION_ACCENTS[accent];
  return (
    <div className="relative group h-full">
      <button
        onClick={onClick}
        disabled={disabled || loading}
        title={disabled ? undefined : label}
        // Colour, shadow and the lift all animate together, so the tile rises
        // and settles on one curve instead of the border snapping ahead of it.
        // h-full: a tile whose label wraps (Create / Send …) keeps its row even.
        className={`w-full h-full px-1 py-2.5 rounded-lg border flex flex-col items-center justify-center gap-1.5 transition-[color,background-color,border-color,box-shadow,transform] ${QUICK_ACTION_HOVER_EASE} ${
          disabled
            ? 'border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 cursor-not-allowed'
            : `border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer hover:-translate-y-0.5 active:translate-y-0 ${colors.tile}`
        }`}
      >
        <span
          className={`shrink-0 transition-transform ${QUICK_ACTION_HOVER_EASE} ${
            disabled ? 'text-gray-300 dark:text-slate-600' : `${colors.icon} group-hover:scale-110`
          }`}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
        </span>
        <span className={`text-2xs font-medium leading-tight text-center transition-colors ${QUICK_ACTION_HOVER_EASE} ${
          disabled ? 'text-gray-400 dark:text-slate-500' : `text-gray-700 dark:text-slate-300 ${colors.labelHover}`
        }`}>
          {label}
        </span>
      </button>

      {disabled && disabledTooltip && <QuickActionTooltip text={disabledTooltip} align="center" />}
    </div>
  );
}

interface ExtendedJob extends Job {
  niceToHaveSkills?: string[];
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  compensationType?: string;
  creationStage?: string;
  hasScoredResumes?: boolean;
  hasAiMatchResults?: boolean;
  rawDescription?: string;
  mustHaveComments?: string[];
  niceToHaveComments?: string[];
  education?: string;
  // Scoring configuration, surfaced in the Extracted Data Summary below. These
  // decide which criteria Resume Scoring treats as Essential (the 60% block)
  // rather than Preferred, whether an over-qualified candidate is penalised, and
  // whether Job Hopping is scored at all.
  experienceMandatory?: boolean;
  educationMandatory?: boolean;
  industryMandatory?: boolean;
  locationMandatory?: boolean;
  allowOverqualified?: boolean | null;
  jobHoppingEnabled?: boolean | null;
  // JD13: Usage status for edit/republish logic
  usageStatus?: JDUsageStatus;
  // Full per-location detail (city/state/country/radius_km) - see
  // ExtractedDataSummary's `locations` prop, which renders every saved location
  // instead of the single joined `location` string.
  locations?: JDLocation[];
}

/**
 * Whether a draft AI interview has actually reached step 4 (Preview & Publish).
 *
 * The wizard runs Select JD → Configure → Clusters → Preview & Publish, and it
 * is the Clusters step that persists the clusters into `special_instructions`
 * on its way out. So clusters on the record mean the recruiter got past step 3;
 * no clusters mean they stopped in Configure or Clusters and there is nothing
 * publishable yet — the publish endpoint rejects exactly that case.
 *
 * Reads the full config (the compact list rows don't carry
 * `special_instructions`), so callers must pass a record fetched by id.
 */
function aiDraftReachedFinalStep(config: any): boolean {
  if (!config?.special_instructions) return false;
  try {
    const parsed = JSON.parse(config.special_instructions);
    const mth = Array.isArray(parsed?.mth_clusters) ? parsed.mth_clusters : [];
    const nth = Array.isArray(parsed?.nth_clusters) ? parsed.nth_clusters : [];
    return mth.length > 0 || nth.length > 0;
  } catch {
    // Older drafts stored plain-text instructions — no clusters recorded, so
    // the flow was never finished.
    return false;
  }
}

/**
 * Whether a draft assessment is finished enough to publish — the assessment
 * flow's equivalent of `aiDraftReachedFinalStep`.
 *
 * That flow runs Select JD → Configure → Preview, and Publish lives on
 * Configure, gated there by exactly these rules: the timed split (Technical +
 * Coding) must total 100%, every enabled section must carry topics, and an
 * enabled HR section must have questions picked from the bank. A draft can be
 * saved before all of that holds — auto-save on leaving Configure writes one —
 * so the prompt has to re-check rather than assume.
 */
function assessmentDraftReadyToPublish(assessment: any): boolean {
  if (!assessment) return false;

  const hasTopics = (topics: unknown) => Array.isArray(topics) && topics.length > 0;

  if (assessment.technical_enabled && !hasTopics(assessment.technical_topics)) return false;
  if (assessment.coding_enabled && !hasTopics(assessment.coding_topics)) return false;
  // HR draws on the Question Bank and isn't timed, so it needs picked questions
  // but takes no part in the split below.
  if (assessment.hr_enabled && !hasTopics(assessment.hr_topics)) return false;

  const timedSplit =
    (assessment.technical_enabled ? Number(assessment.technical_percentage) || 0 : 0) +
    (assessment.coding_enabled ? Number(assessment.coding_percentage) || 0 : 0);

  return timedSplit === 100;
}

interface JobDetailViewProps {
  job: ExtendedJob;
  onBack: () => void;
  initialTab?: 'overview' | 'scored-resumes' | 'assessment-results' | 'ai-talent-match' | 'ai-interview-results';
  initialAction?: 'ai-talent-match' | 'score-resumes' | 'invite-assessment' | 'assessment-status' | 'create-ai-interview' | 'invite-ai-interview' | 'ai-interview-status';
  onEdit?: (job: Job) => void;
  /**
   * Render Edit as disabled rather than clickable, with `editDisabledReason` as
   * its hover tooltip. Set by the host that knows the JD may not be edited at
   * all — currently only the Job Details page, and only for a JD that is an
   * earlier version of its lineage. Left unset everywhere else, which keeps the
   * default behaviour: Edit stays clickable and the host explains any refusal
   * after the click.
   */
  editDisabled?: boolean;
  /** Why Edit is disabled — shown on hover. Required for it to read as anything. */
  editDisabledReason?: string;
  /**
   * RBAC: the viewer lacks the permission for Edit / Disable+Re-enable /
   * Archive. The control stays VISIBLE, greyed out with a hover tooltip and a
   * no-op click — permission-gated controls are never hidden.
   */
  editLocked?: boolean;
  disableLocked?: boolean;
  archiveLocked?: boolean;
  resumes?: any[]; // All resumes for selection
  onScoreResumes?: (resumeIds: string[], jobId: string, source: 'my-resumes' | 'internal-db') => void;
  onNavigateToAITalentMatch?: (jobId: string) => void; // Navigate to AI Talent Match page
  onDisable?: (job: Job) => void; // Disable job
  onEnable?: (job: Job) => void; // JD15: Enable job (re-enable disabled JD)
  onArchive?: (job: Job) => void; // Archive job
  onUnarchive?: (job: Job) => void; // Unarchive job
  onDelete?: (job: Job) => void; // Delete job
  onViewAssessmentResult?: (assessmentResult: any, jobTitle: string) => void; // Navigate to assessment result detail
  onRepublish?: (job: Job) => void; // JD13: Republish job after editing
  isTenantAdmin?: boolean; // JD15: Whether user is Owner (for disable/enable buttons)
  user?: User; // ✅ PERMISSIONS: User object for permission checking
  tenant?: Tenant; // ✅ PERMISSIONS: Tenant object for feature flag checking
  breadcrumbItems?: BreadcrumbCrumb[];
  prevId?: string | null;
  nextId?: string | null;
  currentIndex?: number;
  totalCount?: number;
}

/**
 * The id a scored-resume row is addressed by. The API has shipped both spellings
 * over time, so every lookup goes through this rather than picking one and
 * silently missing the rows that use the other.
 */
const scoredResumeId = (row: any): string | null => row?.resumeId || row?.resume_id || null;

/* The header's icon-only actions share one shape, so the three read as a set
   rather than as three buttons that happen to sit together. `w-9 h-9` gives a
   36px hit target on the same visual line as the 40px pills beside them; only
   the hover accent differs per action. */
const JOB_ICON_ACTION_BASE =
  'w-9 h-9 flex items-center justify-center rounded-lg border transition-all flex-shrink-0 bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-700';

/* Each action's colour is STATIC — carried by the idle icon, not revealed on
   hover. With the captions gone the colour is half of what identifies the
   button, so hiding it until the pointer arrives left three identical grey
   squares to choose between.
   Hover now only deepens the same hue, which is what a hover should do:
   confirm the target, not introduce it.

   The three hues are the job list ⋮ menu's own for these actions — blue for
   edit, its Disable row's orange-700 `Ban`, and the shared
   `--menu-icon-archive` token — rather than a palette invented here. */
const JOB_ICON_ACTION_EDIT =
  'text-brand-blue hover:bg-brand-blue/10 hover:border-brand-blue/40';
const JOB_ICON_ACTION_DISABLE =
  'text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 hover:border-orange-200 dark:hover:border-orange-500/30';
/* Re-enable / Unarchive: green, as the job list ⋮ menu's Re-enable JD and
   Unarchive Job rows (text-success). */
const JOB_RESTORE_ACTION =
  '!text-success !border-success-line hover:!bg-success-subtle';
const JOB_ICON_ACTION_ARCHIVE =
  'text-menu-icon-archive hover:bg-brand-orange/10 hover:border-brand-orange/40';

/**
 * A scored-resume row, filled out for `CandidateScoringDetailPage`.
 *
 * Extracted because three places open that view — clicking a row, the
 * Previous/Next pager inside it, and the URL restore below — and two of them
 * were carrying their own copy of this fallback list. A candidate restored from
 * the URL has to arrive in exactly the shape a clicked one does, or the page
 * renders with holes where a click would have filled them.
 */
const toCandidateDetail = (row: any) => ({
  ...row,
  candidateName: row.candidateName || 'Unknown',
  email: row.email || '',
  phone: row.phone || '',
  matchStatus: row.matchStatus || 'No Match',
  scorePercentage: row.scorePercentage || 0,
  scoredDate: row.scoredDate || new Date().toISOString(),
  scoredBy: row.scoredBy || 'System',
  matchedSkills: row.matchedSkills || row.technicalSkills || row.skills || [],
  missingSkills: row.missingSkills || [],
});

export default function JobDetailView({ job, onBack, onEdit, editDisabled = false, editDisabledReason, editLocked = false, disableLocked = false, archiveLocked = false, resumes = [], onScoreResumes, onNavigateToAITalentMatch, onDisable, onEnable, onArchive, onUnarchive, onDelete, onViewAssessmentResult, onRepublish, isTenantAdmin = false, user, tenant, breadcrumbItems, initialTab, initialAction, prevId, nextId, currentIndex, totalCount }: JobDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { available: aiTalentMatchAvailable } = usePlanFeature('ai_talent_match');
  const { hasPlanFeature } = usePlanFeatures();
  // Plan-gated controls stay VISIBLE but disabled (hover: PLAN_LOCKED_MESSAGE)
  // instead of being hidden — see usePlanLock. False while plan features load.
  const { isPlanLocked } = usePlanLock();
  const aiMatchPlanLocked = isPlanLocked('ai_talent_match');
  const scoringPlanLocked = isPlanLocked('resume_scoring');
  const assessmentPlanLocked = isPlanLocked('assessment');
  const aiInterviewPlanLocked = isPlanLocked('ai_interview');
  const { startScoringJob, updateItemStatus } = useScoringProgress();

  const prettifyCode = (value?: string): string =>
    (value || '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const employmentTypeLabel = (value?: string): string => {
    switch (value) {
      case 'full_time': return 'Full Time';
      case 'part_time': return 'Part Time';
      case 'contract': return 'Contract';
      case 'internship': return 'Internship';
      case 'temporary': return 'Temporary / Seasonal';
      default: return value ? prettifyCode(value) : 'Not specified';
    }
  };
  const workModeLabel = (value?: string): string => {
    switch (value) {
      case 'onsite': return 'Onsite';
      case 'remote': return 'Remote';
      case 'hybrid': return 'Hybrid';
      case 'field_based': return 'Field-based / Travel';
      default: return value ? prettifyCode(value) : 'Not specified';
    }
  };

  const mustHaveSkills = job.skills || [];
  const niceToHaveSkills = job.niceToHaveSkills || [];
  const mustHaveComments = job.mustHaveComments || [];
  const niceToHaveComments = job.niceToHaveComments || [];

  /**
   * The Required/Preferred line under a criterion tile in the Extracted Data
   * Summary. Mirrors the wording the recruiter saw on the Step 3 review, so the
   * published JD reads back the same way it was configured.
   *
   * "Required" means Resume Scoring treats the criterion as Essential: it shares
   * the 60% block, and a rating below 6 on it fails the whole Essential section.
   * "Preferred" criteria share the 40% block and never fail a candidate on their own.
   */
  const requirementLabel = requirementBadge;
  /* The tab card (tabs + its toolbar row) pins directly under the sticky
     breadcrumb, so its `top` is the breadcrumb's real height — re-measured on
     resize, because the bar grows when its RecordPager row wraps (tablet /
     phone). A callback ref held in state, not useRef + a mount-only effect:
     the first renders are loading / early-return views with no breadcrumb, so
     a mount-only measure found null and the tabs tucked under a wrapped crumb.
     Same fix as CandidateScoringDetailPage. */
  const [breadcrumbBarEl, breadcrumbBarRef] = useState<HTMLElement | null>(null);
  const [tabBarTop, setTabBarTop] = useState(52);
  /* The pinned tab card itself — the Overview right column measures it so it
     pins BELOW the tabs rather than sliding under them. */
  const [tabCardEl, setTabCardEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const bar = breadcrumbBarEl;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const measure = () => setTabBarTop(bar.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [breadcrumbBarEl]);

  const jobBreadcrumbItems = breadcrumbItems ?? [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Jobs', href: '/recruitment/job-openings' },
    { label: job.title || 'Job Details' },
  ];
  const hasAnyExtractedData =
    mustHaveSkills.length > 0 || niceToHaveSkills.length > 0 ||
    mustHaveComments.length > 0 || niceToHaveComments.length > 0 ||
    !!job.experience || !!job.industry_type ||
    !!job.employmentType || !!job.workMode;

  const handleEdit = () => {
    if (onEdit) {
      onEdit(job);
    }
  };
  const [showAddApplicantsMenu, setShowAddApplicantsMenu] = useState(false);
  // Quick Actions accordion. The three groups collapse independently (not
  // one-at-a-time) so a recruiter can keep, say, Assessment and AI Interview
  // both in view; all start open so nothing that used to be visible is hidden.
  const [openActionGroups, setOpenActionGroups] = useState({
    actions: true,
    assessment: true,
    aiInterview: true,
  });
  const toggleActionGroup = (group: keyof typeof openActionGroups) =>
    setOpenActionGroups(prev => ({ ...prev, [group]: !prev[group] }));
  const [showApplicantsView, setShowApplicantsView] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // True while the Create action resolves whether this JD already has an
  // assessment, so the button shows a spinner instead of feeling unresponsive.
  const [resolvingAssessmentTarget, setResolvingAssessmentTarget] = useState(false);
  const dialog = useGlobalDialog();
  /* An unpublished assessment version found by Create - the Assessments page's
     "Draft already exists" popup, asking for it to be published first. */
  const [draftAssessmentConflict, setDraftAssessmentConflict] = useState<{
    draft: ExistingDraftAssessment & { jd_id?: string };
    jobVersion: number;
  } | null>(null);
  // Set when Create finds only an unpublished draft — drives the in-place
  // publish prompt below instead of navigating to a half-finished details page.
  const [draftAssessment, setDraftAssessment] = useState<any>(null);
  const [publishingDraft, setPublishingDraft] = useState(false);
  // Whether this JD has any assessment at all, draft included. Distinguishes
  // "none created" from "created but not published" so the gates below can name
  // the actual blocker. False while still loading.
  const [hasAnyAssessment, setHasAnyAssessment] = useState(false);
  /* Has the lookup behind `hasPublishedAssessment` actually come back yet?
     That flag is `false` both when nothing is published and when nothing has
     been asked, and the Create gate has to tell those apart — otherwise a job
     with a published assessment shows an enabled Create for the first moment
     of every page load. Set once the fetch settles, success or failure. */
  const [assessmentExistenceChecked, setAssessmentExistenceChecked] = useState(false);
  // Whether one of them is actually PUBLISHED. This is what Send Invite needs —
  // a draft has nothing to invite candidates to, and clicking through would only
  // bounce them back with "publish it first". False while still loading.
  const [hasPublishedAssessment, setHasPublishedAssessment] = useState(false);
  /* How many assessment versions THIS JOB VERSION holds (this JD row only,
     archived included) - what Create's MAX_ASSESSMENT_VERSIONS cap reads, from
     the same count the click re-runs. Null until it lands for the version on
     screen; `assessmentCountJdId` says which version a count belongs to, so a
     late reply for the version just left can never set this one's state. */
  const [assessmentVersionCount, setAssessmentVersionCount] = useState<number | null>(null);
  const assessmentCountJdId = useRef<string | null>(null);
  const [resolvingAIInterviewTarget, setResolvingAIInterviewTarget] = useState(false);
  const [draftAIInterview, setDraftAIInterview] = useState<any>(null);
  const [publishingAIDraft, setPublishingAIDraft] = useState(false);
  // Whether this JD has any AI interview at all (live or draft). False while
  // still loading.
  const [hasAnyAIInterview, setHasAnyAIInterview] = useState(false);
  /** The AI-interview twin of `assessmentExistenceChecked`. */
  const [aiInterviewExistenceChecked, setAiInterviewExistenceChecked] = useState(false);
  /* How many AI interview versions this job version holds (archived
     included), read by Create — the twin of `assessmentVersionCount`. Null
     until Create has looked; the click re-reads it every time regardless. */
  const [aiInterviewVersionCount, setAiInterviewVersionCount] = useState<number | null>(null);
  const [showSelectSourceModal, setShowSelectSourceModal] = useState(false);
  const [showJDHistory, setShowJDHistory] = useState(false);
  const [showVersionMenu, setShowVersionMenu] = useState(false);
  const [versionMenuLoading, setVersionMenuLoading] = useState(false);
  const [versionMenuLoaded, setVersionMenuLoaded] = useState(false);
  const [versionMenuError, setVersionMenuError] = useState<string | null>(null);
  const [lineageVersions, setLineageVersions] = useState<JDLineageVersion[]>([]);
  const versionMenuRef = useRef<HTMLDivElement>(null);
  /* The version pill wraps to wherever the facts row puts it, so a menu hung
     at its `left-0` ran off the right edge on phones (414px: 319→543).
     Measured on open: the menu is shifted left by just the overhang (≤ 0px),
     so it stays under the pill whenever it already fits. */
  const [versionMenuShift, setVersionMenuShift] = useState(0);
  const sortedLineageVersions = useMemo(
    () => [...lineageVersions].sort((a, b) => (b.version_number ?? 1) - (a.version_number ?? 1)),
    [lineageVersions]
  );

  const [scoredResumes, setScoredResumes] = useState<any[]>([]);
  const [loadingScoredResumes, setLoadingScoredResumes] = useState(false);
  /* `loadingScoredResumes` starts false and only goes true once the fetch is
     under way, so it cannot tell "not started" from "finished". The URL restore
     below needs that difference — an empty `scoredResumes` means "still coming"
     before the first fetch settles and "there are none" after it. */
  const [scoredResumesLoaded, setScoredResumesLoaded] = useState(false);
  /* Why a results tab's read failed; the tab shows it instead of "No … yet". */
  const [tabLoadErrors, setTabLoadErrors] = useState<Partial<Record<'scored' | 'assessment' | 'match', unknown>>>({});
  const [scoredResumesStats, setScoredResumesStats] = useState({
    total: 0,
    exactMatch: 0,
    partialMatch: 0,
    noMatch: 0
  });

  const [viewingResume, setViewingResume] = useState<Resume | null>(null);

  const [viewingScoredResume, setViewingScoredResume] = useState<any | null>(null);
  const [loadingScoredDetail, setLoadingScoredDetail] = useState(false);

  const [showAIMatchPanel, setShowAIMatchPanel] = useState(false);
  // Asked before the panel mounts. A match run scans the whole resume database
  // and consumes units, and the panel starts the moment it renders — so there is
  // no way back out once it is up. Every entry point routes through here.
  const [showAIMatchConfirm, setShowAIMatchConfirm] = useState(false);

  const [assessmentResults, setAssessmentResults] = useState<any[]>([]);
  const [assessmentInviteCount, setAssessmentInviteCount] = useState(0);
  /* The Assessments Results tab's BADGE: the table's own record count while
     the tab is open (reported by AssessmentResults — every page, its current
     filters), else the rows that table lists with no filter: this job's
     result rows it shows as Completed or Terminated (see
     `isListedAssessmentResult`). Null until the first fetch settles, so the
     badge shows a placeholder instead of a provisional 0. */
  const [assessmentResultTotal, setAssessmentResultTotal] = useState<number | null>(null);
  const [assessmentTableTotal, setAssessmentTableTotal] = useState<number | null>(null);
  const [loadingAssessmentResults, setLoadingAssessmentResults] = useState(false);
  /* Bumped by every fetchAssessmentResults run, so an older run (e.g. the
     mount load) cannot overwrite the counts of a newer one (after a send). */
  const assessmentResultsSeqRef = useRef(0);
  const [viewingAssessmentResult, setViewingAssessmentResult] = useState<any | null>(null);
  /* The Assessment objects themselves (not the per-candidate results above) —
     kept for Recent Activity's "Assessment Created (Vn)" entry, which needs
     each assessment's own created_by_name/created_at/version rather than a
     candidate's result. */
  const [jdAssessments, setJdAssessments] = useState<any[]>([]);

  const [aiMatchSessions, setAiMatchSessions] = useState<AIMatchSessionResponse[]>([]);
  const [aiMatchCandidates, setAiMatchCandidates] = useState<MatchedCandidate[]>([]);
  // AI Talent Match tab's Score Selected / Score All: reviewed in the shared
  // Candidates Selected dialog (this job fixed) before the batch starts.
  const [aiMatchScoreReview, setAiMatchScoreReview] = useState<MatchedCandidate[] | null>(null);
  /* Back from Usage & Quotas (a Resume Scoring popup's Add-ons): reopen the
     popup it came from — the AI Talent Match review, or Score Resumes (Select
     Source) on its review — as far as it had got. Only for this job. */
  const [scoreReviewRestore, setScoreReviewRestore] = useState<ScoringUnitsRestore | undefined>(undefined);
  useScoringUnitsReturn('job-details-match', (h) => {
    const saved = h.payload as { jobId?: string; candidates?: MatchedCandidate[] } | undefined;
    if (saved?.jobId !== job.id || !saved.candidates?.length) return;
    setScoreReviewRestore(h.restore);
    setAiMatchScoreReview(saved.candidates);
  });
  const [selectSourceReturn, setSelectSourceReturn] = useState<ScoringUnitsHandoff | undefined>(undefined);
  useScoringUnitsReturn('select-source', (h) => {
    if ((h.payload as SelectSourceUnitsPayload | undefined)?.host.jobId !== job.id) return;
    setSelectSourceReturn(h);
    setShowSelectSourceModal(true);
  });
  const aiMatchScoringStartingRef = useRef(false);
  const rescoreReview = useRescoreReview();
  /* Starts true, not false: the mount effect below always fetches this (when
     the plan has the feature) before the first paint settles, so a `false`
     default let the tab badge and empty state read "0 / No AI Talent Match
     Results" for one frame before flipping to the real count — exactly the
     flash the count is supposed to never show. */
  const [loadingAiMatch, setLoadingAiMatch] = useState(true);
  /* DISTINCT candidates matched to this JD, counted server-side. Held apart from
     `aiMatchCandidates.length` because the list is fetched with a limit: if a JD ever
     exceeds it, the badge must still say how many there are. Null until the fetch
     answers — see `aiMatchBadgeCount` below. */
  const [aiMatchTotal, setAiMatchTotal] = useState<number | null>(null);

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    if (user.role === 'tenant_admin') return true; // Admin has all permissions
    if (!user.permissions) return false;
    return user.permissions[permission as keyof typeof user.permissions] === true;
  };

  const isFeatureEnabled = (feature: string): boolean => {
    if (!tenant?.features) return true; // If no feature flags, assume enabled
    return tenant.features[feature as keyof typeof tenant.features] === true;
  };

  // jd:invite / jd:add_applicants have no typed field on the Permission interface,
  // so they're read via the raw permission code instead of hasPermission() above.
  const { hasPermissionCode } = useAuth();
  const isAdminUser = isTenantAdmin || user?.role === 'tenant_admin';

  const permissions = {
    canCreateAssessments: hasPermission('canCreateAssessments'),
    canUpdateAssessments: hasPermission('canUpdateAssessments'),
    // Run AI Talent Match from a JD needs the main (AI Talent Match → Run) AND
    // this JD entry point (jd:ai_match). Gates every AI-match trigger on this page.
    canRunAiMatch: hasPermission('canRunAiMatch') && (isAdminUser || hasPermissionCode('jd:ai_match')),
    canReadJD: hasPermission('canReadJD'),
    canViewAssessments: hasPermission('canViewAssessments'),
    canUploadResumes: hasPermission('canUploadResumes'),
    // Scoring from a JD needs Resume Scoring → Score Resume AND the JD's own
    // "Score Resume" (jd:add_applicants). Gates every scoring entry point on this
    // page: quick action, ?action=score-resumes deep link, Scored Resumes toolbar.
    canRunScoring: hasPermission('canRunScoring') && (isAdminUser || hasPermissionCode('jd:add_applicants')),
    canCreateAIInterviews: hasPermission('canCreateAIInterviews'),
    canShareAIInterviews: hasPermission('canInviteAIInterviews'),
    canViewAIInterviews: hasPermission('canViewAIInterviews') || hasPermission('canRunAiInterviews') || hasPermission('canInviteAIInterviews'),
  };

  // Job Description → "Invite to Assessment" / "Invite to AI Interview" are
  // separate permissions; each target also needs its module's own Invite
  // (the server checks assessments:invite / ai_interview:invite on send).
  const canInviteJdAssessment =
    isTenantAdmin || (hasPermissionCode('jd:invite_assessment') && hasPermissionCode('assessments:invite'));
  const canInviteJdAIInterview =
    isTenantAdmin || (hasPermissionCode('jd:invite_ai_interview') && hasPermissionCode('ai_interview:invite'));

  const features = {
    assessment: isFeatureEnabled('assessment'),
    ai_talent_match: isFeatureEnabled('ai_talent_match'),
    ai_interview: isFeatureEnabled('ai_interview'),
    resume_upload: isFeatureEnabled('resume_upload'),
  };

  const [showTrackInvitesModal, setShowTrackInvitesModal] = useState(false);
  /* True when a Track Invites popup was reopened on the way back from a result
     opened inside it: it then restores its saved view. */
  const [trackerRestoreView, setTrackerRestoreView] = useState(false);
  // AI Interview invite tracking — opens in place on this page, against the
  // job's live config.
  const [trackAIInterviewConfig, setTrackAIInterviewConfig] = useState<AIInterviewResponse | null>(null);
  const [resolvingTrackInvitesConfig, setResolvingTrackInvitesConfig] = useState(false);

  /* Every Assessment / AI Interview invite on this page opens the ONE
     Create / Send popup (VersionInviteDialog): null = closed; else which
     type, the candidates ticked in the table, and — for Invite More — the
     version it is fixed to and a hook to reload the tracker under it. */
  const [inviteDialog, setInviteDialog] = useState<{
    kind: InviteKind;
    candidates: InviteCandidate[];
    preselect?: boolean;
    bulk?: boolean;
    versionId?: string;
    /** Opened from the AI Talent Match tab: its ticked candidates are ticked
     *  in the popup's AI Talent Match tab, which opens first. */
    openOn?: 'talent-match';
    onSent?: (kind: InviteKind, sent: number) => void;
  } | null>(null);
  /** Bumped by a send from a tracker's Invite More, so the tracker left open
   *  under the popup lists the new invitations at once. */
  const [trackerRefreshSignal, setTrackerRefreshSignal] = useState(0);
  /** Bumped by a successful send from a popup opened off the AI Talent Match
   *  tab's Actions menu, so that tab drops its (now acted-on) row selection. */
  const [aiMatchSelectionResetSignal, setAiMatchSelectionResetSignal] = useState(0);
  /** Opens the popup with a tab's ticked candidates, each tagged with that tab
   *  as its source (the popup's group headings). */
  const openInviteDialog = (kind: InviteKind, candidates: InviteCandidate[], source: InviteCandidateSource, onSent?: () => void) =>
    setInviteDialog({
      kind,
      candidates: candidates.map((c) => ({ ...c, source })),
      openOn: source === 'talent-match' ? 'talent-match' : undefined,
      // e.g. the Scored Resumes table's own clear, when opened from its selection.
      onSent: onSent ? () => onSent() : undefined,
    });
  // AI Interview Version History dialog (history icon on the AI Interview heading).
  const [showAIVersionHistory, setShowAIVersionHistory] = useState(false);
  // Assessment Version History dialog (history icon on the Assessment heading).
  const [showAssessmentVersionHistory, setShowAssessmentVersionHistory] = useState(false);
  // AI Interview Results tab. The config is fetched lazily on first open rather
  // than on mount — resolving it pages through the tenant's configs, which
  // isn't worth doing on every Job Details load for a tab most visits skip.
  const [aiInterviewConfig, setAiInterviewConfig] = useState<AIInterviewResponse | null>(null);
  // Every interview version of this job: results of earlier versions stay listed.
  const [aiInterviewJobScope, setAiInterviewJobScope] = useState<JobScopeEntry[] | null>(null);
  const [aiInterviewCount, setAiInterviewCount] = useState(0);
  /* The AI Interview Result tab's BADGE, the assessment rule: the table's
     record count while the tab is open, else what the table lists with no
     filter — In Progress, Completed and Terminated sessions of the live
     interview (AIInterviewResults' RESULT_STATUSES), not every invitation.
     Null until the config load settles, so the badge shows a placeholder. */
  const [aiInterviewResultTotal, setAiInterviewResultTotal] = useState<number | null>(null);
  const [aiInterviewTableTotal, setAiInterviewTableTotal] = useState<number | null>(null);
  const [loadingAIInterviewConfig, setLoadingAIInterviewConfig] = useState(false);
  const [aiInterviewConfigError, setAiInterviewConfigError] = useState<string | null>(null);
  const aiInterviewConfigFetchedRef = useRef(false);
  /* Bumped by every loadAIInterviewConfig run, so an older run (e.g. the mount
     load) cannot overwrite the counts of a newer one (after a send/publish). */
  const aiInterviewConfigSeqRef = useRef(0);
  /* The interview config's own edit/publish version — for Recent Activity's
     "AI Interview Created (Vn)" entry. `AIInterviewResponse` itself carries no
     version number (only `jd_current_version`, which is the linked JD's
     version, not the interview's own), so this is its own small fetch,
     mirroring the JD-version-history one above. */
  const [aiInterviewVersionHistory, setAiInterviewVersionHistory] = useState<AIInterviewVersionHistoryItem[]>([]);

  /* `aiInterviewConfig` comes from findLiveConfigForJd, which only matches
     published/in-use configs — so its presence IS "there is something to invite
     candidates to". A draft leaves it null, which is what we want: the AI
     Interview Send Invite gate mirrors the assessment one exactly.

     Declared here, alongside the state it reads, because it gates more than the
     section's own button now: the Scored Resumes row menus and the Candidate
     View both take it (with `hasPublishedAssessment`) as their invite gate, and
     the Candidate View is rendered from an early return above the tabs. */
  const hasLiveAIInterview = !!aiInterviewConfig;

  /* Is there anything on this JD to invite a candidate TO?
     One answer per side, shared by every Invite on the page: the Assessment /
     AI Interview sections' own Send Invite buttons, each Scored Resumes row's
     Invite menu, and the Candidate View opened from that table. Whatever
     silences the section's button — nothing published yet, the tenant switch
     off, the JD disabled — silences the row menus with it, so the table can
     never offer an invite the section above refuses. */
  /* A disabled or archived JD is read-only: AI Talent Match, Score Resumes,
     Create / Send and every invite stay off for both, with the reason. */
  const jobInactive = job.status === 'Disabled' || job.status === 'Archived';
  const jobInactiveReason = job.status === 'Archived' ? 'JD is archived' : 'JD is disabled';
  const canInviteToAssessment =
    hasPublishedAssessment && features.assessment && !jobInactive;
  const canInviteToAIInterview =
    hasLiveAIInterview && features.ai_interview && !jobInactive;

  /* CREATE GATE, one answer per side, read by every Create on the page (the
     section toolbars, the tab empty states and the Quick Action tiles) so no
     two of them can disagree. Once a version is published, Create makes the
     NEXT version (a duplicate of the latest) until the version cap; the
     paragraphs below describe the original one-per-job rule's reasoning,
     which still holds for the draft prompt.

     PUBLISHED, NOT MERELY CREATED. A draft leaves Create live on purpose: on
     a draft the button does not mint a second record, it opens the "Draft …
     for this job" prompt and hands the recruiter back into the flow they left
     — and that prompt has no other entry point on this page, so gating it on
     the draft would strand the draft here. What must never happen is a SECOND
     record once one is live, and that is exactly what these two read.

     THE RECORD DECIDES, not the click. `hasPublishedAssessment` is set from
     the status the API returns on `assessmentService.list({ jd_id: job.id })`
     ('published' / 'active'), and `hasLiveAIInterview` from
     `findLiveConfigForJd`, which matches only published-and-beyond configs.
     Both run on mount against this JD version's own id, so the gate is
     re-derived from the backend on every mount: it survives a reload, it
     survives navigating away and back, and a draft that is published
     elsewhere disables Create here as soon as the next load lands. Nothing
     here remembers that a create happened in this session.

     Both handlers still re-query on the click — that is the backstop for the
     deep-link path (`?action=create-ai-interview`) and for the window between
     a stale tab rendering and the fetch landing — so this gate is the honest
     label on the button, not the only thing enforcing the rule. */
  /* Create makes the NEXT version once one is live — on both sides — so a
     published assessment / AI interview no longer shuts it; the version cap
     does. */
  const atAssessmentVersionCap =
    assessmentVersionCount !== null && assessmentVersionCount >= MAX_ASSESSMENT_VERSIONS;
  const atAIInterviewVersionCap =
    aiInterviewVersionCount !== null && aiInterviewVersionCount >= MAX_INTERVIEW_VERSIONS;
  const blockAssessmentCreate = !assessmentExistenceChecked || atAssessmentVersionCap;
  const blockAIInterviewCreate = !aiInterviewExistenceChecked || atAIInterviewVersionCap;
  /** Why Create is off, for the button titles and tile tooltips. Null when on. */
  const assessmentCreateBlockedReason = !features.assessment
    ? 'Assessments not enabled'
    : jobInactive
      ? jobInactiveReason
      : atAssessmentVersionCap
        ? `This job version has the maximum ${MAX_ASSESSMENT_VERSIONS} assessment versions — archived ones count too`
        : !assessmentExistenceChecked
          ? 'Checking this job’s assessment…'
          : null;
  const aiInterviewCreateBlockedReason = !features.ai_interview
    ? 'AI Interviews not enabled'
    : jobInactive
      ? jobInactiveReason
      : atAIInterviewVersionCap
        ? `This job version has the maximum ${MAX_INTERVIEW_VERSIONS} AI interview versions — archived ones count too`
        : !aiInterviewExistenceChecked
          ? 'Checking this job’s AI interview…'
          : null;

  const loadAIInterviewConfig = async () => {
    if (aiInterviewConfigFetchedRef.current) return;
    aiInterviewConfigFetchedRef.current = true;
    const seq = ++aiInterviewConfigSeqRef.current;
    const isStale = () => seq !== aiInterviewConfigSeqRef.current;
    setLoadingAIInterviewConfig(true);
    setAiInterviewConfigError(null);
    try {
      const liveConfig = await aiInterviewService.findLiveConfigForJd(job.id);
      if (isStale()) return;
      setAiInterviewConfig(liveConfig);
      if (liveConfig) {
        loadJobScope(liveConfig)
          .then((scope) => { if (!isStale() && scope.length > 1) setAiInterviewJobScope(scope); })
          .catch(() => { /* the live interview's own results still list */ });
      }

      // Does this JD have an interview at all? A live one obviously counts; if
      // there isn't one, look for a draft. Gates Send Invite, which has nothing
      // to invite to until an interview exists. The draft lookup is best-effort
      // — a failure there must not break the results tab.
      if (liveConfig) {
        setHasAnyAIInterview(true);
      } else {
        const draftResult = await aiInterviewService
          .listConfigs({ status: 'draft', page_size: 50, compact: true })
          .catch(() => null);
        if (isStale()) return;
        setHasAnyAIInterview(
          (draftResult?.items ?? []).some((c: AIInterviewResponse) => c.jd_id === job.id)
        );
      }

      // Invited-candidate count for the tab badge. page_size 1 because only
      // `total` is read here — the tab's table fetches its own rows. A failure
      // leaves the badge at 0 rather than breaking the tab itself.
      if (liveConfig) {
        const invitations = await aiInterviewService
          .getConfigInvitations(liveConfig.id, { page_size: 1, compact: true })
          .catch(() => null);
        if (isStale()) return;
        setAiInterviewCount(invitations?.total ?? 0);
        // The badge: what the results table lists unfiltered (see its state).
        setAiInterviewResultTotal(
          (invitations?.in_progress ?? 0) + (invitations?.completed ?? 0) + (invitations?.terminated ?? 0)
        );
      } else {
        setAiInterviewCount(0);
        setAiInterviewResultTotal(0);
      }
    } catch {
      if (isStale()) return;
      // Allow a retry — clear the guard so re-opening the tab tries again.
      aiInterviewConfigFetchedRef.current = false;
      setAiInterviewConfigError('Could not load AI interview results. Please try again.');
      // Settle the badge rather than leave its placeholder pulsing.
      setAiInterviewResultTotal((prev) => prev ?? 0);
    } finally {
      // A stale run leaves these to the run that replaced it.
      if (!isStale()) {
        setLoadingAIInterviewConfig(false);
        // Same release-on-failure rule as the assessment side above.
        setAiInterviewExistenceChecked(true);
      }
    }
  };

  // Candidate detail opened from the AI Interview Result tab. Held here so the
  // detail renders inline on this page instead of navigating to the standalone
  // /ai-interviews/{id}/results/details route.
  const [viewingAIInterviewCandidate, setViewingAIInterviewCandidate] = useState<AIInterviewResponse | null>(null);
  const [aiInterviewCandidateNavIds, setAiInterviewCandidateNavIds] = useState<string[]>([]);
  const [loadingAIInterviewCandidate, setLoadingAIInterviewCandidate] = useState(false);

  const handleAIInterviewCandidateClick = async (sessionId: string, navIds?: string[]) => {
    // navIds is only passed on the initial click (not by Prev/Next), so the
    // pager keeps stepping through the list the user opened from.
    if (navIds) setAiInterviewCandidateNavIds(navIds);
    setLoadingAIInterviewCandidate(true);
    try {
      setViewingAIInterviewCandidate(await aiInterviewService.get(sessionId));
    } catch (error: any) {
      showErrorToast(error, "Couldn't load candidate details", { retry: () => handleAIInterviewCandidateClick(sessionId) });
    } finally {
      setLoadingAIInterviewCandidate(false);
    }
  };

  // Load on mount so the tab badge shows a count before the tab is ever
  // opened, matching the Scored Resumes / Assessment Results tabs which also
  // fetch eagerly. Side benefit: opening the tab is then instant.
  useEffect(() => {
    // A count read for another job version must not cap this one's Create.
    setAiInterviewVersionCount(null);
    if (!job.id) return;
    if (!hasPlanFeature('ai_interview') || !features.ai_interview) return;
    // Also runs for share-only users: the Send Invite gate reads
    // hasAnyAIInterview, which this sets — without it a user who can invite but
    // not view results would find the button permanently disabled.
    //
    // And for CREATE-only users, for the mirror-image reason: the Create gate
    // reads the same value, so a user who can create but neither view nor
    // share would never learn that an interview already exists and would be
    // offered Create on a job that already has one.
    if (
      !permissions.canViewAIInterviews
      && !permissions.canShareAIInterviews
      && !permissions.canCreateAIInterviews
    ) return;
    // job.id changing means a different JD version — the fetched-once guard
    // belongs to the previous id, so clear it or this version would keep
    // showing the other version's interview config and invite count.
    aiInterviewConfigFetchedRef.current = false;
    loadAIInterviewConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id, hasPlanFeature]);

  const handleShowAIInterviewResults = () => {
    setActiveTab('ai-interview-results');
    setAiInterviewResultsScrollRequest((request) => request + 1);
    loadAIInterviewConfig();
  };

  // Mirrors handleCreateAssessment, against this job version's AI interview
  // versions (`loadInterviewVersions` — the Create / Send popup's "New
  // version" list, so both buttons give one answer):
  //   MAX_INTERVIEW_VERSIONS already → blocked (archived ones count too)
  //   a draft version exists         → publish prompt, in place on this page
  //   this JD has an interview       → the NEXT version: a duplicate of the
  //                                    latest one, opened in the config flow
  //   nothing exists                 → the config flow
  // The duplicate follows the AI Interviews page's Duplicate rules
  // (`createBlockedReason` — latest only, sent, not archived), which the
  // backend's clone_config enforces again.
  const handleCreateAIInterview = async () => {
    if (resolvingAIInterviewTarget) return;
    setResolvingAIInterviewTarget(true);
    try {
      // Newest version first; this JD row only, archived included.
      const versions = await loadInterviewVersions(job.id);
      setAiInterviewVersionCount(versions.length);

      if (versions.length >= MAX_INTERVIEW_VERSIONS) {
        await dialog.alert({
          title: 'Maximum versions reached',
          message: `This job version already has ${MAX_INTERVIEW_VERSIONS} AI interview versions (the maximum allowed). Archived versions count too, so manage the existing versions to continue.`,
          variant: 'warning',
        });
        return;
      }

      // An unpublished version already exists: it must be published before
      // another is created.
      const draft = versions.find((v) => v.status === 'draft');
      if (draft?.config) {
        // Keep the Send Invite gate in step — this click just proved a draft
        // exists, which may be newer than what loadAIInterviewConfig saw.
        setHasAnyAIInterview(true);
        // The compact row can't tell us how far the wizard got, and the popup
        // only offers Publish once the draft is actually publishable — so read
        // the full record. If that read fails, fall back to the compact row:
        // the prompt then offers editing only, which is always safe.
        const full = await aiInterviewService.get(draft.id).catch(() => null);
        setDraftAIInterview(full ?? draft.config);
        return;
      }

      // This JD already has an interview: create its next version, the way
      // Duplicate does — the same clone call, from the latest version — and
      // open it in the config flow.
      const source = versions[0];
      if (source) {
        const blocked = createBlockedReason(
          versions,
          { canCreate: true, canUpdate: true, canPublish: true, canArchive: true, canInvite: true },
          'interview',
          source,
        );
        if (blocked) {
          await dialog.alert({
            title: 'Cannot create a new version',
            message: blocked,
            variant: 'warning',
          });
          return;
        }
        const nextVersion = nextVersionNumber(versions);
        const confirmed = await dialog.confirm({
          title: 'Create a new AI interview version',
          message: `Create version ${nextVersion} of ${MAX_INTERVIEW_VERSIONS} for this job version? It starts as a draft copy of version ${source.version}, ready to edit. Version ${source.version} is not changed.`,
          confirmText: 'Create Version',
        });
        if (!confirmed) return;
        const response = await aiInterviewService.clone(source.id);
        toast.success(`New version created as a draft: ${response.cloned_title}`);
        // Unsaved until Save as Draft: Discard anywhere in the wizard deletes
        // it — the AI Interviews page's Duplicate rule.
        markUnsavedVersion(response.cloned_id);
        router.push(`${aiInterviewConfigureHref(response.cloned_id, job.id)}&from=job-details`);
        return;
      }
    } catch (error: any) {
      // A failed clone says why; a failed lookup falls through to the config
      // flow, whose own guard re-checks before anything is created.
      if (error?.message) {
        showErrorToast(error, "Couldn't create a new AI interview version");
        return;
      }
      // Lookup failed — fall through to the config flow rather than blocking.
      // Its own guard re-checks and redirects if a live interview does exist.
    } finally {
      setResolvingAIInterviewTarget(false);
    }

    // Nothing for this JD yet → straight into the config flow. This used to hop
    // through /recruitment/ai-interviews?action=create-ai-interview just so that
    // page could resolve the destination, which meant mounting the whole list
    // page and its data fetch between the click and the form.
    //
    // from=job-details keeps the config flow's breadcrumb anchored to this job
    // instead of resetting to the AI Interviews trail. Mirrors the existing
    // from=ai-interview param that runs the other direction.
    router.push(`/recruitment/ai-interviews/jd-selection/ai-interview-config?jd_id=${encodeURIComponent(job.id)}&from=job-details`);
  };

  /* AI Interview "Send Invite" (section header / empty state) and the
     ?action=invite-ai-interview deep link: the one Create / Send AI Interview
     popup for this job, nobody preset — its version cards, then candidates
     are added in the popup (Select From / Manual / Upload Excel). */
  const handleInviteAIInterview = () =>
    setInviteDialog({ kind: 'interview', candidates: [], preselect: false });
  /* Quick Actions › Assessment › Invite (and its deep link): Create / Send
     Assessment with nobody preset — candidates are chosen in its email step. */
  const openCreateSendAssessment = () => setInviteDialog({ kind: 'assessment', candidates: [], preselect: false });
  /* Quick Actions › Create / Send: the popup lists this job's AI Talent Match
     candidates, then its Scored Resumes candidates — read from the SERVER a
     page at a time (search, filters, 50 more on scroll, tab counts), never
     this page's own 1,000 / 100-row reads, so a job with 10,000 candidates
     opens at once and every score badge is right. A resume on both tabs is
     listed once, under AI Talent Match, with its score chip; Score Resume
     lists only resumes scored outside Talent Match. Send runs as a
     background job that outlives the popup (see VersionInviteDialog `bulk`). */
  const openCreateSendFromTile = (kind: InviteKind) =>
    setInviteDialog({ kind, candidates: [], preselect: false, bulk: true });

  const handleAIInterviewStatus = () => {
    // Open the AI Interview Result tab on this page rather than navigating.
    // The tab owns the config fetch and its own loading / empty / error states,
    // so this is just a tab switch.
    handleShowAIInterviewResults();
  };

  // Create Assessment, resolved on click against this job version's real
  // assessment versions - the same list, read the same way, as the Create /
  // Send Assessment popup's "New version" (`loadAssessmentVersions`), so both
  // buttons give one answer:
  //   MAX_ASSESSMENT_VERSIONS already → blocked. Every version counts,
  //                                     archived included: archiving does not
  //                                     free a slot.
  //   a draft version exists          → publish prompt, in place on this page
  //                                     (one unpublished version at a time,
  //                                     per job version)
  //   this JD has an assessment       → the NEXT version: a duplicate of the
  //                                     LATEST one (highest version number),
  //                                     opened straight in Configure
  //   nothing for this JD yet         → /recruitment/assessments/create
  // The guard re-reads on every click and the button is held while it runs, so
  // a repeated click cannot slip a 6th version past it. AssessmentCreation
  // keeps its own one-per-JD-version guard for deep links, and the backend's
  // publish blocks a 6th version.
  const handleCreateAssessment = async () => {
    if (resolvingAssessmentTarget) return;
    setResolvingAssessmentTarget(true);
    const returnUrl = `/recruitment/job-details?id=${encodeURIComponent(job.id)}`;
    try {
      // Newest version first; this JD row only, every page, archived included.
      const versions = await loadAssessmentVersions(job.id);
      setAssessmentVersionCount(versions.length);

      if (versions.length >= MAX_ASSESSMENT_VERSIONS) {
        await dialog.alert({
          title: 'Maximum versions reached',
          message: `This job version already has ${MAX_ASSESSMENT_VERSIONS} assessment versions (the maximum allowed). Archived versions count too, so manage the existing versions to continue.`,
          variant: 'warning',
        });
        return;
      }

      // An unpublished version already exists: it must be published before
      // another is created - the Assessments page's "Draft already exists" popup.
      const draft = versions.find(v => v.status === 'draft');
      if (draft?.raw) {
        setDraftAssessmentConflict({ draft: draft.raw, jobVersion: job.versionNumber ?? 1 });
        return;
      }

      // This JD already has an assessment: create its next version, the way
      // Duplicate does - the same clone call, from the latest version - and
      // open it in Configure.
      const source = versions[0];
      if (source) {
        const nextVersion = nextVersionNumber(versions);
        const confirmed = await dialog.confirm({
          title: 'Create a new assessment version',
          message: `Create version ${nextVersion} of ${MAX_ASSESSMENT_VERSIONS} for this job version? It starts as a draft copy of version ${source.version}, ready to edit. Version ${source.version} is not changed.`,
          confirmText: 'Create Version',
        });
        if (!confirmed) return;
        const response = await assessmentService.clone(source.id);
        toast.success(`Assessment duplicated: "${response.cloned_title}"`);
        router.push(
          `/recruitment/assessments/create?step=configure&jd_id=${encodeURIComponent(job.id)}` +
          `&edit=${encodeURIComponent(response.cloned_id)}&op=create` +
          `&from=job-details&jd_title=${encodeURIComponent(job.title || '')}` +
          `&returnUrl=${encodeURIComponent(returnUrl)}`
        );
        return;
      }
    } catch (error: any) {
      // A failed clone says why; a failed lookup falls through to the creation
      // flow, whose own guard re-checks before anything is created.
      if (error?.message) {
        showErrorToast(error, "Couldn't duplicate the assessment");
        return;
      }
    } finally {
      setResolvingAssessmentTarget(false);
    }

    // No assessment for this JD yet → the step form.
    //
    // returnUrl brings the recruiter back to this JD (not the assessments list)
    // once the assessment is created or the flow is cancelled. from=job-details
    // keeps the creation flow's breadcrumb anchored to this job across every
    // step, exactly like handleCreateAIInterview above. The JD is already
    // chosen, so step=configure skips the JD picker. jd_title travels along so
    // the JD crumb is correct on first paint instead of showing a placeholder
    // until the JD fetch lands and then visibly swapping.
    router.push(
      `/recruitment/assessments/create?step=configure&jd_id=${encodeURIComponent(job.id)}` +
      `&from=job-details&jd_title=${encodeURIComponent(job.title || '')}` +
      `&returnUrl=${encodeURIComponent(returnUrl)}`
    );
  };

  // Publish the draft without leaving this page. On success the JD now has a
  // live assessment, so refresh the results tab and hand the recruiter straight
  // to the invite flow — publishing is only ever a step towards inviting.
  const handlePublishDraftAssessment = async () => {
    if (!draftAssessment?.id || publishingDraft) return;
    setPublishingDraft(true);
    try {
      await assessmentService.publish(draftAssessment.id);
      toast.success('Assessment published.');
      setDraftAssessment(null);
      fetchAssessmentResults();
    } catch (err: any) {
      showErrorToast(err, "Couldn't publish the assessment");
    } finally {
      setPublishingDraft(false);
    }
  };

  // "Continue editing" — reopen the draft in the configure flow, breadcrumb
  // still anchored to this job.
  const handleEditDraftAssessment = () => {
    if (!draftAssessment?.id) return;
    const returnUrl = `/recruitment/job-details?id=${encodeURIComponent(job.id)}`;
    setDraftAssessment(null);
    router.push(
      `/recruitment/assessments/create?step=configure&jd_id=${encodeURIComponent(job.id)}` +
      `&edit=${encodeURIComponent(draftAssessment.id)}` +
      `&from=job-details&jd_title=${encodeURIComponent(job.title || '')}` +
      `&returnUrl=${encodeURIComponent(returnUrl)}`
    );
  };

  const handlePublishDraftAIInterview = async () => {
    if (!draftAIInterview?.id || publishingAIDraft) return;
    setPublishingAIDraft(true);
    try {
      await aiInterviewService.publishConfig(draftAIInterview.id);
      toast.success('AI interview published.');
      setDraftAIInterview(null);
      // The JD now has a live config — clear the fetch guard so the results tab
      // and its badge pick it up instead of staying on the pre-publish result.
      aiInterviewConfigFetchedRef.current = false;
      loadAIInterviewConfig();
    } catch (err: any) {
      // A draft with no clusters/skills configured can't be published; the API
      // says why, so surface that rather than a generic failure.
      showErrorToast(err, "Couldn't publish the AI interview");
    } finally {
      setPublishingAIDraft(false);
    }
  };

  // "Continue editing" — reopen the draft in the config flow, breadcrumb still
  // anchored to this job.
  const handleEditDraftAIInterview = () => {
    if (!draftAIInterview?.id) return;
    const configId = draftAIInterview.id;
    setDraftAIInterview(null);
    router.push(
      `/recruitment/ai-interviews/jd-selection/ai-interview-config?jd_id=${encodeURIComponent(job.id)}` +
      `&config_id=${encodeURIComponent(configId)}&from=job-details`
    );
  };

  const handleAssessmentStatus = () => {
    // Same in-place pattern as the AI Interview Result action — the tab already
    // owns its own fetching and empty states, so this is just a tab switch.
    setActiveTab('assessment-results');
  };

  // Track Invite — who was invited and how far they got, as opposed to Result,
  // which is about scores. The modal pulls every assessment on this JD itself,
  // so there's nothing to resolve before opening it.
  const handleTrackAssessmentInvites = () => {
    setShowTrackInvitesModal(true);
  };

  // AI Interview invite tracking is bound to a config rather than the JD, so
  // resolve this job's live config before opening the tracker. Usually already
  // in hand from the mount fetch — the lookup is the fallback, not the norm.
  const handleTrackAIInterviewInvites = async () => {
    if (resolvingTrackInvitesConfig) return;
    if (aiInterviewConfig?.id) {
      setTrackAIInterviewConfig(aiInterviewConfig);
      return;
    }
    setResolvingTrackInvitesConfig(true);
    try {
      const liveConfig = await aiInterviewService.findLiveConfigForJd(job.id);
      if (!liveConfig) {
        toast.error('Publish this job’s AI interview before tracking invitations.');
        return;
      }
      setAiInterviewConfig(liveConfig);
      setTrackAIInterviewConfig(liveConfig);
    } catch (error) {
      showErrorToast(error, "Couldn't load the AI interview for this job", { retry: handleTrackAIInterviewInvites });
    } finally {
      setResolvingTrackInvitesConfig(false);
    }
  };

  /* Back from a result opened inside a Track Invites popup: reopen that popup
     with the view it was left in. */
  const reopenTrackerAfterResult = () => {
    let saved: { jobId?: string; kind?: string } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(TRACK_INVITES_REOPEN_KEY) || 'null');
      sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY);
    } catch { /* ignore */ }
    if (!saved || saved.jobId !== job.id) return;
    setTrackerRestoreView(true);
    if (saved.kind === 'assessment') setShowTrackInvitesModal(true);
    else if (saved.kind === 'interview') void handleTrackAIInterviewInvites();
  };
  const rememberTrackerForResult = (kind: 'assessment' | 'interview') => {
    try { sessionStorage.setItem(TRACK_INVITES_REOPEN_KEY, JSON.stringify({ jobId: job.id, kind })); } catch { /* ignore */ }
  };
  /* A reload on the result reopens the popup; leaving the page forgets it —
     except for Invite More's Add units trip (Usage & Quotas), which saves its
     handoff first: coming back by the breadcrumb reopens the popup as it was. */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reopenTrackerAfterResult();
    return () => {
      if (readInviteUnitsHandoff()) return;
      try { sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY); } catch { /* ignore */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trigger a Quick Action automatically when a caller deep-links into the
  // JD page with ?action=... (e.g. the job-openings three-dot menu).
  useEffect(() => {
    if (!initialAction || !job?.id) return;
    if (initialAction === 'ai-talent-match') {
      if (permissions.canRunAiMatch && aiTalentMatchAvailable && features.ai_talent_match && !jobInactive) {
        // Deep link from the job-openings menu — same action, so it gets the
        // same prompt rather than starting a run the moment the page loads.
        setShowAIMatchConfirm(true);
      }
    } else if (initialAction === 'score-resumes') {
      if (permissions.canRunScoring && hasPlanFeature('resume_scoring') && !jobInactive) {
        setShowSelectSourceModal(true);
      }
    } else if (initialAction === 'invite-assessment') {
      if (permissions.canCreateAssessments && hasPlanFeature('assessment') && features.assessment && !jobInactive) {
        openCreateSendAssessment();
      }
    } else if (initialAction === 'assessment-status') {
      if (permissions.canViewAssessments && hasPlanFeature('assessment') && features.assessment) {
        setShowTrackInvitesModal(true);
      }
    } else if (initialAction === 'create-ai-interview') {
      if (permissions.canCreateAIInterviews && hasPlanFeature('ai_interview') && features.ai_interview && !jobInactive) {
        handleCreateAIInterview();
      }
    } else if (initialAction === 'invite-ai-interview') {
      if (permissions.canShareAIInterviews && hasPlanFeature('ai_interview') && features.ai_interview && !jobInactive) {
        handleInviteAIInterview();
      }
    } else if (initialAction === 'ai-interview-status') {
      if (permissions.canViewAIInterviews && hasPlanFeature('ai_interview') && features.ai_interview) {
        handleAIInterviewStatus();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction, job?.id]);

  useEffect(() => {
    if (job.id) {
      fetchScoredResumes();
    }
  }, [job.id]);

  /* Real per-publish attribution for the Recent Activity panel — who
     published/republished this JD, and exactly when. `job.postedBy` /
     `job.postedDate` (created_by_name / created_at) name the JD's CREATOR,
     which is not necessarily who clicked Publish, and carry nothing at all
     for a republish. `/jd/{id}/versions` returns one entry per PUBLISHED
     version with its own `published_by_name` + `published_at`, which is the
     actual answer to both. Archive/disable have no equivalent endpoint — the
     backend does not record who changed a JD to those statuses — so those two
     activity entries stay date-only (see below). */
  const [jdVersionHistory, setJdVersionHistory] = useState<JDVersion[]>([]);
  useEffect(() => {
    if (!job.id) return;
    let cancelled = false;
    jdService.getVersionHistory(job.id)
      .then((res) => { if (!cancelled) setJdVersionHistory(res.versions || []); })
      .catch(() => { /* Recent Activity falls back to job.postedBy/postedDate */ });
    return () => { cancelled = true; };
  }, [job.id]);

  /* Same idea, for the AI Interview config's OWN version — `AIInterviewResponse`
     has no version field of its own (only the linked JD's), so Recent
     Activity's "AI Interview Created (Vn)" reads it from this config's
     dedicated version-history endpoint instead. */
  useEffect(() => {
    if (!aiInterviewConfig?.id) { setAiInterviewVersionHistory([]); return; }
    let cancelled = false;
    aiInterviewService.getVersionHistory(aiInterviewConfig.id)
      .then((res) => { if (!cancelled) setAiInterviewVersionHistory(res.items || []); })
      .catch(() => { /* Recent Activity falls back to "V1" */ });
    return () => { cancelled = true; };
  }, [aiInterviewConfig?.id]);

  /* The JD's own last-update time, fetched fresh — the fallback status row's
     date when there is no status history for this JD (the `job` prop can
     arrive without `updated_at`, which left that row "N/A" at the bottom). */
  const [jdLastUpdatedAt, setJdLastUpdatedAt] = useState<string | undefined>(undefined);
  /* Who created this JD row and when — Recent Activity's "Created as Draft"
     entry. Every JD is created as a draft working copy and only becomes
     Published through /jd/{id}/publish, so created_by_name + created_at
     always name the draft's author, never whoever published it (that comes
     from /jd/{id}/versions). A new lineage version is its own JD row, hence
     the version number. */
  const [jdCreation, setJdCreation] = useState<{ at?: string; by?: string; version?: number } | null>(null);
  useEffect(() => {
    if (!job.id) return;
    let cancelled = false;
    jdService.get(job.id)
      .then((jd) => {
        if (cancelled) return;
        setJdLastUpdatedAt(jd.updated_at);
        setJdCreation({ at: jd.created_at, by: jd.created_by_name, version: jd.version_number });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [job.id, job.status]);
  /* JD status history for Recent Activity — every Disabled / Re-enabled /
     Archived / Unarchived, with who and when, straight from
     GET /jd/{id}/status-history (the backend audits each real status
     transition with the JD's id and old/new status). `null` = not loaded
     (request failed): the panel then falls back to the current-status row. */
  const [jdStatusHistory, setJdStatusHistory] = useState<JDStatusEvent[] | null>(null);
  useEffect(() => {
    if (!job.id) return;
    let cancelled = false;
    jdService.getStatusHistory(job.id)
      .then((res) => { if (!cancelled) setJdStatusHistory(res.events || []); })
      .catch(() => { if (!cancelled) setJdStatusHistory(null); });
    return () => { cancelled = true; };
  }, [job.id, job.status]);

  // Fetch assessment results on component mount (only if plan includes assessment)
  useEffect(() => {
    if (job.id && hasPlanFeature('assessment')) {
      fetchAssessmentResults();
    }
  }, [job.id, hasPlanFeature]);

  // Fetch AI match data on component mount (only if plan includes ai_talent_match)
  useEffect(() => {
    if (job.id && hasPlanFeature('ai_talent_match')) {
      fetchAiMatchData();
    }
  }, [job.id, hasPlanFeature]);
  const fetchScoredResumes = async () => {
    setLoadingScoredResumes(true);
    try {
      console.log('[JobDetailView] Fetching scored resumes for JD:', job.id);
      // Every page, not just the first 100: the tab badge, the stats and the
      // list all read the real total. Page 1 says how many pages follow; the
      // rest load in parallel.
      const PAGE_SIZE = 100;
      const first = await jdService.getScoredResumes(job.id, {
        page_size: PAGE_SIZE,
        page: 1,
        sort_by: 'latest'  // Always get latest scores first
      });
      const pageCount = Math.ceil((first?.total ?? 0) / PAGE_SIZE);
      const rest = pageCount > 1
        ? await Promise.all(Array.from({ length: pageCount - 1 }, (_, i) =>
            jdService.getScoredResumes(job.id, { page_size: PAGE_SIZE, page: i + 2, sort_by: 'latest' })))
        : [];
      const response = {
        ...first,
        items: [...(first?.items || []), ...rest.flatMap((r: any) => r?.items || [])],
      };
      console.log('[JobDetailView] Scored resumes response:', response);

      const convertedResumes = (response.items || []).map((item: any) => {
        // Map match_status from API to display format - use "Exact Match" for consistency
        let matchStatus = 'No Match';
        if (item.match_status === 'exact_match' || item.match_status === 'excellent') {
          matchStatus = 'Exact Match';
        } else if (item.match_status === 'partial_match' || item.match_status === 'partial') {
          matchStatus = 'Partial Match';
        }

        // Extract matched and missing skills from API response
        // Check multiple possible field names from the scoring API
        const matchedSkills: string[] = item.matched_skills || item.matchedSkills || item.skills || [];
        const missingSkills: string[] = item.missing_skills || item.missingSkills || item.gaps || [];

        return {
          id: item.id,
          resume_id: item.resume_id || '',
          resumeId: item.resume_id || '',
          candidateName: item.candidate_name || 'Unknown',
          candidateCid: item.candidate_cid || null,
          email: item.candidate_email || '',
          phone: item.phone || '',
          isArchived: !!item.is_archived,
          matchStatus: matchStatus,
          scorePercentage: Number((item.overall_score || 0).toFixed(1)),  // Keep 1 decimal for consistency
          overallRating10: item.overall_rating_10,
          resumeDeleted: item.resume_deleted,
          scoredDate: item.created_at || new Date().toISOString(),
          scoredBy: item.scored_by || item.scored_by_name || 'System',
          // Identifies one scoring trigger, where the API sends it — Recent
          // Activity counts triggers, not resumes.
          batchId: item.batch_id || item.scoring_batch_id || undefined,
          // Was missing here — every row on this tab fell back to
          // getScoringSourceLabel's default bucket regardless of where it was
          // actually scored from, since `source` never made it onto the
          // object at all.
          source: item.source || 'database',
          scoringSource: item.scoring_source ?? null,
          experience: item.experience_years ? `${item.experience_years} years` : undefined,
          education: item.education,
          certifications: item.certifications || [],
          version: item.resume_version || 1,  // Resume version tracking
          resumeVersion: item.resume_version || 1,  // Resume version tracking (alternative field name)
          tenantName: item.tenant_name || item.tenantName,  // Tenant information
          tenantId: item.tenant_id || item.tenantId,
          aiSummary: item.ai_summary,
          strengths: item.strengths || [],
          gaps: item.gaps || [],
          title: item.current_title,
          jobTitle: job.title,  // Show the JD title (job they applied for)
          currentCompany: item.current_company,
          location: item.location,
          skills: item.skills || [],
          matchedSkills: matchedSkills,
          missingSkills: missingSkills,
          scoreBreakdown: item.score_breakdown || [],
          criteriaScores: item.criteria_scores || {},
          essentialScore: item.essential_score,
          nonEssentialScore: item.non_essential_score,
          experienceDetails: item.experience_details || item.experience || [],
          educationDetails: item.education_details || item.education || [],
          technicalSkills: item.technical_skills || item.skills || [],
          softSkills: item.soft_skills || [],
          languages: item.languages || [],
          professionalSummary: item.professional_summary || item.ai_summary || '',
        };
      });

      setScoredResumes(convertedResumes);
      setTabLoadErrors((prev) => ({ ...prev, scored: null }));

      // Update stats — derive every match-status bucket from the SAME converted
      // list the Scored Resumes tab displays, so the panel is internally
      // consistent (buckets are mutually exclusive and sum to the total).
      // Previously each bucket used `response.<count> || <filter>`, which mixed
      // the backend's score-range bucketing (e.g. score < 50 → no_match_count)
      // with the frontend's match_status bucketing. When a backend count was 0
      // (falsy) it fell through to the filter, letting one resume be counted in
      // two buckets at once — e.g. Total 1 but Partial Match 1 AND No Match 1.
      // `total` reads the converted list too: every page is loaded above, so
      // it is the backend's real total and the same number the tab's own
      // table (ScoredResumesTable's `resumes.length` badge) and the invite
      // popup's Scored Resumes tab show.
      const stats = {
        total: convertedResumes.length,
        exactMatch: convertedResumes.filter((r: any) => r.matchStatus === 'Exact Match').length,
        partialMatch: convertedResumes.filter((r: any) => r.matchStatus === 'Partial Match').length,
        noMatch: convertedResumes.filter((r: any) => r.matchStatus === 'No Match').length,
      };
      console.log('[JobDetailView] Setting scored resumes stats:', stats);
      setScoredResumesStats(stats);
    } catch (error) {
      console.error('[JobDetailView] Failed to fetch scored resumes:', error);
      showErrorToast(error, "Couldn't load scored resumes", { id: `job-${job.id}-scored-resumes`, retry: fetchScoredResumes });
      setScoredResumes([]);
      setScoredResumesStats({ total: 0, exactMatch: 0, partialMatch: 0, noMatch: 0 });
      setTabLoadErrors((prev) => ({ ...prev, scored: error }));
    } finally {
      setLoadingScoredResumes(false);
      setScoredResumesLoaded(true);
    }
  };

  /** Assessment versions of ONE job version: rows on that JD id, archived excluded. */
  /* Every version counts toward the cap, archived included — the Create /
     Send Assessment popup's rule (archiving does not free a slot). */
  const countAssessmentVersionsFor = (rows: { jd_id?: string | null }[], jdId: string) =>
    rows.filter(a => a.jd_id === jdId).length;

  /* The rows AssessmentResults lists with no filter — the same mapping it
     applies (pending and in-progress attempts, and completed ones still being
     scored, read as not yet a result; anything else is Completed/Terminated).
     The tab badge counts with this so it does not change when the tab opens. */
  const isListedAssessmentResult = (result: { status?: string | null; scoring_status?: string | null }) => {
    const status = result.status;
    if (status === 'pending' || status === 'in_progress') return false;
    if (status === 'completed') return (result.scoring_status || 'pending') === 'completed';
    return true;
  };

  const fetchAssessmentResults = async () => {
    const seq = ++assessmentResultsSeqRef.current;
    const isStale = () => seq !== assessmentResultsSeqRef.current;
    setLoadingAssessmentResults(true);
    /* A different job version: nothing of the previous one's Create state may
       carry over - the gate reads "checking" until THIS version's count lands. */
    if (assessmentCountJdId.current !== job.id) {
      assessmentCountJdId.current = job.id;
      setAssessmentVersionCount(null);
      setAssessmentExistenceChecked(false);
    }
    const countForJdId = job.id;
    try {
      const assessmentsResponse = await assessmentService.list({ jd_id: job.id, page_size: 100 });
      if (isStale()) return;
      const assessments = assessmentsResponse.items || [];
      setJdAssessments(assessments);
      // Derived here rather than in a separate request — this list is already
      // loaded, and it's the same source Create uses to decide its destination.
      // Published/active is the pair the invite popup treats as invitable,
      // so the button's enabled state matches what clicking it does.
      // Revoked ones are deliberately NOT excluded here: that case has its own
      // "duplicate one to start a fresh round" message, which only lands if the
      // click gets through.
      setHasAnyAssessment(assessments.length > 0);
      // Every page of THIS version's assessments, not just the first 100 above.
      listAllAssessments({ jd_id: countForJdId })
        .then(rows => {
          if (assessmentCountJdId.current !== countForJdId) return;
          setAssessmentVersionCount(countAssessmentVersionsFor(rows, countForJdId));
        })
        .catch(() => {
          if (assessmentCountJdId.current === countForJdId) setAssessmentVersionCount(null);
        });
      setHasPublishedAssessment(
        assessments.some((a: any) => ['published', 'active'].includes(String(a?.status || '').toLowerCase()))
      );
      const listedInviteCount = assessments.reduce(
        (sum: number, assessment: any) => sum + (Number(assessment?.invitations_count) || 0),
        0
      );

      const allResults: any[] = [];
      let resultInviteCount = 0;
      let listedResultCount = 0;
      for (const assessment of assessments) {
        try {
          /* Every page, not just the first 100: the badge counts these rows,
             and the results table itself lists the whole set. */
          const RESULTS_PAGE_SIZE = 100;
          const firstPage = await assessmentService.listResults(assessment.id, { page: 1, page_size: RESULTS_PAGE_SIZE });
          if (isStale()) return;
          const results = [...(firstPage.items || [])];
          const reportedTotal = Number(firstPage.total ?? results.length) || 0;
          for (
            let page = 2;
            results.length < reportedTotal && (page - 1) * RESULTS_PAGE_SIZE < reportedTotal;
            page++
          ) {
            const nextPage = await assessmentService
              .listResults(assessment.id, { page, page_size: RESULTS_PAGE_SIZE })
              .catch(() => null);
            if (isStale()) return;
            if (!nextPage) break;
            const items = nextPage.items || [];
            results.push(...items);
            if (items.length < RESULTS_PAGE_SIZE) break;
          }
          resultInviteCount += reportedTotal;
          listedResultCount += results.filter(isListedAssessmentResult).length;

          // Add assessment context to each result and map to expected format
          results.forEach((result: any) => {
            const overallScore = result.overall_score ?? 0;
            const maxScore = 100;
            const scorePercentage = Math.round(overallScore);

            // Calculate completion time in minutes
            const completionTime = result.time_spent_seconds
              ? Math.round(result.time_spent_seconds / 60).toString()
              : 'N/A';

            const roundScores: { roundName: string; score: number; maxScore: number; passFail: 'Pass' | 'Fail' }[] = [];
            if (result.hr_score !== null && result.hr_score !== undefined) {
              roundScores.push({
                roundName: 'HR',
                score: toOneDecimalScore(result.hr_score),
                maxScore: 100,
                passFail: result.hr_score >= 60 ? 'Pass' : 'Fail'
              });
            }
            if (result.technical_score !== null && result.technical_score !== undefined) {
              roundScores.push({
                roundName: 'Technical',
                score: toOneDecimalScore(result.technical_score),
                maxScore: 100,
                passFail: result.technical_score >= 60 ? 'Pass' : 'Fail'
              });
            }
            if (result.coding_score !== null && result.coding_score !== undefined) {
              roundScores.push({
                roundName: 'Coding',
                score: toOneDecimalScore(result.coding_score),
                maxScore: 100,
                passFail: result.coding_score >= 60 ? 'Pass' : 'Fail'
              });
            }

            let duration = '-';
            if (result.time_spent_seconds && result.time_spent_seconds > 0) {
              const minutes = Math.floor(result.time_spent_seconds / 60);
              const seconds = result.time_spent_seconds % 60;
              if (minutes > 0) {
                duration = `${minutes}m ${seconds}s`;
              } else {
                duration = `${seconds}s`;
              }
            } else if (result.status === 'pending') {
              duration = '-';
            } else if (result.status === 'in_progress') {
              duration = 'In Progress';
            }

            allResults.push({
              id: result.id || result.invitation_id,
              candidateDisplayId: result.candidate_display_id,
              candidateName: result.candidate_name || 'Unknown',
              email: result.candidate_email || '',
              phone: result.candidate_phone || '',
              assessmentName: result.assessment_title || assessment.title,
              assessmentId: assessment.id,
              totalScore: scorePercentage,
              maxScore: maxScore,
              scorePercentage: scorePercentage,
              passFail: result.passed ? 'Pass' : 'Fail',
              completedDate: result.completed_at
                ? formatISTDate(result.completed_at)
                : result.status === 'pending' ? 'Not started' : 'In Progress',
              completionTime: completionTime,
              duration: duration,
              aiSummary: result.ai_evaluation?.summary || 'Assessment completed.',
              roundScores: roundScores,
              invitedDate: result.started_at
                ? formatISTDate(result.started_at)
                : 'N/A',
              invitedBy: result.invite_source || 'System',
              // How the candidate was actually invited — resume_id is stored
              // only for invites sent from a resume. See assessmentInviteSource.
              inviteSource: result.resume_id ? 'resume' : 'email',
              status: result.status || (result.completed_at ? 'completed' : 'in_progress'),
              // Without scoring_status the JD-side getResultStatus() falls
              // through to the started_at branch and shows In Progress
              // even after the candidate completes. Map it from the API.
              scoring_status: result.scoring_status,
              sent_at: result.sent_at || undefined,
              started_at: result.started_at || undefined,
              completed_at: result.completed_at || undefined,
              created_at: result.created_at || undefined,
            });
          });
        } catch (err) {
          console.warn(`Failed to fetch results for assessment ${assessment.id}:`, err);
        }
      }

      setAssessmentInviteCount(Math.max(listedInviteCount, resultInviteCount));
      setAssessmentResultTotal(listedResultCount);
      setAssessmentResults(allResults);
      setTabLoadErrors((prev) => ({ ...prev, assessment: null }));
    } catch (error) {
      if (isStale()) return;
      console.error('Failed to fetch assessment results:', error);
      setTabLoadErrors((prev) => ({ ...prev, assessment: error }));
      setAssessmentInviteCount(0);
      setAssessmentResultTotal(0);
      setAssessmentResults([]);
      setJdAssessments([]);
    } finally {
      // A stale run leaves these to the run that replaced it.
      if (!isStale()) {
        setLoadingAssessmentResults(false);
        /* Settled either way. A failed lookup deliberately RELEASES the Create
           gate rather than holding it shut: `handleCreateAssessment` re-queries
           on the click and refuses there if an assessment turns up, so a flaky
           request costs a redirect, not the ability to ever create one. */
        setAssessmentExistenceChecked(true);
      }
    }
  };

  const fetchAiMatchData = async () => {
    setLoadingAiMatch(true);
    try {
      /* Two requests, in parallel, and that is the whole tab.

         It used to be one per session plus one per candidate: `listSessions`, then a
         `getSession` for each (their `results` come back empty from the list), then -
         inside `getSession` - a `GET /resumes/{id}` per candidate for email, phone and
         notice period, with the de-duplication done here in JavaScript afterwards. A JD
         with 6 runs and 732 match rows spent ~739 requests to show 122 people, which is
         why the tab sat loading for the better part of a minute.

         `listJdCandidates` does the de-duplication and the resume join in one query, and
         reports the distinct total. The sessions are still fetched - the activity
         timeline and the tab's own run history read them - but that is one call that no
         longer blocks the list. */
      const [sessionsResult, candidatesResult] = await Promise.allSettled([
        aiMatchService.listSessions({ jd_id: job.id, page_size: 100 }),
        aiMatchService.listJdCandidates(job.id),
      ]);

      if (sessionsResult.status === 'fulfilled') {
        setAiMatchSessions(sessionsResult.value.items || []);
      } else {
        console.error('Failed to fetch AI match sessions:', sessionsResult.reason);
        setAiMatchSessions([]);
      }

      if (candidatesResult.status === 'fulfilled') {
        const { candidates, total } = candidatesResult.value;
        setAiMatchCandidates(candidates);
        setTabLoadErrors((prev) => ({ ...prev, match: null }));
        setAiMatchTotal(total);
      } else {
        console.error('Failed to fetch AI match candidates:', candidatesResult.reason);
        setAiMatchCandidates([]);
        setTabLoadErrors((prev) => ({ ...prev, match: candidatesResult.reason }));
        setAiMatchTotal(0);
      }
    } finally {
      setLoadingAiMatch(false);
    }
  };

  const [activeTab, setActiveTab] = useState<'overview' | 'scored-resumes' | 'assessment-results' | 'ai-talent-match' | 'ai-interview-results'>(initialTab || 'overview');
  /* A results table's reported count holds only while its tab is open; off
     the tab the badge goes back to the unfiltered total. */
  useEffect(() => {
    if (activeTab !== 'assessment-results') setAssessmentTableTotal(null);
    if (activeTab !== 'ai-interview-results') setAiInterviewTableTotal(null);
  }, [activeTab]);
  /* The DOM node of the toolbar slot that sits INSIDE the sticky tab-navigation
     card, directly under the tab row. Each result tab's search/filter toolbar
     portals its markup here (keeping all of its own state local), so the
     controls read as the second row of the tab card rather than a detached
     panel below it. Held in state (not a plain ref) so the children re-render
     and portal in once the node is actually mounted. */
  const [tabToolbarSlot, setTabToolbarSlot] = useState<HTMLDivElement | null>(null);
  /* Overview right column (Quick Actions / Applicant Statistics / Recent
     Activity) — sticky on lg+ with NO height cap or overflow of its own, so it
     never grows inner scrollbars. Its `top` is measured instead: when the
     column fits in the scroller below the sticky breadcrumb it pins there;
     when it is taller, `top` goes negative so the column scrolls with the page
     until its BOTTOM is in view and sticks there — every card stays reachable
     through the page's own scroll. Below lg the class isn't sticky, so the
     inline `top` is inert. */
  const rightColumnRef = useRef<HTMLDivElement | null>(null);
  const [rightColumnTop, setRightColumnTop] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (activeTab !== 'overview') return;
    const column = rightColumnRef.current;
    if (!column) return;
    // The dashboard layout's overflow-y-auto div is what scrolls this page.
    let scroller: HTMLElement | null = column.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
      scroller = scroller.parentElement;
    }
    const GAP = 16;
    const measure = () => {
      const viewportH = scroller ? scroller.clientHeight : window.innerHeight;
      // Below the breadcrumb AND the sticky tab card pinned under it.
      const pinnedTop = (breadcrumbBarEl?.offsetHeight ?? 0) + (tabCardEl?.offsetHeight ?? 0) + GAP;
      const columnH = column.offsetHeight;
      setRightColumnTop(
        pinnedTop + columnH + GAP <= viewportH ? pinnedTop : viewportH - columnH - GAP
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(column);
    if (scroller) ro.observe(scroller);
    if (breadcrumbBarEl) ro.observe(breadcrumbBarEl);
    if (tabCardEl) ro.observe(tabCardEl);
    return () => ro.disconnect();
  }, [activeTab, breadcrumbBarEl, tabCardEl]);
  // Recent Activity panel — 10 events per page.
  const [activityPage, setActivityPage] = useState(1);
  const ACTIVITY_PAGE_SIZE = 10;

  /* ---- Where you are, kept in the URL -------------------------------------
     The open tab and the open candidate are both React state, so a refresh used
     to drop the recruiter back on Overview having lost whichever candidate they
     were reading. Both now live in the query string (`?tab=`, `?resume=`), which
     the page reads back into `initialTab` and the restore below.

     `?resume=` names a row that is not loaded yet at mount — `fetchScoredResumes`
     has to answer first. So the id read off the URL is held HERE until a row
     matches it, and the writer below treats a pending id exactly like an open
     one. Without that, the writer would see "no candidate open", strip the param
     as stale, and delete the very thing the restore was waiting for. */
  const [pendingResumeId, setPendingResumeId] = useState<string | null>(
    () => searchParams.get('resume'),
  );

  useEffect(() => {
    if (!pendingResumeId || viewingScoredResume) return;
    if (!scoredResumesLoaded) return; // rows still coming — decide nothing yet
    const row = scoredResumes.find((r: any) => scoredResumeId(r) === pendingResumeId);
    if (row) setViewingScoredResume(toCandidateDetail(row));
    /* Cleared either way. On a hit it hands over to `viewingScoredResume`; on a
       miss (a resume deleted since the link was shared) it gives up, which is
       what releases the gate below so the JD page renders instead of waiting
       forever on a candidate that is never coming. */
    setPendingResumeId(null);
  }, [pendingResumeId, viewingScoredResume, scoredResumes, scoredResumesLoaded]);

  /* ONE effect writes both params. Two would each build their next URL from the
     same `searchParams` snapshot, so whichever ran second would silently undo
     the other's change in any tick where both moved.

     `replace`, not `push`: switching tab or opening a candidate is not a step
     the Back button should have to walk through. `scroll: false` because the App
     Router otherwise jumps to the top of the page on every one of these.

     Overview and "no candidate open" clear their params rather than writing
     `?tab=overview` or an empty value, so a plain URL keeps meaning the default
     and shared links stay clean. Pressing Back out of a candidate clears
     `?resume=` and cannot bounce straight back in: `pendingResumeId` is already
     null by then, so the restore above has nothing left to act on. */
  useEffect(() => {
    /* The URL already names another job (Back / Forward, Previous / Next, a
       version switch): the page is swapping this view out. Writing this view's
       tab now would overwrite that history entry's own tab. */
    if (searchParams.get('id') !== job.id) return;
    const openResume = viewingScoredResume
      ? scoredResumeId(viewingScoredResume)
      : pendingResumeId;
    if (
      (searchParams.get('tab') || 'overview') === activeTab &&
      searchParams.get('resume') === openResume
    ) {
      return;
    }
    const next = new URLSearchParams(searchParams.toString());
    if (activeTab === 'overview') next.delete('tab');
    else next.set('tab', activeTab);
    if (openResume) next.set('resume', openResume);
    else next.delete('resume');
    const query = next.toString();
    router.replace(`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
  }, [activeTab, viewingScoredResume, pendingResumeId, searchParams, pathname, router, job.id]);
  /* Another job's page, opened on the tab shown here (Previous / Next and the
     version switch keep the tab). */
  const jobHref = (id: string) =>
    `/recruitment/job-details?id=${id}${activeTab === 'overview' ? '' : `&tab=${activeTab}`}`;
  const overviewSectionRef = useRef<HTMLDivElement | null>(null);
  const scoredResumesSectionRef = useRef<HTMLDivElement | null>(null);
  const aiInterviewResultsSectionRef = useRef<HTMLDivElement | null>(null);
  const [overviewScrollRequest, setOverviewScrollRequest] = useState(0);
  const [scoredResumesScrollRequest, setScoredResumesScrollRequest] = useState(0);
  const [aiInterviewResultsScrollRequest, setAiInterviewResultsScrollRequest] = useState(0);
  const [scoredResumesMatchFilter, setScoredResumesMatchFilter] = useState<ScoredResumesMatchFilter>('all');

  const toggleVersionMenu = async () => {
    const opening = !showVersionMenu;
    if (opening && versionMenuRef.current) {
      const menuWidth = Math.min(224, window.innerWidth - 24); // w-56, capped like max-w below
      const left = versionMenuRef.current.getBoundingClientRect().left;
      if (window.innerWidth < 640) {
        // Phones: centred on the screen, like every other menu in this module.
        setVersionMenuShift(Math.round(phoneCentredLeft(versionMenuRef.current, menuWidth) - left));
      } else {
        // 20px: clear of the job card's edge, which clips (it sits ~16px in).
        setVersionMenuShift(Math.min(0, window.innerWidth - 20 - (left + menuWidth)));
      }
    }
    setShowVersionMenu(opening);
    if (!opening || versionMenuLoaded || versionMenuLoading) return;

    setVersionMenuLoading(true);
    setVersionMenuError(null);
    try {
      const data = await jdService.getLineageVersions(job.id);
      setLineageVersions(data || []);
      setVersionMenuLoaded(true);
    } catch (error) {
      console.error('Failed to load JD lineage versions:', error);
      setLineageVersions([]);
      setVersionMenuError('Could not load versions');
    } finally {
      setVersionMenuLoading(false);
    }
  };

  const handleVersionSelect = (version: JDLineageVersion) => {
    setShowVersionMenu(false);
    if (version.id === job.id) return;

    router.push(jobHref(version.id));
  };

  const handleShowOverview = () => {
    setActiveTab('overview');
    setOverviewScrollRequest((request) => request + 1);
  };

  const handleShowScoredResumes = (matchFilter: ScoredResumesMatchFilter = 'all') => {
    setScoredResumesMatchFilter(matchFilter);
    setActiveTab('scored-resumes');
    setScoredResumesScrollRequest((request) => request + 1);
  };

  useEffect(() => {
    if (overviewScrollRequest === 0 || activeTab !== 'overview') return;

    const frame = window.requestAnimationFrame(() => {
      overviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [overviewScrollRequest, activeTab]);

  useEffect(() => {
    if (scoredResumesScrollRequest === 0 || activeTab !== 'scored-resumes') return;

    const frame = window.requestAnimationFrame(() => {
      scoredResumesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [scoredResumesScrollRequest, activeTab]);

  useEffect(() => {
    if (aiInterviewResultsScrollRequest === 0 || activeTab !== 'ai-interview-results') return;

    const frame = window.requestAnimationFrame(() => {
      aiInterviewResultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [aiInterviewResultsScrollRequest, activeTab]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowAddApplicantsMenu(false);
      }
      if (versionMenuRef.current && !versionMenuRef.current.contains(event.target as Node)) {
        setShowVersionMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowVersionMenu(false);
      }
    };

    const handleShowApplicants = () => {
      setShowApplicantsView(true);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('showApplicants' as any, handleShowApplicants);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('showApplicants' as any, handleShowApplicants);
    };
  }, []);
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'Published':
        return 'bg-success-subtle text-success border-success-line';
      case 'Republished':
        return 'bg-success-subtle text-success border-success-line';
      case 'Draft':
        return 'bg-warning-subtle text-warning border-warning-line';
      case 'Closed':
        return 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700';
      case 'Disabled':  // JD15: Disabled status styling
        return 'bg-destructive-subtle text-destructive border-destructive-line';
      case 'Archived': {
        // The Job Openings list's own Archived badge (getStatusConfig), so the
        // two pages always read the same.
        const archived = getStatusConfig('Archived');
        return `${archived.bg} ${archived.text} ${archived.border}`;
      }
      default:
        return 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700';
    }
  };

  // Get display status - show "Republished" if published and version > 1
  const getDisplayStatus = (status: string, currentVersion?: number) => {
    if (status === 'Published' && currentVersion && currentVersion > 1) {
      return 'Republished';
    }
    return status;
  };

  const handleStatusChange = (newStatus: 'Published' | 'Draft' | 'Closed') => {
    console.log('Changing status to:', newStatus);
  };

  const handleDisable = () => {
    if (onDisable) {
      onDisable(job);
    }
  };

  const handleArchive = () => {
    if (onArchive) {
      onArchive(job);
    }
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete(job);
    }
  };

  // Every "AI Talent Match" / "Run AI Match" trigger lands here — it only asks.
  const handleAITalentMatch = () => {
    setShowAIMatchConfirm(true);
  };

  // Yes on the prompt: close it and mount the panel, which starts the run.
  const confirmAITalentMatch = () => {
    setShowAIMatchConfirm(false);
    setShowAIMatchPanel(true);
  };

  const handleAIMatchComplete = (results: any[]) => {
    setShowAIMatchPanel(false);
    /* A re-run that finds the same candidates as before says so, rather than
       repeating "Found 15 matching candidates" as if they were new. */
    const knownResumeIds = new Set(aiMatchCandidates.map((c) => c.resumeId));
    const newCount = results.filter((r) => r?.resumeId && !knownResumeIds.has(r.resumeId)).length;
    // Only what THIS run newly matched — no running total.
    if (newCount === 0) {
      toast.info('AI Talent Match completed — no new matching candidates found.');
    } else {
      toast.success(`AI Talent Match completed! Found ${newCount} new matching candidate${newCount === 1 ? '' : 's'}.`);
    }
    fetchAiMatchData();
    setActiveTab('ai-talent-match');
  };

  // Score selected AI match candidates using async Celery bulk scoring
  const startAiMatchScoring = async (candidates: MatchedCandidate[]) => {
    if (candidates.length === 0) return;
    // One start request at a time — a repeated confirm while the first is
    // still in flight would otherwise queue the same resumes twice.
    if (aiMatchScoringStartingRef.current) return;
    const returnUrl = `/recruitment/job-details?id=${job.id}&tab=scored-resumes`;
    try {
      aiMatchScoringStartingRef.current = true;
      let response;
      let resumeIds: string[];
      try {
        const reviewed = await rescoreReview.review(
          { id: job.id, title: job.title, jobCode: job.job_id, version: job.versionNumber && job.versionNumber > 0 ? job.versionNumber : undefined },
          candidates.map((c) => c.resumeId),
        );
        if (!reviewed || reviewed.length === 0) {
          if (reviewed) toast.info('Nothing to score — every candidate was set to Skip');
          return;
        }
        const run = await startScoringNewOnly(job.id, job.title, reviewed, 'ai_talent_match');
        if (run.started.length === 0) return;
        const keep = new Set(run.started);
        candidates = candidates.filter((c) => keep.has(c.resumeId));
        resumeIds = run.started;
        response = run.response;
      } finally {
        aiMatchScoringStartingRef.current = false;
      }
      const batchId = response.batch_id;

      const initialItems = candidates.map((c) => ({
        id: `${batchId}-${c.resumeId}`,
        resumeId: c.resumeId,
        candidateName: c.name,
        jobTitle: job.title,
        jobId: job.id,
        source: 'Internal DB' as const,
      }));
      startScoringJob(batchId, job.title, initialItems, returnUrl, { batchId });

      toast.success(`Scoring started for ${resumeIds.length} candidate(s).`);
      setActiveTab('scored-resumes');

      // Poll batch status and update floating widget + scored resumes tab
      const poll = setInterval(async () => {
        try {
          const status = await scoringService.getBatchStatus(batchId);
          const items: any[] = status.items || [];

          items.forEach((item: any) => {
            const itemId = `${batchId}-${item.resume_id}`;
            const itemStatus = normalizeScoringStatus(item.status);
            if (item.status === 'cancelled') {
              updateItemStatus(batchId, itemId, 'Cancelled', {
                errorReason: item.error_message || 'Cancelled before scoring started',
              });
            } else if (itemStatus === 'completed') {
              updateItemStatus(batchId, itemId, 'Scored successfully', {
                score: item.overall_score,
                overallRating10: item.overall_rating_10,
                matchResult: toMatchResult(item.match_status),
                scoredDateTime: new Date().toISOString(),
              });
            } else if (itemStatus === 'failed') {
              updateItemStatus(batchId, itemId, 'Failed', {
                errorReason: item.error_message || 'Scoring failed',
              });
            } else if (itemStatus === 'processing') {
              updateItemStatus(batchId, itemId, 'Scoring in progress');
            }
          });

          // Stop polling when batch is finished. `status.status` is the
          // primary signal, but falls back to the counts settling — without
          // this fallback a batch whose aggregate `status` string never
          // flips (queued/processing already both 0) polled forever, stuck
          // showing "Processing" with no way to close the popup.
          const aggregateStatus = normalizeScoringStatus(status.status);
          if (aggregateStatus === 'completed' || aggregateStatus === 'failed' ||
              (status.queued === 0 && status.processing === 0)) {
            clearInterval(poll);
            clearTimeout(pollTimeoutId);
            fetchScoredResumes();
            // Refresh header quota dropdown — RS deductions landed on CP
            dispatchUnitsConsumed();
          }
        } catch (pollError) {
          // Was silently killing the interval on the FIRST failure, with no
          // logging — a single transient network error (not even a real
          // backend problem) permanently ended all future polling right
          // after it started, leaving the widget stuck on "Queued" forever
          // with nothing in the Network tab to explain why. Log and keep
          // retrying instead; the 10-minute circuit breaker above is what
          // eventually gives up if the backend is genuinely never going to
          // respond.
          console.error('[JobDetailView] Error polling batch status:', pollError);
        }
      }, 3000);

      // Circuit breaker: stop polling after 10 minutes even if the backend
      // never settles this batch, matching the same safeguard on the
      // Resume-Scoring route's equivalent poll.
      const pollTimeoutId = setTimeout(() => {
        clearInterval(poll);
      }, 600000);
    } catch (err: any) {
      showErrorToast(err, "Couldn't start scoring");
    }
  };

  const handleAIMatchError = (error: string) => {
    setShowAIMatchPanel(false);
    showErrorToast(error || null, "Couldn't run AI Talent Match");
  };

  const handleSelectApplicants = () => {
    setShowAddApplicantsMenu(false);
    setShowSelectSourceModal(true);
  };

  const handleBackFromApplicants = () => {
    setShowApplicantsView(false);
  };

  const mockApplicants = [
    {
      id: '1',
      name: 'Sarah Johnson',
      email: 'sarah.johnson@example.com',
      phone: '+1 (555) 123-4567',
      location: 'San Francisco, CA',
      score: 92,
      status: 'Shortlisted' as const,
      appliedDate: '2 days ago',
      experience: '5+ years',
      education: 'Master\'s Degree in CS',
      skills: ['React', 'TypeScript', 'Node.js', 'AWS', 'GraphQL']
    },
    {
      id: '2',
      name: 'Michael Chen',
      email: 'michael.chen@example.com',
      phone: '+1 (555) 234-5678',
      location: 'New York, NY',
      score: 88,
      status: 'New' as const,
      appliedDate: '1 day ago',
      experience: '4-5 years',
      education: 'Bachelor\'s Degree',
      skills: ['React', 'JavaScript', 'Python', 'Docker', 'MongoDB']
    },
    {
      id: '3',
      name: 'Emily Rodriguez',
      email: 'emily.rodriguez@example.com',
      phone: '+1 (555) 345-6789',
      location: 'Austin, TX',
      score: 85,
      status: 'Interview' as const,
      appliedDate: '3 days ago',
      experience: '3-4 years',
      education: 'Master\'s Degree',
      skills: ['Vue.js', 'TypeScript', 'Node.js', 'PostgreSQL']
    },
    {
      id: '4',
      name: 'David Kim',
      email: 'david.kim@example.com',
      phone: '+1 (555) 456-7890',
      location: 'Remote',
      score: 78,
      status: 'Reviewing' as const,
      appliedDate: '5 days ago',
      experience: '2-3 years',
      education: 'Bachelor\'s Degree',
      skills: ['React', 'JavaScript', 'CSS', 'Git']
    }
  ];

  /* Background work on this job moved: invites going out (Assessment Results,
     the AI interview invite count, the tracker) or resumes being scored
     (Scored Resumes) — re-read so the tabs' counts change as it happens.
     Must stay ABOVE the early returns below (applicants view, pending resume,
     AI interview candidate drill-down): calling it after them skips its hooks
     on those renders and crashes the page with React error #300. */
  useBackgroundWorkRefresh((detail) => {
    if (detail.jdId && detail.jdId !== job.id) return;
    if (detail.kind === 'invite') {
      void fetchAssessmentResults();
      aiInterviewConfigFetchedRef.current = false;
      void loadAIInterviewConfig();
      setTrackerRefreshSignal((n) => n + 1);
    } else {
      void fetchScoredResumes();
    }
  });

  if (showApplicantsView) {
    return (
      <JobApplicants
        jobTitle={job.title}
        applicants={mockApplicants}
        onBack={handleBackFromApplicants}
      />
    );
  }

  /* A refresh on a candidate URL is still resolving: `?resume=` named a row that
     `fetchScoredResumes` has not answered for yet. Hold on a spinner rather than
     painting the JD page underneath — that page is not where the recruiter was,
     and rendering it for the half-second the fetch takes read as the app
     bouncing them back before snapping forward again.

     This cannot hang: the restore above clears `pendingResumeId` as soon as the
     rows land, whether or not one of them matched. */
  if (pendingResumeId && !viewingScoredResume) {
    /* Placeholder for the CandidateScoringDetailPage this resolves into —
       mirrors that page's real shape: a breadcrumb bar, a candidate header
       (avatar + name/title + score badges), the Overview / Score Table /
       Personal Info / View JD tab strip, then the Overview section cards. */
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px] p-4 md:p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-28" />
          </div>

          <div className="tf-panel p-5 flex items-start gap-4">
            <Skeleton className="h-16 w-16 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-40" />
              <div className="flex gap-2 pt-1">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>

          <div className="flex gap-6 border-b border-gray-200 dark:border-slate-700 pb-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-24" />
            ))}
          </div>

          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="tf-panel p-5 space-y-3"
            >
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-5/6" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  // Candidate detail from the AI Interview Result tab — rendered inline so the
  // drill-down never leaves this page. Prev/Next step through the same list the
  // candidate was opened from.
  if (viewingAIInterviewCandidate) {
    const _aiIdx = aiInterviewCandidateNavIds.indexOf(viewingAIInterviewCandidate.id);
    const _aiPrevId = _aiIdx > 0 ? aiInterviewCandidateNavIds[_aiIdx - 1] : null;
    const _aiNextId = _aiIdx >= 0 && _aiIdx < aiInterviewCandidateNavIds.length - 1
      ? aiInterviewCandidateNavIds[_aiIdx + 1]
      : null;
    return (
      <CandidateResultsView
        interview={viewingAIInterviewCandidate}
        tabInUrl={false}
        onBack={() => { setViewingAIInterviewCandidate(null); reopenTrackerAfterResult(); }}
        breadcrumbItems={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Jobs', href: '/recruitment/job-openings' },
          // Returns to the results table rather than reloading the route.
          { label: job.title || 'Job Details', onClick: () => { setViewingAIInterviewCandidate(null); reopenTrackerAfterResult(); } },
          { label: viewingAIInterviewCandidate.candidate_name || 'Candidate Results' },
        ]}
        currentIndex={_aiIdx >= 0 ? _aiIdx : undefined}
        totalCount={aiInterviewCandidateNavIds.length || undefined}
        onPrev={_aiPrevId ? () => handleAIInterviewCandidateClick(_aiPrevId) : undefined}
        onNext={_aiNextId ? () => handleAIInterviewCandidateClick(_aiNextId) : undefined}
      />
    );
  }

  // Show CandidateScoringDetailPage when viewing a scored resume (same as ResumeScoringPage)
  /* Create / Send Assessment | AI Interview popup — one element for every
     render path: the page's own return and the scored-candidate view's
     early return (its Invite menu opens this too). */
  const versionInviteDialogEl = inviteDialog ? (
        <VersionInviteDialog
          kind={inviteDialog.kind}
          onClose={() => {
            const closedKind = inviteDialog.kind;
            setInviteDialog(null);
            /* The popup creates, edits, publishes, archives and duplicates
               versions in place, so this page's own reads of them (Create's
               cap and gate, Send Invite, the results tabs and their badges)
               are re-read once it closes — the AI one past its fetched-once
               guard, as Publish on this page does. */
            if (closedKind === 'assessment') void fetchAssessmentResults();
            else {
              aiInterviewConfigFetchedRef.current = false;
              void loadAIInterviewConfig();
            }
          }}
          jdId={job.id}
          jdCode={job.job_id}
          jdTitle={job.title}
          jobVersionNumber={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : undefined}
          candidates={inviteDialog.candidates}
          preselect={inviteDialog.preselect}
          bulk={inviteDialog.bulk}
          versionId={inviteDialog.versionId}
          /* From the AI Talent Match tab: step 2 opens on its tab, the
             ticked candidates ticked there. Every other opening: Manual. */
          openOn={inviteDialog.openOn}
          /* Create / Send AI Interview: no Duplicate in the version ⋯ menu. */
          hideDuplicate={inviteDialog.kind === 'interview'}
          disabledReason={
            !(inviteDialog.kind === 'assessment' ? features.assessment : features.ai_interview)
              ? `${inviteDialog.kind === 'assessment' ? 'Assessments are' : 'AI Interviews are'} not enabled for your workspace.`
              : jobInactive ? `This job description is ${job.status === 'Archived' ? 'archived' : 'disabled'}, so nothing can be sent for it.` : null
          }
          /* Send (the picked version) and Browse all → Share Assessment via
             Email, pre-filled with the assessment(s) and the ticked
             candidates; that step validates and sends. */
          /* Next → Share Assessment via Email as the popup's own second step;
             a send refreshes this page's assessment count and results. */
          onAssessmentsSent={(sent) => {
            setAssessmentInviteCount((prev) => prev + sent);
            void fetchAssessmentResults();
          }}
          /* Next → Send AI Interview via Email as the popup's own second
             step; a send counts here as this page's own Invite does. */
          onInterviewsSent={(sent) => {
            setAiInterviewCount((prev) => prev + sent);
            toast.success(`${sent} AI interview invitation${sent === 1 ? '' : 's'} sent`);
          }}
          onSent={(kind, sent) => {
            if (kind === 'assessment') void fetchAssessmentResults();
            else setAiInterviewCount((prev) => Math.max(prev + sent, 1));
            // Bulk send from the AI Talent Match tab succeeded: clear its selection.
            if (inviteDialog.openOn === 'talent-match') setAiMatchSelectionResetSignal((n) => n + 1);
            inviteDialog.onSent?.(kind, sent);
          }}
        />
  ) : null;

  if (viewingScoredResume) {
    const _scoredIdx = scoredResumes.findIndex(
      (r: any) => scoredResumeId(r) === scoredResumeId(viewingScoredResume),
    );
    const _goToScoredCandidate = (idx: number) => {
      const r = scoredResumes[idx];
      if (!r) return;
      setViewingScoredResume(toCandidateDetail(r));
    };
    return (
      <>
      <CandidateScoringDetailPage
        resume={viewingScoredResume}
        jobTitle={job.title}
        jobId={job.id}
        /* The scored resume's version as a plain badge — this view is that
           one version's score, so there is no version switcher here. */
        versionReadOnly
        onBack={() => setViewingScoredResume(null)}
        breadcrumbItems={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Jobs', href: '/recruitment/job-openings' },
          { label: job.title || 'Job Details', onClick: () => setViewingScoredResume(null) },
          { label: viewingScoredResume.candidateName || 'Candidate Details' },
        ]}
        currentIndex={_scoredIdx >= 0 ? _scoredIdx : undefined}
        totalCount={scoredResumes.length}
        onPrev={_scoredIdx > 0 ? () => _goToScoredCandidate(_scoredIdx - 1) : undefined}
        onNext={_scoredIdx >= 0 && _scoredIdx < scoredResumes.length - 1 ? () => _goToScoredCandidate(_scoredIdx + 1) : undefined}
        /* Handed down rather than re-resolved inside the candidate page, so
           its Invite menu is gated on the very same answer as the row it was
           opened from and as the sections above. */
        assessmentConfigured={canInviteToAssessment}
        aiInterviewConfigured={canInviteToAIInterview}
        /* Invite ▾ → the same Create / Send popup as the Scored Resumes
           tab's row and selection menus, for this candidate. */
        onOpenInviteDialog={(kind, invitees) => openInviteDialog(kind, invitees, 'score-resume')}
        /* Create / Send Assessment | AI Interview as their own buttons (no
           Invite ▾), an icon-only View Resume and "Scorecard". */
        inlineHeaderActions
      />
      {versionInviteDialogEl}
      </>
    );
  }

  if (viewingAssessmentResult) {
    const aId = viewingAssessmentResult.assessmentId || job.id;
    const _nonPendingResults = assessmentResults.filter((r: any) => {
      const s = r.status || '';
      return s.toLowerCase() !== 'pending';
    });
    const _arIdx = _nonPendingResults.findIndex((r: any) => r.id === viewingAssessmentResult.id);
    const _goToResult = (idx: number) => {
      const r = _nonPendingResults[idx];
      if (r) setViewingAssessmentResult(r);
    };
    /* Same padded white page card as the main Job Details view and the
       standalone result route (assessments/[id]/results/details) — without
       it the header card, violations banner and panels ran to the screen
       edge with no side gutter. */
    return (
      <main className="tf-page">
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet">
          <CandidateResultDetails
            onBack={() => { setViewingAssessmentResult(null); reopenTrackerAfterResult(); }}
            breadcrumbItems={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'Jobs', href: '/recruitment/job-openings' },
              { label: job.title || 'Job Details', onClick: () => { setViewingAssessmentResult(null); reopenTrackerAfterResult(); } },
              { label: viewingAssessmentResult.candidateName || 'Candidate Details' },
            ]}
            assessmentId={aId}
            candidateId={viewingAssessmentResult.id}
            candidateDisplayId={viewingAssessmentResult.candidateDisplayId}
            assessmentTitle={viewingAssessmentResult.assessmentName || job.title}
            jdId={job.id}
            /* This page IS one job version, so its own title and the version number
               it already displays are what the result's Job Title row should name:
               `job.versionNumber`, the same value the header's version selector
               reads. */
            jdTitle={job.title}
            jdVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : null}
            assessmentVersion={viewingAssessmentResult.assessmentVersion}
            currentIndex={_arIdx >= 0 ? _arIdx : undefined}
            totalCount={_nonPendingResults.length}
            onPrev={_arIdx > 0 ? () => _goToResult(_arIdx - 1) : undefined}
            onNext={_arIdx >= 0 && _arIdx < _nonPendingResults.length - 1 ? () => _goToResult(_arIdx + 1) : undefined}
          />
          </div>
        </div>
      </main>
    );
  }

  // Results-tab actions — the same pair as the Overview quick-action group, so
  // the recruiter can create or invite without scrolling back up. Built here
  // rather than inline because each tab hands them to a child toolbar (and the
  // AI interview tab also falls back to a standalone strip when there are no
  // results to hang a toolbar off).
  // Same gate for the Scored Resumes toolbar button and its empty-state CTA, so
  // the tab never offers scoring in one place and withholds it in the other.
  // Missing permission or a disabled / archived JD only greys the buttons out
  // (scoreResumesDisabled / aria-disabled) with the reason — never hidden.
  const canOfferScoreResumesFromTab = hasPlanFeature('resume_scoring');
  const scoreResumesBlockedReason = !permissions.canRunScoring
    ? 'You do not have permission to score resumes'
    : jobInactive
      ? jobInactiveReason
      : null;

  const hasAssessmentInviteSent = assessmentInviteCount > 0;
  const hasAIInterviewInviteSent = aiInterviewCount > 0;

  /* The results tabs' invite button — on the tab toolbar beside More Filters
     and on the empty state, so inviting is always one click away there. It
     opens THE invite popup with nobody preset; with no assessment / AI
     interview on this job yet, the popup itself offers Create. Greyed out
     (never hidden) with the reason when it can't be used — the Quick Actions
     Create / Send tile's gate, so the two never disagree. */
  const resultsInviteBlockedReason = (kind: InviteKind): string | null => {
    if (kind === 'assessment') {
      if (!permissions.canCreateAssessments) return 'You do not have permission to create or send assessments';
      if (!features.assessment) return 'Assessments not enabled';
    } else {
      if (!permissions.canCreateAIInterviews && !permissions.canShareAIInterviews) {
        return 'You do not have permission to create or send AI interviews';
      }
      if (!features.ai_interview) return 'AI Interviews not enabled';
    }
    return jobInactive ? jobInactiveReason : null;
  };
  const resultsInviteAction = (kind: InviteKind, size: 'toolbar' | 'empty') => {
    const blocked = resultsInviteBlockedReason(kind);
    const exists = kind === 'assessment' ? hasAnyAssessment : hasAnyAIInterview;
    const label = size === 'toolbar'
      ? 'Invite'
      : exists
        ? 'Invite Candidates'
        : kind === 'assessment' ? 'Create / Send Assessment' : 'Create / Send AI Interview';
    return (
      <Button
        variant="primary"
        size={size === 'toolbar' ? 'sm' : undefined}
        onClick={() => { if (!blocked) openCreateSendFromTile(kind); }}
        aria-disabled={!!blocked || undefined}
        title={blocked ?? (size === 'toolbar'
          ? `Invite candidates to this job's ${kind === 'assessment' ? 'assessment' : 'AI interview'}`
          : undefined)}
        className={`${size === 'toolbar' ? 'whitespace-nowrap !h-9 !text-sm' : ''} ${blocked ? 'opacity-60 cursor-not-allowed' : ''}`}
        icon={size === 'empty' && !exists
          ? (kind === 'assessment' ? <ClipboardList className="w-4 h-4" /> : <Video className="w-4 h-4" />)
          : <UserPlus className="w-4 h-4" />}
      >
        {label}
      </Button>
    );
  };
  /* The results tabs' Track button, right after Invite — the invite status
     tracker, greyed (never hidden) by the same rules as the Track tiles. */
  const resultsTrackAction = (kind: InviteKind) => {
    const blocked = kind === 'assessment'
      ? (!permissions.canViewAssessments ? 'You do not have permission to track assessment invites'
        : !features.assessment ? 'Assessments not enabled'
        : !hasAnyAssessment ? 'Create an assessment first'
        : !hasPublishedAssessment ? 'Publish the assessment first'
        : !hasAssessmentInviteSent ? 'Send at least one invite first' : null)
      : (!permissions.canViewAIInterviews ? 'You do not have permission to track AI interview invites'
        : !features.ai_interview ? 'AI Interviews not enabled'
        : !hasAnyAIInterview ? 'Create an AI interview first'
        : !hasLiveAIInterview ? 'Publish the AI interview first'
        : !hasAIInterviewInviteSent ? 'Send at least one invite first' : null);
    const busy = kind === 'interview' && resolvingTrackInvitesConfig;
    return (
      <Button
        variant="primary"
        size="sm"
        onClick={() => {
          if (blocked || busy) return;
          if (kind === 'assessment') handleTrackAssessmentInvites();
          else void handleTrackAIInterviewInvites();
        }}
        aria-haspopup="dialog"
        aria-disabled={!!blocked || busy || undefined}
        title={blocked ?? `Track ${kind === 'assessment' ? 'assessment' : 'AI interview'} invite status`}
        className={`whitespace-nowrap !h-9 !text-sm ${blocked ? 'opacity-60 cursor-not-allowed' : ''}`}
        icon={busy ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> : <Radar className="w-4 h-4" />}
      >
        Track
      </Button>
    );
  };
  /* Empty-state wording for the results tabs, by how far the job has got. */
  const resultsEmptyText = (kind: InviteKind) => {
    const noun = kind === 'assessment' ? 'assessment' : 'AI interview';
    const exists = kind === 'assessment' ? hasAnyAssessment : hasAnyAIInterview;
    const live = kind === 'assessment' ? hasPublishedAssessment : hasLiveAIInterview;
    const sent = kind === 'assessment' ? hasAssessmentInviteSent : hasAIInterviewInviteSent;
    if (!exists) return `No ${noun} for this job yet. Create one and invite candidates in a single step — results show up here as candidates finish.`;
    if (!live) return `Publish the ${noun} and invite candidates — results show up here as candidates finish.`;
    if (!sent) return `Nobody has been invited yet. Invite candidates and their results show up here as they finish.`;
    return `Invited candidates haven't finished yet. Results show up here once a candidate completes or is terminated.`;
  };

  /* AI Talent Match Results tab badge — holds the loading placeholder until
     the server's distinct-candidate total arrives, rather than showing an
     interim `sum(session.total_matches)` first. That sum double-counts a
     candidate matched across more than one session of this job, so it used
     to flash a higher number before dropping to the real, lower count —
     visibly "changing" right as the user opened the tab. Showing nothing
     until the real count is ready means the badge never has to correct
     itself. */
  const aiMatchBadgeCount = (loadingAiMatch || aiMatchTotal === null)
    ? null
    : aiMatchTotal;

  return (
    // overflow-x-clip, not overflow-x-hidden/overflow-y-auto: the latter pair
    // makes this <main> its own scroll container, but it never actually gets
    // height-bound enough to be what scrolls — the dashboard layout's own
    // overflow-y-auto div does. `position: sticky` resolves against the
    // NEAREST scroll container regardless of whether that container is the
    // one actually moving, so the breadcrumb was pinning to this <main> (which
    // never scrolls) while the real scrolling happened one level up — visibly
    // dragging the "stuck" breadcrumb away. `clip` doesn't establish a scroll
    // container at all, so the app's single real scroller is what sticky
    // resolves against, matching the working list pages (JobsListing, etc).
    <main className="tf-page">
      {rescoreReview.dialog}
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
      {/* Breadcrumb — must be a DIRECT child of the card so `sticky` has the
          card's full height to travel within. Nested inside a wrapper div it
          was boxed to its own height and could never actually stick. */}
      <PageBreadcrumb
        barRef={breadcrumbBarRef}
        items={jobBreadcrumbItems}
        className="mb-4 md:mb-6"
        // Previous / Next rides inside the breadcrumb bar instead of sitting on
        // its own row below it, so it stays reachable while the sticky crumb is
        // pinned. Uses the shared RecordPager rather than the hand-rolled grey
        // buttons this page used to carry — that was the one pager in the app
        // not in brand-blue.
        actions={
          <RecordPager
            currentIndex={currentIndex}
            totalCount={totalCount}
            onPrev={prevId ? () => router.push(jobHref(prevId)) : undefined}
            onNext={nextId ? () => router.push(jobHref(nextId)) : undefined}
          />
        }
      />
      <PageHelp id="jobDetails" title={PAGE_HELP.jobDetails.title} tips={PAGE_HELP.jobDetails.tips} className="mb-4" />
      <div className="mb-5">
        {/* Job Details Card — neutral card chrome matching the Job Openings
            master (gray border + subtle ring/shadow), not a brand-tinted card. */}
        <div className="tf-card p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
            {/* Icon disc + content, mirroring the master page header's
                leading brand-blue tile. */}
            <div className="flex flex-1 min-w-0 items-start gap-3">
              <div className="hidden sm:flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
                <Briefcase className="h-4 w-4 text-brand-blue" />
              </div>
              <div className="flex-1 min-w-0">
              {/* Row 1: JD ID + Job Title + Status */}
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {job.job_id && (
                  <span className="inline-flex items-center px-2 py-0.5 bg-brand-blue text-white rounded-md text-xs font-semibold font-mono tracking-wide">
                    {job.job_id}
                  </span>
                )}
                <h1 className="tf-page-title truncate">
                  <button
                    type="button"
                    onClick={handleShowOverview}
                    className="max-w-full cursor-pointer truncate rounded text-left align-baseline transition-colors hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                    aria-label="Show job overview"
                    title="Show job overview"
                  >
                    {job.title}
                  </button>
                </h1>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border whitespace-nowrap ${getStatusBadgeClass(getDisplayStatus(job.status, job.currentVersion))}`}>
                  {getDisplayStatus(job.status, job.currentVersion)}
                </span>
              </div>

              {/* Row 2: Location + Education + Employment Type + Work Mode + Posted Date + Posted By + Version */}
              <div className="flex flex-wrap items-center gap-1.5 tf-meta">
                {formatLocationGroups(job.locations, job.location).length > 0 && (
                  <>
                    {formatLocationGroups(job.locations, job.location).map((label) => (
                      <div key={label} className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-blue" />
                        <span>{label}</span>
                      </div>
                    ))}
                    <span className="text-gray-300">•</span>
                  </>
                )}

                {job.experience_level && (
                  <span className="inline-flex items-center px-2.5 py-1 bg-gray-100 dark:bg-slate-800 tf-meta rounded-md">
                    {formatJobExperienceBadge({
                      jobLevel: job.experience_level,
                      experienceText: job.experience,
                    })}
                  </span>
                )}

                {/* Education chip REMOVED 2026-08-21. Education is a requirement
                    line inside Must-Have / Nice-to-Have Additional Requirements and is
                    shown there only. It used to appear here AND as a Requirements tile
                    AND inside MHAR, so the same degree was on screen up to three times
                    and was graded twice by resume scoring. */}

                {job.employmentType && (
                  <>
                    <span className="inline-flex items-center px-2.5 py-1 bg-gray-100 dark:bg-slate-800 tf-meta rounded-md">
                      {job.employmentType === 'full_time' ? 'Full Time' :
                       job.employmentType === 'part_time' ? 'Part Time' :
                       job.employmentType === 'contract' ? 'Contract' :
                       job.employmentType === 'internship' ? 'Internship' :
                       job.employmentType === 'temporary' ? 'Temporary' :
                       job.employmentType}
                    </span>
                  </>
                )}

                {job.workMode && (
                  <>
                    <span className="inline-flex items-center px-2.5 py-1 bg-gray-100 dark:bg-slate-800 tf-meta rounded-md">
                      {job.workMode === 'onsite' ? 'On-site' :
                       job.workMode === 'remote' ? 'Remote' :
                       job.workMode === 'hybrid' ? 'Hybrid' :
                       job.workMode === 'field_based' ? 'Field-based' :
                       job.workMode}
                    </span>
                  </>
                )}

                {(job.salaryMin || job.salaryMax) && (
                  <span className="inline-flex items-center px-2.5 py-1 bg-success-subtle text-success rounded-md text-xs font-medium">
                    {formatSalaryRange({
                      min: job.salaryMin,
                      max: job.salaryMax,
                      currency: job.salaryCurrency,
                    })}
                    {job.compensationType ? ` / ${job.compensationType}` : ''}
                  </span>
                )}

                {(job.location || job.employmentType || job.workMode || job.salaryMin || job.salaryMax) && (
                  <span className="text-gray-300">•</span>
                )}

                {/* Posted / By / Last Updated — bold label + lighter value, no
                    icons, matching the Job Openings card meta hierarchy
                    (JobOpeningSummary's MetaLabelValue). The bullets between the
                    three were dropped: the label weight is what now separates
                    them, exactly as on the master card. */}
                {/* Created (never moved by publishing) always, Posted only once
                    published — the same pair, order and date format as the Job
                    Openings card. */}
                <span className="inline-flex items-center gap-1">
                  <span className="font-medium text-gray-700 dark:text-slate-300">Created:</span>
                  <span className="font-normal text-gray-500 dark:text-slate-400">{job.created_at ? formatISTDate(job.created_at) : 'N/A'}</span>
                </span>
                {getPublishedDate(job) && (
                  <span className="inline-flex items-center gap-1">
                    <span className="font-medium text-gray-700 dark:text-slate-300">Posted:</span>
                    <span className="font-normal text-gray-500 dark:text-slate-400">{formatISTDate(getPublishedDate(job))}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <span className="font-medium text-gray-700 dark:text-slate-300">By:</span>
                  <span className="font-normal text-gray-500 dark:text-slate-400">{job.postedBy || 'Unknown'}</span>
                </span>
                {job.updated_at && (
                  <span className="inline-flex items-center gap-1">
                    <span className="font-medium text-gray-700 dark:text-slate-300">Last Updated:</span>
                    <span className="font-normal text-gray-500 dark:text-slate-400">{formatLastUpdated(job.updated_at)}</span>
                  </span>
                )}
                <span className="text-gray-300">•</span>

                {/* Version Badge — the deep brand orange (--brand-orange-deep,
                    globals.css); white text on it reads clearly. Its menu's
                    "Selected" chip is the same orange, tinted. */}
                {job.versionNumber && job.versionNumber > 0 ? (
                  <div className="relative" ref={versionMenuRef}>
                    <button
                      type="button"
                      onClick={toggleVersionMenu}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-orange-deep text-white rounded-full text-xs font-medium hover:bg-brand-orange-deep/90 transition-colors"
                      aria-label={`Select job version, currently v${job.versionNumber}.0`}
                      aria-haspopup="menu"
                      aria-expanded={showVersionMenu}
                    >
                      v{job.versionNumber}.0
                      <ChevronDown className={`w-3 h-3 transition-transform ${showVersionMenu ? 'rotate-180' : ''}`} />
                    </button>

                    {showVersionMenu && (
                      <div
                        role="menu"
                        aria-label="Available job versions"
                        style={{ left: versionMenuShift }}
                        className="absolute left-0 top-full mt-2 w-56 max-w-[calc(100vw-1.5rem)] max-h-72 overflow-y-auto bg-white dark:bg-slate-900 rounded-lg shadow-lg border border-gray-200 dark:border-slate-700 py-1 z-50"
                      >
                        {versionMenuLoading ? (
                          <VersionMenuSkeleton label="Loading job versions" />
                        ) : versionMenuError ? (
                          <div className="px-3 py-3 tf-error">
                            {versionMenuError}
                          </div>
                        ) : sortedLineageVersions.length === 0 ? (
                          <div className="px-3 py-3 tf-meta">
                            No versions available
                          </div>
                        ) : (
                          sortedLineageVersions.map((version) => {
                            const isCurrentVersion = version.id === job.id;
                            return (
                              <button
                                key={version.id}
                                type="button"
                                role="menuitem"
                                disabled={isCurrentVersion}
                                onClick={() => handleVersionSelect(version)}
                                className={`w-full px-3 py-2 text-left transition-colors ${isCurrentVersion ? 'bg-brand-blue/5 cursor-default' : 'hover:bg-brand-blue/5'}`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="tf-caption">
                                    v{version.version_number ?? 1}.0
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <span className="tf-badge tf-micro-hint bg-gray-100 dark:bg-slate-800 capitalize">
                                      {version.status}
                                    </span>
                                    {isCurrentVersion ? (
                                      <span className="tf-badge text-2xs bg-brand-orange/10 text-brand-orange-deep dark:bg-brand-orange/20 dark:text-brand-orange">
                                        Selected
                                      </span>
                                    ) : version.is_latest_version ? (
                                      <span className="tf-badge text-2xs bg-success-subtle text-success">
                                        Latest
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="tf-micro-hint truncate">
                                  {version.job_id || version.title}
                                  {version.published_at ? ` • ${formatToIST(version.published_at)}` : ''}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="tf-badge bg-brand-orange-deep text-white">
                    v1.0
                  </span>
                )}
              </div>
              </div>
            </div>

            {/* Below lg the header stacks (flex-col), so this group is its last
                row: self-end puts Edit / Disable / Archive in the card's
                bottom-right corner. The ml-6 gap is only for the lg row layout,
                where it separates the group from the job info beside it — below
                lg it indented the icons off the left edge instead. */}
            <div className="flex items-center gap-3 self-end lg:self-auto lg:ml-6">
            {/* AI Talent Match Button - COMMENTED OUT (gated by aiTalentMatchAvailable) */}
            {false && aiTalentMatchAvailable && (job.status !== 'Disabled' ? (
              <button
                onClick={handleAITalentMatch}
                className="flex items-center gap-2 px-4 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-800 transition-colors shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                AI Talent Match
              </button>
            ) : (
              <button
                disabled
                className="flex items-center gap-2 px-4 py-2 bg-gray-300 text-gray-500 rounded-md cursor-not-allowed shadow-sm"
                aria-label="AI Talent Match is not available for disabled JDs" title="AI Talent Match is not available for disabled JDs"
              >
                <Sparkles className="w-4 h-4" />
                AI Talent Match
              </button>
            ))}

            {/* <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowAddApplicantsMenu(!showAddApplicantsMenu)}
                className="flex items-center gap-2 px-4 py-2 bg-success text-white rounded-md hover:bg-success transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Add Applicants
                <ChevronDown className="w-4 h-4" />
              </button>

              {showAddApplicantsMenu && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                  <button
                    onClick={handleAddApplications}
                    className="w-full px-4 py-2.5 text-left hover:bg-gray-50 transition-colors flex items-center gap-3"
                  >
                    <Upload className="w-4 h-4 text-gray-600" />
                    <div>
                      <div className="tf-body">Add Applications</div>
                      <div className="tf-meta">Upload new resumes</div>
                    </div>
                  </button>
                  <div className="border-t border-gray-100 my-1"></div>
                  <button
                    onClick={handleSelectApplicants}
                    className="w-full px-4 py-2.5 text-left hover:bg-gray-50 transition-colors flex items-center gap-3"
                  >
                    <UserCheck className="w-4 h-4 text-gray-600" />
                    <div>
                      <div className="tf-body">Select Applicants</div>
                      <div className="tf-meta">Choose from existing resumes</div>
                    </div>
                  </button>
                </div>
              )}
            </div> */}

            {/* JD13: Usage Status Info Banner - COMMENTED OUT */}
            {false && job.status === 'Published' && job.usageStatus?.is_used && (
              <div className="bg-warning-subtle border border-warning-line text-warning-strong px-3 py-2 rounded-lg text-sm flex items-center gap-2">
                <Ban className="w-4 h-4 flex-shrink-0" />
                <span>
                  This JD is in use ({job.usageStatus.usage.total_usage_count} {job.usageStatus.usage.total_usage_count === 1 ? 'usage' : 'usages'}) and cannot be edited.
                </span>
              </div>
            )}

            {/* Edit — published JDs only. Deliberately NOT disabled when the JD
                is in use: the point of the click is to explain *why* it cannot
                be edited, naming the modules holding it. The page owns that
                check (it re-reads usage status live) and this only asks.

                The one exception is `editDisabled`, which the host sets when
                the JD may not be edited at all and there is nothing a click
                could usefully offer — an earlier version of its lineage, where
                only the latest is editable. Then the button is genuinely
                disabled and the reason is a hover tooltip instead of a
                post-click modal. The tooltip's handlers sit on the wrapper, not
                the button, so they still fire over a disabled control. */}
            {/* Edit / Disable / Archive, icon-only.
                Every one of them carries an `aria-label` AND a `title`: with the
                caption gone the icon is the only thing naming the action, so a
                screen reader and a hover both have to be able to recover it.

                Disable and Archive are new HERE — their handlers existed and the
                host had always passed `onDisable` / `onArchive`, but this page
                rendered no control for either, so the only way to reach them was
                the job list's row menu. The host gates both on permission by
                passing `undefined`, which is why the render test is simply
                whether the prop is there. */}
            {job.status === 'Published' && (
              <div className="flex items-center gap-2">
                {onEdit && (
                  editLocked ? (
                    <IconButton bare label="Edit this JD" tooltip="You do not have permission to edit job descriptions"
                      type="button"
                      aria-disabled="true"
                      onClick={() => { /* locked: tooltip only */ }}
                      className={`${JOB_ICON_ACTION_BASE} !bg-gray-50 dark:!bg-slate-800 text-gray-400 dark:text-slate-500 !border-gray-200 dark:!border-slate-700 cursor-not-allowed opacity-60`}
                    >
                      <Edit className="w-4 h-4" />
                    </IconButton>
                  ) : editDisabled ? (
                    <Tooltip content={editDisabledReason} position="bottom">
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className={`${JOB_ICON_ACTION_BASE} !bg-gray-50 dark:!bg-slate-800 text-gray-400 dark:text-slate-500 !border-gray-200 dark:!border-slate-700 cursor-not-allowed`}
                        aria-label={editDisabledReason || 'Editing is not available for this JD'}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  ) : (
                    <IconButton bare label="Edit this JD"
                      onClick={handleEdit}
                      className={`${JOB_ICON_ACTION_BASE} ${JOB_ICON_ACTION_EDIT}`}
                    >
                      <Edit className="w-4 h-4" />
                    </IconButton>
                  )
                )}

                {/* Orange, matching the job list's Disable menu item — it takes
                    the JD out of service, so it should not look like the
                    neutral pair either side of it. */}
                {onDisable && (
                  <IconButton bare label="Disable this JD" tooltip={disableLocked ? 'You do not have permission to disable job descriptions' : 'Disable this JD'}
                    onClick={() => { if (!disableLocked) handleDisable(); }}
                    aria-disabled={disableLocked || undefined}
                    className={
                      disableLocked
                        ? `${JOB_ICON_ACTION_BASE} !bg-gray-50 dark:!bg-slate-800 text-gray-400 dark:text-slate-500 !border-gray-200 dark:!border-slate-700 cursor-not-allowed opacity-60`
                        : `${JOB_ICON_ACTION_BASE} ${JOB_ICON_ACTION_DISABLE}`
                    }
                  >
                    <Ban className="w-4 h-4" />
                  </IconButton>
                )}

                {onArchive && (
                  <IconButton bare label="Archive this JD" tooltip={archiveLocked ? 'You do not have permission to archive job descriptions' : 'Archive this JD'}
                    onClick={() => { if (!archiveLocked) handleArchive(); }}
                    aria-disabled={archiveLocked || undefined}
                    className={
                      archiveLocked
                        ? `${JOB_ICON_ACTION_BASE} !bg-gray-50 dark:!bg-slate-800 text-gray-400 dark:text-slate-500 !border-gray-200 dark:!border-slate-700 cursor-not-allowed opacity-60`
                        : `${JOB_ICON_ACTION_BASE} ${JOB_ICON_ACTION_ARCHIVE}`
                    }
                  >
                    <Archive className="w-4 h-4" />
                  </IconButton>
                )}
              </div>
            )}

            {/* JD15: Action Buttons - For Disabled jobs */}
            {job.status === 'Disabled' && (
              <div className="flex items-center gap-2">
                {onEnable && (
                  <Button
                    variant="secondary"
                    onClick={() => { if (!disableLocked) onEnable(job); }}
                    aria-disabled={disableLocked || undefined}
                    className={`${JOB_RESTORE_ACTION} ${(disableLocked ? 'opacity-60 cursor-not-allowed' : undefined) ?? ''} disabled:opacity-50`}
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    aria-label="Re-enable this JD"
                    title={disableLocked ? 'You do not have permission to re-enable job descriptions' : 'Re-enable this JD'}
                  >
                    Re-enable JD
                  </Button>
                )}
              </div>
            )}

            {job.status === 'Archived' && (
              <div className="flex items-center gap-2">
                {onUnarchive && (
                  <Button
                    variant="secondary"
                    // Same lock as Archive (2026-11-10): it had none, so Viewer saw it enabled.
                    onClick={() => { if (!archiveLocked) onUnarchive(job); }}
                    aria-disabled={archiveLocked || undefined}
                    className={`${JOB_RESTORE_ACTION} ${archiveLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                    title={archiveLocked ? 'You do not have permission to unarchive job descriptions' : 'Unarchive this JD'}
                    icon={<RefreshCw className="w-4 h-4" />}
                  >
                    Unarchive
                  </Button>
                )}
                {false && onDelete && (
                  <IconButton bare label="Delete Job"
                    onClick={handleDelete}
                    className="p-2 text-destructive hover:text-destructive hover:bg-destructive-subtle rounded-lg transition-all"
                  >
                    <Trash2 className="w-5 h-5" />
                  </IconButton>
                )}
              </div>
            )}
          </div>
        </div>
          {/* Disabled / Archived job: the foot of the job card says what still
              works and what is off — the Resume Scoring page's notice, in brand
              orange. */}
          {jobInactive && (
            <div role="status" className="mt-3 sm:mt-4 flex items-start gap-2.5 rounded-xl bg-brand-orange/10 px-3 sm:px-4 py-2.5 ring-1 ring-brand-orange/20">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange-deep" aria-hidden="true" />
              <p className="min-w-0 text-sm text-brand-orange-deep leading-relaxed">
                {job.status === 'Archived' ? (
                  <>This job is <strong>archived</strong>. It is kept for reference — its scored resumes, assessments, AI interviews and results can still be viewed and exported, but AI Talent Match, scoring new resumes, and creating or sending assessments and AI interviews are turned off.</>
                ) : (
                  <>This job is <strong>disabled</strong>. Its scored resumes, assessments, AI interviews and results can still be viewed and exported, but AI Talent Match, scoring new resumes, and creating or sending assessments and AI interviews are turned off.</>
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Tab Navigation — sticky, pinned flush under the sticky breadcrumb at
          its MEASURED height (tabBarTop). z-20 keeps it under the crumb bar
          (z-30) and over the page content scrolling beneath it. */}
      <div
        ref={setTabCardEl}
        style={{ top: tabBarTop }}
        /* pb-2 only on Overview: that tab has no toolbar row below the tabs, so
           without it the underline track would sit flush against the card's
           bottom border (reading as a doubled border at the rounded corners).
           Result tabs already get this breathing room from the toolbar slot.
           Phones / tablets (below lg): on Overview this card and the job
           description card below join into ONE card — the tab track becomes the
           divider — the way the result tabs' toolbar sits inside this card. */
        className={`sticky z-20 mb-5 bg-white dark:bg-slate-900 rounded-xl border border-gray-300 dark:border-slate-700 ring-1 ring-black/[0.02] dark:ring-white/[0.02] shadow-sm shadow-brand-blue/5${activeTab === 'overview' ? ' pb-2 max-lg:mb-0 max-lg:pb-0 max-lg:rounded-b-none max-lg:border-b-0 max-lg:shadow-none' : ''}`}
      >
        {/* Underline tabs. The border-b "track" is on this NON-scrolling outer
            div; the inner div is the horizontal scroll container (scrollbar-hide,
            no border of its own) pulled up 1px via -mb-px so each active tab's
            border-b-2 overlaps the track. Keeping the border OFF the scroll
            container removes the stray 1px vertical scrollbar overflow-x would
            otherwise force (overflow-x:auto makes the browser compute
            overflow-y:auto, and the tabs were 1px taller than the row). */}
        <div className="border-b border-gray-200 dark:border-slate-700">
          <div data-sliding-tabs className="relative flex items-center gap-1 px-2 sm:px-3 -mb-px overflow-x-auto scrollbar-hide">
          <button
            onClick={() => setActiveTab('overview')}
            className={detailTabClass(activeTab === 'overview')}
          >
            {/* Tab icons carry no colour of their own — lucide draws in
                `currentColor`, so each one inherits its tab's active, idle or
                disabled text colour and cannot fall out of step with it. */}
            <FileText className="w-4 h-4" />
            Overview
          </button>
          {(
            <button
              onClick={() => !aiMatchPlanLocked && setActiveTab('ai-talent-match')}
              disabled={aiMatchPlanLocked}
              aria-disabled={aiMatchPlanLocked || undefined}
              title={aiMatchPlanLocked ? PLAN_LOCKED_MESSAGE : undefined}
              className={detailTabClass(activeTab === 'ai-talent-match', aiMatchPlanLocked)}
            >
              <Users className="w-4 h-4" />
              AI Talent Match Results
              <span className={detailTabBadge(activeTab === 'ai-talent-match')}>
                {/* Null while sessions are listing or the per-session dedup
                    fetch is still running — see aiMatchBadgeCount above. */}
                {aiMatchPlanLocked ? (
                  <Lock className="inline-block w-3 h-3 align-middle" aria-label="Not in plan" />
                ) : aiMatchBadgeCount === null ? (
                  <span className="inline-block h-3 w-4 rounded bg-current opacity-30 animate-pulse align-middle" aria-label="Loading count" />
                ) : (
                  aiMatchBadgeCount
                )}
              </span>
            </button>
          )}
          {(
            <button
              onClick={() => !scoringPlanLocked && handleShowScoredResumes()}
              disabled={scoringPlanLocked}
              aria-disabled={scoringPlanLocked || undefined}
              title={scoringPlanLocked ? PLAN_LOCKED_MESSAGE : undefined}
              className={detailTabClass(activeTab === 'scored-resumes', scoringPlanLocked)}
            >
              <ClipboardList className="w-4 h-4" />
              Scored Resumes
              <span className={detailTabBadge(activeTab === 'scored-resumes')}>
                {/* Placeholder, not a provisional 0, until the first fetch settles. */}
                {scoringPlanLocked ? (
                  <Lock className="inline-block w-3 h-3 align-middle" aria-label="Not in plan" />
                ) : !scoredResumesLoaded ? (
                  <span className="inline-block h-3 w-4 rounded bg-current opacity-30 animate-pulse align-middle" aria-label="Loading count" />
                ) : (
                  scoredResumesStats.total
                )}
              </span>
            </button>
          )}
          {(
            /* Always opens (plan lock aside), results or not: with none yet
               the tab says why and offers the invite popup, which can also
               create the assessment. */
            <button
              onClick={() => !assessmentPlanLocked && setActiveTab('assessment-results')}
              disabled={assessmentPlanLocked}
              title={assessmentPlanLocked ? PLAN_LOCKED_MESSAGE : undefined}
              className={detailTabClass(activeTab === 'assessment-results', assessmentPlanLocked)}
            >
              <BarChart3 className="w-4 h-4" />
              Assessments Results
              <span className={detailTabBadge(activeTab === 'assessment-results')}>
                {assessmentPlanLocked ? (
                  <Lock className="inline-block w-3 h-3 align-middle" aria-label="Not in plan" />
                ) : (assessmentTableTotal ?? assessmentResultTotal) === null ? (
                  <span className="inline-block h-3 w-4 rounded bg-current opacity-30 animate-pulse align-middle" aria-label="Loading count" />
                ) : (
                  assessmentTableTotal ?? assessmentResultTotal
                )}
              </span>
            </button>
          )}
          {(aiInterviewPlanLocked || features.ai_interview) && (
            /* Same rule as the assessment results tab: opens with or without
               results. Without the view permission the tab stays visible but
               greyed out (tooltip only). */
            <button
              onClick={() => !aiInterviewPlanLocked && permissions.canViewAIInterviews && handleShowAIInterviewResults()}
              disabled={aiInterviewPlanLocked}
              aria-disabled={aiInterviewPlanLocked || !permissions.canViewAIInterviews || undefined}
              title={
                aiInterviewPlanLocked
                  ? PLAN_LOCKED_MESSAGE
                  : !permissions.canViewAIInterviews
                  ? 'You do not have permission to view AI interview results'
                  : undefined
              }
              className={detailTabClass(activeTab === 'ai-interview-results', aiInterviewPlanLocked || !permissions.canViewAIInterviews)}
            >
              <MessageSquare className="w-4 h-4" />
              AI Interview Result
              <span className={detailTabBadge(activeTab === 'ai-interview-results')}>
                {aiInterviewPlanLocked ? (
                  <Lock className="inline-block w-3 h-3 align-middle" aria-label="Not in plan" />
                ) : (aiInterviewTableTotal ?? aiInterviewResultTotal) === null ? (
                  <span className="inline-block h-3 w-4 rounded bg-current opacity-30 animate-pulse align-middle" aria-label="Loading count" />
                ) : (
                  aiInterviewTableTotal ?? aiInterviewResultTotal
                )}
              </span>
            </button>
          )}
            <SlidingTabIndicator activeKey={activeTab} activeSelector=".tf-tab-line-active" className="" />
          </div>
        </div>

        {/* Toolbar slot — each result tab portals its search / dropdown / filter
            row in here, so the controls render as the SECOND ROW of this tab
            card (directly under the tabs) rather than as a detached panel below
            it. Only present off Overview (which has no toolbar). `overflow-
            visible` lets the Select All / Sort / More-Filters dropdowns escape
            the card; `empty:hidden` drops the divider until a tab fills it. */}
        {activeTab !== 'overview' && (
          <div
            ref={setTabToolbarSlot}
            /* px-3 sm:px-4 insets BOTH the toolbar row and the More Filters
               panel ~16px from the card's side borders (matching the Job
               Openings master's p-4), so the filter inputs no longer sit flush
               against the card edge. */
            className="tf-tab-toolbar relative px-3 sm:px-4 pt-3 overflow-visible empty:hidden"
          />
        )}
      </div>

      {activeTab === 'overview' && (
      <div ref={overviewSectionRef} className="grid grid-cols-1 lg:grid-cols-12 gap-5 scroll-mt-5">
        {/* Left Column - Job Details. tf-justify-mobile (globals.css):
            every Overview section's text is justified on phones. */}
        <div className="lg:col-span-8 space-y-5 tf-justify-mobile">
          {/* Complete Job Description. Below lg it continues the tab card above
              (square top corners, no top border) so the two read as one card. */}
          <div className="tf-card overflow-hidden max-lg:rounded-t-none max-lg:border-t-0">
            {/* JD Header - COMMENTED OUT
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100 px-8 py-6">
              <div className="flex items-start justify-between mb-2">
                <h1 className="tf-page-title">{job.title}</h1>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg shadow-sm">
                  <History className="w-4 h-4" />
                  <span className="text-sm font-medium">
                    Version {job.versionNumber && job.versionNumber > 0 ? `${job.versionNumber}.0` : '1.0'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 tf-body-secondary">
                {job.department && (
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span>{job.department}</span>
                  </div>
                )}
                {formatLocationGroups(job.locations, job.location).map((label) => (
                <div key={label} className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-brand-blue" />
                  <span>{label}</span>
                </div>
                ))}
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>Posted {job.postedDate
                    ? (() => {
                        const postedDate = new Date(job.postedDate);
                        const now = new Date();
                        const diffMs = now.getTime() - postedDate.getTime();
                        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                        if (diffDays === 0) return 'today';
                        if (diffDays === 1) return '1 day ago';
                        return `${diffDays} days ago`;
                      })()
                    : 'N/A'}</span>
                </div>
              </div>
            </div>
            */}

            <div className="p-4 sm:p-5">
              <div className="space-y-4 sm:space-y-5">
                {job.description ? (
                  <div>
                    <div className="markdown-content prose prose-sm max-w-none text-gray-700 dark:text-slate-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={NEW_TAB_LINK_COMPONENTS}>{job.description
                        .replace(/#+\s*Certifications[\s\S]*?(?=\n#|\n\n#|$)/gi, (match) =>
                          match.toLowerCase().includes('none') || match.toLowerCase().includes('not required') || match.toLowerCase().includes('n/a') || match.trim().match(/^#+\s*Certifications\s*$/i) ? '' : match
                        )
                        .replace(/\*\*Certifications\*\*[:\s]*(?:None|None required|N\/A|Not required)\.?\s*/gi, '')
                        .replace(/Certifications[:\s]*(?:None|None required|N\/A|Not required)\.?\s*/gi, '')
                      }</ReactMarkdown>
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-500 dark:text-slate-500 italic text-center py-8">
                    No job description provided
                  </div>
                )}


                {false && (job.salaryMin || job.salaryMax) && (
                  <div>
                    <h2 className="tf-section-title mb-4">
                      Compensation
                    </h2>
                    <div className="h-px bg-gray-200 mb-4"></div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-lg text-gray-900 flex items-baseline gap-2 flex-wrap">
                        <span className="font-semibold">
                          {job.salaryMin && (
                            <span>₹{Math.round(Number(job.salaryMin)).toLocaleString('en-IN')}</span>
                          )}
                          {job.salaryMin && job.salaryMax && <span> - </span>}
                          {job.salaryMax && (
                            <span>₹{Math.round(Number(job.salaryMax)).toLocaleString('en-IN')}</span>
                          )}
                        </span>
                        {job.compensationType && (
                          <span className="tf-body-muted">
                            / {job.compensationType === 'yearly' ? 'year' :
                               job.compensationType === 'monthly' ? 'month' :
                               job.compensationType === 'hourly' ? 'hour' :
                               job.compensationType === 'daily' ? 'day' : job.compensationType}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>

          {/* Internal Recruiter Notes & Assessment Guidance - Side by Side.
              One column below `sm`, as in JDOverviewSections: two ~160px
              cards on a phone broke their headings across lines. */}
          <div className="tf-grid-2">
            <div className="tf-card p-4">
              <h3 className="tf-row-name mb-3">Internal Recruiter Notes</h3>
              <div className="tf-body-secondary space-y-2">
                {job.internalRecruiterComments && job.internalRecruiterComments.length > 0 ? (
                  <ul className="list-disc list-inside space-y-1">
                    {job.internalRecruiterComments.map((note, index) => (
                      <li key={index}>{note}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-500 dark:text-slate-500 italic">No internal notes added</p>
                )}
              </div>
            </div>

            {/* Assessment Guidance — greyed out (not hidden) when the plan lacks assessments */}
            {(
              <div
                title={assessmentPlanLocked ? PLAN_LOCKED_MESSAGE : undefined}
                aria-disabled={assessmentPlanLocked || undefined}
                className={`${assessmentPlanLocked ? 'opacity-60 cursor-not-allowed ' : ''}bg-white dark:bg-slate-900 rounded-xl border border-gray-300 dark:border-slate-700 ring-1 ring-black/[0.02] dark:ring-white/[0.02] shadow-sm shadow-brand-blue/5 p-4`}>
                <h3 className="tf-row-name mb-3">Assessment Guidance</h3>
                <div className="tf-body-secondary">
                  {job.assessmentGuidance ? (
                    <p className="whitespace-pre-wrap">{job.assessmentGuidance}</p>
                  ) : (
                    <p className="text-gray-500 dark:text-slate-500 italic">No assessment guidance provided</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Extracted Data Summary - the JD wizard Review step's format, shared
              with every surface that shows it (components/jobs/ExtractedDataSummary).
              JD22 - Additional Details is shown inside it, not as its own card. */}
          {(hasAnyExtractedData || job.additionalDetails) && (
            <ExtractedDataSummary
              mustHaveSkills={mustHaveSkills}
              niceToHaveSkills={niceToHaveSkills}
              mustHaveComments={mustHaveComments}
              niceToHaveComments={niceToHaveComments}
              experience={job.experience}
              experienceLevelOnly={job.experience ? null : formatExperienceLevelName(job.experience_level)}
              experienceNote={requirementLabel(job.experienceMandatory)}
              industry={job.industry_type ? prettifyCode(job.industry_type) : null}
              industryNote={job.industry_type ? criterionScoringLabel(job.industry_type, job.industryMandatory, { isIndustry: true }) : undefined}
              location={job.location}
              locations={job.locations}
              locationNote={job.location ? criterionScoringLabel(job.location, job.locationMandatory) : undefined}
              employmentType={employmentTypeLabel(job.employmentType)}
              workMode={workModeLabel(job.workMode)}
              scoring={{
                allowOverqualified: job.allowOverqualified,
                jobHoppingEnabled: job.jobHoppingEnabled,
                overqualifiedNoNote: 'Experience more than 3 years above the maximum fails Experience',
              }}
              aiExtracted={job.creation_method === 'ai_generated'}
              additionalDetails={job.additionalDetails}
            />
          )}
        </div>

        {/* Right Column - Actions & Activity. Sticky on lg+ only; `top` comes
            from rightColumnTop (see its comment) — no max-height/overflow here,
            since overflow-y:auto also forces overflow-x to auto and that is
            what produced the stray inner scrollbars. self-start stops the grid
            stretching it to the left column's height, which would leave it
            nothing to stick within. min-w-0 keeps wide content from pushing
            the grid track past its 4/12. Below lg it stacks as before. */}
        <div
          ref={rightColumnRef}
          className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:self-start"
          style={rightColumnTop !== undefined ? { top: rightColumnTop } : undefined}
        >
          <div className="tf-card p-4">
            <QuickActionHeader
              icon={<Zap className="w-4 h-4" />}
              title="Quick Actions"
              accent="blue"
              open={openActionGroups.actions}
              onToggle={() => toggleActionGroup('actions')}
              controls="quick-actions-panel"
            />

            <QuickActionPanel
              id="quick-actions-panel"
              open={openActionGroups.actions}
              className="rounded-lg border border-gray-200 dark:border-slate-700 divide-y divide-gray-100 dark:divide-slate-800"
            >
              {/* 1. View JD History — always shown; greyed out (tooltip only)
                  without permission. Permission-gated actions are never hidden. */}
              <QuickActionRow
                icon={<History className="w-4 h-4" />}
                label="View JD History"
                onClick={() => { if (permissions.canReadJD) setShowJDHistory(true); }}
                disabled={!permissions.canReadJD}
                disabledTooltip="You do not have permission to view JD history"
              />

              <QuickActionRow
                icon={<Users className="w-4 h-4" />}
                label="AI Talent Match"
                onClick={() => { if (permissions.canRunAiMatch) handleAITalentMatch(); }}
                planLocked={aiMatchPlanLocked}
                disabled={!permissions.canRunAiMatch || !features.ai_talent_match || jobInactive}
                disabledTooltip={
                  !permissions.canRunAiMatch
                    ? 'You do not have permission to run AI Talent Match'
                    : !features.ai_talent_match
                      ? 'AI Match not enabled'
                      : jobInactiveReason
                }
              />

              <QuickActionRow
                icon={<ClipboardList className="w-4 h-4" />}
                label="Score Resumes"
                onClick={() => { if (permissions.canRunScoring) setShowSelectSourceModal(true); }}
                planLocked={scoringPlanLocked}
                disabled={!permissions.canRunScoring || jobInactive}
                disabledTooltip={
                  !permissions.canRunScoring
                    ? 'You do not have permission to score resumes'
                    : jobInactiveReason
                }
              />
            </QuickActionPanel>

            {/* Assessment — Create / Send, Track and Result in one row. The AI
                Interview group below mirrors it, on its own accent. Always
                shown; tiles the user lacks permission for are greyed out. */}
            {(
              <div className="pt-4 mt-4 border-t border-gray-100 dark:border-slate-800">
                <QuickActionHeader
                  icon={<ClipboardList className="w-4 h-4" />}
                  title="Assessment"
                  accent="cyan"
                  open={openActionGroups.assessment}
                  onToggle={() => toggleActionGroup('assessment')}
                  controls="quick-actions-assessment-panel"
                />
                <QuickActionPanel
                  id="quick-actions-assessment-panel"
                  open={openActionGroups.assessment}
                  className="grid grid-cols-4 gap-2"
                >
                  {/* Permission-gated tiles stay visible, greyed out with a
                      tooltip, when the user lacks the permission. */}
                  {/* Create / Send Assessment — the popup creates, publishes
                      and sends versions in place, so one tile covers both. */}
                  <div className="contents">
                    <QuickActionTile
                      icon={<UserPlus className="w-4 h-4" />}
                      label="Create / Send"
                      accent="cyan"
                      planLocked={assessmentPlanLocked}
                      onClick={() => openCreateSendFromTile('assessment')}
                      disabled={!permissions.canCreateAssessments || !features.assessment || jobInactive}
                      disabledTooltip={
                        !permissions.canCreateAssessments
                          ? 'You do not have permission to create or send assessments'
                          : !features.assessment
                            ? 'Assessments not enabled'
                            : jobInactiveReason
                      }
                    />
                  </div>

                  {(
                    <>
                      <QuickActionTile
                        icon={<Users className="w-4 h-4" />}
                        label="Track"
                        accent="cyan"
                        planLocked={assessmentPlanLocked}
                        onClick={handleTrackAssessmentInvites}
                        disabled={!permissions.canViewAssessments || !features.assessment || !hasAssessmentInviteSent}
                        disabledTooltip={
                          !permissions.canViewAssessments
                            ? 'You do not have permission to track assessment invites'
                            : !features.assessment
                            ? 'Assessments not enabled'
                            : !hasAnyAssessment
                              ? 'Create an assessment first'
                              : !hasPublishedAssessment
                                ? 'Publish the assessment first'
                                : 'Send at least one invite first'
                        }
                      />

                      {/* Opens the results tab with or without results — with
                          none yet, the tab offers the invite popup. */}
                      <QuickActionTile
                        icon={<BarChart className="w-4 h-4" />}
                        label="Result"
                        accent="cyan"
                        planLocked={assessmentPlanLocked}
                        onClick={handleAssessmentStatus}
                        disabled={!permissions.canViewAssessments || !features.assessment}
                        disabledTooltip={
                          !permissions.canViewAssessments
                            ? 'You do not have permission to view assessment results'
                            : 'Assessments not enabled'
                        }
                      />

                      {/* Version history — was the icon on the section heading. */}
                      <QuickActionTile
                        icon={<History className="w-4 h-4" />}
                        label="History"
                        accent="cyan"
                        planLocked={assessmentPlanLocked}
                        onClick={() => setShowAssessmentVersionHistory(true)}
                        disabled={!permissions.canCreateAssessments && !permissions.canViewAssessments}
                        disabledTooltip="You do not have permission to view assessment version history"
                      />
                    </>
                  )}
                </QuickActionPanel>
              </div>
            )}

            {/* Always shown; tiles the user lacks permission for are greyed out. */}
            {(
              <div className="pt-4 mt-4 border-t border-gray-100 dark:border-slate-800">
                <QuickActionHeader
                  icon={<Video className="w-4 h-4" />}
                  title="AI Interview"
                  accent="orange"
                  open={openActionGroups.aiInterview}
                  onToggle={() => toggleActionGroup('aiInterview')}
                  controls="quick-actions-ai-interview-panel"
                />
                <QuickActionPanel
                  id="quick-actions-ai-interview-panel"
                  open={openActionGroups.aiInterview}
                  className="grid grid-cols-4 gap-2"
                >
                  <div className="contents">
                    <QuickActionTile
                      icon={<UserPlus className="w-4 h-4" />}
                      label="Create / Send"
                      accent="orange"
                      planLocked={aiInterviewPlanLocked}
                      onClick={() => openCreateSendFromTile('interview')}
                      disabled={
                        (!permissions.canCreateAIInterviews && !permissions.canShareAIInterviews)
                        || !features.ai_interview
                        || jobInactive
                      }
                      disabledTooltip={
                        !permissions.canCreateAIInterviews && !permissions.canShareAIInterviews
                          ? 'You do not have permission to create or send AI interviews'
                          : !features.ai_interview
                            ? 'AI Interviews not enabled'
                            : jobInactiveReason
                      }
                    />
                  </div>

                  {(
                    <>
                      <QuickActionTile
                        icon={<Users className="w-4 h-4" />}
                        label="Track"
                        accent="orange"
                      planLocked={aiInterviewPlanLocked}
                        onClick={handleTrackAIInterviewInvites}
                        loading={resolvingTrackInvitesConfig}
                        disabled={!permissions.canViewAIInterviews || !features.ai_interview || !hasAIInterviewInviteSent}
                        disabledTooltip={
                          !permissions.canViewAIInterviews
                            ? 'You do not have permission to track AI interview invites'
                            : !features.ai_interview
                            ? 'AI Interviews not enabled'
                            : !hasAnyAIInterview
                              ? 'Create an AI interview first'
                              : !hasLiveAIInterview
                                ? 'Publish the AI interview first'
                                : 'Send at least one invite first'
                        }
                      />

                      <QuickActionTile
                        icon={<BarChart className="w-4 h-4" />}
                        label="Result"
                        accent="orange"
                      planLocked={aiInterviewPlanLocked}
                        onClick={handleAIInterviewStatus}
                        disabled={!permissions.canViewAIInterviews || !features.ai_interview}
                        disabledTooltip={
                          !permissions.canViewAIInterviews
                            ? 'You do not have permission to view AI interview results'
                            : 'AI Interviews not enabled'
                        }
                      />

                      {/* Version history — was the icon on the section heading. */}
                      <QuickActionTile
                        icon={<History className="w-4 h-4" />}
                        label="History"
                        accent="orange"
                        planLocked={aiInterviewPlanLocked}
                        onClick={() => setShowAIVersionHistory(true)}
                        disabled={
                          !permissions.canCreateAIInterviews && !permissions.canShareAIInterviews && !permissions.canViewAIInterviews
                        }
                        disabledTooltip="You do not have permission to view AI interview version history"
                      />
                    </>
                  )}
                </QuickActionPanel>
              </div>
            )}

          </div>

          <div className="tf-card p-4">
            <h3 className="tf-row-name mb-3">Applicant Statistics</h3>
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600 dark:text-slate-400">Total Scored Resumes</span>
                  <button
                    type="button"
                    onClick={() => handleShowScoredResumes()}
                    className="cursor-pointer rounded font-medium text-brand-blue hover:text-brand-blue-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                    aria-label="View total scored resumes details"
                    title="View scored resumes"
                  >
                    {scoredResumesStats.total}
                  </button>
                </div>
                <div className="bg-gray-200 dark:bg-slate-800 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full" style={{ width: scoredResumesStats.total > 0 ? '100%' : '0%' }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600 dark:text-slate-400">Exact Match</span>
                  <button
                    type="button"
                    onClick={() => handleShowScoredResumes('Exact Match')}
                    className="cursor-pointer rounded font-medium text-brand-blue hover:text-brand-blue-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                    aria-label="View exact match scored resumes details"
                    title="View exact match resumes"
                  >
                    {scoredResumesStats.exactMatch}
                  </button>
                </div>
                <div className="bg-gray-200 dark:bg-slate-800 rounded-full h-2">
                  <div className="animate-bar-grow origin-left motion-reduce:animate-none bg-success h-2 rounded-full" style={{ width: `${scoredResumesStats.total > 0 ? (scoredResumesStats.exactMatch / scoredResumesStats.total * 100) : 0}%` }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600 dark:text-slate-400">Partial Match</span>
                  <button
                    type="button"
                    onClick={() => handleShowScoredResumes('Partial Match')}
                    className="cursor-pointer rounded font-medium text-brand-blue hover:text-brand-blue-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                    aria-label="View partial match scored resumes details"
                    title="View partial match resumes"
                  >
                    {scoredResumesStats.partialMatch}
                  </button>
                </div>
                <div className="bg-gray-200 dark:bg-slate-800 rounded-full h-2">
                  <div className="animate-bar-grow origin-left motion-reduce:animate-none bg-brand-orange h-2 rounded-full" style={{ width: `${scoredResumesStats.total > 0 ? (scoredResumesStats.partialMatch / scoredResumesStats.total * 100) : 0}%` }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600 dark:text-slate-400">No Match</span>
                  <button
                    type="button"
                    onClick={() => handleShowScoredResumes('No Match')}
                    className="cursor-pointer rounded font-medium text-brand-blue hover:text-brand-blue-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2"
                    aria-label="View no match scored resumes details"
                    title="View no match resumes"
                  >
                    {scoredResumesStats.noMatch}
                  </button>
                </div>
                <div className="bg-gray-200 dark:bg-slate-800 rounded-full h-2">
                  <div className="animate-bar-grow origin-left motion-reduce:animate-none bg-destructive h-2 rounded-full" style={{ width: `${scoredResumesStats.total > 0 ? (scoredResumesStats.noMatch / scoredResumesStats.total * 100) : 0}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity — one row per actual EVENT (every JD version
              publish, every scored resume, every AI match run, every
              assessment created, plus the interview config's own creation),
              merged from every source this page already fetches and sorted
              newest-first, rather than one summary row per activity TYPE. That
              is what lets the panel grow past a handful of rows as real
              activity accumulates instead of being capped at one line per
              category regardless of how much actually happened.

              Each row is a title, a Clock-tagged date/time, and a User-tagged
              name. The name is real wherever the backend records who did it,
              and falls back to "System" (this file's own pre-existing
              `job.postedBy || 'System'` convention) where it doesn't, rather
              than leaving the line blank:
                - Job Published / Republished: /jd/{id}/versions returns one
                  entry per PUBLISHED version with its own published_by_name +
                  published_at — one row per version, oldest is "Published",
                  every later one "Republished" (no version number on the
                  title: a republish is that same JD's own version going out
                  again, not a new artifact worth numbering here).
                - Resume Scored: one row per scoring TRIGGER, counting the
                  resumes that trigger scored (see below).
                - AI Talent Match Run: one row per session, counting only
                  that run's NEW matches; the runner's name shows once the
                  API sends one, "System" until then.
                - Assessment Created: one row per Assessment record, from its
                  own created_by_name + created_at + version.
                - AI Interview Created: one row, versioned from the config's
                  own /ai-interview/{id}/version-history (AIInterviewResponse
                  carries no version of its own).
                - Job Disabled / Re-enabled / Archived / Unarchived: one row
                  per audited status transition from /jd/{id}/status-history,
                  with the user who made it and when.
                - Job Created as Draft: one row from the JD's own
                  created_by_name + created_at — the draft's author, kept
                  separate from whoever later published it. */}
          <div className="tf-card p-4">
            <h3 className="tf-row-name mb-3">Recent Activity</h3>
            <div className="space-y-3">
              {(() => {
                interface ActivityEvent { key: string; dot: string; title: string; date?: string; by?: string }
                const events: ActivityEvent[] = [];

                if (jdVersionHistory.length > 0) {
                  jdVersionHistory.forEach((v) => {
                    events.push({
                      key: `jd-v${v.version_number}`,
                      dot: v.version_number === 1 ? 'bg-success' : 'bg-purple-500',
                      title: v.version_number === 1 ? 'Job Published' : 'Job Republished',
                      date: v.published_at,
                      by: v.published_by_name,
                    });
                  });
                } else {
                  // Lineage fetch hasn't landed (or failed) — fall back to the
                  // JD's own published/updated dates so Published/Republished
                  // still show something rather than vanishing entirely. No
                  // name: `job.postedBy` is the CREATOR, not the publisher.
                  if (job.status === 'Published' && job.postedDate) {
                    events.push({ key: 'jd-published', dot: 'bg-success', title: 'Job Published', date: job.postedDate });
                  }
                  if (job.currentVersion && job.currentVersion > 1) {
                    events.push({ key: 'jd-republished', dot: 'bg-purple-500', title: 'Job Republished', date: job.updated_at });
                  }
                }
                /* JD creation — always as a draft (see `jdCreation`), credited
                   to its own author, so a draft one user wrote and another
                   published shows both names. Falls back to the `job` prop's
                   created_at / postedBy (created_by_name) until the fetch lands;
                   a bare user id (uuid) is not shown as a name. */
                {
                  const createdAt = jdCreation?.at || job.created_at;
                  const createdBy = jdCreation?.by || job.postedBy;
                  const version = jdCreation?.version ?? job.versionNumber ?? 1;
                  if (createdAt) {
                    events.push({
                      key: 'jd-created',
                      dot: 'bg-gray-400',
                      title: version > 1 ? `Job Version Created as Draft (V${version})` : 'Job Created as Draft',
                      date: createdAt,
                      by: createdBy && !/^[0-9a-f-]{32,36}$/i.test(createdBy) ? createdBy : undefined,
                    });
                  }
                }
                /* JD status changes — every Disabled / Re-enabled / Archived /
                   Unarchived, each its own event with who and when, from
                   GET /jd/{id}/status-history. If the JD is Disabled/Archived
                   now but its newest audited event doesn't say so (the change
                   predates status auditing, or the history failed to load),
                   the current status is still shown as one row dated by the
                   JD's last update. */
                const STATUS_DOT: Record<string, string> = {
                  jd_disable: 'bg-destructive', jd_enable: 'bg-success', jd_archive: 'bg-brand-orange', jd_unarchive: 'bg-brand-teal',
                };
                (jdStatusHistory || []).forEach((h) => {
                  events.push({
                    key: `status-${h.id}`,
                    dot: STATUS_DOT[h.action] || 'bg-gray-400',
                    title: h.title,
                    date: h.created_at || undefined,
                    by: h.user_name || undefined,
                  });
                });
                {
                  const latestAuditedStatus = jdStatusHistory?.[0]?.new_status?.toLowerCase();
                  const currentStatus = job.status === 'Archived' ? 'archived' : job.status === 'Disabled' ? 'disabled' : null;
                  if (currentStatus && latestAuditedStatus !== currentStatus) {
                    const statusDate = job.updated_at || jdLastUpdatedAt;
                    events.push(currentStatus === 'archived'
                      ? { key: 'archived', dot: 'bg-brand-orange', title: 'Job Archived', date: statusDate }
                      : { key: 'disabled', dot: 'bg-destructive', title: 'Job Disabled', date: statusDate });
                  }
                }
                /* ONE row per resume-scoring TRIGGER — like AI Talent Match
                   Run, each trigger is its own event (who, when), and its
                   count is the resumes THAT trigger scored, never a running
                   total: "Resume Scored (10)" at 2:30 pm, "Resume Scored (5)"
                   at 4:00 pm. A trigger is the API's batch id where it sends
                   one; otherwise the resumes one trigger scores land
                   back-to-back, so a new trigger starts wherever the same
                   person's scorings are more than 2 minutes apart. Each row is
                   dated by that trigger's latest scoring. */
                {
                  const TRIGGER_GAP_MS = 2 * 60 * 1000;
                  type ScoringTrigger = { key: string; by: string; batchId?: string; count: number; lastTime: number; lastDate?: string };
                  const openTriggerByScorer = new Map<string, ScoringTrigger>();
                  const triggers: ScoringTrigger[] = [];
                  [...scoredResumes]
                    .sort((a: any, b: any) => new Date(a.scoredDate || 0).getTime() - new Date(b.scoredDate || 0).getTime())
                    .forEach((r: any, i: number) => {
                      const scorer = r.scoredBy || 'System';
                      const time = new Date(r.scoredDate || 0).getTime();
                      const open = openTriggerByScorer.get(scorer);
                      const sameTrigger = !!open && (
                        open.batchId && r.batchId ? open.batchId === r.batchId : time - open.lastTime <= TRIGGER_GAP_MS
                      );
                      if (open && sameTrigger) {
                        open.count += 1;
                        open.lastTime = time;
                        open.lastDate = r.scoredDate;
                      } else {
                        const trigger: ScoringTrigger = {
                          key: `scored-${r.batchId || r.id || i}`,
                          by: scorer,
                          batchId: r.batchId,
                          count: 1,
                          lastTime: time,
                          lastDate: r.scoredDate,
                        };
                        triggers.push(trigger);
                        openTriggerByScorer.set(scorer, trigger);
                      }
                    });
                  triggers.forEach((t) => {
                    events.push({ key: t.key, dot: 'bg-blue-500', title: `Resume Scored (${t.count})`, date: t.lastDate, by: t.by });
                  });
                }
                /* ONE row per AI Talent Match RUN — several users run it, so
                   each run stays its own event (who, when). The count is
                   what THAT run newly matched, not its running total: 15 at
                   2:30 pm, then 10 new at 3:00 pm after 10 more resumes were
                   uploaded — not "(15 Matched)", "(25 Matched)". Worked out
                   oldest-first from each session's own result resume ids; a
                   session listed without its results falls back to its
                   total. Who ran it is the session's `run_by_name`; the older
                   spellings are still tried for any payload that predates it,
                   and a run with no resolvable user shows no name at all. */
                const seenMatchedResumeIds = new Set<string>();
                [...aiMatchSessions]
                  .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime())
                  .forEach((s) => {
                    const resultIds = (s.results || []).map((r) => r.resume_id).filter(Boolean);
                    let title: string;
                    if (resultIds.length === 0) {
                      title = `AI Talent Match Run (${s.total_matches ?? 0} Matched)`;
                    } else {
                      const newCount = resultIds.filter((id) => !seenMatchedResumeIds.has(id)).length;
                      resultIds.forEach((id) => seenMatchedResumeIds.add(id));
                      // Only the run's NEW matches — never a running total.
                      title = `AI Talent Match Run (${newCount} Matched)`;
                    }
                    // Who ran it — a NAME only; a bare user id (uuid) is not
                    // shown, it would read as gibberish in place of a name.
                    const raw = s as unknown as Record<string, unknown>;
                    const runBy = [raw.run_by_name, raw.created_by_name, raw.triggered_by_name, raw.user_name, raw.created_by]
                      .find((v): v is string => typeof v === 'string' && v.trim() !== '' && !/^[0-9a-f-]{32,36}$/i.test(v));
                    events.push({
                      key: `ai-match-${s.id}`,
                      dot: 'bg-brand-cyan',
                      title,
                      date: s.created_at,
                      by: runBy,
                    });
                  });
                jdAssessments.forEach((a: any) => {
                  events.push({
                    key: `assessment-${a.id}`,
                    dot: 'bg-indigo-500',
                    // V1 is the assessment's creation; every later record
                    // for this JD is a new version of it.
                    title: (a.version ?? 1) > 1 ? `Assessment Version Created (V${a.version})` : 'Assessment Created (V1)',
                    date: a.created_at,
                    by: a.created_by_name,
                  });
                });
                if (aiInterviewConfig) {
                  /* ONE row: AI Interview has a single version for now. Its
                     version-history endpoint adds an entry for every edit or
                     republish of the config, so listing those would show
                     "Version Created (V2…V7)" for versions that don't exist.
                     The earliest entry is the creation; credited to whoever
                     that entry records, else the config's creator. */
                  const firstEntry = aiInterviewVersionHistory.length > 0
                    ? aiInterviewVersionHistory.reduce((a, b) => (b.version < a.version ? b : a))
                    : undefined;
                  events.push({
                    key: 'ai-interview',
                    dot: 'bg-pink-500',
                    title: `AI Interview Created (V${firstEntry?.version ?? 1})`,
                    date: aiInterviewConfig.created_at,
                    by: aiInterviewConfig.created_by_name || firstEntry?.changed_by_name,
                  });
                }

                // Newest first; an undated row (only ever the current-status
                // fallback) is the job's present state, so it goes first, not last.
                const sortTime = (e: { date?: string }) => (e.date ? new Date(e.date).getTime() : Number.POSITIVE_INFINITY);
                events.sort((a, b) => sortTime(b) - sortTime(a));

                if (events.length === 0) {
                  return <div className="tf-body-muted italic">No recent activity</div>;
                }
                const activityTotalPages = Math.max(1, Math.ceil(events.length / ACTIVITY_PAGE_SIZE));
                const safeActivityPage = Math.min(activityPage, activityTotalPages);
                const pageEvents = events.slice((safeActivityPage - 1) * ACTIVITY_PAGE_SIZE, safeActivityPage * ACTIVITY_PAGE_SIZE);
                return (<>
                {pageEvents.map((e) => (
                  <div key={e.key} className="flex gap-3">
                    <div className={`w-2 h-2 ${e.dot} rounded-full mt-1.5 flex-shrink-0`}></div>
                    <div>
                      <div className="tf-body">{e.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 tf-meta">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" strokeWidth={1.75} />
                          {e.date ? formatISTDateTime(e.date) : 'N/A'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserIcon className="w-3 h-3" strokeWidth={1.75} />
                          {e.by || 'System'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                {events.length > ACTIVITY_PAGE_SIZE && (
                  /* Compact pager — the shared Pagination is built for
                     full-width tables and overflows this narrow sidebar. */
                  <div className="pt-3 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between gap-2 tf-meta">
                    <span className="tabular-nums">
                      {(safeActivityPage - 1) * ACTIVITY_PAGE_SIZE + 1}–{Math.min(safeActivityPage * ACTIVITY_PAGE_SIZE, events.length)} of {events.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <IconButton bare label="Previous activity page"
                        type="button"
                        onClick={() => setActivityPage(safeActivityPage - 1)}
                        disabled={safeActivityPage <= 1}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-brand-blue/5 hover:text-brand-blue disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </IconButton>
                      <span className="px-1.5 tabular-nums text-gray-700 dark:text-slate-300">
                        <span className="font-semibold text-brand-blue">{safeActivityPage}</span> / {activityTotalPages}
                      </span>
                      <IconButton bare label="Next activity page"
                        type="button"
                        onClick={() => setActivityPage(safeActivityPage + 1)}
                        disabled={safeActivityPage >= activityTotalPages}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-brand-blue/5 hover:text-brand-blue disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </IconButton>
                    </div>
                  </div>
                )}
                </>);
              })()}
            </div>
          </div>

        </div>
      </div>

      )}

      {/* The four result tabs: on a disabled / archived JD every Create /
          Send and Score action in their tables — row menus and Select All ›
          Actions — is greyed out with the reason. */}
      <JobActionLockProvider value={jobInactive ? jobInactiveReason : null}>
      {activeTab === 'scored-resumes' && (
        <div ref={scoredResumesSectionRef} className="mt-0 scroll-mt-5">
          {/* Also before the first fetch starts (it runs from an effect). */}
          {loadingScoredResumes || !scoredResumesLoaded ? (
            /* Mirrors ScoredResumesTable: a search / filter toolbar, then the
               scored-resumes table with the same columns in the same order
               (Candidate Name, Match Status, Score, Experience, Scored By /
               Date, Resume Version) plus its leading select checkbox. */
            <div className="space-y-4">
              <div className="tf-panel p-4 flex items-center gap-3">
                <Skeleton className="h-10 flex-1 rounded-lg" />
                <Skeleton className="h-10 w-24 rounded-lg" />
                <Skeleton className="h-10 w-10 rounded-lg" />
              </div>
              <div className="tf-panel overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full md:min-w-[900px] table-auto">
                    <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                      <tr>
                        <th className="tf-th-cell w-10"><Skeleton className="h-4 w-4 rounded" /></th>
                        {['Candidate Name', 'Match Status', 'Score', 'Experience', 'Scored By / Date', 'Resume Version'].map((h) => (
                          <th key={h} className="tf-th-cell text-left tf-th"><Skeleton className="h-3 w-20" /></th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-slate-900 divide-y divide-gray-200 dark:divide-slate-700">
                      {Array.from({ length: 8 }).map((_, r) => (
                        <tr key={r}>
                          <td className="tf-td"><Skeleton className="h-4 w-4 rounded" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-32" /></td>
                          <td className="tf-td"><Skeleton className="h-5 w-20 rounded-full" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-10" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-14" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-28" /></td>
                          <td className="tf-td"><Skeleton className="h-5 w-12 rounded-full" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : tabLoadErrors.scored && scoredResumes.length === 0 ? (
            <LoadErrorState what="scored resumes" error={tabLoadErrors.scored} onRetry={() => { void fetchScoredResumes(); }} className="tf-panel" />
          ) : scoredResumes.length === 0 ? (
            <TabEmptyState
              bordered
              icon={Users}
              illustration={<ScoredResumesIllustration />}
              title="No Scored Resumes Yet"
              description="Score resumes against this job description to see the candidates here."
              action={canOfferScoreResumesFromTab ? (
                <Button
                  variant="primary"
                  onClick={() => { if (!scoreResumesBlockedReason) setShowSelectSourceModal(true); }}
                  aria-disabled={!!scoreResumesBlockedReason || undefined}
                  title={scoreResumesBlockedReason ?? undefined}
                  className={`${(scoreResumesBlockedReason ? 'opacity-60 cursor-not-allowed' : undefined) ?? ''} disabled:opacity-50`}
                  icon={<FileText className="w-4 h-4" />}
                >
                  Score Resumes
                </Button>
              ) : undefined}
            />
          ) : (
            <ScoredResumesTable
              toolbarPortal={tabToolbarSlot}
              resumes={scoredResumes}
              formatCandidateName={formatCandidateFirstName}
              jobTitle={job.title}
              jobId={job.id}
              /* Opening a candidate unmounts the table (and so does a tab
                 switch); its search / filters / sort / page come back as left. */
              persistKey={`job-scored-resumes:${job.id}`}
              jobCode={job.job_id}
              jobVersion={job.versionNumber}
              availableUnits={15}
              /* JD ID and Job Title are this page's header — not repeated per
                 row (Resume Scoring's View by Job hides the same two). */
              hiddenColumnIds={['jdId', 'jobTitle']}
              /* Actions ▸ AI Assessment / AI Interview Invite: the AI Talent
                 Match tab's version popups, with the ticked candidates. */
              onOpenInviteDialog={(kind, invitees, _fromSelection, clearSelection) => openInviteDialog(kind, invitees, 'score-resume', clearSelection)}
              /* Row ⋮: Create / Send Assessment | AI Interview directly, no Invite ▸. */
              inlineRowInviteItems
              initialMatchStatus={scoredResumesMatchFilter}
              // Same gate and target as the Score Resumes quick action — opens
              // "Select Applicants to Score" in place on this page.
              onScoreResumes={
                canOfferScoreResumesFromTab
                  ? () => { if (!scoreResumesBlockedReason) setShowSelectSourceModal(true); }
                  : undefined
              }
              /* Without the scoring permission, or on a disabled / archived
                 JD, the Score button stays visible but greyed out with the
                 reason as its tooltip. */
              scoreResumesDisabled={!!scoreResumesBlockedReason}
              scoreResumesDisabledReason={scoreResumesBlockedReason ?? undefined}
              /* Row-level "Invite → AI Interview". Same resolve-then-share
                 path as this page's own Invite button, seeded with the row's
                 candidate. Omitted when the viewer can't share, so the option
                 simply isn't offered. */
              onInviteAIInterview={
                permissions.canShareAIInterviews && hasPlanFeature('ai_interview') && features.ai_interview && !jobInactive
                  ? (candidate) => openInviteDialog('interview', [{ id: candidate.resumeId || candidate.email, name: candidate.name, email: candidate.email, resumeId: candidate.resumeId }], 'score-resume')
                  : undefined
              }
              /* The row menu offers only what this JD actually has. Same two
                 flags the Assessment / AI Interview sections' own Send Invite
                 buttons read, so a row can never offer an invite the section
                 above says isn't ready — and with neither configured the
                 Invite button itself is disabled. */
              assessmentConfigured={canInviteToAssessment}
              aiInterviewConfigured={canInviteToAIInterview}
              onViewCandidate={(resume) => {
                // Pass resume directly - data already formatted by fetchScoredResumes
                // CandidateScoringDetailPage handles the same format as ResumeScoringPage
                setViewingScoredResume(toCandidateDetail(resume));
              }}
            />
          )}
        </div>
      )}

      {activeTab === 'assessment-results' && (
        <div className="mt-0 mb-5">
          {(() => {
            /* The Assessment module's own results page, embedded — same stat
               cards, version scopes, filters, table and exports. It fans out
               over every assessment in this job's lineage from any one of
               them, so the newest assessment of this version anchors it, and
               it opens scoped to this job version. */
            const anchor = [...jdAssessments].sort(
              (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime(),
            )[0];
            if (!anchor) {
              // Also before the first fetch starts (it runs from an effect).
              if (loadingAssessmentResults || (!assessmentExistenceChecked && hasPlanFeature('assessment'))) {
                /* The embedded results' shape: stat cards, filter bar, table. */
                return (
                  <div className="space-y-4" role="status" aria-label="Loading assessment results">
                    <div className="tf-grid-stats">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="tf-panel p-4 space-y-2">
                          <Skeleton className="h-3.5 w-20 motion-reduce:animate-none" />
                          <Skeleton className="h-7 w-16 motion-reduce:animate-none" />
                        </div>
                      ))}
                    </div>
                    <div className="tf-panel p-4 flex items-center gap-3">
                      <Skeleton className="h-10 flex-1 rounded-lg motion-reduce:animate-none" />
                      <Skeleton className="h-10 w-32 rounded-lg motion-reduce:animate-none" />
                    </div>
                    <TableSkeleton rows={5} columns={6} toolbar={false} />
                  </div>
                );
              }
              if (tabLoadErrors.assessment) {
                return <LoadErrorState what="assessment results" error={tabLoadErrors.assessment} onRetry={() => { void fetchAssessmentResults(); }} className="tf-panel" />;
              }
              /* No assessment yet: say so, and offer the invite popup, which
                 can create one (greyed out with its reason when it can't). */
              return (
                <TabEmptyState
                  bordered
                  icon={ClipboardList}
                  illustration={<AssessmentIllustration />}
                  title="No Assessment Results Yet"
                  description={resultsEmptyText('assessment')}
                  action={resultsInviteAction('assessment', 'empty')}
                />
              );
            }
            return (
              <AssessmentResults
                embedded
                toolbarPortal={tabToolbarSlot}
                onBack={() => setActiveTab('overview')}
                assessmentId={anchor.id}
                assessmentTitle={anchor.title || ''}
                assessmentVersion={anchor.version ?? null}
                jdTitle={job.title}
                jdId={job.id}
                jdShortId={job.job_id}
                jdVersion={job.versionNumber ?? null}
                jobVersionScope={job.id}
                assessmentVersionScope="all"
                canDownloadPDF={isTenantAdmin || hasPermissionCode('assessments:download_report')}
                canBatchDownload={isTenantAdmin || hasPermissionCode('assessments:batch_download')}
                formatCandidateName={formatCandidateFirstName}
                /* Invite — beside More Filters, and on the no-results state. */
                toolbarActions={<>{resultsInviteAction('assessment', 'toolbar')}{resultsTrackAction('assessment')}</>}
                emptyStateAction={resultsInviteAction('assessment', 'empty')}
                emptyStateText={resultsEmptyText('assessment')}
                emptyStateIllustration={<AssessmentIllustration />}
                /* Actions ▸ Create / Send Assessment | AI Interview: the AI
                   Talent Match tab's version popups, with the ticked candidates. */
                onOpenInviteDialog={(kind, invitees) => openInviteDialog(kind, invitees, 'assessment-result')}
                onTotalItemsChange={setAssessmentTableTotal}
                /* A row opens this page's own inline result view — the one
                   Track Invites' View Result opens — so the trail stays
                   Job Descriptions › <job> › <candidate> instead of leaving
                   for the Assessments module and losing the job. */
                onViewCandidate={(c) => setViewingAssessmentResult({
                  id: c.id,
                  assessmentId: c.assessmentId,
                  assessmentName: anchor.title || job.title,
                  candidateName: c.name,
                  candidateDisplayId: c.candidateDisplayId,
                  assessmentVersion: c.assessmentVersion,
                })}
              />
            );
          })()}
        </div>
      )}

      {/* AI Interview Result Tab Content — the same stats + filters + candidate
          table the standalone results page renders, in `embedded` mode so it
          drops its own <main>/breadcrumb chrome and stays inside this page. */}
      {activeTab === 'ai-interview-results' && (
        <div className="mt-0 mb-5" ref={aiInterviewResultsSectionRef}>
          {/* Also before the first fetch starts (it runs from an effect). */}
          {loadingAIInterviewConfig || (!aiInterviewExistenceChecked && hasPlanFeature('ai_interview') && features.ai_interview) ? (
            /* Mirrors the AIInterviewResults tab: a row of stat cards, a filter
               bar, then the candidate table with the same columns in order
               (CID, Candidate, Email, Status, Score, Duration, Started At,
               Completed At, Proctoring Risk, Actions). */
            <div className="space-y-4">
              <div className="tf-grid-stats">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="tf-panel p-4 space-y-2">
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-7 w-16" />
                  </div>
                ))}
              </div>
              <div className="tf-panel p-4 flex items-center gap-3">
                <Skeleton className="h-10 flex-1 rounded-lg" />
                <Skeleton className="h-10 w-32 rounded-lg" />
              </div>
              <div className="tf-panel overflow-hidden">
                <div className="overflow-x-auto tf-table-shell">
                  <table className="w-full md:min-w-[1000px] text-sm">
                    <thead className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-700">
                      <tr>
                        {['CID', 'Candidate', 'Email', 'Status', 'Score', 'Duration', 'Started At', 'Completed At', 'Proctoring Risk', 'Actions'].map((h) => (
                          <th key={h} className="tf-th-cell text-left tf-th"><Skeleton className="h-3 w-20" /></th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                      {Array.from({ length: 8 }).map((_, r) => (
                        <tr key={r}>
                          <td className="tf-td"><Skeleton className="h-4 w-12" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-32" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-40" /></td>
                          <td className="tf-td"><Skeleton className="h-5 w-20 rounded-full" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-10" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-12" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                          <td className="tf-td"><Skeleton className="h-4 w-24" /></td>
                          <td className="tf-td"><Skeleton className="h-5 w-16 rounded-full" /></td>
                          <td className="tf-td"><Skeleton className="h-7 w-7 rounded-md" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : aiInterviewConfigError ? (
            <div className="text-center py-16">
              <p className="tf-body-secondary mb-4">{aiInterviewConfigError}</p>
              <Button
                variant="primary"
                onClick={loadAIInterviewConfig}
              >
                Retry
              </Button>
            </div>
          ) : aiInterviewConfig ? (
            <AIInterviewResults
              embedded
              toolbarPortal={tabToolbarSlot}
              // Reads like the AI Interview module's own results page: its
              // status cards, bulk actions and Job ID, no Job Details toolbar.
              showStats
              hideJobVersion
              formatCandidateName={formatCandidateFirstName}
              jdShortId={job.job_id}
              jobScope={aiInterviewJobScope}
              /* Invite — beside More Filters, and on the no-results state. */
              toolbarActions={<>{resultsInviteAction('interview', 'toolbar')}{resultsTrackAction('interview')}</>}
              emptyStateAction={resultsInviteAction('interview', 'empty')}
              emptyStateText={resultsEmptyText('interview')}
              emptyStateIllustration={<InterviewIllustration />}
              readOnly={jobInactive}
              configId={aiInterviewConfig.id}
              configTitle={aiInterviewConfig.position || aiInterviewConfig.jd_title || 'AI Interview'}
              jdTitle={aiInterviewConfig.jd_title || ''}
              onBack={() => setActiveTab('overview')}
              onViewCandidate={handleAIInterviewCandidateClick}
              /* Actions ▸ Create / Send Assessment | AI Interview: the AI
                 Talent Match tab's version popups, with the ticked candidates. */
              onOpenInviteDialog={(kind, invitees) => openInviteDialog(kind, invitees, 'interview-result')}
              onTotalItemsChange={setAiInterviewTableTotal}
            />
          ) : (
            /* No interview exists for this JD yet. Create has to stay reachable
               here — this is exactly when it matters most — so the tab actions
               ride the empty state rather than a separate strip above it. */
            <TabEmptyState
              bordered
              icon={Brain}
              illustration={<InterviewIllustration />}
              title="No AI Interview Results Yet"
              description={resultsEmptyText('interview')}
              action={resultsInviteAction('interview', 'empty')}
            />
          )}
        </div>
      )}

      {activeTab === 'ai-talent-match' && (tabLoadErrors.match && !loadingAiMatch ? (
        <LoadErrorState what="AI Talent Match results" error={tabLoadErrors.match} onRetry={() => { void fetchAiMatchData(); }} className="tf-panel" />
      ) : (
        <AIMatchTabContent
          toolbarPortal={tabToolbarSlot}
          persistKey={`job-ai-match:${job.id}`}
          candidates={aiMatchCandidates.filter((c) => !c.resumeDeleted)}
          deletedCandidates={aiMatchCandidates.filter((c) => c.resumeDeleted)}
          scoredResumes={scoredResumes}
          scoredResumesLoaded={scoredResumesLoaded && !loadingScoredResumes}
          jobTitle={job.title}
          jobVersionNumber={job.versionNumber}
          /* Same gate as the AI Talent Match page's Export — the granular
             ai_match:export code, not the shared legacy can_export bucket. */
          canExport={isTenantAdmin || hasPermissionCode('ai_match:export')}
          sessions={aiMatchSessions}
          loading={loadingAiMatch}
          canRunAiMatch={permissions.canRunAiMatch}
          jobLockedReason={jobInactive ? jobInactiveReason : null}
          selectionResetSignal={aiMatchSelectionResetSignal}
          onRunMatch={handleAITalentMatch}
          onScoreSelected={(selected) => { if (selected.length > 0) setAiMatchScoreReview(selected); }}
          onScoreAll={() => {
            const scoredIds = new Set(scoredResumes.map((r: any) => r.resume_id).filter(Boolean));
            const unscored = aiMatchCandidates.filter((c) => !c.resumeDeleted && !c.isArchived && !scoredIds.has(c.resumeId));
            if (unscored.length > 0) setAiMatchScoreReview(unscored);
          }}
          onViewCandidate={(candidate) => {
            try {
              sessionStorage.setItem('resumeNavJobId', job.id);
              // Back lands on this tab; the resume page also reads it to offer
              // this job's Score / View Scorecard and no AI Talent Match.
              sessionStorage.setItem('resumeNavJobTab', 'ai-talent-match');
              // Names the job crumb on the resume page, so its trail reads
              // Job Descriptions › <job> › <candidate> rather than collapsing
              // the job the recruiter came from into a generic step.
              sessionStorage.setItem('resumeNavJobTitle', job.title || '');
            } catch { /* ignore */ }
            router.push(`/recruitment/resume-view/${candidate.resumeId}`);
          }}
          onOpenInviteDrawer={(kind, selected) => openInviteDialog(
            kind,
            selected.map((c) => ({
              id: c.resumeId,
              name: c.name,
              email: c.email,
              phone: c.phone,
              rating: c.rank,
              resumeId: c.resumeId,
            })),
            'talent-match',
          )}
        />
      ))}
      </JobActionLockProvider>

      {/* Draft assessment prompt — Create found an unpublished draft for this JD.
          Publishing happens here rather than on the assessment details page,
          which for a draft shows an unfinished record and no way forward.

          ONE SHELL, TWO STATES, and `readyToPublish` is the only thing that
          moves between them: the subject line, the status panel and the single
          primary action. A draft whose Configure step never finished cannot be
          published — the API rejects it — so that state offers only the way
          back into the flow, and the publishable one offers only Publish. */}
      {draftAssessment && (() => {
        const readyToPublish = assessmentDraftReadyToPublish(draftAssessment);
        /* The same name every other list shows for this record: the version
           suffix stripped, falling back to the short id and then to a
           placeholder, so an untitled draft still names something. */
        const draftTitle =
          parseAssessmentTitle(draftAssessment.title || '').cleanTitle
          || draftAssessment.short_id
          || 'Untitled assessment';

        return (
        <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-gray-900/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-[95vw] sm:max-w-2xl w-full max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden border border-gray-200 dark:border-slate-700 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            {/* Everything above the actions scrolls together, so a long
                assessment title on a short viewport can never push the buttons
                off the bottom. */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 pt-5 sm:pt-7 pb-5 sm:pb-6">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-warning-subtle flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-6 h-6 sm:w-7 sm:h-7 text-warning" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="tf-section-title sm:text-2xl tracking-tight leading-tight">
                    Draft assessment for this job
                  </h3>
                  <p className="tf-body-muted sm:text-base mt-1 leading-snug">
                    {readyToPublish
                      ? 'Publish it to start inviting candidates.'
                      : 'Complete the remaining setup steps before it can be published.'}
                  </p>
                </div>
                <IconButton bare label="Close"
                  onClick={() => setDraftAssessment(null)}
                  disabled={publishingDraft}
                  className="p-1.5 -mr-1.5 -mt-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-500 dark:text-slate-400" />
                </IconButton>
              </div>

              {/* THE RECORD this prompt is about — named, timed and badged, so
                  the recruiter knows which draft they are being asked about
                  before they choose. */}
              <div className="mt-5 sm:mt-6 rounded-xl border border-gray-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 sm:p-4">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-brand-blue/10 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-brand-blue" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="tf-section-title break-words leading-snug">
                      {draftTitle}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 tf-body-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 flex-shrink-0" />
                        {draftAssessment.duration_minutes || 30} min
                      </span>
                      <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">|</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-subtle text-warning-strong font-medium">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-warning" />
                        Draft
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* WHY it is still a draft, and what the primary action below
                  will do about it. Amber while the setup is unfinished; the
                  brand's own blue once there is nothing left to finish. */}
              <div
                className={`mt-3 sm:mt-4 rounded-xl p-3 sm:p-5 ${
                  readyToPublish ? 'bg-brand-blue/5 ring-1 ring-brand-blue/15' : 'bg-warning-subtle'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      readyToPublish ? 'bg-brand-blue/10' : 'bg-warning-subtle'
                    }`}
                  >
                    {readyToPublish ? (
                      <CheckCircle className="w-5 h-5 text-brand-blue" />
                    ) : (
                      <Info className="w-5 h-5 text-warning" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="tf-row-title sm:text-base">
                      {readyToPublish ? 'Ready to publish' : 'Setup incomplete'}
                    </p>
                    <p className="tf-body-secondary mt-1 leading-relaxed">
                      {readyToPublish
                        ? <>Candidates can&apos;t be invited to a draft. Publishing makes this
                            assessment live for {job.title}.</>
                        : <>The assessment configuration isn&apos;t complete yet. Continue editing to
                            finish the remaining setup steps and publish the assessment.</>}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* One primary action, decided by whether the draft is publishable
                — same rule as the AI interview prompt below. Cancel is the
                close button's twin, kept where a decision is actually made. */}
            <div className="flex-shrink-0 border-t border-gray-200 dark:border-slate-700 px-5 sm:px-7 py-3 sm:py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
              {readyToPublish ? (
                <Button
                  variant="primary"
                  onClick={handlePublishDraftAssessment}
                  disabled={publishingDraft}
                  className="px-5 sm:px-8"
                >
                  {publishingDraft && <Loader2 className="w-4 h-4 animate-spin" />}
                  {publishingDraft ? 'Publishing…' : 'Publish'}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={handleEditDraftAssessment}
                  className="px-5 sm:px-8"
                >
                  Continue editing
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </div></ModalA11y>
        );
      })()}

      {/* Draft AI interview prompt — the assessment prompt above, for the
          other artefact: same shell, same two states, same single primary
          action. Only the record it describes and the reason a draft is
          unfinished differ, because the two wizards stop in different places.

          ONE ACTION, decided by how far the wizard got: a finished draft can
          only be published, an unfinished one can only be resumed. Offering
          both let recruiters hit Publish on a draft the API was always going
          to reject. */}
      {draftAIInterview && (() => {
        const readyToPublish = aiDraftReachedFinalStep(draftAIInterview);
        const draftTitle =
          draftAIInterview.position
          || draftAIInterview.jd_title
          || job.title
          || 'Untitled interview';

        return (
        <ModalA11y closeOnEscape={false}><div className="fixed inset-0 bg-gray-900/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-[95vw] sm:max-w-2xl w-full max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden border border-gray-200 dark:border-slate-700 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            {/* Everything above the actions scrolls together, so a long
                position title on a short viewport can never push the buttons
                off the bottom. */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 pt-5 sm:pt-7 pb-5 sm:pb-6">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-warning-subtle flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-6 h-6 sm:w-7 sm:h-7 text-warning" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="tf-section-title sm:text-2xl tracking-tight leading-tight">
                    Draft AI interview for this job
                  </h3>
                  <p className="tf-body-muted sm:text-base mt-1 leading-snug">
                    {readyToPublish
                      ? 'Publish it to start inviting candidates.'
                      : 'Complete the remaining setup steps before it can be published.'}
                  </p>
                </div>
                <IconButton bare label="Close"
                  onClick={() => setDraftAIInterview(null)}
                  disabled={publishingAIDraft}
                  className="p-1.5 -mr-1.5 -mt-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-500 dark:text-slate-400" />
                </IconButton>
              </div>

              {/* THE RECORD this prompt is about. `Brain` rather than the
                  assessment prompt's `FileText` — the same mark the AI
                  Interview tab and its empty state already carry, so the
                  artefact is recognisable before the title is read. */}
              <div className="mt-5 sm:mt-6 rounded-xl border border-gray-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 sm:p-4">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-brand-blue/10 flex items-center justify-center flex-shrink-0">
                    <Brain className="w-5 h-5 sm:w-6 sm:h-6 text-brand-blue" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="tf-section-title break-words leading-snug">
                      {draftTitle}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 tf-body-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 flex-shrink-0" />
                        {draftAIInterview.duration_minutes || 30} min
                      </span>
                      <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">|</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-subtle text-warning-strong font-medium">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-warning" />
                        Draft
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* WHY it is still a draft. The unfinished case names the step
                  the wizard stopped before — the AI flow has one, and knowing
                  which is the difference between resuming and re-deriving. */}
              <div
                className={`mt-3 sm:mt-4 rounded-xl p-3 sm:p-5 ${
                  readyToPublish ? 'bg-brand-blue/5 ring-1 ring-brand-blue/15' : 'bg-warning-subtle'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      readyToPublish ? 'bg-brand-blue/10' : 'bg-warning-subtle'
                    }`}
                  >
                    {readyToPublish ? (
                      <CheckCircle className="w-5 h-5 text-brand-blue" />
                    ) : (
                      <Info className="w-5 h-5 text-warning" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="tf-row-title sm:text-base">
                      {readyToPublish ? 'Ready to publish' : 'Setup incomplete'}
                    </p>
                    <p className="tf-body-secondary mt-1 leading-relaxed">
                      {readyToPublish
                        ? <>Candidates can&apos;t be invited to a draft. Publishing makes this
                            interview live for {job.title}.</>
                        : <>This draft stopped before{' '}
                            <span className="font-medium text-gray-900 dark:text-slate-200">Preview &amp; Publish</span>
                            {' '}— its clusters aren&apos;t set yet, so there is nothing to publish.
                            Continue editing to pick the flow back up where you left it.</>}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 border-t border-gray-200 dark:border-slate-700 px-5 sm:px-7 py-3 sm:py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
              {readyToPublish ? (
                <Button
                  variant="primary"
                  onClick={handlePublishDraftAIInterview}
                  disabled={publishingAIDraft}
                  className="px-5 sm:px-8"
                >
                  {publishingAIDraft && <Loader2 className="w-4 h-4 animate-spin" />}
                  {publishingAIDraft ? 'Publishing…' : 'Publish'}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={handleEditDraftAIInterview}
                  className="px-5 sm:px-8"
                >
                  Continue editing
                  <ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </div></ModalA11y>
        );
      })()}

      {showSelectSourceModal && (
        <SelectSourceModal
          jobTitle={job.title}
          jobId={job.id}
          jobShortId={job.job_id}
          jobVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : null}
          /* Turns on the popup's Job Version picker: score against any
             published version of this job, starting on this page's own. */
          job={job}
          cancelInFooter
          unitsReturn={selectSourceReturn}
          onClose={() => { setShowSelectSourceModal(false); setSelectSourceReturn(undefined); }}
          onScoringFinished={() => {
            // Run settled, popup still up: bring Scored Resumes in behind it.
            fetchScoredResumes();
            setActiveTab('scored-resumes');
          }}
          onScoringComplete={() => { setShowSelectSourceModal(false); setSelectSourceReturn(undefined); }}
          onViewResult={(item) => {
            setShowSelectSourceModal(false);
            setSelectSourceReturn(undefined);
            const row = scoredResumes.find((r: any) => r.resumeId === item.resumeId || r.id === item.resumeId);
            if (row) {
              setViewingScoredResume(toCandidateDetail(row));
            } else {
              // Scored Resumes is still refreshing behind the popup; it is the
              // tab already on screen, so the row is a moment away.
              toast.info('Results are still loading — the candidate will appear in Scored Resumes in a moment.');
            }
          }}
        />
      )}

      <JDVersionHistoryModal
        isOpen={showJDHistory}
        onClose={() => setShowJDHistory(false)}
        jdId={job.id}
        jdTitle={job.title}
        cancelInFooter
      />

      {viewingResume && (
        <ResumeDetailView
          resume={viewingResume}
          onClose={() => setViewingResume(null)}
        />
      )}


      {/* Confirm before running AI Talent Match. No is the do-nothing path —
          the panel never mounts, so no run starts and no units are spent. */}
      <AITalentMatchConfirmModal
        isOpen={showAIMatchConfirm}
        jobTitle={formatJobVersionLabel(job)}
        job={job}
        onConfirm={confirmAITalentMatch}
        onCancel={() => setShowAIMatchConfirm(false)}
      />

      {/* Review before scoring — the candidates (untick to drop, eye to pick
          another resume version) against this job, then Score starts it. */}
      {aiMatchScoreReview && (
        <ApplyToJobModal
          mode="scoring"
          showArchivedVersions
          resumes={aiMatchScoreReview
            .filter((c) => !!c.resumeId)
            .map((c) => ({
              id: c.resumeId,
              name: c.name || 'Unknown',
              title: c.title,
              email: c.email,
              phone: c.phone,
            }) as unknown as ResumeRecord)}
          fixedJob={{ ...job, versionNumber: job.versionNumber }}
          onClose={() => { setAiMatchScoreReview(null); setScoreReviewRestore(undefined); }}
          unitsReturn={{ host: 'job-details-match', payload: { jobId: job.id, candidates: aiMatchScoreReview } }}
          restore={scoreReviewRestore}
          onApply={(resumeIds, _jobIds, _jobs, sourceResumeIds) => {
            const reviewed = aiMatchScoreReview;
            setAiMatchScoreReview(null);
            setScoreReviewRestore(undefined);
            // Each picked id may be an older version of the candidate's resume.
            const toScore = resumeIds
              .map((resumeId, index) => {
                const original = reviewed.find((c) => c.resumeId === (sourceResumeIds?.[index] ?? resumeId));
                return original ? { ...original, resumeId } : null;
              })
              .filter((c): c is MatchedCandidate => !!c);
            void startAiMatchScoring(toScore);
          }}
        />
      )}

      {showAIMatchPanel && (
        <AITalentMatchProgressPanel
          jobTitle={job.title}
          jobId={job.id}
          onComplete={handleAIMatchComplete}
          onError={handleAIMatchError}
        />
      )}

      {showTrackInvitesModal && (
        <TrackInvitesModal
          /* No refresh prop of its own: a send from Invite More remounts it
             so the new invitations are listed at once. */
          key={`track-assessment-${trackerRefreshSignal}`}
          isOpen={showTrackInvitesModal}
          onClose={() => {
            setShowTrackInvitesModal(false);
            setTrackerRestoreView(false);
            try { sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY); } catch { /* ignore */ }
          }}
          restoreView={trackerRestoreView}
          jdId={job.id}
          jdTitle={job.title}
          jdShortId={job.job_id}
          jobVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : null}
          jdDisabled={jobInactive}
          /* Footer Invite More — the one Create / Send Assessment popup over
             this tracker. The tracker spans every assessment version of this
             job, so there is no single tracked version to fix: the popup
             shows its version cards. A send reloads the tracker. */
          inviteMoreDeniedReason="You do not have permission to invite candidates to an assessment"
          onInviteMore={canInviteToAssessment && canInviteJdAssessment ? () => {
            // Its Add units leaves the page: the way back reopens this tracker.
            rememberTrackerForResult('assessment');
            setInviteDialog({
              kind: 'assessment',
              candidates: [],
              preselect: false,
              onSent: () => setTrackerRefreshSignal((n) => n + 1),
            });
          } : undefined}
          // Keep the whole flow on this page: swap the popup for the same
          // inline detail view the Assessment Result tab opens, rather than
          // routing out to /assessments/{id}/results/details.
          onViewResult={(invitation) => {
            rememberTrackerForResult('assessment');
            setShowTrackInvitesModal(false);
            setViewingAssessmentResult({
              id: invitation.attempt_id,
              assessmentId: invitation.assessment_id,
              assessmentName: invitation.assessment_title,
              candidateName: invitation.candidate_name,
              candidateDisplayId: invitation.candidate_display_id,
            });
          }}
        />
      )}

      {/* AI Interview Track Invites — same page, no navigation away */}
      {trackAIInterviewConfig?.id && (
        <AIInterviewTrackInvitesModal
          isOpen={!!trackAIInterviewConfig}
          onClose={() => {
            setTrackAIInterviewConfig(null);
            setTrackerRestoreView(false);
            try { sessionStorage.removeItem(TRACK_INVITES_REOPEN_KEY); } catch { /* ignore */ }
          }}
          restoreView={trackerRestoreView}
          configId={trackAIInterviewConfig.id}
          jdDisabled={jobInactive}
          configArchived={isInterviewConfigArchived(trackAIInterviewConfig.status)}
          jdTitle={job.title}
          jdShortId={job.job_id}
          jobVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : undefined}
          hideJobVersionFilter
          // One job, one interview: every row shares both versions, so the
          // columns (and their filters) go — the header names them instead.
          hideVersionDetails
          // Completed rows offer View Result — swap the popup for the same
          // inline candidate result view the AI Interview Result tab opens.
          onViewResult={(inv) => {
            rememberTrackerForResult('interview');
            setTrackAIInterviewConfig(null);
            handleAIInterviewCandidateClick(inv.id);
          }}
          /* Footer Invite More — the one Create / Send AI Interview popup,
             opened on the tracked interview version over this tracker, which
             stays up and reloads its rows once the send lands. */
          refreshSignal={trackerRefreshSignal}
          inviteMoreDeniedReason="You do not have permission to invite candidates to an AI interview"
          onInviteMore={canInviteToAIInterview && canInviteJdAIInterview ? () => {
            const trackedId = trackAIInterviewConfig.id;
            // Its Add units leaves the page: the way back reopens this tracker.
            rememberTrackerForResult('interview');
            setInviteDialog({
              kind: 'interview',
              candidates: [],
              preselect: false,
              versionId: trackedId,
              onSent: () => setTrackerRefreshSignal((n) => n + 1),
            });
          } : undefined}
        />
      )}

      {/* Candidate detail fetch overlay — the row click loads the full session
          before the inline detail view can render. */}
      {loadingAIInterviewCandidate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-white/60 dark:bg-slate-950/60">
          <Loader2 className="w-8 h-8 animate-spin text-brand-blue" />
        </div>
      )}

      {draftAssessmentConflict && (
        <DraftAssessmentExistsModal
          draft={draftAssessmentConflict.draft}
          jdShortId={job.job_id}
          jobTitle={job.title}
          jobVersion={draftAssessmentConflict.jobVersion}
          message={"A draft version already exists for this assessment. Publish the existing draft before creating another version — open it to finish and publish, or cancel to stay here."}
          onClose={() => setDraftAssessmentConflict(null)}
          onOpenDraft={() => {
            const { draft } = draftAssessmentConflict;
            setDraftAssessmentConflict(null);
            const returnUrl = `/recruitment/job-details?id=${encodeURIComponent(job.id)}`;
            router.push(
              `/recruitment/assessments/create?step=configure&jd_id=${encodeURIComponent(draft.jd_id || job.id)}` +
              `&edit=${encodeURIComponent(draft.id)}` +
              `&from=job-details&jd_title=${encodeURIComponent(job.title || '')}` +
              `&returnUrl=${encodeURIComponent(returnUrl)}`
            );
          }}
        />
      )}

      <AssessmentVersionHistoryModal
        open={showAssessmentVersionHistory}
        onClose={() => setShowAssessmentVersionHistory(false)}
        jobId={job.id}
        jobTitle={job.title}
        jobShortId={job.job_id}
        jobVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : null}
      />

      <AIInterviewVersionHistoryModal
        open={showAIVersionHistory}
        onClose={() => setShowAIVersionHistory(false)}
        jobId={job.id}
        jobTitle={job.title}
        jobShortId={job.job_id}
        jobVersion={job.versionNumber && job.versionNumber > 0 ? job.versionNumber : null}
      />

      {/* Create / Send Assessment and Create / Send AI Interview — the AI
          Talent Match tab's two separate popups (one VersionInviteDialog per
          type). Up to 5 versions per type for this JD row; one version per
          send. Mounted only while open, so each opening starts fresh. */}
      {versionInviteDialogEl}

      </div>
      </div>
    </main>
  );
}

/* The AI Talent Match page's row-action button (AITalentMatchPage's
   ROW_ACTION_BUTTON_CLASS, the same string) — the AI Match tab's ⋮. */
const ROW_ACTION_BUTTON_CLASS =
  'inline-flex items-center justify-center p-2.5 rounded-lg border transition-all bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed';
/* …and its open state (ROW_ACTION_BUTTON_ACTIVE_CLASS there) — the ▾ of an expanded row. */
const ROW_ACTION_BUTTON_ACTIVE_CLASS =
  'inline-flex items-center justify-center p-2.5 rounded-lg border transition-all bg-brand-blue/10 border-brand-blue/30 text-brand-blue';

/* The ⓘ beside Actions › Score Selected (N) when N is less than the selection:
   says how many were picked, how many will score and how many are already
   scored. A Radix Popover (as ScoredResumesTable's "+N more") rather than the
   hover-only <Tooltip>, so a tap opens it on touch screens; a mouse also opens
   it on hover. Styled as that <Tooltip>'s bubble. It lives INSIDE a menu item,
   so its pointer/key events stop here — otherwise the item would take the
   tap as "Score Selected" and start scoring. Keyboard and screen-reader users
   get the same sentence through the item's aria-describedby. */
function ScoreSelectedInfo({ message }: { message: string }) {
  const [open, setOpen] = useState(false);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <IconButton bare label="Why is this count lower than the number selected?"
          type="button"
          aria-expanded={open}
          className="ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-gray-500 hover:text-brand-blue hover:bg-brand-blue/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 transition-colors cursor-help"
          onPointerDown={stop}
          onPointerUp={stop}
          onKeyDown={stop}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            // A mouse already opened it on hover — keep it; a tap toggles.
            const pointerType = (e.nativeEvent as PointerEvent).pointerType;
            if (pointerType !== 'mouse') setOpen((o) => !o);
          }}
        >
          <Info className="size-3.5" />
        </IconButton>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        role="tooltip"
        className="z-[9999] w-max max-w-[min(18rem,calc(100vw-2rem))] p-0 border-0 bg-transparent shadow-none overflow-visible"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDown={stop}
        onClick={stop}
      >
        <div className="bg-gray-700 text-white text-xs leading-snug px-3 py-2 rounded-lg shadow-lg whitespace-normal">
          {message}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AIMatchTabContent({
  toolbarPortal,
  persistKey,
  candidates,
  deletedCandidates = [],
  scoredResumes,
  scoredResumesLoaded,
  jobTitle,
  jobVersionNumber,
  canExport,
  sessions,
  loading,
  canRunAiMatch,
  jobLockedReason = null,
  selectionResetSignal = 0,
  onRunMatch,
  onScoreSelected,
  onScoreAll,
  onViewCandidate,
  onOpenInviteDrawer,
}: {
  /* When set, the search/filter toolbar portals into this node (the slot
     inside the tab-navigation card) instead of rendering inline above the
     table. Keeps all toolbar state local to this component. */
  toolbarPortal?: HTMLElement | null;
  /* sessionStorage key (per job) for the search / filters / sort / page, so
     opening a candidate or switching tabs and coming back keeps them. */
  persistKey: string;
  candidates: MatchedCandidate[];
  /* Results whose resume the account owner deleted (2026-11-19): name + email
     only. Shown as greyed rows after every real row (the last page), like
     Resume Scoring's, until the job is run again. Never selectable. */
  deletedCandidates?: MatchedCandidate[];
  scoredResumes: any[];
  /* False until this job's scored-resumes fetch has settled — until then an
     empty `scoredResumes` can't be read as "nobody is scored". */
  scoredResumesLoaded: boolean;
  jobTitle: string;
  jobVersionNumber?: number;
  canExport: boolean;
  sessions: AIMatchSessionResponse[];
  loading: boolean;
  canRunAiMatch: boolean;
  /* A disabled / archived JD: Run AI Match and Score (row and Score
     Selected) stay visible, greyed out with this as the reason. */
  jobLockedReason?: string | null;
  /* Bumped by the parent after a bulk action on the ticked rows succeeds
     (an invite send); each change clears the selection. */
  selectionResetSignal?: number;
  onRunMatch: () => void;
  onScoreSelected: (selected: MatchedCandidate[]) => void;
  onScoreAll: () => void;
  onViewCandidate?: (candidate: MatchedCandidate) => void;
  /* Create / Send Assessment | AI Interview from the Actions menu: opens that
     type's own popup (VersionInviteDialog) over this table,
     with the ticked candidates. Whether a version exists or not, the drawer
     handles it — pick one, or create the next. */
  onOpenInviteDrawer: (kind: InviteKind, selected: MatchedCandidate[]) => void;
}) {
  const runMatchBlockedReason = !canRunAiMatch
    ? 'You do not have permission to run AI Talent Match'
    : jobLockedReason ?? null;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // A bulk action on the selection succeeded upstream — drop the selection
  // (the Actions bar hides with it).
  useEffect(() => {
    if (selectionResetSignal > 0) setSelectedIds(new Set());
  }, [selectionResetSignal]);
  /* Rows opened to show their remaining details (Phone, Location, Skills,
     Uploaded By / Date, Attachments) — display only. */
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(new Set());
  const toggleRowExpanded = (resumeId: string) =>
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(resumeId)) next.delete(resumeId);
      else return new Set([resumeId]);
      return next;
    });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterThreshold, setFilterThreshold] = useState(0);
  const [filterPhone, setFilterPhone] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterExperienceMin, setFilterExperienceMin] = useState<number | ''>('');
  const [filterExperienceMax, setFilterExperienceMax] = useState<number | ''>('');
  const [filterResumeVersion, setFilterResumeVersion] = useState('');
  const [filterScored, setFilterScored] = useState('');
  const [filterUploadedBy, setFilterUploadedBy] = useState('');
  const [filterUploadedFrom, setFilterUploadedFrom] = useState('');
  const [filterUploadedTo, setFilterUploadedTo] = useState('');
  const [sortBy, setSortBy] = useState<'rank' | 'name' | 'score' | 'experience'>('rank');
  /* Direction toggle mirroring the Job Openings master's Sort control — same
     'desc' default, applied uniformly to whichever field `sortBy` selects. */
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [displayMode, setDisplayMode] = useState<ListDisplayMode>('list');
  // Phones (<768px): list only - the toggle is hidden and grid is never used there
  const isMobile = useIsMobile();
  const effectiveDisplayMode: ListDisplayMode = isMobile ? 'list' : displayMode;
  const listStateRestored = useListStatePersistence(
    persistKey,
    {
      searchQuery, filterThreshold, filterPhone, filterLocation, filterExperienceMin, filterExperienceMax,
      filterResumeVersion, filterScored, filterUploadedBy, filterUploadedFrom, filterUploadedTo,
      sortBy, sortOrder, currentPage, itemsPerPage, displayMode,
    },
    (s) => {
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.filterThreshold === 'number') setFilterThreshold(s.filterThreshold);
      if (typeof s.filterPhone === 'string') setFilterPhone(s.filterPhone);
      if (typeof s.filterLocation === 'string') setFilterLocation(s.filterLocation);
      if (typeof s.filterExperienceMin === 'number' || s.filterExperienceMin === '') setFilterExperienceMin(s.filterExperienceMin);
      if (typeof s.filterExperienceMax === 'number' || s.filterExperienceMax === '') setFilterExperienceMax(s.filterExperienceMax);
      if (typeof s.filterResumeVersion === 'string') setFilterResumeVersion(s.filterResumeVersion);
      if (typeof s.filterUploadedBy === 'string') setFilterUploadedBy(s.filterUploadedBy);
      if (typeof s.filterUploadedFrom === 'string') setFilterUploadedFrom(s.filterUploadedFrom);
      if (typeof s.filterUploadedTo === 'string') setFilterUploadedTo(s.filterUploadedTo);
      if (s.sortBy === 'rank' || s.sortBy === 'name' || s.sortBy === 'score' || s.sortBy === 'experience') setSortBy(s.sortBy);
      if (s.sortOrder === 'asc' || s.sortOrder === 'desc') setSortOrder(s.sortOrder);
      if (s.displayMode === 'list' || s.displayMode === 'grid') setDisplayMode(s.displayMode);
      if (typeof s.itemsPerPage === 'number' && s.itemsPerPage > 0) setItemsPerPage(s.itemsPerPage);
      // Page last, after everything that would otherwise send it back to 1.
      if (typeof s.currentPage === 'number' && s.currentPage > 0) setCurrentPage(s.currentPage);
    },
  );
  /* The secondary filters (phone / location / experience range) collapse behind
     a "More Filters" toggle so this tab's toolbar reads as one row like the Job
     Openings master and the sibling tabs, rather than an always-expanded second
     row. */
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  /* The More Filters popup edits this copy (taken when it opens); Apply writes
     it back, closing without Apply leaves the list as it was. */
  const EMPTY_MORE_DRAFT = { phone: '', expMin: '' as number | '', expMax: '' as number | '', resumeVersion: '', scored: '', uploadedBy: '', uploadedFrom: '', uploadedTo: '' };
  const [moreDraft, setMoreDraft] = useState<typeof EMPTY_MORE_DRAFT>(EMPTY_MORE_DRAFT);
  const moreDraftActive = moreDraft.phone !== '' || moreDraft.expMin !== '' || moreDraft.expMax !== '' ||
    moreDraft.resumeVersion !== '' || moreDraft.scored !== '' || moreDraft.uploadedBy !== '' || moreDraft.uploadedFrom !== '' || moreDraft.uploadedTo !== '';
  const aiMatchActiveFilterCount =
    (filterPhone.trim() !== '' ? 1 : 0) +
    (filterLocation.trim() !== '' ? 1 : 0) +
    (filterExperienceMin !== '' ? 1 : 0) +
    (filterExperienceMax !== '' ? 1 : 0) +
    (filterResumeVersion !== '' ? 1 : 0) +
    (filterScored !== '' ? 1 : 0) +
    (filterUploadedBy !== '' ? 1 : 0) +
    (filterUploadedFrom !== '' ? 1 : 0) +
    (filterUploadedTo !== '' ? 1 : 0) +
    (filterThreshold !== 0 ? 1 : 0);
  const clearAiMatchFilters = () => {
    setFilterThreshold(0);
    setFilterPhone('');
    setFilterLocation('');
    setFilterExperienceMin('');
    setFilterExperienceMax('');
    setFilterResumeVersion('');
    setFilterScored('');
    setFilterUploadedBy('');
    setFilterUploadedFrom('');
    setFilterUploadedTo('');
  };
  // One tag per filter the More Filters badge counts, so the two always agree.
  const aiMatchFilterChips: FilterChip[] = [
    filterThreshold !== 0 && { key: 'threshold', label: 'Match', value: `${filterThreshold}%+`, onRemove: () => setFilterThreshold(0) },
    filterPhone.trim() !== '' && { key: 'phone', label: 'Phone', value: filterPhone.trim(), onRemove: () => setFilterPhone('') },
    filterLocation.trim() !== '' && { key: 'location', label: 'Location', value: filterLocation.trim(), onRemove: () => setFilterLocation('') },
    filterExperienceMin !== '' && { key: 'expMin', label: 'Experience (min)', value: `${filterExperienceMin} yrs`, onRemove: () => setFilterExperienceMin('') },
    filterExperienceMax !== '' && { key: 'expMax', label: 'Experience (max)', value: `${filterExperienceMax} yrs`, onRemove: () => setFilterExperienceMax('') },
    filterResumeVersion !== '' && { key: 'resumeVersion', label: 'Resume Version', value: `v${filterResumeVersion}`, onRemove: () => setFilterResumeVersion('') },
    filterScored !== '' && { key: 'scored', label: 'Scored Status', value: filterScored === 'scored' ? 'Scored' : 'Not Scored', onRemove: () => setFilterScored('') },
    filterUploadedBy !== '' && { key: 'uploadedBy', label: 'Uploaded By', value: filterUploadedBy, onRemove: () => setFilterUploadedBy('') },
    filterUploadedFrom !== '' && { key: 'uploadedFrom', label: 'Uploaded From', value: formatISTDate(`${filterUploadedFrom}T00:00:00`), onRemove: () => setFilterUploadedFrom('') },
    filterUploadedTo !== '' && { key: 'uploadedTo', label: 'Uploaded To', value: formatISTDate(`${filterUploadedTo}T00:00:00`), onRemove: () => setFilterUploadedTo('') },
  ].filter(Boolean) as FilterChip[];

  // Attachments column → Version History popup. Same fetch-and-fallback
  // pattern as the standalone AI Talent Match page's handleAttachmentsClick:
  // real versions when the API has them, else a single synthetic "version 1"
  // built from the candidate's own row so the popup never shows empty for a
  // resume that predates version tracking.
  const [selectedVersionsCandidate, setSelectedVersionsCandidate] = useState<MatchedCandidate | null>(null);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [realVersionsData, setRealVersionsData] = useState<any[]>([]);

  const handleAttachmentsClick = async (candidate: MatchedCandidate) => {
    if (!candidate.resumeId) {
      toast.error('Resume ID not found');
      return;
    }

    setSelectedVersionsCandidate(candidate);
    setLoadingVersions(true);
    setRealVersionsData([]);

    try {
      const response = await resumeService.getVersions(candidate.resumeId);
      let versions = Array.isArray(response) ? response : [];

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

      setRealVersionsData(versions);
    } catch (error) {
      console.error('[Attachments] Failed to fetch resume versions:', error);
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

  const scoredResumeIds = useMemo(() => new Set(scoredResumes.map((r: any) => r.resume_id).filter(Boolean)), [scoredResumes]);
  // More Filters options — the distinct values in this job's match results.
  const uploadedByOptions = useMemo(() => Array.from(new Set(candidates.map(c => c.uploadedByName || c.uploadedBy || '').filter(Boolean)))
    .sort((a, b) => a.localeCompare(b))
    .map(name => ({ value: name, label: name })), [candidates]);
  const locationOptions = useMemo(() => Array.from(new Set(candidates.map(c => c.location?.trim() || '').filter(Boolean)))
    .sort((a, b) => a.localeCompare(b))
    .map(loc => ({ value: loc, label: loc })), [candidates]);
  const resumeVersionOptions = useMemo(() => Array.from(new Set(candidates.map(c => c.resumeVersion ?? 1)))
    .sort((a, b) => a - b)
    .map(n => ({ value: String(n), label: `v${n}` })), [candidates]);

  const filteredCandidates = useMemo(() => {
    const filtered = candidates.filter(candidate => {
      const matchesThreshold = candidate.matchScore >= filterThreshold;
      const matchesSearch = searchQuery === '' ||
        candidate.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        candidate.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (candidate.email && candidate.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        candidate.skills.some(skill => skill.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesPhone = filterPhone === '' ||
        (candidate.phone && (
          candidate.phone.toLowerCase().includes(filterPhone.toLowerCase()) ||
          candidate.phone.replace(/[^0-9]/g, '').includes(filterPhone.replace(/[^0-9]/g, ''))
        ));
      const matchesLocation = filterLocation === '' ||
        candidate.location?.trim() === filterLocation;
      // 'Not specified' (no / zero experience) parses to NaN: count it as 0 years.
      const candidateExp = parseFloat(candidate.experience ?? '') || 0;
      const matchesExpMin = filterExperienceMin === '' || candidateExp >= filterExperienceMin;
      const matchesExpMax = filterExperienceMax === '' || candidateExp <= filterExperienceMax;
      const matchesResumeVersion = filterResumeVersion === '' || String(candidate.resumeVersion ?? 1) === filterResumeVersion;
      const isScored = !!candidate.resumeId && scoredResumeIds.has(candidate.resumeId);
      const matchesScored = filterScored === '' || (filterScored === 'scored' ? isScored : !isScored);
      const matchesUploadedBy = filterUploadedBy === '' || (candidate.uploadedByName || candidate.uploadedBy || '') === filterUploadedBy;
      // The IST day the Uploaded Date column shows.
      const uploadedDay = candidate.uploadDate ? toISODateIST(candidate.uploadDate) : '';
      const matchesUploadedFrom = filterUploadedFrom === '' || (!!uploadedDay && uploadedDay >= filterUploadedFrom);
      const matchesUploadedTo = filterUploadedTo === '' || (!!uploadedDay && uploadedDay <= filterUploadedTo);
      return matchesThreshold && matchesSearch && matchesPhone && matchesLocation && matchesExpMin && matchesExpMax &&
        matchesResumeVersion && matchesScored && matchesUploadedBy && matchesUploadedFrom && matchesUploadedTo;
    });

    const sorted = [...filtered];
    /* Ascending comparator per field; the direction toggle (sortOrder) then
       flips it — the same model the Job Openings master Sort control uses. */
    const ascCompare: Record<'rank' | 'name' | 'score' | 'experience', (a: MatchedCandidate, b: MatchedCandidate) => number> = {
      rank: (a, b) => (a.rank || 0) - (b.rank || 0),
      name: (a, b) => a.name.localeCompare(b.name),
      score: (a, b) => a.matchScore - b.matchScore,
      experience: (a, b) => (parseFloat(a.experience || '0') || 0) - (parseFloat(b.experience || '0') || 0),
    };
    const dir = sortOrder === 'asc' ? 1 : -1;
    sorted.sort((a, b) => dir * ascCompare[sortBy](a, b));
    return sorted;
  }, [candidates, searchQuery, filterThreshold, filterPhone, filterLocation, filterExperienceMin, filterExperienceMax, filterResumeVersion, filterScored, scoredResumeIds, filterUploadedBy, filterUploadedFrom, filterUploadedTo, sortBy, sortOrder]);

  // Reset to page 1 whenever the filtered/sorted set changes shape, so a
  // narrowing filter never leaves the view stranded on a now-empty page —
  // but not when the saved state is restored on return (the page survives).
  useResetPageOnChange(
    [searchQuery, filterThreshold, filterPhone, filterLocation, filterExperienceMin, filterExperienceMax, filterResumeVersion, filterScored, filterUploadedBy, filterUploadedFrom, filterUploadedTo, sortBy, sortOrder],
    () => setCurrentPage(1),
    listStateRestored,
  );

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedCandidates = filteredCandidates.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );
  const deletedQuery = searchQuery.toLowerCase();
  const pageDeleted = safeCurrentPage === totalPages
    ? deletedCandidates.filter((c) => !deletedQuery
      || (c.name || '').toLowerCase().includes(deletedQuery)
      || (c.email || '').toLowerCase().includes(deletedQuery))
    : [];
  const hasRows = filteredCandidates.length > 0 || pageDeleted.length > 0;
  const deletedNote = (
    <>
      <span className={RESUME_DELETED_BADGE_CLASS}>{RESUME_DELETED_BADGE_LABEL}</span>
      <span className="mt-1 block max-w-[320px] whitespace-normal text-2xs text-gray-500 dark:text-slate-400">
        {RESUME_DELETED_ROW_MESSAGE} Removed from this list when you run AI Talent Match again.
      </span>
    </>
  );

  const toggleSelect = (resumeId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(resumeId)) next.delete(resumeId);
      else next.add(resumeId);
      return next;
    });
  };

  const unscoredCount = candidates.filter((c) => !scoredResumeIds.has(c.resumeId)).length;
  const selectedCandidates = candidates.filter((c) => selectedIds.has(c.resumeId));
  /* Score Selected runs only on the ticked candidates NOT yet scored against
     this job version — the AI Talent Match page's Score Resumes rule
     (`!scoreIdFor(jobId, resumeId)`), read here from this job's own scored
     resumes, the same set Score All and the Scored Status column use. The
     menu label's count is this list's length, so it is exactly what runs. */
  const scoreEligibleCandidates = selectedCandidates.filter(
    (c) => !!c.resumeId && !scoredResumeIds.has(c.resumeId),
  );
  /* An archived resume in the selection blocks Score and both invites — the
     AI Talent Match page's and Scored Resumes' lockout. */
  const selectionArchivedLock = selectedCandidates.some((c) => c.isArchived) ? ARCHIVED_RESUME_MESSAGE : null;

  /* Actions › Export — the AI Talent Match page's Export Matched Candidates:
     same CSV / Excel picker, columns, saved column prefs and exportData
     writer, on the ticked candidates. */
  const [showExportModal, setShowExportModal] = useState(false);
  const candidateExportColumns: ExportColumn[] = [
    { key: 'rank', header: 'Matched Rating' },
    { key: 'name', header: 'Candidate Name' },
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
    const title = jobTitle || 'Candidates';
    const jobVersion = jobVersionNumber ? `v${jobVersionNumber}` : '-';
    const rows = selectedCandidates.map((c) => ({
      rank: c.rank ?? '-',
      name: c.name || 'Unknown',
      jobTitle: title,
      jobVersion,
      email: c.email || '-',
      phone: c.phone || '-',
      location: c.location || '-',
      skills: (c.skills || []).join(', '),
      experience: c.experience || '-',
      // A bare user UUID isn't a name — the page's formatUploadedBy rule.
      uploadedBy: c.uploadedByName && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.uploadedByName)
        ? c.uploadedByName
        : 'System',
      uploadDate: c.uploadDate ? formatISTDate(c.uploadDate) : '-',
      resumeVersion: `v${c.resumeVersion || 1}`,
      attachments: c.attachmentCount || 1,
      scoredStatus: scoredResumeIds.has(c.resumeId) ? 'Scored' : 'Not Scored',
    }));
    const cols = picked ? candidateExportColumns.filter((col) => picked.includes(col.header)) : candidateExportColumns;
    await exportData(format, rows, cols, `AI_Talent_Match_${title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`, {
      sheetName: 'AI Talent Match',
      title: `${title} - AI Talent Match`,
    });
    toast.success(`Exported ${rows.length} candidate${rows.length !== 1 ? 's' : ''} to ${format === 'xlsx' ? 'Excel' : 'CSV'}`);
    // Export succeeded: clear the selection (hides the Actions bar). No refresh — nothing changed.
    setSelectedIds(new Set());
  };

  /* Create / Send Assessment | AI Interview — the Scored Resumes tab's
     permission reads (`true`: this tab always has its own AI interview path,
     the drawer). */
  const { canCreateAssessments, assessmentDeniedReason, mayInviteAIInterview, aiInterviewDeniedReason } =
    useScoringActionPermissions(true);

  /* The Select All pill's three scopes, same as the Job Openings master:
     add the current page's rows, select every filtered candidate, or clear. */
  const selectCurrentPage = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      paginatedCandidates.forEach((c) => next.add(c.resumeId));
      return next;
    });
  const deselectCurrentPage = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      paginatedCandidates.forEach((c) => next.delete(c.resumeId));
      return next;
    });
  const selectAllCandidates = () => setSelectedIds(new Set(filteredCandidates.map((c) => c.resumeId)));
  const clearSelection = () => setSelectedIds(new Set());
  const allCandidatesSelected =
    filteredCandidates.length > 0 && filteredCandidates.every((c) => selectedIds.has(c.resumeId));
  const currentPageSelected =
    paginatedCandidates.length > 0 && paginatedCandidates.every((c) => selectedIds.has(c.resumeId));

  if (loading) {
    /* Mirrors this tab's real layout: a search + filters card, then the
       AI-match table with the same columns in order (per-row select, Match
       Rating, Candidate Name, Email, Phone, Location, Skills, Experience,
       Uploaded By, Uploaded Date, Scored Status, Attachments). The select
       column's HEADER is empty (no Select-All checkbox there). */
    return (
      <div className="space-y-4">
        <div className="tf-panel p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-10 flex-1 min-w-[200px] rounded-lg" />
            <Skeleton className="h-10 w-32 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-10 w-40 rounded-lg" />
            <Skeleton className="h-10 w-40 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
        </div>
        <div className="tf-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full md:min-w-[880px] table-auto">
              <thead className="[&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
                <tr>
                  <th className="tf-th-cell w-10 tf-th" aria-label="Select" />
                  {['Rating', 'Candidate', 'Experience', 'Resume Version', 'Scored Status', 'Actions'].map((h) => (
                    <th key={h} className="tf-th-cell text-left tf-th"><Skeleton className="h-3 w-20" /></th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {Array.from({ length: 8 }).map((_, r) => (
                  <tr key={r}>
                    <td className="tf-td"><Skeleton className="h-4 w-4 rounded" /></td>
                    <td className="tf-td"><Skeleton className="h-7 w-7 rounded-full mx-auto" /></td>
                    <td className="tf-td">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-44 mt-1.5" />
                    </td>
                    <td className="tf-td"><Skeleton className="h-4 w-16" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-8 rounded-full mx-auto" /></td>
                    <td className="tf-td"><Skeleton className="h-5 w-20 rounded-full" /></td>
                    <td className="tf-td"><Skeleton className="h-9 w-9 rounded-lg ml-auto" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (candidates.length === 0 && deletedCandidates.length === 0) {
    return (
      <TabEmptyState
        bordered
        icon={Brain}
        illustration={<TalentMatchIllustration />}
        title="No AI Talent Match Results Yet"
        description="Run an AI Talent Match session to find the best candidates for this role."
        action={(
          <Button
            variant="primary"
            onClick={() => { if (!runMatchBlockedReason) onRunMatch(); }}
            aria-disabled={!!runMatchBlockedReason || undefined}
            title={runMatchBlockedReason ?? undefined}
            className={`${(runMatchBlockedReason ? 'opacity-60 cursor-not-allowed' : undefined) ?? ''} disabled:opacity-50`}
            icon={<Sparkles className="w-4 h-4" />}
          >
            Run AI Match
          </Button>
        )}
      />
    );
  }

  return (
    /* mb-5: the same trailing gap the Assessments Results / AI Interview
       Result tab bodies end with, so the table / pagination isn't pressed
       against the page card's bottom edge. */
    <div className="space-y-4 mb-5">
      <ExportFormatModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Matched Candidates"
        recordCount={selectedCandidates.length}
        selected
        columns={candidateExportColumns.map((c) => c.header)}
        columnPrefsKey="aiTalentMatchResultsExportColumns"
        defaultOffColumns={['Phone', 'Location', 'Skills', 'Attachments']}
        onExport={handleExportCandidates}
      />
      {/* Search & Filters — the shared ListToolbar. When a portal slot is given
          (the tab-navigation card's toolbar row) it renders there, so the
          controls read as the second row of the tab card rather than a detached
          panel. Without a slot it falls back to rendering inline above the
          table (e.g. if this component is ever reused outside the tab card). */}
      {(() => {
        const toolbar = (
          <ListToolbar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchDebounceMs={0}
          searchPlaceholder="Search candidates..."
          /* Lay out by the tab card's width: search takes its own row until
             the card is wide enough, instead of shrinking to an icon beside
             Select All and the controls (tablet widths). */
          fitToContainer
          /* The built-in More Filters (and Reset) at the 36px band via
             `compactButtons` — the same buttons the sibling result tabs use. */
          /* More Filters opens a popup beside the button (a bottom sheet on
             phones); its fields edit `moreDraft` until Apply. */
          onFiltersOpenChange={(open) => {
            if (open) setMoreDraft({
              phone: filterPhone, expMin: filterExperienceMin, expMax: filterExperienceMax,
              resumeVersion: filterResumeVersion, scored: filterScored, uploadedBy: filterUploadedBy, uploadedFrom: filterUploadedFrom, uploadedTo: filterUploadedTo,
            });
            setShowMoreFilters(open);
          }}
          // Active filter tags: a popup on hovering More Filters (laptop / desktop).
          filterChips={aiMatchFilterChips}
          compactButtons
          filtersOpen={showMoreFilters}
          activeFilterCount={aiMatchActiveFilterCount}
          filtersApplied={aiMatchActiveFilterCount > 0}
          onClearFilters={clearAiMatchFilters}
          /* h-9 on the List/Grid switch at every width so it lines up with
             Select All on phones too (36px, 16px icons), not only from sm. */
          /* Always passed: `trailing` is what switches ListToolbar to its even,
             stacked tab-card layout on narrow widths. Below md (useIsMobile's
             768px) the switch itself is hidden and the list is forced. */
          trailing={<ListViewToggle value={displayMode} onChange={setDisplayMode} className="h-9 [&>button]:p-2 [&_svg]:w-4 [&_svg]:h-4 max-md:!hidden" />}
          beforeSearch={
            <>
              {/* Select All — the shared ToolbarSelectAll (this page / all /
                  clear), the same pill the sibling result tabs carry. */}
              <ToolbarSelectAll
                selectedCount={selectedIds.size}
                allSelected={allCandidatesSelected}
                pageCount={paginatedCandidates.length}
                pageSelected={currentPageSelected}
                onSelectPage={selectCurrentPage}
                onDeselectPage={deselectCurrentPage}
                totalCount={filteredCandidates.length}
                onSelectAll={selectAllCandidates}
                onClear={clearSelection}
              />
            </>
          }
          /* Order: Select All → Search → All Matches → Sort → More Filters
             (ListToolbar's own, right after these) → Grid/List. All h-9. */
          leadingActions={
            <>
              {/* Match threshold + sort — the shared ToolbarFilterSelect /
                  SortByControl, so these are the very controls the sibling
                  result tabs render rather than hand-rolled copies. */}
              <ToolbarFilterSelect
                value={String(filterThreshold)}
                onChange={(value) => setFilterThreshold(Number(value))}
                ariaLabel="Filter by match threshold"
              >
                <option value={0}>All Matches</option>
                <option value={50}>50%+ Match</option>
                <option value={70}>70%+ Match</option>
                <option value={85}>85%+ Match</option>
              </ToolbarFilterSelect>
              {locationOptions.length > 0 && (
                <SearchableSelect
                  variant="pill"
                  triggerClassName="w-40"
                  value={filterLocation}
                  onChange={setFilterLocation}
                  options={locationOptions}
                  allLabel="All Locations"
                  placeholder="All Locations"
                  searchPlaceholder="Search location..."
                  ariaLabel="Filter by location"
                />
              )}
              <SortByControl<typeof sortBy>
                value={sortBy}
                order={sortOrder}
                options={[
                  { value: 'rank', label: 'Rating' },
                  { value: 'name', label: 'Name' },
                  { value: 'score', label: 'Score' },
                  { value: 'experience', label: 'Experience' },
                ]}
                onChange={setSortBy}
                onToggleOrder={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              />
            </>
          }
          /* Run Match — right beside More Filters, only while nothing is
             ticked: a selection swaps it out for the Actions menu, and
             clearing the selection brings it back. Same permission gate and
             handler as the empty state's Run AI Match. */
          afterFiltersActions={selectedIds.size === 0 ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => { if (!runMatchBlockedReason) onRunMatch(); }}
              aria-disabled={!!runMatchBlockedReason || undefined}
              title={runMatchBlockedReason ?? undefined}
              icon={<Sparkles className="w-4 h-4" />}
              className={`sm:h-9 whitespace-nowrap${runMatchBlockedReason ? ' opacity-60 cursor-not-allowed' : ''}`}
            >
              Run Match
            </Button>
          ) : undefined}
          /* No in-toolbar count label — the tab navigation's own badge already
             shows the candidate count, so a "18 candidates" pill here only
             duplicated it (and the siblings don't carry one). */
          filtersPopover={
            <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
              <div>
                <label className="block tf-label mb-1.5">Phone</label>
                <input
                  type="text"
                  value={moreDraft.phone}
                  onChange={(e) => setMoreDraft((d) => ({ ...d, phone: e.target.value }))}
                  placeholder="Filter by phone..."
                  className="tf-input"
                />
              </div>
              <FilterRangeRow>
              <div>
                <label className="block tf-label mb-1.5">Experience (min)</label>
                <input
                  type="number"
                  value={moreDraft.expMin}
                  onChange={(e) => setMoreDraft((d) => ({ ...d, expMin: e.target.value === '' ? '' : Number(e.target.value) }))}
                  placeholder="Min exp"
                  className="tf-input"
                />
              </div>
              <div>
                <label className="block tf-label mb-1.5">Experience (max)</label>
                <input
                  type="number"
                  value={moreDraft.expMax}
                  onChange={(e) => setMoreDraft((d) => ({ ...d, expMax: e.target.value === '' ? '' : Number(e.target.value) }))}
                  placeholder="Max exp"
                  className="tf-input"
                />
              </div>
              </FilterRangeRow>
              <div>
                <label className="block tf-label mb-1.5">Resume Version</label>
                <SearchableSelect
                  className="w-full"
                  value={moreDraft.resumeVersion}
                  onChange={(val) => setMoreDraft((d) => ({ ...d, resumeVersion: val }))}
                  options={resumeVersionOptions}
                  allLabel="All Versions"
                  placeholder="All Versions"
                  searchPlaceholder="Search version..."
                  ariaLabel="Resume Version"
                />
              </div>
              <FilterRangeRow>
                <div className="min-w-0">
                  <label htmlFor="ai-match-uploaded-from" className="block tf-label mb-1.5">Uploaded From</label>
                  <DateField
                    id="ai-match-uploaded-from"
                    aria-label="Uploaded from"
                    value={moreDraft.uploadedFrom}
                    max={moreDraft.uploadedTo || undefined}
                    onChange={(v) => setMoreDraft((d) => ({ ...d, uploadedFrom: v }))}
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="ai-match-uploaded-to" className="block tf-label mb-1.5">Uploaded To</label>
                  <DateField
                    id="ai-match-uploaded-to"
                    aria-label="Uploaded to"
                    value={moreDraft.uploadedTo}
                    min={moreDraft.uploadedFrom || undefined}
                    onChange={(v) => setMoreDraft((d) => ({ ...d, uploadedTo: v }))}
                  />
                </div>
              </FilterRangeRow>
              <div>
                <label className="block tf-label mb-1.5">Uploaded By</label>
                <SearchableSelect
                  className="w-full"
                  value={moreDraft.uploadedBy}
                  onChange={(val) => setMoreDraft((d) => ({ ...d, uploadedBy: val }))}
                  options={uploadedByOptions}
                  allLabel="All Uploaders"
                  placeholder="All Uploaders"
                  searchPlaceholder="Search uploader..."
                  ariaLabel="Uploaded By"
                />
              </div>
            </div>
            {/* Active filter tags as the popup's last line — phones / tablets only. */}
            <FilterChipsPanelLine chips={aiMatchFilterChips} />
            </>
          }
          filtersPopoverFooter={
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!moreDraftActive}
                onClick={() => setMoreDraft(EMPTY_MORE_DRAFT)}
              >
                Clear all
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setFilterPhone(moreDraft.phone);
                  setFilterExperienceMin(moreDraft.expMin);
                  setFilterExperienceMax(moreDraft.expMax);
                  setFilterResumeVersion(moreDraft.resumeVersion);
                  setFilterScored(moreDraft.scored);
                  setFilterUploadedBy(moreDraft.uploadedBy);
                  setFilterUploadedFrom(moreDraft.uploadedFrom);
                  setFilterUploadedTo(moreDraft.uploadedTo);
                  setShowMoreFilters(false);
                }}
              >
                Apply
              </Button>
            </div>
          }
          />
        );
        /* Actions + Clear — once something is ticked, their own full-width
           row under the toolbar (Score, Invite to Assessment / AI Interview,
           Export). Rendered outside ListToolbar: its `beforeSearch` slot is
           a shrink-wrapped box beside Select All, so a row inside it
           wrapped cramped and misaligned. h-9 matches the toolbar band.
           Below sm both buttons split the row edge to edge, like the
           stacked toolbar lines above them. */
        const bulkActionsRow = selectedIds.size > 0 ? (
          <StickyBulkBar className="tf-tb-bulk flex flex-wrap items-center gap-2 mb-3 [&>*]:flex-1 sm:[&>*]:flex-none animate-in fade-in slide-in-from-top-1 duration-200">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="relative h-9 px-3 rounded-lg font-medium text-sm whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 hover:border-gray-300 data-[state=open]:bg-gray-200 shadow-sm animate-in fade-in zoom-in-95 duration-300"
                  aria-label={`Actions for ${selectedIds.size} selected`}
                >
                  <span aria-hidden className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-brand-orange opacity-75 animate-ping [animation-iteration-count:4]" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-orange ring-2 ring-white dark:ring-[var(--surface)]" />
                  </span>
                  Actions ({selectedIds.size})
                  <ChevronDown className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64 overflow-hidden !rounded-lg !bg-white dark:!bg-[var(--surface)] !pt-0 !pb-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-2xs font-semibold uppercase tracking-wide text-gray-500">
                  {selectedIds.size.toLocaleString()} selected
                  <ArchivedResumesNote count={selectedCandidates.filter((c) => c.isArchived).length} />
                </div>
                {/* (N) is the ticked candidates still unscored for this
                    job version — not the selection size — and only they
                    are sent. Nothing left to score (or the scored list
                    still loading) greys it out with the reason, the AI
                    Talent Match page's disabled Score Resumes row. */}
                {(() => {
                  /* All three from the same lists the count and the run
                     use — the selection and its unscored subset. */
                  const selectedCount = selectedCandidates.length;
                  const eligibleCount = scoreEligibleCandidates.length;
                  const alreadyCount = selectedCount - eligibleCount;
                  const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
                  const scoreLockReason = jobLockedReason || selectionArchivedLock;
                  if (scoreLockReason) {
                    return (
                      <DropdownMenuItem className="flex !items-start gap-2.5 px-4 py-2.5 text-sm text-gray-400" disabled>
                        <ClipboardList className="w-4 h-4 text-gray-500 mt-0.5" />
                        <span className="min-w-0">
                          <span className="block">Score Selected</span>
                          <span className="block tf-micro-hint normal-case whitespace-normal">{scoreLockReason}</span>
                        </span>
                      </DropdownMenuItem>
                    );
                  }
                  if (!scoredResumesLoaded || eligibleCount === 0) {
                    // Disabled items take no pointer events, so the reason
                    // is spelled out on the row itself, not behind an ⓘ.
                    return (
                      <DropdownMenuItem className="flex !items-start gap-2.5 px-4 py-2.5 text-sm text-gray-400" disabled>
                        <ClipboardList className="w-4 h-4 text-gray-500 mt-0.5" />
                        <span className="min-w-0">
                          <span className="block">Score Selected{scoredResumesLoaded ? ' (0)' : ''}</span>
                          <span className="block tf-micro-hint normal-case whitespace-normal">
                            {!scoredResumesLoaded
                              ? 'Checking scored status…'
                              : selectedCount === 1
                                ? 'This candidate has already been scored for this job version, so there is no one to score.'
                                : `All ${selectedCount.toLocaleString()} selected candidates have already been scored for this job version, so none are eligible.`}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    );
                  }
                  // Only when some of the selection is excluded — a fully
                  // eligible selection needs no explanation.
                  const explanation = alreadyCount > 0
                    ? `You selected ${plural(selectedCount, 'candidate', 'candidates')}, but only ${eligibleCount.toLocaleString()} ${eligibleCount === 1 ? 'is' : 'are'} eligible for scoring. The remaining ${plural(alreadyCount, 'candidate has', 'candidates have')} already been scored for this job version.`
                    : null;
                  return (
                    <DropdownMenuItem
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer"
                      aria-describedby={explanation ? 'ai-match-score-selected-why' : undefined}
                      onSelect={() => {
                        if (alreadyCount > 0) toast.info(`${alreadyCount} already scored — scoring the other ${eligibleCount}.`);
                        onScoreSelected(scoreEligibleCandidates);
                      }}
                    >
                      <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                      <span>Score Selected ({eligibleCount.toLocaleString()})</span>
                      {explanation && (
                        <>
                          <span id="ai-match-score-selected-why" className="sr-only">{explanation}</span>
                          <ScoreSelectedInfo message={explanation} />
                        </>
                      )}
                    </DropdownMenuItem>
                  );
                })()}
                {/* Create / Send — the version drawer, on that type. The
                    same icons and permission reads the invite items used. */}
                <DropdownMenuItem
                  aria-disabled={!canCreateAssessments || !!selectionArchivedLock || undefined}
                  title={selectionArchivedLock ?? (!canCreateAssessments ? assessmentDeniedReason : undefined)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canCreateAssessments && !selectionArchivedLock ? 'cursor-pointer' : 'text-gray-400 opacity-60 cursor-not-allowed'}`}
                  onSelect={(e) => {
                    if (!canCreateAssessments || selectionArchivedLock) {
                      e.preventDefault();
                      return;
                    }
                    onOpenInviteDrawer('assessment', selectedCandidates);
                  }}
                >
                  <ClipboardList className="w-4 h-4 text-menu-icon-view" />
                  <span>Create / Send Assessment </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  aria-disabled={!mayInviteAIInterview || !!selectionArchivedLock || undefined}
                  title={selectionArchivedLock ?? (!mayInviteAIInterview ? aiInterviewDeniedReason : undefined)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${mayInviteAIInterview && !selectionArchivedLock ? 'cursor-pointer' : 'text-gray-400 opacity-60 cursor-not-allowed'}`}
                  onSelect={(e) => {
                    if (!mayInviteAIInterview || selectionArchivedLock) {
                      e.preventDefault();
                      return;
                    }
                    onOpenInviteDrawer('interview', selectedCandidates);
                  }}
                >
                  <Video className="w-4 h-4 text-menu-icon-ai" />
                  <span>Create / Send AI Interview </span>
                </DropdownMenuItem>
                {/* Export, last — the ticked candidates, through the AI
                    Talent Match page's CSV / Excel picker. */}
                <DropdownMenuItem
                  aria-disabled={!canExport || undefined}
                  title={!canExport ? 'You do not have permission to export matched candidates' : undefined}
                  className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canExport ? 'cursor-pointer' : 'text-gray-400 opacity-60 cursor-not-allowed'}`}
                  onSelect={(e) => {
                    if (!canExport) {
                      e.preventDefault();
                      return;
                    }
                    setShowExportModal(true);
                  }}
                >
                  <FileDown className="w-4 h-4 text-menu-icon-download" />
                  <span>Export</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              onClick={clearSelection}
              title="Clear the selection"
              className="h-9 px-3 rounded-lg font-medium transition-all inline-flex items-center justify-center gap-2 text-sm whitespace-nowrap bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue"
            >
              <X className="w-4 h-4" />
              Clear
            </button>
          </StickyBulkBar>
        ) : null;
        return toolbarPortal
          ? createPortal(<>{toolbar}{bulkActionsRow}</>, toolbarPortal)
          : <div className="space-y-3">{toolbar}{bulkActionsRow}</div>;
      })()}

      <div className="tf-card overflow-hidden">
        {effectiveDisplayMode === 'grid' ? (
          <div className="max-h-[calc(100dvh-20rem)] overflow-auto p-4">
            {!hasRows ? (
              <NoMatchingCandidates query={searchQuery} />
            ) : (
              <div className="tf-grid-4">
                {paginatedCandidates.map((candidate) => {
                  const isScored = scoredResumeIds.has(candidate.resumeId);
                  return (
                    <div
                      key={candidate.resumeId}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (onViewCandidate) {
                          try {
                            sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidates.map((c) => c.resumeId)));
                            sessionStorage.setItem('resumeNavSource', 'job-details');
                          } catch { /* ignore */ }
                          onViewCandidate(candidate);
                        }
                      }}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && onViewCandidate) {
                          e.preventDefault();
                          try {
                            sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidates.map((c) => c.resumeId)));
                            sessionStorage.setItem('resumeNavSource', 'job-details');
                          } catch { /* ignore */ }
                          onViewCandidate(candidate);
                        }
                      }}
                      className={`group relative text-left bg-white dark:bg-slate-900 rounded-xl border border-gray-300 dark:border-slate-700 ring-1 ring-black/[0.02] shadow-sm shadow-brand-blue/5 hover:shadow-md hover:border-brand-blue/20 hover:-translate-y-0.5 transition-all p-4 flex flex-col gap-3 cursor-pointer ${gridCardSelectedClass(selectedIds.has(candidate.resumeId))}`}
                    >
                      <GridCardSelect
                        selected={selectedIds.has(candidate.resumeId)}
                        onToggle={() => toggleSelect(candidate.resumeId)}
                        label={candidate.name || 'candidate'}
                        selectionActive={selectedIds.size > 0}
                      />
                      {/* pl-7 keeps the corner select seal off the avatar — it shows on touch, on
                          hover, and on every card once anything is selected. */}
                      <div className="flex items-start gap-2.5 pl-7">
                        <NameAvatar name={candidate.name} fallback={candidate.email} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="font-medium text-gray-900 dark:text-slate-50 truncate">{formatCandidateFirstName(candidate.name)}</p>
                            {candidate.isArchived && <ResumeArchivedBadge />}
                          </div>
                          {candidate.title && (
                            <p className="tf-meta truncate">{candidate.title}</p>
                          )}
                        </div>
                        <div className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md font-bold text-xs shrink-0 ${
                          (candidate.rank || 0) >= 7 ? 'bg-success-subtle text-success-strong border border-success-line' :
                          (candidate.rank || 0) >= 4 ? 'bg-warning-subtle text-warning-strong border border-warning-line' :
                          (candidate.rank || 0) >= 1 ? 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border border-gray-300 dark:border-slate-700' :
                          'bg-gray-50 dark:bg-slate-800/50 text-gray-500 dark:text-slate-500 border border-gray-200 dark:border-slate-700'
                        }`}>
                          {candidate.rank || '-'}
                        </div>
                      </div>

                      <p className="tf-meta truncate">
                        {candidate.email || '—'}{candidate.location ? ` · ${candidate.location}` : ''}
                      </p>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isScored ? (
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
                        {candidate.experience && (
                          <span className="tf-badge bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/15">
                            {candidate.experience}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 dark:bg-slate-700 rounded-full h-1.5">
                          <div
                            className={`animate-bar-grow origin-left motion-reduce:animate-none h-1.5 rounded-full ${
                              candidate.matchScore >= 70 ? 'bg-success' :
                              candidate.matchScore >= 45 ? 'bg-warning' : 'bg-destructive'
                            }`}
                            style={{ width: `${Math.min(100, candidate.matchScore)}%` }}
                          />
                        </div>
                        <span className="tf-caption shrink-0">
                          {Math.round(candidate.matchScore)}% match
                        </span>
                      </div>

                      <div {...clickableProps}
                        onClick={(e) => { e.stopPropagation(); handleAttachmentsClick(candidate); }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-blue bg-brand-blue/5 hover:bg-brand-blue/10 ring-1 ring-brand-blue/20 rounded-lg transition-colors"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        Resume ({candidate.attachmentCount ?? 1})
                      </div>
                    </div>
                  );
                })}
                {pageDeleted.map((c) => (
                  <div key={`deleted-${c.id}`} title={RESUME_DELETED_ROW_MESSAGE} className="rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/40 p-4 flex flex-col gap-2">
                    <p className="font-medium text-gray-700 dark:text-slate-200 truncate" title={c.name}>{formatCandidateFirstName(c.name)}</p>
                    {c.email && <p className="tf-meta truncate" title={c.email}>{c.email}</p>}
                    <div>{deletedNote}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
        /* Bounded viewport: rows scroll vertically (and horizontally) while the
            header stays pinned. Header background/border live on the cells so the
            pinned row paints solid over the rows sliding underneath. */
        <>
        <div className="hidden lg:block max-h-[calc(100dvh-20rem)] overflow-auto tf-table-shell">
          {/* With no rows the width floor and the header come off — see
              `TABLE_EMPTY_PANEL_CLASS`. A 1450px table centres its one empty cell across
              1450px, which put the message off the side of the shell behind a
              scrollbar that existed only to reach it. */}
          {/* The AI Talent Match page's candidate table (All → View by Job):
              Rating · Candidate · Experience · Resume Version · Scored Status ·
              Actions — its header type, row padding, rating circle, name over
              email, pills, icon checkboxes and ⋮ row-action button. Same data,
              same handlers: the row opens the candidate, ⋮ offers that and the
              Attachments the old column held. */}
          <table className={`w-full table-auto ${!hasRows ? '' : 'min-w-[1000px]'}`}>
            {hasRows && (
            <thead className="sticky top-0 z-10 [&_th]:bg-white dark:[&_th]:bg-slate-900 [&_th]:border-b [&_th]:border-gray-200 dark:[&_th]:border-slate-700">
              <tr>
                {/* Leading select column — an EMPTY header cell: no Select-All
                    checkbox here (that control lives in the toolbar above). */}
                <th className="tf-th-cell w-10 tf-sticky-col-left tf-th" aria-label="Select" />
                <th className="tf-th-cell text-center tf-th">Rating</th>
                <th className="tf-th-cell text-left tf-th">Candidate</th>
                <th className="tf-th-cell text-left tf-th">Role</th>
                <th className="tf-th-cell text-left tf-th">Experience</th>
                <th className="tf-th-cell text-center tf-th">Resume Version</th>
                <th className="tf-th-cell text-left tf-th">Scored Status</th>
                <th className="tf-th-cell text-right text-xs font-semibold text-gray-600 dark:text-slate-300 tf-sticky-col !bg-white dark:!bg-slate-900">Actions</th>
              </tr>
            </thead>
            )}
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {!hasRows ? (
                <tr>
                  <td colSpan={8} className="p-0">
                    <div className={TABLE_EMPTY_PANEL_CLASS}>
                      <NoMatchingCandidates query={searchQuery} className="py-0" />
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((candidate) => {
                  const isScored = scoredResumeIds.has(candidate.resumeId);
                  const isSelected = selectedIds.has(candidate.resumeId);
                  const rank = candidate.rank || 0;
                  const uploadDate = candidate.uploadDate ? formatISTDate(candidate.uploadDate) : '—';
                  /* Opens the candidate — the row click, and ⋮ › View Resume. */
                  const openCandidate = () => {
                    if (onViewCandidate) {
                      try {
                        sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidates.map((c) => c.resumeId)));
                        sessionStorage.setItem('resumeNavSource', 'job-details');
                      } catch { /* ignore */ }
                      onViewCandidate(candidate);
                    }
                  };

                  const isExpanded = expandedRowIds.has(candidate.resumeId);

                  return (
                    <Fragment key={candidate.resumeId}>
                    <tr {...clickableRowProps}
                      data-row-selected={isSelected}
                      aria-expanded={isExpanded}
                      title={isExpanded ? 'Hide details' : 'Show details'}
                      className={`transition-colors cursor-pointer ${isSelected ? 'bg-brand-blue/[0.04]' : 'hover:bg-gray-50/70 dark:hover:bg-slate-800/40'}`}
                      onClick={() => toggleRowExpanded(candidate.resumeId)}
                    >
                      {/* Row checkbox — the reference's icon checkbox, same
                          toggle; stopPropagation so ticking doesn't open it. */}
                      <td className="tf-td tf-sticky-col-left" onClick={(e) => e.stopPropagation()}>
                        <IconButton bare label={isSelected ? 'Deselect candidate' : 'Select candidate'}
                          type="button"
                          onClick={() => toggleSelect(candidate.resumeId)}
                          aria-pressed={isSelected}
                          className="inline-flex p-1 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                        >
                          {isSelected ? <CheckSquare className="w-4 h-4 text-brand-blue" /> : <Square className="w-4 h-4 text-gray-500" />}
                        </IconButton>
                      </td>
                      {/* Rating — 10 green, 9–7 orange, below 7 red. */}
                      <td className="tf-td text-center">
                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border ${
                          !rank ? 'bg-gray-50 dark:bg-slate-800/50 text-gray-500 dark:text-slate-500 border-gray-200 dark:border-slate-700'
                          : rank >= 10 ? 'bg-success-subtle text-success border-success-line'
                          : rank >= 7 ? 'bg-brand-orange/10 text-brand-orange-deep border-brand-orange/20'
                          : 'bg-destructive-subtle text-destructive border-destructive-line'
                        }`}>
                          {candidate.rank || '-'}
                        </span>
                      </td>
                      <td className="tf-td">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <p
                              className="text-sm font-medium text-blue-600 dark:text-blue-400 truncate max-w-[16rem]"
                              title={[formatCandidateFirstName(candidate.name), candidate.title].filter(Boolean).join(' · ')}
                            >
                              {formatCandidateFirstName(candidate.name)}
                            </p>
                            {candidate.isArchived && <ResumeArchivedBadge />}
                          </div>
                          {candidate.email && <p className="tf-meta truncate max-w-[16rem]" title={candidate.email}>{candidate.email}</p>}
                        </div>
                      </td>
                      <td className="tf-td tf-body">
                        <p className="truncate max-w-[14rem]" title={candidate.title || undefined}>{candidate.title || '—'}</p>
                      </td>
                      <td className="tf-td tf-body whitespace-nowrap">{candidate.experience || '-'}</td>
                      <td className="tf-td text-center whitespace-nowrap">
                        <span className="tf-badge border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                          v{candidate.resumeVersion ?? 1}
                        </span>
                      </td>
                      <td className="tf-td whitespace-nowrap">
                        {isScored ? (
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
                        <div className="inline-flex items-center gap-1.5">
                        {/* Off while two or more candidates are ticked: those
                            run from the toolbar's Actions (same `selectedIds`).
                            The wrapper carries the reason — a disabled button
                            shows no tooltip. */}
                        <span className="inline-flex" title={selectedIds.size >= 2 ? 'Several candidates are selected — use Actions above, or clear the selection' : undefined}>
                        <DropdownMenu mobileSheet>
                          <DropdownMenuTrigger asChild disabled={selectedIds.size >= 2}>
                            <IconButton bare label="Actions" tooltip={selectedIds.size >= 2 ? undefined : 'Actions'}
                              type="button"
                              disabled={selectedIds.size >= 2}
                              className="tf-kebab-btn"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                            {onViewCandidate && (
                              <DropdownMenuItem className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={openCandidate}>
                                <Eye className="w-4 h-4 text-menu-icon-view" />
                                <span>View Resume</span>
                              </DropdownMenuItem>
                            )}
                            {/* Score — Score Selected for this one candidate:
                                off, with the reason, once scored for this job
                                version (or while that is still being checked). */}
                            {jobLockedReason || candidate.isArchived || !scoredResumesLoaded || isScored ? (
                              <DropdownMenuItem className="flex !items-start gap-2.5 px-4 py-2.5 text-sm text-gray-400" disabled>
                                <ClipboardList className="w-4 h-4 text-gray-500 mt-0.5" />
                                <span className="min-w-0">
                                  <span className="block">Score</span>
                                  <span className="block tf-micro-hint normal-case whitespace-normal">
                                    {jobLockedReason
                                      ? jobLockedReason
                                      : candidate.isArchived
                                        ? ARCHIVED_RESUME_MESSAGE
                                      : !scoredResumesLoaded
                                        ? 'Checking scored status…'
                                        : 'Already scored for this job version.'}
                                  </span>
                                </span>
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer"
                                onSelect={() => onScoreSelected([candidate])}
                              >
                                <ClipboardList className="w-4 h-4 text-menu-icon-score" />
                                <span>Score</span>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={() => handleAttachmentsClick(candidate)}>
                              <Paperclip className="w-4 h-4 text-menu-icon-download" />
                              <span>Attachments ({candidate.attachmentCount ?? 1})</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator className="my-1 bg-gray-100" />
                            {/* This row's candidate: the toolbar Actions' Create /
                                Send items, for one — same handlers, icons and
                                permission reads. */}
                            <DropdownMenuItem
                              aria-disabled={!canCreateAssessments || candidate.isArchived || undefined}
                              title={candidate.isArchived ? ARCHIVED_RESUME_MESSAGE : !canCreateAssessments ? assessmentDeniedReason : undefined}
                              className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${canCreateAssessments && !candidate.isArchived ? 'cursor-pointer' : 'text-gray-400 opacity-60 cursor-not-allowed'}`}
                              onSelect={(e) => {
                                if (!canCreateAssessments || candidate.isArchived) {
                                  e.preventDefault();
                                  return;
                                }
                                onOpenInviteDrawer('assessment', [candidate]);
                              }}
                            >
                              <ClipboardList className="w-4 h-4 text-menu-icon-view" />
                              <span>Create / Send Assessment</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              aria-disabled={!mayInviteAIInterview || candidate.isArchived || undefined}
                              title={candidate.isArchived ? ARCHIVED_RESUME_MESSAGE : !mayInviteAIInterview ? aiInterviewDeniedReason : undefined}
                              className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${mayInviteAIInterview && !candidate.isArchived ? 'cursor-pointer' : 'text-gray-400 opacity-60 cursor-not-allowed'}`}
                              onSelect={(e) => {
                                if (!mayInviteAIInterview || candidate.isArchived) {
                                  e.preventDefault();
                                  return;
                                }
                                onOpenInviteDrawer('interview', [candidate]);
                              }}
                            >
                              <Video className="w-4 h-4 text-menu-icon-ai" />
                              <span>Create / Send AI Interview</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </span>
                        {/* ▾ — this row's details, open / closed (the row click does the same). */}
                        <IconButton bare label={isExpanded ? 'Hide details' : 'Show details'}
                          type="button"
                          onClick={() => toggleRowExpanded(candidate.resumeId)}
                          aria-expanded={isExpanded}
                          className={isExpanded ? ROW_ACTION_BUTTON_ACTIVE_CLASS : ROW_ACTION_BUTTON_CLASS}
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </IconButton>
                        </div>
                      </td>
                    </tr>
                    {/* The row's remaining details — the original table's
                        Phone, Location, Skills, Uploaded By / Date and
                        Attachments cells — in a nested table under it, the
                        AI Talent Match page's expanded-row panel. */}
                    {isExpanded && (
                      <tr className="bg-gray-50/60 dark:bg-slate-800/30">
                        <td colSpan={8} className="tf-td" onClick={(e) => e.stopPropagation()}>
                          <div className="tf-panel overflow-x-auto">
                            <table className="w-full min-w-[760px]">
                              <thead className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                                <tr>
                                  <th className="tf-th-cell text-left tf-th">Phone</th>
                                  <th className="tf-th-cell text-left tf-th">Location</th>
                                  <th className="tf-th-cell text-left tf-th">Skills</th>
                                  <th className="tf-th-cell text-left tf-th">Uploaded By</th>
                                  <th className="tf-th-cell text-left tf-th">Uploaded Date</th>
                                  <th className="tf-th-cell text-left tf-th">Attachments</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                              <td className="tf-td tf-body whitespace-nowrap">
                                {(() => {
                                  const numbers = splitPhoneNumbers(candidate.phone, 2);
                                  if (numbers.length === 0) return '—';
                                  return (
                                    <div className="flex flex-col gap-0.5">
                                      {numbers.map((num, i) => <span key={i}>{num}</span>)}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="tf-td tf-body whitespace-nowrap">{candidate.location || '—'}</td>
                              <td className="tf-td min-w-[220px] max-w-[260px]">
                                <div className="flex flex-nowrap items-center gap-1 overflow-hidden">
                                  <SkillsList
                                    skills={candidate.skills}
                                    max={1}
                                    chipClassName="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full border border-blue-200 min-w-0 shrink truncate max-w-[160px]"
                                    moreClassName="px-2 py-0.5 text-xs text-blue-600 font-medium rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  />
                                </div>
                              </td>
                              <td className="tf-td tf-body whitespace-nowrap">{candidate.uploadedByName || candidate.uploadedBy || '—'}</td>
                              <td className="tf-td tf-body whitespace-nowrap">{uploadDate}</td>
                              <td className="tf-td" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => handleAttachmentsClick(candidate)}
                                  title="Attachments"
                                  aria-label={`Attachments (${candidate.attachmentCount ?? 1})`}
                                  className={`${ROW_ACTION_BUTTON_CLASS} gap-1.5 !py-2 !px-2.5 text-xs font-medium`}
                                >
                                  <Paperclip className="w-3.5 h-3.5" />
                                  {candidate.attachmentCount ?? 1}
                                </button>
                              </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })
              )}
              {/* Deleted resumes: name + email, the badge and why. No rating,
                  selection, opening or actions (the match was erased). */}
              {pageDeleted.map((c) => (
                <tr key={`deleted-${c.id}`} title={RESUME_DELETED_ROW_MESSAGE} className="bg-gray-50/40 dark:bg-slate-800/20">
                  <td className="tf-td tf-sticky-col-left" />
                  <td className="tf-td text-center tf-body text-gray-500">—</td>
                  <td className="tf-td">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-700 dark:text-slate-200 truncate max-w-[16rem]" title={c.name}>
                        {formatCandidateFirstName(c.name)}
                      </p>
                      {c.email && <p className="tf-meta truncate max-w-[16rem]" title={c.email}>{c.email}</p>}
                    </div>
                  </td>
                  <td className="tf-td" colSpan={2}>{deletedNote}</td>
                  <td className="tf-td text-center whitespace-nowrap">
                    <span className="tf-badge border bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700">
                      v{c.resumeVersion ?? 1}
                    </span>
                  </td>
                  <td className="tf-td tf-body text-gray-500 whitespace-nowrap">—</td>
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
        {/* Mobile: candidates render as cards instead of a 1450px-wide horizontal-scroll table (§10). */}
        <div className="lg:hidden space-y-3">
          {!hasRows ? (
            <div className="tf-panel">
              <NoMatchingCandidates query={searchQuery} />
            </div>
          ) : (
            paginatedCandidates.map((candidate) => {
              const isScored = scoredResumeIds.has(candidate.resumeId);
              const uploadDate = candidate.uploadDate ? formatISTDate(candidate.uploadDate) : '—';
              const rank = candidate.rank || 0;
              return (
                <MobileRecordCard
                  key={candidate.resumeId}
                  onClick={() => {
                    if (onViewCandidate) {
                      try {
                        sessionStorage.setItem('resumeNavList', JSON.stringify(filteredCandidates.map((c) => c.resumeId)));
                        sessionStorage.setItem('resumeNavSource', 'job-details');
                      } catch { /* ignore */ }
                      onViewCandidate(candidate);
                    }
                  }}
                  selected={selectedIds.has(candidate.resumeId)}
                  select={
                    <input
                      type="checkbox"
                      checked={selectedIds.has(candidate.resumeId)}
                      onChange={() => toggleSelect(candidate.resumeId)}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded border-gray-300 flex-shrink-0"
                    />
                  }
                  /* Job role sits tight under the name (meta's default mt-2 → mt-1). */
                  className="[&_.tf-record-meta]:mt-1"
                  title={<span className="block min-w-0 truncate">{formatCandidateFirstName(candidate.name)}</span>}
                  /* Resume Archived sits with the status on the top row, never on
                     the name line, where it squeezed the name to a letter. */
                  badges={<>
                    {candidate.isArchived && <ResumeArchivedBadge />}
                    {isScored ? (
                      <span className="tf-badge bg-success-subtle text-success">
                        <CheckCircle className="w-3 h-3" />Scored
                      </span>
                    ) : (
                      <span className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-500">
                        <XCircle className="w-3 h-3" />Not Scored
                      </span>
                    )}
                    {/* Rating: a compact badge beside the scored status (was a footer chip). */}
                    <span
                      title={`Rating ${candidate.rank || '-'}`}
                      className={`tf-badge tabular-nums ${
                        rank >= 7 ? 'bg-success-subtle text-success'
                        : rank >= 4 ? 'bg-warning-subtle text-warning-strong'
                        : 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-500'
                      }`}
                    >
                      <Star className="w-3 h-3" />Rating {candidate.rank || '-'}
                    </span>
                  </>}
                  meta={[
                    { icon: <Briefcase className="w-3.5 h-3.5 shrink-0" />, label: candidate.title },
                  ]}
                  fields={[
                    { label: 'Email', value: candidate.email || '—' },
                    { label: 'Experience', value: candidate.experience || '—' },
                    { label: 'Location', value: candidate.location || '—' },
                    { label: 'Phone', value: splitPhoneNumbers(candidate.phone, 1)[0] || '—' },
                    { label: 'Uploaded', value: uploadDate },
                  ]}
                  actions={
                    <Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); handleAttachmentsClick(candidate); }} icon={<Paperclip className="w-3.5 h-3.5" />}>
                      {candidate.attachmentCount ?? 1}
                    </Button>
                  }
                >
                  {candidate.skills && candidate.skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <SkillsList
                        skills={candidate.skills}
                        max={1}
                        expandInline
                        chipClassName="max-w-full px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full border border-blue-200 [overflow-wrap:anywhere]"
                        moreClassName="px-2 py-0.5 text-xs text-blue-600 font-medium rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer whitespace-nowrap"
                      />
                    </div>
                  )}
                </MobileRecordCard>
              );
            })
          )}
          {pageDeleted.map((c) => (
            <div key={`deleted-${c.id}`} className="tf-panel" title={RESUME_DELETED_ROW_MESSAGE}>
              <p className="tf-row-title truncate" title={c.name}>{formatCandidateFirstName(c.name)}</p>
              {c.email && <p className="tf-meta break-all">{c.email}</p>}
              <div className="mt-2">{deletedNote}</div>
            </div>
          ))}
        </div>
        </>
        )}
      </div>

      {/* Pagination — the shared ListPagination, so this tab gets the exact same
          bordered-card format (Show / per page · Showing X to Y of N · Go to ·
          page nav) as the Job Openings master and the Scored Resumes /
          Assessments tabs, instead of the old in-table footer bar. */}
      <ListPagination
        currentPage={safeCurrentPage}
        itemsPerPage={itemsPerPage}
        totalItems={filteredCandidates.length}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={(size) => { setItemsPerPage(size); setCurrentPage(1); }}
        itemLabel="candidates"
      />

      {/* Version History popup — same component and behavior as the
          standalone AI Talent Match page and the My Resumes list. */}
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
    </div>
  );
}
