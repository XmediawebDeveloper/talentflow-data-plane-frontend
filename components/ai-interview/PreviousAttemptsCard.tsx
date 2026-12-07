'use client';

import { useEffect, useState } from 'react';
import { History, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasReshared } from './AttemptTag';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { formatISTDate } from '@/lib/utils/dateUtils';

const statusLabel = (s: string | null) =>
  (s || 'unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const scoreText = (v: number | null | undefined) =>
  typeof v === 'number' ? `${Math.round(v * 10) / 10}` : '—';

/** The latest attempt, read from the page's own session (the card lists every attempt). */
export interface LatestAttemptRow {
  endedAt?: string | null;
  score?: number | null;
  status?: string | null;
}

/** "All attempts (n)": one row per attempt of a re-shared candidate, each with a View button. */
export default function PreviousAttemptsCard({ sessionId, reshareCount, latest, onView }: {
  sessionId: string;
  reshareCount?: number | null;
  latest?: LatestAttemptRow;
  /** index = an earlier attempt (0-based); null = the latest. */
  onView: (index: number | null) => void;
}) {
  const [attempts, setAttempts] = useState<PreviousAttempt[] | null>(null);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!sessionId || !hasReshared(reshareCount)) return;
    let alive = true;
    aiInterviewService.getPreviousAttempts(sessionId)
      .then((r) => { if (alive) setAttempts(r.attempts); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [sessionId, reshareCount, reloadKey]);

  if (!hasReshared(reshareCount)) return null;
  const total = (reshareCount as number) + 1;
  const earlier = attempts ? [...attempts].sort((a, b) => a.attempt_number - b.attempt_number) : [];

  return (
    <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm p-4" aria-label="All attempts">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <History className="w-4 h-4 text-brand-blue" aria-hidden />
        <h2 className="text-base font-semibold text-gray-900">All attempts ({total})</h2>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="tf-body-muted">Couldn&apos;t load the attempts.</span>
          <Button size="sm" variant="secondary" onClick={() => { setError(false); setReloadKey((k) => k + 1); }}>Try again</Button>
        </div>
      ) : !attempts ? (
        <div className="flex items-center gap-2 tf-body-muted"><Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Loading…</div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {earlier.map((a) => (
            <li key={a.index} className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-sm text-gray-800 min-w-0">
                <b>Attempt {a.attempt_number}</b> · {formatISTDate(a.ended_at || a.reshared_at)} · Score {scoreText(a.capability_score ?? a.score)} · {statusLabel(a.status)}
              </span>
              <Button size="sm" variant="secondary" onClick={() => onView(a.index)} className="self-start sm:self-auto">View</Button>
            </li>
          ))}
          <li className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="text-sm text-gray-800 min-w-0">
              <b>Attempt {total}</b> · Latest{latest?.endedAt ? ` · ${formatISTDate(latest.endedAt)}` : ''} · Score {scoreText(latest?.score)} · {statusLabel(latest?.status ?? null)}
            </span>
            <Button size="sm" variant="secondary" onClick={() => onView(null)} className="self-start sm:self-auto">View</Button>
          </li>
        </ul>
      )}
    </section>
  );
}
