'use client';

import { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface RecordPagerProps {
  /** Zero-based index of the current record within the visible list. */
  currentIndex?: number;
  /** Total records in the visible list. */
  totalCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  className?: string;
  /** Arrow buttons only, no "Previous" / "Next" words — for a second pager
   *  beside the record pager (e.g. a candidate's scored jobs). */
  iconOnly?: boolean;
  /** What the arrows step through, for their tooltip / aria-label. */
  prevLabel?: string;
  nextLabel?: string;
}

/**
 * Previous | X / N | Next record pager. Neutral styling so it sits on the page
 * (breadcrumb row), NOT inside a coloured header card. Renders nothing when
 * there is no list to page through.
 */
export default function RecordPager({
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  className = '',
  iconOnly = false,
  prevLabel = 'Previous',
  nextLabel = 'Next',
}: RecordPagerProps) {
  const canPrev = !!onPrev && currentIndex !== 0;
  const canNext = !!onNext && currentIndex !== (totalCount ?? 0) - 1;
  const hasList = totalCount != null && totalCount > 0;

  // ← / → open the previous / next record. Only the page's main pager listens
  // (not the icon-only one beside it).
  useEffect(() => {
    if (iconOnly || !hasList) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const go = e.key === 'ArrowLeft' ? (canPrev ? onPrev : undefined) : e.key === 'ArrowRight' ? (canNext ? onNext : undefined) : undefined;
      if (!go) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.isContentEditable || el?.closest('input, textarea, select, video, audio, [role="slider"]')) return;
      if (document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      // After every other handler: a tab list or the attempt bar that used this
      // key has called preventDefault by then.
      timer = setTimeout(() => {
        if (e.defaultPrevented) return;
        e.preventDefault();
        go();
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [iconOnly, hasList, canPrev, canNext, onPrev, onNext]);

  if (totalCount == null || totalCount <= 0) return null;

  const btn =
    'cursor-pointer inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-[34px] text-sm font-semibold rounded-lg border-2 border-brand-blue/60 dark:border-brand-blue/50 bg-white dark:bg-slate-900 text-brand-blue dark:text-brand-blue shadow-sm hover:bg-brand-blue enabled:hover:!text-white hover:border-brand-blue disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-slate-900 disabled:hover:text-brand-blue transition-colors';

  return (
    <div className={`tf-pager flex items-center gap-1.5 sm:gap-2 flex-shrink-0 ${className}`}>
      <button
        onClick={onPrev}
        disabled={!canPrev}
        aria-label={prevLabel}
        title={iconOnly ? prevLabel : `${prevLabel} (← key)`}
        aria-keyshortcuts={iconOnly ? undefined : 'ArrowLeft'}
        className={btn}
      >
        <ChevronLeft className="w-4 h-4 flex-shrink-0" />
        {!iconOnly && <span className="hidden sm:inline">Previous</span>}
      </button>
      <span className="tf-label px-1 tabular-nums whitespace-nowrap">
        {(currentIndex ?? 0) + 1} / {totalCount}
      </span>
      <button
        onClick={onNext}
        disabled={!canNext}
        aria-label={nextLabel}
        title={iconOnly ? nextLabel : `${nextLabel} (→ key)`}
        aria-keyshortcuts={iconOnly ? undefined : 'ArrowRight'}
        className={btn}
      >
        {!iconOnly && <span className="hidden sm:inline">Next</span>}
        <ChevronRight className="w-4 h-4 flex-shrink-0" />
      </button>
    </div>
  );
}
