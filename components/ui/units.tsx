'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowRight, Ban, BellRing, Coins, Infinity as InfinityIcon, Info, Lock, Plus, TrendingDown, X, XCircle } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { useBillingHref, withBillingOrigin } from '@/lib/navigation/billingOrigin';

/**
 * THE units-message system — one state model, one vocabulary, a few building
 * blocks, used by every page that shows units (designed and approved on the
 * temporary quota-messages page, 2026-11).
 *
 * States (one rule everywhere):
 *   Healthy       under 90% used
 *   Running low   90% or more used  → an amber reminder, dismissible, never blocks
 *   No units left 100% used (0 left, or over the limit) → a red warning that blocks
 *   Unlimited     no cap
 * Words: "{n} left", "No {Module} units left", "{Module} units";
 * actions "Add units" (primary) and "Upgrade plan" (secondary) — or, without
 * the billing permission, who to ask. Never a dead button.
 */

export type UnitState = 'unlimited' | 'ok' | 'low' | 'out';

export const USAGE_QUOTAS_URL = '/subscription/usage-quotas';
const CURRENT_PLAN_URL = '/subscription/current-plan';

/** The one rule: Running low at 90% used, No units left at 100% used (or over). */
export function unitState(available: number, total: number, unlimited = false): UnitState {
  if (unlimited) return 'unlimited';
  if (available <= 0) return 'out';
  if (total > 0 && (total - available) / total >= 0.9) return 'low';
  return 'ok';
}

const STATE: Record<UnitState, { pill: string; soft: string; bar: string; Icon: ComponentType<{ className?: string }>; iconTone: string; word: string }> = {
  ok: { pill: 'bg-brand-blue/5 text-brand-blue ring-brand-blue/20', soft: 'bg-brand-blue/5 border-brand-blue/20', bar: 'bg-brand-blue', Icon: Coins, iconTone: 'text-brand-blue', word: 'Healthy' },
  low: { pill: 'bg-amber-50 text-amber-800 ring-amber-200', soft: 'bg-amber-50 border-amber-200', bar: 'bg-amber-500', Icon: TrendingDown, iconTone: 'text-amber-600', word: 'Running low' },
  out: { pill: 'bg-red-50 text-red-700 ring-red-200', soft: 'bg-red-50 border-red-200', bar: 'bg-red-500', Icon: Ban, iconTone: 'text-red-600', word: 'No units left' },
  unlimited: { pill: 'bg-green-50 text-green-700 ring-green-200', soft: 'bg-green-50 border-green-200', bar: 'bg-green-500', Icon: InfinityIcon, iconTone: 'text-green-600', word: 'Unlimited' },
};

const fmt = (n: number) => n.toLocaleString('en-IN');

/** Can this viewer buy units (the billing permission)? */
export function useCanBuyUnits(): boolean {
  const { isTenantAdmin, hasPermission } = useAuth();
  return isTenantAdmin || hasPermission('canUpgradePlan');
}

