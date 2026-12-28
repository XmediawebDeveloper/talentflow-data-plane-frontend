'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Shield, Clock, CheckCircle2, XCircle, AlertCircle, ExternalLink, RefreshCw, Plus, HelpCircle } from 'lucide-react';
import { CopyIcon } from '@/components/ui/copy-icon';
import { useCopiedFlag } from '@/lib/hooks/useCopiedFlag';
import { useState, useEffect, useMemo, useCallback } from 'react';
import api from '@/lib/services/api';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { formatIST, formatISTDate, formatISTTime, toISODateIST } from '@/lib/utils/dateUtils';
import { useAuth } from '@/lib/hooks/useAuth';
import ListPagination from '@/components/ListPagination';
import { RowActions } from '@/components/subscription/RowActionsMenu';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { Badge } from '@/components/ui/badge';
import AppModal from '@/components/ui/app-modal';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, pickExportColumns, type ExportFileFormat } from '@/lib/utils/exportUtils';
import BillingFilterBar, {
  BillingExportButton, BillingSortHeader, billingAriaSort, nextBillingSort, restoreBillingSort, sortBillingRows, sortTime, type BillingSort,
} from '@/components/subscription/BillingFilterBar';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import FileDisputeModal, { type DisputeStateByRecord } from '@/components/subscription/unit-disputes/FileDisputeModal';
import {
  DisputeRecordSummary,
  ErrorOriginBadge,
  ItemLine,
  JobLine,
  UnitTypeIcon,
  hasItemLine,
  reasonLabel,
  shortRef,
  unitLabel,
  type DisputeRecord,
} from '@/components/subscription/unit-disputes/disputeRecord';
import { IconButton } from '@/components/ui/icon-button';
import { IllustratedEmptyState, FolderIconIllustration } from '@/components/ui/illustrated-empty-state';
import { showErrorToast } from '@/lib/utils/errorToast';



type DisputeStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';

interface UnitDispute {
  id: string;
  tenant_id: string;
  consumption_log_id?: string;
  unit_type: string;
  units_to_refund: number;
  reason: string;
  description?: string;
  status: DisputeStatus;
  requested_by_name: string | null;
  requested_by_email: string | null;
  resolution_notes?: string | null;
  units_restored: number | null;
  resolved_by_email?: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at?: string;
  /** What the disputed unit was spent on, added by our API (null for very old records). */
  record?: DisputeRecord | null;
}


const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'PENDING_REVIEW', label: 'Under review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Not approved' },
  { value: 'resolved', label: 'Decided (approved or not)' },
];

const TYPE_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'AIU', label: 'AI Interview' },
  { value: 'AS', label: 'AI Assessment' },
  { value: 'RS', label: 'Resume Scoring' },
  { value: 'RU', label: 'Resume Storage' },
];

const ORIGIN_EXPORT_LABEL: Record<string, string> = {
  SYSTEM: 'Platform error',
  TENANT: 'Candidate side',
  NONE: 'No error',
  UNKNOWN: 'Not recorded',
};

const EXPORT_HEADERS = [
  'Filed On', 'Type', 'Job ID', 'Job Title', 'Candidate', 'Candidate Email', 'Candidate ID', 'Job / Assessment', 'What Happened', 'Error Came From',
  'Units Requested', 'Reason', 'Description', 'Status', 'Units Returned', 'Reviewed On', 'Review Notes',
];

const DISPUTES_PAGE_SIZE = 100;

const UNIT_DISPUTE_SORT_KEYS = ['date', 'units', 'status'] as const;
type UnitDisputeSortKey = (typeof UNIT_DISPUTE_SORT_KEYS)[number];

// A restored date filter must be '' or 'YYYY-MM-DD' — anything else is dropped.
const isDateValue = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

/** Short, shareable reference for support — not the raw ID. */

// Unknown statuses read as words ("ON_HOLD" → "On hold"), never the raw code.
const statusLabel = (status: string) =>
  status === 'PENDING_REVIEW' ? 'Under review' : status === 'APPROVED' ? 'Approved' : status === 'REJECTED' ? 'Not approved'
    : status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase().replace(/_/g, ' ') : '-';

const statusVariant = (status: string): 'success' | 'warning' | 'destructive' | 'muted' =>
  status === 'APPROVED' ? 'success' : status === 'PENDING_REVIEW' ? 'warning' : status === 'REJECTED' ? 'destructive' : 'muted';

