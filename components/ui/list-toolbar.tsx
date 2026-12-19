'use client';

import * as React from 'react';
import { Search, SlidersHorizontal, X, XCircle } from 'lucide-react';
import { cn } from './utils';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './dialog';
import { IconButton } from './icon-button';
import { FilterChipsHover, type FilterChip } from './filter-chips';
import { useMobileRecordCardVariant } from './mobile-record-card';
import { useInListToolbarSlot } from './list-toolbar-slot';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { FiltersPanelContext } from './filters-panel-context';

/**
 * The canonical list search/filter row, extracted verbatim from
 * /recruitment/job-openings (components/JobsListing.tsx) — the reference page.
 *
 * Layout, left to right:
 *   [ search ............ ]  [ ⚙ More Filters ③ ]  [ ✕ Reset ]  [ Sort by ]  [ 24 of 56 ]
 *
 * Every part after the search box is optional, so pages that have no
 * advanced-filter panel can still use this and stay consistent with the ones
 * that do.
 */

export interface ListToolbarProps {
  /**
   * Search box value. The input is typed into locally and `onSearchChange`
   * fires once typing settles (see `searchDebounceMs`), so this prop is the
   * APPLIED query, not the raw keystrokes. Pushing a new value in — a Clear
   * button, restored list state — still updates the box immediately.
   */
  searchValue: string;
  onSearchChange: (value: string) => void;
  /**
   * Quiet period before `onSearchChange` fires, in ms. 300 matches the resume
   * pages' bar. Pass 0 for the old keystroke-by-keystroke behaviour.
   */
  searchDebounceMs?: number;
  searchPlaceholder?: string;

  /** "More Filters" button. Omit `onToggleFilters` to hide it. */
  onToggleFilters?: () => void;
  /** Shown in a small popup while the pointer rests on More Filters (e.g. the active
   *  filter tags) — laptop / desktop only (lg+); never on phones or tablets, where a
   *  tap would open it. Omit for no popup — the default on every page but Job Openings. */
  filtersHoverContent?: React.ReactNode;
  /** The active filter tags. Shown in the More Filters hover popup (laptop / desktop),
   *  the Job Openings way — pair with ListFilterPanel's `chips` for phones / tablets. */
  filterChips?: FilterChip[];
  /** True while the filter panel is open (drives the tinted "open" state). */
  filtersOpen?: boolean;
  /**
   * Opt-in: More Filters opens these controls in a popup beside the button (a
   * bottom sheet on phones) instead of the page drawing a panel under the row.
   * Controlled by `filtersOpen` + `onFiltersOpenChange`; `filtersPopoverFooter`
   * stays pinned under the controls (Clear all / Apply).
   */
  filtersPopover?: React.ReactNode;
  filtersPopoverFooter?: React.ReactNode;
  onFiltersOpenChange?: (open: boolean) => void;
  /** Number shown in the badge; 0 hides the badge. */
  activeFilterCount?: number;
  /**
   * True once filters are actually applied (not merely selected). Drives the
   * solid-blue button and reveals Clear — matches job-openings' `filtersActive`.
   */
  filtersApplied?: boolean;

  /**
   * Resets the parent's filters. The toolbar clears the search box alongside
   * it — users read the box and the panel as one control, so a reset that left
   * the query behind looked broken.
   *
   * Rendered whenever ANYTHING is narrowing the list: filters applied OR a
   * non-empty search. It used to be gated on `filtersApplied` alone, which left
   * a search-only list with no reset at all.
   */
  onClearFilters?: () => void;

  /**
   * Pinned to the row's far RIGHT edge, past everything else, whatever the
   * other controls' width — e.g. a List / Grid switch. Optional.
   */
  trailing?: React.ReactNode;

  /**
   * Controls placed BEFORE the search box, at the very start of the row —
   * e.g. a list's Select all. Optional; without it the row is unchanged.
   */
  beforeSearch?: React.ReactNode;

  /**
   * Controls placed at the FRONT of the right-hand group, ahead of More
   * Filters. For page-level actions (Create, Send Invite) that belong with
   * the list but shouldn't sit past the filter controls.
   */
  leadingActions?: React.ReactNode;

