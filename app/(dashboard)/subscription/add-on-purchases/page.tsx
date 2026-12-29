'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Loader2, AlertCircle, CheckCircle2, Clock, XCircle, RefreshCw, FileText, Calendar, RotateCcw, Package, Info, ChevronDown } from 'lucide-react';
import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { exportRows, pickExportColumns, type ExportFileFormat } from '@/lib/utils/exportUtils';
import ExportFormatModal from '@/components/ExportFormatModal';
import api from '@/lib/services/api';
import { useAuth } from '@/lib/hooks/useAuth';
import { formatISTDate, toISODateIST } from '@/lib/utils/dateUtils';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import ListPagination from '@/components/ListPagination';
import BillingFilterBar, {
  BillingExportButton, BillingSortHeader, billingAriaSort, nextBillingSort, restoreBillingSort, sortBillingRows, sortTime, type BillingSort,
} from '@/components/subscription/BillingFilterBar';
import { formatInvoiceAmount as formatAmount } from '@/lib/utils/billingInvoices';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { IllustratedEmptyState, FolderIconIllustration } from '@/components/ui/illustrated-empty-state';

// Add-on amounts: INR (all Razorpay purchases) uses the shared billing format;
// another currency keeps its own symbol (₹ format when it isn't a valid code).
const formatMoney = (amount: number, currency?: string) => {
  if (!currency || currency.toUpperCase() === 'INR') return formatAmount(amount);
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(amount));
  } catch {
    return formatAmount(amount);
  }
};

const ADDON_EXPORT_HEADERS = ['Invoice', 'Date', 'Add-on', 'Amount', 'Currency', 'Payment Status', 'Activation'];

const ACTIVATION_FILTERS = [
  { value: 'all', label: 'All Activation' },
  { value: 'activated', label: 'Activated' },
  { value: 'failed', label: 'Failed' },
  { value: 'processing', label: 'Processing' },
] as const;
type ActivationFilter = (typeof ACTIVATION_FILTERS)[number]['value'];

const ACTIVATION_LABELS: Record<string, string> = { activated: 'Activated', failed: 'Failed', processing: 'Processing' };

/* The raw billing status the list returns (`status`; addons.py /addons/transactions).
   The server retries only activation_failed / payment_completed (paid, not yet
   activated); payment_failed also reads "Failed" but nothing was charged. */
const RETRYABLE_STATUSES = ['activation_failed', 'payment_completed'];
const canRetryTxn = (txn: { status: string }) => RETRYABLE_STATUSES.includes((txn.status || '').toLowerCase());
const HELP_CLOSED_KEY = 'tf:addon-purchases:help-closed';
const noopSubscribe = () => () => {};
const readHelpClosed = () => {
  try { return localStorage.getItem(HELP_CLOSED_KEY) === '1'; } catch { return false; }
};
const isPaymentFailed = (txn: { status: string }) => (txn.status || '').toLowerCase() === 'payment_failed';

// Payment status as words for the export ("activation_failed" → "Paid").
const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Paid', payment_completed: 'Paid', activation_failed: 'Paid',
  payment_failed: 'Failed (not charged)', pending: 'Pending', failed: 'Failed', refunded: 'Refunded',
};
const paymentStatusLabel = (status: string) => {
  const s = (status || '').toLowerCase();
  return PAYMENT_STATUS_LABELS[s] ?? (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '');
};

const ADDON_SORT_KEYS = ['date', 'amount', 'activation'] as const;
type AddonSortKey = (typeof ADDON_SORT_KEYS)[number];

// Below lg the list drops its card frame: the record cards sit straight on the page.
const NO_FRAME_BELOW_LG = 'max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:dark:bg-transparent max-lg:shadow-none max-lg:ring-0';

const RETRY_BUTTON_CLASS = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-orange px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-brand-orange/25 transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON_CLASS = 'tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue whitespace-normal';

