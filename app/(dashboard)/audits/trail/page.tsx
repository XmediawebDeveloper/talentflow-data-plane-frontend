'use client';

import {
  ScrollText,
  Download,
  Calendar,
  Clock,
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
  Shield,
  RotateCcw,
  Cpu,
  Globe,
  Monitor,
  Smartphone,
  Layers,
  CircleCheck,
  ExternalLink,
  GitCommitVertical,
  Link2,
  Columns3,
  BarChart3,
} from 'lucide-react';
import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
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
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { DateField } from '@/components/ui/date-field';
import { Button } from '@/components/ui/button';
import FilterSelect from '@/components/ui/filter-select';
import SearchableSelect from '@/components/ui/searchable-select';
import FilterChips from '@/components/ui/filter-chips';
import KeepHeight from '@/components/ui/keep-height';
import ListToolbar from '@/components/ui/list-toolbar';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip } from '@/components/ui/tooltip';
import ListPagination from '@/components/ListPagination';
import { MiniPagination } from '@/components/ui/mini-pagination';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import NameAvatar from '@/components/ui/name-avatar';
import { MobileRecordList, MobileRecordCard, MobileStatChip } from '@/components/ui/mobile-record-card';
import { exportRows } from '@/lib/utils/exportUtils';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { ISSUE_PILL_HINTS } from '@/components/audit/issueHints';
import { toast } from '@/components/ui/enhanced-toast';
import { clickableRowProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import { AuditLogSidePanel, PanelGrid, PanelSection, PanelRow, PanelRows } from '@/components/audit/AuditLogSidePanel';
import { parseUserAgent } from '@/lib/utils/userAgent';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

// Row emphasis: only a system-side error (our failure, needs action) tints the
// row red; everything else is shown with badges so the list stays calm.
const isSystemError = (log: { error_origin?: string | null }) => log.error_origin === 'SYSTEM';
const SYSTEM_ERROR_ROW = 'bg-red-50/70 hover:bg-red-50 dark:bg-red-950/25 dark:hover:bg-red-950/40 shadow-[inset_3px_0_0_0_rgb(239_68_68)]';

// Proctoring violations and terminations get a purple badge (not a row tint:
// they are frequent and would drown out real errors).
const eventFlag = (action: string): { label: string; className: string } | null => {
  const a = (action || '').toLowerCase();
  const cls = 'bg-purple-100 text-purple-800 ring-1 ring-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:ring-purple-800';
  if (a.includes('terminated')) return { label: 'Terminated', className: cls };
  if (a.includes('proctoring_violation') || a.includes('violation')) return { label: 'Violation', className: cls };
  return null;
};

// Status filter (the table's Status column; same values the API accepts).
const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
  { value: 'system_failure', label: 'System failure' },
  { value: 'tenant_interrupted', label: 'Tenant interrupted' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'denied', label: 'Denied' },
  { value: 'invalid_email', label: 'Invalid email' },
];

// Search term marked inside a cell (first match, case-insensitive).
function Highlight({ text, q }: { text: string; q: string }) {
  const term = q.trim();
  if (!term || !text) return <>{text}</>;
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-yellow-200/80 px-0.5 text-inherit dark:bg-yellow-500/30">{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

// Table columns a user may hide (the rest are always shown). Literal class
// strings so Tailwind generates them.
const OPTIONAL_COLUMNS = [
  { key: 'origin', label: 'Error Origin', hideClass: '[&_[data-col=origin]]:hidden' },
  { key: 'code', label: 'Error Code', hideClass: '[&_[data-col=code]]:hidden' },
  { key: 'refund', label: 'Refund Flag', hideClass: '[&_[data-col=refund]]:hidden' },
  { key: 'units', label: 'Units', hideClass: '[&_[data-col=units]]:hidden' },
] as const;
const HIDDEN_COLS_KEY = 'audit-trail-hidden-cols';
const REL_PAGE_SIZE = 5;

// Events per day above the list. Red = errors (system / tenant), blue = the rest.
// Click a day to narrow the list to it.
function DailyChart({ data, from, to, activeDay, onPick }: {
  data: { date: string; total: number; issues: number }[];
  from: string;
  to: string;
  activeDay: string | null;
  onPick: (day: string) => void;
}) {
  const byDay = new Map(data.map((d) => [d.date, d]));
  const days: string[] = [];
  const cur = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cur <= end && days.length < 400) {
    days.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`);
    cur.setDate(cur.getDate() + 1);
  }
  if (days.length === 0) return null;
  const max = Math.max(1, ...days.map((d) => byDay.get(d)?.total ?? 0));
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const mid = days[Math.floor(days.length / 2)];
  const hasAny = days.some((d) => (byDay.get(d)?.total ?? 0) > 0);
  return (
    <div className="mb-4 rounded-xl border border-gray-100 bg-white px-4 pt-3 pb-2 dark:border-slate-700/60 dark:bg-slate-900">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="tf-eyebrow">Events per day</p>
        <div className="flex items-center gap-3 tf-meta">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-brand-blue/70" />Events</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-red-500" />Errors</span>
        </div>
      </div>
      {!hasAny ? (
        <p className="flex h-16 items-center justify-center tf-meta">No events in this period.</p>
      ) : (
      <div className={`flex h-16 items-end gap-[3px] ${days.length === 1 ? 'max-w-[48px]' : ''}`} role="group" aria-label="Events per day — click a day to filter">
        {days.map((d) => {
          const row = byDay.get(d);
          const total = row?.total ?? 0;
          const issues = row?.issues ?? 0;
          const active = activeDay === d;
          return (
            <Tooltip key={d} content={`${fmt(d)} · ${total} event${total === 1 ? '' : 's'}${issues ? ` · ${issues} error${issues === 1 ? '' : 's'}` : ''}`}>
              <button
                type="button"
                disabled={total === 0}
                onClick={() => onPick(d)}
                aria-label={`${fmt(d)}: ${total} events`}
                aria-pressed={active}
                className={`group flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40 disabled:cursor-default ${active ? 'bg-brand-blue/10' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
              >
                {total > 0 ? (
                  <span className="flex w-full flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${Math.max(6, (total / max) * 100)}%` }}>
                    <span className={`w-full flex-1 ${active ? 'bg-brand-blue' : 'bg-brand-blue/60 group-hover:bg-brand-blue/80'}`} />
                    {issues > 0 && <span className="w-full bg-red-500" style={{ height: `${(issues / total) * 100}%` }} />}
                  </span>
                ) : (
                  <span className="h-px w-full bg-gray-200 dark:bg-slate-700" />
                )}
              </button>
            </Tooltip>
          );
        })}
      </div>
      )}
      <div className="mt-1 flex justify-between tf-micro-hint tabular-nums">
        <span>{fmt(days[0])}</span>
        {days.length > 4 && <span>{fmt(mid)}</span>}
        {days.length > 1 && <span>{fmt(days[days.length - 1])}</span>}
      </div>
    </div>
  );
}

// Phones get the wrapping toolbar; tablets and up keep one line.
const subscribeSmUp = (cb: () => void) => {
  const m = window.matchMedia('(min-width: 640px)');
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

// Time ranges for the toolbar dropdown beside search (and the Filters menu).
const AUDIT_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '15', label: 'Last 15 days' },
  { value: '30', label: 'Last 30 days' },
];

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
  // Quick-filter chip counts: system_errors, tenant_errors, violations, candidate
  issue_counts?: Record<string, number>;
  daily_counts?: { date: string; total: number; issues: number }[];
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
  { key: 'device',         label: 'Device' },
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asUuid = (v: unknown): string | null => (typeof v === 'string' && UUID_RE.test(v) ? v : null);