/** Add units (and Upgrade plan) — or who to ask, for a viewer who can't buy. */
export function UnitsActions({ upgrade = false, onAddUnits, size = 'sm' }: {
  /** Also offer Upgrade plan (the blocking states). */
  upgrade?: boolean;
  /** Instead of going to Usage & Quotas (e.g. the invite popup saves itself first). */
  onAddUnits?: () => void;
  size?: 'sm' | 'xs';
}) {
  const canBuy = useCanBuyUnits();
  const billingHref = useBillingHref();
  if (!canBuy) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
        <Lock className="h-3 w-3 shrink-0" aria-hidden /> Ask the account owner or a Billing Manager to add units.
      </span>
    );
  }
  const h = size === 'xs' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-sm';
  const primary = `inline-flex items-center gap-1 rounded-lg font-medium bg-brand-blue text-white hover:bg-brand-blue-2 transition-colors ${h}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {onAddUnits ? (
        <button type="button" onClick={onAddUnits} className={primary}><Plus className="h-3.5 w-3.5" aria-hidden />Add units</button>
      ) : (
        <Link href={billingHref(USAGE_QUOTAS_URL)} className={primary}><Plus className="h-3.5 w-3.5" aria-hidden />Add units</Link>
      )}
      {upgrade && (
        <Link href={billingHref(CURRENT_PLAN_URL)} className={`inline-flex items-center rounded-lg border border-gray-200 bg-white font-medium text-gray-700 hover:border-brand-blue/30 hover:text-brand-blue transition-colors ${h}`}>
          Upgrade plan
        </Link>
      )}
    </span>
  );
}

/** A · Units badge — page and popup headers, table cells. Always "{n} left". */
/** UnitsBadge `className` for a page header: the size and shape of the header's buttons
 *  (tf-btn-md — 40px, rounded-lg, 14px), keeping the badge's state colours. Phones: the
 *  badge spans its row, so its icon + text sit centred. */
export const UNITS_BADGE_AS_BUTTON = '!h-10 !rounded-lg !px-3 !text-sm !font-medium !gap-2 [&>svg]:!h-4 [&>svg]:!w-4 max-sm:!justify-center';

export function UnitsBadge({ module, available, total, unlimited = false, className = '' }: {
  module: string;
  /** null while loading. */
  available: number | null;
  total: number;
  unlimited?: boolean;
  className?: string;
}) {
  if (available === null && !unlimited) {
    return (
      <span role="status" className={`inline-flex h-7 items-center gap-1.5 rounded-full bg-gray-100 px-2.5 text-xs text-gray-500 ring-1 ring-gray-200 ${className}`}>
        <Coins className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none" aria-hidden /> Checking units…
      </span>
    );
  }
  const avail = available ?? 0;
  const st = unitState(avail, total, unlimited);
  const s = STATE[st];
  const label = st === 'unlimited' ? 'Unlimited' : st === 'out' ? (avail < 0 ? `No units left · ${fmt(-avail)} over` : 'No units left') : `${fmt(avail)} left`;
  const tip = st === 'unlimited' ? `${module} units: Unlimited` : `${module} units: ${fmt(Math.max(avail, 0))} of ${fmt(total)} left`;
  return (
    <span role="status" title={tip} aria-label={tip}
      className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold tabular-nums ring-1 ${s.pill} ${className}`}>
      <s.Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  );
}

/** B · Units meter — a quota's card: left of total, a bar, used / held / add-on. */
/** A2 · Units pill — a popup header's compact units: "{n} / {total} left" and a
 *  short bar of what is left, in the state's colours; total and used in the tooltip. */
export function UnitsPill({ module, available, total, unlimited = false, className = '' }: {
  module: string;
  /** null while loading. */
  available: number | null;
  total: number;
  unlimited?: boolean;
  className?: string;
}) {
  if (available === null && !unlimited) {
    return (
      <span role="status" className={`inline-flex h-8 items-center gap-1.5 rounded-full bg-gray-100 px-3 text-xs text-gray-500 ring-1 ring-gray-200 ${className}`}>
        <Coins className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none" aria-hidden /> Checking units…
      </span>
    );
  }
  const avail = available ?? 0;
  const st = unitState(avail, total, unlimited);
  const s = STATE[st];
  const left = total > 0 ? Math.min(100, Math.max(0, Math.round((avail / total) * 100))) : 0;
  const tip = st === 'unlimited'
    ? `${module} units: Unlimited`
    : `${module} units: ${fmt(Math.max(avail, 0))} of ${fmt(total)} left · ${fmt(Math.max(total - avail, 0))} used`;
  return (
    <span role="status" title={tip} aria-label={tip}
      className={`inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 ring-1 ${s.pill} ${className}`}>
      <s.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {st === 'unlimited' ? (
        <span className="text-xs font-semibold">Unlimited</span>
      ) : st === 'out' ? (
        <span className="text-xs font-semibold">{avail < 0 ? `No units left · ${fmt(-avail)} over` : 'No units left'}</span>
      ) : (
        <>
          <span className="text-sm font-semibold tabular-nums">
            {fmt(avail)}<span className="text-xs font-medium opacity-80"> / {fmt(total)} left</span>
          </span>
          <span className="h-1.5 w-12 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700" aria-hidden>
            <span className={`animate-bar-grow origin-left motion-reduce:animate-none block h-full rounded-full ${s.bar}`} style={{ width: `${left}%` }} />
          </span>
        </>
      )}
    </span>
  );
}

