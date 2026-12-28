'use client';

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Database, Search } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ResumeTableSkeleton } from '@/components/ResumeTable';
import { ResumeQuickStatsSkeleton } from '@/components/resumes/ResumeQuickStats';
import { useAuth } from '@/lib/hooks/useAuth';
import type { ResumeTab } from '@/lib/constants/resumePools';

const noSubscribe = () => () => {};

/** How far a tab has got, which picks its tip. `new`: no resume and no folder of
 *  the user's own (My Resumes only); `no-resumes`: no resume yet. */
export type ResumeStage = 'new' | 'no-resumes' | 'has-resumes';
const STAGES: readonly string[] = ['new', 'no-resumes', 'has-resumes'] satisfies ResumeStage[];

/**
 * The stage this tab was at the last time it loaded (per user, per browser), so
 * the next visit's skeleton already has the right shape and tip. Null on the
 * first visit, when nothing is known yet. Only a hint for the skeleton: the
 * loaded page always follows the real counts. `current` is the loaded answer,
 * or null while it isn't known.
 */
export function useLastStage(tab: ResumeTab, current: ResumeStage | null): ResumeStage | null {
  const { user } = useAuth();
  const key = `tf:resumes-stage:${tab}:${user?.id ?? ''}`;
  const last = useSyncExternalStore(
    noSubscribe,
    () => {
      try { return localStorage.getItem(key); } catch { return null; }
    },
    () => null,
  );
  useEffect(() => {
    if (current === null) return;
    try {
      localStorage.setItem(key, current);
    } catch { /* storage blocked: every visit loads like the first one */ }
  }, [key, current]);
  return last !== null && STAGES.includes(last) ? (last as ResumeStage) : null;
}

/**
 * First load of either Resume Database tab. The title and subtitle are fixed
 * text, so they render for real; every placeholder below takes the size of what
 * replaces it, so the tabs, tip, bar and list don't move when the data lands.
 */
export default function ResumeDatabaseSkeleton({ tab, lastStage, withHeader }: {
  tab: ResumeTab;
  /** From useLastStage. Unless the tab is known to have resumes, no chips, search
      bar or rows are drawn, so an empty account never sees them appear and go. */
  lastStage: ResumeStage | null;
  withHeader: (titleRow: ReactNode, stage: ResumeStage | null) => ReactNode;
}) {
  const mine = tab === 'my-resumes';
  const empty = lastStage !== 'has-resumes';
  const Icon = mine ? Database : Search;
  const emptyBody = (
    <div className="flex flex-col items-center justify-center px-4 py-14 sm:py-20" aria-hidden="true">
      <Skeleton className="h-24 w-32 rounded-xl" />
      <Skeleton className="mt-6 h-5 w-36" />
      <Skeleton className="mt-3 h-4 w-72 max-w-full" />
    </div>
  );

  return (
    <main className="tf-page" aria-busy="true">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          {withHeader(
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
              <div className="w-full sm:w-auto min-w-0 flex items-start gap-3 max-sm:justify-center max-sm:text-center">
                <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15 flex-shrink-0">
                  <Icon className="h-4 w-4 text-brand-blue" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1 max-sm:justify-center">
                    <h1 className="tf-page-title">{mine ? 'My Resume Database' : 'Shared Resume Database'}</h1>
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <p className="tf-body-secondary">
                    {mine ? 'Resumes uploaded by you' : 'Search and filter resumes shared across your organization'}
                  </p>
                  {!empty && <ResumeQuickStatsSkeleton count={mine ? 4 : 3} className="mt-3" />}
                </div>
              </div>
              {mine && (
                <div className="flex gap-2 w-full sm:w-auto sm:shrink-0" aria-hidden="true">
                  <Skeleton className="h-9.5 w-37.5 rounded-md max-sm:flex-1" />
                  <Skeleton className="max-lg:hidden h-9.5 w-39 rounded-md" />
                </div>
              )}
            </div>,
            lastStage,
          )}

          {!empty && (
            <div className="py-3" aria-hidden="true">
              <div className="tf-card h-[13.75rem] p-3 sm:h-[11.1875rem] sm:p-4 xl:h-[8.1875rem]">
                <div className="flex flex-wrap items-center gap-3">
                  <Skeleton className="h-9 w-full rounded-lg lg:w-auto lg:flex-1" />
                  <Skeleton className="h-9 flex-1 rounded-lg lg:w-48 lg:flex-none" />
                  <Skeleton className="h-9 flex-1 rounded-lg lg:w-44 lg:flex-none" />
                  <Skeleton className="hidden h-9 w-32 rounded-lg lg:block" />
                  <Skeleton className="hidden h-9 w-40 rounded-lg lg:block" />
                </div>
                <div className="mt-3 border-t border-gray-200 pt-3 dark:border-slate-700">
                  <Skeleton className="h-9 w-34 rounded-lg" />
                </div>
              </div>
            </div>
          )}

          {mine ? (
            /* Folder column beside the list from md, a band above it on phones — as the loaded list view. */
            <div className="flex flex-col md:flex-row md:max-lg:items-start">
              <div className="border-b md:border-b-0 md:border-r border-gray-200 dark:border-slate-700 md:w-60 md:shrink-0 md:min-h-[360px] py-3 md:pr-4 space-y-3">
                <Skeleton className="h-5 w-32" />
                {Array.from({ length: empty ? 3 : 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full rounded-lg" />
                ))}
              </div>
              <div className="flex-1 min-w-0">{empty ? emptyBody : <ResumeTableSkeleton rows={8} />}</div>
            </div>
          ) : empty ? (
            <div className="rounded-xl border border-gray-200 dark:border-slate-700">{emptyBody}</div>
          ) : (
            <ResumeTableSkeleton rows={8} />
          )}
        </div>
      </div>
    </main>
  );
}