/** The id that ties this log to its other events: the candidate's attempt / interview
 *  session first, then the record itself. Searched in other rows' details. */
const relatedKey = (log: Pick<AuditLog, 'details' | 'entity_id'>): string | null => {
  const d = (log.details || {}) as Record<string, unknown>;
  for (const k of ['attempt_id', 'interview_id', 'session_id', 'invitation_id', 'entity_uuid', 'resume_id', 'score_id', 'jd_id', 'assessment_id', 'assessment_uuid']) {
    const id = asUuid(d[k]);
    if (id) return id;
  }
  return asUuid(log.entity_id);
};

/** Link to the record's own page, where one exists. */
const recordLink = (log: Pick<AuditLog, 'details' | 'entity_type'>): { href: string; label: string } | null => {
  const d = (log.details || {}) as Record<string, unknown>;
  const type = (log.entity_type || '').toLowerCase();
  const assessmentId = asUuid(d.assessment_id) || asUuid(d.assessment_uuid) || (type === 'assessment' ? asUuid(d.entity_uuid) : null);
  if (assessmentId) return { href: `/recruitment/assessments/${assessmentId}`, label: 'Open assessment' };
  if (type === 'ai_interview' && asUuid(d.entity_uuid)) return { href: `/recruitment/ai-interviews/${d.entity_uuid}`, label: 'Open AI interview' };
  const resumeId = asUuid(d.resume_id);
  if (resumeId) return { href: `/recruitment/resume-detail/${resumeId}`, label: 'Open resume' };
  return null;
};