  /**
   * Controls placed after More Filters and its Reset — ahead of
   * `children` — for a control that belongs beside the filter button itself
   * (the Invitation Status tab's Refresh).
   */
  afterFiltersActions?: React.ReactNode;

  /** Extra controls appended to the right-hand group (e.g. a Sort dropdown). */
  children?: React.ReactNode;

  /**
   * The list's count badge (`<ListCountBadge>`), pinned to the very end of the
   * row — past More Filters, Reset and anything in `children`. It has its own
   * slot rather than riding `children` because its position is the point: it
   * lands in the same right-hand corner on every list, so the eye knows where
   * to find it without reading the row.
   */
  countBadge?: React.ReactNode;

  /**
   * The advanced-filter panel, rendered directly under the toolbar row when
   * `filtersOpen` is true. Pages used to place this themselves, which is why the
   * gap above it, the divider, and whether it sat inside or outside the card all
   * differed list to list. Give it the fields; the spacing is handled here.
   */
  filterPanel?: React.ReactNode;

  /** Replaces the built-in search input inside the search box slot (e.g. a search with
   *  its own suggestions list). `searchValue` / `onSearchChange` are then unused. */
  searchSlot?: React.ReactNode;

  /** Extra classes for the search box wrapper — e.g. `sm:flex-none sm:w-80`
   *  to give it a fixed width instead of filling the row. */
  searchClassName?: string;

  /** Extra classes for the search <input> itself (merged last) — e.g. a
   *  page-specific corner radius. */
  searchInputClassName?: string;

  /** Opt-in: a clear (×) button inside the search box while it has text.
   *  Clears at once (no debounce wait). Off by default so other lists keep
   *  their exact layout. */
  searchClearable?: boolean;

  /**
   * Lay the row out by the TOOLBAR's own width (a container query) instead of
   * the viewport's. For a toolbar with many controls inside a narrower column
   * (e.g. beside a detail page's side nav): the search box takes its own full
   * row until the toolbar is 64rem wide, rather than being squeezed to an
   * icon because the viewport passed `sm`. Opt-in; default is unchanged.
   */
  fitToContainer?: boolean;

  /**
   * With `fitToContainer`: the toolbar width at which the row goes single-line.
   * `5xl` (64rem, the default) as before; `4xl` (56rem) for a toolbar whose
   * controls fit one row sooner. Literal classes per value so Tailwind sees them.
   */
  containerBreakpoint?: '4xl' | '5xl';

  /**
   * Desktop (`lg` and up) only: sit the controls right after the search box,
   * spaced exactly as they are spaced from each other, instead of pushing them
   * to the far end of the row. For a search box with a capped width, where the
   * far-end layout leaves a wide hole after it. Smaller screens are unchanged.
   */
  controlsFollowSearch?: boolean;

  /**
   * ONE LINE at every width: search and every control stay on a single row
   * that never wraps. The search box flexes and shrinks to a floor; the
   * controls keep their natural width. When the row still does not fit (a
   * phone), it scrolls sideways with its scrollbar hidden instead of
   * squeezing or wrapping anything. Takes precedence over `fitToContainer`.
   */
  singleLine?: boolean;

  /**
   * With `singleLine`: true while a popover anchored inside the row is open.
   * A horizontal scroll container clips absolutely-positioned children, so the
   * row drops its scroll for as long as the popover is up — the same switch
   * the resume view's action bar makes for its Invite menu.
   */
  overflowVisible?: boolean;

  /**
   * @deprecated No effect. The built-in More Filters / Reset buttons are now
   * always 36px (`h-9`) with 14px text, matching the search box at every width.
   */
  compactButtons?: boolean;

  /** @deprecated No effect — see `compactButtons`. */
  compactOnMobile?: boolean;

  className?: string;
}

