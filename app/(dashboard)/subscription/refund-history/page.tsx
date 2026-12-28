'use client';

import { InfoHint } from '@/components/help/InfoHint';
import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { RotateCcw, Download, Loader2, AlertCircle, CheckCircle2, Clock, XCircle, RefreshCw, ExternalLink, Sparkles, X, HelpCircle, Calendar } from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import api from '@/lib/services/api';
import { billToFromAuth, generateRefundReceiptPDF } from '@/lib/utils/pdfInvoice';
import { formatISTDate, toISODateIST } from '@/lib/utils/dateUtils';
import { showErrorToast } from '@/lib/utils/errorToast';
import { useAuth } from '@/lib/hooks/useAuth';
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

interface RefundMetadata {
  reason?: string;
  notes?: string;
  processed_by?: string;
  refund_method?: string;
  razorpay_refund_id?: string | null;
  refund_percentage?: number;
  original_invoice_id?: number | null;
  original_invoice_number?: string;
  [key: string]: unknown;
}

interface RefundInvoice {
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
  metadata: RefundMetadata;
  created_at: string;
  payment_method?: string;
  payment_status?: string;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  payment_amount?: number;
  payment_currency?: string;
  paid_at?: string;
}

interface RefundStats {
  total_refunds: number;
  total_amount: number;
  completed_count: number;
  pending_count: number;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'failed', label: 'Failed' },
  { value: 'rejected', label: 'Rejected' },
];

/* One status rule for the filter dropdown and the stat cards that open it.
   "Completed" gathers every settled spelling; every other option (Pending,
   Processing, …) is its own status, as the dropdown lists them separately. */
const COMPLETED_REFUND_STATUSES = ['paid', 'refunded', 'completed', 'success'];
const matchesRefundStatus = (status: string, filter: string) => {
  const s = status.toLowerCase();
  return filter === 'completed' ? COMPLETED_REFUND_STATUSES.includes(s) : s === filter.toLowerCase();
};

/* Status → label / badge / icon, so raw strings ("REFUNDED", "under_review")
   never show. Unknown statuses fall back to a muted badge with a neutral icon. */
const REFUND_STATUS_META: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'info' | 'muted'; Icon: typeof Clock }> = {
  // Refunded = money returned: neutral info, as on Billing History (never an error).
  refunded: { label: 'Refunded', variant: 'info', Icon: RotateCcw },
  completed: { label: 'Completed', variant: 'success', Icon: CheckCircle2 },
  success: { label: 'Completed', variant: 'success', Icon: CheckCircle2 },
  paid: { label: 'Completed', variant: 'success', Icon: CheckCircle2 },
  pending: { label: 'Pending', variant: 'warning', Icon: Clock },
  processing: { label: 'Processing', variant: 'warning', Icon: Clock },
  failed: { label: 'Failed', variant: 'destructive', Icon: XCircle },
  rejected: { label: 'Rejected', variant: 'destructive', Icon: XCircle },
};
const getRefundStatusMeta = (status?: string | null) => {
  const s = (status || '').toLowerCase();
  return REFUND_STATUS_META[s] ?? {
    label: s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '-',
    variant: 'muted' as const,
    Icon: HelpCircle,
  };
};
function RefundStatusBadge({ status, className = '' }: { status?: string | null; className?: string }) {
  const { label, variant, Icon } = getRefundStatusMeta(status);
  return (
    <Badge variant={variant} className={className}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </Badge>
  );
}

// A restored date filter must be '' or 'YYYY-MM-DD' — anything else is dropped.
const isDateValue = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

const EXPORT_HEADERS = ['Refund #', 'Date', 'Original Invoice', 'Reason', 'Amount', 'Status', 'Refund Method', 'Processed By'];

const REFUND_SORT_KEYS = ['date', 'amount', 'status'] as const;
type RefundSortKey = (typeof REFUND_SORT_KEYS)[number];

