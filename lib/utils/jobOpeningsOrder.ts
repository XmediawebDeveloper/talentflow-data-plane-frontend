/**
 * THE JOBS LIST ORDER — every job the Jobs list (`components/JobsListing.tsx`)
 * matches, all pages, in the order it draws them.
 *
 * Moved here from JobsListing so the list and the job details page's Prev /
 * Next pager read ONE ordering. The pager used to walk every published JD in
 * the API's default order, so the second job in the list said "3 / 310" and
 * Next skipped around it.
 */
import { jdService, type JobOpeningsFilters } from '@/lib/services/jdService';
import { mapJDToJob, sortJobs, type JobSortBy } from '@/lib/utils/jobOpeningDisplay';
import { cachedList, listCacheKey, LIST_CACHE_TTL_MS } from '@/lib/utils/listCache';
import { fetchRemainingPages } from '@/lib/utils/fetchPagesParallel';
import { seedJobCandidateCounts } from '@/lib/hooks/useJobCandidateCounts';
import type { Job } from '@/lib/types/types';

export type JobRow = Job & { versionCount?: number; tabVersionCount?: number };

/** The list's query without paging: filters, status tab and sort. */
export type JobListBase = JobOpeningsFilters & {
  status_tab: string;
  sort_by: JobSortBy;
  sort_order: 'asc' | 'desc';
};

/** The user's own calendar day (YYYY-MM-DD) of an ISO timestamp. */
export const localDay = (iso?: string): string => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** n within [min, max]; an empty end is open. */
const inCountRange = (n: number, min?: string, max?: string) =>
  (!min || n >= Number(min)) && (!max || n <= Number(max));

/* Last Updated / Assessed / Interviewed ranges and the Last Updated sort are
   applied here, not by GET /jd: every job matching the other filters is read
   (pages of 100, cached until the next write), then kept when inside the
   ranges — dates by the user's own calendar day, either end optional —
   sorted and paged locally. */
export const filtersLocally = (q: JobListBase) =>
  q.sort_by === 'updated' ||
  // GET /jd sorts the stored status code; the list sorts by the badge it shows.
  q.sort_by === 'status' ||
  !!(q.updated_from || q.updated_to || q.assessed_min || q.assessed_max || q.interviewed_min || q.interviewed_max);

export const fetchLocallyFiltered = async (q: JobListBase): Promise<JobRow[]> => {
  const server = {
    ...q,
    updated_from: undefined, updated_to: undefined,
    assessed_min: undefined, assessed_max: undefined,
    interviewed_min: undefined, interviewed_max: undefined,
    sort_by: 'date', sort_order: 'desc' as const,
  };
  const all = await cachedList(listCacheKey(`job-openings:local:${JSON.stringify(server)}`), async () => {
    const PAGE = 100;
    const first = await jdService.listJobs({ ...server, page: 1, page_size: PAGE });
    const pages = Math.max(1, Math.ceil((first.total ?? 0) / PAGE));
    const rest = await fetchRemainingPages(pages, (page) => jdService.listJobs({ ...server, page, page_size: PAGE }));
    const responses = [first, ...rest];
    const counts: Record<string, { assessed: number; interviewed: number }> = Object.assign({}, ...responses.map((res) => res.candidate_counts ?? {}));
    const rows: JobRow[] = responses.flatMap((res) => (res.items ?? []).map((jd) => ({
      ...mapJDToJob(jd),
      versionCount: res.versions_meta?.[jd.id]?.version_count,
      tabVersionCount: res.versions_meta?.[jd.id]?.tab_version_count,
    })));
    const missing = rows.map((row) => row.id).filter((id) => !counts[id]);
    if (missing.length) Object.assign(counts, await jdService.getCandidateCounts(missing));
    seedJobCandidateCounts(counts);
    return rows.map((row) => ({ ...row, assessed: counts[row.id]?.assessed ?? 0, interviewed: counts[row.id]?.interviewed ?? 0 }));
  }, { ttlMs: LIST_CACHE_TTL_MS });
  const kept = all.filter((row) => {
    const day = localDay(row.updated_at || row.created_at);
    return (!q.updated_from || day >= q.updated_from)
      && (!q.updated_to || day <= q.updated_to)
      && inCountRange(row.assessed ?? 0, q.assessed_min, q.assessed_max)
      && inCountRange(row.interviewed ?? 0, q.interviewed_min, q.interviewed_max);
  });
  return sortJobs(kept, q.sort_by, q.sort_order) as JobRow[];
};

/** Every job the list matches, all pages, in list order (pages of 100). */
export const fetchJobsInListOrder = async (base: JobListBase): Promise<Job[]> => {
  if (filtersLocally(base)) return fetchLocallyFiltered(base);
  const PAGE = 100;
  const first = await jdService.listJobs({ ...base, page: 1, page_size: PAGE });
  const pages = Math.max(1, Math.ceil((first.total ?? 0) / PAGE));
  const rest = await fetchRemainingPages(pages, (page) => jdService.listJobs({ ...base, page, page_size: PAGE }));
  return [first, ...rest].flatMap((res) => (res.items ?? []).map(mapJDToJob));
};

/* The list's current query, kept for the details page's pager — so Prev /
   Next walk the jobs the user was just looking at (same tab, filters, sort). */
const NAV_QUERY_KEY = 'jobNav:listQuery';

/** The Published tab in the list's default sort — the pager's query when the
 *  user did not come from the list. */
export const PUBLISHED_JOBS_QUERY: JobListBase = { status_tab: 'published', sort_by: 'date', sort_order: 'desc' };

export const saveJobListQuery = (base: JobListBase) => {
  try { sessionStorage.setItem(NAV_QUERY_KEY, JSON.stringify(base)); } catch { /* storage off */ }
};

/** The saved list query, or PUBLISHED_JOBS_QUERY. */
export const readJobListQuery = (): JobListBase => {
  try {
    const raw = sessionStorage.getItem(NAV_QUERY_KEY);
    if (raw) return JSON.parse(raw) as JobListBase;
  } catch { /* storage off or bad JSON */ }
  return PUBLISHED_JOBS_QUERY;
};
