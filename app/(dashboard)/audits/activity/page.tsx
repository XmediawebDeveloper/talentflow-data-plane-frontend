'use client';

import {
  Activity,
  RefreshCw,
  Clock,
  User,
  FileText,
  Users,
  Settings,
  Briefcase,
  FolderOpen,
  CreditCard,
  LogIn,
  LogOut,
  Plus,
  Edit,
  Trash2,
  Upload,
  Eye,
  Send,
  Timer,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Globe,
  Search,
  ArrowUp,
  Info,
  X,
  Download,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useCallback, useRef } from 'react';
import { handleUnauthorized, getAccessToken } from '@/lib/services/api';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import {
  ERROR_ORIGIN_LABELS,
  ERROR_ORIGIN_COLORS,
  MODULE_TYPE_LABELS,
  formatSessionDuration,
  type ErrorOrigin,
} from '@/lib/types/auditSession';
import { formatISTDate, formatISTTime } from '@/lib/utils/dateUtils';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import AuditTrailPage from '@/app/(dashboard)/audits/trail/page';
import { AuditLogSidePanel, PanelSection, PanelRows, PanelRow } from '@/components/audit/AuditLogSidePanel';
import { parseUserAgent } from '@/lib/utils/userAgent';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip } from '@/components/ui/tooltip';
import { EmptyState } from '@/components/ui/empty-state';
import ListPagination from '@/components/ListPagination';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { ISSUE_PILL_HINTS } from '@/components/audit/issueHints';
import { exportRows } from '@/lib/utils/exportUtils';
import { readActivityLogFilters } from '@/lib/utils/activityLogLinks';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP } from '@/lib/help/recruitmentGuides';

// The Live tab loads the latest FETCH_LIMIT events of the last 24 hours from
// /audits (page 1) once, and pages them on the client.
const FETCH_LIMIT = 100;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

interface AuditLog {
  id: string;
  user_name: string;
  user_email: string | null;
  action: string;
  action_label: string;
  entity_type: string | null;
  entity_id: string | null;
  details: Record<string, any>;
  ip_address: string | null;
  session_start_time: string | null;
  interruption_time: string | null;
  session_end_time: string | null;
  total_session_duration: number | null;
  error_origin: 'TENANT' | 'SYSTEM' | 'NONE' | null;
  error_code: string | null;
  refund_flag: 'YES' | 'NO' | null;
  module_type: string | null;
  actor_role: string | null;
  created_at: string;
  user_id?: string | null;
  user_agent?: string | null;
  // Plain-words detail rows built by the backend (same as Full History's panel).
  display_details?: { label: string; value: string }[];
}

interface GroupedLogs {
  [date: string]: AuditLog[];
}

const actionIcons: Record<string, LucideIcon> = {
  login: LogIn,
  logout: LogOut,
  create: Plus,
  update: Edit,
  delete: Trash2,
  upload: Upload,
  view: Eye,
  invite: Send,
  default: Activity,
};

const entityIcons: Record<string, LucideIcon> = {
  user: Users,
  job_description: Briefcase,
  resume: FileText,
  folder: FolderOpen,
  assessment: Activity,
  settings: Settings,
  subscription: CreditCard,
};

// Soft-tinted icon tile per action — semantic colour, refined (not loud solid fills).
const actionTone: Record<string, { tile: string; icon: string }> = {
  login: { tile: 'bg-brand-blue/10 ring-brand-blue/15', icon: 'text-brand-blue' },
  logout: { tile: 'bg-gray-100 dark:bg-slate-800 ring-gray-200 dark:ring-slate-700', icon: 'text-gray-500 dark:text-slate-400' },
  create: { tile: 'bg-success/10 ring-success/20', icon: 'text-success' },
  update: { tile: 'bg-brand-blue/10 ring-brand-blue/15', icon: 'text-brand-blue' },
  delete: { tile: 'bg-destructive/10 ring-destructive/20', icon: 'text-destructive' },
  publish: { tile: 'bg-brand-blue/10 ring-brand-blue/15', icon: 'text-brand-blue' },
  default: { tile: 'bg-brand-blue/10 ring-brand-blue/15', icon: 'text-brand-blue' },
};

type ActivityTab = 'activity' | 'audit';

// The feed covers the last 24 hours; older events are in the Audit Log tab.
const WINDOW_MS = 24 * 60 * 60 * 1000;
const LIVE_REFRESH_MS = 30_000;

// Same quick filters as the Audit Log tab (server-side).
type ActionFilter = 'all' | 'system' | 'violations' | 'tenant' | 'candidate';

