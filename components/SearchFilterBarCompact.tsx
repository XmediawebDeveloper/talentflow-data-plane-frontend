'use client'

import { GraduationCap, Briefcase, ChevronRight, Users, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { DateField } from '@/components/ui/date-field';
import FilterSelect from '@/components/ui/filter-select';
import ListToolbar from '@/components/ui/list-toolbar';
import ListToolbarCard from '@/components/ui/list-toolbar-card';
import FilterChips, { FilterChipsPanelLine, type FilterChip } from '@/components/ui/filter-chips';
import { Button } from '@/components/ui/button';
import { PhoneSortMenu } from '@/components/ui/select-all-menu';
import ResumeLocationFilter from '@/components/resumes/ResumeLocationFilter';
import type { ResumeSearchParams } from '@/lib/services/resumeService';

// More Filters panel fields — the Job Openings panel's labels and 36px controls.
const PANEL_LABEL = 'mb-1.5 block tf-label';
const PANEL_INPUT = 'w-full h-9 px-3 text-sm text-black dark:text-slate-100 placeholder:text-gray-500 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg transition-colors hover:border-brand-blue/40 focus:outline-none focus:ring-2 focus:ring-brand-blue/30 focus:border-brand-blue';
const PANEL_SELECT = 'w-full sm:w-full data-[size=default]:h-9 sm:data-[size=default]:h-9 py-0 sm:py-0 pl-3 sm:pl-3 pr-2.5 sm:pr-2.5 rounded-lg sm:rounded-lg text-sm';

/** The filters the More Filters popup owns — its Clear all empties only these. */
const POPUP_FILTER_KEYS = ['experienceRange', 'education', 'currentCompany', 'noticePeriod', 'uploadedBy', 'uploadDateRange'] as const;

/* Half-open ranges — the server keeps min <= years < max — so a boundary
   value (exactly 2, 5 or 10 years) falls in one range only; labels say so. */
const EXPERIENCE_OPTIONS: { value: string; label: string; min: number; max?: number }[] = [
  { value: '0-2', label: 'Under 2 years', min: 0, max: 2 },
  { value: '2-5', label: '2 to under 5 years', min: 2, max: 5 },
  { value: '5-10', label: '5 to under 10 years', min: 5, max: 10 },
  { value: '10+', label: '10+ years', min: 10 },
];

// Labels the filter panel shows for each stored value — shared by the panel
// and the active-filter tags so a tag reads exactly like the option picked.
const EDUCATION_CODE_LABELS: Record<string, string> = {
  bachelors: "Bachelor's Degree",
  masters: "Master's Degree",
  doctorate: 'Doctorate (PhD)',
  associate: 'Associate Degree',
  high_school: 'High School',
  diploma: 'Diploma',
  certification: 'Professional Certification',
};
const FILTER_KEY_LABELS: Record<string, string> = {
  experienceRange: 'Experience',
  education: 'Education',
  location: 'Location',
  currentCompany: 'Company',
  noticePeriod: 'Notice Period',
  uploadedBy: 'Uploaded By',
  uploadDateRange: 'Upload Date',
  scored: 'Scoring',
};
const SCORED_LABELS: Record<string, string> = { scored: 'Scored', not_scored: 'Not scored' };
const formatChipDate = (v: string) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * One tag per filter the Filter button's badge counts (same rule as
 * `activeFilterCount` below), so the badge and the tags always agree. Exported
 * so a page that adds tags of its own can pass the full list as `filterChips`.
 */
export function getResumeFilterChips(filters: any, onFiltersChange: (filters: any) => void): FilterChip[] {
  const chips: FilterChip[] = [];
  Object.entries(filters || {}).forEach(([key, value]: [string, any]) => {
    if (key === 'skills') return;
    const onRemove = () => onFiltersChange({ ...filters, [key]: null });
    const label = FILTER_KEY_LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
    if (key === 'experienceRange') {
      if (!value || (value.min === undefined && value.max === undefined)) return;
      const preset = EXPERIENCE_OPTIONS.find(o => o.min === value.min && o.max === value.max);
      const range = value.max === undefined ? `${value.min}+ years` : `${value.min ?? 0} to under ${value.max} years`;
      chips.push({ key, label, value: preset?.label ?? range, onRemove });
      return;
    }
    if (key === 'uploadDateRange') {
      if (!value || !(value.start || value.end)) return;
      const start = value.start ? formatChipDate(value.start) : '';
      const end = value.end ? formatChipDate(value.end) : '';
      chips.push({ key, label, value: start && end ? `${start} – ${end}` : start ? `From ${start}` : `Until ${end}`, onRemove });
      return;
    }
    if (value === null || value === undefined || value === '') return;
    let display: string;
    if (key === 'education') display = EDUCATION_CODE_LABELS[value] ?? String(value);
    else if (key === 'scored') display = SCORED_LABELS[value] ?? String(value);
    else if (typeof value === 'object') display = Array.isArray(value) ? value.join(', ') : JSON.stringify(value);
    else display = String(value);
    chips.push({ key, label, value: display, onRemove });
  });
  return chips;
}

