'use client';

/* Billing History: purchases whose payment went through but are not (yet) applied, or were
   refunded. Labels and reasons come from the server (GET /addons/transactions:
   status_label / status_reason / status_tone / can_retry; app/services/failed_purchases.py),
   so the wording stays the same everywhere. Paid rows are not listed here: they are in the invoices. */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Clock, RotateCcw, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '@/lib/services/api';
import { showErrorToast } from '@/lib/utils/errorToast';
import { formatIST } from '@/lib/utils/dateUtils';

export interface PurchaseRow {
  id: string;
  addon_name: string;
  amount: number;
  currency: string;
  transaction_type: string;
  status: string;
  razorpay_payment_id: string | null;
  transaction_date: string | null;
  created_at: string | null;
  purchase_state?: string;
  status_label?: string;
  status_reason?: string | null;
  status_tone?: 'success' | 'info' | 'danger' | 'neutral';
  can_retry?: boolean;
}

// Shown here: everything a tenant may be wondering about. Paid / never-paid rows are not.
const SHOWN = ['waiting', 'failed_retry', 'failed_refund', 'failed_support', 'refunded'];
const RECENT_REFUND_DAYS = 90;

const TONE: Record<string, string> = {
  success: 'bg-brand-teal/10 text-brand-teal ring-brand-teal/25',
  info: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/25',
  danger: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/20 dark:text-red-300 dark:ring-red-800/40',
  neutral: 'bg-gray-100 text-gray-700 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
};

function StatusIcon({ state }: { state?: string }) {
  if (state === 'paid') return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />;
  if (state === 'waiting') return <Clock className="h-3.5 w-3.5" aria-hidden />;
  if (state === 'refunded') return <Undo2 className="h-3.5 w-3.5" aria-hidden />;
  return <AlertCircle className="h-3.5 w-3.5" aria-hidden />;
}

export function PurchaseStatusBadge({ row }: { row: Pick<PurchaseRow, 'purchase_state' | 'status_label' | 'status_tone' | 'status'> }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[row.status_tone || 'neutral']}`}>
      <StatusIcon state={row.purchase_state} />
      {row.purchase_state === 'paid' ? 'Paid ✓' : (row.status_label || row.status)}
    </span>
  );
}

const isShown = (r: PurchaseRow) => {
  if (!SHOWN.includes(r.purchase_state || '')) return false;
  if (r.purchase_state !== 'refunded') return true;
  const when = Date.parse(r.transaction_date || r.created_at || '');
  return Number.isFinite(when) && Date.now() - when < RECENT_REFUND_DAYS * 86400000;
};

export default function PurchaseStatusPanel({ canRetry }: { canRetry: boolean }) {
  const [rows, setRows] = useState<PurchaseRow[]>([]);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/addons/transactions', { params: { limit: 200 } });
      const data: PurchaseRow[] = res.data?.data ?? [];
      setRows(data.filter(isShown));
    } catch {
      // Not critical for the invoices page: the panel just stays hidden.
      setRows([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on open
    load();
    // A purchase that is still being applied usually settles within minutes.
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const retry = async (row: PurchaseRow) => {
    setRetryingId(row.id);
    try {
      const res = await api.post('/addons/retry-activation', { billing_txn_id: row.id });
      toast.success(res.data?.message || 'Your purchase has been applied.');
      await load();
    } catch (err) {
      showErrorToast(err, "Couldn't apply your purchase. Please contact support.");
    } finally {
      setRetryingId(null);
    }
  };

  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="purchase-status-title" className="mb-5 rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-900 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="purchase-status-title" className="text-sm font-semibold text-gray-900 dark:text-slate-100">Purchase status</h2>
        <Link href="/subscription/add-on-purchases" className="text-xs font-medium text-brand-blue hover:underline">All add-on purchases</Link>
      </div>
      <ul className="divide-y divide-gray-100 dark:divide-slate-800">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-gray-900 dark:text-slate-100">{r.addon_name}</span>
                <PurchaseStatusBadge row={r} />
              </div>
              {r.status_reason && <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">{r.status_reason}</p>}
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-500">
                {r.currency === 'INR' ? '₹' : `${r.currency} `}{r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                {r.transaction_date ? ` · ${formatIST(r.transaction_date)}` : ''}
                {r.razorpay_payment_id ? ` · Payment ${r.razorpay_payment_id}` : ''}
              </p>
            </div>
            {r.can_retry && (
              <button
                type="button"
                onClick={() => retry(r)}
                disabled={!canRetry || retryingId === r.id}
                title={canRetry ? "Apply it again. You won't be charged again." : 'Your role cannot do this; ask the account owner or a Billing Manager.'}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-blue/30 px-3 py-1.5 text-sm font-medium text-brand-blue hover:bg-brand-blue/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className={`h-4 w-4 ${retryingId === r.id ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden />
                {retryingId === r.id ? 'Retrying…' : 'Retry'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
