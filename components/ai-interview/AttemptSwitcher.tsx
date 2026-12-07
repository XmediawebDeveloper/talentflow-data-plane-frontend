'use client';

import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { hasReshared } from './AttemptTag';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { formatISTDate } from '@/lib/utils/dateUtils';

/**
 * Shown on every attempt's result page of a re-shared candidate: which attempt is on
 * screen, and a chip per attempt to switch. Every attempt is a full result — none is
 * treated as less real than another. The latest attempt's chip opens the page without
 * the `attempt` parameter; an earlier one opens `?attempt=<index>`.
 */
export default function AttemptSwitcher({
  sessionId,
  reshareCount,
  currentAttempt,
  completedAt,
  onSelect,
}: {
  sessionId: string;
  reshareCount?: number | null;
  /** The attempt on screen (1 = first). */
  currentAttempt: number;
  completedAt?: string | null;
  /** index = an earlier attempt (0-based); null = the latest. */
  onSelect: (index: number | null) => void;
}) {
  const [attempts, setAttempts] = useState<PreviousAttempt[] | null>(null);

  useEffect(() => {
    if (!sessionId || !hasReshared(reshareCount)) return;
    let alive = true;
    aiInterviewService.getPreviousAttempts(sessionId)
      .then((r) => { if (alive) setAttempts(r.attempts); })
      .catch(() => { /* the chips still work; only the re-share line is missing */ });
    return () => { alive = false; };
  }, [sessionId, reshareCount]);

  if (!hasReshared(reshareCount)) return null;
  const total = (reshareCount as number) + 1;
  // The re-share that started this attempt is the one recorded when the attempt before it was replaced.
  const startedBy = currentAttempt > 1 ? attempts?.find((a) => a.attempt_number === currentAttempt - 1) : undefined;

  return (
    <section
      role="status"
      aria-label="Attempts of this candidate"
      className="mb-6 rounded-xl border border-brand-blue/20 bg-brand-blue/5 ring-1 ring-brand-blue/10 shadow-sm p-4 flex flex-col gap-3"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm font-semibold text-gray-900 min-w-0">
          <Layers className="w-4 h-4 mt-0.5 shrink-0 text-brand-blue" aria-hidden />
          <span>
            Showing the result of Attempt {currentAttempt} of {total}
            {' · '}{completedAt ? `completed ${formatISTDate(completedAt)}` : 'not completed yet'}
          </span>
        </p>
        <div role="group" aria-label="Switch attempt" className="inline-flex flex-wrap gap-1 self-start rounded-lg bg-white p-1 ring-1 ring-brand-blue/15">
          {Array.from({ length: total }, (_, i) => {
            const n = i + 1;
            const isLatest = n === total;
            const current = n === currentAttempt;
            return (
              <button
                key={n}
                type="button"
                aria-current={current ? 'page' : undefined}
                onClick={() => { if (!current) onSelect(isLatest ? null : i); }}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 ${
                  current ? 'bg-brand-blue text-white shadow-sm' : 'text-gray-700 hover:bg-brand-blue/10'
                }`}
              >
                Attempt {n}{isLatest ? ' · Latest' : ''}
              </button>
            );
          })}
        </div>
      </div>
      {startedBy && (
        <p className="text-sm text-gray-600">
          Re-shared on {startedBy.reshared_at ? formatISTDate(startedBy.reshared_at) : '—'}
          {startedBy.reason ? ` · Reason: ${startedBy.reason}` : ''}
          {' · '}{startedBy.free_reshare ? 'Free (problem on our side)' : 'Used a new interview unit'}
        </p>
      )}
    </section>
  );
}
