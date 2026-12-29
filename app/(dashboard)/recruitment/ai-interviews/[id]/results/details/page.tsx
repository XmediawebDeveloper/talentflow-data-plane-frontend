'use client';

import { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { aiInterviewService } from '@/lib/services/aiInterviewService';
import type { AIInterviewResponse } from '@/lib/services/aiInterviewService';
import CandidateResultsView from '@/components/ai-interview/CandidateResultsView';
import { Skeleton } from '@/components/ui/skeleton';
import { useResumeActivityTrail } from '@/lib/utils/resumeActivityTrail';

// Neutral-gray skeleton mirroring the AI Interview candidate result details:
// breadcrumb, the identity banner (photo, details, 2 buttons), then the tab
// rail (left from lg) beside the stacked evaluation section cards.
function CandidateResultsSkeleton() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="mb-4 md:mb-6 flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-28" />
          </div>

          {/* Identity banner — photo, name · status, details; 2 buttons on the right. */}
          <div className="mb-6 rounded-xl border border-brand-blue/15 bg-brand-blue/5 p-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                <Skeleton className="w-16 h-16 sm:w-36 sm:h-28 rounded-xl sm:rounded-lg shrink-0" />
                <div className="min-w-0 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-6 w-44 max-w-full" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-56 max-w-full" />
                  <Skeleton className="h-4 w-40" />
                </div>
              </div>
              <div className="flex sm:flex-col gap-2 shrink-0">
                <Skeleton className="h-9 w-32 rounded-lg" />
                <Skeleton className="h-9 w-32 rounded-lg" />
              </div>
            </div>
          </div>

          {/* Tab rail on the left from lg (9 tabs for a completed interview), wrapping pills above the content below lg. */}
          <div className="space-y-3 sm:space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="tf-card-soft p-2 sm:p-3">
            <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-1.5">
              {Array.from({ length: 9 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-28 rounded-lg lg:w-full" />
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {Array.from({ length: 3 }).map((_, card) => (
              <div key={card} className="tf-panel p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Skeleton className="h-9 w-9 rounded-lg" />
                  <Skeleton className="h-6 w-48" />
                </div>
                <div className="space-y-2.5">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-11/12" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function DetailsContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const configId = params.id as string;
  const sessionId = searchParams.get('session_id');
  // ?attempt=N shows an earlier attempt of a re-shared candidate (read-only).
  const attemptRaw = searchParams.get('attempt');
  const attemptIndex = attemptRaw !== null && /^\d+$/.test(attemptRaw) ? Number(attemptRaw) : null;
  const attemptInvalid = attemptRaw !== null && attemptIndex === null;
  // Opened from the AI Interviews list's Candidate Results tab, which spans
  // every interview. Drives Back and the Prev/Next origin so both return to the
  // list they actually came from — the trail names the interview either way.
  const fromCandidateResults = searchParams.get('from') === 'candidate-results';
  // Same idea for the Invitation Status tab's View Details.
  const fromInvitationStatus = searchParams.get('from') === 'invitation-status';
  /* Opened from a job row's Result (every interview version of the job):
     Back and the interview crumb return to that job-wide list, not to the
     one interview this candidate sat. */
  const jobResultsRoot = searchParams.get('from') === 'job-results' ? searchParams.get('root') : null;
  const resultsHref = jobResultsRoot
    ? `/recruitment/ai-interviews/${encodeURIComponent(jobResultsRoot)}/results?scope=job`
    : `/recruitment/ai-interviews/${configId}/results`;
  /** The AI Interviews tab this result was opened from, if any. */
  const originTabHref = fromCandidateResults ? CANDIDATE_RESULTS_HREF
    : fromInvitationStatus ? INVITATION_STATUS_HREF
    : null;

  /* Opened from a resume's Candidate Activity card: that resume's trail, Back
     to it, and no Prev/Next (the stored list belongs to another screen). */
  const resumeTrail = useResumeActivityTrail(searchParams);

  const [session, setSession] = useState<AIInterviewResponse | null>(null);
  /* Which session / attempt `session` holds. Switching attempts changes the URL one render
     before the load starts; until the new attempt arrives the skeleton shows, never the
     other attempt's data. */
  const requestKey = `${sessionId}|${attemptIndex ?? 'latest'}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Prev/Next navigation: AIInterviewResults stores the visible session list in
  // sessionStorage when the user opens the details view, so recruiters can step
  // through candidates without returning to the list each time.
  /** `configId` is set when the list spans interviews (Candidate Results). */
  /** `attempt` (0-based) is set on a list row that stands for an EARLIER attempt. */
  const [navList, setNavList] = useState<{ id: string; configId?: string; attempt?: number | null }[]>([]);
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('aiInterviewResultNavList');
      if (stored) setNavList(JSON.parse(stored));
    } catch { /* ignore */ }
  }, []);
  // The lists hold the latest attempt only; an earlier attempt pages from its candidate's entry.
  const exactNavIndex = navList.findIndex(n => n.id === sessionId && (n.attempt ?? null) === attemptIndex);
  const navIndex = exactNavIndex >= 0 ? exactNavIndex : navList.findIndex(n => n.id === sessionId && n.attempt == null);
  const prevSession = navIndex > 0 ? navList[navIndex - 1] : null;
  const nextSession = navIndex >= 0 && navIndex < navList.length - 1 ? navList[navIndex + 1] : null;
  // Carries the origin across Prev/Next — without it, paging to the next
  // candidate would silently re-add the Results crumb mid-session.
  const latestHref = (() => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete('attempt');
    return `/recruitment/ai-interviews/${configId}/results/details?${sp.toString()}`;
  })();
  const buildNavUrl = (entry: { id: string; configId?: string; attempt?: number | null }) =>
    `/recruitment/ai-interviews/${entry.configId || configId}/results/details?session_id=${entry.id}` +
    (entry.attempt != null ? `&attempt=${entry.attempt}` : '') +
    (fromCandidateResults ? '&from=candidate-results' : fromInvitationStatus ? '&from=invitation-status'
      : jobResultsRoot ? `&from=job-results&root=${encodeURIComponent(jobResultsRoot)}` : '');

  useEffect(() => {
    if (!sessionId) {
      setError('No session selected');
      setIsLoading(false);
      return;
    }
    if (attemptInvalid) {
      setError('This earlier attempt was not found.');
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    const fetchSession = async () => {
      try {
        const response = attemptIndex !== null
          ? await aiInterviewService.getPreviousAttemptDetail(sessionId, attemptIndex)
          : await aiInterviewService.get(sessionId);
        if (cancelled) return;
        if (response) {
          setSession(response);
          setLoadedKey(`${sessionId}|${attemptIndex ?? 'latest'}`);
        } else {
          setError('Session not found');
        }
      } catch (err: any) {
        if (cancelled) return;
        const detail = err?.response?.data?.detail;
        setError(attemptIndex !== null && err?.response?.status === 404
          ? (typeof detail === 'string' && detail ? detail : 'This earlier attempt was not found.')
          : err.message || 'Failed to load session');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchSession();
    return () => { cancelled = true; };
  }, [sessionId, attemptIndex, attemptInvalid]);

  const handleBack = () => {
    router.push(resumeTrail.backHref ?? originTabHref ?? resultsHref);
  };
  const backLabel = resumeTrail.active ? 'Back to Resume'
    : fromCandidateResults ? 'Back to Candidate Results'
    : fromInvitationStatus ? 'Back to Invitation Status'
    : 'Back to Results';

  if (!sessionId) {
    return (
      <div className="w-full max-w-[1400px] mx-auto py-4 md:py-8">
        <div className="flex flex-col items-center justify-center h-64 space-y-3">
          <div className="text-red-500 text-base">No session selected</div>
          <button onClick={handleBack} className="tf-btn tf-btn-primary px-4 py-2 bg-brand-blue hover:bg-brand-blue-2 text-sm shadow-md shadow-brand-blue/25 ring-1 ring-white/10 whitespace-normal gap-0 font-normal">
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || (!error && loadedKey !== requestKey)) {
    return <CandidateResultsSkeleton />;
  }

  if (error || !session) {
    return (
      <div className="w-full max-w-[1400px] mx-auto py-4 md:py-8">
        <div className="flex flex-col items-center justify-center h-64 space-y-3 px-4 text-center">
          <div className="text-red-500 text-base">{error || 'Session not found'}</div>
          {attemptRaw !== null && (
            <button onClick={() => router.push(latestHref)} className="tf-btn tf-btn-primary px-4 py-2 bg-brand-blue hover:bg-brand-blue-2 text-sm shadow-md shadow-brand-blue/25 ring-1 ring-white/10 whitespace-normal gap-0 font-normal">
              View latest result
            </button>
          )}
          <button onClick={handleBack} className="tf-btn tf-btn-primary px-4 py-2 bg-brand-blue hover:bg-brand-blue-2 text-sm shadow-md shadow-brand-blue/25 ring-1 ring-white/10 whitespace-normal gap-0 font-normal">
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  // Rendered WITHOUT a wrapper div, deliberately. CandidateResultsView's own
  // <main> is `flex-1 … overflow-y-auto`, which only resolves to a real scroll
  // container when it's a direct child of the dashboard layout's flex column.
  // Nested inside a plain div it had no height constraint and never scrolled, so
  // the sticky breadcrumb pinned to a scrollport that never moved. The wrapper
  // was also a second max-w-[1400px] mx-auto on top of the one the component
  // already applies.
  return (
    <CandidateResultsView
      key={attemptIndex ?? 'latest'}
      interview={session}
      onBack={handleBack}
      // Always the full chain: Dashboard › AI Interviews › <interview> ›
      // <candidate>. The interview the candidate sat is a real step between the
      // list and this page, so it stays in the trail no matter which route the
      // recruiter came in by — including the cross-interview Candidate Results
      // tab, where it's the only thing naming which interview this result is
      // for. Back and the pager still return them to where they came from.
      breadcrumbTrail={[{
        // Same label the Results page shows for this interview, so the crumb
        // the recruiter clicks through reads identically here.
        label: session.position || session.jd_title || 'Results',
        href: resultsHref,
      }]}
      /* Opened from the cross-interview Candidate Results tab: no interview
         crumb, and "AI Interviews" leads back to that tab — the list the
         recruiter came from (Back and browser Back land there too). */
      breadcrumbItems={resumeTrail.active ? [
        ...resumeTrail.items,
        // The interview names this result; the candidate is the resume crumb.
        { label: session.position || session.jd_title || 'AI Interview Result' },
      ] : originTabHref ? [
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'AI Interviews', href: originTabHref },
        { label: session.candidate_name || 'Candidate Results' },
      ] : undefined}
      currentIndex={!resumeTrail.fromResumeView && navIndex >= 0 ? navIndex : undefined}
      totalCount={!resumeTrail.fromResumeView ? navList.length || undefined : undefined}
      onPrev={!resumeTrail.fromResumeView && prevSession ? () => router.replace(buildNavUrl(prevSession)) : undefined}
      onNext={!resumeTrail.fromResumeView && nextSession ? () => router.replace(buildNavUrl(nextSession)) : undefined}
    />
  );
}

/** The AI Interviews page's cross-interview Candidate Results tab. */
const CANDIDATE_RESULTS_HREF = '/recruitment/ai-interviews?tab=candidate-results';
/** The AI Interviews page's Invitation Status tab. */
const INVITATION_STATUS_HREF = '/recruitment/ai-interviews?tab=invitation-status';

export default function AIInterviewResultDetailsPage() {
  return (
    <Suspense fallback={<CandidateResultsSkeleton />}>
      <DetailsContent />
    </Suspense>
  );
}
