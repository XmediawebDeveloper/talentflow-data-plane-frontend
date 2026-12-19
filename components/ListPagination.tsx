'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import FilterSelect from '@/components/ui/filter-select';
import { IconButton } from '@/components/ui/icon-button';

interface ListPaginationProps {
  currentPage: number;
  itemsPerPage: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange: (itemsPerPage: number) => void;
  itemLabel?: string;
  /**
   * Scroll THIS element back to the top on a page change instead of the window.
   * Set when the list lives in its own scroller — inside a dialog, where
   * scrolling the window would move the page behind it and leave the new page
   * of rows starting halfway down.
   */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /**
   * A smaller build of the same control — shorter select and page buttons,
   * smaller labels, tighter gaps. For a bar that has to share a dialog with
   * everything else rather than sit under a full page of rows. Off by default,
   * so every existing list keeps the size it has.
   */
  compact?: boolean;
  /**
   * The page-size ladder. Defaults to this control's long-standing
   * [5, 10, 20, 40, 100], so every existing list is untouched; pass your own
   * where a screen specifies a different one (the All Assessments table asks
   * for 10/20/50/100). A prop rather than a second copy of this component.
   */
  pageSizeOptions?: number[];
  /**
   * Render the bar even for a list short enough to fit on one page. For a
   * fixed surface — a dialog whose footer would otherwise appear and vanish
   * as rows are filtered — where a steady "Rows per page … 1–3 of 3" reads
   * better than a control that comes and goes. Off by default, so every
   * existing list keeps hiding it on short lists.
   */
  alwaysShow?: boolean;
  /**
   * Render as the table card's footer strip (top divider, no card of its own)
   * instead of a separate card below the table. Place it INSIDE the table's
   * bordered wrapper, after the table. Off by default.
   */
  attached?: boolean;
  /**
   * Phones (below sm): one row — a short "1–10 of 24" on the left, ‹ page/total ›
   * on the right. "Show N per page" and "Go to" are hidden there. From sm up
   * the bar is unchanged. Off by default.
   */
  minimalOnMobile?: boolean;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 20, 40, 100];

/**
 * Inside a popup, a page change lands the reader on the LIST — the table's
 * header and first row — not on the popup's top, which put the search,
 * filters and intro back on screen and pushed the new rows out of view.
 *
 * The target is an element marked `data-list-anchor` (card lists mark the spot
 * above their first card), else the first table in the scroller; with
 * neither, the scroller's top as before. Anything pinned inside the scroller
 * (a sticky search/filter bar) is allowed for, so the table doesn't come to
 * rest underneath it.
 */