/**
 * The stacked (narrow) layout for a row with a trailing switch, keyed by the
 * width at which the row goes single-line: the viewport's `sm`, or the
 * toolbar's own `@4xl` / `@5xl` in container mode. While stacked:
 *
 *   [Select All]            [≡ ⊞]      ← with a lead (`beforeSearch`)
 *   [search ....................]
 *   [ filter ▾ ][ ⚙ Filters ]          ← each line split evenly, edge to edge
 *   [Sort by [ field        ▾ ][⇅]]    ← the widest control, last, full line
 *
 * Without a lead the switch sits beside the search box on the first line.
 * Stacked one per line instead, the switch floated alone on a row of its own
 * and every control sat at a different width down the left edge. Filter
 * dropdowns are found by `data-toolbar-filter`, Sort by `data-toolbar-sort`.
 * Literal class strings per breakpoint so Tailwind sees every one of them.
 */
const STACKED = {
  sm: {
    row: 'flex flex-wrap items-center gap-3 mb-3',
    searchUnderLead: 'order-3 basis-full sm:order-none sm:basis-auto sm:min-w-[11rem]',
    searchBesideTrailing: 'order-1 flex-1 min-w-0 sm:order-none sm:min-w-[11rem]',
    controls: 'order-4 w-full [&>*]:grow [&>*]:basis-0 [&>[data-toolbar-sort]]:order-last [&>[data-toolbar-sort]]:basis-full [&_[data-toolbar-sort]>div]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:!w-full [&_[data-toolbar-filter]>*]:!w-full sm:order-none sm:w-auto sm:[&>*]:grow-0 sm:[&>*]:basis-auto sm:[&>[data-toolbar-sort]]:order-none sm:[&>[data-toolbar-sort]]:basis-auto sm:[&_[data-toolbar-sort]>div]:flex-none sm:[&_[data-toolbar-sort]>div>div:first-child]:!w-[9.5rem] sm:[&_[data-toolbar-filter]>*]:!w-auto',
    trailing: 'ml-auto order-2 sm:order-none',
  },
  '4xl': {
    row: 'flex flex-wrap items-center gap-3 mb-3',
    searchUnderLead: 'order-3 basis-full @4xl/toolbar:order-none @4xl/toolbar:basis-0 @4xl/toolbar:min-w-[11rem]',
    searchBesideTrailing: 'order-1 flex-1 min-w-0 @4xl/toolbar:order-none @4xl/toolbar:min-w-[11rem]',
    controls: 'order-4 w-full [&>*]:grow [&>*]:basis-0 [&>[data-toolbar-sort]]:order-last [&>[data-toolbar-sort]]:basis-full [&_[data-toolbar-sort]>div]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:!w-full [&_[data-toolbar-filter]>*]:!w-full @4xl/toolbar:order-none @4xl/toolbar:w-auto @4xl/toolbar:[&>*]:grow-0 @4xl/toolbar:[&>*]:basis-auto @4xl/toolbar:[&>[data-toolbar-sort]]:order-none @4xl/toolbar:[&>[data-toolbar-sort]]:basis-auto @4xl/toolbar:[&_[data-toolbar-sort]>div]:flex-none @4xl/toolbar:[&_[data-toolbar-sort]>div>div:first-child]:!w-[9.5rem] @4xl/toolbar:[&_[data-toolbar-filter]>*]:!w-auto',
    trailing: 'ml-auto order-2 @4xl/toolbar:order-none',
  },
  '5xl': {
    row: 'flex flex-wrap items-center gap-3 mb-3',
    searchUnderLead: 'order-3 basis-full @5xl/toolbar:order-none @5xl/toolbar:basis-0 @5xl/toolbar:min-w-[11rem]',
    searchBesideTrailing: 'order-1 flex-1 min-w-0 @5xl/toolbar:order-none @5xl/toolbar:min-w-[11rem]',
    controls: 'order-4 w-full [&>*]:grow [&>*]:basis-0 [&>[data-toolbar-sort]]:order-last [&>[data-toolbar-sort]]:basis-full [&_[data-toolbar-sort]>div]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:flex-1 [&_[data-toolbar-sort]>div>div:first-child]:!w-full [&_[data-toolbar-filter]>*]:!w-full @5xl/toolbar:order-none @5xl/toolbar:w-auto @5xl/toolbar:[&>*]:grow-0 @5xl/toolbar:[&>*]:basis-auto @5xl/toolbar:[&>[data-toolbar-sort]]:order-none @5xl/toolbar:[&>[data-toolbar-sort]]:basis-auto @5xl/toolbar:[&_[data-toolbar-sort]>div]:flex-none @5xl/toolbar:[&_[data-toolbar-sort]>div>div:first-child]:!w-[9.5rem] @5xl/toolbar:[&_[data-toolbar-filter]>*]:!w-auto',
    trailing: 'ml-auto order-2 @5xl/toolbar:order-none',
  },
} as const;

