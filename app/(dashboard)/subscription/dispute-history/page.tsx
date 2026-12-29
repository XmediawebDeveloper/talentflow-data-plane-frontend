'use client';

import { InfoHint } from '@/components/help/InfoHint';
import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { AlertTriangle, Clock, CheckCircle2, XCircle, Loader2, AlertCircle, Download, ExternalLink, MessageSquare, RefreshCw, Shield, X, HelpCircle } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import api from '@/lib/services/api';
import { billToFromAuth, generateDisputeRecordPDF } from '@/lib/utils/pdfInvoice';
import { useAuth } from '@/lib/hooks/useAuth';
import { formatISTDate, toISODateIST } from '@/lib/utils/dateUtils';
import { showErrorToast } from '@/lib/utils/errorToast';
import ListPagination from '@/components/ListPagination';
import { RowActions } from '@/components/subscription/RowActionsMenu';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { Badge } from '@/components/ui/badge';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useResetPageOnChange } from '@/lib/hooks/useResetPageOnChange';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, pickExportColumns, type ExportFileFormat } from '@/lib/utils/exportUtils';
import BillingFilterBar, {
  BillingExportButton, BillingSortHeader, billingAriaSort, nextBillingSort, restoreBillingSort, sortBillingRows, sortTime, type BillingSort,
} from '@/components/subscription/BillingFilterBar';
import { formatInvoiceAmount as formatAmount } from '@/lib/utils/billingInvoices';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { IllustratedEmptyState, FolderIconIllustration } from '@/components/ui/illustrated-empty-state';

interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

interface DisputeMetadata {
  reason?: string;
  deadline?: string;
  bank_reference?: string;
  customer_claim?: string;
  dispute_status?: string;
  dispute_evidence?: string | null;
  razorpay_dispute_id?: string;
  original_invoice_id?: number | null;
  original_invoice_number?: string;
  [key: string]: unknown;
}

interface DisputeInvoice {
  id: number;
  invoice_number: string;
  invoice_type: string;
  tenant_id: string;
  amount_inr: number;
  tax_amount_inr: number;
  discount_amount_inr: number;
  total_amount_inr: number;
  status: string;
  issue_date: string;
  due_date: string;
  line_items: LineItem[];
  metadata: DisputeMetadata;
  created_at: string;
  reason?: string;
  dispute_status?: string;
  customer_claim?: string;
  deadline?: string;
  payment_method?: string;
  payment_status?: string;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  payment_amount?: number;
  payment_currency?: string;
  paid_at?: string;
}

interface DisputeStats {
  total_disputes: number;
  total_amount: number;
  open_count: number;
  resolved_count: number;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'open', label: 'Open (all)' },
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
];

/* One status rule for the filter dropdown and the Open / Resolved cards that
   open it, so a card's count always equals the rows its list shows. "Open"
   and "Resolved" each gather their in-flight / settled statuses; any other
   option matches its own status. VOID used to count on the Resolved card but
   was never matched by the Resolved filter (nor offered in the dropdown), so
   it is left out of both. */
const DISPUTE_STATUS_GROUPS: Record<string, string[]> = {
  open: ['open', 'pending', 'under_review'],
  resolved: ['won', 'lost', 'resolved', 'rejected'],
};
const getDisputeStatus = (d: DisputeInvoice) => (d.metadata?.dispute_status || d.dispute_status || d.status || '').toLowerCase();
const matchesDisputeStatus = (d: DisputeInvoice, filter: string) => {
  const s = getDisputeStatus(d);
  return s === filter.toLowerCase() || !!DISPUTE_STATUS_GROUPS[filter]?.includes(s);
};

/* Status → label / badge / icon, so raw strings ("Under_review", "WON") never
   show. Unknown statuses fall back to a muted badge with a neutral icon. */
