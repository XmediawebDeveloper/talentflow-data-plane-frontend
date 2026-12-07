'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { History, Eye, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assessmentService,
  type PreviousAttempt,
} from '@/lib/services/assessmentService';
import { currentResultReturnTo, RESULT_RETURN_TO_PARAM } from '@/lib/utils/resultReturnContext';
import { hasReshares } from '@/lib/utils/attempts';
import { formatISTStamp } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';

function statusLabel(a: PreviousAttempt): string {
  const s = (a.status || '').toLowerCase();
  if (a.completed_at || s === 'completed') return 'Completed';
  if (s === 'not_started') return 'Not started';
  if (a.exited_at || s === 'abandoned' || a.termination_code) return 'Ended early';
  if (a.started_at) return 'In progress';
  return 'Not started';
}

/** "All attempts (n)" on a candidate's result — only after a Re-share. Every
 *  attempt can be opened; the one on screen is marked. */
export default function PreviousAttemptsSection({
  assessmentId,
  invitationId,
  reshareCount,
  currentAttemptId,
}: {
  assessmentId: string;
  invitationId: string;
  reshareCount: number;
  currentAttemptId?: string | null;
}) {
  const [items, setItems] = useState<PreviousAttempt[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    assessmentService
      .getPreviousAttempts(assessmentId, invitationId)
      .then((r) => { if (!cancelled) setItems([...r.items, ...(r.latest ? [r.latest] : [])]); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the attempts.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [assessmentId, invitationId, nonce]);

  /* View opens the same result page for that attempt. On the result route the
     current query (the way back, the candidate ID) is kept; from anywhere else
     the page we are on becomes the way back. */
  const openAttempt = (attemptId: string) => {
    const onRoute = window.location.pathname.endsWith('/results/details');
    const params = new URLSearchParams(onRoute ? window.location.search : '');
    if (!onRoute) params.set(RESULT_RETURN_TO_PARAM, currentResultReturnTo());
    params.set('candidate_id', attemptId);
    router.push(`/recruitment/assessments/${assessmentId}/results/details?${params.toString()}`);
  };

  if (!hasReshares(reshareCount)) return null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 mt-4" aria-label="All attempts">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <History className="h-4 w-4 text-brand-blue" />
        <h3 className="text-sm font-semibold text-gray-900">All attempts ({items ? items.length : reshareCount + 1})</h3>
      </div>
      {loading ? (
        <div className="space-y-2" aria-busy="true"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-brand-orange-deep">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
          <button type="button" onClick={() => { setError(null); setLoading(true); setNonce((n) => n + 1); }} className="font-medium underline">Retry</button>
        </div>
      ) : !items || items.length === 0 ? (
        <p className="text-sm text-gray-500">No attempts were recorded.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((a, i) => (
            <li key={`${a.attempt_number}-${a.attempt_id ?? i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 text-sm">
                <span className="font-medium text-gray-900">Attempt {a.attempt_number}</span>
                {(a.completed_at || a.started_at || a.reshared_at) && (
                  <span className="text-gray-500"> · {formatISTStamp((a.completed_at || a.started_at || a.reshared_at) as string)}</span>
                )}
                <span className="text-gray-700"> · {a.overall_score != null ? `${formatScore(a.overall_score)}%` : 'No score'}</span>
                <span className="text-gray-500"> · {statusLabel(a)}</span>
                {a.attempt_id && a.attempt_id === currentAttemptId && (
                  <span className="ml-2 inline-flex items-center rounded-full bg-brand-blue/10 px-2 py-0.5 text-2xs font-medium text-brand-blue ring-1 ring-brand-blue/20">Showing now</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => a.attempt_id && openAttempt(a.attempt_id)}
                disabled={!a.attempt_id || !a.details_available}
                title={!a.attempt_id ? 'The new attempt has not started yet' : !a.details_available ? 'The full details of this attempt are no longer available' : undefined}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-blue/30 px-3 py-1.5 text-sm font-medium text-brand-blue hover:bg-brand-blue/5 disabled:border-gray-200 disabled:text-gray-500 disabled:hover:bg-transparent disabled:cursor-not-allowed"
              >
                <Eye className="h-4 w-4" aria-hidden /> View
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
