'use client';

import { useEffect, useState } from 'react';
import SharedAttemptSwitcher, { type AttemptOption } from '@/components/attempts/AttemptSwitcher';
import AttemptCompareModal, { type AttemptCompareColumn, type AttemptCompareRow } from '@/components/attempts/AttemptCompareModal';
import { aiInterviewService, type PreviousAttempt } from '@/lib/services/aiInterviewService';
import { hasReshared } from '@/components/ai-interview/AttemptTag';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';

const statusWord = (status?: string | null): string => {
  const s = (status || '').toLowerCase();
  if (!s) return 'Not started';
  if (s === 'in_progress') return 'In progress';
  if (s === 'invited' || s === 'pending') return 'Not started';
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
};
const pct = (v: number | null | undefined) => (v != null ? `${formatScore(v)}%` : null);
const mins = (sec: number | null | undefined) => (sec ? `${Math.round(sec / 60)} min` : null);
const words = (v: string | null | undefined) => (v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : null);

/** The latest attempt's own values (it is the session itself, not in the history). */
export interface LatestAttemptFacts {
  score: number | null;
  status: string;
  endedAt?: string | null;
  recommendation?: string | null;
  riskLevel?: string | null;
  violations?: number | null;
  tabSwitches?: number | null;
  copyPaste?: number | null;
  durationSeconds?: number | null;
}

/**
 * AI Interview's attempt bar: loads the candidate's earlier attempts and shows them,
 * with the latest, in the shared AttemptSwitcher and Compare popup (the same ones AI
 * Assessments use). The latest attempt opens the page without `attempt`; an earlier
 * one `?attempt=<index>`.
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
  /** Left out on an earlier attempt's page, where the latest isn't loaded. */
  latest?: LatestAttemptFacts;
  /** index = an earlier attempt (0-based); null = the latest. */
  onSelect: (index: number | null) => void;
}) {
  const [attempts, setAttempts] = useState<PreviousAttempt[] | null>(null);
  const [comparing, setComparing] = useState(false);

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
  // A re-share is recorded on the attempt it replaced.
  const own = attempts?.find((a) => a.attempt_number === currentAttempt);
  const before = currentAttempt > 1 ? attempts?.find((a) => a.attempt_number === currentAttempt - 1) : undefined;

  const columns: AttemptCompareColumn[] = [
    ...(attempts || []).map((a) => ({ number: a.attempt_number, isCurrent: a.attempt_number === currentAttempt })),
    ...(latest ? [{ number: total, isLatest: true, isCurrent: currentAttempt === total }] : []),
  ];
  const cell = <T,>(fromAttempt: (a: PreviousAttempt) => T, fromLatest: (l: LatestAttemptFacts) => T) => [
    ...(attempts || []).map(fromAttempt),
    ...(latest ? [fromLatest(latest)] : []),
  ];
  const rows: AttemptCompareRow[] = [
    { label: 'Overall score', values: cell((a) => pct(a.capability_score ?? a.score), (l) => pct(l.score)) },
    { label: 'Status', values: cell((a) => statusWord(a.status), (l) => statusWord(l.status)) },
    { label: 'Recommendation', values: cell((a) => words(a.hiring_recommendation), (l) => words(l.recommendation)) },
    { label: 'Proctoring risk', values: cell((a) => words(a.proctoring?.risk_level), (l) => words(l.riskLevel)) },
    { label: 'Violations', values: cell((a) => a.proctoring?.violation_count ?? null, (l) => l.violations ?? null) },
    { label: 'Tab switches', values: cell((a) => a.proctoring?.tab_switch_count ?? null, (l) => l.tabSwitches ?? null) },
    { label: 'Copy / paste', values: cell((a) => a.proctoring?.copy_paste_count ?? null, (l) => l.copyPaste ?? null) },
    { label: 'Duration', values: cell((a) => mins(a.recording_duration_seconds), (l) => mins(l.durationSeconds)) },
    { label: 'Ended', values: cell((a) => (a.ended_at ? formatISTDate(a.ended_at) : null), (l) => (l.endedAt ? formatISTDate(l.endedAt) : null)) },
    { label: 'Re-shared because', values: cell((a) => a.reason ? `${a.reason}${a.free_reshare ? ' (free)' : ''}` : null, () => null) },
  ];

  return (
    <>
      <SharedAttemptSwitcher
        total={total}
        current={currentAttempt}
        options={options}
        completedAt={completedAt}
        startedBy={before ? { at: before.reshared_at, reason: before.reason, free: before.free_reshare } : null}
        replacedBy={own && currentAttempt < total ? { at: own.reshared_at, reason: own.reason, free: own.free_reshare } : null}
        onSelect={(n) => {
          if (n === total) return onSelect(null);
          const a = attempts?.find((x) => x.attempt_number === n);
          onSelect(a ? a.index : n - 1);
        }}
        onCompare={attempts && attempts.length > 0 ? () => setComparing(true) : undefined}
      />
      <AttemptCompareModal
        open={comparing}
        onClose={() => setComparing(false)}
        columns={columns}
        rows={rows}
        note={latest ? undefined : 'Open the latest attempt to include it in the comparison.'}
      />
    </>
  );
}
