'use client';

import { useEffect, useState } from 'react';
import SharedAttemptSwitcher, { type AttemptOption } from '@/components/attempts/AttemptSwitcher';
import AttemptCompareModal, { type AttemptCompareColumn, type AttemptCompareRow, type AttemptCompareSummary } from '@/components/attempts/AttemptCompareModal';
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
/** Up to 3 points as a short list; more are counted, not shown. */
const pointList = (items: string[] | null | undefined) => {
  const list = (items || []).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <ul className="list-disc space-y-0.5 pl-4 text-xs text-gray-700 dark:text-slate-300">
      {list.slice(0, 3).map((t, i) => <li key={i}>{t}</li>)}
      {list.length > 3 && <li className="list-none -ml-4 tf-meta">+{list.length - 3} more</li>}
    </ul>
  );
};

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
  /** Same shape as an earlier attempt's skill_scores (from ai_evaluation.skill_score_cards). */
  skillScores?: Array<{ skill: string; final_pct: number | null }>;
  strengths?: string[];
  concerns?: string[];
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
  const nums = (fromAttempt: (a: PreviousAttempt) => number | null | undefined, fromLatest: (l: LatestAttemptFacts) => number | null | undefined) =>
    cell((a) => fromAttempt(a) ?? null, (l) => fromLatest(l) ?? null);

  const scoreNums = nums((a) => a.capability_score ?? a.score, (l) => l.score);
  const violationNums = nums((a) => a.proctoring?.violation_count, (l) => l.violations);
  const tabNums = nums((a) => a.proctoring?.tab_switch_count, (l) => l.tabSwitches);
  const pasteNums = nums((a) => a.proctoring?.copy_paste_count, (l) => l.copyPaste);
  const durationNums = nums((a) => a.recording_duration_seconds, (l) => l.durationSeconds);

  // Every skill seen in any attempt, in first-seen order; a missing one shows "—".
  const skillsOf = (a: PreviousAttempt) => a.skill_scores || [];
  const latestSkills = latest?.skillScores || [];
  const skillNames: string[] = [];
  for (const list of [...(attempts || []).map(skillsOf), latestSkills]) {
    for (const sk of list) if (sk.skill && !skillNames.includes(sk.skill)) skillNames.push(sk.skill);
  }
  const skillRows: AttemptCompareRow[] = skillNames.map((name) => {
    const n = nums(
      (a) => skillsOf(a).find((x) => x.skill === name)?.final_pct,
      (l) => (l.skillScores || []).find((x) => x.skill === name)?.final_pct,
    );
    return { group: 'Skills', label: name, values: n.map(pct), numbers: n, better: 'higher', unit: 'pts', bar: true };
  });

  const rows: AttemptCompareRow[] = [
    { group: 'Result', label: 'Overall score', values: scoreNums.map(pct), numbers: scoreNums, better: 'higher', unit: 'pts', bar: true },
    { group: 'Result', label: 'Recommendation', values: cell((a) => words(a.hiring_recommendation), (l) => words(l.recommendation)) },
    { group: 'Result', label: 'Status', values: cell((a) => statusWord(a.status), (l) => statusWord(l.status)) },
    ...skillRows,
    { group: 'Proctoring', label: 'Risk level', values: cell((a) => words(a.proctoring?.risk_level), (l) => words(l.riskLevel)) },
    { group: 'Proctoring', label: 'Violations', values: violationNums, numbers: violationNums, better: 'lower' },
    { group: 'Proctoring', label: 'Tab switches', values: tabNums, numbers: tabNums, better: 'lower' },
    { group: 'Proctoring', label: 'Copy / paste', values: pasteNums, numbers: pasteNums, better: 'lower' },
    { group: 'Feedback', label: 'Strengths', values: cell((a) => pointList(a.key_strengths), (l) => pointList(l.strengths)) },
    { group: 'Feedback', label: 'Concerns', values: cell((a) => pointList(a.key_concerns), (l) => pointList(l.concerns)) },
    { group: 'Session', label: 'Duration', values: durationNums.map(mins) },
    { group: 'Session', label: 'Ended', values: cell((a) => (a.ended_at ? formatISTDate(a.ended_at) : null), (l) => (l.endedAt ? formatISTDate(l.endedAt) : null)) },
    { group: 'Session', label: 'Re-shared because', values: cell((a) => a.reason ? `${a.reason}${a.free_reshare ? ' (free)' : ''}` : null, () => null) },
  ];
  const summary: AttemptCompareSummary[] = [
    ...(attempts || []).map((a) => ({
      score: a.capability_score ?? a.score,
      recommendation: words(a.hiring_recommendation),
      date: a.ended_at ? formatISTDate(a.ended_at) : null,
    })),
    ...(latest ? [{ score: latest.score, recommendation: words(latest.recommendation), date: latest.endedAt ? formatISTDate(latest.endedAt) : null }] : []),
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
        summary={summary}
        note={latest ? undefined : 'Open the latest attempt to include it in the comparison.'}
      />
    </>
  );
}