function scrollContainerToList(container: HTMLElement) {
  const anchor = container.querySelector<HTMLElement>('[data-list-anchor]') ?? container.querySelector<HTMLElement>('table');
  if (!anchor) {
    container.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const containerTop = container.getBoundingClientRect().top;
  const anchorOffset = anchor.getBoundingClientRect().top - containerTop + container.scrollTop;
  let pinnedHeight = 0;
  container.querySelectorAll<HTMLElement>('*').forEach((el) => {
    if (anchor.contains(el) || el.contains(anchor)) return;
    const style = window.getComputedStyle(el);
    if (style.position !== 'sticky' || style.top === 'auto') return;
    pinnedHeight = Math.max(pinnedHeight, (parseFloat(style.top) || 0) + el.offsetHeight);
  });
  container.scrollTo({ top: Math.max(0, anchorOffset - pinnedHeight), behavior: 'smooth' });
}

/** The nearest ancestor that actually scrolls (the dashboard's #main-content), else the page. */
function scrollParentOf(el: HTMLElement): HTMLElement {
  let p = el.parentElement;
  while (p) {
    const oy = window.getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    p = p.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * A page change keeps the reader where they are. While the next page loads the
 * list is swapped for a shorter placeholder, which clamps the scroller upward
 * and left the reader near the top. For a moment the bar is held at the same
 * place on screen instead — so the new rows land under it — and the hold ends
 * the moment the reader scrolls, touches or presses a key.
 */
function holdBarPosition(bar: HTMLElement) {
  const scroller = scrollParentOf(bar);
  const host = scroller === document.documentElement || scroller === document.scrollingElement ? document.body : scroller;
  const savedTop = bar.getBoundingClientRect().top;
  const originalHeight = scroller.scrollHeight;
  const savedScroll = scroller.scrollTop;
  // While the new page loads the list is shorter and the scroller could not stay
  // this far down at all (the browser clamps it). An empty spacer at the end keeps
  // the scrollable height until the rows are back.
  const spacer = document.createElement('div');
  spacer.setAttribute('aria-hidden', 'true');
  spacer.style.cssText = 'flex:none;height:0;pointer-events:none';
  host.appendChild(spacer);
  const started = performance.now();
  let stopped = false;
  const stop = () => { stopped = true; };
  const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
  events.forEach((e) => window.addEventListener(e, stop, { passive: true, capture: true }));
  const finish = () => {
    events.forEach((e) => window.removeEventListener(e, stop, { capture: true }));
    spacer.remove();
  };
  const tick = () => {
    if (stopped || !spacer.isConnected || performance.now() - started > 3000) { finish(); return; }
    const natural = scroller.scrollHeight - spacer.offsetHeight;
    spacer.style.height = `${Math.max(0, originalHeight - natural)}px`;
    if (bar.isConnected) {
      const drift = bar.getBoundingClientRect().top - savedTop;
      if (Math.abs(drift) > 1) scroller.scrollTop += drift;
    } else if (scroller.scrollTop < savedScroll - 1) {
      // Some pages swap the whole list, bar included, for a loading state.
      scroller.scrollTop = savedScroll;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export default function ListPagination({
  currentPage,
  itemsPerPage,
  totalItems,
  onPageChange,
  onItemsPerPageChange,
  itemLabel = 'records',
  scrollContainerRef,
  compact = false,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  alwaysShow = false,
  attached = false,
  minimalOnMobile = false,
}: ListPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const barRef = useRef<HTMLDivElement>(null);

  /* The clamp above is display-only — the parent still holds the old page.
     After the last row of the last page is deleted (or a filter shrinks the
     list) that left an empty table under "Showing 11 to 20 of 20". Hand the
     parent the last real page instead. Only with rows to page through, so a
     list that is momentarily empty while it loads keeps its page. */
  useEffect(() => {
    if (totalItems > 0 && currentPage > totalPages) onPageChange(totalPages);
  }, [currentPage, totalPages, totalItems, onPageChange]);

  // Local text so a partial edit doesn't get clobbered by the currentPage
  // prop until Enter/blur commits it.
  const [goToPage, setGoToPage] = useState(String(safePage));
  useEffect(() => {
    setGoToPage(String(safePage));
  }, [safePage]);

  if (totalItems <= 5 && !alwaysShow) return null;

  /* One place per dimension, so the two builds can't drift: shell padding,
     label type scale, the select, and the go-to/step controls. */
  const shellClass = compact
    ? 'p-2'
    : attached
      ? 'rounded-b-xl border-t border-gray-200 bg-gray-50/60 px-3 py-3 sm:px-4 dark:border-slate-700 dark:bg-slate-800/40'
      : 'tf-panel p-3 sm:p-4 mt-4 sm:mt-6';
  const labelClass = compact ? 'text-xs' : 'text-sm';
  const groupGapClass = compact ? 'gap-2 sm:gap-3' : 'gap-3 sm:gap-4';
  const selectClass = compact
    ? 'data-[size=default]:h-7 sm:data-[size=default]:h-7 py-0 sm:py-0 pl-1.5 sm:pl-1.5 pr-1.5 sm:pr-1.5 gap-1 rounded-md sm:rounded-md text-xs'
    : 'data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 pl-2.5 sm:pl-3 pr-2 sm:pr-2.5 rounded-lg sm:rounded-lg text-sm';
  const stepButtonClass = compact ? 'w-7 h-7' : 'w-9 h-9';
  const goToInputClass = compact
    ? 'w-10 h-7 text-xs rounded-md'
    : 'w-14 h-9 text-sm rounded-xl';

  const handlePageClick = (page: number) => {
    if (page < 1 || page > totalPages || page === safePage) return;
    onPageChange(page);
    const container = scrollContainerRef?.current;
    if (container) {
      // After the new page has rendered, so the measurement is of it.
      requestAnimationFrame(() => scrollContainerToList(container));
    } else if (barRef.current) {
      holdBarPosition(barRef.current);
    }
  };

  const commitGoToPage = () => {
    const page = Math.round(Number(goToPage));
    if (Number.isFinite(page) && page >= 1 && page <= totalPages) {
      handlePageClick(page);
    } else {
      setGoToPage(String(safePage));
    }
  };

  return (
    <div ref={barRef} className={shellClass}>
      <div className={`flex ${minimalOnMobile ? 'flex-row items-center justify-between' : 'flex-col sm:flex-row sm:items-center sm:justify-between'} ${compact ? 'gap-2' : 'gap-3'}`}>
        {/* On phones the bar stacks into rows, and the lower one (Go to /
            ‹ page ›) is centred — so the upper ones (Show / Showing) are centred
            too, instead of hanging off the left edge. */}
        <div className={`flex flex-wrap items-center ${groupGapClass} ${!minimalOnMobile ? 'max-sm:justify-center max-sm:text-center' : ''}`}>
          <div className={`${minimalOnMobile ? 'hidden sm:flex' : 'flex'} items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
            <span className={`${labelClass} text-gray-600`}>Show:</span>
            <FilterSelect
              value={String(itemsPerPage)}
              onChange={(v) => {
                onItemsPerPageChange(Number(v));
                onPageChange(1);
              }}
              ariaLabel="Items per page"
              options={pageSizeOptions.map((size) => ({ value: String(size), label: String(size) }))}
              className={`w-auto ${selectClass} border-gray-200 bg-white text-gray-900`}
            />
            <span className={`${labelClass} text-gray-600`}>per page</span>
          </div>

          <div className="hidden sm:block h-5 w-px bg-gray-200" />

          {minimalOnMobile && (
            <span className="tf-meta sm:hidden">
              <span className="font-medium text-gray-900">{(safePage - 1) * itemsPerPage + 1}–{Math.min(safePage * itemsPerPage, totalItems)}</span> of{' '}
              <span className="font-medium text-gray-900">{totalItems}</span>
            </span>
          )}
          <span className={`${minimalOnMobile ? 'hidden sm:inline' : ''} ${compact ? 'text-xs' : 'text-sm'} text-gray-600`}>
            Showing <span className="font-medium text-gray-900">{(safePage - 1) * itemsPerPage + 1}</span> to{' '}
            <span className="font-medium text-gray-900">{Math.min(safePage * itemsPerPage, totalItems)}</span> of{' '}
            <span className="font-medium text-gray-900">{totalItems}</span> {itemLabel}
          </span>
        </div>

        <div className={`flex items-center ${minimalOnMobile ? 'justify-end' : 'justify-center sm:justify-end'} ${compact ? 'gap-1.5' : 'gap-2'}`}>
          <div className={`${minimalOnMobile ? 'hidden sm:flex' : 'flex'} items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
            <span className={`${labelClass} text-gray-600 whitespace-nowrap`}>Go to</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={goToPage}
              onChange={(e) => setGoToPage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                  commitGoToPage();
                }
              }}
              onBlur={commitGoToPage}
              aria-label="Go to page"
              className={`${goToInputClass} px-1.5 text-center border border-gray-200 bg-white text-gray-900 transition focus:outline-none focus:ring-2 focus:ring-brand-blue/30 focus:border-brand-blue`}
            />
          </div>

          <IconButton bare label="Previous page"
            onClick={() => handlePageClick(safePage - 1)}
            disabled={safePage === 1}
            className={`inline-flex items-center justify-center ${stepButtonClass} rounded-md border border-gray-200 transition-colors ${
              safePage === 1
                ? 'text-gray-400 opacity-40 cursor-not-allowed'
                : 'text-gray-700 hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </IconButton>

          <span className={`${labelClass} font-medium text-gray-700 whitespace-nowrap px-1`}>
            <span className="text-brand-blue font-semibold">{safePage}</span> / {totalPages}
          </span>

          <IconButton bare label="Next page"
            onClick={() => handlePageClick(safePage + 1)}
            disabled={safePage === totalPages}
            className={`inline-flex items-center justify-center ${stepButtonClass} rounded-md border border-gray-200 transition-colors ${
              safePage === totalPages
                ? 'text-gray-400 opacity-40 cursor-not-allowed'
                : 'text-gray-700 hover:bg-brand-blue/5 hover:text-brand-blue hover:border-brand-blue/30'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
