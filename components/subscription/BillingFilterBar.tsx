'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, FileSpreadsheet, Search, X } from 'lucide-react';
import { DateField } from '@/components/ui/date-field';
import { sortRows } from '@/components/ui/sortable-header';
import FilterSelect, { type FilterSelectOption } from '@/components/ui/filter-select';
import FilterChips, { type FilterChip } from '@/components/ui/filter-chips';
import { IconButton } from '@/components/ui/icon-button';

export interface BillingFilterSelect {
  ariaLabel: string;
  /** Chip label, e.g. "Status". */
  chipLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterSelectOption[];
}

/**
 * The one filter bar of the billing lists (Billing History, Add-on Purchases,
 * Refund History, Payment Disputes, Unit Disputes): search + dropdown(s) + From/To dates +
 * Clear filters (n), with a removable chip per active filter underneath.
 * Stacks full width on phones, wraps on tablets, one row from lg.
 * Presentational only — each page keeps its own filter state. A select whose
 * value is 'all' counts as unset.
 */
export default function BillingFilterBar({
  search, onSearchChange, searchLabel, searchPlaceholder,
  selects, dateFrom, dateTo, onDateFromChange, onDateToChange,
  fromLabel = 'From date', toLabel = 'To date',
  filterCount, onClearFilters,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;
  searchPlaceholder: string;
  selects: BillingFilterSelect[];
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  fromLabel?: string;
  toLabel?: string;
  filterCount: number;
  onClearFilters: () => void;
}) {
  // 'YYYY-MM-DD' → 'DD-MM-YYYY', as the date fields show it.
  const showDate = (v: string) => v.split('-').reverse().join('-');
  const chips: FilterChip[] = [
    ...(search.trim() ? [{ key: 'search', label: 'Search', value: search.trim(), onRemove: () => onSearchChange('') }] : []),
    ...selects.filter(s => s.value !== 'all').map(s => ({
      key: s.ariaLabel,
      label: s.chipLabel,
      value: s.options.find(o => o.value === s.value)?.label ?? s.value,
      onRemove: () => s.onChange('all'),
    })),
    ...(dateFrom ? [{ key: 'from', label: 'From', value: showDate(dateFrom), onRemove: () => onDateFromChange('') }] : []),
    ...(dateTo ? [{ key: 'to', label: 'To', value: showDate(dateTo), onRemove: () => onDateToChange('') }] : []),
  ];
  return (
    <div className="mb-5 tf-card-soft p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full min-w-0 lg:min-w-[14rem] lg:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-500" aria-hidden="true" />
          <input
            type="search"
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="tf-input pl-10 pr-9 placeholder:text-gray-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <IconButton bare label="Clear search" type="button" onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:text-brand-blue">
              <X className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center lg:min-w-0 lg:justify-end">
          {selects.map((s) => (
            <FilterSelect
              key={s.ariaLabel}
              ariaLabel={s.ariaLabel}
              value={s.value}
              onChange={s.onChange}
              options={s.options}
              className="w-full sm:w-auto py-2.5 sm:py-2.5 pl-3 sm:pl-3 rounded-lg sm:rounded-lg text-gray-800 dark:text-slate-100"
            />
          ))}
          <DateField aria-label={fromLabel} placeholder="From" value={dateFrom} onChange={onDateFromChange} max={dateTo || undefined} className="w-full sm:w-[140px]" />
          <DateField aria-label={toLabel} placeholder="To" value={dateTo} onChange={onDateToChange} min={dateFrom || undefined} className="w-full sm:w-[140px]" />
          {filterCount > 0 && (
            <button type="button" onClick={onClearFilters} className="justify-self-start px-1 text-sm font-medium text-brand-blue hover:underline">
              Clear filters ({filterCount})
            </button>
          )}
        </div>
      </div>
      <FilterChips chips={chips} className="mt-3" />
    </div>
  );
}

/* ── Column sorting shared by the billing lists (Billing History pattern) ── */

export type BillingSortDir = 'asc' | 'desc';
export type BillingSort<K extends string> = { key: K; dir: BillingSortDir } | null;

/** Same column flips; a new column opens newest / largest first. */
export const nextBillingSort = <K extends string>(prev: BillingSort<K>, key: K): BillingSort<K> =>
  prev?.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' };

/** A saved sort comes back only if it names one of this list's columns. */
export const restoreBillingSort = <K extends string>(saved: unknown, keys: readonly K[]): BillingSort<K> => {
  const s = saved as { key?: unknown; dir?: unknown } | null | undefined;
  return s && keys.includes(s.key as K) && (s.dir === 'asc' || s.dir === 'desc') ? { key: s.key as K, dir: s.dir } : null;
};

export const billingAriaSort = <K extends string>(sort: BillingSort<K>, key: K): 'ascending' | 'descending' | 'none' =>
  sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';

/** A timestamp for sorting; unreadable / missing dates sort last. */
export const sortTime = (iso?: string | null) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Sorted copy (stable; numbers / timestamps numeric, text A–Z; empty values last). */
export const sortBillingRows = <T, K extends string>(
  rows: readonly T[],
  sort: BillingSort<K>,
  getters: Record<K, (row: T) => string | number | null | undefined>,
): T[] => (sort ? sortRows(rows, sort.key, sort.dir, getters) : [...rows]);

/** The heading button — put it inside the <th>, which carries aria-sort. */
export function BillingSortHeader<K extends string>({ label, column, sort, onSort }: {
  label: string;
  column: K;
  sort: BillingSort<K>;
  onSort: (key: K) => void;
}) {
  const active = sort?.key === column;
  return (
    <button type="button" onClick={() => onSort(column)} className="inline-flex items-center gap-1 hover:text-brand-blue">
      {label}
      {!active
        ? <ArrowUpDown className="h-3.5 w-3.5 opacity-40" aria-hidden="true" />
        : sort?.dir === 'asc'
          ? <ArrowUp className="h-3.5 w-3.5 text-brand-blue" aria-hidden="true" />
          : <ArrowDown className="h-3.5 w-3.5 text-brand-blue" aria-hidden="true" />}
    </button>
  );
}

/** Why the Export button is greyed out for roles without usage:export. */
export const EXPORT_NO_PERMISSION_REASON = "Your role can't export billing records";

/**
 * The Export button of the billing lists. Without permission it stays visible
 * but greyed out, with the reason as its tooltip (never hidden).
 * `compact`: the label hides below sm (icon-only, still named "Export").
 */
export function BillingExportButton({ canExport, disabled = false, onClick, hint, compact = false }: {
  canExport: boolean;
  disabled?: boolean;
  onClick: () => void;
  /** Tooltip when the export is allowed, e.g. "Download the filtered refunds (Excel or CSV)". */
  hint: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !canExport}
      title={canExport ? hint : EXPORT_NO_PERMISSION_REASON}
      aria-label={compact ? 'Export' : undefined}
      className="tf-btn tf-btn-secondary border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm text-gray-700 dark:text-slate-300 transition-colors hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue disabled:opacity-60 whitespace-normal"
    >
      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
      <span className={compact ? 'hidden sm:inline' : undefined}>Export</span>
    </button>
  );
}
