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
  X,
  ChevronDown,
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
  formatSessionDuration,
  type ErrorOrigin,
} from '@/lib/types/auditSession';
import { formatISTDate, formatISTTime } from '@/lib/utils/dateUtils';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import AuditTrailPage from '@/app/(dashboard)/audits/trail/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip } from '@/components/ui/tooltip';
import { EmptyState } from '@/components/ui/empty-state';
import Pagination from '@/components/Pagination';
import ExportFormatModal, { type ExportFileFormat } from '@/components/ExportFormatModal';
import { exportRows } from '@/lib/utils/exportUtils';

// /audits/recent only takes a limit (no offset), so the latest entries are
// fetched once and paged on the client.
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
  // Session tracking fields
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

type ActionFilter = 'all' | 'create' | 'update' | 'delete' | 'login';

const ACTION_FILTERS: { id: ActionFilter; label: string; match: string[] }[] = [
  { id: 'all', label: 'All', match: [] },
  { id: 'create', label: 'Create', match: ['create', 'upload'] },
  { id: 'update', label: 'Update', match: ['update', 'change'] },
  { id: 'delete', label: 'Delete', match: ['delete', 'remove'] },
  { id: 'login', label: 'Login', match: ['login', 'logout'] },
];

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
const detailValue = (value: unknown): string =>
  value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

/** Activity export columns (CSV / Excel); the viewer can untick any. */
const ACTIVITY_EXPORT_COLUMNS = ['Date', 'Time', 'User', 'Email', 'Role', 'Action', 'Entity type', 'Entity ID', 'IP address', 'Details'];
const exportCell = (value: unknown) => (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : value);

