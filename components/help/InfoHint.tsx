'use client';

import type { ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { Tooltip, type TooltipPosition } from '@/components/ui/tooltip';

/**
 * Small "?" next to a label that explains it on hover / keyboard focus.
 *
 *   <InfoHint text="Units you can still use this billing period." />
 *   <InfoHint text={<>Long <b>rich</b> text</>} label="About units" position="bottom" />
 */
export function InfoHint({
  text,
  label = 'What does this mean?',
  position = 'top',
  className = '',
}: {
  text: ReactNode;
  label?: string;
  position?: TooltipPosition;
  className?: string;
}) {
  return (
    <Tooltip position={position} content={<span className="block max-w-64 text-left">{text}</span>}>
      <button
        type="button"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full align-middle text-gray-500 transition-colors motion-reduce:transition-none hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 dark:text-slate-400 ${className}`}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden />
      </button>
    </Tooltip>
  );
}

/** Plain-English names for the four unit types, shared by every billing screen. */
export const UNIT_NAMES: Record<string, string> = {
  RU: 'Resume Upload units — 1 unit for each resume you upload',
  RS: 'Resume Scoring units — 1 unit each time a resume is scored against a job',
  AS: 'Assessment units — 1 unit when a candidate starts an AI Assessment',
  AIU: 'AI Interview units — used when a candidate takes an AI Interview',
};

/** "RU" -> "Resume Upload units — …"; unknown codes are returned unchanged. */
export function unitHint(code: string): string {
  return UNIT_NAMES[code?.toUpperCase?.() ?? code] ?? code;
}

export default InfoHint;
