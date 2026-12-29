'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cachedList, listCacheKey, onListCacheInvalidate, listWriteInFlight, LIST_CACHE_TTL_MS } from '@/lib/utils/listCache';
import { showErrorToast } from '@/lib/utils/errorToast';

/**
 * The standard landing for a list module: the stat cards and ONE page of rows,
 * fetched in parallel, both for the same filters.
 *
 *   GET /<module>/stats?<filters>                     -> card counts
 *   GET /<module>?page&page_size&sort&<filters>       -> { items, total }
 *
 * Card click / filter / sort / search / page change = a new `query`, which
 * re-runs both calls. The server builds both from one filter function, so a
 * card's count always equals the list's `total`.
 *
 *  - Results are cached per (name, query) through `listCache`: going back to a
 *    filter already seen paints immediately, then refreshes in the background.
 *    Any write through the shared api client clears that cache, and the hook
 *    re-reads the current view when it does.
 *  - A response for a query the user has since left is dropped.
 *  - The previous rows stay on screen while the next page loads (no blank flash).
 *  - The next page is prefetched once the current one lands.
 *
 * `query` must be JSON-serialisable; it is the cache key. Search text should be
 * debounced by the caller (useDebounce, ~300 ms) before it goes in here.
 */

export interface PagedResult<T> {
  items: T[];
  total: number;
}

/** Any plain object with page + page_size; no index signature required. */
export interface PagedListQuery {
  page: number;
  page_size: number;
}

export interface UsePagedListOptions<T, S, Q extends PagedListQuery> {
  /** Cache namespace, e.g. 'resumes'. */
  name: string;
  query: Q;
  fetchPage: (query: Q) => Promise<PagedResult<T>>;
  /** Stats ignore paging/sort: receives the query without page, page_size, sort_*. */
  fetchStats?: (filters: Omit<Q, 'page' | 'page_size'>) => Promise<S>;
  /** Query keys the stats do not depend on (e.g. a status tab whose counts the
   *  cards show). Left out of the stats request AND its cache key, so changing
   *  one re-reads the page only, not the stats. */
  statsIgnore?: readonly string[];
  enabled?: boolean;
  /** Prefetch page+1 after the current page lands (default true). */
  prefetchNext?: boolean;
  /** For callers that render no error state of their own: when the page
   *  fails, show an error toast with this title and a Retry (= refresh).
   *  Without it a failed load just looks like an empty list. */
  errorToast?: string;
  /** Called with the full result each time the CURRENT query's page is put on
   *  screen (a fresh read or a cache hit; never a prefetch or a stale query),
   *  in the same update as its rows — for extras a caller's fetchPage returns
   *  beside items/total that must match the rows shown. */
  onPage?: (res: PagedResult<T>) => void;
}

export interface UsePagedListResult<T, S> {
  items: T[];
  total: number;
  stats: S | null;
  /** True only while there is nothing to show yet (first load). */
  loading: boolean;
  /** True while any request for the current query is in flight. */
  refreshing: boolean;
  /** Why the last page read failed. Stays until a read succeeds, so a list
   *  showing it doesn't flash "no records" while Retry runs. */
  error: unknown;
  /** Re-read from the server, bypassing the cache. */
  refresh: () => void;
}

const SORT_KEYS = new Set(['page', 'page_size', 'sort_by', 'sort_dir', 'sort_order']);

function statsFilters<Q extends PagedListQuery>(query: Q, ignore?: readonly string[]): Omit<Q, 'page' | 'page_size'> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(query as object)) if (!SORT_KEYS.has(k) && !ignore?.includes(k)) out[k] = v;
  return out as Omit<Q, 'page' | 'page_size'>;
}

