'use client';

import { InfoHint } from '@/components/help/InfoHint';
import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Receipt, Download, AlertCircle, CheckCircle2, Clock, XCircle, CreditCard, RefreshCw, ExternalLink, FileText, Calendar, Sparkles, HelpCircle, RotateCcw } from 'lucide-react';
import { CopyIcon } from '@/components/ui/copy-icon';
import { useState, useEffect } from 'react';
import { exportRows, pickExportColumns, type ExportFileFormat } from '@/lib/utils/exportUtils';
import ExportFormatModal from '@/components/ExportFormatModal';
import api from '@/lib/services/api';
import { BILLING_STATUS_CHANGED_EVENT, usePayInvoice } from '@/lib/hooks/usePayInvoice';
import { billToFromAuth, generateBillingInvoicePDF } from '@/lib/utils/pdfInvoice';
import { useAuth } from '@/lib/hooks/useAuth';
import { formatIST, formatISTDate, toISODateIST } from '@/lib/utils/dateUtils';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import ListPagination from '@/components/ListPagination';
import { RowActions } from '@/components/subscription/RowActionsMenu';
import BillingReports from '@/components/subscription/BillingReports';
import PurchaseStatusPanel from '@/components/subscription/PurchaseStatusPanel';
import BillingFilterBar, {
  BillingExportButton, BillingSortHeader, billingAriaSort, nextBillingSort, restoreBillingSort, sortBillingRows, sortTime, type BillingSort,
} from '@/components/subscription/BillingFilterBar';
import { useRouter } from 'next/navigation';
import {
  normalizeBillingInvoice, invoicePageUrl, type BillingInvoice,
  formatInvoiceAmount as formatAmount, getInvoiceStatusVariant as getStatusVariant,
  getInvoicePaymentLabel as getPaymentLabel, getInvoiceStatusLabel as getStatusLabel,
} from '@/lib/utils/billingInvoices';
import { Skeleton } from '@/components/ui/skeleton';
import KeepHeight from '@/components/ui/keep-height';
import { Badge } from '@/components/ui/badge';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { MobileRecordList, MobileRecordCard, MobileStatChip, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { IconButton } from '@/components/ui/icon-button';
import { IllustratedEmptyState, FolderIconIllustration } from '@/components/ui/illustrated-empty-state';

interface BillingStats {
  total_invoices: number;
  /** PAID invoices only — failed, refunded and open ones are not money received. */
  paid_amount: number;
  /** OPEN / PENDING invoices — still to be paid. */
  open_amount: number;
  paid_count: number;
  open_count: number;
}

// Statuses that mean the money was received (some payments come back as SUCCESS).
const PAID_STATUSES = ['PAID', 'SUCCESS'];

const INVOICE_EXPORT_HEADERS = ['Invoice', 'Date', 'Description', 'Plan', 'Payment Method', 'Payment Reference', 'Amount (INR)', 'Tax (INR)', 'Status'];

// Below lg the lists drop their card frame: the record cards sit straight on the page.
const NO_FRAME_BELOW_LG = 'max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:dark:bg-transparent max-lg:shadow-none max-lg:ring-0';

// Invoice list status filter. 'open' covers both OPEN and PENDING, as on the stat card.
const STATUS_FILTERS = [
  { value: 'all', label: 'All Status', statuses: [] },
  { value: 'paid', label: 'Paid', statuses: ['PAID', 'SUCCESS'] },
  { value: 'open', label: 'Open / Pending', statuses: ['OPEN', 'PENDING'] },
  { value: 'failed', label: 'Failed', statuses: ['FAILED'] },
  { value: 'refunded', label: 'Refunded', statuses: ['REFUNDED'] },
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number]['value'];

const INVOICE_SORT_KEYS = ['date', 'amount'] as const;
type InvoiceSortKey = (typeof INVOICE_SORT_KEYS)[number];

// Issue date as 'YYYY-MM-DD' in IST, comparable with the DateField values.
// toISODateIST reads a naive backend timestamp as IST, not as browser-local time.
const toISTDateKey = (iso: string) => toISODateIST(iso);
// A restored date filter must be '' or 'YYYY-MM-DD' — anything else is dropped.
const isDateValue = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;

export default function BillingHistoryPage() {
  const { user, tenant, isTenantAdmin, hasPermission, hasPermissionCode } = useAuth();
  // Retrying a paid purchase is a purchase (Upgrade Plan), as the server checks.
  const canRetryPurchase = isTenantAdmin || hasPermission('canUpgradePlan');
  // Billing actions need Subscription & Billing Access (2026-11-10): the CSV is
  // an export (usage:export). View-only roles (Viewer) see it greyed.
  // (Add-on purchases and their Retry moved to the Add-on Purchases page.)
  const canExportBilling = isTenantAdmin || hasPermissionCode('usage:export');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedInvoice, setCopiedInvoice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [stats, setStats] = useState<BillingStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  /** An invoice opens on its own page (was a popup). */
  const openInvoice = (inv: BillingInvoice) => router.push(invoicePageUrl(inv.invoice_number));
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  // "Pay now" for unpaid invoices (overdue / open): ids CP says are payable, and only
  // for users who can pay (Upgrade Plan). /billing/status is 403 for others -> no button.
  const { payInvoice, payingId } = usePayInvoice();
  const [payableIds, setPayableIds] = useState<Set<number>>(new Set());
  const loadPayable = async () => {
    try {
      const res = await api.get('/billing/status?fresh=true');
      const d = res.data?.data || {};
      setPayableIds(d.can_pay ? new Set(((d.payable_invoices || []) as { id: number }[]).map(i => i.id)) : new Set());
    } catch {
      setPayableIds(new Set());
    }
  };
  useEffect(() => {
    loadPayable();
    const onChanged = () => { loadPayable(); fetchBillingData(); };
    window.addEventListener(BILLING_STATUS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(BILLING_STATUS_CHANGED_EVENT, onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const payAction = (inv: BillingInvoice) => (payableIds.has(inv.id)
    ? [{ key: 'pay', label: 'Pay now', icon: CreditCard, variant: 'primary' as const,
         loading: payingId === inv.id, onClick: () => { void payInvoice(inv.id, inv.invoice_number); } }]
    : []);
  const [showExportModal, setShowExportModal] = useState(false);

  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicePageSize, setInvoicePageSize] = useState(10);

  // Records first: the list opens straight away; the stat cards above it act
  // as quick filters. (A saved 'cards' view from before is not restored.)
  const [pageView, setPageView] = useState<'cards' | 'list'>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  // Issue-date range for the Invoices list, as 'YYYY-MM-DD' ('' = open-ended).
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [invoiceSort, setInvoiceSort] = useState<BillingSort<InvoiceSortKey>>(null);
  // Which view the list shows — the invoices table or the reports.
  const [billingTab, setBillingTab] = useState<'invoices' | 'reports'>('invoices');

  const openListView = (filter: StatusFilter, tab: 'invoices' | 'reports' = 'invoices') => {
    setStatusFilter(filter);
    setInvoicePage(1);
    setPageView('list');
    // The stat cards all drill into invoice data, so always surface an invoice
    // tab — otherwise a click from the Reports tab changes nothing the user can see.
    setBillingTab(tab);
  };

  // Filter changes reset to page 1 here, in the handlers — not in an effect,
  // which would also fire when the persisted page is restored and clobber it.
  const changeSearch = (value: string) => { setSearchQuery(value); setInvoicePage(1); };
  const changeStatus = (value: StatusFilter) => { setStatusFilter(value); setInvoicePage(1); };
  const changeDateFrom = (value: string) => { setDateFrom(value); setInvoicePage(1); };
  const changeDateTo = (value: string) => { setDateTo(value); setInvoicePage(1); };
  const clearInvoiceFilters = () => {
    setSearchQuery(''); setStatusFilter('all'); setDateFrom(''); setDateTo(''); setInvoicePage(1);
  };
  const toggleSort = (key: InvoiceSortKey) => {
    setInvoiceSort(prev => nextBillingSort(prev, key));
    setInvoicePage(1);
  };

  // Persist/restore list view state + scroll position across navigation.
  // Re-detect the scroll container when the two-step view flips.
  const rootRef = useScrollRestoration<HTMLElement>('sub-billing-history', !loading, [pageView]);
  useListStatePersistence(
    'sub-billing-history',
    { pageView, billingTab, statusFilter, searchQuery, dateFrom, dateTo, invoicePage, invoicePageSize, invoiceSort },
    (s) => {
      if (s.pageView === 'list') setPageView(s.pageView);
      // A saved 'purchases' tab (moved to the Add-on Purchases page) is ignored → Invoices.
      if (s.billingTab === 'invoices' || s.billingTab === 'reports') setBillingTab(s.billingTab);
      if (STATUS_FILTERS.some(f => f.value === s.statusFilter)) setStatusFilter(s.statusFilter as StatusFilter);
      if (typeof s.searchQuery === 'string') setSearchQuery(s.searchQuery);
      if (isDateValue(s.dateFrom)) setDateFrom(s.dateFrom);
      if (isDateValue(s.dateTo)) setDateTo(s.dateTo);
      if (isPositiveInt(s.invoicePage)) setInvoicePage(s.invoicePage);
      if (isPositiveInt(s.invoicePageSize)) setInvoicePageSize(s.invoicePageSize);
      const sort = restoreBillingSort(s.invoiceSort, INVOICE_SORT_KEYS);
      if (sort) setInvoiceSort(sort);
    },
  );

  useEffect(() => {
    fetchBillingData();
  }, []);

  // Old links to the popup (…?invoice=<number>) now go to the invoice page.
  useEffect(() => {
    const legacy = new URLSearchParams(window.location.search).get('invoice');
    if (legacy) router.replace(invoicePageUrl(legacy));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchBillingData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/billing/invoices/billing');

      const result = res.data;
      const invoiceData: BillingInvoice[] = ((result.data?.invoices || []) as BillingInvoice[]).map(normalizeBillingInvoice);
      setInvoices(invoiceData);

      const paid = invoiceData.filter(inv => PAID_STATUSES.includes((inv.status || '').toUpperCase()));
      const open = invoiceData.filter(inv => ['OPEN', 'PENDING'].includes((inv.status || '').toUpperCase()));
      const sum = (list: BillingInvoice[]) => list.reduce((total, inv) => total + Math.abs(inv.total_amount_inr || 0), 0);

      setStats({
        total_invoices: invoiceData.length,
        paid_amount: sum(paid),
        open_amount: sum(open),
        paid_count: paid.length,
        open_count: open.length,
      });
    } catch (err) {
      console.error('[BillingHistory] Error:', err);
      setError('Failed to load billing history. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getDescription = (inv: BillingInvoice) => {
    return inv.line_items?.[0]?.description || inv.metadata?.reason || inv.reason || '-';
  };

  const activeStatusFilter = STATUS_FILTERS.find(f => f.value === statusFilter) ?? STATUS_FILTERS[0];
  const invoiceFilterCount = [searchQuery.trim() !== '', statusFilter !== 'all', dateFrom !== '', dateTo !== ''].filter(Boolean).length;
  const hasInvoiceFilters = invoiceFilterCount > 0;
  // Nothing billed yet and nothing narrowing the list: hide the toolbar, show only the empty state.
  const noInvoicesYet = !loading && !error && invoices.length === 0 && !hasInvoiceFilters;

  const matchingInvoices = invoices.filter(inv => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (inv.invoice_number?.toLowerCase().includes(q) ?? false) ||
      (inv.plan_name?.toLowerCase().includes(q) ?? false) ||
      getDescription(inv).toLowerCase().includes(q) ||
      // The payment reference shown in the Payment column.
      (inv.razorpay_payment_id || inv.metadata?.payment_reference || '').toLowerCase().includes(q);

    const statuses: readonly string[] = activeStatusFilter.statuses;
    const matchesStatus = statusFilter === 'all' || statuses.includes((inv.status || '').toUpperCase());

    const day = inv.issue_date ? toISTDateKey(inv.issue_date) : '';
    const matchesDate = (!dateFrom || (day !== '' && day >= dateFrom)) && (!dateTo || (day !== '' && day <= dateTo));

    return matchesSearch && matchesStatus && matchesDate;
  });

  // Sorted copy — the table, the pages and the export all follow the sort.
  const filteredInvoices = sortBillingRows(matchingInvoices, invoiceSort, {
    date: inv => sortTime(inv.issue_date),
    amount: inv => inv.total_amount_inr || 0,
  });

  const handleExportInvoices = async (format: ExportFileFormat, picked?: string[]) => {
    const { headers, rows } = pickExportColumns(
      INVOICE_EXPORT_HEADERS,
      filteredInvoices.map(inv => [
        inv.invoice_number,
        formatIST(inv.issue_date),
        getDescription(inv),
        inv.plan_name?.trim() || '',
        inv.payment_method || inv.metadata?.payment_method || '',
        inv.razorpay_payment_id || inv.metadata?.payment_reference || '',
        (inv.total_amount_inr || 0).toFixed(2),
        (inv.tax_amount_inr || 0).toFixed(2),
        getStatusLabel(inv.status),
      ]),
      picked,
    );
    await exportRows(format, headers, rows, `invoices-${new Date().toISOString().slice(0, 10)}`, { sheetName: 'Invoices' });
  };

  const copyInvoiceNumber = async (invoiceNumber: string) => {
    try {
      await navigator.clipboard.writeText(invoiceNumber);
      setCopiedInvoice(invoiceNumber);
      setTimeout(() => setCopiedInvoice((c) => (c === invoiceNumber ? null : c)), 1500);
      toast.success('Invoice number copied');
    } catch (err) {
      showErrorToast(err, "Couldn't copy invoice number");
    }
  };

  const paginatedInvoices = filteredInvoices.slice(
    (invoicePage - 1) * invoicePageSize,
    invoicePage * invoicePageSize
  );

  // Unknown statuses get a neutral icon (the badge variant is already muted).
  const getStatusIcon = (status: string) => {
    switch ((status || '').toLowerCase()) {
      case 'paid': case 'success': return <CheckCircle2 className="h-3.5 w-3.5" />;
      case 'pending': case 'open': return <Clock className="h-3.5 w-3.5" />;
      case 'failed': return <XCircle className="h-3.5 w-3.5" />;
      case 'refunded': return <RotateCcw className="h-3.5 w-3.5" />;
      default: return <HelpCircle className="h-3.5 w-3.5" />;
    }
  };

  // Hover text for the payment cell — the full reference the label truncates.
  const getPaymentTitle = (inv: BillingInvoice) => {
    const method = inv.payment_method || inv.metadata?.payment_method;
    const ref = inv.razorpay_payment_id || inv.metadata?.payment_reference;
    return [method && method.charAt(0).toUpperCase() + method.slice(1), ref].filter(Boolean).join(' • ') || '-';
  };

  const handleDownloadInvoice = async (inv: BillingInvoice) => {
    setDownloadingId(inv.id);
    try {
      await generateBillingInvoicePDF(inv, billToFromAuth(user, tenant));
      // Audit trail: invoice PDF downloaded (built in the browser, so report it).
      api.post('/billing/log-view', { kind: 'invoice_downloaded', invoice_number: inv.invoice_number }).catch(() => {});
    } catch (error) {
      console.error('PDF generation failed:', error);
      showErrorToast(error, `Couldn't download invoice ${inv.invoice_number}`, { retry: () => handleDownloadInvoice(inv) });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Current Plan', href: '/subscription/current-plan' }, { label: 'Billing History' }]} />
        <PageHelp id="subscription-billing-history" summary="All your payments for plans and add-ons, with invoices to download." tips={["Status: Paid = done. Waiting to apply = payment received, units/plan are being added. Failed = contact support with your payment ID; our team will add the units or refund you. Refunded = money sent back.", "Retry applies a stuck purchase again. You are charged only once per purchase, so a retry never charges you twice.", "Invoices show GST split as CGST + SGST (same state) or IGST (other state)."]} guideArticle="subscription-billing" />

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="tf-page-title">Billing History</h1>
            <p className="mt-1 tf-body-muted">
              View and download your invoices, track payments, and review billing reports.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* Exports the invoice list, with its filters. */}
            {pageView === 'list' && billingTab === 'invoices' && !noInvoicesYet && (
              <BillingExportButton
                canExport={canExportBilling}
                disabled={filteredInvoices.length === 0}
                onClick={() => setShowExportModal(true)}
                hint="Download the filtered invoices (Excel or CSV)"
              />
            )}
            <button
              onClick={fetchBillingData}
              disabled={loading}
              className="tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-70 whitespace-normal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Load failure — shown in every view, so a failed load is never a blank
            screen or a fake "no invoices". */}
        {error && (
          <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-destructive-line bg-destructive-subtle/80 p-4 ring-1 ring-destructive-line sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive">
                <AlertCircle className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-destructive">
                {error}
                {invoices.length > 0 && ' Showing the last loaded invoices.'}
              </p>
            </div>
            <button
              type="button"
              onClick={fetchBillingData}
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
          <div className="tf-grid-4 mb-5" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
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

        {/* Purchases paid but not applied yet, failed, or refunded — with plain reasons and Retry where allowed */}
        <PurchaseStatusPanel canRetry={canRetryPurchase} />

        {/* Stats Cards — clicking a card drills into the invoice list with the matching filter applied */}
        {stats && (
          <div className="tf-grid-4 mb-5">
            <button
              type="button"
              onClick={() => openListView('all')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-blue/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && billingTab === 'invoices' && statusFilter ==='all' ? 'border-brand-blue/40 ring-brand-blue/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-blue/25'}`}
            >
              {/* The amount stays on one line (it broke mid-number at 1024:
                  "₹13,56,29 / 9.08"); when it can't fit beside the icon, the
                  row wraps and the icon drops below instead. */}
              <div className="flex flex-wrap-reverse items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider inline-flex items-center gap-1">Total Paid <InfoHint text="Sum of all invoices you have paid in the selected dates." /></p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums whitespace-nowrap text-gray-900 dark:text-slate-50">{formatAmount(stats.paid_amount)}</p>
                  <p className="mt-1 tf-meta">{stats.paid_count} paid of {stats.total_invoices} invoices</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10">
                  <Receipt className="h-5 w-5 text-brand-blue" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('paid')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-teal/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && billingTab === 'invoices' && statusFilter ==='paid' ? 'border-brand-teal/40 ring-brand-teal/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-teal/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Paid</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-teal">{stats.paid_count}</p>
                  <p className="mt-1 tf-meta">Completed payments</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10 ring-1 ring-brand-teal/15 shadow-sm shadow-brand-teal/10">
                  <CheckCircle2 className="h-5 w-5 text-brand-teal" />
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => openListView('open')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-orange/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && billingTab === 'invoices' && statusFilter ==='open' ? 'border-brand-orange/40 ring-brand-orange/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-orange/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider inline-flex items-center gap-1">Open / Pending <InfoHint text="Invoices not paid yet. Pay them on time: while one is past due, new plan and add-on purchases are blocked." /></p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-orange-deep">{stats.open_count}</p>
                  <p className="mt-1 tf-meta">{stats.open_amount > 0 ? `${formatAmount(stats.open_amount)} awaiting payment` : 'Awaiting payment'}</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 ring-1 ring-brand-orange/15 shadow-sm shadow-brand-orange/10">
                  <Clock className="h-5 w-5 text-brand-orange-deep" />
                </span>
              </div>
            </button>
            {/* Opens the Reports tab, so it doesn't duplicate the Total Amount card. */}
            <button
              type="button"
              onClick={() => openListView('all', 'reports')}
              className={`h-full text-left rounded-xl border bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm shadow-brand-cyan/5 ring-1 ring-black/[0.02] dark:ring-white/[0.02] transition-all hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${pageView === 'list' && billingTab === 'reports' ? 'border-brand-cyan/40 ring-brand-cyan/20' : 'border-gray-100 dark:border-slate-700/60 hover:border-brand-cyan/25'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tf-eyebrow tracking-wider">Invoice Reports</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums break-words text-brand-blue">{stats.total_invoices}</p>
                  <p className="mt-1 tf-meta">Invoices all time · Open reports</p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-cyan/10 ring-1 ring-brand-cyan/15 shadow-sm shadow-brand-cyan/10">
                  <FileText className="h-5 w-5 text-brand-cyan" />
                </span>
              </div>
            </button>
          </div>
        )}

        {pageView === 'list' && (
          <>
            {/* Sub-tabs — switch between the invoice list and the reports
                (add-on purchases have their own page). Light underline style
                so it reads as a level below the subscription folder-tabs this
                page sits under. */}
            <div role="tablist" aria-label="Billing sections" className="mb-5 flex items-center gap-6 border-b border-gray-200 dark:border-slate-700">
              {([
                { id: 'invoices', label: 'Invoices', count: filteredInvoices.length },
                { id: 'reports', label: 'Reports', count: null },
              ] as const).map((t) => {
                const active = billingTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setBillingTab(t.id)}
                    className={`tf-tab-line -mb-px ${
                      active
                        ? 'tf-tab-line-active'
                        : ''
                    }`}
                  >
                    {t.label}
                    {t.count !== null && (
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                        active
                          ? 'bg-brand-blue/10 text-brand-blue'
                          : 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {billingTab === 'invoices' && (
              <>
            {!noInvoicesYet && (
            <BillingFilterBar
              search={searchQuery}
              onSearchChange={changeSearch}
              searchLabel="Search invoices"
              searchPlaceholder="Search invoice number, plan, description or payment ID"
              selects={[{ ariaLabel: 'Filter by status', chipLabel: 'Status', value: statusFilter, onChange: (v) => changeStatus(v as StatusFilter), options: STATUS_FILTERS.map(f => ({ value: f.value, label: f.label })) }]}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onDateFromChange={changeDateFrom}
              onDateToChange={changeDateTo}
              filterCount={invoiceFilterCount}
              onClearFilters={clearInvoiceFilters}
            />
            )}

        {/* Loading State — mirrors the invoices table columns (Invoice, Date, Description, Payment, Amount, Status, Actions).
            Only on first load; a Refresh keeps the current rows on screen. */}
        {loading && invoices.length === 0 && (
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
                <div className="grid grid-cols-[200px_160px_minmax(0,1fr)_160px_130px_100px_100px] gap-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/80 dark:bg-slate-800/50 px-4 py-3.5">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="ml-auto h-3 w-16" />
                  <Skeleton className="mx-auto h-3 w-14" />
                  <Skeleton className="ml-auto h-3 w-14" />
                </div>
                <div className="divide-y divide-gray-100">
                  {Array.from({ length: 6 }).map((_, r) => (
                    <div key={r} className="grid grid-cols-[200px_160px_minmax(0,1fr)_160px_130px_100px_100px] items-center gap-4 px-4 py-4">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                        <Skeleton className="h-4 w-28" />
                      </div>
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-4 w-40" />
                      <div className="flex items-center gap-1.5">
                        <Skeleton className="h-3.5 w-3.5 rounded-sm" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <Skeleton className="ml-auto h-4 w-16" />
                      <Skeleton className="mx-auto h-6 w-16 rounded-full" />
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

        {(!loading || invoices.length > 0) && !(error && invoices.length === 0) && filteredInvoices.length === 0 && (
          <IllustratedEmptyState
            illustration={<FolderIconIllustration icon={Receipt} badge={hasInvoiceFilters ? 'search' : undefined} />}
            title={hasInvoiceFilters ? 'No results match these filters' : 'No Billing History'}
            description={hasInvoiceFilters
              ? 'No invoices match the current search, status or date filters.'
              : 'Your billing history will appear here once you make a subscription or addon purchase.'}
            action={hasInvoiceFilters ? { label: 'Clear filters', onClick: clearInvoiceFilters, variant: 'link' } : undefined}
          />
        )}

        {(!loading || invoices.length > 0) && !(error && invoices.length === 0) && filteredInvoices.length > 0 && (
          <KeepHeight settled={!loading} resetKey={`${invoicePageSize}-${filteredInvoices.length}`} className={`overflow-hidden tf-card-soft ${NO_FRAME_BELOW_LG}`}>
            {/* Phone: one card per invoice instead of a sideways-scrolling table */}
            <MobileRecordList className="p-3 max-lg:p-0">
              {paginatedInvoices.map((inv) => (
                <MobileRecordCard
                  key={inv.id}
                  idBadge={
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1 tf-id-chip">
                      <span className="min-w-0 truncate">{inv.invoice_number}</span>
                      <IconButton bare label="Copy invoice number" type="button" onClick={() => copyInvoiceNumber(inv.invoice_number)} className="shrink-0 rounded p-0.5 text-gray-500 hover:bg-gray-100 hover:text-brand-blue dark:hover:bg-slate-800">
                        <CopyIcon copied={copiedInvoice === inv.invoice_number} className="h-3.5 w-3.5" checkClassName="text-emerald-600" />
                      </IconButton>
                    </span>
                  }
                  title={getDescription(inv)}
                  badges={
                    <Badge variant={getStatusVariant(inv.status || '')} className="shrink-0">
                      {getStatusIcon(inv.status)}
                      {getStatusLabel(inv.status)}
                    </Badge>
                  }
                  meta={[
                    { icon: <Calendar className="h-3.5 w-3.5" />, label: formatISTDate(inv.issue_date) },
                    { icon: <CreditCard className="h-3.5 w-3.5" />, label: <span title={getPaymentTitle(inv)}>{getPaymentLabel(inv)}</span> },
                  ]}
                  footer={
                    <>
                      <MobileStatChip tone="info">{formatAmount(inv.total_amount_inr || 0)}</MobileStatChip>
                      {(inv.tax_amount_inr || 0) > 0 && (
                        <MobileStatChip tone="neutral">incl. {formatAmount(inv.tax_amount_inr)} tax</MobileStatChip>
                      )}
                    </>
                  }
                  actions={
                    <RowActions
                      menuLabel="Invoice actions"
                      actions={[
                        ...payAction(inv),
                        { key: 'view', label: 'View', icon: ExternalLink, variant: payableIds.has(inv.id) ? 'default' : 'primary', onClick: () => openInvoice(inv) },
                        { key: 'download', label: 'Download Invoice', icon: Download, loading: downloadingId === inv.id, onClick: () => handleDownloadInvoice(inv) },
                      ]}
                    />
                  }
                />
              ))}
            </MobileRecordList>

            <div className="hidden overflow-x-auto tf-table-shell lg:block">
              <table className="w-full min-w-[800px] tf-premium-table">
                <thead className="bg-white dark:bg-slate-900">
                  <tr className="text-left">
                    <th className="tf-th-cell tf-th w-[200px]">Invoice</th>
                    <th className="tf-th-cell tf-th w-[160px]" aria-sort={billingAriaSort(invoiceSort, 'date')}>
                      <BillingSortHeader label="Date" column="date" sort={invoiceSort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell tf-th">Description</th>
                    <th className="tf-th-cell tf-th w-[160px]">Payment</th>
                    <th className="tf-th-cell text-right tf-th w-[130px]" aria-sort={billingAriaSort(invoiceSort, 'amount')}>
                      <BillingSortHeader label="Amount" column="amount" sort={invoiceSort} onSort={toggleSort} />
                    </th>
                    <th className="tf-th-cell text-center tf-th w-[100px]">Status</th>
                    <th className="tf-th-cell text-right tf-th w-[100px] tf-sticky-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="tf-td">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
                            <FileText className="h-4 w-4 text-brand-blue" />
                          </span>
                          <span className="min-w-0 truncate tf-row-title" title={inv.invoice_number}>
                            {inv.invoice_number}
                          </span>
                          <IconButton bare label="Copy invoice number"
                            type="button"
                            onClick={() => copyInvoiceNumber(inv.invoice_number)}
                            className="shrink-0 rounded p-1 text-gray-500 transition-colors hover:bg-gray-100 hover:text-brand-blue dark:text-slate-500 dark:hover:bg-slate-800"
                          >
                            <CopyIcon copied={copiedInvoice === inv.invoice_number} className="h-3.5 w-3.5" checkClassName="text-emerald-600" />
                          </IconButton>
                        </div>
                      </td>
                      <td className="tf-td whitespace-nowrap tf-body">
                        {formatISTDate(inv.issue_date)}
                      </td>
                      <td className="tf-td">
                        <div className="truncate tf-row-name" title={getDescription(inv)}>
                          {getDescription(inv)}
                        </div>
                        {inv.plan_name && (
                          <div className="mt-0.5 truncate tf-meta">{inv.plan_name.trim()}</div>
                        )}
                        {inv.subscription_start_date && (
                          <div className="mt-0.5 flex items-center gap-1 tf-hint">
                            <Calendar className="h-3 w-3 shrink-0" />
                            {formatISTDate(inv.subscription_start_date)} – {formatISTDate(inv.subscription_end_date)}
                          </div>
                        )}
                      </td>
                      <td className="tf-td">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <CreditCard className="h-3.5 w-3.5 shrink-0 text-gray-500 dark:text-slate-500" />
                          <span className="min-w-0 truncate tf-body" title={getPaymentTitle(inv)}>
                            {getPaymentLabel(inv)}
                          </span>
                        </div>
                      </td>
                      <td className="tf-td text-right">
                        <span className="tf-row-title">
                          {formatAmount(inv.total_amount_inr || 0)}
                        </span>
                        {(inv.tax_amount_inr || 0) > 0 && (
                          <div className="tf-meta">incl. {formatAmount(inv.tax_amount_inr)} tax</div>
                        )}
                      </td>
                      <td className="tf-td text-center">
                        <Badge variant={getStatusVariant(inv.status || '')}>
                          {getStatusIcon(inv.status)}
                          {getStatusLabel(inv.status)}
                        </Badge>
                      </td>
                      <td className="tf-td text-right tf-sticky-col">
                        <RowActions
                          menuLabel="Invoice actions"
                          actions={[
                            ...payAction(inv),
                            { key: 'view', label: 'View', icon: ExternalLink, variant: payableIds.has(inv.id) ? 'default' : 'primary', onClick: () => openInvoice(inv) },
                            { key: 'download', label: 'Download Invoice', icon: Download, loading: downloadingId === inv.id, onClick: () => handleDownloadInvoice(inv) },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </KeepHeight>
        )}

        {(!loading || invoices.length > 0) && !(error && invoices.length === 0) && filteredInvoices.length > 0 && (
          <ListPagination
            currentPage={invoicePage}
            itemsPerPage={invoicePageSize}
            totalItems={filteredInvoices.length}
            onPageChange={setInvoicePage}
            onItemsPerPageChange={setInvoicePageSize}
            itemLabel="invoices"
          />
        )}
              </>
            )}

            {billingTab === 'reports' && (
              // The load error is shown in the banner at the top of the page.
              error && invoices.length === 0 ? null : loading && invoices.length === 0 ? (
                <div className="tf-grid-3">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
                </div>
              ) : (
                <BillingReports<BillingInvoice>
                  invoices={invoices}
                  getDescription={getDescription}
                  onViewInvoices={() => setBillingTab('invoices')}
                />
              )
            )}
          </>
        )}

      </div>
      </div>

      {/* Excel / CSV with a column picker (remembered per list), as on the other exports. */}
      <ExportFormatModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Invoices"
        recordCount={filteredInvoices.length}
        columns={INVOICE_EXPORT_HEADERS}
        columnPrefsKey="billingInvoiceExportColumns"
        onExport={handleExportInvoices}
      />
    </main>
  );
}
