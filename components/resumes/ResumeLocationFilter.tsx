'use client';

import { useState } from 'react';
import SearchableSelect from '@/components/ui/searchable-select';
import { resumeService, type ResumeSearchParams } from '@/lib/services/resumeService';
import { fetchAllRows } from '@/lib/utils/fetchAllRows';

/**
 * The Resume Database "All Locations" dropdown (My Resumes and Shared Database).
 *
 * No endpoint returns the list of candidate locations, so it is read from the rows
 * of `scope` (the tab / folder on screen), and only once the dropdown is used.
 */
export default function ResumeLocationFilter({
  value,
  onChange,
  scope,
}: {
  value: string;
  onChange: (value: string) => void;
  scope: ResumeSearchParams;
}) {
  const scopeKey = JSON.stringify(scope);
  const [loaded, setLoaded] = useState<{ key: string; status: 'loading' | 'ready' | 'error'; locations: string[] } | null>(null);
  const current = loaded?.key === scopeKey ? loaded : null;

  const load = async () => {
    if (current && current.status !== 'error') return;
    setLoaded({ key: scopeKey, status: 'loading', locations: [] });
    const finish = (status: 'ready' | 'error', locations: string[]) =>
      setLoaded((prev) => (prev?.key === scopeKey ? { key: scopeKey, status, locations } : prev));
    try {
      const all = await fetchAllRows((page_size, page) => resumeService.list({ ...scope, page, page_size }));
      const names = (all.items || []).map((r) => r.location?.trim()).filter((l): l is string => !!l);
      finish('ready', Array.from(new Set(names)).sort((a, b) => a.localeCompare(b)));
    } catch {
      finish('error', []);
    }
  };

  // The picked location stays listed while the options are not loaded.
  const locations = current?.locations ?? [];
  const options = value && !locations.includes(value) ? [value, ...locations] : locations;

  return (
    <div className="w-full sm:w-48" onPointerDown={load} onFocus={load}>
      <SearchableSelect
        value={value}
        onChange={onChange}
        options={options.map((l) => ({ value: l, label: l }))}
        allLabel="All Locations"
        placeholder="All Locations"
        searchPlaceholder={
          current?.status === 'loading' ? 'Loading locations...'
            : current?.status === 'error' ? "Couldn't load, reopen to retry"
              : 'Search location...'
        }
        ariaLabel="Filter by location"
      />
    </div>
  );
}