const DISPUTE_STATUS_META: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'muted'; Icon: typeof Clock }> = {
  open: { label: 'Open', variant: 'warning', Icon: Clock },
  pending: { label: 'Pending', variant: 'warning', Icon: Clock },
  under_review: { label: 'Under review', variant: 'warning', Icon: Clock },
  won: { label: 'Won', variant: 'success', Icon: CheckCircle2 },
  resolved: { label: 'Resolved', variant: 'success', Icon: CheckCircle2 },
  lost: { label: 'Lost', variant: 'destructive', Icon: XCircle },
  rejected: { label: 'Rejected', variant: 'destructive', Icon: XCircle },
};
const getDisputeStatusMeta = (status?: string | null) => {
  const s = (status || '').toLowerCase();
  return DISPUTE_STATUS_META[s] ?? {
    label: s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '-',
    variant: 'muted' as const,
    Icon: HelpCircle,
  };
};
function DisputeStatusBadge({ status, className = '' }: { status?: string | null; className?: string }) {
  const { label, variant, Icon } = getDisputeStatusMeta(status);
  return (
    <Badge variant={variant} className={className}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Badge>
  );
}

/* Response deadline, tinted while the dispute is still open:
   overdue = destructive, due within 3 days = warning. */
const getDeadline = (d: DisputeInvoice) => d.metadata?.deadline || d.deadline || null;
function DeadlineText({ dispute }: { dispute: DisputeInvoice }) {
  const raw = getDeadline(dispute);
  if (!raw) return <span className="tf-meta">-</span>;
  const dueDay = toISODateIST(raw);
  const today = toISODateIST(new Date().toISOString());
  const daysLeft = dueDay && today ? Math.round((Date.parse(dueDay) - Date.parse(today)) / 86_400_000) : null;
  const isOpen = !!DISPUTE_STATUS_GROUPS.open.includes(getDisputeStatus(dispute));
  const tone = !isOpen || daysLeft === null ? 'tf-body'
    : daysLeft < 0 ? 'font-semibold text-destructive'
      : daysLeft <= 3 ? 'font-semibold text-warning-strong'
        : 'tf-body';
  const hint = !isOpen || daysLeft === null ? ''
    : daysLeft < 0 ? 'Overdue'
      : daysLeft === 0 ? 'Due today'
        : daysLeft <= 3 ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
          : '';
  return (
    <span className={`whitespace-nowrap text-sm ${tone}`}>
      {formatISTDate(raw)}
      {hint && <span className="ml-1 text-xs">({hint})</span>}
    </span>
  );
}

// A restored date filter must be '' or 'YYYY-MM-DD' — anything else is dropped.
const isDateValue = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

const EXPORT_HEADERS = ['Dispute #', 'Date', 'Deadline', 'Original Invoice', 'Reason', 'Customer Claim', 'Amount', 'Status', 'Bank Reference'];

const DISPUTE_SORT_KEYS = ['date', 'deadline', 'amount', 'status'] as const;
type DisputeSortKey = (typeof DISPUTE_SORT_KEYS)[number];

