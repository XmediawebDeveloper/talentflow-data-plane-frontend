'use client';

import { Info } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';

/**
 * Why a bulk Actions item doesn't cover every ticked row, behind an ⓘ at the
 * item's end — the Job Openings bulk menu's info tip (JobsListing). Nothing
 * when every selected row takes the action.
 *
 * `reason` is either one rule ("Only expired invitations can be resent") or
 * a tally of per-row reasons (reason → how many rows it skips).
 */
export function bulkSkipInfo({ eligible, total, noun, reason }: {
  eligible: number;
  total: number;
  /** What the rows are, plural: "assessments", "invitations". */
  noun: string;
  reason: string | Map<string, number>;
}): string | null {
  const skipped = total - eligible;
  if (total === 0 || skipped <= 0) return null;
  if (typeof reason === 'string') {
    return eligible === 0
      ? reason
      : `Applies to ${eligible} of ${total} selected ${noun}. ${reason} — the other ${skipped} will be skipped.`;
  }
  const why = [...reason].map(([text, count]) => `${text} (${count})`).join('; ');
  return eligible === 0
    ? `None of the selected ${noun} qualify: ${why}.`
    : `Applies to ${eligible} of ${total} selected ${noun}. The other ${skipped} will be skipped: ${why}.`;
}

/** The ⓘ itself. Placed last inside a menu item; hovering it never picks the item. */
export function BulkItemInfo({ reason }: { reason: string }) {
  const stop = (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <span className="ml-auto pl-2 flex-shrink-0" onClick={stop} onPointerDown={stop} onPointerUp={stop}>
      <Tooltip content={reason} position="left">
        <span
          role="img"
          aria-label={reason}
          className="flex w-5 h-5 items-center justify-center rounded-full text-gray-500 hover:text-brand-blue cursor-help"
        >
          <Info className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      </Tooltip>
    </span>
  );
}
