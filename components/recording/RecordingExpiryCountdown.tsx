'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatISTStamp, parseIST } from '@/lib/utils/dateUtils';

/** "7d 23h 05m 12s" — days only while there are any. */
function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d > 0 ? `${d}d ` : ''}${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

/**
 * Exact removal time of a candidate recording (plan data retention) with a
 * live countdown. `until` is the backend's view_until (naive IST or ISO with
 * offset). Calls `onExpire` once when the time is reached, so the page can
 * swap the player for the expired state. Renders nothing without a time.
 */
export function RecordingExpiryCountdown({
  until,
  onExpire,
}: {
  until: string | null | undefined;
  onExpire?: () => void;
}) {
  const target = until ? parseIST(until).getTime() : NaN;
  const [now, setNow] = useState(() => Date.now());
  const firedRef = useRef(false);

  useEffect(() => {
    if (isNaN(target)) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [target]);

  const remaining = target - now;

  useEffect(() => {
    if (isNaN(target) || remaining > 0 || firedRef.current) return;
    firedRef.current = true;
    onExpire?.();
  }, [target, remaining, onExpire]);

  if (isNaN(target) || remaining <= 0) return null;

  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-brand-blue/5 px-3 py-2 ring-1 ring-brand-blue/15"
    >
      <Clock className="h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
      <p className="tf-meta min-w-0">
        Recording availability: until{' '}
        <strong className="text-gray-900">{formatISTStamp(until)} IST</strong>
      </p>
      <span className="tf-meta ml-auto shrink-0 font-medium tabular-nums text-brand-blue">
        <span className="sr-only">Time left: </span>
        {formatRemaining(remaining)} left
      </span>
    </div>
  );
}
