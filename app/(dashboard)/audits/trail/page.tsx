'use client';

import {
  ScrollText,
  Filter,
  Download,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Eye,
  X,
  Activity,
  FileText,
  Users,
  Settings,
  Briefcase,
  FolderOpen,
  CreditCard,
  Zap,
  ShoppingCart,
  TrendingUp,
  Shield,
  RotateCcw,
  Cpu,
  Loader2 as Loader2Icon,
} from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import { handleUnauthorized, getAccessToken } from '@/lib/services/api';
import {
  ERROR_ORIGIN_LABELS,
  ERROR_ORIGIN_COLORS,
  ERROR_CODE_LABELS,
  ERROR_CODE_COLORS,
  REFUND_FLAG_COLORS,
  MODULE_TYPE_LABELS,
  formatSessionDuration,
  getBillingImpact,
  type ErrorOrigin,
  type RefundFlag,
} from '@/lib/types/auditSession';
import { formatIST } from '@/lib/utils/dateUtils';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { StatValuePlaceholder } from '@/components/ui/stats-card';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { DateField } from '@/components/ui/date-field';
import { Button } from '@/components/ui/button';
import FilterSelect from '@/components/ui/filter-select';
import SearchableSelect from '@/components/ui/searchable-select';
import FilterChips from '@/components/ui/filter-chips';
import ListToolbar from '@/components/ui/list-toolbar';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip } from '@/components/ui/tooltip';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard, MobileStatChip } from '@/components/ui/mobile-record-card';
import { exportRows } from '@/lib/utils/exportUtils';
import { toast } from '@/components/ui/enhanced-toast';
import { showErrorToast } from '@/lib/utils/errorToast';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

interface AuditLog {
  id: string;
  tenant_id: string;
  user_id: string | null;
  user_display_id: string | null;
  user_name: string | null;
  user_email: string | null;
  action: string;
  action_label: string;
  entity_type: string | null;
  entity_id: string | null;
  details: Record<string, any>;
  ip_address: string | null;
  user_agent: string | null;
  units_consumed: number;
  unit_type: string | null;
  consumption_status: string | null;  // SUCCESS, FAILED, INSUFFICIENT_UNITS, etc.
  balance_before: number | null;      // Available units before action
  balance_after: number | null;       // Available units after action
  // Session tracking fields (Audit Logs & Error Codes: Sections 3, 14)
  session_start_time: string | null;
  interruption_time: string | null;
  session_end_time: string | null;
  total_session_duration: number | null; // seconds
  // Error origin classification (Section 5)
  error_origin: ErrorOrigin;
  error_code: string | null;
  // Refund tracking (Section 6)
  refund_flag: RefundFlag;
  module_type: string | null;
  actor_role: string | null;
  created_at: string;
  // Readable presentation built by the backend (app/services/audit_presenter.py).
  // Optional so an older backend without these fields still renders.
  target?: string | null;
  record?: { label: string; value: string } | null;
  display_details?: DetailRow[];
  technical_details?: DetailRow[];
}

interface DetailRow {
  label: string;
  value: string;
}

interface AuditStats {
  period_days: number;
  total_actions: number;
  actions_by_type: Record<string, number>;
  actions_by_entity: Record<string, number>;
  top_active_users: Array<{
    user_id: string;
    user_name: string;
    user_email: string | null;
    action_count: number;
  }>;
  active_users_count?: number;
  // Error codes present in the period -> count (Error Code filter options).
  actions_by_error_code?: Record<string, number>;
}

const actionColors: Record<string, string> = {
  create: 'bg-gray-100 text-gray-800 border border-gray-200',
  update: 'bg-gray-100 text-gray-800 border border-gray-200',
  delete: 'bg-gray-200 text-gray-900 border border-gray-300',
  login: 'bg-gray-100 text-gray-800 border border-gray-200',
  logout: 'bg-gray-100 text-gray-700 border border-gray-200',
  upload: 'bg-gray-100 text-gray-800 border border-gray-200',
  publish: 'bg-gray-100 text-gray-800 border border-gray-200',
  purchase: 'bg-gray-200 text-gray-900 border border-gray-300',
  addon: 'bg-gray-200 text-gray-900 border border-gray-300',
  usage: 'bg-gray-100 text-gray-800 border border-gray-200',
  subscription: 'bg-gray-200 text-gray-900 border border-gray-300',
  upgrade: 'bg-gray-100 text-gray-800 border border-gray-200',
  downgrade: 'bg-gray-200 text-gray-900 border border-gray-300',
  default: 'bg-gray-100 text-gray-700 border border-gray-200',
};

const EXPORT_COLUMNS = [
  { key: 'timestamp',      label: 'Timestamp' },
  { key: 'user',           label: 'User' },
  { key: 'role',           label: 'Role' },
  { key: 'action',         label: 'Action' },
  { key: 'module',         label: 'Module' },
  { key: 'target',         label: 'Target' },
  { key: 'record',         label: 'Record' },
  { key: 'status',         label: 'Status' },
  { key: 'details',        label: 'Details' },
  { key: 'impact',         label: 'Impact' },
  { key: 'unit_type',      label: 'Unit Type' },
  { key: 'units_impact',   label: 'Units Impact' },
  { key: 'balance_before', label: 'Available Before' },
  { key: 'balance_after',  label: 'Available After' },
  { key: 'error_origin',   label: 'Error Origin' },
  { key: 'error_code',     label: 'Error Code' },
  { key: 'session_start',  label: 'Session Start' },
  { key: 'session_end',    label: 'Session End' },
  { key: 'duration',       label: 'Duration (s)' },
  { key: 'refund',         label: 'Refund Flag' },
  { key: 'ip_address',     label: 'IP Address' },
  // Raw identifiers, kept at the end for support/investigations
  { key: 'entity_type',    label: 'Entity Type (technical)' },
  { key: 'entity_id',      label: 'Entity ID (technical)' },
  { key: 'technical',      label: 'Technical Details' },
] as const;

type ExportColumnKey = typeof EXPORT_COLUMNS[number]['key'];

const DETAIL_KEY_LABELS: Record<string, string> = {
  candidate_name: 'Candidate Name',
  candidate_id: 'Candidate ID',
  assessment_id: 'Assessment ID',
  jd_title: 'JD Title',
  jd_id: 'JD ID',
  export_type: 'Export Type',
  generated_by: 'Generated By',
  filename: 'Filename',
  timestamp: 'Timestamp',
  candidates_requested: 'Candidates Requested',
  pdfs_generated: 'PDFs Generated',
  failed_count: 'Failed Count',
  candidate_names: 'Candidate Names',
  format: 'Format',
  result_ids_requested: 'Candidates Requested',
  file_name: 'File Name',
  resume_name: 'Resume Name',
  assessment_title: 'Assessment Title',
  assessment_name: 'Assessment Name',
  candidate_email: 'Candidate Email',
  role_name: 'Role Name',
  user_name: 'User Name',
  full_name: 'Full Name',
  plan_name: 'Plan Name',
  plan_tier: 'Plan Tier',
  root_error_code: 'Root Error Code',
  error_message: 'Error Message',
  error_classification: 'Error Classification',
  http_status: 'HTTP Status',
  new_role: 'New Role',
  assigned_by: 'Assigned By',
  revoked_by: 'Revoked By',
  reason: 'Reason',
  attempt_id: 'Attempt ID',
  invitation_id: 'Invitation ID',
  consent_accepted: 'Consent Accepted',
  start_time: 'Start Time',
  end_time: 'End Time',
  overall_score: 'Overall Score',
  hr_score: 'HR Score',
  technical_score: 'Technical Score',
  coding_score: 'Coding Score',
  passed: 'Passed',
  completion_percentage: 'Completion %',
  answered_questions: 'Answered Questions',
  total_questions: 'Total Questions',
  units_consumed_actual: 'Units Consumed',
  balance_before: 'Balance Before',
  balance_after: 'Balance After',
  invited_by: 'Invited By (ID)',
  invited_by_email: 'Invited By',
  candidate_count: 'Candidate Count',
};

