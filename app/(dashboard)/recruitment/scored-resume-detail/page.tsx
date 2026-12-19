'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { scoringService } from '@/lib/services/scoringService';

// Legacy route — superseded by /recruitment/resume-view/{id}. The old page used
// ?id=<resumeId> with optional jobId/jobTitle for scoring context. With a jobId
// it opens that candidate's scorecard in Resume Scoring instead: this route is
// gated on the scoring permissions, and resume-view on the resume ones, so a
// scoring-only user would otherwise land on access denied. Without one, the
// canonical resume-view route.
export default function ScoredResumeDetailLegacyRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const resumeId = searchParams.get('id');
    const jobId = searchParams.get('jobId');
    if (resumeId && jobId) {
      // Resume Scoring addresses a score by its id; falls back to the job's results.
      const results = `/recruitment/resume-scoring?jd_id=${encodeURIComponent(jobId)}`;
      scoringService.checkExistingScores(jobId, [resumeId])
        .then((found) => found.existing_scores.find((sc) => sc.resume_id === resumeId)?.score_id)
        .catch(() => undefined)
        .then((scoreId) => router.replace(scoreId ? `${results}&score_id=${encodeURIComponent(scoreId)}` : results));
    } else if (resumeId) {
      router.replace(`/recruitment/resume-view/${resumeId}`);
    } else {
      router.replace('/recruitment/resume-database?tab=my-resumes');
    }
  }, [router, searchParams]);

  // While the redirect fires, show a lightweight detail-page skeleton (white
  // card shell → breadcrumb → header → content) instead of a bare "Redirecting…"
  // line, so the hand-off reads as a smooth load.
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="flex items-center gap-3 h-[46px] px-4 mb-4 md:mb-6 rounded-lg border border-gray-200 bg-gray-50">
            <Skeleton className="h-4 w-64 max-w-full rounded" />
          </div>

          <div className="mb-5 flex items-start gap-4">
            <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-56 max-w-full rounded" />
              <Skeleton className="h-4 w-72 max-w-full rounded bg-gray-100" />
              <div className="flex flex-wrap gap-2 pt-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-5 w-20 rounded-full bg-gray-100" />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-200 p-4 sm:p-5 space-y-3">
                <Skeleton className="h-5 w-40 rounded" />
                <Skeleton className="h-4 w-full rounded bg-gray-100" />
                <Skeleton className="h-4 w-5/6 rounded bg-gray-100" />
                <Skeleton className="h-4 w-2/3 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
