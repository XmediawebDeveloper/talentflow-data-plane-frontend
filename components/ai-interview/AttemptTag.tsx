/** Attempt UI is shown only for a re-shared candidate (more than one attempt). */
export const hasReshared = (reshareCount?: number | null): boolean => (reshareCount ?? 0) > 0;

/** A results-list row for ONE attempt of a re-shared candidate: the latest attempt's row is the
 *  session itself; an earlier attempt's row has its own `id` ('<session>:a<index>') and carries the
 *  real `session_id`, `attempt_index` (0 = first) and `attempt_number`. */
export interface AttemptRowFields {
  id: string;
  session_id?: string;
  is_previous_attempt?: boolean;
  attempt_index?: number;
  attempt_number?: number;
}
/** The real session a list row opens. */
export const sessionIdOfRow = (row: AttemptRowFields): string =>
  row.is_previous_attempt ? (row.session_id ?? row.id.split(':')[0]) : row.id;
/** 0-based earlier-attempt index of a list row, or null for the latest attempt. */
export const attemptIndexOfRow = (row: AttemptRowFields): number | null =>
  row.is_previous_attempt ? (row.attempt_index ?? 0) : null;
/** `&attempt=N` for the result page URL of an earlier-attempt row, else nothing. */
export const attemptQueryOfRow = (row: AttemptRowFields): string => {
  const index = attemptIndexOfRow(row);
  return index === null ? '' : `&attempt=${index}`;
};

/** "Attempt N" chip next to a candidate's name. The latest attempt is reshare_count + 1. */
export function AttemptTag({
  reshareCount,
  attempt,
  size = 'sm',
}: {
  /** The session's reshare_count (latest attempt = count + 1). */
  reshareCount?: number | null;
  /** Show this attempt number instead (earlier-attempt page). */
  attempt?: number;
  size?: 'sm' | 'md';
}) {
  if (!hasReshared(reshareCount)) return null;
  const n = attempt ?? (reshareCount as number) + 1;
  return (
    <span
      className={`shrink-0 inline-flex items-center whitespace-nowrap rounded-full font-medium ring-1 bg-brand-blue/10 text-brand-blue ring-brand-blue/20 ${
        size === 'md' ? 'px-2.5 py-0.5 text-xs' : 'px-1.5 py-0.5 text-2xs'
      }`}
      title={`Attempt ${n} of ${(reshareCount as number) + 1} — this candidate was re-shared`}
    >
      Attempt {n}
    </span>
  );
}
