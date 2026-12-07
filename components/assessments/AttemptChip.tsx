import { Tooltip } from '@/components/ui/tooltip';
import { hasReshares } from '@/lib/utils/attempts';

/** Small "Attempt N" tag beside a candidate's name. Renders nothing unless the
 *  candidate was re-shared (reshare_count above 0). A row that belongs to one
 *  specific attempt passes `attemptNumber`; otherwise the tag is the latest
 *  attempt, reshare_count + 1. */
export default function AttemptChip({
  reshareCount,
  attemptNumber,
  className = '',
}: {
  reshareCount?: number | null;
  attemptNumber?: number | null;
  className?: string;
}) {
  if (!hasReshares(reshareCount)) return null;
  const total = (reshareCount ?? 0) + 1;
  const n = attemptNumber ?? total;
  return (
    <Tooltip content={`This candidate was given a new attempt. This is attempt ${n} of ${total}${n === total ? ' (the latest)' : ''}`}>
      <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brand-blue/10 px-1.5 py-0.5 text-2xs font-medium text-brand-blue ring-1 ring-brand-blue/20 ${className}`}>
        Attempt {n}
      </span>
    </Tooltip>
  );
}
