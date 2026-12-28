'use client';

/**
 * Red "invoice overdue" banner on every dashboard page while the Control Plane
 * has the subscription PAST_DUE. Shown to users who can see the current plan
 * (the status endpoint is 403 for others, so nothing renders); "Pay now" only
 * for users who can pay (Upgrade Plan permission). Reads GET /billing/status on
 * load, on tab focus, every 5 minutes and after a payment.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Loader2 } from 'lucide-react';
import api from '@/lib/services/api';
import { BILLING_STATUS_CHANGED_EVENT, usePayInvoice } from '@/lib/hooks/usePayInvoice';

interface OverdueInvoice {
  id: number;
  invoice_number: string;
  total_amount: number;
  due_date?: string | null;
}

interface BillingStatus {
  past_due: boolean;
  overdue_invoice?: OverdueInvoice | null;
  message?: string | null;
  can_pay?: boolean;
}

const REFRESH_MS = 5 * 60 * 1000;

export default function OverdueInvoiceBanner() {
  const [st, setSt] = useState<BillingStatus | null>(null);
  const { payInvoice, payingId } = usePayInvoice();

  const load = useCallback(async (fresh = false) => {
    try {
      const res = await api.get(`/billing/status${fresh ? '?fresh=true' : ''}`);
      setSt((res.data?.data as BillingStatus) || null);
    } catch {
      setSt(null); // no access or billing unreachable: show nothing
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => load(), REFRESH_MS);
    const onFocus = () => load();
    const onChanged = () => load(true);
    window.addEventListener('focus', onFocus);
    window.addEventListener(BILLING_STATUS_CHANGED_EVENT, onChanged);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(BILLING_STATUS_CHANGED_EVENT, onChanged);
    };
  }, [load]);

  if (!st?.past_due) return null;
  const inv = st.overdue_invoice;
  const amount = inv ? `₹${Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';
  const text = inv
    ? `Your invoice ${inv.invoice_number} of ${amount} is overdue. Pay now to avoid suspension.`
    : (st.message || 'An invoice is overdue. Pay now to avoid suspension.');
  const paying = inv ? payingId === inv.id : false;

  return (
    <div role="alert" className="border-b bg-red-50 border-red-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 shrink-0 dark:bg-red-950/40 dark:border-red-900">
      <div className="flex items-center gap-3 min-w-0">
        <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
        <p className="text-sm text-red-800 dark:text-red-200 min-w-0">
          {text}
          {!st.can_pay && ' Ask your account owner or billing admin to pay it.'}
        </p>
      </div>
      {st.can_pay && inv && (
        <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-auto sm:ml-auto">
          <button
            type="button"
            disabled={paying}
            onClick={async () => { await payInvoice(inv.id, inv.invoice_number); }}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1.5"
          >
            {paying && <Loader2 className="w-4 h-4 animate-spin" />}
            Pay now
          </button>
        </div>
      )}
      {st.can_pay && !inv && (
        <Link
          href="/subscription/billing-history"
          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0 whitespace-nowrap self-end sm:self-auto sm:ml-auto"
        >
          Open Billing History
        </Link>
      )}
    </div>
  );
}
