'use client';

/**
 * Pre-payment price summary (enhancement #8).
 *
 * Every create-order endpoint returns a `breakdown` built from the same numbers the
 * Razorpay order was created with. useRazorpay().openCheckout({ ..., breakdown })
 * calls confirmPriceBreakdown() first, so the tenant sees line items, subtotal, GST
 * and the total BEFORE the Razorpay popup opens. Nothing here is recomputed in the
 * browser: the numbers are shown exactly as the server sent them.
 */
import { createRoot } from 'react-dom/client';
import { ModalA11y } from '@/components/ui/modal-a11y';

export interface PriceBreakdownLine {
  label: string;
  quantity: number;
  amount: number;
}

export interface PriceBreakdownData {
  line_items: PriceBreakdownLine[];
  base: number;
  db_fee: number;
  subtotal: number;
  gst_rate: number;
  gst_total: number;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  gst_split_known: boolean;
  gst_lines: { label: string; amount: number }[];
  total: number;
  currency: string;
}

export function formatMoney(value: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

/** Presentational breakdown table; reusable on any page. */
export function PriceBreakdown({ breakdown }: { breakdown: PriceBreakdownData }) {
  const cur = breakdown.currency || 'INR';
  const gstLines = breakdown.gst_lines?.length
    ? breakdown.gst_lines
    : [{ label: `GST ${breakdown.gst_rate}%`, amount: breakdown.gst_total }];
  return (
    <div className="text-sm text-gray-700">
      <ul className="space-y-2">
        {breakdown.line_items.map((item, i) => (
          <li key={i} className="flex items-start justify-between gap-4">
            <span>
              {item.label}
              {item.quantity > 1 && <span className="text-gray-500"> &times; {item.quantity}</span>}
            </span>
            <span className="tabular-nums whitespace-nowrap">{formatMoney(item.amount, cur)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 border-t border-gray-200 pt-3 space-y-1.5">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(breakdown.subtotal, cur)}</span>
        </div>
        {gstLines.map((g, i) => (
          <div key={i} className="flex justify-between text-gray-600">
            <span>{g.label}</span>
            <span className="tabular-nums">{formatMoney(g.amount, cur)}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 border-t border-gray-200 pt-3 flex justify-between text-base font-semibold text-gray-900">
        <span>Total to pay</span>
        <span className="tabular-nums">{formatMoney(breakdown.total, cur)}</span>
      </div>
      {!breakdown.gst_split_known && breakdown.gst_total > 0 && (
        <p className="mt-2 text-xs text-gray-500">
          Your invoice shows GST as CGST + SGST or IGST based on your billing state.
        </p>
      )}
    </div>
  );
}

function ConfirmDialog({ breakdown, title, onDone }: {
  breakdown: PriceBreakdownData; title: string; onDone: (ok: boolean) => void;
}) {
  return (
    <ModalA11y onClose={() => onDone(false)} innerDialog>
      <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4 max-sm:items-end max-sm:p-0">
        <div role="dialog" aria-modal="true" aria-labelledby="price-confirm-title"
          className="w-full max-w-md rounded-xl bg-white shadow-xl p-6 max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
          <h2 id="price-confirm-title" className="text-lg font-semibold text-gray-900">{title}</h2>
          <p className="mt-1 mb-4 tf-hint text-gray-500">Check the amount before you pay.</p>
          <PriceBreakdown breakdown={breakdown} />
          <div className="mt-6 flex justify-end gap-3 max-sm:flex-col-reverse">
            <button type="button" onClick={() => onDone(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 max-sm:w-full">
              Cancel
            </button>
            <button type="button" autoFocus onClick={() => onDone(true)}
              className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 max-sm:w-full">
              Pay {formatMoney(breakdown.total, breakdown.currency || 'INR')}
            </button>
          </div>
        </div>
      </div>
    </ModalA11y>
  );
}

/** Show the summary in a modal; resolves true on "Pay", false on Cancel / Escape. */
export function confirmPriceBreakdown(
  breakdown: PriceBreakdownData, title = 'Payment summary',
): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(true);
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      setTimeout(() => { root.unmount(); host.remove(); }, 0);
      resolve(ok);
    };
    root.render(<ConfirmDialog breakdown={breakdown} title={title} onDone={done} />);
  });
}
