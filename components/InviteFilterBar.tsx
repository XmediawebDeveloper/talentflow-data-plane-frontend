'use client';

import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { DateField } from '@/components/ui/date-field';
import { FilterRangeRow } from '@/components/ui/filter-range-row';
import FilterSelect from '@/components/ui/filter-select';
import { FilterChipsHover, FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { FiltersPopup, ToolbarResetButton } from '@/components/ui/list-toolbar';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';

export interface InviteFilterState {
  search: string;
  status: string;
  dateFrom: string;
  dateTo: string;
  /** Column filters of the cross-assessment Invitation Status tab (strings,
   *  '' / undefined = any). Unused by the per-assessment Track popups. */
  techMin?: string;
  techMax?: string;
  codingMin?: string;
  codingMax?: string;
  inviteSource?: string;
  jdVersion?: string;
  assessmentVersion?: string;
}

export interface InviteStatusOption {
  value: string;
  label: string;
}

/** An extra dropdown drawn after Status — the AI Interview tracker's JD ID and
 *  Interview Version filters. '' is its "any" value. */
export interface InviteFilterExtraSelect {
  key: string;
  ariaLabel: string;
  anyLabel: string;
  value: string;
  options: InviteStatusOption[];
  onChange: (value: string) => void;
}

interface InviteFilterBarProps {
  filters: InviteFilterState;
  onChange: (nextFilters: InviteFilterState) => void;
  statusOptions: InviteStatusOption[];
  searchPlaceholder?: string;
  /** Extra dropdowns after Status. Clear Filters resets them via onClearExtras. */
  extraSelects?: InviteFilterExtraSelect[];
  onClearExtras?: () => void;
  /** One line: search, Status, every extra dropdown, the invite date range
   *  and Clear — wrapping only where the popup is too narrow for it. */
  moreFilters?: boolean;
  /** Drawn first on the `moreFilters` line, before the search box — the
   *  trackers' Select All pill. */
  beforeSearch?: ReactNode;
  /** With `moreFilters`: the Track popups' line — search, Status, a More
   *  Filters button (the extra dropdowns and the invite dates in the shared
   *  filters popup, applied with Apply) and Reset; sticks to the top of its
   *  scroller from sm. */
  compact?: boolean;
}

/* Active-filter tag dates: "01 Nov 2026". */
const chipDate = (v: string) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Status dropdowns for the two invite trackers.
 *
 * Held here, beside the filter bar itself, because each tracker is reachable
 * from two places — its own module page and the JD detail page's Track tile —
 * and those used to carry separate copies that drifted.
 */
/* Deliberately the same buckets as the tracker's stat cards, in the same order
   and with the same wording — "All Statuses" is the Total Invited card. The
   dropdown used to carry ten values (pending, sent, opened, bounced…) that no
   card counted, so picking one returned a list the cards above it could not
   explain.
   Wording follows the AI Interview list below: 'started' reads "In Progress"
   and 'abandoned' — the candidate walked out mid-assessment — reads
   "Terminated", counted apart from "Invite Failed" (an email problem). */
export const ASSESSMENT_INVITE_STATUS_OPTIONS: InviteStatusOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'expired', label: 'Invite Expired' },
  { value: 'failed', label: 'Invite Failed' },
  { value: 'started', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  /* 'abandoned' is the DB status; recruiters read it as "Terminated" — the
     candidate exited mid-assessment, which is not an invite failure. */
  { value: 'abandoned', label: 'Terminated' },
];

/* Same rule as the assessment list above: one option per stat card, in card
   order. Total is the "All Statuses" reset. The dropped values
   (consent_pending, system_check, scheduled, expired, revoked) had no card
   counting them, so picking one returned a list the stat row could not explain;
   rows in those states still render their own badge in the table. */
export const AI_INTERVIEW_INVITE_STATUS_OPTIONS: InviteStatusOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'invited', label: 'Invited' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  // Matches the trackers' Expired card, so picking the card never leaves this
  // dropdown blank.
  { value: 'expired', label: 'Expired' },
  { value: 'terminated', label: 'Terminated' },
];

/** True when anything is narrowing the list — drives the "N matching" label
 *  and the "no matches" wording the trackers show instead of "none found". */
export const hasActiveInviteFilters = (filters: InviteFilterState): boolean =>
  filters.search.trim() !== '' ||
  filters.status !== 'all' ||
  filters.dateFrom !== '' ||
  filters.dateTo !== '';

export const EMPTY_INVITE_FILTERS: InviteFilterState = {
  search: '',
  status: 'all',
  dateFrom: '',
  dateTo: '',
};

