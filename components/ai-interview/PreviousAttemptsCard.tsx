'use client';

import { useEffect, useState } from 'react';
import { History, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasReshared } from './AttemptTag';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { formatISTDate } from '@/lib/utils/dateUtils';

const REFERENCE_BADGE = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ring-1 bg-warning-subtle text-warning-strong ring-warning-line';

const statusLabel = (s: string | null) =>
  (s || 'unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const scoreText = (a: PreviousAttempt) => {
  const v = a.capability_score ?? a.score;
  return typeof v === 'number' ? `${Math.round(v * 10) / 10}` : '—';
};

export default function PreviousAttemptsCard({ sessionId, reshareCount, onView }: { sessionId: string; reshareCount?: number | null; onView: (index: number) => void }) {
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

  return (
    <section className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm p-4" aria-label="Previous attempts">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <History className="w-4 h-4 text-brand-blue" aria-hidden />
        <h2 className="text-base font-semibold text-gray-900">Previous attempts ({attempts ? attempts.length : reshareCount})</h2>
        <span className={REFERENCE_BADGE}>Reference only — not the final result</span>
      </div>
      <p className="tf-body-muted mb-3">This candidate was re-shared. The result on this page is the final one (Attempt {(reshareCount ?? 0) + 1}). Earlier attempts are kept here for reference only.</p>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="tf-body-muted">Couldn&apos;t load previous attempts.</span>
          <Button size="sm" variant="secondary" onClick={() => { setError(false); setReloadKey((k) => k + 1); }}>Try again</Button>
        </div>
      ) : !attempts ? (
        <div className="flex items-center gap-2 tf-body-muted"><Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Loading…</div>
      ) : attempts.length === 0 ? (
        <p className="tf-body-muted">No earlier attempts were saved.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {attempts.map((a) => (
            <li key={a.index} className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-sm text-gray-800 min-w-0">
                <b>Attempt {a.attempt_number}</b> · {formatISTDate(a.ended_at || a.reshared_at)} · Score {scoreText(a)} · {statusLabel(a.status)}
              </span>
              <Button size="sm" variant="secondary" onClick={() => onView(a.index)} className="self-start sm:self-auto">View</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
