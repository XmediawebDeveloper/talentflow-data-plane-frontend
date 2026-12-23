'use client';

import { useEffect, useMemo, useState, type RefObject } from 'react';
import { CheckCircle2, ChevronDown, Info, Search } from 'lucide-react';
import ListPagination from '@/components/ListPagination';
import JobOpeningSummary from '@/components/jobs/JobOpeningSummary';
import JobEligibilityNote, { INVITE_CREATE_ELIGIBILITY_LEGEND, inviteCreateEligibility } from '@/components/jobs/JobEligibilityNote';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderIconIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { useJobCandidateCountsFor } from '@/lib/hooks/useJobCandidateCounts';
import { groupByLineage, isSelectableVersion, jobSearchMatcher, lineageKey, mapJDToJob } from '@/lib/utils/jobOpeningDisplay';
import JobVersionHistoryPanel from '@/components/jobs/JobVersionHistoryPanel';
import { useJobVersionLineage } from '@/lib/hooks/useJobVersionLineage';
import { fetchRemainingPages } from '@/lib/utils/fetchPagesParallel';
import { jdService } from '@/lib/services/jdService';
import type { Job } from '@/lib/types/types';
import MaxVersionsBadge, { maxVersionsLabel } from '@/components/jobs/MaxVersionsBadge';
import { loadVersionCounts, MAX_VERSIONS } from './inviteVersions';

/** Every Published / Republished JD version (pages of 100). */
async function fetchPublishedVersions(): Promise<Job[]> {
  const first = await jdService.list({ status: 'published', page: 1, page_size: 100 });
  const rest = await fetchRemainingPages(Math.max(1, Math.ceil((first.total ?? 0) / 100)), (page) =>
    jdService.list({ status: 'published', page, page_size: 100 }),
  );
  return [first, ...rest].flatMap((r) => r.items ?? []).map(mapJDToJob).filter(isSelectableVersion);
}

/**
 * The invite popup's "+ Create new" first step when it was opened without a
 * job: every published job, newest first (the Jobs list's Published tab), one
 * pick. Drawn as the Assessments page's Select Job list draws it — "Select a
 * Job" with its count and Search Jobs on one row, then one bordered card per
 * job with a radio and the shared JobOpeningSummary (the Jobs list's own row).
 * The popup then opens that job's versions and starts Create.
 */
