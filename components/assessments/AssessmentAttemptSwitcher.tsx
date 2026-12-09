'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AttemptSwitcher, { type AttemptOption } from '@/components/attempts/AttemptSwitcher';
import { assessmentService, type PreviousAttempt } from '@/lib/services/assessmentService';
import { currentResultReturnTo, RESULT_RETURN_TO_PARAM } from '@/lib/utils/resultReturnContext';
import { hasReshares } from '@/lib/utils/attempts';

function statusWord(a: PreviousAttempt): string {
  const s = (a.status || '').toLowerCase();
  if (a.completed_at || s === 'completed') return 'Completed';
  if (s === 'terminated') return 'Terminated';
  if (s === 'not_started') return 'Not started';
  if (a.exited_at || s === 'abandoned' || a.termination_code) return 'Ended early';
  if (a.started_at) return 'In progress';
  return 'Not started';
}

/**
 * AI Assessment's attempt bar: loads the candidate's attempts and shows them in the
 * shared AttemptSwitcher (the same bar AI Interviews use). Each button opens that
 * attempt's result on the same page; the way back is kept.
 */
export default function AssessmentAttemptSwitcher({
  assessmentId,
  invitationId,
  reshareCount,
  currentAttemptId,
  completedAt,
}: {
  assessmentId: string;
  invitationId: string;
  reshareCount: number;
  /** The attempt on screen. */
  currentAttemptId?: string | null;
  completedAt?: string | null;
}) {
  const router = useRouter();
  const [items, setItems] = useState<PreviousAttempt[] | null>(null);

  useEffect(() => {
    if (!hasReshares(reshareCount)) return;
    let cancelled = false;
    assessmentService
      .getPreviousAttempts(assessmentId, invitationId)
      .then((r) => { if (!cancelled) setItems([...r.items, ...(r.latest ? [r.latest] : [])]); })
      .catch(() => { /* plain Attempt N buttons still show */ });
    return () => { cancelled = true; };
  }, [assessmentId, invitationId, reshareCount]);

  if (!hasReshares(reshareCount)) return null;
  const total = Math.max(reshareCount + 1, items?.length ?? 0);
  const current = items?.find((a) => a.attempt_id && a.attempt_id === currentAttemptId)?.attempt_number ?? total;
  const options: AttemptOption[] | null = items && items.map((a) => ({
    number: a.attempt_number,
    score: a.overall_score ?? null,
    status: statusWord(a),
    disabledReason: !a.attempt_id
      ? 'The new attempt has not started yet'
      : a.details_available === false ? 'The full details of this attempt are no longer available' : undefined,
  }));
  // The re-share that started this attempt is recorded on the attempt it replaced.
  const before = current > 1 ? items?.find((a) => a.attempt_number === current - 1) : undefined;

  /* On the result route the current query (the way back, the candidate ID) is kept;
     from anywhere else the page we are on becomes the way back. */
  const openAttempt = (attemptId: string) => {
    const onRoute = window.location.pathname.endsWith('/results/details');
    const params = new URLSearchParams(onRoute ? window.location.search : '');
    if (!onRoute) params.set(RESULT_RETURN_TO_PARAM, currentResultReturnTo());
    params.set('candidate_id', attemptId);
    router.push(`/recruitment/assessments/${assessmentId}/results/details?${params.toString()}`);
  };

  return (
    <AttemptSwitcher
      total={total}
      current={current}
      options={options}
      completedAt={completedAt}
      startedBy={before ? { at: before.reshared_at ?? null, reason: before.reshare_reason ?? null, free: !!before.free_reshare } : null}
      onSelect={(n) => {
        const a = items?.find((x) => x.attempt_number === n);
        if (a?.attempt_id) openAttempt(a.attempt_id);
      }}
    />
  );
}
