'use client';

import type { ReactNode } from 'react';
import type { SearchableSelectOption } from '@/components/ui/searchable-select';
import { DateField } from '@/components/ui/date-field';
// Aliased: this module exports its own FilterSelect field wrapper.
import Dropdown from '@/components/ui/filter-select';
import { isAllowedVersion } from '@/lib/utils/versionLimit';

/**
 * The fields the Invitation Status and Candidate Results filter panels are
 * built from — one per filterable table column — so the two tabs' panels
 * look and behave the same. Values are always strings, '' meaning "any".
 */

export const FILTER_FIELD_CLASS =
  'w-full px-3 py-2 text-sm border border-gray-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-black dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-blue/40 focus:border-brand-blue/40';

const LABEL_CLASS = 'block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1.5';

export function FilterField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>{label}</label>
      {children}
    </div>
  );
}

export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  anyLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  anyLabel: string;
}) {
  return (
    <FilterField id={id} label={label}>
      <Dropdown
        id={id}
        value={value}
        onChange={(v) => onChange(v)}
        className="w-full sm:w-full px-3 sm:px-3 py-2 sm:py-2 rounded-lg sm:rounded-lg text-black dark:text-slate-100"
        options={[
          { value: '', label: anyLabel },
          ...options.map((option) => ({ value: option.value, label: option.label })),
        ]}
      />
    </FilterField>
  );
}

/** A from–to date pair; either end may be left open. `latest` (YYYY-MM-DD)
 *  is the last day either end can pick, e.g. today for past-only dates. */
export function FilterDateRange({
  idPrefix,
  label,
  from,
  to,
  onFromChange,
  onToChange,
  latest,
}: {
  idPrefix: string;
  label: string;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  latest?: string;
}) {
  return (
    <FilterField id={`${idPrefix}-from`} label={label}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <DateField
          id={`${idPrefix}-from`}
          aria-label={`${label} from`}
          value={from}
          max={to || latest || undefined}
          onChange={onFromChange}
          className="sm:flex-1 sm:min-w-0"
        />
        <span className="tf-hint text-center sm:text-left sm:flex-shrink-0">to</span>
        <DateField
          aria-label={`${label} to`}
          value={to}
          min={from || undefined}
          max={latest}
          onChange={onToChange}
          className="sm:flex-1 sm:min-w-0"
        />
      </div>
    </FilterField>
  );
}

/** Shown under a min–max pair typed back to front, which would match nothing. */
export function RangeOrderHint({ min, max }: { min: string; max: string }) {
  const lo = parseFloat(min);
  const hi = parseFloat(max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo <= hi) return null;
  return (
    <p className="mt-1 text-2xs text-destructive" role="status">
      Min is higher than Max, so nothing will match.
    </p>
  );
}

/** A min–max number pair; either end may be left open. Values are digit strings. */
export function FilterNumberRange({
  idPrefix,
  label,
  min,
  max,
  onMinChange,
  onMaxChange,
  minPlaceholder = 'Min',
  maxPlaceholder = 'Max',
}: {
  idPrefix: string;
  label: string;
  min: string;
  max: string;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
  minPlaceholder?: string;
  maxPlaceholder?: string;
}) {
  const clean = (v: string) => v.replace(/[^0-9]/g, '');
  return (
    <FilterField id={`${idPrefix}-min`} label={label}>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-min`}
          type="text"
          inputMode="numeric"
          aria-label={`${label} minimum`}
          placeholder={minPlaceholder}
          value={min}
          title={min || undefined}
          onChange={(e) => onMinChange(clean(e.target.value))}
          className={`${FILTER_FIELD_CLASS} min-w-0 flex-1`}
        />
        <span className="tf-hint flex-shrink-0">to</span>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${label} maximum`}
          placeholder={maxPlaceholder}
          value={max}
          title={max || undefined}
          onChange={(e) => onMaxChange(clean(e.target.value))}
          className={`${FILTER_FIELD_CLASS} min-w-0 flex-1`}
        />
      </div>
      <RangeOrderHint min={min} max={max} />
    </FilterField>
  );
}

/** A min–max pair for values that can be fractional (units, scores). Values
 *  are plain decimal strings ("0.5"); either end may be left open. */