export default function ActivityLogsPage() {
  const [activeTab, setActiveTab] = useState<ActivityTab>('audit');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const toggleExpanded = (id: string) => setExpandedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Persist the tab + page/page size and the scroll position so returning to this
  // page (browser back / remount) lands the user where they left off. The
  // active tab swaps between the embedded Audit Trail and the Activity timeline,
  // which changes the page height drastically — re-detect the scroller on it.
  const rootRef = useScrollRestoration<HTMLElement>('audits-activity', !loading, [activeTab]);
  useListStatePersistence(
    'audits-activity',
    { activeTab, page, pageSize },
    (s) => {
      if (s.activeTab === 'activity' || s.activeTab === 'audit') setActiveTab(s.activeTab);
      if (typeof s.page === 'number') setPage(s.page);
      if (typeof s.pageSize === 'number') setPageSize(s.pageSize);
    },
  );

  /* Bumped by every fetchRecentActivity run, so only the latest request
     applies (e.g. a Refresh clicked while the mount fetch is in flight). */
  const fetchSeqRef = useRef(0);

  const fetchRecentActivity = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    const isStale = () => seq !== fetchSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const token = getAccessToken();

      if (!token) {
        throw new Error('Session expired. Please log in again.');
      }

      const response = await fetch(`${API_URL}/audits/recent?limit=${FETCH_LIMIT}`, {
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
        throw new Error(errorData.detail || `Failed to fetch activity logs (${response.status})`);
      }

      const data = await response.json();
      if (isStale()) return;
      setLogs(data || []);
      setLastFetchedAt(new Date().toISOString());
    } catch (err: any) {
      if (isStale()) return;
      console.error('Error fetching activity:', err);
      setError(err.message || 'Failed to load activity');
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecentActivity();
  }, [fetchRecentActivity]);

  // Client-side search + action filter over the fetched logs
  const query = search.trim().toLowerCase();
  const actionMatch = ACTION_FILTERS.find((a) => a.id === actionFilter)?.match ?? [];
  const isFiltering = query !== '' || actionFilter !== 'all';
  const filteredLogs = logs.filter((log) => {
    const action = log.action.toLowerCase();
    if (actionMatch.length && !actionMatch.some((m) => action.includes(m))) return false;
    if (!query) return true;
    return [log.user_name, log.user_email, log.action_label, log.action, log.entity_type, log.ip_address]
      .some((v) => v?.toLowerCase().includes(query));
  });
  const clearFilters = () => {
    setSearch('');
    setActionFilter('all');
    setPage(1);
  };

  // The filtered list (every page), as a CSV file.
  // The filtered list (every page), as CSV or Excel with the picked columns.
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const all = filteredLogs.map(log => [
      formatISTDate(log.created_at), formatISTTime(log.created_at), log.user_name, log.user_email, log.actor_role,
      log.action_label, log.entity_type, log.entity_id, log.ip_address, log.details,
    ].map(exportCell));
    const keep = ACTIVITY_EXPORT_COLUMNS.map((h, i) => (!picked || picked.includes(h) ? i : -1)).filter(i => i >= 0);
    await exportRows(format, keep.map(i => ACTIVITY_EXPORT_COLUMNS[i]), all.map(r => keep.map(i => r[i])), `activity-log-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Activity Log' });
  };

  // Group logs by date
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
        <div className="mb-5 flex flex-col gap-4 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 p-4 shadow-sm shadow-brand-blue/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
              <Activity className="h-5 w-5 text-brand-blue" />
            </div>
            <div>
              <h1 className="tf-page-title">{activeTab === 'audit' ? 'Audit Logs' : 'Activity Logs'}</h1>
              <p className="mt-0.5 tf-body-secondary">{activeTab === 'audit' ? 'A detailed record of audited actions across your organization.' : 'A real-time view of recent system activity across your organization.'}</p>
            </div>
          </div>
          {activeTab === 'activity' && (
            <div className="flex flex-wrap items-center gap-2">
              {lastFetchedAt && (
                <span className="tf-meta" aria-live="polite">Updated {formatISTTime(lastFetchedAt)}</span>
              )}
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
              <Tooltip content="Refresh activity">
                <Button
                  variant="primary"
                  onClick={fetchRecentActivity}
                  aria-label="Refresh activity"
                  icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                  className="sm:px-4"
                >
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Tab navigation — segmented control */}
        <section className="mb-5">
          <div role="tablist" aria-label="Activity tabs" className="relative inline-flex w-full max-w-xs max-sm:max-w-none rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-100 dark:bg-slate-800/50 p-1">
            <span
              aria-hidden
              className={`max-md:hidden absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white dark:bg-slate-900 shadow-sm ring-1 ring-black/[0.03] dark:ring-white/[0.04] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                activeTab === 'activity' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            {([
              { id: 'audit', label: 'Audit Log' },
              { id: 'activity', label: 'Activity Log' },
            ] as { id: ActivityTab; label: string }[]).map((tab) => {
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
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Audit Log tab — embeds the Audit Trail page; strips its breadcrumb,
            hero banner, outer chrome, and shadow wrapper so the content lines
            up seamlessly. */}
        {activeTab === 'audit' && (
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
              [&>main>div:not(.fixed)>div>section:first-of-type]:!hidden"
          >
            <AuditTrailPage />
          </section>
        )}

        {/* Timeline */}
        {activeTab === 'activity' && (
        <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:ease-out">

        {/* Search + action filter chips */}
        {logs.length > 0 && (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search user, action, entity or IP"
                aria-label="Search activity"
                className="tf-input h-10 pl-9 pr-3"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {/* `contents` from md; on phones / small tablets the global [role=tablist]
                  rule turns these pills into the Job Openings segmented strip. */}
              <div role="tablist" aria-label="Filter by action" className="contents">
              {ACTION_FILTERS.map((a) => {
                const isActive = a.id === actionFilter;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="tab"
                    onClick={() => { setActionFilter(a.id); setPage(1); }}
                    aria-selected={isActive}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-brand-blue text-white border-brand-blue shadow-sm shadow-brand-blue/25'
                        : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-400 border-gray-200 dark:border-slate-700 hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30'
                    }`}
                  >
                    {a.label}
                  </button>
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
        {logs.length >= FETCH_LIMIT && (
          <p className="-mt-2 mb-4 tf-meta">
            Showing the latest {FETCH_LIMIT} events. Older activity is not listed here.
          </p>
        )}

        {/* A failed Refresh keeps the last list on screen — say so. */}
        {error && logs.length > 0 && (
          <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-3 sm:p-4">
            <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
            <p className="flex-1 text-sm font-medium text-destructive">{error}<span className="block text-xs font-normal">Showing the last loaded activity.</span></p>
            <Button variant="secondary" size="sm" onClick={fetchRecentActivity}>Retry</Button>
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
            <Button variant="primary" onClick={fetchRecentActivity}>Retry</Button>
          </div>
        ) : logs.length === 0 ? (
          <div className="tf-card-soft">
            <EmptyState
              icon={Activity}
              title="No recent activity"
              description="There is no recent system activity to show yet."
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
            {Object.entries(groupedLogs).map(([date, dayLogs]) => (
              <div key={date}>
                {/* Date divider */}
                <div className="mb-3 flex items-center gap-2 px-1">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-blue" />
                  <h3 className="tf-eyebrow">{date}</h3>
                  <span className="h-px flex-1 bg-gray-100 dark:bg-slate-700/60" />
                  <span className="tf-badge bg-gray-100 dark:bg-slate-800 tf-micro-hint tabular-nums">{dayLogs.length}</span>
                </div>

                {/* Activity cards */}
                <div className="space-y-2.5">
                  {dayLogs.map((log) => {
                    const ActionIcon = getActionIcon(log.action);
                    const EntityIcon = log.entity_type ? entityIcons[log.entity_type] || FileText : null;
                    const tone = getActionTone(log.action);

                    return (
                      <div
                        key={log.id}
                        className="group tf-card-soft p-3.5 sm:p-4 transition-all hover:-translate-y-0.5 hover:border-brand-blue/20 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                      >
                        <div className="flex items-start gap-2.5 sm:gap-4">
                          {/* Action icon tile — soft tinted */}
                          <span className={`flex h-10 w-10 max-sm:h-8 max-sm:w-8 shrink-0 items-center justify-center rounded-xl max-sm:rounded-lg ring-1 ${tone.tile}`}>
                            <ActionIcon className={`h-5 w-5 max-sm:h-4 max-sm:w-4 ${tone.icon}`} />
                          </span>

                          {/* Content */}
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
                                  {log.entity_type && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-brand-blue/5 px-1.5 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10">
                                      {EntityIcon && <EntityIcon className="h-3 w-3" />}
                                      {log.entity_type.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </p>
                              </div>

                              {/* Timestamp */}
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
                            </div>

                            {/* Details preview */}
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

                            {/* View details / Open the record */}
                            {(Object.keys(log.details || {}).length > 0 || log.entity_id || log.user_email || entityHref(log.entity_type, log.entity_id)) && (
                              <div className="mt-2 flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => toggleExpanded(log.id)}
                                  aria-expanded={expandedIds.has(log.id)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
                                >
                                  {expandedIds.has(log.id) ? 'Hide details' : 'View details'}
                                  <ChevronDown className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expandedIds.has(log.id) ? 'rotate-180' : ''}`} aria-hidden="true" />
                                </button>
                                {entityHref(log.entity_type, log.entity_id) && (
                                  <Link
                                    href={entityHref(log.entity_type, log.entity_id)!}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline"
                                  >
                                    Open {log.entity_type?.replace(/_/g, ' ')}
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  </Link>
                                )}
                              </div>
                            )}
                            {expandedIds.has(log.id) && (
                              <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 rounded-lg bg-gray-50 p-3 tf-meta dark:bg-slate-800/50 sm:grid-cols-[auto_1fr]">
                                {[
                                  ...(log.user_email ? [['Email', log.user_email]] : []),
                                  ...(log.entity_type ? [['Entity type', log.entity_type.replace(/_/g, ' ')]] : []),
                                  ...(log.entity_id ? [['Entity ID', log.entity_id]] : []),
                                  ...(log.module_type ? [['Module', log.module_type]] : []),
                                  ...(log.error_code ? [['Error code', log.error_code]] : []),
                                  ...Object.entries(log.details || {}).map(([k, v]) => [detailLabel(k), detailValue(v)]),
                                ].map(([k, v], i) => (
                                  <div key={i} className="contents">
                                    <dt className="font-medium text-gray-600 dark:text-slate-400">{k}</dt>
                                    <dd className="min-w-0 break-all text-gray-800 dark:text-slate-200">{v}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}

                            {/* Metadata chips — IP + session indicators */}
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

        {/* Pagination footer */}
        {filteredLogs.length > 0 && (
          <div className="mt-6 overflow-hidden rounded-xl border border-gray-100 dark:border-slate-700/60 shadow-sm shadow-brand-blue/5 [&>div]:border-t-0">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredLogs.length}
              itemsPerPage={pageSize}
              onPageChange={setPage}
              onItemsPerPageChange={(n) => { setPageSize(n); setPage(1); }}
            />
          </div>
        )}
        </div>
        )}
      </div>
      </div>
      <ExportFormatModal
        open={showExport}
        onClose={() => setShowExport(false)}
        title="Export Activity Log"
        recordCount={filteredLogs.length}
        columns={ACTIVITY_EXPORT_COLUMNS}
        columnPrefsKey="activityLogExportColumns"
        defaultFormat="xlsx"
        onExport={handleExport}
      />
    </main>
  );
}
