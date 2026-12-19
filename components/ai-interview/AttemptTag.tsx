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

/** The "Attempt N" tag is shared with AI Assessments (components/attempts/AttemptTag). */
export { default as AttemptTag } from '@/components/attempts/AttemptTag';
