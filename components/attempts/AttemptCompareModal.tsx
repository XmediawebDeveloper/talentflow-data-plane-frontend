'use client';

import { Fragment, type ReactNode } from 'react';
import { Columns3, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import { formatScore } from '@/lib/utils/score';

export interface AttemptCompareColumn {
  number: number;
  isLatest?: boolean;
  isCurrent?: boolean;
}

export interface AttemptCompareRow {
  label: string;
  /** One value per column, in the columns' order; null shows as "—". */
  values: Array<ReactNode | null>;
  /** Optional section heading; a new heading starts when it changes. */
  group?: string;
  /** Raw numbers behind `values`, for the change chip against the attempt before. */
  numbers?: Array<number | null>;
  /** Which direction is good — colours the change chip. Needs `numbers`. */
  better?: 'higher' | 'lower';
  /** Unit after the change number, e.g. "pts". */
  unit?: string;
  /** Draw `numbers` (0–100) as small bars under the values. */
  bar?: boolean;
}

/** Top card per column: the attempt's headline result. */
export interface AttemptCompareSummary {
  score: number | null;
  /** e.g. "Hire", "No Hire". */
  recommendation?: string | null;
  date?: string | null;
}

const GOOD_TEXT = 'text-brand-cyan';
const GOOD_CHIP = 'bg-brand-cyan/10 text-brand-cyan';
const BAD_CHIP = 'bg-destructive-subtle text-destructive';

const recTone = (r?: string | null) => {
  const s = (r || '').toLowerCase();
  if (!s) return 'bg-gray-100 text-gray-600 dark:bg-slate-700/60 dark:text-slate-300';
  if (/(started|progress|ended|terminated)/.test(s)) return 'bg-gray-100 text-gray-600 dark:bg-slate-700/60 dark:text-slate-300';
  if (/\b(no|not|reject)\b/.test(s)) return BAD_CHIP;
  if (/(maybe|consider|hold|lean|borderline)/.test(s)) return 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300';
  return GOOD_CHIP;
};

/** Change from the attempt before: ▲/▼ chip, green when it moved the good way. */
function ChangeChip({ diff, better, unit }: { diff: number; better: 'higher' | 'lower'; unit?: string }) {
  const rounded = Math.round(diff * 10) / 10;
  if (rounded === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-2xs font-medium text-gray-600 dark:bg-slate-700/60 dark:text-slate-300">
        <Minus aria-hidden="true" className="h-3 w-3" />Same
      </span>
    );
  }
  const good = better === 'higher' ? rounded > 0 : rounded < 0;
  const Icon = rounded > 0 ? ArrowUp : ArrowDown;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-2xs font-semibold tabular-nums ${good ? GOOD_CHIP : BAD_CHIP}`}
      title={good ? 'Better than the attempt before' : 'Worse than the attempt before'}
    >
      <Icon aria-hidden="true" className="h-3 w-3" />
      {rounded > 0 ? '+' : '−'}{formatScore(Math.abs(rounded))}{unit ? ` ${unit}` : ''}
      <span className="sr-only">{good ? ' (better)' : ' (worse)'}</span>
    </span>
  );
}

/** Nearest earlier column that has a number (an attempt can be missing a value). */
const previousNumber = (nums: Array<number | null> | undefined, i: number) => {
  if (!nums) return null;
  for (let j = i - 1; j >= 0; j--) if (nums[j] != null) return nums[j] as number;
  return null;
};

/**
 * Side-by-side view of a re-shared candidate's attempts — shared by AI Assessments
 * and AI Interviews. Each module builds the rows from its own attempt data; the
 * optional `summary`, `group`, `numbers`/`better` and `bar` add the score cards,
 * sections, change chips and bars (a module that passes none gets the plain table).
 */
export default function AttemptCompareModal({
  open,
  onClose,
  columns,
  rows,
  note,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  columns: AttemptCompareColumn[];
  rows: AttemptCompareRow[];
  /** e.g. why an attempt is missing from the comparison. */
  note?: string;
  /** One per column: big score card at the top. */
  summary?: AttemptCompareSummary[];
}) {
  if (!open) return null;

  // Plain-language verdict: first scored attempt vs last scored attempt.
  const scored = (summary || [])
    .map((s, i) => ({ score: s.score, number: columns[i]?.number }))
    .filter((s): s is { score: number; number: number } => s.score != null && s.number != null);
  let verdict: ReactNode = null;
  if (scored.length >= 2) {
    const first = scored[0];
    const last = scored[scored.length - 1];
    const diff = Math.round((last.score - first.score) * 10) / 10;
    verdict = diff === 0
      ? <>Attempt {last.number} scored <strong>the same</strong> as Attempt {first.number}.</>
      : <>Attempt {last.number} scored{' '}
          <strong className={diff > 0 ? GOOD_TEXT : 'text-destructive'}>
            {formatScore(Math.abs(diff))} points {diff > 0 ? 'higher' : 'lower'}
          </strong>{' '}than Attempt {first.number}.</>;
  }
  const hasChips = rows.some((r) => r.better && r.numbers) || (summary?.length ?? 0) > 1;

  const colLabel = (c: AttemptCompareColumn) => (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      Attempt {c.number}
      {c.isLatest && <span className="tf-badge bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15">Latest</span>}
      {c.isCurrent && <span className="tf-meta font-normal">(on screen)</span>}
    </span>
  );

  return (
    <AppModal
      open
      size={summary ? 'xl' : 'lg'}
      mobileSheet
      icon={<Columns3 className="h-5 w-5" />}
      title="Compare attempts"
      subtitle="The same candidate's attempts side by side. The results list shows the latest attempt."
      onCancel={onClose}
      cancelLabel="Close"
      actions={[]}
    >
      {/* Score cards */}
      {summary && summary.length > 0 && (
        <div className="mb-4 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          {summary.map((s, i) => {
            const c = columns[i];
            const prev = previousNumber(summary.map((x) => x.score), i);
            return (
              <div
                key={c?.number ?? i}
                className={`rounded-xl border p-3 ${c?.isCurrent
                  ? 'border-brand-blue/40 bg-brand-blue/5 ring-1 ring-brand-blue/20'
                  : 'border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-800/40'}`}
              >
                <div className="text-xs font-semibold text-gray-700 dark:text-slate-200">{c && colLabel(c)}</div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <span className="text-2xl font-bold tabular-nums text-gray-900 dark:text-slate-50">
                    {s.score != null ? `${formatScore(s.score)}%` : '—'}
                  </span>
                  {s.score != null && prev != null && <span className="mb-1"><ChangeChip diff={s.score - prev} better="higher" unit="pts" /></span>}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {s.recommendation && <span className={`tf-badge ${recTone(s.recommendation)}`}>{s.recommendation}</span>}
                  {s.date && <span className="tf-meta">{s.date}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {verdict && (
        <p className="mb-4 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-slate-800/50 dark:text-slate-200">{verdict}</p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-slate-700">
              <th className="py-2 pr-3 text-left tf-th"><span className="sr-only">Detail</span></th>
              {columns.map((c) => (
                <th key={c.number} scope="col" className={`py-2 px-3 text-left tf-th ${c.isCurrent ? 'text-brand-blue' : ''}`}>
                  {colLabel(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <Fragment key={`${r.group ?? ''}-${r.label}`}>
                {r.group && r.group !== rows[ri - 1]?.group && (
                  <tr>
                    <th colSpan={columns.length + 1} scope="colgroup" className="pt-4 pb-1.5 text-left text-2xs font-semibold uppercase tracking-[0.1em] text-gray-500 dark:text-slate-400">
                      {r.group}
                    </th>
                  </tr>
                )}
                <tr className="border-b border-gray-100 align-top dark:border-slate-700/60">
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-gray-700 dark:text-slate-300">{r.label}</th>
                  {r.values.map((v, i) => {
                    const n = r.numbers?.[i] ?? null;
                    const prev = previousNumber(r.numbers, i);
                    return (
                      <td key={i} className={`py-2 px-3 text-gray-900 dark:text-slate-100 ${columns[i]?.isCurrent ? 'bg-brand-blue/5' : ''}`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {v ?? <span className="text-gray-500">—</span>}
                          {r.better && n != null && prev != null && <ChangeChip diff={n - prev} better={r.better} unit={r.unit} />}
                        </div>
                        {r.bar && n != null && (
                          <div className="mt-1.5 h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-gray-100 dark:bg-slate-700" aria-hidden="true">
                            <div className="h-full rounded-full bg-brand-blue" style={{ width: `${Math.max(0, Math.min(100, n))}%` }} />
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {hasChips && (
        <p className="mt-3 tf-hint">
          Each change chip compares with the attempt before it: green is better, red is worse. For proctoring counts, lower is better.
        </p>
      )}
      {note && <p className="mt-1 tf-hint">{note}</p>}
    </AppModal>
  );
}