export function usePagedList<T, S = unknown, Q extends PagedListQuery = PagedListQuery>(
  opts: UsePagedListOptions<T, S, Q>,
): UsePagedListResult<T, S> {
  const { name, query, fetchPage, fetchStats, statsIgnore, enabled = true, prefetchNext = true, errorToast, onPage } = opts;
  const errorToastRef = useRef(errorToast);
  errorToastRef.current = errorToast;
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<S | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Latest fetchers without making them effect dependencies (callers pass inline lambdas).
  const fetchPageRef = useRef(fetchPage);
  const fetchStatsRef = useRef(fetchStats);
  fetchPageRef.current = fetchPage;
  fetchStatsRef.current = fetchStats;
  const onPageRef = useRef(onPage);
  useEffect(() => { onPageRef.current = onPage; });

  const seqRef = useRef(0);
  const freshRef = useRef(false);
  const statsStampRef = useRef<{ stamp: string; promise: Promise<S | null> } | null>(null);
  const queryKey = JSON.stringify(query);
  const statsKey = JSON.stringify(statsFilters(query, statsIgnore));

  useEffect(() => {
    if (!enabled) return;
    const seq = ++seqRef.current;
    const fresh = freshRef.current;
    freshRef.current = false;
    const q = JSON.parse(queryKey) as Q;
    const cacheOpts = { fresh, ttlMs: LIST_CACHE_TTL_MS };
    setRefreshing(true);

    const pageP = cachedList(listCacheKey(`${name}:page`, q as unknown as Record<string, unknown>), () => fetchPageRef.current(q), cacheOpts);
    const statsFn = fetchStatsRef.current;
    // Paging, sorting or an ignored key changed: the cards on screen still hold.
    const statsStamp = `${statsKey}|${reloadTick}`;
    let statsP: Promise<S | null>;
    if (!statsFn) statsP = Promise.resolve(null);
    else if (statsStampRef.current?.stamp === statsStamp) statsP = statsStampRef.current.promise; // same (maybe still in-flight) read
    else {
      statsP = cachedList(listCacheKey(`${name}:stats`, JSON.parse(statsKey)), () => statsFn(JSON.parse(statsKey)), cacheOpts);
      statsStampRef.current = { stamp: statsStamp, promise: statsP };
    }

    pageP.then(
      (res) => {
        if (seq !== seqRef.current) return;
        setItems(res.items || []);
        setTotal(res.total ?? (res.items || []).length);
        setLoaded(true);
        setError(null);
        onPageRef.current?.(res);
        if (prefetchNext && q.page * q.page_size < (res.total ?? 0)) {
          const next = { ...q, page: q.page + 1 } as Q;
          cachedList(listCacheKey(`${name}:page`, next as unknown as Record<string, unknown>), () => fetchPageRef.current(next), { ttlMs: LIST_CACHE_TTL_MS })
            .catch(() => { /* prefetch is best-effort */ });
        }
      },
      (err) => {
        if (seq !== seqRef.current) return;
        setError(err);
        setLoaded(true);
        if (errorToastRef.current) {
          showErrorToast(err, errorToastRef.current, {
            id: `paged-list-${name}`,
            retry: () => { freshRef.current = true; setReloadTick((t) => t + 1); },
          });
        }
      },
    );
    statsP.then(
      (s) => { if (seq === seqRef.current) setStats(s); },
      (err) => {
        if (statsStampRef.current?.promise === statsP) statsStampRef.current = null; // let the next change retry
        if (seq !== seqRef.current) return;
        console.warn(`[usePagedList:${name}] stats failed`, err);
      },
    );
    Promise.allSettled([pageP, statsP]).then(() => {
      if (seq === seqRef.current) setRefreshing(false);
    });
  }, [name, queryKey, statsKey, enabled, prefetchNext, reloadTick]);

  // A write anywhere cleared the cache: re-read what is on screen. A write
  // clears it when it starts AND when it ends, so coalesce into one re-read —
  // and none while a write is still in flight: its end clears again and
  // schedules the read that can actually see the change (a slow save used to
  // re-read the list twice, the first time before anything had changed).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onListCacheInvalidate(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (!listWriteInFlight()) setReloadTick((t) => t + 1);
      }, 250);
    });
    return () => { off(); if (timer) clearTimeout(timer); };
  }, []);
  useEffect(() => () => { seqRef.current += 1; }, []);

  const refresh = useCallback(() => {
    freshRef.current = true;
    setReloadTick((t) => t + 1);
  }, []);

  return { items, total, stats, loading: enabled && !loaded, refreshing, error, refresh };
}