interface SearchFilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filters: any;
  onFiltersChange: (filters: any) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  inline?: boolean;
  showClearAllFilters?: boolean;
  /** The active filter tags (hover popup on the Filter button at lg+, last line
   *  of the filter panel below lg). Defaults to `getResumeFilterChips`; a page
   *  with extra filters of its own passes the full list. */
  filterChips?: FilterChip[];
  /** The list on screen (tab / folder) — the Location dropdown offers its candidates' locations. */
  locationScope: ResumeSearchParams;
  /** Rendered right after the search box (e.g. the Resume Database's Versions dropdown). */
  afterSearch?: React.ReactNode;
  /** Rendered right before the search box (e.g. the Resume Database's Select All menu). */
  beforeSearch?: React.ReactNode;
  /** Replaces the built-in search input, in the same slot (e.g. My Resumes' folder +
   *  resume search). */
  searchSlot?: React.ReactNode;
  /** Rendered after Sort, inside the controls cluster (e.g. My Resumes' List / Grid). */
  trailing?: React.ReactNode;
}

export default function SearchFilterBarCompact({
  searchQuery,
  onSearchChange,
  filters,
  onFiltersChange,
  sortBy,
  onSortChange,
  locationScope,
  afterSearch,
  beforeSearch,
  searchSlot,
  trailing,
  inline = false,
  showClearAllFilters = true,
  filterChips,
}: SearchFilterBarProps) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  /* The More Filters popup edits this copy of `filters` (taken when it opens);
     Apply hands it to the page, closing without Apply drops it. */
  const [draft, setDraft] = useState(filters);
  const popupDraftActive = POPUP_FILTER_KEYS.some((key) => {
    const value = draft?.[key];
    if (key === 'experienceRange') return value && (value.min !== undefined || value.max !== undefined);
    if (key === 'uploadDateRange') return value && (value.start || value.end);
    return value !== null && value !== undefined && value !== '';
  });

    // `filters` is typed `any`, but Object.entries widens each value to `unknown`,
    // so the property reads below (.min/.max/.start/.end) failed to compile. The
    // explicit tuple annotation restores the `any` these values already had.
  const activeFilterCount = Object.entries(filters).filter(([key, value]: [string, any]) => {
    if (key === 'skills') return false; // Skills filter removed
    if (key === 'experienceRange') return value && (value.min !== undefined || value.max !== undefined);
    if (key === 'uploadDateRange') return value && (value.start || value.end);
    return value !== null && value !== undefined && value !== '';
  }).length;

  const handleClearFilters = () => {
    onFiltersChange({});
    // Reset the search box too. job-openings' clearAllFilters() clears the search
    // as well; leaving it set here meant "Clear all" appeared to do nothing when
    // the results were actually still narrowed by the search text.
    onSearchChange('');
  };

  const educationLevels = [
    'Any',
    'High School',
    'Associate Degree',
    "Bachelor's Degree",
    "Master's Degree",
    'Doctorate (PhD)',
    'Professional Certification'
  ];

  const mapEducationToBackendCode = (displayValue: string): string | null => {
    if (!displayValue || displayValue === 'Any') return null;

    const mapping: Record<string, string> = {
      "Bachelor's Degree": "bachelors",
      "Master's Degree": "masters",
      "Doctorate (PhD)": "doctorate",
      "Associate Degree": "associate",
      "High School": "high_school",
      "Professional Certification": "certification"
    };

    return mapping[displayValue] || displayValue;
  };

  const mapBackendCodeToDisplay = (backendCode: string | null | undefined): string => {
    if (!backendCode) return 'Any';

    const reverseMapping: Record<string, string> = {
      "bachelors": "Bachelor's Degree",
      "masters": "Master's Degree",
      "doctorate": "Doctorate (PhD)",
      "associate": "Associate Degree",
      "high_school": "High School",
      "diploma": "Diploma",
      "certification": "Professional Certification"
    };

    return reverseMapping[backendCode] || backendCode;
  };

  const noticePeriods = [
    'Any',
    'Immediate',
    '15 Days',
    '30 Days',
    '45 Days',
    '60 Days',
    '90 Days'
  ];

  // Active filter tags — one per counted filter (see getResumeFilterChips).
  const activeFilterChips = filterChips ?? getResumeFilterChips(filters, onFiltersChange);
  // The More Filters badge = the tags it shows (incl. a page's own extra tags,
  // e.g. My Resumes' Folder), so the badge and the tags always agree.
  const filterBadgeCount = activeFilterChips.length;
  // Tags the page adds on top of the panel filters (e.g. My Resumes' Folder).
  const clearExtraChips = () => {
    const own = new Set(getResumeFilterChips(filters, () => {}).map((c) => c.key));
    activeFilterChips.filter((c) => !own.has(c.key)).forEach((c) => c.onRemove());
  };

  const experienceValue = draft.experienceRange
    ? EXPERIENCE_OPTIONS.find(o => o.min === draft.experienceRange.min && o.max === draft.experienceRange.max)?.value ?? ''
    : '';

  /* More Filters — a popup beside the button (a bottom sheet on phones):
     labelled fields, 1 / 2 columns, editing `draft` until Apply. */
  const filterPopover = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
        <div>
          <span className={PANEL_LABEL}>Experience</span>
          <FilterSelect
            value={experienceValue}
            onChange={(v) => {
              const opt = EXPERIENCE_OPTIONS.find(o => o.value === v);
              setDraft((d) => ({ ...d, experienceRange: opt ? { min: opt.min, max: opt.max } : null }));
            }}
            ariaLabel="Experience"
            options={[{ value: '', label: 'Any Experience' }, ...EXPERIENCE_OPTIONS.map(o => ({ value: o.value, label: o.label }))]}
            className={PANEL_SELECT}
          />
        </div>
        <div>
          <span className={PANEL_LABEL}>Education</span>
          <FilterSelect
            value={mapBackendCodeToDisplay(draft.education)}
            onChange={(v) => {
              const backendCode = mapEducationToBackendCode(v);
              setDraft((d) => ({ ...d, education: backendCode }));
            }}
            ariaLabel="Education"
            options={educationLevels.map(level => ({ value: level, label: level }))}
            className={PANEL_SELECT}
          />
        </div>
        <div>
          <label className={PANEL_LABEL} htmlFor="sfb-company">Current Company</label>
          <input
            id="sfb-company"
            type="text"
            placeholder="e.g., Google"
            value={draft.currentCompany || ''}
            onChange={(e) => setDraft((d) => ({ ...d, currentCompany: e.target.value || null }))}
            className={PANEL_INPUT}
          />
        </div>
        <div>
          <span className={PANEL_LABEL}>Notice Period</span>
          <FilterSelect
            value={draft.noticePeriod || 'Any'}
            onChange={(v) => setDraft((d) => ({ ...d, noticePeriod: v === 'Any' ? null : v }))}
            ariaLabel="Notice Period"
            options={noticePeriods.map(period => ({ value: period, label: period }))}
            className={PANEL_SELECT}
          />
        </div>
        <div>
          <label className={PANEL_LABEL} htmlFor="sfb-uploaded-by">Uploaded By</label>
          <input
            id="sfb-uploaded-by"
            type="text"
            placeholder="Enter name..."
            value={draft.uploadedBy || ''}
            onChange={(e) => setDraft((d) => ({ ...d, uploadedBy: e.target.value || null }))}
            className={PANEL_INPUT}
          />
        </div>
        {/* Two date fields: the full row of the 2-column popup, where half a row clipped the dates. */}
        <div className="sm:col-span-2">
          <span className={PANEL_LABEL}>Uploaded Between</span>
          <div className="grid grid-cols-2 gap-1.5">
            <DateField
              aria-label="Upload date from"
              value={draft.uploadDateRange?.start || ''}
              max={draft.uploadDateRange?.end || undefined}
              onChange={(v) => setDraft((d) => ({
                ...d,
                uploadDateRange: { ...d.uploadDateRange, start: v || null }
              }))}
              className="px-2 text-[13px]"
            />
            <DateField
              aria-label="Upload date to"
              value={draft.uploadDateRange?.end || ''}
              min={draft.uploadDateRange?.start || undefined}
              onChange={(v) => setDraft((d) => ({
                ...d,
                uploadDateRange: { ...d.uploadDateRange, end: v || null }
              }))}
              className="px-2 text-[13px]"
            />
          </div>
        </div>
      </div>
      {/* Active filter tags as the popup's last line — phones / tablets only. */}
      <FilterChipsPanelLine chips={activeFilterChips} />
    </>
  );

  return (
    <div className={inline ? undefined : 'py-3'}>
      {/* The Job Openings toolbar card: row 1 = search · inline filters (Versions) · More
          Filters (a popup) · Reset · Sort by; row 2 (under a
          divider) = Select All / Actions, and My Resumes' List / Grid on the right. */}
      <ListToolbarCard
        row2={(beforeSearch || trailing) ? (
          <>
            {beforeSearch}
            {/* Phones: Sort sits on Select All's line (the Job Openings list's Sort
                menu); the inline Sort by in row 1 hides there. */}
            <PhoneSortMenu
              value={sortBy === 'date' ? 'latest' : sortBy}
              options={SORT_OPTIONS}
              onChange={onSortChange}
            />
            {trailing && <div className="ml-auto flex items-center gap-2">{trailing}</div>}
          </>
        ) : undefined}
      >
        <ListToolbar
          className="mb-0"
          searchValue={searchQuery}
          onSearchChange={onSearchChange}
          // The page's useListSearch debounces into the applied query.
          searchDebounceMs={0}
          searchPlaceholder="Search by name, email, phone, skills, title, or company..."
          searchSlot={searchSlot}
          // Phones: the search on its own line, the controls under it.
          searchClassName="max-sm:basis-full"
          leadingActions={
            <div className="tf-jobs-filter-pills contents">
              <ResumeLocationFilter
                value={filters.location || ''}
                onChange={(v) => onFiltersChange({ ...filters, location: v || null })}
                scope={locationScope}
              />
              {afterSearch}
            </div>
          }
          onFiltersOpenChange={(open) => {
            if (open) setDraft(filters);
            setShowAdvancedFilters(open);
          }}
          filterChips={activeFilterChips}
          filtersOpen={showAdvancedFilters}
          activeFilterCount={filterBadgeCount}
          filtersApplied={filterBadgeCount > 0 || activeFilterCount > 0}
          onClearFilters={() => {
            // The search, every panel filter and any extra tag the page adds (e.g. My
            // Resumes' Folder).
            handleClearFilters();
            clearExtraChips();
          }}
          filtersPopover={filterPopover}
          filtersPopoverFooter={
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 dark:border-slate-700/60 max-sm:flex-col-reverse max-sm:items-stretch">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!popupDraftActive}
                onClick={() => setDraft((d) => ({ ...d, ...Object.fromEntries(POPUP_FILTER_KEYS.map((key) => [key, null])) }))}
              >
                Clear all
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  // Location is set beside the search, not in this popup.
                  onFiltersChange({ ...draft, location: filters.location });
                  setShowAdvancedFilters(false);
                }}
              >
                Apply
              </Button>
            </div>
          }
        >
          <ResumeSortPill
            value={sortBy === 'date' ? 'latest' : sortBy}
            onChange={onSortChange}
            /* Phones sort from the menu on Select All's line (row 2), when there is one. */
            className={(beforeSearch || trailing) ? 'max-sm:hidden' : ''}
          />
        </ListToolbar>
      </ListToolbarCard>
      {/* Resume Database keeps the active filter tags in view under the toolbar
          (the Job Openings pattern only shows them on hovering Filter), so
          "why so few rows?" is answered without opening anything. Clear all
          here removes the tags only; the search text stays. */}
      <FilterChips
        chips={activeFilterChips}
        onClearAll={() => {
          onFiltersChange({});
          clearExtraChips();
        }}
        className="mt-2"
      />
    </div>
  );
}

