import { Ban } from 'lucide-react';

type Kind = 'assessment' | 'interview';

/** "Max assessment versions reached" / "Max AI interview versions reached". */
export const maxVersionsLabel = (kind: Kind) =>
  `Max ${kind === 'assessment' ? 'assessment' : 'AI interview'} versions reached`;

/**
 * Why a job card at the cap is greyed out — the Create Assessment / AI
 * Interview pickers' rule: every published version is already taken.
 */
export function maxVersionsReason(kind: Kind) {
  return `${maxVersionsLabel(kind)} — every published version of this job already has ${kind === 'assessment' ? 'an assessment' : 'an AI interview'}, so it can't be selected.`;
}

/**
 * The badge on a job card that can take no more assessments / AI interviews,
 * in every job picker that creates one (Create Assessment's Select Job, AI
 * Interview's Select JD, the invite popup's "+ Create new"). The card beside
 * it is greyed out and cannot be selected.
 */
export default function MaxVersionsBadge({ kind, title }: { kind: Kind; title?: string }) {
  return (
    <span
      title={title}
      className="tf-badge shrink-0 inline-flex items-center gap-1 whitespace-nowrap bg-warning-subtle text-warning-strong ring-1 ring-warning-line"
    >
      <Ban className="w-3 h-3" aria-hidden="true" />
      {maxVersionsLabel(kind)}
    </span>
  );
}