export default function DisputeHistoryPage() {
  const { user, tenant, isTenantAdmin, hasPermissionCode } = useAuth();
  // Downloading a record and the Excel/CSV export are exports (2026-11-10): Billing Access (usage:export).
  const canExportBilling = isTenantAdmin || hasPermissionCode('usage:export');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [disputes, setDisputes] = useState<DisputeInvoice[]>([]);
  const [stats, setStats] = useState<DisputeStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDispute, setSelectedDispute] = useState<DisputeInvoice | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sort, setSort] = useState<BillingSort<DisputeSortKey>>(null);
  const toggleSort = (key: DisputeSortKey) => { setSort(prev => nextBillingSort(prev, key)); setCurrentPage(1); };

  // Records first: the list opens straight away; the stat cards above it act
  // as quick filters. (A saved 'cards' view from before is not restored.)
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');

  const openListView = (filter: string) => {
    setStatusFilter(filter);
    setPageView('list');
  };

  // Persist/restore list view state + scroll position across navigation.
  // Re-detect the scroll container when the two-step view flips.
  const rootRef = useScrollRestoration<HTMLElement>('sub-dispute-history', !loading, [pageView]);
  const listStateRestored = useListStatePersistence(
    'sub-dispute-history',
    { pageView, statusFilter, searchQuery, startDate, endDate, currentPage, itemsPerPage, sort },
    (s) => {
      if (s.pageView === 'list') setPageView(s.pageView);
      if (STATUS_OPTIONS.some(o => o.value === s.statusFilter)) setStatusFilter(s.statusFilter as string);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (isDateValue(s.startDate)) setStartDate(s.startDate);
      if (isDateValue(s.endDate)) setEndDate(s.endDate);
      if (isPositiveInt(s.currentPage)) setCurrentPage(s.currentPage);
      if (isPositiveInt(s.itemsPerPage)) setItemsPerPage(s.itemsPerPage);
      const savedSort = restoreBillingSort(s.sort, DISPUTE_SORT_KEYS);
      if (savedSort) setSort(savedSort);
    },
  );

  // Reset to page 1 when filters change
  useResetPageOnChange([searchQuery, statusFilter, startDate, endDate], () => setCurrentPage(1), listStateRestored);

  const fetchDisputeData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch dispute invoices from backend proxy (which calls Admin API).
      // The api client adds the token and refreshes it on a 401.
      const disputeResponse = await api.get('/billing/invoices/disputes');
      const disputeResult = disputeResponse.data;
      const disputeData = disputeResult.data?.invoices || [];
      setDisputes(disputeData);

      const openDisputes = disputeData.filter((d: DisputeInvoice) => matchesDisputeStatus(d, 'open'));
      const resolvedDisputes = disputeData.filter((d: DisputeInvoice) => matchesDisputeStatus(d, 'resolved'));
      // Only disputes still open are money at stake — won / lost / closed ones aren't.
      const totalAmount = openDisputes.reduce((sum: number, d: DisputeInvoice) => sum + (d.total_amount_inr || 0), 0);

      setStats({
        total_disputes: disputeData.length,
        total_amount: totalAmount,
        open_count: openDisputes.length,
        resolved_count: resolvedDisputes.length,
      });
    } catch (err) {
      console.error('[DisputeHistory] Error:', err);
      setError('Failed to load dispute history. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    fetchDisputeData();
  }, []);

  // Filter disputes based on search, status, and date range
  // Sorted after filtering — the table, the pages and the export all follow the sort.
  const filteredDisputes = useMemo(() => {
    // Trimmed, case-insensitive; matches what the row shows (dispute #, original invoice, reason / description).
    const q = searchQuery.trim().toLowerCase();
    const matching = disputes.filter(inv => {
      const matchesSearch = q === '' || [
        inv.invoice_number, inv.metadata?.original_invoice_number, inv.metadata?.reason, inv.reason, inv.line_items?.[0]?.description,
      ].some(v => (v || '').toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'all' || matchesDisputeStatus(inv, statusFilter);

      // Compared as IST calendar days; a row with no date is left out once a bound is set.
      const itemDay = toISODateIST(inv.issue_date);
      const matchesDate = (!startDate || (!!itemDay && itemDay >= startDate))
        && (!endDate || (!!itemDay && itemDay <= endDate));

      return matchesSearch && matchesStatus && matchesDate;
    });
    return sortBillingRows(matching, sort, {
      date: d => sortTime(d.issue_date),
      deadline: d => sortTime(getDeadline(d)),
      amount: d => Math.abs(d.total_amount_inr || 0),
      status: d => getDisputeStatusMeta(getDisputeStatus(d)).label,
    });
  }, [disputes, searchQuery, statusFilter, startDate, endDate, sort]);

  const paginatedDisputes = useMemo(
    () => filteredDisputes.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage),
    [filteredDisputes, currentPage, itemsPerPage]
  );

  const handleDownloadDispute = async (inv: DisputeInvoice) => {
    setDownloadingId(inv.id);
    try {
      await generateDisputeRecordPDF(inv, billToFromAuth(user, tenant));
    } catch (error) {
      console.error('PDF generation failed:', error);
      showErrorToast(error, "Couldn't download the dispute record", { retry: () => handleDownloadDispute(inv) });
    } finally {
      setDownloadingId(null);
    }
  };

  // Export filtered data — runs from the CSV / Excel format picker
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const allRows = filteredDisputes.map(d => [
      d.invoice_number || '',
      formatISTDate(d.issue_date),
      formatISTDate(d.metadata?.deadline || d.deadline || null),
      d.metadata?.original_invoice_number || '',
      d.metadata?.reason || d.reason || d.line_items?.[0]?.description || '',
      d.metadata?.customer_claim || d.customer_claim || '',
      (d.total_amount_inr || 0).toFixed(2),
      getDisputeStatus(d) ? getDisputeStatusMeta(getDisputeStatus(d)).label : '',
      d.metadata?.bank_reference || '',
    ]);

    const { headers, rows } = pickExportColumns(EXPORT_HEADERS, allRows, picked);
    await exportRows(format, headers, rows, `dispute-history-${new Date().toISOString().split('T')[0]}`, {
      sheetName: 'Payment Disputes',
    });
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const activeFilterCount = [searchQuery.trim() !== '', statusFilter !== 'all', startDate !== '', endDate !== ''].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  // No disputes at all and nothing narrowing the list: hide the filters and Export, show only the empty state.
  const noDisputesYet = !loading && !error && disputes.length === 0 && !hasActiveFilters;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Current Plan', href: '/subscription/current-plan' }, { label: 'Payment Disputes' }]} />
        <PageHelp id="subscription-payment-disputes" summary="A read-only record of chargebacks and payment disputes raised against your account, and their status." tips={["Nothing is filed from this page. If you have a concern about a payment, contact support.", "For units used by a failed interview or assessment, use Unit Disputes instead."]} guideArticle="subscription-billing" />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="tf-page-title">Payment Disputes</h1>
            <p className="mt-1 tf-body-muted">
              Track chargebacks and payment disputes raised against your account, monitor deadlines, and download dispute records.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!noDisputesYet && (
            <BillingExportButton
              canExport={canExportBilling}
              disabled={loading || filteredDisputes.length === 0}
              onClick={() => setShowExportModal(true)}
              hint="Download the filtered disputes (Excel or CSV)"
            />
            )}
            <ExportFormatModal
              open={showExportModal}
              onClose={() => setShowExportModal(false)}
              title="Export Payment Disputes"
              recordCount={filteredDisputes.length}
              columns={EXPORT_HEADERS}
              columnPrefsKey="disputeHistoryExportColumns"
              onExport={handleExport}
            />
            <button
              onClick={fetchDisputeData}
              disabled={loading}
              className="tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Load failure — shown in every view, so a failed load is never a blank
            screen or a fake "no disputes". */}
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
              onClick={fetchDisputeData}
              disabled={loading}
              className="tf-btn tf-btn-secondary shrink-0 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Retry
            </button>
          </div>
        )}

        {/* First load: card-shaped placeholders so the cards don't pop in above the list. */}
        {!stats && loading && (
          <div className="tf-grid-3 mb-5" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-900 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-7 w-20" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Stats Cards — clicking a card drills into the dispute list with the matching filter applied */}
        {stats && (
          <div className="tf-grid-3 mb-5">
            <button
              type="button"
              onClick={() => openListView('open')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-orange/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'open' ? 'border-brand-orange/40 ring-brand-orange/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-orange/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Open Disputes Amount</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-orange-deep">{formatAmount(stats.total_amount)}</p>
                  <p className="mt-1 tf-meta">{stats.open_count} open of {stats.total_disputes} dispute{stats.total_disputes !== 1 ? 's' : ''}</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/15 shadow-sm shadow-brand-orange/10">
                  <AlertTriangle className="h-5 w-5 text-brand-orange-deep" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('open')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-orange/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'open' ? 'border-brand-orange/40 ring-brand-orange/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-orange/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider inline-flex items-center gap-1">Open Disputes <InfoHint text="Chargebacks still being decided by the bank or payment provider." /></p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-orange-deep">{stats.open_count}</p>
                  <p className="mt-1 tf-meta">Under review</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/20 shadow-sm shadow-brand-orange/10">
                  <Clock className="h-5 w-5 text-brand-orange-deep" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('resolved')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-teal/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'resolved' ? 'border-brand-teal/40 ring-brand-teal/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-teal/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Resolved</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-teal">{stats.resolved_count}</p>
                  <p className="mt-1 tf-meta">Completed disputes</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 ring-1 ring-brand-teal/15 shadow-sm shadow-brand-teal/10">
                  <CheckCircle2 className="h-5 w-5 text-brand-teal" />
                </span>
              </div>
            </button>
          </div>
        )}

        {pageView === 'list' && (
          <>
        {!noDisputesYet && (
        <BillingFilterBar
          search={searchQuery}
          onSearchChange={setSearchQuery}
          searchLabel="Search disputes"
          searchPlaceholder="Search dispute #, original invoice, reason"
          selects={[{ ariaLabel: 'Filter by status', chipLabel: 'Status', value: statusFilter, onChange: setStatusFilter, options: STATUS_OPTIONS }]}
          dateFrom={startDate}
          dateTo={endDate}
          onDateFromChange={setStartDate}
          onDateToChange={setEndDate}
          filterCount={activeFilterCount}
          onClearFilters={clearFilters}
        />
        )}

        {/* Loading State — mirrors the disputes table columns (Dispute #, Date, Original Invoice, Reason, Amount, Status, Actions) */}
        {loading && disputes.length === 0 && (
          <div className="overflow-hidden tf-card-soft">
            <div className="border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-3.5 sm:px-6">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="mt-1.5 h-3 w-32" />
            </div>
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
            <div className={`overflow-x-auto ${DESKTOP_TABLE_ONLY}`}>
              <div className="min-w-[920px]">
                <div className="grid grid-cols-[160px_110px_150px_150px_180px_110px_120px_140px] gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/80 dark:bg-slate-800/50 px-4 py-3.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="ml-auto h-3 w-16" />
                  <Skeleton className="mx-auto h-3 w-14" />
                  <Skeleton className="ml-auto h-3 w-16" />
                </div>
                <div className="divide-y divide-gray-100">
                  {Array.from({ length: 6 }).map((_, r) => (
                    <div key={r} className="grid grid-cols-[160px_110px_150px_150px_180px_110px_120px_140px] items-center gap-4 px-4 py-4">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="ml-auto h-4 w-16" />
                      <Skeleton className="mx-auto h-6 w-20 rounded-full" />
                      <div className="ml-auto flex items-center gap-1.5">
                        <Skeleton className="h-7 w-14 rounded-md" />
                        <Skeleton className="h-7 w-7 rounded-md" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && filteredDisputes.length === 0 && (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Shield} badge={hasActiveFilters ? 'search' : undefined} />}
            title={hasActiveFilters ? 'No results match these filters' : 'No Disputes'}
            description={hasActiveFilters
              ? 'No disputes match your filter criteria. Try adjusting your filters.'
              : 'Great news! You have no payment disputes. Disputes will appear here if any payment issues are raised.'}
            action={hasActiveFilters ? { label: 'Clear filters', onClick: clearFilters, variant: 'link' } : undefined}
          >
            {!hasActiveFilters && (
              <div className="mx-auto flex max-w-md items-start gap-3 rounded-xl border border-brand-cyan/20 bg-brand-cyan/[0.05] px-4 py-3 text-left">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-cyan/15 text-brand-cyan">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <p className="tf-body">
                  <span className="font-semibold text-gray-900 dark:text-slate-50">Need help?</span> If you have concerns about a payment, please{' '}
                  <Link href="/support-tickets" className="font-medium text-brand-blue hover:underline">contact our support team</Link>.
                </p>
              </div>
            )}
          </IllustratedEmptyState>
        )}

        {!error && filteredDisputes.length > 0 && (
          <KeepHeight settled={!loading} resetKey={`${itemsPerPage}-${filteredDisputes.length}`} className={`overflow-hidden tf-card${loading ? ' tf-table-refreshing' : ''}`} aria-busy={loading || undefined}>
            <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-3.5 sm:px-6">
              <div>
                <h2 className="tf-row-title">Disputes</h2>
                <p className="tf-meta">
                  Showing {filteredDisputes.length} dispute{filteredDisputes.length !== 1 ? 's' : ''}
                  {hasActiveFilters && ` (filtered from ${disputes.length})`}
                </p>
              </div>
            </div>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full min-w-[920px] tf-premium-table">
                <thead className="bg-white dark:bg-slate-900">
                  <tr className="text-left">
                    <th className="tf-th-cell tf-th w-[160px]">Dispute #</th>
                    <th className="tf-th-cell tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'date')}>
                      <BillingSortHeader label="Date" column="date" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell tf-th w-[150px]" aria-sort={billingAriaSort(sort, 'deadline')}>
                      <BillingSortHeader label="Deadline" column="deadline" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell tf-th w-[150px]">Original Invoice</th>
                    <th className="tf-th-cell tf-th w-[180px]">Reason</th>
                    <th className="tf-th-cell text-right tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'amount')}>
                      <BillingSortHeader label="Amount" column="amount" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-center tf-th w-[120px]" aria-sort={billingAriaSort(sort, 'status')}>
                      <BillingSortHeader label="Status" column="status" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-right tf-th w-[140px] tf-sticky-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedDisputes.map((dispute) => (
                    <tr key={dispute.id}>
                      <td className="tf-td">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/15">
                            <AlertTriangle className="h-4 w-4 text-brand-orange-deep" />
                          </span>
                          <span className="min-w-0 truncate tf-row-title" title={dispute.invoice_number || ''}>
                            {dispute.invoice_number || '-'}
                          </span>
                        </div>
                      </td>
                      <td className="tf-td whitespace-nowrap tf-body">
                        {formatISTDate(dispute.issue_date)}
                      </td>
                      <td className="tf-td">
                        <DeadlineText dispute={dispute} />
                      </td>
                      <td className="tf-td">
                        <div className="truncate font-mono tf-body" title={dispute.metadata?.original_invoice_number || ''}>
                          {dispute.metadata?.original_invoice_number || '-'}
                        </div>
                      </td>
                      <td className="tf-td">
                        <div className="truncate tf-body-secondary" title={dispute.metadata?.reason || dispute.reason || dispute.line_items?.[0]?.description || ''}>
                          {dispute.metadata?.reason || dispute.reason || dispute.line_items?.[0]?.description || '-'}
                        </div>
                      </td>
                      <td className="tf-td text-right">
                        <span className="text-sm font-semibold text-brand-orange-deep">
                          {formatAmount(dispute.total_amount_inr || 0)}
                        </span>
                      </td>
                      <td className="tf-td text-center">
                        <DisputeStatusBadge status={getDisputeStatus(dispute)} />
                      </td>
                      <td className="tf-td text-right tf-sticky-col">
                        <RowActions
                          menuLabel="Dispute actions"
                          actions={[
                            { key: 'view', label: 'View', icon: ExternalLink, variant: 'primary', onClick: () => setSelectedDispute(dispute) },
                            ...(canExportBilling ? [{ key: 'download', label: 'Download Record', icon: Download, loading: downloadingId === dispute.id, onClick: () => handleDownloadDispute(dispute) }] : []),
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <MobileRecordList>
              {paginatedDisputes.map((dispute) => (
                <MobileRecordCard
                  key={dispute.id}
                  badges={
                    <DisputeStatusBadge status={getDisputeStatus(dispute)} className="shrink-0" />
                  }
                  title={dispute.invoice_number || '-'}
                  actions={
                    <RowActions
                      menuLabel="Dispute actions"
                      actions={[
                        { key: 'view', label: 'View', icon: ExternalLink, variant: 'primary', onClick: () => setSelectedDispute(dispute) },
                        ...(canExportBilling ? [{ key: 'download', label: 'Download Record', icon: Download, loading: downloadingId === dispute.id, onClick: () => handleDownloadDispute(dispute) }] : []),
                      ]}
                    />
                  }
                  meta={[{ icon: <MessageSquare className="h-3.5 w-3.5" />, label: dispute.metadata?.reason || dispute.reason || dispute.line_items?.[0]?.description || '-' }]}
                  fields={[
                    { label: 'Date', value: formatISTDate(dispute.issue_date) },
                    { label: 'Deadline', value: <DeadlineText dispute={dispute} /> },
                    { label: 'Original Invoice', value: <span className="font-mono">{dispute.metadata?.original_invoice_number || '-'}</span> },
                    { label: 'Amount', value: <span className="font-semibold text-brand-orange-deep">{formatAmount(dispute.total_amount_inr || 0)}</span> },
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

        {selectedDispute && (
          <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm max-sm:items-end max-sm:p-0">
            <div className="max-h-[90dvh] flex flex-col w-full max-w-[95vw] sm:max-w-2xl overflow-hidden rounded-2xl border border-white/40 bg-white dark:bg-slate-900 shadow-2xl ring-1 ring-black/5 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
              <div className="flex-shrink-0 relative overflow-hidden bg-brand-blue px-5 py-4 text-white sm:px-6">
                <div className="pointer-events-none absolute -top-10 right-0 h-32 w-32 rounded-full bg-white/10 blur-3xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15">
                      <AlertTriangle className="h-5 w-5 text-white" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">Dispute Details</h2>
                      <p className="mt-0.5 break-all font-mono text-sm text-white/75">{selectedDispute.invoice_number}</p>
                    </div>
                  </div>
                  <IconButton bare label="Close"
                    onClick={() => setSelectedDispute(null)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/15"
                  >
                    <X className="h-5 w-5" />
                  </IconButton>
                </div>
              </div>
              <div className="flex-1 min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
                <div className="tf-grid-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Issue Date</p>
                    <p className="mt-1 tf-row-title">{formatISTDate(selectedDispute.issue_date)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Deadline</p>
                    <p className="mt-1 tf-row-title">{formatISTDate(selectedDispute.metadata?.deadline || selectedDispute.deadline || null)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Dispute Status</p>
                    <DisputeStatusBadge status={getDisputeStatus(selectedDispute)} className="mt-1" />
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Original Invoice</p>
                    <p className="mt-1 break-all font-mono tf-row-title">{selectedDispute.metadata?.original_invoice_number || '-'}</p>
                  </div>
                  {selectedDispute.payment_method && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                      <p className="tf-micro-hint uppercase tracking-wider">Payment Method</p>
                      <p className="mt-1 tf-row-title capitalize">{selectedDispute.payment_method}</p>
                    </div>
                  )}
                  {selectedDispute.paid_at && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                      <p className="tf-micro-hint uppercase tracking-wider">Paid At</p>
                      <p className="mt-1 tf-row-title">{formatISTDate(selectedDispute.paid_at)}</p>
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02]">
                  <div className="border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-2.5">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Dispute Details</p>
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <span className="tf-body-secondary">Description</span>
                      <span className="text-right tf-row-name">{selectedDispute.line_items?.[0]?.description || '-'}</span>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <span className="tf-body-secondary">Reason</span>
                      <span className="text-right tf-row-name">{selectedDispute.metadata?.reason || selectedDispute.reason || '-'}</span>
                    </div>
                    {(selectedDispute.metadata?.customer_claim || selectedDispute.customer_claim) && (
                      <div className="flex items-start justify-between gap-4">
                        <span className="tf-body-secondary">Customer Claim</span>
                        <span className="max-w-xs text-right tf-row-name">{selectedDispute.metadata?.customer_claim || selectedDispute.customer_claim}</span>
                      </div>
                    )}
                    {selectedDispute.metadata?.bank_reference && (
                      <div className="flex items-start justify-between gap-4">
                        <span className="tf-body-secondary">Bank Reference</span>
                        <span className="break-all text-right font-mono tf-row-name">{selectedDispute.metadata.bank_reference}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-xl bg-brand-orange p-4 text-white shadow-md shadow-brand-orange/20 ring-1 ring-white/10">
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/15 blur-3xl" />
                  <div className="relative flex items-center justify-between">
                    <span className="text-base font-semibold">Disputed Amount</span>
                    <span className="text-2xl font-bold">
                      {formatAmount(selectedDispute.total_amount_inr || 0)}
                    </span>
                  </div>
                </div>

                {selectedDispute.metadata?.razorpay_dispute_id && (
                  <div className="rounded-xl border border-brand-cyan/20 bg-brand-cyan/[0.05] p-4">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-brand-cyan">Razorpay Dispute ID</p>
                    <p className="mt-1 break-all font-mono tf-body">{selectedDispute.metadata.razorpay_dispute_id}</p>
                  </div>
                )}

                <div className="flex items-start gap-3 rounded-xl border border-brand-orange/20 bg-brand-orange/5 p-4 ring-1 ring-brand-orange/10">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/20">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-brand-orange-deep">Need Assistance?</p>
                    <p className="mt-0.5 tf-body">
                      If you have questions about this dispute, please{' '}
                      <Link href="/support-tickets" className="font-medium text-brand-blue hover:underline">contact our support team</Link>{' '}
                      for assistance.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:gap-3">
                  <button
                    onClick={() => handleDownloadDispute(selectedDispute)}
                    disabled={downloadingId === selectedDispute.id || !canExportBilling}
                    title={canExportBilling ? undefined : "Your role can't download billing records"}
                    className="tf-btn tf-btn-primary flex flex-1 rounded-xl bg-brand-blue px-4 py-2.5 text-sm shadow-md shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0 disabled:translate-y-0 disabled:opacity-70 whitespace-normal hover:bg-brand-blue"
                  >
                    {downloadingId === selectedDispute.id ? (
                      <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Generating PDF...</>
                    ) : (
                      <><Download className="h-4 w-4" /> Download Record</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div></ModalA11y>
        )}
      </div>
      </div>
    </main>
  );
}
