/** Attempt UI is shown only for a re-shared candidate (more than one attempt). */
export const hasReshared = (reshareCount?: number | null): boolean => (reshareCount ?? 0) > 0;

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
      title={`Re-shared — this is attempt ${(reshareCount as number) + 1}. Earlier attempts are kept for reference`}
    >
      Attempt {n}
    </span>
  );
}