/** IP cell text. An empty IP says why instead of a bare dash. */
const ipDisplay = (log: Pick<AuditLog, 'ip_address' | 'user_id' | 'actor_role' | 'user_display_id' | 'user_name'>): { text: string; muted: boolean; hint?: string } => {
  if (log.ip_address && log.ip_address !== 'unknown') return { text: log.ip_address, muted: false };
  if (!log.user_id && !isCandidateActor(log)) {
    return { text: 'System action', muted: true, hint: 'Done automatically by the system, not by a person, so there is no IP address.' };
  }
  return { text: 'Not recorded', muted: true, hint: 'The IP address was not captured for this event (older entries were saved before IP capture was added).' };
};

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
  // Last stats read failed (non-OK / network) — the chart shows a retry instead of vanishing.
  const [statsFailed, setStatsFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Drill-in: cards-first overview; the list is hidden until a stat card is
  // clicked. All 4 cards open the same list (the audits page uses cards as a
  // gate, not as categorical filters, because the cards are summary metrics).
  // The list is the page now (the old stats cards were filter shortcuts; those
  // filters live in the Filters menu). 'cards' stays in the type for old saved state.
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');

  const [searchQuery, setSearchQuery] = useState('');
  // More Filters popup (the dropdowns and dates) — closed by default.
  const [showFilters, setShowFilters] = useState(false);
  // "Custom range…" in the time-range list opens More Filters; the list must not then pull focus
  // back to its own button, which the open panel would read as a click outside and close.
  const keepFiltersOpenRef = useRef(false);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateRange, setDateRange] = useState('30');
  // Used when dateRange === 'custom' (local YYYY-MM-DD days, both inclusive).
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const isCustomRange = dateRange === 'custom';
  // 'today' = since local midnight; numbers = last N days (N=1 is the last 24 hours).
  const rangeStart = (range: string): Date => {
    const d = new Date();
    if (range === 'today') { d.setHours(0, 0, 0, 0); return d; }
    d.setDate(d.getDate() - parseInt(range));
    return d;
  };
  // Either end may be left open (From only = since that day, To only = up to it).
  const customRangeReady = (!!customFrom || !!customTo) && (!customFrom || !customTo || customFrom <= customTo);
  const [errorOriginFilter, setErrorOriginFilter] = useState<'' | ErrorOrigin>('');
  // Quick filter from the issue chips (server-side: violations | candidate)
  const [issueFilter, setIssueFilter] = useState<'' | 'violations' | 'candidate'>('');
  const [errorCodeFilter, setErrorCodeFilter] = useState('');
  const [refundFilter, setRefundFilter] = useState<'' | RefundFlag>('');
  // Status column value (success / failed / blocked / denied / system_failure / ...)
  const [statusFilter, setStatusFilter] = useState('');
  // Candidate email (partial match on the event's candidate)
  const [candidateFilter, setCandidateFilter] = useState('');
  // Exact IP (from the side panel's "Same IP").
  const [ipFilter, setIpFilter] = useState('');
  // user_id selected from the Active Users popup; sent to the API as user_id.
  const [userFilter, setUserFilter] = useState('');
  /* What the More Filters popup edits: copied from the filters when it opens,
     written back on Apply, dropped when it closes without Apply. */
  const [filtersDraft, setFiltersDraft] = useState({
    action: '', entity: '', user: '', dateRange: '30', customFrom: '', customTo: '',
    origin: '' as '' | ErrorOrigin, errorCode: '', refund: '' as '' | RefundFlag, status: '', candidate: '',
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
  // Click a user (table or side panel) → only that user's events.
  const [pivotNames, setPivotNames] = useState<Record<string, string>>({});
  const pivotToUser = useCallback((id: string, name: string) => {
    setPivotNames((prev) => (prev[id] === name ? prev : { ...prev, [id]: name }));
    setUserFilter(id);
    setPage(1);
  }, []);

  // Reset every active filter back to "show everything". The date range is kept
  // because the Total Actions count is computed over that window — clearing the
  // rest makes the list show exactly that many records.
  const clearAllFilters = () => {
    setActionFilter('');
    setEntityFilter('');
    setUserFilter('');
    setErrorOriginFilter('');
    setIssueFilter('');
    setErrorCodeFilter('');
    setRefundFilter('');
    setStatusFilter('');
    setCandidateFilter('');
    setIpFilter('');
    setSearchQuery('');
    setPage(1);
  };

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
      const startDate = rangeStart(dateRange);
      params.append('start_date', startDate.toISOString());
      params.append('end_date', endDate.toISOString());
    }
  };


  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const isSmUp = useSyncExternalStore(subscribeSmUp, () => window.matchMedia('(min-width: 640px)').matches, () => true);
  // Keyboard: "/" jumps to search (unless already typing); Esc in the search
  // box clears it. Esc also closes the side panel (built into the panel).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // Esc in the search box clears the search.
      if (e.key === 'Escape' && el instanceof HTMLInputElement && el.closest('.tf-audit-search .tf-tb-search') && el.value) {
        e.preventDefault();
        setSearchQuery('');
        setPage(1);
        return;
      }
      if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const input = document.querySelector<HTMLInputElement>('.tf-audit-search .tf-tb-search input');
      if (!input) return;
      e.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);
  // Events-per-day chart: hidden until asked for.
  const [showChart, setShowChart] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HIDDEN_COLS_KEY) || '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of a saved preference
      if (Array.isArray(saved)) setHiddenCols(saved.filter((k) => typeof k === 'string'));
    } catch { /* ignore a bad saved value */ }
  }, []);
  const toggleCol = (key: string) => {
    setHiddenCols((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try { localStorage.setItem(HIDDEN_COLS_KEY, JSON.stringify(next)); } catch { /* storage off */ }
      return next;
    });
  };
  // Shareable link: ?log=<id> opens that record's panel.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('log');
    if (!id) return;
    fetch(`${API_URL}/audits/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${getAccessToken()}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.id) setSelectedLog(d); })
      .catch(() => {});
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedLog) url.searchParams.set('log', selectedLog.id);
    else url.searchParams.delete('log');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [selectedLog]);
  // Keep the last log on screen while the side panel slides closed
  // (state adjusted during render, not in an effect).
  const [panelLog, setPanelLog] = useState<AuditLog | null>(null);
  if (selectedLog && selectedLog !== panelLog) setPanelLog(selectedLog);

  // Other events of the same attempt / session / record, for the panel's timeline.
  const relKey = selectedLog ? relatedKey(selectedLog) : null;
  const [related, setRelated] = useState<{ key: string; logs: AuditLog[]; error?: boolean } | null>(null);
  // Related Events page in the side panel (5 a page); null = the page holding the open event.
  const [relPage, setRelPage] = useState<{ id: string; page: number } | null>(null);
  useEffect(() => {
    if (!relKey) return;
    let cancelled = false;
    const params = new URLSearchParams({ page: '1', page_size: '25', search: relKey });
    fetch(`${API_URL}/audits?${params}`, { headers: { Authorization: `Bearer ${getAccessToken()}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => { if (!cancelled) setRelated({ key: relKey, logs: data.items || [] }); })
      .catch(() => { if (!cancelled) setRelated({ key: relKey, logs: [], error: true }); });
    return () => { cancelled = true; };
  }, [relKey]);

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

  const [exportModalOpen, setExportModalOpen] = useState(false);

  // Prevent duplicate fetches in development mode
  const hasFetched = useRef(false);
  const prevFilters = useRef({ page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, userFilter, searchQuery, ipFilter });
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
    { pageView, searchQuery, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, userFilter, page, pageSize },
    (s) => {
      if (s.pageView === 'cards' || s.pageView === 'list') setPageView('list');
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
      if (statusFilter) params.append('status', statusFilter);
      if (candidateFilter) params.append('candidate_email', candidateFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (ipFilter) params.append('ip_address', ipFilter);
      if (issueFilter) {
        params.append('issue', issueFilter);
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
  }, [page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, userFilter, searchQuery, ipFilter]);

  const fetchStats = useCallback(async () => {
    if (isCustomRange && !customRangeReady) return;
    const seq = ++statsFetchSeqRef.current;
    const isStale = () => seq !== statsFetchSeqRef.current;
    // The stats endpoint only takes "last N days"; a custom range maps to its start → today.
    const statsDays = isCustomRange && !customFrom
      ? '3650'
      : isCustomRange
      ? String(Math.max(1, Math.ceil((Date.now() - new Date(`${customFrom}T00:00:00`).getTime()) / 86_400_000)))
      : dateRange === 'today' ? '1' : dateRange;
    try {
      const token = getAccessToken();
      // Pass the active filters so each popup's counts are faceted by the
      // OTHER filters (e.g. users counted for the selected action only) and
      // match the record count you get after clicking an entry.
      const statsParams = new URLSearchParams({ days: statsDays });
      if (dateRange === 'today') {
        statsParams.append('start_date', rangeStart('today').toISOString());
        statsParams.append('end_date', new Date().toISOString());
      }
      if (actionFilter) statsParams.append('action', actionFilter);
      if (entityFilter) statsParams.append('entity_type', entityFilter);
      if (userFilter) statsParams.append('user_id', userFilter);
      if (errorOriginFilter) statsParams.append('error_origin', errorOriginFilter);
      if (errorCodeFilter) statsParams.append('error_code', errorCodeFilter);
      if (refundFilter) statsParams.append('refund_flag', refundFilter);
      if (statusFilter) statsParams.append('status', statusFilter);
      if (candidateFilter) statsParams.append('candidate_email', candidateFilter);
      if (searchQuery.trim()) statsParams.append('search', searchQuery.trim());
      if (ipFilter) statsParams.append('ip_address', ipFilter);
      if (issueFilter) statsParams.append('issue', issueFilter);
      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
      const faceted = !!(actionFilter || entityFilter || userFilter || errorOriginFilter || issueFilter || errorCodeFilter || refundFilter || statusFilter || candidateFilter);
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
        setStatsFailed(false);
        // A failed unfiltered read keeps the last totals rather than showing filtered ones.
        if (cardData) setCardStats(cardData);
      } else if (!isStale()) {
        setStatsFailed(true);
      }
    } catch (err) {
      console.error('Error fetching stats:', err);
      if (!isStale()) setStatsFailed(true);
    } finally {
      if (!isStale()) setStatsSettled(true);
    }
  }, [dateRange, customFrom, isCustomRange, customRangeReady, actionFilter, entityFilter, userFilter, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, searchQuery, ipFilter]);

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
      prev.issueFilter !== issueFilter ||
      prev.errorCodeFilter !== errorCodeFilter ||
      prev.refundFilter !== refundFilter ||
      prev.statusFilter !== statusFilter ||
      prev.candidateFilter !== candidateFilter ||
      prev.userFilter !== userFilter ||
      prev.searchQuery !== searchQuery ||
      prev.ipFilter !== ipFilter;

    if (filtersChanged && hasFetched.current) {
      prevFilters.current = { page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, userFilter, searchQuery, ipFilter };
      fetchAuditLogs();
      fetchStats();
    }
  }, [page, pageSize, actionFilter, entityFilter, dateRange, customFrom, customTo, errorOriginFilter, issueFilter, errorCodeFilter, refundFilter, statusFilter, candidateFilter, userFilter, searchQuery, ipFilter]);

  // Fetch AI generation audit data when an assessment-related log is selected
  useEffect(() => {
    // On close keep the last AI data: the panel is still sliding out and the
    // section must not vanish mid-fade.
    if (!selectedLog) return;
    setAiAuditData(null);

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
    if (!statsPopup) return;
    const handler = (e: MouseEvent) => {
      if (statsPopupRef.current && !statsPopupRef.current.contains(e.target as Node)) {
        setStatsPopup(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [statsPopup]);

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
      case 'ip_address':     return log.ip_address || ipDisplay(log).text;
      case 'device':         return parseUserAgent(log.user_agent)?.label || '';
      default:               return '';
    }
  };

  // Exports exactly what the list shows: its date range, filters and search
  // (latest EXPORT_LIMIT rows). Errors are thrown so the modal toasts them.
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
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
    if (statusFilter) params.append('status', statusFilter);
    if (candidateFilter) params.append('candidate_email', candidateFilter);
    if (searchQuery.trim()) params.append('search', searchQuery.trim());
    if (ipFilter) params.append('ip_address', ipFilter);
    if (issueFilter) params.append('issue', issueFilter);
    appendListDateRange(params);

    // Pages of EXPORT_PAGE_SIZE: the API caps page_size.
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

    const exported = logs.slice(0, EXPORT_LIMIT);
    if (exported.length === 0) throw new Error('No audit records match these filters.');
    const cols = EXPORT_COLUMNS.filter((c) => !picked || picked.includes(c.label));
    await exportRows(
      format,
      cols.map((c) => c.label),
      exported.map((log) => cols.map((c) => getColumnValue(log, c.key as ExportColumnKey))),
      `audit-trail-${new Date().toISOString().slice(0, 10)}`,
      { sheetName: 'Audit Trail' },
    );
    toast.success({ title: 'Export ready', description: `${exported.length.toLocaleString()} audit records downloaded.` });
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

    // Search runs on the server (list, counts and export all match).
    return true;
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
      value: stats?.top_active_users.find(u => u.user_id === userFilter)?.user_name || pivotNames[userFilter] || knownUserNamesRef.current[userFilter] || 'Selected user',
      clear: () => { setUserFilter(''); setPage(1); },
    },
    errorOriginFilter && { key: 'origin', name: 'Origin', value: ORIGIN_FILTER_LABELS[errorOriginFilter] ?? errorOriginFilter, clear: () => { setErrorOriginFilter(''); setPage(1); } },
    issueFilter && { key: 'issue', name: 'Issue', value: issueFilter === 'violations' ? 'Violations' : 'Candidate issues', clear: () => { setIssueFilter(''); setPage(1); } },
    errorCodeFilter && { key: 'error_code', name: 'Error code', value: errorCodeLabel(errorCodeFilter), clear: () => { setErrorCodeFilter(''); setPage(1); } },
    statusFilter && { key: 'status', name: 'Status', value: STATUS_FILTER_OPTIONS.find((o) => o.value === statusFilter)?.label ?? statusFilter, clear: () => { setStatusFilter(''); setPage(1); } },
    candidateFilter && { key: 'candidate', name: 'Candidate', value: candidateFilter, clear: () => { setCandidateFilter(''); setPage(1); } },
    ipFilter && { key: 'ip', name: 'IP', value: ipFilter, clear: () => { setIpFilter(''); setPage(1); } },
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
          className="tf-audit-trail-header"
          icon={<ScrollText className="h-5 w-5" />}
          title="Audit Trail"
          description="Track every system activity and change across your organization."
        />

        {pageView === 'list' && (
        <>

        {showChart && !stats && (
          <div className="mb-4 flex h-[104px] items-center justify-center gap-3 rounded-xl border border-gray-100 bg-white px-4 tf-meta dark:border-slate-700/60 dark:bg-slate-900">
            {statsFailed || statsSettled ? (
              <>
                <span>Couldn’t load the events-per-day chart.</span>
                <button type="button" onClick={() => fetchStats()} className="font-medium text-brand-blue hover:underline">Retry</button>
              </>
            ) : (
              <span>Loading chart…</span>
            )}
          </div>
        )}
        {showChart && stats && (
          <DailyChart
            data={stats.daily_counts ?? []}
            from={isCustomRange ? (customFrom || daysAgoLocal(30)) : dateRange === 'today' ? localDay(new Date()) : daysAgoLocal(Math.max(0, Number(dateRange) - 1))}
            to={isCustomRange ? (customTo || localDay(new Date())) : localDay(new Date())}
            activeDay={isCustomRange && customFrom && customFrom === customTo ? customFrom : null}
            onPick={(day) => {
              setDateRange('custom');
              setCustomFrom(day);
              setCustomTo(day);
              setPage(1);
            }}
          />
        )}

        <div className="tf-card-soft overflow-hidden">

          {/* Filters — search + More Filters (the dropdowns and dates sit in the
              popup, so the row stays short); active filters show as tags below. */}
          <div className="px-3 sm:px-4 md:px-5 py-3 sm:py-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/50 dark:bg-slate-800/50">
            <ListToolbar
              className="mb-0 tf-audit-search"
              searchValue={searchQuery}
              onSearchChange={(v) => { setSearchQuery(v); setPage(1); }}
              searchDebounceMs={400}
              searchPlaceholder="Search by user, email, candidate, action, record type, IP or error ( / )"
              singleLine={isSmUp}
              afterFiltersActions={
                <>
                  <Tooltip content={showChart ? 'Hide the events-per-day chart' : 'Show events per day. Click a bar to see only that day.'}>
                    <button
                      type="button"
                      aria-label="Events per day chart"
                      aria-pressed={showChart}
                      onClick={() => setShowChart((v) => !v)}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${showChart
                        ? 'border-brand-blue bg-brand-blue/10 text-brand-blue'
                        : 'border-brand-blue/10 bg-brand-blue/5 text-gray-700 hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-300'}`}
                    >
                      <BarChart3 className="h-4 w-4" />
                    </button>
                  </Tooltip>
                  <DropdownMenu>
                    <Tooltip content="Show or hide table columns. Saved in this browser.">
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Show or hide columns"
                          className="relative hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-brand-blue/10 bg-brand-blue/5 text-gray-700 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-300"
                        >
                          <Columns3 className="h-4 w-4" />
                          {hiddenCols.length > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-brand-blue" />}
                        </button>
                      </DropdownMenuTrigger>
                    </Tooltip>
                    <DropdownMenuContent align="end" className="min-w-[170px]">
                      <DropdownMenuLabel className="text-xs">Show columns</DropdownMenuLabel>
                      {OPTIONAL_COLUMNS.map((c) => (
                        <DropdownMenuCheckboxItem
                          key={c.key}
                          checked={!hiddenCols.includes(c.key)}
                          onCheckedChange={() => toggleCol(c.key)}
                          onSelect={(e) => e.preventDefault()}
                        >
                          {c.label}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Tooltip content={lastUpdated !== null ? `Reload the list and counts · updated ${formatAgo(now - lastUpdated)}` : 'Reload the list and counts'}>
                    <button
                      type="button"
                      aria-label="Refresh audit records"
                      onClick={() => { fetchAuditLogs(); fetchStats(); }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-brand-blue/10 bg-brand-blue/5 text-gray-700 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue dark:text-slate-300"
                    >
                      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </Tooltip>
                  <Tooltip content={`Download what the list shows (date range, filters and search) as CSV or Excel, up to ${EXPORT_LIMIT.toLocaleString()} rows.`}>
                    <button
                      type="button"
                      aria-label="Export audit records"
                      onClick={() => setExportModalOpen(true)}
                      disabled={total === 0}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-brand-blue/10 bg-brand-blue/5 text-gray-700 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue disabled:opacity-40 disabled:pointer-events-none dark:text-slate-300"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </Tooltip>
                </>
              }
              countBadge={
                <span className="whitespace-nowrap rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                  {total.toLocaleString()} records
                </span>
              }
              leadingActions={
                <FilterSelect
                  ariaLabel="Time range"
                  icon={Calendar}
                  className="w-auto sm:w-auto data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 rounded-lg sm:rounded-lg"
                  value={isCustomRange || AUDIT_RANGE_OPTIONS.some((o) => o.value === dateRange) ? dateRange : '__other'}
                  onCloseAutoFocus={(e) => {
                    if (!keepFiltersOpenRef.current) return;
                    keepFiltersOpenRef.current = false;
                    e.preventDefault();
                  }}
                  onChange={(v) => {
                    if (v === 'custom') {
                      // A custom range needs dates: open the Filters menu on it.
                      setFiltersDraft({
                        action: actionFilter, entity: entityFilter, user: userFilter, dateRange: 'custom',
                        customFrom: customFrom || daysAgoLocal(30), customTo: customTo || localDay(new Date()),
                        origin: errorOriginFilter, errorCode: errorCodeFilter, refund: refundFilter, status: statusFilter, candidate: candidateFilter,
                      });
                      keepFiltersOpenRef.current = true;
                      setShowFilters(true);
                      return;
                    }
                    setDateRange(v);
                    setPage(1);
                  }}
                  options={[
                    ...AUDIT_RANGE_OPTIONS,
                    // A saved older range (90 days / 1 year) still shows as itself.
                    ...(!isCustomRange && !AUDIT_RANGE_OPTIONS.some((o) => o.value === dateRange) ? [{ value: '__other', label: `Last ${dateRange} days` }] : []),
                    { value: 'custom', label: isCustomRange ? `${customFrom || '…'} → ${customTo || 'today'}` : 'Custom range…' },
                  ]}
                />
              }
              // More Filters opens a popup beside the button (a bottom sheet on
              // phones). Its controls edit a draft: Apply commits it, closing
              // without Apply drops it.
              onFiltersOpenChange={(open) => {
                if (open) {
                  setFiltersDraft({
                    action: actionFilter, entity: entityFilter, user: userFilter, dateRange, customFrom, customTo,
                    origin: errorOriginFilter, errorCode: errorCodeFilter, refund: refundFilter, status: statusFilter, candidate: candidateFilter,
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
                    options={[...AUDIT_RANGE_OPTIONS, { value: 'custom', label: 'Custom range' }]}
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
                  <FilterSelect
                    ariaLabel="Filter by status"
                    icon={CircleCheck}
                    value={filtersDraft.status}
                    onChange={(v) => setDraft({ status: v })}
                    options={STATUS_FILTER_OPTIONS}
                  />
                  <input
                    type="search"
                    aria-label="Filter by candidate email"
                    placeholder="Candidate email"
                    value={filtersDraft.candidate}
                    onChange={(e) => setDraft({ candidate: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm text-gray-900 dark:text-slate-100 placeholder:text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30 focus-visible:border-brand-blue"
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
                    disabled={!(filtersDraft.action || filtersDraft.entity || filtersDraft.user || filtersDraft.origin || filtersDraft.errorCode || filtersDraft.refund || filtersDraft.status || filtersDraft.candidate)}
                    onClick={() => setDraft({ action: '', entity: '', user: '', origin: '', errorCode: '', refund: '', status: '', candidate: '' })}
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
                      setStatusFilter(filtersDraft.status);
                      setCandidateFilter(filtersDraft.candidate.trim());
                      setPage(1);
                      setShowFilters(false);
                    }}
                  >
                    Apply
                  </Button>
                </div>
              }
            />
            {/* Issue quick filters: one click narrows the list to what needs a look. */}
            {(() => {
              const c = stats?.issue_counts || {};
              const chips: Array<{ key: string; label: string; count: number; dot: string; active: boolean; toggle: () => void }> = [
                // Default view: no issue / origin narrowing.
                { key: 'all', label: 'All events', count: c.all ?? total, dot: 'bg-slate-400', active: !errorOriginFilter && !issueFilter,
                  toggle: () => { setIssueFilter(''); setErrorOriginFilter(''); } },
                { key: 'system', label: 'System errors', count: c.system_errors ?? 0, dot: 'bg-red-500', active: errorOriginFilter === 'SYSTEM',
                  toggle: () => { setIssueFilter(''); setErrorOriginFilter(errorOriginFilter === 'SYSTEM' ? '' : 'SYSTEM'); } },
                { key: 'violations', label: 'Violations', count: c.violations ?? 0, dot: 'bg-purple-500', active: issueFilter === 'violations',
                  toggle: () => { setErrorOriginFilter(''); setIssueFilter(issueFilter === 'violations' ? '' : 'violations'); } },
                { key: 'tenant', label: 'Tenant errors', count: c.tenant_errors ?? 0, dot: 'bg-amber-500', active: errorOriginFilter === 'TENANT',
                  toggle: () => { setIssueFilter(''); setErrorOriginFilter(errorOriginFilter === 'TENANT' ? '' : 'TENANT'); } },
                { key: 'candidate', label: 'Candidate issues', count: c.candidate ?? 0, dot: 'bg-sky-500', active: issueFilter === 'candidate',
                  toggle: () => { setErrorOriginFilter(''); setIssueFilter(issueFilter === 'candidate' ? '' : 'candidate'); } },
              ];
              if (!stats) return null;
              return (
                <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Quick filters">
                  {chips.map((ch) => (
                    <Tooltip key={ch.key} content={ISSUE_PILL_HINTS[ch.key]}>
                    <button
                      type="button"
                      aria-pressed={ch.active}
                      disabled={ch.count === 0 && !ch.active}
                      onClick={() => { ch.toggle(); setPage(1); }}
                      className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 disabled:opacity-50 disabled:cursor-not-allowed ${
                        ch.active
                          ? 'border-brand-blue bg-brand-blue/10 text-brand-blue dark:text-sky-300'
                          : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span aria-hidden className={`h-2 w-2 rounded-full ${ch.dot}`} />
                      {ch.label}
                      <span className="tabular-nums font-semibold">{ch.count}</span>
                    </button>
                    </Tooltip>
                  ))}
                </div>
              );
            })()}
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

          {loading && auditLogs.length === 0 ? (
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
              title={filterChips.length > 0 ? 'No matching audit logs' : 'No audit logs found'}
              description={filterChips.length > 0 ? 'Nothing matches this search and these filters.' : 'No audit activity in this date range.'}
              action={filterChips.length > 0 ? { label: 'Clear filters', onClick: () => { setSearchQuery(''); clearAllFilters(); }, variant: 'secondary' } : undefined}
            />
          ) : (
            <KeepHeight settled={!loading} resetKey={`${pageSize}-${total}`} className={loading ? 'tf-table-refreshing' : undefined} aria-busy={loading || undefined}>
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
                        {eventFlag(log.action) && (
                          <span className={`inline-flex px-1.5 py-0.5 rounded text-2xs font-semibold ${eventFlag(log.action)!.className}`}>
                            {eventFlag(log.action)!.label}
                          </span>
                        )}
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
                    className={`tf-jdv-actions-inline${isSystemError(log) ? ` ${SYSTEM_ERROR_ROW}` : ''}`}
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
              <table className={`w-full ${OPTIONAL_COLUMNS.filter((c) => hiddenCols.includes(c.key)).map((c) => c.hideClass).join(' ')}`}>
                <thead className="sticky top-0 z-10">
                  <tr className="bg-white dark:bg-slate-900 backdrop-blur-sm shadow-[inset_0_-1px_0_0_rgb(229_231_235)] dark:shadow-[inset_0_-1px_0_0_rgb(51_65_85_/_0.6)]">
                    {/* User = name + role + user ID; Status = status + impact (error origin is
                        already in the status label, and stays in the details modal and export). */}
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">User</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Action</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Details</th>
                    <th className="px-4 py-4 text-left tf-th whitespace-nowrap">Status</th>
                    <th data-col="origin" className="px-4 py-4 text-left tf-th whitespace-nowrap">Error Origin</th>
                    <th data-col="code" className="px-4 py-4 text-left tf-th whitespace-nowrap">Error Code</th>
                    <th data-col="refund" className="px-4 py-4 text-left tf-th whitespace-nowrap">Refund Flag</th>
                    <th data-col="units" className="px-4 py-4 text-left tf-th whitespace-nowrap">Units</th>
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
                        className={`${isSystemError(log) ? SYSTEM_ERROR_ROW : 'hover:bg-gray-50 dark:hover:bg-slate-800'} transition-colors cursor-pointer`}
                      >
                        <td className="tf-td whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <NameAvatar name={log.user_name} fallback={log.user_email} userId={log.user_id} size="md" />
                            <div className="min-w-0">
                              {log.user_id && !isCandidateActor(log) && userFilter !== log.user_id ? (
                                <button
                                  type="button"
                                  className="tf-row-name block max-w-full truncate text-left hover:text-brand-blue hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40 rounded"
                                  title={`Show all events by ${log.user_name || log.user_email || 'this user'}`}
                                  onClick={() => pivotToUser(log.user_id!, log.user_name)}
                                >
                                  <Highlight text={log.user_name || 'Unknown'} q={searchQuery} />
                                </button>
                              ) : (
                                <p className="tf-row-name" title={log.user_email || undefined}>
                                  <Highlight text={log.user_name || 'Unknown'} q={searchQuery} />
                                </p>
                              )}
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
                            <Highlight text={log.action_label} q={searchQuery} />
                          </span>
                          {(() => {
                            const flag = eventFlag(log.action);
                            return flag ? <span className={`ml-1.5 inline-flex px-2 py-1 rounded-lg text-2xs font-semibold ${flag.className}`}>{flag.label}</span> : null;
                          })()}
                        </td>
                        <td className="tf-td">
                          <span className="tf-body max-w-[220px] truncate block" title={getDetailsSummary(log)}>
                            <Highlight text={getDetailsSummary(log)} q={searchQuery} />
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
                              // Status badge on top, impact badge under it (Medium / High only —
                              // Low is the normal case).
                              <div className="flex flex-col items-start gap-1">
                                <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${actionStatus.color}`}>
                                  {actionStatus.label}
                                </span>
                                {impactLevel.label !== 'Low' && (
                                  <span
                                    className={`inline-flex px-1.5 py-0.5 rounded-md text-2xs font-semibold leading-none ${impactLevel.label === 'High'
                                      ? 'bg-destructive-subtle text-destructive-strong border border-destructive-line'
                                      : 'bg-warning-subtle text-warning-strong border border-warning-line'}`}
                                    title={impactLevel.label === 'High' ? 'High impact: a failure or a blocked action. Worth a look.' : 'Medium impact: an interruption, a denied action or a deletion.'}
                                  >
                                    {impactLevel.label}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td data-col="origin" className="tf-td whitespace-nowrap">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${ERROR_ORIGIN_COLORS[log.error_origin] || ERROR_ORIGIN_COLORS.NONE}`}>
                            {ERROR_ORIGIN_LABELS[log.error_origin] || log.error_origin}
                          </span>
                        </td>
                        <td data-col="code" className="tf-td whitespace-nowrap">
                          {log.error_code ? (
                            <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${ERROR_CODE_COLORS[log.error_code] || 'bg-gray-50 text-gray-600'}`}>
                              {errorCodeLabel(log.error_code)}
                            </span>
                          ) : (
                            <span className="tf-body-muted">—</span>
                          )}
                        </td>
                        <td data-col="refund" className="tf-td whitespace-nowrap">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${REFUND_FLAG_COLORS[log.refund_flag]}`}>
                            {log.refund_flag}
                          </span>
                        </td>
                        <td data-col="units" className="tf-td whitespace-nowrap">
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
            </KeepHeight>
          )}

          {filteredLogs.length > 0 && (
            <ListPagination
              attached
              currentPage={page}
              itemsPerPage={pageSize}
              totalItems={total}
              onPageChange={setPage}
              onItemsPerPageChange={(n) => { setPageSize(n); setPage(1); }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="records"
            />
          )}
        </div>
        </>
        )}
      </div>
      </div>

      {panelLog && (() => {
        const log = panelLog;
        const status = getActionStatus(log.action, log.error_origin, log.details);
        const ip = ipDisplay(log);
        const device = parseUserAgent(log.user_agent);
        const failed = (!!log.error_origin && log.error_origin !== 'NONE') || /_(failed|error|blocked|denied|exhausted)$/.test(log.action);
        const modalImpact = getImpactText(log);
        const balanceBefore = log.balance_before ?? log.details?.balance_before;
        const balanceAfter = log.balance_after ?? log.details?.balance_after;
        const hasUnits = !!(log.units_consumed && log.units_consumed > 0);
        const hasBalance = balanceBefore != null;
        const hasRecord = !!log.record || (!!log.entity_id && log.display_details === undefined);
        const hasSession = !!(log.session_start_time || log.error_origin || log.module_type);
        const fallbackDetails = log.display_details === undefined && log.details
          ? Object.entries(log.details).filter(([k, v]) => {
              const HIDDEN_KEYS = ['units_consumed_actual', 'balance_before', 'balance_after', 'units_deducted', 'pii_compliant'];
              if (HIDDEN_KEYS.includes(k)) return false;
              if (v === null || v === undefined) return false;
              if (Array.isArray(v) && v.length === 0) return false;
              return true;
            })
          : [];
        const eventCount = (log.display_details?.length ?? 0) || fallbackDetails.length;
        const hasTechnical = (log.technical_details?.length ?? 0) > 0 || !!log.user_agent;
        const hasAi = isLoadingAiAudit || !!aiAuditData;
        const logKey = relatedKey(log);
        const relatedLoading = !!logKey && related?.key !== logKey;
        const relatedLogs = related?.key === logKey
          ? [...related.logs].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
          : [];
        const hasRelated = !!logKey && (relatedLoading || relatedLogs.some((r) => r.id !== log.id));
        const relTotalPages = Math.max(1, Math.ceil(relatedLogs.length / REL_PAGE_SIZE));
        const relCurPage = Math.min(relTotalPages, relPage?.id === log.id
          ? relPage.page
          : Math.floor(Math.max(0, relatedLogs.findIndex((r) => r.id === log.id)) / REL_PAGE_SIZE) + 1);
        const link = recordLink(log);
        const idx = auditLogs.findIndex((l) => l.id === log.id);
        const sectionIds = [
          'outcome',
          hasRecord && 'record',
          eventCount > 0 && 'event',
          hasSession && 'session',
          hasAi && 'ai',
          hasTechnical && 'technical',
          hasRelated && 'related',
        ].filter(Boolean) as string[];

        return (
          <AuditLogSidePanel
            open={!!selectedLog}
            onOpenChange={(o) => { if (!o) setSelectedLog(null); }}
            title={log.action_label}
            time={log.created_at}
            timeLabel={formatDate(log.created_at)}
            icon={ScrollText}
            tone={failed ? 'danger' : 'neutral'}
            sectionIds={sectionIds}
            defaultClosed={['related']}
            onPrev={idx > 0 ? () => setSelectedLog(auditLogs[idx - 1]) : undefined}
            onNext={idx >= 0 && idx < auditLogs.length - 1 ? () => setSelectedLog(auditLogs[idx + 1]) : undefined}
            position={idx >= 0 ? `${idx + 1} of ${auditLogs.length}` : undefined}
            action={<div className="flex flex-wrap items-center gap-2">
              {log.user_id && !isCandidateActor(log) && (
                <button
                  type="button"
                  onClick={() => { pivotToUser(log.user_id!, log.user_name); setSelectedLog(null); }}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:text-brand-blue focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                >
                  <Users className="h-3 w-3" aria-hidden />
                  <span title="Close this panel and list every event by this user">User&apos;s events</span>
                </button>
              )}
              {!ip.muted && ip.text && (
                <button
                  type="button"
                  onClick={() => {
                    setIpFilter(ip.text);
                    setPage(1);
                    setSelectedLog(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:text-brand-blue focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                >
                  <Globe className="h-3 w-3" aria-hidden />
                  <span title={`Close this panel and list every event from ${ip.text}`}>Same IP</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href)
                    .then(() => toast.success({ title: 'Link copied', description: 'Anyone with access can open this record.' }))
                    .catch(() => toast.error({ title: "Couldn't copy the link" }));
                }}
                className="inline-flex items-center gap-1 rounded-md border border-gray-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:text-brand-blue focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
              >
                <Link2 className="h-3 w-3" aria-hidden />
                <span title="Copy a link that opens this exact record, for a teammate with audit access">Copy link</span>
              </button>
              {link ? (
              <Link
                href={link.href}
                className="inline-flex items-center gap-1 rounded-md border border-brand-blue/30 px-2.5 py-1 text-xs font-medium text-brand-blue transition-colors hover:bg-brand-blue/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
              >
                {link.label}
                <ExternalLink className="h-3 w-3" aria-hidden />
              </Link>
              ) : null}
            </div>}
            chips={
              <>
                <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${status.color}`}>{status.label}</span>
                {log.module_type && (
                  <span className="inline-flex px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300">
                    {MODULE_TYPE_LABELS[log.module_type] || log.module_type}
                  </span>
                )}
                {log.entity_type && (
                  <span className="inline-flex px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300 capitalize">
                    {log.entity_type.replace(/_/g, ' ')}
                  </span>
                )}
              </>
            }
            actor={
              <div className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-white/80 dark:bg-slate-900/80 px-3 py-2.5">
                {!log.user_id && !isCandidateActor(log) ? (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 ring-1 ring-gray-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700" aria-hidden>
                    <Settings className="h-5 w-5" />
                  </span>
                ) : (
                  <NameAvatar name={log.user_name} fallback={log.user_email} userId={log.user_id} size="lg" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="tf-row-title truncate">{log.user_name || (log.user_id ? 'Unknown User' : 'System')}</p>
                  {!log.user_id && !isCandidateActor(log) && <p className="tf-meta truncate">Automatic action</p>}
                  {isCandidateActor(log) ? (
                    <p className="tf-meta truncate">Candidate{log.user_email ? ` · ${log.user_email}` : ''}</p>
                  ) : log.actor_role ? (
                    <p className="tf-meta truncate capitalize">
                      {formatRole(log.actor_role)}{log.user_display_id ? ` · ${log.user_display_id}` : ''}
                    </p>
                  ) : null}
                </div>
              </div>
            }
            facts={[
              { label: 'IP Address', icon: Globe, value: ip.text, muted: ip.muted, title: ip.hint, copy: ip.muted ? null : ip.text },
              {
                label: 'Device',
                icon: device?.mobile ? Smartphone : Monitor,
                value: device ? device.label : ip.muted ? ip.text : 'Not recorded',
                muted: !device,
                title: device ? (log.user_agent || undefined) : ip.muted ? ip.hint : 'Browser details were not recorded for this event.',
              },
              {
                label: 'Module',
                icon: Layers,
                value: log.module_type ? (MODULE_TYPE_LABELS[log.module_type] || log.module_type) : '—',
                muted: !log.module_type,
              },
              { label: 'Status', icon: CircleCheck, value: status.label },
            ]}
          >
            {/* Outcome: units impact, balance, status, time */}
            <PanelSection id="outcome" title="Outcome" icon={Activity} tone={failed ? 'danger' : 'default'}>
              <PanelGrid>
                {hasUnits && (
                  <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl p-3">
                    <p className="tf-micro-hint uppercase tracking-wider mb-1">Impact</p>
                    <span className={`text-lg font-bold ${modalImpact.negative ? 'text-destructive' : 'text-gray-900 dark:text-slate-50'}`}>{modalImpact.text}</span>
                  </div>
                )}
                {hasBalance && (
                  <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl p-3">
                    <p className="tf-micro-hint uppercase tracking-wider mb-1">Available</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="tf-body-muted">{balanceBefore}</span>
                      <span className="text-muted-foreground dark:text-slate-500">→</span>
                      <span className="tf-section-title">{balanceAfter ?? 0}</span>
                    </div>
                  </div>
                )}
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl p-3">
                  <p className="tf-micro-hint uppercase tracking-wider mb-1">Status</p>
                  <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${status.color}`}>{status.label}</span>
                </div>
                <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl p-3">
                  <p className="tf-micro-hint uppercase tracking-wider mb-1">When</p>
                  <p className="tf-row-name">{formatDate(log.created_at)}</p>
                </div>
              </PanelGrid>
            </PanelSection>

            {/* Record acted on: name + the ID users see elsewhere (e.g. "Python Developer (JD-378)").
                Older backends without `record` fall back to the raw entity ID. */}
            {hasRecord && (
              <PanelSection id="record" title="Record" icon={FileText}>
                <PanelRows>
                  {log.record ? (
                    <PanelRow label={log.record.label}>{log.record.value}</PanelRow>
                  ) : (
                    <PanelRow label="Entity ID" mono copy={log.entity_id}>{log.entity_id}</PanelRow>
                  )}
                </PanelRows>
              </PanelSection>
            )}

            {eventCount > 0 && (
              <PanelSection id="event" title="Event Details" icon={ScrollText} meta={`${eventCount} field${eventCount === 1 ? '' : 's'}`}>
                <PanelRows>
                  {log.display_details && log.display_details.length > 0
                    ? log.display_details.map((row, i) => (
                        <PanelRow key={`${row.label}-${i}`} label={row.label}>{row.value}</PanelRow>
                      ))
                    : fallbackDetails.map(([key, value]) => (
                        <PanelRow key={key} label={(DETAIL_KEY_LABELS as Record<string, string>)[key] || key.replace(/_/g, ' ')}>
                          {typeof value === 'boolean'
                            ? value ? 'Yes' : 'No'
                            : Array.isArray(value)
                            ? value.join(', ')
                            : typeof value === 'object'
                            ? Object.entries(value as Record<string, unknown>)
                                .filter(([, v]) => v !== null && v !== undefined)
                                .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}`)
                                .join(' · ')
                            : formatDetailValue(key, value)}
                        </PanelRow>
                      ))}
                </PanelRows>
              </PanelSection>
            )}

            {hasSession && (
              <PanelSection id="session" title="Session Details" icon={Clock} tone={log.error_origin && log.error_origin !== 'NONE' ? 'danger' : 'default'}>
                <PanelRows>
                  {log.module_type && (
                    <PanelRow label="Module">{MODULE_TYPE_LABELS[log.module_type] || log.module_type}</PanelRow>
                  )}
                  {log.session_start_time && <PanelRow label="Session Start">{formatDate(log.session_start_time)}</PanelRow>}
                  {log.interruption_time && (
                    <PanelRow label="Interruption"><span className="text-destructive">{formatDate(log.interruption_time)}</span></PanelRow>
                  )}
                  {log.session_end_time && <PanelRow label="Session End">{formatDate(log.session_end_time)}</PanelRow>}
                  {log.total_session_duration != null && (
                    <PanelRow label="Duration">{formatSessionDuration(log.total_session_duration)}</PanelRow>
                  )}
                  <PanelRow label="Error Origin">
                    <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${ERROR_ORIGIN_COLORS[log.error_origin]}`}>
                      {ERROR_ORIGIN_LABELS[log.error_origin]}
                    </span>
                  </PanelRow>
                  {log.error_code && (
                    <PanelRow label="Error Code">
                      <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${ERROR_CODE_COLORS[log.error_code] || 'bg-gray-50 text-gray-600'}`}>
                        {errorCodeLabel(log.error_code)}
                      </span>
                    </PanelRow>
                  )}
                  <PanelRow label="Refund Flag">
                    <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold ${REFUND_FLAG_COLORS[log.refund_flag]}`}>
                      {log.refund_flag}
                    </span>
                  </PanelRow>
                  {log.error_origin !== 'NONE' && (log.units_consumed ?? 0) > 0 && (
                    <PanelRow label="Billing Impact">{getBillingImpact(log.error_origin).description}</PanelRow>
                  )}
                </PanelRows>
              </PanelSection>
            )}

            {hasAi && (
              <PanelSection id="ai" title="AI Generation Audit" icon={Cpu}>
                {isLoadingAiAudit ? (
                  <div className="space-y-2" aria-busy="true" aria-label="Loading AI generation data">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                        <Skeleton className="h-3 w-20 sm:w-[140px] shrink-0" />
                        <Skeleton className={`h-3.5 ${i % 2 ? 'w-24' : 'w-48 max-w-full'}`} />
                      </div>
                    ))}
                  </div>
                ) : aiAuditData && (
                  <PanelRows>
                    <PanelRow label="AI Model Version">{aiAuditData.ai_model_version || 'N/A'}</PanelRow>
                    <PanelRow label="Generated At">{formatIST(aiAuditData.questions_generated_at)}</PanelRow>
                    {aiAuditData.generation_params ? (
                      <>
                        <PanelRow label="JD Title">{aiAuditData.generation_params.jd_title || 'N/A'}</PanelRow>
                        <PanelRow label="Experience">
                          <span className="capitalize">{aiAuditData.generation_params.experience_level?.replace(/_/g, ' ') || 'N/A'}</span>
                        </PanelRow>
                        <PanelRow label="Duration">
                          {aiAuditData.generation_params.duration_minutes ? `${aiAuditData.generation_params.duration_minutes} min` : 'N/A'}
                        </PanelRow>
                        <PanelRow label="Questions">{aiAuditData.generation_params.total_questions_generated ?? 'N/A'}</PanelRow>
                        {aiAuditData.generation_params.rounds_config && aiAuditData.generation_params.rounds_config.length > 0 && (
                          <PanelRow label="Rounds">
                            <span className="flex flex-wrap gap-1.5">
                              {aiAuditData.generation_params.rounds_config.map((round: any, idx: number) => (
                                <span key={idx} className="px-2 py-0.5 bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 rounded text-xs font-medium capitalize">
                                  {round.type} ({round.weightage}%)
                                </span>
                              ))}
                            </span>
                          </PanelRow>
                        )}
                      </>
                    ) : (
                      <PanelRow label="Input Parameters">No input parameters recorded</PanelRow>
                    )}
                  </PanelRows>
                )}
              </PanelSection>
            )}

            {/* Raw IDs and the browser string, for support */}
            {hasTechnical && (
              <PanelSection id="technical" title="Technical Details" icon={Cpu}>
                <PanelRows>
                  {(log.technical_details || []).map((row, i) => (
                    <PanelRow key={`${row.label}-${i}`} label={row.label} mono copy={String(row.value ?? '')}>{row.value}</PanelRow>
                  ))}
                  {log.user_agent && <PanelRow label="User Agent" mono copy={log.user_agent}>{log.user_agent}</PanelRow>}
                </PanelRows>
              </PanelSection>
            )}
            {/* Same attempt / session / record: the story around this event */}
            {hasRelated && (
              <PanelSection
                id="related"
                title="Related Events"
                icon={GitCommitVertical}
                meta={relatedLoading ? 'Loading…' : `${relatedLogs.length} event${relatedLogs.length === 1 ? '' : 's'}`}
              >
                {relatedLoading ? (
                  <div className="space-y-3" aria-busy="true" aria-label="Loading related events">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex items-center gap-3">
                        <Skeleton className="h-2.5 w-2.5 rounded-full" />
                        <Skeleton className={`h-3.5 ${i % 2 ? 'w-32' : 'w-48'}`} />
                      </div>
                    ))}
                  </div>
                ) : related?.error ? (
                  <p className="tf-body-muted">Could not load related events.</p>
                ) : (
                  <ol className="relative ml-1 border-l border-gray-200 dark:border-slate-700">
                    {relatedLogs.slice((relCurPage - 1) * REL_PAGE_SIZE, relCurPage * REL_PAGE_SIZE).map((r) => {
                      const current = r.id === log.id;
                      const rs = getActionStatus(r.action, r.error_origin, r.details);
                      const rFailed = (!!r.error_origin && r.error_origin !== 'NONE') || /_(failed|error|blocked|denied|exhausted)$/.test(r.action);
                      return (
                        <li key={r.id} className="relative pl-4 pb-3 last:pb-0">
                          <span
                            aria-hidden
                            className={`absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${current ? 'bg-brand-blue' : rFailed ? 'bg-red-500' : 'bg-gray-300 dark:bg-slate-600'}`}
                          />
                          <button
                            type="button"
                            disabled={current}
                            onClick={() => setSelectedLog(r)}
                            aria-current={current ? 'true' : undefined}
                            className={`w-full rounded-lg px-2 py-1.5 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40 ${current ? 'bg-brand-blue/5 cursor-default' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'}`}
                          >
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className={`tf-row-title ${current ? 'text-brand-blue' : ''}`}>{r.action_label}</span>
                              {current && <span className="tf-meta">· this event</span>}
                              {rFailed && <span className={`inline-flex px-1.5 py-0.5 rounded text-2xs font-semibold ${rs.color}`}>{rs.label}</span>}
                            </span>
                            <span className="tf-meta block">
                              {formatDate(r.created_at)}{r.user_name ? ` · ${r.user_name}` : ''}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {!relatedLoading && !related?.error && relTotalPages > 1 && (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-slate-700/60">
                    <span className="tf-meta tabular-nums">
                      {(relCurPage - 1) * REL_PAGE_SIZE + 1}–{Math.min(relCurPage * REL_PAGE_SIZE, relatedLogs.length)} of {relatedLogs.length}
                    </span>
                    <MiniPagination page={relCurPage} totalPages={relTotalPages} onPageChange={(p) => setRelPage({ id: log.id, page: p })} />
                  </div>
                )}
              </PanelSection>
            )}
          </AuditLogSidePanel>
        );
      })()}

      <ExportFormatModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Audit Log"
        recordCount={Math.min(total, EXPORT_LIMIT)}
        columns={EXPORT_COLUMNS.map((c) => c.label)}
        columnPrefsKey="auditTrailExportColumns"
        defaultFormat="xlsx"
        formats={['csv', 'xlsx']}
        onExport={handleExport}
      />
    </main>
  );
}