const StatusIcon = ({ status }: { status: string }) =>
  status === 'APPROVED' ? <CheckCircle2 className="h-3.5 w-3.5" />
    : status === 'PENDING_REVIEW' ? <Clock className="h-3.5 w-3.5" />
      : status === 'REJECTED' ? <XCircle className="h-3.5 w-3.5" />
        : <HelpCircle className="h-3.5 w-3.5" />;

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={statusVariant(status)}>
      <StatusIcon status={status} />
      {statusLabel(status)}
    </Badge>
  );
}

const formatDate = (v: string | null | undefined) => formatISTDate(v ?? undefined);
const formatDateTime = (v: string | null | undefined) => formatIST(v ?? undefined);

/** "Arun · ai developer" — falls back to the unit name for old records. */
const itemTitle = (d: UnitDispute) => {
  const r = d.record;
  return `${r?.unit_label || unitLabel(d.unit_type)}${r?.candidate_name ? ` · ${r.candidate_name}` : ''}`;
};

/** "arun@x.com · CID-0013" — whichever is known. */
const candidateLine = (d: UnitDispute) =>
  [d.record?.candidate_email, d.record?.candidate_cid].filter(Boolean).join(' · ');


/**
 * The Unit Disputes screen, shared by Subscription → Unit Disputes (full page)
 * and the Support Center's "Unit Disputes" tab (`embedded`: no page shell or
 * breadcrumb — the host page owns those).
 */