interface AddonTransaction {
  id: string;
  invoice_number: string;
  addon_name: string;
  amount: number;
  currency: string;
  transaction_type: string;
  status: string;
  activation_status: 'activated' | 'failed' | 'processing' | 'unknown';
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  transaction_date?: string;
  created_at?: string;
}

// A restored date filter must be '' or 'YYYY-MM-DD' — anything else is dropped.
const isDateValue = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

const txnDate = (txn: AddonTransaction) => txn.transaction_date || txn.created_at;

function ActivationBadge({ status }: { status: AddonTransaction['activation_status'] }) {
  if (status === 'activated') {
    return (
      <span className="tf-badge shrink-0 bg-brand-teal/10 text-2xs text-brand-teal ring-1 ring-brand-teal/20">
        <CheckCircle2 className="h-3 w-3" />
        Activated
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="tf-badge shrink-0 bg-destructive-subtle text-2xs text-destructive ring-1 ring-destructive-line">
        <XCircle className="h-3 w-3" />
        Failed
      </span>
    );
  }
  if (status === 'processing') {
    return (
      <span className="tf-badge shrink-0 bg-warning-subtle text-2xs text-warning ring-1 ring-warning-line">
        <Clock className="h-3 w-3" />
        Processing
      </span>
    );
  }
  return null;
}

