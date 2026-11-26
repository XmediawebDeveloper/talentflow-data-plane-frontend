'use client';

import { ArrowLeft, ArrowRight, BarChart3, CreditCard, Database, ShieldCheck, Video, X, Check } from 'lucide-react';
import type { IconComponent } from '@/lib/types/icon';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

export type UnitKey = 'RU' | 'RS' | 'AS' | 'AIU';

export interface UnitRow {
  key: UnitKey;
  available: number;
  /** Units the blocked action needs; omitted when unknown. */
  required?: number;
  /** Defaults to `available >= (required ?? 1)`. */
  sufficient?: boolean;
}

const UNIT_META: Record<UnitKey, { label: string; Icon: IconComponent }> = {
  RU: { label: 'Resume Storage', Icon: Database },
  RS: { label: 'Resume Scoring', Icon: BarChart3 },
  AS: { label: 'Assessment', Icon: ShieldCheck },
  AIU: { label: 'AI Interview', Icon: Video },
};

interface InsufficientUnitsDialogProps {
  /** Why the action is blocked. */
  message: string;
  units: UnitRow[];
  /** Small print under the unit list. */
  note?: string;
  onBuyUnits: () => void;
  /** Secondary button (and the ✕ / Escape when shown as a modal). */
  onSecondary: () => void;
  secondaryLabel: string;
  /** `modal`: over the page with a scrim. `page`: the card alone, centred in the page. */
  variant?: 'modal' | 'page';
}

/**
 * "Insufficient Units": shown when an action (creating a JD …) is blocked
 * because the unit balance is used up. One row per unit type with what is
 * left, an orange "Buy Units & Continue" and a way back.
 */
export default function InsufficientUnitsDialog({
  message,
  units,
  note,
  onBuyUnits,
  onSecondary,
  secondaryLabel,
  variant = 'modal',
}: InsufficientUnitsDialogProps) {
  const rows = units.map((u) => ({ ...u, ok: u.sufficient ?? u.available >= (u.required ?? 1) }));
  const shortCount = rows.filter((r) => !r.ok).length;

  const card = (
    <div
      role={variant === 'modal' ? undefined : 'alert'}
      className="relative my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/20"
    >
      {/* Top accent bar */}
      <div aria-hidden="true" className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600" />

      {variant === 'modal' && (
        <IconButton bare label="Close"
          onClick={onSecondary}
          className="absolute right-3 top-4 rounded-full p-2 text-gray-500 hover:bg-slate-100 hover:text-gray-700 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="h-5 w-5" />
        </IconButton>
      )}

      <div className="p-5 sm:p-8">
        {/* Header */}
        <header className="mb-6 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-orange-100 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-300 shadow-sm">
            <CreditCard className="h-7 w-7" aria-hidden="true" />
            <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-4 w-4">
              <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping motion-reduce:animate-none" />
              <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-2xs font-bold text-white">!</span>
            </span>
          </div>
          <div className="min-w-0 flex-1 sm:pr-6">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Insufficient Units</h2>
              <span className="inline-flex items-center rounded-full border border-rose-100 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                Action Blocked
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{message}</p>
          </div>
        </header>

        {/* Unit breakdown */}
        {rows.length > 0 && (
          <section aria-label="Unit balance by type" className="mb-6">
            <div className="mb-2.5 flex items-center justify-between gap-3 px-0.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Unit Balance</span>
              {shortCount > 0 && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {shortCount} {shortCount === 1 ? 'type' : 'types'} unavailable
                </span>
              )}
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 shadow-sm">
              {rows.map((r) => {
                const { label, Icon } = UNIT_META[r.key];
                return (
                  <li key={r.key} className="flex items-center justify-between gap-3 p-3 sm:px-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                        <Icon className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      </span>
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100" title={label}>{label}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {r.required != null && r.required > 0 && (
                        <span className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 sm:inline-block">
                          Needs {r.required} unit{r.required !== 1 ? 's' : ''}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 xs:px-2.5 py-1 text-xs font-semibold ${
                          r.ok
                            ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-300'
                        }`}
                      >
                        {r.ok ? <Check className="h-3.5 w-3.5 max-xs:hidden" aria-hidden="true" /> : <X className="h-3.5 w-3.5 max-xs:hidden" aria-hidden="true" />}
                        {r.available.toLocaleString()} Available
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            {note && <p className="tf-meta mt-2 px-0.5">{note}</p>}
          </section>
        )}

        {/* Actions */}
        <footer className="space-y-3">
          <button
            type="button"
            onClick={onBuyUnits}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 text-sm font-medium text-white shadow-sm transition-all hover:from-orange-600 hover:to-orange-700 hover:shadow active:scale-[0.99] motion-reduce:transition-none"
          >
            Buy Units &amp; Continue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSecondary}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-all hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500" aria-hidden="true" />
            {secondaryLabel}
          </button>
        </footer>
      </div>
    </div>
  );

  if (variant === 'page') {
    return <div className="tf-page tf-page-pad flex items-center justify-center">{card}</div>;
  }

  return (
    <ModalA11y onClose={onSecondary}>
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/30 p-4 backdrop-blur-md sm:p-6 max-sm:items-end max-sm:p-0 max-sm:[&>*:first-child]:!max-w-full max-sm:[&>*:first-child]:!max-h-[92dvh] max-sm:[&>*:first-child]:!rounded-b-none max-sm:[&>*:first-child]:!rounded-t-2xl max-sm:[&>*:first-child]:!mb-0">
        {card}
      </div>
    </ModalA11y>
  );
}