export default function InviteFilterBar({
  filters,
  onChange,
  statusOptions,
  searchPlaceholder = 'Search by candidate name or email...',
  extraSelects = [],
  onClearExtras,
  moreFilters = false,
  beforeSearch,
  compact = false,
}: InviteFilterBarProps) {
  const [localSearch, setLocalSearch] = useState(filters.search);
  /* compact: the extra dropdowns and the invite dates sit in the More Filters
     popup, edited as a draft that Apply commits (closing drops it). */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftExtras, setDraftExtras] = useState<Record<string, string>>({});
  const [draftDates, setDraftDates] = useState({ dateFrom: '', dateTo: '' });
  const debouncedSearch = useDebounce(localSearch, 300);

  useEffect(() => {
    if (debouncedSearch === filters.search) return;
    onChange({ ...filters, search: debouncedSearch });
  }, [debouncedSearch, filters, onChange]);

  const hasActiveFilters =
    localSearch.trim() !== '' ||
    filters.status !== 'all' ||
    filters.dateFrom !== '' ||
    filters.dateTo !== '' ||
    extraSelects.some((select) => select.value !== '');

  /* One tag per active filter (search excepted — it shows in its own box):
     Status, each extra dropdown, and the invite date range as one tag. */
  const activeFilterChips: FilterChip[] = [
    filters.status !== 'all' && {
      key: 'status',
      label: 'Status',
      value: statusOptions.find((o) => o.value === filters.status)?.label ?? filters.status,
      onRemove: () => onChange({ ...filters, status: 'all' }),
    },
    ...extraSelects
      .filter((select) => select.value !== '')
      .map((select) => ({
        key: select.key,
        label: select.ariaLabel,
        value: select.options.find((o) => o.value === select.value)?.label ?? select.value,
        onRemove: () => select.onChange(''),
      })),
    (filters.dateFrom !== '' || filters.dateTo !== '') && {
      key: 'invited',
      label: 'Invited',
      value: filters.dateFrom && filters.dateTo
        ? `${chipDate(filters.dateFrom)} – ${chipDate(filters.dateTo)}`
        : filters.dateFrom ? `From ${chipDate(filters.dateFrom)}` : `Until ${chipDate(filters.dateTo)}`,
      onRemove: () => onChange({ ...filters, dateFrom: '', dateTo: '' }),
    },
  ].filter(Boolean) as FilterChip[];

  const handleClear = () => {
    setLocalSearch('');
    onChange(EMPTY_INVITE_FILTERS);
    onClearExtras?.();
  };

  /* The fluid ("magnetic") row, as the list toolbars (list-toolbar.tsx, FLUID): the
     search grows first and shrinks to 11rem; the dropdowns, dates and Clear keep
     about their width beside it and, once wrapped, stretch to fill their line. */
  const fluidSearch = 'relative flex-[999_1_11rem] min-w-[min(100%,11rem)]';
  const fluidField = 'flex-[1_1_8.5rem] min-w-[8rem]';
  const selectClass = 'w-full sm:w-full min-w-0 data-[size=default]:h-[38px] sm:data-[size=default]:h-[38px] py-0 sm:py-0 px-3 sm:pl-3 sm:pr-3 rounded-lg sm:rounded-lg dark:text-slate-100';

  if (moreFilters && compact) {
    const onFiltersOpenChange = (open: boolean) => {
      if (open) {
        setDraftExtras(Object.fromEntries(extraSelects.map((select) => [select.key, select.value])));
        setDraftDates({ dateFrom: filters.dateFrom, dateTo: filters.dateTo });
      }
      setFiltersOpen(open);
    };
    const applyDraft = () => {
      extraSelects.forEach((select) => {
        const next = draftExtras[select.key] ?? '';
        if (next !== select.value) select.onChange(next);
      });
      if (draftDates.dateFrom !== filters.dateFrom || draftDates.dateTo !== filters.dateTo) {
        onChange({ ...filters, ...draftDates });
      }
      setFiltersOpen(false);
    };
    const draftActive = extraSelects.some((select) => (draftExtras[select.key] ?? '') !== '')
      || draftDates.dateFrom !== '' || draftDates.dateTo !== '';
    /* The popup's own filters (Status stays on the line): the button's count,
       its hover tags and the popup's last line. */
    const popupChips = activeFilterChips.filter((chip) => chip.key !== 'status');
    const popupCount = popupChips.length;
    const statusClass = `${selectClass.replace(/h-\[38px\]/g, 'h-9')} max-sm:data-[size=default]:!h-8 max-sm:text-[0.8125rem] max-sm:!w-auto max-sm:flex-1 sm:!w-44 shrink-0`;
    return (
      <div className="px-2.5 sm:px-6 py-2.5 border-b border-gray-100 dark:border-slate-700/60 bg-white dark:bg-slate-900 sm:sticky sm:top-0 z-20 shrink-0">
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {beforeSearch && (
            /* Phones: Select All (and its bulk buttons) on a line of their
               own, under the filters. */
            <div className="flex items-center gap-2 shrink-0 max-sm:order-last max-sm:basis-full">{beforeSearch}</div>
          )}
          <div className="relative flex-1 min-w-[8rem] max-sm:min-w-0 max-sm:basis-full">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="tf-input pl-9 pr-9 h-9 max-sm:h-8 max-sm:text-[0.8125rem]"
            />
            {localSearch && (
              <IconButton bare label="Clear search"
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  onChange({ ...filters, search: '' });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-600 dark:hover:text-slate-300 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </IconButton>
            )}
          </div>
          <FilterSelect
            value={filters.status}
            onChange={(v) => onChange({ ...filters, status: v })}
            ariaLabel="Status"
            options={statusOptions.map((option) => ({ value: option.value, label: option.label }))}
            className={statusClass}
          />
          <FiltersPopup
            open={filtersOpen}
            onOpenChange={onFiltersOpenChange}
            wrapTrigger={(trigger) => <FilterChipsHover chips={popupChips} suppress={filtersOpen}>{trigger}</FilterChipsHover>}
            trigger={
              <button
                type="button"
                data-tb-filters=""
                aria-label={popupCount > 0 ? `More Filters, ${popupCount} applied` : 'More Filters'}
                className={`h-9 max-sm:h-8 px-3 shrink-0 rounded-lg font-medium transition-all inline-flex items-center justify-center gap-2 text-sm max-sm:text-[0.8125rem] whitespace-nowrap ${
                  popupCount > 0
                    ? 'bg-brand-blue text-white border border-brand-blue shadow-sm shadow-brand-blue/25'
                    : filtersOpen
                      ? 'bg-brand-blue/10 text-brand-blue border border-brand-blue/20'
                      : 'bg-brand-blue/5 text-gray-700 dark:text-slate-300 border border-brand-blue/10 hover:bg-brand-blue/10 hover:text-brand-blue'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">More Filters</span>
                <span className="sm:hidden">Filters</span>
                {popupCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded text-xs bg-white text-brand-blue" aria-hidden="true">{popupCount}</span>
                )}
              </button>
            }
            footer={
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!draftActive}
                  onClick={() => {
                    setDraftExtras(Object.fromEntries(extraSelects.map((select) => [select.key, ''])));
                    setDraftDates({ dateFrom: '', dateTo: '' });
                  }}
                >
                  Clear all
                </Button>
                <Button type="button" size="sm" onClick={applyDraft}>
                  Apply
                </Button>
              </div>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
              <FilterRangeRow>
                <div>
                  <label className="block tf-label mb-1.5">Invited From</label>
                  <DateField
                    value={draftDates.dateFrom}
                    max={draftDates.dateTo || undefined}
                    onChange={(v) => setDraftDates((d) => ({ ...d, dateFrom: v }))}
                    aria-label="Invited from"
                  />
                </div>
                <div>
                  <label className="block tf-label mb-1.5">Invited To</label>
                  <DateField
                    value={draftDates.dateTo}
                    min={draftDates.dateFrom || undefined}
                    onChange={(v) => setDraftDates((d) => ({ ...d, dateTo: v }))}
                    aria-label="Invited to"
                  />
                </div>
              </FilterRangeRow>
              {extraSelects.map((select) => (
                <div key={select.key}>
                  <label className="block tf-label mb-1.5">{select.ariaLabel}</label>
                  <FilterSelect
                    value={draftExtras[select.key] ?? ''}
                    onChange={(v) => setDraftExtras((current) => ({ ...current, [select.key]: v }))}
                    ariaLabel={select.ariaLabel}
                    options={[
                      { value: '', label: select.anyLabel },
                      ...select.options.map((option) => ({ value: option.value, label: option.label })),
                    ]}
                    className="w-full sm:w-full px-3 sm:pl-3 sm:pr-3 py-2 sm:py-2 rounded-lg sm:rounded-lg"
                  />
                </div>
              ))}
            </div>
            {/* Active filter tags as the popup's last line — phones / tablets only. */}
            <FilterChipsPanelLine chips={popupChips} />
          </FiltersPopup>
          {/* Reset — immediately after More Filters, as on every list. */}
          {hasActiveFilters && <ToolbarResetButton onClick={handleClear} className="max-sm:h-8 max-sm:text-[0.8125rem]" />}
        </div>
      </div>
    );
  }

  if (moreFilters) {
    /* On the line: a fixed width from sm (the shared select class is full
       width), two to a row on phones. */
    const onLineClass = `${selectClass} ${fluidField}`;
    return (
      <div className="px-2.5 sm:px-6 py-3 border-b border-gray-100 dark:border-slate-700/60 bg-white dark:bg-slate-900/40">
        <div className="flex flex-wrap items-center gap-2">
          {beforeSearch}
          <div className={fluidSearch}>
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="tf-input pl-9 pr-9"
            />
            {localSearch && (
              <IconButton bare label="Clear search"
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  onChange({ ...filters, search: '' });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-600 dark:hover:text-slate-300 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </IconButton>
            )}
          </div>
          <FilterSelect
            value={filters.status}
            onChange={(v) => onChange({ ...filters, status: v })}
            ariaLabel="Status"
            options={statusOptions.map((option) => ({ value: option.value, label: option.label }))}
            className={onLineClass}
          />
          {extraSelects.map((select) => (
            <FilterSelect
              key={select.key}
              value={select.value}
              onChange={(v) => select.onChange(v)}
              ariaLabel={select.ariaLabel}
              options={[
                { value: '', label: select.anyLabel },
                ...select.options.map((option) => ({ value: option.value, label: option.label })),
              ]}
              className={onLineClass}
            />
          ))}
          <div className="flex items-center gap-2 flex-[1_1_auto] max-sm:basis-full max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
            <span className="tf-body-secondary whitespace-nowrap">Invited</span>
            <DateField
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(v) => onChange({ ...filters, dateFrom: v })}
              className="min-w-0 h-9 px-2 sm:px-3 text-sm max-sm:w-full sm:w-32"
              aria-label="Invite date from"
            />
            <span className="tf-body-secondary" aria-hidden="true">–</span>
            <DateField
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(v) => onChange({ ...filters, dateTo: v })}
              className="min-w-0 h-9 px-2 sm:px-3 text-sm max-sm:w-full sm:w-32"
              aria-label="Invite date to"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClear}
              className={`tf-btn tf-btn-secondary h-[38px] px-3 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors gap-1.5 whitespace-nowrap max-sm:flex-1`}
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="px-2.5 sm:px-6 py-3 border-b border-gray-100 dark:border-slate-700/60 bg-white dark:bg-slate-900/40">
      {/* Fluid row (see fluidSearch): it fits whatever width the bar gets — beside a
          details page's nav rail as well as across a full window. */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className={fluidSearch}>
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="tf-input pl-9 pr-9"
          />
          {localSearch && (
            <IconButton bare label="Clear search"
              type="button"
              onClick={() => {
                setLocalSearch('');
                onChange({ ...filters, search: '' });
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-600 dark:hover:text-slate-300 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>

        <FilterSelect
          value={filters.status}
          onChange={(v) => onChange({ ...filters, status: v })}
          ariaLabel="Status"
          options={statusOptions.map((option) => ({ value: option.value, label: option.label }))}
          className={`${fluidField} ${selectClass}`}
        />

        {extraSelects.map((select) => (
          <FilterSelect
            key={select.key}
            value={select.value}
            onChange={(v) => select.onChange(v)}
            ariaLabel={select.ariaLabel}
            options={[
              { value: '', label: select.anyLabel },
              ...select.options.map((option) => ({ value: option.value, label: option.label })),
            ]}
            className={`${fluidField} ${selectClass}`}
          />
        ))}

        <DateField
          value={filters.dateFrom}
          max={filters.dateTo || undefined}
          onChange={(v) => onChange({ ...filters, dateFrom: v })}
          className={`${fluidField} h-9 px-2 sm:px-3 text-sm`}
          aria-label="Invite date from"
        />

        <DateField
          value={filters.dateTo}
          min={filters.dateFrom || undefined}
          onChange={(v) => onChange({ ...filters, dateTo: v })}
          className={`${fluidField} h-9 px-2 sm:px-3 text-sm`}
          aria-label="Invite date to"
        />

        <button
          type="button"
          onClick={handleClear}
          disabled={!hasActiveFilters}
          className="tf-btn tf-btn-secondary flex-[1_1_auto] h-9 px-3 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors gap-0"
        >
          Clear Filters
        </button>
      </div>
    </div>
  );
}