export function UnitsMeter({ module, code, available, total, held = 0, addOn = 0, unlimited = false, onAddUnits }: {
  module: string; code?: string; available: number; total: number; held?: number; addOn?: number; unlimited?: boolean; onAddUnits?: () => void;
}) {
  const st = unitState(available, total, unlimited);
  const s = STATE[st];
  const used = Math.max(0, total - available - held);
  const pctLeft = total > 0 ? Math.max(0, Math.round((available / total) * 100)) : 0;
  return (
    <div className="w-full rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="tf-label">{module} units{code && <span className="text-gray-500"> ({code})</span>}</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-gray-900 dark:text-slate-50">
            {st === 'unlimited' ? 'Unlimited' : <>{fmt(Math.max(available, 0))} <span className="text-sm font-medium text-gray-500">of {fmt(total)} left</span></>}
          </p>
        </div>
        <span className={`tf-badge shrink-0 ring-1 ${s.pill}`}>{st === 'ok' ? `${pctLeft}% left` : s.word}</span>
      </div>
      {st !== 'unlimited' && total > 0 && (
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700" role="img" aria-label={`${pctLeft}% left`}>
          <div className={`animate-bar-grow origin-left motion-reduce:animate-none ${s.bar}`} style={{ width: `${Math.min(100, (used / total) * 100)}%` }} />
          {held > 0 && <div className="animate-bar-grow origin-left motion-reduce:animate-none bg-gray-400" style={{ width: `${Math.min(100, (held / total) * 100)}%` }} />}
        </div>
      )}
      {st !== 'unlimited' && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="tf-meta tabular-nums">
            {fmt(used)} used{held > 0 && <> · {fmt(held)} held</>}{addOn > 0 && <> · includes {fmt(addOn)} add-on</>}
          </p>
          {(st === 'low' || st === 'out') && <UnitsActions size="xs" onAddUnits={onAddUnits} />}
        </div>
      )}
    </div>
  );
}

export type UnitsNoticeKind = 'low' | 'out' | 'short' | 'over' | 'info';

/**
 * C · Notice — the one banner.
 *   low   Running low (90%+ used): amber reminder, dismissible for the session
 *   out   No units left: says what is paused; Add units + Upgrade plan
 *   short Not enough for this action: needs {n} · {a} available
 *   over  Over the limit (Usage & Quotas / add-ons): new units cover it first
 *   info  How units work (no action)
 */