export default function RefundHistoryPage() {
  const { user, tenant, isTenantAdmin, hasPermissionCode } = useAuth();
  // Same export gate as Billing History / Payment Disputes (usage:export).
  const canExportRefundHistory = isTenantAdmin || hasPermissionCode('usage:export');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [refunds, setRefunds] = useState<RefundInvoice[]>([]);
  const [stats, setStats] = useState<RefundStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedRefund, setSelectedRefund] = useState<RefundInvoice | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sort, setSort] = useState<BillingSort<RefundSortKey>>(null);
  const toggleSort = (key: RefundSortKey) => { setSort(prev => nextBillingSort(prev, key)); setCurrentPage(1); };

  // Records first: the list opens straight away; the stat cards above it act
  // as quick filters. (A saved 'cards' view from before is not restored.)
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');

  const openListView = (filter: string) => {
    setStatusFilter(filter);
    setPageView('list');
  };

  // Persist/restore list view state + scroll position across navigation.
  // Re-detect the scroll container when the two-step view flips.
  const rootRef = useScrollRestoration<HTMLElement>('sub-refund-history', !loading, [pageView]);
  const listStateRestored = useListStatePersistence(
    'sub-refund-history',
    { pageView, statusFilter, searchQuery, startDate, endDate, currentPage, itemsPerPage, sort },
    (s) => {
      if (s.pageView === 'list') setPageView(s.pageView);
      if (STATUS_OPTIONS.some(o => o.value === s.statusFilter)) setStatusFilter(s.statusFilter as string);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (isDateValue(s.startDate)) setStartDate(s.startDate);
      if (isDateValue(s.endDate)) setEndDate(s.endDate);
      if (isPositiveInt(s.currentPage)) setCurrentPage(s.currentPage);
      if (isPositiveInt(s.itemsPerPage)) setItemsPerPage(s.itemsPerPage);
      const savedSort = restoreBillingSort(s.sort, REFUND_SORT_KEYS);
      if (savedSort) setSort(savedSort);
    },
  );

  useEffect(() => {
    fetchRefundData();
  }, []);

  // Reset to page 1 when filters change
  useResetPageOnChange([searchQuery, statusFilter, startDate, endDate], () => setCurrentPage(1), listStateRestored);

  const fetchRefundData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch refund invoices from backend proxy (which calls Admin API).
      // The api client adds the token and refreshes it on a 401.
      const refundResponse = await api.get('/billing/invoices/refunds');
      const refundResult = refundResponse.data;
      const refundData = refundResult.data?.invoices || [];
      setRefunds(refundData);

      // Calculate stats from refunds — with the same rule as the status filter
      // each card opens (`matchesRefundStatus`), so a card's count always
      // equals the rows its list shows. The cards used to leave SUCCESS out of
      // Completed and fold PROCESSING into Pending, which the filter (with its
      // own Processing option) didn't.
      const completedRefunds = refundData.filter((r: RefundInvoice) => matchesRefundStatus(r.status, 'completed'));
      const pendingRefunds = refundData.filter((r: RefundInvoice) => matchesRefundStatus(r.status, 'pending'));
      // Only money actually refunded counts — pending / failed / rejected don't.
      const totalAmount = completedRefunds.reduce((sum: number, r: RefundInvoice) => sum + Math.abs(r.total_amount_inr || 0), 0);

      setStats({
        total_refunds: refundData.length,
        total_amount: totalAmount,
        completed_count: completedRefunds.length,
        pending_count: pendingRefunds.length,
      });
    } catch (err) {
      console.error('[RefundHistory] Error:', err);
      setError('Failed to load refund history. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Filter refunds based on search, status, and date range
  // Sorted after filtering — the table, the pages and the export all follow the sort.
  const filteredRefunds = useMemo(() => {
    // Trimmed, case-insensitive; matches what the row shows (refund #, original invoice, reason / description).
    const q = searchQuery.trim().toLowerCase();
    const matching = refunds.filter(inv => {
      const matchesSearch = q === '' || [
        inv.invoice_number, inv.metadata?.original_invoice_number, inv.metadata?.reason, inv.line_items?.[0]?.description,
      ].some(v => (v || '').toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'all' || matchesRefundStatus(inv.status, statusFilter);

      // Compared as IST calendar days; a row with no date is left out once a bound is set.
      const itemDay = toISODateIST(inv.issue_date);
      const matchesDate = (!startDate || (!!itemDay && itemDay >= startDate))
        && (!endDate || (!!itemDay && itemDay <= endDate));

      return matchesSearch && matchesStatus && matchesDate;
    });
    return sortBillingRows(matching, sort, {
      date: r => sortTime(r.issue_date),
      amount: r => Math.abs(r.total_amount_inr || 0),
      status: r => getRefundStatusMeta(r.status).label,
    });
  }, [refunds, searchQuery, statusFilter, startDate, endDate, sort]);

  const paginatedRefunds = useMemo(
    () => filteredRefunds.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage),
    [filteredRefunds, currentPage, itemsPerPage]
  );

  const handleDownloadRefund = async (inv: RefundInvoice) => {
    setDownloadingId(inv.id);
    try {
      await generateRefundReceiptPDF(inv, billToFromAuth(user, tenant));
    } catch (error) {
      console.error('PDF generation failed:', error);
      showErrorToast(error, "Couldn't download the refund receipt", { retry: () => handleDownloadRefund(inv) });
    } finally {
      setDownloadingId(null);
    }
  };

  // Export filtered data — runs from the CSV / Excel format picker
  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const allRows = filteredRefunds.map(r => [
      r.invoice_number || '',
      formatISTDate(r.issue_date),
      r.metadata?.original_invoice_number || '',
      r.metadata?.reason || r.line_items?.[0]?.description || '',
      Math.abs(r.total_amount_inr || 0).toFixed(2),
      r.status ? getRefundStatusMeta(r.status).label : '',
      r.metadata?.refund_method || '',
      r.metadata?.processed_by || '',
    ]);

    const { headers, rows } = pickExportColumns(EXPORT_HEADERS, allRows, picked);
    await exportRows(format, headers, rows, `refund-history-${new Date().toISOString().split('T')[0]}`, {
      sheetName: 'Refund History',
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
  // No refunds at all and nothing narrowing the list: hide the filters and Export, show only the empty state.
  const noRefundsYet = !loading && !error && refunds.length === 0 && !hasActiveFilters;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Current Plan', href: '/subscription/current-plan' }, { label: 'Refund History' }]} />
        <PageHelp id="subscription-refund-history" summary="Money refunded to you for plans or add-ons, and where each refund stands." tips={["Refunds go back to the method you paid with. Banks can take a few working days to show it.", "Units given back for a failed session are not here: see Unit Disputes and Usage History."]} guideArticle="subscription-billing" />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="tf-page-title">Refund History</h1>
            <p className="mt-1 tf-body-muted">
              Review refunds issued to your account, track their status, and download refund records.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!noRefundsYet && (
          <BillingExportButton
            canExport={canExportRefundHistory}
            disabled={loading || filteredRefunds.length === 0}
            onClick={() => setShowExportModal(true)}
            hint="Download the filtered refunds (Excel or CSV)"
          />
          )}
          <ExportFormatModal
            open={showExportModal}
            onClose={() => setShowExportModal(false)}
            title="Export Refund History"
            recordCount={filteredRefunds.length}
            columns={EXPORT_HEADERS}
            columnPrefsKey="refundHistoryExportColumns"
            onExport={handleExport}
          />
          <button
            onClick={fetchRefundData}
            disabled={loading}
            className="tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            Refresh
          </button>
          </div>
        </div>

        {/* Load failure — shown in every view, so a failed load is never a blank
            screen or a fake "no refunds". */}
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
              onClick={fetchRefundData}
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

        {/* Stats Cards — clicking a card drills into the refund list with the matching filter applied */}
        {stats && (
          <div className="tf-grid-3 mb-5">
            <button
              type="button"
              onClick={() => openListView('all')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-teal/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'all' ? 'border-brand-teal/40 ring-brand-teal/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-teal/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider inline-flex items-center gap-1">Total Refunded <InfoHint text="Money sent back to you. Banks can take a few working days to show it." /></p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-teal">{formatAmount(stats.total_amount)}</p>
                  <p className="mt-1 tf-meta">{stats.completed_count} completed of {stats.total_refunds} refund{stats.total_refunds !== 1 ? 's' : ''}</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 ring-1 ring-brand-teal/15 shadow-sm shadow-brand-teal/10">
                  <RotateCcw className="h-5 w-5 text-brand-teal" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('completed')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-blue/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'completed' ? 'border-brand-blue/40 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-blue/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Completed</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-gray-900 dark:text-slate-50">{stats.completed_count}</p>
                  <p className="mt-1 tf-meta">Processed successfully</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
                  <CheckCircle2 className="h-5 w-5 text-brand-blue" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('pending')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-orange/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && statusFilter === 'pending' ? 'border-brand-orange/40 ring-brand-orange/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-orange/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Pending</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-orange-deep">{stats.pending_count}</p>
                  <p className="mt-1 tf-meta">Being processed</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/15 shadow-sm shadow-brand-orange/10">
                  <Clock className="h-5 w-5 text-brand-orange-deep" />
                </span>
              </div>
            </button>
          </div>
        )}

        {pageView === 'list' && (
          <>
        {!noRefundsYet && (
        <BillingFilterBar
          search={searchQuery}
          onSearchChange={setSearchQuery}
          searchLabel="Search refunds"
          searchPlaceholder="Search refund #, original invoice, reason"
          selects={[{ ariaLabel: 'Filter by status', chipLabel: 'Status', value: statusFilter, onChange: setStatusFilter, options: STATUS_OPTIONS }]}
          dateFrom={startDate}
          dateTo={endDate}
          onDateFromChange={setStartDate}
          onDateToChange={setEndDate}
          filterCount={activeFilterCount}
          onClearFilters={clearFilters}
        />
        )}

        {/* Loading State — mirrors the refunds table columns (Refund #, Date, Original Invoice, Reason, Amount, Status, Actions) */}
        {loading && refunds.length === 0 && (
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
              <div className="min-w-[800px]">
                <div className="grid grid-cols-[160px_110px_150px_180px_110px_110px_140px] gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/80 dark:bg-slate-800/50 px-4 py-3.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="ml-auto h-3 w-16" />
                  <Skeleton className="mx-auto h-3 w-14" />
                  <Skeleton className="ml-auto h-3 w-16" />
                </div>
                <div className="divide-y divide-gray-100">
                  {Array.from({ length: 6 }).map((_, r) => (
                    <div key={r} className="grid grid-cols-[160px_110px_150px_180px_110px_110px_140px] items-center gap-4 px-4 py-4">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <Skeleton className="h-4 w-20" />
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

        {!loading && !error && filteredRefunds.length === 0 && (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={RotateCcw} badge={hasActiveFilters ? 'search' : undefined} />}
            title={hasActiveFilters ? 'No results match these filters' : 'No Refunds'}
            description={hasActiveFilters
              ? 'No refunds match your filter criteria. Try adjusting your filters.'
              : 'You have no refund transactions. Refunds will appear here when you cancel a subscription or request a refund.'}
            action={hasActiveFilters ? { label: 'Clear filters', onClick: clearFilters, variant: 'link' } : undefined}
          />
        )}

        {!error && filteredRefunds.length > 0 && (
          <KeepHeight settled={!loading} resetKey={`${itemsPerPage}-${filteredRefunds.length}`} className={`overflow-hidden tf-card${loading ? ' tf-table-refreshing' : ''}`} aria-busy={loading || undefined}>
            <div className="flex items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-3.5 sm:px-6">
              <div>
                <h2 className="tf-row-title">Refunds</h2>
                <p className="tf-meta">
                  Showing {filteredRefunds.length} refund{filteredRefunds.length !== 1 ? 's' : ''}
                  {hasActiveFilters && ` (filtered from ${refunds.length})`}
                </p>
              </div>
            </div>
            <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
              <table className="w-full min-w-[800px] tf-premium-table">
                <thead className="bg-white dark:bg-slate-900">
                  <tr className="text-left">
                    <th className="tf-th-cell tf-th w-[160px]">Refund #</th>
                    <th className="tf-th-cell tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'date')}>
                      <BillingSortHeader label="Date" column="date" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell tf-th w-[150px]">Original Invoice</th>
                    <th className="tf-th-cell tf-th w-[180px]">Reason</th>
                    <th className="tf-th-cell text-right tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'amount')}>
                      <BillingSortHeader label="Amount" column="amount" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-center tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'status')}>
                      <BillingSortHeader label="Status" column="status" sort={sort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-right tf-th w-[140px] tf-sticky-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRefunds.map((refund) => (
                    <tr key={refund.id}>
                      <td className="tf-td">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 ring-1 ring-brand-teal/15">
                            <RotateCcw className="h-4 w-4 text-brand-teal" />
                          </span>
                          <span className="min-w-0 truncate tf-row-title" title={refund.invoice_number || ''}>
                            {refund.invoice_number || '-'}
                          </span>
                        </div>
                      </td>
                      <td className="tf-td whitespace-nowrap tf-body">
                        {formatISTDate(refund.issue_date)}
                      </td>
                      <td className="tf-td">
                        <div className="truncate font-mono tf-body" title={refund.metadata?.original_invoice_number || ''}>
                          {refund.metadata?.original_invoice_number || '-'}
                        </div>
                      </td>
                      <td className="tf-td">
                        <div className="truncate tf-body-secondary" title={refund.metadata?.reason || refund.line_items?.[0]?.description || ''}>
                          {refund.metadata?.reason || refund.line_items?.[0]?.description || '-'}
                        </div>
                      </td>
                      <td className="tf-td text-right">
                        <span className="text-sm font-semibold text-brand-teal">
                          +{formatAmount(Math.abs(refund.total_amount_inr || 0))}
                        </span>
                      </td>
                      <td className="tf-td text-center">
                        <RefundStatusBadge status={refund.status} />
                      </td>
                      <td className="tf-td text-right tf-sticky-col">
                        <RowActions
                          menuLabel="Refund actions"
                          actions={[
                            { key: 'view', label: 'View', icon: ExternalLink, variant: 'primary', onClick: () => setSelectedRefund(refund) },
                            { key: 'download', label: 'Download Receipt', icon: Download, loading: downloadingId === refund.id, onClick: () => handleDownloadRefund(refund) },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <MobileRecordList>
              {paginatedRefunds.map((refund) => (
                <MobileRecordCard
                  key={refund.id}
                  idBadge={
                    <span className="inline-block max-w-full truncate tf-id-chip" title={refund.invoice_number || ''}>
                      {refund.invoice_number || '-'}
                    </span>
                  }
                  badges={<RefundStatusBadge status={refund.status} className="shrink-0" />}
                  title={refund.metadata?.reason || refund.line_items?.[0]?.description || 'Refund'}
                  meta={[{ icon: <Calendar className="h-3.5 w-3.5" />, label: formatISTDate(refund.issue_date) }]}
                  actions={
                    <RowActions
                      menuLabel="Refund actions"
                      actions={[
                        { key: 'view', label: 'View', icon: ExternalLink, variant: 'primary', onClick: () => setSelectedRefund(refund) },
                        { key: 'download', label: 'Download Receipt', icon: Download, loading: downloadingId === refund.id, onClick: () => handleDownloadRefund(refund) },
                      ]}
                    />
                  }
                  fields={[
                    { label: 'Original Invoice', value: <span className="font-mono">{refund.metadata?.original_invoice_number || '-'}</span> },
                    { label: 'Amount', value: <span className="font-semibold text-brand-teal">+{formatAmount(Math.abs(refund.total_amount_inr || 0))}</span> },
                  ]}
                />
              ))}
            </MobileRecordList>
          </KeepHeight>
        )}

        {!error && filteredRefunds.length > 0 && (
          <ListPagination
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            totalItems={filteredRefunds.length}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            itemLabel="refunds"
          />
        )}
          </>
        )}

        {selectedRefund && (
          <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm max-sm:items-end max-sm:p-0">
            <div className="max-h-[90dvh] flex flex-col w-full max-w-[95vw] sm:max-w-2xl overflow-hidden rounded-2xl border border-white/40 bg-white dark:bg-slate-900 shadow-2xl ring-1 ring-black/5 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
              <div className="flex-shrink-0 relative overflow-hidden bg-brand-blue px-5 py-4 text-white sm:px-6">
                <div className="pointer-events-none absolute -top-10 right-0 h-32 w-32 rounded-full bg-white/10 blur-3xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15">
                      <RotateCcw className="h-5 w-5 text-white" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">Refund Details</h2>
                      <p className="mt-0.5 break-all font-mono text-sm text-white/75">{selectedRefund.invoice_number}</p>
                    </div>
                  </div>
                  <IconButton bare label="Close"
                    onClick={() => setSelectedRefund(null)}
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
                    <p className="mt-1 tf-row-title">{formatISTDate(selectedRefund.issue_date)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Original Invoice</p>
                    <p className="mt-1 break-all font-mono tf-row-title">{selectedRefund.metadata?.original_invoice_number || '-'}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Status</p>
                    <RefundStatusBadge status={selectedRefund.status} className="mt-1" />
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                    <p className="tf-micro-hint uppercase tracking-wider">Refund Method</p>
                    <p className="mt-1 tf-row-title">{selectedRefund.metadata?.refund_method || '-'}</p>
                  </div>
                  {selectedRefund.payment_method && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                      <p className="tf-micro-hint uppercase tracking-wider">Payment Method</p>
                      <p className="mt-1 tf-row-title capitalize">{selectedRefund.payment_method}</p>
                    </div>
                  )}
                  {selectedRefund.paid_at && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-4 py-3 ring-1 ring-gray-100 dark:ring-slate-700/60">
                      <p className="tf-micro-hint uppercase tracking-wider">Paid At</p>
                      <p className="mt-1 tf-row-title">{formatISTDate(selectedRefund.paid_at)}</p>
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02]">
                  <div className="border-b border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 px-4 py-2.5">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Refund Details</p>
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <span className="tf-body-secondary">Description</span>
                      <span className="text-right tf-row-name">{selectedRefund.line_items?.[0]?.description || '-'}</span>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <span className="tf-body-secondary">Reason</span>
                      <span className="text-right tf-row-name">{selectedRefund.metadata?.reason || '-'}</span>
                    </div>
                    {selectedRefund.metadata?.refund_percentage && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="tf-body-secondary">Refund Percentage</span>
                        <span className="tf-row-name">{selectedRefund.metadata.refund_percentage}%</span>
                      </div>
                    )}
                    {selectedRefund.metadata?.processed_by && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="tf-body-secondary">Processed By</span>
                        <span className="tf-row-name">{selectedRefund.metadata.processed_by}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-xl bg-brand-teal p-4 text-white shadow-md shadow-brand-teal/20 ring-1 ring-white/10">
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/15 blur-3xl" />
                  <div className="relative flex items-center justify-between">
                    <span className="text-base font-semibold">Refund Amount</span>
                    <span className="text-2xl font-bold">
                      +{formatAmount(Math.abs(selectedRefund.total_amount_inr || 0))}
                    </span>
                  </div>
                </div>

                {selectedRefund.metadata?.notes && (
                  <div className="rounded-xl border border-gray-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/50 p-4">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-500">Notes</p>
                    <p className="mt-1 tf-body">{selectedRefund.metadata.notes}</p>
                  </div>
                )}

                {selectedRefund.metadata?.razorpay_refund_id && (
                  <div className="rounded-xl border border-brand-cyan/20 bg-brand-cyan/[0.05] p-4">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-brand-cyan">Razorpay Refund ID</p>
                    <p className="mt-1 break-all font-mono tf-body">{selectedRefund.metadata.razorpay_refund_id}</p>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:gap-3">
                  <button
                    onClick={() => handleDownloadRefund(selectedRefund)}
                    disabled={downloadingId === selectedRefund.id}
                    className="tf-btn tf-btn-primary flex flex-1 rounded-xl bg-brand-blue px-4 py-2.5 text-sm shadow-md shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0 disabled:translate-y-0 disabled:opacity-70 whitespace-normal hover:bg-brand-blue"
                  >
                    {downloadingId === selectedRefund.id ? (
                      <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Generating PDF...</>
                    ) : (
                      <><Download className="h-4 w-4" /> Download Receipt</>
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