export default function AddonPurchasesPage() {
  const { isTenantAdmin, hasPermission, hasPermissionCode } = useAuth();
  // Retrying a paid add-on is a purchase (Upgrade Plan, as the server checks);
  // the export needs usage:export — the same gates as on Billing History.
  const canRetryPurchase = isTenantAdmin || hasPermission('canUpgradePlan');
  const canExportBilling = isTenantAdmin || hasPermissionCode('usage:export');

  const [transactions, setTransactions] = useState<AddonTransaction[]>([]);
  // "How this page works" box: open on a first visit, remembered once closed.
  const helpClosedStored = useSyncExternalStore(noopSubscribe, readHelpClosed, () => false);
  const [helpOverride, setHelpOverride] = useState<boolean | null>(null);
  const helpOpen = helpOverride ?? !helpClosedStored;
  const toggleHelp = () => {
    const next = !helpOpen;
    setHelpOverride(next);
    try { localStorage.setItem(HELP_CLOSED_KEY, next ? '0' : '1'); } catch { /* storage blocked */ }
  };
  // How many purchases the server holds — the list is capped at its page size.
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  // The list shows a skeleton until its first request settles, not "No Add-on Purchases".
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);

  const [search, setSearch] = useState('');
  const [activation, setActivation] = useState<ActivationFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sort, setSort] = useState<BillingSort<AddonSortKey>>(null);

  // Filter changes reset to page 1 here, in the handlers — not in an effect,
  // which would also fire when the persisted page is restored and clobber it.
  const changeSearch = (value: string) => { setSearch(value); setPage(1); };
  const changeActivation = (value: ActivationFilter) => { setActivation(value); setPage(1); };
  const changeDateFrom = (value: string) => { setDateFrom(value); setPage(1); };
  const changeDateTo = (value: string) => { setDateTo(value); setPage(1); };
  const clearFilters = () => {
    setSearch(''); setActivation('all'); setDateFrom(''); setDateTo(''); setPage(1);
  };
  const toggleSort = (key: AddonSortKey) => { setSort(prev => nextBillingSort(prev, key)); setPage(1); };

  // Persist/restore list state + scroll position across navigation.
  const rootRef = useScrollRestoration<HTMLElement>('sub-addon-purchases', loaded);
  useListStatePersistence(
    'sub-addon-purchases',
    { search, activation, dateFrom, dateTo, page, pageSize, sort },
    (s) => {
      if (typeof s.search === 'string') setSearch(s.search);
      if (ACTIVATION_FILTERS.some(f => f.value === s.activation)) setActivation(s.activation as ActivationFilter);
      if (isDateValue(s.dateFrom)) setDateFrom(s.dateFrom);
      if (isDateValue(s.dateTo)) setDateTo(s.dateTo);
      if (isPositiveInt(s.page)) setPage(s.page);
      if (isPositiveInt(s.pageSize)) setPageSize(s.pageSize);
      const savedSort = restoreBillingSort(s.sort, ADDON_SORT_KEYS);
      if (savedSort) setSort(savedSort);
    },
  );

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/addons/transactions');
      const rows: AddonTransaction[] = res.data?.data || [];
      setTransactions(rows);
      setServerTotal(typeof res.data?.total === 'number' ? res.data.total : null);
    } catch (err) {
      console.error('[AddonPurchases] Fetch error:', err);
      setError("Couldn't load your add-on purchases. Please try again.");
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    fetchTransactions();
  }, [fetchTransactions]);

  const handleRetryActivation = async (txnId: string) => {
    setRetryingId(txnId);
    try {
      const res = await api.post('/addons/retry-activation', { billing_txn_id: txnId });
      toast.success(res.data?.message || 'Activation successful!');
      setTransactions(prev =>
        prev.map(t => t.id === txnId ? { ...t, status: 'paid', activation_status: 'activated' } : t)
      );
      fetchTransactions();
    } catch (err) {
      showErrorToast(err, "Couldn't activate the add-on");
    } finally {
      setRetryingId(null);
    }
  };

  const filterCount = [search.trim() !== '', activation !== 'all', dateFrom !== '', dateTo !== ''].filter(Boolean).length;
  const matchingTransactions = transactions.filter(txn => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      (txn.invoice_number?.toLowerCase().includes(q) ?? false) ||
      (txn.addon_name?.toLowerCase().includes(q) ?? false);
    const matchesActivation = activation === 'all' || txn.activation_status === activation;
    // Compared as IST calendar days; a row with no date is left out once a bound is set.
    const when = txnDate(txn);
    const day = when ? toISODateIST(when) : '';
    const matchesDate = (!dateFrom || (day !== '' && day >= dateFrom)) && (!dateTo || (day !== '' && day <= dateTo));
    return matchesSearch && matchesActivation && matchesDate;
  });
  // Sorted copy — the table, the pages and the export all follow the sort.
  const filteredTransactions = sortBillingRows(matchingTransactions, sort, {
    date: txn => sortTime(txnDate(txn)),
    amount: txn => Math.abs(txn.amount || 0),
    activation: txn => ACTIVATION_LABELS[txn.activation_status] ?? '',
  });

  const paginatedTransactions = filteredTransactions.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = async (format: ExportFileFormat, picked?: string[]) => {
    const { headers, rows } = pickExportColumns(
      ADDON_EXPORT_HEADERS,
      filteredTransactions.map(txn => [
        txn.invoice_number,
        txnDate(txn) ? formatISTDate(txnDate(txn)) : '',
        txn.addon_name,
        Math.abs(txn.amount || 0).toFixed(2),
        txn.currency || 'INR',
        paymentStatusLabel(txn.status),
        ACTIVATION_LABELS[txn.activation_status] ?? '',
      ]),
      picked,
    );
    await exportRows(format, headers, rows, `addon-purchases-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Add-on Purchases' });
  };

  // Paid but not activated: activate with the existing payment (no new charge).
  // The note says why the button is there, so "Activate now" never reads as a new purchase.
  const retryButton = (txn: AddonTransaction) => (
    <div className="flex flex-col items-start gap-1">
      <span className="tf-hint">
        {(txn.status || '').toLowerCase() === 'activation_failed'
          ? "Paid — activation failed. You won't be charged again."
          : 'Paid — activation pending.'}
      </span>
      <button
        type="button"
        onClick={() => handleRetryActivation(txn.id)}
        disabled={retryingId === txn.id || !canRetryPurchase}
        title={canRetryPurchase
          ? 'Activates this add-on using your existing payment. No new charge.'
          : "Your role can't activate purchases. Ask the account owner or a Billing Manager."}
        className={RETRY_BUTTON_CLASS}
      >
        {retryingId === txn.id
          ? <><Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" /> Activating...</>
          : <><RotateCcw className="h-3 w-3" /> Activate now</>}
      </button>
    </div>
  );

  // Activate now only where the server allows a retry; a failed payment says why there is none.
  const rowAction = (txn: AddonTransaction) =>
    canRetryTxn(txn) ? retryButton(txn)
      : isPaymentFailed(txn) ? <span className="tf-hint">Payment failed — not charged</span>
        : null;

  // Paid add-ons that are not active yet — the only rows that need the user.
  const needsActivationCount = transactions.filter(canRetryTxn).length;

  // A failed first load shows only the banner, never a fake "no purchases".
  const showList = loaded && !(error && transactions.length === 0);

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Current Plan', href: '/subscription/current-plan' }, { label: 'Add-on Purchases' }]} />
        <PageHelp id="subscription-add-ons" summary="Every extra unit pack you have bought, and how much of each is left." tips={["Units: RU = Resume Upload, RS = Resume Scoring, AS = Assessment, AIU = AI Interview.", "Add-ons activate straight away and stay valid until your plan expires.", "Add-ons need a paid plan: trial accounts must choose a plan first."]} guideArticle="subscription-billing" />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="tf-page-title">Add-on Purchases</h1>
            <p className="mt-1 tf-body-muted">
              Extra units your organization bought on top of the plan.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* Exports the filtered purchases. */}
            <BillingExportButton
              canExport={canExportBilling}
              disabled={filteredTransactions.length === 0}
              onClick={() => setShowExportModal(true)}
              hint="Download the filtered purchases (Excel or CSV)"
            />
            <button
              type="button"
              onClick={fetchTransactions}
              disabled={loading}
              className={`${SECONDARY_BUTTON_CLASS} disabled:opacity-70`}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Action needed — paid but not active yet. */}
        {needsActivationCount > 0 && (
          <div role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-brand-orange/25 bg-brand-orange/5 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 text-brand-orange-deep">
              <AlertCircle aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-50">
                {needsActivationCount === 1
                  ? '1 paid add-on is not active yet'
                  : `${needsActivationCount} paid add-ons are not active yet`}
              </p>
              <p className="mt-0.5 tf-body-secondary">
                Your payment went through, but the units were not added. Click <strong>Activate now</strong> on that row to add them —
                you will <strong>not</strong> be charged again.
                {!canRetryPurchase && ' Your role cannot do this; ask the account owner or a Billing Manager.'}
              </p>
            </div>
          </div>
        )}

        {/* How this page works — plain-language guide for first-time users. */}
        <section className="mb-5 rounded-xl border border-brand-blue/15 bg-brand-blue/[0.03] dark:bg-slate-800/40">
          <button
            type="button"
            onClick={toggleHelp}
            aria-expanded={helpOpen}
            aria-controls="addon-purchases-help"
            className="flex w-full items-center gap-2 rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
          >
            <Info aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-blue" />
            <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-slate-50">How this page works</span>
            <span className="tf-meta">{helpOpen ? 'Hide' : 'Show'}</span>
            <ChevronDown aria-hidden="true" className={`h-4 w-4 text-gray-500 transition-transform motion-reduce:transition-none ${helpOpen ? 'rotate-180' : ''}`} />
          </button>
          {helpOpen && (
            <div id="addon-purchases-help" className="border-t border-brand-blue/10 px-4 pb-4 pt-3">
              <p className="tf-body-secondary">
                Every add-on your organization buys is listed here. After you pay, the extra units are added to your plan automatically —
                usually within a few seconds.
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                <li className="flex items-start gap-2 tf-body-secondary">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-cyan" />
                  <span><strong className="text-gray-900 dark:text-slate-100">Activated</strong> — paid and the units are in your plan. Nothing to do.</span>
                </li>
                <li className="flex items-start gap-2 tf-body-secondary">
                  <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                  <span><strong className="text-gray-900 dark:text-slate-100">Processing</strong> — being added right now. Click <strong>Refresh</strong> in a minute.</span>
                </li>
                <li className="flex items-start gap-2 tf-body-secondary">
                  <RotateCcw aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange-deep" />
                  <span><strong className="text-gray-900 dark:text-slate-100">Paid, not active</strong> — payment worked but the units were not added. Click <strong>Activate now</strong>; no new charge.</span>
                </li>
                <li className="flex items-start gap-2 tf-body-secondary">
                  <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  <span><strong className="text-gray-900 dark:text-slate-100">Payment failed</strong> — you were not charged. Buy the add-on again from Current Plan if you still need it.</span>
                </li>
              </ul>
            </div>
          )}
        </section>

        {/* Load failure — so a failed load is never a blank screen or a fake "no purchases". */}
        {error && (
          <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-4 ring-1 ring-destructive-line sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
                <AlertCircle className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-destructive">
                {error}
                {transactions.length > 0 && ' Showing the last loaded purchases.'}
              </p>
            </div>
            <button
              type="button"
              onClick={fetchTransactions}
              disabled={loading}
              className={`${SECONDARY_BUTTON_CLASS} shrink-0 disabled:opacity-70`}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Retry
            </button>
          </div>
        )}

        {/* First load — card-shaped rows below lg, table-shaped rows from lg. */}
        {!loaded && (
          <div className={`overflow-hidden tf-card-soft ${NO_FRAME_BELOW_LG}`} aria-busy="true">
            <div className="space-y-3 lg:hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-gray-100 bg-white p-4 dark:border-slate-700/60 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
              ))}
            </div>
            <div className={`divide-y divide-gray-100 dark:divide-slate-700/60 ${DESKTOP_TABLE_ONLY}`}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-36 max-w-full" />
                    <Skeleton className="h-3 w-48 max-w-full" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        )}

        {showList && (transactions.length > 0 ? (
          <>
            <BillingFilterBar
              search={search}
              onSearchChange={changeSearch}
              searchLabel="Search purchases"
              searchPlaceholder="Search invoice number or add-on name"
              selects={[{ ariaLabel: 'Filter by activation', chipLabel: 'Activation', value: activation, onChange: (v) => changeActivation(v as ActivationFilter), options: ACTIVATION_FILTERS.map(f => ({ value: f.value, label: f.label })) }]}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onDateFromChange={changeDateFrom}
              onDateToChange={changeDateTo}
              fromLabel="Purchases from date"
              toLabel="Purchases to date"
              filterCount={filterCount}
              onClearFilters={clearFilters}
            />

            {serverTotal !== null && serverTotal > transactions.length && (
              <p className="mb-3 tf-hint">
                Showing the latest {transactions.length.toLocaleString('en-IN')} of {serverTotal.toLocaleString('en-IN')} purchases.
              </p>
            )}

            {filteredTransactions.length > 0 ? (
              <KeepHeight settled={!loading} resetKey={`${pageSize}-${filteredTransactions.length}`} className={`overflow-hidden tf-card ${NO_FRAME_BELOW_LG}`}>
                <div className={`overflow-x-auto tf-table-shell ${DESKTOP_TABLE_ONLY}`}>
                  <table className="w-full min-w-[750px] tf-premium-table">
                    <thead className="bg-white dark:bg-slate-900">
                      <tr className="text-left">
                        <th className="tf-th-cell tf-th">Invoice</th>
                        <th className="tf-th-cell tf-th" aria-sort={billingAriaSort(sort, 'date')}>
                          <BillingSortHeader label="Date" column="date" sort={sort} onSort={toggleSort} />
                        </th>
                        <th className="tf-th-cell tf-th">Description</th>
                        <th className="tf-th-cell text-right tf-th w-[110px]" aria-sort={billingAriaSort(sort, 'amount')}>
                          <BillingSortHeader label="Amount" column="amount" sort={sort} onSort={toggleSort} />
                        </th>
                        <th className="tf-th-cell text-center tf-th w-[130px]" aria-sort={billingAriaSort(sort, 'activation')}>
                          <BillingSortHeader label="Activation" column="activation" sort={sort} onSort={toggleSort} />
                        </th>
                        <th className="tf-th-cell text-center tf-th w-[150px] tf-sticky-col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedTransactions.map((txn) => (
                        <tr key={txn.id}>
                          <td className="tf-td">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-cyan/10 ring-1 ring-brand-cyan/15">
                                <FileText className="h-4 w-4 text-brand-cyan" />
                              </span>
                              <span className="block max-w-[160px] truncate tf-row-name" title={txn.invoice_number}>
                                {txn.invoice_number}
                              </span>
                            </div>
                          </td>
                          <td className="tf-td whitespace-nowrap tf-body-secondary">
                            {txnDate(txn) ? formatISTDate(txnDate(txn)) : '-'}
                          </td>
                          <td className="tf-td">
                            <span className="block max-w-[220px] truncate tf-body" title={txn.addon_name}>
                              {txn.addon_name}
                            </span>
                          </td>
                          <td className="tf-td text-right">
                            <span className="tf-row-title">
                              {formatMoney(txn.amount, txn.currency)}
                            </span>
                          </td>
                          <td className="tf-td text-center">
                            {txn.activation_status === 'unknown'
                              ? <span className="tf-hint">—</span>
                              : <ActivationBadge status={txn.activation_status} />}
                          </td>
                          <td className="tf-td text-center tf-sticky-col">
                            {rowAction(txn) ?? <span className="tf-hint">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <MobileRecordList className="p-3 max-lg:p-0">
                  {paginatedTransactions.map((txn) => (
                    <MobileRecordCard
                      key={txn.id}
                      idBadge={
                        <span className="inline-block max-w-full truncate tf-id-chip" title={txn.invoice_number}>
                          {txn.invoice_number}
                        </span>
                      }
                      badges={<ActivationBadge status={txn.activation_status} />}
                      title={
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Package className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
                          <span className="min-w-0 break-words">{txn.addon_name}</span>
                        </span>
                      }
                      meta={[{ icon: <Calendar className="h-3.5 w-3.5" />, label: txnDate(txn) ? formatISTDate(txnDate(txn)) : '-' }]}
                      footer={
                        <MobileStatChip tone="info">{formatMoney(txn.amount, txn.currency)}</MobileStatChip>
                      }
                      actions={rowAction(txn) ?? undefined}
                    />
                  ))}
                </MobileRecordList>
                <ListPagination
                  currentPage={page}
                  itemsPerPage={pageSize}
                  totalItems={filteredTransactions.length}
                  onPageChange={setPage}
                  onItemsPerPageChange={setPageSize}
                  itemLabel="purchases"
                />
              </KeepHeight>
            ) : (
              <IllustratedEmptyState
                illustration={<FolderIconIllustration icon={Package} badge="search" />}
                title="No results match these filters"
                description="No add-on purchases match the current search, activation or date filters."
                action={{ label: 'Clear filters', onClick: clearFilters, variant: 'link' }}
              />
            )}
          </>
        ) : (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Package} />}
            title="No Add-on Purchases"
            description="Add-ons, seats and one-time purchases will appear here once you buy them."
          />
        ))}
      </div>
      </div>

      {/* Excel / CSV with a column picker; the key is the one the Purchase
          History tab used, so saved column choices carry over. */}
      <ExportFormatModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Add-on Purchases"
        recordCount={filteredTransactions.length}
        columns={ADDON_EXPORT_HEADERS}
        columnPrefsKey="billingAddonExportColumns"
        onExport={handleExport}
      />
    </main>
  );
}
