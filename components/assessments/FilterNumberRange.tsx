'use client';

import { FILTER_FIELD_CLASS, FilterField, RangeOrderHint } from '@/components/ai-interview/ColumnFilterFields';

/**
 * A min–max number pair for a column filter (scores, counts). Values are
 * strings, '' meaning "open"; either end may be left empty.
 */
export function FilterNumberRange({
  idPrefix,
  label,
  min,
  max,
  onMinChange,
  onMaxChange,
  lowest = 0,
  highest,
}: {
  idPrefix: string;
  label: string;
  min: string;
  max: string;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
  lowest?: number;
  highest?: number;
}) {
  return (
    <FilterField id={`${idPrefix}-min`} label={label}>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-min`}
          type="number"
          inputMode="decimal"
          aria-label={`${label} minimum`}
          placeholder="Min"
          min={lowest}
          max={highest}
          value={min}
          title={min || undefined}
          onChange={(e) => onMinChange(e.target.value)}
          className={`${FILTER_FIELD_CLASS} min-w-0`}
        />
        <span className="tf-hint flex-shrink-0">to</span>
        <input
          type="number"
          inputMode="decimal"
          aria-label={`${label} maximum`}
          placeholder="Max"
          min={lowest}
          max={highest}
          value={max}
          title={max || undefined}
          onChange={(e) => onMaxChange(e.target.value)}
          className={`${FILTER_FIELD_CLASS} min-w-0`}
        />
      </div>
      <RangeOrderHint min={min} max={max} />
    </FilterField>
  );
}

/** '' / non-numeric -> undefined, so an empty box sends nothing. */
export const rangeNumber = (value: string): number | undefined => {
  if (value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

/** "10 – 50", "≥ 10" or "≤ 50" — the chip text for a range. */
export const rangeLabel = (min: string, max: string): string =>
  min !== '' && max !== '' ? `${min} – ${max}` : min !== '' ? `≥ ${min}` : `≤ ${max}`;