export function UnitsNotice({ kind, module, available = 0, total = 0, need = 0, paused, onAddUnits, className = '' }: {
  kind: UnitsNoticeKind;
  module: string;
  available?: number;
  total?: number;
  need?: number;
  /** out: what is paused, e.g. "Scoring resumes". */
  paused?: string;
  onAddUnits?: () => void;
  className?: string;
}) {
  const dismissKey = `units-reminder-dismissed:${module}`;
  const [dismissed, setDismissed] = useState(() => {
    if (kind !== 'low' || typeof window === 'undefined') return false;
    try { return sessionStorage.getItem(dismissKey) === '1'; } catch { return false; }
  });
  if (dismissed) return null;

  const usedPct = total > 0 ? Math.round(((total - available) / total) * 100) : 0;
  const m: Record<UnitsNoticeKind, { st: UnitState; Icon: ComponentType<{ className?: string }>; title: string; body: ReactNode }> = {
    low: { st: 'low', Icon: BellRing, title: `Running low on ${module} units`, body: `${usedPct}% used — ${fmt(available)} of ${fmt(total)} left. Add units now to avoid interruptions.` },
    out: { st: 'out', Icon: Ban, title: `No ${module} units left`, body: `${paused ?? 'This'} is paused until units are added. Nothing already done is affected.` },
    short: { st: 'out', Icon: XCircle, title: `Not enough ${module} units`, body: `This needs ${fmt(need)} · ${fmt(Math.max(available, 0))} available. Select ${fmt(need - Math.max(available, 0))} fewer, or add units.` },
    over: { st: 'out', Icon: XCircle, title: `${fmt(Math.abs(available))} ${module} units over your limit`, body: 'New units cover the overage first, then become available.' },
    info: { st: 'ok', Icon: Info, title: `How ${module} units work`, body: 'Plan units and add-on units are used together. Units are used only when an action completes.' },
  };
  const n = m[kind];
  const s = STATE[n.st];
  const dismiss = () => {
    try { sessionStorage.setItem(dismissKey, '1'); } catch { /* storage blocked: hide for now only */ }
    setDismissed(true);
  };
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border p-3 ${s.soft} ${className}`} role={kind === 'low' || kind === 'info' ? 'status' : 'alert'}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/70 dark:bg-slate-900/40">
        <n.Icon className={`h-4 w-4 ${s.iconTone}`} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900 dark:text-slate-50">{n.title}</p>
        <p className="mt-0.5 text-sm text-gray-700 dark:text-slate-300">{n.body}</p>
        {kind !== 'info' && (
          <div className="mt-2">
            <UnitsActions size="xs" upgrade={kind === 'out' || kind === 'over'} onAddUnits={onAddUnits} />
          </div>
        )}
      </div>
      {kind === 'low' && (
        <button type="button" onClick={dismiss} aria-label="Dismiss reminder" className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-white/60 dark:hover:bg-[var(--surface-hover)] hover:text-gray-700">
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** D · Cost line — inside every confirm that spends units: before → after. */
export function UnitsCost({ module, uses, available, unlimited = false, className = '' }: {
  module: string; uses: number; available: number; unlimited?: boolean; className?: string;
}) {
  const after = available - uses;
  const st: UnitState = unlimited ? 'unlimited' : after < 0 ? 'out' : unitState(after, Math.max(available, 1));
  const s = STATE[st];
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-sm ${s.soft} ${className}`}>
      <Coins className={`h-4 w-4 shrink-0 ${s.iconTone}`} aria-hidden />
      <span className="text-gray-700 dark:text-slate-300">Uses <b className="tabular-nums">{fmt(uses)}</b> {module} unit{uses === 1 ? '' : 's'}</span>
      {unlimited ? (
        <span className="text-green-700">· unlimited plan</span>
      ) : (
        <span className="inline-flex items-center gap-1 tabular-nums text-gray-700 dark:text-slate-300">
          · {fmt(Math.max(available, 0))} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          <b className={after < 0 ? 'text-red-700' : ''}>{after < 0 ? `${fmt(-after)} short` : `${fmt(after)} left`}</b>
        </span>
      )}
    </div>
  );
}

/** E · Units toasts — the same three headings everywhere. */
export const unitsToast = {
  used: (text: string, opts?: { id?: string | number }) => toast.success('Units used', { ...opts, description: text }),
  refunded: (text: string, opts?: { id?: string | number }) => toast.success('Units refunded', { ...opts, description: text }),
  /** Pass the navigate option (e.g. router.push) so Add units moves in-app instead of reloading the page. */
  refused: (text: string, opts?: { id?: string | number; navigate?: (url: string) => void }) =>
    toast.error('Not enough units', {
      id: opts?.id,
      description: text,
      action: { label: 'Add units', onClick: () => { const url = withBillingOrigin(USAGE_QUOTAS_URL, window.location.pathname); if (opts?.navigate) opts.navigate(url); else window.location.assign(url); } },
    }),
};

/** F · The disabled-reason words for a button units block. */
export const noUnitsReason = (module: string) => `No ${module} units left — add units to continue.`;
