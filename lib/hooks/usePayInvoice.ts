'use client';

/**
 * Pay an unpaid Control Plane invoice (overdue / open) with Razorpay.
 * create-order -> checkout -> verify. The Razorpay webhook settles it too if the
 * browser closes after paying, so a "processing" answer is still a success.
 * Fires BILLING_STATUS_CHANGED_EVENT so the overdue banner and lists re-read.
 */
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import api from '@/lib/services/api';
import { useRazorpay } from '@/lib/hooks/useRazorpay';
import { useAuth } from '@/lib/hooks/useAuth';
import { showErrorToast } from '@/lib/utils/errorToast';
import type { PriceBreakdownData } from '@/components/billing/PriceBreakdown';

export const BILLING_STATUS_CHANGED_EVENT = 'tf:billing-status-changed';

export type PayInvoiceOutcome = 'paid' | 'processing' | 'refund_needed' | 'cancelled' | 'failed';

interface CreateOrderData {
  order_id: string;
  amount: number;
  currency: string;
  breakdown?: PriceBreakdownData;
  invoice?: { invoice_number?: string };
}

function errorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (detail && typeof detail === 'object' && 'message' in detail) {
    return String((detail as { message?: unknown }).message || fallback);
  }
  return fallback;
}

export function usePayInvoice() {
  const { openCheckout } = useRazorpay();
  const { user } = useAuth();
  const [payingId, setPayingId] = useState<number | null>(null);

  const payInvoice = useCallback(async (invoiceId: number, invoiceNumber?: string): Promise<PayInvoiceOutcome> => {
    setPayingId(invoiceId);
    try {
      let order: CreateOrderData;
      try {
        const res = await api.post(`/billing/invoices/${invoiceId}/pay/create-order`);
        order = res.data?.data as CreateOrderData;
      } catch (err) {
        toast.error('Could not start the payment', { description: errorMessage(err, 'Please try again.') });
        return 'failed';
      }
      const label = order.invoice?.invoice_number || invoiceNumber || 'invoice';
      let rz;
      try {
        rz = await openCheckout({
          orderId: order.order_id,
          amount: order.amount,
          currency: order.currency || 'INR',
          breakdown: order.breakdown,
          planName: label,
          description: `Invoice ${label}`,
          userName: (user as { name?: string } | null)?.name,
          userEmail: (user as { email?: string } | null)?.email,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/cancel/i.test(msg)) return 'cancelled';
        toast.error('Payment failed', { description: msg || 'Please try again.' });
        return 'failed';
      }
      try {
        const res = await api.post(`/billing/invoices/${invoiceId}/pay/verify`, {
          razorpay_order_id: rz.razorpay_order_id,
          razorpay_payment_id: rz.razorpay_payment_id,
          razorpay_signature: rz.razorpay_signature,
        });
        const data = res.data?.data || {};
        if (res.status === 202 || data.status === 'processing') {
          toast.success('Payment received', { description: data.message || 'We are confirming it with billing.' });
          return 'processing';
        }
        if (data.status === 'refund_needed') {
          toast.error('Payment not applied', { description: data.message || 'Your payment will be refunded.' });
          return 'refund_needed';
        }
        toast.success(`Invoice ${label} paid`, { description: 'Thank you. Your subscription is up to date.' });
        return 'paid';
      } catch (err) {
        showErrorToast(err, 'We received your payment but could not confirm it yet', {
          description: 'It will be confirmed automatically in a few minutes. Contact support if it is not.',
        });
        return 'processing';
      }
    } finally {
      setPayingId(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(BILLING_STATUS_CHANGED_EVENT));
    }
  }, [openCheckout, user]);

  return { payInvoice, payingId };
}