export default function UnitDisputesView({ embedded = false }: { embedded?: boolean }) {
  // RBAC (Subscription & Billing → Usage & Quotas), enforced again by the API:
  //   view = View Usage (route + tab), File Dispute = Upgrade Plan, Export = Export Usage.
  const { hasPermission, hasPermissionCode, isTenantAdmin } = useAuth();
  // "Current Plan" crumb links only for roles that can open that page.
  const canOpenCurrentPlan = isTenantAdmin || hasPermission('canViewCurrentPlan');
  // Same export gate as Billing History / Payment Disputes (usage:export).
  const canExportDisputes = isTenantAdmin || hasPermissionCode('usage:export');
  const canFileDispute = hasPermission('canUpgradePlan');
  const [loading, setLoading] = useState(true);
  const [refCopied, flashRef] = useCopiedFlag();
  const [showExportModal, setShowExportModal] = useState(false);
  const [disputes, setDisputes] = useState<UnitDispute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedDispute, setSelectedDispute] = useState<UnitDispute | null>(null);
  const [showFileModal, setShowFileModal] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sort, setSort] = useState<BillingSort<UnitDisputeSortKey>>(null);
  const toggleSort = (key: UnitDisputeSortKey) => { setSort(prev => nextBillingSort(prev, key)); setCurrentPage(1); };

  // Records first: the list opens straight away; the stat cards above it act
  // as quick filters. (A saved 'cards' view from before is not restored.)
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  const openListView = (filter: string) => {
    setStatusFilter(filter);
    setPageView('list');
  };

  const persistKey = embedded ? 'support-unit-disputes' : 'sub-unit-disputes';
  const rootRef = useScrollRestoration<HTMLElement>(persistKey, !loading, [pageView]);
  const listStateRestored = useListStatePersistence(
    persistKey,
    { pageView, statusFilter, typeFilter, userFilter, searchQuery, startDate, endDate, currentPage, itemsPerPage, sort },
    (s) => {
      if (s.pageView === 'list') setPageView(s.pageView);
      if (STATUS_OPTIONS.some(o => o.value === s.statusFilter)) setStatusFilter(s.statusFilter as string);
      if (TYPE_OPTIONS.some(o => o.value === s.typeFilter)) setTypeFilter(s.typeFilter as string);
      // Checked against the loaded users below (`activeUserFilter`) — the list isn't loaded yet here.
      if (typeof s.userFilter === 'string') setUserFilter(s.userFilter);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (isDateValue(s.startDate)) setStartDate(s.startDate);
      if (isDateValue(s.endDate)) setEndDate(s.endDate);
      if (isPositiveInt(s.currentPage)) setCurrentPage(s.currentPage);
      if (isPositiveInt(s.itemsPerPage)) setItemsPerPage(s.itemsPerPage);
      const savedSort = restoreBillingSort(s.sort, UNIT_DISPUTE_SORT_KEYS);
      if (savedSort) setSort(savedSort);
    },
  );

  // Loading/error are reset by reloadDisputes (initial state is already loading).
  // The api client adds the token and refreshes it on a 401.
  const fetchDisputes = useCallback(async () => {
    try {
      /* Page through every dispute (stat cards and filters work on the full set).
         A short page, the server's `total`, or a page with nothing new ends the walk. */
      const all: UnitDispute[] = [];
      const seen = new Set<string>();
      for (let offset = 0; ; offset += DISPUTES_PAGE_SIZE) {
        const response = await api.get('/disputes', { params: { limit: DISPUTES_PAGE_SIZE, offset } });
        const result = response.data;
        const page: UnitDispute[] = result.data?.disputes || result.data?.items || [];
        const fresh = page.filter(d => !seen.has(d.id));
        fresh.forEach(d => { seen.add(d.id); all.push(d); });
        const total = typeof result.data?.total === 'number' ? result.data.total : null;
        if (page.length < DISPUTES_PAGE_SIZE || fresh.length === 0 || (total !== null && all.length >= total)) break;
      }
      setDisputes(all);
    } catch (err) {
      console.error('[UnitDisputes] Error:', err);
      setError(isAxiosError(err) && err.response?.status === 403
        ? "You don't have permission to view unit disputes."
        : "We couldn't load your disputes. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    fetchDisputes();
  }, [fetchDisputes]);

  const reloadDisputes = () => {
    setLoading(true);
    setError(null);
    fetchDisputes();
  };

  useResetPageOnChange([searchQuery, statusFilter, typeFilter, userFilter, startDate, endDate], () => setCurrentPage(1), listStateRestored);


  const stats = useMemo(() => ({
    total: disputes.length,
    pending: disputes.filter(d => d.status === 'PENDING_REVIEW').length,
    resolved: disputes.filter(d => d.status === 'APPROVED' || d.status === 'REJECTED').length,
  }), [disputes]);

  // Records with an open or approved dispute — the API refuses another one.
  // A record whose disputes were all rejected can be disputed again.
  const disputeStateByRecord: DisputeStateByRecord = useMemo(() => {
    const m: DisputeStateByRecord = new Map();
    for (const d of disputes) {
      if (!d.consumption_log_id) continue;
      if (d.status === 'APPROVED') m.set(d.consumption_log_id, 'APPROVED');
      else if (d.status === 'PENDING_REVIEW' && m.get(d.consumption_log_id) !== 'APPROVED') m.set(d.consumption_log_id, 'PENDING_REVIEW');
    }
    return m;
  }, [disputes]);

  // Who filed the dispute — keyed by email (falls back to name for older records with no email).
  const userKey = (d: UnitDispute) => d.requested_by_email || d.requested_by_name || '';

  const userOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const d of disputes) {
      const key = userKey(d);
      if (key && !seen.has(key)) seen.set(key, d.requested_by_name || d.requested_by_email || key);
    }
    return [{ value: 'all', label: 'All users' }, ...Array.from(seen, ([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))];
  }, [disputes]);

  // A saved user who no longer appears in the list falls back to All users.
  const activeUserFilter = userOptions.some(o => o.value === userFilter) ? userFilter : 'all';

  // Sorted after filtering — the table, the pages and the export all follow the sort.
  const filteredDisputes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matching = disputes.filter(d => {
      const r = d.record;
      const matchesSearch = q === '' || [
        r?.jd_code, r?.jd_title, r?.candidate_name, r?.candidate_email, r?.candidate_cid, r?.title, r?.unit_label, unitLabel(d.unit_type),
        reasonLabel(d.reason || ''), d.description, shortRef(d.id),
      ].some(v => (v || '').toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'all'
        || d.status === statusFilter
        || (statusFilter === 'resolved' && (d.status === 'APPROVED' || d.status === 'REJECTED'));
      const matchesType = typeFilter === 'all' || d.unit_type === typeFilter;
      const matchesUser = activeUserFilter === 'all' || userKey(d) === activeUserFilter;

      // Compared as IST calendar days; a row with no date is left out once a bound is set.
      const itemDay = toISODateIST(d.created_at);
      const matchesDate = (!startDate || (!!itemDay && itemDay >= startDate))
        && (!endDate || (!!itemDay && itemDay <= endDate));
      return matchesSearch && matchesStatus && matchesType && matchesUser && matchesDate;
    });
    return sortBillingRows(matching, sort, {
      date: d => sortTime(d.created_at),
      units: d => d.units_to_refund,
      status: d => statusLabel(d.status),
    });
  }, [disputes, searchQuery, statusFilter, typeFilter, activeUserFilter, startDate, endDate, sort]);

  const paginatedDisputes = useMemo(
    () => filteredDisputes.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage),
    [filteredDisputes, currentPage, itemsPerPage],
  );


  const copyRef = (id: string) => {
    navigator.clipboard.writeText(shortRef(id))
      .then(() => { flashRef(); toast.success('Reference copied'); })
      .catch(err => showErrorToast(err, "Couldn't copy the reference"));
  };

  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const allRows = filteredDisputes.map(d => [
      formatDate(d.created_at),
      d.record?.unit_label || unitLabel(d.unit_type),
      d.record?.jd_code || '',
      d.record?.jd_title || '',
      d.record?.candidate_name || '',
      d.record?.candidate_email || '',
      d.record?.candidate_cid || '',
      d.record?.title || '',
      d.record?.outcome || '',
      d.record ? ORIGIN_EXPORT_LABEL[d.record.error_origin] || '' : '',
      String(d.units_to_refund),
      reasonLabel(d.reason),
      d.description || '',
      statusLabel(d.status),
      d.units_restored ? String(d.units_restored) : '',
      d.resolved_at ? formatDate(d.resolved_at) : '',
      d.resolution_notes || '',
    ]);
    const { headers, rows } = pickExportColumns(EXPORT_HEADERS, allRows, picked);
    await exportRows(format, headers, rows, `unit-disputes-${new Date().toISOString().split('T')[0]}`, {
      sheetName: 'Unit Disputes',
    });
    // Audit trail for the client-built file (the API re-checks Export Usage).
    try {
      await api.post('/disputes/export/log', {
        format,
        record_count: filteredDisputes.length,
        status_filter: statusFilter,
        ids: filteredDisputes.map(d => d.id),
      });
    } catch (err) {
      console.warn('[UnitDisputes] export audit log failed:', err);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setTypeFilter('all');
    setUserFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const activeFilterCount = [searchQuery.trim() !== '', statusFilter !== 'all', typeFilter !== 'all', activeUserFilter !== 'all', startDate !== '', endDate !== ''].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  // No disputes at all and nothing narrowing the list: hide the filters and Export, show only the empty state (with its File a Dispute CTA).
  const noDisputesYet = !loading && !error && disputes.length === 0 && !hasActiveFilters;

  /** Consumed → what happened to the units asked back: Returned / Not approved / Pending. */
  const unitsCell = (d: UnitDispute) => {
    const consumed = d.record?.units_consumed ?? d.units_to_refund;
    const asked = d.units_to_refund;
    const result =
      d.status === 'APPROVED' && d.units_restored
        ? { label: 'Units restored', value: d.units_restored, cls: 'text-success-strong' }
        : d.status === 'APPROVED'
          ? { label: 'Restoring units', value: asked, cls: 'text-warning-strong' }
          : d.status === 'REJECTED'
            ? { label: 'Not approved', value: asked, cls: 'text-destructive' }
            : { label: 'Pending', value: asked, cls: 'text-warning-strong' };
    return (
      <dl className="inline-grid grid-cols-[auto_auto] gap-x-2 gap-y-0.5 text-xs tabular-nums">
        <dt className="text-gray-500 dark:text-slate-400">Consumed</dt>
        <dd className="text-right font-semibold text-gray-800 dark:text-slate-200">{consumed}</dd>
        {asked !== consumed && (
          <>
            <dt className="text-gray-500 dark:text-slate-400">Asked back</dt>
            <dd className="text-right font-semibold text-gray-800 dark:text-slate-200">{asked}</dd>
          </>
        )}
        <dt className={result.cls}>{result.label}</dt>
        <dd className={`text-right font-semibold ${result.cls}`}>{result.value}</dd>
      </dl>
    );
  };

  /** Date with the time underneath. */
  const filedOnCell = (d: UnitDispute) => (
    <span className="whitespace-nowrap">
      <span className="block tf-body">{formatDate(d.created_at)}</span>
      <span className="block tf-meta">{formatISTTime(d.created_at)}</span>
    </span>
  );

  const viewAction = (d: UnitDispute) => (
    <RowActions
      menuLabel="Dispute actions"
      actions={[{ key: 'view', label: 'View', icon: ExternalLink, variant: 'primary', onClick: () => setSelectedDispute(d) }]}
    />
  );

  const statCard = (
    filter: string, label: string, value: number, hint: string,
    tone: { text: string; bg: string; ring: string; border: string }, Icon: typeof Shield,
  ) => (
    <button
      type="button"
      onClick={() => openListView(filter)}
      className={`h-full rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 text-left shadow-sm ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
        pageView === 'list' && statusFilter === filter ? `${tone.border} ${tone.ring}` : 'border-gray-100 dark:border-slate-700/60'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="tf-eyebrow tracking-wider">{label}</p>
          {loading
            ? <Skeleton className="mt-2 h-8 w-12" />
            : <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${tone.text}`}>{error && disputes.length === 0 ? '—' : value}</p>}
          <p className="mt-1 tf-meta">{hint}</p>
        </div>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.bg}`}>
          <Icon className={`h-5 w-5 ${tone.text}`} />
        </span>
      </div>
    </button>
  );


  const body = (
      <>
        <div className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {embedded
            ? <h2 className="min-w-0 tf-section-title">Unit Disputes</h2>
            : <h1 className="min-w-0 tf-page-title">Unit Disputes</h1>}
          <div className="flex shrink-0 items-center gap-2">
            {!noDisputesYet && (
            <BillingExportButton
              canExport={canExportDisputes}
              disabled={loading || filteredDisputes.length === 0}
              onClick={() => setShowExportModal(true)}
              hint="Download the filtered disputes (Excel or CSV)"
              compact
            />
            )}
            <ExportFormatModal
              open={showExportModal}
              onClose={() => setShowExportModal(false)}
              title="Export Unit Disputes"
              recordCount={filteredDisputes.length}
              columns={EXPORT_HEADERS}
              columnPrefsKey="unitDisputesExportColumns"
              onExport={handleExport}
            />
            <button
              onClick={reloadDisputes}
              disabled={loading}
              aria-label="Refresh"
              className="tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={() => { if (canFileDispute) setShowFileModal(true); }}
              aria-disabled={!canFileDispute}
              title={!canFileDispute ? "You don't have permission to file disputes" : ''}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-md transition-all ${
                canFileDispute
                  ? 'bg-brand-blue text-white shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0'
                  : 'bg-gray-200 text-gray-500 shadow-none cursor-not-allowed opacity-60'
              }`}
            >
              <Plus className="h-4 w-4" />
              File Dispute
            </button>
          </div>
        </div>
        <p className="mt-1 max-w-3xl tf-body-muted">
          Ask for units back when an interview, assessment, scoring or resume upload failed because of a platform problem. Each request is reviewed within 2&ndash;3 business days.
        </p>
        </div>

        {/* Load failure — shown in every view, so a failed load is never a blank
            screen or fake zero counts. */}
        {error && (
          <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-4 ring-1 ring-destructive-line sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
                <AlertCircle className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-destructive">{error}</p>
            </div>
            <button
              type="button"
              onClick={reloadDisputes}
              disabled={loading}
              className="tf-btn tf-btn-secondary shrink-0 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Retry
            </button>
          </div>
        )}

        {/* Stat cards — clicking one opens the list with that filter */}
        <div className="tf-grid-3 mb-5">
          {statCard('all', 'All Disputes', stats.total, 'Since you started',
            { text: 'text-brand-blue', bg: 'bg-brand-blue/10 ring-brand-blue/15', ring: 'ring-brand-blue/20', border: 'border-brand-blue/40' }, Shield)}
          {statCard('PENDING_REVIEW', 'Under Review', stats.pending, 'Waiting for a decision',
            { text: 'text-brand-orange-deep', bg: 'bg-brand-orange/10 ring-brand-orange/20', ring: 'ring-brand-orange/20', border: 'border-brand-orange/40' }, Clock)}
          {statCard('resolved', 'Decided', stats.resolved, 'Approved or not approved',
            { text: 'text-brand-teal', bg: 'bg-brand-teal/10 ring-brand-teal/15', ring: 'ring-brand-teal/20', border: 'border-brand-teal/40' }, CheckCircle2)}
        </div>

        {pageView === 'list' && (
          <>
        {!noDisputesYet && (
        <BillingFilterBar
          search={searchQuery}
          onSearchChange={setSearchQuery}
          searchLabel="Search disputes"
          searchPlaceholder="Search candidate, email, CID, job, reference"
          selects={[
            { ariaLabel: 'Filter by status', chipLabel: 'Status', value: statusFilter, onChange: setStatusFilter, options: STATUS_OPTIONS },
            { ariaLabel: 'Filter by type', chipLabel: 'Type', value: typeFilter, onChange: setTypeFilter, options: TYPE_OPTIONS },
            { ariaLabel: 'Filter by user', chipLabel: 'Filed by', value: activeUserFilter, onChange: setUserFilter, options: userOptions },
          ]}
          dateFrom={startDate}
          dateTo={endDate}
          onDateFromChange={setStartDate}
          onDateToChange={setEndDate}
          fromLabel="Filed from"
          toLabel="Filed until"
          filterCount={activeFilterCount}
          onClearFilters={clearFilters}
        />
        )}

        {loading && disputes.length === 0 && (
          <div className="tf-panel overflow-hidden">
            {/* Phones / tablets: card-shaped rows like the record cards below lg. */}
            <div className="divide-y divide-gray-100 dark:divide-slate-700/60 lg:hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2 px-4 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-6 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))}
            </div>
            <div className={`divide-y divide-gray-100 ${DESKTOP_TABLE_ONLY}`}>
              {Array.from({ length: 6 }).map((_, r) => (
                <div key={r} className="grid grid-cols-[minmax(220px,2fr)_110px_150px_130px_80px_130px_80px] items-center gap-4 px-4 py-4">
                  <div className="flex items-center gap-3"><Skeleton className="h-9 w-9 rounded-xl" /><div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="ml-auto h-4 w-6" />
                  <Skeleton className="mx-auto h-6 w-24 rounded-full" />
                  <Skeleton className="ml-auto h-7 w-14 rounded-md" />
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && filteredDisputes.length === 0 && (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Shield} badge={hasActiveFilters ? 'search' : undefined} />}
            title={hasActiveFilters ? 'No results match these filters' : 'No disputes'}
            description={hasActiveFilters
              ? 'Nothing matches these filters. Try changing them.'
              : "You haven't asked for any units back. If an interview, assessment, scoring or resume upload failed because of a platform problem, you can file a dispute."}
            action={hasActiveFilters ? { label: 'Clear filters', onClick: clearFilters, variant: 'link' } : undefined}
          >
            {!hasActiveFilters && (
              <button
                onClick={() => { if (canFileDispute) setShowFileModal(true); }}
                aria-disabled={!canFileDispute}
                title={!canFileDispute ? "You don't have permission to file disputes" : ''}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-md transition-all ${
                  canFileDispute ? 'bg-brand-blue text-white shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0' : 'bg-gray-200 text-gray-500 shadow-none cursor-not-allowed opacity-60'
                }`}
              >
                <Plus className="h-4 w-4" />
                File a Dispute
              </button>
            )}
          </IllustratedEmptyState>
        )}

        {!error && filteredDisputes.length > 0 && (
          <KeepHeight settled={!loading} resetKey={`${itemsPerPage}-${filteredDisputes.length}`} className={`tf-card overflow-hidden${loading ? ' tf-table-refreshing' : ''}`} aria-busy={loading || undefined}>
            <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-4 sm:px-6">
              <div>
                <h2 className="tf-row-title">Disputes</h2>
                <p className="tf-meta">
                  Showing {filteredDisputes.length} dispute{filteredDisputes.length !== 1 ? 's' : ''}
                  {hasActiveFilters && ` (of ${disputes.length})`}
                </p>
              </div>
            </div>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full min-w-[900px] tf-premium-table">
                <thead className="bg-white dark:bg-slate-900">
                  <tr className="text-left">
                    <th className="tf-th-cell tf-th w-[34%] min-w-[260px]"><span className="pl-12">Disputed item</span></th>
                    <th className="tf-th-cell tf-th w-[120px]" aria-sort={billingAriaSort(sort, 'date')}>
                      <BillingSortHeader label="Filed on" column="date" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell tf-th">Reason</th>
                    <th className="tf-th-cell tf-th w-[140px]" title="From the activity log">Error came from</th>
                    <th className="tf-th-cell text-right tf-th w-[130px]" aria-sort={billingAriaSort(sort, 'units')}>
                      <BillingSortHeader label="Units" column="units" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-center tf-th w-[140px]" aria-sort={billingAriaSort(sort, 'status')}>
                      <BillingSortHeader label="Status" column="status" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-right tf-th w-[90px] tf-sticky-col">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                  {paginatedDisputes.map(d => (
                    <tr key={d.id} className="transition-colors hover:bg-brand-blue/[0.02]">
                      <td className="tf-td">
                        <div className="flex min-w-0 items-center gap-3">
                          <UnitTypeIcon unitType={d.unit_type} />
                          <div className="min-w-0">
                            <JobLine record={d.record} className="mb-0.5" />
                            <p className="truncate tf-row-title" title={itemTitle(d)}>{itemTitle(d)}</p>
                            {candidateLine(d) && <p className="truncate tf-meta" title={candidateLine(d)}>{candidateLine(d)}</p>}
                            <div className="flex min-w-0 items-center gap-1.5 tf-meta">
                              {hasItemLine(d.record)
                                ? <ItemLine record={d.record} className="min-w-0" />
                                : !d.record?.jd_title && <span className="truncate">Details not available</span>}
                              {d.record?.consumed_at && (
                                <span className="shrink-0 whitespace-nowrap">
                                  {hasItemLine(d.record) || !d.record.jd_title ? '· ' : ''}used {formatDate(d.record.consumed_at)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="tf-td">{filedOnCell(d)}</td>
                      <td className="tf-td"><span className="block truncate tf-body-secondary">{reasonLabel(d.reason)}</span></td>
                      <td className="tf-td">{d.record ? <ErrorOriginBadge origin={d.record.error_origin} /> : <span className="tf-meta">—</span>}</td>
                      <td className="tf-td text-right">{unitsCell(d)}</td>
                      <td className="tf-td text-center"><StatusBadge status={d.status} /></td>
                      <td className="tf-td text-right tf-sticky-col">{viewAction(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <MobileRecordList>
              {paginatedDisputes.map(d => (
                <MobileRecordCard
                  key={d.id}
                  badges={
                    <>
                      <StatusBadge status={d.status} />
                      {d.record && <ErrorOriginBadge origin={d.record.error_origin} />}
                    </>
                  }
                  title={<span className="inline-flex min-w-0 items-center gap-2"><UnitTypeIcon unitType={d.unit_type} className="h-7 w-7" /><span className="truncate">{itemTitle(d)}</span></span>}
                  actions={viewAction(d)}
                  fields={[
                    ...(d.record?.jd_code || d.record?.jd_title ? [{ label: 'Job', value: <JobLine record={d.record} /> }] : []),
                    ...(candidateLine(d) ? [{ label: 'Candidate', value: candidateLine(d) }] : []),
                    ...(hasItemLine(d.record) || !d.record?.jd_title
                      ? [{ label: 'For', value: hasItemLine(d.record) ? <ItemLine record={d.record} /> : '—' }]
                      : []),
                    { label: 'Filed on', value: formatDateTime(d.created_at) },
                    { label: 'Reason', value: reasonLabel(d.reason) },
                    { label: 'Units', value: unitsCell(d) },
                  ]}
                />
              ))}
            </MobileRecordList>
          </KeepHeight>
        )}

        {!error && filteredDisputes.length > 0 && (
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={filteredDisputes.length}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            itemLabel="disputes"
          />
        )}
          </>
        )}

        <AppModal
          open={!!selectedDispute}
          onCancel={() => setSelectedDispute(null)}
          size="md"
          closeButton
          mobileSheet
          icon={<Shield className="h-5 w-5" />}
          title="Dispute details"
          subtitle={selectedDispute ? `${itemTitle(selectedDispute)} · filed ${formatDate(selectedDispute.created_at)}` : undefined}
        >
          {selectedDispute && (
            <div className="space-y-5">
              <DecisionBanner dispute={selectedDispute} />

              {selectedDispute.record ? (
                <DisputeRecordSummary record={selectedDispute.record} title="What was disputed" />
              ) : (
                <div className="rounded-xl border border-gray-100 dark:border-slate-700/60 px-4 py-3 tf-body-secondary">
                  {unitLabel(selectedDispute.unit_type)} · {selectedDispute.units_to_refund} unit{selectedDispute.units_to_refund === 1 ? '' : 's'}.
                  The session details for this older record are no longer available.
                </div>
              )}

              <section className="overflow-hidden rounded-xl border border-gray-100 dark:border-slate-700/60">
                <header className="border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-2.5">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Your request</p>
                </header>
                <dl className="divide-y divide-gray-100 dark:divide-slate-700/60 px-4 py-1.5">
                  <DetailRow label="Reason">{reasonLabel(selectedDispute.reason)}</DetailRow>
                  <DetailRow label="Units asked for">{selectedDispute.units_to_refund}</DetailRow>
                  <DetailRow label="Filed by">
                    {selectedDispute.requested_by_name || '—'}
                    {selectedDispute.requested_by_email && <span className="block tf-meta">{selectedDispute.requested_by_email}</span>}
                  </DetailRow>
                  <DetailRow label="Filed on">{formatDateTime(selectedDispute.created_at)}</DetailRow>
                </dl>
                {selectedDispute.description && (
                  <p className="mx-4 mb-4 whitespace-pre-wrap rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 tf-body ring-1 ring-gray-100 dark:ring-slate-700/60">
                    {selectedDispute.description}
                  </p>
                )}
              </section>

              <div className="flex items-center justify-between gap-3 tf-meta">
                <span>Reference <span className="font-mono">{shortRef(selectedDispute.id)}</span> — quote this if you contact support</span>
                <IconButton bare label="Copy reference"
                  onClick={() => copyRef(selectedDispute.id)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-brand-blue/[0.06] hover:text-brand-blue"
                >
                  <CopyIcon copied={refCopied} className="h-3.5 w-3.5" checkClassName="text-emerald-600" />
                </IconButton>
              </div>
            </div>
          )}
        </AppModal>

        <FileDisputeModal
          open={showFileModal}
          onClose={() => setShowFileModal(false)}
          // Refresh the list now; the modal stays open on its "sent" screen until Done.
          onSubmitted={reloadDisputes}
          disputeStateByRecord={disputeStateByRecord}
          disputesHref={null}
        />
      </>
  );

  if (embedded) return <section ref={rootRef}>{body}</section>;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, canOpenCurrentPlan ? { label: 'Current Plan', href: '/subscription/current-plan' } : { label: 'Current Plan' }, { label: 'Unit Disputes' }]} />
        {!embedded && <PageHelp id="subscription-unit-disputes" summary="Ask for units back when a session failed because of a platform problem." tips={["Units: RU = Resume Upload, RS = Resume Scoring, AS = Assessment, AIU = AI Interview.", "Open the ⋮ menu on the charged item, click \"Request unit refund\", say what went wrong and send. We review it within 2–3 business days.", "If approved, the units go back to your balance and show in Usage History as a balance change."]} guideArticle="subscription-billing" />}
        {body}
      </div>
      </div>
    </main>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="shrink-0 tf-body-secondary">{label}</dt>
      <dd className="min-w-0 text-right tf-row-name break-words">{children}</dd>
    </div>
  );
}

/** The decision in one sentence, with the reviewer's note. */
function DecisionBanner({ dispute }: { dispute: UnitDispute }) {
  const restored = dispute.units_restored ?? 0;
  const label = dispute.record?.unit_label || unitLabel(dispute.unit_type);
  const text =
    dispute.status === 'APPROVED' && restored > 0
      ? `Approved — ${restored} ${label} unit${restored === 1 ? '' : 's'} restored to your pool${dispute.resolved_at ? ` on ${formatDate(dispute.resolved_at)}` : ''}.`
      : dispute.status === 'APPROVED'
        ? `Approved${dispute.resolved_at ? ` on ${formatDate(dispute.resolved_at)}` : ''} — your units are still being restored and will reflect in your balance shortly.`
        : dispute.status === 'REJECTED'
          ? `Not approved${dispute.resolved_at ? ` on ${formatDate(dispute.resolved_at)}` : ''}. No units were returned.`
          : "Under review — we'll decide within 2–3 business days.";
  const tone =
    dispute.status === 'APPROVED' ? 'border-success-line bg-success-subtle/60 text-success-strong'
      : dispute.status === 'REJECTED' ? 'border-destructive-line bg-destructive-subtle/60 text-destructive'
        : 'border-warning-line bg-warning-subtle/60 text-warning-strong';
  return (
    <div className={`rounded-xl border px-4 py-3 ${tone}`}>
      <p className="flex items-center gap-2 text-sm font-semibold"><StatusIcon status={dispute.status} />{text}</p>
      {dispute.resolution_notes && (
        <p className="mt-1.5 text-sm opacity-90"><span className="font-medium">Review note:</span> {dispute.resolution_notes}</p>
      )}
    </div>
  );
}
