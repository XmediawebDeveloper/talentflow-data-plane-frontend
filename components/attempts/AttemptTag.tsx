'use client';

import { Tooltip } from '@/components/ui/tooltip';

/** Small "Attempt N" tag beside a candidate's name — the same in AI Assessments and
 *  AI Interviews. Renders nothing unless the candidate was re-shared (reshare_count
 *  above 0). A row / page for one specific attempt passes `attemptNumber`; otherwise
 *  the tag is the latest attempt, reshare_count + 1. */
export default function AttemptTag({
  reshareCount,
  attemptNumber,
  size = 'sm',
  className = '',
}: {
  reshareCount?: number | null;
  attemptNumber?: number | null;
  size?: 'sm' | 'md';
  className?: string;
}) {
  if ((reshareCount ?? 0) <= 0) return null;
  const total = (reshareCount as number) + 1;
  const n = attemptNumber ?? total;
  return (
    <Tooltip content={`This candidate was given a new attempt. This is attempt ${n} of ${total}${n === total ? ' (the latest)' : ''}`}>
      <span
        className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brand-blue/10 font-medium text-brand-blue ring-1 ring-brand-blue/20 ${
          size === 'md' ? 'px-2.5 py-0.5 text-xs' : 'px-1.5 py-0.5 text-2xs'
        } ${className}`}
      >
        Attempt {n}
      </span>
    </Tooltip>
  );
}
