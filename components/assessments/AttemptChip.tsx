import { Tooltip } from '@/components/ui/tooltip';
import { hasReshares } from '@/lib/utils/attempts';

/** Small "Attempt N" tag beside a candidate's name. Renders nothing unless the
 *  candidate was re-shared (reshare_count above 0); the latest attempt is
 *  reshare_count + 1. */
export default function AttemptChip({ reshareCount, className = '' }: { reshareCount?: number | null; className?: string }) {
  if (!hasReshares(reshareCount)) return null;
  const n = (reshareCount ?? 0) + 1;
  return (
    <Tooltip content={`Re-shared — this is attempt ${n}. Earlier attempts are kept for reference`}>
      <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brand-blue/10 px-1.5 py-0.5 text-2xs font-medium text-brand-blue ring-1 ring-brand-blue/20 ${className}`}>
        Attempt {n}
      </span>
    </Tooltip>
  );
}