export function FilterDecimalRange({
  idPrefix,
  label,
  min,
  max,
  onMinChange,
  onMaxChange,
  minPlaceholder = 'Min',
  maxPlaceholder = 'Max',
}: {
  idPrefix: string;
  label: string;
  min: string;
  max: string;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
  minPlaceholder?: string;
  maxPlaceholder?: string;
}) {
  // Digits and at most one dot.
  const clean = (v: string) => {
    const digits = v.replace(/[^0-9.]/g, '');
    // A lone "." reads as "0." so the box never holds a value that sends nothing.
    if (digits === '.') return '0.';
    const dot = digits.indexOf('.');
    return dot === -1 ? digits : digits.slice(0, dot + 1) + digits.slice(dot + 1).replace(/\./g, '');
  };
  return (
    <FilterField id={`${idPrefix}-min`} label={label}>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-min`}
          type="text"
          inputMode="decimal"
          aria-label={`${label} minimum`}
          placeholder={minPlaceholder}
          value={min}
          title={min || undefined}
          onChange={(e) => onMinChange(clean(e.target.value))}
          className={`${FILTER_FIELD_CLASS} min-w-0 flex-1`}
        />
        <span className="tf-hint flex-shrink-0">to</span>
        <input
          type="text"
          inputMode="decimal"
          aria-label={`${label} maximum`}
          placeholder={maxPlaceholder}
          value={max}
          title={max || undefined}
          onChange={(e) => onMaxChange(clean(e.target.value))}
          className={`${FILTER_FIELD_CLASS} min-w-0 flex-1`}
        />
      </div>
      <RangeOrderHint min={min} max={max} />
    </FilterField>
  );
}

/** A free-text filter field (a partial match). */
export function FilterTextInput({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <FilterField id={id} label={label}>
      <input
        id={id}
        type="text"
        value={value}
        title={value || undefined}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={FILTER_FIELD_CLASS}
      />
    </FilterField>
  );
}

/** Job options — one per job id, labelled with its title, searchable by both. */
export function jobFilterOptions<T>(
  rows: T[],
  jobId: (row: T) => string | null | undefined,
  jobTitle: (row: T) => string | null | undefined,
): SearchableSelectOption[] {
  const byId = new Map<string, string>();
  rows.forEach((row) => {
    const id = jobId(row);
    if (id && !byId.has(id)) byId.set(id, jobTitle(row) || '');
  });
  return [...byId.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([id, title]) => ({ value: id, label: title ? `${id} · ${title}` : id }));
}

/** V1, V2, … — the version numbers that actually occur in the rows. */
export function versionFilterOptions<T>(rows: T[], version: (row: T) => number | null | undefined) {
  const seen = new Set<number>();
  rows.forEach((row) => {
    const v = version(row);
    if (typeof v === 'number') seen.add(v);
  });
  return [...seen].filter(isAllowedVersion).sort((a, b) => a - b).map((v) => ({ value: String(v), label: `V${v}` }));
}

export const INVITE_SOURCE_FILTER_OPTIONS = [
  { value: 'email', label: 'From Email' },
  { value: 'resume', label: 'From Resume' },
];

/** The Score column's Pass / Fail badge, as a filter. 60% is the pass mark
 *  both tables' Score cells use. */
export const RESULT_PASS_MARK = 60;
export const RESULT_FILTER_OPTIONS = [
  { value: 'pass', label: 'Pass' },
  { value: 'fail', label: 'Fail' },
  { value: 'unscored', label: 'Not scored' },
];
export const matchesResultFilter = (score: number | null | undefined, filter: string): boolean => {
  if (!filter) return true;
  if (filter === 'unscored') return score == null;
  if (score == null) return false;
  return filter === 'pass' ? score >= RESULT_PASS_MARK : score < RESULT_PASS_MARK;
};

/** Inclusive of the whole `to` day — picking today means today's rows. */
export const matchesDateRange = (at: string | null | undefined, from: string, to: string): boolean => {
  if (!from && !to) return true;
  if (!at) return false;
  const time = new Date(at).getTime();
  if (Number.isNaN(time)) return false;
  if (from && time < new Date(`${from}T00:00:00`).getTime()) return false;
  if (to && time > new Date(`${to}T23:59:59.999`).getTime()) return false;
  return true;
};