/**
 * The fluid ("magnetic") row every list toolbar uses unless it has a trailing
 * switch (`STACKED`) or is `singleLine`: one rule for every width, no
 * per-screen line layout.
 *   - The search grows first (flex-grow 999) and shrinks down to 11rem.
 *   - The controls keep their natural width beside it while they fit.
 *   - When they no longer fit they wrap, and the controls on a wrapped line
 *     stretch edge to edge (each `flex: 1 1 auto`), so no line is half empty.
 * On a shared line the controls take ~nothing of the spare width (1 vs 999),
 * so they only stretch once they sit on a line of their own.
 */
const FLUID = {
  row: 'flex flex-wrap items-center gap-3 mb-3',
  search: 'relative flex-[999_1_11rem] min-w-[min(100%,11rem)]',
  // `contents`: each control is its own item in the row, so they join the search's line
  // one by one instead of wrapping as a single block.
  // Phones skip the list pages' toolbars (`.tf-jobs-toolbar`, globals.css): they lay out their own
  // phone lines (full-width Columns / Export, then Select All · Sort), which a utility would override.
  controls: '!contents max-sm:[&:not(.tf-jobs-toolbar_*)>*]:flex-[1_1_auto] sm:[&>*]:flex-[1_1_auto]',
} as const;

export default function ListToolbar({
  searchValue,
  onSearchChange,
  searchDebounceMs = 300,
  searchPlaceholder = 'Search...',
  onToggleFilters,
  filtersHoverContent,
  filterChips,
  filtersOpen = false,
  filtersPopover,
  filtersPopoverFooter,
  onFiltersOpenChange,
  activeFilterCount = 0,
  filtersApplied = false,
  onClearFilters,
  beforeSearch,
  trailing,
  leadingActions,
  afterFiltersActions,
  children,
  countBadge,
  filterPanel,
  searchSlot,
  searchClassName,
  searchInputClassName,
  searchClearable = false,
  fitToContainer = false,
  containerBreakpoint = '5xl',
  controlsFollowSearch = false,
  singleLine = false,
  overflowVisible = false,
  className,
}: ListToolbarProps) {
  /* Job Openings module: phones get the module's toolbar layout (globals.css,
     `.tf-jdv-toolbar`): Select all + view switch, then search · filter icon ·
     primary action on one line, then Sort by. Elsewhere nothing changes. */
  /* A toolbar portalled into a tabbed master page's slot (AI Assessments) is that
     page's list toolbar — the Job Openings list layout (`.tf-jobs-toolbar`) — so it
     skips the tab-card layout. */
  const inPageSlot = useInListToolbarSlot();
  const moduleLayout = useMobileRecordCardVariant() === 'jd' && !inPageSlot;
  // A row with a trailing switch stacks as `STACKED` describes until it is
  // wide enough for one line.
  const stacked = !singleLine && trailing
    ? STACKED[fitToContainer ? containerBreakpoint : 'sm']
    : null;
  const hasLead = !!beforeSearch;
  /* ---- Debounced search -------------------------------------------------
   * The input is uncontrolled by the parent between keystrokes: typing updates
   * local state, and only the settled value is handed up. Every consumer either
   * re-filters a list or fires a request per change, so this turns a burst of
   * work per keystroke into one per pause. `lastEmitted` keeps the two
   * directions from fighting — without it, the parent echoing our own value back
   * would re-seed the box mid-type and drop characters.
   */
  const [draftSearch, setDraftSearch] = React.useState(searchValue);
  const debouncedSearch = useDebounce(draftSearch, searchDebounceMs);
  const lastEmitted = React.useRef(searchValue);

  React.useEffect(() => {
    if (debouncedSearch === lastEmitted.current) return;
    lastEmitted.current = debouncedSearch;
    onSearchChange(debouncedSearch);
  }, [debouncedSearch, onSearchChange]);

  // A value pushed in from outside (Clear filters, restored list state, a reset
  // on tab change) wins over whatever is in the box.
  React.useEffect(() => {
    if (searchValue === lastEmitted.current) return;
    lastEmitted.current = searchValue;
    setDraftSearch(searchValue);
  }, [searchValue]);

  // Reset clears the query straight away rather than waiting out the debounce —
  // one click should leave nothing behind.
  const clearSearchNow = () => {
    setDraftSearch('');
    if (lastEmitted.current !== '') {
      lastEmitted.current = '';
      onSearchChange('');
    }
  };

  // Size of the built-in More Filters / Reset buttons. `compactButtons` and
  // `compactOnMobile` used to pick smaller variants. All three now resolve to one size: the search box's h-9 band and 14px text
  // at every width. Phones used to get 32px / 12px chips here, which put
  // More Filters and Reset at a different type size from the search box and
  // dropdowns in the same row. The props stay accepted so callers need not
  // change; they are simply no longer read.
  const buttonSize = 'h-9 px-3';
  const buttonIcon = 'w-4 h-4';

  const hasSearch = draftSearch.trim() !== '';
  // Reset shows whenever anything narrows the list — a search, or any filter the
  // More Filters badge counts (a restored / preset filter included) — as on Job Openings.
  const showClear = typeof onClearFilters === 'function' && (filtersApplied || hasSearch || activeFilterCount > 0);

  // Without a panel the markup is exactly what it always was — the wrapper only
  // appears when there is something to put under the row.
  const row = (
    <div
      className={cn(
        singleLine
          // `p-0.5` (offset by the negative margins) gives the controls' focus
          // rings room inside the scroll box, which would otherwise clip them.
          ? cn('flex flex-nowrap items-center gap-2 mb-3 p-0.5 -mx-0.5 -mt-0.5', overflowVisible ? 'overflow-visible' : 'overflow-x-auto scrollbar-hide')
          : stacked
          ? stacked.row
          : FLUID.row,
        // The group's own gap, so search → first control matches control → control.
        controlsFollowSearch && 'lg:gap-2',
        'tf-tb-row',
        // Only the tab-card toolbars (they carry the list / grid switch); a
        // master list's own filter row keeps its layout.
        moduleLayout && stacked && 'tf-jdv-toolbar',
        filterPanel ? undefined : className
      )}
    >
      {beforeSearch && <div className="tf-tb-lead flex flex-wrap items-center gap-2 flex-shrink-0">{beforeSearch}</div>}
      <div className={cn('tf-tb-search', singleLine ? 'relative flex-1 min-w-[12rem]' : stacked ? 'flex-1 relative' : FLUID.search, stacked && (hasLead ? stacked.searchUnderLead : stacked.searchBesideTrailing), searchClassName)}>
        {searchSlot ?? (<>
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-brand-blue/60" />
        <input
          type="text"
          value={draftSearch}
          onChange={(e) => setDraftSearch(e.target.value)}
          placeholder={searchPlaceholder}
          // Shared input chrome — the same h-9 / gray-200 border / rounded-lg /
          // brand-blue focus + hover that SearchableSelect and DateField use, so
          // search, dropdowns and date fields read as one filter component.
          className={cn(
            'w-full h-9 pl-9 text-sm text-black dark:text-slate-100 placeholder:text-gray-500 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg transition-colors hover:border-brand-blue/40 focus:outline-none focus:ring-2 focus:ring-brand-blue/30 focus:border-brand-blue',
            searchClearable && hasSearch ? 'pr-9' : 'pr-4',
            searchInputClassName,
          )}
        />
        {searchClearable && hasSearch && (
          <IconButton
            bare
            type="button"
            label="Clear search"
            onClick={clearSearchNow}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-6 h-6 rounded-md text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors motion-reduce:transition-none"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </IconButton>
        )}
        </>)}
      </div>

      {/* ml-auto keeps the controls right-aligned when the search box is given
          a fixed width; with the default flex-1 box it has no effect. */}
      <div
        className={cn(
          'tf-tb-controls',
          singleLine
            ? 'flex flex-nowrap items-center gap-2 flex-shrink-0 whitespace-nowrap [&>*]:flex-shrink-0'
            : 'flex flex-wrap items-center gap-2',
          singleLine ? undefined : stacked ? (fitToContainer ? undefined : 'sm:ml-auto') : FLUID.controls,
          stacked?.controls,
          // Controls follow the search box on desktop — see `controlsFollowSearch`.
          controlsFollowSearch && 'lg:ml-0',
        )}
      >
        {leadingActions}

        {(onToggleFilters || filtersPopover) && (() => {
          const filtersButton = (
          <button
            type="button"
            // In popup mode the Popover / Dialog trigger opens it.
            onClick={filtersPopover ? undefined : onToggleFilters}
            data-tb-filters=""
            aria-label="More Filters"
            className={cn(
              'rounded-lg font-medium transition-all flex items-center justify-center gap-2 text-sm',
              buttonSize,
              filtersApplied
                ? 'bg-brand-blue text-white border border-brand-blue shadow-sm shadow-brand-blue/25'
                : filtersOpen
                ? 'bg-brand-blue/10 text-brand-blue border border-brand-blue/20'
                : 'bg-brand-blue/5 text-gray-700 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue',
            )}
          >
            <SlidersHorizontal className={buttonIcon} />
            <span className="hidden sm:inline">More Filters</span>
            <span className="sm:hidden">Filters</span>
            {activeFilterCount > 0 && (
              <span className={cn(
                'px-1.5 py-0.5 rounded text-xs',
                filtersApplied ? 'bg-white text-brand-blue' : 'bg-brand-blue text-white',
              )}>
                {activeFilterCount}
              </span>
            )}
          </button>
          );
          // The tags card on hover; shut while the filters popup is open.
          const withHover = (trigger: React.ReactElement) => (
            <FilterChipsHover chips={filterChips ?? []} content={filtersHoverContent} suppress={!!filtersPopover && !!filtersOpen}>
              {trigger}
            </FilterChipsHover>
          );
          if (!filtersPopover) return withHover(filtersButton);
          return (
            <FiltersPopup
              open={!!filtersOpen}
              onOpenChange={(open) => onFiltersOpenChange?.(open)}
              trigger={filtersButton}
              wrapTrigger={withHover}
              footer={filtersPopoverFooter}
            >
              {filtersPopover}
            </FiltersPopup>
          );
        })()}

        {/* Reset sits IMMEDIATELY after More Filters on every list — ahead of
            Sort by and any other control — so it is always found in one place. */}
        {showClear && (
          <ToolbarResetButton
            onClick={() => {
              clearSearchNow();
              onClearFilters!();
            }}
          />
        )}

        {/* Sort by lands here — see `useListSortSlot`. */}
        <span data-list-sort-slot className="contents" />

        {afterFiltersActions}

        {children}

        {/* Always last — see `countBadge`. `contents` wrapper: a hook for page
            toolbars' phone layout (globals.css, `.tf-jobs-toolbar .tf-tb-count`). */}
        {countBadge && <span className="tf-tb-count contents">{countBadge}</span>}
      </div>

      {/* Pinned right — see `trailing`. ml-auto takes the row's spare width. */}
      {trailing && (
        <div className={cn(
          'tf-tb-trailing flex items-center flex-shrink-0',
          stacked ? stacked.trailing : 'self-end sm:self-auto sm:ml-auto',
        )}>
          {trailing}
        </div>
      )}
    </div>
  );

  // Container mode needs an ancestor to query — the row can't measure itself.
  const toolbarRow = fitToContainer && !singleLine
    ? <div className="@container/toolbar">{row}</div>
    : row;

  if (!filterPanel) return toolbarRow;

  return (
    <div className={cn(className)}>
      {toolbarRow}
      {filtersOpen && (
        <div className="mt-4 sm:mt-5 pt-4 sm:pt-5 border-t border-brand-blue/10">{filterPanel}</div>
      )}
    </div>
  );
}


