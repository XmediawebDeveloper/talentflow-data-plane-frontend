'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { assessmentService } from '@/lib/services/assessmentService';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import { UnitsBadge, unitState } from '@/components/ui/units';
import { Skeleton } from '@/components/ui/skeleton';
import type { InviteKind } from './inviteVersions';

export type InviteQuotaStats = { total_quota: number; consumed: number; pending: number; available: number };

/** Unlimited plans report a very large quota. */
export const isUnlimitedQuota = (s: InviteQuotaStats | null) => !!s && s.total_quota >= 999999;

/* The units system's colours per state (components/ui/units.tsx). */
const LOOK = {
  ok: { shell: 'border-brand-blue/20 bg-brand-blue/5', pill: 'bg-brand-blue/5 text-brand-blue ring-brand-blue/20', bar: 'bg-brand-blue' },
  low: { shell: 'border-amber-200 bg-amber-50', pill: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500' },
  out: { shell: 'border-red-200 bg-red-50', pill: 'bg-red-50 text-red-700 ring-red-200', bar: 'bg-red-500' },
};

/**
 * The invite popup's units, in its header (Assessment units for assessments,
 * AI Interview units for AI interviews), in the units system's words and
 * colours: "{available} of {total} left", a thin bar (used, then held by open
 * invitations in grey) and a state chip (% left / Running low / No units
 * left); under it the total, what attended candidates used and what pending
 * invitations hold. Read once per opening, and again whenever `refreshKey`
 * changes (a Copy Link used a unit). `onStats` hands the numbers to the
 * popup so Send is held back when they run short. `action` (the popup's
 * Add-ons) sits beside the figures, on every limited plan.
 */
export default function InviteQuotaBar({ kind, onStats, refreshKey = 0, action }: {
  kind: InviteKind;
  onStats?: (s: InviteQuotaStats | null) => void;
  refreshKey?: number;
  action?: ReactNode;
}) {
  const [stats, setStats] = useState<InviteQuotaStats | null>(null);
  const [loading, setLoading] = useState(true);
  const noun = kind === 'interview' ? 'AI Interview' : 'Assessment';

  useEffect(() => {
    let cancelled = false;
    const load = kind === 'interview' ? aiInterviewService.getInvitationStats() : assessmentService.getInvitationStats();
    void load
      .then((s) => { if (!cancelled) { setStats(s); onStats?.(s); } })
      .catch(() => { if (!cancelled) onStats?.(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, refreshKey]);

  const shell = 'flex flex-col gap-1 min-w-0 w-full sm:w-auto sm:max-w-[32.5rem] sm:flex-1 rounded-lg border px-3 py-2';
  const title = <span className="min-w-0 truncate text-2xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-300 whitespace-nowrap">{noun} units</span>;
  if (loading) {
    return (
      <div aria-busy="true" aria-label={`Loading ${noun} units`} className={`${shell} ${LOOK.ok.shell}`}>
        <div className="flex items-center gap-3 min-w-0">
          <Skeleton className="h-3 w-24 shrink-0" />
          <Skeleton className="h-4 w-20 shrink-0" />
          <Skeleton className="h-1.5 flex-1 min-w-8 rounded-full" />
          <Skeleton className="h-4 w-14 shrink-0 rounded-full" />
        </div>
        <Skeleton className="h-3 w-64 max-w-full" />
      </div>
    );
  }
  if (!stats) return null;
  if (isUnlimitedQuota(stats)) {
    return (
      <div className={`${shell} border-green-200 bg-green-50`}>
        <div className="flex items-center justify-between gap-3 min-w-0">
          {title}
          <UnitsBadge module={noun} available={null} total={0} unlimited />
        </div>
      </div>
    );
  }

  const { total_quota, consumed, pending, available } = stats;
  /* A reply without the figures: show no bar rather than crash the popup. */
  if ([total_quota, consumed, pending, available].some((n) => typeof n !== 'number')) return null;
  const st = unitState(available, total_quota);
  const look = LOOK[st === 'unlimited' ? 'ok' : st];
  const pct = (n: number) => (total_quota > 0 ? Math.min(100, (n / total_quota) * 100) : 0);
  const pctLeft = Math.max(0, Math.round(pct(available)));
  const chip = st === 'out'
    ? (available < 0 ? `No units left · ${(-available).toLocaleString()} over` : 'No units left')
    : st === 'low' ? 'Running low' : `${pctLeft}% left`;

  return (
    <div className={`${shell} ${look.shell}`}>
      {/* The figures, and Add-ons beside them on the same line — never a row of its own. */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          {/* Units, {n} of {total} left, the bar and the state chip — one line from sm.
              Phones, two lines: Units · state chip, then {n} of {total} left · the bar. */}
          <div className="flex flex-nowrap items-center gap-x-3 min-w-0 max-sm:flex-wrap max-sm:gap-y-1">
            {title}
            <span className="shrink-0 text-sm tabular-nums font-semibold whitespace-nowrap text-gray-900 dark:text-slate-50 max-sm:order-4">
              {Math.max(available, 0).toLocaleString()}
              <span className="font-medium text-gray-500"> of {total_quota.toLocaleString()} left</span>
            </span>
            <div className="flex h-1.5 flex-1 min-w-8 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700 max-sm:order-5" role="img" aria-label={`${pctLeft}% of ${noun} units left`}>
              <div className={`animate-bar-grow origin-left motion-reduce:animate-none h-full ${look.bar}`} style={{ width: `${pct(consumed)}%` }} />
              <div className="animate-bar-grow origin-left motion-reduce:animate-none h-full bg-gray-400" style={{ width: `${pct(pending)}%` }} />
            </div>
            <span
              title={st === 'out' ? `No ${noun} units left — sending is paused until units are added.` : undefined}
              className={`tf-badge shrink-0 ring-1 !text-2xs font-semibold ${look.pill} max-sm:order-2 max-sm:ml-auto`}
            >
              {chip}
            </span>
            {/* Phones: ends line 1 (title · chip). */}
            <span aria-hidden="true" className="hidden max-sm:order-3 max-sm:block max-sm:h-0 max-sm:basis-full" />
          </div>
          {/* The totals, then what pending invitations hold — a line each. */}
          <p className="flex flex-col gap-y-0.5 tf-micro-hint leading-4 font-medium text-foreground tabular-nums">
            <span>Total {total_quota.toLocaleString()} · {consumed.toLocaleString()} used (attended) · {pending.toLocaleString()} held (pending invitations)</span>
            {pending > 0 && (
              <span className="inline-flex items-start gap-1">
                <Info className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                {pending.toLocaleString()} held by pending invitations — freed when an invite expires or is revoked.
              </span>
            )}
          </p>
        </div>
        {action && <span className="shrink-0">{action}</span>}
      </div>
    </div>
  );
}