const ACTION_FILTERS: { id: ActionFilter; label: string; dot: string; countKey: string }[] = [
  { id: 'all', label: 'All events', dot: 'bg-slate-400', countKey: 'all' },
  { id: 'system', label: 'System errors', dot: 'bg-red-500', countKey: 'system_errors' },
  { id: 'violations', label: 'Violations', dot: 'bg-purple-500', countKey: 'violations' },
  { id: 'tenant', label: "Your team's errors", dot: 'bg-amber-500', countKey: 'tenant_errors' },
  { id: 'candidate', label: 'Candidate issues', dot: 'bg-sky-500', countKey: 'candidate' },
];

const eventFlag = (action: string): string => {
  const a = action.toLowerCase();
  return a.includes('terminated') ? 'Terminated' : a.includes('violation') ? 'Violation' : '';
};

// Pages that open one record by id — only the routes the app already links to this way.
const entityHref = (type: string | null, id: string | null): string | null => {
  if (!type || !id) return null;
  const safe = encodeURIComponent(id);
  if (type === 'job_description') return `/recruitment/job-details?id=${safe}`;
  if (type === 'resume') return `/recruitment/resume-view/${safe}`;
  if (type === 'assessment') return `/recruitment/assessments/${safe}`;
  return null;
};

const detailLabel = (key: string) => key.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
// Plain words, never raw JSON: lists joined, yes/no for flags, objects as "key: value" pairs.
const detailValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map(detailValue).join(', ') : '—';
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${detailLabel(k)}: ${detailValue(v)}`)
      .join(' · ') || '—';
  }
  return String(value);
};

/** Activity export columns (CSV / Excel); the viewer can untick any. */
const ACTIVITY_EXPORT_COLUMNS = ['Date', 'Time', 'User', 'Email', 'Role', 'Action', 'Entity type', 'Entity ID', 'IP address', 'Details'];
const exportCell = (value: unknown) => (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : value);

export default function ActivityLogsPage() {
  const [activeTab, setActiveTab] = useState<ActivityTab>('audit');
  // Opened from a filtered link (?user=…, ?search=…): stay on Full History, which
  // applies those filters (it reads them first and clears them from the URL).
  const [fromFilterLink] = useState(() => typeof window !== 'undefined' && readActivityLogFilters(window.location.search) !== null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState('');
  // Search runs on the server over the whole 24 h window (not just the rows
  // loaded), once typing pauses.
  const [searchTerm, setSearchTerm] = useState('');
  // Keyboard: "/" jumps to search (unless already typing); Esc in the search
  // box clears it. Esc also closes the side panel (built into the panel).
  useEffect(() => {
    if (activeTab !== 'activity') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const input = document.querySelector<HTMLInputElement>('input[aria-label="Search activity"]');
      if (!input) return;
      e.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab]);
  useEffect(() => {
    const id = setTimeout(() => setSearchTerm(search.trim()), 400);
    return () => clearTimeout(id);
  }, [search]);
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [panelId, setPanelId] = useState<string | null>(null);
  // Last opened log, kept so the side panel keeps its text while it slides out
  // (state adjusted during render, not in an effect).
  const panelLog = panelId ? logs.find((x) => x.id === panelId) : undefined;
  const [heldLog, setHeldLog] = useState<AuditLog | undefined>(undefined);
  if (panelLog && panelLog !== heldLog) setHeldLog(panelLog);
  const [live, setLive] = useState(true);
  const [windowTotal, setWindowTotal] = useState(0);
  const [issueCounts, setIssueCounts] = useState<Record<string, number>>({});
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  // "How Activity Logs work" panel: closed by default, opened from its header.

  // Persist the tab, search, action filter, page/page size and the scroll position so returning to this
  // page (browser back / remount) lands the user where they left off. The
  // active tab swaps between the embedded Audit Trail and the Activity timeline,
  // which changes the page height drastically — re-detect the scroller on it.
  // Full History never loads the Live feed, so it is ready straight away there.
  const rootRef = useScrollRestoration<HTMLElement>('audits-activity', activeTab === 'audit' || !loading, [activeTab]);
  useListStatePersistence(
    'audits-activity',
    { activeTab, page, pageSize, search, actionFilter },
    (s) => {
      if (!fromFilterLink && (s.activeTab === 'activity' || s.activeTab === 'audit')) setActiveTab(s.activeTab);
      if (typeof s.page === 'number') setPage(s.page);
      if (typeof s.pageSize === 'number') setPageSize(s.pageSize);
      if (typeof s.search === 'string') setSearch(s.search);
      if (ACTION_FILTERS.some((a) => a.id === s.actionFilter)) setActionFilter(s.actionFilter as ActionFilter);
    },
  );

  /* Bumped by every fetchRecentActivity run, so only the latest request
     applies (e.g. a Refresh clicked while the mount fetch is in flight). */
  const fetchSeqRef = useRef(0);

  // Live polls while the user is scrolled down hold new rows here instead of
  // shifting the list under them; the "N new events" chip applies them.
  const [pending, setPending] = useState<{ items: AuditLog[]; total: number; fresh: number } | null>(null);
  const logsRef = useRef<AuditLog[]>([]);
  useEffect(() => { logsRef.current = logs; }, [logs]);
  const isScrolledDown = () => (rootRef.current?.scrollTop ?? 0) > 160 || window.scrollY > 160;
  const scrollListTop = () => {
    rootRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fetchRecentActivity = useCallback(async (background = false) => {
    const seq = ++fetchSeqRef.current;
    const isStale = () => seq !== fetchSeqRef.current;
    if (!background) setLoading(true);
    setError(null);

    try {
      const token = getAccessToken();

      if (!token) {
        throw new Error('Session expired. Please log in again.');
      }

      const now = new Date();
      const params = new URLSearchParams({
        page: '1',
        page_size: String(FETCH_LIMIT),
        start_date: new Date(now.getTime() - WINDOW_MS).toISOString(),
        end_date: now.toISOString(),
      });
      const statsParams = new URLSearchParams({ days: '1', start_date: params.get('start_date')!, end_date: params.get('end_date')! });
      if (actionFilter === 'system') params.append('error_origin', 'SYSTEM');
      if (actionFilter === 'tenant') params.append('error_origin', 'TENANT');
      if (actionFilter === 'violations' || actionFilter === 'candidate') params.append('issue', actionFilter);
      if (searchTerm) { params.append('search', searchTerm); statsParams.append('search', searchTerm); }
      // Auto-refresh polls are not logged as someone viewing the audit log.
      if (background) params.append('background', '1');
      const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };
      const [response, statsResponse] = await Promise.all([
        fetch(`${API_URL}/audits?${params}`, { headers }),
        fetch(`${API_URL}/audits/stats?${statsParams}`, { headers }).catch(() => null),
      ]);
      if (statsResponse?.ok) {
        const st = await statsResponse.json().catch(() => null);
        if (!isStale() && st?.issue_counts) setIssueCounts(st.issue_counts);
      }
      if (isStale()) return;

      if (!response.ok) {
        // Handle 401 - logout and redirect to login
        if (response.status === 401) {
          handleUnauthorized();
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Failed to fetch activity logs (${response.status})`);
      }

      const data = await response.json();
      if (isStale()) return;
      const items: AuditLog[] = data?.items || [];
      setLastFetchedAt(new Date().toISOString());
      if (background && isScrolledDown()) {
        const known = new Set(logsRef.current.map((l) => l.id));
        const fresh = items.filter((l) => !known.has(l.id)).length;
        if (fresh > 0) {
          setPending({ items, total: data?.total || 0, fresh });
          return;
        }
      }
      setPending(null);
      setLogs(items);
      setWindowTotal(data?.total || 0);
    } catch (err: any) {
      if (isStale()) return;
      console.error('Error fetching activity:', err);
      setError(err.message || 'Failed to load activity');
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [actionFilter, searchTerm]); // eslint-disable-line react-hooks/exhaustive-deps -- isScrolledDown reads refs only

  // Load the Live feed only while its tab is open (it used to load on every
  // visit, even with Full History showing).
  useEffect(() => {
    if (activeTab !== 'activity') return;
    fetchRecentActivity();
  }, [activeTab, fetchRecentActivity]);

  // Live: refresh every 30 s while this tab is shown and the browser tab is visible.
  useEffect(() => {
    if (!live || activeTab !== 'activity') return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') fetchRecentActivity(true);
    }, LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [live, activeTab, fetchRecentActivity]);

  // Client-side search + action filter over the fetched logs
  const query = search.trim().toLowerCase();
  const isFiltering = query !== '' || actionFilter !== 'all';
  const filteredLogs = logs;
  const clearFilters = () => {
    setSearch('');
    setActionFilter('all');
    setPage(1);
  };

  // The filtered list (every page), as a CSV file.
  // The filtered list (every page), as CSV or Excel with the picked columns.
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    // The whole 24 h window with the current pill + search (not just the rows loaded).
    const token = getAccessToken();
    if (!token) { handleUnauthorized(); return; }
    const now = new Date();
    const params = new URLSearchParams({
      start_date: new Date(now.getTime() - WINDOW_MS).toISOString(),
      end_date: now.toISOString(),
      page_size: '100',
    });
    if (actionFilter === 'system') params.append('error_origin', 'SYSTEM');
    if (actionFilter === 'tenant') params.append('error_origin', 'TENANT');
    if (actionFilter === 'violations' || actionFilter === 'candidate') params.append('issue', actionFilter);
    if (searchTerm) params.append('search', searchTerm);
    const rowsIn: AuditLog[] = [];
    for (let p = 1; rowsIn.length < 2000; p++) {
      params.set('page', String(p));
      const res = await fetch(`${API_URL}/audits?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) { handleUnauthorized(); return; }
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = await res.json();
      const items: AuditLog[] = data?.items || [];
      rowsIn.push(...items);
      if (items.length < 100 || p >= (data?.total_pages || 1)) break;
    }
    if (rowsIn.length === 0) throw new Error('No activity to export.');
    const all = rowsIn.map(log => [
      formatISTDate(log.created_at), formatISTTime(log.created_at), log.user_name, log.user_email, log.actor_role,
      log.action_label, log.entity_type, log.entity_id, log.ip_address, log.details,
    ].map(exportCell));
    const keep = ACTIVITY_EXPORT_COLUMNS.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter(i => i >= 0);
    await exportRows(format, keep.map(i => ACTIVITY_EXPORT_COLUMNS[i]), all.map(r => keep.map(i => r[i])), `activity-log-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Activity Log' });
  };

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedLogs = filteredLogs.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const groupedLogs: GroupedLogs = pagedLogs.reduce((groups: GroupedLogs, log) => {
    const date = formatISTDate(log.created_at);
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(log);
    return groups;
  }, {});

  const getActionIcon = (action: string): LucideIcon => {
    if (action.includes('login')) return actionIcons.login;
    if (action.includes('logout')) return actionIcons.logout;
    if (action.includes('create') || action.includes('upload')) return actionIcons.create;
    if (action.includes('update') || action.includes('change')) return actionIcons.update;
    if (action.includes('delete') || action.includes('remove')) return actionIcons.delete;
    if (action.includes('upload')) return actionIcons.upload;
    if (action.includes('view')) return actionIcons.view;
    if (action.includes('invite')) return actionIcons.invite;
    return actionIcons.default;
  };

  const getActionTone = (action: string): { tile: string; icon: string } => {
    if (action.includes('login')) return actionTone.login;
    if (action.includes('logout')) return actionTone.logout;
    if (action.includes('create') || action.includes('upload')) return actionTone.create;
    if (action.includes('update') || action.includes('change')) return actionTone.update;
    if (action.includes('delete') || action.includes('remove')) return actionTone.delete;
    if (action.includes('publish')) return actionTone.publish;
    return actionTone.default;
  };

  const getRelativeTime = (dateStr: string): string => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
    if (diffDays < 7) return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
    return '';
  };

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: activeTab === 'audit' ? 'Audit Logs' : 'Activity Logs' }]} />
        <PageHelp id="auditLogs" title={PAGE_HELP.auditLogs.title} tips={PAGE_HELP.auditLogs.tips} className="mb-4" />
        <div className="mb-5 flex flex-col gap-4 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 p-4 shadow-sm shadow-brand-blue/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
              <Activity className="h-5 w-5 text-brand-blue" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="tf-page-title">{activeTab === 'audit' ? 'Audit Logs' : 'Activity Logs'}</h1>
                <Tooltip
                  position="bottom"
                  content={
                    <div className="max-w-[320px] space-y-2.5 text-left text-xs leading-relaxed">
                      <div>
                        <p className="font-semibold">Audit Log: the permanent record</p>
                        <p className="opacity-90">Every action in your organization, kept for good. Rows can&apos;t be edited or deleted.</p>
                        <p className="mt-1 opacity-90"><span className="font-medium">Use it to</span> investigate an issue, search any date range, check compliance, or export records.</p>
                      </div>
                      <div>
                        <p className="font-semibold">Activity Log: what&apos;s happening now</p>
                        <p className="opacity-90">The same events, as a live feed of the last 24 hours that refreshes every 30 seconds.</p>
                        <p className="mt-1 opacity-90"><span className="font-medium">Use it to</span> keep an eye on today: new errors, violations and who is doing what.</p>
                      </div>
                      <div>
                        <p className="font-semibold">What gets recorded</p>
                        <p className="opacity-90">Sign-ins and failed sign-ins · users, roles and permissions · jobs and candidates · assessments and AI interviews (start, submit, violations, errors) · plans, units and billing · settings · exports.</p>
                      </div>
                    </div>
                  }
                >
                  <button
                    type="button"
                    aria-label="About Audit Log and Activity Log"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-brand-blue/10 hover:text-brand-blue focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40 dark:text-slate-500"
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </Tooltip>
              </div>
              <p className="mt-0.5 tf-body-secondary">{activeTab === 'audit' ? 'A detailed record of audited actions across your organization.' : 'A live feed of the last 24 hours across your organization.'}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {activeTab === 'activity' && (
            <>
              {lastFetchedAt && (
                <span className="tf-meta" aria-live="polite">Updated {formatISTTime(lastFetchedAt)}</span>
              )}
              <Tooltip content={live ? 'Live: the feed refreshes every 30 seconds. Click to pause.' : 'Paused: the feed is not refreshing. Click to resume.'}>
              <Button
                variant="secondary"
                onClick={() => setLive((v) => !v)}
                aria-pressed={live}
                aria-label={live ? 'Pause live updates' : 'Resume live updates'}
                className="sm:px-4"
              >
                <span aria-hidden className={`h-2 w-2 rounded-full ${live ? 'bg-green-500 motion-safe:animate-pulse' : 'bg-gray-300 dark:bg-slate-600'}`} />
                <span>{live ? 'Live' : 'Paused'}</span>
              </Button>
              </Tooltip>
              <Tooltip content="Download the last 24 hours (with the selected filter and search) as CSV or Excel.">
              <Button
                variant="secondary"
                onClick={() => setShowExport(true)}
                disabled={filteredLogs.length === 0}
                aria-label="Export activity"
                icon={<Download className="w-4 h-4" />}
                className="sm:px-4"
              >
                <span className="hidden sm:inline">Export</span>
              </Button>
              </Tooltip>
              <Tooltip content="Load the latest events now.">
                <Button
                  variant="primary"
                  onClick={() => fetchRecentActivity()}
                  aria-label="Refresh activity"
                  icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                  className="sm:px-4"
                >
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </Tooltip>
            </>
          )}
          <div role="tablist" aria-label="Activity tabs" className="relative inline-flex w-full sm:w-[22rem] shrink-0 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-100 dark:bg-slate-800/50 p-1">
            <span
              aria-hidden
              className={`max-md:hidden absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white dark:bg-slate-900 shadow-sm ring-1 ring-black/[0.03] dark:ring-white/[0.04] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                activeTab === 'activity' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            {([
              // Short labels on phones so both fit side by side at 320px.
              { id: 'audit', label: 'Audit Log' },
              { id: 'activity', label: 'Activity Log' },
            ] as { id: ActivityTab; label: string; short: string }[]).map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-300 ${
                    isActive ? 'text-brand-blue' : 'text-gray-600 dark:text-slate-400 hover:text-brand-blue'
                  }`}
                >
                  <span className="sm:hidden" aria-hidden>{tab.short}</span>
                  <span className="max-sm:sr-only">{tab.label}</span>
                </button>
              );
            })}
          </div>
          </div>
        </div>



        {/* Full History tab — embeds the Audit Trail page; strips its breadcrumb,
            hero banner, outer chrome, and shadow wrapper so the content lines
            up seamlessly. */}
        {activeTab === 'audit' && (
          <>
          <section
            className="mb-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out
              [&_[data-slot=breadcrumb]]:hidden
              [&>main]:flex-none
              [&>main]:overflow-visible
              [&>main]:bg-transparent
              [&>main>div:not(.fixed)]:max-w-none
              [&>main>div:not(.fixed)]:!px-0
              [&>main>div:not(.fixed)]:!mx-0
              [&>main>div:not(.fixed)>div]:!bg-transparent
              [&>main>div:not(.fixed)>div]:!rounded-none
              [&>main>div:not(.fixed)>div]:!shadow-none
              [&>main>div:not(.fixed)>div]:!ring-0
              [&>main>div:not(.fixed)>div]:!border-0
              [&>main>div:not(.fixed)>div]:!p-0
              [&>main>div:not(.fixed)>div]:!my-0
              [&>main>div:not(.fixed)>div>section:first-of-type]:!hidden
              [&_.tf-audit-trail-header]:hidden"
          >
            <AuditTrailPage />
          </section>
          </>
        )}

        {activeTab === 'activity' && (
        <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out">

        {(logs.length > 0 || isFiltering) && (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:min-w-[14rem] sm:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search user, email, candidate, action or IP ( / )"
                aria-label="Search activity"
                onKeyDown={(e) => { if (e.key === 'Escape' && search) { e.preventDefault(); setSearch(''); setPage(1); } }}
                className="tf-input h-9 pl-9 pr-3"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              {/* `contents` from md; on phones / small tablets the global [role=tablist]
                  rule turns these pills into the Job Openings segmented strip. */}
              <div role="tablist" aria-label="Filter by action" className="contents">
              {ACTION_FILTERS.map((a) => {
                const isActive = a.id === actionFilter;
                const n = issueCounts[a.countKey];
                return (
                  <Tooltip key={a.id} content={ISSUE_PILL_HINTS[a.id]}>
                  <button
                    type="button"
                    role="tab"
                    onClick={() => { setActionFilter(isActive && a.id !== 'all' ? 'all' : a.id); setPage(1); }}
                    aria-selected={isActive}
                    disabled={n === 0 && !isActive}
                    className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      isActive
                        ? 'border-brand-blue bg-brand-blue/10 text-brand-blue dark:text-sky-300'
                        : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span aria-hidden className={`h-2 w-2 rounded-full ${a.dot}`} />
                    {a.label}
                    {n !== undefined && <span className="tabular-nums font-semibold">{n}</span>}
                  </button>
                  </Tooltip>
                );
              })}
              </div>
              {isFiltering && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-gray-500 dark:text-slate-400 transition-colors hover:text-brand-blue"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
        {windowTotal > logs.length && (
          <p className="-mt-2 mb-4 tf-meta">
            Showing the latest {logs.length} of {windowTotal.toLocaleString()} events in the last 24 hours.{' '}
            <button type="button" onClick={() => setActiveTab('audit')} className="font-semibold text-brand-blue hover:underline">Search all events in the Audit Log</button>
          </p>
        )}

        {/* A failed Refresh keeps the last list on screen — say so. */}
        {error && logs.length > 0 && (
          <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-3 sm:p-4">
            <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
            <p className="flex-1 text-sm font-medium text-destructive">{error}<span className="block text-xs font-normal">Showing the last loaded activity.</span></p>
            <Button variant="secondary" size="sm" onClick={() => fetchRecentActivity()}>Retry</Button>
          </div>
        )}

        {loading && logs.length === 0 ? (
          <div className="overflow-hidden tf-card-soft">
            <div className="flex items-center gap-2 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-3 sm:px-5 py-2.5">
              <Skeleton className="h-3.5 w-3.5 rounded" />
              <Skeleton className="h-3 w-28" />
            </div>
            <div className="divide-y divide-gray-100 dark:divide-slate-700/60">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 sm:gap-4 px-3 sm:px-5 py-4">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-40 max-w-full" />
                        <Skeleton className="h-3 w-56 max-w-full" />
                      </div>
                      <Skeleton className="h-3 w-14 shrink-0" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : error && logs.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-4 ring-1 ring-destructive-line">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <p className="flex-1 text-sm font-medium text-destructive">{error}</p>
            <Button variant="primary" onClick={() => fetchRecentActivity()}>Retry</Button>
          </div>
        ) : logs.length === 0 && !isFiltering ? (
          <div className="tf-card-soft">
            <EmptyState
              icon={Activity}
              title="No recent activity"
              description="Nothing happened in the last 24 hours. Older events are in the Audit Log tab."
            />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="tf-card-soft">
            <EmptyState
              icon={Search}
              title="No matching activity"
              description="Try a different search or action filter."
              action={{ label: 'Clear filters', onClick: clearFilters, variant: 'secondary' }}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {pending && (
              <div className="sticky top-2 z-20 -mb-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setLogs(pending.items);
                    setWindowTotal(pending.total);
                    setPending(null);
                    setPage(1);
                    scrollListTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-brand-blue/30 transition-transform hover:-translate-y-0.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  {pending.fresh} new {pending.fresh === 1 ? 'event' : 'events'}
                </button>
              </div>
            )}
            {Object.entries(groupedLogs).map(([date, dayLogs]) => (
              <div key={date}>
                <div className="sticky top-0 z-10 -mx-1 mb-3 flex items-center gap-2 rounded-lg bg-white/90 px-2 py-1.5 backdrop-blur-sm dark:bg-slate-900/90">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-blue" />
                  <h3 className="tf-eyebrow">{date}</h3>
                  <span className="h-px flex-1 bg-gray-100 dark:bg-slate-700/60" />
                  <span className="tf-badge bg-gray-100 dark:bg-slate-800 tf-micro-hint tabular-nums">{dayLogs.length}</span>
                </div>

                <div className="space-y-2.5">
                  {dayLogs.map((log) => {
                    const ActionIcon = getActionIcon(log.action);
                    const EntityIcon = log.entity_type ? entityIcons[log.entity_type] || FileText : null;
                    const tone = getActionTone(log.action);

                    return (
                      <div
                        key={log.id}
                        className={`group tf-card-soft p-3.5 sm:p-4 ${log.error_origin === 'SYSTEM' ? '!bg-red-50/70 dark:!bg-red-950/25 shadow-[inset_3px_0_0_0_rgb(239_68_68)]' : ''} transition-all hover:-translate-y-0.5 hover:border-brand-blue/20 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
                      >
                        <div className="flex items-start gap-2.5 sm:gap-4">
                          <span className={`flex h-10 w-10 max-sm:h-8 max-sm:w-8 shrink-0 items-center justify-center rounded-xl max-sm:rounded-lg ring-1 ${tone.tile}`}>
                            <ActionIcon className={`h-5 w-5 max-sm:h-4 max-sm:w-4 ${tone.icon}`} />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                {/* Line 1 — actor + role */}
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                  <span className="tf-row-title">{log.user_name}</span>
                                  {log.actor_role && (
                                    <span className="tf-badge bg-gray-100 dark:bg-slate-800 tf-micro-hint capitalize">{log.actor_role.replace(/_/g, ' ').toLowerCase()}</span>
                                  )}
                                </div>
                                {/* Line 2 — action + entity */}
                                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 tf-body-secondary max-sm:text-xs">
                                  <span>{log.action_label}</span>
                                  {eventFlag(log.action) && (
                                    <span className="rounded-md bg-purple-100 px-1.5 py-0.5 text-2xs font-semibold text-purple-800 ring-1 ring-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:ring-purple-800">{eventFlag(log.action)}</span>
                                  )}
                                  {log.entity_type && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-brand-blue/5 px-1.5 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10">
                                      {EntityIcon && <EntityIcon className="h-3 w-3" />}
                                      {log.entity_type.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </p>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <Tooltip content={`${formatISTDate(log.created_at)} · ${formatISTTime(log.created_at)}`}>
                                <div
                                  tabIndex={0}
                                  aria-label={`${formatISTDate(log.created_at)} ${formatISTTime(log.created_at)}`}
                                  className="shrink-0 cursor-default rounded text-right"
                                >
                                  {getRelativeTime(log.created_at) ? (
                                    <>
                                      <p className="whitespace-nowrap tf-caption">{getRelativeTime(log.created_at)}</p>
                                      <p className="whitespace-nowrap tf-micro-hint">{formatISTTime(log.created_at)}</p>
                                    </>
                                  ) : (
                                    <p className="whitespace-nowrap tf-caption">{formatISTTime(log.created_at)}</p>
                                  )}
                                </div>
                              </Tooltip>
                                {(Object.keys(log.details || {}).length > 0 || log.entity_id || log.user_email || entityHref(log.entity_type, log.entity_id)) && (
                                  <div className="flex flex-col items-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setPanelId(log.id)}
                                      className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-blue hover:underline"
                                    >
                                      View details
                                    </button>
                                    {entityHref(log.entity_type, log.entity_id) && (
                                      <Link
                                        href={entityHref(log.entity_type, log.entity_id)!}
                                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-blue hover:underline"
                                      >
                                        Open {log.entity_type?.replace(/_/g, ' ')}
                                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                      </Link>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {log.details && (log.details.name || log.details.email || log.details.title) && (
                              <div className="mt-2 flex flex-wrap gap-x-4 max-sm:gap-x-3 gap-y-0.5 tf-meta break-all">
                                {log.details.name && (
                                  <span>Name: <span className="font-medium text-gray-700 dark:text-slate-300">{log.details.name}</span></span>
                                )}
                                {log.details.email && (
                                  <span>Email: <span className="font-medium text-gray-700 dark:text-slate-300">{log.details.email}</span></span>
                                )}
                                {log.details.title && (
                                  <span>Title: <span className="font-medium text-gray-700 dark:text-slate-300">{log.details.title}</span></span>
                                )}
                              </div>
                            )}


                            {(log.ip_address || log.total_session_duration != null || (log.error_origin && log.error_origin !== 'NONE') || log.refund_flag === 'YES') && (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {log.ip_address && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono tf-micro-hint">
                                    <Globe className="h-3 w-3" />
                                    {log.ip_address}
                                  </span>
                                )}
                                {log.total_session_duration != null && (
                                  <Badge variant="muted">
                                    <Timer className="w-3 h-3" />
                                    {formatSessionDuration(log.total_session_duration)}
                                  </Badge>
                                )}
                                {log.error_origin && log.error_origin !== 'NONE' && (
                                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs ${ERROR_ORIGIN_COLORS[log.error_origin as ErrorOrigin]}`}>
                                    <AlertTriangle className="w-3 h-3" />
                                    {ERROR_ORIGIN_LABELS[log.error_origin as ErrorOrigin]}
                                  </span>
                                )}
                                {log.refund_flag === 'YES' && (
                                  <Badge variant="success">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Refunded
                                  </Badge>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {filteredLogs.length > 0 && (
          <div className="mt-6">
            <ListPagination
              currentPage={currentPage}
              itemsPerPage={pageSize}
              totalItems={filteredLogs.length}
              onPageChange={setPage}
              onItemsPerPageChange={(n) => { setPageSize(n); setPage(1); }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="events"
            />
          </div>
        )}
        </div>
        )}
      </div>
      </div>
      {(() => {
        const l = panelLog ?? heldLog;
        if (!l) return null;
        const idx = filteredLogs.findIndex((x) => x.id === l.id);
        const ua = parseUserAgent(l.user_agent);
        const ip = l.ip_address || (l.user_id || l.actor_role === 'candidate' ? 'Not recorded' : 'System action');
        const href = entityHref(l.entity_type, l.entity_id);
        const rows: [string, string][] = [
          ...(l.user_email ? [['Email', l.user_email] as [string, string]] : []),
          ...(l.module_type ? [['Module', MODULE_TYPE_LABELS[l.module_type] || l.module_type.replace(/_/g, ' ')] as [string, string]] : []),
          ...(l.entity_type ? [['Record type', l.entity_type.replace(/_/g, ' ')] as [string, string]] : []),
          ...(l.entity_id ? [['Record ID', l.entity_id] as [string, string]] : []),
          ...(l.error_code ? [['Error code', l.error_code] as [string, string]] : []),
          // The backend's plain-words rows when it sent them (as in Full History), else readable key/values.
          ...(l.display_details
            ? l.display_details.map((r) => [r.label, r.value] as [string, string])
            : Object.entries(l.details || {}).map(([k, v]) => [detailLabel(k), detailValue(v)] as [string, string])),
        ];
        return (
          <AuditLogSidePanel
            open={!!panelId}
            onOpenChange={(o) => { if (!o) setPanelId(null); }}
            title={l.action_label}
            time={l.created_at}
            timeLabel={`${formatISTDate(l.created_at)} · ${formatISTTime(l.created_at)}`}
            icon={l.error_origin === 'SYSTEM' ? AlertTriangle : Activity}
            tone={l.error_origin === 'SYSTEM' ? 'danger' : 'neutral'}
            chips={eventFlag(l.action) ? <span className="rounded-md bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">{eventFlag(l.action)}</span> : undefined}
            facts={[
              { label: 'Performed by', value: l.user_name || 'System', icon: Users, title: l.user_email || undefined },
              { label: 'Role', value: (l.actor_role || 'system').replace(/_/g, ' '), icon: Settings },
              { label: 'Device', value: ua?.label || 'Not recorded', icon: FileText, muted: !ua },
              { label: 'IP address', value: ip, icon: Globe, muted: !l.ip_address, copy: l.ip_address },
            ]}
            action={href ? (
              <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline">
                Open {l.entity_type?.replace(/_/g, ' ')} <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            ) : undefined}
            onPrev={idx > 0 ? () => setPanelId(filteredLogs[idx - 1].id) : undefined}
            onNext={idx >= 0 && idx < filteredLogs.length - 1 ? () => setPanelId(filteredLogs[idx + 1].id) : undefined}
            position={idx >= 0 ? `${idx + 1} of ${filteredLogs.length}` : undefined}
            sectionIds={['details']}
          >
            <PanelSection id="details" title="Details" icon={FileText}>
              <PanelRows>
                {rows.length ? rows.map(([k, v], i) => <PanelRow key={`${k}-${i}`} label={k}>{v}</PanelRow>) : <PanelRow label="Details">—</PanelRow>}
              </PanelRows>
            </PanelSection>
          </AuditLogSidePanel>
        );
      })()}
      <ExportFormatModal
        open={showExport}
        onClose={() => setShowExport(false)}
        title="Export Activity Log"
        recordCount={Math.min(windowTotal || filteredLogs.length, 2000)}
        columns={ACTIVITY_EXPORT_COLUMNS}
        columnPrefsKey="activityLogExportColumns"
        defaultFormat="xlsx"
        onExport={handleExport}
      />
    </main>
  );
}
