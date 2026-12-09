'use client';

import { useEffect, useState } from 'react';
import SharedAttemptSwitcher, { type AttemptOption } from '@/components/attempts/AttemptSwitcher';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { hasReshared } from '@/components/ai-interview/AttemptTag';

const statusWord = (status?: string | null): string => {
  const s = (status || '').toLowerCase();
  if (!s) return 'Not started';
  if (s === 'in_progress') return 'In progress';
  if (s === 'invited' || s === 'pending') return 'Not started';
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
};

/**
 * AI Interview's attempt bar: loads the candidate's earlier attempts and shows them,
 * with the latest, in the shared AttemptSwitcher (the same bar AI Assessments use).
 * The latest attempt opens the page without `attempt`; an earlier one `?attempt=<index>`.
 */
export default function AttemptSwitcher({
  sessionId,
  reshareCount,
  currentAttempt,
  completedAt,
  latest,
  onSelect,
}: {
  sessionId: string;
  reshareCount?: number | null;
  /** The attempt on screen (1 = first). */
  currentAttempt: number;
  completedAt?: string | null;
  /** The latest attempt's own score / status (it is the session itself, not in the history). */
  latest?: { score: number | null; status: string };
  /** index = an earlier attempt (0-based); null = the latest. */
  onSelect: (index: number | null) => void;
}) {
  const [attempts, setAttempts] = useState<PreviousAttempt[] | null>(null);

  useEffect(() => {
    if (!sessionId || !hasReshared(reshareCount)) return;
    let alive = true;
    aiInterviewService.getPreviousAttempts(sessionId)
      .then((r) => { if (alive) setAttempts(r.attempts); })
      .catch(() => { /* plain Attempt N buttons still work */ });
    return () => { alive = false; };
  }, [sessionId, reshareCount]);

  if (!hasReshared(reshareCount)) return null;
  const total = (reshareCount as number) + 1;
  const options: AttemptOption[] | null = attempts && [
    ...attempts.map((a) => ({ number: a.attempt_number, score: a.capability_score ?? a.score, status: statusWord(a.status) })),
    // Earlier-attempt page: the latest's score isn't loaded, so its button stays plain.
    ...(latest ? [{ number: total, score: latest.score, status: statusWord(latest.status) }] : []),
  ];
  // The re-share that started this attempt is recorded on the attempt it replaced.
  const before = currentAttempt > 1 ? attempts?.find((a) => a.attempt_number === currentAttempt - 1) : undefined;

  return (
    <SharedAttemptSwitcher
      total={total}
      current={currentAttempt}
      options={options}
      completedAt={completedAt}
      startedBy={before ? { at: before.reshared_at, reason: before.reason, free: before.free_reshare } : null}
      onSelect={(n) => {
        if (n === total) return onSelect(null);
        const a = attempts?.find((x) => x.attempt_number === n);
        onSelect(a ? a.index : n - 1);
      }}
    />
  );
}