/**
 * The toolbar "Reset" button (Job Openings reference): red-outlined, 36px,
 * beside More Filters, shown only while something narrows the list. Exported
 * for filter bars that draw their own More Filters button.
 */
export function ToolbarResetButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Clear the search and every filter" data-tb-reset=""
      className={cn(
        'h-9 px-3 shrink-0 whitespace-nowrap rounded-lg font-medium transition-all flex items-center gap-1.5 text-sm text-red-600 border border-red-200 bg-red-50 hover:bg-red-100 dark:hover:bg-red-500/15 hover:border-red-300',
        className,
      )}
    >
      <XCircle className="w-4 h-4" />
      Reset
    </button>
  );
}

/**
 * The More Filters popup: a small panel beside the button (laptop / tablet) or
 * a bottom sheet (phones), with a "Filters" header, the fields and a footer
 * (Clear all / Apply). ListToolbar draws it for `filtersPopover`; a list with
 * its own toolbar uses it directly. `trigger` is the More Filters button;
 * `wrapTrigger` can wrap the trigger (e.g. the active-tags hover).
 */
export function FiltersPopup({
  open,
  onOpenChange,
  trigger,
  wrapTrigger = (el) => el,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: React.ReactElement;
  wrapTrigger?: (trigger: React.ReactElement) => React.ReactElement;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const isPhone = useIsPhone();
  const titleId = React.useId();
  // Phones: the same controls in a bottom sheet (Dialog is one below sm).
  if (isPhone) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        {wrapTrigger(<DialogTrigger asChild>{trigger}</DialogTrigger>)}
        {/* `!` beats the global phone padding on dialogs (globals.css) — the header,
            body and footer draw their own padding and edge-to-edge dividers. */}
        <DialogContent className="p-0 gap-0 max-sm:!p-0 max-sm:!pb-[env(safe-area-inset-bottom)] max-sm:!gap-0">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100 dark:border-slate-700/60 text-left">
            <DialogTitle>Filters</DialogTitle>
          </DialogHeader>
          <div data-filters-scroll="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"><FiltersPanelContext.Provider value>{children}</FiltersPanelContext.Provider></div>
          {footer}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {wrapTrigger(<PopoverTrigger asChild>{trigger}</PopoverTrigger>)}
      {/* No scroll clip: the selects open their option lists inside this box. */}
      <PopoverContent
        align="end"
        sideOffset={8}
        aria-labelledby={titleId}
        className="w-[26rem] max-w-[calc(100vw-1.5rem)] max-h-none overflow-visible p-0 rounded-xl border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl motion-reduce:animate-none"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-100 dark:border-slate-700/60">
          <h2 id={titleId} className="tf-section-title">Filters</h2>
          <IconButton bare label="Close filters" onClick={() => onOpenChange(false)} className="p-1.5 rounded-md text-gray-500 hover:bg-brand-blue/5 hover:text-brand-blue transition-colors">
            <X className="w-4 h-4" />
          </IconButton>
        </div>
        {/* Many fields: the body scrolls (header and footer stay put), never
            taller than the room Radix measured on this side of the button. */}
        <div
          data-filters-scroll=""
          className="max-h-[min(32rem,calc(var(--radix-popover-content-available-height,100dvh)_-_7.5rem))] overflow-y-auto overscroll-contain p-4"
        >
          {/* Dropdowns here open a list as wide as their field (see filters-panel-context). */}
          <FiltersPanelContext.Provider value>{children}</FiltersPanelContext.Provider>
        </div>
        {footer}
      </PopoverContent>
    </Popover>
  );
}

/* Below `sm` (640px) the filters popup is a bottom sheet — a different component,
   so this is read in JS. Read during render so a phone gets the sheet first time. */
const PHONE_QUERY = '(max-width: 639px)';
function subscribePhone(onChange: () => void) {
  const mql = window.matchMedia(PHONE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}
function useIsPhone() {
  return React.useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}