// Logout details only carry a raw reason code ("manual", "timeout", …).
const LOGOUT_REASON_LABELS: Record<string, string> = {
  manual: 'Signed out manually',
  user: 'Signed out manually',
  timeout: 'Session timed out',
  idle: 'Signed out after inactivity',
  inactivity: 'Signed out after inactivity',
  expired: 'Session expired',
  token_expired: 'Session expired',
  session_expired: 'Session expired',
  forced: 'Signed out by an admin',
  admin: 'Signed out by an admin',
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** The list endpoint returns at most this many rows in one request. */
const EXPORT_LIMIT = 1000;
/** Rows per request while exporting — the list's own page sizes go up to 100. */
const EXPORT_PAGE_SIZE = 100;

/** Candidates act without a tenant account: no user ID (older rows also carry a masked name). */
const isCandidateActor = (log: Pick<AuditLog, 'actor_role' | 'user_display_id' | 'user_name'>) =>
  log.actor_role?.toLowerCase() === 'candidate' ||
  (!log.user_display_id && !!log.user_name && log.user_name.includes('*'));

const formatRole = (role: string | null) => (role ? role.replace(/_/g, ' ').toLowerCase() : '');

const UNIT_TYPE_LABELS: Record<string, string> = {
  RU: 'Resume Upload',
  RS: 'Resume Scoring',
  AS: 'Assessment',
  AIU: 'AI Interview',
  max_seats: 'Team Seats',
  max_jobs: 'Job Postings',
};

const formatDetailValue = (key: string, value: unknown): string => {
  const s = String(value);
  if (key === 'unit_type') return UNIT_TYPE_LABELS[s] || s;
  if (key === 'source' && (s === 'control_plane' || s === 'super_admin')) return 'Super Admin';
  return s;
};

/** 'YYYY-MM-DD' (local day) → that day's first / last instant, as ISO strings. */
const dayStartISO = (day: string) => new Date(`${day}T00:00:00`).toISOString();
const dayEndISO = (day: string) => new Date(`${day}T23:59:59.999`).toISOString();
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgoLocal = (n: number) => localDay(new Date(Date.now() - n * 86_400_000));

const formatAgo = (ms: number) => {
  const s = Math.round(ms / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} hr ago`;
};

const ORIGIN_FILTER_LABELS: Record<string, string> = { TENANT: 'Tenant', SYSTEM: 'System', NONE: 'Normal' };
const REFUND_FILTER_LABELS: Record<string, string> = { YES: 'Refunded', NO: 'Not refunded' };

/** Bounce reasons (backend bounce_monitor._bounce_reason) that mean the email address itself is wrong. */
const INVALID_EMAIL_BOUNCE_REASONS = new Set(['Email address not found', 'Email domain not found']);

/* Long, data-driven filter lists (actions, entities, error codes) use the
   searchable dropdown; it fills its cell in the More Filters panel grid. */
const SEARCHABLE_FILTER_CLASS = 'w-full';
// Same text colour and chrome as the FilterSelect triggers (no lighter placeholder grey,
// no tint when set), so all filters in the row look identical.
const SEARCHABLE_TRIGGER_CLASS =
  'h-auto py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl text-sm text-gray-900 dark:text-slate-50 bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700';
// Menu grows to fit long labels ("Assessment: candidate consent accepted") instead
// of truncating them at the trigger's width; capped so it never leaves the screen.
const SEARCHABLE_MENU_CLASS = 'w-max min-w-[var(--radix-popover-trigger-width)] max-w-[min(28rem,calc(100vw-1.5rem))]';

/** Readable text for an error code: known label, else "invalid_password" → "Invalid password". */
const errorCodeLabel = (code: string) => {
  if (ERROR_CODE_LABELS[code]) return ERROR_CODE_LABELS[code];
  const words = code.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const entityIcons: Record<string, React.ElementType> = {
  user: Users,
  job_description: Briefcase,
  resume: FileText,
  folder: FolderOpen,
  assessment: Activity,
  settings: Settings,
  subscription: CreditCard,
  addon: ShoppingCart,
  billing: CreditCard,
  quota: Zap,
  default: ScrollText,
};

export default function AuditTrailPage() {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  /* The four summary cards' own figures: the period's standing totals, read
     WITHOUT the action / entity / user / error-origin filters, so filtering
     the list never moves a card. `stats` above keeps those filters — the
     cards' drill-down popups are faceted by them. Both follow the date range,
     which each card names ("Last N days"). */
  const [cardStats, setCardStats] = useState<AuditStats | null>(null);
  // First stats read settled (ok or failed) — until then the cards show placeholders.
  const [statsSettled, setStatsSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Drill-in: cards-first overview; the list is hidden until a stat card is
  // clicked. All 4 cards open the same list (the audits page uses cards as a
  // gate, not as categorical filters, because the cards are summary metrics).
  const [pageView, setPageView] = useState<'cards' | 'list'>('cards');
  const openListView = () => setPageView('list');

  const [searchQuery, setSearchQuery] = useState('');
  // More Filters popup (the dropdowns and dates) — closed by default.
  const [showFilters, setShowFilters] = useState(false);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateRange, setDateRange] = useState('30');
  // Used when dateRange === 'custom' (local YYYY-MM-DD days, both inclusive).
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const isCustomRange = dateRange === 'custom';
  // Either end may be left open (From only = since that day, To only = up to it).
  const customRangeReady = (!!customFrom || !!customTo) && (!customFrom || !customTo || customFrom <= customTo);
  const [errorOriginFilter, setErrorOriginFilter] = useState<'' | ErrorOrigin>('');
  const [errorCodeFilter, setErrorCodeFilter] = useState('');
  const [refundFilter, setRefundFilter] = useState<'' | RefundFlag>('');
  // user_id selected from the Active Users popup; sent to the API as user_id.
  const [userFilter, setUserFilter] = useState('');
  /* What the More Filters popup edits: copied from the filters when it opens,
     written back on Apply, dropped when it closes without Apply. */
  const [filtersDraft, setFiltersDraft] = useState({
    action: '', entity: '', user: '', dateRange: '30', customFrom: '', customTo: '',
    origin: '' as '' | ErrorOrigin, errorCode: '', refund: '' as '' | RefundFlag,
  });
  const setDraft = (patch: Partial<typeof filtersDraft>) => setFiltersDraft((d) => ({ ...d, ...patch }));
  // Which stats card popup is open (Active Users / Action Types / Entity Types).
  const [statsPopup, setStatsPopup] = useState<'users' | 'actions' | 'entities' | null>(null);
  const statsPopupRef = useRef<HTMLDivElement>(null);
  const knownUserNamesRef = useRef<Record<string, string>>({});

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // When the list last loaded, for the "Updated … ago" note by Refresh.
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  // Text typed into the "jump to page" box; kept separate from `page` so the
  // input can hold invalid/in-progress text without touching the fetched data.
  // Synced back to `page` whenever it changes elsewhere (Previous/Next, filters).
  const [pageJumpInput, setPageJumpInput] = useState('1');
  useEffect(() => {
    setPageJumpInput(String(page));
  }, [page]);

  const jumpToPage = () => {
    const target = parseInt(pageJumpInput, 10);
    if (Number.isInteger(target) && target >= 1 && target <= totalPages) {
      setPage(target);
    } else {
      setPageJumpInput(String(page));
    }
  };

  // Reset every active filter back to "show everything". The date range is kept
  // because the Total Actions count is computed over that window — clearing the
  // rest makes the list show exactly that many records.
  const clearAllFilters = () => {
    setActionFilter('');
    setEntityFilter('');
    setUserFilter('');
    setErrorOriginFilter('');
    setErrorCodeFilter('');
    setRefundFilter('');
    setSearchQuery('');
    setPage(1);
  };
  const anyFilterActive = !!(actionFilter || entityFilter || userFilter || errorOriginFilter || errorCodeFilter || refundFilter || searchQuery);

  /** Adds the list's date window to a request: a preset ("last N days") or the custom range. */
  const appendListDateRange = (params: URLSearchParams) => {
    if (isCustomRange) {
      if (customRangeReady) {
        if (customFrom) params.append('start_date', dayStartISO(customFrom));
        if (customTo) params.append('end_date', dayEndISO(customTo));
      }
      return;
    }
    if (dateRange) {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(dateRange));
      params.append('start_date', startDate.toISOString());
      params.append('end_date', endDate.toISOString());
    }
  };


  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  // AI Generation audit data (fetched when modal opens for assessment logs)
  const [aiAuditData, setAiAuditData] = useState<{
    ai_model_version: string | null;
    questions_generated_at: string | null;
    generation_params: Record<string, any> | null;
  } | null>(null);
  const [isLoadingAiAudit, setIsLoadingAiAudit] = useState(false);

  const [availableActions, setAvailableActions] = useState<Array<{value: string; label: string}>>([]);
  const [availableEntities, setAvailableEntities] = useState<Array<{value: string; label: string}>>([]);

  // Total users count — null until /users answers, so the card shows a
  // placeholder instead of a provisional 0.
  const [totalUsers, setTotalUsers] = useState<number | null>(null);
  const [totalUsersFailed, setTotalUsersFailed] = useState(false);

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'excel'>('csv');
  const [exportDateMode, setExportDateMode] = useState<'preset' | 'custom'>('preset');
  const [exportPresetDays, setExportPresetDays] = useState('30');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [exportSelectedCols, setExportSelectedCols] = useState<Record<string, boolean>>(
    Object.fromEntries(EXPORT_COLUMNS.map(c => [c.key, true]))
  );
  const [exportLoading, setExportLoading] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  // Prevent duplicate fetches in development mode
  const hasFetched = useRef(false);
  const prevFilters = useRef({ page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, errorCodeFilter, refundFilter, userFilter });
  /* Bumped by every fetchAuditLogs / fetchStats run, so only the latest
     request applies. The mount fetch runs with default filters before the
     saved ones are restored, then again with them; whichever landed last
     used to win — rows and counts for the wrong filters. */
  const logsFetchSeqRef = useRef(0);
  const statsFetchSeqRef = useRef(0);

  // Persist the cards<->list view, filters and pagination + scroll position so
  // returning to this page restores exactly where the user left off. The
  // cards-first overview and the list differ a lot in height, so re-detect the
  // scroll container when pageView flips.
  const rootRef = useScrollRestoration<HTMLElement>('audits-trail', !loading, [pageView]);
  useListStatePersistence(
    'audits-trail',
    { pageView, searchQuery, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, errorCodeFilter, refundFilter, userFilter, page, pageSize },
    (s) => {
      if (s.pageView === 'cards' || s.pageView === 'list') setPageView(s.pageView);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (typeof s.actionFilter === 'string') setActionFilter(s.actionFilter);
      if (typeof s.entityFilter === 'string') setEntityFilter(s.entityFilter);
      if (typeof s.customFrom === 'string') setCustomFrom(s.customFrom);
      if (typeof s.customTo === 'string') setCustomTo(s.customTo);
      if (typeof s.dateRange === 'string') setDateRange(s.dateRange);
      if (typeof s.pageSize === 'number' && PAGE_SIZE_OPTIONS.includes(s.pageSize)) setPageSize(s.pageSize);
      if (typeof s.errorOriginFilter === 'string') setErrorOriginFilter(s.errorOriginFilter as '' | ErrorOrigin);
      if (typeof s.errorCodeFilter === 'string') setErrorCodeFilter(s.errorCodeFilter);
      if (s.refundFilter === '' || s.refundFilter === 'YES' || s.refundFilter === 'NO') setRefundFilter(s.refundFilter);
      if (typeof s.userFilter === 'string') setUserFilter(s.userFilter);
      if (typeof s.page === 'number') setPage(s.page);
    },
  );

  const fetchAuditLogs = useCallback(async () => {
    // A half-picked custom range would fetch everything — wait for both days.
    if (isCustomRange && !customRangeReady) return;
    const seq = ++logsFetchSeqRef.current;
    const isStale = () => seq !== logsFetchSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const token = getAccessToken();
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
      });

      // The backend accepts any AuditAction value and any free-form entity_type
      // string, so forward the selected filters directly. The user filter is
      // applied server-side too (the stats popup only knows the recent page
      // otherwise, which made it look broken).
      if (actionFilter) {
        params.append('action', actionFilter);
      }
      if (entityFilter) {
        params.append('entity_type', entityFilter);
      }
      if (userFilter) {
        params.append('user_id', userFilter);
      }
      if (errorOriginFilter) {
        params.append('error_origin', errorOriginFilter);
      }
      if (errorCodeFilter) {
        params.append('error_code', errorCodeFilter);
      }
      if (refundFilter) {
        params.append('refund_flag', refundFilter);
      }

      appendListDateRange(params);

      if (!token) {
        throw new Error('Session expired. Please log in again.');
      }

      const response = await fetch(`${API_URL}/audits?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (isStale()) return;
      if (!response.ok) {
        // Handle 401 - logout and redirect to login
        if (response.status === 401) {
          handleUnauthorized();
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        console.error('[DEBUG] Audit logs error:', response.status, JSON.stringify(errorData, null, 2));
        console.error('[DEBUG] Request params:', params.toString());
        const errorMessage = Array.isArray(errorData.detail)
          ? errorData.detail.map((d: any) => d.msg || d.message || JSON.stringify(d)).join(', ')
          : errorData.detail || `Failed to fetch audit logs (${response.status})`;
        throw new Error(errorMessage);
      }

      const data = await response.json();
      if (isStale()) return;
      setAuditLogs(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.total_pages || 1);
      setLastUpdated(Date.now());
      setNow(Date.now());
    } catch (err: any) {
      if (isStale()) return;
      console.error('Error fetching audit logs:', err);
      setError(err.message || 'Failed to load audit logs');
    } finally {
      if (!isStale()) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- appendListDateRange reads only the range values listed here
  }, [page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, errorCodeFilter, refundFilter, userFilter]);

  const fetchStats = useCallback(async () => {
    if (isCustomRange && !customRangeReady) return;
    const seq = ++statsFetchSeqRef.current;
    const isStale = () => seq !== statsFetchSeqRef.current;
    // The stats endpoint only takes "last N days"; a custom range maps to its start → today.
    const statsDays = isCustomRange && !customFrom
      ? '3650'
      : isCustomRange
      ? String(Math.max(1, Math.ceil((Date.now() - new Date(`${customFrom}T00:00:00`).getTime()) / 86_400_000)))
      : dateRange;
    try {
      const token = getAccessToken();
      // Pass the active filters so each popup's counts are faceted by the
      // OTHER filters (e.g. users counted for the selected action only) and
      // match the record count you get after clicking an entry.
      const statsParams = new URLSearchParams({ days: statsDays });
      if (actionFilter) statsParams.append('action', actionFilter);
      if (entityFilter) statsParams.append('entity_type', entityFilter);
      if (userFilter) statsParams.append('user_id', userFilter);
      if (errorOriginFilter) statsParams.append('error_origin', errorOriginFilter);
      if (errorCodeFilter) statsParams.append('error_code', errorCodeFilter);
      if (refundFilter) statsParams.append('refund_flag', refundFilter);
      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
      const faceted = !!(actionFilter || entityFilter || userFilter || errorOriginFilter || errorCodeFilter || refundFilter);
      // The cards' unfiltered totals: a second read only while a filter is on
      // (with none, the response below already is the unfiltered one).
      const [response, cardResponse] = await Promise.all([
        fetch(`${API_URL}/audits/stats?${statsParams}`, { headers }),
        faceted
          ? fetch(`${API_URL}/audits/stats?${new URLSearchParams({ days: statsDays })}`, { headers }).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.ok) {
        const data = await response.json();
        const cardData = !faceted ? data : cardResponse?.ok ? await cardResponse.json() : null;
        if (isStale()) return;
        setStats(data);
        // A failed unfiltered read keeps the last totals rather than showing filtered ones.
        if (cardData) setCardStats(cardData);
      }
    } catch (err) {
      console.error('Error fetching stats:', err);
    } finally {
      if (!isStale()) setStatsSettled(true);
    }
  }, [dateRange, customFrom, isCustomRange, customRangeReady, actionFilter, entityFilter, userFilter, errorOriginFilter, errorCodeFilter, refundFilter]);

  const fetchFilters = useCallback(async () => {
    try {
      const token = getAccessToken();

      const [actionsRes, entitiesRes] = await Promise.all([
        fetch(`${API_URL}/audits/actions/list`, {
          headers: { 'Authorization': `Bearer ${token}` },
        }),
        fetch(`${API_URL}/audits/entities/list`, {
          headers: { 'Authorization': `Bearer ${token}` },
        }),
      ]);

      // Handle 401 on either response
      if (actionsRes.status === 401 || entitiesRes.status === 401) {
        handleUnauthorized();
        return;
      }

      if (actionsRes.ok) {
        const data = await actionsRes.json();
        setAvailableActions(data.actions || []);
      }

      if (entitiesRes.ok) {
        const data = await entitiesRes.json();
        setAvailableEntities(data.entity_types || []);
      }
    } catch (err) {
      console.error('Error fetching filters:', err);
    }
  }, []);

  const fetchTotalUsers = useCallback(async () => {
    try {
      const token = getAccessToken();
      const response = await fetch(`${API_URL}/users?page=1&page_size=1`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.ok) {
        const data = await response.json();
        setTotalUsers(data.total ?? (Array.isArray(data.users || data) ? (data.users || data).length : 0));
      } else {
        setTotalUsersFailed(true);
      }
    } catch (err) {
      console.error('Error fetching users count:', err);
      setTotalUsersFailed(true);
    }
  }, []);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
    fetchFilters();
    fetchTotalUsers();
    fetchAuditLogs();
    fetchStats();
  }, []);

  // Re-fetch when filters change (compare with previous values)
  useEffect(() => {
    const prev = prevFilters.current;
    const filtersChanged =
      prev.page !== page ||
      prev.pageSize !== pageSize ||
      prev.actionFilter !== actionFilter ||
      prev.entityFilter !== entityFilter ||
      prev.dateRange !== dateRange ||
      prev.customFrom !== customFrom ||
      prev.customTo !== customTo ||
      prev.errorOriginFilter !== errorOriginFilter ||
      prev.errorCodeFilter !== errorCodeFilter ||
      prev.refundFilter !== refundFilter ||
      prev.userFilter !== userFilter;

    if (filtersChanged && hasFetched.current) {
      prevFilters.current = { page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, errorCodeFilter, refundFilter, userFilter };
      fetchAuditLogs();
      fetchStats();
    }
  }, [page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, errorCodeFilter, refundFilter, userFilter]);

  // Fetch AI generation audit data when an assessment-related log is selected
  useEffect(() => {
    setAiAuditData(null);

    if (!selectedLog) return;

    // Check if this is an assessment-related log with an attempt_id
    const isAssessmentLog = selectedLog.entity_type === 'assessment' || selectedLog.entity_type === 'assessment_attempt';
    const attemptId = selectedLog.details?.attempt_id
      || (selectedLog.entity_type === 'assessment_attempt' ? selectedLog.entity_id : null);

    if (!isAssessmentLog || !attemptId) return;

    const fetchAiAudit = async () => {
      setIsLoadingAiAudit(true);
      try {
        const token = getAccessToken();
        if (!token) return;

        const response = await fetch(`${API_URL}/audits/ai-generation/${attemptId}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data = await response.json();
          if (data.ai_model_version || data.questions_generated_at || data.generation_params) {
            setAiAuditData(data);
          }
        }
      } catch (err) {
        console.error('[AI-AUDIT] Failed to fetch AI generation data:', err);
      } finally {
        setIsLoadingAiAudit(false);
      }
    };

    fetchAiAudit();
  }, [selectedLog]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setExportDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!statsPopup) return;
    const handler = (e: MouseEvent) => {
      if (statsPopupRef.current && !statsPopupRef.current.contains(e.target as Node)) {
        setStatsPopup(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [statsPopup]);

  const openExportModal = (format: 'csv' | 'excel') => {
    setExportFormat(format);
    setExportDropdownOpen(false);
    if (isCustomRange && customFrom && customTo) {
      setExportDateMode('custom');
      setExportStartDate(customFrom);
      setExportEndDate(customTo);
      setExportPresetDays('30');
    } else {
      setExportPresetDays(isCustomRange ? '30' : dateRange);
      setExportDateMode('preset');
      setExportStartDate('');
      setExportEndDate('');
    }
    setExportSelectedCols(Object.fromEntries(EXPORT_COLUMNS.map(c => [c.key, true])));
    setExportModalOpen(true);
  };

  const getActionColor = (action: string): string => {
    if (action.includes('addon') || action.includes('purchase')) return actionColors.addon;
    if (action.includes('usage') || action.includes('recorded')) return actionColors.usage;
    if (action.includes('upgrade')) return actionColors.upgrade;
    if (action.includes('downgrade')) return actionColors.downgrade;
    if (action.includes('subscription')) return actionColors.subscription;
    if (action.includes('create') || action.includes('upload')) return actionColors.create;
    if (action.includes('update') || action.includes('change')) return actionColors.update;
    if (action.includes('delete') || action.includes('remove')) return actionColors.delete;
    if (action.includes('login')) return actionColors.login;
    if (action.includes('logout')) return actionColors.logout;
    if (action.includes('publish')) return actionColors.publish;
    return actionColors.default;
  };

  const getEntityIcon = (entityType: string | null): React.ElementType => {
    if (!entityType) return entityIcons.default;
    return entityIcons[entityType] || entityIcons.default;
  };

  const formatDate = (dateStr: string): string => {
    return formatIST(dateStr);
  };

  const getColumnValue = (log: AuditLog, key: ExportColumnKey): string => {
    const status = getActionStatus(log.action, log.error_origin, log.details);
    const impact = getImpactText(log);
    switch (key) {
      case 'timestamp':      return log.created_at;
      case 'user':           return log.user_name || '';
      case 'role':           return log.actor_role || '';
      case 'action':         return log.action_label;
      case 'module':         return log.module_type || '';
      case 'entity_type':    return log.entity_type || '';
      case 'entity_id':      return log.entity_id || '';
      case 'target':         return getDetailsSummary(log);
      case 'record':         return log.record ? `${log.record.label}: ${log.record.value}` : '';
      case 'technical':      return (log.technical_details || []).map(r => `${r.label}: ${r.value}`).join('; ');
      case 'status':         return status.label;
      case 'details':        return log.display_details
        ? log.display_details.map(r => `${r.label}: ${r.value}`).join('; ')
        : getDetailsSummary(log);
      case 'impact':         return impact.text;
      case 'unit_type':      return log.unit_type || '';
      case 'units_impact':   return String(log.units_consumed || '');
      case 'balance_before': return String(log.balance_before ?? log.details?.balance_before ?? '');
      case 'balance_after':  return String(log.balance_after ?? log.details?.balance_after ?? '');
      case 'error_origin':   return log.error_origin;
      case 'error_code':     return log.error_code ? errorCodeLabel(log.error_code) : '';
      case 'session_start':  return log.session_start_time || '';
      case 'session_end':    return log.session_end_time || '';
      case 'duration':       return String(log.total_session_duration ?? '');
      case 'refund':         return log.refund_flag;
      case 'ip_address':     return log.ip_address || '';
      default:               return '';
    }
  };

  const handleExport = async () => {
    setExportLoading(true);
    try {
      const token = getAccessToken();
      if (!token) {
        handleUnauthorized();
        return;
      }
      const params = new URLSearchParams();

      if (actionFilter) params.append('action', actionFilter);
      if (entityFilter) params.append('entity_type', entityFilter);
      if (userFilter) params.append('user_id', userFilter);
      if (errorOriginFilter) params.append('error_origin', errorOriginFilter);
      if (errorCodeFilter) params.append('error_code', errorCodeFilter);
      if (refundFilter) params.append('refund_flag', refundFilter);

      if (exportDateMode === 'preset' && exportPresetDays) {
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(exportPresetDays));
        params.append('start_date', startDate.toISOString());
        params.append('end_date', endDate.toISOString());
      } else if (exportDateMode === 'custom' && exportStartDate && exportEndDate) {
        // Whole days, end day included (midnight-UTC of the end day used to drop it).
        params.append('start_date', dayStartISO(exportStartDate));
        params.append('end_date', dayEndISO(exportEndDate));
      }

      // Pages of EXPORT_PAGE_SIZE: one big page_size=1000 request can be refused by
      // the API's page-size cap, and that failure used to be swallowed silently.
      const logs: AuditLog[] = [];
      for (let p = 1; logs.length < EXPORT_LIMIT; p++) {
        params.set('page', String(p));
        params.set('page_size', String(EXPORT_PAGE_SIZE));
        const response = await fetch(`${API_URL}/audits?${params}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (response.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          const detail = Array.isArray(body.detail)
            ? body.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(', ')
            : body.detail;
          throw new Error(detail || `Server returned ${response.status}`);
        }
        const data = await response.json();
        const items = (data.items || []) as AuditLog[];
        logs.push(...items);
        if (items.length < EXPORT_PAGE_SIZE || p >= (data.total_pages || 1)) break;
      }

      // Same rule as the list: the error-origin filter is also applied here.
      const exported = (errorOriginFilter ? logs.filter(l => l.error_origin === errorOriginFilter) : logs).slice(0, EXPORT_LIMIT);
      if (exported.length === 0) {
        toast.error({ title: 'Nothing to export', description: 'No audit records match this date range and filters.' });
        return;
      }

      const selectedKeys = EXPORT_COLUMNS.map(c => c.key).filter(k => exportSelectedCols[k]) as ExportColumnKey[];
      const headers = selectedKeys.map(k => EXPORT_COLUMNS.find(c => c.key === k)!.label);
      const rows = exported.map(log => selectedKeys.map(k => getColumnValue(log, k)));
      // Real .xlsx (was HTML saved as .xls, which Excel warns about) / UTF-8 CSV.
      await exportRows(exportFormat === 'csv' ? 'csv' : 'xlsx', headers, rows, 'audit-trail', { sheetName: 'Audit Trail' });
      toast.success({ title: 'Export ready', description: `${exported.length.toLocaleString()} audit records downloaded.` });
      setExportModalOpen(false);
    } catch (err) {
      console.error('Export failed:', err);
      showErrorToast(err, "Couldn't export audit records", { retry: handleExport });
    } finally {
      setExportLoading(false);
    }
  };

  const getActionStatus = (action: string, errorOrigin?: string | null, details?: Record<string, unknown> | null): { label: string; color: string } => {
    // A bounce to an address/domain that doesn't exist is a wrong email, not a
    // system failure (the bounce reason comes from the mail server's NDR).
    if (action.endsWith('email_bounced') && INVALID_EMAIL_BOUNCE_REASONS.has(String(details?.bounce_reason ?? '')))
      return { label: 'Invalid email', color: 'bg-warning-subtle text-warning-strong border border-warning-line' };
    // Use error_origin for session-based events when available
    if (errorOrigin === 'SYSTEM')
      return { label: 'System Failure', color: 'bg-destructive-subtle text-destructive-strong border border-destructive-line' };
    if (errorOrigin === 'TENANT')
      return { label: 'Tenant Interrupted', color: 'bg-warning-subtle text-warning-strong border border-warning-line' };
    if (action.includes('_failed') || action === 'login_failed' || action === 'session_interrupted' || action === 'assessment_error')
      return { label: 'Failed', color: 'bg-destructive-subtle text-destructive-strong border border-destructive-line' };
    if (action === 'quota_exhausted' || action === 'user_limit_exceeded')
      return { label: 'Blocked', color: 'bg-warning-subtle text-warning-strong border border-warning-line' };
    if (action.includes('_blocked') || action.includes('_denied'))
      return { label: 'Denied', color: 'bg-warning-subtle text-warning-strong border border-warning-line' };
    return { label: 'Success', color: 'bg-success-subtle text-success-strong border border-success-line' };
  };

  // Brief details summary; a logout's raw reason code becomes a sentence.
  const getDetailsSummary = (log: AuditLog): string => {
    // Backend-built target: readable name + real ID, never a UUID.
    if (log.target !== undefined) return log.target || '—';
    const summary = getRawDetailsSummary(log);
    if (log.action.includes('logout')) return LOGOUT_REASON_LABELS[summary.toLowerCase()] ?? summary;
    return summary;
  };

  const getRawDetailsSummary = (log: AuditLog): string => {
    if (!log.details || Object.keys(log.details).length === 0) return '—';
    const d = log.details;
    if (d.file_name) return d.file_name;
    if (d.resume_name) return d.resume_name;
    if (d.jd_title) return d.jd_title;
    if (d.assessment_title || d.assessment_name) return d.assessment_title || d.assessment_name;
    if (d.candidate_name) return d.candidate_name;
    if (d.candidate_email) return d.candidate_email;
    if (d.role_name) return d.role_name;
    if (d.user_name || d.full_name) return d.user_name || d.full_name;
    if (d.email) return d.email;
    if (d.plan_name) return d.plan_name;
    if (d.reason) return d.reason;
    if (d.error) return typeof d.error === 'string' ? d.error.slice(0, 60) : '—';
    // Fallback: first string value
    const firstVal = Object.values(d).find(v => typeof v === 'string' && v.length > 0 && v.length < 80);
    return typeof firstVal === 'string' ? firstVal : '—';
  };

  // Get impact level (severity based on status and error_origin)
  const getImpactLevel = (log: AuditLog): { label: string; color: string } => {
    // Use error_origin when available for session-based events
    if (log.error_origin === 'SYSTEM') return { label: 'High', color: 'text-destructive' };
    if (log.error_origin === 'TENANT') return { label: 'Medium', color: 'text-warning' };
    const status = getActionStatus(log.action, log.error_origin, log.details);
    if (status.label === 'Failed' || status.label === 'System Failure') return { label: 'High', color: 'text-destructive' };
    if (status.label === 'Blocked') return { label: 'High', color: 'text-destructive' };
    if (status.label === 'Denied' || status.label === 'Tenant Interrupted') return { label: 'Medium', color: 'text-warning' };
    if (log.action.includes('delete') || log.action.includes('remove') || log.action.includes('cancel'))
      return { label: 'Medium', color: 'text-warning' };
    return { label: 'Low', color: 'text-success' };
  };

  const getImpactText = (log: AuditLog): { text: string; negative: boolean; positive?: boolean } => {
    // Admin grants and add-on/seat purchases ADD units: they keep
    // units_consumed = 0 (not usage) and the amount added is in
    // details.units_added (older purchase rows: details.credits_added, or
    // units_consumed from before the backend moved it).
    const isCredit = ['units_added_by_admin', 'addon_purchase', 'seats_purchase'].includes(log.action);
    const units = isCredit
      ? Number(log.details?.units_added ?? log.details?.credits_added ?? log.units_consumed) || 0
      : log.details?.units_consumed_actual ?? log.units_consumed;
    if (units && units > 0 && log.unit_type) {
      if (isCredit) {
        // Green, e.g. "+500 Resume Upload" instead of "+500 RU"
        return { text: `+${units} ${UNIT_TYPE_LABELS[log.unit_type] || log.unit_type}`, negative: false, positive: true };
      }
      return { text: `-${units} ${log.unit_type}`, negative: true };
    }
    // Negative = a unit credited back (e.g. resume_delete writes -1 RU). It used
    // to fall through to "—", so a returned unit was invisible here.
    if (units && units < 0 && log.unit_type) {
      return { text: `+${Math.abs(units)} ${log.unit_type}`, negative: false, positive: true };
    }
    if (units === 0 && log.unit_type) {
      return { text: `0 ${log.unit_type}`, negative: false };
    }
    return { text: '—', negative: false };
  };

  const filteredLogs = auditLogs.filter(log => {
    // Error origin is applied server-side now; this is just a safety net.
    if (errorOriginFilter && log.error_origin !== errorOriginFilter) return false;

    // Action / entity / user filters are applied server-side via fetchAuditLogs.

    if (!searchQuery) return true;
    const search = searchQuery.toLowerCase();
    return (
      (log.user_name && log.user_name.toLowerCase().includes(search)) ||
      (log.action_label && log.action_label.toLowerCase().includes(search)) ||
      (log.entity_type && log.entity_type.toLowerCase().includes(search)) ||
      (log.ip_address && log.ip_address.includes(search)) ||
      (log.actor_role && log.actor_role.toLowerCase().includes(search)) ||
      (log.error_code && errorCodeLabel(log.error_code).toLowerCase().includes(search))
    );
  });

  // Remember every user name we've seen: the faceted stats can drop the
  // selected user from top_active_users (e.g. 0 actions of the chosen type).
  stats?.top_active_users.forEach(u => { knownUserNamesRef.current[u.user_id] = u.user_name; });

  // One removable chip per active filter (the date range isn't one — it always has a value).
  const optionLabel = (list: Array<{ value: string; label: string }>, v: string) =>
    list.find(o => o.value === v)?.label ?? v.replace(/_/g, ' ');
  const filterChips = [
    searchQuery && { key: 'search', name: 'Search', value: searchQuery, clear: () => setSearchQuery('') },
    actionFilter && { key: 'action', name: 'Action', value: optionLabel(availableActions, actionFilter), clear: () => { setActionFilter(''); setPage(1); } },
    entityFilter && { key: 'entity', name: 'Entity', value: optionLabel(availableEntities, entityFilter), clear: () => { setEntityFilter(''); setPage(1); } },
    userFilter && {
      key: 'user', name: 'User',
      value: stats?.top_active_users.find(u => u.user_id === userFilter)?.user_name || knownUserNamesRef.current[userFilter] || 'Selected user',
      clear: () => { setUserFilter(''); setPage(1); },
    },
    errorOriginFilter && { key: 'origin', name: 'Origin', value: ORIGIN_FILTER_LABELS[errorOriginFilter] ?? errorOriginFilter, clear: () => { setErrorOriginFilter(''); setPage(1); } },
    errorCodeFilter && { key: 'error_code', name: 'Error code', value: errorCodeLabel(errorCodeFilter), clear: () => { setErrorCodeFilter(''); setPage(1); } },
    refundFilter && { key: 'refund', name: 'Refund', value: REFUND_FILTER_LABELS[refundFilter] ?? refundFilter, clear: () => { setRefundFilter(''); setPage(1); } },
  ].filter(Boolean) as Array<{ key: string; name: string; value: string; clear: () => void }>;
  // The More Filters badge counts filters only — the search box shows itself.
  const panelFilterCount = filterChips.filter((c) => c.key !== 'search').length;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Audit Trail' }]} />
        <PageHeader
          icon={<ScrollText className="h-5 w-5" />}
          title="Audit Trail"
          description="Track every system activity and change across your organization."
          actions={
            <div className="flex items-center gap-2 sm:gap-3">
              {/* The list loads on demand (Refresh), so say how fresh it is. */}
              {lastUpdated !== null && (
                <span className="hidden md:inline tf-meta whitespace-nowrap" title={formatIST(new Date(lastUpdated).toISOString())}>
                  Updated {formatAgo(now - lastUpdated)}
                </span>
              )}
              <Button
                variant="secondary"
                onClick={() => { fetchAuditLogs(); fetchStats(); }}
                icon={<RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                className="rounded-xl hover:-translate-y-0.5"
              >
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              <div className="relative" ref={exportDropdownRef}>
                <Button
                  variant="primary"
                  onClick={() => setExportDropdownOpen(v => !v)}
                  icon={<Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                  className="rounded-xl hover:-translate-y-0.5"
                >
                  <span className="font-medium hidden sm:inline">Export</span>
                  <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </Button>
                {exportDropdownOpen && (
                  <div className="absolute right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-700/60 rounded-xl shadow-xl shadow-brand-blue/10 ring-1 ring-black/[0.02] dark:ring-white/[0.02] z-50 overflow-hidden min-w-[120px] max-w-[calc(100vw-1.5rem)]">
                    <button
                      onClick={() => openExportModal('csv')}
                      className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-gray-700 dark:text-slate-300 hover:bg-brand-cyan/[0.06] hover:text-brand-blue transition-colors"
                    >
                      <FileText className="w-4 h-4 text-brand-blue/70" />
                      CSV
                    </button>
                    <button
                      onClick={() => openExportModal('excel')}
                      className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-gray-700 dark:text-slate-300 hover:bg-brand-cyan/[0.06] hover:text-brand-blue transition-colors border-t border-gray-100 dark:border-slate-700/60"
                    >
                      <Activity className="w-4 h-4 text-brand-teal/70" />
                      Excel
                    </button>
                  </div>
                )}
              </div>
            </div>
          }
        />

        {/* First stats read still in flight: card-shaped placeholders so the cards don't pop in. */}
        {!(stats && cardStats) && !statsSettled && (
          <div className="tf-grid-stats mb-4 sm:mb-6 lg:mb-8" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-900 max-sm:p-3 sm:p-6">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-7 w-16" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Stats Cards — Total Actions opens the list; the other three open a
            filter popup that lets the user drill into a specific user/action/entity. */}
        {stats && cardStats && (
          <div ref={statsPopupRef} className="relative mb-4 sm:mb-6 lg:mb-8">
            <div className="tf-grid-stats">
              <button
                type="button"
                onClick={() => { setStatsPopup(null); clearAllFilters(); openListView(); }}
                title="Show all records (clears filters)"
                className={`text-left w-full bg-white dark:bg-slate-900 rounded-xl shadow-sm border p-4 max-sm:p-3 sm:p-6 hover:shadow-md transition-all ${pageView === 'list' && !statsPopup && !anyFilterActive ? 'border-brand-blue ring-2 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate tf-label max-sm:text-xs">Total Actions</p>
                    <p className="tf-section-title sm:text-2xl md:text-3xl mt-1 sm:mt-2">{cardStats.total_actions.toLocaleString()}</p>
                    <p
                      className="tf-meta mt-1 sm:mt-2 flex items-center gap-1"
                      title={isCustomRange && customFrom ? `Summary counts cover ${customFrom} to today` : undefined}
                    >
                      <Calendar className="w-2.5 h-2.5 sm:w-3 sm:h-3 flex-shrink-0" />
                      <span>
                        {isCustomRange ? (customFrom ? `Since ${customFrom}` : 'All time') : `Last ${cardStats.period_days} days`}
                        {/* Hidden lg–2xl (the card's tooltip says the same): at
                            1280 it wrapped "all" onto a 2nd line and lifted this
                            card's number out of line with the other three. */}
                        <span className="text-gray-500 dark:text-slate-500 lg:max-2xl:hidden"> · {anyFilterActive ? 'Click to clear filters' : 'Click to view all'}</span>
                      </span>
                    </p>
                  </div>
                  <div className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-brand-blue rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10 flex-shrink-0">
                    <Activity className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 text-white" />
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStatsPopup(p => p === 'users' ? null : 'users')}
                className={`text-left w-full bg-white dark:bg-slate-900 rounded-xl shadow-sm border p-4 max-sm:p-3 sm:p-6 hover:shadow-md transition-all ${statsPopup === 'users' ? 'border-brand-blue ring-2 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate tf-label max-sm:text-xs">Active Users</p>
                    <p className="tf-section-title sm:text-2xl md:text-3xl mt-1 sm:mt-2">{cardStats.active_users_count ?? (totalUsers !== null ? totalUsers : totalUsersFailed ? '—' : <StatValuePlaceholder />)}</p>
                    <p className="tf-meta mt-1 sm:mt-2 flex items-center gap-1">
                      <TrendingUp className="w-2.5 h-2.5 sm:w-3 sm:h-3 flex-shrink-0" />
                      {userFilter ? 'Filtering by 1 user' : 'Click to filter'}
                    </p>
                  </div>
                  <div className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-brand-teal rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10 flex-shrink-0">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 text-white" />
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStatsPopup(p => p === 'actions' ? null : 'actions')}
                className={`text-left w-full bg-white dark:bg-slate-900 rounded-xl shadow-sm border p-4 max-sm:p-3 sm:p-6 hover:shadow-md transition-all ${statsPopup === 'actions' ? 'border-brand-blue ring-2 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate tf-label max-sm:text-xs">Action Types</p>
                    <p className="tf-section-title sm:text-2xl md:text-3xl mt-1 sm:mt-2">{Object.keys(cardStats.actions_by_type).length}</p>
                    <p className="tf-meta mt-1 sm:mt-2 flex items-center gap-1">
                      <Filter className="w-2.5 h-2.5 sm:w-3 sm:h-3 flex-shrink-0" />
                      {actionFilter ? 'Filtering by 1 action' : 'Click to filter'}
                    </p>
                  </div>
                  <div className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-brand-orange rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10 flex-shrink-0">
                    <Zap className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 text-white" />
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStatsPopup(p => p === 'entities' ? null : 'entities')}
                className={`text-left w-full bg-white dark:bg-slate-900 rounded-xl shadow-sm border p-4 max-sm:p-3 sm:p-6 hover:shadow-md transition-all ${statsPopup === 'entities' ? 'border-brand-blue ring-2 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate tf-label max-sm:text-xs">Entity Types</p>
                    <p className="tf-section-title sm:text-2xl md:text-3xl mt-1 sm:mt-2">{Object.keys(cardStats.actions_by_entity).length}</p>
                    <p className="tf-meta mt-1 sm:mt-2 flex items-center gap-1">
                      <ScrollText className="w-2.5 h-2.5 sm:w-3 sm:h-3 flex-shrink-0" />
                      {entityFilter ? 'Filtering by 1 entity' : 'Click to filter'}
                    </p>
                  </div>
                  <div className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-brand-teal rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10 flex-shrink-0">
                    <FolderOpen className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 text-white" />
                  </div>
                </div>
              </button>
            </div>

            {statsPopup && (
              <div className="absolute left-0 right-0 top-full mt-2 z-20 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl shadow-xl shadow-brand-blue/10 ring-1 ring-black/[0.02] dark:ring-white/[0.02] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/60 dark:bg-slate-800/50">
                  <p className="tf-row-title">
                    {statsPopup === 'users' ? 'Top Active Users' : statsPopup === 'actions' ? 'Action Types' : 'Entity Types'}
                  </p>
                  <div className="flex items-center gap-2">
                    {((statsPopup === 'users' && userFilter) || (statsPopup === 'actions' && actionFilter) || (statsPopup === 'entities' && entityFilter)) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (statsPopup === 'users') { setUserFilter(''); setPage(1); }
                          if (statsPopup === 'actions') { setActionFilter(''); setPage(1); }
                          if (statsPopup === 'entities') { setEntityFilter(''); setPage(1); }
                        }}
                        className="text-xs font-medium text-brand-blue hover:text-brand-blue-2"
                      >
                        Clear
                      </button>
                    )}
                    <IconButton bare label="Close"
                      type="button"
                      onClick={() => setStatsPopup(null)}
                      className="p-1 rounded-md text-gray-500 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </IconButton>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-700/60">
                  {statsPopup === 'users' && (
                    stats.top_active_users.length === 0 ? (
                      <p className="px-4 py-6 tf-body-muted text-center">No users found.</p>
                    ) : (
                      stats.top_active_users.map((u) => {
                        const isActive = userFilter === u.user_id;
                        return (
                          <button
                            key={u.user_id}
                            type="button"
                            onClick={() => {
                              setUserFilter(isActive ? '' : u.user_id);
                              setPage(1);
                              setStatsPopup(null);
                              openListView();
                            }}
                            className={`w-full text-left px-4 max-sm:px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${isActive ? 'bg-brand-blue/[0.06]' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <NameAvatar name={u.user_name} fallback={u.user_email} userId={u.user_id} size="sm" />
                              <div className="min-w-0">
                                <p className="tf-row-name truncate">{u.user_name || 'Unknown'}</p>
                                {u.user_email && <p className="tf-meta truncate">{u.user_email}</p>}
                              </div>
                            </div>
                            <span className="tf-caption bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full flex-shrink-0">{u.action_count}</span>
                          </button>
                        );
                      })
                    )
                  )}
                  {statsPopup === 'actions' && (
                    Object.entries(stats.actions_by_type).length === 0 ? (
                      <p className="px-4 py-6 tf-body-muted text-center">No actions found.</p>
                    ) : (
                      Object.entries(stats.actions_by_type)
                        .sort((a, b) => b[1] - a[1])
                        .map(([action, count]) => {
                          const isActive = actionFilter === action;
                          const label = action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                          return (
                            <button
                              key={action}
                              type="button"
                              onClick={() => {
                                setActionFilter(isActive ? '' : action);
                                setPage(1);
                                setStatsPopup(null);
                                openListView();
                              }}
                              className={`w-full text-left px-4 max-sm:px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${isActive ? 'bg-brand-blue/[0.06]' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
                            >
                              <span className="tf-body truncate">{label}</span>
                              <span className="tf-caption bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full flex-shrink-0">{count}</span>
                            </button>
                          );
                        })
                    )
                  )}
                  {statsPopup === 'entities' && (
                    Object.entries(stats.actions_by_entity).length === 0 ? (
                      <p className="px-4 py-6 tf-body-muted text-center">No entities found.</p>
                    ) : (
                      Object.entries(stats.actions_by_entity)
                        .sort((a, b) => b[1] - a[1])
                        .map(([entity, count]) => {
                          const isActive = entityFilter === entity;
                          const label = entity.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                          return (
                            <button
                              key={entity}
                              type="button"
                              onClick={() => {
                                setEntityFilter(isActive ? '' : entity);
                                setPage(1);
                                setStatsPopup(null);
                                openListView();
                              }}
                              className={`w-full text-left px-4 max-sm:px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${isActive ? 'bg-brand-blue/[0.06]' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
                            >
                              <span className="tf-body truncate">{label}</span>
                              <span className="tf-caption bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full flex-shrink-0">{count}</span>
                            </button>
                          );
                        })
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {pageView === 'list' && (
        <>

        <div className="tf-card-soft overflow-hidden">
          <div className="px-3 sm:px-4 md:px-5 pt-3 sm:pt-4 md:pt-5 pb-3 sm:pb-4 border-b border-gray-100 dark:border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="tf-label">Audit Records</span>
              <span className="tf-label bg-gray-100 dark:bg-slate-800 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full">{total} records</span>
            </div>
          </div>

          {/* Filters — search + More Filters (the dropdowns and dates sit in the
              popup, so the row stays short); active filters show as tags below. */}
          <div className="px-3 sm:px-4 md:px-5 py-3 sm:py-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/50 dark:bg-slate-800/50">
            <ListToolbar
              className="mb-0"
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              searchDebounceMs={0}
              searchPlaceholder="Search this page by user, action, or IP..."
              // More Filters opens a popup beside the button (a bottom sheet on
              // phones). Its controls edit a draft: Apply commits it, closing
              // without Apply drops it.
              onFiltersOpenChange={(open) => {
                if (open) {
                  setFiltersDraft({
                    action: actionFilter, entity: entityFilter, user: userFilter, dateRange, customFrom, customTo,
                    origin: errorOriginFilter, errorCode: errorCodeFilter, refund: refundFilter,
                  });
                }
                setShowFilters(open);
              }}
              filtersOpen={showFilters}
              activeFilterCount={panelFilterCount}
              filtersApplied={filterChips.length > 0}
              onClearFilters={clearAllFilters}
              filterChips={filterChips.map((c) => ({ key: c.key, label: c.name, value: c.value, onRemove: c.clear }))}
              filtersPopover={
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                  <SearchableSelect
                    ariaLabel="Filter by action"
                    value={filtersDraft.action}
                    onChange={(v) => setDraft({ action: v })}
                    options={availableActions}
                    placeholder="All Actions"
                    allLabel="All Actions"
                    searchPlaceholder="Search actions..."
                    emptyMessage="No matching actions"
                    className={SEARCHABLE_FILTER_CLASS}
                    triggerClassName={SEARCHABLE_TRIGGER_CLASS}
                    menuClassName={SEARCHABLE_MENU_CLASS}
                  />
                  <SearchableSelect
                    ariaLabel="Filter by entity"
                    value={filtersDraft.entity}
                    onChange={(v) => setDraft({ entity: v })}
                    options={availableEntities}
                    placeholder="All Entities"
                    allLabel="All Entities"
                    searchPlaceholder="Search entities..."
                    emptyMessage="No matching entities"
                    className={SEARCHABLE_FILTER_CLASS}
                    triggerClassName={SEARCHABLE_TRIGGER_CLASS}
                    menuClassName={SEARCHABLE_MENU_CLASS}
                  />
                  <SearchableSelect
                    ariaLabel="Filter by user"
                    value={filtersDraft.user}
                    onChange={(v) => setDraft({ user: v })}
                    options={[
                      // The period's top active users — the Active Users popup's list
                      // (unfaceted, so picking one user doesn't hide the others).
                      ...(cardStats?.top_active_users ?? stats?.top_active_users ?? [])
                        .map((u) => ({ value: u.user_id, label: u.user_name, hint: `${u.action_count} actions` })),
                      // Keep a selected user selectable even if not in that list
                      ...(filtersDraft.user && !(cardStats?.top_active_users ?? stats?.top_active_users ?? []).some((u) => u.user_id === filtersDraft.user)
                        ? [{ value: filtersDraft.user, label: (filtersDraft.user === userFilter && filterChips.find((c) => c.key === 'user')?.value) || 'Selected user' }] : []),
                    ]}
                    placeholder="All Users"
                    allLabel="All Users"
                    searchPlaceholder="Search users..."
                    emptyMessage="No matching users"
                    className={SEARCHABLE_FILTER_CLASS}
                    triggerClassName={SEARCHABLE_TRIGGER_CLASS}
                    menuClassName={SEARCHABLE_MENU_CLASS}
                  />
                  <FilterSelect
                    ariaLabel="Date range"
                    icon={Calendar}
                    value={filtersDraft.dateRange}
                    onChange={(v) => {
                      // Custom starts from the last 30 days, so it's usable straight away.
                      const draftRangeReady = !!filtersDraft.customFrom && !!filtersDraft.customTo && filtersDraft.customFrom <= filtersDraft.customTo;
                      if (v === 'custom' && !draftRangeReady) {
                        setDraft({ dateRange: v, customFrom: daysAgoLocal(30), customTo: localDay(new Date()) });
                      } else {
                        setDraft({ dateRange: v });
                      }
                    }}
                    options={[
                      { value: '7', label: '7 days' },
                      { value: '30', label: '30 days' },
                      { value: '90', label: '90 days' },
                      { value: '365', label: '1 year' },
                      { value: 'custom', label: 'Custom range' },
                    ]}
                  />
                  <FilterSelect
                    ariaLabel="Filter by error origin"
                    icon={Shield}
                    value={filtersDraft.origin}
                    onChange={(v) => setDraft({ origin: v as '' | ErrorOrigin })}
                    options={[
                      { value: '', label: 'All Origins' },
                      { value: 'TENANT', label: 'Tenant' },
                      { value: 'SYSTEM', label: 'System' },
                      { value: 'NONE', label: 'Normal' },
                    ]}
                  />
                  <SearchableSelect
                    ariaLabel="Filter by error code"
                    value={filtersDraft.errorCode}
                    onChange={(v) => setDraft({ errorCode: v })}
                    options={[
                      // Codes that occur in this period (with the other filters applied)
                      ...Object.entries(stats?.actions_by_error_code ?? cardStats?.actions_by_error_code ?? {})
                        .sort(([a], [b]) => errorCodeLabel(a).localeCompare(errorCodeLabel(b)))
                        .map(([code, count]) => ({ value: code, label: errorCodeLabel(code), hint: `${count} records` })),
                      // Keep a restored/selected code selectable even if it is not in this period
                      ...(filtersDraft.errorCode && !(stats?.actions_by_error_code ?? {})[filtersDraft.errorCode]
                        ? [{ value: filtersDraft.errorCode, label: errorCodeLabel(filtersDraft.errorCode) }] : []),
                    ]}
                    placeholder="All Error Codes"
                    allLabel="All Error Codes"
                    searchPlaceholder="Search error codes..."
                    emptyMessage="No matching error codes"
                    className={SEARCHABLE_FILTER_CLASS}
                    triggerClassName={SEARCHABLE_TRIGGER_CLASS}
                    menuClassName={SEARCHABLE_MENU_CLASS}
                  />
                  <FilterSelect
                    ariaLabel="Filter by refund flag"
                    icon={RotateCcw}
                    value={filtersDraft.refund}
                    onChange={(v) => setDraft({ refund: v as '' | RefundFlag })}
                    options={[
                      { value: '', label: 'All Refund Flags' },
                      { value: 'YES', label: 'Refunded' },
                      { value: 'NO', label: 'Not refunded' },
                    ]}
                  />
                  {filtersDraft.dateRange === 'custom' && (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:col-span-2">
                    <DateField
                      aria-label="From date"
                      value={filtersDraft.customFrom}
                      max={filtersDraft.customTo || localDay(new Date())}
                      onChange={(v) => setDraft({ customFrom: v })}
                      className="w-full sm:w-[160px]"
                    />
                    <span className="text-xs font-medium text-gray-500 dark:text-slate-500">to</span>
                    <DateField
                      aria-label="To date"
                      value={filtersDraft.customTo}
                      min={filtersDraft.customFrom}
                      max={localDay(new Date())}
                      onChange={(v) => setDraft({ customTo: v })}
                      className="w-full sm:w-[160px]"
                    />
                  </div>
                  )}
                </div>
              }
              filtersPopoverFooter={
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                  {/* Like the toolbar's Reset, this keeps the date range — it always has a value. */}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!(filtersDraft.action || filtersDraft.entity || filtersDraft.user || filtersDraft.origin || filtersDraft.errorCode || filtersDraft.refund)}
                    onClick={() => setDraft({ action: '', entity: '', user: '', origin: '', errorCode: '', refund: '' })}
                  >
                    Clear all
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    // A custom range needs at least one end.
                    disabled={filtersDraft.dateRange === 'custom' && !filtersDraft.customFrom && !filtersDraft.customTo}
                    onClick={() => {
                      setActionFilter(filtersDraft.action);
                      setEntityFilter(filtersDraft.entity);
                      setUserFilter(filtersDraft.user);
                      setDateRange(filtersDraft.dateRange);
                      setCustomFrom(filtersDraft.customFrom);
                      setCustomTo(filtersDraft.customTo);
                      setErrorOriginFilter(filtersDraft.origin);
                      setErrorCodeFilter(filtersDraft.errorCode);
                      setRefundFilter(filtersDraft.refund);
                      setPage(1);
                      setShowFilters(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              }
            />
            {/* Shared filter tags. Clear all kept: it is this toolbar's reset too. */}
            {filterChips.length > 0 && (
              <div className="mt-2 sm:mt-3">
                <FilterChips
                  chips={filterChips.map((c) => ({ key: c.key, label: c.name, value: c.value, onRemove: c.clear }))}
                  onClearAll={clearAllFilters}
                />
              </div>
            )}
          </div>

          {loading ? (
            <TableSkeleton />
          ) : error ? (
            <div className="p-8 sm:p-12 md:p-16 text-center">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gray-200 dark:bg-slate-800 rounded-xl flex items-center justify-center mx-auto mb-3 sm:mb-4">
                <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-600 dark:text-slate-400" />
              </div>
              <p className="tf-label sm:text-base break-words px-4">{error}</p>
              <div className="mt-3 sm:mt-4 flex justify-center">
                <Button variant="primary" size="sm" onClick={fetchAuditLogs}>
                  Retry
                </Button>
              </div>
            </div>
          ) : filteredLogs.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="No audit logs found"
              description="Try adjusting your filters"
            />
          ) : (
            <>
            <MobileRecordList className="p-3">
              {filteredLogs.map((log) => {
                const actionStatus = getActionStatus(log.action, log.error_origin, log.details);
                const impact = getImpactText(log);
                const impactLevel = getImpactLevel(log);
                return (
                  <MobileRecordCard
                    key={log.id}
                    title={
                      <span className="flex min-w-0 items-center gap-2">
                        <NameAvatar name={log.user_name} fallback={log.user_email} userId={log.user_id} size="sm" />
                        <span className="min-w-0 truncate" title={log.user_email || undefined}>{log.user_name || 'Unknown'}</span>
                      </span>
                    }
                    badges={
                      <>
                        {isCandidateActor(log) && (
                          <span className="inline-flex rounded px-1.5 py-px text-2xs font-semibold bg-brand-cyan/10 text-brand-blue ring-1 ring-brand-cyan/25">Candidate</span>
                        )}
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-2xs font-semibold ${getActionColor(log.action)}`}>
                          {log.action_label}
                        </span>
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-2xs font-semibold ${actionStatus.color}`}>
                          {actionStatus.label}
                        </span>
                        <span className={`text-2xs font-semibold ${impactLevel.color}`}>
                          {impactLevel.label}
                        </span>
                      </>
                    }
                    meta={[
                      { label: isCandidateActor(log) ? '' : (log.user_email || '') },
                      { icon: <Clock className="w-3.5 h-3.5" />, label: formatDate(log.created_at) },
                    ]}
                    footer={
                      impact.text !== '—' ? (
                        <MobileStatChip tone={impact.negative ? 'danger' : impact.positive ? 'success' : 'neutral'}>
                          {impact.text}
                        </MobileStatChip>
                      ) : undefined
                    }
                    /* Phones / tablets: the 👁 View sits at the right end of the name line
                       (as on the Support Tickets cards) instead of a "View" button alone on
                       its own bottom row. Same handler; "View" stays as tooltip + label. */
                    className="tf-jdv-actions-inline"
                    actions={
                      <IconButton bare label="View"
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="tf-icon-btn-outline"
                      >
                        <Eye />
                      </IconButton>
                    }
                  />
                );
              })}
            </MobileRecordList>
            {/* Desktop Table — sideways scroll only (many columns); the page
                itself is the sole vertical scroller, so its scrollbar stays at
                the true edge of the viewport instead of a second one drawn
                around this table. See the `.tf-table-shell` note in
                globals.css: giving a table its own vertical scroll cap here is
                exactly the nested-scroller problem that class documents. */}
            <div className="hidden lg:block table-responsive">
              <table className="w-full">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-white dark:bg-slate-900 backdrop-blur-sm shadow-[inset_0_-1px_0_0_rgb(229_231_235)] dark:shadow-[inset_0_-1px_0_0_rgb(51_65_85_/_0.6)]">
                    {/* User = name + role + user ID; Status = status + impact (error origin is
                        already in the status label, and stays in the details modal and export). */}
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">User</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Action</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Details</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Status</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Error Origin</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Error Code</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Refund Flag</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Units</th>
                    <th className="px-4 py-4 text-center tf-th whitespace-nowrap tf-sticky-col">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {filteredLogs.map((log) => {
                    const actionStatus = getActionStatus(log.action, log.error_origin, log.details);
                    const impact = getImpactText(log);
                    return (
                      <tr key={log.id} {...clickableRowProps}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <td className="tf-td whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <NameAvatar name={log.user_name} fallback={log.user_email} userId={log.user_id} size="md" />
                            <div className="min-w-0">
                              <p
                                className="tf-row-name"
                                title={log.user_email || undefined}
                              >
                                {log.user_name || 'Unknown'}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1.5 tf-meta">
                                {isCandidateActor(log) ? (
                                  <span
                                    className="inline-flex rounded px-1.5 py-px text-2xs font-semibold bg-brand-cyan/10 text-brand-blue ring-1 ring-brand-cyan/25"
                                    title="Candidates don't have a user ID"
                                  >
                                    Candidate
                                  </span>
                                ) : (
                                  <span className="capitalize">{formatRole(log.actor_role) || '—'}</span>
                                )}
                                {log.user_display_id && (
                                  <>
                                    <span aria-hidden className="text-gray-300 dark:text-slate-600">·</span>
                                    <span className="font-mono" title="User ID">{log.user_display_id}</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          <span className={`inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold ${getActionColor(log.action)}`}>
                            {log.action_label}
                          </span>
                        </td>
                        <td className="tf-td">
                          <span className="tf-body max-w-[220px] truncate block" title={getDetailsSummary(log)}>
                            {getDetailsSummary(log)}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 tf-meta whitespace-nowrap">
                            <Clock aria-hidden className="w-3 h-3 text-gray-500 dark:text-slate-500" />
                            {formatDate(log.created_at)}
                          </span>
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          {(() => {
                            const impactLevel = getImpactLevel(log);
                            return (
                              // One line, so every row keeps the same height.
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${actionStatus.color}`}>
                                  {actionStatus.label}
                                </span>
                                {/* Low impact is the normal case — only call out Medium / High. */}
                                {impactLevel.label !== 'Low' && (
                                  <span className={`text-xs font-semibold ${impactLevel.color}`} title={`${impactLevel.label} impact`}>{impactLevel.label}</span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${ERROR_ORIGIN_COLORS[log.error_origin] || ERROR_ORIGIN_COLORS.NONE}`}>
                            {ERROR_ORIGIN_LABELS[log.error_origin] || log.error_origin}
                          </span>
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          {log.error_code ? (
                            <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${ERROR_CODE_COLORS[log.error_code] || 'bg-gray-50 text-gray-600'}`}>
                              {errorCodeLabel(log.error_code)}
                            </span>
                          ) : (
                            <span className="tf-body-muted">—</span>
                          )}
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${REFUND_FLAG_COLORS[log.refund_flag]}`}>
                            {log.refund_flag}
                          </span>
                        </td>
                        <td className="tf-td whitespace-nowrap">
                          {impact.text !== '—' ? (
                            <span className={`inline-flex items-center gap-1 text-sm font-semibold ${impact.negative ? 'text-destructive' : impact.positive ? 'text-success' : 'text-gray-500 dark:text-slate-500'}`}>
                              {impact.text}
                            </span>
                          ) : (
                            <span className="tf-body-muted">—</span>
                          )}
                        </td>
                        <td className="tf-td whitespace-nowrap tf-sticky-col">
                          <IconButton bare label="View details"
                            onClick={(e) => { e.stopPropagation(); setSelectedLog(log); }}
                            className="inline-flex h-8 w-8 items-center justify-center text-gray-600 dark:text-slate-300 hover:text-brand-blue hover:bg-brand-blue/5 dark:hover:bg-slate-700 rounded-lg transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </IconButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}

          {filteredLogs.length > 0 && (
            <div className="px-3 sm:px-4 md:px-6 py-3 sm:py-4 border-t border-gray-100 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 bg-gray-50/50 dark:bg-slate-800/50">
              <div className="flex flex-col sm:flex-row sm:items-center max-sm:items-center max-sm:text-center gap-1 sm:gap-4">
                <p className="tf-body-secondary">
                  Showing <span className="font-semibold text-gray-900 dark:text-slate-50">{Math.min((page - 1) * pageSize + 1, total)}</span>–<span className="font-semibold text-gray-900 dark:text-slate-50">{Math.min(page * pageSize, total)}</span> of <span className="font-semibold text-gray-900 dark:text-slate-50">{total}</span>
                </p>
                <div className="flex items-center gap-2">
                  <span className="tf-body-muted whitespace-nowrap">Rows per page</span>
                  <FilterSelect
                    ariaLabel="Rows per page"
                    value={String(pageSize)}
                    onChange={(v) => { setPageSize(Number(v)); setPage(1); }}
                    options={PAGE_SIZE_OPTIONS.map((n) => ({ value: String(n), label: String(n) }))}
                    className="w-auto sm:w-auto"
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 self-end max-sm:self-center sm:self-auto">
                <div className="flex items-center gap-1.5">
                  <span className="hidden sm:inline tf-body-muted whitespace-nowrap">Go to</span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={pageJumpInput}
                    onChange={(e) => setPageJumpInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                        jumpToPage();
                      }
                    }}
                    onBlur={jumpToPage}
                    aria-label="Go to page"
                    className="tf-input w-12 sm:w-14 h-7 sm:h-8 px-1.5 sm:px-2 text-center"
                  />
                </div>

                <IconButton bare label="Previous page"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="tf-btn tf-btn-secondary w-7 h-7 sm:w-8 sm:h-8 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:hover:bg-white disabled:hover:border-gray-200 disabled:hover:text-gray-700 transition-colors whitespace-normal gap-0 font-normal"
                >
                  <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </IconButton>

                <span className="tf-label px-1 whitespace-nowrap">
                  <span className="text-brand-blue font-semibold">{page}</span> / {totalPages}
                </span>

                <IconButton bare label="Next page"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="tf-btn tf-btn-secondary w-7 h-7 sm:w-8 sm:h-8 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-40 disabled:hover:bg-white disabled:hover:border-gray-200 disabled:hover:text-gray-700 transition-colors whitespace-normal gap-0 font-normal"
                >
                  <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </IconButton>
              </div>
            </div>
          )}
        </div>
        </>
        )}
      </div>
      </div>

      {selectedLog && (
        <ModalA11y><div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-[95vw] sm:max-w-lg md:max-w-2xl w-full flex flex-col max-h-[90dvh] sm:max-h-[85dvh] overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:zoom-in-100 max-sm:slide-in-from-bottom motion-reduce:animate-none">
            <div className="flex-shrink-0 px-3 sm:px-4 md:px-6 py-3 sm:py-4 md:py-5 border-b border-gray-100 dark:border-slate-700/60 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white dark:from-slate-800/50 dark:to-slate-900">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="w-8 h-8 sm:w-10 sm:h-10 bg-brand-blue rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10 flex-shrink-0">
                  <ScrollText className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base md:text-lg font-bold text-gray-900 dark:text-slate-50">Audit Log Details</h3>
                  <p className="tf-meta">Complete event information</p>
                </div>
              </div>
              <IconButton bare label="Close"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 sm:p-2 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg sm:rounded-xl transition-colors flex-shrink-0">
                <X className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 dark:text-slate-500" />
              </IconButton>
            </div>

            <div className="p-4 sm:p-6 flex-1 min-h-0 overflow-y-auto space-y-3 sm:space-y-4 md:space-y-5">
              <div className="flex items-start gap-2.5 sm:gap-3 md:gap-4 pb-3 sm:pb-4 md:pb-5 border-b border-gray-100 dark:border-slate-700/60">
                <NameAvatar name={selectedLog.user_name} fallback={selectedLog.user_email} userId={selectedLog.user_id} size="lg" />
                <div className="flex-1 min-w-0">
                  <p className="tf-section-title">{selectedLog.user_name || 'Unknown User'}</p>
                  {isCandidateActor(selectedLog) ? (
                    <p className="tf-body-muted truncate">Candidate{selectedLog.user_email ? ` · ${selectedLog.user_email}` : ''}</p>
                  ) : selectedLog.actor_role && (
                    <p className="tf-body-muted truncate capitalize">
                      {formatRole(selectedLog.actor_role)}{selectedLog.user_display_id ? ` · ${selectedLog.user_display_id}` : ''}
                    </p>
                  )}
                </div>
                <span className={`inline-flex px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-xs font-semibold flex-shrink-0 ${getActionColor(selectedLog.action)}`}>
                  {selectedLog.action_label}
                </span>
              </div>

              <div className="tf-grid-3">
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">When</p>
                  <p className="tf-row-name">{formatDate(selectedLog.created_at)}</p>
                </div>
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Entity</p>
                  <p className="tf-row-name capitalize">{selectedLog.entity_type?.replace(/_/g, ' ') || '—'}</p>
                </div>
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">IP Address</p>
                  <p className="tf-row-name font-mono break-all">{selectedLog.ip_address || '—'}</p>
                </div>
              </div>

              {(() => {
                const modalImpact = getImpactText(selectedLog);
                const modalBalanceBefore = selectedLog.balance_before ?? selectedLog.details?.balance_before;
                const modalBalanceAfter = selectedLog.balance_after ?? selectedLog.details?.balance_after;
                const hasUnits = selectedLog.units_consumed && selectedLog.units_consumed > 0;
                const hasBalance = modalBalanceBefore != null;
                if (!hasUnits && !hasBalance) {
                  return (
                    <div className="tf-grid-3">
                      <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                        <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Status</p>
                        {(() => { const s = getActionStatus(selectedLog.action, selectedLog.error_origin, selectedLog.details); return <span className={`inline-flex px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md text-xs font-semibold ${s.color}`}>{s.label}</span>; })()}
                      </div>
                      <div className="hidden sm:block" /><div className="hidden sm:block" />
                    </div>
                  );
                }
                return (
                  <div className="tf-grid-3">
                    {hasUnits ? (
                      <div className="bg-gray-100 dark:bg-slate-800 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                        <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Impact</p>
                        <div className="flex items-baseline gap-1.5">
                          <span className={`text-lg font-bold ${modalImpact.negative ? 'text-destructive' : 'text-gray-900 dark:text-slate-50'}`}>
                            {modalImpact.text}
                          </span>
                        </div>
                      </div>
                    ) : <div className="hidden sm:block" />}
                    {hasBalance ? (
                      <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                        <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Available</p>
                        <div className="flex items-baseline gap-1.5">
                          <span className="tf-body-muted">{modalBalanceBefore}</span>
                          <span className="text-muted-foreground dark:text-slate-500">→</span>
                          <span className="tf-section-title">{modalBalanceAfter ?? 0}</span>
                        </div>
                      </div>
                    ) : <div className="hidden sm:block" />}
                    <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                      <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Status</p>
                      {(() => { const s = getActionStatus(selectedLog.action, selectedLog.error_origin, selectedLog.details); return <span className={`inline-flex px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md text-xs font-semibold ${s.color}`}>{s.label}</span>; })()}
                    </div>
                  </div>
                );
              })()}

              {/* Record acted on: name + the ID users see elsewhere (e.g. "Python Developer (JD-378)").
                  Older backends without `record` fall back to the raw entity ID. */}
              {selectedLog.record ? (
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">{selectedLog.record.label}</p>
                  <p className="tf-body truncate" title={selectedLog.record.value}>{selectedLog.record.value}</p>
                </div>
              ) : selectedLog.entity_id && selectedLog.display_details === undefined && (
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5">
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Entity ID</p>
                  <p className="tf-body font-mono truncate" title={selectedLog.entity_id}>{selectedLog.entity_id}</p>
                </div>
              )}

              {(selectedLog.session_start_time || selectedLog.error_origin || selectedLog.module_type) && (
                <div>
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-1.5 sm:mb-2.5">Session Details</p>
                  <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl divide-y divide-gray-100 dark:divide-slate-700/60 overflow-hidden">
                    {selectedLog.module_type && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Module</span>
                        <span className="tf-row-name">{MODULE_TYPE_LABELS[selectedLog.module_type] || selectedLog.module_type}</span>
                      </div>
                    )}
                    {selectedLog.session_start_time && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Session Start</span>
                        <span className="tf-body">{formatDate(selectedLog.session_start_time)}</span>
                      </div>
                    )}
                    {selectedLog.interruption_time && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Interruption</span>
                        <span className="text-sm text-destructive">{formatDate(selectedLog.interruption_time)}</span>
                      </div>
                    )}
                    {selectedLog.session_end_time && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Session End</span>
                        <span className="tf-body">{formatDate(selectedLog.session_end_time)}</span>
                      </div>
                    )}
                    {selectedLog.total_session_duration != null && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Duration</span>
                        <span className="tf-row-title">{formatSessionDuration(selectedLog.total_session_duration)}</span>
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                      <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Error Origin</span>
                      <span className={`inline-flex px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-xs font-semibold ${ERROR_ORIGIN_COLORS[selectedLog.error_origin]}`}>
                        {ERROR_ORIGIN_LABELS[selectedLog.error_origin]}
                      </span>
                    </div>
                    {selectedLog.error_code && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Error Code</span>
                        <span className={`inline-flex px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-xs font-semibold ${ERROR_CODE_COLORS[selectedLog.error_code] || 'bg-gray-50 text-gray-600'}`}>
                          {errorCodeLabel(selectedLog.error_code)}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                      <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Refund Flag</span>
                      <span className={`inline-flex px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-xs font-semibold ${REFUND_FLAG_COLORS[selectedLog.refund_flag]}`}>
                        {selectedLog.refund_flag}
                      </span>
                    </div>
                    {selectedLog.error_origin !== 'NONE' && (selectedLog.units_consumed ?? 0) > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Billing Impact</span>
                        <span className="tf-body break-words">{getBillingImpact(selectedLog.error_origin).description}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedLog.display_details && selectedLog.display_details.length > 0 && (
                <div>
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-1.5 sm:mb-2.5">Event Details</p>
                  <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl divide-y divide-gray-100 dark:divide-slate-700/60 overflow-hidden">
                    {selectedLog.display_details.map((row, i) => (
                      <div key={`${row.label}-${i}`} className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">{row.label}</span>
                        <span className="tf-body break-words whitespace-pre-line min-w-0">{row.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Technical details - raw IDs for support, collapsed by default */}
              {selectedLog.technical_details && selectedLog.technical_details.length > 0 && (
                <details className="group">
                  <summary className="tf-micro-hint sm:text-2xs uppercase tracking-wider cursor-pointer select-none inline-flex items-center gap-1 rounded focus-visible:ring-2 focus-visible:ring-brand-blue">
                    <ChevronDown aria-hidden className="w-3 h-3 -rotate-90 group-open:rotate-0 transition-transform motion-reduce:transition-none" />
                    Technical details
                  </summary>
                  <div className="mt-1.5 sm:mt-2.5 bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl divide-y divide-gray-100 dark:divide-slate-700/60 overflow-hidden">
                    {selectedLog.technical_details.map((row, i) => (
                      <div key={`${row.label}-${i}`} className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0">{row.label}</span>
                        <span className="tf-meta font-mono break-all select-all min-w-0">{row.value}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              {/* Event Details - fallback for an older backend without display_details */}
              {selectedLog.display_details === undefined && selectedLog.details && Object.entries(selectedLog.details).filter(([k, v]) => {
                const HIDDEN_KEYS = ['units_consumed_actual', 'balance_before', 'balance_after', 'units_deducted', 'pii_compliant'];
                if (HIDDEN_KEYS.includes(k)) return false;
                if (v === null || v === undefined) return false;
                if (Array.isArray(v) && v.length === 0) return false;
                return true;
              }).length > 0 && (
                <div>
                  <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-1.5 sm:mb-2.5">Event Details</p>
                  <div className="bg-gray-50 dark:bg-slate-800/50 rounded-lg sm:rounded-xl divide-y divide-gray-100 dark:divide-slate-700/60 overflow-hidden">
                    {Object.entries(selectedLog.details)
                      .filter(([key, value]) => {
                        const HIDDEN_KEYS = ['units_consumed_actual', 'balance_before', 'balance_after', 'units_deducted', 'pii_compliant'];
                        if (HIDDEN_KEYS.includes(key)) return false;
                        if (value === null || value === undefined) return false;
                        if (Array.isArray(value) && value.length === 0) return false;
                        return true;
                      })
                      .map(([key, value]) => (
                      /* Phones: label over value. Side by side, the 140px label
                         left the value ~100px and an email broke mid-word. */
                      <div key={key} className="flex flex-col sm:flex-row items-start px-4 py-3 gap-1 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 pt-0.5 capitalize">
                          {(DETAIL_KEY_LABELS as Record<string, string>)[key] || key.replace(/_/g, ' ')}
                        </span>
                        <span className="tf-body min-w-0 [overflow-wrap:anywhere]">
                          {value === null || value === undefined
                            ? '—'
                            : typeof value === 'boolean'
                            ? value ? 'Yes' : 'No'
                            : Array.isArray(value)
                            ? value.join(', ')
                            : typeof value === 'object'
                            ? Object.entries(value as Record<string, unknown>)
                                .filter(([, v]) => v !== null && v !== undefined)
                                .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}`)
                                .join(' · ')
                            : formatDetailValue(key, value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isLoadingAiAudit && (
                <div className="space-y-2 sm:space-y-3" aria-busy="true" aria-label="Loading AI generation data">
                  <Skeleton className="h-3.5 w-40" />
                  <div className="tf-grid-2">
                    {[0, 1].map((i) => (
                      <div key={i} className="rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5 ring-1 ring-gray-100 dark:ring-slate-700">
                        <Skeleton className="h-2.5 w-24 mb-1.5" />
                        <Skeleton className="h-4 w-32" />
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg sm:rounded-xl divide-y divide-gray-100 dark:divide-slate-700 ring-1 ring-gray-100 dark:ring-slate-700 overflow-hidden">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="flex flex-col sm:flex-row sm:items-center px-3 sm:px-4 py-2 sm:py-3 gap-1 sm:gap-4">
                        <Skeleton className="h-3 w-20 sm:min-w-[140px] sm:w-[140px] shrink-0" />
                        <Skeleton className={`h-3.5 ${i % 2 ? 'w-24' : 'w-48 max-w-full'}`} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {aiAuditData && (
                <div className="space-y-2 sm:space-y-3">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Cpu className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-blue flex-shrink-0" />
                  <p className="text-2xs sm:text-2xs font-medium text-brand-blue uppercase tracking-wider">AI Generation Audit</p>
                </div>

                <div className="tf-grid-2">
                  <div className="bg-brand-blue/5 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5 ring-1 ring-brand-blue/15">
                    <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">AI Model Version</p>
                    <p className="tf-row-title">{aiAuditData.ai_model_version || 'N/A'}</p>
                  </div>
                  <div className="bg-brand-blue/5 rounded-lg sm:rounded-xl p-2.5 sm:p-3 md:p-3.5 ring-1 ring-brand-blue/15">
                    <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider mb-0.5 sm:mb-1">Generation Timestamp</p>
                    <p className="tf-row-name">
                      {formatIST(aiAuditData.questions_generated_at)}
                    </p>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg sm:rounded-xl divide-y divide-gray-100 overflow-hidden">
                  <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-gray-100/50 dark:bg-slate-800">
                    <p className="tf-micro-hint sm:text-2xs uppercase tracking-wider">Input Parameters</p>
                  </div>
                  {aiAuditData.generation_params ? (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">JD Title</span>
                        <span className="tf-body break-words">{aiAuditData.generation_params.jd_title || 'N/A'}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Experience</span>
                        <span className="tf-body capitalize">{aiAuditData.generation_params.experience_level?.replace(/_/g, ' ') || 'N/A'}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Duration</span>
                        <span className="tf-body">{aiAuditData.generation_params.duration_minutes ? `${aiAuditData.generation_params.duration_minutes} min` : 'N/A'}</span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                        <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Questions</span>
                        <span className="tf-body">{aiAuditData.generation_params.total_questions_generated ?? 'N/A'}</span>
                      </div>
                      {aiAuditData.generation_params.rounds_config && aiAuditData.generation_params.rounds_config.length > 0 && (
                        <div className="flex flex-col sm:flex-row sm:items-start px-3 sm:px-4 py-2 sm:py-3 gap-0.5 sm:gap-4">
                          <span className="tf-caption sm:min-w-[140px] flex-shrink-0 sm:pt-0.5">Rounds</span>
                          <div className="flex flex-wrap gap-1 sm:gap-1.5">
                            {aiAuditData.generation_params.rounds_config.map((round: any, idx: number) => (
                              <span key={idx} className="px-1.5 sm:px-2 py-0.5 bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 rounded text-xs font-medium capitalize">
                                {round.type} ({round.weightage}%)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="px-3 sm:px-4 py-2 sm:py-3">
                      <span className="tf-body-muted">No input parameters recorded</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>

          </div>
        </div></ModalA11y>
      )}

      {exportModalOpen && (
        <ModalA11y><div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-[95vw] sm:max-w-2xl max-h-[90dvh] overflow-hidden flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="px-5 max-sm:px-4 py-4 max-sm:py-3 border-b border-gray-100 dark:border-slate-700/60 flex items-center justify-between gap-3 bg-gradient-to-r from-gray-50 to-white dark:from-slate-800/50 dark:to-slate-900">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-brand-blue rounded-xl flex items-center justify-center shadow-lg shadow-brand-blue/20 ring-1 ring-white/10">
                  <Download className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="tf-section-title">
                    Export {exportFormat === 'csv' ? 'CSV' : 'Excel'}
                  </h3>
                  <p className="tf-meta">Configure date range and columns</p>
                </div>
              </div>
              <IconButton bare label="Close" onClick={() => setExportModalOpen(false)} className="p-2 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition-colors">
                <X className="w-4 h-4 text-gray-500 dark:text-slate-500" />
              </IconButton>
            </div>

            <div className="overflow-y-auto flex-1 p-5 max-sm:p-4 space-y-5 max-sm:space-y-4">
              {/* The list endpoint returns at most EXPORT_LIMIT rows per request — say so instead of cutting silently. */}
              {total > EXPORT_LIMIT && (
                <div className="flex items-start gap-2 rounded-lg bg-warning-subtle px-3 py-2.5 text-xs text-warning-strong ring-1 ring-warning-line">
                  <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Exports are limited to the latest <strong>{EXPORT_LIMIT.toLocaleString()}</strong> records. The current view has{' '}
                    <strong>{total.toLocaleString()}</strong> — narrow the date range or filters to export the rest.
                  </span>
                </div>
              )}
              <div>
                <p className="tf-eyebrow mb-3">Date Range</p>
                <div className={`flex gap-2 ${exportDateMode === 'custom' ? 'mb-3' : ''}`}>
                  <button
                    onClick={() => setExportDateMode('preset')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${exportDateMode === 'preset' ? 'bg-brand-blue text-white border-brand-blue shadow-md shadow-brand-blue/25 ring-1 ring-white/10' : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-400 border-gray-200 dark:border-slate-700 hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30'}`}
                  >
                    Preset
                  </button>
                  <button
                    onClick={() => setExportDateMode('custom')}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${exportDateMode === 'custom' ? 'bg-brand-blue text-white border-brand-blue shadow-md shadow-brand-blue/25 ring-1 ring-white/10' : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-400 border-gray-200 dark:border-slate-700 hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30'}`}
                  >
                    Custom
                  </button>
                </div>
                {exportDateMode === 'custom' && (
                  <div className="grid grid-cols-2 max-xs:grid-cols-1 gap-3">
                    <div>
                      <label className="block tf-caption mb-1.5">Start Date</label>
                      <DateField
                        aria-label="Start Date"
                        value={exportStartDate}
                        max={exportEndDate || localDay(new Date())}
                        onChange={setExportStartDate}
                      />
                    </div>
                    <div>
                      <label className="block tf-caption mb-1.5">End Date</label>
                      <DateField
                        aria-label="End Date"
                        value={exportEndDate}
                        min={exportStartDate || undefined}
                        max={localDay(new Date())}
                        onChange={setExportEndDate}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
                  <p className="tf-eyebrow">Columns</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setExportSelectedCols(Object.fromEntries(EXPORT_COLUMNS.map(c => [c.key, true])))}
                      className="text-xs text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-50 font-medium underline underline-offset-2"
                    >
                      Select All
                    </button>
                    <span className="text-gray-300 dark:text-slate-500">|</span>
                    <button
                      onClick={() => setExportSelectedCols(Object.fromEntries(EXPORT_COLUMNS.map(c => [c.key, false])))}
                      className="text-xs text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-50 font-medium underline underline-offset-2"
                    >
                      Deselect All
                    </button>
                    {exportDateMode === 'preset' && (
                      <FilterSelect
                        value={exportPresetDays}
                        onChange={(v) => setExportPresetDays(v)}
                        ariaLabel="Date range"
                        options={[
                          { value: '7', label: 'Last 7 days' },
                          { value: '30', label: 'Last 30 days' },
                          { value: '90', label: 'Last 90 days' },
                          { value: '365', label: 'Last 1 year' },
                        ]}
                        className="w-auto sm:w-auto h-6 data-[size=default]:h-6 sm:data-[size=default]:h-6 gap-1 py-0 sm:py-0 pl-1.5 sm:pl-1.5 pr-1 sm:pr-1 rounded-md sm:rounded-md text-xs font-medium text-gray-600 hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-50 [&_svg]:size-3"
                      />
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-sm:gap-1">
                  {EXPORT_COLUMNS.map(col => (
                    <label key={col.key} className="flex items-center gap-2.5 max-sm:gap-2 px-3 max-sm:px-2 py-2 max-sm:py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={!!exportSelectedCols[col.key]}
                        onChange={e => setExportSelectedCols(prev => ({ ...prev, [col.key]: e.target.checked }))}
                        className="tf-checkbox accent-brand-blue focus:ring-brand-blue/40"
                      />
                      <span className="tf-body max-sm:text-xs group-hover:text-gray-900 dark:group-hover:text-slate-50">{col.label}</span>
                    </label>
                  ))}
                </div>
                <p className="tf-hint mt-2">
                  {Object.values(exportSelectedCols).filter(Boolean).length} of {EXPORT_COLUMNS.length} columns selected
                </p>
              </div>
            </div>

            <div className="px-5 max-sm:px-4 py-4 max-sm:py-3 border-t border-gray-100 dark:border-slate-700/60 bg-gray-50/50 dark:bg-slate-800/50 flex items-center justify-between gap-3">
              <p className="tf-meta">
                Up to {Math.min(total, EXPORT_LIMIT).toLocaleString()} records
              </p>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  onClick={handleExport}
                  disabled={exportLoading || Object.values(exportSelectedCols).every(v => !v) || (exportDateMode === 'custom' && (!exportStartDate || !exportEndDate))}
                  icon={exportLoading ? <Loader2Icon className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                >
                  {exportLoading ? 'Exporting...' : `Export ${exportFormat === 'csv' ? 'CSV' : 'Excel'}`}
                </Button>
              </div>
            </div>
          </div>
        </div></ModalA11y>
      )}
    </main>
  );
}
