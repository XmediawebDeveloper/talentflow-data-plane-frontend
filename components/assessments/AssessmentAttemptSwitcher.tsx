'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AttemptSwitcher, { type AttemptOption } from '@/components/attempts/AttemptSwitcher';
import AttemptCompareModal, { type AttemptCompareRow, type AttemptCompareSummary } from '@/components/attempts/AttemptCompareModal';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';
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

const pct = (v: number | null | undefined) => (v != null ? `${formatScore(v)}%` : null);
const mins = (sec: number | null | undefined) => (sec ? `${Math.round(sec / 60)} min` : null);
const roundName = (t: string) => t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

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
  const [comparing, setComparing] = useState(false);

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
  const own = current < total ? items?.find((a) => a.attempt_number === current) : undefined;

  const list = items || [];
  const roundTypes = Array.from(new Set(list.flatMap((a) => (a.round_scores || []).map((r) => r.round_type))));
  const scoreNums = list.map((a) => a.overall_score ?? null);
  const violationNums = list.map((a) => a.proctoring?.violation_count ?? null);
  const tabNums = list.map((a) => a.proctoring?.tab_switch_count ?? null);
  const pasteNums = list.map((a) => a.proctoring?.copy_paste_count ?? null);
  const passWord = (a: PreviousAttempt) => (a.passed == null ? null : a.passed ? 'Passed' : 'Not passed');
  const rows: AttemptCompareRow[] = [
    { group: 'Result', label: 'Overall score', values: scoreNums.map(pct), numbers: scoreNums, better: 'higher', unit: 'pts', bar: true },
    { group: 'Result', label: 'Result', values: list.map(passWord) },
    { group: 'Result', label: 'Status', values: list.map((a) => statusWord(a)) },
    ...roundTypes.map((t): AttemptCompareRow => {
      const n = list.map((a) => a.round_scores?.find((r) => r.round_type === t)?.raw_score ?? null);
      return { group: 'Rounds', label: roundName(t), values: n.map(pct), numbers: n, better: 'higher', unit: 'pts', bar: true };
    }),
    { group: 'Proctoring', label: 'Violations', values: violationNums, numbers: violationNums, better: 'lower' },
    { group: 'Proctoring', label: 'Tab switches', values: tabNums, numbers: tabNums, better: 'lower' },
    { group: 'Proctoring', label: 'Copy / paste', values: pasteNums, numbers: pasteNums, better: 'lower' },
    { group: 'Session', label: 'Time spent', values: list.map((a) => mins(a.time_spent_seconds)) },
    { group: 'Session', label: 'Finished', values: list.map((a) => { const d = a.completed_at || a.exited_at; return d ? formatISTDate(d) : null; }) },
    { group: 'Session', label: 'Re-shared because', values: list.map((a) => (a.reshare_reason && a.attempt_number < total ? `${a.reshare_reason}${a.free_reshare ? ' (free)' : ''}` : null)) },
  ];
  // Score card per attempt; "Passed / Not passed" takes the recommendation slot.
  const summary: AttemptCompareSummary[] = list.map((a) => {
    const d = a.completed_at || a.exited_at;
    return { score: a.overall_score ?? null, recommendation: passWord(a) ?? (a.attempt_id ? statusWord(a) : 'Not started'), date: d ? formatISTDate(d) : null };
  });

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
    <>
    <AttemptSwitcher
      total={total}
      current={current}
      options={options}
      completedAt={completedAt}
      startedBy={before ? { at: before.reshared_at ?? null, reason: before.reshare_reason ?? null, free: !!before.free_reshare } : null}
      replacedBy={own ? { at: own.reshared_at ?? null, reason: own.reshare_reason ?? null, free: !!own.free_reshare } : null}
      onCompare={list.length > 1 ? () => setComparing(true) : undefined}
      onSelect={(n) => {
        const a = items?.find((x) => x.attempt_number === n);
        if (a?.attempt_id) openAttempt(a.attempt_id);
      }}
    />
    <AttemptCompareModal
      open={comparing}
      onClose={() => setComparing(false)}
      columns={list.map((a) => ({ number: a.attempt_number, isLatest: a.attempt_number === total, isCurrent: a.attempt_number === current }))}
      rows={rows}
      summary={summary}
    />
    </>
  );
}
