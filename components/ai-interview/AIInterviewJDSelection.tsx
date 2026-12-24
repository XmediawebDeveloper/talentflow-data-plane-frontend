'use client';

import { Briefcase, Plus, Search, Eye, ChevronDown, ChevronRight, CheckCircle2, RefreshCw, Info, Video } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import { isJdDisabled, JD_DISABLED_ACTION_MESSAGE, isJdArchived, JD_ARCHIVED_ACTION_MESSAGE } from '@/lib/services/aiInterviewService';
import type { PublishedJD } from '@/lib/services/aiInterviewService';
import { toast } from 'sonner';
import { AIInterviewStepIndicator, useBreadcrumbOffset } from './AIInterviewStepIndicator';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import JDVersionHistoryModal from '@/components/JDVersionHistoryModal';
import { Button } from '@/components/ui/button';
import JobOpeningSummary from '@/components/jobs/JobOpeningSummary';
import ListPagination from '@/components/ListPagination';
import JobVersionHistoryPanel from '@/components/jobs/JobVersionHistoryPanel';
import { useJobVersionLineage } from '@/lib/hooks/useJobVersionLineage';
import { useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { useCreatedJobHighlight, CREATED_JOB_HIGHLIGHT_CLASS } from '@/lib/hooks/useCreatedJobHighlight';
import { lineageKey, isSelectableVersion, mapJDToJob, jobSearchMatcher, sortJobs, buildAssessmentJobList, maxedOutRepresentative, needsVersionPicker, newerVersionsNote, groupByLineage } from '@/lib/utils/jobOpeningDisplay';
import type { Job } from '@/lib/types/types';
import { publishedJdToJob } from '@/lib/utils/publishedJdToJob';
import { jdService } from '@/lib/services';
import { seedJobCandidateCounts, useJobCandidateCountsFor, type JobCandidateCounts } from '@/lib/hooks/useJobCandidateCounts';
import JobEligibilityNote from '@/components/jobs/JobEligibilityNote';
import MaxVersionsBadge, { maxVersionsReason } from '@/components/jobs/MaxVersionsBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAllRows } from '@/lib/utils/fetchAllRows';
import { cachedList, listCacheKey, listReadOptions, type ListReadOptions } from '@/lib/utils/listCache';
import { FolderIconIllustration, IconTileIllustration, IllustratedEmptyState } from '@/components/ui/illustrated-empty-state';
import { clickableProps } from '@/lib/a11y/clickableProps';
import { IconButton } from '@/components/ui/icon-button';
import { ModuleUnitsBadge, ModuleUnitsNotices } from '@/components/ui/module-units';

const JD_RADIO_GROUP = 'ai-interview-jd-version-selection';

type FullJobRowsRead = {
  items: Parameters<typeof mapJDToJob>[0][];
  /** "N assessed" / "N interviewed" per JD id, as GET /jd returned them with
   *  its pages (`include_candidate_counts`) — kept with the rows so a reused
   *  read re-seeds the chips without asking again. */
  counts: JobCandidateCounts;
};

/* The full Job Openings rows, with the chips' candidate counts folded into the
   same pages — instead of paging every assessment and every AI interview config
   tenant-wide for them (the Assessments / Score Resume pickers' pattern). One
   read per open; an arrival within the list cache's TTL reuses it. Any write
   clears it (lib/utils/listCache). */
const FULL_JOB_ROWS_KEY = listCacheKey('ai-interview-picker|jd-rows', { source: 'my-jds', counts: 1 });
async function loadFullJobRows(opts: ListReadOptions): Promise<FullJobRowsRead> {
  const read = await cachedList<FullJobRowsRead>(
    FULL_JOB_ROWS_KEY,
    async () => {
      const counts: JobCandidateCounts = {};
      const full = await fetchAllRows((page_size, page) =>
        jdService.list({ source: 'my-jds', page_size, page, include_candidate_counts: true }).then((res) => {
          Object.assign(counts, res.candidate_counts ?? {});
          return res;
        }),
      );
      return { items: (full?.items ?? []) as FullJobRowsRead['items'], counts };
    },
    listReadOptions(opts),
  );
  seedJobCandidateCounts(read.counts);
  return read;
}

/* Which JD versions already carry an AI interview, from GET /configs' default
   list (every status but archived) — only for an older backend whose
   jds-for-interview rows lack `has_config`. */
async function loadVersionsWithInterviewFromConfigs(): Promise<Set<string>> {
  const PAGE_SIZE = 20;
  const first = await aiInterviewService.listConfigs({ page: 1, page_size: PAGE_SIZE, compact: true });
  const totalPages = Math.max(1, first.total_pages || Math.ceil(first.total / PAGE_SIZE));
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) =>
      aiInterviewService.listConfigs({ page: i + 2, page_size: PAGE_SIZE, compact: true }),
    ),
  );
  const items = [...first.items, ...rest.flatMap((page) => page.items)];
  return new Set(items.map((c) => c.jd_id).filter((id): id is string => !!id));
}
const ADD_BUTTON_DISABLED = 'bg-slate-200 text-slate-400 ring-slate-300/60 dark:ring-[var(--border)] shadow-none cursor-not-allowed';