export default function InviteJobChooser({
  kind,
  browse = false,
  selectedId,
  onSelect,
  scrollContainerRef,
}: {
  /** What is being created — words the Job Eligibility note. */
  kind: 'assessment' | 'interview';
  /** Opening a job's versions to send one, not creating: a job at the version
   *  cap is still offered, on its newest version. */
  browse?: boolean;
  selectedId: string | null;
  onSelect: (job: Job | null) => void;
  scrollContainerRef?: RefObject<HTMLElement | null>;
}) {
  /* Every Published / Republished JD version, so a job whose newest version
     is at the cap can still be offered on an older one that is not. */
  const [versions, setVersions] = useState<Job[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  /* Versions per job version, to grey out the ones at the cap. Unknown until
     read (or if the read fails): no badge, and Continue still says why. */
  const [versionCounts, setVersionCounts] = useState<Map<string, number> | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPublishedVersions().then(
      (rows) => { if (!cancelled) setVersions(rows); },
      () => { if (!cancelled) setFailed(true); },
    );
    loadVersionCounts(kind).then(
      (counts) => { if (!cancelled) setVersionCounts(counts); },
      () => { /* no badges; Continue still checks */ },
    );
    return () => { cancelled = true; };
  }, [kind]);
  const noun = kind === 'assessment' ? 'assessment' : 'AI interview';
  const cap = MAX_VERSIONS[kind];

  /* One card per job, newest job first, on its newest published version that
     is still under the cap: v5 at 5 versions → the card offers v4 (with a note
     saying so), v4 full too → v3, and so on. Only a job whose EVERY published
     version is at the cap is greyed out, on its newest version. */
  const { jobs, maxedIds, skippedNotes, versionsPerJob } = useMemo(() => {
    const maxed = new Set<string>();
    const notes = new Map<string, string>();
    const perJob = new Map<string, number>();
    const atCap = (version: Job) => (versionCounts?.get(version.id) ?? 0) >= cap;
    if (!versions) return { jobs: null as Job[] | null, maxedIds: maxed, skippedNotes: notes, versionsPerJob: perJob };
    const buckets = Array.from(groupByLineage(versions).values())
      .sort((a, b) => new Date(b[0].created_at || 0).getTime() - new Date(a[0].created_at || 0).getTime());
    const reps = buckets.map((bucket) => {
      perJob.set(lineageKey(bucket[0]), bucket.length);
      if (browse) return bucket[0];
      const free = bucket.find((v) => !atCap(v));
      if (!free) { maxed.add(bucket[0].id); return bucket[0]; }
      const full = bucket.slice(0, bucket.indexOf(free));
      if (full.length) {
        // Worded for someone seeing it for the first time: what is full, what
        // happens instead, and how to choose otherwise.
        const names = full.map((v) => `v${v.versionNumber ?? 1}`);
        const which = names.length === 1 ? `Job ${names[0]} already has` : `Job ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} already have`;
        notes.set(
          free.id,
          `${which} the maximum ${cap} ${noun} versions${names.length === 1 ? '' : ' each'}, so the new ${noun} will be created for job v${free.versionNumber ?? 1}. To use a different job version, open View Versions.`,
        );
      }
      return free;
    });
    return { jobs: reps, maxedIds: maxed, skippedNotes: notes, versionsPerJob: perJob };
  }, [versions, versionCounts, cap, noun, browse]);
  const isMaxed = (job: Job) => maxedIds.has(job.id);
  const maxedReason =
    `${maxVersionsLabel(kind)} — every published version of this job already has ${cap} ${noun} versions, so it can't be selected.`;

  // The Assessments picker's search: JD number, role, department, location.
  const filtered = useMemo(() => (jobs ?? []).filter(jobSearchMatcher(query)), [jobs, query]);
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  // "N assessed / N interviewed" for the cards on screen, as on that picker.
  const counts = useJobCandidateCountsFor(shown.map((j) => j.id), !!jobs);
  /* The pick may be any version — the card's, or one from View Versions. */
  const picked = selectedId ? (versions ?? []).find((v) => v.id === selectedId) : undefined;
  const pickedOnThisPage = !!picked && shown.some((j) => lineageKey(j) === lineageKey(picked));
  /* View Versions: the job's version history, as on the Select Job pages,
     with a radio per version — full or unpublished ones disabled, with why. */
  const lineage = useJobVersionLineage();
  const versionBlockedReason = (v: Job): string | null => {
    const n = v.versionNumber ?? 1;
    if (!isSelectableVersion(v)) return `Job v${n} is ${String(v.status || 'not published').toLowerCase()} — only Published or Republished versions can be used`;
    if (!browse && (versionCounts?.get(v.id) ?? 0) >= cap) return `Job v${n} already has the maximum ${cap} ${noun} versions`;
    return null;
  };

  if (failed) {
    return (
      <IllustratedEmptyState
        illustration={<FolderIconIllustration icon={Search} badge="x" />}
        title="Couldn't load jobs"
        description="Close this popup and try again."
      />
    );
  }

  return (
    <div className="tf-card overflow-hidden" role="region" aria-label="Select Job">
      <div className="p-3 sm:p-4 space-y-3">
        {/* Job Eligibility on top, as on the Assessments / AI Interview
            Select Job pages — worded for what this list holds. */}
        {!browse && (
          <JobEligibilityNote
            className="mb-1"
            showLegend
            legend={INVITE_CREATE_ELIGIBILITY_LEGEND}
            description={inviteCreateEligibility(kind === 'assessment' ? 'an assessment' : 'an AI interview', MAX_VERSIONS[kind], maxVersionsLabel(kind))}
          />
        )}
        {/* "Select a Job" + count left, Search Jobs right — one line from md. */}
        <div className="flex flex-col gap-2 border-b border-[var(--border)] pb-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Select a Job</span>
            {jobs && filtered.length > 0 && (
              <span className="tf-stat-chip tf-stat-chip-info !py-0 tabular-nums">{filtered.filter((j) => !isMaxed(j)).length} available</span>
            )}
            {selectedId && (
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="tf-badge text-brand-blue bg-brand-blue/10">1 selected</span>
                <button
                  type="button"
                  onClick={() => onSelect(null)}
                  className="text-xs text-brand-blue hover:text-brand-blue-2 font-medium whitespace-nowrap"
                >
                  Clear Selection
                </button>
              </div>
            )}
          </div>
          <label className="flex w-full items-center gap-2 md:w-[25rem]">
            <span className="tf-meta shrink-0 whitespace-nowrap !font-semibold !text-[var(--text-primary)]">Search Jobs</span>
            <span className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                placeholder="Search by JD number, role, department or location..."
                className="tf-input pl-10 pr-4 placeholder:text-gray-500"
              />
            </span>
          </label>
        </div>

        {/* The pick, named when it is on another page or hidden by the search. */}
        {picked && !pickedOnThisPage && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-blue/30 bg-brand-blue/5 px-3 py-2 tf-meta">
            <CheckCircle2 className="w-4 h-4 text-brand-blue flex-shrink-0" aria-hidden="true" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              Selected: <span className="font-medium">{picked.job_id ? `${picked.job_id} · ` : ''}{picked.title} (v{picked.versionNumber ?? 1})</span>
            </span>
          </div>
        )}

        {!jobs ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading jobs">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="rounded-lg border-2 border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 sm:p-4">
                <div className="flex items-start gap-2 sm:gap-4">
                  <Skeleton className="w-4 h-4 rounded-full mt-1 flex-shrink-0" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <Skeleton className="h-4 w-56 max-w-full" />
                    <Skeleton className="h-3 w-72 max-w-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <IllustratedEmptyState
            bordered={false}
            illustration={<FolderIconIllustration icon={Search} badge="search" />}
            title={jobs.length === 0 ? 'No published jobs' : 'No jobs found'}
            description={jobs.length === 0 ? (browse ? 'Publish a job first.' : 'Publish a job first, then create for it here.') : 'Try a different JD number, role, department or location.'}
          />
        ) : (
          <div className="space-y-3" role="radiogroup" aria-label="Job">
            {shown.map((job) => {
              const key = lineageKey(job);
              const isPicked = job.id === selectedId;
              const lineageSelected = !!picked && lineageKey(picked) === key;
              const pickedFromHistory = lineageSelected && !isPicked ? picked : null;
              const hasVersions = (versionsPerJob.get(key) ?? 0) > 1;
              const expanded = lineage.isExpanded(key);
              const maxed = isMaxed(job);
              const reason = maxed ? maxedReason : undefined;
              const toggle = () => { if (!maxed) onSelect(isPicked ? null : job); };
              return (
                <div
                  key={job.id}
                  title={reason}
                  aria-disabled={maxed || undefined}
                  className={`rounded-lg border-2 p-3 sm:p-4 transition-all motion-reduce:transition-none ${
                    maxed
                      ? 'bg-gray-50 dark:bg-slate-800/40 border-gray-200 dark:border-slate-700'
                      : lineageSelected
                      ? 'bg-brand-blue/5 border-brand-blue/40 shadow-sm shadow-brand-blue/10'
                      : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 hover:border-brand-blue/30 hover:bg-brand-blue/[0.03]'
                  }`}
                >
                  <div className="flex items-start gap-2 sm:gap-4">
                    <label className={`flex items-center h-5 sm:h-auto sm:pt-1 ${maxed ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                      <input
                        type="radio"
                        name="invite-create-job"
                        checked={isPicked}
                        disabled={maxed}
                        onChange={() => onSelect(job)}
                        onClick={() => isPicked && onSelect(null)}
                        className="tf-radio focus:ring-brand-blue/40"
                      />
                      <span className="sr-only">Select {job.job_id ? `${job.job_id} ` : ''}{job.title}</span>
                    </label>
                    {/* The whole summary is a target too, as on the Assessments picker. */}
                    <div
                      {...(maxed ? {} : clickableProps)}
                      onClick={toggle}
                      className={`flex-1 min-w-0 ${maxed ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <JobOpeningSummary
                        job={counts
                          ? { ...job, assessed: counts[job.id]?.assessed ?? 0, interviewed: counts[job.id]?.interviewed ?? 0 }
                          : job}
                        metaSingleLine
                        coloredCountBadges
                        applicantsLabel="scored"
                        trailingBadges={lineageSelected
                          ? <CheckCircle2 className="w-5 h-5 text-brand-blue flex-shrink-0" aria-hidden="true" />
                          : maxed ? <MaxVersionsBadge kind={kind} title={reason} /> : null}
                      />
                      {pickedFromHistory && (
                        <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-brand-blue/10 px-2 py-1 text-xs font-medium text-brand-blue max-w-full">
                          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Job v{pickedFromHistory.versionNumber ?? 1} selected, chosen from View Versions
                        </p>
                      )}
                      {skippedNotes.get(job.id) && (
                        <p className="mt-2 flex items-start gap-1.5 tf-meta">
                          <Info className="w-3.5 h-3.5 mt-px flex-shrink-0" aria-hidden="true" />
                          <span>{skippedNotes.get(job.id)}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  {hasVersions && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); lineage.toggle(key, job.id); }}
                        aria-expanded={expanded}
                        title={expanded ? 'Hide version history' : `View version history — every published version of this job, and the one to create the ${noun} for`}
                        className={`h-7 px-2 inline-flex items-center gap-1 whitespace-nowrap border rounded-md text-xs transition-colors duration-200 motion-reduce:transition-none ${
                          expanded
                            ? 'bg-brand-sky text-brand-blue border-brand-blue/30 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10 dark:bg-slate-800 dark:text-slate-100 dark:border-brand-blue/50'
                            : 'bg-brand-blue text-white border-brand-blue shadow-sm shadow-brand-blue/30 hover:bg-brand-blue-2'
                        }`}
                      >
                        {expanded ? 'Hide Versions' : 'View Versions'}
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {hasVersions && expanded && (
                    <JobVersionHistoryPanel
                      job={job}
                      versions={lineage.lineages[key]}
                      loading={lineage.isLoading(key)}
                      versionDetails={lineage.versionDetails}
                      versionApplicants={lineage.versionApplicants}
                      applicantsLabel="Scored"
                      openInNewTab
                      staticRows
                      plainTitle
                      publishedOnly
                      keepLatestWhenSelectable
                      onSelectVersion={(v) => onSelect(v.id === selectedId ? null : v)}
                      selectedVersionId={selectedId}
                      radioGroupName={`invite-create-version-${key}`}
                      selectHint={(v) => `Create the ${noun} for job v${v.versionNumber ?? 1}`}
                      versionSelectionState={versionBlockedReason}
                      extraColumns={[{
                        label: `${noun === 'assessment' ? 'Assessment' : 'AI Interview'} versions`,
                        minW: 'min-w-[140px]',
                        render: (v) => {
                          const used = versionCounts?.get(v.id) ?? 0;
                          return (
                            <span className={`tabular-nums ${used >= cap ? 'text-warning-strong font-medium' : ''}`}>
                              {versionCounts ? `${used} of ${cap}` : '—'}
                            </span>
                          );
                        },
                      }]}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
        {jobs && filtered.length > 0 && (
          <ListPagination
            currentPage={page}
            itemsPerPage={perPage}
            totalItems={filtered.length}
            onPageChange={setPage}
            onItemsPerPageChange={(n) => { setPerPage(n); setPage(1); }}
            itemLabel="published jobs"
            scrollContainerRef={scrollContainerRef}
          />
        )}
      </div>
    </div>
  );
}