const SORT_OPTIONS = [
  { value: 'latest', label: 'Latest upload' },
  { value: 'lastUpdated', label: 'Recently updated' },
  { value: 'name-asc', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
  { value: 'experience-high', label: 'Most experience' },
  { value: 'experience-low', label: 'Least experience' },
];

/** The Job Openings "Sort by [field ▾]" pill (SortByControl's look). Each option already
 *  carries its direction, so there is no separate order toggle. */
function ResumeSortPill({ value, onChange, className = '' }: { value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div data-toolbar-sort="" className={`tf-jobs-sort flex items-center gap-2 ${className}`}>
      <span className="tf-body whitespace-nowrap">Sort by</span>
      <div className="inline-flex items-center rounded-lg bg-brand-blue/5 p-1 dark:bg-brand-blue/10">
        <div className="relative w-[8.5rem] min-w-0 2xs:w-[9.5rem]">
          <FilterSelect
            value={value}
            onChange={onChange}
            ariaLabel="Sort by"
            options={SORT_OPTIONS}
            className="w-full sm:w-full py-0 sm:py-0 pl-2.5 sm:pl-2.5 pr-2 sm:pr-2 data-[size=default]:h-7 sm:data-[size=default]:h-7 rounded-md sm:rounded-md border-0 bg-transparent dark:bg-transparent shadow-none tf-body focus-visible:!outline-none focus-visible:ring-0"
          />
        </div>
      </div>
    </div>
  );
}