/** Created / Not Created — the Assessments picker's per-version label. */
function InterviewCreatedLabel({ created }: { created: boolean }) {
  return (
    <span
      className={`px-2 sm:px-2.5 py-1 rounded text-xs inline-flex items-center gap-1 whitespace-nowrap ring-1 ${
        created
          ? 'bg-success-subtle text-success ring-success-line'
          : 'bg-slate-100 text-slate-500 ring-slate-200'
      }`}
    >
      {created && <CheckCircle2 className="w-3 h-3 flex-shrink-0" />}
      {created ? 'Created' : 'Not Created'}
    </span>
  );
}

export default function AIInterviewJDSelection() {
  const router = useRouter();
  /* Step indicator pins below the sticky breadcrumb rather than under it. */
  const [breadcrumbBarRef, breadcrumbHeight] = useBreadcrumbOffset();
  const { user, isTenantAdmin } = useAuth();
  const canCreateJD = isTenantAdmin || !!user?.permissions?.canCreateJD;
  const canCreateAIInterviews = isTenantAdmin || !!user?.permissions?.canCreateAIInterviews;
  const [jds, setJds] = useState<PublishedJD[]>([]);
  const [loadingJds, setLoadingJds] = useState(true);
  const [jdSearch, setJdSearch] = useState('');
  const [jdPage, setJdPage] = useState(1);
  const [jdItemsPerPage, setJdItemsPerPage] = useState(10);
  /* Search, page and page size come back as left after picking a job and
     returning through the "Select Job" breadcrumb or browser Back. */
  useListStatePersistence(
    'ai-interview-jd-selection',
    { jdSearch, jdPage, jdItemsPerPage },
    (s) => {
      if (typeof s.jdSearch === 'string') setJdSearch(s.jdSearch);
      if (typeof s.jdItemsPerPage === 'number' && s.jdItemsPerPage > 0) setJdItemsPerPage(s.jdItemsPerPage);
      if (typeof s.jdPage === 'number' && s.jdPage >= 1) setJdPage(s.jdPage);
    },
  );
  /* Back from Create New Job (`?created=<id>`): the newest job sits first, so
     open page 1 with no search instead of the remembered page, and outline the
     new card for a moment. Runs after the restore above, so it wins. */
  const createdJobId = useCreatedJobHighlight(!loadingJds, () => {
    setJdSearch('');
    setJdPage(1);
  });
  const [versionHistoryFor, setVersionHistoryFor] = useState<{ id: string; title: string } | null>(null);
  const [versionHistoryVersion, setVersionHistoryVersion] = useState<number | null>(null);
  const jdLineage = useJobVersionLineage();
  /* The JD version ticked in the picker — the card's radio picks the latest,
     a Version History row picks an older one. Held with its lineage so every
     other job's radios go inert while one is set, as on the Assessments picker. */
  const [jdPick, setJdPick] = useState<{ lineage: string; job: Job } | null>(null);
  const pickJdVersion = (job: Job, lineage: string) =>
    setJdPick(prev => (prev?.job.id === job.id ? null : { job, lineage }));
  /* JD version ids that already carry an AI interview — one per version. */
  const [jdsWithInterview, setJdsWithInterview] = useState<Set<string>>(new Set());
  const [eligibilityLoaded, setEligibilityLoaded] = useState(false);
  /* The full Job Openings rows, by version id. The interview endpoint sends a
     slimmer JD (no salary, work mode, applicants, last updated or lineage
     version number), so each card is drawn from the same row the Assessments
     picker draws, falling back to the slim one where the list lacks it. */
  const [fullJobsById, setFullJobsById] = useState<Map<string, Job>>(new Map());
  const [loadError, setLoadError] = useState<'jobs' | 'eligibility' | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  /* The full rows' read has settled (either way) — the chips' counts came with
     it, so the per-page counts hook waits for it rather than asking itself. */
  const [fullRowsSettled, setFullRowsSettled] = useState(false);
  const jdListRef = useRef<HTMLDivElement | null>(null);

  /* Loading is raised by whoever asks for the read (initial state, Retry), not
     here — setState only lands once the requests settle. */
  useEffect(() => {
    let cancelled = false;
    /* Arrival reuses a read made moments ago (e.g. the Configure step and
       back); Retry always asks the server. */
    const readOpts: ListReadOptions = reloadToken > 0 ? { fresh: true } : { reuseRecent: true };
    /* "Already has an AI interview" per version. jds-for-interview answers it
       (`has_config`); an older backend without that field — or a failed JD
       read — falls back to paging the config list, as before. */
    const loadEligibilityFromConfigs = () => {
      loadVersionsWithInterviewFromConfigs()
        .then((ids) => {
          if (cancelled) return;
          setJdsWithInterview(ids);
          setEligibilityLoaded(true);
          setLoadError(prev => (prev === 'eligibility' ? null : prev));
        })
        .catch(() => { if (!cancelled) setLoadError(prev => prev ?? 'eligibility'); });
    };
    /* Two independent reads. The picker draws as soon as the interview JD
       list lands; the full Job Openings rows (salary, work mode, applicants…)
       fill the cards in when they arrive. Waiting on both used to hold the
       skeleton until every page of the full list was in. */
    aiInterviewService.getPublishedJDs(readOpts)
      .then((published) => {
        if (cancelled) return;
        setJds(published.items);
        setLoadError(prev => (prev === 'jobs' ? null : prev));
        const answered = published.items.length === 0 || published.items.every(jd => typeof jd.has_config === 'boolean');
        if (answered) {
          setJdsWithInterview(new Set(published.items.filter(jd => jd.has_config).map(jd => jd.id)));
          setEligibilityLoaded(true);
          setLoadError(prev => (prev === 'eligibility' ? null : prev));
        } else {
          loadEligibilityFromConfigs();
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to load JDs:', error);
        setLoadError('jobs');
        loadEligibilityFromConfigs();
      })
      .finally(() => { if (!cancelled) setLoadingJds(false); });
    loadFullJobRows(readOpts)
      .then((full) => {
        if (cancelled) return;
        setFullJobsById(new Map(full.items.map((row) => [row.id, mapJDToJob(row)] as const)));
      })
      .catch((error) => console.error('Failed to load full job rows:', error))
      .finally(() => { if (!cancelled) setFullRowsSettled(true); });
    return () => { cancelled = true; };
  }, [reloadToken]);

  const versionHasInterview = (versionId: string) =>
    jdsWithInterview.has(versionId) || jds.some(jd => jd.id === versionId && jd.has_published_config === true);
  /* Add stays off until we know which versions are taken — before that every
     version reads as free, and a press would carry a taken one into Configure. */
  const addReady = eligibilityLoaded && loadError !== 'eligibility';

  /* Until the full rows land the card is drawn from the slim interview row.
     publishedJdToJob puts `current_version` (the republish counter) on
     versionNumber; the full row carries the LINEAGE version (`version_number`),
     which is what buildAssessmentJobList picks each job's newest version by and
     what the v1/v2 badge shows — so the slim card uses the same number, and
     the representative/badge don't change when the full rows arrive. */
  const slimJob = (jd: PublishedJD): Job => ({
    ...publishedJdToJob(jd),
    versionNumber: jd.version_number ?? jd.current_version ?? 1,
  });
  const toJob = (jd: PublishedJD): Job => fullJobsById.get(jd.id)
    ?? (isJdDisabled(jd.status)
      ? { ...slimJob(jd), status: 'Disabled' }
      : isJdArchived(jd.status)
        ? { ...slimJob(jd), status: 'Archived' }
        : slimJob(jd));
  const isJobDisabled = (job: Pick<Job, 'status'>) => isJdDisabled(String(job.status || ''));
  const isJobArchived = (job: Pick<Job, 'status'>) => isJdArchived(String(job.status || ''));

  // Disabled and Archived JDs are listed separately, read-only.
  const selectableJds = jds.filter(jd => !isJdDisabled(jd.status) && !isJdArchived(jd.status));

  /* ONE CARD PER JOB, on the Assessments picker's own rule and through its
     own helper, so the two lists cannot drift: each job is listed on its
     newest Published / Republished version that does not already have an AI
     interview (v4 taken → the card shows v3, with a note saying why). A job
     with no published version free of an interview gets no card. Newest job
     first. */
  const buildableJobs = buildAssessmentJobList(selectableJds.map(toJob), version => versionHasInterview(version.id));
  /* Disabled and Archived jobs stay visible exactly as before the status
     changed — one card per job, on its newest non-draft version, read-only
     until the job is enabled/restored. Grouped from the FULL fetched list
     (not just the ones already filtered to one status) so a lineage with
     more than one non-published version still gets exactly one row, on
     whichever is actually newest — never a stale Disabled row sitting under
     a job whose latest version has since been archived, or the reverse. */
  const buildableLineages = new Set(buildableJobs.map(lineageKey));
  const inactiveJobs = new Map<string, Job>();
  const maxedLineages = new Set<string>();
  /* The full JD list, when loaded, carries every version — the interview
     endpoint may not return Disabled ones at all. */
  groupByLineage(fullJobsById.size > 0 ? [...fullJobsById.values()] : jds.map(toJob)).forEach((bucket, key) => {
    if (buildableLineages.has(key)) return;
    const latestNonDraft = bucket.find(job => job.status !== 'Draft');
    /* A single-version job whose only version already has an AI interview has
       nothing left to show — hidden. With more versions the grey card stays,
       taken or not. */
    const onlyVersionTaken = bucket.length === 1 && !!latestNonDraft && versionHasInterview(latestNonDraft.id);
    if (latestNonDraft && !onlyVersionTaken && (isJobDisabled(latestNonDraft) || isJobArchived(latestNonDraft))) {
      inactiveJobs.set(key, latestNonDraft);
      return;
    }
    /* Every published version already has an AI interview: the card stays,
       greyed out and unselectable, badged "Max AI interview versions reached". */
    const maxedRep = maxedOutRepresentative(bucket, version => versionHasInterview(version.id));
    if (maxedRep) { inactiveJobs.set(key, maxedRep); maxedLineages.add(key); }
  });
  const availableJobs = sortJobs([...buildableJobs, ...inactiveJobs.values()], 'date', 'desc');
  // True when published versions exist but every one already has an AI
  // interview — the empty state then says so instead of "create a JD first".
  const allConfigured = jds.length > 0 && availableJobs.length === 0;
  /* The shared matcher: JD number, role, department, location — the fields the
     Assessments picker and the Apply to Job dialog search. */
  const lineageJobs = availableJobs.filter(jobSearchMatcher(jdSearch));
  // Nothing to pick (not a search miss): hide the search box and let the
  // empty state with its CTA stand alone. Only read after loading finishes.
  const noJobsToSearch = availableJobs.length === 0 && !jdSearch;

  const jdTotalPages = Math.max(1, Math.ceil(lineageJobs.length / jdItemsPerPage));
  const jdSafePage = Math.min(jdPage, jdTotalPages);
  const pagedJobs = lineageJobs.slice((jdSafePage - 1) * jdItemsPerPage, jdSafePage * jdItemsPerPage);

  const jdPickOnThisPage = !!jdPick && pagedJobs.some(job => lineageKey(job) === jdPick.lineage);
  /* "N assessed" / "N interviewed" for the cards on screen — seeded by the
     full rows' read (GET /jd `include_candidate_counts`); a page whose ids it
     did not answer asks GET /jd/candidate-counts for just those. */
  const candidateCounts = useJobCandidateCountsFor(pagedJobs.map(job => job.id), fullRowsSettled);
  /* Every version we hold, for the View Versions test below. */
  const allVersions = [...fullJobsById.values()];

  const handleCreateForVersion = (jdId: string) => {
    const status = jds.find(jd => jd.id === jdId)?.status;
    if (isJdDisabled(status)) {
      toast.error(JD_DISABLED_ACTION_MESSAGE);
      return;
    }
    if (isJdArchived(status)) {
      toast.error(JD_ARCHIVED_ACTION_MESSAGE);
      return;
    }
    router.push(`/recruitment/ai-interviews/jd-selection/ai-interview-config?jd_id=${jdId}`);
  };

  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
          <PageBreadcrumb
            barRef={breadcrumbBarRef}
            className="mb-3"
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'AI Interviews', href: '/recruitment/ai-interviews' },
              { label: 'Select Job' },
            ]}
          />
          <AIInterviewStepIndicator currentStep={1} topOffset={breadcrumbHeight} />

          <div className="w-full">
            {/* Header — the shared PageHeader, same as Resume Scoring's Score Resumes. */}
            <PageHeader
              icon={<Video className="h-5 w-5" />}
              title="Create New AI Interview"
              description="Select a job and let AI interview the candidates."
              actions={
                /* Units left, as on the AI Interviews list's header. */
                <div className="flex w-full items-center gap-2 flex-nowrap sm:w-auto sm:justify-end [&>[role=status]]:flex-shrink-0">
                <ModuleUnitsBadge code="AIU" module="AI Interview" />
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    /* A job is already picked: Create New Job is off until the
                       selection is cleared. */
                    if (!canCreateJD || jdPick) return;
                    router.push('/recruitment/jd-creation?from=ai-interview');
                  }}
                  aria-disabled={!canCreateJD || !!jdPick}
                  title={!canCreateJD
                    ? 'You do not have permission to create job descriptions'
                    : jdPick ? 'Clear the selected job to create a new one' : ''}
                  className={`flex-shrink-0 ${!canCreateJD || jdPick ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {/* Text then a chevron, like the cards' Create Config — no "+". */}
                  <span className="hidden sm:inline">Create New Job</span>
                  <span className="sm:hidden">New Job</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
                </div>
              }
            />
            <ModuleUnitsNotices code="AIU" module="AI Interview" paused="Sending AI interview invites" />


            {/* Score Resumes' card: Job Eligibility on top, then one row with
                "Select a Job Opening" + count on the left and Search Jobs on
                the right, then the list. */}
            <div className="tf-card mb-5 overflow-hidden" role="region" aria-label="Select Job">
              <div className="px-3 pt-3 sm:px-4 sm:pt-4">
                <JobEligibilityNote
                  className="mb-4"
                  showLegend
                  description="Published (or Republished) job versions without an AI interview can be selected. Disabled and Archived jobs are shown read-only, and a job whose every published version already has an AI interview is shown greyed out with a Max AI interview versions reached badge; Draft jobs are hidden. A job with only one available version is selected straight from its card; View Versions appears when there are versions to choose from, and the eye icon shows a job's full history."
                />
              </div>

              <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                {loadingJds || (!eligibilityLoaded && loadError !== 'eligibility') ? (
                  <div className="space-y-3">
                    <div className="mb-4 space-y-2">
                      <Skeleton className="h-3.5 w-24" />
                      <Skeleton className="h-10 w-full rounded-lg" />
                    </div>
                    <div className="mb-3 flex items-center justify-between">
                      <Skeleton className="h-4 w-40" />
                    </div>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="rounded-lg border-2 border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 sm:p-4">
                        <div className="flex flex-wrap sm:flex-nowrap items-start gap-2 sm:gap-4">
                          <Skeleton className="w-4 h-4 rounded-full mt-1 flex-shrink-0" />
                          <div className="flex-1 min-w-0 space-y-2">
                            <Skeleton className="h-4 w-56 max-w-full" />
                            <Skeleton className="h-3 w-72 max-w-full" />
                          </div>
                          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                            <Skeleton className="h-7 w-7 rounded-md" />
                            <Skeleton className="h-7 w-7 rounded-md" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3" ref={jdListRef}>
                    {/* A failed read, with a way to retry — without it a network
                        error read as "no published jobs". */}
                    {loadError && (
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <span>
                          {loadError === 'jobs'
                            ? `Could not load job openings.${jds.length > 0 ? ' Showing the jobs already loaded.' : ''}`
                            : 'Could not check which job versions already have an AI interview. Add is turned off until this loads.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => { setLoadingJds(true); setReloadToken(t => t + 1); }}
                          className="inline-flex items-center gap-1 font-medium text-amber-900 hover:underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      </div>
                    )}

                    {/* Score Resumes' row (JobOpeningPickerList layout="page"):
                        heading + count left, Search Jobs right — one line from
                        md, stacked on phones. */}
                    <div className="mb-3 flex flex-col gap-2 border-b border-[var(--border)] pb-3 md:flex-row md:items-center md:justify-between">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Select a Job</span>
                        {lineageJobs.length > 0 && (
                          <span className="tf-stat-chip tf-stat-chip-info !py-0 tabular-nums">
                            {lineageJobs.filter(job => !isJobDisabled(job) && !isJobArchived(job) && !maxedLineages.has(lineageKey(job))).length} available
                          </span>
                        )}
                        {jdPick && (
                          <span className="flex items-center gap-2">
                            <span className="tf-badge text-brand-blue bg-brand-blue/10">
                              1 selected
                            </span>
                            <button
                              type="button"
                              onClick={() => setJdPick(null)}
                              className="text-xs text-brand-blue hover:text-brand-blue-2 font-medium whitespace-nowrap"
                            >
                              Clear Selection
                            </button>
                          </span>
                        )}
                      </div>
                      {/* "Search Jobs" sits to the left of the search box, on one row.
                          Hidden when there are no jobs to pick — nothing to search. */}
                      {!noJobsToSearch && (
                        <label className="flex w-full items-center gap-2 md:w-[25rem] lg:w-[29rem]">
                          <span className="tf-meta shrink-0 whitespace-nowrap !font-semibold !text-[var(--text-primary)]">Search Jobs</span>
                          <span className="relative min-w-0 flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-slate-500" />
                            <input
                              type="text"
                              placeholder="Search by JD number, role, department or location..."
                              value={jdSearch}
                              onChange={e => { setJdSearch(e.target.value); setJdPage(1); }}
                              className="tf-input pl-10 pr-4"
                            />
                          </span>
                        </label>
                      )}
                    </div>

                    {jdPick && !jdPickOnThisPage && (
                      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-brand-blue/30 bg-brand-blue/5 px-3 py-2 tf-meta">
                        <CheckCircle2 className="w-4 h-4 text-brand-blue flex-shrink-0" />
                        <span>
                          Selected: <span className="font-medium">
                            {jdPick.job.job_id ? `${jdPick.job.job_id} · ` : ''}{jdPick.job.title}
                            {' '}(v{jdPick.job.versionNumber ?? 1})
                          </span>
                          {' '}(on another page)
                        </span>
                      </div>
                    )}

                    {pagedJobs.map(job => {
                      const versionKey = lineageKey(job);
                      const versionsExpanded = jdLineage.isExpanded(versionKey);
                      const isPicked = jdPick?.job.id === job.id;
                      const lineageSelected = jdPick?.lineage === versionKey;
                      const pickedVersionOfThisJob = lineageSelected && !isPicked ? jdPick!.job : null;
                      const blockedByOtherPick = !!jdPick && !lineageSelected;
                      const otherPickReason = blockedByOtherPick
                        ? `v${jdPick!.job.versionNumber ?? 1} of "${jdPick!.job.title}" is selected — clear it to choose a version here`
                        : undefined;
                      const latestHasInterview = versionHasInterview(job.id);
                      const jobDisabled = isJobDisabled(job);
                      const jobArchived = isJobArchived(job);
                      const latestSelectableStatus = isSelectableVersion(job);
                      const isMaxed = maxedLineages.has(versionKey);
                      const latestSelectable = !latestHasInterview && !blockedByOtherPick && latestSelectableStatus && !jobDisabled && !jobArchived && !isMaxed;
                      const latestUnpublishedReason = `v${job.versionNumber ?? 1} is ${String(job.status || 'not published').toLowerCase()} — open View Versions to build against a published version`;
                      /* Only when another version could be picked — a job whose
                         card version is its one available version is picked
                         straight from the card. */
                      const showVersionPicker = needsVersionPicker(job, allVersions, version => versionHasInterview(version.id));
                      /* Why the card is not on the job's newest version (taken,
                         Disabled, Archived…). The full rows carry every status;
                         until they land, the slim interview rows stand in. */
                      const skippedNote = newerVersionsNote(
                        job,
                        allVersions.length > 0 ? allVersions : jds.map(toJob),
                        version => versionHasInterview(version.id),
                        'an AI interview',
                      );
                      /* The card's + builds against this job's picked version
                         when one is ticked, otherwise the latest. */
                      const cardTarget = lineageSelected ? jdPick!.job : job;
                      const cardAddEnabled = canCreateAIInterviews && addReady && !blockedByOtherPick
                        && isSelectableVersion(cardTarget) && !versionHasInterview(cardTarget.id) && !isJobDisabled(cardTarget) && !isJobArchived(cardTarget);
                      const cardAddLabel = !canCreateAIInterviews
                        ? 'You do not have permission to create AI interviews'
                        : isJobDisabled(cardTarget)
                          ? JD_DISABLED_ACTION_MESSAGE
                        : isJobArchived(cardTarget)
                          ? JD_ARCHIVED_ACTION_MESSAGE
                        : blockedByOtherPick
                          ? otherPickReason!
                          : versionHasInterview(cardTarget.id)
                            ? `v${cardTarget.versionNumber ?? 1} already has an AI interview`
                            : !isSelectableVersion(cardTarget)
                              ? 'Only published versions can have an AI interview'
                              : `Create AI interview for v${cardTarget.versionNumber ?? 1}`;

                      return (
                        <div
                          key={job.id}
                          title={
                            blockedByOtherPick
                              ? otherPickReason
                              : isMaxed
                                ? maxVersionsReason('interview')
                              : jobDisabled
                                ? `${JD_DISABLED_ACTION_MESSAGE}${showVersionPicker ? " View Versions still shows this job's version history." : ''}`
                              : jobArchived
                                ? `${JD_ARCHIVED_ACTION_MESSAGE}${showVersionPicker ? " View Versions still shows this job's version history." : ''}`
                              : !latestSelectableStatus
                                ? (showVersionPicker ? `${latestUnpublishedReason}. View Versions opens this job's full version history.` : `v${job.versionNumber ?? 1} is ${String(job.status || 'not published').toLowerCase()}`)
                                : showVersionPicker
                                  ? 'View Versions opens this job’s version history — every version of this job, and the one to build the AI interview against.'
                                  : `v${job.versionNumber ?? 1} is this job’s only available version — select it to build the AI interview against it.`
                          }
                          aria-disabled={blockedByOtherPick || jobArchived || isMaxed}
                          className={`rounded-lg border-2 p-3 sm:p-4 transition-all ${
                            blockedByOtherPick || jobArchived || isMaxed
                              ? `bg-gray-50 dark:bg-slate-800/40 border-gray-200 dark:border-slate-700 ${blockedByOtherPick ? 'opacity-60' : ''}`
                              : lineageSelected
                                ? 'bg-brand-blue/5 border-brand-blue/40 shadow-sm shadow-brand-blue/10'
                                : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 hover:border-brand-blue/30 hover:bg-brand-blue/[0.03]'
                          } ${createdJobId === job.id ? CREATED_JOB_HIGHLIGHT_CLASS : ''}`}
                        >
                          {/* An archived job fades only its radio and details, so
                              the eye and expanded Version History stay normal. */}
                          <div className={`flex flex-wrap sm:flex-nowrap items-start gap-2 sm:gap-4`}>
                            <label
                              className={`flex items-center h-5 sm:h-auto sm:pt-1 ${latestSelectable ? 'cursor-pointer' : 'cursor-not-allowed'} ${(jobArchived || isMaxed) && !blockedByOtherPick ? 'opacity-60' : ''}`}
                              title={
                                blockedByOtherPick
                                  ? otherPickReason
                                  : isMaxed
                                    ? maxVersionsReason('interview')
                                  : jobDisabled
                                    ? JD_DISABLED_ACTION_MESSAGE
                                  : jobArchived
                                    ? JD_ARCHIVED_ACTION_MESSAGE
                                  : latestHasInterview
                                    ? `v${job.versionNumber ?? 1} already has an AI interview — open View Versions to build against another version`
                                    : !latestSelectableStatus
                                      ? latestUnpublishedReason
                                      : `Select v${job.versionNumber ?? 1}`
                              }
                            >
                              <input
                                type="radio"
                                name={JD_RADIO_GROUP}
                                checked={isPicked}
                                disabled={!latestSelectable}
                                onChange={() => latestSelectable && pickJdVersion(job, versionKey)}
                                onClick={() => isPicked && pickJdVersion(job, versionKey)}
                                className="tf-radio focus:ring-brand-blue/40"
                              />
                              <span className="sr-only">Select v{job.versionNumber ?? 1} of {job.title}</span>
                            </label>

                            <div className={`flex-1 min-w-0 ${(jobArchived || isMaxed) && !blockedByOtherPick ? 'opacity-60' : ''}`}>
                              <div {...clickableProps}
                                onClick={() => latestSelectable && pickJdVersion(job, versionKey)}
                                className={latestSelectable ? 'cursor-pointer' : 'cursor-default'}
                              >
                                <JobOpeningSummary
                                  job={candidateCounts
                                    ? { ...job, assessed: candidateCounts[job.id]?.assessed ?? 0, interviewed: candidateCounts[job.id]?.interviewed ?? 0 }
                                    : job}
                                  metaSingleLine
                                  /* Coloured like the Job Openings badges; applicants read "scored". */
                                  coloredCountBadges
                                  applicantsLabel="scored"
                                  trailingBadges={lineageSelected ? (
                                    <CheckCircle2 className="w-5 h-5 text-brand-blue flex-shrink-0" />
                                  ) : jobDisabled ? (
                                    <span
                                      className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
                                      title={JD_DISABLED_ACTION_MESSAGE}
                                    >
                                      Disabled
                                    </span>
                                  ) : jobArchived ? (
                                    <span
                                      className="tf-badge bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300"
                                      title={JD_ARCHIVED_ACTION_MESSAGE}
                                    >
                                      Archived
                                    </span>
                                  ) : isMaxed ? (
                                    <MaxVersionsBadge kind="interview" title={maxVersionsReason('interview')} />
                                  ) : null}
                                />
                              </div>
                              {pickedVersionOfThisJob && (
                                <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-brand-blue/10 px-2 py-1 text-xs font-medium text-brand-blue max-w-full">
                                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                                  v{pickedVersionOfThisJob.versionNumber ?? 1} selected, chosen from Version History
                                </p>
                              )}
                              {skippedNote && (
                                <p className="mt-2 flex items-start gap-1.5 tf-meta">
                                  <Info className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                                  <span>{skippedNote}</span>
                                </p>
                              )}
                            </div>

                            {/* View (eye) — its original place, the card's top-right,
                                at every width. */}
                            <IconButton bare label="View version history"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setVersionHistoryVersion(null);
                                setVersionHistoryFor({ id: job.id, title: job.title });
                              }}
                              className="h-7 w-7 flex items-center justify-center bg-white dark:bg-slate-900 text-brand-blue border border-brand-blue/40 rounded-md hover:bg-brand-blue/10 hover:border-brand-blue transition-all flex-shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </IconButton>
                          </div>

                          {/* Card actions — one right-aligned row at the card's foot:
                              View Versions (only when this job has another version to
                              pick, needsVersionPicker) | Create Config. */}
                          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                              {showVersionPicker && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    jdLineage.toggle(versionKey, job.id);
                                  }}
                                  aria-expanded={versionsExpanded}
                                  className={`h-7 px-2 inline-flex items-center gap-1 whitespace-nowrap border rounded-md text-xs transition-colors duration-200 ${
                                    versionsExpanded
                                      ? 'bg-brand-sky text-brand-blue border-brand-blue/30 ring-1 ring-brand-blue/15 shadow-sm shadow-brand-blue/10 dark:bg-slate-800 dark:text-slate-100 dark:border-brand-blue/50'
                                      : 'bg-brand-blue text-white border-brand-blue shadow-sm shadow-brand-blue/30 hover:bg-brand-blue-2'
                                  }`}
                                  title={versionsExpanded ? 'Hide version history' : 'View version history — every version of this job, and the one to build the AI interview against'}
                                >
                                  {versionsExpanded ? 'Hide Versions' : 'View Versions'}
                                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${versionsExpanded ? 'rotate-180' : ''}`} />
                                </button>
                              )}
                              <button
                                type="button"
                                /* Permission lock: aria-disabled (not native) so the
                                   tooltip still shows on hover. */
                                disabled={!cardAddEnabled && canCreateAIInterviews}
                                aria-disabled={!cardAddEnabled}
                                onClick={() => cardAddEnabled && handleCreateForVersion(cardTarget.id)}
                                /* "Create ›" rather than a bare "+": a per-job action
                                   (starts an AI interview for this JD), so not
                                   "Next", which reads as wizard navigation. */
                                className={`h-7 px-2.5 inline-flex items-center justify-center gap-1 rounded-md ring-1 text-xs font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                                  cardAddEnabled
                                    ? 'bg-brand-blue hover:bg-brand-blue-2 text-white shadow-md shadow-brand-blue/25 ring-white/10'
                                    : ADD_BUTTON_DISABLED
                                }`}
                                aria-label={cardAddLabel}
                                title={cardAddLabel}
                              >
                                <span className="sm:hidden">Create</span>
                                <span className="hidden sm:inline">Create Config</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                          </div>

                          {showVersionPicker && versionsExpanded && (
                            <JobVersionHistoryPanel
                              job={job}
                              versions={jdLineage.lineages[versionKey]}
                              loading={jdLineage.isLoading(versionKey)}
                              versionDetails={jdLineage.versionDetails}
                              versionApplicants={jdLineage.versionApplicants}
                              applicantsLabel="Scored"
                              openInNewTab
                              staticRows
                              plainTitle
                              onSelectVersion={(versionJob) => pickJdVersion(versionJob, versionKey)}
                              selectedVersionId={jdPick?.job.id ?? null}
                              keepLatestWhenSelectable
                              radioGroupName={`${JD_RADIO_GROUP}-${versionKey}`}
                              selectHint={(versionJob) => `Select v${versionJob.versionNumber ?? 1}`}
                              versionSelectionState={(versionJob) => {
                                if (isJobDisabled(versionJob)) return JD_DISABLED_ACTION_MESSAGE;
                                if (isJobArchived(versionJob)) return JD_ARCHIVED_ACTION_MESSAGE;
                                if (versionHasInterview(versionJob.id)) {
                                  return `v${versionJob.versionNumber ?? 1} already has an AI interview`;
                                }
                                if (!isSelectableVersion(versionJob)) {
                                  return `v${versionJob.versionNumber ?? 1} is ${String(versionJob.status || 'not published').toLowerCase()} — an AI interview can only be created against a published or republished version`;
                                }
                                return null;
                              }}
                              selectionDisabled={blockedByOtherPick}
                              selectionDisabledReason={otherPickReason}
                              extraColumns={[
                                {
                                  label: 'AI Interview',
                                  minW: 'min-w-[120px]',
                                  render: (versionJob) => (
                                    <InterviewCreatedLabel created={versionHasInterview(versionJob.id)} />
                                  ),
                                },
                              ]}
                              renderAction={(versionJob) => {
                                const enabled = canCreateAIInterviews
                                  && addReady
                                  && isSelectableVersion(versionJob)
                                  && !isJobDisabled(versionJob)
                                  && !isJobArchived(versionJob)
                                  && !versionHasInterview(versionJob.id);
                                const label = !canCreateAIInterviews
                                  ? 'You do not have permission to create AI interviews'
                                  : isJobDisabled(versionJob)
                                    ? JD_DISABLED_ACTION_MESSAGE
                                  : isJobArchived(versionJob)
                                    ? JD_ARCHIVED_ACTION_MESSAGE
                                  : versionHasInterview(versionJob.id)
                                    ? `v${versionJob.versionNumber ?? 1} already has an AI interview`
                                    : !isSelectableVersion(versionJob)
                                      ? `Only published versions can have an AI interview`
                                      : `Create AI interview for v${versionJob.versionNumber ?? 1}`;
                                return (
                                  <>
                                    <button
                                      type="button"
                                      disabled={!enabled}
                                      onClick={() => enabled && handleCreateForVersion(versionJob.id)}
                                      className={`h-7 px-2.5 inline-flex items-center justify-center gap-1 rounded-md ring-1 text-xs font-medium whitespace-nowrap transition-all ${
                                        enabled
                                          ? 'bg-brand-blue hover:bg-brand-blue-2 text-white shadow-sm shadow-brand-blue/25 ring-white/10'
                                          : ADD_BUTTON_DISABLED
                                      }`}
                                      aria-label={label}
                                      title={label}
                                    >
                                      <span className="sm:hidden">Create</span>
                                      <span className="hidden sm:inline">Create Config</span>
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                    <IconButton bare label={`View v${versionJob.versionNumber ?? 1} details`}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setVersionHistoryVersion(versionJob.versionNumber ?? 1);
                                        setVersionHistoryFor({ id: versionJob.id, title: versionJob.title });
                                      }}
                                      className="h-7 w-7 flex items-center justify-center bg-white dark:bg-slate-900 text-brand-blue border border-brand-blue/40 rounded-md hover:bg-brand-blue/10 hover:border-brand-blue transition-all flex-shrink-0"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </IconButton>
                                  </>
                                );
                              }}
                            />
                          )}
                        </div>
                      );
                    })}

                    {lineageJobs.length === 0 && !(loadError === 'jobs' && jds.length === 0) && (
                      <IllustratedEmptyState
                        bordered={false}
                        illustration={availableJobs.length > 0
                          ? <IconTileIllustration icon={Search} />
                          : <FolderIconIllustration icon={Briefcase} badge={allConfigured ? undefined : 'plus'} />}
                        title={availableJobs.length > 0
                          ? 'No matching job descriptions found'
                          : allConfigured
                            ? 'No jobs available for a new AI interview'
                            : 'No published jobs available'}
                        description={availableJobs.length > 0
                          ? 'Try searching with a JD ID like JD-450 or a title like senior python developer'
                          : allConfigured
                            ? 'Every published job already has an AI interview. Publish a new job to create another one.'
                            : 'Create and publish a Job first to create AI interviews.'}
                      >
                        {availableJobs.length === 0 && (
                          <Button
                            variant="primary"
                            size="md"
                            onClick={() => {
                              if (!canCreateJD) return;
                              router.push('/recruitment/jd-creation?from=ai-interview');
                            }}
                            aria-disabled={!canCreateJD}
                            title={!canCreateJD ? 'You do not have permission to create job descriptions' : ''}
                            icon={<Plus className="w-4 h-4" />}
                            className={`mx-auto ${!canCreateJD ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            Create New Job
                          </Button>
                        )}
                      </IllustratedEmptyState>
                    )}

                    {lineageJobs.length > 0 && (
                      <ListPagination
                        currentPage={jdSafePage}
                        itemsPerPage={jdItemsPerPage}
                        totalItems={lineageJobs.length}
                        onPageChange={setJdPage}
                        onItemsPerPageChange={(size) => { setJdItemsPerPage(size); setJdPage(1); }}
                        itemLabel="published jobs"
                        scrollContainerRef={jdListRef}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {versionHistoryFor && (
        <JDVersionHistoryModal
          isOpen
          onClose={() => { setVersionHistoryFor(null); setVersionHistoryVersion(null); }}
          jdId={versionHistoryFor.id}
          jdTitle={versionHistoryFor.title}
          initialVersionNumber={versionHistoryVersion ?? undefined}
        />
      )}
    </main>
  );
}
