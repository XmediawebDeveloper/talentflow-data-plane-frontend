import { scoringSourceLabel } from '@/lib/utils/scoringSource';

/** The "Source" chip of a resume score; a muted dash for older scores. */
export function ScoringSourceBadge({ source }: { source?: string | null }) {
  const label = scoringSourceLabel(source);
  if (!label) {
    return <span className="text-gray-500"><span aria-hidden="true">—</span><span className="sr-only">Not recorded</span></span>;
  }
  return (
    <span className="tf-badge shrink-0 border bg-gray-50 text-gray-700 border-gray-200">
      {label}
    </span>
  );
}
