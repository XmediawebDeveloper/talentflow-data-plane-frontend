'use client';

import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { cn } from './utils';
import { errorNextStep } from '@/lib/utils/errorToast';

/**
 * Shown where a list or section would be when its data could not be loaded, so
 * a failed load never reads as "you have no data".
 *
 *   if (loadError) return <LoadErrorState what="jobs" error={loadError} onRetry={reload} />
 */
export default function LoadErrorState({ what, error, onRetry, retrying = false, compact = false, className }: {
  /** What failed, completing "Couldn't load …" — e.g. "jobs". */
  what: string;
  /** The caught error; picks the "what to do next" line. */
  error?: unknown;
  onRetry: () => void;
  /** Retry is running: the button shows it and can't be pressed again. */
  retrying?: boolean;
  /** Small panels, cards and popups. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('text-center', compact ? 'px-4 py-6' : 'px-6 py-14', className)}>
      {!compact && (
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 ring-1 ring-destructive/15">
          <CloudOff className="h-7 w-7 text-destructive" aria-hidden="true" />
        </div>
      )}
      <h3 className={compact ? 'tf-label' : 'tf-section-title mb-1'}>Couldn&apos;t load {what}</h3>
      <p className={compact ? 'tf-hint mt-0.5' : 'tf-body-muted'}>{errorNextStep(error)}</p>
      <div className={cn('flex justify-center', compact ? 'mt-3' : 'mt-4')}>
        <Button
          type="button"
          variant="secondary"
          size={compact ? 'sm' : 'md'}
          onClick={onRetry}
          disabled={retrying}
          icon={<RefreshCw className={cn('h-4 w-4', retrying && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />}
        >
          {retrying ? 'Retrying…' : 'Retry'}
        </Button>
      </div>
    </div>
  );
}
